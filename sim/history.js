// Daily history for reports and trends beyond 24 hours.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { BASE, NOW, dayNo, local, seeded, tm, zone } from './clock.js?v=2';
import { TERMINALS } from './catalog.js?v=2';
import { tsum } from './summary.js?v=2';
import { coverProducts, demandDay, demurrage, lossGain, truckPerformance } from './forecast.js?v=2';
// ── Daily history (reports and trends beyond 24 h) ──
// One record per local day for the last N days, ending today with the live figures. Past days are seeded per terminal and
// day, so they are stable for the whole day and the same on every device; closing stock is walked back from today's stock.
export function dailyHistory(t, days = 30) {
  const sm = tsum(t, []), today = dayNo(NOW, t.tz), cap = sm.cap || 1, lg = lossGain(t), demand = coverProducts(t).reduce((a, c) => a + demandDay(t, c), 0);
  const tp = truckPerformance(t), dem = demurrage(t.id), rows = [];
  let close = sm.inv;
  for (let i = 0; i < days; i++) {
    const d = today - i, r = seeded(`hist:${t.id}:${d}`), wk = local((d * 1440) - zone(t.tz) - BASE + 720, t.tz).getUTCDay(), wkF = wk === 0 ? 0.78 : wk === 6 ? 0.9 : 1;
    const dis = Math.round(demand * wkF * (0.86 + r() * 0.26)), base = demand * (0.84 + r() * 0.2), pipe = t.pipeIn && !/Road/.test(t.pipeIn);
    // receipts average the demand: ships arrive in lumps, pipelines run steadily, road tankers top up the rest
    const shipIn = t.marine ? (r() < 0.45 ? Math.round(base * 0.85 / 0.45 * (0.8 + r() * 0.4)) : 0) : 0;
    const pipeIn = pipe ? Math.round(base * (t.marine ? 0 : 0.92) * (0.9 + r() * 0.2)) : 0, roadIn = Math.round(base * (t.marine ? 0.15 : pipe ? 0.08 : 1) * (0.85 + r() * 0.3));
    let ship2 = shipIn, dis2 = dis, rec = shipIn + pipeIn + roadIn;
    const lgPct = (lg.series.find(x => x.day === d) || { v: 0 }).v, lgKl = Math.round((rec + dis) * lgPct / 100);
    let open = close - rec + dis - lgKl;
    // keep the walk back inside a realistic band: a heavier receipt (or dispatch) day explains where the stock came from
    if (open > cap * 0.88) { const x = open - cap * 0.88; ship2 += x; rec += x; open -= x; } else if (open < cap * 0.16) { const x = cap * 0.16 - open; dis2 += x; open += x; }
    ship2 = Math.round(ship2); dis2 = Math.round(dis2); rec = Math.round(rec);
    rows.push({ day: d, date: tm((d * 1440) - zone(t.tz) - BASE + 720, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), open: Math.round(open), rec, dis: dis2, close: Math.round(close), lgKl, lgPct,
      shipIn: ship2, pipeIn, roadIn, ships: shipIn ? 1 + (r() < 0.25 ? 1 : 0) : 0, trucks: t.truck ? Math.round(Math.min(dis2 * 0.8 / 24, t.truck * 1440 / 30 * 0.88) * (0.9 + r() * 0.2)) : 0,
      tat: tp ? Math.round(tp.tat * (0.88 + r() * 0.24)) : null, demurrage: i === 0 ? Math.round(dem.reduce((a, x) => a + x.accrued, 0)) : (t.marine && r() < 0.18 ? Math.round(4000 + r() * 22000) : 0), fill: Math.max(0, Math.min(1, close / cap)) });
    close = open;
  }
  return rows.reverse();
}
export function networkHistory(days = 30, ids) {
  const ts = TERMINALS.filter(t => !t.superhub && (!ids || ids.includes(t.id))), per = ts.map(t => dailyHistory(t, days));
  return per[0].map((_, i) => { const row = { day: per[0][i].day, date: per[0][i].date }; ['open', 'rec', 'dis', 'close', 'lgKl', 'shipIn', 'pipeIn', 'roadIn', 'ships', 'trucks', 'demurrage'].forEach(k => { row[k] = per.reduce((a, h) => a + (h[i][k] || 0), 0); }); row.lgPct = row.rec + row.dis ? row.lgKl / (row.rec + row.dis) * 100 : 0; return row; });
}
