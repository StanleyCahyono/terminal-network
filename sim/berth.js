// Shared assumptions for simulated port calls. Minutes throughout. No application
// imports here so both the advancing clock and read-only forecasts use the same rules.
export const BERTH_CLEAR = 60;
export const shipCall = tr => !!(tr.vessel && tr.berth && !tr.ext);
export const alongside = tr => tr.state === 'In progress' || tr.state === 'Paused';
export const callKey = tr => [tr.term, tr.vessel, tr.voyage || tr.id, tr.callId || ''].join('|');
export const clearMinutes = tr => Math.max(0, tr.clearMinutes ?? BERTH_CLEAR);
export const byBooking = (x, y) => x.start - y.start || x.id.localeCompare(y.id);

// Overlapping weather, maintenance and scenario closures consume time only once.
export function mergeWindows(windows) {
  const out = [];
  for (const w of windows.filter(x => x.to > x.from).sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && w.from <= last.to) last.to = Math.max(last.to, w.to);
    else out.push({ from: w.from, to: w.to });
  }
  return out;
}

export function workingWindow(earliest, duration, closures = []) {
  let start = earliest, end = start + Math.max(0, duration);
  const pauses = [];
  for (const { from, to } of mergeWindows(closures)) {
    if (to <= start) continue;
    if (from >= end) break;
    if (from <= start) { end += to - start; start = to; }
    else { end += to - from; pauses.push([from, to]); }
  }
  return { start, end, pauses };
}

// The original plan, remaining cargo and meter estimate are independent.
export function workMinutes(tr, now) {
  if (tr.state === 'In progress' && tr.etaMin > now) return tr.etaMin - now;
  const remaining = Math.max(0, tr.planned - (tr.qty ?? tr.recv ?? 0));
  const rate = (alongside(tr) && (tr.flow || tr.lastFlow)) || tr.flow0 || tr.rate || Math.round(tr.planned / 10) || 1000;
  return remaining * 60 / rate;
}
export function berthWindow(tr, now, closures = [], available = -Infinity, delay = 0) {
  const clear = clearMinutes(tr);
  if (tr.state === 'Completed') {
    const end = tr.end ?? tr.start;
    return { start: tr.start, end, free: end + clear, pauses: [], slip: 0 };
  }
  const active = alongside(tr);
  const ready = active ? Math.max(now, tr.state === 'Paused' ? tr.resumeAt ?? now + 60 : now)
    : Math.max(now, tr.start + delay, tr.arrive ?? -Infinity);
  const w = workingWindow(active ? ready : Math.max(ready, available), workMinutes(tr, now), closures);
  if (active && w.start > ready) w.pauses.unshift([ready, w.start]);
  const start = active ? tr.start : w.start;
  return { start, end: w.end, free: w.end + clear, pauses: w.pauses, slip: active ? 0 : start - ready };
}

// Preserve the booked order. A delay holds later calls unless a planner changes
// that order. Actual starts are never rewritten by the projection.
export function berthPlan(transfers, now, closures = () => [], delay = () => 0) {
  const slots = new Map(), free = new Map();
  const rank = tr => tr.state === 'Completed' ? 0 : alongside(tr) ? 1 : 2;
  const calls = transfers.filter(shipCall).sort((x, y) => rank(x) - rank(y) || byBooking(x, y));
  for (const tr of calls) {
    const k = tr.term + '|' + tr.berth, prev = free.get(k);
    const same = prev && callKey(prev.tr) === callKey(tr);
    const available = prev ? same ? prev.end : prev.free : -Infinity;
    const w = berthWindow(tr, now, closures(tr), available, delay(tr));
    slots.set(tr.id, w);
    if (!prev || w.free > prev.free) free.set(k, { ...w, tr });
  }
  return slots;
}

// Called immediately before a slot starts. Include a completed ship still
// clearing the berth, and a deterministic winner for simultaneous bookings.
export function berthBlocker(tr, transfers, now, closures = []) {
  let block = null;
  for (const x of transfers) {
    if (x === tr || !shipCall(x) || x.term !== tr.term || x.berth !== tr.berth) continue;
    if (!(alongside(x) || x.state === 'Completed' || (x.state === 'Scheduled' && byBooking(x, tr) < 0))) continue;
    const { end } = berthWindow(x, now, closures);
    const free = end + (callKey(x) === callKey(tr) ? 0 : clearMinutes(x));
    if (free > tr.start && free > now && (!block || free > block.free)) block = { tr: x, end, free };
  }
  return block;
}
