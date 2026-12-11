// Debug aid: station stock over the run and around deliveries (node tools/world-probe2.mjs)
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
const D = await import('../data.js'); D.tick();
const W = await import('../sim/world.js?v=42');
const C = await import('../sim/clock.js?v=42');
for (let h = 0; h <= 12; h += 3) { const t = C.REF + h * 60, N = W.stationNetwork(t); console.log('+' + h + 'h', 'low', N.low, N.terms.map(x => x.term + ':' + x.low).join(' '), 'min days', Math.min(...N.lowest.map(s => s.days)).toFixed(2)); }
// every last delivery: the stock just before and just after it arrives
for (const id of W.STATION_TERMS) for (const s of W.stationState(id, D.NOW).stations) {
  if (!s.last) continue; const a = W.stationState(id, s.last.arr - 6).stations.find(x => x.id === s.id), b = W.stationState(id, s.last.arr + 12).stations.find(x => x.id === s.id);
  if (b.stock - a.stock < s.last.kl * 0.7) console.log('small rise', s.id, 'kl', s.last.kl, 'before', a.stock, 'after', b.stock, 'cap', s.cap, 'arr', s.last.arr.toFixed(1));
}
