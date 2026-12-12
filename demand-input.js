// User-provided daily totals stay in this page only. Prepare the whole import
// before replacing any prior series, so a single bad row never partially loads.
import { dayNo } from './sim/clock.js?v=42';

export const DEMAND_DAYS = 84;
export const DEMAND_MAX_BYTES = 5 * 1024 * 1024;
const byTerminal = new WeakMap(), summaries = new WeakMap();

export const demandInfo = D => summaries.get(D.TERMINALS) || null;
export const importedDemand = t => byTerminal.get(t);

export function clearDemand(D) {
  for (const t of D.TERMINALS) byTerminal.delete(t);
  summaries.delete(D.TERMINALS);
  return null;
}

const invalid = (line, message) => { throw new Error('Line ' + line + ' · ' + message); };
const dateLabel = day => new Date(day * 86400000).toISOString().slice(0,10);

export function importDemand(D, text) {
  if (typeof text !== 'string') throw new Error('Choose a UTF-8 demand CSV.');
  if (text.length > DEMAND_MAX_BYTES || new TextEncoder().encode(text).length > DEMAND_MAX_BYTES) {
    throw new Error('The demand CSV exceeds 5 MiB.');
  }
  const sites = new Map(D.TERMINALS.filter(t => !t.superhub).map(t => [t.id, {
    t, today: dayNo(D.NOW, t.tz), grades: new Set(D.coverProducts(t))
  }]));
  const pending = new Map();
  let header = false, line = 0;
  for (const record of text.replace(/\r\n?/g, '\n').split('\n')) {
    line++;
    if (!record.trim()) continue;
    // Identifiers, ISO dates and decimal kL values never contain a comma.
    // Accept standard CSV wrappers, but reject extra columns or folded records.
    const fields = record.split(',',5).map(field => {
      const value = field.trim();
      return /^"[^"]*"$/.test(value) ? value.slice(1,-1).trim() : value;
    });
    if (!header) {
      if (fields.join(',') !== 'date,terminal,grade,kl') invalid(line, 'Expected date,terminal,grade,kl.');
      header = true;
      continue;
    }
    if (fields.length !== 4) invalid(line, 'Expected exactly four columns.');
    const [date,id,code,quantity] = fields;
    const site = sites.get(id);
    if (!site) invalid(line, 'Unknown terminal. Use an uppercase site code.');
    if (!site.grades.has(code)) invalid(line, 'Unknown grade for ' + id + '. Use an uppercase grade code.');
    const day = Date.parse(date + 'T00:00:00Z') / 86400000;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(day) || dateLabel(day) !== date) {
      invalid(line, 'Expected a valid YYYY-MM-DD date.');
    }
    if (day >= site.today) invalid(line, 'Use completed local dates before ' + dateLabel(site.today) + '.');
    const kl = Number(quantity);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(quantity) || !(kl <= Number.MAX_SAFE_INTEGER)) {
      invalid(line, 'Expected a nonnegative quantity in kL.');
    }
    if (!pending.has(site)) pending.set(site,new Map());
    const grades = pending.get(site);
    if (!grades.has(code)) grades.set(code,new Map());
    const days = grades.get(code);
    if (days.has(day)) invalid(line, 'Duplicate daily total for ' + id + ' ' + code + ' on ' + date + '.');
    days.set(day, kl);
  }
  if (!pending.size) throw new Error('No daily demand rows found.');
  let rows = 0, series = 0, ignored = 0, first = Infinity, last = -Infinity;
  for (const [site,grades] of pending) {
    for (const [code,days] of grades) {
      const eligible = [...days].filter(([day]) => day >= site.today-DEMAND_DAYS).sort((a,b)=>a[0]-b[0]);
      if (eligible.length < 28) throw new Error(site.t.id + ' ' + code +
        ' needs 28 or more daily totals in the last 84 completed local days. Found ' + eligible.length + '.');
      grades.set(code,eligible);
      rows += eligible.length;
      series++;
      ignored += days.size - eligible.length;
      first = Math.min(first, eligible[0][0]);
      last = Math.max(last, eligible.at(-1)[0]);
    }
  }
  const info = Object.freeze({ rows, series, first: dateLabel(first), last: dateLabel(last), ignored });
  clearDemand(D);
  for (const [site,grades] of pending) byTerminal.set(site.t,grades);
  summaries.set(D.TERMINALS,info);
  return info;
}
