// Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { BASE, DIURNAL, LATE, NOW, clockMin, dayNo, dur, seeded, tm, zone } from './clock.js?v=42';
import { recordAccrual } from './settlements.js?v=42';
import { TERMINALS, prod, term } from './catalog.js?v=42';
import { TRANSFERS, stock } from './state.js?v=42';
import { BLENDS, EXCEPTIONS, SAMPLES, MAINT, recipeFor } from './records.js?v=42';
import { berthDetail } from './bays.js?v=42';
import { dispatchPerformance, dispatchJourney } from './dispatch.js?v=42';
import { alongside, berthPlan, berthWindow, callKey, clearMinutes, mergeWindows, shipCall, workingWindow, workMinutes } from './berth.js?v=42';
import { berthClosures } from './weather.js?v=42';
import { statement, signedDays, profile, prior } from './books.js?v=42';
// ── Insights: stock cover and stock-out forecast, demurrage, losses and gains, truck turnaround ─────────────────
// All derived from the live simulation and seeded where the simulation has no history, so every device agrees.
// Demand rates, laytime terms, demurrage rates, loss history and rejection counts are assumptions for the simulation.
export const RECEIPT = tr => tr.marine || tr.type === 'Pipeline receipt' || tr.type === 'Road receipt';
export const DISPATCH = tr => ['Truck dispatch', 'Hydrant dispatch', 'Pipeline dispatch', 'Ship loading', 'Rail loading'].includes(tr.type);
export const RELEASE_LAG = 6 * 60; // received product is sellable about 6 h after the receipt completes (settling and laboratory release)
export function coverProducts(t) { return [...new Set(t.tanks.filter(k => k.kind === 'product' || /FAME|HEFA/.test(k.code)).map(k => k.code))]; }
// Demand is estimated from completed days. For demonstration terminals without an
// order feed use a stable synthetic series. Neither inventory nor the current pump
// rate feeds back into the estimate. A zero-demand day is a real observation.
const profileSum = DIURNAL.reduce((a, b) => a + b, 0);
const recent = new WeakMap();
function priorDays(t) {
  const today = dayNo(NOW, t.tz), saved = signedDays(t.id);
  const prev = recent.get(t);
  if (prev && prev.today === today && prev.saved === saved) return prev;
  const cap = profile(t), days = [];
  for (let day = today - 29; day < today; day++) {
    const s = saved.get(day);
    const r = s?.report || prior(t, day, cap);
    days.push({ day, dis: r.dis, variance: r.rec + r.dis ? r.lgKl / (r.rec + r.dis) * 100 : 0,
      signed: !!s?.report, tanks: s?.rows || [] });
  }
  const result = { today, saved, cap, days };
  recent.set(t, result);
  return result;
}
export function demandStats(t, code) {
  const today = dayNo(NOW, t.tz);
  const history = (t.demandHistory?.[code] || []).filter(r => Number.isInteger(r.day) && r.day < today &&
    r.day >= today - 28 && Number.isFinite(r.kl) && r.kl >= 0);
  let rows = history, simulatedDays = 0;
  if (!history.length) {
    const { days, cap } = priorDays(t);
    // Site-level historical days lack a product split. Allocate by installed
    // capacity, replacing the estimate with measured tank draws when signed.
    const share = p => t.tanks.reduce((v, k) => v + (k.code === p ? k.moc : 0), 0) / cap;
    let mix = share(code);
    if (code === 'FAME' || code === 'HEFA') {
      mix = (t.blend?.products || []).reduce((v, p) => v + share(p) *
        (recipeFor(t, p)?.comps.find(([c]) => c === code)?.[1] || 0) / 100, 0) || mix;
    }
    rows = days.slice(-28).map(d => {
      const tanks = d.tanks.filter(k => k.code === code && Number.isFinite(k.dis));
      if (!tanks.length) simulatedDays++;
      return { day: d.day, kl: tanks.length ? tanks.reduce((v, k) => v + k.dis, 0) : d.dis * mix };
    });
  }
  const values = rows.map(x => x.kl).sort((a, b) => a - b);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { mean, p90: values[Math.ceil(values.length * 0.9) - 1], n: values.length, demo: simulatedDays > 0, simulatedDays };
}
export function demandDay(t, code) { return demandStats(t, code).mean; }
export function sellable(t, code) {
  return t.tanks.reduce((a, k) => a + (k.code === code ? stock(k).avail : 0), 0);
}
export const CALL_LIVE = ['In progress', 'Paused', 'Scheduled', 'Delayed'];
const activeCall = tr => CALL_LIVE.includes(tr.state);
const remaining = tr => Math.max(0, tr.planned - (tr.qty ?? tr.recv ?? 0));

// Forecast known weather once. Any extra weather scenario is merged with it,
// so replaying the same closure cannot take a second bite out of working time.
function planningSlots(t, o = {}) {
  const terms = TRANSFERS.filter(tr => tr.term === t.id && (activeCall(tr) || tr.state === 'Completed'));
  const weather = t.marine && !t.superhub ? berthClosures(t.id) : [];
  const maintenance = MAINT.filter(w => w.term === t.id && ['Planned', 'In progress'].includes(w.state));
  const windows = tr => [
    ...weather,
    ...maintenance.filter(w => [tr.berth, tr.arm, tr.meter, tr.dst, tr.src].includes(w.asset)).map(w => ({ from: w.start, to: w.end })),
    ...(o.closures || []).filter(w => !w.pipeline && (!w.berth || w.berth === tr.berth))
  ];
  const delay = tr => (o.delays?.all || 0) + (o.delays?.[tr.id] || 0) + (o.extraDelay?.(tr, Math.max(NOW, tr.start)) || 0);
  return berthPlan(terms, NOW, windows, delay);
}

// Hourly uncommitted balance. Bookings replace the corresponding forecast demand
// within each 24 h bucket. Deduct only the part not already reserved on that tank.
export function projection(t, code, o = {}) {
  const H = o.hours || 72, stats = demandStats(t, code), dd = stats.mean * (o.demandMult ?? 1);
  const start = sellable(t, code), endM = NOW + H * 60, slots = planningSlots(t, o);
  const tanks = t.tanks.filter(k => k.code === code), stocks = new Map(tanks.map(k => [k.id, stock(k)]));
  const reserve = new Map(tanks.map(k => [k.id, stocks.get(k.id).reserved]));
  const reserved = [...reserve.values()].reduce((a, b) => a + b, 0);
  const rels = [], byTank = new Map(), draws = [];
  const addReceipt = (e, tank) => {
    const k = tanks.find(x => x.id === tank);
    if (k) {
      const capacity = Math.max(0, stocks.get(k.id).rx - 50);
      e.residual = Math.max(0, e.kl - capacity);
      e.kl = Math.min(e.kl, capacity);
      if (k.q === 'On hold' || k.status === 'Out of service') e.at = Infinity;
    }
    rels.push(e);
    if (e.live && !byTank.has(tank)) byTank.set(tank, e);
  };
  for (const tr of TRANSFERS) {
    if (tr.term !== t.id || tr.code !== code || !activeCall(tr) || !(RECEIPT(tr) || DISPATCH(tr))) continue;
    const live = alongside(tr);
    const ready = tr.state === 'Paused' ? tr.resumeAt ?? NOW + 60 : Math.max(NOW, tr.start);
    const pipe = tr.type === 'Pipeline receipt';
    const w = slots.get(tr.id) || workingWindow(ready, workMinutes(tr, NOW), pipe ? (o.closures || []).filter(c => c.pipeline) : []);
    const from = tr.state === 'Paused' ? Math.max(ready, w.start) : Math.max(NOW, w.start);
    if (DISPATCH(tr)) {
      if (remaining(tr) > 0) draws.push({ id: tr.id, tank: tr.src, from, at: w.end, pauses: w.pauses, kl: remaining(tr),
        kind: 'dispatch', label: tr.vessel || tr.type, truck: tr.type === 'Truck dispatch' });
      continue;
    }
    addReceipt({ at: w.end + (tr.marine || pipe ? RELEASE_LAG : 60), from, kl: remaining(tr),
      label: tr.vessel || tr.type, id: tr.id, kind: tr.marine ? 'ship' : pipe ? 'pipe' : 'road',
      delayable: tr.marine && !live, live }, tr.dst);
  }
  for (const b of BLENDS) {
    if (b.term !== t.id || !['In progress', 'Scheduled'].includes(b.state) || b.start == null) continue;
    const live = b.state === 'In progress', from = Math.max(NOW, b.start);
    const rate = b.comps.reduce((a, c) => a + (c.flow || 0), 0) || b.rate || 500;
    const left = Math.max(0, b.target - b.comps.reduce((a, c) => a + (c.done || 0), 0));
    const at = from + left / rate * 60;
    if (b.code === code) addReceipt({ at: at + RELEASE_LAG, from, kl: left, label: `Blend into ${b.dst}`, id: b.id, kind: 'blend', live }, b.dst);
    for (const c of b.comps.filter(c => c.c === code && c.qty > (c.done || 0))) {
      draws.push({ id: b.id + ':' + c.tank, tank: c.tank, from, at, kl: c.qty - (c.done || 0), kind: 'draw', label: `${prod(b.code).short} blend into ${b.dst}` });
    }
  }
  for (const k of tanks) {
    const st = stocks.get(k.id);
    if (!st.held) continue;
    const released = Math.max(0, st.held - (k.reserved || 0)), e = byTank.get(k.id);
    const sample = SAMPLES.find(s => s.term === t.id && s.batch === k.batch && s.link?.type !== 'transfer' && s.status === 'Failed');
    if (e) {
      if (sample || k.q === 'On hold') e.at = Infinity;
      e.kl += released; e.tank = k.id; continue;
    }
    const due = k.q === 'Awaiting test results' && !sample;
    const at = due ? NOW + 60 * (2 + seeded(`lab:${t.id}:${k.id}:${k.batch || ''}`)() * 4) : Infinity;
    rels.push({ at, from: NOW, kl: released, label: k.id + (due ? ' estimated lab release' : ' on quality hold'), id: 'lab-' + k.id, kind: due ? 'lab' : 'hold' });
  }
  const hours = Array.from({ length: H }, (_, h) => {
    const a = NOW + h * 60, b = a + 60;
    return { a, b, base: dd * DIURNAL[Math.floor(clockMin(a, t.tz) / 60) % 24] / profileSum, known: 0, covered: 0, blocked: 0 };
  });
  for (const d of draws.sort((x, y) => x.from - y.from)) {
    const pauses = d.pauses || [];
    const working = (a, b) => Math.max(0, b - a - pauses.reduce((s, [x, y]) => s + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0));
    const mins = working(d.from, d.at);
    if (!mins) continue;
    let applied = 0;
    for (const h of hours) {
      const kl = d.kl * working(Math.max(d.from, h.a), Math.min(d.at, h.b)) / mins;
      if (!kl) continue;
      h.known += kl;
      if (d.truck && o.noDemand?.(h.b)) { h.blocked += kl; continue; }
      const r = Math.min(reserve.get(d.tank) || 0, kl);
      reserve.set(d.tank, (reserve.get(d.tank) || 0) - r);
      h.covered += r; applied += r;
    }
    rels.push({ ...d, draw: true, kl: -d.kl, reserved: applied });
  }
  const pts = [{ h: 0, v: start }];
  let out = null, low = start > 0 && start < dd ? 0 : null, dem = 0, pos = start > 0, heldH = null, unmet = 0;
  for (let i = 0; i < H; i += 24) {
    const group = hours.slice(i, i + 24);
    const base = group.reduce((s, h) => s + h.base, 0), known = group.reduce((s, h) => s + h.known, 0);
    const residual = base ? Math.max(0, 1 - known / base) : 0;
    for (const h of group) {
      const forecast = h.base * residual, blocked = o.noDemand?.(h.b) ? forecast : 0;
      unmet += h.blocked + blocked;
      dem += forecast - blocked + h.known - h.covered - h.blocked;
      const v = start - dem + rels.reduce((s, e) => s + (!e.draw && e.at <= h.b ? e.kl : 0), 0);
      const hour = pts.length;
      pts.push({ h: hour, v });
      if (!pos && v > 0) { pos = true; heldH = hour; }
      if (out == null && pos && v <= 0) out = hour;
      if (low == null && pos && v < dd) low = hour;
    }
  }
  // The scenario sampler needs exact amounts before events round to whole kL.
  // Keep the same hourly reservation matching, capacity limits and release times.
  if (o.captureSchedule) o.captureSchedule(
    hours.map(h => ({ known: h.known, committed: h.known - h.covered })),
    rels.filter(e => !e.draw && e.kl > 0 && e.at <= endM).map(e => ({
      hour: (e.at - NOW) / 60, kl: e.kl, kind: e.kind, id: e.id, delayable: e.delayable
    }))
  );
  const events = rels.map(e => ({ ...e, kl: Math.round(e.kl), h: (e.from - NOW) / 60, rel: isFinite(e.at) && e.at <= endM ? (e.at - NOW) / 60 : null, relAt: isFinite(e.at) ? e.at : null })).sort((a, b) => (a.relAt ?? 1e12) - (b.relAt ?? 1e12));
  const cover = dd ? start / dd : H / 24;
  return { code, demand: dd, stats, start, reserved, days: out != null ? Math.min(cover, out / 24) : cover, pts, events, stockoutH: out, lowH: low, safety: dd, heldNow: start <= 0, heldH, unmet: Math.round(unmet) };
}
export function stockCover(t) { return coverProducts(t).map(code => { const p = projection(t, code); return { code, prod: prod(code), sellable: p.start, demand: p.demand, days: p.days, stockoutH: p.stockoutH, lowH: p.lowH, heldNow: p.heldNow, heldH: p.heldH }; }); }

// Contract terms are optional. Mark estimated terms as such so an exposure
// cannot be mistaken for a confirmed charge. NOR and commencement differ.
export function callTerms(trs, slots = new Map()) {
  const tr = trs.find(alongside) || trs.find(activeCall) || trs[0], t = term(tr.term);
  const first = [...trs].sort((a, b) => (a.arrive ?? a.start) - (b.arrive ?? b.start))[0];
  const charter = trs.find(x => x.charter)?.charter || {}, r = seeded('dem:' + callKey(first));
  const dwt = berthDetail({ ...first, marine: true })?.ship.dwt ?? 12000;
  const qty = trs.reduce((a, x) => a + x.planned, 0), arrive = first.arrive ?? first.start;
  const rate = charter.usdPerDay ?? Math.round((9000 + dwt * 0.62) * (0.88 + r() * 0.24) / 100) * 100;
  const allowed = charter.laytimeHours ?? Math.round(14 + qty / 2600 + r() * 4);
  const berthAt = Math.min(...trs.map(x => slots.get(x.id)?.start ?? x.start));
  const notice = charter.noticeAt ?? arrive;
  const nor = charter.laytimeStart ?? Math.min(notice + (charter.noticeHours ?? 6) * 60, berthAt);
  const excluded = mergeWindows(charter.excluded || []);
  const expiry = workingWindow(nor, allowed * 60, excluded).end;
  const estimated = charter.usdPerDay == null || charter.laytimeHours == null;
  return { tr, t, dwt, qty, arrive, rate, nor, notice, allowed, expiry, excluded, estimated, charter };
}
function countedHours(c, at) {
  const excluded = c.excluded.reduce((s, w) => s + Math.max(0, Math.min(w.to, at) - Math.max(w.from, c.nor)), 0);
  return Math.max(0, at - c.nor - excluded) / 60;
}
function exposure(c, at) { return Math.max(0, countedHours(c, Math.min(c.usedEnd, at)) - c.allowed) * c.rate / 24; }

// Group parcels, including those already completed during a call. Loading and
// discharge occupy the same berth and are both eligible for a charter charge.
export function demurrage(filterTerm, options = {}) {
  const calls = new Map(), plans = new Map();
  for (const tr of TRANSFERS) {
    if (!(tr.vessel && tr.berth) || (filterTerm && tr.term !== filterTerm)) continue;
    if (!activeCall(tr) && tr.state !== 'Completed') continue;
    const k = callKey(tr);
    if (!calls.has(k)) calls.set(k, []);
    calls.get(k).push(tr);
  }
  const result = [];
  for (const [key, trs] of calls) {
    const completed = trs.every(x => x.state === 'Completed');
    if (completed && !options.includeCompleted) continue;
    if (!options.includeFuture && trs.every(x => (x.arrive ?? x.start) > NOW)) continue;
    const tid = trs[0].term;
    if (!plans.has(tid)) plans.set(tid, options.slots || planningSlots(term(tid)));
    const slots = plans.get(tid), c = callTerms(trs, slots);
    const { tr, t, qty, arrive, rate, nor, allowed, expiry, excluded, estimated, charter } = c;
    const end = Math.max(...trs.map(x => (slots.get(x.id) || berthWindow(x, NOW)).end));
    const usedEnd = charter.stopAt ?? end + (charter.afterTransferMinutes ?? 0);
    const used = countedHours(c, Math.min(NOW, usedEnd)), projUsed = countedHours(c, usedEnd);
    const active = trs.some(alongside), waiting = !active && !completed && arrive <= NOW;
    const ex = EXCEPTIONS.find(e => e.status !== 'Resolved' && e.term === tr.term && (trs.some(x => (e.op || '').includes(x.id)) || (e.op || '').includes(tr.vessel)));
    const occ = TRANSFERS.find(x => x.term === tr.term && x.berth === tr.berth && x.vessel && callKey(x) !== key && alongside(x));
    const st0 = slots.get(tr.id)?.start ?? tr.start;
    const reason = !waiting ? null : ex ? ex.what.split(' — ')[0] : occ ? `${tr.berth} taken by ${occ.vessel}` : st0 > NOW ? `Berthing window ${tm(st0, t.tz)}` : 'Waiting for a berth';
    const accrued = Math.max(0, used - allowed) * rate / 24, projected = Math.max(0, projUsed - allowed) * rate / 24;
    result.push({ id: tr.id, ids: trs.map(x => x.id), key, term: t.id, tName: t.name, tz: t.tz,
      vessel: tr.vessel, voyage: tr.voyage, berth: tr.berth, direction: tr.type === 'Ship loading' ? 'Loading' : 'Discharge',
      codes: [...new Set(trs.map(x => x.code))], code: tr.code, qty, completed, waiting, reason, waitH: waiting ? (NOW - arrive) / 60 : 0,
      state: completed ? 'Completed' : active ? (trs.some(x => x.state === 'In progress') ? 'Alongside' : 'Paused alongside') : waiting ? 'At anchor' : 'Expected',
      arrive, nor, notice: c.notice, allowed, used, projUsed, rate, excluded, expiry, usedEnd, estimated, accrued, projected,
      perHour: rate / 24, over: used > allowed, willOver: projUsed > allowed,
      running: NOW < usedEnd && used >= allowed && !excluded.some(w => w.from <= NOW && NOW < w.to),
      disputed: charter.disputedUSD ?? 0, settled: charter.settledUSD ?? null });
  }
  return result.sort((a, b) => b.projected - a.projected || b.used - a.used);
}

// During startup the simulation may advance before this module is loaded.
// Capture closed calls once, then on actual completions. Scenario reads stay pure.
LATE.captureMarine = tid => {
  for (const c of demurrage(tid, { includeCompleted: true })) {
    if (c.completed && c.usedEnd <= NOW && !term(c.term)?.superhub) recordAccrual(c);
  }
};
if (LATE.HUB) LATE.captureMarine();

// Split elapsed charge by terminal-local day. A closed call stays in its day
// even after it drops off the live alongside list. Null denotes pre-run history.
export function dailyDemurrage(t, day = dayNo(NOW, t.tz)) {
  const today = dayNo(NOW, t.tz);
  if (day < today - 2 || day > today) return null;
  const a = day * 1440 - BASE - zone(t.tz), b = Math.min(NOW, a + 1440);
  const calls = demurrage(t.id, { includeCompleted: true }).filter(c => c.usedEnd > a && c.arrive < b);
  if (day < today && !calls.length) return null;
  return Math.round(calls.reduce((s, c) => s + exposure(c, b) - exposure(c, a), 0));
}
export function berthOccupancy(t) {
  const names = t.marine || [];
  if (!names.length) return null;
  const berths = names.map(name => {
    const windows = TRANSFERS.filter(x => x.term === t.id && x.berth === name && x.vessel &&
      (alongside(x) || x.state === 'Completed')).map(x => ({
      from: Math.max(NOW - 1440, x.start), to: Math.min(NOW, x.end == null ? NOW : x.end + clearMinutes(x))
    }));
    const minutes = mergeWindows(windows).reduce((s, w) => s + w.to - w.from, 0);
    return { name, pct: minutes / 1440 };
  });
  return { berths, pct: berths.reduce((s, b) => s + b.pct, 0) / berths.length };
}

// losses and gains: daily book-to-physical % (30 days, seeded history ending in a live today), marine transport loss per receipt
export const LG_TOL = 0.15, R1_TOL = 0.30;
// bill-of-lading figure for a ship receipt: the loading port's figure differs from the nomination by a small seeded amount (either sign)
export function billOfLading(tr) {
  return tr.billOfLadingKl ?? tr.recon?.rows?.[1]?.[1] ?? Math.round(tr.planned * (1 + 0.0006 + (seeded('bl:' + tr.id)() - 0.5) * 0.0055));
}
// Missing evidence remains missing. A completed transfer is a movement record,
// not an independently measured arrival, meter ticket or closing gauge.
export function cargoReconciliation(tr) {
  const supplied = tr.recon?.rows || [], bill = billOfLading(tr);
  const simulatedBill = tr.billOfLadingKl == null && supplied[1]?.[1] == null;
  const arrival = tr.arrivalKl ?? supplied[2]?.[1] ?? null;
  const meter = tr.meterTicketKl ?? supplied[3]?.[1] ?? null;
  const shore = tr.gaugeKl ?? supplied[4]?.[1] ?? null;
  const tolerance = tr.recon?.tolerancePct ?? R1_TOL;
  const rows = [
    ['Nominated quantity', tr.planned, supplied[0]?.[2] || 'Nomination'],
    ['Bill of lading', bill, simulatedBill ? 'Model estimate' : supplied[1]?.[2] || 'Load port'],
    ['Vessel arrival', arrival, supplied[2]?.[2] || 'Ullage report'],
    ['Shore meter ' + (tr.meter || ''), meter, supplied[3]?.[2] || 'Meter ticket'],
    ['Shore tank ' + tr.dst, shore, supplied[4]?.[2] || 'Closing less opening gauge']
  ];
  const missing = ['arrival ullage', 'meter ticket', 'closing gauge'].filter((_, i) => !Number.isFinite(rows[i + 2][1]));
  if (simulatedBill) missing.unshift('bill of lading');
  const difference = arrival > 0 && shore != null ? shore - arrival : null;
  const pct = difference == null ? null : difference / arrival * 100;
  const short = Math.max(0, tr.shortQty || 0);
  const discrepancy = shore != null && tr.state === 'Completed' && Math.abs(shore - tr.recv) > 0.5;
  const over = pct != null && Math.abs(pct) > tolerance;
  const complete = tr.state === 'Completed' && missing.length === 0 && pct != null;
  const review = (short > 0 && !tr.shortResolved) || over || discrepancy;
  return { rows, simulatedBill, bill, arrival, meter, shore, missing, tolerance, pct, difference, short, discrepancy, over, complete, review };
}
export function lossGain(t) {
  const day0 = dayNo(NOW, t.tz);
  const series = priorDays(t).days.map(x => ({ day: x.day, v: x.variance, estimated: !x.signed }));
  const book = statement(t), thr = book.rec + book.dis;
  const kl = Math.abs(book.variance) < 1e-7 ? 0 : book.variance;
  const today = thr > 0 ? kl / thr * 100 : 0;
  series.push({ day: day0, v: today, estimated: false });
  const marine = TRANSFERS.filter(tr => tr.term === t.id && tr.marine && tr.state === 'Completed').map(tr => {
    const c = cargoReconciliation(tr), bl = c.bill, shore = c.shore ?? tr.recv;
    return { id: tr.id, vessel: tr.vessel, code: tr.code, bl, shore, shortQty: tr.shortQty || 0,
      provisional: !c.complete, r1: bl ? (shore - bl) / bl * 100 : 0 };
  });
  const avg30 = series.reduce((a, x) => a + x.v, 0) / series.length;
  return { series, today, avg30, kl, throughput: thr, over: thr > 0 ? Math.abs(today) > LG_TOL : kl !== 0,
    overDays: series.filter(x => Math.abs(x.v) > LG_TOL).length, marine };
}

// Trucks share the same dispatch tickets as the gantry, map and journeys.
export function truckPerformance(t) { return dispatchPerformance(t); }

// Keep both booked and feasible times. The chart exposes a conflict while the
// forecast propagates delay to the next call, quality release and stock cover.
export function berthEnd(tr) {
  return (planningSlots(term(tr.term)).get(tr.id) || berthWindow(tr, NOW)).end;
}
export function shipSchedule(o = {}) {
  const from = o.from ?? NOW - 1440, to = o.to ?? NOW + 4320;
  const groups = [], conflicts = [], live = [], closed = [];
  for (const t of TERMINALS.filter(t => t.marine?.length && !t.superhub && (!o.term || t.id === o.term))) {
    const slots = planningSlots(t, o), occ = berthOccupancy(t), calls = new Map();
    for (const d of demurrage(t.id, { includeCompleted: true, includeFuture: true, slots })) {
      d.ids.forEach(id => calls.set(id, d));
      if (d.completed) closed.push(d);
      else if (d.arrive <= NOW) live.push(d);
    }
    const closures = berthClosures(t.id).filter(w => w.to > from && w.from < to);
    const berths = t.marine.map(name => {
      const bars = TRANSFERS.filter(tr => tr.term === t.id && tr.berth === name && shipCall(tr) && slots.has(tr.id)).map(tr => {
        const w = slots.get(tr.id), d = calls.get(tr.id), start = alongside(tr) || tr.state === 'Completed' ? tr.start : Math.max(tr.start, NOW);
        const workEnd = Math.max(start + 1, w.end - (w.start - start)), end = workEnd + clearMinutes(tr);
        const arrive = Math.min(tr.arrive ?? start, start);
        const { nor, allowed, expiry, used, projUsed, usedEnd, rate, perHour, accrued, projected, over, willOver, estimated } = d;
        const paused = (tr.pauses || []).map(([a, b]) => [a, b ?? Math.min(NOW, workEnd)]);
        if (!w.slip) paused.push(...w.pauses);
        return { id: tr.id, term: t.id, tz: t.tz, berth: name, vessel: tr.vessel, voyage: tr.voyage, code: tr.code, key: d.key,
          kind: d.direction, state: tr.state, arrive, start, workEnd, end, free: end, feasible: w, shortQty: tr.shortQty || 0,
          qty: tr.planned, done: tr.recv || 0, pct: tr.planned ? Math.min(1, (tr.recv || 0) / tr.planned) : 0, paused,
          reason: d.reason || (tr.state === 'Delayed' ? 'Delayed' : null), conflict: null,
          laytime: { nor, allowed, expiry, used, projUsed, usedEnd, rate, perHour, accrued, projected, over, willOver, estimated } };
      }).filter(b => b.free > from && b.start < to).sort((x, y) => x.start - y.start || x.id.localeCompare(y.id));
      for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
        const a = bars[i], b = bars[j];
        if (a.key === b.key || (a.state === 'Completed' && b.state === 'Completed')) continue;
        const lo = b.start, hi = Math.min(a.end, b.end);
        if (hi - lo < 1 || Math.max(a.end, b.end) <= NOW) continue;
        const both = alongside(a) && alongside(b);
        const cf = { id: a.id + '|' + b.id, term: t.id, tName: t.name, short: t.short || t.name, tz: t.tz,
          berth: name, a: a.id, b: b.id, va: a.vessel, vb: b.vessel, from: lo, to: hi, mins: Math.max(1, Math.round(hi - lo)),
          text: both ? `${a.vessel} and ${b.vessel} are recorded alongside ${name} at the same time.`
            : `${b.vessel} is booked at ${tm(lo, t.tz)}. ${a.vessel} clears ${name} at ${tm(a.feasible.free, t.tz)}.`,
          fix: both ? 'Check actual berth assignments with the marine supervisor.'
            : `Review a start at ${tm(b.feasible.start, t.tz, { date: true })} and finish at ${tm(b.feasible.end, t.tz)}. Estimated call exposure $${Math.round(b.laytime.projected).toLocaleString('en-US')}.` };
        conflicts.push(cf);
        a.conflict ||= cf.id; b.conflict ||= cf.id;
      }
      return { name, bars, closures, occ: occ.berths.find(x => x.name === name)?.pct || 0 };
    });
    groups.push({ term: t.id, tName: t.name, short: t.short || t.name, tz: t.tz, berths, occ: occ.pct });
  }
  const sum = (rows, key) => rows.reduce((n, d) => n + d[key], 0);
  return { from, to, groups, conflicts, totals: { alongside: live.filter(d => !d.waiting).length, anchor: live.filter(d => d.waiting).length,
    accrued: sum(live, 'accrued'), perHour: sum(live.filter(d => d.running), 'perHour'), projected: sum(live, 'projected'),
    over: live.filter(d => d.over).length, closedAccrued: sum(closed, 'accrued') } };
}

export const JOURNEY = [['gate', 'Gate', 'Documents and safety check'], ['wbIn', 'Weighbridge in', 'Tare weight'], ['queue', 'Queue', 'Waiting for a bay'], ['bay', 'Bay', 'Loading'], ['wbOut', 'Weighbridge out', 'Gross weight and seals'], ['exit', 'Exit', 'Delivery note, gate out']];
export function truckJourney(t) { return dispatchJourney(t, JOURNEY); }
