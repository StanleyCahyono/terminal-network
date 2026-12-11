// Debug aid: how often the weather model closes berths, run by run (node tools/world-probe3.mjs [runs])
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
const real = Date.now, off = +(process.env.OFF_H || 0); Date.now = () => real() + off * 3600e3;
const D = await import('../data.js'); D.tick();
const W = await import('../sim/world.js?v=42');
const ids = D.TERMINALS.filter(t => t.marine && t.marine.length).map(t => t.id);
const c = ids.map(id => [id, W.berthClosures(id).length]).filter(x => x[1]);
const atSea = W.voyages().filter(v => v.atSea), closed = atSea.filter(v => v.closure);
console.log('offset', off, 'closures', JSON.stringify(c), 'forecast', W.forecastClosures(D.NOW, 48).length, 'atSea', atSea.length, 'closedAhead', closed.length, 'low', W.stationNetwork().low);
