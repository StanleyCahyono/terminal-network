// Performance and quality trends views: built as React elements from sim/perf.js (P) and data.js (D), shared by the
// console (Performance.dc.html, the Trends tab of Quality.dc.html) and the phone app (app/perf.js).
// Charts are plain SVG with a crosshair or per-mark tooltip. Every figure is simulated; nothing here is plant data.

const cls = (...a) => a.filter(Boolean).join(' ');
const nf = (v, dp = 0) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const sgnN = (v, dp = 0) => (v > 0 ? '+' : v < 0 ? '−' : '±') + nf(Math.abs(v), dp);
export const money = (v, dp) => { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v), s = v < 0 ? '−' : '';
  return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(dp ?? 2)}bn` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(dp ?? (a >= 1e8 ? 0 : 1))}M` : a >= 1e4 ? `${s}$${Math.round(a / 1e3)}k` : `${s}$${nf(a)}`; };
const moneyS = v => (v > 0 ? '+' : '') + money(v);
const perKl = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(2);
export const idr = v => { const a = Math.abs(v); return a >= 1e12 ? `IDR ${(v / 1e12).toFixed(1)} tn` : a >= 1e9 ? `IDR ${(v / 1e9).toFixed(1)} bn` : `IDR ${(v / 1e6).toFixed(0)} M`; };
const mwh = kwh => kwh >= 1e5 ? nf(kwh / 1000) : nf(kwh / 1000, 1);
const pctCh = (a, b) => b ? (a - b) / Math.abs(b) * 100 : 0;
const tName = t => t.short || t.name;
export const PROP_SHORT = { dens: 'Density', ron: 'Octane', sul: 'Sulphur', flash: 'Flash point', cet: 'Cetane', frz: 'Freezing point', kv: 'Viscosity' };
export const ST_WORD = { ok: 'Good', warn: 'Watch', crit: 'Act now', off: 'Out of service', active: 'In progress' };

// ── CSV export (Excel opens it directly) ──
export function downloadCsv(name, rows, toast) {
  const esc = v => v == null ? '' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const csv = '\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n');
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name.replace(/[^\w\- ]+/g, '') + '.csv'; document.body.appendChild(a); a.click(); a.remove(); toast && toast(`${name} downloaded as CSV.`); } catch (e) { toast && toast('The download could not start in this browser.'); }
}
const csvBtn = (h, name, rows, o) => h('button', { type: 'button', className: 'pf-csv', onClick: () => downloadCsv(name, rows(), o.toast), title: `Download ${name.toLowerCase()} as CSV` }, 'Download CSV');

// ── chart primitives ───────────────────────────────────────────────────
function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
  return { ticks: out, step };
}
// x labels: about one every 70 px, always the last
const xLabels = (n, iw) => { const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70)))); const out = []; for (let i = n - 1; i >= 0; i -= every) out.push(i); return out.reverse(); };
function tipBox(h, x, y, W, lines) {
  const right = x > W * 0.6;
  return h('div', { className: 'pf-tip', style: { left: (x + (right ? -12 : 12)) + 'px', top: y + 'px', transform: right ? 'translateX(-100%)' : 'none' } },
    h('b', null, lines[0]), ...lines.slice(1).filter(Boolean).map((l, i) => Array.isArray(l) ? h('span', { key: i, className: 'pf-tl' }, h('i', { style: { background: l[0] } }), l[1]) : h('span', { key: i }, l)));
}
const hoverIdx = (e, W, L, iw, n) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; const i = Math.round((x - L) / iw * (n - 1)); return x < L - 8 || x > L + iw + 8 ? null : Math.max(0, Math.min(n - 1, i)); };
const hoverBar = (e, W, L, iw, n) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; const i = Math.floor((x - L) / iw * n); return i < 0 || i >= n ? null : i; };

// line (and optional area) over days: one series, recessive grid, crosshair tooltip
export function lineChart(h, s) {
  const W = Math.max(260, s.W || 560), H = s.H || 210, L = s.L || 56, R = 14, T = 18, B = 26, iw = W - L - R, ih = H - T - B, n = s.pts.length;
  const vs = s.pts.map(p => p.v).filter(v => v != null), refs = s.refs || [];
  let lo = s.y0 != null ? s.y0 : Math.min(...vs, ...refs.map(r => r.v)), hi = Math.max(...vs, ...refs.map(r => r.v));
  if (s.band) { lo = Math.min(lo, s.band[0]); hi = Math.max(hi, s.band[1]); }
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1; if (s.y0 == null) lo -= pad; hi += pad;
  const { ticks } = niceTicks(lo, hi, s.nTicks || 4), X = i => L + (n > 1 ? i / (n - 1) : 0.5) * iw, Y = v => T + (1 - (v - lo) / (hi - lo)) * ih;
  const line = s.pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('');
  const hiI = s.hi != null && s.hi < n ? s.hi : null, fmt = s.fmt || (v => nf(v));
  const kids = [
    ...(s.zones || []).map((z, i) => h('rect', { key: 'z' + i, x: L, width: iw, y: Y(Math.min(hi, z[1])), height: Math.max(0, Y(Math.max(lo, z[0])) - Y(Math.min(hi, z[1]))), className: 'pf-zone ' + z[2] })),
    s.band ? h('rect', { key: 'band', x: L, width: iw, y: Y(s.band[1]), height: Math.max(0, Y(s.band[0]) - Y(s.band[1])), className: 'pf-band' }) : null,
    ...ticks.filter(v => v >= lo && v <= hi).map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), className: v === 0 ? 'pf-ax0' : 'pf-grid' }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'pf-tk' }, (s.tick || fmt)(v)))),
    s.unit ? h('text', { key: 'u', x: L - 8, y: T - 6, textAnchor: 'end', className: 'pf-tk' }, s.unit) : null,
    ...refs.map((r, i) => h('g', { key: 'r' + i }, h('line', { x1: L, x2: W - R, y1: Y(r.v), y2: Y(r.v), className: 'pf-ref ' + (r.cls || '') }), r.label ? h('text', { x: W - R, y: Y(r.v) - 5, textAnchor: 'end', className: 'pf-tk pf-reft ' + (r.cls || '') }, r.label) : null)),
    s.area ? h('path', { key: 'a', d: line + `L${X(n - 1)} ${Y(Math.max(lo, 0))}L${X(0)} ${Y(Math.max(lo, 0))}Z`, fill: s.color, opacity: 0.12 }) : null,
    h('path', { key: 'l', d: line, fill: 'none', stroke: s.color, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' }),
    ...(s.marks || []).map((m, i) => h('circle', { key: 'm' + i, cx: X(m.i), cy: Y(s.pts[m.i].v), r: 4.5, className: 'pf-mk ' + (m.cls || '') })),
    ...xLabels(n, iw).map(i => h('text', { key: 'x' + i, x: X(i), y: H - 8, textAnchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', className: 'pf-tk' }, s.pts[i].x)),
  ];
  let tip = null;
  if (hiI != null) { const p = s.pts[hiI], x = X(hiI); kids.push(h('line', { key: 'cx', x1: x, x2: x, y1: T, y2: T + ih, className: 'pf-cross' }), h('circle', { key: 'cd', cx: x, cy: Y(p.v), r: 4.5, fill: s.color, className: 'pf-cdot' }));
    tip = tipBox(h, x, T, W, s.tip ? s.tip(hiI) : [p.x, fmt(p.v) + (s.unit ? ' ' + s.unit : '')]); }
  return h('div', { className: 'pf-chart', onPointerMove: s.onHi ? e => s.onHi(hoverIdx(e, W, L, iw, n)) : undefined, onPointerLeave: s.onHi ? () => s.onHi(null) : undefined },
    h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': s.aria }, ...kids.filter(Boolean)), tip);
}
// bars from zero, one per day (values may be negative), per-bar tooltip; or stacked segments when s.series is given
export function barChart(h, s) {
  const W = Math.max(260, s.W || 560), H = s.H || 210, L = s.L || 56, R = 14, T = 18, B = 26, iw = W - L - R, ih = H - T - B, n = s.rows.length;
  const ser = s.series || [{ k: 'v', color: s.color || 'var(--acc)' }];
  const tops = s.rows.map(r => ser.reduce((a, x) => a + Math.max(0, r[x.k] || 0), 0)), bots = s.rows.map(r => ser.reduce((a, x) => a + Math.min(0, r[x.k] || 0), 0));
  let hi = Math.max(0, ...tops), lo = Math.min(0, ...bots); hi += (hi - lo) * 0.06 || 1;
  const { ticks } = niceTicks(lo, hi, 4), Y = v => T + (1 - (v - lo) / (hi - lo)) * ih, slot = iw / n, bw = Math.max(2, Math.min(18, slot * 0.66)), fmt = s.fmt || (v => nf(v));
  const hiI = s.hi != null && s.hi < n ? s.hi : null;
  const kids = [
    ...ticks.filter(v => v >= lo && v <= hi).map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), className: v === 0 ? 'pf-ax0' : 'pf-grid' }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'pf-tk' }, (s.tick || fmt)(v)))),
    s.unit ? h('text', { key: 'u', x: L - 8, y: T - 6, textAnchor: 'end', className: 'pf-tk' }, s.unit) : null,
    hiI != null ? h('rect', { key: 'hb', x: L + hiI * slot, y: T, width: slot, height: ih, className: 'pf-hov' }) : null,
    ...s.rows.flatMap((r, i) => { let up = 0, dn = 0; const x = L + i * slot + (slot - bw) / 2, out = [];
      ser.forEach((x2, si) => { const v = r[x2.k] || 0; if (!v) return; const a = v > 0 ? up : dn, b = a + v; if (v > 0) up = b; else dn = b;
        const y1 = Y(Math.max(a, b)), y2 = Y(Math.min(a, b)), gap = ser.length > 1 && si > 0 && v > 0 ? 1 : 0, hh = Math.max(0.8, y2 - y1 - gap);
        out.push(h('rect', { key: i + ':' + si, x, y: y1, width: bw, height: hh, rx: Math.min(2, bw / 3), fill: x2.color, className: cls('pf-bar', r.dim && 'dim') })); });
      return out; }),
    ...xLabels(n, iw).map(i => h('text', { key: 'x' + i, x: L + i * slot + slot / 2, y: H - 8, textAnchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', className: 'pf-tk' }, s.rows[i].x)),
  ];
  const tip = hiI != null ? tipBox(h, L + hiI * slot + slot / 2, T, W, s.tip ? s.tip(hiI) : [s.rows[hiI].x, fmt(s.rows[hiI].v)]) : null;
  return h('div', { className: 'pf-chart', onPointerMove: s.onHi ? e => s.onHi(hoverBar(e, W, L, iw, n)) : undefined, onPointerLeave: s.onHi ? () => s.onHi(null) : undefined },
    h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': s.aria }, ...kids.filter(Boolean)), tip);
}
// horizontal bars (HTML): label, bar, value; optional click
export function hbars(h, rows, o = {}) {
  const max = Math.max(1e-9, ...rows.map(r => Math.abs(r.v)));
  return h('div', { className: 'pf-hb', role: 'list' }, ...rows.map((r, i) => h(r.on ? 'button' : 'div', { key: r.key || i, type: r.on ? 'button' : undefined, role: 'listitem', className: cls('pf-hbr', r.sel && 'sel'), onClick: r.on || undefined, title: r.title },
    h('span', { className: 'pf-hbl' }, r.sw ? h('i', { style: { background: r.sw } }) : null, h('span', null, r.label)),
    h('span', { className: 'pf-hbt' }, h('i', { style: { width: Math.max(1.5, Math.abs(r.v) / max * 100) + '%', background: r.color || 'var(--acc)' } })),
    h('b', { className: 'pf-num' }, r.txt))));
}
// individuals control chart: batch results with the centre line, ±3σ control limits and the specification limits
export function iChart(h, s) {
  const p = s.prop, W = Math.max(260, s.W || 640), H = s.H || 250, L = 58, R = 16, T = 22, B = 28, iw = W - L - R, ih = H - T - B, pts = p.pts, n = pts.length;
  if (!n) return h('div', { className: 'pf-empty' }, 'No batches tested in the last 60 days.');
  const vals = pts.map(x => x.v), lims = [p.ucl, p.lcl, ...(p.spec.lo != null ? [p.spec.lo] : []), ...(p.spec.hi != null ? [p.spec.hi] : [])];
  // keep the control band readable: specification limits far from the process are drawn at the edge with their value
  const core = [Math.min(...vals, p.lcl), Math.max(...vals, p.ucl)], span = core[1] - core[0] || 1;
  let lo = core[0] - span * 0.12, hi = core[1] + span * 0.12; const specIn = v => v >= core[0] - span * 0.8 && v <= core[1] + span * 0.8;
  lims.forEach(v => { if (specIn(v)) { lo = Math.min(lo, v - span * 0.06); hi = Math.max(hi, v + span * 0.06); } });
  const { ticks } = niceTicks(lo, hi, 4), X = i => L + (n > 1 ? i / (n - 1) : 0.5) * iw, Y = v => T + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * ih, f = v => nf(v, p.dp);
  const flagSet = new Map(); p.flags.forEach(fl => flagSet.set(fl.i, fl.rule)); const outSet = new Set(p.outSpec), recent = n - (s.recent || 5);
  const line = pts.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.v).toFixed(1)).join('');
  const specLine = (v, lab) => { const inside = v >= lo && v <= hi, y = inside ? Y(v) : v > hi ? T : T + ih;
    return h('g', { key: lab }, h('line', { x1: L, x2: W - R, y1: y, y2: y, className: inside ? 'pf-spec' : 'pf-spec off' }), h('text', { x: L + 6, y: y + (inside ? (v >= p.mean ? -6 : 14) : v > hi ? 14 : -6), className: 'pf-tk pf-spect' }, `${lab} ${f(v)}${inside ? '' : v > hi ? ', above' : ', below'}`)); };
  const hiI = s.hi != null && s.hi < n ? s.hi : null;
  const kids = [
    h('rect', { key: 'rc', x: X(Math.max(0, recent)) - (n > 1 ? iw / (n - 1) / 2 : 0), y: T, width: Math.max(0, X(n - 1) - X(Math.max(0, recent)) + (n > 1 ? iw / (n - 1) / 2 : 0)), height: ih, className: 'pf-recent' }),
    ...ticks.filter(v => v >= lo && v <= hi).map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), className: 'pf-grid' }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'pf-tk' }, nf(v, Math.max(0, p.dp - (Math.abs(v) >= 100 ? 1 : 0)))))),
    p.unit ? h('text', { key: 'u', x: L - 8, y: T - 8, textAnchor: 'end', className: 'pf-tk' }, p.unit) : null,
    h('line', { key: 'ucl', x1: L, x2: W - R, y1: Y(p.ucl), y2: Y(p.ucl), className: 'pf-cl' }), h('line', { key: 'lcl', x1: L, x2: W - R, y1: Y(p.lcl), y2: Y(p.lcl), className: 'pf-cl' }),
    h('line', { key: 'mean', x1: L, x2: W - R, y1: Y(p.mean), y2: Y(p.mean), className: 'pf-mean' }),
    h('text', { key: 'uclT', x: W - R, y: Y(p.ucl) - 5, textAnchor: 'end', className: 'pf-tk' }, `Upper control ${f(p.ucl)}`),
    h('text', { key: 'lclT', x: W - R, y: Y(p.lcl) + 14, textAnchor: 'end', className: 'pf-tk' }, `Lower control ${f(p.lcl)}`),
    h('text', { key: 'meanT', x: W - R, y: Y(p.mean) - 5, textAnchor: 'end', className: 'pf-tk pf-meant' }, `Average ${f(p.mean)}`),
    p.spec.lo != null ? specLine(p.spec.lo, 'Spec min') : null, p.spec.hi != null ? specLine(p.spec.hi, 'Spec max') : null,
    h('path', { key: 'l', d: line, fill: 'none', stroke: s.color || 'var(--acc)', strokeWidth: 1.6, strokeLinejoin: 'round', opacity: 0.85 }),
    ...pts.map((x, i) => { const out = outSet.has(i), fl = flagSet.get(i), st = out ? 'crit' : fl ? 'warn' : '';
      return h('circle', { key: 'p' + i, cx: X(i), cy: Y(x.v), r: st ? 5 : x.live ? 4 : 3, className: cls('pf-pt', st, x.live && 'live') }); }),
    ...xLabels(n, iw).map(i => h('text', { key: 'x' + i, x: X(i), y: H - 9, textAnchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', className: 'pf-tk' }, pts[i].date)),
  ];
  let tip = null;
  if (hiI != null) { const x = pts[hiI], cx = X(hiI), out = outSet.has(hiI), fl = flagSet.get(hiI); kids.push(h('line', { key: 'cx', x1: cx, x2: cx, y1: T, y2: T + ih, className: 'pf-cross' }), h('circle', { key: 'cd', cx, cy: Y(x.v), r: 6, className: 'pf-cdot2' }));
    tip = tipBox(h, cx, T, W, [x.batch, `${f(x.v)} ${p.unit}`.trim(), `${x.date} · ${x.src}${x.tank && x.tank !== '—' ? ' · ' + x.tank : ''}`, x.sample ? `Sample ${x.sample}` : null, out ? 'Outside the specification' : fl === 'beyond' ? 'Beyond the control limits' : fl === 'run' ? '7 or more in a row on one side' : null]); }
  return h('div', { className: 'pf-chart', onPointerMove: s.onHi ? e => s.onHi(hoverIdx(e, W, L, iw, n)) : undefined, onPointerLeave: s.onHi ? () => s.onHi(null) : undefined, onClick: s.onPick && hiI != null ? () => s.onPick(pts[hiI]) : undefined },
    h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${p.label}, ${n} batches. Average ${f(p.mean)}, control limits ${f(p.lcl)} to ${f(p.ucl)}. ${p.why}.` }, ...kids.filter(Boolean)), tip);
}

// ── shared page pieces ─────────────────────────────────────────────────
function strip(h, items) {
  return h('section', { className: 'pf-strip', 'aria-label': 'Headline figures' }, ...items.map((x, i) => h(x.on ? 'button' : 'div', { key: i, type: x.on ? 'button' : undefined, className: 'pf-kpi', 'data-st': x.st || 'none', onClick: x.on || undefined },
    h('span', { className: 'pf-kk' }, h('i', { className: 'pf-dot', 'aria-hidden': true }), x.k),
    h('span', { className: 'pf-kv' }, h('b', null, x.v), x.u ? h('small', null, ' ' + x.u) : null),
    h('span', { className: 'pf-ks' }, x.sub))));
}
const sec = (h, key, title, sub, ...body) => h('section', { key, className: 'pf-sec', 'aria-label': title }, h('header', { className: 'pf-sh' }, h('h2', null, title), sub ? h('p', null, sub) : null), ...body);
const card = (h, title, note, right, ...body) => h('div', { className: 'pf-card' }, h('div', { className: 'pf-ch' }, h('div', { className: 'pf-cht' }, h('b', null, title), note ? h('span', null, note) : null), right || null), ...body);
const seg = (h, label, items, value, on) => h('span', { className: 'pf-seg', role: 'group', 'aria-label': label }, ...items.map(([id, l]) => h('button', { key: id, type: 'button', 'aria-pressed': id === value ? 'true' : 'false', onClick: () => on(id) }, l)));
const legend = (h, items) => h('div', { className: 'pf-legend' }, ...items.map(([c, l]) => h('span', { key: l }, h('i', { style: { background: c } }), l)));
// a simple table: header row, rows (buttons when clickable), right-aligned numbers
function table(h, o) {
  return h('div', { className: cls('pf-tbl', o.cls), role: 'table', 'aria-label': o.label, style: { '--cols': o.cols } },
    h('div', { className: 'pf-tr pf-th', role: 'row' }, ...o.head.map((x, i) => h('span', { key: i, role: 'columnheader', className: i && o.num !== false ? 'pf-num' : '' }, x))),
    ...o.rows.map(r => h(r.on ? 'button' : 'div', { key: r.key, type: r.on ? 'button' : undefined, role: 'row', className: cls('pf-tr', r.sel && 'sel'), 'data-st': r.st, onClick: r.on || undefined, title: r.title }, ...r.cells.map((c, i) => h('span', { key: i, role: 'cell', className: i && o.num !== false ? 'pf-num' : '' }, c)))),
    o.foot ? h('div', { className: 'pf-tr pf-tf', role: 'row' }, ...o.foot.map((c, i) => h('span', { key: i, role: 'cell', className: i && o.num !== false ? 'pf-num' : '' }, c))) : null);
}
const two = (h, a, b) => h('span', { className: 'pf-two' }, h('b', null, a), b ? h('small', null, b) : null);
const stDot = (h, st, word) => h('span', { className: 'pf-stw', 'data-st': st }, h('i', { className: 'pf-dot', 'aria-hidden': true }), word || ST_WORD[st] || '');

// ── 9. Money ───────────────────────────────────────────────────────────
// Fuel throughput is earned on billable volume. Ancillary charges and the
// lubricant hub's separate tolls enter service revenue, never the unit rate.
export function feeSummary(model, tariff) {
  const t = model.tot;
  const fuel = model.terms.some(x => !x.t.superhub);
  const hasHub = model.terms.some(x => x.t.superhub);
  const rate = Number.isFinite(t.grossUsdKl) ? perKl(t.grossUsdKl) + '/kL' : '—';
  const basis = fuel ? perKl(tariff.low) + '–' + perKl(tariff.high) + '/kL by agreement · weighted by volume' : 'Blending, filling and receipt tolls';
  const lines = [];
  if (fuel) lines.push(['Fuel throughput', t.throughputFees], ['Minimum charges', t.floorFees], ['Storage', t.storageFees]);
  if (hasHub) lines.push(['Hub tolls', t.hubFees]);
  lines.push(['Total service fees', t.fees]);
  return { fuel, rate, basis, lines };
}

function moneyTab(h, D, P, o) {
  const M = P.moneyModel(o.days, o.ids), one = o.ids && M.terms.length === 1 ? M.terms[0] : null, T = M.tot, days = o.days;
  const { fuel, rate, basis, lines } = feeSummary(M, P.THROUGHPUT);
  const feeTotals = h('dl', { className: 'pf-fee-mix', 'aria-label': 'Fee breakdown' },
    ...lines.map(([name, amount]) => h('div', { key: name }, h('dt', null, name),
      h('dd', { title: 'US$ ' + nf(amount, 2) }, money(amount)))));
  const items = [
    { k: 'Stock value at market prices', v: money(M.value.usd), sub: `${idr(M.value.idr)} at ${nf(M.fx)} rupiah per US$ (${P.fxSource ? P.fxSource() : 'reference rate'}) · ${nf(M.value.kl)} kL` },
    { k: fuel ? 'Gross fuel fee' : 'Hub tolls', v: fuel ? rate : money(T.hubFees), sub: basis },
    { k: `Demurrage, ${days} days`, v: money(T.dem), st: T.dem > T.fees * 0.04 ? 'warn' : 'none', sub: `${(T.dem / Math.max(1, T.fees) * 100).toFixed(1)}% of service fees · from ship laytime` },
    { k: `Losses and gains, ${days} days`, v: moneyS(T.lg), sub: `${sgnN(T.lgKl)} kL valued at the day's price` },
    { k: `Margin, ${days} days`, v: money(T.margin), st: T.margin < 0 ? 'warn' : 'none', sub: `${perKl(T.perKl)} per kL handled · after operating, energy and demurrage costs` },
  ];
  // margin per day
  const rows = M.net.map(r => ({ ...r, x: r.date, v: r.margin }));
  const margin = barChart(h, { W: o.w('m-margin'), rows, fmt: v => money(v), tick: v => money(v, 1), aria: `Margin per day over ${days} days`, hi: o.hov('m-margin'), onHi: i => o.setHov('m-margin', i),
    tip: i => { const r = rows[i]; return [r.date, `Margin ${money(r.margin)}`, `Service fees ${money(r.fees)}`, fuel ? `Fuel throughput ${money(r.throughputFees)} · ${nf(r.billableKl)} billable kL` : null, `Operating and energy ${money(-(r.opex + r.energy))}`, r.dem ? `Demurrage ${money(-r.dem)}` : null, `Losses and gains ${moneyS(r.lg)}`]; } });
  // stock value by product
  const byP = (one ? one.value.rows.map(r => ({ code: r.code, usd: r.usd, kl: r.kl })) : M.byProd).slice(0, 9);
  const lube = c => c === 'LUBE';
  const valueBars = hbars(h, byP.map(r => ({ key: r.code, label: lube(r.code) ? 'Lubricants and base oils' : D.prod(r.code).label, sw: lube(r.code) ? 'var(--ink4)' : D.prod(r.code).color, color: lube(r.code) ? 'var(--ink4)' : D.prod(r.code).color, v: r.usd, txt: money(r.usd), title: `${nf(r.kl)} kL` })));
  // market prices
  const codes = D.PRODUCTS.map(p => p.code), code = codes.includes(o.prod) ? o.prod : 'R92', Pp = D.prod(code), ph = P.priceHistory(code, days);
  const price = lineChart(h, { W: o.w('m-price'), pts: ph.map(r => ({ x: r.date, v: r.usdBbl })), color: Pp.color, unit: 'US$/bbl', fmt: v => nf(v, 1), aria: `${Pp.label} market price over ${days} days`, hi: o.hov('m-price'), onHi: i => o.setHov('m-price', i),
    tip: i => { const r = ph[i]; return [r.date, `US$ ${r.usdBbl.toFixed(2)} a barrel`, `US$ ${nf(r.usdKl)} a kL`, `Rp ${nf(r.idrL)} a litre at ${nf(r.fx)}`]; } });
  const chips = h('span', { className: 'pf-chips', role: 'group', 'aria-label': 'Product' }, ...codes.map(c => h('button', { key: c, type: 'button', 'aria-pressed': c === code ? 'true' : 'false', onClick: () => o.setProd(c) }, h('i', { style: { background: D.prod(c).color } }), D.prod(c).short)));
  const priceRows = codes.map(c => { const a = P.priceUsdBbl(c, P.today() - days + 1), b = P.priceUsdBbl(c); return { c, a, b, ch: pctCh(b, a) }; });
  const priceTbl = table(h, { label: 'Market prices today', cols: 'minmax(0,1.3fr) minmax(70px,.8fr) minmax(84px,.9fr) minmax(64px,.6fr)', head: ['Product', 'US$/bbl', 'Rp/litre', `${days} days`],
    rows: priceRows.map(r => ({ key: r.c, sel: r.c === code, on: () => o.setProd(r.c), cells: [h('span', { className: 'pf-pn' }, h('i', { style: { background: D.prod(r.c).color } }), D.prod(r.c).label), r.b.toFixed(2), nf(r.b * 6.28981 * M.fx / 1000), `${sgnN(r.ch, 1)}%`] })) });
  const fxH = P.priceHistory('R92', days).map(r => r.fx);
  // ranked table (network) or stock by product (one terminal)
  const rankRows = () => [
    ['Terminal', 'Stock value US$', 'Handled kL', 'Billable fuel kL', 'Gross fuel rate US$/kL', 'Fuel throughput US$', 'Minimum charges US$', 'Storage US$', 'Hub tolls US$', 'Service fees US$', 'Demurrage US$', 'Losses and gains US$', 'Operating and energy US$', 'Margin US$', 'Margin per handled kL US$'],
    ...M.terms.map(x => [x.t.name, x.value.usd, x.thr, x.billableKl, x.grossUsdKl, x.throughputFees, x.floorFees, x.storageFees, x.hubFees, x.fees, x.dem, x.lg, x.opex + x.energy, x.margin, x.perKl])
  ];
  const feeCell = r => two(h, money(r.fees), Number.isFinite(r.grossUsdKl) ? perKl(r.grossUsdKl) + '/kL fuel' : r.t?.superhub ? 'Hub tolls' : 'No fuel billed');
  const ranked = one ? table(h, { label: `Stock value by product at ${one.t.name}`, cols: 'minmax(0,1.6fr) repeat(3, minmax(90px,.8fr))', head: ['Product', 'Stock kL', 'Price US$/kL', 'Value'],
      rows: one.value.rows.map(r => ({ key: r.code, cells: [h('span', { className: 'pf-pn' }, h('i', { style: { background: D.prod(r.code).color } }), D.prod(r.code).label), nf(r.kl), nf(r.usdKl), money(r.usd)] })), foot: ['Total', nf(one.value.kl), '', money(one.value.usd)] })
    : table(h, { cls: 'pf-rank', label: 'Terminals ranked by margin', cols: 'minmax(150px,1.5fr) repeat(7, minmax(78px,.75fr))', head: ['Terminal', 'Stock value', 'Service fees', 'Demurrage', 'Losses and gains', 'Costs', 'Margin', 'Margin/kL'],
      rows: M.terms.map(x => ({ key: x.t.id, on: () => o.onTerm(x.t.id), title: `Show ${x.t.name}`, st: x.margin < 0 ? 'warn' : undefined, cells: [two(h, tName(x.t), `${nf(x.thr / days)} kL a day`), money(x.value.usd), feeCell(x), x.dem ? money(x.dem) : '—', moneyS(x.lg), money(x.opex + x.energy), h('b', null, money(x.margin)), perKl(x.perKl)] })),
      foot: ['Network', money(M.value.usd), feeCell(T), money(T.dem), moneyS(T.lg), money(T.opex + T.energy), money(T.margin), perKl(T.perKl)] });
  return h('div', { className: 'pf-tab' }, strip(h, items),
    sec(h, 'margin', 'Margin', (fuel ? nf(T.billableKl, 1) + ' billable fuel kL over ' + days + ' days. ' : '') +
      'Service fees less operating cost, energy and demurrage. Stock differences are shown separately.', feeTotals,
      h('div', { className: 'pf-2' }, card(h, 'Margin per day', `US$, last ${days} days`, null, h('div', { ref: o.wref('m-margin') }, margin)), card(h, 'Stock value by product', 'At today\'s market price', null, valueBars))),
    sec(h, 'prices', 'Market prices', `Daily assessments in the style of MOPS (Mean of Platts Singapore), with the rupiah rate of the day: ${nf(Math.min(...fxH))} to ${nf(Math.max(...fxH))} per US$ over ${days} days.`,
      h('div', { className: 'pf-2' }, card(h, `${Pp.label}`, 'US$ a barrel', chips, h('div', { ref: o.wref('m-price') }, price)), card(h, 'Today', `Change over ${days} days`, null, priceTbl))),
    sec(h, 'rank', one ? `Stock at ${one.t.name}` : 'Terminals by margin', one ? 'Every tank valued at today\'s market price for its product.' : `Over the last ${days} days, highest margin first. Select a terminal to see it alone.`,
      h('div', { className: 'pf-tw' }, h('div', { className: 'pf-tb' }, csvBtn(h, one ? `Stock value ${one.t.short || one.t.name}` : `Terminal margin ${days} days`, one ? () => [['Product', 'Stock kL', 'Price US$/kL', 'Value US$'], ...one.value.rows.map(r => [D.prod(r.code).label, r.kl, r.usdKl, r.usd])] : rankRows, o)), ranked)));
}

// ── 10. Equipment and safety ───────────────────────────────────────────
function eqDetail(h, D, P, E, o) {
  const s = o.sel; if (!s) return h('div', { className: 'pf-card pf-det pf-det0' }, h('b', null, 'Select a pump, meter, tank or report'), h('p', null, 'Its history and the next step show here.'));
  const t = D.term(s.term); if (!t) return null;
  const close = h('button', { type: 'button', className: 'pf-x', onClick: () => o.setSel(null), 'aria-label': 'Close detail' }, '×');
  if (s.kind === 'pump') { const p = P.pumps(t).find(x => x.id === s.id); if (!p) return null;
    const ch = lineChart(h, { W: o.w('d-vib'), H: 200, pts: p.hist.map(x => ({ x: x.date, v: x.v })), color: 'var(--acc)', unit: 'mm/s', y0: 0, fmt: v => nf(v, 1), zones: [[P.VIB.good, P.VIB.watch, 'warn'], [P.VIB.watch, 20, 'crit']], refs: [{ v: P.VIB.good, label: 'Watch from 2.8', cls: 'warn' }, { v: P.VIB.watch, label: 'Act from 4.5', cls: 'crit' }], aria: `Vibration of ${p.id} over 60 days`, hi: o.hov('d-vib'), onHi: i => o.setHov('d-vib', i), tip: i => [p.hist[i].date, `${p.hist[i].v} mm/s`] });
    return h('div', { className: 'pf-card pf-det' }, h('div', { className: 'pf-deth' }, h('div', null, h('h3', null, `${p.id} · ${p.name}`), h('span', null, `${t.name} · ${p.status}`)), close),
      h('div', { className: 'pf-figs' }, fig(h, 'Highest this week', nf(p.week, 1), 'mm/s', p.st), fig(h, 'Now', p.now != null ? nf(p.now, 1) : '—', p.now != null ? 'mm/s' : 'not running'), fig(h, 'Running hours', nf(p.hours), `of ${nf(p.service)}`), fig(h, 'Next service', p.due != null ? D.tm(p.due, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '') : 'Over a year', p.wo ? 'planned' : 'by hours')),
      h('div', { ref: o.wref('d-vib') }, ch),
      h('p', { className: 'pf-detn' }, p.wo ? `${p.wo.id}: ${p.wo.scope}, ${p.wo.state.toLowerCase()}.` : p.st === 'ok' ? 'Vibration is in the good zone. No work planned before the overhaul by running hours.' : 'Vibration is rising. Plan a vibration analysis and coupling check before it reaches 4.5 mm/s.'),
      o.openTerm ? h('button', { type: 'button', className: 'pf-lnk', onClick: () => o.openTerm(t.id) }, `Open ${tName(t)} workspace`) : null); }
  if (s.kind === 'meter') { const m = P.meters(t).find(x => x.id === s.id); if (!m) return null; const tol = m.ref * P.MF_TOL / 100;
    const ch = lineChart(h, { W: o.w('d-mf'), H: 200, pts: m.pts.map(x => ({ x: x.date, v: x.f })), color: 'var(--acc)', unit: 'factor', fmt: v => nf(v, 4), band: [m.ref - tol, m.ref + tol], refs: [{ v: m.ref, label: 'Established factor', cls: '' }], marks: [{ i: m.pts.length - 1, cls: m.st }], aria: `Meter factor of ${m.id} at the last ${m.pts.length} provings`, hi: o.hov('d-mf'), onHi: i => o.setHov('d-mf', i), tip: i => [m.pts[i].date, `Factor ${m.pts[i].f.toFixed(4)}`, `${sgnN((m.pts[i].f - m.ref) / m.ref * 100, 3)}% from established`] });
    return h('div', { className: 'pf-card pf-det' }, h('div', { className: 'pf-deth' }, h('div', null, h('h3', null, `${m.id} · ${m.name}`), h('span', null, `${t.name} · proved every 14 days`)), close),
      h('div', { className: 'pf-figs' }, fig(h, 'Meter factor', m.factor.toFixed(4), ''), fig(h, 'Drift', sgnN(m.drift, 3) + '%', `tolerance ±${P.MF_TOL}%`, m.st), fig(h, 'Last proving', D.tm(m.last, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), ''), fig(h, 'Next proving', D.tm(m.next, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), '')),
      h('div', { ref: o.wref('d-mf') }, ch),
      h('p', { className: 'pf-detn' }, m.st === 'crit' ? 'The factor has moved more than the tolerance. Take the meter out of custody transfer and recalibrate it.' : m.st === 'warn' ? 'The factor is moving toward the tolerance. Prove the meter again at the next receipt.' : 'The factor is stable within the tolerance. The shaded band is ±0.25% around the established factor.')); }
  if (s.kind === 'tank') { const k = P.tankInspections(t).find(x => x.id === s.id); if (!k) return null; const dd = m => D.tm(m, t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '') + ' ' + new Date((D.NOW - D.NOW + m) * 0 + Date.now() + (m - D.NOW) * 60000).getFullYear();
    const yr = 365.25 * 1440, x0 = Math.min(k.intAt, k.extAt) - yr * 0.3, x1 = Math.max(k.intDue, k.extDue) + yr * 0.3, W = Math.max(260, o.w('d-tank') || 420), X = m => 14 + (m - x0) / (x1 - x0) * (W - 28);
    const lane = (y, a, b, lab, due) => [h('line', { key: lab + 'l', x1: X(a), x2: X(b), y1: y, y2: y, className: 'pf-tl0' }), h('circle', { key: lab + 'a', cx: X(a), cy: y, r: 4, className: 'pf-tla' }), h('circle', { key: lab + 'b', cx: X(b), cy: y, r: 5, className: cls('pf-tlb', due < D.NOW ? 'crit' : due - D.NOW < 90 * 1440 ? 'warn' : '') }), h('text', { key: lab + 't', x: 14, y: y - 10, className: 'pf-tk' }, lab)];
    const tl = h('svg', { width: W, height: 120, viewBox: `0 0 ${W} 120`, role: 'img', 'aria-label': `Inspection timeline of ${k.id}` }, ...lane(40, k.extAt, k.extDue, 'External, every 5 years', k.extDue), ...lane(92, k.intAt, k.intDue, 'Internal, every 10 years', k.intDue),
      h('line', { x1: X(D.NOW), x2: X(D.NOW), y1: 18, y2: 110, className: 'pf-now' }), h('text', { x: X(D.NOW) + 4, y: 114, className: 'pf-tk pf-nowt' }, 'Today'));
    return h('div', { className: 'pf-card pf-det' }, h('div', { className: 'pf-deth' }, h('div', null, h('h3', null, `${k.id} · ${D.prod(k.code).label}`), h('span', null, `${t.name} · API 653`)), close),
      h('div', { className: 'pf-figs' }, fig(h, 'Last external', dd(k.extAt), ''), fig(h, 'External due', dd(k.extDue), '', k.extDue < D.NOW ? 'crit' : k.extDue - D.NOW < 90 * 1440 ? 'warn' : null), fig(h, 'Last internal', dd(k.intAt), ''), fig(h, 'Internal due', k.wo && k.wo.state === 'In progress' ? 'Under way' : dd(k.intDue), k.wo ? k.wo.id : '', k.intDue < D.NOW && !k.wo ? 'crit' : null)),
      h('div', { ref: o.wref('d-tank'), className: 'pf-tlw' }, tl),
      h('p', { className: 'pf-detn' }, k.wo ? `${k.wo.id}: ${k.wo.scope}, ${k.wo.state.toLowerCase()}.` : k.st === 'crit' ? `The ${k.kind.toLowerCase()} inspection is overdue. Schedule it and record the reason for the delay.` : k.st === 'warn' ? `The ${k.kind.toLowerCase()} inspection is due within 90 days. Book the inspector and plan the tank out of service if internal.` : 'Both inspections are within their intervals.')); }
  if (s.kind === 'near') { const N = P.nearMisses(t), x = N.list[s.id]; if (!x) return null;
    return h('div', { className: 'pf-card pf-det' }, h('div', { className: 'pf-deth' }, h('div', null, h('h3', null, 'Near miss'), h('span', null, `${t.name} · ${x.date}`)), close),
      h('p', { className: 'pf-detq' }, x.what), h('div', { className: 'pf-figs' }, fig(h, 'Where', x.where, ''), fig(h, 'Status', x.closed ? 'Closed' : 'Open', x.closed ? 'actions done' : 'actions open', x.closed ? null : 'warn'), fig(h, 'Without a lost-time injury', nf(N.ltiDays), 'days')),
      h('p', { className: 'pf-detn' }, 'Reported through the site safety system.')); }
  if (s.kind === 'permit') { const w = P.permits(t).find(x => x.id === s.id); if (!w) return null;
    return h('div', { className: 'pf-card pf-det' }, h('div', { className: 'pf-deth' }, h('div', null, h('h3', null, `${w.type} permit`), h('span', null, `${t.name} · ${w.id}`)), close),
      h('div', { className: 'pf-figs' }, fig(h, 'Where', w.where, ''), fig(h, 'Issued', D.tm(w.issued, t.tz), ''), fig(h, 'Valid until', D.tm(w.until, t.tz), '')), h('p', { className: 'pf-detn' }, w.why + '.')); }
  return null;
}
function fig(h, l, v, u, st) { return h('div', { className: 'pf-fig', 'data-st': st || 'none' }, h('span', null, l), h('b', null, v, u ? h('small', null, ' ' + u) : null)); }
function equipTab(h, D, P, o) {
  const E = P.equipmentModel(o.ids), one = o.ids && E.terms.length === 1 ? E.terms[0] : null, net = !one;
  const isSel = (kind, term, id) => o.sel && o.sel.kind === kind && o.sel.term === term && o.sel.id === id;
  const pick = (kind, term, id) => o.setSel(isSel(kind, term, id) ? null : { kind, term, id });
  const worst = E.pumps[0], wm = E.meters[0], nPermit = E.permits.length, topType = E.byType.slice().sort((a, b) => b.n - a.n)[0], lti = E.ltiMin;
  const items = [
    { k: 'Pumps to watch', v: E.watch.length, st: E.pumps.some(p => p.st === 'crit') ? 'crit' : E.watch.length ? 'warn' : 'ok', sub: worst && worst.st !== 'ok' ? `Highest ${worst.id} at ${tName(worst.t)}, ${nf(worst.week, 1)} mm/s` : `All ${E.pumps.length} pumps in the good zone`, on: worst ? () => pick('pump', worst.term, worst.id) : null },
    { k: 'Meters drifting', v: E.drifting.length, st: E.meters.some(m => m.st === 'crit') ? 'crit' : E.drifting.length ? 'warn' : 'ok', sub: wm ? `Most ${wm.id} at ${tName(wm.t)}, ${sgnN(wm.drift, 3)}%` : 'No meters', on: wm ? () => pick('meter', wm.term, wm.id) : null },
    { k: 'Tank inspections due in 90 days', v: E.due.length, st: E.overdue.length ? 'crit' : E.due.length ? 'warn' : 'ok', sub: E.overdue.length ? `${E.overdue.length} overdue · API 653` : 'None overdue · API 653', on: E.due[0] ? () => pick('tank', E.due[0].term, E.due[0].id) : null },
    { k: 'Open work permits', v: nPermit, sub: topType && topType.n ? `${topType.n} ${topType.k.toLowerCase()} · ${E.permits.filter(w => w.type === 'Confined space entry').length} confined space` : 'None open' },
    { k: 'Days without a lost-time injury', v: lti ? nf(lti.ltiDays) : '—', st: lti && lti.ltiDays < 100 ? 'warn' : 'ok', sub: lti ? (net ? `Lowest: ${tName(lti.t)}, since ${lti.ltiSince}` : `Since ${lti.ltiSince}`) : '' },
  ];
  const pumpRows = (net ? E.pumps.slice(0, 12) : E.pumps);
  const pumpsT = table(h, { cls: 'pf-pumps', label: 'Pump health', cols: 'minmax(150px,1.3fr) minmax(150px,1.4fr) minmax(90px,.7fr) minmax(110px,.8fr) minmax(90px,.6fr)', head: ['Pump', 'Vibration, highest this week', 'Running hours', 'Next service', 'Status'],
    rows: pumpRows.map(p => ({ key: p.term + p.id, sel: isSel('pump', p.term, p.id), on: () => pick('pump', p.term, p.id), st: p.st, cells: [two(h, `${p.id} · ${tName(p.t)}`, p.name), vibBar(h, p, P), two(h, nf(p.hours), `${p.duty} h a day`), two(h, p.due != null ? D.tm(p.due, p.t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '') : 'Over a year', p.wo ? p.wo.id : 'by running hours'), stDot(h, p.st)] })) });
  const meterRows = net ? E.meters.slice(0, 10) : E.meters;
  const metersT = table(h, { cls: 'pf-meters', label: 'Meter proving', cols: 'minmax(150px,1.3fr) minmax(70px,.6fr) minmax(150px,1.4fr) minmax(90px,.7fr) minmax(90px,.6fr)', head: ['Meter', 'Factor', 'Drift against ±0.25%', 'Last proving', 'Status'],
    rows: meterRows.map(m => ({ key: m.term + m.id, sel: isSel('meter', m.term, m.id), on: () => pick('meter', m.term, m.id), st: m.st, cells: [two(h, `${m.id} · ${tName(m.t)}`, m.name), two(h, m.factor.toFixed(4), `set ${m.ref.toFixed(4)}`), driftBar(h, m, P), D.tm(m.last, m.t.tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, ''), stDot(h, m.st)] })) });
  const tankRows = E.tanks.slice(0, net ? 12 : 14);
  const dd = (m, tz) => D.tm(m, tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '') + (Math.abs(m - D.NOW) > 300 * 1440 ? ' ' + new Date(Date.now() + (m - D.NOW) * 60000).getFullYear() : '');
  const tanksT = table(h, { cls: 'pf-tanks', label: 'Tank inspections due', cols: 'minmax(150px,1.3fr) minmax(110px,.9fr) minmax(110px,.9fr) minmax(90px,.6fr)', head: ['Tank', 'External due', 'Internal due', 'Status'],
    rows: tankRows.map(k => ({ key: k.term + k.id, sel: isSel('tank', k.term, k.id), on: () => pick('tank', k.term, k.id), st: k.st, cells: [two(h, `${k.id} · ${tName(k.t)}`, D.prod(k.code).label), dd(k.extDue, k.t.tz), k.wo && k.wo.state === 'In progress' ? 'Under way' : dd(k.intDue, k.t.tz), stDot(h, k.st, k.st === 'crit' ? 'Overdue' : k.st === 'warn' ? 'Due soon' : k.st === 'active' ? 'In inspection' : 'In date')] })) });
  // permits by type, near misses per month, days without an LTI
  const permitBars = hbars(h, E.byType.map(x => ({ key: x.k, label: x.k, v: x.n, txt: String(x.n), color: x.k === 'Confined space entry' || x.k === 'Hot work' ? 'var(--ink2)' : 'var(--ink4)' })));
  const nmRows = E.months.map(m => ({ x: m.label, v: m.n }));
  const nm = barChart(h, { W: o.w('e-nm'), H: 170, rows: nmRows, color: 'var(--acc)', unit: 'reports', aria: 'Near misses reported per month over 12 months', hi: o.hov('e-nm'), onHi: i => o.setHov('e-nm', i), tip: i => [nmRows[i].x, `${nmRows[i].v} near misses reported${i === nmRows.length - 1 ? ' so far' : ''}`] });
  const ltiList = net ? hbars(h, E.near.slice().sort((a, b) => a.ltiDays - b.ltiDays).map(x => ({ key: x.t.id, label: tName(x.t), v: x.ltiDays, txt: nf(x.ltiDays), color: x.ltiDays < 100 ? 'var(--warn)' : 'var(--acc)', on: () => o.onTerm(x.t.id), title: `Since ${x.ltiSince}` })))
    : h('div', { className: 'pf-nml' }, ...E.near[0].list.slice(0, 6).map((x, i) => h('button', { key: i, type: 'button', className: cls('pf-nmr', isSel('near', one.id, i) && 'sel'), onClick: () => pick('near', one.id, i) }, h('span', null, h('b', null, x.what), h('small', null, `${x.date} · ${x.where}`)), stDot(h, x.closed ? 'ok' : 'warn', x.closed ? 'Closed' : 'Open'))));
  const permitList = one ? h('div', { className: 'pf-nml' }, ...E.permits.map(w => h('button', { key: w.id, type: 'button', className: cls('pf-nmr', isSel('permit', one.id, w.id) && 'sel'), onClick: () => pick('permit', one.id, w.id) }, h('span', null, h('b', null, `${w.type} · ${w.where}`), h('small', null, `${w.id} · until ${D.tm(w.until, one.tz)}`)), h('small', null, w.why)))) : null;
  const det = eqDetail(h, D, P, E, o);
  const csvP = () => [['Terminal', 'Pump', 'Vibration highest this week mm/s', 'Running hours', 'Next service', 'Status'], ...E.pumps.map(p => [p.t.name, p.id, p.week, p.hours, p.due != null ? D.tm(p.due, p.t.tz, { date: true }) : '', ST_WORD[p.st]])];
  const csvM = () => [['Terminal', 'Meter', 'Factor', 'Drift %', 'Last proving'], ...E.meters.map(m => [m.t.name, m.id, m.factor, m.drift, D.tm(m.last, m.t.tz, { date: true })])];
  const csvK = () => [['Terminal', 'Tank', 'Product', 'External due', 'Internal due', 'Status'], ...E.tanks.map(k => [k.t.name, k.id, D.prod(k.code).label, D.tm(k.extDue, k.t.tz, { date: true }), D.tm(k.intDue, k.t.tz, { date: true }), k.st])];
  return h('div', { className: 'pf-tab' }, strip(h, items),
    h('div', { className: 'pf-eq' },
      h('div', { className: 'pf-eqm' },
        sec(h, 'pumps', 'Pump health', `Vibration from the weekly condition-monitoring route against ISO 10816 zones: good below 2.8 mm/s, watch to 4.5, act above.${net ? ' Highest first.' : ''}`, h('div', { className: 'pf-tw' }, h('div', { className: 'pf-tb' }, csvBtn(h, 'Pump health', csvP, o)), pumpsT)),
        sec(h, 'meters', 'Meter accuracy', 'Meter factor at each proving against the established factor. A change of more than ±0.25% takes the meter out of custody transfer.', h('div', { className: 'pf-tw' }, h('div', { className: 'pf-tb' }, csvBtn(h, 'Meter proving', csvM, o)), metersT)),
        sec(h, 'tanks', 'Tank inspections', 'API 653: external inspection at least every 5 years, internal every 10. Soonest first.', h('div', { className: 'pf-tw' }, h('div', { className: 'pf-tb' }, csvBtn(h, 'Tank inspections', csvK, o)), tanksT))),
      h('aside', { className: 'pf-eqa', 'aria-label': 'Detail' }, det)),
    sec(h, 'safety', 'Permits and safety', 'Open permits to work today, near misses reported, and the run of days without a lost-time injury.',
      h('div', { className: 'pf-3' }, card(h, 'Open work permits', `${nPermit} open`, null, permitBars, permitList), card(h, 'Near misses', `${E.near.reduce((a, x) => a + x.year, 0)} in 12 months`, null, h('div', { ref: o.wref('e-nm') }, nm)),
        card(h, net ? 'Days without a lost-time injury' : 'Latest near misses', net ? 'Lowest first' : `${nf(E.near[0].ltiDays)} days without a lost-time injury`, null, ltiList))));
}
function vibBar(h, p, P) {
  const max = 8, w = v => Math.min(100, v / max * 100) + '%';
  return h('span', { className: 'pf-vb', title: `${p.week} mm/s` }, h('span', { className: 'pf-vbt', 'aria-hidden': true }, h('i', { className: 'pf-vbf', 'data-st': p.st, style: { width: w(p.week) } }), h('i', { className: 'pf-vbk', style: { left: w(P.VIB.good) } }), h('i', { className: 'pf-vbk', style: { left: w(P.VIB.watch) } })), h('small', null, h('b', null, nf(p.week, 1)), ' mm/s', p.degrading ? ' · rising' : ''));
}
function driftBar(h, m, P) {
  const lim = P.MF_TOL * 1.4, x = v => 50 + Math.max(-1, Math.min(1, v / lim)) * 50;
  return h('span', { className: 'pf-vb' }, h('span', { className: 'pf-dbt', 'aria-hidden': true }, h('i', { className: 'pf-dbb', style: { left: x(-P.MF_TOL) + '%', width: (x(P.MF_TOL) - x(-P.MF_TOL)) + '%' } }), h('i', { className: 'pf-dbz' }), h('i', { className: 'pf-dbm', 'data-st': m.st, style: { left: x(m.drift) + '%' } })), h('small', null, h('b', null, sgnN(m.drift, 3) + '%')));
}

// ── 11. Energy and emissions ───────────────────────────────────────────
export const ENERGY_SERIES = [{ k: 'pumps', label: 'Pumps and vapour recovery', color: 'var(--acc)' }, { k: 'lighting', label: 'Lighting', color: 'var(--pf-s2)' }, { k: 'heating', label: 'Heating (steam)', color: 'var(--pf-s3)' }, { k: 'other', label: 'Buildings and plant', color: 'var(--ink4)' }];
function energyTab(h, D, P, o) {
  const E = P.energyModel(o.days, o.ids), one = o.ids && E.terms.length === 1 ? E.terms[0] : null, T = E.tot, days = o.days, rows0 = one ? one.rows : E.net;
  const hub = E.terms.find(x => x.t.superhub), heatShare = T.kwh ? T.heating / T.kwh * 100 : 0, chI = pctCh(T.perKl, E.prevPerKl);
  const items = [
    { k: `Energy used, ${days} days`, v: mwh(T.kwh), u: 'MWh', sub: `${mwh(T.elec)} MWh power · ${mwh(T.heating)} MWh heat` },
    { k: `CO₂e, ${days} days`, v: nf(T.co2), u: 't', sub: `Grid power at PLN system factors, steam from gas` },
    { k: 'CO₂e per kL handled', v: T.perKl.toFixed(T.perKl < 10 ? 2 : 1), u: 'kg', st: chI > 8 ? 'warn' : 'none', sub: `${sgnN(chI, 1)}% on the ${days} days before` },
    { k: 'Heating share of energy', v: heatShare.toFixed(0), u: '%', sub: T.heating ? (hub && (!one || one.t.superhub) ? 'Heated tanks and blending at Maiza Lubrika' : 'Steam heating') : 'No heating needed in tropical storage' },
    { k: `Vapour recovered, ${days} days`, v: nf(T.vru, T.vru < 100 ? 1 : 0), u: 'kL', sub: T.vru ? `About ${nf(T.vru * 0.74, 0)} t of petrol vapour kept out of the air` : 'No vapour recovery unit at this site' },
  ];
  const rows = rows0.map(r => ({ ...r, x: r.date, pumps: r.pumps / 1000, lighting: r.lighting / 1000, heating: r.heating / 1000, other: r.other / 1000 }));
  const used = ENERGY_SERIES.filter(s => rows.some(r => r[s.k] > 0));
  const stack = barChart(h, { W: o.w('en-stack'), rows, series: used, unit: 'MWh', fmt: v => nf(v, v < 10 ? 1 : 0), aria: `Energy per day by use over ${days} days`, hi: o.hov('en-stack'), onHi: i => o.setHov('en-stack', i),
    tip: i => { const r = rows[i]; return [r.date, `${nf(r.pumps + r.lighting + r.heating + r.other, 1)} MWh`, ...used.map(s => [s.color, `${s.label} ${nf(r[s.k], 1)}`])]; } });
  const co2 = lineChart(h, { W: o.w('en-co2'), H: 190, pts: rows0.map(r => ({ x: r.date, v: r.perKl })), color: 'var(--acc)', unit: 'kg/kL', fmt: v => nf(v, v < 10 ? 2 : 1), area: true, y0: 0, aria: `CO₂e per kL handled over ${days} days`, hi: o.hov('en-co2'), onHi: i => o.setHov('en-co2', i),
    tip: i => { const r = rows0[i]; return [r.date, `${nf(r.perKl, 2)} kg CO₂e per kL`, `${nf(r.co2, 1)} t CO₂e · ${nf(r.thr)} kL handled`]; } });
  const vruRows = rows0.map(r => ({ x: r.date, v: r.vru }));
  const vru = T.vru ? barChart(h, { W: o.w('en-vru'), H: 190, rows: vruRows, color: 'var(--acc)', unit: 'kL', fmt: v => nf(v, 1), aria: `Vapour recovered per day over ${days} days`, hi: o.hov('en-vru'), onHi: i => o.setHov('en-vru', i), tip: i => [vruRows[i].x, `${nf(vruRows[i].v, 1)} kL recovered`] }) : h('div', { className: 'pf-empty' }, one && one.t.superhub ? 'No vapour recovery unit here: the superhub fills lubricants, not petrol.' : 'No vapour recovery unit here: this site loads no petrol into trucks.');
  const side = one ? hbars(h, used.map(s => ({ key: s.k, label: s.label, v: one[s.k], txt: `${mwh(one[s.k])} MWh`, color: s.color })))
    : h('div', { className: 'pf-hbw' }, hbars(h, E.terms.filter(x => !x.t.superhub).map(x => ({ key: x.t.id, label: tName(x.t), v: x.perKl, txt: `${x.perKl.toFixed(2)} kg`, color: 'var(--acc)', on: () => o.onTerm(x.t.id), title: `${nf(x.co2)} t CO₂e over ${days} days` }))),
        hub ? h('button', { type: 'button', className: 'pf-hubn', onClick: () => o.onTerm(hub.t.id) }, h('b', null, `${tName(hub.t)}: ${hub.perKl.toFixed(1)} kg per kL`), h('span', null, 'Blending, filling and heated lubricant storage use far more energy per kL than fuel handling, so the superhub is shown apart.')) : null);
  const csvE = () => [['Terminal', 'Power MWh', 'Heat MWh', 'CO2e t', 'kg CO2e per kL', 'Vapour recovered kL', 'Handled kL'], ...E.terms.map(x => [x.t.name, x.elec / 1000, x.heating / 1000, x.co2, x.perKl, x.vru, x.thr])];
  const tbl = table(h, { cls: 'pf-en', label: 'Energy and emissions by terminal', cols: 'minmax(150px,1.4fr) repeat(6, minmax(80px,.75fr))', head: ['Terminal', 'Power', 'Heat', 'CO₂e', 'Per kL', 'Change', 'Vapour'],
    rows: E.terms.map(x => { const ch = pctCh(x.perKl, x.prevPerKl); return { key: x.t.id, on: one ? undefined : () => o.onTerm(x.t.id), title: one ? undefined : `Show ${x.t.name}`, cells: [two(h, tName(x.t), `${nf(x.thr / days)} kL a day`), `${mwh(x.elec)} MWh`, x.heating ? `${mwh(x.heating)} MWh` : '—', `${nf(x.co2)} t`, h('b', null, `${x.perKl.toFixed(x.perKl < 10 ? 2 : 1)} kg`), `${sgnN(ch, 1)}%`, x.vru > 0 ? `${nf(x.vru, 1)} kL` : '—'] }; }),
    foot: one ? null : ['Network', `${mwh(T.elec)} MWh`, `${mwh(T.heating)} MWh`, `${nf(T.co2)} t`, `${T.perKl.toFixed(2)} kg`, `${sgnN(chI, 1)}%`, `${nf(T.vru, 1)} kL`] });
  return h('div', { className: 'pf-tab' }, strip(h, items),
    sec(h, 'use', 'Energy', 'Electricity from the PLN grid by use, and steam for heating where product needs it. Lubricant tanks and blending at the superhub are kept warm; fuel tanks in the tropics need no heating.',
      h('div', { className: 'pf-2' }, card(h, 'Energy per day', `MWh, last ${days} days`, null, h('div', { ref: o.wref('en-stack') }, stack), legend(h, used.map(s => [s.color, s.label]))),
        card(h, one ? 'Where the energy goes' : 'CO₂e per kL handled', one ? `MWh over ${days} days` : 'kg by fuel terminal, highest first', null, side))),
    sec(h, 'emis', 'Emissions and vapour recovery', `CO₂e per kL handled each day, and petrol vapour captured at the truck gantries (about ${P.VRU_RATE} litres per kL of petrol loaded).`,
      h('div', { className: 'pf-2 pf-2e' }, card(h, 'CO₂e per kL handled', 'kg a day', null, h('div', { ref: o.wref('en-co2') }, co2)), card(h, 'Vapour recovered', 'kL a day', null, h('div', { ref: o.wref('en-vru') }, vru)))),
    sec(h, 'entbl', one ? `${one.t.name}` : 'Terminals by emissions intensity', `Over the last ${days} days. Change is CO₂e per kL against the ${days} days before.`, h('div', { className: 'pf-tw' }, h('div', { className: 'pf-tb' }, csvBtn(h, `Energy and emissions ${days} days`, csvE, o)), tbl)));
}

export const PERF_TABS = [['money', 'Money'], ['equip', 'Equipment and safety'], ['energy', 'Energy and emissions']];
export function perfView(h, D, P, o) {
  const body = o.tab === 'equip' ? equipTab(h, D, P, o) : o.tab === 'energy' ? energyTab(h, D, P, o) : moneyTab(h, D, P, o);
  return h('div', { className: 'pf-root' }, h('style', null, PF_CSS),
    h('div', { className: 'pf-ctl' }, seg(h, 'Section', PERF_TABS, o.tab, o.setTab), o.tab !== 'equip' ? seg(h, 'Period', [[30, '30 days'], [90, '90 days']], o.days, o.setDays) : null),
    body);
}

// ── 8. Quality trends (Quality page, Trends tab) ───────────────────────
export function trendsView(h, D, P, o) {
  const Q = P.qualityModel(o.ids), list = Q.series, rank = { crit: 0, warn: 1, ok: 2 };
  const sorted = list.slice().sort((a, b) => rank[a.st] - rank[b.st] || a.term.localeCompare(b.term));
  const s = list.find(x => x.id === o.series) || sorted[0];
  const p = s && (s.props.find(x => x.k === o.prop) || s.props.find(x => x.st !== 'ok') || s.props[0]);
  const items = [
    { k: 'Products trended', v: list.length, sub: `${o.ids ? tName(D.term(o.ids[0])) : 'Every terminal and the superhub'} · last 60 days` },
    { k: 'Drifting', v: Q.drifting.length - Q.outSpec.length, st: Q.drifting.length > Q.outSpec.length ? 'warn' : 'ok', sub: 'A control rule fired in the last 5 batches', on: Q.drifting.find(x => x.st === 'warn') ? () => o.pick(Q.drifting.find(x => x.st === 'warn').id) : null },
    { k: 'Outside specification', v: Q.outSpec.length, st: Q.outSpec.length ? 'crit' : 'ok', sub: Q.outSpec.length ? `${Q.outSpec.map(x => `${D.prod(x.code).short} at ${tName(x.t)}`).slice(0, 2).join(', ')}` : 'Every recent batch within specification', on: Q.outSpec[0] ? () => o.pick(Q.outSpec[0].id) : null },
    { k: 'Batches tested', v: nf(Q.batches), sub: 'Receipts and blends, with this run\'s laboratory results' },
  ];
  const listEl = h('div', { className: 'pf-card pf-ql', role: 'list', 'aria-label': 'Products' }, ...sorted.map(x => { const bad = x.props.filter(q => q.st !== 'ok');
    return h('button', { key: x.id, type: 'button', role: 'listitem', className: cls('pf-qr', s && x.id === s.id && 'sel'), 'aria-pressed': s && x.id === s.id ? 'true' : 'false', onClick: () => o.pick(x.id) },
      h('i', { className: 'pf-qsw', style: { background: x.color } }), h('span', { className: 'pf-qn' }, h('b', null, x.label), h('small', null, `${tName(x.t)} · ${x.batches} batches`)),
      stDot(h, x.st, x.st === 'crit' ? 'Off spec' : x.st === 'warn' ? bad.map(q => PROP_SHORT[q.k] || q.label).join(', ') : 'In control')); }));
  let chart = null;
  if (s && p) {
    const flagged = p.pts.map((x, i) => ({ x, i, out: p.outSpec.includes(i), fl: p.flags.filter(f => f.i === i).map(f => f.rule) })).filter(r => (r.out || r.fl.length) && r.i >= p.pts.length - 12).reverse();
    chart = h('div', { className: 'pf-card pf-qc' },
      h('div', { className: 'pf-qch' }, h('div', null, h('h3', null, `${s.label} at ${s.t.name}`), h('span', { className: 'pf-stw', 'data-st': p.st }, h('i', { className: 'pf-dot', 'aria-hidden': true }), p.why)),
        h('span', { className: 'pf-seg', role: 'group', 'aria-label': 'Property' }, ...s.props.map(q => h('button', { key: q.k, type: 'button', 'aria-pressed': q.k === p.k ? 'true' : 'false', onClick: () => o.setProp(q.k) }, q.st !== 'ok' ? h('i', { className: 'pf-dot', 'data-st': q.st, 'aria-hidden': true }) : null, PROP_SHORT[q.k] || q.label)))),
      h('div', { className: 'pf-qsub' }, `${p.label} · ${p.method} · average ${nf(p.mean, p.dp)} ${p.unit} · σ ${nf(p.sigma, p.dp + 1)} · specification ${p.spec.lo != null ? 'min ' + nf(p.spec.lo, p.dp) : ''}${p.spec.lo != null && p.spec.hi != null ? ', ' : ''}${p.spec.hi != null ? 'max ' + nf(p.spec.hi, p.dp) : ''} ${p.unit}`),
      h('div', { ref: o.wref('q-chart') }, iChart(h, { prop: p, W: o.w('q-chart'), color: s.color, hi: o.hov('q-chart'), onHi: i => o.setHov('q-chart', i), onPick: o.openSample ? x => x.sample && o.openSample(x.sample) : null, recent: P.RECENT })),
      h('div', { className: 'pf-legend' }, h('span', null, h('i', { className: 'pf-lg-pt' }), 'Batch'), h('span', null, h('i', { className: 'pf-lg-pt live' }), 'This run\'s laboratory result'), h('span', null, h('i', { className: 'pf-lg-pt warn' }), 'Control rule fired'), h('span', null, h('i', { className: 'pf-lg-pt crit' }), 'Outside specification'), h('span', null, h('i', { className: 'pf-lg-ln' }), 'Control limits, ±3σ'), h('span', null, h('i', { className: 'pf-lg-sp' }), 'Specification')),
      h('div', { className: 'pf-qf' }, h('b', null, flagged.length ? 'Flagged batches' : 'No flagged batches'), flagged.length ? null : h('span', null, 'Every recent batch is inside the control limits and specification.'),
        ...flagged.slice(0, 6).map(r => h(r.x.sample && o.openSample ? 'button' : 'div', { key: r.i, type: r.x.sample && o.openSample ? 'button' : undefined, className: 'pf-qfr', 'data-st': r.out ? 'crit' : 'warn', onClick: r.x.sample && o.openSample ? () => o.openSample(r.x.sample) : undefined },
          h('span', null, h('b', null, r.x.batch), h('small', null, `${r.x.date} · ${r.x.src}${r.x.tank !== '—' ? ' · ' + r.x.tank : ''}${r.x.sample ? ' · open sample' : ''}`)),
          h('span', { className: 'pf-num' }, h('b', null, `${nf(r.x.v, p.dp)} ${p.unit}`), h('small', null, r.out ? 'Outside specification' : r.fl.includes('beyond') ? 'Beyond control limits' : '7 in a row one side'))))));
  }
  return h('div', { className: 'pf-root' }, h('style', null, PF_CSS), strip(h, items),
    h('div', { className: 'pf-q' }, listEl, chart || h('div', { className: 'pf-card pf-empty' }, 'No products to trend here.')),
    h('p', { className: 'pf-note' }, 'Individuals chart: the centre line is the average of the batches shown, the control limits are three sigma from the average moving range. A batch beyond the limits, or seven in a row on one side of the average, means the process has moved, even inside the specification.'));
}

export const PF_CSS = `
.pf-root{container-type:inline-size;display:flex;flex-direction:column;gap:28px;min-width:0;--pf-s2:#008f74;--pf-s3:#6a4ce2}
[data-theme="dark"] .pf-root{--pf-s2:#00a888;--pf-s3:#9887ef}
.pf-root [data-st]{--st:var(--ink4);--stInk:var(--ink2);--stSoft:transparent}
.pf-root [data-st="crit"]{--st:var(--crit);--stInk:var(--critInk);--stSoft:var(--critSoft)}
.pf-root [data-st="warn"]{--st:var(--warn);--stInk:var(--warnInk);--stSoft:var(--warnSoft)}
.pf-root [data-st="ok"]{--st:var(--ok);--stInk:var(--ink2)}
.pf-root [data-st="active"]{--st:var(--acc);--stInk:var(--ink2)}
.pf-tab{display:flex;flex-direction:column;gap:36px;min-width:0}
.pf-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--st,var(--ink4));flex:none}
.pf-ctl{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center}
.pf-seg{display:inline-grid;grid-auto-flow:column;border:1px solid var(--line);border-radius:99px;padding:2px;gap:2px;max-width:100%;overflow-x:auto;scrollbar-width:none}
.pf-seg button{border:0;background:transparent;padding:0 14px;height:30px;border-radius:99px;font-size:12.5px;color:var(--ink2);white-space:nowrap;display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-family:inherit;transition:background-color var(--t-fast,.12s) ease}
.pf-seg button:hover{background:var(--surf2)}
.pf-seg button[aria-pressed="true"]{background:var(--ink);color:var(--surf)}
.pf-seg button:focus-visible,.pf-chips button:focus-visible,.pf-csv:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.pf-strip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:28px}
.pf-q .pf-strip,.pf-root>.pf-strip{grid-template-columns:repeat(4,minmax(0,1fr))}
.pf-kpi{all:unset;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:0;border-top:2px solid var(--line);padding-top:2px}
.pf-kpi[data-st="crit"],.pf-kpi[data-st="warn"]{border-top-color:var(--st)}
button.pf-kpi{cursor:pointer}
button.pf-kpi:hover .pf-kv b{color:var(--acc)}
button.pf-kpi:focus-visible{outline:2px solid var(--acc);outline-offset:4px}
.pf-kk{display:flex;align-items:center;gap:7px;margin-top:10px;font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-kpi[data-st="none"] .pf-dot{display:none}
.pf-kv{font-size:30px;line-height:1.1;letter-spacing:-.03em;white-space:nowrap;font-variant-numeric:tabular-nums}
.pf-kv b{font-weight:300;transition:color .2s ease}
.pf-kv small{font-size:14px;color:var(--ink3);letter-spacing:0}
.pf-ks{font-size:12px;color:var(--ink2);text-wrap:pretty}
.pf-sec{display:flex;flex-direction:column;gap:14px;min-width:0}
.pf-sh{display:flex;flex-direction:column;gap:4px;max-width:820px}
.pf-sh h2{margin:0;font-size:19px;line-height:1.2;font-weight:500;letter-spacing:-.02em}
.pf-sh p{margin:0;font-size:12.5px;color:var(--ink3);text-wrap:pretty}
.pf-2{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(280px,1fr);gap:20px;align-items:start}
.pf-2e{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.pf-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;align-items:start}
.pf-card,.pf-tbl{background:var(--surf);border:1px solid var(--pBd,var(--line2));border-radius:var(--r-p,16px);min-width:0}
.pf-card{padding:14px 16px 12px;display:flex;flex-direction:column;gap:8px}
.pf-ch{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between}
.pf-cht{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;min-width:0}
.pf-cht b{font-weight:500;font-size:13.5px}
.pf-cht span{font-size:12px;color:var(--ink3)}
.pf-chart{position:relative;touch-action:pan-y;min-width:0}
.pf-chart svg{display:block;max-width:100%;height:auto;overflow:visible}
.pf-tk{font-size:11px;fill:var(--ink3);font-family:var(--fnum);font-variant-numeric:tabular-nums}
.pf-grid{stroke:var(--line2);stroke-width:1}
.pf-ax0{stroke:var(--line);stroke-width:1}
.pf-cross{stroke:var(--ink3);stroke-width:1}
.pf-cdot{stroke:var(--surf);stroke-width:2}
.pf-cdot2{fill:none;stroke:var(--ink);stroke-width:1.5}
.pf-hov{fill:var(--ink);opacity:.06}
.pf-bar.dim{opacity:.5}
.pf-ref{stroke:var(--ink4);stroke-width:1.2;stroke-dasharray:4 4}
.pf-ref.warn{stroke:var(--warn)}.pf-ref.crit{stroke:var(--crit)}
.pf-reft.warn{fill:var(--warnInk)}.pf-reft.crit{fill:var(--critInk)}
.pf-zone.warn{fill:var(--warnSoft);opacity:.55}.pf-zone.crit{fill:var(--critSoft);opacity:.55}
.pf-band{fill:var(--surf2)}
.pf-mk{fill:var(--acc);stroke:var(--surf);stroke-width:2}
.pf-mk.warn{fill:var(--warn)}.pf-mk.crit{fill:var(--crit)}
.pf-tip{position:absolute;pointer-events:none;background:var(--surf3);color:var(--ink);border-radius:10px;padding:7px 10px;font-size:12px;display:flex;flex-direction:column;gap:1px;white-space:nowrap;box-shadow:var(--shadow,0 8px 24px rgba(0,0,0,.25));z-index:3}
.pf-tip b{font-weight:500}
.pf-tip span{color:var(--ink2);font-variant-numeric:tabular-nums}
.pf-tl{display:flex;align-items:center;gap:6px}
.pf-tl i{width:8px;height:8px;border-radius:2px;flex:none}
.pf-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:11.5px;color:var(--ink3);align-items:center}
.pf-legend span{display:inline-flex;align-items:center;gap:6px}
.pf-legend i{width:10px;height:10px;border-radius:3px;flex:none}
.pf-hb{display:flex;flex-direction:column}
.pf-hbw{display:flex;flex-direction:column;gap:10px}
.pf-hubn{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:2px;border-top:1px solid var(--line2);padding-top:10px;font-size:12px;color:var(--ink3)}
.pf-hubn b{font-weight:500;font-size:13px;color:var(--ink)}
.pf-hubn:hover b{text-decoration:underline}
.pf-hubn:focus-visible{outline:2px solid var(--acc)}
.pf-hbr{all:unset;box-sizing:border-box;display:grid;grid-template-columns:minmax(90px,1fr) minmax(60px,1.2fr) minmax(56px,auto);gap:10px;align-items:center;padding:6px 0;font-size:13px;border-radius:6px}
button.pf-hbr{cursor:pointer}
button.pf-hbr:hover .pf-hbl span{text-decoration:underline}
button.pf-hbr:focus-visible{outline:2px solid var(--acc)}
.pf-hbl{display:flex;align-items:center;gap:7px;min-width:0}
.pf-hbl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-hbl i{width:8px;height:8px;border-radius:2px;flex:none}
.pf-hbt{display:block;height:6px;border-radius:3px;background:var(--surf2);overflow:hidden}
.pf-hbt i{display:block;height:100%;border-radius:3px}
.pf-num{font-family:var(--fnum);font-variant-numeric:tabular-nums;text-align:right;justify-content:flex-end}
b.pf-num{font-weight:500}
.pf-chips{display:flex;flex-wrap:wrap;gap:4px}
.pf-chips button{border:1px solid var(--line);background:transparent;border-radius:99px;height:26px;padding:0 9px;font-size:11.5px;color:var(--ink2);display:inline-flex;align-items:center;gap:5px;cursor:pointer;font-family:inherit}
.pf-chips button i{width:7px;height:7px;border-radius:2px}
.pf-chips button[aria-pressed="true"]{border-color:var(--ink);color:var(--ink)}
.pf-tw{display:flex;flex-direction:column;gap:8px;min-width:0}
.pf-tb{display:flex;justify-content:flex-end}
.pf-csv{border:1px solid var(--line);background:transparent;border-radius:99px;height:28px;padding:0 12px;font-size:12px;color:var(--ink2);cursor:pointer;font-family:inherit}
.pf-csv:hover{border-color:var(--ink4);color:var(--ink)}
.pf-tbl{display:flex;flex-direction:column;overflow:hidden}
.pf-tr{all:unset;box-sizing:border-box;display:grid;grid-template-columns:var(--cols);align-items:center;column-gap:14px;padding:9px 16px;border-top:1px solid var(--line2);min-width:0;font-size:13px;font-variant-numeric:tabular-nums}
.pf-tr>span{min-width:0;display:flex;flex-direction:column;gap:1px}
button.pf-tr{cursor:pointer;transition:background-color .12s ease}
button.pf-tr:hover{background:var(--surf2)}
button.pf-tr:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.pf-tr.sel{background:var(--accSoft);box-shadow:inset 3px 0 0 var(--acc)}
.pf-th{border-top:0;padding-top:11px;padding-bottom:7px;font-size:12px;color:var(--ink3)}
.pf-tf{font-weight:500;background:var(--surf2)}
.pf-tr small{font-size:11.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-fee-mix{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:10px 20px;background:var(--surf);border:1px solid var(--pBd,var(--line2));border-radius:var(--r-p,16px);padding:14px 16px}
.pf-fee-mix dt{font-size:12px;color:var(--ink3)}
.pf-fee-mix dd{margin:3px 0 0;font-size:18px;font-weight:500;font-variant-numeric:tabular-nums}
.pf-fee-mix div:last-child dd{font-weight:650}
.pf-two{display:flex!important;flex-direction:column;gap:1px;min-width:0}
.pf-two b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-num.pf-two,.pf-tr>.pf-num{align-items:flex-end}
.pf-pn{display:flex!important;flex-direction:row!important;align-items:center;gap:7px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-pn i,.pf-qsw{width:8px;height:8px;border-radius:2px;flex:none}
.pf-stw{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px!important;font-size:12px;color:var(--stInk);white-space:nowrap}
.pf-tr[data-st="crit"] .pf-two b,.pf-tr[data-st="warn"] .pf-two b{color:var(--ink)}
.pf-vb{display:flex;flex-direction:column;gap:4px}
.pf-vbt,.pf-dbt{position:relative;display:block;height:8px;border-radius:4px;background:var(--surf2)}
.pf-vbf{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--ink3)}
.pf-vbf[data-st="warn"]{background:var(--warn)}.pf-vbf[data-st="crit"]{background:var(--crit)}
.pf-vbk{position:absolute;top:-2px;bottom:-2px;width:1.5px;margin-left:-.75px;background:var(--ink4)}
.pf-dbb{position:absolute;top:0;bottom:0;background:var(--surf3);border-radius:4px}
.pf-dbz{position:absolute;left:50%;top:-2px;bottom:-2px;width:1.5px;margin-left:-.75px;background:var(--ink4)}
.pf-dbm{position:absolute;top:-2px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:var(--ink2);border:2px solid var(--surf)}
.pf-dbm[data-st="warn"]{background:var(--warn)}.pf-dbm[data-st="crit"]{background:var(--crit)}
.pf-vb small b{color:var(--ink);font-weight:500}
.pf-eq{display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,400px);gap:24px;align-items:start}
.pf-eqm{display:flex;flex-direction:column;gap:36px;min-width:0}
.pf-eqa{position:sticky;top:12px;min-width:0}
.pf-det{gap:12px}
.pf-det0{color:var(--ink3);font-size:12.5px}
.pf-det0 b{color:var(--ink);font-weight:500;font-size:13.5px}
.pf-det0 p{margin:0}
.pf-deth{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.pf-deth h3{margin:0;font-size:16px;font-weight:500;letter-spacing:-.01em}
.pf-deth span{font-size:12px;color:var(--ink3)}
.pf-x{border:0;background:var(--surf2);color:var(--ink2);width:30px;height:30px;border-radius:50%;font-size:18px;line-height:1;cursor:pointer;flex:none}
.pf-x:hover{background:var(--surf3);color:var(--ink)}
.pf-figs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
.pf-fig{display:flex;flex-direction:column;gap:2px;min-width:0}
.pf-fig span{font-size:11.5px;color:var(--ink3)}
.pf-fig b{font-size:20px;font-weight:300;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.pf-fig b small{font-size:12px;color:var(--ink3);letter-spacing:0}
.pf-fig[data-st="warn"] b{color:var(--warnInk)}.pf-fig[data-st="crit"] b{color:var(--critInk)}
.pf-detn{margin:0;font-size:12.5px;color:var(--ink2);text-wrap:pretty}
.pf-detq{margin:0;font-size:15px;text-wrap:pretty}
.pf-lnk{align-self:flex-start;border:0;background:transparent;color:var(--acc);padding:0;font-size:12.5px;cursor:pointer;font-family:inherit}
.pf-lnk:hover{text-decoration:underline}
.pf-tlw svg{display:block;max-width:100%}
.pf-tl0{stroke:var(--line);stroke-width:2}
.pf-tla{fill:var(--ink3)}
.pf-tlb{fill:var(--surf);stroke:var(--ink2);stroke-width:2}
.pf-tlb.warn{stroke:var(--warn)}.pf-tlb.crit{stroke:var(--crit);fill:var(--crit)}
.pf-now{stroke:var(--acc);stroke-width:1.5}
.pf-nowt{fill:var(--acc)}
.pf-nml{display:flex;flex-direction:column}
.pf-nmr{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line2);font-size:12.5px}
.pf-nmr>span{display:flex;flex-direction:column;min-width:0}
.pf-nmr b{font-weight:500}
.pf-nmr small{font-size:11.5px;color:var(--ink3)}
.pf-nmr:hover b{text-decoration:underline}
.pf-nmr.sel b{color:var(--acc)}
.pf-nmr:focus-visible{outline:2px solid var(--acc)}
.pf-empty{padding:16px 2px;color:var(--ink3);font-size:12.5px}
.pf-note{margin:0;font-size:12px;color:var(--ink3);max-width:820px;text-wrap:pretty}
.pf-q{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:20px;align-items:start}
.pf-ql{padding:6px;gap:0;max-height:720px;overflow:auto}
.pf-qr{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 10px;border-radius:10px}
.pf-qr:hover{background:var(--surf2)}
.pf-qr.sel{background:var(--accSoft);box-shadow:inset 0 0 0 1px var(--accLine,var(--acc))}
.pf-qr:focus-visible{outline:2px solid var(--acc)}
.pf-qn{display:flex;flex-direction:column;min-width:0}
.pf-qn b{font-weight:500;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-qn small{font-size:11.5px;color:var(--ink3)}
.pf-qr .pf-stw{font-size:11.5px;max-width:120px;overflow:hidden;text-overflow:ellipsis}
.pf-qc{gap:10px}
.pf-qch{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 14px;align-items:flex-start}
.pf-qch h3{margin:0 0 4px;font-size:16px;font-weight:500;letter-spacing:-.01em}
.pf-qsub{font-size:12px;color:var(--ink3);text-wrap:pretty}
.pf-pt{fill:var(--surf);stroke:var(--ink2);stroke-width:1.5}
.pf-pt.live{fill:var(--acc);stroke:var(--surf)}
.pf-pt.warn{fill:var(--warn);stroke:var(--surf);stroke-width:2}
.pf-pt.crit{fill:var(--crit);stroke:var(--surf);stroke-width:2}
.pf-cl{stroke:var(--ink3);stroke-width:1.2;stroke-dasharray:5 4}
.pf-mean{stroke:var(--ink3);stroke-width:1}
.pf-meant{fill:var(--ink2)}
.pf-spec{stroke:var(--ink);stroke-width:1.4}
.pf-spec.off{stroke:var(--ink4);stroke-dasharray:1 3}
.pf-spect{fill:var(--ink2);font-weight:500}
.pf-recent{fill:var(--surf2)}
.pf-lg-pt{width:9px!important;height:9px!important;border-radius:50%!important;border:1.5px solid var(--ink2);background:var(--surf);box-sizing:border-box}
.pf-lg-pt.live{background:var(--acc);border-color:var(--acc)}.pf-lg-pt.warn{background:var(--warn);border-color:var(--warn)}.pf-lg-pt.crit{background:var(--crit);border-color:var(--crit)}
.pf-lg-ln{width:16px!important;height:0!important;border-top:1.5px dashed var(--ink3);border-radius:0!important}
.pf-lg-sp{width:16px!important;height:0!important;border-top:1.5px solid var(--ink);border-radius:0!important}
.pf-qf{display:flex;flex-direction:column;border-top:1px solid var(--line2);padding-top:10px;gap:2px;font-size:12.5px}
.pf-qf>b{font-weight:500;font-size:13px;padding-bottom:4px}
.pf-qf>span{color:var(--ink3)}
.pf-qfr{all:unset;box-sizing:border-box;display:flex;justify-content:space-between;gap:10px;align-items:center;padding:7px 0;border-top:1px solid var(--line2)}
.pf-qfr>span{display:flex;flex-direction:column;min-width:0}
.pf-qfr b{font-weight:500}
.pf-qfr small{font-size:11.5px;color:var(--ink3)}
.pf-qfr[data-st="crit"] .pf-num small{color:var(--critInk)}.pf-qfr[data-st="warn"] .pf-num small{color:var(--warnInk)}
button.pf-qfr{cursor:pointer}
button.pf-qfr:hover b{text-decoration:underline}
button.pf-qfr:focus-visible{outline:2px solid var(--acc)}
@container (max-width: 1240px){
  .pf-strip{grid-template-columns:repeat(3,minmax(0,1fr))}
  .pf-eq{grid-template-columns:minmax(0,1fr)}
  .pf-eqa{position:static;order:-1}
}
@container (max-width: 980px){
  .pf-2,.pf-2e,.pf-3{grid-template-columns:minmax(0,1fr)}
  .pf-q{grid-template-columns:minmax(0,1fr)}
  .pf-ql{max-height:300px}
  .pf-rank .pf-tr{grid-template-columns:minmax(130px,1.4fr) repeat(4,minmax(70px,.8fr))}
  .pf-rank .pf-tr>:nth-child(n+2):nth-child(-n+5){display:none}
  .pf-en .pf-tr{grid-template-columns:minmax(130px,1.4fr) repeat(4,minmax(70px,.8fr))}
  .pf-en .pf-tr>:nth-child(3),.pf-en .pf-tr>:nth-child(7){display:none}
}
@container (max-width: 720px){
  .pf-root{gap:24px}
  .pf-strip,.pf-root>.pf-strip{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
  .pf-kv{font-size:26px}
  .pf-pumps .pf-tr,.pf-meters .pf-tr{grid-template-columns:minmax(0,1fr) minmax(110px,1fr)}
  .pf-pumps .pf-tr>:nth-child(n+3),.pf-meters .pf-tr>:nth-child(2),.pf-meters .pf-tr>:nth-child(n+4){display:none}
  .pf-tanks .pf-tr{grid-template-columns:minmax(0,1fr) minmax(90px,auto) minmax(80px,auto)}
  .pf-tanks .pf-tr>:nth-child(3){display:none}
  .pf-rank .pf-tr,.pf-en .pf-tr{grid-template-columns:minmax(0,1.3fr) minmax(70px,.8fr) minmax(70px,.8fr)}
  .pf-rank .pf-tr>:nth-child(n+2):nth-child(-n+6),.pf-en .pf-tr>:nth-child(n+2):nth-child(-n+4),.pf-en .pf-tr>:nth-child(n+7){display:none}
  .pf-tr{padding:9px 12px;column-gap:10px}
}
@media (prefers-reduced-motion: reduce){.pf-root *{transition:none!important}}
`;
