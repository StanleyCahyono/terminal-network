// What-if planner: replay the 72-hour stock projection under a scenario and compare it with the plan.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
// A scenario is a list of events, each for one terminal (or the whole network):
//   { type: 'shipDelay', term, tr: transfer id or 'all', hours }   a ship (or every ship due there) arrives late
//   { type: 'berthClosed', term, berth, hours }                     no discharge at that berth for the next hours
//   { type: 'gantryClosed', term, hours }                           trucks cannot load: that demand goes unmet
//   { type: 'pipelineOut', term, hours }                            pipeline receipts stop for the next hours
//   { type: 'demand', term: id or 'all', pct, code? }               demand at pct % of normal (for one product or all)
//   { type: 'weather', term, hours, at? }                           wind or waves close every berth there, from `at` hours
//                                                                     from now (default 0) for `hours`: no berthing or discharge
// Nothing here changes the live simulation: it only re-runs projection() with hooks.
import { NOW, tm } from './clock.js?v=2';
import { TERMINALS, prod, term } from './catalog.js?v=2';
import { TRANSFERS } from './state.js?v=2';
import { coverProducts, projection } from './forecast.js?v=2';
import { forecastClosures } from './world.js?v=2';

export const SCENARIO_TYPES = [
  { type: 'shipDelay', label: 'Ship arrives late', unit: 'h late', hours: [6, 12, 24, 48] },
  { type: 'berthClosed', label: 'Berth closed', unit: 'h closed', hours: [6, 12, 24, 48] },
  { type: 'gantryClosed', label: 'Gantry out of service', unit: 'h out', hours: [2, 6, 12, 24] },
  { type: 'pipelineOut', label: 'Pipeline outage', unit: 'h out', hours: [6, 12, 24, 48] },
  { type: 'demand', label: 'Demand change', unit: '% of normal', pcts: [70, 85, 115, 130, 150] },
  { type: 'weather', label: 'Weather closes the berths', unit: 'h closed', hours: [6, 12, 18, 24, 48] },
];
// ready-made scenarios for the console and the app
export function scenarioPresets() {
  const ship = TRANSFERS.find(x => x.marine && ['Scheduled', 'Delayed'].includes(x.state) && term(x.term) && !term(x.term).superhub);
  const pipe = TERMINALS.find(t => !t.superhub && /Pipeline/.test(t.pipeIn || ''));
  const gty = TERMINALS.find(t => !t.superhub && t.truck >= 6) || TERMINALS.find(t => t.truck);
  const berthT = TERMINALS.find(t => !t.superhub && t.marine && t.marine.length > 1) || TERMINALS.find(t => t.marine);
  const wx = forecastClosures(NOW, 48);
  return [
    ship && { id: 'late', label: `${ship.vessel} 24 h late`, events: [{ type: 'shipDelay', term: ship.term, tr: ship.id, hours: 24 }] },
    berthT && { id: 'berth', label: `${berthT.short || berthT.name} ${berthT.marine[0]} closed 24 h`, events: [{ type: 'berthClosed', term: berthT.id, berth: berthT.marine[0], hours: 24 }] },
    gty && { id: 'gantry', label: `${gty.short || gty.name} gantry down 6 h`, events: [{ type: 'gantryClosed', term: gty.id, hours: 6 }] },
    pipe && { id: 'pipe', label: `${pipe.short || pipe.name} pipeline out 24 h`, events: [{ type: 'pipelineOut', term: pipe.id, hours: 24 }] },
    { id: 'surge', label: 'Network demand +30 %', events: [{ type: 'demand', term: 'all', pct: 130 }] },
    { id: 'storm', label: 'Storm: every ship 12 h late', events: TERMINALS.filter(t => t.marine && !t.superhub).map(t => ({ type: 'shipDelay', term: t.id, tr: 'all', hours: 12 })) },
    // a storm front over the Java Sea: wind and waves close the berths of every marine terminal on Java's north coast and in Lampung for 18 hours
    { id: 'front', label: 'Storm front over the Java Sea', events: TERMINALS.filter(t => t.marine && t.marine.length && !t.superhub && t.lon > 104.5 && t.lon < 115 && t.lat < -5).map(t => ({ type: 'weather', term: t.id, hours: 18 })) },
    // the closures the weather model forecasts for the next two days (sim/world.js), as a scenario
    wx.length && { id: 'forecast', label: wx.length === 1 ? `Forecast: ${term(wx[0].term).short || term(wx[0].term).name} berths closed by weather` : `Forecast weather closures at ${new Set(wx.map(c => c.term)).size} terminals`, events: wx.map(c => ({ type: 'weather', term: c.term, at: Math.round((c.from - NOW) / 60 * 10) / 10, hours: Math.max(1, Math.round((c.to - c.from) / 60)) })) },
  ].filter(Boolean);
}
// a short sentence for one event
export function describeEvent(e) {
  const t = e.term === 'all' ? null : term(e.term), where = t ? (t.short || t.name) : 'the network';
  if (e.type === 'shipDelay') { const tr = e.tr && e.tr !== 'all' ? TRANSFERS.find(x => x.id === e.tr) : null; return tr ? `${tr.vessel} ${e.hours} h late at ${where}` : `Every ship due at ${where} ${e.hours} h late`; }
  if (e.type === 'berthClosed') return `${where} ${e.berth} closed for ${e.hours} h`;
  if (e.type === 'gantryClosed') return `${where} gantry out of service for ${e.hours} h`;
  if (e.type === 'pipelineOut') return `${where} pipeline receipts stopped for ${e.hours} h`;
  if (e.type === 'demand') return `${e.code ? prod(e.code).label + ' d' : 'D'}emand at ${where} at ${e.pct} % of normal`;
  if (e.type === 'weather') return `Wind and waves close ${where} berths for ${e.hours} h${e.at > 0 ? ` from ${tm(NOW + e.at * 60, t ? t.tz : 'WIB')}` : ''}`;
  return e.type;
}
// projection options for one terminal and product under a scenario
function hooks(events, t, code) {
  const ev = events.filter(e => e.term === t.id || (e.type === 'demand' && e.term === 'all'));
  if (!ev.length) return null;
  let demandMult = 1; const gates = [], closes = [];
  ev.forEach(e => {
    if (e.type === 'demand' && (!e.code || e.code === code)) demandMult *= (e.pct || 100) / 100;
    if (e.type === 'gantryClosed' && t.truck) closes.push(NOW + e.hours * 60);
    if (e.type === 'shipDelay') gates.push((tr, s0) => tr.marine && (e.tr === 'all' || e.tr === tr.id) && tr.state !== 'In progress' ? e.hours * 60 : 0);
    if (e.type === 'berthClosed') gates.push((tr, s0) => tr.marine && tr.berth === e.berth ? Math.max(0, NOW + e.hours * 60 - s0) : 0);
    if (e.type === 'pipelineOut') gates.push((tr, s0) => tr.type === 'Pipeline receipt' ? Math.max(0, NOW + e.hours * 60 - s0) : 0);
    if (e.type === 'weather') { const a = NOW + (e.at || 0) * 60, b = a + e.hours * 60; gates.push((tr, s0) => tr.marine && s0 >= a - 1 && s0 < b ? b - s0 : 0); }
  });
  const until = closes.length ? Math.max(...closes) : null;
  return { demandMult, extraDelay: gates.length ? (tr, s0) => gates.reduce((a, g) => a + g(tr, s0 + a), 0) : null, noDemand: until ? m => m <= until : null };
}
// compare the plan with the scenario for every product at every terminal the scenario touches
export function runScenario(events = []) {
  const touched = new Set(events.some(e => e.term === 'all') ? TERMINALS.filter(t => !t.superhub).map(t => t.id) : events.map(e => e.term));
  const rows = [];
  TERMINALS.filter(t => touched.has(t.id) && !t.superhub).forEach(t => coverProducts(t).forEach(code => {
    const o = hooks(events, t, code); if (!o) return;
    const base = projection(t, code), sc = projection(t, code, o);
    const minB = Math.min(...base.pts.map(p => p.v)), minS = Math.min(...sc.pts.map(p => p.v));
    // the largest shortfall against the plan at any hour, and when it happens
    let gap = 0, gapH = null; sc.pts.forEach((p, i) => { const g = base.pts[i].v - p.v; if (g > gap + 0.5) { gap = g; gapH = p.h; } });
    const worse = (sc.stockoutH != null && (base.stockoutH == null || sc.stockoutH < base.stockoutH)) || sc.days < base.days - 0.05 || sc.unmet > 0 || gap > 1;
    const st = sc.stockoutH != null && sc.stockoutH <= 24 ? 'crit' : sc.stockoutH != null || sc.unmet > 0 ? 'warn' : sc.lowH != null ? 'low' : 'ok';
    rows.push({ term: t.id, name: t.name, short: t.short || t.name, tz: t.tz, code, prod: prod(code), base, sc, worse, st,
      dDays: sc.days - base.days, minB, minS, gap: Math.round(gap), gapH, unmet: sc.unmet, newOut: sc.stockoutH != null && base.stockoutH == null });
  }));
  const rank = { crit: 0, warn: 1, low: 2, ok: 3 };
  rows.sort((a, b) => (b.worse - a.worse) || rank[a.st] - rank[b.st] || (a.sc.stockoutH ?? 1e9) - (b.sc.stockoutH ?? 1e9) || b.gap - a.gap || a.dDays - b.dDays);
  const summary = { touched: touched.size, products: rows.length, newStockouts: rows.filter(r => r.newOut).length, worse: rows.filter(r => r.worse).length, unmet: rows.reduce((a, r) => a + r.unmet, 0), earliest: rows.filter(r => r.sc.stockoutH != null).sort((a, b) => a.sc.stockoutH - b.sc.stockoutH)[0] || null };
  return { events, rows, summary, at: NOW };
}
