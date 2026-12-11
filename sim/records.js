// Exceptions, equipment, blending, quality and scheduling records.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import * as SH from '../superhub.js';
import { LATE, NOW, day, hhmm, seeded, tm } from './clock.js?v=42';
import { prod, term } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { berthWindow } from './berth.js?v=42';
import { berthClosures } from './weather.js?v=42';
// ── Exceptions ─────────────────────────────────────────────────────────
export const EXCEPTIONS = [
  { id: 'EX-3107', sev: 'attention', term: 'BIK', asset: 'Berth 1', what: 'Berth closed for swell — vessel holding at anchorage', since: 462, op: 'Receipt TRF-BIK-26-0077 · MT Teluk Cendana delayed', owner: 'D. Rumbewas · Marine supervisor', status: 'Acknowledged', ack: { by: 'D. Rumbewas', at: 470 }, res: null },
  { id: 'EX-3109', sev: 'attention', term: 'PLM', asset: 'T-13', what: 'High level — 27,953 kL above high-level alarm 27,750 kL', since: 618, op: 'Further receipts into T-13 blocked', owner: 'R. Hakim · Shift supervisor', status: 'Acknowledged', ack: { by: 'R. Hakim', at: 626 }, res: null },
  { id: 'EX-3112', sev: 'attention', term: 'PLM', asset: 'TT-108 · T-08', what: 'Temperature probe fault — manual dip temperature in use', since: 190, op: `T-08 corrected volume based on ${hhmm(360)} manual temperature`, owner: 'Instrument technician on call', status: 'In progress', ack: { by: 'R. Hakim', at: 204 }, res: null },
  { id: 'EX-3117', sev: 'attention', term: 'SMB', asset: 'FM-02 · Berth 2 line', what: 'Flow meter FM-02 not reporting — tank gauging used for progress', since: 832, op: 'TRF-SMB-26-0144 · completion estimate unavailable', owner: 'Control room · SMB', status: 'Open', ack: null, res: null },
  { id: 'EX-3085', sev: 'attention', term: 'PLM', asset: 'MT Sanggar Lestari', what: 'Vessel cargo pump trip — transfer paused 55 min', since: 580, op: 'TRF-PLM-26-0418', owner: 'Loading master · Jetty 2', status: 'Resolved', ack: { by: 'R. Hakim', at: 584 }, res: { by: 'R. Hakim', at: 640, note: `Vessel pump restarted; transfer resumed ${tm(635)}.` } },
];
export const SEV = { critical: { label: 'Critical', rank: 0 }, attention: { label: 'Attention', rank: 1 }, info: { label: 'Advisory', rank: 2 } };

// ── Maintenance ────────────────────────────────────────────────────────
// Work orders that take a tank or a pump out of service. The engine plans them per terminal at the start of every run
// (seeded from the run) and steps them at slot boundaries: planned → in progress (equipment out of service) → completed.
// { id, term, kind: 'tank' | 'pump', asset, scope, start, end, state, planned0? }
export const MAINT = [];
export const maintFor = (tid, asset) => MAINT.filter(w => w.term === tid && (asset == null || w.asset === asset)).sort((a, b) => a.start - b.start);
export const activeWO = (tid, asset) => MAINT.find(w => w.term === tid && w.asset === asset && w.state === 'In progress');
// the work order line shown wherever the equipment's status is shown
export function woNote(w) {
  const tz = (term(w.term) || {}).tz || 'WIB';
  if (w.state === 'In progress') return `${w.id} · ${w.scope} · returns ${tm(w.end, tz, { date: true })}`;
  if (w.state === 'Planned') return `${w.id} · ${w.scope} · out of service ${tm(Math.max(w.start, NOW), tz, { date: true })} to ${tm(w.end, tz, { date: true })}`;
  return `${w.id} · ${w.scope} · completed ${tm(w.end, tz, { date: true })}`;
}
export const pumpCount = t => t.kind.startsWith('Aviation') ? 2 : t.tanks.length > 10 ? 4 : 3;

// ── Equipment ──────────────────────────────────────────────────────────
export const M = (k, v, u, src = 'M') => ({ k, v, u, src });
export function equipment(t) {
  const E = [];
  const pumps = pumpCount(t);
  E.push({ id: 'M-01', type: 'Manifold', name: 'Receipt manifold', status: 'In service', material: 'Carbon steel, ANSI 150 (configurable)', readings: [M('Header pressure', 4.6, 'bar(g)'), M('Valve line-up', 'Verified ' + tm(270, t.tz, { tz: false }), '', 'C')], note: 'MOV-101…116 tank inlet valves' });
  E.push({ id: 'M-02', type: 'Manifold', name: 'Dispatch manifold', status: 'In service', material: 'Carbon steel, ANSI 150 (configurable)', readings: [M('Header pressure', 3.1, 'bar(g)')] });
  (t.marine || []).forEach((b, i) => E.push({ id: 'MLA-' + (i + 1), type: 'Marine loading arm', name: b + ' loading arm', status: 'In service', material: '12" arm, stainless swivels (configurable)', readings: [M('Arm envelope', 'Within limits', '', 'M')] }));
  const nm = t.marine ? t.marine.length : 1;
  for (let i = 1; i <= nm; i++) E.push({ id: 'FM-0' + i, type: 'Flow meter', name: (t.marine ? t.marine[i - 1] : 'Receipt') + ' meter skid', status: 'In service', material: 'Turbine meter, prover connection', readings: [M('Last proving', day(NOW - 7 * 1440, t.tz, true), '', 'C'), M('Meter factor', 1.0012, '', 'C')] });
  for (let i = 1; i <= pumps; i++) E.push({ id: 'P-0' + i, type: 'Pump', name: 'Transfer pump ' + i, status: 'Standby', material: 'Centrifugal, ductile iron casing (configurable)', readings: [M('Discharge pressure', null, 'bar(g)'), M('Motor current', null, 'A'), M('Vibration', null, 'mm/s')] });
  if (t.truck) E.push({ id: 'GTY', type: 'Gantry', name: `Truck loading gantry · ${t.truck} bays`, status: 'In service', readings: [M('Bays in service', t.id === 'VPK' ? t.truck - 1 : t.truck, 'bays', 'M')] });
  if (t.hydrant) E.push({ id: 'HYD', type: 'Hydrant', name: 'Hydrant network supply', status: 'In service', readings: [M('Hydrant pressure', 8.4, 'bar(g)')] });
  if (t.blend) E.push({ id: 'BS-1', type: 'Blend skid', name: `${t.blend.mode} blend skid`, status: 'In service', material: 'Ratio controller, 2 component meters', readings: [M('Controller mode', 'Ratio control', '', 'M')] });
  if (t.pipeOut) E.push({ id: 'PL-OUT', type: 'Pipeline', name: t.pipeOut, status: 'In service', readings: [M('Line pressure', 22.5, 'bar(g)')] });
  if (t.pipeIn) E.push({ id: 'PL-IN', type: 'Pipeline', name: t.pipeIn, status: 'In service', readings: [M('Inlet pressure', 5.2, 'bar(g)')] });
  // ancillary and utility plant drawn on the schematic (figures are simulated, seeded per terminal)
  const r = seeded('eq:' + t.id), rv = (a, b, dp = 1) => +(a + r() * (b - a)).toFixed(dp);
  if (t.pipeIn && !/Road/.test(t.pipeIn)) E.push({ id: 'PR-1', type: 'Pig receiver', name: 'Pipeline pig receiver', status: 'In service', material: 'Quick-opening closure, interlocked vent and drain', readings: [M('Trap pressure', 0, 'bar(g)'), M('Last pig run', day(NOW - Math.round(rv(6, 20, 0)) * 1440, t.tz, true), '', 'C')] });
  if (t.pipeOut) E.push({ id: 'PL-1', type: 'Pig launcher', name: 'Pipeline pig launcher', status: 'In service', material: 'Quick-opening closure, interlocked vent and drain', readings: [M('Trap pressure', 0, 'bar(g)'), M('Last pig run', day(NOW - Math.round(rv(4, 14, 0)) * 1440, t.tz, true), '', 'C')] });
  if (t.marine || (t.pipeIn && !/Road/.test(t.pipeIn))) E.push({ id: 'PV-1', type: 'Meter prover', name: 'Bidirectional meter prover', status: 'In service', material: 'Ball prover, water-draw calibrated', readings: [M('Last proving run', day(NOW - 7 * 1440, t.tz, true), '', 'C'), M('Repeatability', rv(0.01, 0.04, 3), '%', 'C')] });
  if (t.truck) {
    const loading = TRANSFERS.some(tr => tr.term === t.id && tr.node === 'gantry' && tr.state === 'In progress');
    E.push({ id: 'VRU-1', type: 'Vapour recovery unit', name: 'Vapour recovery unit', status: loading ? 'Running' : 'Standby', material: 'Activated carbon, two beds with vacuum regeneration and absorber', readings: [M('Recovery efficiency', loading ? rv(98.6, 99.6) : null, '%'), M('Outlet VOC', loading ? rv(2.1, 6.8) : null, 'g/m³'), M('Bed on line', r() < 0.5 ? 'A' : 'B', '', 'M')], note: 'Limit 10 g/m³ VOC at the outlet' });
    E.push({ id: 'ADD-1', type: 'Additive injection', name: 'Additive injection skid', status: loading ? 'Running' : 'Standby', material: 'Piston injectors per bay, stainless', readings: [M('Additive tank level', rv(38, 86, 0), '%'), M('Dose rate', rv(250, 400, 0), 'ppm')] });
  }
  if (t.hydrant) {
    E.push({ id: 'FWS-1', type: 'Filter water separator', name: 'Filter water separator 1', status: 'Running', material: 'EI 1581 coalescer and separator elements', readings: [M('Differential pressure', rv(0.35, 0.7, 2), 'bar'), M('Water slug valve', 'Closed', '', 'M')], note: 'Change elements at 1.0 bar differential pressure' });
    E.push({ id: 'FWS-2', type: 'Filter water separator', name: 'Filter water separator 2', status: 'Standby', material: 'EI 1581 coalescer and separator elements', readings: [M('Differential pressure', rv(0.1, 0.3, 2), 'bar'), M('Last membrane test', day(NOW - 3 * 1440, t.tz, true), '', 'C')] });
    E.push({ id: 'MF-1', type: 'Microfilter', name: 'Microfilter', status: 'Running', material: 'EI 1590 microfilter elements', readings: [M('Differential pressure', rv(0.08, 0.35, 2), 'bar')], note: 'Downstream of the filter water separators, before the hydrant' });
  }
  E.push({ id: 'FW-1', type: 'Fire water', name: 'Fire water tank and pumps', status: 'In service', material: 'Jockey, electric main and diesel standby pumps', readings: [M('Fire water tank level', rv(88, 98, 0), '%'), M('Ring main pressure', rv(7.6, 8.8), 'bar(g)'), M('Diesel pump weekly test', day(NOW - Math.round(rv(1, 6, 0)) * 1440, t.tz, true), '', 'C')] });
  E.push({ id: 'FOAM-1', type: 'Foam system', name: 'Foam concentrate tank', status: 'In service', material: '3% AFFF, balanced-pressure proportioner', readings: [M('Concentrate level', rv(80, 96, 0), '%')] });
  E.push({ id: 'OWS-1', type: 'Oily water separator', name: 'Oily water separator', status: 'In service', material: 'Plate-pack gravity separator', readings: [M('Oil in water, outlet', rv(4, 12, 0), 'mg/L')], note: 'Discharge limit 15 mg/L' });
  E.push({ id: 'SLOP-1', type: 'Slop tank', name: 'Slop and recovered product tank', status: 'In service', material: 'Underground, double-walled', readings: [M('Level', rv(18, 62, 0), '%')] });
  // running pumps from transfers
  TRANSFERS.filter(tr => tr.term === t.id && tr.active && tr.pump).forEach(tr => { const p = E.find(e => e.id === tr.pump); if (p) { p.status = tr.state === 'Paused' ? 'Standby' : 'Running'; p.duty = (p.duty ? p.duty + ' · ' : '') + tr.id; p.readings = [M('Flow', tr.flow, 'kL/h'), M('Discharge pressure', +(5.4 + (tr.flow % 7) / 3).toFixed(1), 'bar(g)'), M('Motor current', Math.round(28 + tr.flow / 12), 'A'), M('Vibration', +(1.6 + (tr.flow % 5) / 10).toFixed(1), 'mm/s')]; } });
  // pump work orders: an open one takes the pump out of service (isolated, no readings); a planned one shows on its note
  E.filter(e => e.type === 'Pump').forEach(p => {
    const ws = maintFor(t.id, p.id).filter(w => w.state !== 'Completed'), w = ws.find(x => x.state === 'In progress') || ws[0]; if (!w) return;
    p.note = woNote(w); p.wo = w.id;
    if (w.state === 'In progress') Object.assign(p, { status: 'Out of service', duty: null, readings: [M('Discharge pressure', 0, 'bar(g)'), M('Motor current', 0, 'A'), M('Isolation', 'Locked out · ' + w.id, '', 'M')] });
  });
  // receipt meters and the blend skid follow the live transfers
  TRANSFERS.filter(tr => tr.term === t.id && tr.state === 'In progress' && tr.meter).forEach(tr => { const fm = E.find(e => e.id === tr.meter); if (!fm) return; if (tr.meterLost != null) { fm.status = 'Comms lost'; fm.readings.unshift(M('Flow', null, 'kL/h', 'U')); } else { fm.status = 'Running'; fm.readings.unshift(M('Flow', tr.flow, 'kL/h')); } });
  const bs = E.find(e => e.id === 'BS-1'), blend = BLENDS.find(b => b.term === t.id && b.state === 'In progress'); if (bs && blend) { bs.status = 'Running'; bs.duty = blend.id; }
  return E;
}

// ── Blending ───────────────────────────────────────────────────────────
export const RECIPES = {
  B40: { comps: [['B0', 59.6], ['FAME', 40.4]], tol: 0.5, note: 'FAME content is calculated from recipe volumes. Final FAME content requires laboratory confirmation.', props: [['FAME content', '%v/v', 'calc'], ['Density @ 15 °C', 'kg/m³', null], ['Cetane number', '—', null], ['Oxidation stability', 'h', null]] },
  R92: { comps: [['NAP', 37.4], ['HOMC', 62.6]], tol: 1.0, note: 'RON does not blend linearly; no validated octane model is configured.', props: [['Research octane number', 'RON', null], ['Density @ 15 °C', 'kg/m³', null], ['RVP', 'kPa', null], ['Distillation E70', '%v/v', null]] },
  R95: { comps: [['R92', 53.9], ['HOMC', 46.1]], tol: 1.0, note: 'RON does not blend linearly; no validated octane model is configured.', props: [['Research octane number', 'RON', null], ['Density @ 15 °C', 'kg/m³', null], ['RVP', 'kPa', null], ['Distillation E70', '%v/v', null]] },
  R98: { comps: [['R95', 41.7], ['HOMC', 58.3]], tol: 1.0, note: 'RON does not blend linearly; no validated octane model is configured.', props: [['Research octane number', 'RON', null], ['Density @ 15 °C', 'kg/m³', null], ['RVP', 'kPa', null]] },
  J2: { comps: [['JFC', 97.96], ['HEFA', 2.04]], tol: 0.1, note: 'Synthetic component share is a recipe quantity only. Release depends on component certificates, blend certificate and laboratory results.', props: [['Synthetic component share', '%v/v', 'calc'], ['Density @ 15 °C', 'kg/m³', null], ['Freezing point', '°C', null], ['Flash point', '°C', null], ['Thermal stability (JFTOT)', '—', null]] },
  J53: { comps: [['JFC', 94.62], ['HEFA', 5.38]], tol: 0.1, note: 'Synthetic component share is a recipe quantity only. Release depends on component certificates, blend certificate and laboratory results.', props: [['Synthetic component share', '%v/v', 'calc'], ['Density @ 15 °C', 'kg/m³', null], ['Freezing point', '°C', null], ['Flash point', '°C', null], ['Thermal stability (JFTOT)', '—', null]] },
};
// recipes that use finished grades as blend stock, for terminals without refinery components
export const ALT = {
  R95: { ...RECIPES.R95, comps: [['R92', 50.0], ['R98', 50.0]] },
  J53: { ...RECIPES.J53, comps: [['J2', 96.6], ['HEFA', 3.4]] }, // Jet A-1 2 % bio topped up with HEFA to ≈ 5.3 %
};
export const recipeFor = (t, code) => ((t.alt || []).includes(code) && ALT[code]) || RECIPES[code] || SH.RECIPES[code];
export const BIO = { FAME: 100, HEFA: 100, B40: 40.4, J2: 2.04, J53: 5.38 };
export const bioShare = code => BIO[code] || 0; // bio or synthetic share of a blend stock, % v/v
export const BLENDS = [
  { id: 'BLD-PLM-2610-008', term: 'PLM', code: 'B40', mode: 'Inline', state: 'Draft', target: 5840, dst: 'T-11', comps: [{ c: 'B0', tank: 'T-09', qty: 3481 }, { c: 'FAME', tank: 'T-16', qty: 2359 }], rate: 554, created: `R. Hakim · ${tm(785, 'WIB', { date: true })}` },
  { id: 'BLD-PLM-2610-007', term: 'PLM', code: 'B40', mode: 'Inline', state: 'In progress', target: 6120, dst: 'T-12', comps: [{ c: 'B0', tank: 'T-09', qty: 3648, done: 2394, flow: 331 }, { c: 'FAME', tank: 'T-16', qty: 2472, done: 1617, flow: 223 }], rate: 554, start: 431, sample: 'S-PLM-261005-036' },
  { id: 'BLD-PLM-2610-006', term: 'PLM', code: 'B40', mode: 'Inline', state: 'Awaiting test results', target: 5962, dst: 'T-13', comps: [{ c: 'B0', tank: 'T-09', qty: 3553 }, { c: 'FAME', tank: 'T-16', qty: 2409 }], start: -760, end: -110, sample: 'S-PLM-261004-077' },
  { id: 'BLD-PLM-2610-005', term: 'PLM', code: 'B40', mode: 'Inline', state: 'Released', target: 6973, dst: 'T-11', comps: [{ c: 'B0', tank: 'T-10', qty: 4156 }, { c: 'FAME', tank: 'T-16', qty: 2817 }], start: -3300, end: -2540, sample: 'S-PLM-261003-041' },
  { id: 'BLD-PLJ-2610-012', term: 'PLJ', code: 'R95', mode: 'Batch', state: 'Draft', target: 3962, dst: 'T-07', comps: [{ c: 'R92', tank: 'T-06', qty: 2136 }, { c: 'HOMC', tank: 'T-09', qty: 1826 }], rate: 612 },
  { id: 'BLD-PLJ-2610-011', term: 'PLJ', code: 'R98', mode: 'Batch', state: 'On hold', target: 2486, dst: 'T-04', comps: [{ c: 'R95', tank: 'T-07', qty: 1037 }, { c: 'HOMC', tank: 'T-09', qty: 1449 }], start: -900, end: -560, sample: 'S-PLJ-261004-021' },
  { id: 'BLD-BLG-2610-005', term: 'BLG', code: 'J2', mode: 'Batch', state: 'Draft', target: 9842, dst: 'T-03', comps: [{ c: 'JFC', tank: 'T-07', qty: 9641 }, { c: 'HEFA', tank: 'T-06', qty: 201 }], rate: 893 },
  { id: 'BLD-BLG-2610-004', term: 'BLG', code: 'J53', mode: 'Batch', state: 'Awaiting test results', target: 11936, dst: 'T-04', comps: [{ c: 'JFC', tank: 'T-08', qty: 11294 }, { c: 'HEFA', tank: 'T-06', qty: 642 }], start: -1200, end: -380, sample: 'S-BLG-261004-012',
    certs: [['HEFA-SPK component certificate · lot HS-2609-17', 'Received', 'DOC-BLG-5531'], ['Conventional jet refinery certificate · JFC batch 2609-88', 'Received', 'DOC-BLG-5520'], ['Blended batch certificate of analysis', 'Pending', null], ['Release certificate (RCQ)', 'Not issued', null]], pathway: 'HEFA-SPK synthetic blending component · pathway per terminal procedure' },
  { id: 'BLD-SBY-2610-003', term: 'SBY', code: 'B40', mode: 'Inline', state: 'Scheduled', target: 4918, dst: 'T-09', comps: [{ c: 'B0', tank: 'T-11', qty: 2931 }, { c: 'FAME', tank: 'T-12', qty: 1987 }], start: 1500, rate: 517 },
];
export const BLEND_STATES = ['Draft', 'Scheduled', 'In progress', 'Awaiting test results', 'Released', 'On hold'];

// ── Quality ────────────────────────────────────────────────────────────
export const tst = (prop, method, result, unit, spec, status) => ({ prop, method, result, unit, spec, status });
export const SAMPLES = [
  { id: 'S-PLM-261005-031', term: 'PLM', code: 'R92', batch: 'PLM-R92-2610-021', loc: 'T-04 · upper / middle / lower running sample', link: { type: 'tank', id: 'T-04' }, at: 750, status: 'Pending', lab: 'LAB-PLM · job 26-4471', decision: 'Pending', by: null,
    tests: [tst('Appearance', 'Visual', 'Clear & bright', '', 'Clear & bright', 'Passed'), tst('Density @ 15 °C', 'ASTM D4052', 735.6, 'kg/m³', '715 – 770', 'Passed'), tst('Research octane number', 'ASTM D2699', null, 'RON', '≥ 92.0', 'Pending'), tst('Distillation FBP', 'ASTM D86', null, '°C', '≤ 215', 'Pending')] },
  { id: 'S-PLM-261005-024', term: 'PLM', code: 'R92', batch: 'PLM-R92-2610-021', loc: 'MT Sanggar Lestari · COT 3P/3S composite', link: { type: 'transfer', id: 'TRF-PLM-26-0418' }, at: 135, status: 'Passed', lab: 'Load-port CoQ LP-88214 · verified', decision: 'Accepted for discharge', by: { who: 'S. Wulandari · Quality officer', at: 262 },
    tests: [tst('Appearance', 'Visual', 'Clear & bright', '', 'Clear & bright', 'Passed'), tst('Density @ 15 °C', 'ASTM D4052', 735.1, 'kg/m³', '715 – 770', 'Passed'), tst('Research octane number', 'ASTM D2699', 92.4, 'RON', '≥ 92.0', 'Passed')] },
  { id: 'S-PLM-261005-019', term: 'PLM', code: 'B0', batch: 'PLM-B0-2610-006', loc: 'T-10 · post-receipt running sample', link: { type: 'tank', id: 'T-10' }, at: 400, status: 'Pending', lab: 'LAB-PLM · job 26-4468', decision: 'Pending', by: null,
    tests: [tst('Density @ 15 °C', 'ASTM D4052', 838.2, 'kg/m³', '815 – 860', 'Passed'), tst('Sulphur content', 'ASTM D5453', null, 'mg/kg', '≤ 50', 'Pending'), tst('Water content', 'ASTM D6304', null, 'mg/kg', '≤ 200', 'Pending'), tst('FAME content', 'EN 14078', 0.1, '%v/v', '≤ 0.5', 'Passed')] },
  { id: 'S-PLM-261005-036', term: 'PLM', code: 'B40', batch: 'BLD-PLM-2610-007', loc: 'BS-1 outlet · in-process line sample', link: { type: 'blend', id: 'BLD-PLM-2610-007' }, at: 720, status: 'Pending', lab: 'LAB-PLM · job 26-4473', decision: 'Pending', by: null,
    tests: [tst('FAME content', 'EN 14078', null, '%v/v', '39.0 – 41.0', 'Pending'), tst('Density @ 15 °C', 'ASTM D4052', 855.4, 'kg/m³', '840 – 870', 'Passed')] },
  { id: 'S-PLM-261004-077', term: 'PLM', code: 'B40', batch: 'BLD-PLM-2610-006', loc: 'T-13 · upper / middle / lower running sample', link: { type: 'blend', id: 'BLD-PLM-2610-006' }, at: -50, status: 'Missing result', lab: 'LAB-PLM · job 26-4459', decision: 'Pending', by: null,
    tests: [tst('FAME content', 'EN 14078', 40.1, '%v/v', '39.0 – 41.0', 'Passed'), tst('Density @ 15 °C', 'ASTM D4052', 855.0, 'kg/m³', '840 – 870', 'Passed'), tst('Oxidation stability', 'EN 15751', null, 'h', '≥ 35', 'Missing result'), tst('Water content', 'ASTM D6304', 182, 'mg/kg', '≤ 350', 'Passed')] },
  { id: 'S-PLM-261004-062', term: 'PLM', code: 'R90', batch: 'PLM-R90-2610-002', loc: 'T-07 · upper / middle / lower running sample', link: { type: 'tank', id: 'T-07' }, at: -340, status: 'Failed', lab: 'LAB-PLM · job 26-4450', decision: 'On hold', by: { who: 'S. Wulandari · Quality officer', at: -322 },
    tests: [tst('Research octane number', 'ASTM D2699', 89.6, 'RON', '≥ 90.0', 'Failed'), tst('Density @ 15 °C', 'ASTM D4052', 727.4, 'kg/m³', '715 – 770', 'Passed'), tst('Distillation FBP', 'ASTM D86', 204, '°C', '≤ 215', 'Passed')] },
  { id: 'S-PLM-261003-041', term: 'PLM', code: 'B40', batch: 'BLD-PLM-2610-005', loc: 'T-11 · upper / middle / lower running sample', link: { type: 'blend', id: 'BLD-PLM-2610-005' }, at: -2400, status: 'Passed', lab: 'LAB-PLM · job 26-4402', decision: 'Released', by: { who: 'S. Wulandari · Quality officer', at: -1875 },
    tests: [tst('FAME content', 'EN 14078', 39.8, '%v/v', '39.0 – 41.0', 'Passed'), tst('Density @ 15 °C', 'ASTM D4052', 854.6, 'kg/m³', '840 – 870', 'Passed'), tst('Oxidation stability', 'EN 15751', 41, 'h', '≥ 35', 'Passed')] },
  { id: 'S-BLG-261004-012', term: 'BLG', code: 'J53', batch: 'BLD-BLG-2610-004', loc: 'T-04 · upper / middle / lower running sample', link: { type: 'blend', id: 'BLD-BLG-2610-004' }, at: -300, status: 'Pending', lab: 'LAB-BLG · job 26-1188', decision: 'Pending', by: null,
    tests: [tst('Density @ 15 °C', 'ASTM D4052', 797.3, 'kg/m³', '775 – 840', 'Passed'), tst('Flash point', 'IP 170', 42.5, '°C', '≥ 38', 'Passed'), tst('Freezing point', 'ASTM D5972', null, '°C', '≤ −47', 'Pending'), tst('Thermal stability (JFTOT)', 'ASTM D3241', null, '—', 'Pass', 'Pending')] },
  { id: 'S-DPS-261004-009', term: 'DPS', code: 'J53', batch: 'DPS-J53-2610-004', loc: 'T-04 · composite', link: { type: 'tank', id: 'T-04' }, at: 180, status: 'Pending', lab: `External lab · results due ${hhmm(900, 'WITA')}`, decision: 'Pending', by: { who: 'Quality officer · DPS', at: 545 },
    tests: [tst('Density @ 15 °C', 'ASTM D4052', 797.1, 'kg/m³', '775 – 840', 'Passed'), tst('Flash point', 'IP 170', null, '°C', '≥ 38', 'Pending')] },
  { id: 'S-PLJ-261004-021', term: 'PLJ', code: 'R98', batch: 'BLD-PLJ-2610-011', loc: 'T-04 · composite', link: { type: 'blend', id: 'BLD-PLJ-2610-011' }, at: -520, status: 'Failed', lab: 'LAB-PLJ · job 26-0933', decision: 'On hold', by: { who: 'M. Lubis · Quality officer', at: -480 },
    tests: [tst('Research octane number', 'ASTM D2699', 97.4, 'RON', '≥ 98.0', 'Failed'), tst('Density @ 15 °C', 'ASTM D4052', 747.0, 'kg/m³', '715 – 770', 'Passed')] },
  { id: 'S-SBY-261005-008', term: 'SBY', code: 'B0', batch: 'SBY-B0-2610-011', loc: 'MT Wira Samudra · composite', link: { type: 'transfer', id: 'TRF-SBY-26-0233' }, at: 420, status: 'Passed', lab: 'Load-port CoQ · verified', decision: 'Accepted for discharge', by: { who: 'Quality officer · SBY', at: 500 },
    tests: [tst('Density @ 15 °C', 'ASTM D4052', 838.7, 'kg/m³', '815 – 860', 'Passed'), tst('Sulphur content', 'ASTM D5453', 38, 'mg/kg', '≤ 50', 'Passed')] },
];
export const TRACE = {
  'BLD-PLM-2610-007': { product: 'B40', tank: 'T-12', comps: [{ c: 'B0', tank: 'T-09', batch: 'PLM-B0-2609-044', share: 59.6, src: 'TRF-PLM-26-0398 · MT Bahtera Jaya', docs: ['CoQ load port Q-0398', 'Shore receipt sample S-PLM-260927-012'] }, { c: 'FAME', tank: 'T-16', batch: 'PLM-FAME-2609-012', share: 40.4, src: 'Road receipts · FAME supplier', docs: ['Supplier CoA FM-2609-12', 'Receipt sample S-PLM-260929-004'] }], docs: ['Blend order BLD-PLM-2610-007', 'In-process sample S-PLM-261005-036'] },
  'BLD-PLM-2610-006': { product: 'B40', tank: 'T-13', comps: [{ c: 'B0', tank: 'T-09', batch: 'PLM-B0-2609-044', share: 59.6, src: 'TRF-PLM-26-0398 · MT Bahtera Jaya', docs: ['CoQ load port Q-0398'] }, { c: 'FAME', tank: 'T-16', batch: 'PLM-FAME-2609-012', share: 40.4, src: 'Road receipts · FAME supplier', docs: ['Supplier CoA FM-2609-12'] }], docs: ['Blend order BLD-PLM-2610-006', 'Tank sample S-PLM-261004-077'] },
  'BLD-PLM-2610-005': { product: 'B40', tank: 'T-11', comps: [{ c: 'B0', tank: 'T-10', batch: 'PLM-B0-2609-031', share: 59.6, src: 'TRF-PLM-26-0381 · MT Arung Samudra', docs: ['CoQ load port Q-0381'] }, { c: 'FAME', tank: 'T-16', batch: 'PLM-FAME-2609-009', share: 40.4, src: 'Road receipts · FAME supplier', docs: ['Supplier CoA FM-2609-09'] }], docs: ['Blend order BLD-PLM-2610-005', 'Release record REL-PLM-2610-005'] },
  'BLD-BLG-2610-004': { product: 'J53', tank: 'T-04', comps: [{ c: 'JFC', tank: 'T-08', batch: 'BLG-JETC-2609-88', share: 94.62, src: 'TRF-BLG-26-0084 · MT Cakra Biru', docs: ['Refinery certificate DOC-BLG-5520'] }, { c: 'HEFA', tank: 'T-06', batch: 'BLG-HEFA-2609-17', share: 5.38, src: 'Import parcel HS-2609-17', docs: ['Component certificate DOC-BLG-5531'] }], docs: ['Blend order BLD-BLG-2610-004', 'Tank sample S-BLG-261004-012'] },
  'BLD-PLJ-2610-011': { product: 'R98', tank: 'T-04', comps: [{ c: 'R95', tank: 'T-07', batch: 'PLJ-R95-2609-41', share: 41.7, src: 'Batch blend BLD-PLJ-2609-008', docs: ['Release record REL-PLJ-2609-008'] }, { c: 'HOMC', tank: 'T-09', batch: 'PLJ-HOMC-2609-12', share: 58.3, src: 'Refinery transfer · pipeline', docs: ['Refinery certificate RC-HOMC-2609-12'] }], docs: ['Blend order BLD-PLJ-2610-011', 'Tank sample S-PLJ-261004-021'] },
  'PLM-R92-2610-021': { product: 'R92', tank: 'T-04', comps: [{ c: 'R92', tank: 'MT Sanggar Lestari', batch: 'Cargo LP-88214', share: 59.0, src: 'TRF-PLM-26-0418 (in progress)', docs: ['B/L 2614-03', 'CoQ load port LP-88214', 'Vessel sample S-PLM-261005-024'] }, { c: 'R92', tank: 'T-04 heel', batch: 'PLM-R92-2609-104', share: 41.0, src: 'Existing tank stock before receipt', docs: ['Release record REL-PLM-2609-104'] }], docs: ['Tank sample S-PLM-261005-031'] },
};

// ── Scheduling ─────────────────────────────────────────────────────────
export const span = (a, b) => `${hhmm(a)}–${hhmm(b)}, ${day(a)}`;
export const SCHEDULE = {
  PLM: {
    lanes: ['Jetty 1', 'Jetty 2', 'Jetty 1 line', 'T-03', 'T-04', 'T-11', 'T-12', 'BS-1', 'Gantry', 'Maintenance'], // T-15 and P-03 work orders run on the Maintenance lane
    items: [
      { id: 'TRF-PLM-26-0412', lane: 'Jetty 1', type: 'Receipt', label: 'MT Arung Samudra · B0', a: -650, b: 220, ref: 'TRF-PLM-26-0412' },
      { id: 'TRF-PLM-26-0422', lane: 'Jetty 1', type: 'Receipt', label: 'MT Nusa Bahari · R92', a: 1560, b: 2460, ref: 'TRF-PLM-26-0422' },
      { id: 'TRF-PLM-26-0418', lane: 'Jetty 2', type: 'Receipt', label: 'MT Sanggar Lestari · R92', a: -150, b: 1195, ref: 'TRF-PLM-26-0418' },
      { id: 'SCH-PLM-0431', lane: 'Jetty 2', type: 'Receipt', label: 'MT Bima Perkasa · B0 (ETA)', a: 2280, b: 3300 },
      { id: 'L1-0412', lane: 'Jetty 1 line', type: 'Transfer', label: 'TRF-0412 discharge', a: -470, b: 160 },
      { id: 'L1-PIG', lane: 'Jetty 1 line', type: 'Maintenance', label: 'Line pigging', a: 1920, b: 2160 },
      { id: 'L1-0422', lane: 'Jetty 1 line', type: 'Transfer', label: 'TRF-0422 discharge', a: 1680, b: 2400 },
      { id: 'T03-0422', lane: 'T-03', type: 'Receipt', label: 'Receipt 14,936 kL R92', a: 1680, b: 2400 },
      { id: 'T04-0418', lane: 'T-04', type: 'Receipt', label: 'Receipt TRF-0418', a: 305, b: 1135 },
      { id: 'T04-QS', lane: 'T-04', type: 'Quality', label: 'Settle & sample', a: 1135, b: 1435 },
      { id: 'T11-D1', lane: 'T-11', type: 'Dispatch', label: 'Truck dispatch B40', a: 360, b: 1320 },
      { id: 'T11-D2', lane: 'T-11', type: 'Dispatch', label: 'Truck dispatch B40', a: 1800, b: 2640 },
      { id: 'T11-BLD', lane: 'T-11', type: 'Blending', label: 'BLD-008 receipt (draft)', a: 2100, b: 2760 },
      { id: 'T12-BLD', lane: 'T-12', type: 'Blending', label: 'BLD-007 receipt', a: 431, b: 1083 },
      { id: 'T12-QS', lane: 'T-12', type: 'Quality', label: 'Sample & test', a: 1083, b: 1380 },
      { id: 'BS-007', lane: 'BS-1', type: 'Blending', label: 'BLD-PLM-2610-007', a: 431, b: 1083 },
      { id: 'BS-CAL', lane: 'BS-1', type: 'Maintenance', label: 'FAME meter calibration', a: 2220, b: 2340 },
      { id: 'BS-008', lane: 'BS-1', type: 'Blending', label: 'BLD-PLM-2610-008 (draft)', a: 2100, b: 2760 },
    ],
    conflicts: [
      { id: 'CF-01', kind: 'Route availability', items: ['L1-PIG', 'L1-0422'], text: `Jetty 1 line pigging (${span(1920, 2160)}) overlaps the planned TRF-PLM-26-0422 discharge.`, fix: `Move pigging after ${hhmm(2400)} or delay discharge start.` },
      { id: 'CF-02', kind: 'Tank availability', items: ['T11-D2', 'T11-BLD'], text: `T-11 is scheduled to dispatch and receive BLD-PLM-2610-008 at the same time (${span(2100, 2640)}).`, fix: 'Select another destination tank or move the blend after dispatch.' },
      { id: 'CF-03', kind: 'Equipment', items: ['BS-CAL', 'BS-008'], text: `Blend skid BS-1 FAME meter calibration (${span(2220, 2340)}) falls inside BLD-PLM-2610-008.`, fix: `Start the blend after ${hhmm(2340)} or reschedule calibration.` },
    ],
  },
};
// Check the actual resource calendar, including maintenance on its asset even
// though the board displays all work orders together. Headlines such as the
// recurring gantry window describe availability, not exclusive reservations.
export function resourceConflicts(items, tz, templates = [], now = NOW) {
  const byResource = new Map(), results = [], seen = new Set();
  for (const i of items) {
    if (i.b <= now || !(i.b > i.a)) continue;
    const resources = i.resources || [i.lane];
    for (const r of new Set(resources)) {
      if (!r || ['Gantry', 'Hydrant', 'Rail', 'Maintenance'].includes(r)) continue;
      if (!byResource.has(r)) byResource.set(r, []);
      byResource.get(r).push(i);
    }
  }
  for (const [resource, rows] of byResource) {
    rows.sort((x, y) => x.a - y.a || x.id.localeCompare(y.id));
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j];
      if (b.a >= a.b) break;
      if (a.id === b.id || a.ref && a.ref === b.ref) continue;
      // Pump headers may feed multiple bays. Flag an outage, not shared flow.
      if (/^P-/.test(resource) && !a.wo && !b.wo) continue;
      if (/^T-/.test(resource) && a.type === 'Dispatch' && b.type === 'Dispatch') continue;
      const ids = [a.id, b.id], key = [...ids].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const from = Math.max(a.a, b.a), to = Math.min(a.b, b.b);
      const template = templates.find(c => ids.every(id => c.items.includes(id)));
      const kind = /^T-/.test(resource) ? 'Tank availability' : /Jetty|Berth|Wharf|SPM|Buoy|line/i.test(resource) ? 'Route availability' : 'Equipment';
      const fix = a.a <= now && b.a <= now ? 'Confirm actual equipment assignments with the shift supervisor.'
        : `Review the later task or reserve ${resource} after ${tm(a.b, tz, { date: true })}.`;
      results.push({ id: template?.id || 'CF-' + key, kind, items: ids, from, to, resource,
        text: `${resource} · ${a.label} and ${b.label} overlap ${tm(from, tz)} to ${tm(to, tz)}.`, fix: template?.fix || fix });
    }
  }
  return results.sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
}
export function scheduleFor(tid) {
  if (LATE.HUB.id && tid === LATE.HUB.id) return LATE.HUB.schedule();
  const t = term(tid), S = SCHEDULE[tid]; // a fixed plan where one exists, plus everything generated live
  const lanes = S ? [...S.lanes] : [...(t.marine || [])], items = S ? S.items.map(i => {
    const tr = i.ref && TRANSFERS.find(x => x.id === i.ref);
    if (!tr?.berth || i.lane !== tr.berth) return i;
    const w = berthWindow(tr, NOW, berthClosures(tid));
    return { ...i, a: w.start, b: w.free };
  }) : [];
  const lane = n => { if (!lanes.includes(n)) lanes.push(n); return n; };
  TRANSFERS.filter(tr => tr.term === tid && (!S || tr.gen) && !BLENDS.some(b => b.id === tr.id)).forEach(tr => {
    const w = berthWindow(tr, NOW, tr.berth ? berthClosures(tid) : []), { start, end } = w;
    if (tr.berth) items.push({ id: tr.id, lane: lane(tr.berth), type: tr.marine ? 'Receipt' : 'Dispatch', label: `${tr.vessel} · ${prod(tr.code).short}`, a: start, b: w.free, ref: tr.id });
    const tank = tr.dst?.startsWith('T-') ? tr.dst : tr.src;
    if (tank) items.push({ id: tr.id + '-t', ref: tr.id, lane: lane(tank), resources: [tank, tr.pump, tr.arm, tr.meter],
      type: /dispatch|loading/i.test(tr.type) ? 'Dispatch' : 'Receipt', label: tr.id.slice(-7) + ' · ' + tr.type, a: start, b: end });
  });
  BLENDS.filter(b => b.term === tid && b.start != null && b.state !== 'Released' && (!S || b.gen)).forEach(b => {
    const end = b.end || b.start + b.target / (b.rate || 500) * 60;
    items.push({ id: b.id, lane: lane(b.dst), resources: [b.dst, ...b.comps.map(c => c.tank)], type: 'Blending', label: b.id, a: b.start, b: end });
    items.push({ id: b.id + '-s', lane: lane('BS-1'), type: 'Blending', label: b.id, a: b.start, b: end });
  });
  // daily truck loading windows, moving with the scenario so dispatches stay inside them
  if (t.truck) { const d0 = Math.floor((NOW - 360) / 1440) * 1440; [-1440, 0, 1440, 2880].forEach((d, i) => items.push({ id: `${tid}-g${i}`, lane: lane('Gantry'), type: 'Dispatch', label: `Loading window ${hhmm(360 + d0 + d)}–${hhmm(1320 + d0 + d)}`, a: 360 + d0 + d, b: 1320 + d0 + d })); }
  if (t.hydrant) items.push({ id: tid + '-h', lane: lane('Hydrant'), type: 'Dispatch', label: 'Hydrant supply · continuous', a: NOW - 1440, b: NOW + 2880 });
  // planned maintenance: every work order on one lane (a planned one that is waiting for its equipment starts no earlier than now)
  maintFor(tid).forEach(w => {
    const a = w.state === 'Planned' ? Math.max(w.start, NOW) : w.start;
    items.push({ id: w.id, lane: lane('Maintenance'), resources: [w.asset], type: 'Maintenance', label: `${w.asset} · ${w.scope}`,
      a, b: Math.max(w.end, a + (w.end - w.start)), wo: w.id });
  });
  const conflicts = resourceConflicts(items, t.tz, S?.conflicts);
  return { lanes, items, conflicts };
}
