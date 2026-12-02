// Fictional demonstration data for the terminal network prototype. NOT live telemetry.
import * as SH from './superhub.js';
import { siteFit, tankCapacity, shellHeight, calibration } from './site-fit.js';
// Times are scenario minutes. Minute REF is the moment the data below describes; it is pinned to the
// real clock when the console opens, and tick() runs transfers, blends and tank levels forward in real time.
const REF = 860;
const RUN_H = 12, RUN_START = 5 * 60 + 20; // every device runs the same scenario: a run starts at 05:20 and 17:20 WIB
const OFF = { WIB: 420, WITA: 480, WIT: 540 }; // minutes ahead of UTC
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = n => String(n).padStart(2, '0');
// The run's start depends only on the clock, so phones and computers show the same network at the same moment. Starts fall
// on the scenario's own minute past the hour (:20), so planned times keep their minutes (08:00 stays on the hour).
function anchor(now = Date.now()) {
  const first = RUN_START - OFF.WIB, len = RUN_H * 60; // UTC minute of day of a run start
  return (first + Math.floor((now / 60000 - first) / len) * len) * 60000;
}
const ANCHOR = anchor();
const BASE = ANCHOR / 60000 - REF; // real UTC minute at scenario minute 0
// true once a new run has started on the clock; open pages reload then so they stay in step with every other device
export const runChanged = () => anchor() !== ANCHOR;
export let NOW = REF; // scenario minute now, advanced by tick()
export let SNAPSHOT = '';
const zone = tz => OFF[tz] ?? OFF.WIB;
const local = (m, tz) => new Date((BASE + m + zone(tz)) * 60000); // read with getUTC* for local clock fields
const dayNo = (m, tz) => Math.floor((BASE + m + zone(tz)) / 1440);
// clock fields truncate to the whole minute, like any clock: 06:39:50 reads 06:39 (rounding showed the next minute 30 s early)
const wholeMin = m => Math.floor(m + 1e-6);
const hhmm = (m, tz = 'WIB') => { const d = local(wholeMin(m), tz); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
const sameDay = (m, tz = 'WIB') => dayNo(wholeMin(m), tz) === dayNo(wholeMin(NOW), tz);
function day(m, tz = 'WIB', year = false) { const d = local(wholeMin(m), tz); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()] + (year ? ' ' + d.getUTCFullYear() : ''); }
export function tm(min, tz = 'WIB', o = {}) {
  if (min == null || !isFinite(min)) return null;
  const pre = (o.date || !sameDay(min, tz)) ? day(min, tz) + ' ' : '';
  return pre + hhmm(min, tz) + (o.tz === false ? '' : ' ' + tz);
}
export const clockMin = (m, tz = 'WIB') => (((BASE + m + zone(tz)) % 1440) + 1440) % 1440; // minutes after local midnight
export const dayStart = (d = 0, tz = 'WIB') => (dayNo(NOW, tz) + d) * 1440 - zone(tz) - BASE; // local midnight, d days from today
const at = (d, h, mi = 0, tz = 'WIB') => dayStart(d, tz) + h * 60 + mi;
export const grid = (m, step, tz = 'WIB') => { const k = BASE + zone(tz); return Math.ceil((m + k) / step) * step - k; }; // first local clock multiple of step ≥ m
const SHIFT_H = { A: 6, B: 14, C: 22 };
export const shiftNow = (tz = 'WIB') => { const h = clockMin(NOW, tz) / 60; return h >= 6 && h < 14 ? 'A' : h >= 14 && h < 22 ? 'B' : 'C'; };
export function shiftSpan(id, tz = 'WIB') { let a = at(0, SHIFT_H[id] ?? 14, 0, tz); while (a > NOW) a -= 1440; return [a, Math.min(a + 480, NOW)]; } // latest occurrence that has started
export function dur(min) { if (min == null || !isFinite(min)) return null; min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${pad(m)} min` : `${m} min`; }
export function fmt(n, dp = 0) { if (n == null || !isFinite(n)) return null; return Number(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
export function sgn(n, dp = 0) { if (n == null || !isFinite(n)) return null; const r = Number(n.toFixed(dp)); return (r > 0 ? '+' : r < 0 ? '−' : '±') + fmt(Math.abs(r), dp); }
export function ago(min) { if (min < 1) return Math.max(1, Math.round(min * 60)) + ' s ago'; if (min < 60) return Math.round(min) + ' min ago'; return dur(min) + ' ago'; }
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

// ── Products & components ─────────────────────────────────────────────
export const PRODUCTS = [
  { code: 'R92', label: 'RON 92', short: 'R92', fam: 'Gasoline', color: 'oklch(0.64 0.10 200)', dens: 735.0 },
  { code: 'R95', label: 'RON 95', short: 'R95', fam: 'Gasoline', color: 'oklch(0.56 0.13 290)', dens: 741.0 },
  { code: 'R98', label: 'RON 98', short: 'R98', fam: 'Gasoline', color: 'oklch(0.55 0.15 345)', dens: 746.0 },
  { code: 'R90', label: 'RON 90', short: 'R90', fam: 'Gasoline', color: 'oklch(0.76 0.12 125)', dens: 728.0 },
  { code: 'B40', label: 'Diesel B40', short: 'B40', fam: 'Diesel', color: 'oklch(0.58 0.08 100)', dens: 855.0 },
  { code: 'B0', label: 'Diesel B0', short: 'B0', fam: 'Diesel', color: 'oklch(0.47 0.02 260)', dens: 838.0 },
  { code: 'J2', label: 'Jet A-1 (2% biofuel)', short: 'JA1·2', fam: 'Aviation', color: 'oklch(0.80 0.08 230)', dens: 798.0 },
  { code: 'J53', label: 'Jet A-1 (5.3% Biofuel)', short: 'JA1·5.3', fam: 'Aviation', color: 'oklch(0.55 0.11 248)', dens: 797.0 },
];
export const COMPONENTS = [
  { code: 'FAME', label: 'FAME (B100)', short: 'FAME', fam: 'Bio component', color: 'oklch(0.66 0.07 80)', dens: 880.0 },
  { code: 'HOMC', label: 'HOMC high-octane component', short: 'HOMC', fam: 'Gasoline component', color: 'oklch(0.62 0.07 320)', dens: 772.0 },
  { code: 'NAP', label: 'Light naphtha', short: 'LNAP', fam: 'Gasoline component', color: 'oklch(0.68 0.06 160)', dens: 690.0 },
  { code: 'HEFA', label: 'HEFA-SPK synthetic component', short: 'HEFA', fam: 'Aviation component', color: 'oklch(0.68 0.07 200)', dens: 760.0 },
  { code: 'JFC', label: 'Jet fuel, conventional', short: 'JET-C', fam: 'Aviation component', color: 'oklch(0.66 0.03 240)', dens: 799.0 },
];
const ALL = {};
PRODUCTS.forEach(p => { ALL[p.code] = { ...p, kind: 'product', sw: p.color }; });
COMPONENTS.forEach(c => { ALL[c.code] = { ...c, kind: 'component', sw: `repeating-linear-gradient(135deg, ${c.color} 0 2px, transparent 2px 4px)` }; });
SH.CATALOG.forEach(p => { ALL[p.code] = { ...p, sw: p.kind === 'component' ? `repeating-linear-gradient(135deg, ${p.color} 0 2px, transparent 2px 4px)` : p.color }; });
export const prod = c => ALL[c] || { code: c, label: c, short: c, color: '#888', sw: '#888', kind: 'product' };

// ── Terminals ──────────────────────────────────────────────────────────
const TDEF = [
  { id: 'PLM', name: 'Integrated Terminal Jakarta', short: 'IT Jakarta', area: 'Plumpang, Jakarta Utara', tz: 'WIB', lat: -6.1352, lon: 106.8997, kind: 'Fuel terminal', marine: ['Jetty 1', 'Jetty 2'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 8, pipeOut: null, hydrant: false, upd: 0.3, spec: 'R92:30,R92:30,R92:30,R92:30|R90:30,R90:30,R90:30,R98:10|B0:30,B0:30,B40:30,B40:30|B40:30,R95:15,R95:15,FAME:10' },
  { id: 'SBY', name: 'Integrated Terminal Surabaya', short: 'IT Surabaya', area: 'Tanjung Perak, Surabaya, Jawa Timur', tz: 'WIB', lat: -7.2116, lon: 112.7304, kind: 'Fuel terminal', marine: ['Berth 1', 'Berth 2'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 6, upd: 0.5, spec: 'R92:25,R92:25,R92:25|R90:25,R90:25,R90:25,R98:5|B40:25,B40:25,B40:25|B0:20,FAME:8,R95:10,R95:10' },
  { id: 'UPG', name: 'Integrated Terminal Makassar', short: 'IT Makassar', area: 'Makassar, Sulawesi Selatan', tz: 'WITA', lat: -5.1137, lon: 119.4116, kind: 'Fuel terminal', marine: ['Berth 1'], blend: { mode: 'Inline', products: ['B40'] }, truck: 4, upd: 0.8, spec: 'R92:15,R92:15,R92:15|R90:15,R90:15,J2:5|B40:20,B40:20,B40:20,B0:10|FAME:6' },
  { id: 'BIK', name: 'Fuel Terminal Biak', short: 'FT Biak', area: 'Biak Numfor, Papua', tz: 'WIT', lat: -1.1811, lon: 136.0723, kind: 'Fuel terminal', marine: ['Berth 1'], truck: 2, upd: 1.2, status: 'Restricted', blend: { mode: 'Inline', products: ['B40'] }, spec: 'R92:5,R92:5,R90:5|B40:5,B40:5,J2:3,B0:5,FAME:3' },
  { id: 'BOY', name: 'Fuel Terminal Boyolali', short: 'FT Boyolali', area: 'Boyolali, Jawa Tengah', tz: 'WIB', lat: -7.5336, lon: 110.669, kind: 'Fuel terminal', marine: null, pipeIn: 'Pipeline receipt', blend: { mode: 'Inline', products: ['B40'] }, truck: 6, upd: 0.4, spec: 'R92:10,R92:10,R92:10,R90:10|R90:10,B40:10,B40:10,B40:10,B0:8,FAME:5' },
  { id: 'SMB', name: 'Fuel Terminal Pulau Sambu', short: 'FT Pulau Sambu', area: 'Pulau Sambu, Batam, Kepulauan Riau', tz: 'WIB', lat: 1.1613, lon: 103.898, kind: 'Strategic storage', marine: ['Berth 1', 'Berth 2'], truck: 0, shipOut: true, blend: { mode: 'Inline', products: ['B40'] }, upd: 0.6, spec: 'R92:35,R92:35,R92:35,R92:35|R90:35,R90:35,R95:20,R95:20|B0:35,B0:35,B0:35,B40:35|FAME:12' },
  { id: 'PLJ', name: 'Integrated Terminal Palembang', short: 'IT Palembang', area: 'Palembang, Sumatera Selatan', tz: 'WIB', lat: -3.0003, lon: 104.8262, kind: 'Fuel terminal', marine: ['River berth 1'], blend: { mode: 'Batch', products: ['R92', 'R95', 'R98'] }, truck: 6, upd: 0.7, spec: 'R90:20,R90:20,R92:20,R98:5|R92:20,R92:20,R95:10,R95:10|HOMC:10,NAP:10,B40:15,B40:15' },
  { id: 'PNJ', name: 'Integrated Terminal Panjang', short: 'IT Panjang', area: 'Panjang, Bandar Lampung, Lampung', tz: 'WIB', lat: -5.4679, lon: 105.3197, kind: 'Fuel terminal', marine: ['Berth 1'], blend: { mode: 'Inline', products: ['B40'] }, truck: 4, upd: 0.5, spec: 'R92:15,R92:15,R92:15|R90:15,R90:15,B0:10|B40:20,B40:20,B40:20|FAME:6' },
  { id: 'JUA', name: 'Aviation Fuel Terminal Juanda', short: 'AFT Juanda', area: 'Sidoarjo, Jawa Timur', tz: 'WIB', lat: -7.3798, lon: 112.7873, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from IT Surabaya', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.4, spec: 'J2:3,J2:3|J2:3,J2:3,J53:3,HEFA:2' },
  { id: 'CGK', name: 'Aviation Fuel Terminal Soekarno-Hatta', short: 'AFT Soekarno-Hatta', area: 'Tangerang, Banten', tz: 'WIB', lat: -6.1192, lon: 106.6667, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from the coastal receiving terminal', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.7, spec: 'J2:8,J2:8,J2:8|J2:8,J53:8,J53:8,HEFA:3' },
  { id: 'DPS', name: 'Aviation Fuel Terminal Ngurah Rai', short: 'AFT Ngurah Rai', area: 'Badung, Bali', tz: 'WITA', lat: -8.7467, lon: 115.17, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from Benoa port', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.9, spec: 'J2:4,J2:4,J2:4|J53:3.3,J53:3,J53:3,J2:3,HEFA:1.5' },
  { id: 'KNO', name: 'Aviation Fuel Terminal Kualanamu', short: 'AFT Kualanamu', area: 'Deli Serdang, Sumatera Utara', tz: 'WIB', lat: 3.6433, lon: 98.885, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from the Pantai Labu tanker mooring', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.6, spec: 'J2:4,J2:4,J2:4|J53:3.5,J53:3.5,HEFA:1.5' },
  { id: 'BLG', name: 'Integrated Terminal Balongan', short: 'IT Balongan', area: 'Indramayu, Jawa Barat', tz: 'WIB', lat: -6.3832, lon: 108.382, kind: 'Strategic aviation storage', marine: ['Berth 1'], blend: { mode: 'Batch', products: ['J2', 'J53'] }, pipeOut: 'Pipeline to AFT Soekarno-Hatta', truck: 0, upd: 0.5, spec: 'J2:20,J2:20,J2:20|J53:20,J53:20,HEFA:5|JFC:20,JFC:20' },
  { id: 'VPK', name: 'Vopak Terminal Jakarta', short: 'Vopak Jakarta', area: 'Tanjung Priok, Jakarta Utara', tz: 'WIB', lat: -6.0982, lon: 106.8805, kind: 'Third-party storage', marine: ['Berth 1', 'Berth 2', 'Berth 3'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 6, upd: 0.8, spec: 'R92:20,R92:20,R92:20,R92:20|R95:10,R95:10,R98:10,R98:10|B0:20,B0:20,B0:20,B40:20|J2:15,J2:15,FAME:8' },
];

function roofFor(code) { if (SH.isLube(code)) return 'Fixed cone roof · N₂ blanket'; if (['FAME', 'B0', 'B40'].includes(code)) return 'Fixed cone roof'; if (['HOMC', 'NAP'].includes(code)) return 'External floating roof'; return 'Internal floating roof'; }
function dims(nominal) { const h = Math.min(20, 12 + nominal / 30000 * 5.5); const d = Math.sqrt(nominal / (Math.PI / 4 * h)); return { d: +d.toFixed(1), h: +h.toFixed(1) }; }
const r10 = v => Math.round(v / 10) * 10;

const PLM_OVR = {
  'T-01': { vol: 21437, reserved: 4768, batch: 'PLM-R92-2609-118' },
  'T-02': { vol: 26814, reserved: 5936, batch: 'PLM-R92-2609-118' },
  'T-03': { vol: 4123, batch: 'PLM-R92-2609-104', water: 6 },
  'T-04': { vol: 20087, q: 'Awaiting test results', batch: 'PLM-R92-2610-021', water: 4, temp: 31.4 },
  'T-05': { vol: 18906, batch: 'PLM-R90-2609-087' },
  'T-06': { vol: 24291, batch: 'PLM-R90-2609-087' },
  'T-07': { vol: 12452, q: 'On hold', batch: 'PLM-R90-2610-002', },
  'T-08': { vol: 6218, tempSrc: 'unavailable', manualTemp: 30.8, manualAt: 360, batch: 'PLM-R98-2609-019', alarm: { sev: 'attention', text: 'Temperature probe fault' } },
  'T-09': { vol: 17383, batch: 'PLM-B0-2609-044' },
  'T-10': { vol: 25961, q: 'Awaiting test results', status: 'Settling', batch: 'PLM-B0-2610-006' },
  'T-11': { vol: 22146, reserved: 5984, batch: 'BLD-PLM-2610-005' },
  'T-12': { vol: 8327, q: 'Awaiting test results', batch: 'BLD-PLM-2610-007' },
  'T-13': { vol: 27953, q: 'Awaiting test results', batch: 'BLD-PLM-2610-006', alarm: { sev: 'attention', text: 'High level' } },
  'T-14': { vol: 9874, water: 17, batch: 'PLM-R95-2609-033' },
  'T-15': { vol: 383, status: 'Out of service', water: null, batch: null, q: 'Released', note: `Internal inspection · returns ${day(7199)}` },
  'T-16': { vol: 6407, batch: 'PLM-FAME-2609-012' },
};

if (SH.TERMINAL) TDEF.push(SH.TERMINAL);
function mkTank(t, id, bundId, code, nominal, r) {
  const p = prod(code), dm = dims(nominal), moc = Math.round(nominal * (0.946 + r() * 0.008));
  return {
    id, term: t.id, bund: bundId, code, kind: p.kind, nominal, moc, hla: r10(nominal * 0.925), heel: r10(nominal * 0.035),
    vol: Math.round(moc * (0.28 + r() * 0.58)), diam: dm.d, height: dm.h, roof: roofFor(code), material: 'Carbon steel shell', coating: 'Internal epoxy lining',
    status: 'Idle', q: 'Released', reserved: 0, alarm: null,
    temp: +(29.4 + r() * 2.6).toFixed(1), tempSrc: 'measured',
    dens15: +(p.dens + (r() - 0.5) * 3).toFixed(1),
    water: r() < 0.82 ? Math.round(r() * 18) : null,
    batch: `${t.id}-${p.short.replace(/[^A-Z0-9.]/gi, '')}-2609-${pad(10 + Math.floor(r() * 80))}`,
  };
}
export const TERMINALS = TDEF.map(t => {
  if (t.tanks) return { ...t, status: t.status || 'Operating' }; // the superhub brings its own bunds and tanks
  const r = rng(hash(t.id + '|' + ANCHOR)), rv = rng(hash('ovr|' + t.id + '|' + ANCHOR));
  const bunds = []; const tanks = []; let n = 0;
  t.spec.split('|').forEach((b, bi) => {
    const bund = { id: String.fromCharCode(65 + bi), tanks: [] };
    b.split(',').forEach(s => {
      const [code, k] = s.split(':'); n++;
      const id = 'T-' + pad(n), tank = mkTank(t, id, bund.id, code, +k * 1000, r);
      if (t.id === 'PLM' && PLM_OVR[id]) { Object.assign(tank, PLM_OVR[id]); if (!['T-13', 'T-15'].includes(id)) tank.vol = Math.round(Math.max(tank.heel + 900, Math.min(tank.hla - 700, tank.vol * (0.72 + rv() * 0.5)))); }
      tanks.push(tank); bund.tanks.push(id);
    });
    bunds.push(bund);
  });
  return { ...t, status: t.status || 'Operating', bunds, tanks };
});
// terminals mapped from OpenStreetMap (site-fit.js): each modelled tank is sized from the real tank it stands on (a rough
// figure from its diameter and a typical shell height, scaled to the published site capacity where there is one), and the
// gantry has the real filling sheds' bay count. Stock keeps its fill fraction; trucks load at a rate the storage supports.
TERMINALS.forEach(t => {
  const F = siteFit(t); if (!F) return;
  const cal = calibration(F.S);
  // every other mapped tank is modelled too: it joins the nearest bund on its side of the rack and stores what its nearest
  // modelled neighbour stores (the spec's tanks keep their ids, so the story still reads the same)
  if (F.extra.length) {
    const r = rng(hash('more|' + t.id + '|' + ANCHOR)), assign = { ...F.assign }, base = Object.entries(F.assign).map(([id, a]) => ({ k: t.tanks.find(z => z.id === id), ...a }));
    let n = t.tanks.length;
    F.extra.slice().sort((a, b) => a.ri - b.ri || a.c.x - b.c.x).forEach(({ c, ri }) => {
      const near = base.filter(b => b.ri === ri).sort((a, b) => Math.hypot(a.c.x - c.x, a.c.y - c.y) - Math.hypot(b.c.x - c.x, b.c.y - c.y))[0] || base[0];
      const bund = t.bunds.find(b => b.id === near.k.bund), code = near.k.code === 'FAME' && c.d > 30 ? 'B40' : near.k.code;
      const k = mkTank(t, 'T-' + pad(++n), bund.id, code, tankCapacity(c.d, cal), r);
      t.tanks.push(k); bund.tanks.push(k.id); assign[k.id] = { c, ri };
    });
    t.fit = { ...F, assign, extra: [] };
  }
  const A = (t.fit || F).assign;
  t.tanks.forEach(k => { k.diam0 = k.diam; const c = A[k.id].c; if (c.est) return;
    const nom = tankCapacity(c.d, cal), f = nom / k.nominal;
    Object.assign(k, { moc: Math.round(k.moc * f), hla: r10(nom * 0.925), heel: r10(nom * 0.035), vol: Math.round(k.vol * f), reserved: Math.round((k.reserved || 0) * f), nominal: nom, diam: c.d, height: shellHeight(c.d), sized: 'From the mapped diameter' }); });
  if (F.S.g && F.S.g.length) { t.truck = F.S.g.reduce((a, g) => a + g[5], 0); t.sheds = F.S.g.length; t.shedGeo = F.S.g; } // [x, y, length, width, angle, bays] in metres
  const cap = t.tanks.reduce((a, k) => a + k.nominal, 0);
  t.busy = Math.max(1, Math.min(t.truck, Math.round(cap / 10 / 3000))); // about 10 days of cover at ~3,000 kL a day per loading bay
  t.truckRate = Math.min(1, cap / 30000);                                // small depots load slower trucks
});
export const term = id => TERMINALS.find(t => t.id === id);
export const tank = (tid, kid) => (term(tid) || { tanks: [] }).tanks.find(k => k.id === kid);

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
function overlap(a, b, c, d) { return Math.max(0, Math.min(b, d) - Math.max(a, c)); }
function pumpMins(tr, a, b) {
  const s = tr.start, e = tr.end != null ? tr.end : NOW;
  let m = overlap(a, b, s, e);
  (tr.pauses || []).forEach(([p, q]) => { m -= overlap(a, b, Math.max(p, s), q == null ? e : Math.min(q, e)); });
  return Math.max(0, m);
}
const srcsOf = tr => tr.srcs || (tr.src && tr.src.startsWith('T-') ? [[tr.src, 1]] : []);
function derive(tr) {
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
function mark(tr) {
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
  TRANSFERS.filter(tr => tr.term === k.term && !tr.ext).forEach(tr => { // superhub vessel records move tanks through HUB.flow
    if (tr.dst === k.id) out.push({ tr, sign: 1, share: 1 });
    srcsOf(tr).forEach(([sid, sh]) => { if (sid === k.id) out.push({ tr, sign: -1, share: sh }); });
  });
  return out;
}
export const ADJ = { 'PLM:T-08': -6, 'PLM:T-14': 3, 'SBY:T-03': -4, 'VPK:T-02': 5 };
export function movements(k, a, b) {
  let rec = 0, dis = 0;
  tankFlows(k).forEach(f => { const v = moved(f.tr, a, b) * f.share; if (f.sign > 0) rec += v; else dis += v; });
  if (HUB.id && k.term === HUB.id) { const f = HUB.flow(k.id, a, b); rec += f.rec; dis += f.dis; }
  const adj = (a <= 0 && b >= 600) ? (ADJ[k.term + ':' + k.id] || 0) : 0;
  rec = Math.round(rec); dis = Math.round(dis);
  return { open: k.vol - rec + dis - adj, rec, dis, adj, close: k.vol };
}
export function volAt(k, t) { let v = k.vol; tankFlows(k).forEach(f => { v -= f.sign * f.share * moved(f.tr, t, NOW); }); if (HUB.id && k.term === HUB.id) { const f = HUB.flow(k.id, t, NOW); v -= f.rec - f.dis; } return v; }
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

// ── Exceptions ─────────────────────────────────────────────────────────
export const EXCEPTIONS = [
  { id: 'EX-3107', sev: 'attention', term: 'BIK', asset: 'Berth 1', what: 'Berth closed for swell — vessel holding at anchorage', since: 462, op: 'Receipt TRF-BIK-26-0077 · MT Teluk Cendana delayed', owner: 'D. Rumbewas · Marine supervisor', status: 'Acknowledged', ack: { by: 'D. Rumbewas', at: 470 }, res: null },
  { id: 'EX-3109', sev: 'attention', term: 'PLM', asset: 'T-13', what: 'High level — 27,953 kL above high-level alarm 27,750 kL', since: 618, op: 'Further receipts into T-13 blocked', owner: 'R. Hakim · Shift supervisor', status: 'Acknowledged', ack: { by: 'R. Hakim', at: 626 }, res: null },
  { id: 'EX-3112', sev: 'attention', term: 'PLM', asset: 'TT-108 · T-08', what: 'Temperature probe fault — manual dip temperature in use', since: 190, op: `T-08 corrected volume based on ${hhmm(360)} manual temperature`, owner: 'Instrument technician on call', status: 'In progress', ack: { by: 'R. Hakim', at: 204 }, res: null },
  { id: 'EX-3117', sev: 'attention', term: 'SMB', asset: 'FM-02 · Berth 2 line', what: 'Flow meter FM-02 not reporting — tank gauging used for progress', since: 832, op: 'TRF-SMB-26-0144 · completion estimate unavailable', owner: 'Control room · SMB', status: 'Open', ack: null, res: null },
  { id: 'EX-3085', sev: 'attention', term: 'PLM', asset: 'MT Sanggar Lestari', what: 'Vessel cargo pump trip — transfer paused 55 min', since: 580, op: 'TRF-PLM-26-0418', owner: 'Loading master · Jetty 2', status: 'Resolved', ack: { by: 'R. Hakim', at: 584 }, res: { by: 'R. Hakim', at: 640, note: `Vessel pump restarted; transfer resumed ${tm(635)}.` } },
];
export const SEV = { critical: { label: 'Critical', rank: 0 }, attention: { label: 'Attention', rank: 1 }, info: { label: 'Advisory', rank: 2 } };

// ── Equipment ──────────────────────────────────────────────────────────
const M = (k, v, u, src = 'M') => ({ k, v, u, src });
export function equipment(t) {
  const E = [];
  const pumps = t.kind.startsWith('Aviation') ? 2 : t.tanks.length > 10 ? 4 : 3;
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
  if (t.id === 'PLM') { const p3 = E.find(e => e.id === 'P-03'); Object.assign(p3, { status: 'Standby', note: `Seal replacement scheduled ${tm(1740, 'WIB', { date: true })}`, readings: [M('Discharge pressure', 0.2, 'bar(g)'), M('Motor current', 0, 'A'), M('Vibration', null, 'mm/s', 'U')] }); }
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
const ALT = {
  R95: { ...RECIPES.R95, comps: [['R92', 50.0], ['R98', 50.0]] },
  J53: { ...RECIPES.J53, comps: [['J2', 96.6], ['HEFA', 3.4]] }, // Jet A-1 2 % bio topped up with HEFA to ≈ 5.3 %
};
export const recipeFor = (t, code) => ((t.alt || []).includes(code) && ALT[code]) || RECIPES[code] || SH.RECIPES[code];
const BIO = { FAME: 100, HEFA: 100, B40: 40.4, J2: 2.04, J53: 5.38 };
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
const tst = (prop, method, result, unit, spec, status) => ({ prop, method, result, unit, spec, status });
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
const span = (a, b) => `${hhmm(a)}–${hhmm(b)}, ${day(a)}`;
export const SCHEDULE = {
  PLM: {
    lanes: ['Jetty 1', 'Jetty 2', 'Jetty 1 line', 'T-03', 'T-04', 'T-11', 'T-12', 'T-15', 'BS-1', 'P-03', 'Gantry'],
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
      { id: 'T15-M', lane: 'T-15', type: 'Maintenance', label: 'Internal inspection · out of service', a: -2880, b: 7200 },
      { id: 'BS-007', lane: 'BS-1', type: 'Blending', label: 'BLD-PLM-2610-007', a: 431, b: 1083 },
      { id: 'BS-CAL', lane: 'BS-1', type: 'Maintenance', label: 'FAME meter calibration', a: 2220, b: 2340 },
      { id: 'BS-008', lane: 'BS-1', type: 'Blending', label: 'BLD-PLM-2610-008 (draft)', a: 2100, b: 2760 },
      { id: 'P03-M', lane: 'P-03', type: 'Maintenance', label: 'Seal replacement', a: 1740, b: 2100 },
    ],
    conflicts: [
      { id: 'CF-01', kind: 'Route availability', items: ['L1-PIG', 'L1-0422'], text: `Jetty 1 line pigging (${span(1920, 2160)}) overlaps the planned TRF-PLM-26-0422 discharge.`, fix: `Move pigging after ${hhmm(2400)} or delay discharge start.` },
      { id: 'CF-02', kind: 'Tank availability', items: ['T11-D2', 'T11-BLD'], text: `T-11 is scheduled to dispatch and receive BLD-PLM-2610-008 at the same time (${span(2100, 2640)}).`, fix: 'Select another destination tank or move the blend after dispatch.' },
      { id: 'CF-03', kind: 'Equipment', items: ['BS-CAL', 'BS-008'], text: `Blend skid BS-1 FAME meter calibration (${span(2220, 2340)}) falls inside BLD-PLM-2610-008.`, fix: `Start the blend after ${hhmm(2340)} or reschedule calibration.` },
    ],
  },
};
export function scheduleFor(tid) {
  if (HUB.id && tid === HUB.id) return HUB.schedule();
  const t = term(tid), S = SCHEDULE[tid]; // a fixed plan where one exists, plus everything generated live
  const lanes = S ? [...S.lanes] : [...(t.marine || [])], items = S ? [...S.items] : [];
  const lane = n => { if (!lanes.includes(n)) lanes.push(n); return n; };
  TRANSFERS.filter(tr => tr.term === tid && (!S || tr.gen) && !BLENDS.some(b => b.id === tr.id)).forEach(tr => {
    const end = tr.end != null ? tr.end : tr.etaMin || tr.start + Math.max(300, tr.planned / Math.max(tr.flow || tr.flow0 || 400, 1) * 60);
    if (tr.berth) items.push({ id: tr.id, lane: lane(tr.berth), type: tr.marine ? 'Receipt' : 'Dispatch', label: `${tr.vessel} · ${prod(tr.code).short}`, a: tr.arrive != null ? tr.arrive : tr.start, b: end + 60, ref: tr.id });
    items.push({ id: tr.id + '-t', lane: lane(tr.dst && tr.dst.startsWith('T-') ? tr.dst : tr.src), type: /dispatch|loading/i.test(tr.type) ? 'Dispatch' : 'Receipt', label: tr.id.slice(-7) + ' · ' + tr.type, a: tr.start, b: end });
  });
  BLENDS.filter(b => b.term === tid && b.start != null && b.state !== 'Released' && (!S || b.gen)).forEach(b => {
    const end = b.end || b.start + b.target / (b.rate || 500) * 60;
    items.push({ id: b.id, lane: lane(b.dst), type: 'Blending', label: b.id, a: b.start, b: end });
    if (S) items.push({ id: b.id + '-s', lane: lane('BS-1'), type: 'Blending', label: b.id, a: b.start, b: end });
  });
  // daily truck loading windows, moving with the scenario so dispatches stay inside them
  if (t.truck) { const d0 = Math.floor((NOW - 360) / 1440) * 1440; [-1440, 0, 1440, 2880].forEach((d, i) => items.push({ id: `${tid}-g${i}`, lane: lane('Gantry'), type: 'Dispatch', label: `Loading window ${hhmm(360 + d0 + d)}–${hhmm(1320 + d0 + d)}`, a: 360 + d0 + d, b: 1320 + d0 + d })); }
  if (t.hydrant) items.push({ id: tid + '-h', lane: lane('Hydrant'), type: 'Dispatch', label: 'Hydrant supply · continuous', a: NOW - 1440, b: NOW + 2880 });
  const conflicts = S ? S.conflicts.filter(c => c.items.some(id => { const i = items.find(x => x.id === id); return i && i.b > NOW; })) : [];
  return { lanes, items, conflicts };
}

// ── Summaries ──────────────────────────────────────────────────────────
export function tsum(t, prods) {
  const has = c => !prods || !prods.length || prods.includes(c);
  let inv = 0, cap = 0, held = 0, rx = 0, rsv = 0, avail = 0, holds = 0, comp = 0; const byProd = {};
  t.tanks.forEach(k => {
    const s = stock(k);
    if (k.kind === 'component') { comp += s.total; return; }
    if (!has(k.code)) return;
    inv += s.total; cap += k.moc; held += s.held; rx += s.rx; rsv += s.reserved; avail += s.avail;
    if (k.q !== 'Released') holds++;
    byProd[k.code] = (byProd[k.code] || 0) + s.total;
  });
  const trs = TRANSFERS.filter(tr => tr.term === t.id && tr.active && has(tr.code));
  const sch = scheduleFor(t.id).items.filter(i => i.a > NOW && i.a < NOW + 2880);
  const rxN = sch.filter(i => i.type === 'Receipt' && !i.lane.startsWith('T-') && !i.lane.includes('line')).length + (SCHEDULE[t.id] ? 0 : 0);
  const dxN = sch.filter(i => i.type === 'Dispatch').length;
  const ex = EXCEPTIONS.filter(e => e.term === t.id && e.status !== 'Resolved').sort((a, b) => SEV[a.sev].rank - SEV[b.sev].rank || a.since - b.since);
  const products = [...new Set(t.tanks.filter(k => k.kind === 'product').map(k => k.code))];
  // the product shows no alarms: exceptions still drive the simulation (closures, delays, waiting reasons) but are not surfaced
  const live = trs.filter(x => x.state === 'In progress'), ship = live.find(x => x.marine), now = ship ? `${ship.vessel} discharging at ${ship.berth}` : live.length ? `${live.length} movement${live.length > 1 ? 's' : ''} running` : 'Quiet';
  return { inv, cap, held, rx, rsv, avail, holds, comp, byProd, trs, active: trs.length, rxN, dxN, ex: [], top: null, now, products, tankN: t.tanks.length };
}
export function invTrend(t, prods, hours = 24, step = 60) {
  const has = c => !prods || !prods.length || prods.includes(c);
  const out = [];
  for (let x = NOW - hours * 60; x <= NOW + 0.1; x += step) { let v = 0; t.tanks.forEach(k => { if (k.kind === 'product' && has(k.code)) v += volAt(k, x); }); out.push({ t: x, v }); }
  return out;
}
export function caps(t) {
  const c = [];
  if (t.marine) c.push('Marine'); if (t.blend) c.push('Blending'); if (t.truck) c.push('Truck loading'); if (t.hydrant) c.push('Hydrant'); if (t.pipeIn || t.pipeOut) c.push('Pipeline');
  if (t.superhub) c.push('Filling & packaging', 'Grease plant', 'ISO tanks', 'Rail');
  return c;
}

// ── Search index ───────────────────────────────────────────────────────
export function searchIndex() {
  const out = [];
  TERMINALS.forEach(t => { out.push({ type: 'Terminal', label: t.name, sub: `${t.area} · ${t.tz}`, go: ['terminal', { terminalId: t.id }] }); t.tanks.forEach(k => out.push({ type: 'Tank', label: `${k.id} · ${prod(k.code).label}`, sub: t.name, go: ['terminal', { terminalId: t.id, focus: { type: 'tank', id: k.id } }] })); });
  TRANSFERS.forEach(tr => { out.push({ type: tr.type.includes('blend') ? 'Batch' : 'Transfer', label: tr.id, sub: `${tr.type} · ${prod(tr.code).label} · ${term(tr.term).name}`, go: tr.type.includes('blend') ? ['blending', { terminalId: tr.term, focus: { type: 'blend', id: tr.id } }] : ['transfers', { terminalId: tr.term, focus: { type: 'transfer', id: tr.id } }] }); if (tr.vessel) out.push({ type: 'Vessel', label: tr.vessel, sub: `${tr.voyage} · ${tr.berth} · ${term(tr.term).name}`, go: ['transfers', { terminalId: tr.term, focus: { type: 'transfer', id: tr.id } }] }); });
  BLENDS.forEach(b => { if (!out.find(o => o.label === b.id)) out.push({ type: 'Batch', label: b.id, sub: `${b.state} · ${prod(b.code).label} · ${term(b.term).name}`, go: ['blending', { terminalId: b.term, focus: { type: 'blend', id: b.id } }] }); });
  SAMPLES.forEach(s => out.push({ type: 'Sample', label: s.id, sub: `${s.batch} · ${s.status}`, go: ['quality', { terminalId: s.term, focus: { type: 'sample', id: s.id } }] }));
  if (HUB.id && HUB.state.ready) { // superhub equipment and products open their detail panel in the superhub workspace
    const t = term(HUB.id), S = HUB.state, add = (type, id, label) => out.push({ type, label, sub: t.name, go: ['terminal', { terminalId: t.id, focus: { type: 'asset', id } }] });
    S.blenders.forEach(b => add('Blender', b.id, `${b.id} · ${b.type === 'ILB' ? 'In-line' : b.type === 'ABB' ? 'Automated batch' : 'Simple batch'} blender, ${b.hall.toLowerCase()}`));
    S.lines.forEach(l => add('Line', l.id, `${l.id} · Filling line, ${HUB.info.HALLS[l.hall]}`));
    S.isoCranes.forEach(c => add('Crane', c.id, `${c.id} · ISO crane position, bay ${c.bay}`));
    HUB.info.GRADES.forEach(G => add('Product', G.code, G.label));
  }
  return out;
}

// ── Mutable store actions (simulation only; no equipment is controlled) ─
export const LOG = [];
export function ackEx(id, who, at) { const e = EXCEPTIONS.find(x => x.id === id); if (e && !e.ack) { e.ack = { by: who, at }; if (e.status === 'Open') e.status = 'Acknowledged'; } }
export function resolveEx(id, who, at, note) { const e = EXCEPTIONS.find(x => x.id === id); if (e) { e.res = { by: who, at, note: note || 'Resolved by operator.' }; e.status = 'Resolved'; } }

// ── Live clock (simulation only; no equipment is controlled) ───────────
// The network runs in 5-minute slots. Product moves continuously; at every slot boundary new activity is
// generated: vessels, truck loading, pipeline and hydrant runs, blends, lab results, releases and the odd
// pump trip. Random draws are keyed to the run and the slot, so a reopened console replays the same story.
const SLOT = 5;
const diurnal = m => 0.7 * Math.sin((clockMin(m) - 600) / 1440 * 2 * Math.PI); // tank temperature swing, warmest late afternoon
const wave = (id, m, amp) => { const h = hash(id) & 1023; return 1 + amp * (0.67 * Math.sin(m / 3.7 + h) + 0.33 * Math.sin(m / 1.3 + h * 2)); };
const R = key => rng(hash(BASE + '|' + key));
const pick = (r, a) => a[Math.floor(r() * a.length)];
const between = (r, lo, hi, step = 1) => Math.round((lo + r() * (hi - lo)) / step) * step;
const ymd = m => { const d = local(m, 'WIB'); return pad(d.getUTCFullYear() % 100) + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); };
const SEQ = {};
function seq(key, list, re) { if (SEQ[key] == null) SEQ[key] = list.reduce((a, x) => { const m = re.exec(x.id); return m ? Math.max(a, +m[1]) : a; }, 0); return ++SEQ[key]; }
const VESSELS = ['MT Arunika Bahari', 'MT Seruni Jaya', 'MT Kencana Samudra', 'MT Larasati Timur', 'MT Tirta Mandala', 'MT Gelora Bahari', 'MT Baruna Sakti', 'MT Pelangi Timur', 'MT Mutiara Selatan', 'MT Surya Kencana', 'MT Bintang Selatan', 'MT Dewi Samudra', 'MT Cahaya Bahari', 'MT Rajawali Biru', 'MT Anggrek Laut', 'MT Sinar Kartika', 'MT Nirwana Jaya', 'MT Puspa Bahari', 'MT Melati Samudra', 'MT Kirana Timur', 'MT Samudra Abadi', 'MT Laut Teduh', 'MT Mega Lestari', 'MT Citra Samudra'];
const COTS = ['COT 1P / 1S', 'COT 2P / 2S', 'COT 1–4 P/S', 'COT 3P / 3S / 5C', 'COT 1–6 P/S', 'COT 2P / 2S / 4P / 4S'];
const RON = { R90: 90, R92: 92, R95: 95, R98: 98 };
const LIVE = ['Scheduled', 'Delayed', 'In progress', 'Paused'];
const QUEUE = []; // follow-ups due later: samples after a receipt or blend
const busy = (t, id) => TRANSFERS.some(tr => tr.term === t.id && LIVE.includes(tr.state) && (tr.dst === id || srcsOf(tr).some(([x]) => x === id))) || BLENDS.some(b => b.term === t.id && (b.state === 'Scheduled' || b.state === 'In progress') && (b.dst === id || b.comps.some(c => c.tank === id)));
const free = (t, k) => k.status === 'Idle' && k.q === 'Released' && !busy(t, k.id);
const room = k => k.hla - k.vol - 300;
const spare = k => stock(k).avail - 300;
const fill = t => { let v = 0, c = 0; t.tanks.forEach(k => { if (k.kind === 'product') { v += k.vol; c += k.nominal; } }); return c ? v / c : 0; };
const officer = tid => tid === 'PLM' ? 'S. Wulandari · Quality officer' : tid === 'PLJ' ? 'M. Lubis · Quality officer' : 'Quality officer · ' + tid;
const trfId = (t, s) => `TRF-${t.id}-${ymd(s).slice(0, 2)}-${String(seq('TRF' + t.id, TRANSFERS, new RegExp(`^TRF-${t.id}-\\d\\d-(\\d+)$`))).padStart(4, '0')}`;
function add(tr) { Object.assign(tr, { gen: true, pauses: [], recv: 0, qty: 0 }); TRANSFERS.push(tr); derive(tr); mark(tr); return tr; }

function begin(tr, ev) {
  const t = term(tr.term), r = R('go' + tr.id);
  tr.state = 'In progress'; tr.flow0 = tr.flow0 || tr.rate || Math.round(tr.planned / 10); tr.flow = tr.flow0; tr.recv = tr.qty = 0; tr.active = true;
  if (tr.marine) {
    tr.press = +(5 + r() * 2).toFixed(1); tr.vesselPress = +(tr.press + 1.5 + r()).toFixed(1); tr.vesselTemp = +((tr.temp || 31) + r() * 0.4).toFixed(1);
    const k = t.tanks.find(x => x.id === tr.dst); if (k) { k.q = 'Awaiting test results'; k.batch = tr.batch; }
  }
  mark(tr);
  if (tr.vessel) ev.push(`${tr.vessel} ${tr.marine ? 'discharging' : 'loading'} at ${t.name} ${tr.berth} · ${fmt(tr.planned)} kL ${prod(tr.code).label}.`);
}
function blendTransfer(b) {
  const done = b.comps.reduce((a, c) => a + (c.done || 0), 0), t = term(b.term);
  const tr = { id: b.id, term: b.term, type: b.mode + ' blend', code: b.code, src: b.comps.map(c => c.tank).join(' + '), srcs: b.comps.map(c => [c.tank, c.qty / b.target]), dst: b.dst, pump: 'P-0' + (t.kind.startsWith('Aviation') ? 2 : t.tanks.length > 10 ? 4 : 3), planned: b.target, recv: Math.round(done), qty: done, flow: b.rate, flow0: b.rate, start: b.start, pauses: [], state: 'In progress', gen: b.gen };
  const k = t.tanks.find(x => x.id === b.dst); if (k) { k.batch = b.id; k.q = 'Awaiting test results'; }
  TRANSFERS.push(tr); derive(tr); mark(tr);
}
function settle(tr, end, ev) {
  const t = term(tr.term), blend = tr.type.includes('blend');
  tr.state = 'Completed'; tr.end = end; tr.flow = 0; tr.qty = tr.recv = tr.planned; tr.active = false;
  t.tanks.forEach(k => { if (k.activity && k.activity.ref === tr.id) { k.activity = null; k.status = k.id === tr.dst && (blend || tr.marine) ? 'Settling' : 'Idle'; if (k.id === tr.dst && blend) k.q = 'Awaiting test results'; } });
  const b = BLENDS.find(x => x.id === tr.id); if (b) { b.state = 'Awaiting test results'; b.end = end; b.comps.forEach(c => { c.done = c.qty; }); }
  if (tr.node === 'gantry') { ev.push(`${Math.round(tr.planned / tr.truck)} trucks loaded at ${t.name} ${tr.dst} · ${fmt(tr.planned)} kL ${prod(tr.code).label}.`); return; }
  if (!blend && !tr.vessel) return; // routine pipeline and hydrant runs finish quietly
  ev.push(`${tr.id} completed · ${fmt(tr.planned)} kL ${t.tanks.some(k => k.id === tr.dst) ? 'received' : 'loaded'}${blend ? '. Batch awaiting test results — not released' : ''}.`);
  if (blend || tr.marine) { const k = t.tanks.find(x => x.id === tr.dst); QUEUE.push({ at: end + between(R('q' + tr.id), 20, 60, 5), run: at => takeSample(t, at, b ? b.id : k && k.batch, b ? { type: 'blend', id: b.id } : { type: 'tank', id: tr.dst }, tr.code, tr) }); }
}

// ── Quality: samples, results and release ─────────────────────────────
function testsFor(code) {
  if (SH.isLube(code)) return HUB.tests(code);
  const p = prod(code), d = Math.round(p.dens), T = (prop, method, unit, spec, now) => ({ prop, method, unit, spec, now });
  if (p.fam === 'Gasoline') return [T('Appearance', 'Visual', '', 'Clear & bright', 1), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '715 – 770', 1), T('Research octane number', 'ASTM D2699', 'RON', '≥ ' + (RON[code] || 92).toFixed(1)), T('Distillation FBP', 'ASTM D86', '°C', '≤ 215')];
  if (code === 'B0') return [T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '815 – 860', 1), T('Sulphur content', 'ASTM D5453', 'mg/kg', '≤ 50'), T('Water content', 'ASTM D6304', 'mg/kg', '≤ 200'), T('FAME content', 'EN 14078', '%v/v', '≤ 0.5')];
  if (code === 'B40') return [T('FAME content', 'EN 14078', '%v/v', '39.0 – 41.0'), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '840 – 870', 1), T('Oxidation stability', 'EN 15751', 'h', '≥ 35'), T('Water content', 'ASTM D6304', 'mg/kg', '≤ 350')];
  if (p.fam === 'Aviation') return [T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '775 – 840', 1), T('Flash point', 'IP 170', '°C', '≥ 38'), T('Freezing point', 'ASTM D5972', '°C', '≤ −47'), T('Thermal stability (JFTOT)', 'ASTM D3241', '—', 'Pass')];
  return [T('Appearance', 'Visual', '', 'Clear & bright', 1), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', `${d - 25} – ${d + 25}`, 1)];
}
function measure(x, code, r, bad) {
  if (SH.isLube(code)) return HUB.measure(x, code, r, bad);
  const p = prod(code), v = (lo, hi, dp) => +(lo + r() * (hi - lo)).toFixed(dp), B40 = code === 'B40', m = RON[code] || 92;
  const res = {
    'Appearance': () => bad ? 'Hazy' : 'Clear & bright',
    'Research octane number': () => bad ? v(m - 0.8, m - 0.2, 1) : v(m + 0.2, m + 0.9, 1),
    'Distillation FBP': () => bad ? v(216, 221, 0) : v(194, 210, 0),
    'Sulphur content': () => bad ? v(52, 60, 0) : v(18, 45, 0),
    'Water content': () => B40 ? (bad ? v(360, 420, 0) : v(120, 280, 0)) : (bad ? v(205, 260, 0) : v(60, 170, 0)),
    'FAME content': () => B40 ? (bad ? v(38.1, 38.8, 1) : v(39.5, 40.6, 1)) : (bad ? v(0.6, 0.9, 1) : v(0, 0.3, 1)),
    'Oxidation stability': () => bad ? v(29, 34, 0) : v(37, 46, 0),
    'Flash point': () => bad ? v(35, 37.5, 1) : v(40, 48, 1),
    'Freezing point': () => bad ? v(-46.5, -45, 1) : v(-56, -49, 1),
    'Thermal stability (JFTOT)': () => bad ? 'Fail' : 'Pass',
  }[x.prop];
  const result = res ? res() : x.prop.startsWith('Density') ? v(p.dens - 1.5, p.dens + 1.5, 1) : (x.result != null ? x.result : '—');
  return { prop: x.prop, method: x.method, result, unit: x.unit, spec: x.spec, status: res && bad ? 'Failed' : 'Passed' };
}
function takeSample(t, at, batch, link, code, tr) {
  if (!batch || SAMPLES.some(x => x.batch === batch && (x.decision === 'Pending' || (tr && x.at >= tr.start)))) return; // already sampled during this movement
  const r = R('smp' + batch), id = `S-${t.id}-${ymd(at)}-${String(seq('S' + t.id, SAMPLES, new RegExp(`^S-${t.id}-\\d{6}-(\\d+)$`))).padStart(3, '0')}`;
  const tests = testsFor(code).map(x => x.now ? measure(x, code, r, false) : { prop: x.prop, method: x.method, result: null, unit: x.unit, spec: x.spec, status: 'Pending' });
  const b = BLENDS.find(x => x.id === batch);
  SAMPLES.unshift({ id, term: t.id, code, batch, loc: `${b ? b.dst : link.id} · upper / middle / lower running sample`, link, at, status: 'Pending', lab: `LAB-${t.id} · job ${ymd(at).slice(0, 2)}-${between(r, 1000, 9999)}`, decision: 'Pending', by: null, tests, resAt: at + between(r, 90, 180, 5), gen: true });
  if (b && !b.sample) b.sample = id;
  if (!TRACE[batch] && tr && tr.vessel) TRACE[batch] = { product: code, tank: link.id, comps: [{ c: code, tank: tr.vessel, batch: `Cargo ${tr.voyage}`, share: 100, src: tr.id, docs: [`Bill of lading ${tr.voyage}`, 'Load-port certificate of quality'] }], docs: [`Tank sample ${id}`] };
}
function results(smp, s, ev) {
  const r = R('res' + smp.id), bad = r() < 0.04 ? Math.floor(r() * smp.tests.length) : -1;
  smp.tests = smp.tests.map((x, i) => x.status === 'Pending' ? measure(x, smp.code, r, i === bad) : x);
  smp.status = smp.tests.some(x => x.status === 'Failed') ? 'Failed' : 'Passed';
  smp.decAt = s + between(r, 30, 90, 5);
  if (smp.status === 'Failed') ev.push(`${smp.id} · ${smp.tests.find(x => x.status === 'Failed').prop} out of specification for ${smp.batch}.`);
}
function decide(smp, s, ev) {
  const t = term(smp.term), b = BLENDS.find(x => x.id === smp.batch);
  const ready = smp.link.type === 'blend' ? b && b.state === 'Awaiting test results' : !TRANSFERS.some(x => x.term === smp.term && x.dst === smp.link.id && x.active);
  if (!ready) return; // a running sample waits until the tank or batch is complete
  const ok = smp.status === 'Passed';
  smp.decision = ok ? 'Released' : 'On hold'; smp.by = { who: officer(t.id), at: s };
  const k = t.tanks.find(x => x.batch === smp.batch); if (k) { k.q = ok ? 'Released' : 'On hold'; if (k.status === 'Settling') k.status = 'Idle'; }
  if (b) { b.state = ok ? 'Released' : 'On hold'; if (ok && b.certs) b.certs = b.certs.map(([n, , ref]) => [n, 'Received', ref || `DOC-${t.id}-${between(R('doc' + b.id + n), 5000, 9999)}`]); }
  ev.push(ok ? `${smp.batch} released at ${t.name} · all tests passed.` : `${smp.batch} placed on hold at ${t.name}.`);
}

// ── Generators ─────────────────────────────────────────────────────────
function genVessel(t, s, r, berth, after) {
  const bi = t.marine.indexOf(berth) + 1, vessel = pick(r, VESSELS.filter(v => !TRANSFERS.some(x => x.vessel === v && x.state !== 'Completed'))); if (!vessel) return;
  const arrive = Math.max(s + between(r, 20, 120, 5), after - between(r, 30, 90, 5)), start = Math.max(arrive + between(r, 30, 75, 5), Math.ceil(after / 5) * 5);
  const base = { id: trfId(t, s), term: t.id, vessel, voyage: 'V.' + between(r, 1000, 9999), berth, arm: 'MLA-' + bi, meter: 'FM-0' + bi, comp: pick(r, COTS), arrive, start, state: 'Scheduled', flow: null };
  if (t.shipOut && fill(t) > 0.55 && r() < 0.6) { // strategic storage also loads vessels out
    const k = t.tanks.filter(x => x.kind === 'product' && free(t, x) && spare(x) >= 6000).sort((a, b) => spare(b) - spare(a))[0]; if (!k) return;
    add({ ...base, type: 'Ship loading', code: k.code, src: k.id, dst: `${berth} · ${vessel}`, node: 'ship', pump: 'P-01', planned: Math.min(Math.round(spare(k)), between(r, 8000, 20000)), flow0: between(r, 1200, 2000, 10), batch: k.batch });
    return;
  }
  const ks = t.tanks.filter(k => k.code !== 'FAME' && free(t, k) && room(k) >= Math.max(800, k.nominal * 0.3)).sort((a, b) => room(b) / b.nominal - room(a) / a.nominal);
  const k = pick(r, ks.slice(0, 3)); if (!k) return;
  const p = prod(k.code), planned = Math.min(30000, between(r, room(k) * 0.55, room(k) * 0.85));
  add({ ...base, type: 'Ship-to-shore', code: k.code, dst: k.id, planned, flow0: Math.max(300, between(r, planned / 9, planned / 5, 10)), temp: +(30 + r() * 2).toFixed(1), dens: +(p.dens + (r() - 0.5) * 2).toFixed(1), batch: `${t.id}-${p.short.replace(/[^A-Z0-9.]/gi, '')}-${ymd(s).slice(0, 4)}-${pad(30 + seq('B' + t.id, [], /$^/))}` });
}
function genTruck(t, s, r) {
  const used = new Set();
  TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry').forEach(x => (x.dst.match(/\d+(?:\s*[–-]\s*\d+)?/g) || []).forEach(g => { const [a, b] = g.split(/[–-]/).map(Number); for (let i = a; i <= (b || a); i++) used.add(i); }));
  EXCEPTIONS.forEach(e => { const m = e.term === t.id && e.status !== 'Resolved' && /Gantry bay (\d+)/.exec(e.asset); if (m) used.add(+m[1]); });
  const k = pick(r, t.tanks.filter(x => x.kind === 'product' && free(t, x) && spare(x) >= 1500).sort((a, b) => spare(b) - spare(a)).slice(0, 4)); if (!k) return;
  const truck = /^B/.test(k.code) ? 32 : t.truck <= 4 ? 16 : 24, flow0 = Math.max(20, Math.round(between(r, 80, 170) * (t.truckRate ?? 1))), n = flow0 > 135 ? 2 : 1;
  // any free bay (or pair of bays) along the shed, not always the first ones
  const starts = []; for (let i = 1; i + n - 1 <= t.truck; i++) { let ok = true; for (let j = i; j < i + n; j++) if (used.has(j)) ok = false; if (ok) starts.push(i); }
  const a = starts.length ? (t.busy ? starts[Math.floor(r() * starts.length)] : starts[0]) : 0;
  const planned = Math.floor(Math.min(between(r, 240, 720), spare(k)) / truck) * truck; // a run of trucks off one tank, so tanks rotate between loading and receiving
  if (!a || planned < truck * 6) return;
  add({ id: trfId(t, s), term: t.id, type: 'Truck dispatch', truck, code: k.code, src: k.id, dst: n === 1 ? `Gantry bay ${a}` : `Gantry bays ${a}–${a + n - 1}`, node: 'gantry', pump: pick(r, ['P-01', 'P-02']), planned, flow: flow0, flow0, start: s, state: 'In progress' });
}
function genFeed(t, s, r, node) { // hydrant or outbound pipeline, run back to back, rotating across tanks
  const k = pick(r, t.tanks.filter(x => x.kind === 'product' && free(t, x) && spare(x) >= 600).sort((a, b) => spare(b) - spare(a)).slice(0, 3)); if (!k) return;
  const size = Math.min(1, t.tanks.reduce((a, x) => a + x.nominal, 0) / 30000); // small airport depots draw less
  const flow0 = node === 'hydrant' ? Math.round(between(r, 150, 420) * size) : between(r, 280, 420);
  add({ id: trfId(t, s), term: t.id, type: node === 'hydrant' ? 'Hydrant dispatch' : 'Pipeline dispatch', code: k.code, src: k.id, dst: node === 'hydrant' ? 'Hydrant network' : t.pipeOut, node, pump: node === 'hydrant' ? 'P-01' : 'P-02', planned: Math.min(Math.round(spare(k)), between(r, 800, 2500)), flow: flow0, flow0, start: s, state: 'In progress' });
}
function genInflow(t, s, r, type, comp) { // pipeline or road receipt into the emptiest tank; comp: bio components by road
  const k = t.tanks.filter(x => (comp ? x.code === comp : x.kind === 'product') && free(t, x) && room(x) >= (comp ? 400 : Math.max(300, x.nominal * 0.25))).sort((a, b) => a.vol / a.nominal - b.vol / b.nominal)[0]; if (!k) return;
  const flow0 = comp ? between(r, 150, 300) : between(r, 250, 450); // components unload from several road tankers at once
  add({ id: trfId(t, s), term: t.id, type, code: k.code, src: type === 'Road receipt' ? 'Road tankers' : 'Pipeline', dst: k.id, planned: between(r, room(k) * 0.5, room(k) * 0.85), flow: flow0, flow0, start: s, state: 'In progress' });
}
function genBlend(t, s, r, ev) {
  if (BLENDS.some(b => b.term === t.id && (b.state === 'Scheduled' || b.state === 'In progress'))) return; // one batch on the skid at a time
  let code, dst, src, target = 0;
  for (const c of [...t.blend.products].sort(() => r() - 0.5)) {
    const rec = recipeFor(t, c); if (!rec) continue;
    dst = t.tanks.filter(k => k.code === c && free(t, k) && room(k) >= Math.min(1000, k.nominal * 0.25)).sort((a, b) => room(b) - room(a))[0]; if (!dst) continue; // small depots run small batches
    src = rec.comps.map(([cc, pct]) => ({ c: cc, pct, k: t.tanks.filter(k => k.code === cc && free(t, k) && spare(k) > 300).sort((a, b) => spare(b) - spare(a))[0] }));
    if (src.some(x => !x.k)) continue;
    target = Math.floor(Math.min(room(dst) * 0.9, between(r, 1800, t.blend.mode === 'Inline' ? 4000 : 3200), ...src.map(x => spare(x.k) / x.pct * 100)) / 10) * 10;
    if (target >= Math.min(1000, dst.nominal * 0.25)) { code = c; break; }
  }
  if (!code) return;
  const comps = src.map(x => ({ c: x.c, tank: x.k.id, qty: Math.round(target * x.pct / 100) })); comps[0].qty += target - comps.reduce((a, c) => a + c.qty, 0);
  const id = `BLD-${t.id}-${ymd(s).slice(0, 4)}-${String(seq('BLD' + t.id, BLENDS, new RegExp(`^BLD-${t.id}-\\d{4}-(\\d+)$`))).padStart(3, '0')}`, start = s + between(r, 15, 45, 5);
  const b = { id, term: t.id, code, mode: t.blend.mode, state: 'Scheduled', target, dst: dst.id, comps, rate: t.blend.mode === 'Inline' ? between(r, 550, 850, 2) : between(r, 600, 1000, 10), start, created: `${t.id === 'PLM' ? 'R. Hakim' : 'Shift supervisor · ' + t.id} · ${tm(s, t.tz, { date: true })}`, gen: true };
  if (prod(code).fam === 'Aviation') { b.certs = [[`HEFA-SPK component certificate · lot HS-${ymd(s).slice(0, 4)}-${between(r, 10, 99)}`, 'Received', `DOC-${t.id}-${between(r, 5000, 9999)}`], [`Conventional jet refinery certificate · JFC batch ${ymd(s).slice(0, 4)}-${between(r, 10, 99)}`, 'Received', `DOC-${t.id}-${between(r, 5000, 9999)}`], ['Blended batch certificate of analysis', 'Pending', null], ['Release certificate (RCQ)', 'Not issued', null]]; b.pathway = 'HEFA-SPK synthetic blending component · pathway per terminal procedure'; }
  BLENDS.push(b);
  TRACE[id] = { product: code, tank: dst.id, comps: src.map(x => ({ c: x.c, tank: x.k.id, batch: x.k.batch || '—', share: x.pct, src: 'Released tank stock', docs: [] })), docs: [`Blend order ${id}`] };
  ev.push(`${id} scheduled at ${t.name} · ${fmt(target)} kL ${prod(code).label} into ${dst.id}, start ${tm(start, t.tz)}.`);
}
function trip(tr, s, r, ev) { // vessel cargo pump trip pauses the discharge for a while
  const id = 'EX-' + seq('EX', EXCEPTIONS, /^EX-(\d+)$/);
  tr.state = 'Paused'; tr.flow = 0; tr.pauses.push([s, null, 'Vessel cargo pump trip (vessel side)']); tr.resumeAt = s + between(r, 20, 60, 5); tr.trip = id;
  EXCEPTIONS.unshift({ id, sev: 'attention', term: tr.term, asset: tr.vessel, what: 'Vessel cargo pump trip — transfer paused', since: s, op: tr.id, owner: `Loading master · ${tr.berth}`, status: 'Open', ack: null, res: null, gen: true });
  mark(tr); ev.push(`${tr.vessel} cargo pump tripped · ${tr.id} paused.`);
}
function bayFault(t, s, r, ev) { // a loading arm fault isolates one gantry bay for a while
  const out = new Set(EXCEPTIONS.filter(e => e.term === t.id && e.status !== 'Resolved' && /Gantry bay/.test(e.asset)).map(e => e.asset));
  const bay = 1 + Math.floor(r() * t.truck); if (out.has('Gantry bay ' + bay)) return;
  const e = { id: 'EX-' + seq('EX', EXCEPTIONS, /^EX-(\d+)$/), sev: 'attention', term: t.id, asset: 'Gantry bay ' + bay, what: 'Loading arm fault — bay isolated', since: s, op: 'Truck loading continues on the remaining bays', owner: 'Maintenance technician on call', status: 'Open', ack: null, res: null, gen: true };
  EXCEPTIONS.unshift(e); ev.push(`${t.name} gantry bay ${bay} out of service · loading arm repair.`);
  QUEUE.push({ at: s + between(r, 30, 120, 5), run: at => { if (e.status === 'Resolved') return; e.status = 'Resolved'; e.ack = e.ack || { by: 'Maintenance technician', at: s + 5 }; e.res = { by: 'Maintenance technician', at, note: 'Loading arm repaired; bay returned to service.' }; } });
}
// story alarms that clear on their own: swell at Biak eases, the Sambu meter comes back
const CLEARS = [
  ['EX-3107', REF + 300, 'D. Rumbewas', 'Swell below berthing limit; Berth 1 reopened.'],
  ['EX-3117', REF + 200, 'Control room · SMB', 'FM-02 communication restored; metered flow available again.', () => { const tr = TRANSFERS.find(x => x.id === 'TRF-SMB-26-0144'); if (tr && tr.meterLost != null) { delete tr.meterLost; tr.flow0 = tr.lastFlow; } }],
];
const prune = (a, old) => { for (let i = a.length - 1; i >= 0; i--) if (old(a[i])) a.splice(i, 1); };

// slot boundary: follow-ups, quality, alarms and new activity
function generate(s, ev) {
  QUEUE.sort((a, b) => a.at - b.at); while (QUEUE.length && QUEUE[0].at <= s) QUEUE.shift().run(s);
  CLEARS.forEach(([id, at, by, note, fix]) => { const e = EXCEPTIONS.find(x => x.id === id); if (e && e.status !== 'Resolved' && s >= at) { e.status = 'Resolved'; e.ack = e.ack || { by, at }; e.res = { by, at: s, note }; if (fix) fix(); } });
  TRANSFERS.forEach(tr => {
    if (tr.ext) return; // superhub records are run by the superhub
    if (tr.state === 'Delayed') { // waits while its cause is open, then berths
      if (EXCEPTIONS.some(e => e.status !== 'Resolved' && e.op.includes(tr.id))) { if (tr.start < s + 30) tr.start = Math.ceil(s / 15) * 15 + 60; }
      else { tr.state = 'Scheduled'; tr.start = Math.max(tr.start, Math.ceil(s / 15) * 15 + 60); ev.push(`${tr.vessel} cleared to berth at ${term(tr.term).name} · discharge from ${tm(tr.start, term(tr.term).tz)}.`); }
    }
    if (tr.state === 'Paused' && tr.resumeAt == null) tr.resumeAt = Math.max(s + 30, (tr.pauses.find(p => p[1] == null) || [s])[0] + between(R('rs' + tr.id), 150, 300, 5));
    if (tr.marine && tr.state === 'In progress' && tr.meterLost == null) { const r = R(`trip|${tr.id}|${s}`); if (r() < 0.004) trip(tr, s, r, ev); }
  });
  SAMPLES.forEach(smp => {
    if (smp.decision !== 'Pending') return;
    if (smp.status === 'Pending') { if (smp.resAt == null) smp.resAt = Math.max(smp.at + 120, REF + between(R('ra' + smp.id), 20, 240, 5)); if (s >= smp.resAt) results(smp, s, ev); }
    else if ((smp.status === 'Passed' || smp.status === 'Failed') && s >= (smp.decAt ?? 0)) decide(smp, s, ev);
  });
  TERMINALS.forEach(t => {
    if (t.superhub) return; // the superhub generates its own activity below
    const r = R(`${t.id}|${s}`), running = f => TRANSFERS.filter(x => x.term === t.id && x.active && f(x)).length;
    (t.marine || []).forEach(berth => { // one vessel alongside and up to two more waiting at every berth
      if (EXCEPTIONS.some(e => e.term === t.id && e.status !== 'Resolved' && e.asset === berth)) return; // berth closed
      const on = TRANSFERS.filter(x => x.term === t.id && x.berth === berth && LIVE.includes(x.state));
      if (on.length < 3 && r() < [0.75, 0.4, 0.2][on.length]) genVessel(t, s, r, berth, on.length ? Math.max(...on.map(x => x.etaMin || x.start + 480)) + 30 : s);
    });
    if (t.truck) for (let i = 0; i < 3; i++) if (running(x => x.node === 'gantry') < (t.busy ?? t.truck) && r() < 0.85) genTruck(t, s, r); // bays loading round the clock, as many as the storage supports
    if (t.hydrant && running(x => x.node === 'hydrant') < (t.tanks.length >= 7 ? 3 : 2) && r() < 0.75) genFeed(t, s, r, 'hydrant');
    if (t.pipeOut && running(x => x.node === 'pipeout') < 2 && r() < 0.75) genFeed(t, s, r, 'pipeout');
    if (t.pipeIn) { const type = /^Road/.test(t.pipeIn) ? 'Road receipt' : 'Pipeline receipt'; if (running(x => x.type === type && !['FAME', 'HEFA'].includes(x.code)) < (t.tanks.length >= 7 ? 3 : 2) && r() < 0.6) genInflow(t, s, r, type, false); }
    ['FAME', 'HEFA'].forEach(c => { if (t.tanks.some(k => k.code === c) && running(x => x.type === 'Road receipt' && x.code === c) < 2 && r() < 0.6) genInflow(t, s, r, 'Road receipt', c); });
    if (t.blend && r() < 0.7) genBlend(t, s, r, ev);
    if (t.truck && r() < 0.003) bayFault(t, s, r, ev);
  });
  HUB.generate(s, ev);
  prune(TRANSFERS, x => x.state === 'Completed' && x.end < s - 2880);
  prune(BLENDS, x => x.state === 'Released' && x.end != null && x.end < s - 4320);
  prune(SAMPLES, x => x.decision !== 'Pending' && x.at < s - 4320);
  prune(EXCEPTIONS, x => x.status === 'Resolved' && x.res && x.res.at < s - 1440);
}

// product movement between NOW and `to` (both inside one slot)
function advance(to, ev) {
  const from = NOW, slot = Math.floor(from / SLOT + 1e-9) * SLOT;
  BLENDS.forEach(b => {
    if (b.state === 'Scheduled' && b.start != null && b.start <= to) { b.state = 'In progress'; b.comps.forEach(c => { c.done = 0; c.flow = Math.round(b.rate * c.qty / b.target); }); ev.push(`${b.id} started into ${b.dst}.`); }
    if (b.state === 'In progress' && !TRANSFERS.some(tr => tr.id === b.id)) blendTransfer(b);
  });
  TRANSFERS.forEach(tr => {
    if (tr.ext) return;
    if (tr.state === 'Scheduled' && tr.start <= to) begin(tr, ev);
    if (tr.state === 'Paused' && tr.resumeAt != null && tr.resumeAt <= to) {
      const p = tr.pauses.find(x => x[1] == null), at = tr.resumeAt; if (p) p[1] = at;
      tr.state = 'In progress'; tr.resumedAt = at; tr.resumeAt = null; tr.flow0 = tr.flow0 || Math.round(tr.avgRate) || Math.round(tr.planned / 10); mark(tr);
      const e = tr.trip && EXCEPTIONS.find(x => x.id === tr.trip);
      if (e) { e.status = 'Resolved'; e.what = `Vessel cargo pump trip — transfer paused ${Math.round(at - e.since)} min`; e.ack = e.ack || { by: e.owner.split(' · ')[0], at: e.since + 5 }; e.res = { by: e.owner.split(' · ')[0], at, note: `Vessel pump restarted; transfer resumed ${tm(at, term(tr.term).tz)}.` }; }
      ev.push(`${tr.id} resumed${tr.vessel ? ' · ' + tr.vessel : ''}.`);
    }
    if (tr.state !== 'In progress') return;
    // flow holds for the whole slot, so the result does not depend on how often the page ticks
    if (tr.flow0) tr.flow = Math.round(tr.flow0 * wave(tr.id, slot, 0.012));
    if (tr.press != null) { if (tr.press0 == null) tr.press0 = tr.press; tr.press = +(tr.press0 * wave(tr.id + 'p', slot, 0.02)).toFixed(1); }
    const rate = tr.flow != null ? tr.flow : tr.lastFlow; // meter offline: progress from tank gauging
    const t0 = Math.max(from, tr.start, tr.resumedAt ?? -Infinity), mins = to - t0;
    if (!(rate > 0) || mins <= 0) return;
    const t = term(tr.term), dst = t.tanks.find(k => k.id === tr.dst);
    let q = Math.min(rate * mins / 60, tr.planned - tr.qty);
    if (dst && q > dst.moc - 50 - dst.vol) { q = Math.max(0, dst.moc - 50 - dst.vol); tr.planned = tr.qty + q; } // operator stops the receipt at the tank limit
    if (q > 0) {
      tr.qty += q; tr.recv = tr.truck ? Math.floor(tr.qty / tr.truck + 1e-9) * tr.truck : Math.round(tr.qty);
      if (dst) dst.vol += q;
      srcsOf(tr).forEach(([sid, sh]) => { const k = t.tanks.find(x => x.id === sid); if (k) k.vol -= q * sh; });
      const b = BLENDS.find(x => x.id === tr.id);
      if (b) { const fs = b.comps.reduce((a, c) => a + (c.flow || 0), 0) || 1; b.comps.forEach(c => { c.done = Math.min(c.qty, (c.done || 0) + q * (c.flow || 0) / fs); }); }
    }
    if (tr.qty >= tr.planned - 1e-6) settle(tr, t0 + Math.max(0, q) / rate * 60, ev);
  });
  HUB.advance(from, to, ev);
  NOW = to;
  TRANSFERS.forEach(tr => { if (tr.active && !tr.ext) mark(tr); derive(tr); });
  TERMINALS.forEach(t => t.tanks.forEach(k => { k.temp = +(k.temp0 - diurnal(REF) + diurnal(NOW)).toFixed(1); }));
}
// Moves the network forward to the real clock. Returns events worth telling the operator about.
export function tick(to = Date.now() / 60000 - BASE) {
  const ev = [];
  while (NOW < to) {
    const edge = (Math.floor(NOW / SLOT + 1e-9) + 1) * SLOT, next = Math.min(to, edge);
    advance(next, ev);
    if (next === edge) generate(edge, ev);
  }
  SNAPSHOT = `${day(NOW, 'WIB', true)} · ${hhmm(NOW)} WIB`;
  return ev;
}
// run identity: story vessels get this run's names and voyages, record ids move on, and batch and sample codes carry
// the run's own date, so no two runs read alike (every device still sees the same run at the same moment)
const FLEET = ['MT Bahari Nusantara', 'MT Cakra Samudra', 'MT Dewi Lautan', 'MT Elang Bahari', 'MT Fajar Kencana', 'MT Gema Samudra', 'MT Harapan Jaya', 'MT Intan Pertiwi', 'MT Jaladri Mas', 'MT Kartika Bahari', 'MT Lestari Abadi', 'MT Mega Samudra', 'MT Nirwana Laut', 'MT Ombak Biru', 'MT Pusaka Nusa', 'MT Ratu Selat', 'MT Sakti Bahari', 'MT Tanjung Mas', 'MT Ufuk Timur', 'MT Wahana Laut', 'MT Arta Samudra', 'MT Bima Sakti', 'MT Candra Kirana', 'MT Dharma Bahari', 'MT Embun Pagi', 'MT Garuda Laut', 'MT Hasta Karya', 'MT Indah Kencana', 'MT Jala Pratama', 'MT Kusuma Bahari', 'MT Laksana Jaya', 'MT Merak Laut', 'MT Nusa Indah', 'MT Pandu Samudra', 'MT Rajawali Bahari', 'MT Selat Mas', 'MT Teratai Biru', 'MT Wijaya Kusuma', 'MT Anggrek Timur', 'MT Bunga Laut'];
{ const rr = rng(hash('id|' + ANCHOR)), d0 = local(REF, 'WIB'), yy = pad(d0.getUTCFullYear() % 100), mm = pad(d0.getUTCMonth() + 1), dd = pad(d0.getUTCDate());
  const pm = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1, 1)), ym0 = pad(pm.getUTCFullYear() % 100) + pad(pm.getUTCMonth() + 1);
  const offT = 40 + Math.floor(rr() * 3000), offE = 10 + Math.floor(rr() * 600), names = new Map(), pool = FLEET.slice().sort(() => rr() - 0.5);
  const seen = new Set(); const scan = o => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); Object.values(o).forEach(v => { if (typeof v === 'string') (v.match(/MT [A-Z][a-z]+ [A-Z][a-z]+/g) || []).forEach(n => { if (!names.has(n)) names.set(n, pool[names.size % pool.length]); }); else scan(v); }); };
  const stories = [TRANSFERS, EXCEPTIONS, BLENDS, SAMPLES, TRACE, SCHEDULE, LOG]; stories.forEach(scan);
  const voy = new Map(); TRANSFERS.forEach(tr => { if (tr.voyage && !voy.has(tr.voyage)) voy.set(tr.voyage, 'V.' + String(1000 + Math.floor(rr() * 8999))); });
  const fix = v => v
    .replace(/MT [A-Z][a-z]+ [A-Z][a-z]+/g, n => names.get(n) || n)
    .replace(/V\.\d{4}/g, x => voy.get(x) || x)
    .replace(/TRF-([A-Z]{3})-\d\d-(\d{4})/g, (_, a, n) => `TRF-${a}-${yy}-${String(100 + (+n + offT) % 9800).padStart(4, '0')}`)
    .replace(/EX-(\d{4})/g, (_, n) => `EX-${+n + offE}`)
    .replace(/S-([A-Z]{3})-\d{6}-/g, (_, a) => `S-${a}-${yy}${mm}${dd}-`)
    .replace(/-2610-/g, `-${yy}${mm}-`).replace(/-2609-/g, `-${ym0}-`);
  const done = new Set(); const walk = o => { if (!o || typeof o !== 'object' || done.has(o)) return; done.add(o);
    if (Array.isArray(o)) { o.forEach((v, i) => { if (typeof v === 'string') o[i] = fix(v); else walk(v); }); return; }
    Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string') o[k] = fix(v); else if (typeof v !== 'function') walk(v); }); };
  stories.forEach(walk); CLEARS.forEach(c => { c[0] = fix(c[0]); if (typeof c[3] === 'string') c[3] = fix(c[3]); });
  TERMINALS.forEach(t => { if (!t.superhub) t.tanks.forEach(k => { if (k.batch) k.batch = fix(k.batch); if (k.activity) k.activity.ref = fix(k.activity.ref); }); });
  Object.keys(TRACE).forEach(k => { const nk = fix(k); if (nk !== k) { TRACE[nk] = TRACE[k]; delete TRACE[k]; } });
}
// the lubricant superhub: its own plant model and simulation, sharing the run's clock, random keys and records
export const HUB = SH.createSuperhub({
  REF, SLOT, BASE, now: () => NOW, R, between, pick, rng, hash, tm, hhmm, day, dur, fmt, ymd, seq,
  term, tank, prod, stock, room, spare, recipeFor, srcsOf, derive, mark, add, takeSample,
  TERMINALS, TRANSFERS, BLENDS, SAMPLES, EXCEPTIONS, TRACE, QUEUE, LOG,
});
TERMINALS.forEach(t => t.tanks.forEach(k => { k.temp0 = k.temp; }));
tick(); // catch up from the reference moment to the real clock

// ── UI persistence ─────────────────────────────────────────────────────
export const ui = {
  load(key, def) { try { const v = JSON.parse(localStorage.getItem('tnops:' + key)); return v ? { ...def, ...v } : { ...def }; } catch (e) { return { ...def }; } },
  save(key, obj) { try { localStorage.setItem('tnops:' + key, JSON.stringify(obj)); } catch (e) { } },
};

// ── Icons (simple line glyphs) ─────────────────────────────────────────
export function icons(h) {
  const svg = (kids, s = 16) => h('svg', { width: s, height: s, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block', flex: 'none' }, 'aria-hidden': true }, ...kids);
  const p = d => h('path', { d });
  const c = (cx, cy, r, f) => h('circle', { cx, cy, r, fill: f ? 'currentColor' : 'none' });
  const I = {
    network: svg([c(3.5, 4, 1.6), c(12.5, 4, 1.6), c(8, 12.5, 1.6), p('M5.1 4h5.8M4.4 5.4l2.8 5.6M11.6 5.4l-2.8 5.6')]),
    tank: svg([p('M3 4.5C3 3.4 5.2 2.5 8 2.5s5 .9 5 2v7c0 1.1-2.2 2-5 2s-5-.9-5-2z'), p('M3 4.5c0 1.1 2.2 2 5 2s5-.9 5-2')]),
    transfer: svg([p('M2 5.5h10.5L10 3M14 10.5H3.5L6 13')]),
    blend: svg([p('M6 2v4.2L2.7 12.6a1 1 0 0 0 .9 1.4h8.8a1 1 0 0 0 .9-1.4L10 6.2V2M5 2h6M4.3 10h7.4')]),
    quality: svg([p('M8 1.8l5 2v3.9c0 3-2.1 5.1-5 6.5-2.9-1.4-5-3.5-5-6.5V3.8z'), p('M5.8 8l1.5 1.5 3-3')]),
    schedule: svg([p('M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3M5 9h2M9 9h2M5 11.2h2')]),
    inventory: svg([p('M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h5M5.5 10.5h3')]),
    insights: svg([p('M2.5 13.5h11M4.5 11V8.5M7.5 11V5M10.5 11V7M13 11V3')]),
    reports: svg([p('M4 1.5h5.5l3 3v10H4zM9.5 1.5v3h3M6.2 12V9.5M8.2 12V7.5M10.2 12V10')]),
    maint: svg([p('M10.4 2.3a3.1 3.1 0 0 0-3 4L2.9 10.8a1.5 1.5 0 0 0 2.1 2.1l4.6-4.6a3.1 3.1 0 0 0 4-3l-1.9 1.9-1.9-.4-.4-1.9z')]),
    docs: svg([p('M4 1.5h5.5l3 3v10H4zM9.5 1.5v3h3M6 8h4.5M6 10.5h4.5')]),
    admin: svg([c(8, 5, 2.7), p('M2.8 14c.7-2.6 2.7-4.1 5.2-4.1s4.5 1.5 5.2 4.1')]),
    config: svg([p('M2.5 4h11M2.5 8h11M2.5 12h11'), c(5.5, 4, 1.4, true), c(10.5, 8, 1.4, true), c(6.5, 12, 1.4, true)]),
    search: svg([c(7, 7, 4.5), p('M10.4 10.4L14 14')]),
    bell: svg([p('M4 11V7.2a4 4 0 0 1 8 0V11l1.3 1.3H2.7zM6.6 14h2.8')]),
    phone: svg([h('rect', { x: 4.5, y: 1.5, width: 7, height: 13, rx: 1.4 }), p('M7 12.3h2')]),
    chevD: svg([p('M4 6l4 4 4-4')]), chevR: svg([p('M6 4l4 4-4 4')]), chevL: svg([p('M10 4L6 8l4 4')]), chevU: svg([p('M4 10l4-4 4 4')]),
    close: svg([p('M4 4l8 8M12 4l-8 8')]), check: svg([p('M3 8.5l3 3 7-7')]),
    clock: svg([c(8, 8, 6), p('M8 4.6V8l2.4 1.5')]),
    pause: svg([p('M5.5 3.5v9M10.5 3.5v9')]), play: svg([p('M5 3.2l7.6 4.8L5 12.8z')]),
    lock: svg([p('M4 7.2h8v6.3H4zM5.6 7.2V5.3a2.4 2.4 0 0 1 4.8 0v1.9')]),
    arrowR: svg([p('M2.5 8h11M10 4.5L13.5 8 10 11.5')]),
    moon: svg([p('M13 9.6A5.4 5.4 0 1 1 6.4 3a4.4 4.4 0 0 0 6.6 6.6z')]),
    sun: svg([c(8, 8, 2.8), p('M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1')]),
    menu: svg([p('M2.5 4h11M2.5 8h11M2.5 12h11')]),
    filter: svg([p('M2 3h12L9.5 8.5V13l-3 1.5V8.5z')]),
    trace: svg([c(3.5, 8, 1.6), c(12.5, 3.5, 1.6), c(12.5, 12.5, 1.6), p('M5.1 8h3.4M8.5 3.5v9M8.5 3.5h2.4M8.5 12.5h2.4')]),
    vessel: svg([p('M1.5 10h13l-2 3.5h-9zM4 10V6.5h6V10M6 6.5V4h2')]),
    pump: svg([c(8, 8, 4.5), p('M8 3.5V1.8M12.5 8h1.8M6 8l1.5 1.5L10.5 6')]),
    signal: svg([p('M2.5 13v-1.5M6 13V9.5M9.5 13V7M13 13V4')]),
    grid: svg([p('M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z')]),
    rows: svg([p('M2.5 3.5h11M2.5 6.5h11M2.5 9.5h11M2.5 12.5h11')]),
    schematic: svg([c(4.5, 5, 2.2), c(11.5, 5, 2.2), p('M4.5 7.2V11h7V7.2M8 11v3')]),
    expand: svg([p('M6 3l5 5-5 5')]), collapse: svg([p('M10 3L5 8l5 5')]),
    flask: svg([p('M6 2v4.2L2.7 12.6a1 1 0 0 0 .9 1.4h8.8a1 1 0 0 0 .9-1.4L10 6.2V2M5 2h6')]),
    plus: svg([p('M8 3v10M3 8h10')]), minus: svg([p('M3 8h10')]),
    ext: svg([p('M9 2.5h4.5V7M13.5 2.5L7.5 8.5M12 9.5v4H2.5V4h4')]),
    pin: svg([p('M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z'), c(8, 6.5, 1.6)]),
    unplug: svg([p('M2 14l3.2-3.2M14 2l-3.2 3.2M5.5 7.2l3.3 3.3M7.2 5.5l3.3 3.3M4.4 8.3l3.3 3.3-1.2 1.2a2.3 2.3 0 0 1-3.3-3.3zM8.3 4.4l1.2-1.2a2.3 2.3 0 0 1 3.3 3.3l-1.2 1.2')]),
    eye: svg([p('M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z'), c(8, 8, 2)]),
  };
  const stat = (k, s = 14) => {
    const base = { width: s, height: s, viewBox: '0 0 16 16', style: { display: 'block', flex: 'none' }, 'aria-hidden': true };
    if (k === 'critical') return h('svg', base, h('polygon', { points: '5.3,1.2 10.7,1.2 14.8,5.3 14.8,10.7 10.7,14.8 5.3,14.8 1.2,10.7 1.2,5.3', fill: 'var(--crit)' }), h('path', { d: 'M8 4.4v4.6M8 11.2v.4', stroke: '#fff', strokeWidth: 1.9, strokeLinecap: 'round' }));
    if (k === 'attention') return h('svg', base, h('path', { d: 'M8 1.6l7 12.6H1z', fill: 'var(--warn)', strokeLinejoin: 'round' }), h('path', { d: 'M8 6v3.8M8 11.9v.3', stroke: '#2b2105', strokeWidth: 1.8, strokeLinecap: 'round' }));
    if (k === 'ok') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6.6, fill: 'var(--ok)' }), h('path', { d: 'M5 8.3l2 2 4-4.2', stroke: '#fff', strokeWidth: 1.7, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    if (k === 'info') return h('svg', base, h('rect', { x: 1.8, y: 1.8, width: 12.4, height: 12.4, rx: 2, fill: 'var(--info)' }), h('path', { d: 'M8 7.2v4.4M8 4.7v.3', stroke: '#fff', strokeWidth: 1.8, strokeLinecap: 'round' }));
    if (k === 'hold') return h('svg', base, h('rect', { x: 2, y: 2, width: 12, height: 12, rx: 1.5, fill: 'none', stroke: 'var(--ink2)', strokeWidth: 1.4 }), h('path', { d: 'M6.3 5.2v5.6M9.7 5.2v5.6', stroke: 'var(--ink2)', strokeWidth: 1.6, strokeLinecap: 'round' }));
    if (k === 'pending') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6, fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.4, strokeDasharray: '2.2 1.8' }));
    if (k === 'active') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6, fill: 'none', stroke: 'var(--acc)', strokeWidth: 1.4 }), h('path', { d: 'M6.3 5.3l4.2 2.7-4.2 2.7z', fill: 'var(--acc)' }));
    if (k === 'off') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 5.8, fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.4 }), h('path', { d: 'M4 12L12 4', stroke: 'var(--ink3)', strokeWidth: 1.4 }));
    return h('svg', base, h('circle', { cx: 8, cy: 8, r: 3.2, fill: 'var(--ink3)' }));
  };
  I.st = {}; ['critical', 'attention', 'ok', 'info', 'hold', 'pending', 'active', 'off', 'idle'].forEach(k => { I.st[k] = stat(k); });
  return I;
}
// maps any status string to a status icon kind
export function statKind(s) {
  if (!s) return 'idle';
  const x = s.toLowerCase();
  if (/critical|fail|comms lost|fault|closed|disconnected/.test(x)) return x.includes('fault') || x.includes('comms') ? 'attention' : 'critical';
  if (/attention|restricted|paused|delayed|missing|high level|stale|water/.test(x)) return 'attention';
  if (/hold/.test(x)) return 'hold';
  if (/awaiting|pending|scheduled|draft|settling/.test(x)) return 'pending';
  if (/progress|receiving|dispatching|blending|running/.test(x)) return 'active';
  if (/out of service|maintenance|offline/.test(x)) return 'off';
  if (/released|passed|operating|in service|completed|ok|accepted|resolved|verified|received/.test(x)) return 'ok';
  return 'idle';
}

// ── Charts (React elements built from data) ────────────────────────────
export function spark(h, vals, o = {}) {
  const w = o.w || 80, ht = o.h || 22; const v = vals.filter(x => x != null);
  if (!v.length) return null;
  const mn = Math.min(...v), mx = Math.max(...v), rg = mx - mn || 1;
  const pts = vals.map((y, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(ht - 2 - (y - mn) / rg * (ht - 4)).toFixed(1)}`).join(' ');
  return h('svg', { width: w, height: ht, viewBox: `0 0 ${w} ${ht}`, style: { display: 'block', overflow: 'visible' }, 'aria-hidden': true },
    h('polyline', { points: pts, fill: 'none', stroke: o.color || 'var(--ink2)', strokeWidth: 1.25, strokeLinejoin: 'round' }),
    h('circle', { cx: w, cy: ht - 2 - (v[v.length - 1] - mn) / rg * (ht - 4), r: 1.8, fill: o.color || 'var(--ink2)' }));
}
// line chart with hover. series: [{pts:[{t,v}], color, label, unit, dp, dash, area}]
export function lineChart(h, o) {
  const W = o.w || 640, H = o.h || 180, L = o.l ?? 48, R = o.r ?? 14, T = 12, B = 24;
  const xs = o.series.flatMap(s => s.pts.map(p => p.t));
  const x0 = o.x0 ?? Math.min(...xs), x1 = o.x1 ?? Math.max(...xs);
  const vs = o.series.flatMap(s => s.pts.map(p => p.v)).filter(v => v != null);
  let y0 = o.y0 ?? Math.min(...vs), y1 = o.y1 ?? Math.max(...vs); if (o.y0 == null) { const pd = (y1 - y0) * 0.12 || 1; y0 -= pd; y1 += pd; }
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const kids = [];
  const ticks = o.yTicks || 4;
  for (let i = 0; i <= ticks; i++) { const v = y0 + (y1 - y0) * i / ticks; kids.push(h('line', { key: 'g' + i, x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--line2)', strokeWidth: 1 })); kids.push(h('text', { key: 'gt' + i, x: L - 6, y: Y(v) + 3.5, textAnchor: 'end', fontSize: 10, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, fmt(v, o.ydp ?? 0))); }
  (o.bands || []).forEach((b, i) => { const a = X(Math.max(b.a, x0)), z = X(Math.min(b.b ?? x1, x1)); kids.push(h('rect', { key: 'b' + i, x: a, y: T, width: Math.max(0, z - a), height: H - T - B, fill: b.fill || 'var(--warnSoft)' })); if (b.label) kids.push(h('text', { key: 'bt' + i, x: a + 4, y: T + 11, fontSize: 10, fill: 'var(--warnInk)', fontFamily: 'Hanken Grotesk', fontWeight: 500 }, b.label)); });
  (o.refs || []).forEach((r, i) => { kids.push(h('line', { key: 'r' + i, x1: L, x2: W - R, y1: Y(r.v), y2: Y(r.v), stroke: r.color || 'var(--ink3)', strokeDasharray: '4 3', strokeWidth: 1 })); kids.push(h('text', { key: 'rt' + i, x: W - R - 2, y: Y(r.v) - 4, textAnchor: 'end', fontSize: 10, fill: r.color || 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, r.label)); });
  (o.xTicks || []).forEach((t, i) => { kids.push(h('line', { key: 'x' + i, x1: X(t.t), x2: X(t.t), y1: H - B, y2: H - B + 4, stroke: 'var(--line)' })); kids.push(h('text', { key: 'xt' + i, x: X(t.t), y: H - 6, textAnchor: 'middle', fontSize: 10, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, t.label)); });
  kids.push(h('line', { key: 'base', x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: 'var(--line)' }));
  o.series.forEach((s, si) => {
    let d = ''; let pen = false;
    s.pts.forEach(p => { if (p.v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); pen = true; });
    if (s.area && d) { const f = s.pts.filter(p => p.v != null); kids.push(h('path', { key: 'a' + si, d: d + `L${X(f[f.length - 1].t)} ${H - B}L${X(f[0].t)} ${H - B}Z`, fill: s.color, opacity: 0.08 })); }
    kids.push(h('path', { key: 's' + si, d, fill: 'none', stroke: s.color, strokeWidth: s.width || 1.6, strokeDasharray: s.dash, strokeLinejoin: 'round' }));
  });
  (o.gaps || []).forEach((g, i) => { const a = X(g.a), z = X(Math.min(g.b ?? x1, x1)); kids.push(h('rect', { key: 'gp' + i, x: a, y: T, width: Math.max(0, z - a), height: H - T - B, fill: 'url(#hatch)', opacity: 0.9 })); kids.push(h('text', { key: 'gpt' + i, x: Math.min(a + 4, W - R - 60), y: T + 11, fontSize: 10, fill: 'var(--ink2)', fontFamily: 'Hanken Grotesk' }, g.label)); });
  if (o.hover != null) {
    const ht = o.hover; const hx = X(ht);
    kids.push(h('line', { key: 'hv', x1: hx, x2: hx, y1: T, y2: H - B, stroke: 'var(--ink2)', strokeWidth: 1, strokeDasharray: '2 2' }));
    const rows = [];
    o.series.forEach((s, si) => { let best = null; s.pts.forEach(p => { if (best == null || Math.abs(p.t - ht) < Math.abs(best.t - ht)) best = p; }); if (best && best.v != null) { kids.push(h('circle', { key: 'hd' + si, cx: X(best.t), cy: Y(best.v), r: 3, fill: 'var(--surf)', stroke: s.color, strokeWidth: 1.6 })); } rows.push({ s, p: best }); });
    const bw = 172, bh = 22 + rows.length * 15; const bx = hx + 10 + bw > W - R ? hx - 10 - bw : hx + 10;
    kids.push(h('rect', { key: 'tb', x: bx, y: T + 4, width: bw, height: bh, rx: 0, fill: 'var(--surf)', stroke: 'var(--line)' }));
    kids.push(h('text', { key: 'tt', x: bx + 8, y: T + 18, fontSize: 10.5, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, tm(rows[0].p ? rows[0].p.t : ht, o.tz || 'WIB', { date: true })));
    rows.forEach((r, i) => kids.push(h('text', { key: 'tr' + i, x: bx + 8, y: T + 34 + i * 15, fontSize: 11, fill: 'var(--ink)', fontFamily: 'Hanken Grotesk' }, `${r.s.label}: ${r.p && r.p.v != null ? fmt(r.p.v, r.s.dp ?? 0) + ' ' + r.s.unit : 'Unavailable'}`)));
  }
  const onMove = e => { if (!o.onHover) return; const rc = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - rc.left) / rc.width * W; if (px < L || px > W - R) { o.onHover(null); return; } const t = x0 + (px - L) / (W - L - R) * (x1 - x0); o.onHover(t); };
  return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', style: { display: 'block', maxHeight: H * 1.4 }, onMouseMove: onMove, onMouseLeave: () => o.onHover && o.onHover(null), role: 'img', 'aria-label': o.aria || 'Trend chart' },
    h('defs', null, h('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('rect', { width: 6, height: 6, fill: 'var(--surf2)' }), h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--line)', strokeWidth: 2 }))),
    ...kids);
}
export const HATCH = 'repeating-linear-gradient(135deg, var(--holdA) 0 3px, var(--holdB) 3px 6px)';

// ── Live flow: product moving into storage, through blending and out again (shared by the console and the app) ──
const FLOW_IN = [['sea', 'Sea', 'Ship-to-shore receipts', tr => tr.type === 'Ship-to-shore', 'vessel'], ['pipe', 'Pipeline', 'Pipeline receipts', tr => tr.type === 'Pipeline receipt', 'line'], ['road', 'Road', 'Road tanker receipts', tr => tr.type === 'Road receipt', 'tanker']];
const FLOW_OUT = [['truck', 'Road', 'Gantry truck loading', tr => tr.type === 'Truck dispatch' || tr.type === 'Rail loading', 'line'], ['air', 'Aviation', 'Hydrant supply to aircraft', tr => tr.type === 'Hydrant dispatch', 'line'], ['pipe', 'Pipeline', 'Pipeline dispatch', tr => tr.type === 'Pipeline dispatch', 'line'], ['sea', 'Sea', 'Ship loading', tr => tr.type === 'Ship loading', 'vessel']];
const rateOf = tr => (tr.state === 'In progress' ? (tr.flow ?? tr.lastFlow ?? 0) : 0);
export function networkFlow(o = {}) {
  const prods = o.prods || [], terms = o.terms;
  const act = TRANSFERS.filter(tr => tr.active && (!prods.length || prods.includes(tr.code)) && (!terms || terms.includes(tr.term)));
  const lane = ([key, label, long, test, unit]) => { const xs = act.filter(test); const run = xs.filter(tr => rateOf(tr) > 0); return { key, label, long, n: xs.length, run: run.length, rate: run.reduce((a, tr) => a + rateOf(tr), 0), paused: xs.length - run.length, unit, vessels: new Set(xs.map(tr => tr.vessel).filter(Boolean)).size, trucks: xs.reduce((a, tr) => a + (tr.trucksH || 0), 0) }; };
  const inn = FLOW_IN.map(lane), out = FLOW_OUT.map(lane).filter(l => l.key !== 'sea' || l.n);
  const bl = act.filter(tr => /blend/i.test(tr.type));
  let inv = 0, cap = 0; TERMINALS.forEach(t => { if (terms && !terms.includes(t.id)) return; const s = tsum(t, prods); inv += s.inv; cap += s.cap; });
  return { inn, out, inRate: inn.reduce((a, l) => a + l.rate, 0), outRate: out.reduce((a, l) => a + l.rate, 0), blend: { n: bl.length, rate: bl.reduce((a, tr) => a + rateOf(tr), 0) }, inv: o.inv ?? inv, cap: o.cap ?? cap };
}
export const FLOW_CSS = `
.fl{--fl-row:68px;position:relative;display:grid;align-items:center;min-width:0;color:var(--ink)}
.fl-h{grid-template-columns:minmax(150px,1fr) minmax(60px,1.1fr) minmax(220px,1.15fr) minmax(60px,1.1fr) minmax(150px,1fr)}
.fl-v{grid-template-columns:minmax(0,1fr);--fl-row:auto}
.fl-lanes{display:flex;flex-direction:column;min-width:0}
.fl-v .fl-lanes{flex-direction:row;justify-content:space-around}
.fl-lane{all:unset;box-sizing:border-box;height:var(--fl-row);display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;align-items:center;padding:0 10px;border-radius:14px;cursor:pointer;min-width:0;transition:background-color var(--t-med) var(--ease-out),opacity var(--t-med) var(--ease-out)}
.fl-out .fl-lane{grid-template-columns:minmax(0,1fr) 40px;text-align:right}
.fl-out .fl-lane .fl-ic{order:2}
.fl-v .fl-lane{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;row-gap:6px;height:auto;padding:10px 4px;flex:1 1 0}
.fl-v .fl-out .fl-lane .fl-ic{order:0}
.fl-lane:hover{background:var(--fl-hover)}
.fl-lane:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.fl-lane[data-idle="true"]{opacity:.5}
.fl-ic{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--fl-node);color:var(--ink);box-shadow:inset 0 0 0 1px var(--fl-ring)}
.fl-lane[data-on="true"] .fl-ic{color:var(--fl-c);box-shadow:inset 0 0 0 1.5px var(--fl-c)}
.fl-v1{display:block;font-size:22px;font-weight:300;letter-spacing:-.02em;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap}
.fl-v1 small{font-size:12px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:4px}
.fl-v2{display:block;font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px}
.fl-v .fl-v1{font-size:19px}.fl-v .fl-v2{font-size:11.5px;max-width:100%}
.fl-pipes{display:block;width:100%;overflow:visible}
.fl-pipe{fill:none;stroke:var(--fl-track);vector-effect:non-scaling-stroke;stroke-linecap:round}
.fl-dots{fill:none;stroke:var(--fl-c);vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-dasharray:0 22;animation:flrun linear infinite}
@keyframes flrun{to{stroke-dashoffset:-44}}
.fl-core{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px 20px;border-radius:24px;background:var(--fl-core);box-shadow:inset 0 0 0 1px var(--fl-ring);text-align:center;min-width:0;transition:box-shadow var(--t-med) var(--ease-out),background-color var(--t-med) var(--ease-out)}
.fl-core:hover{box-shadow:inset 0 0 0 1px var(--ink3)}
.fl-core:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
.fl-k{font-size:12.5px;color:var(--ink3)}
.fl-big{font-size:clamp(30px,3.1vw,44px);font-weight:300;letter-spacing:-.035em;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.fl-big small{font-size:15px;font-weight:500;letter-spacing:0;color:var(--ink3);margin-left:6px}
.fl-batt{position:relative;width:100%;max-width:240px;height:12px;border-radius:99px;background:var(--fl-track);overflow:hidden}
.fl-batt i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:var(--ink);transition:width .6s var(--ease-out)}
.fl-meta{display:flex;gap:6px 14px;flex-wrap:wrap;justify-content:center;font-size:12.5px;color:var(--ink2);font-variant-numeric:tabular-nums}
.fl-meta b{font-weight:500;color:var(--ink)}
.fl-loop{display:inline-flex;align-items:center;gap:6px;color:var(--ink2)}
.fl-loop svg{animation:flspin 6s linear infinite}
@keyframes flspin{to{transform:rotate(360deg)}}
.fl-tot{position:absolute;bottom:-4px;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums;letter-spacing:.01em}
.fl-tot b{font-weight:500;color:var(--ink);font-size:13px}
.fl-v .fl-tot{position:static;text-align:center;padding:2px 0}
`;
export function flowStage(h, f, o = {}) {
  const vert = !!o.vertical, pick = o.onPick || (() => {}), wrap = (kids, s = 22) => h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, ...kids.map((d, i) => h('path', { key: i, d })));
  const ICON = {
    sea: wrap(['M3 16l1.6 3.2c.3.5.8.8 1.4.8h12c.6 0 1.1-.3 1.4-.8L21 16H3z', 'M6 16V11h12v5', 'M9 11V7h4l2 4', 'M3 22c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1']),
    pipe: wrap(['M2 9h7a3 3 0 0 1 3 3v0a3 3 0 0 0 3 3h7', 'M2 6v6M22 12v6', 'M6 7.5v3M18 13.5v3']),
    road: wrap(['M2 7h11v9H2z', 'M13 10h4l3 3v3h-7', 'M5.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M4.5 10.5h6']),
    truck: wrap(['M2 7h11v9H2z', 'M13 10h4l3 3v3h-7', 'M5.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z']),
    air: wrap(['M10.5 21l1.5-1.5 1.5 1.5', 'M12 19.5V14l8 3v-2l-8-5V4.5a1.5 1.5 0 0 0-3 0V10l-8 5v2l8-3', 'M12 4.5v15']),
    loop: wrap(['M20 12a8 8 0 0 1-14.3 4.9', 'M4 12A8 8 0 0 1 18.3 7.1', 'M18.5 3v4.2h-4.2', 'M5.5 21v-4.2h4.2'], 16),
  };
  const fmtR = v => fmt(Math.round(v));
  const maxR = Math.max(1, ...f.inn.map(l => l.rate), ...f.out.map(l => l.rate));
  const sub = (l, dir) => !l.n ? 'Idle' : l.unit === 'vessel' ? `${l.vessels} vessel${l.vessels === 1 ? '' : 's'}${l.paused ? ` · ${l.paused} paused` : ''}` : l.key === 'truck' ? `${l.n} bay lines · ≈ ${Math.round(l.trucks)} trucks/h` : `${l.n} ${l.unit === 'tanker' ? 'tanker' : 'line'}${l.n === 1 ? '' : 's'}${l.paused ? ` · ${l.paused} paused` : ''}`;
  const laneEl = (l, dir) => h('button', { key: l.key, type: 'button', className: 'fl-lane', 'data-on': l.rate > 0 ? 'true' : 'false', 'data-idle': l.n ? 'false' : 'true', style: { '--fl-c': dir === 'in' ? 'var(--fl-in)' : 'var(--fl-out)' }, onClick: () => pick(dir, l.key), 'aria-label': `${l.long}: ${fmtR(l.rate)} kilolitres per hour, ${sub(l, dir)}` },
    h('span', { className: 'fl-ic' }, ICON[dir === 'out' && l.key === 'sea' ? 'sea' : l.key === 'truck' ? 'truck' : l.key]),
    h('span', { style: { minWidth: 0, maxWidth: '100%' } }, h('span', { className: 'fl-v1' }, l.n ? fmtR(l.rate) : '—', l.n ? h('small', null, 'kL/h') : null), h('span', { className: 'fl-v2' }, `${l.label} · ${sub(l, dir)}`)));
  // pipes: one curve per lane from its node to the core; stroke width follows the lane's share of the largest flow, the pulses' speed its rate
  const pipes = (lanes, dir) => {
    const n = lanes.length, H = 100, W = 100;
    return h('svg', { className: 'fl-pipes', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': true, style: vert ? { height: 64 } : { height: `calc(var(--fl-row) * ${n})` } },
      ...lanes.flatMap((l, i) => {
        const a = (i + 0.5) / n * 100, mid = 50;
        const d = vert ? (dir === 'in' ? `M${a} 0 C${a} 50 ${mid} 50 ${mid} 100` : `M${mid} 0 C${mid} 50 ${a} 50 ${a} 100`) : (dir === 'in' ? `M0 ${a} C50 ${a} 50 ${mid} 100 ${mid}` : `M0 ${mid} C50 ${mid} 50 ${a} 100 ${a}`);
        const w = l.rate > 0 ? 2 + 7 * Math.sqrt(l.rate / maxR) : 1.5, dur = l.rate > 0 ? Math.max(0.7, Math.min(4.5, 2600 / l.rate)) : 0;
        return [h('path', { key: 'p' + l.key, className: 'fl-pipe', d, style: { strokeWidth: w, opacity: l.n ? 1 : .5 } }),
          l.rate > 0 ? h('path', { key: 'd' + l.key, className: 'fl-dots', d, style: { strokeWidth: Math.max(3, w - 1.5), '--fl-c': dir === 'in' ? 'var(--fl-in)' : 'var(--fl-out)', animationDuration: dur + 's' } }) : null];
      }));
  };
  const fill = f.cap ? f.inv / f.cap : 0;
  const core = h('button', { type: 'button', className: 'fl-core', onClick: () => pick('core'), 'aria-label': `In storage: ${fmtR(f.inv)} kilolitres, ${Math.round(fill * 100)} percent of capacity` },
    h('span', { className: 'fl-k' }, o.coreLabel || 'In storage'),
    h('span', { className: 'fl-big' }, fmtR(f.inv), h('small', null, 'kL')),
    h('span', { className: 'fl-batt', role: 'presentation' }, h('i', { style: { width: (fill * 100).toFixed(1) + '%' } })),
    h('span', { className: 'fl-meta' }, h('span', null, h('b', null, Math.round(fill * 100) + '%'), ' of capacity'), h('span', { className: 'fl-loop' }, f.blend.n ? ICON.loop : null, h('span', null, f.blend.n ? h('b', null, fmtR(f.blend.rate)) : 'No', f.blend.n ? ' kL/h blending' : ' blends running'))));
  const net = f.inRate - f.outRate;
  const totIn = h('span', { className: 'fl-tot', style: vert ? null : { left: 10 } }, 'In ', h('b', null, fmtR(f.inRate)), ' kL/h');
  const totOut = h('span', { className: 'fl-tot', style: vert ? null : { right: 10 } }, 'Out ', h('b', null, fmtR(f.outRate)), ' kL/h · net ', h('b', null, (net >= 0 ? '+' : '−') + fmtR(Math.abs(net))));
  return h('div', { className: 'fl ' + (vert ? 'fl-v' : 'fl-h'), role: 'group', 'aria-label': 'Live product flow' },
    h('style', null, FLOW_CSS),
    vert ? totIn : null,
    h('div', { className: 'fl-lanes fl-in' }, ...f.inn.map(l => laneEl(l, 'in'))),
    pipes(f.inn, 'in'), core, pipes(f.out, 'out'),
    h('div', { className: 'fl-lanes fl-out' }, ...f.out.map(l => laneEl(l, 'out'))),
    vert ? totOut : null, vert ? null : totIn, vert ? null : totOut);
}

// ── Bay detail: the trucks at each gantry or unloading bay, and the ships at the berths ─────────────────
// Derived from the live transfer and seeded by its id, so every device shows the same truck at the same bay
// at the same moment. Plates, transporters, suppliers and destinations are made up for the simulation.
const PLATE = { PLM: 'B', CGK: 'B', VPK: 'B', SBY: 'L', JUA: 'W', UPG: 'DD', BIK: 'PA', BOY: 'AD', SMB: 'BP', PLJ: 'BG', PNJ: 'BE', DPS: 'DK', KNO: 'BK', BLG: 'E', MLB: 'H' };
const SPBU = { PLM: '31', CGK: '36', VPK: '31', SBY: '54', JUA: '54', UPG: '74', BIK: '82', BOY: '44', SMB: '14', PLJ: '24', PNJ: '25', DPS: '54', KNO: '14', BLG: '34', MLB: '44' };
const HAULIERS = ['PT Nusantara Tangki Logistik', 'PT Lintas Energi Transport', 'PT Samudra Darat Logistik', 'PT Cahaya Trans Niaga', 'CV Mitra Tangki Utama', 'PT Garuda Muda Angkutan', 'PT Bintang Timur Trans'];
const BIO_SUPPLIERS = [['PT Sawit Energi Lestari', 'Dumai'], ['PT Bio Nusantara Hijau', 'Kuala Tanjung'], ['PT Andalas Biodiesel', 'Padang'], ['PT Borneo Green Fuel', 'Balikpapan'], ['PT Jawa Nabati Energi', 'Gresik'], ['PT Selat Sunda Bioenergi', 'Cilegon']];
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seeded = key => rng(hashStr(key));
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
function plate(t, r) { const p = PLATE[t.id] || 'B'; return `${p} ${9000 + Math.floor(r() * 999)} ${LETTERS[Math.floor(r() * 23)]}${LETTERS[Math.floor(r() * 23)]}${r() < 0.4 ? LETTERS[Math.floor(r() * 23)] : ''}`; }
const compsFor = kl => kl >= 32 ? [8, 8, 8, 8] : kl >= 24 ? [8, 8, 8] : kl >= 16 ? [8, 8] : [kl];
export function baysOf(tr) {
  if (tr.node === 'gantry') { const out = []; (tr.dst.match(/\d+(?:\s*[–-]\s*\d+)?/g) || []).forEach(g => { const [a, b] = g.split(/[–-]/).map(Number); for (let i = a; i <= (b || a); i++) out.push(i); }); return out.length ? out : [1]; }
  if (tr.type === 'Road receipt') { const n = (tr.flow0 || tr.flow || 0) > 220 ? 3 : 2, base = /FAME|HEFA/.test(tr.code) ? 1 : 3; return Array.from({ length: n }, (_, i) => base + i); }
  return [];
}
// one bay: which truck is there now and how far it is through its cycle
function baySlot(tr, t, bay, idx, nb) {
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24), comps = compsFor(size);
  const rate = Math.max(20, (tr.flow0 || tr.flow || 100) / nb); // kL/h through this bay
  const fill = size / rate * 60, conn = unload ? 9 : 6, disc = unload ? 7 : 5, cycle = conn + fill + disc;
  const pm0 = Math.max(0, tr.pumpMin || 0), off = seeded(tr.id + ':off:' + bay)() * cycle * Math.min(1, pm0 / (cycle * 1.5)), el = pm0 + off; // bays drift apart as the run goes on, so a fresh run starts every bay from empty
  const seq = Math.floor(el / cycle), ph = el - seq * cycle;
  const r = seeded(`${tr.id}:truck:${bay}:${seq}`);
  const stopped = tr.state !== 'In progress', fault = !unload && EXCEPTIONS.find(e => e.term === t.id && e.status !== 'Resolved' && e.asset === 'Gantry bay ' + bay);
  let phase, frac = 0;
  if (fault) { phase = 'Isolated'; frac = 0; }
  else if (ph < 2) phase = 'Pulling in';
  else if (ph < conn) phase = unload ? 'Earthing · seal check · sampling' : 'Earthing · overfill probe · arm down';
  else if (ph < conn + fill) { phase = unload ? 'Unloading' : 'Loading'; frac = (ph - conn) / fill; }
  else { phase = unload ? 'Hose off · paperwork' : 'Arm up · sealing'; frac = 1; }
  if (stopped && !fault) phase = 'Stopped · ' + (tr.pauses && tr.pauses.length && tr.pauses[tr.pauses.length - 1][2] || tr.state);
  const g = unload ? 1 - frac : frac; // compartments: full arriving for a receipt, empty arriving for a dispatch
  let left = g * size; const comp = comps.map(c => { const v = Math.max(0, Math.min(c, left)); left -= v; return { cap: c, v }; });
  if (!unload) { /* top loading fills compartment by compartment; the arm sits over the one being filled */ }
  const active = comp.findIndex(c => (unload ? c.v > 0.001 : c.v < c.cap - 0.001));
  const k = t.tanks.find(x => x.id === (unload ? tr.dst : (tr.src || '').split(' ')[0])) || {};
  const temp = +((k.temp || 30.5) + (r() - 0.5) * 0.6).toFixed(1), dens = +((prod(tr.code).dens || 800) + (r() - 0.5) * 2.4).toFixed(1);
  const gov = +(g * size).toFixed(2), vcfv = vcf(tr.code, temp), gsv = +(gov * vcfv).toFixed(2);
  const sup = unload ? BIO_SUPPLIERS[Math.floor(r() * BIO_SUPPLIERS.length)] : null;
  const minsLeft = phase === 'Loading' || phase === 'Unloading' ? Math.round((1 - frac) * fill) + disc : phase.startsWith('Earth') ? Math.round(conn - ph + fill + disc) : phase === 'Pulling in' ? Math.round(cycle - ph) : Math.max(1, Math.round(cycle - ph));
  return {
    bay, label: unload ? `U${bay}` : `Bay ${bay}`, arm: unload ? `UH-${pad(bay)}` : `LA-${pad(bay)}`, meter: unload ? `FM-U${bay}` : `FM-G${pad(bay)}`, bcu: unload ? null : `BCU-${pad(bay)}`,
    phase, frac, fault: fault ? fault.what : null, stopped, seq: seq + 1,
    truck: { plate: plate(t, r), size, comps: comp, active, haulier: unload ? sup[0] : HAULIERS[Math.floor(r() * HAULIERS.length)], origin: unload ? sup[1] : null,
      order: unload ? `PO ${2600 + Math.floor(r() * 99)}-${10000 + Math.floor(r() * 89999)}` : `LO ${2612}-${10000 + Math.floor(r() * 89999)}`,
      dest: unload ? `Tank ${tr.dst}` : `SPBU ${SPBU[t.id] || '31'}.${100 + Math.floor(r() * 899)}.${pad(Math.floor(r() * 99))}`,
      seals: comps.map(() => `S${(4000000 + Math.floor(r() * 999999))}`), coa: unload ? `CoA ${sup[1].slice(0, 3).toUpperCase()}-${2611 + Math.floor(r() * 2)}-${100 + Math.floor(r() * 899)}` : null,
      sample: unload ? { dens, visual: 'Clear and bright', ok: true } : null },
    preset: size, gov, gsv, temp, dens, vcf: +vcfv.toFixed(4), rateLmin: Math.round(rate * 1000 / 60), minsLeft,
  };
}
export function bayDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr) return null;
  const t = term(tr.term), bays = baysOf(tr);
  if (!bays.length) return null;
  const slots = bays.map((b, i) => baySlot(tr, t, b, i, bays.length));
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24), nb = bays.length;
  // queue: drifts smoothly with time (no re-rolls) and advances one truck each time a bay frees, so plates move up the line
  const sn = hashStr(tr.id) % 997, per = (size / Math.max(20, (tr.flow0 || tr.flow || 100) / nb) * 60 + (unload ? 16 : 11)) / nb;
  const left = Math.max(0, Math.ceil(tr.planned / size) - Math.floor((tr.qty != null ? tr.qty : tr.recv) / size) - nb);
  const drift = (unload ? 1.2 : 1.8) + (unload ? 1.1 : 1.6) * (Math.sin(NOW / 47 + sn) + 0.6 * Math.sin(NOW / 113 + sn * 1.7));
  const queue = Math.min(left, Math.max(0, Math.round(drift)));
  const pm = Math.max(0, tr.pumpMin || 0), ord = Math.floor(pm / per), into = pm - ord * per;
  const qTrucks = Array.from({ length: queue }, (_, i) => { const rq = seeded(`${tr.id}:q:${ord + i}`); return { plate: plate(t, rq), size, wait: Math.max(1, Math.round((i + 1) * per - into)) }; });
  return { id: tr.id, kind: unload ? 'unload' : 'gantry', term: t.id, tName: t.name, tz: t.tz, code: tr.code, prod: prod(tr.code), state: tr.state, src: tr.src, dst: tr.dst, pump: tr.pump,
    flow: tr.state === 'In progress' ? (tr.flow || 0) : 0, planned: tr.planned, done: tr.qty != null ? tr.qty : tr.recv, size, trucksTotal: Math.ceil(tr.planned / size), trucksDone: Math.floor((tr.qty != null ? tr.qty : tr.recv) / size),
    trucksH: (tr.flow || 0) / size, eta: tr.etaMin, slots, queue: qTrucks, avgWait: qTrucks.length ? Math.round(qTrucks.reduce((a, q) => a + q.wait, 0) / qTrucks.length) : 0 };
}
// the whole gantry of a terminal: every bay with what is happening there now
// trucks loaded per hour over the last 24 h (local time); the current hour so far from the live rate
export function gantryHourly(t, trucksH) {
  const day = dayNo(NOW, t.tz), cm = clockMin(NOW, t.tz), hourNow = Math.floor(cm / 60), cap = t.truck * 60 / 30;
  return Array.from({ length: 24 }, (_, i) => { const hr = (hourNow - 23 + i + 24) % 24, today = i >= 23 - hourNow, r = seeded(`th:${t.id}:${today ? day : day - 1}:${hr}`);
    return { hr, today, n: i === 23 ? Math.round(trucksH * (cm % 60) / 60) : Math.round(cap * Math.min(1, DIURNAL[hr] * 0.72) * (0.8 + r() * 0.25)) }; });
}
export function gantryBoard(t) {
  if (!t || !t.truck) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry');
  const bays = Array.from({ length: t.truck }, (_, i) => ({ bay: i + 1, label: `Bay ${i + 1}`, idle: true }));
  trs.forEach(tr => { const d = bayDetail(tr); d.slots.forEach(s => { const b = bays[s.bay - 1]; if (b) Object.assign(b, s, { idle: false, tr: tr.id, code: tr.code, prod: prod(tr.code), src: tr.src }); }); });
  EXCEPTIONS.forEach(e => { const m = e.term === t.id && e.status !== 'Resolved' && /Gantry bay (\d+)/.exec(e.asset); if (m && bays[+m[1] - 1] && bays[+m[1] - 1].idle) Object.assign(bays[+m[1] - 1], { idle: false, phase: 'Isolated', fault: e.what }); });
  // a bay turns a truck in no less than about 23 min (pull in, earth, load, arm up, pull out), which caps the gantry's throughput
  const loading = bays.filter(b => b.phase === 'Loading').length, trucksH = Math.min(t.truck * 60 / 23, trs.reduce((a, tr) => a + (tr.state === 'In progress' ? (tr.flow || 0) / (tr.truck || 24) : 0), 0));
  const hourly = gantryHourly(t, trucksH), today = hourly.filter(x => x.today).reduce((a, x) => a + x.n, 0);
  const queue = trs.reduce((a, tr) => a + bayDetail(tr).queue.length, 0);
  return { bays, loading, busy: bays.filter(b => !b.idle).length, trucksH, today, hourly, queue, kLh: trs.reduce((a, tr) => a + (tr.state === 'In progress' ? tr.flow || 0 : 0), 0) };
}
export function unloadBoard(t) {
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.type === 'Road receipt');
  if (!trs.length) return null;
  const bays = []; trs.forEach(tr => bayDetail(tr).slots.forEach(s => bays.push({ ...s, tr: tr.id, code: tr.code, prod: prod(tr.code), dst: tr.dst })));
  return { bays, kLh: trs.reduce((a, tr) => a + (tr.state === 'In progress' ? tr.flow || 0 : 0), 0), queue: trs.reduce((a, tr) => a + bayDetail(tr).queue.length, 0) };
}
// ship particulars and loading-arm state for a marine transfer
export function berthDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr || !tr.marine) return null;
  const r = seeded(tr.id + ':ship'), t = term(tr.term);
  const dwt = Math.round((tr.planned > 25000 ? 30000 : tr.planned > 15000 ? 17500 : 6500) * (0.9 + r() * 0.25) / 100) * 100;
  const loa = Math.round(70 + Math.sqrt(dwt) * 0.75), beam = Math.round(loa * 0.165 * 10) / 10, draft = Math.round((4 + dwt / 4500) * 10) / 10;
  const live = tr.state === 'In progress', pct = tr.planned ? (tr.recv || 0) / tr.planned : 0;
  return { id: tr.id, term: t.id, tName: t.name, vessel: tr.vessel, voyage: tr.voyage, berth: tr.berth, arm: tr.arm, meter: tr.meter, comp: tr.comp, code: tr.code, prod: prod(tr.code), state: tr.state,
    flow: live ? (tr.flow ?? tr.lastFlow ?? 0) : 0, planned: tr.planned, done: tr.recv || 0, pct, eta: tr.etaMin, press: tr.press, vesselPress: tr.vesselPress, temp: tr.temp, dens: tr.dens, dst: tr.dst,
    ship: { dwt, loa, beam, draft, flag: 'Indonesia', built: 2004 + Math.floor(r() * 18), tanks: (tr.comp || '').split('/').length * 2, armConnected: !!tr.arm && tr.state !== 'Scheduled' && tr.state !== 'Delayed' } };
}

// ── Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround ─────────────────
// All derived from the live simulation and seeded where the simulation has no history, so every device agrees.
// Demand rates, laytime terms, demurrage rates, loss history and rejection counts are assumptions for the simulation.
const RECEIPT = tr => tr.marine || tr.type === 'Pipeline receipt' || tr.type === 'Road receipt';
const DISPATCH = tr => ['Truck dispatch', 'Hydrant dispatch', 'Pipeline dispatch', 'Ship loading', 'Rail loading'].includes(tr.type);
const DIURNAL = [0.55, 0.45, 0.4, 0.4, 0.5, 0.8, 1.25, 1.45, 1.5, 1.4, 1.3, 1.2, 1.1, 1.1, 1.15, 1.3, 1.45, 1.4, 1.2, 1.0, 0.85, 0.75, 0.65, 0.6]; // averages 1.0
export const RELEASE_LAG = 6 * 60; // received product is sellable about 6 h after the receipt completes (settling and laboratory release)
export function coverProducts(t) { return [...new Set(t.tanks.filter(k => k.kind === 'product' || /FAME|HEFA/.test(k.code)).map(k => k.code))]; }
// daily demand: a stable base for the product at this terminal (terminals plan to hold roughly 4 to 11 days), pulled toward what the outbound lines draw now
export function demandDay(t, code) {
  const ks = t.tanks.filter(k => k.code === code && k.status !== 'Out of service'), held = ks.reduce((a, k) => a + Math.max(0, k.vol - k.heel), 0), nominal = ks.reduce((a, k) => a + k.nominal, 0);
  const base = Math.max(held, nominal * 0.35) / (4 + seeded(`dem:${t.id}:${code}`)() * 7);
  const now = TRANSFERS.filter(tr => tr.term === t.id && tr.code === code && DISPATCH(tr) && tr.state === 'In progress').reduce((a, tr) => a + (tr.flow || 0), 0) * 20;
  let d = now > 0 ? base * 0.6 + now * 0.4 : base;
  if (/FAME|HEFA/.test(code)) { // components are drawn by the blender
    const bl = (t.blend && t.blend.products || []).map(p => { const r = recipeFor(t, p); const row = r && r.comps.find(([c]) => c === code); return row ? demandDay(t, p) * row[1] / 100 : 0; }).reduce((a, b) => a + b, 0);
    d = bl || base * 0.5;
  }
  return Math.max(1, d);
}
export function sellable(t, code) { return t.tanks.filter(k => k.code === code).reduce((a, k) => { const s = stock(k); return a + s.usable - s.held; }, 0); }
// hourly 72 h projection of sellable stock. Releases: a receipt or blend becomes sellable RELEASE_LAG after it ends (with the tank's
// held stock); a tank awaiting results releases when the laboratory reports (2 to 6 h); a tank on hold stays out. Demand follows the day.
export function projection(t, code, o = {}) {
  const H = o.hours || 72, delays = o.delays || {}, dd = demandDay(t, code), start = sellable(t, code), endM = NOW + H * 60;
  const rels = [], byTank = {};
  TRANSFERS.filter(tr => tr.term === t.id && tr.code === code && RECEIPT(tr) && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(tr.state)).forEach(tr => {
    const delay = delays[tr.id] || 0, rate = tr.state === 'In progress' && tr.flow ? tr.flow : tr.flow0 || (tr.marine ? 1200 : 300);
    const left = tr.state === 'In progress' || tr.state === 'Paused' ? Math.max(0, tr.planned - (tr.qty || tr.recv || 0)) : tr.planned;
    const s0 = (tr.state === 'In progress' ? NOW : Math.max(NOW, tr.start)) + delay + (tr.state === 'Paused' ? 120 : 0), s1 = s0 + left / rate * 60;
    const e = { at: s1 + (tr.marine || tr.type === 'Pipeline receipt' ? RELEASE_LAG : 60), from: s0, kl: left, label: tr.vessel || tr.type, id: tr.id, kind: tr.marine ? 'ship' : tr.type === 'Road receipt' ? 'road' : 'pipe', delayable: tr.marine && tr.state !== 'In progress', live: tr.state === 'In progress' };
    rels.push(e); if (tr.dst && (e.live || tr.state === 'Paused') && !byTank[tr.dst]) byTank[tr.dst] = e;
  });
  const draws = [];
  BLENDS.filter(b => b.term === t.id && b.state === 'In progress').forEach(b => { const fs = b.comps.reduce((a, c) => a + (c.flow || 0), 0) || 1, left = Math.max(0, b.target - b.comps.reduce((a, c) => a + (c.done || 0), 0)), end = NOW + left / fs * 60;
    if (b.code === code) { const e = { at: end + RELEASE_LAG, from: NOW, kl: left, label: `Blend into ${b.dst}`, id: b.id, kind: 'blend', live: true }; rels.push(e); byTank[b.dst] = e; }
    b.comps.filter(c => c.c === code).forEach(c => { const kl = Math.max(0, c.qty - (c.done || 0)); draws.push({ a: NOW, b: end, kl }); if (kl > 0) rels.push({ at: end, from: NOW, kl: -kl, label: `Drawn by the ${prod(b.code).short || b.code} blend into ${b.dst}`, id: b.id + ':' + code, kind: 'draw', draw: true }); }); });
  t.tanks.filter(k => k.code === code).forEach(k => { const st = stock(k); if (!st.held) return;
    if (byTank[k.id]) { byTank[k.id].kl += st.held; byTank[k.id].tank = k.id; return; }
    if (k.q === 'Awaiting test results') rels.push({ at: NOW + 60 * (2 + seeded(`lab:${t.id}:${k.id}:${k.batch || ''}`)() * 4), from: NOW, kl: st.held, label: `${k.id} laboratory release`, id: 'lab-' + k.id, kind: 'lab' });
    else rels.push({ at: Infinity, from: NOW, kl: st.held, label: `${k.id} on quality hold`, id: 'hold-' + k.id, kind: 'hold' }); });
  // stockoutH: first hour sellable stock runs dry after having some; heldH: with nothing sellable now, the hour stock first becomes sellable
  const pts = []; let out = null, low = null, dem = 0, pos = start > 0, heldH = null;
  for (let h = 0; h <= H; h++) { const m = NOW + h * 60; if (h) dem += dd / 24 * DIURNAL[Math.floor(clockMin(m - 60, t.tz) / 60) % 24];
    let v = start - dem; rels.forEach(e => { if (!e.draw && e.at <= m) v += e.kl; }); draws.forEach(d => { v -= d.kl * Math.max(0, Math.min(1, (m - d.a) / Math.max(1, d.b - d.a))); });
    pts.push({ h, v }); if (!pos && v > 0) { pos = true; if (start <= 0 && heldH == null) heldH = h; } if (out == null && pos && v <= 0) out = h; if (low == null && pos && v < dd) low = h; }
  const events = rels.map(e => ({ ...e, kl: Math.round(e.kl), h: (e.from - NOW) / 60, rel: isFinite(e.at) && e.at <= endM ? (e.at - NOW) / 60 : null, relAt: isFinite(e.at) ? e.at : null })).sort((a, b) => (a.relAt ?? 1e12) - (b.relAt ?? 1e12));
  return { code, demand: dd, start, days: out != null ? Math.min(start / dd, out / 24) : start / dd, pts, events, stockoutH: out, lowH: low, safety: dd, heldNow: start <= 0, heldH };
}
export function stockCover(t) { return coverProducts(t).map(code => { const p = projection(t, code); return { code, prod: prod(code), sellable: p.start, demand: p.demand, days: p.days, stockoutH: p.stockoutH, lowH: p.lowH, heldNow: p.heldNow, heldH: p.heldH }; }); }

// ships at anchor or alongside (all parcels of one call grouped): laytime (from 6 h after notice of readiness, or berthing if earlier) used against allowed,
// demurrage accrued and projected
export function demurrage(filterTerm) {
  const calls = new Map();
  TRANSFERS.filter(tr => tr.marine && tr.arrive != null && tr.arrive <= NOW && (!filterTerm || tr.term === filterTerm) && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(tr.state)).forEach(tr => {
    const k = tr.term + '|' + tr.vessel, c = calls.get(k) || { trs: [] }; c.trs.push(tr); calls.set(k, c); });
  return [...calls.values()].map(({ trs }) => {
    const tr = trs.find(x => x.state === 'In progress') || trs[0], t = term(tr.term), r = seeded('dem:' + tr.vessel), b = berthDetail({ ...tr, marine: true }) || { ship: { dwt: 12000 } }, dwt = b.ship.dwt;
    const qty = trs.reduce((a, x) => a + x.planned, 0), arrive = Math.min(...trs.map(x => x.arrive));
    const rate = Math.round((9000 + dwt * 0.62) * (0.88 + r() * 0.24) / 100) * 100, nor = Math.min(arrive + 360, ...trs.map(x => x.start != null ? x.start : 1e9)), allowed = Math.round(14 + qty / 2600 + r() * 4);
    const ends = trs.map(x => x.etaMin || (x.state === 'In progress' ? NOW + Math.max(0, x.planned - (x.qty || 0)) / Math.max(200, x.flow || 1200) * 60 : Math.max(NOW, x.start) + x.planned / 1200 * 60));
    const used = Math.max(0, (NOW - nor) / 60), projUsed = Math.max(used, (Math.max(...ends) + 120 - nor) / 60), alongside = trs.some(x => x.state === 'In progress' || x.state === 'Paused');
    // why a ship at anchor is waiting: an open exception that names it, the berth taken by another ship, or its booked berthing window
    const ex = EXCEPTIONS.find(e => e.status !== 'Resolved' && e.term === tr.term && (trs.some(x => (e.op || '').includes(x.id)) || (e.op || '').includes(tr.vessel)));
    const occ = TRANSFERS.find(x => x.term === tr.term && x.marine && x.berth === tr.berth && x.vessel !== tr.vessel && (x.state === 'In progress' || x.state === 'Paused'));
    const st0 = Math.min(...trs.map(x => x.start != null ? x.start : 1e9));
    const reason = alongside ? null : ex ? ex.what.replace(/ — .*/, '') : occ ? `${tr.berth} taken by ${occ.vessel}` : st0 < 1e9 && st0 > NOW ? `Berthing window ${tm(st0, t.tz)}` : 'Waiting for a berth';
    return { id: tr.id, ids: trs.map(x => x.id), term: t.id, tName: t.name, tz: t.tz, vessel: tr.vessel, berth: tr.berth, codes: [...new Set(trs.map(x => x.code))], code: tr.code, qty, state: alongside ? (trs.some(x => x.state === 'In progress') ? 'Alongside' : 'Paused alongside') : 'At anchor',
      waiting: !alongside, reason, waitH: !alongside ? (NOW - arrive) / 60 : 0, arrive, nor, allowed, used, projUsed, rate,
      accrued: Math.max(0, used - allowed) * rate / 24, projected: Math.max(0, projUsed - allowed) * rate / 24, perHour: rate / 24, over: used > allowed, willOver: projUsed > allowed };
  }).sort((a, b) => b.projected - a.projected || b.used / b.allowed - a.used / a.allowed);
}
export function berthOccupancy(t) {
  const names = t.marine || []; if (!names.length) return null; const a = NOW - 1440;
  const busy = names.map(n => { let m = 0; TRANSFERS.filter(tr => tr.term === t.id && tr.marine && tr.berth === n && tr.start != null && tr.start < NOW).forEach(tr => { const s = Math.max(a, tr.start - 90), e = Math.min(NOW, tr.end != null ? tr.end + 60 : NOW); if (e > s) m += e - s; }); return { name: n, pct: Math.min(1, m / 1440) }; });
  return { berths: busy, pct: busy.reduce((x, b) => x + b.pct, 0) / busy.length };
}

// losses and gains: daily book-to-physical % (30 days, seeded history ending in a live today), marine transport loss per receipt
export const LG_TOL = 0.15, R1_TOL = 0.30;
// bill-of-lading figure for a ship receipt: the loading port's figure differs from the nomination by a small seeded amount (either sign)
export function billOfLading(tr) { return Math.round(tr.planned * (1 + 0.0006 + (seeded('bl:' + tr.id)() - 0.5) * 0.0055)); }
export function lossGain(t) {
  const day0 = dayNo(NOW, t.tz), bias = (seeded('lgb:' + t.id)() - 0.35) * 0.1, series = [];
  for (let i = 29; i >= 0; i--) { const r = seeded(`lg:${t.id}:${day0 - i}`); let v = bias + (r() + r() + r() - 1.5) * 0.06; if (r() < 0.06) v += (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.12); series.push({ day: day0 - i, v: +v.toFixed(3) }); }
  if (TRANSFERS.some(tr => tr.term === t.id && tr.meterLost)) series[29].v = +(series[29].v - 0.21).toFixed(3); // a meter out of service shows as an apparent loss until it is reconciled
  const thr = TRANSFERS.filter(tr => tr.term === t.id && (tr.active || tr.state === 'Completed')).reduce((a, tr) => a + (tr.qty || tr.recv || 0), 0);
  const marine = TRANSFERS.filter(tr => tr.term === t.id && tr.marine && tr.state === 'Completed').map(tr => { const bl = billOfLading(tr), shore = tr.recv; return { id: tr.id, vessel: tr.vessel, code: tr.code, bl, shore, r1: (shore - bl) / bl * 100 }; });
  const today = series[29].v, avg30 = series.reduce((a, x) => a + x.v, 0) / series.length;
  return { series, today, avg30, kl: today / 100 * thr, throughput: thr, over: Math.abs(today) > LG_TOL, overDays: series.filter(x => Math.abs(x.v) > LG_TOL).length, marine };
}

// truck turnaround: gate-in to gate-out, bay utilisation, loads by hour (24 h), rejections and delivery orders today
export function truckPerformance(t) {
  const g = gantryBoard(t); if (!g) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry'), dets = trs.map(tr => bayDetail(tr));
  const wait = dets.length ? dets.reduce((a, d) => a + d.avgWait, 0) / dets.length : 0;
  const busy = Math.max(1, g.bays.filter(b => !b.idle && b.phase !== 'Isolated').length), load = g.trucksH > 0.5 ? Math.max(18, Math.min(55, busy * 60 / g.trucksH - 5)) : 30;
  const gate = Math.round(6 + seeded('gate:' + t.id)() * 8), hourly = g.hourly;
  const util = Math.min(1, hourly.reduce((a, x) => a + x.n, 0) * (load + 5) / (t.truck * 1440)), day = dayNo(NOW, t.tz);
  const rr = seeded(`rej:${t.id}:${day}`), hrs = clockMin(NOW, t.tz) / 1440, reasons = [['Seal number mismatch', 0.9], ['Overfill probe or earthing fault', 0.7], ['Loading order not valid', 0.6], ['Driver induction expired', 0.4]].map(([k, w]) => ({ k, n: Math.floor(rr() * 3 * w * (0.4 + hrs)) }));
  const loaded = g.today, pending = g.queue + Math.round(rr() * t.truck * 2), issued = loaded + pending + reasons.reduce((a, x) => a + x.n, 0);
  return { tat: Math.round(wait + load + gate), wait: Math.round(wait), load: Math.round(load), gate, util, busyNow: g.busy, trucksH: g.trucksH, today: loaded, queue: g.queue, hourly, rejects: reasons, rejected: reasons.reduce((a, x) => a + x.n, 0), dos: { issued, loaded, pending } };
}

// ── Airports served by the aviation fuel terminals ──
// Terminals, aprons, stand naming and which aprons the hydrant serves follow public sources (operator and Pertamina
// statements, AIP extracts, press); stand counts marked est. are estimates. Uplifts, registrations and timing are simulated.
export const AIRPORTS = {
  CGK: { name: 'Soekarno-Hatta International', icao: 'WIII', hydrant: 'SHAFTHI hydrant installation', wide: 0.13, dispensers: 24, refuellers: 30, note: 'Hydrant to Terminals 1, 2 and 3; remote and cargo stands by refueller',
    aprons: [{ name: 'Terminal 1 apron', hyd: true, stands: [['A', 1, 9], ['B', 1, 9], ['C', 1, 9]], est: true }, { name: 'Terminal 2 apron', hyd: true, stands: [['D', 1, 11], ['E', 1, 11], ['F', 1, 9]], est: true }, { name: 'Terminal 3 apron', hyd: true, stands: [['G', 15, 57]] }, { name: 'Remote apron', hyd: false, stands: [['R', 1, 24]], est: true }, { name: 'Cargo apron', hyd: false, stands: [['K', 1, 12]], est: true }] },
  JUA: { name: 'Juanda International', icao: 'WARR', hydrant: 'Hydrant system (since Aug 2024)', wide: 0.06, dispensers: 7, refuellers: 9, note: 'Hydrant on Apron A (Terminal 2); Apron B and the cargo apron by refueller',
    aprons: [{ name: 'Apron A · Terminal 2', hyd: true, stands: [['A', 1, 14]] }, { name: 'Apron B · Terminal 1', hyd: false, stands: [['B', 1, 30]] }, { name: 'Apron C · cargo', hyd: false, stands: [['C', 1, 7]] }] },
  DPS: { name: 'I Gusti Ngurah Rai International', icao: 'WADD', hydrant: 'Hydrant system', wide: 0.2, dispensers: 14, refuellers: 9, note: 'Supplied from Manggis by tanker to Benoa, then 8 km of pipeline at 400 kL/h',
    aprons: [{ name: 'International apron', hyd: true, stands: [['I', 1, 26]], est: true }, { name: 'Domestic apron', hyd: true, stands: [['D', 1, 22]], est: true }, { name: 'West and east aprons', hyd: false, stands: [['W', 1, 16]], est: true }] },
  KNO: { name: 'Kualanamu International', icao: 'WIMM', hydrant: 'Hydrant system', wide: 0.05, dispensers: 6, refuellers: 6, note: 'Tankers moor off Pantai Labu and pump ashore through about 5 km of pipeline',
    aprons: [{ name: 'Contact stands 12–15 (widebody)', hyd: true, stands: [['', 12, 15]], wideOnly: true }, { name: 'Contact stands 26–33', hyd: true, stands: [['', 26, 33]] }, { name: 'Remote stands', hyd: true, stands: [['R', 1, 16]], est: true }, { name: 'Cargo apron', hyd: false, stands: [['C', 1, 6]] }] },
};
const standIds = ap => ap.stands.flatMap(([p, a, b]) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)));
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

// ── Daily history (reports and trends beyond 24 h) ──
// One record per local day for the last N days, ending today with the live figures. Past days are seeded per terminal and
// day, so they are stable for the whole day and the same on every device; closing stock is walked back from today's stock.
export function dailyHistory(t, days = 30) {
  const sm = tsum(t, []), today = dayNo(NOW, t.tz), cap = sm.cap || 1, lg = lossGain(t), demand = coverProducts(t).reduce((a, c) => a + demandDay(t, c), 0);
  const tp = truckPerformance(t), dem = demurrage(t.id), rows = [];
  let close = sm.inv;
  for (let i = 0; i < days; i++) {
    const d = today - i, r = seeded(`hist:${t.id}:${d}`), wk = local((d * 1440) - zone(t.tz) - BASE + 720, t.tz).getUTCDay(), wkF = wk === 0 ? 0.78 : wk === 6 ? 0.9 : 1;
    const dis = Math.round(demand * wkF * (0.86 + r() * 0.26)), base = demand * (0.84 + r() * 0.2), pipe = t.pipeIn && !/Road/.test(t.pipeIn);
    // receipts average the demand: ships arrive in lumps, pipelines run steadily, road tankers top up the rest
    const shipIn = t.marine ? (r() < 0.45 ? Math.round(base * 0.85 / 0.45 * (0.8 + r() * 0.4)) : 0) : 0;
    const pipeIn = pipe ? Math.round(base * (t.marine ? 0 : 0.92) * (0.9 + r() * 0.2)) : 0, roadIn = Math.round(base * (t.marine ? 0.15 : pipe ? 0.08 : 1) * (0.85 + r() * 0.3));
    let ship2 = shipIn, dis2 = dis, rec = shipIn + pipeIn + roadIn;
    const lgPct = (lg.series.find(x => x.day === d) || { v: 0 }).v, lgKl = Math.round((rec + dis) * lgPct / 100);
    let open = close - rec + dis - lgKl;
    // keep the walk back inside a realistic band: a heavier receipt (or dispatch) day explains where the stock came from
    if (open > cap * 0.88) { const x = open - cap * 0.88; ship2 += x; rec += x; open -= x; } else if (open < cap * 0.3) { const x = cap * 0.3 - open; dis2 += x; open += x; }
    ship2 = Math.round(ship2); dis2 = Math.round(dis2); rec = Math.round(rec);
    rows.push({ day: d, date: tm((d * 1440) - zone(t.tz) - BASE + 720, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), open: Math.round(open), rec, dis: dis2, close: Math.round(close), lgKl, lgPct,
      shipIn: ship2, pipeIn, roadIn, ships: shipIn ? 1 + (r() < 0.25 ? 1 : 0) : 0, trucks: t.truck ? Math.round(Math.min(dis2 * 0.8 / 24, t.truck * 1440 / 30 * 0.88) * (0.9 + r() * 0.2)) : 0,
      tat: tp ? Math.round(tp.tat * (0.88 + r() * 0.24)) : null, demurrage: i === 0 ? Math.round(dem.reduce((a, x) => a + x.accrued, 0)) : (t.marine && r() < 0.18 ? Math.round(4000 + r() * 22000) : 0), fill: Math.max(0, Math.min(1, close / cap)) });
    close = open;
  }
  return rows.reverse();
}
export function networkHistory(days = 30, ids) {
  const ts = TERMINALS.filter(t => !t.superhub && (!ids || ids.includes(t.id))), per = ts.map(t => dailyHistory(t, days));
  return per[0].map((_, i) => { const row = { day: per[0][i].day, date: per[0][i].date }; ['open', 'rec', 'dis', 'close', 'lgKl', 'shipIn', 'pipeIn', 'roadIn', 'ships', 'trucks', 'demurrage'].forEach(k => { row[k] = per.reduce((a, h) => a + (h[i][k] || 0), 0); }); row.lgPct = row.rec + row.dis ? row.lgKl / (row.rec + row.dis) * 100 : 0; return row; });
}
