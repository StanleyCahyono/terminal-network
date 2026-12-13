// Products, terminals and their tanks (sized from the real sites where mapped).
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import * as SH from '../superhub.js';
import { siteFit, calibration, tankCapacity, shellHeight } from '../site-fit.js';
import { ANCHOR, day, hash, pad, rng } from './clock.js?v=42';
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
export const ALL = {};
PRODUCTS.forEach(p => { ALL[p.code] = { ...p, kind: 'product', sw: p.color }; });
COMPONENTS.forEach(c => { ALL[c.code] = { ...c, kind: 'component', sw: `repeating-linear-gradient(135deg, ${c.color} 0 2px, transparent 2px 4px)` }; });
SH.CATALOG.forEach(p => { ALL[p.code] = { ...p, sw: p.kind === 'component' ? `repeating-linear-gradient(135deg, ${p.color} 0 2px, transparent 2px 4px)` : p.color }; });
export const prod = c => ALL[c] || { code: c, label: c, short: c, color: '#888', sw: '#888', kind: 'product' };

// ── Terminals ──────────────────────────────────────────────────────────
import { facilities } from './facilities.js';
export const TDEF = [
  { id: 'PLM', name: 'Integrated Terminal Jakarta', short: 'IT Jakarta', area: 'Plumpang, Jakarta Utara', tz: 'WIB', lat: -6.1352, lon: 106.8997, kind: 'Fuel terminal', marine: ['Jetty 1', 'Jetty 2'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 12, pipeOut: null, hydrant: false, upd: 0.3, spec: 'R92:30,R92:30,R92:30,R92:30|R90:30,R90:30,R90:30,R98:10|B0:30,B0:30,B40:30,B40:30|B40:30,R95:15,R95:15,FAME:10' },
  { id: 'SBY', name: 'Integrated Terminal Surabaya', short: 'IT Surabaya', area: 'Tanjung Perak, Surabaya, Jawa Timur', tz: 'WIB', lat: -7.2116, lon: 112.7304, kind: 'Fuel terminal', marine: ['Berth 1', 'Berth 2'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 6, upd: 0.5, spec: 'R92:25,R92:25,R92:25|R90:25,R90:25,R90:25,R98:5|B40:25,B40:25,B40:25|B0:20,FAME:8,R95:10,R95:10' },
  { id: 'UPG', name: 'Integrated Terminal Makassar', short: 'IT Makassar', area: 'Makassar, Sulawesi Selatan', tz: 'WITA', lat: -5.1137, lon: 119.4116, kind: 'Fuel terminal', marine: ['Berth 1'], blend: { mode: 'Inline', products: ['B40'] }, truck: 4, upd: 0.8, spec: 'R92:15,R92:15,R92:15|R90:15,R90:15,J2:5|B40:20,B40:20,B40:20,B0:10|FAME:6' },
  { id: 'BIK', name: 'Fuel Terminal Biak', short: 'FT Biak', area: 'Biak Numfor, Papua', tz: 'WIT', lat: -1.1811, lon: 136.0723, kind: 'Fuel terminal', marine: ['Berth 1'], truck: 2, upd: 1.2, status: 'Restricted', blend: { mode: 'Inline', products: ['B40'] }, spec: 'R92:5,R92:5,R90:5|B40:5,B40:5,J2:3,B0:5,FAME:3' },
  { id: 'BOY', name: 'Fuel Terminal Boyolali', short: 'FT Boyolali', area: 'Boyolali, Jawa Tengah', tz: 'WIB', lat: -7.5336, lon: 110.669, kind: 'Fuel terminal', marine: null, pipeIn: 'Pipeline receipt', blend: { mode: 'Inline', products: ['B40'] }, truck: 6, upd: 0.4, spec: 'R92:10,R92:10,R92:10,R90:10|R90:10,B40:10,B40:10,B40:10,B0:8,FAME:5' },
  { id: 'SMB', name: 'Fuel Terminal Pulau Sambu', short: 'FT Pulau Sambu', area: 'Pulau Sambu, Batam, Kepulauan Riau', tz: 'WIB', lat: 1.1613, lon: 103.898, kind: 'Strategic storage', marine: ['Berth 1', 'Berth 2'], truck: 0, shipOut: true, blend: { mode: 'Inline', products: ['B40'] }, upd: 0.6, spec: 'R92:35,R92:35,R92:35,R92:35|R90:35,R90:35,R95:20,R95:20|B0:35,B0:35,B0:35,B40:35|FAME:12' },
  { id: 'PLJ', name: 'Integrated Terminal Palembang', short: 'IT Palembang', area: 'Palembang, Sumatera Selatan', tz: 'WIB', lat: -3.0066, lon: 104.8293, kind: 'Fuel terminal', marine: ['River berth 1'], blend: { mode: 'Batch', products: ['R92', 'R95', 'R98'] }, truck: 6, upd: 0.7, spec: 'R90:20,R90:20,R92:20,R98:5|R92:20,R92:20,R95:10,R95:10|HOMC:10,NAP:10,B40:15,B40:15' },
  { id: 'PNJ', name: 'Integrated Terminal Panjang', short: 'IT Panjang', area: 'Panjang, Bandar Lampung, Lampung', tz: 'WIB', lat: -5.4679, lon: 105.3197, kind: 'Fuel terminal', marine: ['Berth 1'], blend: { mode: 'Inline', products: ['B40'] }, truck: 6, upd: 0.5, spec: 'R92:15,R92:15,R92:15|R90:15,R90:15,B0:10|B40:20,B40:20,B40:20|FAME:6' },
  { id: 'JUA', name: 'Aviation Fuel Terminal Juanda', short: 'AFT Juanda', area: 'Sidoarjo, Jawa Timur', tz: 'WIB', lat: -7.3744, lon: 112.7805, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'External pipeline · source unverified', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.4, spec: 'J2:3,J2:3|J2:3,J2:3,J53:3,HEFA:2' },
  { id: 'CGK', name: 'Aviation Fuel Terminal Soekarno-Hatta', short: 'AFT Soekarno-Hatta', area: 'Tangerang, Banten', tz: 'WIB', lat: -6.1119, lon: 106.6764, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from the coastal receiving terminal', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.7, spec: 'J2:8,J2:8,J2:8|J2:8,J53:8,J53:8,HEFA:3' },
  { id: 'DPS', name: 'Aviation Fuel Terminal Ngurah Rai', short: 'AFT Ngurah Rai', area: 'Badung, Bali', tz: 'WITA', lat: -8.7416, lon: 115.1618, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from Benoa port', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.9, spec: 'J2:4,J2:4,J2:4|J53:3.3,J53:3,J53:3,J2:3,HEFA:1.5' },
  { id: 'KNO', name: 'Aviation Fuel Terminal Kualanamu', short: 'AFT Kualanamu', area: 'Deli Serdang, Sumatera Utara', tz: 'WIB', lat: 3.6523, lon: 98.8923, kind: 'Aviation fuel terminal', marine: null, pipeIn: 'Pipeline from the Pantai Labu tanker mooring', hydrant: true, blend: { mode: 'Batch', products: ['J53'] }, alt: ['J53'], truck: 0, upd: 0.6, spec: 'J2:4,J2:4,J2:4|J53:3.5,J53:3.5,HEFA:1.5' },
  { id: 'BLG', name: 'Integrated Terminal Balongan', short: 'IT Balongan', area: 'Indramayu, Jawa Barat', tz: 'WIB', lat: -6.3633, lon: 108.3788, kind: 'Strategic aviation storage', marine: ['Berth 1'], blend: { mode: 'Batch', products: ['J2', 'J53'] }, pipeOut: 'Pipeline to AFT Soekarno-Hatta', truck: 0, upd: 0.5, spec: 'J2:20,J2:20,J2:20|J53:20,J53:20,HEFA:5|JFC:20,JFC:20' },
  { id: 'VPK', name: 'Vopak Terminal Jakarta', short: 'Vopak Jakarta', area: 'Tanjung Priok, Jakarta Utara', tz: 'WIB', lat: -6.1054, lon: 106.9021, kind: 'Third-party storage', marine: ['Berth 1', 'Berth 2', 'Berth 3'], blend: { mode: 'Inline', products: ['B40', 'R95'] }, alt: ['R95'], truck: 6, upd: 0.8, spec: 'R92:20,R92:20,R92:20,R92:20|R95:10,R95:10,R98:10,R98:10|B0:20,B0:20,B0:20,B40:20|J2:15,J2:15,FAME:8' },
];
// Published truck-loading figures (README, Gantry bays). The modelled gantry matches each: `truck` above for unmapped
// sites, the bays of the mapped sheds in sites.js otherwise (spread by shed length unless a source says otherwise).
// Aviation terminals load refuellers and hydrant dispensers, not road tankers (sim/airports.js), so theirs are fleets.
// Terminals not listed keep their modelled or mapped count until a close-up photo settles it.
export const GANTRY = {
  PLM: { bays: 12, sheds: 1, conf: 'Published exact', date: '2017', src: 'https://www.liputan6.com/citizen6/read/3156901/tangki-tangki-timbun-di-terminal-bahan-bakar-minyak-pt-pertamina', also: 'https://ekonomi.bisnis.com/read/20101221/44/20042/depo-plumpang-hemat-rp35-miliar-per-tahun' },
  PNJ: { bays: 6, conf: 'Published exact', date: '2018-05-09', src: 'https://www.kompas.id/baca/nusantara/2018/05/09/pertamina-resmikan-fasilitas-new-gantry-system-di-lampung', also: 'https://lampung.antaranews.com/berita/304015/pertamina-resmikan-new-gantry-system' },
  JUA: { dispensers: 7, refuellers: 9, conf: 'Published exact', date: '2026-06', src: 'https://finance.detik.com/energi/d-8553598/jaga-pasokan-energi-komut-pertamina-tinjau-keandalan-fasilitas-di-jatim' },
  DPS: { dispensers: 14, refuellers: 9, conf: 'Published exact', date: '2024-05-15', src: 'https://www.cnbcindonesia.com/news/20240515104207-4-538216/pertamina-patra-niaga-pastikan-pasokan-energi-di-bali-aman' },
};

export function roofFor(code) { if (SH.isLube(code)) return 'Fixed cone roof · N₂ blanket'; if (['FAME', 'B0', 'B40'].includes(code)) return 'Fixed cone roof'; if (['HOMC', 'NAP'].includes(code)) return 'External floating roof'; return 'Internal floating roof'; }
export function dims(nominal) { const h = Math.min(20, 12 + nominal / 30000 * 5.5); const d = Math.sqrt(nominal / (Math.PI / 4 * h)); return { d: +d.toFixed(1), h: +h.toFixed(1) }; }
export const r10 = v => Math.round(v / 10) * 10;

export const PLM_OVR = {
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

TDEF.push(...facilities);
if (SH.TERMINAL) TDEF.push(SH.TERMINAL);
export const STOCK_F = 0.40; // stock held above the heel, in step with the network's throughput
export function mkTank(t, id, bundId, code, nominal, r) {
  const p = prod(code), dm = dims(nominal), moc = Math.round(nominal * (0.946 + r() * 0.008));
  return {
    id, term: t.id, bund: bundId, code, kind: p.kind, nominal, moc, hla: r10(nominal * 0.925), heel: r10(nominal * 0.035),
    vol: Math.round(nominal * 0.035 + (moc * (0.28 + r() * 0.58) - nominal * 0.035) * STOCK_F), diam: dm.d, height: dm.h, roof: roofFor(code), material: 'Carbon steel shell', coating: 'Internal epoxy lining',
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
      if (t.id === 'PLM' && PLM_OVR[id]) { Object.assign(tank, PLM_OVR[id]); if (!['T-13', 'T-15'].includes(id)) tank.vol = Math.round(Math.max(tank.heel + 900, Math.min(tank.hla - 700, tank.heel + (tank.vol * (0.72 + rv() * 0.5) - tank.heel) * STOCK_F))); }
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
    Object.assign(k, { moc: Math.round(k.moc * f), hla: r10(nom * 0.925), heel: r10(nom * 0.035), vol: Math.round(k.vol * f), reserved: Math.round((k.reserved || 0) * f), nominal: nom, diam: c.d, height: +(shellHeight(c.d) * Math.max(1, cal)).toFixed(1), sized: 'From the mapped diameter' }); });
  if (F.S.g && F.S.g.length) { t.truck = F.S.g.reduce((a, g) => a + g[5], 0); t.sheds = F.S.g.length; t.shedGeo = F.S.g; } // [x, y, length, width, angle, bays] in metres
  const cap = t.tanks.reduce((a, k) => a + k.nominal, 0);
  t.busy = Math.max(1, Math.min(t.truck, Math.round(cap / 10 / 3000))); // about 10 days of cover at ~3,000 kL a day per loading bay
  t.truckRate = Math.min(1, cap / 30000);                                // small depots load slower trucks
});
export const term = id => TERMINALS.find(t => t.id === id);
export const tank = (tid, kid) => (term(tid) || { tanks: [] }).tanks.find(k => k.id === kid);
