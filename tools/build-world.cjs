// Builds sim/world-geo.js: the fixed geography of the living network map (sim/world.js).
//   node tools/build-world.cjs
// - Sea lanes: a graph of open-water waypoints between the marine terminals and the load ports that supply them. Every
//   edge is checked against the coastline file (geo/indonesia.json) so no lane crosses land; world.js routes ships over it.
// - Fuel stations (SPBU) and roads: for each fuel terminal that loads trucks, the real towns it serves, joined to the
//   terminal by gently curved roads that stay on land (a tree: a town hangs off the road to a nearer town when that is
//   hardly a detour), and up to 40 stations clustered in the towns and strung along the roads. Real road data is not
//   available offline, so the roads are plausible, not surveyed. Station codes and positions are made up.
// Deterministic: the same input always writes the same file.
const fs = require('fs'), path = require('path');
const { onLand } = require('./land.cjs');
const COS = lat => Math.cos(lat * Math.PI / 180);
const dist = (a, b) => Math.hypot((a[0] - b[0]) * COS((a[1] + b[1]) / 2), a[1] - b[1]); // degrees of latitude
const r3 = v => Math.round(v * 1000) / 1000;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ── sea lanes ────────────────────────────────────────────────────────────
// p*: a terminal's approach (where a lane ends; the anchorage and berth are placed by world.js), o*: load ports
const NODES = {
  pLHW:[97.16,5.32], pMEU:[96.09,4.05], pMDN:[98.82,3.95], pTGR:[105.94,-5.93],
  pSMG:[110.43,-6.84], pTJW:[114.421,-8.14], pBJM:[114.48,-3.66], pNBX:[135.49,-3.25],
  MA1:[100.4,3.2], MA2:[99.05,4.25], MA3:[97.7,5.35], BA0:[114.89,-6.61], BA1:[114.58,-7.68], BA2:[114.46,-8.05],
  BJ1:[114.4,-4.65], NB0:[135.05,-1.46], NB1:[135.1,-2.17], NB2:[135.2,-2.68], AC1:[95.05,4.1], AC2:[94.85,6.36], AC3:[96.55,6.24],
  pJKT: [106.88, -5.98], pBLG: [108.40, -6.20], pSBY: [112.68, -7.08], pUPG: [119.30, -5.10], pBIK: [136.07, -1.32], pSMB: [103.88, 1.20],
  pPLJ: [104.95, -2.33], pPNJ: [105.33, -5.58], pMLB: [110.25, -6.80],
  oCLP: [109.00, -7.85], oBPP: [116.95, -1.38], oDUM: [101.40, 2.10], oSIN: [103.72, 1.17], oKSM: [131.15, -0.80], oTBN: [112.05, -6.70],
  JW1: [106.30, -5.55], JW2: [107.20, -5.60], JC1: [108.80, -5.90], JC2: [110.30, -6.10], JC3: [111.60, -6.20], JE1: [112.60, -6.55], JE2: [113.90, -6.30], JE3: [115.30, -6.30],
  SB1: [112.62, -6.82], SB2: [112.66, -6.98], FL1: [117.20, -5.80], MK1: [118.30, -4.00], MK2: [117.90, -2.60],
  LB1: [105.45, -5.78], SS1: [105.55, -5.95], SS4: [105.86, -5.94], SS2: [105.95, -5.70], SS3: [105.60, -6.20], SS5: [104.90, -6.90], SS6: [105.00, -6.30], IO1: [106.30, -7.90], IO2: [108.00, -8.20], IO3: [111.00, -8.60], IO4: [114.00, -9.00],
  LS1: [115.72, -8.95], LS2: [115.85, -8.45], LS3: [115.80, -7.90],
  JN1: [106.60, -4.50], JN2: [107.10, -3.40], GS1: [107.30, -2.70], GN1: [106.90, -1.60], RN1: [105.60, -0.60], RN2: [104.95, 0.55], SG1: [104.50, 1.30], SG2: [104.90, 1.30],
  BS1: [105.00, -1.80], MS1: [103.45, 1.12], MS2: [102.60, 1.75], MS3: [101.80, 2.30],
  K1: [131.60, -0.35], K2: [132.60, -0.15], K3: [134.30, -0.55], K4: [135.00, -1.00], K5: [135.60, -1.42],
};
const EDGES = [
  ['MS3','MA1'],['MA1','MA2'],['MA2','pMDN'],['MA2','MA3'],['MA3','pLHW'],
  ['pLHW','AC3'],['AC3','AC2'],['AC2','AC1'],['AC1','pMEU'],['SS4','pTGR'],['JC2','pSMG'],
  ['JE2','BA0'],['BA0','BA1'],['BA1','BA2'],['BA2','pTJW'],['JE2','BJ1'],['BJ1','pBJM'],['K5','NB0'],['NB0','NB1'],['NB1','NB2'],['NB2','pNBX'],
  ['pJKT', 'JW1'], ['pJKT', 'JW2'], ['JW1', 'JW2'], ['JW2', 'pBLG'], ['JW2', 'JC1'], ['pBLG', 'JC1'], ['JC1', 'JC2'], ['JC2', 'pMLB'], ['JC2', 'JC3'], ['JC3', 'oTBN'], ['oTBN', 'JE1'], ['JC3', 'JE1'],
  ['JE1', 'SB1'], ['SB1', 'SB2'], ['SB2', 'pSBY'], ['JE1', 'JE2'], ['JE2', 'JE3'], ['JE3', 'FL1'], ['FL1', 'pUPG'], ['FL1', 'MK1'], ['MK1', 'pUPG'], ['MK1', 'MK2'], ['MK2', 'oBPP'],
  ['pPNJ', 'LB1'], ['LB1', 'SS1'], ['SS1', 'SS4'], ['SS4', 'SS2'], ['SS2', 'JW1'], ['SS1', 'SS3'], ['SS4', 'SS3'], ['SS3', 'SS6'], ['SS6', 'SS5'], ['SS5', 'IO1'], ['IO1', 'IO2'], ['IO2', 'oCLP'], ['IO2', 'IO3'], ['IO3', 'IO4'], ['IO4', 'LS1'], ['LS1', 'LS2'], ['LS2', 'LS3'], ['LS3', 'FL1'],
  ['JW1', 'JN1'], ['JN1', 'JN2'], ['JN2', 'GS1'], ['GS1', 'GN1'], ['GN1', 'RN1'], ['RN1', 'RN2'], ['RN2', 'SG2'], ['SG2', 'SG1'], ['SG1', 'pSMB'], ['pSMB', 'oSIN'], ['RN1', 'BS1'], ['BS1', 'pPLJ'],
  ['oSIN', 'MS1'], ['MS1', 'MS2'], ['MS2', 'MS3'], ['MS3', 'oDUM'],
  ['oKSM', 'K1'], ['K1', 'K2'], ['K2', 'K3'], ['K3', 'K4'], ['K4', 'K5'], ['K5', 'pBIK'],
];
// each terminal: approach node and, where the berth is up a river, the river path from the mouth to the berth
const PORTS = { LHW:'pLHW', MEU:'pMEU', MDN:'pMDN', DUM:'oDUM', TGR:'pTGR', CLP:'oCLP', SMG:'pSMG', TJW:'pTJW', BJM:'pBJM', NBX:'pNBX', PLM: 'pJKT', VPK: 'pJKT', BLG: 'pBLG', SBY: 'pSBY', UPG: 'pUPG', BIK: 'pBIK', SMB: 'pSMB', PLJ: 'pPLJ', PNJ: 'pPNJ', MLB: 'pMLB' };
const RIVERS = { PLJ: [[104.95, -2.33], [104.90, -2.42], [104.87, -2.55], [104.88, -2.70], [104.84, -2.84], [104.83, -2.96]] };
const ORIGINS = { oCLP: 'Cilacap refinery', oBPP: 'Balikpapan refinery', oDUM: 'Dumai refinery', oSIN: 'Singapore', oKSM: 'Kasim refinery, Sorong', oTBN: 'Tuban', pBLG: 'Balongan refinery', pSMB: 'Pulau Sambu', pPLJ: 'Plaju refinery, Palembang' };
// load ports that supply each terminal's ships, in order of likelihood
const SUPPLY = { LHW:['oDUM','oSIN'], MEU:['oDUM'], MDN:['oDUM','oSIN'], DUM:['pSMB','oSIN'], TGR:['oCLP','pBLG'], CLP:['oDUM','oBPP'], SMG:['pBLG','oTBN'], TJW:['oTBN','oBPP'], BJM:['oBPP','oTBN'], NBX:['oKSM'], PLM: ['pBLG', 'pSMB', 'oCLP', 'oSIN', 'oDUM', 'oBPP'], VPK: ['oSIN', 'pSMB', 'pBLG', 'oCLP'], SBY: ['oTBN', 'oBPP', 'oCLP', 'pBLG'], UPG: ['oBPP', 'oTBN', 'oCLP'], BIK: ['oKSM'], SMB: ['oSIN', 'oDUM'],
  PLJ: ['pSMB', 'oDUM', 'oSIN'], PNJ: ['pSMB', 'oCLP', 'pBLG'], BLG: ['oBPP', 'oDUM', 'oSIN'], MLB: ['oSIN', 'oCLP', 'oDUM'] };

function sampleSeg(a, b, step = 0.04) { const n = Math.max(1, Math.ceil(dist(a, b) / step)), out = []; for (let i = 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return out; }
const bad = [];
for (const [a, b] of EDGES) { const pts = sampleSeg(NODES[a], NODES[b], 0.02), wet = pts.filter(p => onLand(p[0], p[1])); if (wet.length) bad.push(`${a}-${b}: ${wet.length} of ${pts.length} samples on land, first ${wet[0].map(v => v.toFixed(2))}`); }
for (const [k, v] of Object.entries(NODES)) if (onLand(v[0], v[1])) bad.push(`node ${k} on land`);

// ── towns, roads and stations ───────────────────────────────────────────
// [name, lon, lat, weight (stations it draws), SPBU province code]; the terminal's own coordinates come from sim/catalog.js
const TERMS = {
  LHW: { at: [97.15,5.186], code: '14', towns: [["Lhokseumawe",97.14,5.16,4,"14"],["Bireuen",96.7,5.2,2,"14"],["Lhoksukon",97.32,5.05,2,"14"]] },
  MEU: { at: [96.135,4.142], code: '14', towns: [["Meulaboh",96.15,4.17,4,"14"],["Jeuram",96.53,4.25,2,"14"],["Kaway XVI",96.28,4.28,2,"14"]] },
  MDN: { at: [98.675,3.775], code: '14', towns: [["Medan",98.67,3.59,4,"14"],["Binjai",98.49,3.6,2,"14"],["Lubuk Pakam",98.87,3.56,2,"14"]] },
  DUM: { at: [101.43,1.684], code: '14', towns: [["Dumai",101.43,1.64,4,"14"],["Duri",101.27,1.28,2,"14"],["Minas",101.44,0.74,2,"14"]] },
  TGR: { at: [106.002,-5.962], code: '34', towns: [["Cilegon",106.05,-6.01,4,"34"],["Serang",106.15,-6.12,2,"34"],["Pandeglang",106.11,-6.3,2,"34"]] },
  UJB: { at: [107.69,-6.94], code: '34', towns: [["Bandung",107.61,-6.915,4,"34"],["Cimahi",107.54,-6.89,2,"34"],["Sumedang",107.92,-6.86,2,"34"]] },
  SMG: { at: [110.433,-6.959], code: '44', towns: [["Semarang",110.41,-7,4,"44"],["Ungaran",110.4,-7.14,2,"44"],["Kendal",110.2,-6.92,2,"44"]] },
  MLG: { at: [112.639,-7.987], code: '54', towns: [["Malang",112.63,-7.98,4,"54"],["Batu",112.53,-7.87,2,"54"],["Kepanjen",112.57,-8.13,2,"54"]] },
  TJW: { at: [114.391,-8.135], code: '54', towns: [["Banyuwangi",114.36,-8.22,4,"54"],["Genteng",114.16,-8.36,2,"54"],["Rogojampi",114.3,-8.31,2,"54"]] },
  BJM: { at: [114.568,-3.292], code: '64', towns: [["Banjarmasin",114.6,-3.32,4,"64"],["Banjarbaru",114.84,-3.44,2,"64"],["Martapura",114.86,-3.41,2,"64"]] },
  NBX: { at: [135.49,-3.36], code: '84', towns: [["Nabire",135.49,-3.39,4,"84"],["Wanggar",135.35,-3.47,2,"84"],["Nabire Barat",135.41,-3.43,2,"84"]] },
  PLM: { at: [106.8997, -6.1352], code: '31', n: 40, towns: [['Jakarta Utara', 106.86, -6.14, 3, '31'], ['Jakarta Pusat', 106.83, -6.18, 3, '31'], ['Jakarta Timur', 106.90, -6.23, 3, '31'], ['Bekasi', 107.00, -6.24, 4, '34'], ['Cikarang', 107.15, -6.29, 3, '34'], ['Karawang', 107.30, -6.31, 3, '34'], ['Depok', 106.82, -6.40, 3, '34'], ['Cibinong', 106.85, -6.48, 2, '34'], ['Bogor', 106.80, -6.60, 3, '34'], ['Tangerang', 106.63, -6.18, 3, '34'], ['Serpong', 106.67, -6.30, 2, '34'], ['Purwakarta', 107.44, -6.55, 2, '34'], ['Sukabumi', 106.93, -6.92, 2, '34'], ['Serang', 106.15, -6.12, 2, '34']] },
  VPK: { at: [106.9021, -6.1054], code: '31', towns: [['Tanjung Priok', 106.88, -6.12, 2, '31'], ['Kelapa Gading', 106.91, -6.16, 2, '31'], ['Cakung', 106.95, -6.19, 2, '31'], ['Bekasi Utara', 107.00, -6.20, 2, '34'], ['Cikarang', 107.15, -6.29, 2, '34'], ['Tangerang', 106.63, -6.18, 2, '34'], ['Cengkareng', 106.73, -6.15, 2, '31']] },
  SBY: { at: [112.7304, -7.2116], code: '54', towns: [['Surabaya', 112.75, -7.26, 4, '54'], ['Gresik', 112.65, -7.16, 3, '54'], ['Sidoarjo', 112.72, -7.45, 3, '54'], ['Mojokerto', 112.43, -7.47, 2, '54'], ['Lamongan', 112.42, -7.12, 2, '54'], ['Pasuruan', 112.90, -7.65, 2, '54'], ['Malang', 112.63, -7.98, 3, '54'], ['Jombang', 112.23, -7.55, 2, '54']] },
  UPG: { at: [119.4116, -5.1137], code: '74', towns: [['Makassar', 119.43, -5.14, 4, '74'], ['Sungguminasa', 119.45, -5.21, 3, '74'], ['Maros', 119.57, -5.00, 3, '74'], ['Takalar', 119.49, -5.42, 2, '74'], ['Pangkajene', 119.55, -4.83, 2, '74'], ['Barru', 119.63, -4.41, 2, '74'], ['Parepare', 119.65, -4.02, 2, '74'], ['Malino', 119.86, -5.25, 1, '74'], ['Jeneponto', 119.75, -5.68, 2, '74'], ['Bantaeng', 119.95, -5.55, 2, '74'], ['Bulukumba', 120.19, -5.52, 2, '74'], ['Sinjai', 120.25, -5.12, 2, '74'], ['Watampone', 120.33, -4.54, 2, '74']] },
  BIK: { at: [136.0723, -1.1811], code: '82', towns: [['Biak', 136.09, -1.18, 4, '82'], ['Mokmer', 136.12, -1.19, 2, '82'], ['Bosnik', 136.23, -1.16, 2, '82'], ['Korem', 136.03, -0.96, 2, '82'], ['Wardo', 135.80, -0.93, 1, '82'], ['Samofa', 135.95, -1.10, 2, '82']] },
  BOY: { at: [110.669, -7.5336], code: '44', towns: [['Boyolali', 110.60, -7.53, 3, '44'], ['Surakarta', 110.82, -7.57, 4, '44'], ['Salatiga', 110.50, -7.33, 2, '44'], ['Klaten', 110.60, -7.70, 3, '44'], ['Sukoharjo', 110.84, -7.68, 2, '44'], ['Karanganyar', 110.95, -7.60, 2, '44'], ['Sragen', 111.02, -7.43, 2, '44'], ['Wonogiri', 110.92, -7.82, 2, '44'], ['Purwodadi', 110.92, -7.09, 2, '44'], ['Ungaran', 110.40, -7.14, 2, '44'], ['Magelang', 110.22, -7.47, 2, '44'], ['Yogyakarta', 110.37, -7.80, 3, '44']] },
  PLJ: { at: [104.8293, -3.0066], code: '24', towns: [['Palembang', 104.75, -2.98, 4, '24'], ['Indralaya', 104.65, -3.22, 2, '24'], ['Kayu Agung', 104.83, -3.39, 2, '24'], ['Pangkalan Balai', 104.40, -2.88, 2, '24'], ['Prabumulih', 104.24, -3.43, 2, '24'], ['Sekayu', 103.85, -2.88, 2, '24'], ['Muara Enim', 103.80, -3.65, 2, '24'], ['Baturaja', 104.17, -4.13, 2, '24'], ['Lahat', 103.53, -3.79, 1, '24']] },
  PNJ: { at: [105.3197, -5.4679], code: '25', towns: [['Bandar Lampung', 105.26, -5.42, 4, '25'], ['Natar', 105.20, -5.30, 2, '25'], ['Metro', 105.31, -5.11, 2, '25'], ['Kalianda', 105.59, -5.73, 2, '25'], ['Pringsewu', 104.97, -5.36, 2, '25'], ['Gunung Sugih', 105.27, -4.97, 2, '25'], ['Kotabumi', 104.88, -4.83, 2, '25'], ['Menggala', 105.27, -4.53, 2, '25']] },
};
// stations per terminal scale with its truck bays (sim/catalog.js; site-fit gantries for the mapped sites)
const BAYS = { LHW: 4, MEU: 3, MDN: 8, DUM: 6, TGR: 8, UJB: 8, SMG: 10, MLG: 5, TJW: 6, BJM: 7, NBX: 2, PLM: 30, VPK: 6, SBY: 11, UPG: 14, BIK: 2, BOY: 6, PLJ: 6, PNJ: 4 };
const nStations = id => Math.max(12, Math.min(40, Math.round(BAYS[id] * 1.6 + 8)));
function nudge(p) { if (onLand(p[0], p[1])) return p; for (let r = 0.01; r < 0.12; r += 0.01) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, q = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r]; if (onLand(q[0], q[1])) return q; } return null; }
// a gently curved road between two points: a quadratic bend plus a slow wiggle, sampled about every 0.015°
function curve(a, b, bend, wig, ph) {
  const L = dist(a, b), n = Math.max(3, Math.ceil(L / 0.015)), dx = b[0] - a[0], dy = b[1] - a[1], nx = -dy, ny = dx, out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, w = 4 * t * (1 - t) * bend + Math.sin(t * Math.PI * 3 + ph) * wig * Math.sin(t * Math.PI); out.push([a[0] + dx * t + nx * w, a[1] + dy * t + ny * w]); }
  return out;
}
const dryEnough = (pts, skipFrom = 0) => pts.every((p, i) => i < skipFrom || onLand(p[0], p[1]));
const STATIONS = {};
for (const [id, T] of Object.entries(TERMS)) {
  const r = rng(hashStr('world|' + id)), at = T.at, startSkip = 5; // the first few samples by a waterside terminal may fall in the sea
  const towns = T.towns.map(([name, lo, la, w, code]) => { const p = nudge([lo, la]); if (!p) { bad.push(`${id} town ${name} not on land`); return null; } return { name, p, w, code }; }).filter(Boolean)
    .sort((a, b) => dist(a.p, at) - dist(b.p, at));
  const roads = []; // { from: road index or -1, at: sample index in the parent, pts }
  const nodes = [{ p: at, road: -1, idx: 0, len: 0 }];
  const pathLen = pts => pts.reduce((a, q, i) => i ? a + dist(pts[i - 1], q) : 0, 0);
  for (const tw of towns) {
    const direct = dist(at, tw.p);
    const cands = nodes.filter(n => n.len + dist(n.p, tw.p) <= direct * 1.3 + 0.02).sort((a, b) => dist(a.p, tw.p) - dist(b.p, tw.p));
    let done = false;
    for (const n of cands.concat(nodes[0])) {
      for (const bend of [0.08, -0.08, 0.16, -0.16, 0.03, 0.24, -0.24, 0]) {
        const pts = curve(n.p, tw.p, bend * (0.6 + r() * 0.8), 0.015 + r() * 0.02, r() * 6);
        if (!dryEnough(pts, n.road === -1 ? startSkip : 1)) continue;
        roads.push({ from: n.road, at: n.idx, pts, town: tw.name });
        const ri = roads.length - 1, base = n.len;
        // the new road's samples become branch points for later towns (every fourth one)
        pts.forEach((q, i) => { if (i && (i % 4 === 0 || i === pts.length - 1)) nodes.push({ p: q, road: ri, idx: i, len: base + pathLen(pts.slice(0, i + 1)) }); });
        tw.road = ri; done = true; break;
      }
      if (done) break;
    }
    if (!done) bad.push(`${id}: no dry road to ${tw.name}`);
  }
  // stations: most in the towns (by weight), the rest along the roads
  const N = id === 'PLM' ? 40 : nStations(id), wsum = towns.reduce((a, t) => a + (t.road != null ? t.w : 0), 0), list = [];
  const near = p => list.some(s => dist([s.lon, s.lat], p) < 0.012);
  const addSt = (p, ri, idx, town, code) => { const k = list.length; list.push({ lon: r3(p[0]), lat: r3(p[1]), road: ri, idx, town, name: `SPBU ${code}.${100 + (hashStr(id + k + town) % 800)}.${String(hashStr(town + k) % 90 + 10)}` }); };
  for (const tw of towns) {
    if (tw.road == null) continue; const want = Math.max(1, Math.round(N * 0.7 * tw.w / wsum)), rd = roads[tw.road];
    for (let k = 0, tries = 0; k < want && tries < 60 && list.length < N; tries++) {
      // attach to a sample in the last part of the town's road, then a short spur to the station
      const idx = Math.max(1, rd.pts.length - 1 - Math.floor(r() * Math.min(rd.pts.length - 1, 6))), base = rd.pts[idx];
      const a = r() * Math.PI * 2, rr = 0.006 + r() * 0.045, p = [base[0] + Math.cos(a) * rr / COS(base[1]), base[1] + Math.sin(a) * rr];
      if (!onLand(p[0], p[1]) || near(p) || !dryEnough(sampleSeg(base, p, 0.005))) continue;
      addSt(p, tw.road, idx, tw.name, tw.code); k++;
    }
  }
  for (let tries = 0; list.length < N && tries < 800; tries++) { // along the roads, between towns
    const ri = Math.floor(r() * roads.length), rd = roads[ri], idx = 2 + Math.floor(r() * Math.max(1, rd.pts.length - 4)), base = rd.pts[idx]; if (!base) continue;
    const a = r() * Math.PI * 2, rr = 0.004 + r() * 0.02, p = [base[0] + Math.cos(a) * rr / COS(base[1]), base[1] + Math.sin(a) * rr];
    if (!onLand(p[0], p[1]) || near(p) || dist(p, at) < 0.03 || !dryEnough(sampleSeg(base, p, 0.005))) continue;
    const tw = towns.slice().sort((x, y) => dist(x.p, p) - dist(y.p, p))[0];
    addSt(p, ri, idx, tw.name, tw.code);
  }
  if (list.length < 12) bad.push(`${id}: only ${list.length} stations`);
  STATIONS[id] = { roads: roads.map(rd => [rd.from, rd.at, rd.town, rd.pts.flatMap(q => [r3(q[0]), r3(q[1])])]), stations: list.map(s => [s.lon, s.lat, s.road, s.idx, s.name, s.town]) };
}

// ── routes: the shortest lane between every pair a ship can sail, corners rounded where that stays off land ──
const ADJ = {}; EDGES.forEach(([a, b]) => { const d = dist(NODES[a], NODES[b]); (ADJ[a] = ADJ[a] || []).push([b, d]); (ADJ[b] = ADJ[b] || []).push([a, d]); });
function shortest(a, b) {
  const D = { [a]: 0 }, prev = {}, todo = new Set(Object.keys(NODES));
  while (todo.size) { let u = null; todo.forEach(k => { if (D[k] != null && (u == null || D[k] < D[u])) u = k; }); if (u == null || u === b) break; todo.delete(u); (ADJ[u] || []).forEach(([v, d]) => { if (D[u] + d < (D[v] ?? 1e9)) { D[v] = D[u] + d; prev[v] = u; } }); }
  if (D[b] == null) return null; const out = [b]; while (out[0] !== a) out.unshift(prev[out[0]]); return out;
}
function chaikin(pts) { const out = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } out.push(pts[pts.length - 1]); return out; }
const wet = pts => pts.every((p, i) => i === 0 || sampleSeg(pts[i - 1], p, 0.02).every(q => !onLand(q[0], q[1])));
const PAIRS = new Set();
Object.entries(SUPPLY).forEach(([t, os]) => os.forEach(o => { if (o !== PORTS[t]) PAIRS.add(o + '>' + PORTS[t]); }));
['pJKT', 'pPLJ', 'pPNJ', 'pBLG'].forEach(p => PAIRS.add('pSMB>' + p)); // strategic storage loads ships out to these
['pJKT', 'pSBY', 'pUPG', 'oSIN'].forEach(p => PAIRS.add('pMLB>' + p)); // the superhub's coastal and export loadings
const ROUTES = {};
for (const k of PAIRS) {
  const [a, b] = k.split('>'), nodes = shortest(a, b); if (!nodes) { bad.push('no route ' + k); continue; }
  let pts = nodes.map(n => NODES[n]); for (let i = 0; i < 2; i++) { const s = chaikin(pts); if (wet(s)) pts = s; else break; }
  ROUTES[k] = pts.flatMap(p => [r3(p[0]), r3(p[1])]);
}

if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const sea = { nodes: Object.fromEntries(Object.entries(NODES).map(([k, v]) => [k, v.map(r3)])), ports: PORTS, rivers: RIVERS, origins: ORIGINS, supply: SUPPLY, routes: ROUTES };
const out = `// Fixed geography of the living network map, built by tools/build-world.cjs from geo/indonesia.json. Do not edit by hand.
// SEA: open-water waypoints, routes ("from>to": flat lon/lat pairs, checked off land), each terminal's approach node, river paths, load ports and who supplies whom.
// ROADS: per fuel terminal, roads [parent road or -1, branch sample in the parent, town, flat lon/lat pairs] and stations
// [lon, lat, road, sample on that road, name, town]. Roads and stations are simulated (no surveyed road data is used).
export const SEA = ${JSON.stringify(sea)};
export const ROADS = ${JSON.stringify(STATIONS)};
`;
fs.writeFileSync(path.resolve(__dirname, '..', 'sim', 'world-geo.js'), out);
console.log('sim/world-geo.js', (out.length / 1024).toFixed(1) + ' KB', Object.entries(STATIONS).map(([k, v]) => `${k} ${v.stations.length} stations, ${v.roads.length} roads`).join(' · '));
