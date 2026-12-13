// Shared daily USD → IDR conversion for contract billing and valuation.
// Exposing one quote prevents different rupiah and dollar totals on the same day.
import { NOW, dayNo, hashStr, seeded } from './clock.js?v=42';
const today=()=>dayNo(NOW,'WIB');
export const wave = (d, key, amp) => { const ph = (hashStr(key) % 1000) / 1000 * 2 * Math.PI; return amp * (0.6 * Math.sin(2 * Math.PI * d / 97 + ph) + 0.3 * Math.sin(2 * Math.PI * d / 31 + ph * 1.7) + 0.1 * Math.sin(2 * Math.PI * d / 11 + ph * 2.3)); };
export const jitter = (d, key, amp) => (seeded(`${key}:${d}`)() - 0.5) * 2 * amp;

export const FX_BASE = 16250; // IDR per US$, used only until a live rate has been fetched
// ── live rupiah rate: fetched in the browser (sources that allow cross-origin requests), kept for 6 hours ──
// ECB reference rates by day (Frankfurter) give the history; the latest market rate comes from ExchangeRate-API,
// with the jsDelivr currency feed as a fallback. Days with no fixing (weekends, holidays) use the last fixing before them.
export const FX = { days: {}, latest: null, at: 0, asOf: null, src: null, state: 'idle' };
const FX_KEY = 'tnops:fx', FX_TTL = 6 * 3600e3;
const isoOf = d => new Date(d * 86400000).toISOString().slice(0, 10);
try { const c = JSON.parse(localStorage.getItem(FX_KEY) || 'null'); if (c && c.latest > 1000) Object.assign(FX, c, { state: 'cached' }); } catch (e) {}
export function fxRate(d = today()) {
  if (FX.latest) {
    if (d >= today()) return Math.round(FX.latest);
    const iso = isoOf(d); let best = null;
    for (const k in FX.days) if (k <= iso && (!best || k > best)) best = k;
    if (best) return Math.round(FX.days[best]);
    return Math.round(FX.latest * (1 + wave(d, 'fx', 0.014) - wave(today(), 'fx', 0.014))); // before the history starts
  }
  return Math.round(FX_BASE * (1 + wave(d, 'fx', 0.014) + jitter(d, 'fxj', 0.0018)));
}
const getJson = async (u, ms = 8000) => { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(k); } };
export async function loadLiveFx(force = false) {
  if (typeof fetch !== 'function' || typeof document === 'undefined') return FX;
  if (!force && FX.latest && Date.now() - FX.at < FX_TTL) return FX;
  FX.state = 'loading';
  const from = isoOf(today() - 200), next = { days: {}, latest: null, asOf: null, src: null };
  try { const j = await getJson(`https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=IDR`); for (const k in j.rates || {}) if (j.rates[k].IDR > 1000) next.days[k] = j.rates[k].IDR; } catch (e) {}
  try { const j = await getJson('https://open.er-api.com/v6/latest/USD'); if (j.rates && j.rates.IDR > 1000) { next.latest = j.rates.IDR; next.asOf = j.time_last_update_unix * 1000; next.src = 'ExchangeRate-API'; } } catch (e) {}
  if (!next.latest) try { const j = await getJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json'); if (j.usd && j.usd.idr > 1000) { next.latest = j.usd.idr; next.asOf = Date.parse(j.date + 'T00:00:00Z'); next.src = 'jsDelivr currency feed'; } } catch (e) {}
  const ks = Object.keys(next.days).sort();
  if (!next.latest && ks.length) { next.latest = next.days[ks[ks.length - 1]]; next.asOf = Date.parse(ks[ks.length - 1] + 'T16:00:00Z'); next.src = 'European Central Bank'; }
  if (next.latest) { Object.assign(FX, next, { at: Date.now(), state: 'live' }); try { localStorage.setItem(FX_KEY, JSON.stringify({ days: FX.days, latest: FX.latest, at: FX.at, asOf: FX.asOf, src: FX.src })); } catch (e) {} }
  else FX.state = FX.latest ? 'cached' : 'offline';
  return FX;
}
// a short line for the screens: where today's rate comes from
export function fxSource() {
  if (!FX.latest) return 'reference rate';
  const t = FX.asOf ? new Date(FX.asOf) : null, when = t ? t.toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + ' WIB' : '';
  return `${FX.src}${when ? ', ' + when : ''}`;
}

