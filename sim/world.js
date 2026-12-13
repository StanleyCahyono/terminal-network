// The living network map: ships on the sea lanes, road tankers and fuel stations, day and night, and the weather.
// Part of the simulation (deterministic per 12-hour run, like the rest of the model). Fictional demonstration data, not
// live telemetry: vessel positions, station stock, truck trips and weather are all simulated. Not re-exported by data.js;
// pages and modules import it directly as sim/world.js?v=42 so it shares the run's state.
// Geography (sea lanes, roads, stations) is fixed and built by tools/build-world.cjs into sim/world-geo.js.
import { BASE, NOW, REF, RUN_H, clockMin, hashStr, rng, tm } from './clock.js?v=42';
import { TERMINALS, prod, term } from './catalog.js?v=42';
import { TRANSFERS, stock } from './state.js?v=42';
import { HUB } from './engine.js?v=42';
import { OPENING, UNLOAD, CONNECT, DISCONNECT, stationGrades, demandBetween, emptyAt, dispatchOrders, orderStage, dispatchPerformance } from './dispatch.js?v=42';
import { EXCEPTIONS } from './records.js?v=42';
import { SEA, ROADS } from './world-geo.js?v=42';

const RUN0 = REF, RUN1 = REF + RUN_H * 60;                 // this run, in scenario minutes
const seeded = key => rng(hashStr(BASE + '|world|' + key)); // per run: BASE moves with every run
const fixed = key => rng(hashStr('world|' + key));          // the same in every run (geography, station sizes)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R2D = 180 / Math.PI, D2R = Math.PI / 180;
const COS = lat => Math.cos(lat * D2R);
const nm = (a, b) => Math.hypot((a[0] - b[0]) * COS((a[1] + b[1]) / 2), a[1] - b[1]) * 60;   // nautical miles
const km = (a, b) => nm(a, b) * 1.852;
const bearing = (a, b) => (Math.atan2((b[0] - a[0]) * COS((a[1] + b[1]) / 2), b[1] - a[1]) * R2D + 360) % 360; // 0 = north, clockwise
import { closureAt } from './weather.js?v=42';
export * from './weather.js?v=42';
export const simMin = () => Date.now() / 60000 - BASE; // the scenario minute right now, continuous (for smooth motion between ticks)

// ── paths: polylines with cumulative distance, walked by distance ─────────
const unflat = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
function mkPath(pts, unit = nm) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + unit(pts[i - 1], pts[i])); return { pts, cum, len: cum[cum.length - 1] }; }
export function along(P, d) {
  d = clamp(d, 0, P.len); let lo = 0, hi = P.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= d) lo = m; else hi = m; }
  const a = P.pts[lo], b = P.pts[hi] || a, seg = (P.cum[hi] - P.cum[lo]) || 1, k = (d - P.cum[lo]) / seg;
  return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], hdg: bearing(a, b) };
}
function slice(P, d0, d1, step) { const out = []; d0 = clamp(d0, 0, P.len); d1 = clamp(d1, 0, P.len); const n = Math.max(1, Math.ceil(Math.abs(d1 - d0) / step)); for (let i = 0; i <= n; i++) out.push(along(P, d0 + (d1 - d0) * i / n).p); return out; }
const reversed = P => mkPath(P.pts.slice().reverse(), nm);

// ── sea lanes ────────────────────────────────────────────────────────────
const ROUTE = {};
function seaPath(from, to) { // node names; a terminal id stands for its approach (and the river up to its berth)
  const key = from + '>' + to; if (ROUTE[key]) return ROUTE[key];
  const node = x => SEA.ports[x] || x, a = node(from), b = node(to);
  let f = SEA.routes[a + '>' + b], pts = f ? unflat(f) : SEA.routes[b + '>' + a] ? unflat(SEA.routes[b + '>' + a]).reverse() : null;
  if (!pts) return null;
  if (SEA.rivers[to]) pts = pts.concat(SEA.rivers[to].slice(1));
  if (SEA.rivers[from]) pts = SEA.rivers[from].slice().reverse().concat(pts.slice(1));
  return (ROUTE[key] = mkPath(pts, nm));
}
export const portName = n => SEA.origins[n] || (term(n) ? term(n).short || term(n).name : n);
export const approach = id => SEA.nodes[SEA.ports[id]] || null; // where a terminal's lanes end, just offshore

// ── day and night: the sun's position from the run's real clock (NOAA approximation, good to a fraction of a degree) ──
export function sunAt(t = NOW) {
  const d = new Date((BASE + t) * 60000), y0 = Date.UTC(d.getUTCFullYear(), 0, 1), doy = Math.floor((d - y0) / 864e5), hrs = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const g = 2 * Math.PI / 365 * (doy + (hrs - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  let lon = -15 * (hrs - 12 + eot / 60); lon = ((lon + 540) % 360) - 180;
  return { lon, lat: decl * R2D };
}
export function sunElev(lon, lat, t = NOW, S = sunAt(t)) {
  const c = Math.sin(lat * D2R) * Math.sin(S.lat * D2R) + Math.cos(lat * D2R) * Math.cos(S.lat * D2R) * Math.cos((lon - S.lon) * D2R);
  return Math.asin(clamp(c, -1, 1)) * R2D;
}
// day, dawn, dusk or night at a terminal (civil twilight: the sun up to 6° below the horizon)
export function daylight(id, t = NOW) {
  const T = term(id); if (!T) return null; const e = sunElev(T.lon, T.lat, t), pm = clockMin(t, T.tz) >= 720;
  return { elev: e, night: e < -6, dark: e < -2, phase: e >= 0 ? 'Day' : e >= -6 ? (pm ? 'Dusk' : 'Dawn') : 'Night' };
}

// The weather functions are kept in weather.js and re-exported above.

// ── ships ────────────────────────────────────────────────────────────────
const NAMES = ['MT Arimbi Samudra', 'MT Bayu Nirmala', 'MT Candra Kirana', 'MT Danu Segara', 'MT Elok Bahari', 'MT Giri Samudra', 'MT Hasta Bahari', 'MT Indah Lestari', 'MT Jagat Bahari', 'MT Kumala Samudra', 'MT Lintang Timur', 'MT Mahesa Bahari', 'MT Nawala Samudra', 'MT Padma Lestari', 'MT Ratna Segara', 'MT Sekar Bahari', 'MT Tirta Kencana', 'MT Wijaya Samudra'];
const shipSpeed = name => +(10.5 + fixed('spd|' + name)() * 3).toFixed(1);
const pickOrigin = (id, key) => { const list = SEA.supply[id] || ['oSIN']; const r = fixed('org|' + key)(); return list[Math.min(list.length - 1, Math.floor(Math.pow(r, 1.6) * list.length))]; };
const SMB_TO = ['PLM', 'PLJ', 'PNJ', 'BLG'], MLB_TO = { FBC: ['PLM', 'SBY', 'UPG'], SPOB: ['PLM'], BXP: ['oSIN'], BXB: ['PLM', 'SBY'] };
function voyageAt(v, t) { // position, heading and trail of a ship on its path at time t; null before it sails or after it arrives
  const P = v.path; if (!P) return null;
  const d = v.dir > 0 ? P.len - (v.eta - t) / 60 * v.speed : (t - v.dep) / 60 * v.speed;
  if (d < 0 || d > P.len) return null;
  const a = along(P, d), trail = slice(P, Math.max(0, d - v.speed * 3), d, 6);
  return { pos: a.p, hdg: a.hdg, trail, progress: d / P.len, left: P.len - d };
}
// every ship tied to the network within the next two days, and those just gone: at sea inbound (ETA within 48 h),
// at anchor, alongside, sailing away after discharge or loading, and the next calls not yet nominated as transfers
let VCACHE = null;
export function voyages(t = NOW) {
  const key = Math.floor(NOW) + '|' + TRANSFERS.length + '|' + BASE;
  let list = VCACHE && VCACHE.key === key ? VCACHE.list : null;
  if (!list) {
    list = []; const seen = new Set();
    const add = v => { const k = v.term + '|' + v.vessel; if (seen.has(k)) return; seen.add(k); v.speed = v.speed || shipSpeed(v.vessel); list.push(v); };
    const live = TRANSFERS.filter(x => x.vessel && (x.marine || x.type === 'Ship loading') && term(x.term));
    // alongside first (one entry per ship), then waiting and due, then gone
    live.filter(x => x.state === 'In progress' || x.state === 'Paused').forEach(x => { const o = pickOrigin(x.term, x.vessel); add({ id: 'V-' + x.id, tr: x.id, vessel: x.vessel, voyage: x.voyage, term: x.term, berth: x.berth, code: x.code, qty: x.planned, kind: 'alongside', state: x.state, loading: x.type === 'Ship loading', from: x.type === 'Ship loading' ? x.term : o, to: x.term, eta: x.arrive ?? x.start, dir: 0 }); });
    live.filter(x => (x.state === 'Scheduled' || x.state === 'Delayed') && (x.arrive ?? x.start) <= NOW + 2880).sort((a, b) => (a.arrive ?? a.start) - (b.arrive ?? b.start)).forEach(x => {
      const o = pickOrigin(x.term, x.vessel), eta = x.arrive ?? x.start, at = eta <= NOW;
      add({ id: 'V-' + x.id, tr: x.id, vessel: x.vessel, voyage: x.voyage, term: x.term, berth: x.berth, code: x.code, qty: x.planned, kind: at ? 'anchor' : 'inbound', state: x.state, from: o, to: x.term, eta, berthAt: x.start, path: at ? null : seaPath(o, x.term), dir: 1 }); });
    live.filter(x => x.state === 'Completed' && x.end != null && x.end > NOW - 2880).sort((a, b) => b.end - a.end).forEach(x => {
      const dest = x.type === 'Ship loading' ? (x.term === 'MLB' ? (MLB_TO.FBC[Math.floor(fixed('mlb|' + x.vessel)() * 3)]) : SMB_TO[Math.floor(fixed('smb|' + x.vessel)() * SMB_TO.length)]) : pickOrigin(x.term, x.vessel);
      add({ id: 'V-' + x.id, tr: x.id, vessel: x.vessel, voyage: x.voyage, term: x.term, berth: x.berth, code: x.code, qty: x.planned, kind: 'departing', state: 'Completed', loading: x.type === 'Ship loading', from: x.term, to: dest, dep: x.end + 60, path: seaPath(x.term, dest), dir: -1 }); });
    // the superhub's own vessel list: ships expected within two days, and ships that sailed
    const S = HUB && HUB.state;
    (S && S.vessels || []).forEach(v => { const inb = ['IMP', 'CST', 'ADD'].includes(v.cls), code = v.parcels && v.parcels[0] ? v.parcels[0].code : null;
      if (v.state === 'Expected' && v.eta > NOW && v.eta <= NOW + 1800 && inb && list.filter(x => x.hub && x.kind === 'inbound').length < 5) { const o = v.cls === 'CST' ? (fixed('cst|' + v.name)() < 0.5 ? 'oCLP' : 'oDUM') : 'oSIN'; add({ id: 'H-' + v.id, tr: null, hub: v.id, vessel: v.name, voyage: v.voyage, term: 'MLB', berth: null, code, qty: null, kind: 'inbound', state: 'Expected', label: v.label, from: o, to: 'MLB', eta: v.eta, path: seaPath(o, 'MLB'), dir: 1 }); }
      if (v.state === 'Departed' && v.atd != null && v.atd > NOW - 2880 && MLB_TO[v.cls]) { const ds = MLB_TO[v.cls], dest = ds[Math.floor(fixed('mlbo|' + v.name)() * ds.length)]; add({ id: 'H-' + v.id, tr: null, hub: v.id, vessel: v.name, voyage: v.voyage, term: 'MLB', berth: null, code, qty: null, kind: 'departing', state: 'Departed', label: v.label, from: 'MLB', to: dest, dep: v.atd + 30, path: seaPath('MLB', dest), dir: -1 }); } });
    // next calls: due after this run ends, so they are always at sea or loading while the run lasts
    const used = new Set(list.map(v => v.vessel));
    TERMINALS.filter(T => T.marine && T.marine.length && !T.superhub).forEach(T => {
      const n = T.marine.length > 1 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const r = seeded('call|' + T.id + '|' + k), pool = NAMES.filter(x => !used.has(x)), vessel = pool[Math.floor(r() * pool.length)] || NAMES[k]; used.add(vessel);
        const eta = Math.round((RUN1 + 60 + r() * 35 * 60) / 5) * 5, o = pickOrigin(T.id, vessel + BASE), codes = [...new Set(T.tanks.filter(z => z.kind === 'product').map(z => z.code))], code = codes[Math.floor(r() * codes.length)] || null;
        add({ id: `P-${T.id}-${k + 1}`, tr: null, vessel, voyage: 'V.' + (1000 + Math.floor(r() * 8999)), term: T.id, berth: T.marine[k % T.marine.length], code, qty: Math.round((4000 + r() * 16000) / 100) * 100, kind: 'planned', state: 'Next call', from: o, to: T.id, eta, path: seaPath(o, T.id), dir: 1 });
      }
    });
    VCACHE = { key, list };
  }
  return list.map(v => {
    const T = term(v.term), at = v.path ? voyageAt(v, t) : null, base = { ...v, tName: T ? T.short || T.name : v.term, tz: T ? T.tz : 'WIB', fromName: portName(v.from), toName: portName(v.to), product: v.code ? prod(v.code).label : null, color: v.code ? prod(v.code).color : null };
    if (v.kind === 'alongside' || v.kind === 'anchor') { const p = approach(v.term); return { ...base, atSea: false, pos: p, hdg: 0, speedNow: 0, progress: 1, trail: [] }; }
    if (!at && v.dir < 0) return null; // sailed away and arrived elsewhere
    if (!at) return { ...base, atSea: false, sailsAt: v.dir > 0 && v.path ? v.eta - v.path.len / v.speed * 60 : null, pos: null, progress: v.dir > 0 ? 0 : 1, trail: [] };
    const etaHere = v.dir > 0 ? v.eta : v.dep + v.path.len / v.speed * 60, shut = v.dir > 0 && T && T.marine ? closureAt(v.term, v.eta) : null;
    return { ...base, atSea: true, pos: at.pos, hdg: at.hdg, speedNow: v.speed, progress: at.progress, left: at.left, trail: at.trail, etaAt: etaHere, closure: shut,
      closureText: shut ? `Berths at ${base.tName} closed for weather until ${tm(shut.to, base.tz)}. Expect to wait at anchor.` : null };
  }).filter(Boolean);
}
export const voyage = (id, t = NOW) => voyages(t).find(v => v.id === id) || null;
export const voyageFor = (trId, t = NOW) => voyages(t).find(v => v.tr === trId) || null;

// ── fuel stations and road tankers ───────────────────────────────────────
// SPBU receipts reference real orders in this simulated run. Unsigned proposals never add stock.
export const STATION_TERMS = Object.keys(ROADS).filter(id => term(id) && term(id).truck > 0);
const GEO = {};
function geoOf(id) {
  if (GEO[id]) return GEO[id]; const G = ROADS[id], T = term(id); if (!G || !T) return null;
  const roads = G.roads.map(([from, at, town, f]) => ({ from, at, town, pts: unflat(f) }));
  const memo = {}; const chain = (ri, idx) => { const k = ri + ':' + idx; if (memo[k]) return memo[k]; const rd = roads[ri]; const head = rd.from < 0 ? [[T.lon, T.lat]] : chain(rd.from, rd.at); return (memo[k] = head.concat(rd.pts.slice(1, idx + 1))); };
  const stations = G.stations.map(([lon, lat, ri, idx, name, town], i) => {
    const grades = stationGrades(T).filter(x => x.i === i), cap = grades.reduce((n, g) => n + g.cap, 0);
    const sales = grades.reduce((n, g) => n + g.sales, 0), size = T.truck <= 4 ? 16 : 24;
    const path = mkPath(chain(ri, idx).concat([[lon, lat]]), km);
    return { id: `${id}-${String(i + 1).padStart(2, '0')}`, term: id, i, name, town, lon, lat, cap, sales, size, grades, path, km: path.len * 1.12 };
  });
  const towns = roads.map((rd, ri) => ({ town: rd.town, path: mkPath(chain(ri, rd.pts.length - 1), km) }));
  return (GEO[id] = { id, T, roads, stations, towns, kmh: id === 'PLM' || id === 'VPK' ? [26, 36] : id === 'SBY' ? [30, 40] : [36, 48] });
}
export function roadsOf(id) { const g = geoOf(id); return g ? g.roads.map(rd => (rd.from < 0 ? [[g.T.lon, g.T.lat]] : [g.roads[rd.from].pts[rd.at]]).concat(rd.pts.slice(1))) : []; }
export const stationsOf = id => { const g = geoOf(id); return g ? g.stations : []; };
export const stationById = sid => { const id = String(sid).split('-')[0]; return stationsOf(id).find(s => s.id === sid) || null; };
// Route each metered order on the same road and with the same grade and plate throughout.
const routes = new WeakMap();
const driveMin = (km, g) => Math.ceil(km * 120 / (g.kmh[0] + g.kmh[1]));
function routeOrders(g) {
  const orders = dispatchOrders(g.T);
  if (routes.has(orders)) return routes.get(orders);
  const trips = orders.map(o => {
    const s = o.st ? g.stations[o.i] : null, path = s?.path || g.towns[o.townIdx]?.path;
    if (!path) return null;
    const rr = seeded('drive|' + o.order), expected = driveMin(path.len * 1.12, g);
    const drive = Math.max(1, Math.ceil(expected * (0.85 + rr() * 0.30) + (rr() < 0.06 ? 60 + 90 * rr() : 0)));
    const arr = o.dep + drive, acceptAt = arr + UNLOAD;
    const due = o.slot + o.cycle + 5 + expected + UNLOAD + 30;
    return { ...o, drive, arr, acceptAt, back: acceptAt + drive, due, late: acceptAt > due };
  }).filter(Boolean);
  // Earlier deliveries clear the unloading slot before a second receipt starts.
  const free = new Map();
  for(const o of trips.filter(x=>x.st&&Number.isFinite(x.arr)).sort((a,b)=>a.arr-b.arr||a.order.localeCompare(b.order))){
    o.reachedAt=o.arr;
    o.arr=Math.max(o.arr,free.get(o.st)??-Infinity);
    o.acceptAt=o.arr+UNLOAD;
    o.back=o.acceptAt+o.drive;
    o.late=o.acceptAt>o.due;
    free.set(o.st,o.acceptAt);
  }
  routes.set(orders, trips);
  return trips;
}

// Simulated meter receipts remain provisional until confirmed through the operator journal.
// The journal replays accepted quantities on each device, once per order and run.
const signedReceipts = new Map();
export function acceptDelivery(payload, action) {
  const { id, accepted } = payload, actor = action.who?.trim(), note = (payload.note || '').trim();
  if (!actor || actor === 'Unknown' || !Number.isFinite(action.at) || !Number.isFinite(accepted) ||
      accepted < 0 || !id || action.term !== payload.term) throw Error('Invalid delivery receipt');
  const prior = signedReceipts.get(id);
  if (prior && prior.id === action.id) return;
  if (prior) throw Error('Delivery already signed');
  const row = stationState(action.term, action.at)?.appointments.find(o => o.order === id);
  if (!row?.confirmed || row.acceptAt > action.at || accepted > row.acceptedKL + 1e-6 ||
      (accepted < row.kl - 1e-6 && !note)) throw Error('Check the unload, quantity and shortage reason');
  // Keep an immutable copy of the commercial facts in the archived journal payload.
  Object.assign(payload, { station: row.st, ticket: row.ticket, grade: row.code, loaded: row.kl, batch: row.batch,
    transfer: row.transfer, plate: row.plate, unloadedAt: row.acceptAt, shortKL: row.kl - accepted, note });
  signedReceipts.set(id, { id: action.id, at: action.at, who: actor, accepted, note });
}

// Stock moves only at accepted quantity. Excess on a truck stays a recorded return.
// Replaying a historical delivery also reconstructs the shortage accumulated before it arrived.
export function gradeBalance(g, receipts, now) {
  let balance = g.opening, lastAt = OPENING, lostKL = 0, dryMin = 0, acceptedKL = 0, shortKL = 0;
  const advance = to => {
    const need = demandBetween(g, lastAt, to);
    if (need > balance) {
      dryMin += Math.max(0, to - emptyAt(g, balance, lastAt));
      lostKL += need - balance;
    }
    balance = Math.max(0, balance - need);
    lastAt = to;
  };
  for (const a of receipts) {
    if (!a.confirmed || a.acceptAt > now || a.code !== g.code || a.st !== g.id) continue;
    advance(a.acceptAt);
    const sign = signedReceipts.get(a.order), signed = sign && sign.at <= now;
    a.acceptedKL = Math.min(signed ? sign.accepted : a.kl, Math.max(0, g.cap - balance));
    a.shortKL = a.kl - a.acceptedKL;
    a.stage = a.shortKL > 1e-6 ? 'Short delivery' : signed ? 'Accepted' : 'POD pending';
    a.proof = signed ? 'POD-' + a.order.slice(3) : null;
    a.signedBy = signed ? sign.who : null;
    a.signedAt = signed ? sign.at : null;
    a.note = signed ? sign.note : null;
    balance += a.acceptedKL; acceptedKL += a.acceptedKL; shortKL += a.shortKL;
  }
  advance(now);
  return { stock: balance, lostKL, dryMin, acceptedKL, shortKL, runoutAt: emptyAt(g, balance, now) };
}
const stageLabels = { booked: 'Booked', gate: 'Gate', wbIn: 'Weigh in', queue: 'Queued', bay: 'At bay', wbOut: 'Weigh out', exit: 'Exit', departed: 'On road' };
const total = (rows, f) => rows.reduce((a, x) => a + f(x), 0);
const minutes = (t, unit = 5) => Math.ceil(t / unit) * unit;
const compareRisk = (a, b) => Number(b.status === 'dry') - Number(a.status === 'dry') ||
  Number(b.atRisk) - Number(a.atRisk) || a.slackMin - b.slackMin || a.runoutAt - b.runoutAt || a.id.localeCompare(b.id);
export const stationStatus = days => days <= 0 ? 'dry' : days < 0.7 ? 'low' : 'ok';

// The proposal board uses local released stock after existing dispatch commitments. Future
// reservations are local to this projection. A proposal is never a truck or an inventory event.
function propose(g, rows, now, orders) {
  const bays = Array.from({ length: g.T.truck }, (_, j) => ({ bay: j + 1, free: minutes(now + 20) }));
  for (const o of orders) {
    const lane = bays[o.bay - 1];
    if (lane) lane.free = Math.max(lane.free, minutes(o.bayOut));
  }
  for (const e of EXCEPTIONS) {
    if (e.term !== g.id || e.status === 'Resolved') continue;
    const lane = bays.find(b => e.asset === 'Gantry bay ' + b.bay);
    if (lane) lane.free = Infinity;
  }
  const available = new Map();
  for (const k of g.T.tanks) {
    if (k.q !== 'Released' || k.kind !== 'product' || !['Dispatching', 'Idle'].includes(k.status)) continue;
    const reserved = total(TRANSFERS.filter(x => x.term === g.id && x.active && x.src === k.id), x => Math.max(0, x.planned - (x.qty ?? x.recv ?? 0)));
    available.set(k.code, (available.get(k.code) || 0) + Math.max(0, stock(k).avail - reserved));
  }
  const plans = [];
  for (const s of rows.filter(x => !x.next).sort((a, b) => a.runoutAt - b.runoutAt)) {
    const site = g.stations[s.i], drive = driveMin(site.km, g);
    const kl = s.code === 'B40' ? 32 : site.size, rate = Math.max(20, Math.round(60 * (g.T.truckRate ?? 1)));
    const cycle = CONNECT + kl / rate * 60 + DISCONNECT;
    const lane = bays.slice().sort((a, b) => a.free - b.free || a.bay - b.bay)[0];
    const supply = (available.get(s.code) || 0) >= kl, hasBay = Number.isFinite(lane?.free);
    const desired = Math.min(now + 65 * 60, s.runoutAt - 6 * 60 - drive - cycle - UNLOAD);
    const roomAt = emptyAt(s, Math.max(0, s.stock + kl - s.cap), now);
    const slot = minutes(Math.max(hasBay ? lane.free : now + 20, desired, roomAt - cycle - 5 - drive - UNLOAD));
    const dep = slot + cycle + 5, arr = dep + drive, acceptAt = arr + UNLOAD;
    const feasible = hasBay && supply && acceptAt <= now + 72 * 60;
    if (feasible) {
      lane.free = minutes(slot + cycle);
      available.set(s.code, available.get(s.code) - kl);
    }
    const issue = !supply ? 'No released stock' : !hasBay ? 'Bay unavailable' : !feasible ? 'Outside 72 h' : null;
    const proposal = { confirmed: false, order: 'REQ-' + s.id + '-' + s.code, st: s.id, dest: s.name, term: g.id, code: s.code,
      stage: 'Proposed', plate: null, batch: null, transfer: null, ticket: null, bay: feasible ? lane.bay : null,
      kl, slot, dep, arr, acceptAt, onRoad: false, late: acceptAt > s.runoutAt, issue, feasible,
      acceptedKL: 0, shortKL: 0, due: s.runoutAt };
    plans.push(proposal);
    s.next = proposal;
  }
  return plans;
}

// Later receipts cannot retroactively meet sales missed during an earlier stockout.
function unmetSales(row, trips, from, to) {
  let balance = row.stock, at = from, lost = 0;
  const sell = until => {
    const wanted = demandBetween(row, at, until);
    lost += Math.max(0, wanted - balance);
    balance = Math.max(0, balance - wanted);
    at = until;
  };
  for (const o of trips) {
    if (o.st !== row.id || o.code !== row.code || !o.confirmed || o.acceptAt <= from || o.acceptAt > to) continue;
    sell(o.acceptAt);
    balance = Math.min(row.cap, balance + o.kl);
  }
  sell(to);
  return lost;
}

export function stationState(id, t = NOW) {
  const g = geoOf(id); if (!g) return null;
  const d0 = t - clockMin(t, g.T.tz), d1 = d0 + 1440;
  const trips = routeOrders(g).filter(o => o.st).map(o => ({
    ...o, onRoad: o.dep <= t && t < o.reachedAt, unloading: o.arr <= t && t < o.acceptAt,
    stage: o.arr <= t ? 'Unloading' : o.reachedAt <= t ? 'Awaiting unloading' : !Number.isFinite(o.dep) ? 'Held' : stageLabels[orderStage(o, t)],
    acceptedKL: 0, shortKL: 0, proof: null
  })).sort((a, b) => a.acceptAt - b.acceptAt);
  const rows = stationGrades(g.T).map(grade => {
    const mine = trips.filter(o => o.st === grade.id && o.code === grade.code);
    const b = gradeBalance(grade, mine, t), days = b.stock / grade.sales;
    const next = mine.find(o => o.acceptAt > t) || null, last = mine.filter(o => o.acceptAt <= t).at(-1) || null;
    return { ...grade, ...b, days, fill: b.stock / grade.cap, status: stationStatus(days), next, last,
      km: Math.round(g.stations[grade.i].km), tName: g.T.short || g.T.name };
  });
  const proposals = propose(g, rows, t, dispatchOrders(g.T));
  for (const row of rows) {
    const n = row.next;
    const held = !Number.isFinite(n.acceptAt);
    row.slackMin = held ? -4320 : Math.floor(row.runoutAt - n.acceptAt);
    row.atRisk = row.stock <= 0 || held || row.slackMin < 0 || (!n.confirmed && (row.runoutAt <= t + 720 || !!n.issue && row.runoutAt <= t + 1440));
    row.action = held ? 'Rebook held load' : n.issue ? n.issue + ' · review alternate supply' :
      row.slackMin < 0 ? 'Expedite or reallocate' : !n.confirmed ? 'Confirm proposed slot' :
      n.unloading ? 'Verify receipt' : n.onRoad ? 'Monitor arrival' : 'Track loading';
    row.unmet72KL = unmetSales(row, trips, t, t + 4320);
  }
  const stations = g.stations.map(s => {
    const grades = rows.filter(x => x.id === s.id).sort(compareRisk), first = grades[0];
    const mine = trips.filter(o => o.st === s.id), prev = mine.filter(o => o.acceptAt <= t).at(-1);
    const raw = total(grades, x => x.stock);
    // In the map's legacy 'last' summary, arr is when the product reached inventory.
    const last = prev ? { ...prev, gateAt: prev.arr, arr: prev.acceptAt, kl: prev.acceptedKL } : null;
    const next = mine.find(o => o.acceptAt > t && Number.isFinite(o.acceptAt)) || null;
    return { id: s.id, term: id, name: s.name, town: s.town, lon: s.lon, lat: s.lat, cap: s.cap, sales: s.sales,
      km: Math.round(s.km), stock: Math.round(raw * 10) / 10, fill: raw / s.cap, days: raw / s.sales,
      status: first.status === 'dry' ? 'dry' : grades.some(x => x.status === 'low' || x.atRisk) ? 'low' : 'ok',
      next, last, enroute: !!next?.onRoad, priorityGrade: first, grades, atRisk: grades.some(x => x.atRisk) };
  });
  const priority = stations.map(s => s.priorityGrade).sort(compareRisk);
  const today = trips.filter(o => o.acceptAt >= d0 && o.acceptAt < d1), accepted = today.filter(o => o.acceptAt <= t);
  const due = trips.filter(o => o.due >= d0 && o.due <= t), onTime = due.filter(o => o.acceptAt <= o.due && o.shortKL < 1e-6);
  const perf = dispatchPerformance(g.T, t);
  return { term: id, tName: g.T.short || g.T.name, tz: g.T.tz, n: stations.length, stations, priority,
    appointments: [...trips, ...proposals].sort((a, b) => a.slot - b.slot), proposals: proposals.length,
    low: stations.filter(s => s.status !== 'ok').length, dry: stations.filter(s => s.status === 'dry').length,
    atRisk: stations.filter(s => s.atRisk).length, planned: today.length, delivered: accepted.filter(o => o.acceptedKL > 0).length,
    due: due.length, onTime: onTime.length, otif: due.length ? onTime.length / due.length : null,
    acceptedKL: total(accepted, x => x.acceptedKL), shortKL: total(accepted, x => x.shortKL),
    lostKL: total(rows, x => x.lostKL), dryMin: total(rows, x => x.dryMin), unmet72KL: total(rows, x => x.unmet72KL),
    onRoad: trips.filter(o => o.dep <= t && o.back > t).length, unloading: trips.filter(o => o.unloading).length,
    turnaround: perf.tat, p90: perf.p90, bayUtil: perf.util, sample: perf.sample,
    avgDays: total(stations, s => Math.min(s.days, 5)) / Math.max(1, stations.length) };
}
export function stationNetwork(t = NOW) {
  const terms = STATION_TERMS.map(id => stationState(id, t)).filter(Boolean);
  const lowest = terms.flatMap(x => x.stations.map(s => ({ ...s, tName: x.tName, tz: x.tz }))).sort((a, b) => a.days - b.days);
  const priority = terms.flatMap(x => x.priority).sort(compareRisk);
  const net = { terms, lowest, priority };
  for (const key of ['n', 'low', 'atRisk', 'dry', 'planned', 'delivered', 'onRoad', 'unloading', 'shortKL', 'acceptedKL', 'lostKL', 'dryMin', 'due', 'onTime', 'proposals', 'unmet72KL'])
    net[key] = total(terms, x => x[key]);
  net.otif = net.due ? net.onTime / net.due : null;
  return net;
}

// Commercial and station deliveries share gate-out events. A truck remains loaded during
// unloading. A short delivery returns with the unaccepted balance.
export function trucks(id, t = NOW, cap = 180) {
  const g = geoOf(id);
  if (!g || cap <= 0) return [];
  const out = [];
  let returns;
  for (const o of routeOrders(g)) {
    if (o.dep > t || o.back <= t) continue;
    const s = o.st ? g.stations[o.i] : null, path = s?.path || g.towns[o.townIdx]?.path;
    if (!path) continue;
    const returning = t >= o.acceptAt;
    if (o.st && returning && !returns) {
      const byTicket = new Map();
      const all = routeOrders(g).filter(x => x.st && x.acceptAt <= t).map(x => ({ ...x })).sort((a, b) => a.acceptAt - b.acceptAt);
      for (const grade of stationGrades(g.T)) gradeBalance(grade, all, t);
      for (const x of all) byTicket.set(x.ticket, x.shortKL);
      returns = byTicket;
    }
    const a = along(path, path.len * (returning ? (o.back - t) / o.drive : Math.min(1, (t - o.dep) / o.drive)));
    const kl = returning ? returns?.get(o.ticket) || 0 : o.kl;
    out.push({ lon: a.p[0], lat: a.p[1], hdg: returning ? (a.hdg + 180) % 360 : a.hdg, loaded: kl > 1e-6, kl,
      code: o.code, to: o.dest, station: o.st, plate: o.plate, livery:o.livery, capacityKL:o.kl, order: o.order, transfer: o.transfer, ticket: o.ticket,
      stage: returning ? 'Returning' : t >= o.arr ? 'Unloading' : 'On road' });
    if (out.length >= cap) break;
  }
  return out;
}
