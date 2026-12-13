// Prints the living map's simulated state for this run (ships, weather, stations, trucks). Debug aid: node tools/world-probe.mjs
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
const D = await import('../data.js'); D.tick();
const W = await import('../sim/world.js?v=42');
const t0 = performance.now();
const V = W.voyages();
console.log('voyages', V.length, (performance.now() - t0).toFixed(1) + 'ms', D.SNAPSHOT);
V.forEach(v => console.log(v.kind.padEnd(10), v.vessel.padEnd(22), v.term, v.fromName, '->', v.toName, v.atSea ? v.pos.map(x => x.toFixed(2)).join(',') + ' hdg ' + Math.round(v.hdg) + ' prog ' + v.progress.toFixed(2) : (v.sailsAt ? 'sails ' + D.tm(v.sailsAt) : ''), v.eta ? 'eta ' + D.tm(v.eta) : '', v.closureText || ''));
for (const id of ['PLM', 'SBY', 'UPG', 'BIK', 'SMB', 'PLJ', 'PNJ', 'BLG', 'VPK', 'MLB', 'CGK']) { const w = W.weather(id); console.log(id, w.text, w.closedText || '', W.berthClosures(id).map(c => D.tm(c.from) + '-' + D.tm(c.to)).join(' ')); }
console.log('cells', W.wxCells().length, 'storm cells', W.wxCells().filter(c => c.storm).length);
let t1 = performance.now(); const N = W.stationNetwork(); console.log('stations', (performance.now() - t1).toFixed(1) + 'ms', N.n, 'low', N.low, 'delivered', N.delivered, '/', N.planned);
N.terms.forEach(x => console.log(x.term, x.n, 'low', x.low, 'dry', x.dry, 'del', x.delivered, '/', x.planned, 'onRoad', x.onRoad, 'avgDays', x.avgDays.toFixed(2)));
console.log(N.lowest.slice(0, 5).map(s => s.name + ' ' + s.town + ' ' + s.days.toFixed(2)).join('\n'));
t1 = performance.now(); W.STATION_TERMS.forEach(id => console.log(id, 'trucks', W.trucks(id).length)); console.log((performance.now() - t1).toFixed(1) + 'ms');
console.log('daylight', ['PLM', 'BIK'].map(id => JSON.stringify(W.daylight(id))).join(' '));
