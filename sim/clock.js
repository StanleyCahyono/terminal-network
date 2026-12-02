// Run clock, time formatting and seeded randomness.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
// Fictional demonstration data for the terminal network prototype. NOT live telemetry.
// Times are scenario minutes. Minute REF is the moment the data below describes; it is pinned to the
// real clock when the console opens, and tick() runs transfers, blends and tank levels forward in real time.
export const REF = 860;
export const RUN_H = 12, RUN_START = 5 * 60 + 20; // every device runs the same scenario: a run starts at 05:20 and 17:20 WIB
export const OFF = { WIB: 420, WITA: 480, WIT: 540 }; // minutes ahead of UTC
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const pad = n => String(n).padStart(2, '0');
// The run's start depends only on the clock, so phones and computers show the same network at the same moment. Starts fall
// on the scenario's own minute past the hour (:20), so planned times keep their minutes (08:00 stays on the hour).
export function anchor(now = Date.now()) {
  const first = RUN_START - OFF.WIB, len = RUN_H * 60; // UTC minute of day of a run start
  return (first + Math.floor((now / 60000 - first) / len) * len) * 60000;
}
export const ANCHOR = anchor();
export const BASE = ANCHOR / 60000 - REF; // real UTC minute at scenario minute 0
// true once a new run has started on the clock; open pages reload then so they stay in step with every other device
export const runChanged = () => anchor() !== ANCHOR;
export let NOW = REF; // scenario minute now, advanced by tick()
export let SNAPSHOT = '';
export const zone = tz => OFF[tz] ?? OFF.WIB;
export const local = (m, tz) => new Date((BASE + m + zone(tz)) * 60000); // read with getUTC* for local clock fields
export const dayNo = (m, tz) => Math.floor((BASE + m + zone(tz)) / 1440);
// clock fields truncate to the whole minute, like any clock: 06:39:50 reads 06:39 (rounding showed the next minute 30 s early)
export const wholeMin = m => Math.floor(m + 1e-6);
export const hhmm = (m, tz = 'WIB') => { const d = local(wholeMin(m), tz); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
export const sameDay = (m, tz = 'WIB') => dayNo(wholeMin(m), tz) === dayNo(wholeMin(NOW), tz);
export function day(m, tz = 'WIB', year = false) { const d = local(wholeMin(m), tz); return pad(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()] + (year ? ' ' + d.getUTCFullYear() : ''); }
export function tm(min, tz = 'WIB', o = {}) {
  if (min == null || !isFinite(min)) return null;
  const pre = (o.date || !sameDay(min, tz)) ? day(min, tz) + ' ' : '';
  return pre + hhmm(min, tz) + (o.tz === false ? '' : ' ' + tz);
}
export const clockMin = (m, tz = 'WIB') => (((BASE + m + zone(tz)) % 1440) + 1440) % 1440; // minutes after local midnight
export const dayStart = (d = 0, tz = 'WIB') => (dayNo(NOW, tz) + d) * 1440 - zone(tz) - BASE; // local midnight, d days from today
export const at = (d, h, mi = 0, tz = 'WIB') => dayStart(d, tz) + h * 60 + mi;
export const grid = (m, step, tz = 'WIB') => { const k = BASE + zone(tz); return Math.ceil((m + k) / step) * step - k; }; // first local clock multiple of step ≥ m
export const SHIFT_H = { A: 6, B: 14, C: 22 };
export const shiftNow = (tz = 'WIB') => { const h = clockMin(NOW, tz) / 60; return h >= 6 && h < 14 ? 'A' : h >= 14 && h < 22 ? 'B' : 'C'; };
export function shiftSpan(id, tz = 'WIB') { let a = at(0, SHIFT_H[id] ?? 14, 0, tz); while (a > NOW) a -= 1440; return [a, Math.min(a + 480, NOW)]; } // latest occurrence that has started
export function dur(min) { if (min == null || !isFinite(min)) return null; min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h ${pad(m)} min` : `${m} min`; }
export function fmt(n, dp = 0) { if (n == null || !isFinite(n)) return null; return Number(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
export function sgn(n, dp = 0) { if (n == null || !isFinite(n)) return null; const r = Number(n.toFixed(dp)); return (r > 0 ? '+' : r < 0 ? '−' : '±') + fmt(Math.abs(r), dp); }
export function ago(min) { if (min < 1) return Math.max(1, Math.round(min * 60)) + ' s ago'; if (min < 60) return Math.round(min) + ' min ago'; return dur(min) + ' ago'; }
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
export const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const seeded = key => rng(hashStr(key));
export const diurnal = m => 0.7 * Math.sin((clockMin(m) - 600) / 1440 * 2 * Math.PI); // tank temperature swing, warmest late afternoon
export const DIURNAL = [0.55, 0.45, 0.4, 0.4, 0.5, 0.8, 1.25, 1.45, 1.5, 1.4, 1.3, 1.2, 1.1, 1.1, 1.15, 1.3, 1.45, 1.4, 1.2, 1.0, 0.85, 0.75, 0.65, 0.6]; // averages 1.0
// late-bound pieces defined further on (the superhub is created by the engine)
export const LATE = {};
export const setNow = v => { NOW = v; }, setSnapshot = v => { SNAPSHOT = v; };
