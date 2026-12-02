// Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { DIURNAL, NOW, clockMin, day, dayNo, seeded, tm } from './clock.js?v=1';
import { prod, term } from './catalog.js?v=1';
import { TRANSFERS, stock } from './state.js?v=1';
import { BLENDS, EXCEPTIONS, recipeFor } from './records.js?v=1';
import { busy } from './engine.js?v=1';
import { bayDetail, berthDetail, gantryBoard } from './bays.js?v=1';
// ── Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround ─────────────────
// All derived from the live simulation and seeded where the simulation has no history, so every device agrees.
// Demand rates, laytime terms, demurrage rates, loss history and rejection counts are assumptions for the simulation.
export const RECEIPT = tr => tr.marine || tr.type === 'Pipeline receipt' || tr.type === 'Road receipt';
export const DISPATCH = tr => ['Truck dispatch', 'Hydrant dispatch', 'Pipeline dispatch', 'Ship loading', 'Rail loading'].includes(tr.type);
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
  // what-if hooks (sim/scenario.js): o.demandMult scales demand, o.extraDelay(tr, start) delays a receipt in minutes, and
  // o.noDemand(minute) marks hours when trucks cannot load (that demand goes unmet instead of drawing stock)
  const H = o.hours || 72, delays = o.delays || {}, dd = demandDay(t, code) * (o.demandMult || 1), start = sellable(t, code), endM = NOW + H * 60;
  const rels = [], byTank = {};
  TRANSFERS.filter(tr => tr.term === t.id && tr.code === code && RECEIPT(tr) && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(tr.state)).forEach(tr => {
    const delay = delays[tr.id] || 0, rate = tr.state === 'In progress' && tr.flow ? tr.flow : tr.flow0 || (tr.marine ? 1200 : 300);
    const left = tr.state === 'In progress' || tr.state === 'Paused' ? Math.max(0, tr.planned - (tr.qty || tr.recv || 0)) : tr.planned;
    const b0 = (tr.state === 'In progress' ? NOW : Math.max(NOW, tr.start)) + delay + (tr.state === 'Paused' ? 120 : 0), s0 = b0 + (o.extraDelay ? o.extraDelay(tr, b0) || 0 : 0), s1 = s0 + left / rate * 60;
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
  const pts = []; let out = null, low = null, dem = 0, pos = start > 0, heldH = null, unmet = 0;
  for (let h = 0; h <= H; h++) { const m = NOW + h * 60; if (h) { const dh = dd / 24 * DIURNAL[Math.floor(clockMin(m - 60, t.tz) / 60) % 24]; if (o.noDemand && o.noDemand(m)) unmet += dh; else dem += dh; }
    let v = start - dem; rels.forEach(e => { if (!e.draw && e.at <= m) v += e.kl; }); draws.forEach(d => { v -= d.kl * Math.max(0, Math.min(1, (m - d.a) / Math.max(1, d.b - d.a))); });
    pts.push({ h, v }); if (!pos && v > 0) { pos = true; if (start <= 0 && heldH == null) heldH = h; } if (out == null && pos && v <= 0) out = h; if (low == null && pos && v < dd) low = h; }
  const events = rels.map(e => ({ ...e, kl: Math.round(e.kl), h: (e.from - NOW) / 60, rel: isFinite(e.at) && e.at <= endM ? (e.at - NOW) / 60 : null, relAt: isFinite(e.at) ? e.at : null })).sort((a, b) => (a.relAt ?? 1e12) - (b.relAt ?? 1e12));
  return { code, demand: dd, start, days: out != null ? Math.min(start / dd, out / 24) : start / dd, pts, events, stockoutH: out, lowH: low, safety: dd, heldNow: start <= 0, heldH, unmet: Math.round(unmet) };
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
