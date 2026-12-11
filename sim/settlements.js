// Voyage-level demurrage register. The original accrual and every subsequent
// dispute or settlement remain separate, immutable entries in the local journal.
import { ANCHOR, BASE } from './clock.js?v=42';
import { archive, archiveRows } from './books.js?v=42';

export const chargeKey = c => c.chargeKey || [ANCHOR, c.key].join('|');
const money = n => Math.round(n * 100) / 100;
const captured = new Set();
const snapshot = c => ({
  chargeKey: chargeKey(c), key: c.key, term: c.term, tName: c.tName, tz: c.tz, id: c.id,
  vessel: c.vessel, voyage: c.voyage, direction: c.direction, berth: c.berth,
  accrued: money(c.accrued), estimated: c.estimated, completed: true,
  used: c.used, allowed: c.allowed, rate: c.rate, disputed: c.disputed, settled: c.settled,
  finished: c.finished ?? Math.round((BASE + c.usedEnd) * 60000)
});

export function recordAccrual(c) {
  if (!c.completed || !(c.accrued > 0)) return;
  const key = chargeKey(c);
  if (captured.has(key)) return;
  if (archive({ id: 'marine-accrual-' + key, type: 'marine.accrual', term: c.term,
    ts: Date.now(), payload: snapshot(c) })) captured.add(key);
}

export function settlementRows(calls) {
  const rows = new Map();
  for (const c of calls.filter(x => x.completed)) {
    const row = snapshot(c);
    rows.set(row.chargeKey, { ...row, current: true, history: [] });
  }
  for (const e of archiveRows()) {
    if (!['marine.accrual', 'marine.settlement'].includes(e.type)) continue;
    const p = e.payload;
    if (!p?.chargeKey || !Number.isFinite(p.accrued)) continue;
    if (!rows.has(p.chargeKey)) rows.set(p.chargeKey, { ...p, current: false, history: [] });
    const r = rows.get(p.chargeKey);
    if (e.type === 'marine.settlement') {
      if (!r.history.length) Object.assign(r, { claimed: p.claimed, disputed: p.disputed, settled: p.settled, version: e.id });
      r.history.push({ ...p, who: e.who, ts: e.ts });
    }
  }
  return [...rows.values()].map(r => {
    r.claimed ??= r.accrued;
    r.settled ??= 0;
    r.disputed ??= 0;
    r.open = money(r.claimed - r.settled);
    return r;
  }).sort((x, y) => y.open - x.open || y.finished - x.finished);
}

export function recordSettlement(row, values, actor) {
  if (!actor?.allowed || !actor.name) throw Error('A shift supervisor must record the decision.');
  const note = String(values.note || '').trim();
  if (note.length < 2 || note.length > 240) throw Error('Enter a decision or document reference.');
  const fields = ['claimed', 'disputed', 'settled'];
  const cents = fields.map(k => {
    const s = String(values[k] ?? '').trim();
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(s)) throw Error('Enter nonnegative USD amounts with up to two decimals.');
    return Math.round(Number(s) * 100);
  });
  const [claim, dispute, settled] = cents;
  if (dispute + settled > claim) throw Error('Disputed and settled amounts together exceed the claim.');
  const last = archiveRows().find(e => e.type === 'marine.settlement' && e.payload?.chargeKey === row.chargeKey);
  if (last?.id !== row.version) throw Error('Another decision was saved. Reopen the call to review it.');
  const ts = Math.max(Date.now(), (last?.ts || 0) + 1);
  const entry = { type: 'marine.settlement', term: row.term, id: 'marine-settlement-' + row.chargeKey + '-' + ts,
    ts, who: actor.name, payload: { ...snapshot(row), claimed: claim / 100, disputed: dispute / 100, settled: settled / 100, note } };
  if (!archive(entry)) throw Error('Local storage unavailable. No decision was saved.');
  return entry;
}
