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
    if (pts.length > 1) links.push({ from, to: 'pumps', pts });
  }
  return links;
}
