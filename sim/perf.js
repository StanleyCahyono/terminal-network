// Performance model: quality trends with statistical process control, money (stock value at market prices, throughput
// fees, demurrage, losses and gains, margin), equipment and safety, energy and emissions.
// Part of the simulation, imported directly by the pages that use it (data.js does not re-export it). Every figure here
// is simulated: seeded per terminal and day, so it is stable for the day and the same on every device. Not plant data.
import { commercial } from './commercial.js?v=42';
import { archiveRows } from './books.js?v=42';
import { BASE, NOW, dayNo, hashStr, local, pad, seeded, tm, zone } from './clock.js?v=42';
import { TERMINALS, prod, term } from './catalog.js?v=42';
import { MAINT, SAMPLES, equipment } from './records.js?v=42';
import { HUB } from './engine.js?v=42';
import { demurrage, lossGain } from './forecast.js?v=42';
import { dailyHistory } from './history.js?v=42';

// ── helpers ─────────────────────────────────────────────────────────────
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const round = (v, dp = 0) => { const k = Math.pow(10, dp); return Math.round(v * k) / k; };
// standard normal from a seeded stream (Box–Muller)
// seeded streams with nearby keys start out correlated; a few draws are discarded so neighbouring batches are independent
const sr = key => { const r = seeded(key); r(); r(); r(); return r; };
const gauss = r => { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
// smooth deterministic noise per day: the sum of a few slow waves plus a small daily jitter
const wave = (d, key, amp) => { const ph = (hashStr(key) % 1000) / 1000 * 2 * Math.PI; return amp * (0.6 * Math.sin(2 * Math.PI * d / 97 + ph) + 0.3 * Math.sin(2 * Math.PI * d / 31 + ph * 1.7) + 0.1 * Math.sin(2 * Math.PI * d / 11 + ph * 2.3)); };
const jitter = (d, key, amp) => (seeded(`${key}:${d}`)() - 0.5) * 2 * amp;
export const today = (tz = 'WIB') => dayNo(NOW, tz);
// the minute at local noon of day d, and its date label (e.g. "03 Dec")
export const noonOf = (d, tz = 'WIB') => d * 1440 - zone(tz) - BASE + 720;
export const dateOf = (d, tz = 'WIB') => tm(noonOf(d, tz), tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '');
const fuelTerms = () => TERMINALS.filter(t => !t.superhub);
// per-tick memo: every figure is recomputed once per simulated minute, not on every render
const memo = new Map(); let memoAt = null;
function cached(key, f) { const k = Math.floor(NOW)+'|'+archiveRows().length; if (memoAt !== k) { memo.clear(); memoAt = k; } if (!memo.has(key)) memo.set(key, f()); return memo.get(key); }

// ── 9. Money: market prices, FX, stock value, fees, costs and margin ──────
const BBL = 6.28981; // litres per barrel / 1000 · kL per barrel inverse
// market prices in US$ per barrel, MOPS-style (Singapore assessments); terminal-gate prices for blends and components
// calibrated to Brent near US$92 a barrel (December 2026): gasoline cracks US$4–15, gasoil and jet about US$16–19, B40 = 60 % B0 + 40 % FAME
const BASE_BBL = { R90: 95.5, R92: 98.0, R95: 102.5, R98: 107.0, B0: 108.0, B40: 116.8, J2: 111.0, J53: 113.5, FAME: 130.0, HOMC: 104.0, NAP: 74.0, HEFA: 295.0, JFC: 107.0 };
const LUBE_KL = { G1: 820, G2: 985, G3: 1150, PAO: 3200, EST: 3650, PAG: 4200, WO: 1900 }; // base oils, US$ per kL
export const FX_BASE = 16250; // IDR per US$, used only until a live rate has been fetched
// ── live rupiah rate: fetched in the browser (sources that allow cross-origin requests), kept for 6 hours ──
// ECB reference rates by day (Frankfurter) give the history; the latest market rate comes from ExchangeRate-API,
// with the jsDelivr currency feed as a fallback. Days with no fixing (weekends, holidays) use the last fixing before them.
export const FX = { days: {}, latest: null, at: 0, asOf: null, src: null, state: 'idle' };
const FX_KEY = 'tnops:fx', FX_TTL = 6 * 3600e3;
const isoOf = d => new Date(noonOf(d) * 60e3 + BASE * 60e3).toISOString().slice(0, 10);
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
  if (next.latest) { Object.assign(FX, next, { at: Date.now(), state: 'live' }); memo.clear(); try { localStorage.setItem(FX_KEY, JSON.stringify({ days: FX.days, latest: FX.latest, at: FX.at, asOf: FX.asOf, src: FX.src })); } catch (e) {} }
  else FX.state = FX.latest ? 'cached' : 'offline';
  return FX;
}
// a short line for the screens: where today's rate comes from
export function fxSource() {
  if (!FX.latest) return 'reference rate';
  const t = FX.asOf ? new Date(FX.asOf) : null, when = t ? t.toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + ' WIB' : '';
  return `${FX.src}${when ? ', ' + when : ''}`;
}
if (typeof document !== 'undefined') { loadLiveFx(); setInterval(() => loadLiveFx(), 30 * 60e3); }
// the crude-driven move every fuel price shares, plus a smaller product crack of its own
const crude = d => wave(d, 'crude', 0.075) + jitter(d, 'crudej', 0.008);
export function priceUsdBbl(code, d = today()) {
  const b = BASE_BBL[code]; if (b == null) return priceUsdKl(code, d) / BBL;
  const bio = code === 'FAME' || code === 'HEFA';
  return round(b * (1 + (bio ? 0.35 : 1) * crude(d) + wave(d, 'crack:' + code, 0.025) + jitter(d, 'pj:' + code, 0.004)), 2);
}
// US$ per kL for any product, component or lubricant grade
export function priceUsdKl(code, d = today()) {
  if (BASE_BBL[code] != null) return priceUsdBbl(code, d) * BBL;
  const p = prod(code); let base;
  if (p.kind === 'component' && /Base oil/.test(p.fam || '')) base = LUBE_KL[Object.keys(LUBE_KL).find(k => code.startsWith(k))] || 1000;
  else if (/additive/i.test(p.fam || '')) base = 3800 * (0.85 + (hashStr(code) % 300) / 1000);
  else if (/Grease raw/.test(p.fam || '')) base = 2200;
  else if (/Plant service/.test(p.fam || '')) base = code === 'SLOP' ? 320 : code === 'FLUSH' ? 900 : 1400;
  else if (p.lube) base = 2350 + (hashStr(code) % 1300); // finished lubricant, bulk
  else base = 900;
  return round(base * (1 + 0.45 * crude(d) + jitter(d, 'pl:' + code, 0.003)), 2);
}
export function priceHistory(code, days = 30) {
  const t0 = today(), out = [];
  for (let d = t0 - days + 1; d <= t0; d++) { const kl = priceUsdKl(code, d), fx = fxRate(d); out.push({ day: d, date: dateOf(d), usdBbl: kl / BBL, usdKl: kl, fx, idrL: kl * fx / 1000 }); }
  return out;
}
// stock value of every tank at today's market price: Σ volume × price
export function stockValue(t) {
  return cached('sv:' + t.id, () => {
    const d = today(t.tz), by = {};
    t.tanks.forEach(k => { const v = Math.max(0, k.vol || 0); if (!v) return; (by[k.code] = by[k.code] || { code: k.code, kl: 0 }).kl += v; });
    const rows = Object.values(by).map(r => { const usdKl = priceUsdKl(r.code, d); return { ...r, usdKl, usd: r.kl * usdKl }; }).sort((a, b) => b.usd - a.usd);
    const usd = sum(rows, r => r.usd), fx = fxRate(d);
    return { usd, idr: usd * fx, fx, kl: sum(rows, r => r.kl), rows };
  });
}
// tariff and cost profile per terminal (simulated commercial terms)
export const FEE_IDR_L = 16.8; // handling fee, rupiah per litre of throughput
function terms(t) {
  const cap = sum(t.tanks, k => k.nominal || 0);
  const k = t.superhub ? 'hub' : /Third-party/.test(t.kind) ? 'tps' : /Strategic/.test(t.kind) ? 'str' : /Aviation/.test(t.kind) ? 'avi' : 'fuel';
  const P = {
    // fuel handling, storage and minimums use the dated custody agreements in commercial.js
    fuel: { idrL: FEE_IDR_L, var: 0.5 },
    avi: { idrL: FEE_IDR_L, var: 0.54 },
    str: { idrL: FEE_IDR_L, var: 0.46 },
    tps: { idrL: FEE_IDR_L, var: 0.48 },
    hub: { out: 58, in: 1.2, var: 6.5 }, // blending is charged differently: blending and filling tolls per kL out, plus handling in
  }[k];
  return { ...P, kind: k, cap, fixed: (t.superhub ? 1600 + cap * 0.01 + 18000 : 420 + cap * 0.0018) };
}
// the superhub's bulk throughput history (its own simulation keeps only today), seeded per day
function hubDay(t, d) {
  const r = seeded(`hubh:${d}`), wk = local(noonOf(d, t.tz), t.tz).getUTCDay(), f = wk === 0 ? 0.75 : 1;
  const dis = Math.round(1450 * f * (0.86 + r() * 0.28)), rec = Math.round(1500 * (r() < 0.5 ? 0.6 : 1.35) * (0.85 + r() * 0.3));
  return { day: d, date: dateOf(d, t.tz), rec, dis, lgKl: Math.round((rec + dis) * (r() - 0.5) * 0.0012), demurrage: r() < 0.16 ? Math.round(3000 + r() * 14000) : 0 };
}
function history(t, days) {
  return cached(`hist:${t.id}:${days}`, () => {
    if (t.superhub) { const t0 = today(t.tz), rows = []; for (let d = t0 - days + 1; d <= t0; d++) rows.push(hubDay(t, d));
      const dem = demurrage(t.id); rows[rows.length - 1].demurrage = Math.round(sum(dem, x => x.accrued)); return rows; }
    const rows = dailyHistory(t, days);
    // losses and gains are recorded for 30 days; older days are drawn from the same tolerance band
    return rows.map((r, i) => i < days - 30 && !r.lgKl ? { ...r, lgKl: Math.round((r.rec + r.dis) * clamp(gauss(sr(`lg90:${t.id}:${r.day}`)) * 0.045, -0.2, 0.2) / 100) } : r);
  });
}
// one record per day: fees earned, costs, demurrage, losses and gains valued at the day's price, and the margin (US$)
export function moneyHistory(t, days = 30) {
  return cached(`mh:${t.id}:${days}`, () => {
    const P = terms(t), sv = stockValue(t), avgKl = sv.kl ? sv.usd / sv.kl : 700;
    const E = energyHistory(t, days);
    return history(t, days).map((r, i) => {
      const fx = fxRate(r.day), thr = r.rec + r.dis, feeBook = P.idrL ? (r.contracts || commercial(t,r.day,r.day===today(t.tz)?null:r)) : null;
      const fees = feeBook ? feeBook.fees / fx : r.dis * P.out + r.rec * P.in;
      const opex = P.fixed * (0.94 + seeded(`opx:${t.id}:${r.day}`)() * 0.12) + (feeBook ? feeBook.cost/fx : thr * P.var);
      const e = E[i] || { elec: 0, heat: 0 }, energy = e.elec * 1115 / fx + e.heat * 0.036;
      const lg = r.lgKl * avgKl * (1 + 0.45 * crude(r.day)) / (1 + 0.45 * crude(today(t.tz)));
      const dem = r.demurrage || 0, margin = fees - opex - energy - dem;
      return { day: r.day, date: r.date, thr, rec: r.rec, dis: r.dis, fees, opex, energy, dem, lgKl: r.lgKl, lg, margin, fx };
    });
  });
}
const totals = rows => { const o = { thr: 0, fees: 0, opex: 0, energy: 0, dem: 0, lg: 0, lgKl: 0, margin: 0 }; rows.forEach(r => { for (const k in o) o[k] += r[k]; }); o.perKl = o.thr ? o.margin / o.thr : 0; return o; };
// the money page in one pass: per terminal and for the scope, over 30 or 90 days
export function moneyModel(days = 30, ids = null) {
  return cached(`mm:${days}:${ids ? ids.join(',') : '*'}`, () => {
    const ts = TERMINALS.filter(t => !ids || ids.includes(t.id));
    const per = ts.map(t => { const rows = moneyHistory(t, days); return { t, rows, value: stockValue(t), ...totals(rows) }; }).sort((a, b) => b.margin - a.margin);
    const n = days, net = []; for (let i = 0; i < n; i++) { const row = { date: per[0].rows[i].date, day: per[0].rows[i].day }; ['thr', 'fees', 'opex', 'energy', 'dem', 'lg', 'lgKl', 'margin'].forEach(k => { row[k] = sum(per, p => p.rows[i][k]); }); net.push(row); }
    const value = { usd: sum(per, p => p.value.usd), kl: sum(per, p => p.value.kl) }, fx = fxRate(); value.idr = value.usd * fx;
    const byProd = {}; per.forEach(p => p.value.rows.forEach(r => { const fam = prod(r.code).lube ? 'LUBE' : r.code; (byProd[fam] = byProd[fam] || { code: fam, kl: 0, usd: 0 }); byProd[fam].kl += r.kl; byProd[fam].usd += r.usd; }));
    // previous period of the same length, for the change shown beside each total
    const prev = ts.map(t => totals(moneyHistory(t, days * 2).slice(0, days)));
    const prevTot = { margin: sum(prev, p => p.margin), fees: sum(prev, p => p.fees), dem: sum(prev, p => p.dem) };
    return { days, terms: per, net, tot: totals(net), value, fx, byProd: Object.values(byProd).sort((a, b) => b.usd - a.usd), prev: prevTot };
  });
}

// ── 10. Equipment and safety ──────────────────────────────────────────────
// pump vibration zones (ISO 10816-3, medium machines on rigid foundations), mm/s RMS
export const VIB = { good: 2.8, watch: 4.5, act: 7.1 };
const vibState = v => v >= VIB.act ? 'crit' : v >= VIB.good ? 'warn' : 'ok';
const SERVICE_H = 8000; // running hours between overhauls
export function pumps(t) {
  return cached('pumps:' + t.id, () => equipment(t).filter(e => e.type === 'Pump').map(p => {
    const r = seeded(`pump:${t.id}:${p.id}`), t0 = today(t.tz), live = (p.readings.find(x => x.k === 'Vibration') || {}).v;
    const wo = MAINT.filter(w => w.term === t.id && w.kind === 'pump' && w.asset === p.id && w.state !== 'Completed').sort((a, b) => a.start - b.start)[0];
    // a pump with planned work on its seal, bearings or coupling shows the rising vibration that prompted it
    const degrading = !!wo && /seal|bearing|vibration|coupling/i.test(wo.scope) || r() < 0.08;
    const base = 1.2 + r() * 1.0, peak = degrading ? 3.4 + r() * 2.2 : base, onset = 14 + Math.floor(r() * 18), hist = [];
    for (let i = 59; i >= 0; i--) { const d = t0 - i, rr = sr(`vib:${t.id}:${p.id}:${d}`), rise = degrading && i < onset ? (1 - i / onset) : 0;
      hist.push({ day: d, date: dateOf(d, t.tz), v: round(Math.max(0.6, base + (peak - base) * rise * rise + gauss(rr) * 0.16), 1) }); }
    const week = Math.max(...hist.slice(-7).map(x => x.v)), now = live != null ? live : null;
    const hours = Math.round(600 + r() * 7300), duty = 10 + r() * 9; // running hours since the last overhaul; hours a day
    const nextH = SERVICE_H - hours, dueIn = wo ? Math.max(0, (wo.start - NOW) / 1440) : nextH / duty;
    const st = p.status === 'Out of service' ? 'off' : vibState(week);
    return { id: p.id, term: t.id, t, name: p.name, status: p.status, now, week, hist, hours, duty: round(duty, 1), service: SERVICE_H, dueIn, due: dueIn > 400 ? null : NOW + dueIn * 1440, wo, st, degrading,
      note: wo ? `${wo.id} · ${wo.scope}` : nextH > 0 ? `Overhaul at ${D0(SERVICE_H)} h` : 'Overhaul due by running hours' };
  }));
}
const D0 = v => Math.round(v).toLocaleString('en-US');
// meter proving: the factor at each proving (fortnightly), against ±0.25 % change from the established factor
export const MF_TOL = 0.25;
export function meters(t) {
  return cached('meters:' + t.id, () => equipment(t).filter(e => e.type === 'Flow meter').map(m => {
    const r = seeded(`mf:${t.id}:${m.id}`), last = (m.readings.find(x => x.k === 'Meter factor') || {}).v || 1.0012, n = 12;
    // the latest proving matches the factor on the meter's record; earlier provings walk back from it
    const drift = (r() < 0.22 ? (0.12 + r() * 0.16) : r() * 0.08) * (r() < 0.5 ? -1 : 1) / 100, pts = [];
    for (let i = n - 1; i >= 0; i--) { const at = NOW - 7 * 1440 - i * 14 * 1440, f = i === 0 ? last : last - drift * (i / (n - 1)) + gauss(sr(`mfp:${t.id}:${m.id}:${i}`)) * 0.00012; pts.push({ at, date: tm(at, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), f: round(f, 4) }); }
    const ref = sum(pts.slice(0, 4), p => p.f) / 4, dPct = (last - ref) / ref * 100;
    const st = Math.abs(dPct) > MF_TOL ? 'crit' : Math.abs(dPct) > MF_TOL * 0.6 ? 'warn' : 'ok';
    return { id: m.id, term: t.id, t, name: m.name, factor: last, ref, drift: dPct, pts, st, last: pts[n - 1].at, next: pts[n - 1].at + 14 * 1440 };
  }));
}
// API 653: external inspection at most every 5 years, internal every 10 years (simulated last dates per tank)
export const API653 = { ext: 5, int: 10 };
export function tankInspections(t) {
  return cached('api653:' + t.id, () => t.tanks.map(k => {
    const r = seeded(`api653:${t.id}:${k.id}`), yr = 365.25 * 1440;
    const extAt = NOW - (r() < 0.008 ? 5.02 + r() * 0.2 : r() * 4.97) * yr, intAt = NOW - (r() < 0.006 ? 10.02 + r() * 0.2 : r() * 9.95) * yr;
    const wo = MAINT.find(w => w.term === t.id && w.kind === 'tank' && w.asset === k.id && w.state !== 'Completed');
    let extDue = extAt + API653.ext * yr, intDue = wo ? (wo.state === 'In progress' ? NOW : wo.start) : intAt + API653.int * yr;
    const first = Math.min(extDue, intDue), days = (first - NOW) / 1440;
    const st = wo && wo.state === 'In progress' ? 'active' : days < 0 ? 'crit' : days < 90 ? 'warn' : 'ok';
    return { id: k.id, term: t.id, t, code: k.code, extAt, intAt, extDue, intDue, first, days, wo, st, kind: extDue <= intDue ? 'External' : 'Internal' };
  }).sort((a, b) => a.first - b.first));
}
export const PERMIT_TYPES = ['Hot work', 'Cold work', 'Confined space entry', 'Working at height', 'Electrical isolation', 'Excavation'];
export function permits(t) {
  return cached('ptw:' + t.id, () => {
    const d = today(t.tz), r = seeded(`ptw:${t.id}:${d}`), size = clamp(t.tanks.length / 12, 0.5, 3), out = []; let n = 0;
    const add = (type, where, why) => out.push({ id: `PTW-${t.id}-${pad(d % 100)}${pad(++n)}`, type, where, why, issued: NOW - Math.round(r() * 300), until: NOW + 60 + Math.round(r() * 480) });
    MAINT.filter(w => w.term === t.id && w.state === 'In progress').forEach(w => {
      if (w.kind === 'tank') { add('Confined space entry', w.asset, w.scope); add('Hot work', w.asset, w.scope); add('Working at height', w.asset, 'Scaffold for ' + w.scope.toLowerCase()); }
      else { add('Electrical isolation', w.asset, w.scope); add('Cold work', w.asset, w.scope); }
    });
    const k = () => t.tanks[Math.floor(r() * t.tanks.length)].id;
    const pool = [['Cold work', () => k(), 'Valve gland repacking'], ['Cold work', () => 'Gantry', 'Loading arm swivel inspection'], ['Hot work', () => 'Pipe rack', 'Pipe support welding'], ['Working at height', () => k(), 'Roof seal and gauge hatch check'],
      ['Electrical isolation', () => 'MCC room', 'Motor terminal inspection'], ['Excavation', () => 'Tank farm', 'Cathodic protection anode check'], ['Cold work', () => 'Fire water', 'Hydrant valve service'], ['Working at height', () => 'Gantry', 'Canopy light replacement']];
    const m = Math.round(size * (1 + r() * 2.4));
    for (let i = 0; i < m; i++) { const [type, w, why] = pool[Math.floor(r() * pool.length)]; add(type, w(), why); }
    return out;
  });
}
const NM = ['Truck moved off before the earthing clamp was removed', 'Dropped spanner from the gantry walkway', 'Slip on spilled product at a loading bay', 'Hose left across the walkway during a transfer',
  'Driver used a mobile phone inside the loading area', 'Tank gauge hatch found open after dipping', 'Unannounced contractor vehicle in the tank farm', 'Wrong valve opened during a line-up, caught at the check',
  'Fire extinguisher found out of date at a bay', 'Scaffold tag missing at a work site', 'Overfill alarm acknowledged without a check of the level', 'Pump started with the suction valve part closed'];
export function nearMisses(t) {
  return cached('nm:' + t.id, () => {
    const t0 = today(t.tz), size = clamp(t.tanks.length / 14, 0.4, 2.5), months = [], list = [];
    const mOf = d => { const x = local(noonOf(d, t.tz), t.tz); return x.getUTCFullYear() * 12 + x.getUTCMonth(); }, m0 = mOf(t0);
    for (let k = 11; k >= 0; k--) months.push({ m: m0 - k, label: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][((m0 - k) % 12 + 12) % 12], n: 0 });
    for (let d = t0 - 364; d <= t0; d++) { const r = seeded(`nm:${t.id}:${d}`); if (r() < 0.07 * size) { const mi = months.findIndex(x => x.m === mOf(d)); if (mi >= 0) months[mi].n++; list.push({ day: d, date: dateOf(d, t.tz), what: NM[Math.floor(r() * NM.length)], where: r() < 0.5 ? 'Gantry' : r() < 0.5 ? 'Tank farm' : t.marine ? 'Jetty' : 'Pump house', closed: d < t0 - 10 || r() < 0.5 }); } }
    const r = seeded(`lti:${t.id}`), ltiDays = Math.round(140 + r() * 2400) + (t0 - 20790);
    return { months, list: list.reverse(), year: list.length, ltiDays: Math.max(0, ltiDays), ltiSince: dateOf(t0 - ltiDays, t.tz) };
  });
}
export function equipmentModel(ids = null) {
  return cached(`eq:${ids ? ids.join(',') : '*'}`, () => {
    const ts = TERMINALS.filter(t => !ids || ids.includes(t.id));
    const P = ts.flatMap(t => pumps(t)), Mt = ts.flatMap(t => meters(t)), K = ts.flatMap(t => tankInspections(t)), W = ts.flatMap(t => permits(t)), N = ts.map(t => ({ t, ...nearMisses(t) }));
    const byType = PERMIT_TYPES.map(k => ({ k, n: W.filter(w => w.type === k).length }));
    const months = N[0] ? N[0].months.map((m, i) => ({ ...m, n: sum(N, x => x.months[i].n) })) : [];
    return { terms: ts, pumps: P.sort((a, b) => b.week - a.week), meters: Mt.sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift)), tanks: K.sort((a, b) => a.first - b.first), permits: W, byType, near: N, months,
      watch: P.filter(p => p.st === 'warn' || p.st === 'crit'), drifting: Mt.filter(m => m.st !== 'ok'), due: K.filter(k => k.st === 'warn' || k.st === 'crit'), overdue: K.filter(k => k.st === 'crit'),
      ltiMin: N.slice().sort((a, b) => a.ltiDays - b.ltiDays)[0] };
  });
}

// ── 11. Energy and emissions ──────────────────────────────────────────────
// grid emission factors (kg CO₂e per kWh, PLN systems, round figures) and gas-fired steam for heating
const GRID = { JAMALI: 0.87, SUM: 0.80, SUL: 0.62, PAP: 0.71 };
const gridOf = t => t.lon > 130 ? 'PAP' : t.lon > 117 ? 'SUL' : t.lat > -5.5 && t.lon < 106 ? 'SUM' : 'JAMALI';
export const EF_HEAT = 0.23; // kg CO₂e per kWh of steam (natural gas at 88 % boiler efficiency)
export const VRU_RATE = 1.1; // litres of liquid recovered per kL of gasoline loaded
export function energyHistory(t, days = 30) {
  return cached(`en:${t.id}:${days}`, () => {
    const rows = history(t, days), ef = GRID[gridOf(t)], gasShare = t.superhub ? 0 : sum(t.tanks.filter(k => prod(k.code).fam === 'Gasoline'), k => k.nominal) / Math.max(1, sum(t.tanks, k => k.nominal));
    const spec = t.superhub ? 0 : /Aviation/.test(t.kind) ? 0.92 : t.pipeOut ? 1.8 : 0.48, hasVru = !!t.truck && !t.superhub;
    const U = t.superhub && HUB.state && HUB.state.utilities, t0 = today(t.tz);
    return rows.map(r => {
      const rr = seeded(`en:${t.id}:${r.day}`), thr = r.rec + r.dis;
      let pumps, lighting, heating, other;
      if (t.superhub) {
        // the superhub runs from its own utilities: power for the filling lines, warehouse and pumps, steam for heated tanks and blending
        const mw = r.day === t0 && U ? U.power.mw : 4.3 + rr() * 1.2, steam = r.day === t0 && U ? U.steam.demand : 4.6 + rr() * 1.8, elec = mw * 1000 * 24;
        pumps = elec * 0.17; lighting = elec * 0.06; other = elec - pumps - lighting; heating = steam * 0.72 * 1000 * 24;
      } else {
        pumps = thr * spec * (0.92 + rr() * 0.16) + (hasVru ? 75 * (14 + rr() * 6) : 0);
        lighting = (180 + t.tanks.length * 14) * (0.95 + rr() * 0.1);
        other = (90 + t.tanks.length * 6) * (0.9 + rr() * 0.2); heating = 0;
      }
      const elec = pumps + lighting + other, co2 = (elec * ef + heating * EF_HEAT) / 1000; // tonnes
      const vru = hasVru ? r.dis * gasShare * VRU_RATE / 1000 * (0.93 + rr() * 0.1) : 0; // kL recovered
      return { day: r.day, date: r.date, thr, pumps, lighting, heating, other, elec, heat: heating, kwh: elec + heating, co2, perKl: thr ? co2 * 1000 / thr : 0, vru, ef };
    });
  });
}
export function energyModel(days = 30, ids = null) {
  return cached(`em:${days}:${ids ? ids.join(',') : '*'}`, () => {
    const ts = TERMINALS.filter(t => !ids || ids.includes(t.id));
    const tot = rows => { const o = { thr: 0, pumps: 0, lighting: 0, heating: 0, other: 0, elec: 0, kwh: 0, co2: 0, vru: 0 }; rows.forEach(r => { for (const k in o) o[k] += r[k]; }); o.perKl = o.thr ? o.co2 * 1000 / o.thr : 0; return o; };
    const per = ts.map(t => { const rows = energyHistory(t, days), prev = tot(energyHistory(t, days * 2).slice(0, days)); return { t, rows, ...tot(rows), prevPerKl: prev.perKl, vruOn: rows.some(r => r.vru > 0) }; }).sort((a, b) => b.perKl - a.perKl);
    const net = per[0].rows.map((r, i) => { const row = { date: r.date, day: r.day }; ['thr', 'pumps', 'lighting', 'heating', 'other', 'elec', 'kwh', 'co2', 'vru'].forEach(k => { row[k] = sum(per, p => p.rows[i][k]); }); row.perKl = row.thr ? row.co2 * 1000 / row.thr : 0; return row; });
    const T = tot(net), prevT = tot(ts.flatMap(t => energyHistory(t, days * 2).slice(0, days)));
    return { days, terms: per, net, tot: T, prevPerKl: prevT.perKl };
  });
}

// ── 8. Quality trends: per-batch results and statistical process control ──
// properties tested per product family, with target, spread and specification (simulated, close to Indonesian specs)
const PROPS = {
  dens: { label: 'Density at 15 °C', unit: 'kg/m³', dp: 1, method: 'ASTM D4052' },
  ron: { label: 'Research octane number', unit: 'RON', dp: 1, method: 'ASTM D2699' },
  sul: { label: 'Sulphur', unit: 'mg/kg', dp: 0, method: 'ASTM D5453' },
  flash: { label: 'Flash point', unit: '°C', dp: 1, method: 'ASTM D93' },
  cet: { label: 'Cetane number', unit: '', dp: 1, method: 'ASTM D613' },
  frz: { label: 'Freezing point', unit: '°C', dp: 1, method: 'ASTM D5972' },
  kv: { label: 'Viscosity', unit: 'cSt', dp: 2, method: 'ASTM D445' },
};
const RON_OF = { R90: 90, R92: 92, R95: 95, R98: 98 };
function propsFor(code) {
  const p = prod(code), dens = p.dens || 850, fam = p.fam;
  if (fam === 'Gasoline') return [
    { k: 'dens', target: dens, sd: 0.9, lo: 715, hi: 770 },
    { k: 'ron', target: RON_OF[code] + 0.6, sd: 0.14, lo: RON_OF[code] },
    { k: 'sul', target: code === 'R90' ? 240 : code === 'R92' ? 31 : 18, sd: code === 'R90' ? 22 : 3, hi: code === 'R90' ? 500 : 50 }];
  if (fam === 'Diesel') return [
    { k: 'dens', target: dens, sd: 1.0, lo: code === 'B40' ? 840 : 815, hi: code === 'B40' ? 870 : 860 },
    { k: 'flash', target: code === 'B40' ? 63 : 66, sd: 1.8, lo: code === 'B40' ? 52 : 55 },
    { k: 'cet', target: code === 'B40' ? 51.6 : 53.4, sd: 0.5, lo: code === 'B40' ? 48 : 51 },
    { k: 'sul', target: code === 'B40' ? 1150 : 32, sd: code === 'B40' ? 80 : 3, hi: code === 'B40' ? 2500 : 50 }];
  if (fam === 'Aviation') return [
    { k: 'dens', target: dens, sd: 0.9, lo: 775, hi: 840 },
    { k: 'flash', target: 43.5, sd: 1.1, lo: 38 },
    { k: 'frz', target: -51.4, sd: 0.8, hi: -47 },
    { k: 'sul', target: 860, sd: 90, hi: 3000 }];
  if (p.lube) { const kv = viscSpec(code); return [
    { k: 'kv', ...kv }, { k: 'flash', target: /Base oil/.test(fam || '') ? 214 : 228, sd: 3.5, lo: 200 }, { k: 'dens', target: dens, sd: 0.8, lo: dens - 12, hi: dens + 12 }]; }
  return [{ k: 'dens', target: dens, sd: 1, lo: dens - 15, hi: dens + 15 }];
}
// lubricant viscosity: SAE J300 bands at 100 °C, ISO VG ±10 % at 40 °C, base oils by their grade
const SAE = { 20: [6.9, 9.3], 30: [9.3, 12.5], 40: [12.5, 16.3], 50: [16.3, 21.9], 60: [21.9, 26.1] };
const BASEOIL = { 'G1-SN150': [40, 28, 34], 'G1-SN500': [40, 90, 105], 'G1-BS150': [100, 29, 33], 'G2-150N': [40, 28, 33], 'G2-600N': [40, 104, 118], 'G3-4': [100, 3.9, 4.4], 'G3-6': [100, 5.6, 6.2] };
function viscSpec(code) {
  const g = prod(code).grade || '', b = BASEOIL[code];
  if (b) return { at: b[0], lo: b[1], hi: b[2], target: (b[1] + b[2]) / 2, sd: (b[2] - b[1]) / 9 };
  let m = g.match(/ISO VG (\d+)/); if (m) { const n = +m[1]; return { at: 40, lo: n * 0.9, hi: n * 1.1, target: n * 1.01, sd: n * 0.018 }; }
  m = g.match(/SAE (?:\d+W-)?(\d+)$/); if (m && SAE[m[1]]) { const [lo, hi] = SAE[m[1]]; return { at: 100, lo, hi, target: lo + (hi - lo) * 0.52, sd: (hi - lo) / 10 }; }
  return { at: 100, lo: 4.1, hi: 7, target: 5.8, sd: 0.22 };
}
// which products each site trends: fuel terminals all of theirs; the superhub its six largest oil grades and two base oils
function trendCodes(t) {
  if (!t.superhub) return [...new Set(t.tanks.filter(k => k.kind === 'product').map(k => k.code))];
  const by = {}; t.tanks.forEach(k => { const p = prod(k.code); if (k.kind === 'product' && p.lube && /SAE \d|ISO VG/.test(p.grade || '')) by[k.code] = (by[k.code] || 0) + (k.vol || 0); });
  return [...Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]), 'G1-SN150', 'G2-150N'];
}
// Western Electric style rules for an individuals chart: beyond 3σ, and 7 in a row on one side of the centre line
// The centre line is the average of the batches shown and sigma comes from the average moving range (MR̄ / 1.128), the usual
// individuals chart; a shift late in the series barely moves either, so it still stands out.
export function spc(vals) {
  const n = vals.length, mean = n ? sum(vals) / n : 0;
  const mr = vals.slice(1).map((v, i) => Math.abs(v - vals[i])), mrBar = mr.length ? sum(mr) / mr.length : 0, sigma = Math.max(mrBar / 1.128, 1e-6);
  const ucl = mean + 3 * sigma, lcl = mean - 3 * sigma, flags = [];
  vals.forEach((v, i) => { if (v > ucl || v < lcl) flags.push({ i, rule: 'beyond' }); });
  let run = 0, side = 0;
  vals.forEach((v, i) => { const s = v > mean ? 1 : v < mean ? -1 : 0; if (s && s === side) run++; else { side = s; run = s ? 1 : 0; } if (run >= 7) flags.push({ i, rule: 'run', side }); });
  return { mean, sigma, ucl, lcl, mrBar, flags };
}
// the terminal and product whose density drifts today: always at least one drifting series in the network
const forcedOf = d => { const ts = fuelTerms(); return ts[d % ts.length].id; };
export function qualityTrends(t) {
  return cached('qt:' + t.id, () => {
    const t0 = today(t.tz), forced = !t.superhub && forcedOf(t0) === t.id;
    return trendCodes(t).map((code, ci) => {
      const P = prod(code), freq = t.superhub ? 0.42 : clamp(t.tanks.filter(k => k.code === code).length * 0.16, 0.38, 0.75);
      // batches made over the last 60 days (receipts and blends); today's only once its hour has passed
      const batches = []; let seq = 0;
      for (let d = t0 - 59; d <= t0; d++) { const r = sr(`qtb:${t.id}:${code}:${d}`); if (r() > freq) continue; const at = noonOf(d, t.tz) - 720 + Math.round((5 + r() * 16) * 60); if (at > NOW - 60) continue;
        const src = t.superhub ? (code.startsWith('G') ? 'Ship receipt' : 'Blend') : t.blend && t.blend.products.includes(code) && r() < 0.45 ? 'Blend' : t.marine && r() < 0.6 ? 'Ship receipt' : t.pipeIn ? 'Pipeline receipt' : 'Road receipt';
        const tanks = t.tanks.filter(k => k.code === code), k = tanks[Math.floor(r() * tanks.length)] || {};
        const dd = local(noonOf(d, t.tz), t.tz), yymm = String(dd.getUTCFullYear()).slice(2) + pad(dd.getUTCMonth() + 1);
        batches.push({ day: d, at, date: dateOf(d, t.tz), src, tank: k.id || '—', batch: src === 'Blend' ? `BLD-${t.id}-${yymm}-${pad(++seq)}` : `${t.id}-${P.short.replace(/[^A-Z0-9.]/gi, '').slice(0, 6)}-${yymm}-${pad(100 + (++seq))}` }); }
      const live = SAMPLES.filter(s => s.term === t.id && s.code === code && s.at != null && s.at <= NOW);
      const props = propsFor(code).map((S, pi) => {
        const meta = PROPS[S.k], key = `${t.id}:${code}:${S.k}`, rd = seeded(`qtd:${key}:${t0}`);
        // the terminal's own level: centred on this run's laboratory results where there are any, else a small seeded offset
        // (passing results only, and never so far that the history itself sits near a specification limit: a failed result stays an outlier)
        const lv = live.map(s => s.tests.find(q => typeof q.result === 'number' && q.status !== 'Failed' && sameProp(q.prop, S.k))).filter(Boolean).map(q => q.result);
        let off = lv.length ? sum(lv) / lv.length - S.target : gauss(seeded(`qto:${key}`)) * S.sd * 0.6;
        if (S.lo != null) off = Math.max(off, S.lo + 3 * S.sd - S.target); if (S.hi != null) off = Math.min(off, S.hi - 3 * S.sd - S.target);
        // drift: a shift of the last batches to one side, or one batch far out; forced for one density series a day
        let drift = rd() < 0.05 ? (rd() < 0.6 ? 'shift' : 'spike') : null; if (forced && ci === 0 && pi === 0) drift = 'shift';
        const dir = rd() < 0.5 ? -1 : 1, n = batches.length, sh = 7 + Math.floor(rd() * 3), sp = n - 1 - Math.floor(rd() * 4);
        const pts = batches.map((b, i) => { const rr = sr(`qtv:${key}:${b.day}:${i}`); let v = S.target + off + gauss(rr) * S.sd;
          if (drift === 'shift' && i >= n - sh) v += dir * S.sd * (1.5 + rr() * 0.6); if (drift === 'spike' && i === sp) v += dir * S.sd * (3.6 + rr());
          return { ...b, v: round(v, meta.dp) }; });
        // the live laboratory results of this run join the chart as the latest batches
        live.forEach(s => { const x = s.tests.find(q => typeof q.result === 'number' && sameProp(q.prop, S.k)); if (x) pts.push({ day: today(t.tz), at: s.at, date: dateOf(dayNo(s.at, t.tz), t.tz), src: 'Laboratory', tank: s.link && s.link.id || '—', batch: s.batch, sample: s.id, v: x.result, live: true }); });
        pts.sort((a, b) => a.at - b.at);
        const C = spc(pts.map(p => p.v)), spec = { lo: S.lo, hi: S.hi };
        const outSpec = pts.map((p, i) => (S.lo != null && p.v < S.lo) || (S.hi != null && p.v > S.hi) ? i : -1).filter(i => i >= 0);
        const recent = Math.max(0, pts.length - RECENT), flagged = C.flags.filter(f => f.i >= recent);
        const st = outSpec.some(i => i >= recent) ? 'crit' : flagged.length ? 'warn' : 'ok';
        return { k: S.k, ...meta, label: S.k === 'kv' ? `Viscosity at ${S.at} °C` : meta.label, spec, pts, ...C, outSpec, st, drifting: st !== 'ok', flagged, why: whyText(C, flagged, outSpec, recent, pts, spec, meta) };
      });
      const st = props.some(p => p.st === 'crit') ? 'crit' : props.some(p => p.st === 'warn') ? 'warn' : 'ok';
      return { id: `${t.id}:${code}`, t, term: t.id, code, label: P.label, color: P.color, props, st, batches: batches.length + live.length };
    });
  });
}
function sameProp(name, k) { const n = name.toLowerCase(); return k === 'dens' ? /density/.test(n) : k === 'ron' ? /octane/.test(n) : k === 'sul' ? /sulphur|sulfur/.test(n) : k === 'flash' ? /flash/.test(n) : k === 'cet' ? /cetane/.test(n) : k === 'frz' ? /freez/.test(n) : /viscosity/.test(n); }
function whyText(C, flagged, outSpec, recent, pts, spec, meta) {
  const o = outSpec.filter(i => i >= recent), run = flagged.filter(f => f.rule === 'run'), beyond = flagged.filter(f => f.rule === 'beyond');
  if (o.length) return `${pts[o[o.length - 1]].batch} is outside the specification`;
  if (run.length) return `7 or more batches in a row ${run[run.length - 1].side > 0 ? 'above' : 'below'} the average`;
  if (beyond.length) return `${pts[beyond[beyond.length - 1].i].batch} is beyond the control limits`;
  return 'In control';
}
export function qualityModel(ids = null) {
  return cached(`qm:${ids ? ids.join(',') : '*'}`, () => {
    const ts = TERMINALS.filter(t => !ids || ids.includes(t.id)), series = ts.flatMap(t => qualityTrends(t));
    const rank = { crit: 0, warn: 1, ok: 2 };
    return { series, drifting: series.filter(s => s.st !== 'ok').sort((a, b) => rank[a.st] - rank[b.st]), outSpec: series.filter(s => s.st === 'crit'), batches: sum(series, s => s.batches) };
  });
}
export const RECENT = 5; // a series is drifting when a rule fires within its last five batches
export const scopeIds = (scope, terminalId) => scope === 'terminal' && term(terminalId) ? [terminalId] : null;
