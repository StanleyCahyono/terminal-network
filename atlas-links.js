// Schematic movement paths only. The edges describe simulated connections,
// never a surveyed pipe alignment. Solve one tree for the entire site so
// routes to the same destination stay aligned in both renderers.
const STEP = 5, COLS = 1540 / STEP + 1, ROWS = 890 / STEP + 1, N = COLS * ROWS;
const moves = [-1, 1, -COLS, COLS];
const at = i => [i % COLS * STEP, Math.floor(i / COLS) * STEP];
const clamp = (v, size) => Math.max(0, Math.min(size - 1, Math.round(v / STEP)));

// Fill the map one horizontal slice at a time, including concave coastlines.
function paint(cost, polygon, value) {
  if (!polygon || polygon.length < 3) return;
  for (let j = 0; j < ROWS; j++) {
    const cuts = [], y = j * STEP;
    let [u, v] = polygon[polygon.length - 1];
    for (const [x, z] of polygon) {
      if ((z > y) !== (v > y)) cuts.push((x + (u - x) * (y - z) / (v - z)) / STEP);
      u = x; v = z;
    }
    cuts.sort((a, b) => a - b);
    for (let k = 1; k < cuts.length; k += 2) {
      const left = Math.max(0, Math.ceil(cuts[k - 1])), right = Math.min(COLS, Math.ceil(cuts[k]));
      if (left < right) cost.fill(value, j * COLS + left, j * COLS + right);
    }
  }
}

function grid(a) {
  const cost = new Uint8Array(N).fill(6);
  paint(cost, a.boundary, 4);
  for (const poly of a.water || []) paint(cost, poly, 32);
  for (const { x, y, r } of a.tanks) {
    const reach = r + 11;
    for (let j = clamp(y - reach, ROWS); j <= clamp(y + reach, ROWS); j++) {
      for (let i = clamp(x - reach, COLS); i <= clamp(x + reach, COLS); i++) {
        const id = j * COLS + i, gap = Math.hypot(i * STEP - x, j * STEP - y) - r;
        // A half-cell buffer also clears the segment between adjacent nodes.
        if (gap < STEP / 2) cost[id] = 0;
        else if (cost[id] && gap < 9) cost[id] = Math.max(cost[id], 6 + Math.ceil(9 - gap));
      }
    }
  }
  return cost;
}

// Integer costs allow a bucket queue. The first route into an equal-cost node
// wins, making branch choices stable across focus changes and data ticks.
function buildTree(cost, root) {
  const prev = new Int32Array(N).fill(-1), dist = new Int32Array(N).fill(0x7fffffff);
  const buckets = [[root]];
  dist[root] = 0;
  for (let d = 0; d < buckets.length; d++) {
    const bucket = buckets[d];
    if (!bucket) continue;
    for (const i of bucket) {
      if (dist[i] !== d) continue;
      for (const step of moves) {
        const j = i + step;
        if (!cost[j] || (step === 1 && j % COLS === 0) || (step === -1 && i % COLS === 0)) continue;
        const next = d + cost[j] + (i !== root && i - prev[i] !== step ? 13 : 0);
        if (next >= dist[j]) continue;
        dist[j] = next; prev[j] = i;
        (buckets[next] ||= []).push(j);
      }
    }
  }
  return { prev, dist };
}

function clear(x, y, u, v, tanks) {
  const dx = u - x, dy = v - y, length2 = dx * dx + dy * dy || 1;
  return tanks.every(t => {
    const f = Math.max(0, Math.min(1, ((t.x - x) * dx + (t.y - y) * dy) / length2));
    return (x + f * dx - t.x) ** 2 + (y + f * dy - t.y) ** 2 >= t.r * t.r - 1e-5;
  });
}

function addPoint(pts, pt) {
  const last = pts[pts.length - 1], before = pts[pts.length - 2];
  if (last && last[0] === pt[0] && last[1] === pt[1]) return;
  if (before && ((before[0] === last[0] && pt[0] === last[0]) ||
                 (before[1] === last[1] && pt[1] === last[1]))) pts.pop();
  pts.push(pt);
}

// A clear aisle between parallel storage rows can carry a single collection
// header. Project whole shells onto the row normal to find those aisles,
// then check both end legs. Irregular clusters still use the obstacle grid.
function rowHeaders(site, pump) {
  const rows = site.tanks.filter(t => !t.est);
  const routes = new Map();
  if (rows.length < 2) return routes;
  const [a, b] = rows;
  const bearing = site.id === 'PLM' && site.bays.length ? site.bays[0].angle * Math.PI / 180 :
    site.source === 'scenario layout' ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
  const c = Math.cos(bearing), s = Math.sin(bearing);
  const local = p => [(p.x-pump.x)*c + (p.y-pump.y)*s, (p.y-pump.y)*c - (p.x-pump.x)*s];
  const world = (x,z) => [pump.x+x*c-z*s, pump.y+x*s+z*c];
  const spans = rows.map(t => {
    const z = local(t)[1];
    return [z-t.r, z+t.r];
  }).sort((a,b) => a[0]-b[0]);
  const aisles = [];
  let high = spans[0][1];
  for (const [lo,hi] of spans) {
    if (lo-high >= 8) aisles.push((lo+high)/2);
    high = Math.max(high, hi);
  }
  if (!aisles.length) return routes;
  const inFrame = ([x,y]) => x>=0 && y>=0 && x<=1540 && y<=890;
  for (const t of [...rows,...site.points.filter(p => p!==pump && p.key!=='gantry')]) {
    const [x,z] = local(t), r = t.r || 0;
    let best = Infinity;
    for (const y of aisles) {
      const distance = Math.abs(y-z) + Math.abs(y) + Math.abs(x);
      if (distance >= best || Math.abs(y-z) <= r+2) continue;
      const pts = [world(x,z+Math.sign(y-z)*r), world(x,y), world(0,y), [pump.x,pump.y]];
      if (!pts.every(inFrame) || pts.slice(1).some((p,i) => !clear(...pts[i],...p,site.tanks))) continue;
      best = distance;
      routes.set(t.id || t.key, pts);
    }
  }
  return routes;
}

// Enter the first straight section normal to the shell. Avoid a diagonal
// stub where the common grid is a few units off the pump's true position.
function squareEnds(pts, x, y, r, tanks) {
  if (pts.length<2) return pts;
  const end = pts.at(-1), last = pts.at(-2);
  if (end[0]!==last[0] && end[1]!==last[1]) {
    const bend = [[end[0],last[1]],[last[0],end[1]]].find(p =>
      clear(...last,...p,tanks) && clear(...p,...end,tanks));
    if (bend) {
      pts.pop();
      addPoint(pts,bend);
      addPoint(pts,end);
    }
  }
  for (let i=1; i<pts.length; i++) {
    const [u,v] = pts[i];
    // At a tight radial connection both components can be less than r.
    // Allow a short return from the nozzle to the nearest clear grid leg.
    const options = [];
    if (v!==y) {
      const z = r && Math.abs(v-y)<r+3 ? y+Math.sign(v-y)*(r+3) : v;
      options.push([[x,y+Math.sign(v-y)*r],[x,z],[u,z]]);
    }
    if (u!==x) {
      const z = r && Math.abs(u-x)<r+3 ? x+Math.sign(u-x)*(r+3) : u;
      options.push([[x+Math.sign(u-x)*r,y],[z,y],[z,v]]);
    }
    for (const [start,bend,foot] of options) {
      if (!clear(...start,...bend,tanks) || !clear(...bend,...foot,tanks) || !clear(...foot,u,v,tanks)) continue;
      const result = [start];
      addPoint(result,bend);
      addPoint(result,foot);
      for (const p of pts.slice(i)) addPoint(result,p);
      if (result.length>1) return result;
    }
  }
  return pts;
}

// The two illustrative waterfronts have a clear strip for a shore header.
// Take each branch straight inland, then turn parallel to the quay. Keep
// the grid route as a fallback if a later layout puts a tank in the way.
function quayHeaders(site, pump, routes) {
  if (site.id !== 'PLM' && site.id !== 'BLG') return;
  for (const b of site.berths) {
    const [x, y] = b.land;
    const dx = x - b.x, dy = y - b.y, span = Math.hypot(dx, dy);
    const u = dx / span, v = dy / span;
    const depth = (pump.x - x) * u + (pump.y - y) * v;
    if (!(depth > 30)) continue;
    const leg = site.id === 'BLG' ? depth : 30;
    const pts = [[x,y], [x+leg*u,y+leg*v]];
    if (leg < depth) pts.push([pump.x-(depth-leg)*u,pump.y-(depth-leg)*v]);
    pts.push([pump.x,pump.y]);
    if (pts.slice(1).every((p,i) => clear(...pts[i], ...p, site.tanks)))
      routes.set('ship:' + b.name, pts);
  }
}

export function makeLinks(a) {
  const pump = a.points.find(p => p.key === 'pumps');
  if (!pump) return [];
  const cost = grid(a), endpoint = [pump.x, pump.y];
  let root = clamp(pump.y, ROWS) * COLS + clamp(pump.x, COLS);
  if (!cost[root] || !clear(...at(root), ...endpoint, a.tanks)) {
    if (!clear(...endpoint, ...endpoint, a.tanks)) return [];
    let best = Infinity;
    for (let i = 0; i < N; i++) {
      if (!cost[i]) continue;
      const [x, y] = at(i), d = (x - pump.x) ** 2 + (y - pump.y) ** 2;
      if (d < best && clear(x, y, ...endpoint, a.tanks)) { root = i; best = d; }
    }
    if (best === Infinity) return [];
  }
  const { prev, dist } = buildTree(cost, root);
  const headers = rowHeaders(a, pump);
  quayHeaders(a, pump, headers);
  const used = new Uint8Array(N), links = [];
  const starts = [
    ...a.tanks.map(k => [k.id, k.x, k.y, k.r]),
    ...a.points.filter(p => p !== pump).map(p => [p.key, p.x, p.y, 0]),
    ...a.berths.map(b => ['ship:' + b.name, b.land[0], b.land[1], 0])
  ];
  // Route long connections first, then favour tying nearby branches to them.
  const range = ([, x, y]) => (x - pump.x) ** 2 + (y - pump.y) ** 2;
  starts.sort((a, b) => range(b) - range(a));
  for (const [from, x, y, r] of starts) {
    if (headers.has(from)) {
      links.push({ from, to: 'pumps', pts: headers.get(from) });
      continue;
    }
    let best = Infinity, cell = -1, start;
    for (const extra of [12, 35, 90]) {
      const span = r + extra;
      for (let j = clamp(y - span, ROWS); j <= clamp(y + span, ROWS); j++) {
        for (let i = clamp(x - span, COLS); i <= clamp(x + span, COLS); i++) {
          const id = j * COLS + i;
          if (!cost[id] || (id !== root && prev[id] < 0)) continue;
          const u = i * STEP, v = j * STEP, length = Math.hypot(u - x, v - y);
          if (length > span || length < r) continue;
          const score = dist[id] + 1.5 * (length - r) - (used[id] ? 12 : 0);
          if (score >= best) continue;
          const s = r ? [x + (u - x) * r / length, y + (v - y) * r / length] : [x, y];
          if (!clear(...s, u, v, a.tanks)) continue;
          cell = id; start = s; best = score;
        }
      }
      if (cell >= 0) break;
    }
    // A missing or overlapping source position cannot be routed reliably.
    // Omit its line instead of drawing it through a tank.
    if (cell < 0) continue;
    const pts = [start];
    for (let i = cell; i !== -1; i = prev[i]) { used[i] = 1; addPoint(pts, at(i)); }
    addPoint(pts, endpoint);
    if (pts.length > 1) links.push({ from, to: 'pumps', pts: squareEnds(pts,x,y,r,a.tanks) });
  }
  return links;
}
