// Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { DIURNAL, NOW, clockMin, day, dayNo, dur, seeded, tm } from './clock.js?v=2';
import { STOCK_F, TERMINALS, prod, term } from './catalog.js?v=2';
import { TRANSFERS, stock } from './state.js?v=2';
import { BLENDS, EXCEPTIONS, recipeFor } from './records.js?v=2';
import { busy } from './engine.js?v=2';
import { bayDetail, berthDetail, gantryBoard, plate } from './bays.js?v=2';
// ── Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround ─────────────────
// All derived from the live simulation and seeded where the simulation has no history, so every device agrees.
// Demand rates, laytime terms, demurrage rates, loss history and rejection counts are assumptions for the simulation.
export const RECEIPT = tr => tr.marine || tr.type === 'Pipeline receipt' || tr.type === 'Road receipt';
export const DISPATCH = tr => ['Truck dispatch', 'Hydrant dispatch', 'Pipeline dispatch', 'Ship loading', 'Rail loading'].includes(tr.type);
export const RELEASE_LAG = 6 * 60; // received product is sellable about 6 h after the receipt completes (settling and laboratory release)
export function coverProducts(t) { return [...new Set(t.tanks.filter(k => k.kind === 'product' || /FAME|HEFA/.test(k.code)).map(k => k.code))]; }
// daily demand: a stable base for the product at this terminal (terminals plan to hold roughly 4 to 11 days), pulled toward what the outbound lines draw now
const VOL_DEMAND = 0.465; // daily throughput per terminal, about half the earlier volumes
export function demandDay(t, code) {
  const ks = t.tanks.filter(k => k.code === code && k.status !== 'Out of service'), held = ks.reduce((a, k) => a + Math.max(0, k.vol - k.heel), 0), nominal = ks.reduce((a, k) => a + k.nominal, 0);
  const base = Math.max(held / STOCK_F, nominal * 0.35) / (4 + seeded(`dem:${t.id}:${code}`)() * 7) * VOL_DEMAND; // the live draw below already runs at the lower rates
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

// charter terms of one call (all parcels of a vessel at a terminal): demurrage rate a day from the ship's size, notice of readiness
// (six hours after arrival, or berthing if earlier) and the laytime allowed in hours
export function callTerms(trs) {
  const tr = trs.find(x => x.state === 'In progress') || trs[0], t = term(tr.term), r = seeded('dem:' + tr.vessel), b = berthDetail({ ...tr, marine: true }) || { ship: { dwt: 12000 } }, dwt = b.ship.dwt;
  const qty = trs.reduce((a, x) => a + x.planned, 0), arrive = Math.min(...trs.map(x => x.arrive != null ? x.arrive : x.start));
  const rate = Math.round((9000 + dwt * 0.62) * (0.88 + r() * 0.24) / 100) * 100, nor = Math.min(arrive + 360, ...trs.map(x => x.start != null ? x.start : 1e9)), allowed = Math.round(14 + qty / 2600 + r() * 4);
  return { tr, t, dwt, qty, arrive, rate, nor, allowed };
}
// ships at anchor or alongside (all parcels of one call grouped): laytime (from 6 h after notice of readiness, or berthing if earlier) used against allowed,
// demurrage accrued and projected
export function demurrage(filterTerm) {
  const calls = new Map();
  TRANSFERS.filter(tr => tr.marine && tr.arrive != null && tr.arrive <= NOW && (!filterTerm || tr.term === filterTerm) && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(tr.state)).forEach(tr => {
    const k = tr.term + '|' + tr.vessel, c = calls.get(k) || { trs: [] }; c.trs.push(tr); calls.set(k, c); });
  return [...calls.values()].map(({ trs }) => {
    const { tr, t, qty, arrive, rate, nor, allowed } = callTerms(trs);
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
  // wait: the queue is first in, first out at a steady rate, so every truck in one line spends about as long in it as the last
  // to join has still to wait; averaged over the trucks queuing now. Load: the bay cycle of the trucks at the bays now.
  const qs = dets.flatMap(d => { const w = d.queue.reduce((a, q) => Math.max(a, q.wait), 0); return d.queue.map(() => w + 3); }), cyc = g.bays.filter(b => !b.idle && b.cycle && b.phase !== 'Isolated').map(b => b.cycle);
  const wait = qs.length ? qs.reduce((a, x) => a + x, 0) / qs.length : 0;
  const busy = Math.max(1, g.bays.filter(b => !b.idle && b.phase !== 'Isolated').length), load = cyc.length ? cyc.reduce((a, x) => a + x, 0) / cyc.length : g.trucksH > 0.5 ? Math.max(18, Math.min(55, busy * 60 / g.trucksH - 5)) : 30;
  const gate = Math.round(6 + seeded('gate:' + t.id)() * 8), hourly = g.hourly;
  const util = Math.min(1, hourly.reduce((a, x) => a + x.n, 0) * (load + 5) / (t.truck * 1440)), day = dayNo(NOW, t.tz);
  const rr = seeded(`rej:${t.id}:${day}`), hrs = clockMin(NOW, t.tz) / 1440, reasons = [['Seal number mismatch', 0.9], ['Overfill probe or earthing fault', 0.7], ['Loading order not valid', 0.6], ['Driver induction expired', 0.4]].map(([k, w]) => ({ k, n: Math.floor(rr() * 3 * w * (0.4 + hrs)) }));
  const loaded = g.today, pending = g.queue + Math.round(rr() * t.truck * 2), issued = loaded + pending + reasons.reduce((a, x) => a + x.n, 0);
  return { tat: Math.round(wait) + Math.round(load) + gate, wait: Math.round(wait), load: Math.round(load), gate, util, busyNow: g.busy, trucksH: g.trucksH, today: loaded, queue: g.queue, hourly, rejects: reasons, rejected: reasons.reduce((a, x) => a + x.n, 0), dos: { issued, loaded, pending } };
}

// ── Ship schedule: every berth as a timeline of calls, with laytime, demurrage and berth conflicts ─────────────────
// One bar per ship transfer at a berth (discharges and loadings): arrival at anchorage, alongside from start to completion
// (actual, live estimate or planned), laytime allowed against used, demurrage accrued live. Two calls whose time alongside
// overlaps at the same berth are a berth conflict, unless both are already history.
export const CALL_LIVE = ['In progress', 'Paused', 'Scheduled', 'Delayed'];
export function berthEnd(tr) {
  if (tr.state === 'Completed') return tr.end != null ? tr.end : tr.start;
  const left = Math.max(0, tr.planned - (tr.qty || tr.recv || 0)), rate0 = tr.flow0 || Math.round(tr.planned / 10) || 1000;
  if (tr.state === 'In progress') return tr.etaMin != null ? tr.etaMin : NOW + left / Math.max(100, tr.lastFlow || rate0) * 60; // meter offline: from tank gauging
  if (tr.state === 'Paused') return Math.max(NOW, tr.resumeAt != null ? tr.resumeAt : NOW + 60) + left / rate0 * 60;
  return Math.max(tr.start, NOW) + tr.planned / rate0 * 60;
}
export function shipSchedule(o = {}) {
  const from = o.from != null ? o.from : NOW - 1440, to = o.to != null ? o.to : NOW + 4320;
  const dem = new Map(); demurrage(o.term).forEach(d => d.ids.forEach(id => dem.set(id, d)));
  const groups = [], conflicts = [];
  TERMINALS.filter(t => t.marine && t.marine.length && !t.superhub && (!o.term || t.id === o.term)).forEach(t => {
    const occ = berthOccupancy(t), berths = t.marine.map(name => {
      const bars = TRANSFERS.filter(tr => tr.term === t.id && tr.berth === name && tr.vessel && !tr.ext && (tr.state === 'Completed' || CALL_LIVE.includes(tr.state))).map(tr => {
        const start = tr.state === 'Delayed' || tr.state === 'Scheduled' ? Math.max(tr.start, NOW) : tr.start, end = Math.max(start + 30, berthEnd(tr)), arrive = Math.min(tr.arrive != null ? tr.arrive : start, start);
        const d = dem.get(tr.id), c = callTerms([tr]), nor = d ? d.nor : c.nor, allowed = d ? d.allowed : c.allowed, rate = d ? d.rate : c.rate;
        const usedEnd = d ? nor + d.projUsed * 60 : end + 120, used = d ? d.used : tr.state === 'Completed' ? (usedEnd - nor) / 60 : Math.max(0, (NOW - nor) / 60), projUsed = Math.max(used, (usedEnd - nor) / 60);
        return { id: tr.id, term: t.id, tz: t.tz, berth: name, vessel: tr.vessel, voyage: tr.voyage, code: tr.code, kind: tr.marine ? 'Discharge' : 'Loading', state: tr.state, arrive, start, end, qty: tr.planned, done: tr.recv || 0, pct: tr.planned ? Math.min(1, (tr.recv || 0) / tr.planned) : 0,
          paused: (tr.pauses || []).map(([a, b]) => [a, b == null ? Math.min(NOW, end) : b]), reason: d && d.waiting ? d.reason : tr.state === 'Delayed' ? 'Delayed' : null,
          laytime: { nor, allowed, expiry: nor + allowed * 60, used, projUsed, usedEnd, rate, perHour: rate / 24, accrued: Math.max(0, used - allowed) * rate / 24, projected: Math.max(0, projUsed - allowed) * rate / 24, over: used > allowed, willOver: projUsed > allowed },
          conflict: null };
      }).filter(b => b.end > from && b.arrive < to).sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));
      for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
        const a = bars[i], b = bars[j], lo = Math.max(a.start, b.start), hi = Math.min(a.end, b.end);
        if (hi - lo < 1 || Math.max(a.end, b.end) <= NOW || (a.state === 'Completed' && b.state === 'Completed')) continue;
        const along = x => x.state === 'In progress' || x.state === 'Paused', both = along(a) && along(b), free = a.end + 60;
        const cf = { id: `${a.id}|${b.id}`, term: t.id, tName: t.name, short: t.short || t.name, tz: t.tz, berth: name, a: a.id, b: b.id, va: a.vessel, vb: b.vessel, from: lo, to: hi, mins: Math.round(hi - lo),
          text: both ? `${a.vessel} and ${b.vessel} are both booked alongside ${name} until ${tm(hi, t.tz)}.` : `${b.vessel} is planned alongside ${name} from ${tm(b.start, t.tz, { date: true })}, before ${a.vessel} finishes at ${tm(a.end, t.tz, { date: true })}.`,
          fix: `Hold ${b.vessel} at anchor until ${tm(free, t.tz, { date: true })}${b.state === 'Scheduled' || b.state === 'Delayed' ? ` (${dur(free - b.start)} later than planned)` : ''}, or move it to another berth.` };
        conflicts.push(cf); a.conflict = a.conflict || cf.id; b.conflict = b.conflict || cf.id;
      }
      return { name, bars, occ: occ ? (occ.berths.find(x => x.name === name) || {}).pct || 0 : 0 };
    });
    groups.push({ term: t.id, tName: t.name, short: t.short || t.name, tz: t.tz, berths, occ: occ ? occ.pct : 0 });
  });
  const live = [...new Map([...dem.values()].filter(d => !term(d.term).superhub).map(d => [d.id, d])).values()];
  return { from, to, groups, conflicts, totals: { alongside: live.filter(d => !d.waiting).length, anchor: live.filter(d => d.waiting).length, accrued: live.reduce((a, d) => a + d.accrued, 0), perHour: live.filter(d => d.over).reduce((a, d) => a + d.perHour, 0), projected: live.reduce((a, d) => a + d.projected, 0), over: live.filter(d => d.over).length } };
}

// ── Truck journey: gate → weighbridge in → queue → bay → weighbridge out → exit ─────────────────
// Bay and queue are the gantry model's own trucks. The other stages hold the trucks that entered them within their average
// time at the gantry's live rate (one truck every 60 / trucks-an-hour minutes, Little's law), seeded by stage and arrival
// number, so every device sees the same plates. The stage times split the turnaround that truckPerformance (Insights) reports.
export const JOURNEY = [['gate', 'Gate', 'Documents and safety check'], ['wbIn', 'Weighbridge in', 'Tare weight'], ['queue', 'Queue', 'Waiting for a bay'], ['bay', 'Bay', 'Loading'], ['wbOut', 'Weighbridge out', 'Gross weight and seals'], ['exit', 'Exit', 'Delivery note, gate out']];
export function truckJourney(t) {
  const g = gantryBoard(t), p = truckPerformance(t); if (!g || !p) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.node === 'gantry' && x.state === 'In progress'), lam = g.trucksH;
  const gIn = Math.round(p.gate * 0.35), wIn = Math.round(p.gate * 0.2), wOut = Math.round(p.gate * 0.25), avg = { gate: gIn, wbIn: wIn, queue: p.wait, bay: p.load, wbOut: wOut, exit: p.gate - gIn - wIn - wOut };
  const fl = trs.reduce((a, x) => a + (x.flow || 0), 0) || 1, codeAt = v => { let acc = 0; for (const x of trs) { acc += (x.flow || 0) / fl; if (v < acc) return x.code; } return trs.length ? trs[trs.length - 1].code : null; };
  const flowStage = key => { // trucks that entered this stage within its average time
    if (!(lam > 0.05) || !trs.length) return [];
    const h = 60 / lam, off = seeded(`${t.id}:jo:${key}`)(), m = avg[key], out = [];
    for (let k = Math.floor(NOW / h - off); out.length < 30 && (k + off) * h > NOW - m; k--) { const rq = seeded(`${t.id}:j:${key}:${k}`); out.push({ plate: plate(t, rq), code: codeAt(rq()), mins: Math.max(0, Math.round(NOW - (k + off) * h)) }); }
    return out;
  };
  // queue: first in, first out, so the front truck has waited longest and the time waited plus the time still to wait is about
  // the same for every truck in one line (truckPerformance averages that); bay: time since the truck pulled in
  const queue = [], bay = [];
  trs.forEach(tr => { const d = bayDetail(tr), wmax = d.queue.reduce((a, q) => Math.max(a, q.wait), 0); d.queue.forEach(q => queue.push({ plate: q.plate, code: tr.code, mins: Math.max(1, Math.round(wmax + 3 - q.wait)), next: q.wait })); });
  g.bays.forEach(b => { if (!b.idle && b.truck && b.phase !== 'Isolated') bay.push({ plate: b.truck.plate, code: b.code, mins: b.inBay || 0, bay: b.bay, phase: b.phase }); });
  const list = { queue, bay };
  const stages = JOURNEY.map(([key, label, sub]) => { const ts = (list[key] || flowStage(key)).sort((a, b) => b.mins - a.mins); return { key, label, sub, n: ts.length, avg: avg[key], trucks: ts }; });
  return { stages, total: stages.reduce((a, s) => a + s.avg, 0), tat: p.tat, inside: stages.reduce((a, s) => a + s.n, 0), trucksH: lam, today: g.today, hourly: g.hourly };
}
