// Point-in-land test over geo/indonesia.json, for the build tools (tools/build-world.cjs) and the world tests.
const fs = require('fs'), path = require('path');
const doc = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'geo', 'indonesia.json'), 'utf8'));
const u = doc.unit || 0.01, idx = [];
doc.countries.forEach(c => c.polys.forEach(p => {
  const rings = p.map(f => { const pts = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; pts.push([x * u, y * u]); } return pts; });
  let a = 1e9, b = 1e9, cc = -1e9, d = -1e9; rings[0].forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); cc = Math.max(cc, x); d = Math.max(d, y); });
  idx.push({ rings, box: [a, b, cc, d] });
}));
function inRing(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function onLand(lon, lat) { for (const { rings, box } of idx) { if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue; if (inRing(rings[0], lon, lat) && !rings.slice(1).some(r => inRing(r, lon, lat))) return true; } return false; }
module.exports = { onLand };
if (require.main === module) for (const s of process.argv.slice(2)) { const [lo, la] = s.split(',').map(Number); console.log(lo, la, onLand(lo, la) ? 'LAND' : 'sea'); }
