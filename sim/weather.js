// Simulated weather is shared by the advancing clock, the planner and the map.
// Keep independent of engine.js so a run never needs to initialize the world twice.
import { BASE, NOW, REF, RUN_H, hashStr, rng, tm } from './clock.js?v=42';
import { TERMINALS, term } from './catalog.js?v=42';
const RUN0 = REF, RUN1 = REF + RUN_H * 60;                 // this run, in scenario minutes
const seeded = key => rng(hashStr(BASE + '|world|' + key)); // per run: BASE moves with every run
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R2D = 180 / Math.PI, D2R = Math.PI / 180;
const COS = lat => Math.cos(lat * D2R);
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = deg => COMPASS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];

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
