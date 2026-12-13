// Airports served by the aviation fuel terminals.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { NOW, hashStr, seeded } from './clock.js?v=42';
import { prod } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { equipment } from './records.js?v=42';
// ── Airports served by the aviation fuel terminals ──
// Terminals, aprons, stand naming and which aprons the hydrant serves follow public sources (operator and Pertamina
// statements, AIP extracts, press); stand counts marked est. are estimates. Uplifts, registrations and timing are simulated.
import { airportProfiles } from './facilities.js';
export const AIRPORTS = {
  ...airportProfiles,
  CGK: { name: 'Soekarno-Hatta International', icao: 'WIII', hydrant: 'SHAFTHI hydrant installation', wide: 0.13, dispensers: 24, refuellers: 30, note: 'Hydrant to Terminals 1, 2 and 3; remote and cargo stands by refueller',
    aprons: [{ name: 'Terminal 1 apron', hyd: true, stands: [['A', 1, 9], ['B', 1, 9], ['C', 1, 9]], est: true }, { name: 'Terminal 2 apron', hyd: true, stands: [['D', 1, 11], ['E', 1, 11], ['F', 1, 9]], est: true }, { name: 'Terminal 3 apron', hyd: true, stands: [['G', 15, 57]] }, { name: 'Remote apron', hyd: false, stands: [['R', 1, 24]], est: true }, { name: 'Cargo apron', hyd: false, stands: [['K', 1, 12]], est: true }] },
  JUA: { name: 'Juanda International', icao: 'WARR', hydrant: 'Hydrant system (since Aug 2024)', wide: 0.06, dispensers: 7, refuellers: 9, note: 'Hydrant on Apron A (Terminal 2); Apron B and the cargo apron by refueller',
    aprons: [{ name: 'Apron A · Terminal 2', hyd: true, stands: [['A', 1, 14]] }, { name: 'Apron B · Terminal 1', hyd: false, stands: [['B', 1, 30]] }, { name: 'Apron C · cargo', hyd: false, stands: [['C', 1, 7]] }] },
  DPS: { name: 'I Gusti Ngurah Rai International', icao: 'WADD', hydrant: 'Hydrant system', wide: 0.2, dispensers: 14, refuellers: 9, note: 'Supplied from Manggis by tanker to Benoa, then 8 km of pipeline at 400 kL/h',
    aprons: [{ name: 'International apron', hyd: true, stands: [['I', 1, 26]], est: true }, { name: 'Domestic apron', hyd: true, stands: [['D', 1, 22]], est: true }, { name: 'West and east aprons', hyd: false, stands: [['W', 1, 16]], est: true }] },
  KNO: { name: 'Kualanamu International', icao: 'WIMM', hydrant: 'Hydrant system', wide: 0.05, dispensers: 6, refuellers: 6, note: 'Tankers moor off Pantai Labu and pump ashore through about 5 km of pipeline',
    aprons: [{ name: 'Contact stands 12–15 (widebody)', hyd: true, stands: [['', 12, 15]], wideOnly: true }, { name: 'Contact stands 26–33', hyd: true, stands: [['', 26, 33]] }, { name: 'Remote stands', hyd: true, stands: [['R', 1, 16]], est: true }, { name: 'Cargo apron', hyd: false, stands: [['C', 1, 6]] }] },
};
export const standIds = ap => ap.stands.flatMap(([p, a, b]) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)));
// Every stand turns an aircraft on its own seeded cycle; hydrant-apron aircraft are fuelled by hydrant dispensers,
// the rest by refuellers. The live hydrant flow decides how many dispensers are pumping at this moment.
export function hydrantDetail(t) {
  const A = AIRPORTS[t.id]; if (!A) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.node === 'hydrant' && x.active), flow = trs.filter(x => x.state === 'In progress').reduce((a, x) => a + (x.flow || 0), 0);
  const eq = equipment(t), rd = (id, k) => { const e = eq.find(x => x.id === id), r = e && e.readings.find(x => x.k === k); return r ? r.v : null; };
  const code = (trs[0] && trs[0].code) || 'J2';
  let budget = flow * 1000 / 60, dsp = 0; // L/min the hydrant is delivering, shared out to stands that are fuelling
  const aprons = A.aprons.map((ap, ai) => {
    const stands = standIds(ap).map((id, si) => {
      const cyc = 70 + (hashStr(t.id + id) % 50), off = hashStr(id + t.id) % cyc, turn = Math.floor((NOW + off) / cyc), ph = ((NOW + off) % cyc) / cyc, r = seeded(`stand:${t.id}:${id}:${turn}`);
      const occupied = r() < (ap.hyd ? 0.72 : 0.55), wide = ap.wideOnly || r() < A.wide, cat = wide ? 'Widebody' : r() < 0.82 ? 'Narrow-body' : 'Regional turboprop';
      const reg = 'PK-' + String.fromCharCode(65 + Math.floor(r() * 26), 65 + Math.floor(r() * 26), 65 + Math.floor(r() * 26));
      const uplift = Math.round((wide ? 28 + r() * 60 : cat === 'Narrow-body' ? 7 + r() * 13 : 2 + r() * 3) * 10) * 100, want = wide ? 2500 + r() * 1500 : cat === 'Narrow-body' ? 1000 + r() * 500 : 450 + r() * 250;
      const inWin = occupied && ph > 0.2 && ph < 0.75;
      return { id, apron: ap.name, hyd: ap.hyd, occupied, reg, cat, wide, uplift, want: Math.round(want), ph, inWin, len: wide ? 58 + r() * 12 : cat === 'Narrow-body' ? 36 + r() * 6 : 25 + r() * 2, dens: +(796 + r() * 8).toFixed(1), temp: +(29 + r() * 3).toFixed(1) };
    });
    return { name: ap.name, hyd: ap.hyd, est: !!ap.est, stands };
  });
  // hydrant dispensers go to the stands in their fuelling window, as far as the live flow and the fleet allow
  aprons.forEach(ap => ap.stands.forEach(st => {
    let rate = 0;
    if (st.inWin && st.hyd && dsp < A.dispensers && budget >= st.want * 0.6) { rate = Math.min(st.want, budget); budget -= rate; dsp++; }
    const fuel = rate > 0, delivered = !st.occupied ? 0 : st.ph <= 0.2 ? 0 : st.ph >= 0.75 ? st.uplift : Math.min(st.uplift, Math.round(st.uplift * (st.ph - 0.2) / 0.55));
    Object.assign(st, { rate: Math.round(rate), fuel, delivered, dispenser: fuel ? `HD-${String(1 + (hashStr(st.id) % A.dispensers)).padStart(2, '0')}` : null, pit: `PV-${st.id}`,
      state: !st.occupied ? 'Vacant' : st.ph < 0.2 ? 'On blocks' : fuel ? 'Fuelling' : st.ph < 0.75 ? (st.hyd ? 'Waiting for a dispenser' : 'Refueller fuelling') : 'Uplift complete' });
  }));
  const all = aprons.flatMap(a => a.stands), fuelling = all.filter(s => s.fuel);
  return { airport: A, flow, press: rd('HYD', 'Hydrant pressure'), code, prod: prod(code), aprons, stands: all, fuelling, occupied: all.filter(s => s.occupied).length, dispUsed: fuelling.length,
    refuelling: all.filter(s => s.state === 'Refueller fuelling').length, fws1: rd('FWS-1', 'Differential pressure'), fws2: rd('FWS-2', 'Differential pressure'), mf: rd('MF-1', 'Differential pressure'), trs };
}
