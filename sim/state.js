// Transfers and tank stock.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { ANCHOR, LATE, NOW, REF, diurnal, fmt, grid, hash, rng } from './clock.js?v=2';
import { prod, tank, term } from './catalog.js?v=2';
// ── Transfers ──────────────────────────────────────────────────────────
export const TRANSFERS = [
  { id: 'TRF-PLM-26-0418', term: 'PLM', type: 'Ship-to-shore', code: 'R92', vessel: 'MT Sanggar Lestari', voyage: 'V.2614', berth: 'Jetty 2', arm: 'MLA-2', meter: 'FM-02', comp: 'COT 3P / 3S', dst: 'T-04', planned: 18463, recv: 11847, flow: 1446, start: 305, arrive: -150, pauses: [[580, 635, 'Vessel cargo pump trip (vessel side)']], state: 'In progress', press: 6.8, temp: 31.4, dens: 735.2, batch: 'PLM-R92-2610-021', vesselPress: 9.2, vesselTemp: 31.6 },
  { id: 'TRF-PLM-26-0412', term: 'PLM', type: 'Ship-to-shore', code: 'B0', vessel: 'MT Arung Samudra', voyage: 'V.0931', berth: 'Jetty 1', arm: 'MLA-1', meter: 'FM-01', comp: 'COT 1–5 P/S', dst: 'T-10', planned: 21964, recv: 21926, flow: 0, start: -470, end: 160, arrive: -650, pauses: [], state: 'Completed', press: null, temp: 30.6, dens: 838.4, batch: 'PLM-B0-2610-006',
    recon: { basis: 'GSV kL @ 15 °C', rows: [['Nominated quantity', 21964, 'Nomination NOM-2609-311'], ['Vessel figures — bill of lading (load port)', 21987, 'B/L 0931-07'], ['Vessel figures — arrival ullage, VEF applied', 21951, 'Ullage report UR-0931'], ['Shore meter FM-01', 21929, 'Meter ticket MT-FM01-77120'], ['Shore tank T-10 (closing − opening gauge)', 21926, 'Gauge GG-T10-1005']], ref: 3 } },
  { id: 'TRF-PLM-26-0422', term: 'PLM', type: 'Ship-to-shore', code: 'R92', vessel: 'MT Nusa Bahari', voyage: 'V.1207', berth: 'Jetty 1', arm: 'MLA-1', meter: 'FM-01', comp: 'COT 2P / 2S / 4P / 4S', dst: 'T-03', planned: 14936, recv: 0, flow: null, start: 1680, arrive: 1560, pauses: [], state: 'Scheduled', batch: 'PLM-R92-2610-024' },
  { id: 'TRF-PLM-26-0420', term: 'PLM', type: 'Truck dispatch', truck: 24, code: 'R92', src: 'T-01', dst: 'Gantry bays 1–4', node: 'gantry', pump: 'P-01', planned: 2183, flow: 126, start: 360, pauses: [], state: 'In progress' },
  { id: 'TRF-PLM-26-0423', term: 'PLM', type: 'Truck dispatch', truck: 24, code: 'R90', src: 'T-05', dst: 'Gantry bays 5–6', node: 'gantry', pump: 'P-02', planned: 1843, flow: 104, start: 360, pauses: [], state: 'In progress' },
  { id: 'TRF-PLM-26-0424', term: 'PLM', type: 'Truck dispatch', truck: 32, code: 'B40', src: 'T-11', dst: 'Gantry bays 7–8', node: 'gantry', pump: 'P-02', planned: 2903, flow: 171, start: 360, pauses: [], state: 'In progress' },
  { id: 'BLD-PLM-2610-007', term: 'PLM', type: 'Inline blend', code: 'B40', src: 'T-09 + T-16', srcs: [['T-09', 0.6], ['T-16', 0.4]], dst: 'T-12', pump: 'P-04', planned: 6120, recv: 4011, flow: 554, start: 431, pauses: [], state: 'In progress' },
  { id: 'TRF-SBY-26-0233', term: 'SBY', type: 'Ship-to-shore', code: 'B0', vessel: 'MT Wira Samudra', voyage: 'V.1120', berth: 'Berth 1', arm: 'MLA-1', meter: 'FM-01', comp: 'COT 1P / 1S / 3C', dst: 'T-11', planned: 13846, recv: 6417, flow: 0, start: 540, arrive: 300, pauses: [[810, null, 'Vessel ballast operation']], state: 'Paused', press: 0.4, temp: 30.2, dens: 838.9, batch: 'SBY-B0-2610-011', vesselPress: 0.0, vesselTemp: 30.5 },
  { id: 'TRF-SBY-26-0236', term: 'SBY', type: 'Truck dispatch', truck: 16, code: 'R92', src: 'T-02', dst: 'Gantry bays 1–3', node: 'gantry', pump: 'P-01', planned: 1500, flow: 118, start: 360, pauses: [], state: 'In progress' },
  { id: 'TRF-UPG-26-0102', term: 'UPG', type: 'Ship-to-shore', code: 'B40', vessel: 'MT Lintas Celebes', voyage: 'V.0447', berth: 'Berth 1', arm: 'MLA-1', meter: 'FM-01', comp: 'COT 2P / 2S', dst: 'T-08', planned: 9472, recv: 3108, flow: 817, start: 630, arrive: 420, pauses: [], state: 'In progress', press: 5.9, temp: 30.9, dens: 855.6, batch: 'UPG-B40-2610-008', vesselPress: 8.1, vesselTemp: 31.0 },
  { id: 'TRF-BIK-26-0077', term: 'BIK', type: 'Ship-to-shore', code: 'R92', vessel: 'MT Teluk Cendana', voyage: 'V.0215', berth: 'Berth 1', arm: 'MLA-1', meter: 'FM-01', comp: 'COT 1P / 1S', dst: 'T-02', planned: 3812, recv: 0, flow: null, start: 1080, arrive: 360, pauses: [], state: 'Delayed', batch: 'BIK-R92-2610-003' },
  { id: 'TRF-BOY-26-0058', term: 'BOY', type: 'Pipeline receipt', code: 'R92', src: 'Pipeline', dst: 'T-02', planned: 4036, recv: 2377, flow: 308, start: 400, pauses: [], state: 'In progress' },
  { id: 'TRF-SMB-26-0144', term: 'SMB', type: 'Ship-to-shore', code: 'R92', vessel: 'MT Kirana Bahari', voyage: 'V.0388', berth: 'Berth 2', arm: 'MLA-2', meter: 'FM-02', comp: 'COT 1–6 P/S', dst: 'T-03', planned: 29874, recv: 17236, flow: null, lastFlow: 2206, meterLost: 832, start: 360, arrive: 60, pauses: [], state: 'In progress', press: 7.1, temp: 31.0, dens: 735.8, batch: 'SMB-R92-2610-005', vesselPress: 9.6, vesselTemp: 31.2 },
  { id: 'TRF-PNJ-26-0201', term: 'PNJ', type: 'Truck dispatch', truck: 16, code: 'B40', src: 'T-07', dst: 'Gantry bays 1–2', node: 'gantry', pump: 'P-01', planned: 1291, flow: 88, start: 360, pauses: [], state: 'In progress' },
  { id: 'TRF-PLJ-26-0310', term: 'PLJ', type: 'Truck dispatch', truck: 16, code: 'R92', src: 'T-05', dst: 'Gantry bays 1–3', node: 'gantry', pump: 'P-01', planned: 1689, flow: 112, start: 360, pauses: [], state: 'In progress' },
  { id: 'TRF-JUA-26-0540', term: 'JUA', type: 'Pipeline receipt', code: 'J2', src: 'Pipeline', dst: 'T-02', planned: 2418, recv: 1507, flow: 238, start: 480, pauses: [], state: 'In progress' },
  { id: 'TRF-CGK-26-1188', term: 'CGK', type: 'Hydrant dispatch', code: 'J2', src: 'T-01', dst: 'Hydrant network', node: 'hydrant', pump: 'P-01', planned: 3642, flow: 412, start: 300, pauses: [], state: 'In progress' },
  { id: 'TRF-DPS-26-0610', term: 'DPS', type: 'Hydrant dispatch', code: 'J2', src: 'T-02', dst: 'Hydrant network', node: 'hydrant', pump: 'P-01', planned: 2388, flow: 277, start: 300, pauses: [], state: 'In progress' },
  { id: 'TRF-KNO-26-0233', term: 'KNO', type: 'Hydrant dispatch', code: 'J2', src: 'T-01', dst: 'Hydrant network', node: 'hydrant', pump: 'P-01', planned: 1296, flow: 158, start: 300, pauses: [], state: 'In progress' },
  { id: 'TRF-BLG-26-0091', term: 'BLG', type: 'Pipeline dispatch', code: 'J2', src: 'T-02', dst: 'Pipeline to AFT Soekarno-Hatta', node: 'pipeout', pump: 'P-02', planned: 6042, flow: 348, start: 240, pauses: [], state: 'In progress' },
  { id: 'TRF-VPK-26-0815', term: 'VPK', type: 'Ship-to-shore', code: 'R95', vessel: 'MT Sunda Mulia', voyage: 'V.0912', berth: 'Berth 2', arm: 'MLA-2', meter: 'FM-02', comp: 'COT 2P / 2S', dst: 'T-05', planned: 7463, recv: 2046, flow: 687, start: 690, arrive: 480, pauses: [], state: 'In progress', press: 5.4, temp: 31.1, dens: 741.3, batch: 'VPK-R95-2610-004', vesselPress: 7.6, vesselTemp: 31.3 },
  { id: 'TRF-VPK-26-0817', term: 'VPK', type: 'Truck dispatch', truck: 24, code: 'B0', src: 'T-09', dst: 'Gantry bays 1–2, 4–6', node: 'gantry', pump: 'P-01', planned: 1971, flow: 139, start: 360, pauses: [], state: 'In progress' },
];
// run variation: the story's movements keep their roles, but every run has its own quantities, progress and rates
{ const rr = rng(hash('trf|' + ANCHOR));
  TRANSFERS.forEach(tr => { const f = 0.8 + rr() * 0.45, g = 0.75 + rr() * 0.5, h2 = 0.86 + rr() * 0.28;
    const share = tr.recv != null && tr.planned ? tr.recv / tr.planned : null;
    tr.planned = Math.round(tr.planned * f);
    if (share != null) tr.recv = Math.round((tr.state === 'Completed' ? 0.9975 + rr() * 0.002 : Math.min(0.94, share * g)) * tr.planned);
    if (tr.recon && tr.recon.rows) tr.recon.rows.forEach(row => { if (typeof row[1] === 'number') row[1] = Math.round(row[1] * f); });
    if (tr.flow) tr.flow = Math.round(tr.flow * h2); });
}
export function overlap(a, b, c, d) { return Math.max(0, Math.min(b, d) - Math.max(a, c)); }
export function pumpMins(tr, a, b) {
  const s = tr.start, e = tr.end != null ? tr.end : NOW;
  let m = overlap(a, b, s, e);
  (tr.pauses || []).forEach(([p, q]) => { m -= overlap(a, b, Math.max(p, s), q == null ? e : Math.min(q, e)); });
  return Math.max(0, m);
}
export const srcsOf = tr => tr.srcs || (tr.src && tr.src.startsWith('T-') ? [[tr.src, 1]] : []);
export function derive(tr) {
  if (tr.truck) { tr.truckN = tr.planned / tr.truck; tr.trucksDone = tr.recv / tr.truck; tr.trucksH = (tr.flow || 0) / tr.truck; }
  const pm = pumpMins(tr, -1e9, 1e9);
  tr.avgRate = pm > 0 ? tr.recv / pm * 60 : 0;
  tr.remaining = Math.max(0, tr.planned - tr.recv);
  tr.active = ['In progress', 'Paused'].includes(tr.state);
  tr.pumpMin = pm;
  const flowKnown = tr.state === 'In progress' && tr.flow > 0;
  tr.etaMin = flowKnown ? NOW + Math.max(0, tr.planned - tr.qty) / tr.flow * 60 : null;
  tr.marine = tr.type === 'Ship-to-shore';
}
// tank status for a running or paused transfer
export function mark(tr) {
  const t = term(tr.term); if (!t || !tr.active) return;
  const blend = tr.type.includes('blend');
  const dst = t.tanks.find(k => k.id === tr.dst);
  if (dst) { dst.status = blend ? 'Blending' : (tr.state === 'Paused' ? 'Receiving · paused' : 'Receiving'); dst.activity = { ref: tr.id, kind: 'receipt' }; }
  srcsOf(tr).forEach(([sid]) => { const k = t.tanks.find(x => x.id === sid); if (k) { k.status = blend ? 'Blending' : 'Dispatching'; k.activity = { ref: tr.id, kind: 'dispatch' }; } });
}
// a story parcel bigger than its (resized) real tank is cut to fit, flow and timing kept
TRANSFERS.forEach(tr => { const t = term(tr.term), k = t && t.tanks.find(x => x.id === tr.dst); if (!k || !k.sized) return;
  const lim = k.moc * 0.8 - k.heel; if (!(tr.planned > lim)) return; const g = lim / tr.planned;
  ['planned', 'recv'].forEach(f => { if (tr[f] != null) tr[f] = Math.round(tr[f] * g); }); });
TRANSFERS.forEach(tr => {
  if (tr.recv == null) tr.recv = tr.truck ? Math.floor(tr.flow * Math.max(0, NOW - tr.start) / 60 / tr.truck) * tr.truck : Math.round(tr.flow * Math.max(0, NOW - tr.start) / 60);
  tr.qty = tr.truck ? tr.flow * Math.max(0, NOW - tr.start) / 60 : tr.recv; // quantity moved; for trucks recv counts completed loads only
  if (tr.truck) tr.planned = Math.ceil(tr.planned / tr.truck) * tr.truck;
  if (tr.state === 'In progress' && tr.flow > 0) tr.flow0 = tr.flow;
  derive(tr);
});
export function flowText(tr) { if (tr.flow == null) return null; return tr.truck ? `${fmt(tr.flow)} kL/h · ≈ ${tr.trucksH.toFixed(1)} trucks/h` : `${fmt(tr.flow)} kL/h`; }
export function moved(tr, a, b) { if (tr.start >= NOW && tr.state !== 'Completed') return 0; return tr.avgRate * pumpMins(tr, a, b) / 60; }

// apply transfer activity to tanks, keep capacities consistent
TRANSFERS.forEach(tr => {
  const t = term(tr.term); if (!t || !tr.active) return;
  const dst = t.tanks.find(k => k.id === tr.dst);
  if (dst && tr.term !== 'PLM') { const maxVol = dst.moc - tr.remaining - 400; const opening = Math.max(dst.heel + 600, Math.min(dst.vol - tr.recv, maxVol - tr.recv)); dst.vol = Math.round(opening + tr.recv); dst.q = tr.marine ? 'Awaiting test results' : dst.q; if (tr.marine) dst.batch = tr.batch; }
  srcsOf(tr).forEach(([sid]) => { const k = t.tanks.find(x => x.id === sid); if (k && tr.term !== 'PLM' && k.vol < k.heel + 3000) k.vol = Math.round(Math.min(k.moc - 250, k.heel + 3127 + tr.recv)); });
  mark(tr);
});
// a few deterministic holds outside PLM
[['PLJ', 'T-04', 'On hold'], ['BLG', 'T-04', 'Awaiting test results']].forEach(([a, b, q]) => { const k = tank(a, b); if (k) k.q = q; });
{ const k = tank('PLJ', 'T-09'); if (k) k.water = 21; }
{ const k = tank('DPS', 'T-04'); if (k) k.batch = 'DPS-J53-2610-004'; }
{ const k = tank('BLG', 'T-04'); if (k) k.batch = 'BLD-BLG-2610-004'; }
{ const k = tank('PLJ', 'T-04'); if (k) k.batch = 'BLD-PLJ-2610-011'; }

export function tankFlows(k) {
  const out = [];
  TRANSFERS.filter(tr => tr.term === k.term && !tr.ext).forEach(tr => { // superhub vessel records move tanks through LATE.HUB.flow
    if (tr.dst === k.id) out.push({ tr, sign: 1, share: 1 });
    srcsOf(tr).forEach(([sid, sh]) => { if (sid === k.id) out.push({ tr, sign: -1, share: sh }); });
  });
  return out;
}
export const ADJ = { 'PLM:T-08': -6, 'PLM:T-14': 3, 'SBY:T-03': -4, 'VPK:T-02': 5 };
export function movements(k, a, b) {
  let rec = 0, dis = 0;
  tankFlows(k).forEach(f => { const v = moved(f.tr, a, b) * f.share; if (f.sign > 0) rec += v; else dis += v; });
  if (LATE.HUB.id && k.term === LATE.HUB.id) { const f = LATE.HUB.flow(k.id, a, b); rec += f.rec; dis += f.dis; }
  const adj = (a <= 0 && b >= 600) ? (ADJ[k.term + ':' + k.id] || 0) : 0;
  rec = Math.round(rec); dis = Math.round(dis);
  return { open: k.vol - rec + dis - adj, rec, dis, adj, close: k.vol };
}
export function volAt(k, t) { let v = k.vol; tankFlows(k).forEach(f => { v -= f.sign * f.share * moved(f.tr, t, NOW); }); if (LATE.HUB.id && k.term === LATE.HUB.id) { const f = LATE.HUB.flow(k.id, t, NOW); v -= f.rec - f.dis; } return v; }
export function tankHistory(k, hours = 24, step = 30) {
  const pts = [], seed = hash(k.term + k.id + 'h');
  const area = Math.PI / 4 * k.diam * k.diam;
  const ts = []; for (let t = grid(NOW - hours * 60, step); t < NOW; t += step) ts.push(t); ts.push(NOW);
  ts.forEach(t => {
    const v = volAt(k, t);
    const lvl = v / area * 1000;
    let temp = k.temp0 - diurnal(REF) + diurnal(t) + (rng(seed ^ Math.round(t))() - 0.5) * 0.12;
    if (k.tempSrc === 'unavailable' && t > 190) temp = null;
    pts.push({ t, v, lvl, temp: temp == null ? null : +temp.toFixed(2) });
  });
  return pts;
}
export function stock(k) {
  const total = k.vol, oos = k.status === 'Out of service';
  const usable = oos ? 0 : Math.max(0, total - k.heel);
  const held = k.q !== 'Released' ? usable : 0;
  const reserved = Math.min(k.reserved || 0, usable - held);
  const avail = usable - held - reserved;
  const rx = (oos || k.q === 'On hold') ? 0 : Math.max(0, k.moc - total);
  const area = Math.PI / 4 * k.diam * k.diam;
  return { total, usable, held, reserved, avail, rx, unp: total - usable, fill: total / k.nominal, level: total / area * 1000, hlaLevel: k.hla / area * 1000 };
}
export function vcf(code, temp) { const f = prod(code).fam; const a = f === 'Gasoline' || code === 'NAP' || code === 'HOMC' ? 0.00120 : f === 'Aviation' || code === 'HEFA' || code === 'JFC' ? 0.00095 : 0.00082; return 1 - a * (temp - 15); }
