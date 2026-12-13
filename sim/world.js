// The living network map: ships on the sea lanes, road tankers and fuel stations, day and night, and the weather.
// Part of the simulation (deterministic per 12-hour run, like the rest of the model). Fictional demonstration data, not
// live telemetry: vessel positions, station stock, truck trips and weather are all simulated. Not re-exported by data.js;
// pages and modules import it directly as sim/world.js?v=2 so it shares the run's state.
// Geography (sea lanes, roads, stations) is fixed and built by tools/build-world.cjs into sim/world-geo.js.
import { BASE, NOW, REF, RUN_H, DIURNAL, clockMin, hashStr, rng, tm } from './clock.js?v=2';
import { TERMINALS, prod, term } from './catalog.js?v=2';
import { TRANSFERS } from './state.js?v=2';
import { HUB } from './engine.js?v=2';
import { gantryBoard, gantryHourly, plate } from './bays.js?v=2';
import { SEA, ROADS } from './world-geo.js?v=2';

const RUN0 = REF, RUN1 = REF + RUN_H * 60;                 // this run, in scenario minutes
const seeded = key => rng(hashStr(BASE + '|world|' + key)); // per run: BASE moves with every run
const fixed = key => rng(hashStr('world|' + key));          // the same in every run (geography, station sizes)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R2D = 180 / Math.PI, D2R = Math.PI / 180;
const COS = lat => Math.cos(lat * D2R);
const nm = (a, b) => Math.hypot((a[0] - b[0]) * COS((a[1] + b[1]) / 2), a[1] - b[1]) * 60;   // nautical miles
const km = (a, b) => nm(a, b) * 1.852;
const bearing = (a, b) => (Math.atan2((b[0] - a[0]) * COS((a[1] + b[1]) / 2), b[1] - a[1]) * R2D + 360) % 360; // 0 = north, clockwise
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = deg => COMPASS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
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

// ── weather: a monsoon wind field, drifting rain cells and one storm system per run ──
// December–February is the west monsoon: westerlies over Java and the Banda Sea, north-easterlies north of the equator.
// Each run seeds its own cells and a storm that crosses one marine terminal during the run, so berth closures happen.
// Wave height follows the wind (scaled by how exposed each berth is). Berths close above the limits below.
export const WX_LIMITS = { wind: 30, wave: 2.0 }; // knots sustained, metres significant wave height
const EXPOSURE = { PLM: 0.5, VPK: 0.5, BLG: 0.85, SBY: 0.45, UPG: 0.75, BIK: 0.85, SMB: 0.6, PLJ: 0.1, PNJ: 0.6, MLB: 0.8 };
const KN_DEG_H = 1.852 / 111; // knots to degrees of latitude an hour
let WX = null;
function wxModel() {
  if (WX && WX.base === BASE) return WX;
  const r = seeded('wx'), s0 = 0.85 + r() * 0.35, ph = Array.from({ length: 6 }, () => r() * Math.PI * 2), cells = [];
  for (let i = 0; i < 22; i++) {
    const lon = 95 + r() * 44, lat = -11 + r() * 16, born = RUN0 - 720 + r() * (RUN_H * 60 + 2880), life = 240 + r() * 420;
    const w = baseWind(lon, lat, born, s0, ph), sp = 0.6 * Math.hypot(w.u, w.v);
    cells.push({ lon, lat, born, life, r: 0.35 + r() * 0.8, rain: 4 + r() * 20, vx: w.u / (Math.hypot(w.u, w.v) || 1) * sp * KN_DEG_H / COS(lat), vy: w.v / (Math.hypot(w.u, w.v) || 1) * sp * KN_DEG_H });
  }
  // the storm: aimed to pass over one marine terminal during the run, moving east-south-east at about 14 knots
  const marine = TERMINALS.filter(t => t.marine && t.marine.length && !t.superhub), tgt = marine[Math.floor(r() * marine.length)];
  const tp = RUN0 + 90 + r() * (RUN_H * 60 - 180), dir = 100 + r() * 25, spd = 12 + r() * 5;
  const storm = { term: tgt.id, lon: tgt.lon, lat: tgt.lat, tp, r: 1.15 + r() * 0.3, boost: 19 + r() * 6, rain: 35 + r() * 25, vx: Math.sin(dir * D2R) * spd * KN_DEG_H / COS(tgt.lat), vy: Math.cos(dir * D2R) * spd * KN_DEG_H, from: (dir + 180 + 50) % 360, half: 420 + r() * 180,
    sub: Array.from({ length: 4 }, (_, k) => ({ dx: (k - 1.5) * 0.55 * Math.cos(dir * D2R) / COS(tgt.lat), dy: -(k - 1.5) * 0.55 * Math.sin(dir * D2R), r: 0.45 + r() * 0.35, k: 0.7 + r() * 0.3 })) };
  return (WX = { base: BASE, s0, ph, cells, storm, closures: {} });
}
// base monsoon wind at a place and time, as a vector toward which the air moves (u east, v north, knots)
function baseWind(lon, lat, t, s0, ph) {
  const k = clamp((lat + 1) / 2.5, 0, 1); // 0 south of 1°S (westerly), 1 north of 1.5°N (north-easterly)
  const fromDeg = 285 * (1 - k) + 45 * k + 25 * Math.sin(lon * 0.4 - t / 500 + ph[0]), sp = (11 + 2 * k) * s0 * (1 + 0.28 * Math.sin(lon * 0.6 + t / 300 + ph[1]) * Math.cos(lat * 0.8 + t / 420 + ph[2])) + 2.2 * Math.sin((t + lon * 4) / 229 + ph[3]);
  const to = (fromDeg + 180) * D2R; return { u: Math.sin(to) * Math.max(3, sp), v: Math.cos(to) * Math.max(3, sp) };
}
const env = (t, born, life) => { const x = (t - born) / life; return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x); };
function stormAt(t) { const S = wxModel().storm, dt = t - S.tp, e = Math.exp(-Math.pow(dt / S.half, 2)); return { S, e, lon: S.lon + S.vx * dt / 60, lat: S.lat + S.vy * dt / 60 }; }
export function weatherAt(lon, lat, t = NOW, exposure = 1) {
  const M = wxModel(), w = baseWind(lon, lat, t, M.s0, M.ph); let rain = 0, u = w.u, v = w.v;
  for (const c of M.cells) { const e = env(t, c.born, c.life); if (!e) continue; const dt = t - c.born, cx = c.lon + c.vx * dt / 60, cy = c.lat + c.vy * dt / 60, d2 = (Math.pow((lon - cx) * COS(lat), 2) + Math.pow(lat - cy, 2)) / (c.r * c.r); if (d2 > 9) continue; const g = Math.exp(-d2); rain += c.rain * e * g; const sp = Math.hypot(u, v) || 1; u += u / sp * 0.25 * c.rain * e * g; v += v / sp * 0.25 * c.rain * e * g; }
  const st = stormAt(t); if (st.e > 0.01) { const d2 = (Math.pow((lon - st.lon) * COS(lat), 2) + Math.pow(lat - st.lat, 2)) / (st.S.r * st.S.r), g = Math.exp(-d2) * st.e; if (g > 0.001) { const to = (st.S.from + 180) * D2R; u = u * (1 - g * 0.6) + Math.sin(to) * st.S.boost * g * 1.6; v = v * (1 - g * 0.6) + Math.cos(to) * st.S.boost * g * 1.6; rain += st.S.rain * g; } }
  const wind = Math.hypot(u, v), from = (Math.atan2(u, v) * R2D + 180 + 360) % 360;
  return { wind, gust: wind * 1.3 + rain * 0.08, from, u, v, rain, wave: exposure * (0.0034 * wind * wind + 0.15) };
}
export const rainText = mm => mm < 0.5 ? 'Dry' : mm < 3 ? 'Light rain' : mm < 12 ? 'Rain' : 'Heavy rain';
// berth closures for a terminal: 15-minute samples over the run and the next two days, merged into windows
export function berthClosures(id) {
  const M = wxModel(); if (M.closures[id]) return M.closures[id];
  const T = term(id); if (!T || !T.marine || !T.marine.length) return (M.closures[id] = []);
  const ex = EXPOSURE[id] ?? 0.7, out = []; let cur = null;
  for (let t = RUN0 - 720; t <= RUN1 + 2880; t += 15) {
    const w = weatherAt(T.lon, T.lat, t, ex), shut = w.wind >= WX_LIMITS.wind || w.wave >= WX_LIMITS.wave;
    if (shut && !cur) cur = { from: t, to: t + 15, peakWind: w.wind, peakWave: w.wave }; else if (shut) { cur.to = t + 15; cur.peakWind = Math.max(cur.peakWind, w.wind); cur.peakWave = Math.max(cur.peakWave, w.wave); } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  out.forEach(c => { c.reason = c.peakWave >= WX_LIMITS.wave ? `waves up to ${c.peakWave.toFixed(1)} m` : `wind up to ${Math.round(c.peakWind)} kn`; });
  return (M.closures[id] = out);
}
export const closureAt = (id, t = NOW) => berthClosures(id).find(c => c.from <= t && t < c.to) || null;
export const nextClosure = (id, t = NOW, within = 2880) => berthClosures(id).find(c => c.to > t && c.from < t + within) || null;
// the weather at a terminal now, for the map card: wind, waves, rain, and whether its berths are closed
export function weather(id, t = NOW) {
  const T = term(id); if (!T) return null; const marine = !!(T.marine && T.marine.length), w = weatherAt(T.lon, T.lat, t, EXPOSURE[id] ?? 0.7), shut = marine ? closureAt(id, t) : null, next = marine && !shut ? nextClosure(id, t, 1440) : null;
  return { term: id, tz: T.tz, wind: Math.round(w.wind), gust: Math.round(w.gust), from: Math.round(w.from), dir: compass(w.from), wave: marine ? +w.wave.toFixed(1) : null, rain: +w.rain.toFixed(1), rainTxt: rainText(w.rain), marine, closed: shut, next,
    text: `${compass(w.from)} ${Math.round(w.wind)} kn${marine ? ` · waves ${w.wave.toFixed(1)} m` : ''} · ${rainText(w.rain).toLowerCase()}`,
    closedText: shut ? `Berthing stopped for weather until ${tm(shut.to, T.tz)} (${shut.reason})` : next ? `Berths close for weather from ${tm(next.from, T.tz)} to ${tm(next.to, T.tz)}` : null };
}
// rain cells to draw: the storm's cells and every live cell, at time t
export function wxCells(t = NOW) {
  const M = wxModel(), out = [];
  for (const c of M.cells) { const e = env(t, c.born, c.life); if (e < 0.04) continue; const dt = t - c.born; out.push({ lon: c.lon + c.vx * dt / 60, lat: c.lat + c.vy * dt / 60, r: c.r, rain: c.rain * e, storm: false }); }
  const st = stormAt(t); if (st.e > 0.04) st.S.sub.forEach(s => out.push({ lon: st.lon + s.dx, lat: st.lat + s.dy, r: s.r * st.S.r, rain: st.S.rain * st.e * s.k, storm: true }));
  return out;
}
export const windAt = (lon, lat, t = NOW) => { const w = weatherAt(lon, lat, t); return { u: w.u, v: w.v, speed: w.wind }; };
// closures expected in the next hours, for the what-if planner's forecast preset
export function forecastClosures(t = NOW, hours = 48) {
  return TERMINALS.filter(T => T.marine && T.marine.length && !T.superhub).flatMap(T => berthClosures(T.id).filter(c => c.to > t && c.from < t + hours * 60).map(c => ({ term: T.id, from: Math.max(t, c.from), to: c.to, reason: c.reason })));
}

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
// Each fuel terminal that loads trucks supplies a simulated set of stations on its roads (sim/world-geo.js). A station
// orders a load when its stock is heading below about two thirds of a day of sales; the truck leaves the gantry, drives
// out, unloads and drives back. Stock follows sales (through the day, like the gantry) and the deliveries. One or two
// stations a run get a late truck, so some run low. The other trucks the gantry loads go to customers in the towns.
export const STATION_TERMS = Object.keys(ROADS).filter(id => term(id) && term(id).truck > 0);
const GEO = {};
function geoOf(id) {
  if (GEO[id]) return GEO[id]; const G = ROADS[id], T = term(id); if (!G || !T) return null;
  const roads = G.roads.map(([from, at, town, f]) => ({ from, at, town, pts: unflat(f) }));
  const memo = {}; const chain = (ri, idx) => { const k = ri + ':' + idx; if (memo[k]) return memo[k]; const rd = roads[ri]; const head = rd.from < 0 ? [[T.lon, T.lat]] : chain(rd.from, rd.at); return (memo[k] = head.concat(rd.pts.slice(1, idx + 1))); };
  const stations = G.stations.map(([lon, lat, ri, idx, name, town], i) => {
    const r = fixed(`st|${id}|${i}`), cap = Math.round((30 + r() * 70) / 5) * 5, sales = +(cap / (2.1 + r() * 1.5)).toFixed(1), size = T.truck <= 4 ? 16 : cap >= 80 ? 32 : 24;
    const path = mkPath(chain(ri, idx).concat([[lon, lat]]), km);
    return { id: `${id}-${String(i + 1).padStart(2, '0')}`, term: id, i, name, town, lon, lat, cap, sales, size: Math.min(size, Math.floor(cap * 0.75 / 8) * 8 || 16), path, km: path.len * 1.12 };
  });
  const towns = roads.map((rd, ri) => ({ town: rd.town, path: mkPath(chain(ri, rd.pts.length - 1), km) }));
  return (GEO[id] = { id, T, roads, stations, towns, kmh: id === 'PLM' || id === 'VPK' ? [26, 36] : id === 'SBY' ? [30, 40] : [36, 48] });
}
export function roadsOf(id) { const g = geoOf(id); return g ? g.roads.map(rd => (rd.from < 0 ? [[g.T.lon, g.T.lat]] : [g.roads[rd.from].pts[rd.at]]).concat(rd.pts.slice(1))) : []; }
export const stationsOf = id => { const g = geoOf(id); return g ? g.stations : []; };
export const stationById = sid => { const id = String(sid).split('-')[0]; return stationsOf(id).find(s => s.id === sid) || null; };
// the run's station model, worked out once: stock every 10 minutes from a day before the run to a day after it, and every trip
const SIM = {};
const UNLOAD = 35, STEP = 10;
function stationSim(id) {
  const k = id + '|' + BASE; if (SIM[k]) return SIM[k];
  const g = geoOf(id); if (!g) return null;
  const T0 = RUN0 - 1440, T1 = RUN1 + 1440, n = Math.ceil((T1 - T0) / STEP) + 1, r = seeded('stations|' + id);
  const late = new Set(); const nl = 2 + Math.floor(r() * 2.6); while (late.size < Math.min(nl, g.stations.length)) late.add(Math.floor(r() * g.stations.length));
  const st = g.stations.map((s, i) => ({ s, stock: s.cap * (0.4 + r() * 0.5), pending: null, lateBy: late.has(i) ? 480 + r() * 480 : 0, lateFrom: RUN0 - 420 + r() * (RUN_H * 60), lateUsed: false, noise: 0.85 + r() * 0.3, surge: r() < 0.12 ? [RUN0 - 360 + r() * RUN_H * 60, 1.5 + r() * 0.5] : null, series: new Float32Array(n) }));
  const trips = [];
  for (let j = 0; j < n; j++) {
    const t = T0 + j * STEP, hr = Math.floor(clockMin(t, g.T.tz) / 60) % 24;
    st.forEach(x => {
      const s = x.s;
      if (x.pending && x.pending.arr <= t && !x.pending.done) { const s0 = x.stock; x.stock = Math.min(s.cap, x.stock + x.pending.kl); x.pending.done = true; (x.drop = x.drop || {})[j] = { arr: x.pending.arr, add: x.stock - s0 }; }
      if (x.pending && x.pending.back <= t) x.pending = null;
      x.stock = Math.max(0, x.stock - s.sales / 1440 * STEP * DIURNAL[hr] * x.noise * (x.surge && t >= x.surge[0] && t < x.surge[0] + 720 ? x.surge[1] : 1));
      if (!x.pending) {
        const rr = rng(hashStr(BASE + '|trip|' + s.id + '|' + j)), speed = g.kmh[0] + rr() * (g.kmh[1] - g.kmh[0]), drive = s.km / speed * 60;
        let wait = 15 + rr() * 40; const lead = wait + drive;
        if (x.stock - s.sales / 1440 * lead * 1.1 < s.sales * 0.8 && s.cap - x.stock >= s.size * 0.6) {
          if (x.lateBy && !x.lateUsed && t >= x.lateFrom) { wait += x.lateBy; x.lateUsed = true; }
          const dep = Math.ceil((t + wait) / 5) * 5, arr = dep + drive, trip = { st: s.id, i: s.i, dep, arr, back: arr + UNLOAD + drive, kl: Math.min(s.size, Math.round(s.cap - x.stock + s.sales / 1440 * lead)), code: null, plate: plate(g.T, rr), late: wait > 120 };
          trip.kl = Math.max(8, Math.round(trip.kl / 8) * 8); x.pending = trip; trips.push(trip);
        }
      }
      x.series[j] = x.stock;
    });
  }
  return (SIM[k] = { T0, n, st, trips });
}
// between two steps the stock follows sales smoothly; a delivery lands in one go at the truck's arrival, not spread over the step
const stockAt = (x, sim, t) => { const f = (t - sim.T0) / STEP, j = clamp(Math.floor(f), 0, sim.n - 1), j2 = Math.min(sim.n - 1, j + 1), k = clamp(f - j, 0, 1), dl = x.drop && x.drop[j2];
  if (!dl || j2 === j) return x.series[j] * (1 - k) + x.series[j2] * k;
  const lin = x.series[j] * (1 - k) + (x.series[j2] - dl.add) * k; return t >= dl.arr ? lin + dl.add : lin; };
export const stationStatus = days => days <= 0.08 ? 'dry' : days < 0.7 ? 'low' : 'ok';
// every station of a terminal at time t, with the terminal's delivery figures for its local day
export function stationState(id, t = NOW) {
  const g = geoOf(id), sim = stationSim(id); if (!g || !sim) return null;
  const d0 = t - clockMin(t, g.T.tz), d1 = d0 + 1440;
  const list = sim.st.map(x => { const s = x.s, stock = stockAt(x, sim, t), days = stock / s.sales;
    const mine = sim.trips.filter(tr => tr.st === s.id), next = mine.find(tr => tr.arr > t), last = mine.filter(tr => tr.arr <= t).pop() || null, enroute = mine.find(tr => tr.dep <= t && tr.arr > t) || null;
    return { id: s.id, term: id, name: s.name, town: s.town, lon: s.lon, lat: s.lat, cap: s.cap, sales: s.sales, km: Math.round(s.km), stock: Math.round(stock * 10) / 10, fill: stock / s.cap, days, status: stationStatus(days), next: next ? { dep: next.dep, arr: next.arr, kl: next.kl, late: next.late, onRoad: next.dep <= t } : null, last: last ? { arr: last.arr, kl: last.kl } : null, enroute: !!enroute }; });
  const today = sim.trips.filter(tr => tr.arr >= d0 && tr.arr < d1);
  return { term: id, tName: g.T.short || g.T.name, tz: g.T.tz, n: list.length, stations: list, low: list.filter(s => s.status !== 'ok').length, dry: list.filter(s => s.status === 'dry').length,
    planned: today.length, delivered: today.filter(tr => tr.arr <= t).length, onRoad: sim.trips.filter(tr => tr.dep <= t && tr.back > t).length, avgDays: list.reduce((a, s) => a + Math.min(s.days, 5), 0) / Math.max(1, list.length) };
}
// the network view: every fuel terminal's stations and the lowest stations across the network
export function stationNetwork(t = NOW) {
  const terms = STATION_TERMS.map(id => stationState(id, t)).filter(Boolean);
  const lowest = terms.flatMap(x => x.stations.map(s => ({ ...s, tName: x.tName, tz: x.tz }))).sort((a, b) => a.days - b.days);
  return { terms, lowest, n: terms.reduce((a, x) => a + x.n, 0), low: terms.reduce((a, x) => a + x.low, 0), planned: terms.reduce((a, x) => a + x.planned, 0), delivered: terms.reduce((a, x) => a + x.delivered, 0) };
}
// trucks on the road at time t: station deliveries (loaded out, empty back) and the gantry's other loads, to customers in
// the towns, in step with the gantry's trucks an hour (the same counts the terminal workspace shows)
const OTHER = {};
function otherTrips(id) {
  const g = geoOf(id); if (!g) return [];
  const k = id + '|' + Math.floor(NOW / 5) + '|' + BASE; if (OTHER[id] && OTHER[id].k === k) return OTHER[id].list;
  const gb = gantryBoard(g.T), hourly = gb ? gantryHourly(g.T, gb.trucksH) : [], h0 = NOW - clockMin(NOW, g.T.tz) % 60;
  const codes = TRANSFERS.filter(x => x.term === id && x.node === 'gantry' && x.state === 'In progress'), sim = stationSim(id), list = [];
  hourly.slice(-9).forEach((hx, i, arr) => {
    const start = h0 - (arr.length - 1 - i) * 60, cur = i === arr.length - 1, own = sim.trips.filter(tr => tr.dep >= start && tr.dep < start + 60).length, n = Math.max(0, hx.n - own);
    for (let q = 0; q < n; q++) {
      const rr = rng(hashStr(BASE + '|ot|' + id + '|' + Math.round(start) + '|' + q)), dep = start + (cur ? (q + 0.5) * 60 / Math.max(0.2, gb.trucksH) : (q + rr()) * 60 / n); if (dep > NOW) continue;
      const town = g.towns[Math.floor(Math.pow(rr(), 0.8) * g.towns.length)], speed = g.kmh[0] + rr() * (g.kmh[1] - g.kmh[0]), drive = town.path.len * 1.12 * (0.55 + rr() * 0.45) / speed * 60;
      list.push({ dep, arr: dep + drive, back: dep + drive * 2 + 30, path: town.path, frac: drive / (town.path.len * 1.12 / speed * 60), code: codes.length ? codes[Math.floor(rr() * codes.length)].code : null, town: town.town });
    }
  });
  OTHER[id] = { k, list }; return list;
}
export function trucks(id, t = NOW, cap = 180) {
  const g = geoOf(id), sim = stationSim(id); if (!g || !sim) return [];
  const out = [], codes = TRANSFERS.filter(x => x.term === id && x.node === 'gantry' && x.state === 'In progress').map(x => x.code);
  const put = (P, d, loaded, code, to, station) => { const a = along(P, d * P.len); out.push({ lon: a.p[0], lat: a.p[1], hdg: loaded ? a.hdg : (a.hdg + 180) % 360, loaded, code, to, station }); };
  for (const tr of sim.trips) {
    if (tr.dep > t || tr.back <= t) continue; const s = g.stations[tr.i], code = tr.code || codes[tr.i % Math.max(1, codes.length)] || null, drive = tr.arr - tr.dep;
    if (t < tr.arr) put(s.path, (t - tr.dep) / drive, true, code, s.name, s.id);
    else if (t < tr.arr + UNLOAD) put(s.path, 1, false, code, s.name, s.id);
    else put(s.path, 1 - (t - tr.arr - UNLOAD) / drive, false, code, s.name, s.id);
    if (out.length >= cap) return out;
  }
  for (const tr of otherTrips(id)) {
    if (tr.dep > t || tr.back <= t) continue; const drive = tr.arr - tr.dep;
    if (t < tr.arr) put(tr.path, (t - tr.dep) / drive * tr.frac, true, tr.code, tr.town, null);
    else if (t < tr.arr + 30) put(tr.path, tr.frac, false, tr.code, tr.town, null);
    else put(tr.path, tr.frac * (1 - (t - tr.arr - 30) / drive), false, tr.code, tr.town, null);
    if (out.length >= cap) break;
  }
  return out;
}
