// UI persistence, icons, charts and the live-flow visual.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { dur, fmt, tm } from './clock.js?v=42';
import { TERMINALS } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { tsum } from './summary.js?v=42';
import { R, fill, pick } from './engine.js?v=42';
// ── UI persistence ─────────────────────────────────────────────────────
export const ui = {
  load(key, def) { try { const v = JSON.parse(localStorage.getItem('tnops:' + key)); return v ? { ...def, ...v } : { ...def }; } catch (e) { return { ...def }; } },
  save(key, obj) { try { localStorage.setItem('tnops:' + key, JSON.stringify(obj)); } catch (e) { } },
};

// ── Icons (simple line glyphs) ─────────────────────────────────────────
export function icons(h) {
  const svg = (kids, s = 16) => h('svg', { width: s, height: s, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block', flex: 'none' }, 'aria-hidden': true }, ...kids);
  const p = d => h('path', { d });
  const c = (cx, cy, r, f) => h('circle', { cx, cy, r, fill: f ? 'currentColor' : 'none' });
  const I = {
    network: svg([c(3.5, 4, 1.6), c(12.5, 4, 1.6), c(8, 12.5, 1.6), p('M5.1 4h5.8M4.4 5.4l2.8 5.6M11.6 5.4l-2.8 5.6')]),
    tank: svg([p('M3 4.5C3 3.4 5.2 2.5 8 2.5s5 .9 5 2v7c0 1.1-2.2 2-5 2s-5-.9-5-2z'), p('M3 4.5c0 1.1 2.2 2 5 2s5-.9 5-2')]),
    transfer: svg([p('M2 5.5h10.5L10 3M14 10.5H3.5L6 13')]),
    blend: svg([p('M6 2v4.2L2.7 12.6a1 1 0 0 0 .9 1.4h8.8a1 1 0 0 0 .9-1.4L10 6.2V2M5 2h6M4.3 10h7.4')]),
    quality: svg([p('M8 1.8l5 2v3.9c0 3-2.1 5.1-5 6.5-2.9-1.4-5-3.5-5-6.5V3.8z'), p('M5.8 8l1.5 1.5 3-3')]),
    schedule: svg([p('M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3M5 9h2M9 9h2M5 11.2h2')]),
    inventory: svg([p('M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h5M5.5 10.5h3')]),
    insights: svg([p('M2.5 13.5h11M4.5 11V8.5M7.5 11V5M10.5 11V7M13 11V3')]),
    reports: svg([p('M4 1.5h5.5l3 3v10H4zM9.5 1.5v3h3M6.2 12V9.5M8.2 12V7.5M10.2 12V10')]),
    whatif: svg([p('M2 12.5c2-5 4-5 6-2.5s4 2.5 6-3'), h('path', { d: 'M2 6.5c2-3 4-3 6-1.5', strokeDasharray: '1.6 1.6' }), p('M11.5 2.5l2 1.8-2 1.8')]),
    maint: svg([p('M10.4 2.3a3.1 3.1 0 0 0-3 4L2.9 10.8a1.5 1.5 0 0 0 2.1 2.1l4.6-4.6a3.1 3.1 0 0 0 4-3l-1.9 1.9-1.9-.4-.4-1.9z')]),
    docs: svg([p('M4 1.5h5.5l3 3v10H4zM9.5 1.5v3h3M6 8h4.5M6 10.5h4.5')]),
    admin: svg([c(8, 5, 2.7), p('M2.8 14c.7-2.6 2.7-4.1 5.2-4.1s4.5 1.5 5.2 4.1')]),
    config: svg([p('M2.5 4h11M2.5 8h11M2.5 12h11'), c(5.5, 4, 1.4, true), c(10.5, 8, 1.4, true), c(6.5, 12, 1.4, true)]),
    search: svg([c(7, 7, 4.5), p('M10.4 10.4L14 14')]),
    bell: svg([p('M4 11V7.2a4 4 0 0 1 8 0V11l1.3 1.3H2.7zM6.6 14h2.8')]),
    phone: svg([h('rect', { x: 4.5, y: 1.5, width: 7, height: 13, rx: 1.4 }), p('M7 12.3h2')]),
    chevD: svg([p('M4 6l4 4 4-4')]), chevR: svg([p('M6 4l4 4-4 4')]), chevL: svg([p('M10 4L6 8l4 4')]), chevU: svg([p('M4 10l4-4 4 4')]),
    close: svg([p('M4 4l8 8M12 4l-8 8')]), check: svg([p('M3 8.5l3 3 7-7')]),
    clock: svg([c(8, 8, 6), p('M8 4.6V8l2.4 1.5')]),
    pause: svg([p('M5.5 3.5v9M10.5 3.5v9')]), play: svg([p('M5 3.2l7.6 4.8L5 12.8z')]),
    lock: svg([p('M4 7.2h8v6.3H4zM5.6 7.2V5.3a2.4 2.4 0 0 1 4.8 0v1.9')]),
    arrowR: svg([p('M2.5 8h11M10 4.5L13.5 8 10 11.5')]),
    moon: svg([p('M13 9.6A5.4 5.4 0 1 1 6.4 3a4.4 4.4 0 0 0 6.6 6.6z')]),
    sun: svg([c(8, 8, 2.8), p('M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1')]),
    menu: svg([p('M2.5 4h11M2.5 8h11M2.5 12h11')]),
    filter: svg([p('M2 3h12L9.5 8.5V13l-3 1.5V8.5z')]),
    trace: svg([c(3.5, 8, 1.6), c(12.5, 3.5, 1.6), c(12.5, 12.5, 1.6), p('M5.1 8h3.4M8.5 3.5v9M8.5 3.5h2.4M8.5 12.5h2.4')]),
    vessel: svg([p('M1.5 10h13l-2 3.5h-9zM4 10V6.5h6V10M6 6.5V4h2')]),
    pump: svg([c(8, 8, 4.5), p('M8 3.5V1.8M12.5 8h1.8M6 8l1.5 1.5L10.5 6')]),
    signal: svg([p('M2.5 13v-1.5M6 13V9.5M9.5 13V7M13 13V4')]),
    grid: svg([p('M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z')]),
    rows: svg([p('M2.5 3.5h11M2.5 6.5h11M2.5 9.5h11M2.5 12.5h11')]),
    schematic: svg([c(4.5, 5, 2.2), c(11.5, 5, 2.2), p('M4.5 7.2V11h7V7.2M8 11v3')]),
    expand: svg([p('M6 3l5 5-5 5')]), collapse: svg([p('M10 3L5 8l5 5')]),
    flask: svg([p('M6 2v4.2L2.7 12.6a1 1 0 0 0 .9 1.4h8.8a1 1 0 0 0 .9-1.4L10 6.2V2M5 2h6')]),
    plus: svg([p('M8 3v10M3 8h10')]), minus: svg([p('M3 8h10')]),
    ext: svg([p('M9 2.5h4.5V7M13.5 2.5L7.5 8.5M12 9.5v4H2.5V4h4')]),
    pin: svg([p('M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 0 0-9 0C3.5 9.8 8 14 8 14z'), c(8, 6.5, 1.6)]),
    unplug: svg([p('M2 14l3.2-3.2M14 2l-3.2 3.2M5.5 7.2l3.3 3.3M7.2 5.5l3.3 3.3M4.4 8.3l3.3 3.3-1.2 1.2a2.3 2.3 0 0 1-3.3-3.3zM8.3 4.4l1.2-1.2a2.3 2.3 0 0 1 3.3 3.3l-1.2 1.2')]),
    eye: svg([p('M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z'), c(8, 8, 2)]),
  };
  const stat = (k, s = 14) => {
    const base = { width: s, height: s, viewBox: '0 0 16 16', style: { display: 'block', flex: 'none' }, 'aria-hidden': true };
    if (k === 'critical') return h('svg', base, h('polygon', { points: '5.3,1.2 10.7,1.2 14.8,5.3 14.8,10.7 10.7,14.8 5.3,14.8 1.2,10.7 1.2,5.3', fill: 'var(--crit)' }), h('path', { d: 'M8 4.4v4.6M8 11.2v.4', stroke: '#fff', strokeWidth: 1.9, strokeLinecap: 'round' }));
    if (k === 'attention') return h('svg', base, h('path', { d: 'M8 1.6l7 12.6H1z', fill: 'var(--warn)', strokeLinejoin: 'round' }), h('path', { d: 'M8 6v3.8M8 11.9v.3', stroke: '#2b2105', strokeWidth: 1.8, strokeLinecap: 'round' }));
    if (k === 'ok') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6.6, fill: 'var(--ok)' }), h('path', { d: 'M5 8.3l2 2 4-4.2', stroke: '#fff', strokeWidth: 1.7, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    if (k === 'info') return h('svg', base, h('rect', { x: 1.8, y: 1.8, width: 12.4, height: 12.4, rx: 2, fill: 'var(--info)' }), h('path', { d: 'M8 7.2v4.4M8 4.7v.3', stroke: '#fff', strokeWidth: 1.8, strokeLinecap: 'round' }));
    if (k === 'hold') return h('svg', base, h('rect', { x: 2, y: 2, width: 12, height: 12, rx: 1.5, fill: 'none', stroke: 'var(--ink2)', strokeWidth: 1.4 }), h('path', { d: 'M6.3 5.2v5.6M9.7 5.2v5.6', stroke: 'var(--ink2)', strokeWidth: 1.6, strokeLinecap: 'round' }));
    if (k === 'pending') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6, fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.4, strokeDasharray: '2.2 1.8' }));
    if (k === 'active') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 6, fill: 'none', stroke: 'var(--acc)', strokeWidth: 1.4 }), h('path', { d: 'M6.3 5.3l4.2 2.7-4.2 2.7z', fill: 'var(--acc)' }));
    if (k === 'off') return h('svg', base, h('circle', { cx: 8, cy: 8, r: 5.8, fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.4 }), h('path', { d: 'M4 12L12 4', stroke: 'var(--ink3)', strokeWidth: 1.4 }));
    return h('svg', base, h('circle', { cx: 8, cy: 8, r: 3.2, fill: 'var(--ink3)' }));
  };
  I.st = {}; ['critical', 'attention', 'ok', 'info', 'hold', 'pending', 'active', 'off', 'idle'].forEach(k => { I.st[k] = stat(k); });
  return I;
}
// maps any status string to a status icon kind
export function statKind(s) {
  if (!s) return 'idle';
  const x = s.toLowerCase();
  if (/critical|fail|comms lost|fault|closed|disconnected/.test(x)) return x.includes('fault') || x.includes('comms') ? 'attention' : 'critical';
  if (/attention|restricted|paused|delayed|missing|high level|stale|water/.test(x)) return 'attention';
  if (/hold/.test(x)) return 'hold';
  if (/awaiting|pending|scheduled|draft|settling/.test(x)) return 'pending';
  if (/progress|receiving|dispatching|blending|running/.test(x)) return 'active';
  if (/out of service|maintenance|offline/.test(x)) return 'off';
  if (/released|passed|operating|in service|completed|ok|accepted|resolved|verified|received/.test(x)) return 'ok';
  return 'idle';
}

// ── Charts (React elements built from data) ────────────────────────────
export function spark(h, vals, o = {}) {
  const w = o.w || 80, ht = o.h || 22; const v = vals.filter(x => x != null);
  if (!v.length) return null;
  const mn = Math.min(...v), mx = Math.max(...v), rg = mx - mn || 1;
  const pts = vals.map((y, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(ht - 2 - (y - mn) / rg * (ht - 4)).toFixed(1)}`).join(' ');
  return h('svg', { width: w, height: ht, viewBox: `0 0 ${w} ${ht}`, style: { display: 'block', overflow: 'visible' }, 'aria-hidden': true },
    h('polyline', { points: pts, fill: 'none', stroke: o.color || 'var(--ink2)', strokeWidth: 1.25, strokeLinejoin: 'round' }),
    h('circle', { cx: w, cy: ht - 2 - (v[v.length - 1] - mn) / rg * (ht - 4), r: 1.8, fill: o.color || 'var(--ink2)' }));
}
// line chart with hover. series: [{pts:[{t,v}], color, label, unit, dp, dash, area}]
export function lineChart(h, o) {
  const W = o.w || 640, H = o.h || 180, L = o.l ?? 48, R = o.r ?? 14, T = 12, B = 24;
  const xs = o.series.flatMap(s => s.pts.map(p => p.t));
  const x0 = o.x0 ?? Math.min(...xs), x1 = o.x1 ?? Math.max(...xs);
  const vs = o.series.flatMap(s => s.pts.map(p => p.v)).filter(v => v != null);
  let y0 = o.y0 ?? Math.min(...vs), y1 = o.y1 ?? Math.max(...vs); if (o.y0 == null) { const pd = (y1 - y0) * 0.12 || 1; y0 -= pd; y1 += pd; }
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const kids = [];
  const ticks = o.yTicks || 4;
  for (let i = 0; i <= ticks; i++) { const v = y0 + (y1 - y0) * i / ticks; kids.push(h('line', { key: 'g' + i, x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--line2)', strokeWidth: 1 })); kids.push(h('text', { key: 'gt' + i, x: L - 6, y: Y(v) + 3.5, textAnchor: 'end', fontSize: 10, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, fmt(v, o.ydp ?? 0))); }
  (o.bands || []).forEach((b, i) => { const a = X(Math.max(b.a, x0)), z = X(Math.min(b.b ?? x1, x1)); kids.push(h('rect', { key: 'b' + i, x: a, y: T, width: Math.max(0, z - a), height: H - T - B, fill: b.fill || 'var(--warnSoft)' })); if (b.label) kids.push(h('text', { key: 'bt' + i, x: a + 4, y: T + 11, fontSize: 10, fill: 'var(--warnInk)', fontFamily: 'Hanken Grotesk', fontWeight: 500 }, b.label)); });
  (o.refs || []).forEach((r, i) => { kids.push(h('line', { key: 'r' + i, x1: L, x2: W - R, y1: Y(r.v), y2: Y(r.v), stroke: r.color || 'var(--ink3)', strokeDasharray: '4 3', strokeWidth: 1 })); kids.push(h('text', { key: 'rt' + i, x: W - R - 2, y: Y(r.v) - 4, textAnchor: 'end', fontSize: 10, fill: r.color || 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, r.label)); });
  (o.xTicks || []).forEach((t, i) => { kids.push(h('line', { key: 'x' + i, x1: X(t.t), x2: X(t.t), y1: H - B, y2: H - B + 4, stroke: 'var(--line)' })); kids.push(h('text', { key: 'xt' + i, x: X(t.t), y: H - 6, textAnchor: 'middle', fontSize: 10, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, t.label)); });
  kids.push(h('line', { key: 'base', x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: 'var(--line)' }));
  o.series.forEach((s, si) => {
    let d = ''; let pen = false;
    s.pts.forEach(p => { if (p.v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); pen = true; });
    if (s.area && d) { const f = s.pts.filter(p => p.v != null); kids.push(h('path', { key: 'a' + si, d: d + `L${X(f[f.length - 1].t)} ${H - B}L${X(f[0].t)} ${H - B}Z`, fill: s.color, opacity: 0.08 })); }
    kids.push(h('path', { key: 's' + si, d, fill: 'none', stroke: s.color, strokeWidth: s.width || 1.6, strokeDasharray: s.dash, strokeLinejoin: 'round' }));
  });
  (o.gaps || []).forEach((g, i) => { const a = X(g.a), z = X(Math.min(g.b ?? x1, x1)); kids.push(h('rect', { key: 'gp' + i, x: a, y: T, width: Math.max(0, z - a), height: H - T - B, fill: 'url(#hatch)', opacity: 0.9 })); kids.push(h('text', { key: 'gpt' + i, x: Math.min(a + 4, W - R - 60), y: T + 11, fontSize: 10, fill: 'var(--ink2)', fontFamily: 'Hanken Grotesk' }, g.label)); });
  if (o.hover != null) {
    const ht = o.hover; const hx = X(ht);
    kids.push(h('line', { key: 'hv', x1: hx, x2: hx, y1: T, y2: H - B, stroke: 'var(--ink2)', strokeWidth: 1, strokeDasharray: '2 2' }));
    const rows = [];
    o.series.forEach((s, si) => { let best = null; s.pts.forEach(p => { if (best == null || Math.abs(p.t - ht) < Math.abs(best.t - ht)) best = p; }); if (best && best.v != null) { kids.push(h('circle', { key: 'hd' + si, cx: X(best.t), cy: Y(best.v), r: 3, fill: 'var(--surf)', stroke: s.color, strokeWidth: 1.6 })); } rows.push({ s, p: best }); });
    const bw = 172, bh = 22 + rows.length * 15; const bx = hx + 10 + bw > W - R ? hx - 10 - bw : hx + 10;
    kids.push(h('rect', { key: 'tb', x: bx, y: T + 4, width: bw, height: bh, rx: 0, fill: 'var(--surf)', stroke: 'var(--line)' }));
    kids.push(h('text', { key: 'tt', x: bx + 8, y: T + 18, fontSize: 10.5, fill: 'var(--ink3)', fontFamily: 'Hanken Grotesk' }, tm(rows[0].p ? rows[0].p.t : ht, o.tz || 'WIB', { date: true })));
    rows.forEach((r, i) => kids.push(h('text', { key: 'tr' + i, x: bx + 8, y: T + 34 + i * 15, fontSize: 11, fill: 'var(--ink)', fontFamily: 'Hanken Grotesk' }, `${r.s.label}: ${r.p && r.p.v != null ? fmt(r.p.v, r.s.dp ?? 0) + ' ' + r.s.unit : 'Unavailable'}`)));
  }
  const onMove = e => { if (!o.onHover) return; const rc = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - rc.left) / rc.width * W; if (px < L || px > W - R) { o.onHover(null); return; } const t = x0 + (px - L) / (W - L - R) * (x1 - x0); o.onHover(t); };
  return h('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', style: { display: 'block', maxHeight: H * 1.4 }, onMouseMove: onMove, onMouseLeave: () => o.onHover && o.onHover(null), role: 'img', 'aria-label': o.aria || 'Trend chart' },
    h('defs', null, h('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('rect', { width: 6, height: 6, fill: 'var(--surf2)' }), h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'var(--line)', strokeWidth: 2 }))),
    ...kids);
}
export const HATCH = 'repeating-linear-gradient(135deg, var(--holdA) 0 3px, var(--holdB) 3px 6px)';

// ── Live flow: product moving into storage, through blending and out again (shared by the console and the app) ──
export const FLOW_IN = [['sea', 'Sea', 'Ship-to-shore receipts', tr => tr.type === 'Ship-to-shore', 'vessel'], ['pipe', 'Pipeline', 'Pipeline receipts', tr => tr.type === 'Pipeline receipt', 'line'], ['road', 'Road', 'Road tanker receipts', tr => tr.type === 'Road receipt', 'tanker']];
export const FLOW_OUT = [['truck', 'Road', 'Gantry truck loading', tr => tr.type === 'Truck dispatch' || tr.type === 'Rail loading', 'line'], ['air', 'Aviation', 'Hydrant supply to aircraft', tr => tr.type === 'Hydrant dispatch', 'line'], ['pipe', 'Pipeline', 'Pipeline dispatch', tr => tr.type === 'Pipeline dispatch', 'line'], ['sea', 'Sea', 'Ship loading', tr => tr.type === 'Ship loading', 'vessel']];
export const rateOf = tr => (tr.state === 'In progress' ? (tr.flow ?? tr.lastFlow ?? 0) : 0);
export function networkFlow(o = {}) {
  const prods = o.prods || [], terms = o.terms;
  const act = TRANSFERS.filter(tr => tr.active && (!prods.length || prods.includes(tr.code)) && (!terms || terms.includes(tr.term)));
  const lane = ([key, label, long, test, unit]) => { const xs = act.filter(test); const run = xs.filter(tr => rateOf(tr) > 0); return { key, label, long, n: xs.length, run: run.length, rate: run.reduce((a, tr) => a + rateOf(tr), 0), paused: xs.length - run.length, unit, vessels: new Set(xs.map(tr => tr.vessel).filter(Boolean)).size, trucks: xs.reduce((a, tr) => a + (tr.trucksH || 0), 0) }; };
  const inn = FLOW_IN.map(lane), out = FLOW_OUT.map(lane).filter(l => l.key !== 'sea' || l.n);
  const bl = act.filter(tr => /blend/i.test(tr.type));
  let inv = 0, cap = 0; TERMINALS.forEach(t => { if (terms && !terms.includes(t.id)) return; const s = tsum(t, prods); inv += s.inv; cap += s.cap; });
  return { inn, out, inRate: inn.reduce((a, l) => a + l.rate, 0), outRate: out.reduce((a, l) => a + l.rate, 0), blend: { n: bl.length, rate: bl.reduce((a, tr) => a + rateOf(tr), 0) }, inv: o.inv ?? inv, cap: o.cap ?? cap };
}
export const FLOW_CSS = `
.fl{--fl-row:68px;position:relative;display:grid;align-items:center;min-width:0;color:var(--ink)}
.fl-h{grid-template-columns:minmax(150px,1fr) minmax(60px,1.1fr) minmax(220px,1.15fr) minmax(60px,1.1fr) minmax(150px,1fr)}
.fl-v{grid-template-columns:minmax(0,1fr);--fl-row:auto}
.fl-lanes{display:flex;flex-direction:column;min-width:0}
.fl-v .fl-lanes{flex-direction:row;justify-content:space-around}
.fl-lane{all:unset;box-sizing:border-box;height:var(--fl-row);display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;align-items:center;padding:0 10px;border-radius:14px;cursor:pointer;min-width:0;transition:background-color var(--t-med) var(--ease-out),opacity var(--t-med) var(--ease-out)}
.fl-out .fl-lane{grid-template-columns:minmax(0,1fr) 40px;text-align:right}
.fl-out .fl-lane .fl-ic{order:2}
.fl-v .fl-lane{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center;row-gap:6px;height:auto;padding:10px 4px;flex:1 1 0}
.fl-v .fl-out .fl-lane .fl-ic{order:0}
.fl-lane:hover{background:var(--fl-hover)}
.fl-lane:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.fl-lane[data-idle="true"]{opacity:.5}
.fl-ic{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--fl-node);color:var(--ink);box-shadow:inset 0 0 0 1px var(--fl-ring)}
.fl-lane[data-on="true"] .fl-ic{color:var(--fl-c);box-shadow:inset 0 0 0 1.5px var(--fl-c)}
.fl-v1{display:block;font-size:22px;font-weight:300;letter-spacing:-.02em;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap}
.fl-v1 small{font-size:12px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:4px}
.fl-v2{display:block;font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px}
.fl-v .fl-v1{font-size:19px}.fl-v .fl-v2{font-size:11.5px;max-width:100%}
.fl-pipes{display:block;width:100%;overflow:visible}
.fl-pipe{fill:none;stroke:var(--fl-track);vector-effect:non-scaling-stroke;stroke-linecap:round}
.fl-dots{fill:none;stroke:var(--fl-c);vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-dasharray:0 22;animation:flrun linear infinite}
@keyframes flrun{to{stroke-dashoffset:-44}}
.fl-core{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px 20px;border-radius:24px;background:var(--fl-core);box-shadow:inset 0 0 0 1px var(--fl-ring);text-align:center;min-width:0;transition:box-shadow var(--t-med) var(--ease-out),background-color var(--t-med) var(--ease-out)}
.fl-core:hover{box-shadow:inset 0 0 0 1px var(--ink3)}
.fl-core:focus-visible{outline:2px solid var(--acc);outline-offset:3px}
.fl-k{font-size:12.5px;color:var(--ink3)}
.fl-big{font-size:clamp(30px,3.1vw,44px);font-weight:300;letter-spacing:-.035em;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}
.fl-big small{font-size:15px;font-weight:500;letter-spacing:0;color:var(--ink3);margin-left:6px}
.fl-batt{position:relative;width:100%;max-width:240px;height:12px;border-radius:99px;background:var(--fl-track);overflow:hidden}
.fl-batt i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:var(--ink);transition:width .6s var(--ease-out)}
.fl-meta{display:flex;gap:6px 14px;flex-wrap:wrap;justify-content:center;font-size:12.5px;color:var(--ink2);font-variant-numeric:tabular-nums}
.fl-meta b{font-weight:500;color:var(--ink)}
.fl-loop{display:inline-flex;align-items:center;gap:6px;color:var(--ink2)}
.fl-loop svg{animation:flspin 6s linear infinite}
@keyframes flspin{to{transform:rotate(360deg)}}
.fl-tot{position:absolute;bottom:-4px;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums;letter-spacing:.01em}
.fl-tot b{font-weight:500;color:var(--ink);font-size:13px}
.fl-v .fl-tot{position:static;text-align:center;padding:2px 0}
`;
export function flowStage(h, f, o = {}) {
  const vert = !!o.vertical, pick = o.onPick || (() => {}), wrap = (kids, s = 22) => h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, ...kids.map((d, i) => h('path', { key: i, d })));
  const ICON = {
    sea: wrap(['M3 16l1.6 3.2c.3.5.8.8 1.4.8h12c.6 0 1.1-.3 1.4-.8L21 16H3z', 'M6 16V11h12v5', 'M9 11V7h4l2 4', 'M3 22c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1']),
    pipe: wrap(['M2 9h7a3 3 0 0 1 3 3v0a3 3 0 0 0 3 3h7', 'M2 6v6M22 12v6', 'M6 7.5v3M18 13.5v3']),
    road: wrap(['M2 7h11v9H2z', 'M13 10h4l3 3v3h-7', 'M5.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M4.5 10.5h6']),
    truck: wrap(['M2 7h11v9H2z', 'M13 10h4l3 3v3h-7', 'M5.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16.5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z']),
    air: wrap(['M10.5 21l1.5-1.5 1.5 1.5', 'M12 19.5V14l8 3v-2l-8-5V4.5a1.5 1.5 0 0 0-3 0V10l-8 5v2l8-3', 'M12 4.5v15']),
    loop: wrap(['M20 12a8 8 0 0 1-14.3 4.9', 'M4 12A8 8 0 0 1 18.3 7.1', 'M18.5 3v4.2h-4.2', 'M5.5 21v-4.2h4.2'], 16),
  };
  const fmtR = v => fmt(Math.round(v));
  const maxR = Math.max(1, ...f.inn.map(l => l.rate), ...f.out.map(l => l.rate));
  const sub = (l, dir) => !l.n ? 'Idle' : l.unit === 'vessel' ? `${l.vessels} vessel${l.vessels === 1 ? '' : 's'}${l.paused ? ` · ${l.paused} paused` : ''}` : l.key === 'truck' ? `${l.n} bay lines · ≈ ${Math.round(l.trucks)} trucks/h` : `${l.n} ${l.unit === 'tanker' ? 'tanker' : 'line'}${l.n === 1 ? '' : 's'}${l.paused ? ` · ${l.paused} paused` : ''}`;
  const laneEl = (l, dir) => h('button', { key: l.key, type: 'button', className: 'fl-lane', 'data-on': l.rate > 0 ? 'true' : 'false', 'data-idle': l.n ? 'false' : 'true', style: { '--fl-c': dir === 'in' ? 'var(--fl-in)' : 'var(--fl-out)' }, onClick: () => pick(dir, l.key), 'aria-label': `${l.long}: ${fmtR(l.rate)} kilolitres per hour, ${sub(l, dir)}` },
    h('span', { className: 'fl-ic' }, ICON[dir === 'out' && l.key === 'sea' ? 'sea' : l.key === 'truck' ? 'truck' : l.key]),
    h('span', { style: { minWidth: 0, maxWidth: '100%' } }, h('span', { className: 'fl-v1' }, l.n ? fmtR(l.rate) : '—', l.n ? h('small', null, 'kL/h') : null), h('span', { className: 'fl-v2' }, `${l.label} · ${sub(l, dir)}`)));
  // pipes: one curve per lane from its node to the core; stroke width follows the lane's share of the largest flow, the pulses' speed its rate
  const pipes = (lanes, dir) => {
    const n = lanes.length, H = 100, W = 100;
    return h('svg', { className: 'fl-pipes', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': true, style: vert ? { height: 64 } : { height: `calc(var(--fl-row) * ${n})` } },
      ...lanes.flatMap((l, i) => {
        const a = (i + 0.5) / n * 100, mid = 50;
        const d = vert ? (dir === 'in' ? `M${a} 0 C${a} 50 ${mid} 50 ${mid} 100` : `M${mid} 0 C${mid} 50 ${a} 50 ${a} 100`) : (dir === 'in' ? `M0 ${a} C50 ${a} 50 ${mid} 100 ${mid}` : `M0 ${mid} C50 ${mid} 50 ${a} 100 ${a}`);
        const w = l.rate > 0 ? 2 + 7 * Math.sqrt(l.rate / maxR) : 1.5, dur = l.rate > 0 ? Math.max(0.7, Math.min(4.5, 2600 / l.rate)) : 0;
        return [h('path', { key: 'p' + l.key, className: 'fl-pipe', d, style: { strokeWidth: w, opacity: l.n ? 1 : .5 } }),
          l.rate > 0 ? h('path', { key: 'd' + l.key, className: 'fl-dots', d, style: { strokeWidth: Math.max(3, w - 1.5), '--fl-c': dir === 'in' ? 'var(--fl-in)' : 'var(--fl-out)', animationDuration: dur + 's' } }) : null];
      }));
  };
  const fill = f.cap ? f.inv / f.cap : 0;
  const core = h('button', { type: 'button', className: 'fl-core', onClick: () => pick('core'), 'aria-label': `In storage: ${fmtR(f.inv)} kilolitres, ${Math.round(fill * 100)} percent of capacity` },
    h('span', { className: 'fl-k' }, o.coreLabel || 'In storage'),
    h('span', { className: 'fl-big' }, fmtR(f.inv), h('small', null, 'kL')),
    h('span', { className: 'fl-batt', role: 'presentation' }, h('i', { style: { width: (fill * 100).toFixed(1) + '%' } })),
    h('span', { className: 'fl-meta' }, h('span', null, h('b', null, Math.round(fill * 100) + '%'), ' of capacity'), h('span', { className: 'fl-loop' }, f.blend.n ? ICON.loop : null, h('span', null, f.blend.n ? h('b', null, fmtR(f.blend.rate)) : 'No', f.blend.n ? ' kL/h blending' : ' blends running'))));
  const net = f.inRate - f.outRate;
  const totIn = h('span', { className: 'fl-tot', style: vert ? null : { left: 10 } }, 'In ', h('b', null, fmtR(f.inRate)), ' kL/h');
  const totOut = h('span', { className: 'fl-tot', style: vert ? null : { right: 10 } }, 'Out ', h('b', null, fmtR(f.outRate)), ' kL/h · net ', h('b', null, (net >= 0 ? '+' : '−') + fmtR(Math.abs(net))));
  return h('div', { className: 'fl ' + (vert ? 'fl-v' : 'fl-h'), role: 'group', 'aria-label': 'Live product flow' },
    h('style', null, FLOW_CSS),
    vert ? totIn : null,
    h('div', { className: 'fl-lanes fl-in' }, ...f.inn.map(l => laneEl(l, 'in'))),
    pipes(f.inn, 'in'), core, pipes(f.out, 'out'),
    h('div', { className: 'fl-lanes fl-out' }, ...f.out.map(l => laneEl(l, 'out'))),
    vert ? totOut : null, vert ? null : totIn, vert ? null : totOut);
}
