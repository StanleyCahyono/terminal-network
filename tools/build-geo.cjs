// Builds geo/indonesia.json, the coastline file of the 3D network map (netmap3d.js), from world-atlas.
// Run once, by hand; the site never runs it and world-atlas is never a dependency of the repository:
//   mkdir /tmp/wa && cd /tmp/wa && npm pack world-atlas@2.0.2 && tar xzf world-atlas-2.0.2.tgz
//   node tools/build-geo.cjs /tmp/wa/package/countries-10m.json geo/indonesia.json
// It decodes the TopoJSON (a small decoder below instead of topojson-client), keeps Indonesia and its neighbours,
// clips them to the map's box, simplifies each ring (Douglas-Peucker) and drops islets too small to see.
// Output: rings as flat [lon, lat] integer pairs in hundredths of a degree, delta-encoded after the first point.
const fs = require('fs');
const [, , src, out] = process.argv;
if (!src || !out) { console.error('usage: node tools/build-geo.cjs <countries-10m.json> <out.json>'); process.exit(1); }
const topo = JSON.parse(fs.readFileSync(src, 'utf8'));
const BOX = [91.5, -14.5, 145.5, 10.5]; // lon0, lat0, lon1, lat1
const KEEP = { '360': ['IDN', 'Indonesia', 1], '458': ['MYS', 'Malaysia'], '702': ['SGP', 'Singapore'], '096': ['BRN', 'Brunei'], '626': ['TLS', 'Timor-Leste'], '598': ['PNG', 'Papua New Guinea'], '036': ['AUS', 'Australia'], '608': ['PHL', 'Philippines'], '764': ['THA', 'Thailand'], '104': ['MMR', 'Myanmar'], '704': ['VNM', 'Vietnam'], '116': ['KHM', 'Cambodia'] };
const TOL = { main: 0.006, other: 0.012 }, MIN_AREA = { main: 0.0006, other: 0.003 }; // degrees, square degrees

// TopoJSON arcs: quantized and delta-encoded
const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ring = ids => { const pts = []; ids.forEach((i, n) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; a.forEach((p, k) => { if (n && !k) return; pts.push(p); }); }); return pts; };

// Sutherland-Hodgman against the box, one edge at a time
function clip(pts) {
  const edges = [[p => p[0] >= BOX[0], (a, b) => at(a, b, 0, BOX[0])], [p => p[0] <= BOX[2], (a, b) => at(a, b, 0, BOX[2])], [p => p[1] >= BOX[1], (a, b) => at(a, b, 1, BOX[1])], [p => p[1] <= BOX[3], (a, b) => at(a, b, 1, BOX[3])]];
  function at(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  let cur = pts;
  for (const [inside, cut] of edges) { const res = []; for (let i = 0; i < cur.length; i++) { const a = cur[i], b = cur[(i + 1) % cur.length]; const ia = inside(a), ib = inside(b); if (ia) res.push(a); if (ia !== ib) res.push(cut(a, b)); } cur = res; if (!cur.length) break; }
  return cur;
}
function dp(pts, tol) { // Douglas-Peucker on an open polyline
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
}
function simplifyRing(pts, tol) { // split the closed ring at its farthest point so both halves keep their shape
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1);
  if (pts.length < 4) return pts;
  let far = 0, fd = 0; pts.forEach((p, i) => { const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } });
  const a = dp(pts.slice(0, far + 1), tol), b = dp(pts.slice(far).concat([pts[0]]), tol);
  return a.concat(b.slice(1, -1));
}
const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const enc = r => { const q = r.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]); const o = [q[0][0], q[0][1]]; for (let i = 1; i < q.length; i++) o.push(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return o; };

const countries = [];
for (const g of topo.objects.countries.geometries) {
  const k = KEEP[g.id]; if (!k) continue;
  const main = !!k[2], tol = main ? TOL.main : TOL.other, minA = main ? MIN_AREA.main : MIN_AREA.other;
  const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs).map(p => p.map(ids => clip(ring(ids))).filter(r => r.length >= 3))
    .filter(p => p.length && Math.abs(area(p[0])) >= minA)
    .map(p => p.map(r => simplifyRing(r, tol)).filter((r, i) => r.length >= 3 && (i === 0 || Math.abs(area(r)) >= minA)))
    .filter(p => p.length && p[0].length >= 3)
    .map(p => p.map(enc));
  if (polys.length) countries.push({ id: k[0], name: k[1], main, polys });
}
const doc = { source: 'Natural Earth 1:10m admin-0 countries (public domain) via world-atlas 2.0.2 (ISC), built by tools/build-geo.cjs', box: BOX, unit: 0.01, countries };
fs.mkdirSync(require('path').dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(doc));
const pts = countries.reduce((a, c) => a + c.polys.reduce((b, p) => b + p.reduce((d, r) => d + r.length / 2, 0), 0), 0);
console.log(`${out}: ${countries.length} countries, ${countries.reduce((a, c) => a + c.polys.length, 0)} polygons, ${pts} points, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
