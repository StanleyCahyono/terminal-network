// Superhub workspace views for the Lubricant Superhub Maiza Lubrika (MLB), Kendal.
// Rendered with React.createElement by Superhub.dc.html. Simulation only; no equipment is controlled.
let h = null, D = null, ctx = null, I = null, ST = null, A = null, HUB = null, S = null, tz = 'WIB';
const NB = ' ';
export const TABS = [['plan', 'Site plan'], ['orders', 'Orders & lots'], ['marine', 'Marine'], ['tanks', 'Tank farms'], ['blend', 'Blending'], ['fill', 'Filling'], ['wh', 'Warehouse & gate'], ['iso', 'ISO & rail'], ['lab', 'Quality lab'], ['products', 'Products'], ['log', 'Events']];

// ── formatting ──
const T0 = (v, dp = 0) => v == null || !isFinite(v) ? '—' : D.fmt(v, dp) + NB + 't';
const KL = (v, dp = 0) => v == null || !isFinite(v) ? '—' : D.fmt(v, dp) + NB + 'kL';
const PCT = (v, dp = 0) => v == null || !isFinite(v) ? '—' : (v * 100).toFixed(dp) + NB + '%';
const DAYS = v => v == null || !isFinite(v) ? '—' : (v >= 99 ? '99+' : v.toFixed(1)) + NB + 'd';
const HRS = m => m == null || !isFinite(m) ? '—' : (m / 60).toFixed(1) + NB + 'h';
const TM = m => m == null ? '—' : D.tm(m, tz);
const AGO = m => m == null ? '—' : D.dur(Math.max(0, D.NOW - m));
const prodOf = c => D.prod(c);
const shortOf = c => (prodOf(c) || {}).short || c;
const famColor = c => (prodOf(c) || {}).color || 'var(--ink3)';

// ── state tones ──
export function tone(s) {
  if (!s) return 'idle';
  const x = String(s).toLowerCase();
  if (/fault|trip|breakdown|rejected|down|failed|critical|stopped/.test(x)) return 'crit';
  if (/starved|waiting|paused|blocked|jam|anchorage|delayed|on hold|adjust|awaiting ullage|attention|late/.test(x)) return 'warn';
  if (/maintenance|planned|cancelled/.test(x)) return 'off';
  if (/running|filling|discharg|loading|blending|working|exchange|charging|dosing|mixing|transfer|stuffing|lifting|sealing|heating|cleaning|flushing|pigging|line-up|in-process|preparing|berthing|pre-op|post-op|shunting|inspection|brake|settling|receiving|dispatching|unloading|at bay|gate|weigh|saponif|complex|dehydrat|cut-back|additives|consistency|milling|reaction|finishing|charg|in test|turnaround|qc hold|trim|re-test|drain|connecting/.test(x)) return 'run';
  if (/released|passed|done|departed|completed|free|ok|resolved/.test(x)) return 'ok';
  return 'idle';
}
const TC = { run: 'var(--acc)', ok: 'var(--ok)', warn: 'var(--warn)', crit: 'var(--crit)', off: 'var(--ink4)', idle: 'var(--ink4)' };
const TSOFT = { run: 'var(--accSoft)', ok: 'var(--okSoft)', warn: 'var(--warnSoft)', crit: 'var(--critSoft)', off: 'var(--surf2)', idle: 'var(--surf2)' };
const TINK = { run: 'var(--ink)', ok: 'var(--ink)', warn: 'var(--warnInk)', crit: 'var(--critInk)', off: 'var(--ink3)', idle: 'var(--ink3)' };

// ── small building blocks ──
const k = () => undefined; // children are passed positionally, so React matches them by position; explicit keys only where identity matters
const div = (style, ...kids) => { if (style && style.key != null) { const { key, ...st } = style; return h('div', { key, style: st }, ...kids); } return h('div', { style }, ...kids); };
const span = (style, ...kids) => h('span', { style }, ...kids);
const ell = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
// a chip naming one piece of equipment: pressing it opens that equipment's details
function chipBtn(label, t, onClick, on, title) {
  const tn = t || tone(label);
  return h('button', { onClick, title: title || label, 'aria-pressed': on ? 'true' : 'false', className: 'sh-chip sh-press', style: { display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 9px', border: 0, borderRadius: 999, boxShadow: on ? 'inset 0 0 0 1.5px var(--acc)' : 'none', background: TSOFT[tn], color: TINK[tn], font: 'inherit', fontSize: 12, whiteSpace: 'nowrap', maxWidth: '100%', minWidth: 0, cursor: 'pointer' } },
    dot(tn, 6), span({ ...ell }, label));
}
function chip(label, t, title) {
  const tn = t || tone(label);
  return h('span', { title: title || label, className: 'sh-chip', style: { display: 'inline-flex', alignItems: 'center', gap: 6, height: 22, padding: '0 9px', borderRadius: 999, background: TSOFT[tn], color: TINK[tn], fontSize: 12, whiteSpace: 'nowrap', maxWidth: '100%', minWidth: 0 } },
    dot(tn, 6), span({ ...ell }, label));
}
function dot(t, size = 8) { return span({ width: size, height: size, flex: 'none', background: TC[t] || t, display: 'inline-block', borderRadius: '50%' }); }
function sw(color, comp) { return span({ width: 9, height: 9, flex: 'none', display: 'inline-block', background: comp ? `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 4px)` : color, border: comp ? `1px solid ${color}` : 'none' }); }
function bar(frac, color, height = 6, bg) {
  const f = Math.max(0, Math.min(1, frac || 0));
  return div({ height, background: bg || 'var(--surf3)', position: 'relative', overflow: 'hidden', flex: 'none', borderRadius: height / 2 },
    h('div', { className: 'tn-bar', style: { position: 'absolute', left: 0, top: 0, bottom: 0, width: (f * 100).toFixed(1) + '%', background: color || 'var(--acc)' } }));
}
function kv(label, value, o = {}) {
  return div({ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0, padding: '5px 0', borderBottom: o.last ? 0 : '1px solid var(--line2)' },
    span({ color: 'var(--ink3)', fontSize: 12.5, flex: 'none', minWidth: o.w || 128 }, label),
    span({ ...ell, flex: 1, textAlign: 'right', fontFamily: o.f === 'sans' ? 'var(--fsans)' : 'var(--fnum)', fontSize: 13, color: o.color || 'var(--ink)' , whiteSpace: o.wrap ? 'normal' : 'nowrap' }, value));
}
// a value with its unit set smaller and quieter: '2,192 t' → 2,192 t
function num(value, fs, color) {
  const v = String(value), i = v.lastIndexOf(NB), unit = i > 0 && v.length - i <= 4 && !/\d/.test(v.slice(i + 1)) ? v.slice(i + 1) : null;
  return span({ display: 'inline-flex', alignItems: 'baseline', gap: Math.round(fs * 0.12), fontFamily: 'var(--fnum)', fontSize: fs, fontWeight: 300, letterSpacing: '-.025em', lineHeight: 1.08, color: color || 'var(--ink)', minWidth: 0, whiteSpace: 'nowrap' },
    unit ? v.slice(0, i) : v, unit ? span({ fontSize: Math.max(12, Math.round(fs * 0.48)), fontWeight: 400, letterSpacing: 0, color: 'var(--ink3)' }, unit) : null);
}
// a headline figure: the number large and light, its name and context quiet below; no box
function figure(label, value, sub, t, onClick, o = {}) {
  const fs = o.fs || (ctx.mobile ? 24 : 30), warn = t === 'warn' || t === 'crit', body = [
    num(value, fs, warn ? TINK[t] : null),
    span({ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--ink2)', marginTop: 3, ...ell, overflow: 'visible' }, warn ? dot(t, 6) : null, span({ ...ell }, label)),
    sub != null ? span({ fontSize: 11.5, color: 'var(--ink3)', minWidth: 0, overflowWrap: 'anywhere', lineHeight: 1.35 }, sub) : null,
  ];
  const style = { display: 'flex', flexDirection: 'column', gap: 1, padding: o.pad || '4px 2px', minWidth: 0, textAlign: 'left', color: 'var(--ink)', background: 'transparent', border: 0, borderRadius: 'var(--r-c)' };
  return onClick ? h('button', { key: o.key || k(), onClick, className: 'sh-fig', title: o.title, style: { ...style, cursor: 'pointer', font: 'inherit' } }, ...body) : h('div', { key: o.key || k(), style }, ...body);
}
function kpi(label, value, sub, t, onClick) { return figure(label, value, sub, t, onClick, { fs: ctx.mobile ? 22 : 26 }); }
// the workspace's own small stylesheet: hover and focus for figures and cards
const CSS = '.sh-fig{transition:background-color var(--t-med) var(--ease-out)}.sh-fig:hover{background:var(--surf2)!important}.sh-fig:focus-visible{outline:2px solid var(--acc);outline-offset:2px}.sh-card{transition:background-color var(--t-med) var(--ease-out),box-shadow var(--t-med) var(--ease-out)}.sh-card:hover{background:var(--surf3)!important}';
function section(title, right, kids, o = {}) {
  return h('section', { key: o.key || 's-' + title, 'aria-label': o.aria || title, className: o.cls || 'tn-rise', style: { background: 'var(--surf)', borderRadius: 'var(--r-p)', minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', ...(o.style || {}) } },
    div({ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px 8px', minWidth: 0, flexWrap: 'wrap' },
      h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 500, letterSpacing: '-.005em', ...ell, flex: '1 1 auto' } }, title),
      right ? div({ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0, justifyContent: 'flex-end' }, ...(Array.isArray(right) ? right : [right])) : null),
    div({ padding: o.pad != null ? (o.pad === 0 ? '0 0 6px' : o.pad) : '4px 16px 16px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: o.gap != null ? o.gap : 8, ...(o.body || {}) }, ...(Array.isArray(kids) ? kids : [kids])));
}
function grid(min, kids, gap = 10) { return div({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))`, gap, minWidth: 0 }, ...kids); }
// stock cover in days: a hub turning its tanks every few days is short below 3.5 days and critical below 2
const covInk = d => d < 2 ? 'var(--critInk)' : d < 3.5 ? 'var(--warnInk)' : 'var(--ink)';
function seg(list, cur, onPick, aria) {
  return h('div', { role: 'group', 'aria-label': aria, style: { display: 'flex', border: '1px solid var(--line)', flexWrap: 'wrap', minWidth: 0 } },
    ...list.map(([id, label], i) => h('button', { key: id, onClick: () => onPick(id), 'aria-pressed': cur === id ? 'true' : 'false', className: 'sh-seg', style: { height: 28, padding: '0 10px', border: 0, borderLeft: i ? '1px solid var(--line)' : 0, background: cur === id ? 'var(--ink)' : 'var(--surf)', color: cur === id ? 'var(--surf)' : 'var(--ink)', fontSize: 12.5, whiteSpace: 'nowrap', cursor: 'pointer' } }, label)));
}
// a list table: columns [{ label, w (css grid track), f: row → text|element, align, mono }]
function table(cols, rows, o = {}) {
  const tpl = cols.map(c => c.w || 'minmax(0,1fr)').join(' ');
  const head = div({ display: 'grid', gridTemplateColumns: tpl, gap: 10, padding: '6px 16px', borderBottom: '1px solid var(--line2)', fontSize: 11.5, color: 'var(--ink3)', position: o.sticky ? 'sticky' : 'static', top: 0, background: 'var(--surf)', zIndex: 1 },
    ...cols.map(c => span({ ...ell, textAlign: c.align || 'left' }, c.label)));
  const body = rows.length ? rows.map((r, i) => {
    const cells = cols.map(c => { const v = c.f(r); return span({ ...ell, textAlign: c.align || 'left', fontFamily: c.mono ? 'var(--fnum)' : 'var(--fsans)', fontSize: 12.5, color: c.color ? c.color(r) : 'var(--ink)', display: 'flex', alignItems: 'center', gap: 6, justifyContent: c.align === 'right' ? 'flex-end' : 'flex-start' }, ...(Array.isArray(v) ? v : [typeof v === 'string' || typeof v === 'number' ? span({ ...ell, display: 'block' }, v) : v])); });
    const on = o.selected && o.selected(r), style = { display: 'grid', gridTemplateColumns: tpl, gap: 10, padding: '8px 16px', borderBottom: '1px solid var(--line2)', alignItems: 'center', minWidth: 0, background: on ? 'var(--accSoft)' : 'transparent', boxShadow: on ? 'inset 3px 0 0 var(--acc)' : 'none', textAlign: 'left', width: '100%', font: 'inherit', color: 'var(--ink)' };
    return o.onRow ? h('button', { key: o.key ? o.key(r) : i, onClick: () => o.onRow(r), 'aria-pressed': on ? 'true' : 'false', className: 'sh-row', style: { ...style, border: 0, borderBottom: '1px solid var(--line2)', cursor: 'pointer' } }, ...cells) : h('div', { key: o.key ? o.key(r) : i, style }, ...cells);
  }) : [div({ padding: '14px 16px', fontSize: 12.5, color: 'var(--ink3)' }, o.empty || 'Nothing to show.')];
  return div({ minWidth: 0, overflowX: o.scroll ? 'auto' : 'visible', maxHeight: o.max || 'none', overflowY: o.max ? 'auto' : 'visible' }, div({ minWidth: o.minW || 0 }, head, ...body));
}
function empty(text) { return div({ padding: '12px 2px', fontSize: 12.5, color: 'var(--ink3)' }, text); }
function btn(label, onClick, o = {}) {
  return h('button', { key: o.key || label, onClick, title: o.title, className: 'sh-press', style: { height: 30, padding: '0 11px', border: '1px solid ' + (o.primary ? 'var(--ink)' : 'var(--line)'), background: o.primary ? 'var(--ink)' : 'var(--surf)', color: o.primary ? 'var(--surf)' : 'var(--ink)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', cursor: 'pointer', flex: 'none' } }, o.icon || null, label);
}
// tile: a pressable card for an asset (tank, blender, line, crane …)
function tile(o) {
  const tn = o.tone || 'idle', on = !!o.on;
  return h('button', { key: o.key, onClick: o.onClick, 'aria-pressed': on ? 'true' : 'false', title: o.title || (o.state ? `${o.id} · ${o.state}` : o.id), className: 'sh-tile sh-card', style: { display: 'flex', flexDirection: 'column', gap: 5, padding: '10px 12px 11px', minWidth: 0, textAlign: 'left', font: 'inherit', color: 'var(--ink)', background: on ? 'var(--accSoft)' : 'var(--surf2)', border: 0, borderRadius: 'var(--r-c)', boxShadow: on ? 'inset 0 0 0 1px var(--acc)' : 'none', cursor: 'pointer', position: 'relative' } },
    div({ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }, o.sw || null, span({ fontFamily: o.sans ? 'var(--fsans)' : 'var(--fid)', fontSize: 13, fontWeight: 500, flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, o.id), o.state ? span({ ...ell, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, fontSize: 11.5, color: tn === 'idle' || tn === 'off' ? 'var(--ink3)' : TINK[tn] }, tn === 'idle' ? null : dot(tn, 6), span({ ...ell }, o.state)) : span({ flex: 1 })),
    o.line1 != null ? span({ ...ell, fontSize: 12.5, color: 'var(--ink2)' }, o.line1) : null,
    o.line2 != null ? span({ ...ell, fontSize: 11.5, color: 'var(--ink3)' }, o.line2) : null,
    o.frac != null ? bar(o.frac, o.barColor || TC[tn], 3) : null);
}

// ── site plan (viewBox 1200 × 800): a top-down plan of the superhub ──────────────────────────────────────────
// Sea and jetties in the north; the north pipe rack runs along the quay and turns south down the spine rack between the
// tank farms (west) and the process buildings (middle); the middle rack crosses east to the ISO station. Tanks are drawn
// to one scale from their real diameters; buildings are footprints with their live equipment inside. Every live movement
// in or out of a tank is drawn in its product colour along the racks, with a soft glow and moving pulses.
const SANS = "'Hanken Grotesk', system-ui, sans-serif";
const PAL = {
  light: { bg: '#e9ebed', land: '#f3f4f5', fence: '#b7bcc2', road: '#e3e5e8', roadLine: '#c3c7cc', bund: '#eceef0', bundBd: '#c9ccd1', wall: '#b3b8be', water: '#dfe7ec', wave: '#c9d6de', waterBd: '#b9c6cf', quay: '#d9dbde', pipe: '#c5c9ce', rack: '#e6e8eb', bld: '#e6e8eb', roof: '#d9dce0', bldBd: '#c2c6cb', txt: '#171a20', txt2: '#3a3d42', mute: '#5c5e62', faint: '#7c8187', shellA: '#e3e5e8', shellB: '#ffffff', shellBd: '#7d838a', track: '#dcdfe2', hull: '#f8f8f9', hullBd: '#6b7077', sel: '#3e6ae1', selSoft: 'rgba(62,106,225,.10)', run: '#3e6ae1', ok: '#1f9d55', warn: '#c27a00', crit: '#cf3b2e', idle: '#cdd1d5', empty: '#ffffff', hatch: 'rgba(23,26,32,.28)', rail: '#9aa0a7', sleeper: '#d7dadd', pulse: '#ffffff', glow: 0.13, box: '#c2c7cd' },
  dark: { bg: '#0b0d0f', land: '#111316', fence: '#2c3238', road: '#181b1f', roadLine: '#2b3036', bund: '#15181b', bundBd: '#272c32', wall: '#3a4148', water: '#0c1419', wave: '#15212a', waterBd: '#22323d', quay: '#1d2125', pipe: '#2a3036', rack: '#15181b', bld: '#191c20', roof: '#1f2328', bldBd: '#2c3137', txt: '#f4f5f6', txt2: '#c3c7cd', mute: '#8c929a', faint: '#666d75', shellA: '#14171a', shellB: '#2a2e33', shellBd: '#6d747c', track: '#23272c', hull: '#1c1f23', hullBd: '#7d848c', sel: '#5f87f2', selSoft: 'rgba(95,135,242,.13)', run: '#5f87f2', ok: '#34c274', warn: '#f2a43a', crit: '#f0473d', idle: '#353b42', empty: '#111316', hatch: 'rgba(0,0,0,.5)', rail: '#4d555d', sleeper: '#22262b', pulse: '#ffffff', glow: 0.2, box: '#3d444c' },
};
let P = PAL.dark;
const txt = (x, y, s, o = {}) => h('text', { key: o.key, x, y, textAnchor: o.a || 'start', fontFamily: SANS, fontSize: o.fs || 12, fontWeight: o.fw || 400, fill: o.c || P.txt, letterSpacing: o.ls, transform: o.rot ? `rotate(${o.rot} ${x} ${y})` : undefined, dominantBaseline: o.mid ? 'middle' : undefined, paintOrder: o.halo ? 'stroke' : undefined, stroke: o.halo || undefined, strokeWidth: o.halo ? 3 : undefined, strokeLinejoin: o.halo ? 'round' : undefined, style: { pointerEvents: 'none' } }, s);
const rect = (x, y, w, hh, st, o = {}) => h('rect', { key: o.key, x, y, width: Math.max(0, w), height: Math.max(0, hh), rx: o.rx, className: o.cls, style: st }, o.title ? h('title', null, o.title) : null);
const stc = t => ({ run: P.run, ok: P.ok, warn: P.warn, crit: P.crit, off: P.idle, idle: P.idle })[t] || t;
// text measurement, so plan labels are fitted and never collide
const MEAS = new Map(); let CTX;
function textW(s, fs, wt = 400) {
  const key = wt + '|' + fs + '|' + s; let w = MEAS.get(key);
  if (w === undefined) {
    if (CTX === undefined) { CTX = null; try { CTX = document.createElement('canvas').getContext('2d'); if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => MEAS.clear()); } catch (e) { CTX = null; } }
    if (CTX) { CTX.font = `${wt} ${fs}px ${SANS}`; w = CTX.measureText(s).width; } else w = s.length * fs * 0.56;
    if (MEAS.size > 4000) MEAS.clear(); MEAS.set(key, w);
  }
  return w;
}
function clip(s, max, fs, wt = 400) {
  s = String(s); if (textW(s, fs, wt) <= max - 1.5) return s;
  let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (textW(s.slice(0, m).trimEnd() + '…', fs, wt) <= max - 1.5) lo = m; else hi = m - 1; }
  return lo > 0 ? s.slice(0, lo).trimEnd() + '…' : '';
}
// polyline with rounded elbows
function rpath(pp, r = 6) {
  if (pp.length < 2) return '';
  let d = `M${pp[0][0].toFixed(1)} ${pp[0][1].toFixed(1)}`;
  for (let i = 1; i < pp.length - 1; i++) {
    const [ax, ay] = pp[i - 1], [bx, by] = pp[i], [cx, cy] = pp[i + 1], l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by);
    if (l1 < 0.5 || l2 < 0.5) continue;
    const rr = Math.min(r, l1 / 2, l2 / 2), p1 = [bx - (bx - ax) / l1 * rr, by - (by - ay) / l1 * rr], p2 = [bx + (cx - bx) / l2 * rr, by + (cy - by) / l2 * rr];
    d += `L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}Q${bx.toFixed(1)} ${by.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const z = pp[pp.length - 1]; return d + `L${z[0].toFixed(1)} ${z[1].toFixed(1)}`;
}
// a plan zone: a quiet name and one headline figure; the whole area opens the zone's details
function zoneG(id, r, title, fig, kids, label, o = {}) {
  const [x, y, w, hh] = r, on = ST.zone === id, dg = DRILL[id] && A.drill ? DRILL[id] : null, pick = () => dg ? A.drill(dg) : A.zone(id);
  ZRECT[id] = r;
  const inside = ST.drill && dg === ST.drill; // drilled into: the detail layer replaces this zone's overview glyphs
  if (!inside) zoneLabel(id, r, title, fig, o);
  return h('g', { key: 'z-' + id, className: 'sh-zone shp-in', role: 'button', tabIndex: 0, 'aria-label': (label || title) + (dg ? ' — zoom into the zone' : ' — show details'), 'aria-pressed': on ? 'true' : 'false', onClick: pick, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }, style: { animationDelay: (o.i || 0) * 35 + 'ms' } },
    h('rect', { key: 'zbg', x, y, width: w, height: hh, rx: 10, className: 'sh-zbg', fill: on ? P.selSoft : 'transparent', stroke: on ? P.sel : 'transparent', strokeWidth: on ? 1.6 : 1 }),
    ...(inside ? [] : kids));
}
let TOP = []; // zone names and figures, drawn above the flows
function zoneLabel(id, r, title, fig, o = {}) {
  const [x, y, w] = r, on = ST.zone === id, halo = id === 'marine' ? P.water : P.land;
  if (title) TOP.push(txt(x + 10, y + 16, title, { key: 'zt' + id, fs: 12.5, fw: 500, c: on ? P.sel : P.txt2, halo }));
  if (fig) TOP.push(txt(o.inline ? x + 10 + textW(title, 12.5, 500) + 8 : x + w - 10, y + 17, fig, { key: 'zf' + id, fs: o.figFs || 17, fw: 300, c: o.figC || P.txt, a: o.inline ? 'start' : 'end', ls: '-0.02em', halo }));
}
// a plan item that opens its own details; the press stops here instead of opening the zone underneath.
// box = [x, y, w, h], or { c: [cx, cy, r] } for a round item; the transparent hit area widens tiny targets by pad
function hit(kind, id, box, kids, o = {}) {
  const on = isSel(kind, id), sel = on ? { fill: 'transparent', stroke: P.sel, strokeWidth: 2 } : { fill: 'transparent' };
  let hb;
  if (box.c) { const [cx, cy, r] = box.c; hb = h('circle', { key: 'hb', cx, cy, r: r + (o.pad ?? 2), className: 'sh-hitbox', style: sel }, o.title ? h('title', null, o.title) : null); }
  else { const [x, y, w, hh] = box, [px, py] = Array.isArray(o.pad) ? o.pad : [o.pad ?? 1.5, o.pad ?? 1.5]; hb = h('rect', { key: 'hb', x: x - px, y: y - py, width: w + 2 * px, height: hh + 2 * py, rx: o.rx ?? 2, className: 'sh-hitbox', style: sel }, o.title ? h('title', null, o.title) : null); }
  return h('g', { key: o.key || 'h-' + kind + id, className: 'sh-hit' + (on ? ' on' : ''), onClick: e => { e.stopPropagation(); A.sel(kind, id); } }, ...kids, hb);
}
// a building footprint with a faint roof texture
const building = (key, x, y, w, hh, o = {}) => h('g', { key },
  rect(x + 2, y + 3, w, hh, { fill: '#000', opacity: ctx.theme === 'dark' ? 0.35 : 0.06 }, { rx: 4 }),
  rect(x, y, w, hh, { fill: o.fill || P.bld, stroke: o.stroke || P.bldBd, strokeWidth: 1 }, { rx: 4 }),
  o.flat ? null : rect(x + 1, y + 1, w - 2, hh - 2, { fill: 'url(#shpRoof)' }, { rx: 3 }));
const BUND_LABEL = { 'BOT-A': 'A · SN150/500', 'BOT-B': 'B · SN500', 'BOT-C': 'C · BS150', 'BOT-D': 'D · 150N/600N', 'BOT-E': 'E · Group III', 'BOT-F': 'F · specialty', AUX: 'Slop & service' };
const VW = { IMP: 70, CST: 56, ADD: 54, FBC: 48, SPOB: 34, FDR: 84, BXP: 60, BXB: 38 };
const VC = { IMP: 'oklch(0.55 0.10 230)', CST: 'oklch(0.62 0.09 75)', ADD: 'oklch(0.58 0.11 310)', FBC: 'oklch(0.60 0.10 150)', SPOB: 'oklch(0.62 0.08 190)', FDR: 'oklch(0.55 0.04 260)', BXP: 'oklch(0.52 0.12 25)', BXB: 'oklch(0.60 0.11 350)' };
const HEAT = 'oklch(0.66 0.09 55)'; // steam heating points in the ISO yard
const ISO_COL = { EC: 'oklch(0.80 0.03 230)', ED: 'oklch(0.70 0.07 60)', FO: 'oklch(0.58 0.12 150)', IF: 'oklch(0.58 0.12 280)', ER: 'oklch(0.72 0.02 260)', RP: 'oklch(0.60 0.15 25)' };

// ── static geometry (computed once) ──
const SCALE = 1.55;                                  // px per metre in the tank farms
const SPX = i => 431 + 4 * i;                        // spine rack lanes
const RNY = [143, 148];                              // north rack: marine in, marine out
const RMY = [403, 407, 411, 415, 419];               // middle rack: ISO in, to blending, blend to tanks, to filling, to ISO/bulk
const BHY = [307, 311, 315, 319, 323];               // base-oil header: marine in, marine out, ISO/road in, to blending, out
const FHY = [542, 546, 550, 554];                    // finished-product header: marine out, blend in, to filling, out
const AHY = 270;                                     // additive header, straight down into the blend halls
const JX = { J1: 60, J2: 160, J3: 262, J4: 352, J5: 446, J6: 540, J7: 622, J8: 846, J9: 962 };
const JHEAD = 74;                                    // jetty head (manifold) y
let GEO = null;
// the fill ring sits outside the shell of a large tank and on the rim of a small one
const ringR = r => r >= 12 ? r + 2.6 : Math.max(2.2, r - 1.1);
const ringW = r => r >= 12 ? 3 : r >= 6 ? 2.2 : 1.6;
const ringOuter = r => Math.max(r, ringR(r) + ringW(r) / 2);
function geometry() {
  if (GEO) return GEO;
  const T = S._all, G = { tanks: {}, bunds: [], blenders: {}, gunits: {}, hoppers: {}, lines: {}, cranes: {}, bays: {} };
  const byBund = {}; Object.values(T).forEach(t => { (byBund[t.bund] = byBund[t.bund] || []).push(t); });
  Object.values(byBund).forEach(l => l.sort((a, b) => a.id < b.id ? -1 : 1));
  // a row of bunds along a header: 'up' bunds sit above it (bottom on yEdge), 'down' bunds below it (top on yEdge)
  const row = (ids, x0, yEdge, side, kf, hy, o = {}) => {
    let x = x0;
    ids.forEach(id => {
      const ks = byBund[id] || [], n = ks.length, cols = (o.cols && o.cols[id]) || (n <= 2 ? n : Math.ceil(n / 2)), rows = Math.ceil(n / cols), dm = Math.max(...ks.map(t => t.diam));
      const rm = dm / 2 * SCALE, cell = Math.max(10, dm * kf * SCALE, 2 * ringOuter(rm) + 3), m = 6, w = cols * cell + 2 * m, hh = rows * cell + 2 * m, y = side === 'up' ? yEdge - hh : yEdge;
      G.bunds.push({ id, x, y, w, h: hh, side, zone: ks[0] && ks[0].zone, n });
      ks.forEach((t, i) => {
        const rr = Math.floor(i / cols), ci = i % cols, rowI = side === 'up' ? rows - 1 - rr : rr;
        const cx = x + m + cell * (ci + 0.5), cy = y + m + cell * (rowI + 0.5), r = Math.max(3.6, t.diam / 2 * SCALE);
        G.tanks[t.id] = { cx, cy, r, far: rr > 0, gx: cx + cell / 2, dir: side === 'up' ? 1 : -1, hy, cell };
      });
      x += w + (o.gap || 12);
    });
  };
  row(['BOT-A', 'BOT-B', 'BOT-C'], 22, 302, 'up', 1.32, BHY);
  row(['BOT-D', 'BOT-E', 'BOT-F', 'AUX'], 22, 328, 'down', 1.32, BHY, { cols: { AUX: 4 } });
  row(['ADD'], 474, 262, 'up', 1.32, null, { cols: { ADD: 5 } });
  row(['FPT-1', 'FPT-2', 'FPT-3'], 22, 538, 'up', 1.25, FHY);
  row(['FPT-4', 'FPT-5', 'FPT-6', 'FPT-7', 'FPT-8'], 22, 558, 'down', 1.25, FHY, { cols: { 'FPT-6': 4, 'FPT-7': 4, 'FPT-8': 4 }, gap: 10 });
  // blend halls: three buildings side by side above the middle rack
  const halls = [['North', ['ILB-1', 'ILB-2', 'ABB-01', 'ABB-02', 'ABB-03', 'ABB-04'], 2], ['South', ['ILB-3', 'ABB-05', 'ABB-06', 'ABB-07', 'ABB-08', 'ABB-09', 'ABB-10'], 3], ['Kettle', ['SBB-01', 'SBB-02', 'SBB-03', 'SBB-04', 'SBB-05', 'SBB-06', 'SBB-07', 'SBB-08', 'SBB-09', 'SBB-10'], 4]];
  G.halls = []; let hx = 474;
  halls.forEach(([name, ids, cols]) => {
    const w = cols * 24 + 12; G.halls.push({ name, x: hx, y: 306, w, h: 90 });
    ids.forEach((id, i) => { const ci = i % cols, ri = Math.floor(i / cols), cx = hx + 6 + 24 * (ci + 0.5), cy = 306 + 26 + 22 * ri; G.blenders[id] = { cx, cy, r: 8, gx: cx + 12, ilb: id.startsWith('ILB') }; });
    hx += w + 8;
  });
  // grease plant: contactors, open kettles and finishing kettles, then the four hoppers
  G.grease = { x: 744, y: 306, w: 62, h: 90 };
  ['CT-1', 'CT-2', 'CT-3', 'OK-1', 'OK-2', 'FK-1', 'FK-2', 'FK-3', 'FK-4', 'FK-5', 'FK-6'].forEach((id, i) => { const ci = i % 3, ri = Math.floor(i / 3), cx = 744 + 11 + 20 * ci, cy = 306 + 12 + 19 * ri; G.gunits[id] = { cx, cy, r: 7 }; });
  ['GH-1', 'GH-2', 'GH-3', 'GH-4'].forEach((id, i) => { G.hoppers[id] = { x: 750 + i * 13, y: 375, w: 10, h: 14 }; });
  // filling halls below the middle rack
  const fh = [['P', 'Hall P · packaging'], ['D', 'Hall D · drums & IBC'], ['G', 'Hall G · grease']]; G.fill = []; let fx = 474;
  fh.forEach(([hall, name]) => {
    const ids = S.lines.filter(l => l.hall === hall).map(l => l.id), w = ids.length * 8.4 + 12;
    G.fill.push({ hall, name, x: fx, y: 452, w, h: 92 });
    ids.forEach((id, i) => { G.lines[id] = { x: fx + 6 + 8.4 * (i + 0.5), top: 458, h: 62 }; });
    fx += w + 8;
  });
  // ISO station: 18 positions in four bays below the middle rack
  let cx0 = 834; ['A', 'B', 'C', 'D'].forEach(bay => { S.isoCranes.filter(c => c.bay === bay).forEach(c => { G.cranes[c.id] = { x: cx0, top: 438, bay }; cx0 += 9; }); cx0 += 5; });
  // bulk tanker loading and discharge bays, materials receiving docks
  S.bays.forEach(b => {
    if (b.cls === 'BLK' || b.cls === 'UNL') { const i = +b.id.slice(3) - 1, x0 = b.cls === 'BLK' ? 34 : 230; G.bays[b.id] = { x: x0 + i * 14 + Math.floor(i / 4) * 4, top: 636, w: 10, h: 30 }; }
    else if (b.cls === 'MAT') { const i = +b.id.slice(3) - 1; G.bays[b.id] = { x: 34 + i * 14.6, top: 700, w: 10, h: 16 }; }
    else if (b.cls === 'PKG') { const i = +b.id.slice(2) - 1; G.bays[b.id] = { x: 476 + i * 5.2, top: 654, w: 3.6, h: 14 }; }
    else if (b.cls === 'STF') { const i = +b.id.slice(3) - 1, ri = Math.floor(i / 14), ci = i % 14; G.bays[b.id] = { x: 836 + ci * 12.6, top: 640 + ri * 40, w: 9, h: 28 }; }
  });
  return (GEO = G);
}

// ── live flows: every tank moving product in or out, routed tank → header → spine → rack → equipment ──
// endpoint of a flow at a piece of equipment (or a jetty), as the leg from its rack lane to the equipment
function endpoint(who, G) {
  if (!who) return null;
  const j = S.jetties.find(x => { const v = x.vessel && S.vessels.find(y => y.id === x.vessel); return v && (v.name === who || v.id === who); });
  if (j) return { rack: 'N', leg: y => [[JX[j.id], y], [JX[j.id], JHEAD]], x: JX[j.id], area: j.id };
  const b = G.blenders[who]; if (b) return { rack: 'M', leg: y => [[b.gx, y], [b.gx, b.cy], [b.cx + b.r + 1, b.cy]], x: b.gx, area: who };
  const g = G.gunits[who]; if (g) return { rack: 'M', leg: y => [[775, y], [775, G.grease.y + G.grease.h]], x: 775, area: 'grease' };
  const l = G.lines[who]; if (l) return { rack: 'M', leg: y => [[l.x, y], [l.x, l.top]], x: l.x, area: who };
  let c = G.cranes[who]; if (!c) { const ic = S.isoCranes.find(x => x.iso && x.iso.id === who); if (ic) c = G.cranes[ic.id]; }
  if (c) return { rack: 'M', leg: y => [[c.x, y], [c.x, c.top]], x: c.x, area: 'iso' };
  let bay = G.bays[who]; if (!bay) { const tk = S.trucks.find(x => x.id === who || x.plate === who); if (tk && tk.bay) bay = G.bays[tk.bay]; }
  if (bay && bay.top >= 600 && bay.x < 420) return { rack: 'S', leg: y => [[bay.x + bay.w / 2, y], [bay.x + bay.w / 2, bay.top + bay.h]], x: bay.x, area: 'bulk' };
  return null;
}
function flows(G) {
  const out = [], TT = S._all;
  const tankLeg = (a, hy) => a.far ? [[a.cx + a.r, a.cy], [a.gx, a.cy], [a.gx, hy]] : [[a.cx, a.cy + a.dir * a.r], [a.cx, hy]];
  // stream → lane indices on each rack it uses
  const L = { mIn: { sp: 0, n: 0, b: 0 }, mOut: { sp: 1, n: 1, b: 1, f: 0 }, xIn: { sp: 2, m: 0, b: 2, s: 674 }, toB: { sp: 3, m: 1, b: 3, f: 3 }, bIn: { sp: 4, m: 2, f: 1 }, toF: { sp: 5, m: 3, f: 2 }, xOut: { sp: 6, m: 4, b: 4, f: 3, s: 678 } };
  const route = (t, a, e, dir) => {
    if (t.zone === 'ADD') { // additives drop straight from their header into the blend halls
      if (e.rack !== 'M') return null;
      const pp = [...tankLeg(a, AHY), [e.x, AHY], ...e.leg(AHY).slice(1)];
      return dir > 0 ? pp.reverse() : pp;
    }
    const fin = t.zone === 'FPT';
    const st = dir > 0 ? (e.rack === 'N' ? 'mIn' : e.area === 'iso' || e.area === 'bulk' ? 'xIn' : 'bIn') : (e.rack === 'N' ? 'mOut' : e.area === 'iso' || e.area === 'bulk' ? 'xOut' : fin ? 'toF' : 'toB');
    const ln = L[st], hy = fin ? FHY[ln.f ?? 0] : BHY[ln.b ?? 0], sx = SPX(ln.sp);
    const yr = e.rack === 'N' ? RNY[ln.n ?? 0] : e.rack === 'M' ? RMY[ln.m ?? 0] : (ln.s || 676);
    const pp = [...tankLeg(a, hy), [sx, hy], [sx, yr], ...e.leg(yr)];
    return dir > 0 ? pp.reverse() : pp;
  };
  Object.values(TT).forEach(t => {
    const a = G.tanks[t.id]; if (!a) return;
    const col = (prodOf(t.code) || {}).color || P.mute;
    if (t.pIn > 0.01) {
      let src = t.recv || null;
      if (!src) { const bt = (t.batch || t.inBatch) && S.batches.find(b => b.id === (t.inBatch || t.batch)); src = bt ? bt.blender : t.duty; }
      const e = endpoint(src, G);
      if (e) { const pp = route(t, a, e, 1); if (pp) out.push({ id: t.id + '<' + e.area, pp, col, rate: t.pIn * 12, tank: t, dir: 'in', who: src }); }
    }
    if (t.pOut > 0.01 && t.duty) {
      const e = endpoint(t.duty, G);
      if (e) { const pp = route(t, a, e, -1); if (pp) out.push({ id: t.id + '>' + e.area, pp, col, rate: t.pOut * 12, tank: t, dir: 'out', who: t.duty }); }
    }
  });
  return out.sort((a, b) => b.rate - a.rate).slice(0, 48);
}

// ── glyphs ──
// a tank seen from above, to its real diameter: fixed cone roof, its fill as a ring in the product colour, the fill at the centre
function planTank(t, a, live) {
  const { cx, cy, r } = a, free = t.free || t.state === 'Free', fill = Math.max(0, Math.min(1, t.vol / t.nominal)), col = free ? P.mute : (prodOf(t.code) || {}).color || P.mute;
  const hold = t.state === 'QC hold' || t.q !== 'Released', R2 = ringR(r), sw = ringW(r), E = [];
  E.push(h('circle', { key: 'sh', cx: cx + 1.6, cy: cy + 2.2, r, fill: '#000', opacity: ctx.theme === 'dark' ? 0.4 : 0.1 }));
  E.push(h('circle', { key: 'shell', cx, cy, r, fill: free ? P.empty : 'url(#shpRoof2)', stroke: P.shellBd, strokeWidth: r >= 8 ? 1 : 0.8, strokeDasharray: free ? '2 2' : undefined }));
  if (!free) E.push(h('circle', { key: 'tint', cx, cy, r: r - 0.6, fill: col, opacity: ctx.theme === 'dark' ? 0.2 : 0.16 }));
  if (r >= 9 && !free) { const n = r >= 15 ? 12 : 8; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; E.push(h('line', { key: 'sp' + i, x1: cx + Math.cos(an) * r * 0.22, y1: cy + Math.sin(an) * r * 0.22, x2: cx + Math.cos(an) * (r - 1.2), y2: cy + Math.sin(an) * (r - 1.2), stroke: P.shellBd, strokeWidth: 0.5, opacity: 0.4 })); } }
  if (r >= 9) E.push(h('circle', { key: 'vent', cx, cy, r: Math.max(1.6, r * 0.09), fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.7 }));
  // fill ring: track, then the arc from twelve o'clock; dashed while awaiting release
  E.push(h('circle', { key: 'trk', cx, cy, r: R2, fill: 'none', stroke: P.track, strokeWidth: sw }));
  if (!free && fill > 0.004) {
    const f = Math.min(0.9999, fill), an = -Math.PI / 2 + f * Math.PI * 2;
    E.push(h('path', { key: 'ring', d: `M${cx} ${(cy - R2).toFixed(2)}A${R2} ${R2} 0 ${f > 0.5 ? 1 : 0} 1 ${(cx + Math.cos(an) * R2).toFixed(2)} ${(cy + Math.sin(an) * R2).toFixed(2)}`, fill: 'none', stroke: col, strokeWidth: sw, strokeDasharray: hold ? (r >= 8 ? '3 2' : '2 1.5') : undefined, strokeLinecap: hold ? 'butt' : 'round' }));
  }
  if (t.state === 'Cleaning') E.push(h('path', { key: 'cl', d: `M${cx - r * 0.5} ${cy + r * 0.5}L${cx + r * 0.5} ${cy - r * 0.5}`, stroke: P.mute, strokeWidth: 1.2 }));
  if (live && r >= 6) E.push(h('circle', { key: 'live', cx, cy, r: R2 + sw / 2 + 1.6, fill: 'none', stroke: live, strokeWidth: 1, opacity: 0.55, className: 'shp-breathe' }));
  if (r >= 13 && !free) E.push(txt(cx, cy + 4, Math.round(fill * 100) + '', { key: 'v', a: 'middle', fs: r >= 17 ? 13 : 11.5, fw: 300, c: P.txt, ls: '-0.02em' }));
  const title = `${t.id} · ${free ? 'Free, clean swing tank' : shortOf(t.code)} · ${Math.round(fill * 100)} % · ${D.fmt(t.vol)} of ${D.fmt(t.nominal)} kL · ${t.state === 'QC hold' ? 'Quality hold' : t.status}${t.duty && !/Fill planned/.test(t.duty) ? ' · ' + t.duty : ''}\nØ ${t.diam} m × ${t.height} m`;
  return hit('tank', t.id, { c: [cx, cy, R2 + 1] }, E, { key: 'tk' + t.id, pad: Math.max(1, 6 - r), title });
}
// a vessel from above, bow east, cargo tanks along the deck showing what is left aboard (or loaded), deckhouse aft
function vesselGlyph(v, cx, y, w) {
  const hh = v.cls === 'FDR' ? 18 : v.cls === 'SPOB' || v.cls === 'BXB' ? 12 : 15, x0 = cx - w / 2, x1 = cx + w / 2, y0 = y - hh / 2, y1 = y + hh / 2, bow = Math.min(16, w * 0.22);
  const inb = !!(HUB.info.VCLS[v.cls] && HUB.info.VCLS[v.cls].dir === 'in');
  const tot = v.parcels.reduce((a, p) => a + p.t, 0), done = v.parcels.reduce((a, p) => a + p.done, 0), prog = v.moves ? v.moves.done / Math.max(1, v.moves.planned) : tot ? done / tot : 0;
  const live = /Discharging|Loading|Exchange/.test(v.state) && !v.pause, tn = v.pause ? 'warn' : live ? 'run' : 'idle';
  const cur = v.parcels[v.pi] || v.parcels.find(p => p.state === 'Pumping') || v.parcels[0], col = cur ? (prodOf(cur.code) || HUB.info.COMP[cur.code] || {}).color || VC[v.cls] : VC[v.cls];
  const E = [h('path', { key: 'hull', d: `M${x0 + 3} ${y0}H${x1 - bow}Q${x1} ${y0 + 1} ${x1 + 2} ${y}Q${x1} ${y1 - 1} ${x1 - bow} ${y1}H${x0 + 3}Q${x0} ${y1} ${x0} ${y1 - 3}V${y0 + 3}Q${x0} ${y0} ${x0 + 3} ${y0}Z`, fill: P.hull, stroke: v.pause ? P.warn : P.hullBd, strokeWidth: v.pause ? 1.4 : 1 })];
  E.push(rect(x0 + 3, y0 + 3, 9, hh - 6, { fill: P.shellB, stroke: P.hullBd, strokeWidth: 0.6 }, { key: 'house', rx: 1.5 }));
  if (v.cls === 'FDR') { const n = Math.floor((w - bow - 18) / 7); for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const on = (i * 2 + j) / (n * 2) < (v.moves ? 1 - prog * 0.6 : 0.6); E.push(rect(x0 + 15 + i * 7, y0 + 3 + j * (hh - 6) / 2, 6, (hh - 6) / 2 - 1, { fill: on ? P.box : 'none', stroke: P.hullBd, strokeWidth: 0.4 }, { key: 'c' + i + j })); } }
  else {
    const n = Math.max(3, Math.min(8, Math.round((w - bow - 16) / 8))), cw = (w - bow - 16) / n, left = inb ? 1 - prog : prog;
    for (let i = 0; i < n; i++) { const on = (n - i) / n <= left + 1e-6; E.push(rect(x0 + 14 + i * cw, y0 + 3, cw - 1.6, hh - 6, { fill: on ? col : 'none', fillOpacity: 0.8, stroke: P.hullBd, strokeWidth: 0.4 }, { key: 'ct' + i, rx: 1 })); }
  }
  return { E, tn, live, col };
}

function plan() {
  P = PAL[ctx.theme === 'dark' ? 'dark' : 'light'];
  const K = S.kpi, G = geometry(), kids = [], FL = flows(G), liveT = new Map(); TOP = [];
  FL.forEach(f => { if (!liveT.has(f.tank.id)) liveT.set(f.tank.id, f.col); });
  kids.push(h('defs', { key: 'defs' },
    h('pattern', { id: 'shpHatch', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { x1: 0, y1: 0, x2: 0, y2: 5, stroke: P.hatch, strokeWidth: 2 })),
    h('pattern', { id: 'shpRoof', width: 6, height: 6, patternUnits: 'userSpaceOnUse' }, h('line', { x1: 0, y1: 0.5, x2: 6, y2: 0.5, stroke: P.roof, strokeWidth: 1 })),
    h('pattern', { id: 'shpWaves', width: 46, height: 16, patternUnits: 'userSpaceOnUse' }, h('path', { d: 'M0 8q5.75 -3.5 11.5 0t11.5 0t11.5 0t11.5 0', fill: 'none', stroke: P.wave, strokeWidth: 0.9 })),
    h('pattern', { id: 'shpTies', width: 6, height: 6, patternUnits: 'userSpaceOnUse' }, h('line', { x1: 0, y1: 3, x2: 6, y2: 3, stroke: P.sleeper, strokeWidth: 1.2 })),
    h('pattern', { id: 'shdDots', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, h('circle', { cx: 10, cy: 10, r: 0.9, fill: P.roadLine })),
    h('pattern', { id: 'shdHatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: P.hatch, strokeWidth: 2.4 })),
    h('radialGradient', { id: 'shpRoof2', cx: 0.38, cy: 0.34, r: 0.75 }, h('stop', { offset: 0, stopColor: P.shellB }), h('stop', { offset: 1, stopColor: P.shellA })),
    h('filter', { id: 'shpBloom', x: '-20%', y: '-20%', width: '140%', height: '140%' }, h('feGaussianBlur', { stdDeviation: 3 })),
    h('style', null, '@keyframes shpFlow{to{stroke-dashoffset:-24}}.shp-pulse{animation:shpFlow 1.1s linear infinite}@keyframes shpDraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.shp-draw{stroke-dasharray:1;animation:shpDraw .9s cubic-bezier(.2,.7,.2,1) both}@keyframes shpIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}.shp-in{animation:shpIn .42s cubic-bezier(.2,.7,.2,1) both}@keyframes shpBreathe{50%{opacity:.12}}.shp-breathe{animation:shpBreathe 2.4s ease-in-out infinite}@keyframes shpSpin{to{transform:rotate(360deg)}}.shp-spin{transform-box:fill-box;transform-origin:center;animation:shpSpin 2.4s linear infinite}.sh-zone .sh-zbg{transition:fill .2s,stroke .2s}.sh-zone:hover .sh-zbg{fill:' + P.selSoft + '}' + DRILL_CSS)));
  // ── ground: sea, quay, land, fence, roads ──
  kids.push(rect(-20, -20, 1240, 840, { fill: P.bg }, { key: 'bg' }));
  kids.push(rect(0, 0, 1200, 124, { fill: P.water }, { key: 'sea' }), rect(0, 0, 1200, 120, { fill: 'url(#shpWaves)' }, { key: 'waves' }));
  kids.push(rect(0, 120, 1200, 680, { fill: P.land }, { key: 'land' }), h('line', { key: 'coast', x1: 0, x2: 1200, y1: 120.5, y2: 120.5, stroke: P.waterBd, strokeWidth: 1.2 }));
  kids.push(rect(6, 126, 1188, 670, { fill: 'none', stroke: P.fence, strokeWidth: 1, strokeDasharray: '6 4' }, { key: 'fence', rx: 14 }));
  const road = (key, x, y, w, hh, line) => { kids.push(rect(x, y, w, hh, { fill: P.road }, { key, rx: Math.min(w, hh) / 2 })); if (line) kids.push(h('line', { key: key + 'l', x1: w > hh ? x + 8 : x + w / 2, x2: w > hh ? x + w - 8 : x + w / 2, y1: w > hh ? y + hh / 2 : y + 8, y2: w > hh ? y + hh / 2 : y + hh - 8, stroke: P.roadLine, strokeWidth: 0.8, strokeDasharray: '8 7' })); };
  road('r-quay', 12, 128, 1176, 9, true); road('r-ew1', 12, 436, 412, 8); road('r-ew2', 12, 598, 412, 8);
  road('r-ns1', 810, 140, 9, 610, true); road('r-ns2', 1012, 140, 9, 610, true); road('r-south', 12, 744, 1176, 9, true);
  // pipe racks: north along the quay, the spine between the tank farms and the plant, the middle rack east to the ISO station
  const rackBand = (key, x, y, w, hh) => kids.push(rect(x, y, w, hh, { fill: P.rack, stroke: P.bundBd, strokeWidth: 0.6 }, { key, rx: 2 }));
  rackBand('rk-n', 40, 140, 790, 11); rackBand('rk-s', 428, 140, 30, 544); rackBand('rk-m', 428, 400, 590, 22);
  const pipe = (key, pp, w = 1) => kids.push(h('path', { key, d: rpath(pp, 5), fill: 'none', stroke: P.pipe, strokeWidth: w, strokeLinecap: 'round' }));
  RNY.forEach((y, i) => pipe('pn' + i, [[46, y], [SPX(i), y], [SPX(i), 680]]));
  [2, 3, 4, 5, 6].forEach(i => pipe('ps' + i, [[SPX(i), 150], [SPX(i), 680]]));
  [674, 678].forEach((y, i) => pipe('pbb' + i, [[40, y], [SPX(i ? 6 : 2), y]]));
  RMY.forEach((y, i) => pipe('pm' + i, [[SPX(0), y], [1010, y]]));
  BHY.forEach((y, i) => pipe('pb' + i, [[24, y], [SPX(6), y]]));
  FHY.forEach((y, i) => pipe('pf' + i, [[24, y], [SPX(6), y]]));
  pipe('pa', [[478, AHY], [722, AHY]]);
  ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'].forEach(j => { pipe('pj' + j, [[JX[j], JHEAD], [JX[j], RNY[1]]], 1.2); });

  // ── marine: jetties with their berthed ships, the container quay, the anchorage ──
  const mK = [];
  mK.push(txt(728, 30, 'Java Sea', { key: 'sea-t', fs: 12, c: P.faint, a: 'middle', ls: '.04em' }));
  S.jetties.forEach(j => {
    const x = JX[j.id], v = j.vessel ? S.vessels.find(y => y.id === j.vessel) : null, quay = j.id === 'J8' || j.id === 'J9';
    if (quay) mK.push(hit('jetty', j.id, [x - 58, 96, 116, 24], [rect(x - 58, 96, 116, 24, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.8 }, { rx: 2 })], { key: 'q' + j.id, pad: 0, title: `${j.id} · ${j.role}` }));
    else mK.push(hit('jetty', j.id, [x - 3, JHEAD - 6, 6, 120 - JHEAD + 6], [rect(x - 2.5, JHEAD, 5, 120 - JHEAD, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.6 }), rect(x - 14, JHEAD - 7, 28, 10, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.8 }, { rx: 2 }), h('circle', { key: 'd1', cx: x - 22, cy: JHEAD - 2, r: 2.6, fill: P.quay, stroke: P.bundBd, strokeWidth: 0.6 }), h('circle', { key: 'd2', cx: x + 22, cy: JHEAD - 2, r: 2.6, fill: P.quay, stroke: P.bundBd, strokeWidth: 0.6 })], { key: 'p' + j.id, pad: [6, 0], title: `${j.id} · ${j.name} · ${j.role}` }));
    mK.push(txt(quay ? x - 52 : x + 6, 114, j.id, { key: 'jl' + j.id, fs: 11, fw: 500, c: P.mute }));
    if (v) {
      const w = Math.round((VW[v.cls] || 50) * 1.2), vy = quay ? 84 : JHEAD - 7 - (v.cls === 'SPOB' || v.cls === 'BXB' ? 7 : 8.5), g = vesselGlyph(v, x, vy, w);
      mK.push(hit('vessel', v.id, [x - w / 2, vy - 9, w + 2, 18], g.E, { key: 'v' + v.id, pad: 1, title: `${v.name} · ${v.label} · ${v.pause ? 'Paused · ' + v.pause.reason : v.state} · ${v.step}` }));
      const name = clip(v.name, Math.max(w + 16, 70), 11, 500), st = v.pause ? 'paused' : String(v.state).toLowerCase();
      mK.push(txt(x, vy - 24, name, { key: 'vn' + j.id, fs: 11, fw: 500, c: P.txt2, a: 'middle' }), txt(x, vy - 12, clip(st, w + 30, 11), { key: 'vs' + j.id, fs: 11, c: v.pause ? P.warn : g.live ? P.mute : P.faint, a: 'middle' }));
    } else if (!quay) mK.push(txt(x, JHEAD - 14, j.closed ? 'closed' : 'free', { key: 'vf' + j.id, fs: 11, c: P.faint, a: 'middle' }));
  });
  const anch = S.vessels.filter(v => v.state === 'At anchorage'), exp = S.vessels.filter(v => v.state === 'Expected' && v.eta - D.NOW < 1440);
  mK.push(h('circle', { key: 'anc', cx: 1068, cy: 58, r: 36, fill: 'none', stroke: P.waterBd, strokeWidth: 1, strokeDasharray: '3 4' }));
  mK.push(txt(1068, 16, 'Anchorage', { key: 'anct', fs: 11, c: P.mute, a: 'middle' }));
  anch.slice(0, 5).forEach((v, i) => { const an = -0.5 + i * 1.25, ax = 1068 + Math.cos(an) * 16, ay = 60 + Math.sin(an) * 13, w = Math.round((VW[v.cls] || 50) * 0.55); mK.push(hit('vessel', v.id, [ax - w / 2, ay - 4, w, 8], [h('path', { key: 'a', d: `M${ax - w / 2} ${ay - 3.5}h${w - 6}l6 3.5l-6 3.5h${-(w - 6)}z`, fill: P.hull, stroke: P.hullBd, strokeWidth: 0.8, transform: `rotate(${-20 + i * 14} ${ax} ${ay})` })], { key: 'a' + v.id, pad: 3, title: `${v.name} · at anchorage since ${TM(v.anchorSince)} · ${v.step}` })); });
  if (!anch.length) mK.push(txt(1068, 62, 'none waiting', { key: 'anc0', fs: 11, c: P.faint, a: 'middle' }));
  mK.push(txt(1068, 112, `${exp.length} due in 24 h`, { key: 'exp', fs: 11, c: P.mute, a: 'middle' }));
  kids.push(zoneG('marine', [0, 0, 1200, 122], 'Marine', `${K.berths.busy}/9`, mK, 'Marine · 9 jetties', { i: 0, inline: true }));
  // north arrow and scale bar (the tank farms are drawn to this scale)
  kids.push(h('g', { key: 'north', style: { pointerEvents: 'none' } },
    h('circle', { cx: 1176, cy: 30, r: 11, fill: P.water, stroke: P.waterBd, strokeWidth: 0.8 }),
    h('path', { d: 'M1176 21l4.5 12l-4.5 -3l-4.5 3z', fill: P.txt2 }), txt(1176, 54, 'N', { fs: 11, fw: 600, c: P.mute, a: 'middle' })));
  const sb = 50 * SCALE;
  kids.push(h('g', { key: 'scale', style: { pointerEvents: 'none' } },
    rect(1186 - sb, 88, sb / 2, 3, { fill: P.txt2 }), rect(1186 - sb / 2, 88, sb / 2, 3, { fill: 'none', stroke: P.txt2, strokeWidth: 0.8 }),
    txt(1186 - sb, 104, '0', { fs: 11, c: P.mute, a: 'middle' }), txt(1186, 104, '50 m', { fs: 11, c: P.mute, a: 'end' })));

  // ── base-oil tank farm ──
  const BOT = S._tanks.BOT, botK = [], bundG = (b, label, lx, ly) => {
    const K2 = [rect(b.x, b.y, b.w, b.h, { fill: P.bund, stroke: P.wall, strokeWidth: 1.6 }, { key: 'w', rx: 3 }), rect(b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5, { fill: 'none', stroke: P.bundBd, strokeWidth: 0.6 }, { key: 'wi', rx: 2 })];
    if (label) K2.push(txt(lx ?? b.x + 1, ly ?? (b.side === 'up' ? b.y - 5 : b.y + b.h + 13), clip(label, Math.max(b.w + 8, 60), 11), { key: 'l', fs: 11, c: P.mute }));
    return h('g', { key: 'bund' + b.id }, ...K2, h('title', null, `Bund ${b.id} · ${b.n} tanks`));
  };
  G.bunds.filter(b => b.zone === 'BOT' || b.zone === 'AUX').forEach(b => botK.push(bundG(b, BUND_LABEL[b.id])));
  const boCov = Math.min(...K.base.filter(b => ['G1-SN150', 'G1-SN500', 'G1-BS150', 'G2-150N', 'G2-600N'].includes(b.code)).map(b => b.days));
  kids.push(zoneG('bot', [12, 156, 412, 298], 'Base-oil tank farm', `≥ ${DAYS(boCov)}`, botK, 'Base-oil tank farm', { i: 1 }));
  // ── finished-product tanks ──
  const fK = [];
  G.bunds.filter(b => b.zone === 'FPT').forEach(b => fK.push(bundG(b, null)));
  kids.push(zoneG('fpt', [12, 458, 412, 146], 'Finished-product tanks', `${DAYS(K.fin.days)}`, fK, 'Finished-product tanks', { i: 2 }));
  // ── additive store ──
  const aK = []; G.bunds.filter(b => b.zone === 'ADD').forEach(b => aK.push(bundG(b, null)));
  kids.push(zoneG('add', [464, 156, 120, 124], 'Additives', null, aK, 'Additive store', { i: 3 }));
  // ── QC lab ──
  const L_ = K.lab, labK = [building('b', 600, 190, 92, 50)];
  for (let i = 0; i < 6; i++) labK.push(rect(608 + i * 13.5, 198, 8, 34, { fill: P.roof, stroke: P.bldBd, strokeWidth: 0.5 }, { key: 'bench' + i, rx: 1 }));
  labK.push(txt(600, 263, `${L_.queue} queued · ${L_.inTest} in test`, { key: 'l1', fs: 11, c: P.txt2 }), txt(600, 276, `TAT ${HRS(L_.tatAvg)}`, { key: 'l2', fs: 11, c: P.mute }));
  kids.push(zoneG('lab', [592, 156, 108, 124], 'QC lab', String(L_.queue + L_.inTest), labK, 'QC laboratory', { i: 4 }));
  // ── utilities: boilers, substation, nitrogen ──
  const U_ = S.utilities, uK = [building('b', 716, 190, 50, 36)];
  U_.steam.boilers.forEach((b, i) => { const on = b.state === 'Running', tr = b.state === 'Trip'; uK.push(h('circle', { key: 'blr' + i, cx: 727 + i * 14, cy: 208, r: 5, fill: on ? 'none' : P.bld, stroke: tr ? P.crit : on ? P.run : P.shellBd, strokeWidth: on || tr ? 1.6 : 1 }, h('title', null, `${b.id} · ${b.state}${b.load ? ' · ' + b.load + ' t/h' : ''}`))); });
  uK.push(rect(772, 190, 26, 26, { fill: 'url(#shpHatch)', stroke: S.gridDown ? P.warn : P.bldBd, strokeWidth: 1 }, { key: 'sub', rx: 2, title: S.gridDown ? 'Substation · on gensets' : 'Substation · PLN grid' }));
  uK.push(h('circle', { key: 'n2', cx: 731, cy: 236, r: 6, fill: 'url(#shpRoof2)', stroke: P.shellBd, strokeWidth: 0.8 }, h('title', null, `Liquid nitrogen · ${U_.n2.nm3h} Nm³/h`)));
  uK.push(txt(716, 250, `Steam ${U_.steam.demand.toFixed(1)} t/h`, { key: 'u0', fs: 11, c: P.txt2 }));
  uK.push(txt(716, 263, `${U_.power.mw.toFixed(1)} MW · ${S.gridDown ? 'gensets' : 'PLN grid'}`, { key: 'u1', fs: 11, c: S.gridDown ? P.warn : P.txt2 }), txt(716, 276, S.weather.state === 'Clear' ? `${S.weather.tempC} °C · clear` : clip(S.weather.text, 88, 11), { key: 'u2', fs: 11, c: S.weather.state === 'Thunderstorm' ? P.warn : P.mute }));
  kids.push(zoneG('util', [708, 156, 100, 124], 'Utilities', null, uK, 'Utilities', { i: 5 }));
  // ── blend halls ──
  const bK = [];
  G.halls.forEach((hl, i) => { bK.push(building('hall' + i, hl.x, hl.y, hl.w, hl.h), txt(hl.x + 6, hl.y + 13, hl.name, { key: 'hn' + i, fs: 11, c: P.mute })); });
  S.blenders.forEach(b => {
    const g = G.blenders[b.id]; if (!g) return;
    const tn = blenderTone(b), bt = b.batch, col = bt ? famColor(bt.code) : P.idle, fr = bt ? batchProg(bt) || 0 : 0, E = [];
    if (g.ilb) {
      E.push(rect(g.cx - 9, g.cy - 6, 18, 12, { fill: P.bld, stroke: tn === 'idle' || tn === 'off' ? P.shellBd : stc(tn), strokeWidth: 1.2, strokeDasharray: tn === 'off' ? '2 2' : undefined }, { key: 'sk', rx: 2 }));
      if (bt) E.push(rect(g.cx - 7, g.cy - 3.5, 14 * fr, 7, { fill: col }, { key: 'pr', rx: 1 }));
    } else {
      E.push(h('circle', { key: 'v', cx: g.cx, cy: g.cy, r: g.r, fill: 'url(#shpRoof2)', stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: tn === 'warn' || tn === 'crit' ? 1.6 : 0.9, strokeDasharray: tn === 'off' ? '2 2' : undefined }));
      E.push(h('circle', { key: 'trk', cx: g.cx, cy: g.cy, r: g.r - 2.6, fill: 'none', stroke: P.track, strokeWidth: 2.2 }));
      if (bt && fr > 0.004) { const f = Math.min(0.9999, fr), an = -Math.PI / 2 + f * Math.PI * 2, R = g.r - 2.6; E.push(h('path', { key: 'ring', d: `M${g.cx} ${g.cy - R}A${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${(g.cx + Math.cos(an) * R).toFixed(2)} ${(g.cy + Math.sin(an) * R).toFixed(2)}`, fill: 'none', stroke: col, strokeWidth: 2.2 })); }
      if (bt && b.state === 'Running') E.push(h('path', { key: 'mx', className: 'shp-spin', d: `M${g.cx - 2.4} ${g.cy}h4.8M${g.cx} ${g.cy - 2.4}v4.8`, stroke: col, strokeWidth: 1.2, strokeLinecap: 'round' }));
    }
    bK.push(hit('blender', b.id, g.ilb ? [g.cx - 9, g.cy - 6, 18, 12] : { c: [g.cx, g.cy, g.r] }, E, { key: 'b' + b.id, pad: g.ilb ? 2.5 : 2, title: `${b.id} · ${blenderState(b)}${bt ? ' · ' + shortOf(bt.code) + ' ' + T0(bt.t, 1) + ' → ' + bt.dst : ''}` }));
  });
  kids.push(zoneG('blend', [464, 286, 270, 112], 'Blend halls', `${K.blend.inProcess}/23`, bK, 'Blend halls', { i: 6 }));
  // ── grease plant ──
  const gK = [building('gb', G.grease.x, G.grease.y, G.grease.w, G.grease.h)];
  S.grease.units.forEach(u => {
    const g = G.gunits[u.id]; if (!g) return; const tn = unitTone(u), col = u.batch ? famColor(u.batch.code) : P.idle;
    gK.push(hit('gunit', u.id, { c: [g.cx, g.cy, g.r] }, [h('circle', { key: 'u', cx: g.cx, cy: g.cy, r: g.r, fill: 'url(#shpRoof2)', stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: tn === 'warn' || tn === 'crit' ? 1.6 : 0.9, strokeDasharray: tn === 'off' ? '2 2' : undefined }), u.batch ? h('circle', { key: 'f', cx: g.cx, cy: g.cy, r: g.r - 2.4, fill: 'none', stroke: col, strokeWidth: 2 }) : null], { key: 'g' + u.id, pad: 1.5, title: `${u.id} · ${u.kind} · ${unitState(u)}${u.batch ? ' · ' + shortOf(u.batch.code) : ''}` }));
  });
  S.grease.hoppers.forEach(hp => { const g = G.hoppers[hp.id], f = Math.min(1, hp.t / hp.size), E = [rect(g.x, g.y, g.w, g.h, { fill: P.empty, stroke: P.shellBd, strokeWidth: 0.8 }, { key: 'hp', rx: 1.5 })]; if (hp.code && f > 0) E.push(rect(g.x + 1, g.y + g.h - 1 - (g.h - 2) * f, g.w - 2, (g.h - 2) * f, { fill: famColor(hp.code) }, { key: 'f' })); if (hp.code && hp.q !== 'Released') E.push(rect(g.x + 1, g.y + 1, g.w - 2, g.h - 2, { fill: 'url(#shpHatch)' }, { key: 'q' })); gK.push(hit('hopper', hp.id, [g.x, g.y, g.w, g.h], E, { key: 'hp' + hp.id, pad: 1.2, title: `${hp.id} · ${hp.code ? shortOf(hp.code) + ' · ' + hp.t.toFixed(1) + ' t · ' + hp.q : 'empty'}` })); });
  kids.push(zoneG('grease', [738, 286, 70, 112], 'Grease', null, gK, 'Grease plant', { i: 7 }));
  // ── filling halls ──
  const fillK = [];
  G.fill.forEach((hl, i) => { fillK.push(building('fh' + i, hl.x, hl.y, hl.w, hl.h), txt(hl.x + hl.w - 5, hl.y + hl.h - 7, hl.hall === 'G' ? 'G' : 'Hall ' + hl.hall, { key: 'fn' + i, fs: 11, c: P.mute, a: 'end' })); });
  S.lines.forEach(l => {
    const g = G.lines[l.id]; if (!g) return; const tn = lineTone(l), wo = l.wo, col = wo ? famColor(wo.code) : P.idle, fr = wo ? Math.min(1, wo.done / Math.max(1, wo.units)) : 0, run = tn === 'run';
    const E = [rect(g.x - 2.6, g.top, 5.2, g.h, { fill: P.empty, stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: tn === 'warn' || tn === 'crit' ? 1.3 : 0.6, strokeDasharray: tn === 'off' ? '2 1.5' : undefined }, { key: 'cv', rx: 1.5 })];
    if (wo) E.push(rect(g.x - 1.6, g.top + g.h - 1 - (g.h - 2) * fr, 3.2, (g.h - 2) * fr, { fill: col, opacity: run ? 0.95 : 0.5 }, { key: 'pr', rx: 1 }));
    if (run) E.push(h('line', { key: 'mv', x1: g.x, x2: g.x, y1: g.top + 2, y2: g.top + g.h - 2, stroke: P.pulse, strokeWidth: 1, strokeDasharray: '1 7', opacity: 0.55, className: 'shp-pulse' }));
    fillK.push(hit('line', l.id, [g.x - 2.6, g.top, 5.2, g.h], E, { key: 'l' + l.id, pad: [1.5, 2], title: `${l.id} · ${l.state}${wo ? ' · ' + shortOf(wo.code) + ' ' + wo.packLabel + ' · ' + D.fmt(wo.done) + '/' + D.fmt(wo.units) : ''}` }));
  });
  S.blow.forEach((m, j) => { const x = 482 + j * 8.4, y = 526, t2 = m.fault ? 'crit' : m.state === 'Running' ? 'run' : 'idle'; fillK.push(hit('blow', m.id, [x - 3, y, 6, 6], [rect(x - 3, y, 6, 6, { fill: t2 === 'run' ? stc('run') : P.empty, fillOpacity: t2 === 'run' ? 0.55 : 1, stroke: t2 === 'crit' ? P.crit : P.shellBd, strokeWidth: t2 === 'crit' ? 1.4 : 0.6 }, { rx: 1 })], { key: 'bm' + m.id, pad: 1.5, title: `${m.id} · blow moulder · ${m.fault ? 'Fault' : m.state}` })); });
  kids.push(zoneG('fill', [464, 426, 344, 124], 'Filling halls', `${K.lines.running}/34`, fillK, 'Filling halls', { i: 8 }));
  // ── warehouse: high-bay store with one stacker crane per aisle, drum and IBC store ──
  const W = S.warehouse, whK = [building('hb', 474, 578, 212, 70, { flat: true }), building('dr', 692, 578, 112, 70, { flat: true })];
  const fillRows = (key, x, y, w, n, f, c) => { for (let i = 0; i < n; i++) { const fy = y + i * 6; whK.push(rect(x, fy, w, 3, { fill: P.roof }, { key: key + i }), rect(x, fy, w * Math.min(1, f), 3, { fill: c, opacity: 0.55 }, { key: key + 'f' + i })); } };
  W.cranes.forEach((c, i) => { const ax = 480 + i * 20.4; whK.push(rect(ax, 583, 12, 60, { fill: 'none' }, { key: 'ai' + i })); fillRows('r' + i + 'a', ax, 584, 5, 10, K.wh.hbw, P.mute); fillRows('r' + i + 'b', ax + 7, 584, 5, 10, K.wh.hbw, P.mute); whK.push(hit('sc', c.id, [ax + 4.6, 586 + (i * 17) % 48, 2.8, 8], [rect(ax + 4.6, 586 + (i * 17) % 48, 2.8, 8, { fill: c.fault ? P.crit : P.run }, { rx: 1 })], { key: 'sc' + c.id, pad: [3, 1.5], title: `${c.id} · stacker crane · ${c.fault ? 'Fault' : c.state}` })); });
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const on = (i * 5 + j) / 45 < K.wh.drm; whK.push(rect(698 + i * 11.5, 584 + j * 12, 9, 9, { fill: on ? P.mute : 'none', opacity: on ? 0.5 : 1, stroke: P.bldBd, strokeWidth: 0.5 }, { key: 'dd' + i + j, rx: 1 })); }
  kids.push(zoneG('wh', [464, 556, 344, 94], 'Warehouse', `${PCT(K.wh.hbw)} · ${PCT(K.wh.drm)}`, whK, 'Warehouse', { i: 9, figFs: 13, figC: Math.max(K.wh.hbw, K.wh.drm) >= .88 ? P.warn : P.txt }));
  // ── packaged dispatch docks along the warehouse's south wall ──
  const dK = [];
  S.bays.filter(b => b.cls === 'PKG').forEach(b => { const g = G.bays[b.id], busy = b.state !== 'Free'; dK.push(hit('bay', b.id, [g.x, g.top, g.w, g.h], [rect(g.x, g.top - 3, g.w, 2, { fill: P.bldBd }, { key: 'door' }), busy ? rect(g.x, g.top, g.w, g.h, { fill: b.fault ? P.crit : /Loading/.test(b.state) ? P.run : P.mute, opacity: b.fault ? 0.9 : /Loading/.test(b.state) ? 0.6 : 0.45 }, { key: 'tr', rx: 1 }) : null], { key: 'd' + b.id, pad: [0.8, 3], title: `${b.id} · ${b.state}` })); });
  zoneLabel('docks', [464, 674, 344], 'Dispatch docks', `${K.docks.PKG || 0}/64`); dK.push(txt(474, 706, `${S.gate.queue} waiting at the gate`, { key: 'dq', fs: 11, c: S.gate.queue >= 20 ? P.warn : P.mute }));
  kids.push(zoneG('docks', [464, 650, 344, 90], '', null, dK, 'Packaged dispatch docks', { i: 10 }));
  // ── bulk tanker loading, tanker and ISO discharge, materials receiving ──
  const bulkK = [];
  const canopy = (key, x, y, w, hh) => bulkK.push(rect(x, y, w, hh, { fill: 'none', stroke: P.bldBd, strokeWidth: 1, strokeDasharray: '3 2' }, { key, rx: 3 }));
  canopy('cb', 28, 632, 182, 38); canopy('cu', 224, 632, 182, 38); canopy('cm', 28, 696, 356, 24);
  S.bays.filter(b => b.cls === 'BLK' || b.cls === 'UNL' || b.cls === 'MAT').forEach(b => {
    const g = G.bays[b.id], busy = b.state !== 'Free', tr = busy && b.truck ? S.trucks.find(x => x.id === b.truck) : null, col = tr && tr.code ? famColor(tr.code) : P.mute;
    const E = [rect(g.x, g.top, g.w, g.h, { fill: P.road }, { key: 'lane', rx: 1.5 })];
    if (busy) E.push(rect(g.x + 1, g.top + 2, g.w - 2, g.h - 4, { fill: b.fault ? P.crit : b.cls === 'MAT' ? P.mute : col, opacity: b.fault ? 0.9 : 0.75 }, { key: 'tk', rx: b.cls === 'MAT' ? 1 : 3 }));
    bulkK.push(hit('bay', b.id, [g.x, g.top, g.w, g.h], E, { key: 'b' + b.id, pad: [2, 1], title: `${b.id} · ${b.state}${tr ? ' · ' + tr.plate : ''}` }));
  });
  bulkK.push(txt(28, 692, 'Bulk loading', { key: 't1', fs: 11, c: P.mute }), txt(224, 692, 'Tanker & ISO discharge', { key: 't2', fs: 11, c: P.mute }), txt(28, 734, 'Materials receiving', { key: 't3', fs: 11, c: P.mute }));
  kids.push(zoneG('bulk', [12, 608, 412, 134], 'Bulk & receiving bays', `${(K.docks.BLK || 0) + (K.docks.UNL || 0) + (K.docks.MAT || 0)}/48`, bulkK, 'Bulk & receiving bays', { i: 11 }));
  // ── ISO yard and station ──
  const isoK = [], bySlot = {}; S.isos.forEach(x => { if (x.slot >= 0) bySlot[x.slot] = x; });
  ['Y-A', 'Y-B', 'Y-C', 'Y-D', 'Y-E'].forEach((bl, bi) => {
    const bx = 832 + bi * 36; isoK.push(txt(bx + 15, 190, bl, { key: 'yb' + bi, fs: 11, c: P.mute, a: 'middle' }));
    isoK.push(rect(bx - 2, 196, 34, 25 * 8.1 + 3, { fill: P.road }, { key: 'yp' + bi, rx: 2 }));
    for (let i = 0; i < 50; i++) { const slot = bi * 50 + i, x = bySlot[slot], ri = i >> 1, tier = i % 2, sx = bx + tier * 15, sy = 198 + ri * 8.1, heat = slot >= 150 && slot < 180; isoK.push(hit(x ? 'iso' : 'slot', x ? x.id : String(slot), [sx, sy, 14, 7], [rect(sx, sy, 14, 7, { fill: x ? ISO_COL[x.cat] : 'none', stroke: heat ? HEAT : P.bldBd, strokeWidth: heat ? 0.8 : 0.4, opacity: x ? 0.9 : 1 }, { rx: 1 })], { key: 'y' + slot, pad: [0.5, 0.5], title: x ? `${x.id} · ${x.type || 'T11'} · ${ISO_CAT[x.cat] ? ISO_CAT[x.cat][0] : x.cat} · ${x.loc}${x.code ? ' · ' + shortOf(x.code) : ''}` : `${bl} slot ${ri + 1}/${tier + 1} · free` })); }
  });
  isoK.push(building('st', 826, 432, 184, 62, { flat: true }));
  S.isoCranes.forEach(c => { const g = G.cranes[c.id], tn = craneTone(c), x = c.iso, col = x && x.code ? famColor(x.code) : P.mute; isoK.push(hit('crane', c.id, [g.x - 3.2, g.top, 6.4, 50], [rect(g.x - 3.2, g.top, 6.4, 50, { fill: P.road }, { key: 'pos', rx: 1 }), x ? rect(g.x - 3, g.top + 8, 6, 34, { fill: col, opacity: tn === 'run' ? 0.85 : 0.5 }, { key: 'tk', rx: 3 }) : null, tn === 'crit' || tn === 'warn' ? rect(g.x - 3.5, g.top - 4, 7, 2.4, { fill: stc(tn) }, { key: 'st' }) : null], { key: 'ic' + c.id, pad: [1.5, 1], title: `${c.id} · bay ${c.bay} · ${c.fault ? 'Fault' : c.step || 'Free'}${x ? ' · ' + x.id : ''}` })); });
  ['A', 'B', 'C', 'D'].forEach(bay => { const xs = Object.values(G.cranes).filter(g => g.bay === bay).map(g => g.x); isoK.push(rect(Math.min(...xs) - 5, 452, Math.max(...xs) - Math.min(...xs) + 10, 3, { fill: P.shellBd, opacity: 0.7 }, { key: 'gb' + bay, rx: 1 }), txt((Math.min(...xs) + Math.max(...xs)) / 2, 504, bay, { key: 'ib' + bay, fs: 11, c: P.mute, a: 'middle' })); });
  S.iso.wash.forEach((w, i) => { const x = 832 + i * 22; isoK.push(hit('wash', w.id, [x, 518, 18, 14], [rect(x, 518, 18, 14, { fill: w.iso ? stc('run') : P.empty, fillOpacity: w.iso ? 0.35 : 1, stroke: w.iso ? P.run : P.shellBd, strokeWidth: 0.8 }, { rx: 2 })], { key: 'tw' + i, pad: 1.5, title: `${w.id} · ${w.iso ? 'washing ' + w.iso.id : 'free'}` })); });
  isoK.push(txt(924, 529, `Wash ${S.iso.wash.filter(w => w.iso).length}/${S.iso.wash.length}`, { key: 'iw', fs: 11, c: P.mute }));
  const bc = S.iso.byCat; [['EC', 'Clean'], ['ED', 'Dirty'], ['FO', 'Full out'], ['IF', 'Full in'], ['ER', 'Return'], ['RP', 'Repair']].forEach(([c, lab], i) => { const x = 832 + (i % 2) * 88, y = 551 + Math.floor(i / 2) * 15; isoK.push(rect(x, y - 8, 8, 8, { fill: ISO_COL[c] }, { key: 'lg' + c, rx: 1.5 }), txt(x + 12, y, `${lab} ${bc[c] || 0}`, { key: 'lt' + c, fs: 11, c: P.mute })); });
  kids.push(zoneG('iso', [818, 156, 194, 434], 'ISO station & yard', `${S.iso.occ}/250`, isoK, 'ISO station & yard', { i: 12 }));
  // ── container stuffing ──
  const sK = [];
  S.bays.filter(b => b.cls === 'STF').forEach(b => { const g = G.bays[b.id], E = [rect(g.x, g.top, g.w, g.h, { fill: P.road }, { key: 'bay', rx: 1 })]; if (b.box) { E.push(rect(g.x + 0.5, g.top + 2, g.w - 1, g.h - 4, { fill: 'none', stroke: P.box, strokeWidth: 0.8 }, { key: 'bx', rx: 1 }), rect(g.x + 1.5, g.top + g.h - 3 - (g.h - 6) * b.pct, g.w - 3, (g.h - 6) * b.pct, { fill: P.run, opacity: 0.7 }, { key: 'f' })); } sK.push(hit('bay', b.id, [g.x, g.top, g.w, g.h], E, { key: 's' + b.id, pad: [1.5, 1.5], title: `${b.id} · ${b.box ? b.box.size + ' for ' + b.box.dest + ' · ' + Math.round(b.pct * 100) + ' %' : 'free'}` })); });
  const icy = S.rail.icy; sK.push(txt(830, 728, `Staged JKT ${icy.full.JKT} · SUB ${icy.full.SUB} · FDR ${icy.full.FDR}`, { key: 'stg', fs: 11, c: P.mute }));
  kids.push(zoneG('stuff', [818, 600, 194, 140], 'Container stuffing', `${K.stuffing.inWork}/28`, sK, 'Container stuffing', { i: 13 }));
  // ── rail terminal and container yard ──
  const rK = [], TX = { 'RT-1': 1036, 'RT-2': 1056, 'RT-3': 1076 };
  S.rail.tracks.forEach(tk => {
    const tr = tk.train ? S.trains.find(x => x.id === tk.train) : null, x = TX[tk.id], col = [rect(x - 4, 190, 8, 548, { fill: 'url(#shpTies)' }, { key: 'ties' }), h('line', { key: 'r1', x1: x - 2.2, x2: x - 2.2, y1: 190, y2: 738, stroke: P.rail, strokeWidth: 0.9 }), h('line', { key: 'r2', x1: x + 2.2, x2: x + 2.2, y1: 190, y2: 738, stroke: P.rail, strokeWidth: 0.9 })];
    if (tr) { const n = Math.min(24, tr.wagons || 18), work = tr.state === 'Working'; for (let i = 0; i < n; i++) col.push(rect(x - 5, 196 + i * 22.5, 10, 19, { fill: work ? P.run : P.shellB, opacity: work ? 0.6 : 1, stroke: P.shellBd, strokeWidth: 0.6 }, { key: 'w' + i, rx: 1.5 })); }
    rK.push(hit(tr ? 'train' : 'track', tr ? tr.id : tk.id, [x - 5, 190, 10, 548], col, { key: 'trk' + tk.id, pad: [4, 0], title: tr ? `${tr.id} · ${tr.name} · ${tr.step}` : `${tk.id} · ${tk.role} · free` }));
    rK.push(txt(x, 186, tk.id.slice(3), { key: 'tl' + tk.id, fs: 11, c: P.mute, a: 'middle' }));
  });
  // container yard: stacks fill with the yard's TEU
  const teuF = Math.min(1, icy.teu / icy.cap); for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) { const on = (i * 5 + j) / 120 < teuF; rK.push(rect(1096 + j * 18, 286 + i * 18.6, 15, 6, { fill: on ? P.box : 'none', stroke: P.bldBd, strokeWidth: 0.5 }, { key: 'cy' + i + '-' + j, rx: 1 })); }
  S.rail.cranes.forEach((c, i) => { const y = 300 + i * 112, tn = c.fault ? 'crit' : c.state === 'Working' ? 'run' : 'idle'; rK.push(hit('rmg', c.id, [1026, y - 3, 164, 6], [rect(1026, y - 3, 164, 6, { fill: tn === 'idle' ? P.shellB : stc(tn), opacity: tn === 'idle' ? 1 : 0.85, stroke: P.shellBd, strokeWidth: 0.6 }, { rx: 1.5 })], { key: 'rmg' + i, pad: [0, 3], title: `${c.id} · rail-mounted gantry · ${c.fault ? 'Fault' : c.state}` })); });
  const working = S.trains.filter(t => t.state === 'Working' || (t.state !== 'Expected' && t.state !== 'Departed' && t.state !== 'Cancelled')), nextT = S.trains.filter(t => t.state === 'Expected').sort((a, b) => a.eta - b.eta)[0];
  working.slice(0, 3).forEach((tr, i) => { rK.push(txt(1096, 198 + i * 28, clip(`${tr.track ? tr.track.slice(3) + ' · ' : ''}${tr.id}`, 92, 11, 500), { key: 'tn' + i, fs: 11, fw: 500, c: P.txt2 }), txt(1096, 211 + i * 28, clip(tr.state === 'Working' ? `${Math.round(tr.done)}/${tr.moves} moves` : String(tr.state).toLowerCase(), 92, 11), { key: 'ts' + i, fs: 11, c: P.mute })); });
  rK.push(txt(1096, 736, nextT ? clip(`Next ${nextT.service} ${D.tm(nextT.eta, tz, { tz: false })}`, 92, 11) : 'No train due', { key: 'nx', fs: 11, c: P.mute }));
  kids.push(zoneG('rail', [1022, 156, 172, 586], 'Rail & yard', null, rK, 'Rail & container yard', { i: 14 }));

  // ── live flows: the glow, the line, moving pulses, drawn in on arrival ──
  const fl = [];
  FL.forEach(f => { const d = rpath(f.pp, 6); fl.push(h('g', { key: 'f-' + f.id, style: { pointerEvents: 'none' } },
    ctx.gfx === 'light' ? null : h('path', { key: 'g', d, fill: 'none', stroke: f.col, strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: P.glow, filter: 'url(#shpBloom)' }),
    h('path', { key: 'l', d, pathLength: 1, className: 'shp-draw', fill: 'none', stroke: f.col, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
    h('path', { key: 'p', d, className: ctx.gfx === 'light' ? undefined : 'shp-pulse', fill: 'none', stroke: P.pulse, strokeWidth: 1, strokeLinecap: 'round', strokeDasharray: '1 11', opacity: 0.75 }),
    h('title', { key: 't' }, `${f.tank.id} ${f.dir === 'in' ? '← ' : '→ '}${f.who} · ${shortOf(f.tank.code)} · ${D.fmt(f.rate)} kL/h`))); });
  // tanks sit above the flows, so the flows run into them; each tank stops the press, so it opens the tank, not its zone
  const tK = [], farmOf = { BOT: 'bot', AUX: 'bot', ADD: 'add', FPT: 'fpt' };
  G.bunds.forEach(b => { if (ST.drill && farmOf[b.zone] === ST.drill) return; (S._tanks[b.zone] || []).filter(t => t.bund === b.id).forEach(t => tK.push(planTank(t, G.tanks[t.id], liveT.get(t.id)))); });
  // ── gate and truck park ──
  const G_ = S.gate, gtK = [];
  const stalls = 110; for (let i = 0; i < stalls; i++) for (let j = 0; j < 2; j++) { const n = i * 2 + j, on = n < G_.park.occ; gtK.push(rect(20 + i * 3.6, 760 + j * 14, 2.8, 11, { fill: on ? P.mute : 'none', opacity: on ? 0.55 : 1, stroke: P.bldBd, strokeWidth: 0.35 }, { key: 'pk' + n })); }
  gtK.push(building('gh', 560, 758, 60, 30, { flat: true }));
  for (let i = 0; i < 6; i++) gtK.push(rect(566 + i * 8.4, 764, 2, 18, { fill: G_.inLanes[i] && G_.inLanes[i].state === 'Open' ? P.mute : P.warn, opacity: 0.6 }, { key: 'gl' + i, rx: 1 }));
  for (let i = 0; i < Math.min(14, G_.queue); i++) gtK.push(rect(540 - i * 9, 790, 7, 4, { fill: G_.queue >= 20 ? P.warn : P.mute, opacity: 0.8 }, { key: 'q' + i, rx: 1 }));
  let gx = 648; [`Queue ${G_.queue}`, `On site ${G_.onSite}`, `Park ${G_.park.occ}/220`, `Turnaround ${K.ta.PKG ? HRS(K.ta.PKG.avg) : '—'}`, `Trucks today ${S.today.trucksIn}`].forEach((s, i) => { gtK.push(txt(gx, 779, s, { key: 'gs' + i, fs: 12, c: i === 0 && G_.queue >= 20 ? P.warn : P.txt2 })); gx += textW(s, 12) + 26; });
  kids.push(zoneG('gate', [12, 754, 1176, 42], '', null, gtK, 'Gate & truck park', { i: 15 }));
  // drilled into a zone: the view box flies to it (afterRender animates the attribute) and the detail layer covers the view
  const dg = ST.drill && DRILL_GROUPS[ST.drill] ? ST.drill : null;
  VB.target = dg ? drillBox(dg) : FULL;
  const ov = h('g', { key: 'ov', inert: dg ? '' : undefined, 'aria-hidden': dg ? 'true' : undefined }, ...kids, h('g', { key: 'flows' }, ...fl), h('g', { key: 'tanks' }, ...tK), h('g', { key: 'top', style: { pointerEvents: 'none' } }, ...TOP));
  return h('svg', { key: 'plan', ref: planRef, viewBox: VB.target.join(' '), width: '100%', role: 'group', 'aria-label': dg ? `Detailed schematic of the ${DRILL_GROUPS[dg].title.toLowerCase()}. Press an item for its details.` : 'Site plan of the superhub. Press a zone to zoom into it.', style: { display: 'block', userSelect: 'none', fontVariantNumeric: 'tabular-nums', borderRadius: 'var(--r-p)', background: P.bg } }, ov, dg ? drillLayer(dg) : null);
}

// ── zone drill-down ──────────────────────────────────────────────────────────────────────────────────────────
// Pressing a zone flies the plan's view box into it (about 600 ms, cut with reduced motion) and a detailed schematic of
// the area, drawn from the live simulation, replaces the overview. Each detail is drawn in its own 1200 × 800 frame and
// scaled into the drilled view box, so its units stay close to screen pixels: text is never below 11 units.
export const DRILL = { blend: 'blend', fill: 'fill', bot: 'bot', add: 'add', fpt: 'fpt', wh: 'wh', docks: 'wh', marine: 'marine', iso: 'iso', rail: 'iso', grease: 'grease', lab: 'lab', util: 'util', gate: 'gate', bulk: 'bulk', stuff: 'stuff' };
export const DRILL_GROUPS = {
  blend: { title: 'Blend halls', zones: ['blend'], three: 'blend' },
  fill: { title: 'Filling halls', zones: ['fill'], three: 'fill' },
  bot: { title: 'Base-oil tank farm', zones: ['bot'] },
  add: { title: 'Additive store', zones: ['add'] },
  fpt: { title: 'Finished-product tanks', zones: ['fpt'] },
  wh: { title: 'Warehouse & docks', zones: ['wh', 'docks'], three: 'wh' },
  marine: { title: 'Marine', zones: ['marine'], three: 'marine' },
  iso: { title: 'ISO & rail', zones: ['iso', 'rail'] },
  grease: { title: 'Grease plant', zones: ['grease'] },
  lab: { title: 'Quality lab', zones: ['lab'] },
  util: { title: 'Utilities', zones: ['util'] },
  gate: { title: 'Gate & truck park', zones: ['gate'] },
  bulk: { title: 'Bulk & receiving bays', zones: ['bulk'], three: 'bulk' },
  stuff: { title: 'Container stuffing', zones: ['stuff'] },
};
const FULL = [0, 0, 1200, 800], ZRECT = {};
const VB = { target: FULL, shown: null, raf: 0, el: null };
const planRef = el => { if (el !== VB.el) { VB.el = el; VB.shown = null; if (VB.raf) cancelAnimationFrame(VB.raf); VB.raf = 0; } };
// the drilled view box: the zone (or zones) with a margin, at the plan's 3:2 aspect, at most 760 wide so the flight reads as a zoom
function drillBox(g) {
  const rs = DRILL_GROUPS[g].zones.map(z => ZRECT[z]).filter(Boolean); if (!rs.length) return FULL;
  const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1])), x1 = Math.max(...rs.map(r => r[0] + r[2])), y1 = Math.max(...rs.map(r => r[1] + r[3]));
  let w = x1 - x0 + 24, hh = y1 - y0 + 24; if (w / hh > 1.5) hh = w / 1.5; else w = hh * 1.5;
  w = Math.min(w, 760); hh = w / 1.5;
  const x = Math.max(0, Math.min(1200 - w, (x0 + x1) / 2 - w / 2)), y = Math.max(0, Math.min(800 - hh, (y0 + y1) / 2 - hh / 2));
  return [x, y, w, hh].map(v => Math.round(v * 10) / 10);
}
export const reducedMotion = () => { try { const r = document.querySelector('.tn-root'); return (r && r.dataset.motion === 'off') || document.documentElement.dataset.motion === 'off' || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
// called by the host after every render: animates the plan's view box toward its target (React leaves the attribute alone
// between renders because the prop only changes when the target does)
export function afterRender() {
  const el = VB.el; if (!el) return;
  const tgt = VB.target, from = VB.shown || tgt;
  if (VB.shown && from.every((v, i) => Math.abs(v - tgt[i]) < 0.05)) return;
  const first = !VB.shown; VB.shown = tgt;
  if (VB.raf) cancelAnimationFrame(VB.raf); VB.raf = 0;
  if (first || reducedMotion()) { el.setAttribute('viewBox', tgt.join(' ')); return; }
  const cur = (el.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), start = cur.length === 4 && cur.every(isFinite) && el.dataset.anim === '1' ? cur : from, t0 = performance.now(), dur = 600;
  const ez = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  el.dataset.anim = '1'; el.setAttribute('viewBox', start.join(' '));
  const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = ez(k); /* a frame's time can be earlier than t0 under load */ el.setAttribute('viewBox', start.map((a, i) => (a + (tgt[i] - a) * e).toFixed(2)).join(' ')); if (k < 1) VB.raf = requestAnimationFrame(step); else { VB.raf = 0; el.dataset.anim = ''; } };
  VB.raf = requestAnimationFrame(step);
}
const DRILL_CSS = '@keyframes shdIn{from{opacity:0}to{opacity:1}}.shd-in{animation:shdIn .5s cubic-bezier(.2,.7,.2,1) both}@keyframes shdFlow{to{stroke-dashoffset:-20}}.shd-pulse{animation:shdFlow .9s linear infinite}@keyframes shdAgit{0%{transform:scaleX(1)}50%{transform:scaleX(-1)}100%{transform:scaleX(1)}}.shd-agit{transform-box:fill-box;transform-origin:center;animation:shdAgit .9s linear infinite}@keyframes shdBelt{from{transform:translateX(0)}to{transform:translateX(var(--p,36px))}}.shd-belt{animation:shdBelt 1.6s linear infinite}.shd-move{transition:transform 1.1s cubic-bezier(.4,0,.2,1)}@keyframes shdSpin{to{transform:rotate(360deg)}}.shd-spin{transform-box:fill-box;transform-origin:center;animation:shdSpin 2s linear infinite}';
function drillLayer(g) {
  const [vx, vy, vw] = VB.target, s = vw / 1200, f = DETAIL[g];
  return h('g', { key: 'drill-' + g, className: 'shd-in', transform: `translate(${vx} ${vy}) scale(${s.toFixed(5)})`, role: 'group', 'aria-label': DRILL_GROUPS[g].title },
    rect(0, 0, 1200, 800, { fill: P.bg }, { key: 'bg' }), rect(0, 0, 1200, 800, { fill: 'url(#shdDots)', opacity: 0.55 }, { key: 'dots' }),
    ...(f ? f() : []));
}

// ── detail drawing kit (detail units ≈ screen px) ──
const LITE = () => ctx.gfx === 'light';
const zt = (x, y, s, o = {}) => txt(x, y, s, { ...o, fs: Math.max(11, o.fs || 12) });
const ZH = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return x >>> 0; }; // stable hash for deterministic placement
// pipe: grey when idle; in the product colour with moving pulses when product flows
function zPipe(key, pp, o = {}) {
  const d = rpath(pp, o.r ?? 4), w = o.w || 2, out = [h('path', { key, d, fill: 'none', stroke: o.col || P.pipe, strokeWidth: w, strokeLinecap: o.cap || 'round', strokeLinejoin: 'round', strokeDasharray: o.dash })];
  if (o.live) out.push(h('path', { key: key + 'p', d, fill: 'none', stroke: P.pulse, strokeWidth: Math.max(1, w * 0.45), strokeDasharray: '1 9', strokeLinecap: 'round', opacity: 0.7, className: LITE() ? undefined : 'shd-pulse', style: o.dur ? { animationDuration: o.dur + 's' } : undefined }));
  return out;
}
// bow-tie valve: filled in the product colour when open, outline when closed; vert = on a vertical pipe
function zValve(key, x, y, open, col, vert, s = 5) {
  const d = vert ? `M${x - s} ${y - s}H${x + s}L${x - s} ${y + s}H${x + s}Z` : `M${x - s} ${y - s}V${y + s}L${x + s} ${y - s}V${y + s}Z`;
  return h('path', { key, d, fill: open ? col : P.bg, stroke: open ? col : P.shellBd, strokeWidth: 1.2, strokeLinejoin: 'round' });
}
// pump: circle with its discharge arrow; turns blue-grey to running in the product colour
function zPump(key, x, y, run, col, dir = 0, r = 7) {
  const a = dir * Math.PI / 180, tip = [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62], b1 = [x + Math.cos(a + 2.4) * r * 0.55, y + Math.sin(a + 2.4) * r * 0.55], b2 = [x + Math.cos(a - 2.4) * r * 0.55, y + Math.sin(a - 2.4) * r * 0.55];
  return h('g', { key }, h('circle', { cx: x, cy: y, r, fill: P.bg, stroke: run ? col : P.shellBd, strokeWidth: run ? 1.6 : 1.1 }), h('path', { d: `M${tip[0].toFixed(1)} ${tip[1].toFixed(1)}L${b1[0].toFixed(1)} ${b1[1].toFixed(1)}L${b2[0].toFixed(1)} ${b2[1].toFixed(1)}Z`, fill: run ? col : P.shellBd }));
}
function zMeter(key, x, y, on, col) {
  return h('g', { key }, h('circle', { cx: x, cy: y, r: 4.6, fill: P.bg, stroke: on ? col : P.shellBd, strokeWidth: 1.1 }), h('path', { d: `M${x - 2.6} ${y + 2.6}L${x + 2.6} ${y - 2.6}`, stroke: on ? col : P.shellBd, strokeWidth: 1.1 }));
}
// a pressable chip naming an asset (tank, line …): opens its drawer
function zChip(kind, id, x, y, label, col, o = {}) {
  const fs = 11.5, w = Math.ceil(textW(label, fs) + (col ? 24 : 16)), hh = 22, on = isSel(kind, id);
  const E = [rect(x, y, w, hh, { fill: on ? P.selSoft : P.bld, stroke: on ? P.sel : P.bldBd, strokeWidth: 1 }, { key: 'b', rx: 11 })];
  if (col) E.push(h('circle', { key: 'c', cx: x + 11, cy: y + hh / 2, r: 4, fill: col }));
  E.push(txt(x + (col ? 19 : 8), y + 15, label, { key: 't', fs, c: P.txt2 }));
  return { el: hit(kind, id, [x, y, w, hh], E, { key: o.key || 'zc' + kind + id, rx: 11, pad: 0, title: o.title || label }), w };
}
// a row of chips that wraps inside a width; returns elements and the height used
function zChips(list, x, y, maxW, gap = 6) {
  const out = []; let cx = x, cy = y;
  list.forEach(c => { const w = Math.ceil(textW(c.label, 11.5) + (c.col ? 24 : 16)); if (cx + w > x + maxW && cx > x) { cx = x; cy += 28; } if (cy > y + (c.maxRows ?? 9) * 28) return; out.push(zChip(c.kind, c.id, cx, cy, c.label, c.col, { title: c.title, key: c.key }).el); cx += w + gap; });
  return { els: out, h: cy - y + 22 };
}
const zSect = (x, y, s, sub) => [zt(x, y, s, { key: 'sh' + x + '-' + y, fs: 13, fw: 500, c: P.txt2 }), sub ? zt(x + textW(s, 13, 500) + 10, y, sub, { key: 'ss' + x + '-' + y, fs: 11.5, c: P.mute }) : null];
const zTone = t => t === 'warn' || t === 'crit' ? stc(t) : t === 'run' ? P.run : P.mute;
const zColOf = c => (prodOf(c) || HUB.info.COMP[c] || {}).color || P.mute;
const compShort = c => (HUB.info.COMP[c] || {}).short || shortOf(c);

// ── blend halls: every blender with its feeds, dosing, agitator, batch and outlet ──
function dBlendHalls() {
  const E = [], X0 = 16, HG = 12, halls = [['North hall', ['ILB-1', 'ILB-2', 'ABB-01', 'ABB-02', 'ABB-03', 'ABB-04'], 3, '2 in-line · 4 automated batch'], ['South hall', ['ILB-3', 'ABB-05', 'ABB-06', 'ABB-07', 'ABB-08', 'ABB-09', 'ABB-10'], 4, '1 in-line · 6 automated batch'], ['Kettle hall', ['SBB-01', 'SBB-02', 'SBB-03', 'SBB-04', 'SBB-05', 'SBB-06', 'SBB-07', 'SBB-08', 'SBB-09', 'SBB-10'], 5, '10 simple batch kettles']];
  const cw = (1200 - 2 * X0 - 2 * HG - 6 * 6) / 12, ADDC = (HUB.info.COMP['DI-HDD'] || {}).color || 'oklch(0.60 0.10 310)';
  const TOP = { base: 34, add: 46 }, MID = { prod: 368, base: 382, add: 394 }, BOTP = 698, ROWY = [58, 406];
  const feedB = new Set(), feedA = new Set(), outs = new Set(), byId = {}; S.blenders.forEach(b => { byId[b.id] = b; });
  const cells = [];
  let hx = X0;
  halls.forEach(([name, ids, cols, sub], hi) => {
    const w = cols * cw + 12;
    E.push(rect(hx, 22, w, 690, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'hall' + hi, rx: 8 }));
    E.push(zt(hx + 8, 16, name, { key: 'hn' + hi, fs: 13, fw: 500, c: P.txt2 }), zt(hx + 14 + textW(name, 13, 500), 16, sub, { key: 'hs' + hi, fs: 11.5, c: P.mute }));
    ids.forEach((id, i) => cells.push({ b: byId[id], x0: hx + 6 + (i % cols) * cw, row: Math.floor(i / cols) }));
    hx += w + HG;
  });
  // headers: base oil (solid) and additive (dashed) along the top and again between the rows; product headers under each row
  const hdr = (k, y, o) => E.push(...zPipe(k, [[X0 - 6, y], [1200 - X0 + 6, y]], o));
  const anyB = S.blenders.some(b => b.batch && b.state === 'Running' && (/^Charging/.test(b.step) || (b.type === 'ILB' && b.step === 'Blending')));
  const anyA = S.blenders.some(b => b.batch && b.state === 'Running' && (b.step === 'Dosing additives' || (b.type === 'ILB' && b.step === 'Blending')));
  hdr('hb0', TOP.base, { w: 3.2, live: anyB }); hdr('ha0', TOP.add, { w: 2, dash: '5 3' }); hdr('hb1', MID.base, { w: 3.2, live: anyB }); hdr('ha1', MID.add, { w: 2, dash: '5 3' });
  hdr('hp0', MID.prod, { w: 3.2, col: P.wall }); hdr('hp1', BOTP, { w: 3.2, col: P.wall });
  E.push(...zPipe('loopB', [[X0 - 6, TOP.base], [X0 - 10, TOP.base], [X0 - 10, MID.base], [X0 - 6, MID.base]], { w: 3.2 }), ...zPipe('loopA', [[X0 - 6, TOP.add], [X0 - 8, TOP.add], [X0 - 8, MID.add], [X0 - 6, MID.add]], { w: 2, dash: '5 3' }));
  E.push(...zPipe('outP', [[1200 - X0 + 6, MID.prod], [1200 - X0 + 9, MID.prod], [1200 - X0 + 9, BOTP], [1200 - X0 + 6, BOTP]], { w: 3.2, col: P.wall }));
  cells.forEach(({ b, x0, row }) => {
    if (!b) return;
    const y0 = ROWY[row], hb = row ? MID.base : TOP.base, ha = row ? MID.add : TOP.add, prodY = row ? BOTP : MID.prod;
    const bt = b.batch, tn = blenderTone(b), run = !!bt && b.state === 'Running', step = bt ? bt.step : '', ilb = b.type === 'ILB';
    const col = bt ? famColor(bt.code) : P.idle, baseC = bt && bt.comps ? zColOf((bt.comps.find(c => (HUB.info.COMP[c.c] || {}).kind === 'base') || {}).c) : P.mute;
    const fB = run && (/^Charging/.test(step) || (ilb && step === 'Blending')), fA = run && (step === 'Dosing additives' || (ilb && step === 'Blending')), out = run && (step === 'Transfer to tank' || (ilb && step === 'Blending'));
    if (fB) feedB.add(b.id); if (fA) feedA.add(b.id); if (out) outs.add(b.id);
    const xb = x0 + cw * 0.3, xa = x0 + cw * 0.7, vx = x0 + 14, vw = cw - 24, vy = y0 + 36, vh = 62, cx = vx + vw / 2, K2 = [];
    // feeds: base oil through a valve and a meter, additive through a dosing skid (pump) and a valve
    K2.push(...zPipe('fb', [[xb, hb], [xb, vy + (ilb ? 14 : 0)]], { col: fB ? baseC : P.pipe, w: 2, live: fB }));
    K2.push(...zPipe('fa', [[xa, ha], [xa, vy + (ilb ? 14 : 0)]], { col: fA ? ADDC : P.pipe, w: 1.6, live: fA }));
    K2.push(zValve('vb', xb, y0 + 8, fB, baseC, true), zMeter('mb', xb, y0 + 23, fB, baseC));
    K2.push(rect(xa - 8, y0 + 13, 16, 18, { fill: P.bg, stroke: fA ? ADDC : P.bldBd, strokeWidth: 1 }, { key: 'skid', rx: 3 }), zPump('pa', xa, y0 + 22, fA, ADDC, 90, 5), zValve('va', xa, y0 + 4 + (row ? 6 : 0), fA, ADDC, true, 4));
    if (ilb) {
      // in-line blender: ratio-controlled manifold into a static mixer
      K2.push(rect(vx, vy + 14, vw, 22, { fill: P.shellA, stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: 1.2 }, { key: 'mx', rx: 11 }));
      let zz = `M${vx + 8} ${vy + 25}`; for (let i = 0; i < 6; i++) zz += `L${vx + 12 + i * (vw - 20) / 6} ${vy + (i % 2 ? 31 : 19)}`; zz += `L${vx + vw - 8} ${vy + 25}`;
      K2.push(h('path', { key: 'zz', d: zz, fill: 'none', stroke: run ? col : P.shellBd, strokeWidth: 1.4, strokeLinejoin: 'round' }));
      K2.push(zt(x0 + 13, vy + 66, `in-line · ${b.size} m³/h`, { key: 'il', fs: 11, c: P.mute }));
    } else {
      // batch vessel: dished bottom, live level, agitator on a top motor; heated kettles carry a jacket
      const lvl = bt ? c01((bt.charged - bt.done) / Math.max(0.1, (GRD(bt.code) || { dens: 880 }).dens / 1000) / b.size) : 0;
      const body = `M${vx} ${vy + 6}Q${vx} ${vy} ${vx + 6} ${vy}H${vx + vw - 6}Q${vx + vw} ${vy} ${vx + vw} ${vy + 6}V${vy + vh}Q${vx + vw} ${vy + vh + 12} ${cx} ${vy + vh + 12}Q${vx} ${vy + vh + 12} ${vx} ${vy + vh}Z`;
      if (b.heated || /Heating/.test(step)) K2.push(h('path', { key: 'jk', d: `M${vx - 4} ${vy + 10}V${vy + vh}Q${vx - 4} ${vy + vh + 16} ${cx} ${vy + vh + 16}Q${vx + vw + 4} ${vy + vh + 16} ${vx + vw + 4} ${vy + vh}V${vy + 10}`, fill: 'none', stroke: /Heating/.test(step) && run ? HEAT : P.bldBd, strokeWidth: 1.4, strokeDasharray: '3 2' }));
      K2.push(h('path', { key: 'vs', d: body, fill: P.shellA, stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: tn === 'warn' || tn === 'crit' ? 1.6 : 1.1, strokeDasharray: tn === 'off' ? '3 2' : undefined }));
      if (lvl > 0.01) { const ly = vy + vh - lvl * (vh - 4); K2.push(h('path', { key: 'lq', d: `M${vx + 1.5} ${ly.toFixed(1)}H${vx + vw - 1.5}V${vy + vh}Q${vx + vw - 1.5} ${vy + vh + 10.5} ${cx} ${vy + vh + 10.5}Q${vx + 1.5} ${vy + vh + 10.5} ${vx + 1.5} ${vy + vh}Z`, fill: col, opacity: ctx.theme === 'dark' ? 0.5 : 0.42 }), h('line', { key: 'ls', x1: vx + 1.5, x2: vx + vw - 1.5, y1: ly, y2: ly, stroke: col, strokeWidth: 1.6 })); }
      if (bt && bt.state === 'In progress' && b.state !== 'Running' && tn !== 'idle') K2.push(rect(vx + 1, vy + 1, vw - 2, vh, { fill: 'url(#shdHatch)', opacity: 0.6 }, { key: 'wh' }));
      const ag = run && !/Drain|Cleaning|Flushing|Transfer/.test(step);
      K2.push(rect(cx - 6, vy - 9, 12, 9, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.9 }, { key: 'mot', rx: 2 }), h('line', { key: 'sh', x1: cx, x2: cx, y1: vy, y2: vy + vh - 4, stroke: P.shellBd, strokeWidth: 1.4 }));
      K2.push(h('path', { key: 'imp', className: ag && !LITE() ? 'shd-agit' : undefined, d: `M${cx - 13} ${vy + vh - 7}L${cx - 3} ${vy + vh - 3}M${cx + 13} ${vy + vh - 7}L${cx + 3} ${vy + vh - 3}M${cx - 13} ${vy + vh - 7}V${vy + vh - 3}M${cx + 13} ${vy + vh - 7}V${vy + vh - 3}`, stroke: ag ? P.txt : P.shellBd, strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }));
    }
    // outlet: down the cell's left edge into the product header, through a valve that opens on transfer
    const oy = ilb ? vy + 36 : vy + vh + 12, oy2 = ilb ? vy + 44 : vy + vh + 20;
    K2.push(...zPipe('out', [[cx, oy], [cx, oy2], [x0 + 5, oy2], [x0 + 5, prodY]], { col: out ? col : P.pipe, w: 2, live: out }));
    K2.push(zValve('vo', (cx + x0 + 5) / 2, oy2, out, col, false));
    // text: id, state, grade, progress and destination, recipe components with % charged
    const ty = vy + vh + 40, tx = x0 + 13, tw = cw - 17;
    K2.push(zt(tx, ty, b.id, { key: 'id', fs: 12.5, fw: 500 }), zt(tx, ty + 15, clip(blenderState(b), tw, 11), { key: 'st', fs: 11, c: zTone(tn) }));
    if (bt) {
      const pr = batchProg(bt) || 0;
      K2.push(zt(tx, ty + 30, clip(shortOf(bt.code), tw, 11), { key: 'gr', fs: 11, c: P.txt2 }), zt(tx, ty + 52, Math.round(pr * 100) + '', { key: 'pc', fs: 20, fw: 300, ls: '-0.02em' }), zt(tx + textW(Math.round(pr * 100) + '', 20, 300) + 3, ty + 52, '%', { key: 'pu', fs: 11, c: P.mute }));
      K2.push(zt(tx + tw, ty + 52, `${D.fmt(bt.t, 0)} t`, { key: 'tt', fs: 11, c: P.mute, a: 'end' }));
      const comps = (bt.comps || []).slice().sort((p, q) => q.pct - p.pct), shown = comps.slice(0, comps.length > 5 ? 4 : 5);
      shown.forEach((c, i) => {
        const yy = ty + 72 + i * 14, f = c.need ? c01((c.drawn || 0) / c.need) : 0;
        K2.push(zt(tx, yy, clip(compShort(c.c), tw - 30, 11), { key: 'c' + i, fs: 11, c: P.txt2 }), zt(tx + tw, yy, Math.round(f * 100) + '%', { key: 'cp' + i, fs: 11, c: f >= 0.999 ? P.mute : P.txt, a: 'end' }));
        K2.push(rect(tx, yy + 3, tw, 1.6, { fill: P.track }, { key: 'cb' + i }), rect(tx, yy + 3, tw * f, 1.6, { fill: zColOf(c.c) }, { key: 'cf' + i }));
      });
      if (comps.length > shown.length) K2.push(zt(tx, ty + 72 + shown.length * 14, `+${comps.length - shown.length} more`, { key: 'cm', fs: 11, c: P.mute }));
    } else K2.push(zt(tx, ty + 30, clip(b.last ? 'Last ' + shortOf(b.last) : sizeOf(b), tw, 11), { key: 'gr', fs: 11, c: P.mute }), zt(tx, ty + 44, clip(ilb ? `${b.size} m³/h` : `${b.size} m³ vessel`, tw, 11), { key: 'sz', fs: 11, c: P.mute }));
    E.push(hit('blender', b.id, [x0 + 2, y0 - 6, cw - 4, (row ? BOTP : MID.prod) - y0 - 4], K2, { key: 'bl' + b.id, pad: 0, rx: 6, title: `${b.id} · ${blenderState(b)}${bt ? ' · ' + shortOf(bt.code) + ' ' + T0(bt.t, 1) + ' → ' + bt.dst : ''}` }));
  });
  // sources and destinations: the tanks feeding the halls now, and the tanks receiving blends
  const src = Object.values(S._all).filter(t => t.pOut > 0.01 && t.duty && byId[t.duty] && (t.zone === 'BOT' || t.zone === 'ADD')).sort((a, b) => a.id < b.id ? -1 : 1);
  const dst = S.blenders.filter(b => b.batch && b.batch.dst).map(b => ({ b, t: S._all[b.batch.dst] })).filter(x => x.t);
  E.push(zt(X0, 734, 'Feeding now', { key: 'srcL', fs: 11.5, c: P.mute }));
  const sc = zChips(src.slice(0, 12).map(t => ({ kind: 'tank', id: t.id, col: zColOf(t.code), label: `${t.id} ${compShort(t.code)} → ${t.duty}`, key: 'src' + t.id, maxRows: 0 })), X0 + 86, 720, 1200 - 2 * X0 - 86);
  E.push(...(src.length ? sc.els : [zt(X0 + 86, 734, 'No tank is feeding a blender right now', { key: 'src0', fs: 11.5, c: P.faint })]));
  E.push(zt(X0, 764, 'Blending into', { key: 'dstL', fs: 11.5, c: P.mute }));
  const seen = new Set(), dc = zChips(dst.filter(x => !seen.has(x.t.id) && seen.add(x.t.id)).slice(0, 12).map(({ b, t }) => ({ kind: 'tank', id: t.id, col: zColOf(t.code), label: `${t.id} ${PCT(t.vol / t.nominal)} ← ${b.id}`, key: 'dst' + t.id, maxRows: 0 })), X0 + 86, 750, 1200 - 2 * X0 - 86);
  E.push(...(dst.length ? dc.els : [zt(X0 + 86, 764, 'No batch in progress', { key: 'dst0', fs: 11.5, c: P.faint })]));
  // legend
  const lg = [[[0, 0], [22, 0], 3.2, null, P.pipe, 'Base-oil header'], [[0, 0], [22, 0], 2, '5 3', P.pipe, 'Additive header'], [[0, 0], [22, 0], 3.2, null, P.wall, 'Product to tanks']];
  let lx = X0; lg.forEach(([a, b2, w, dash, c, l], i) => { E.push(h('path', { key: 'lg' + i, d: `M${lx} 790H${lx + 22}`, stroke: c, strokeWidth: w, strokeDasharray: dash || undefined })); E.push(zt(lx + 28, 794, l, { key: 'lgt' + i, fs: 11, c: P.mute })); lx += 40 + textW(l, 11); });
  E.push(zValve('lgv1', lx + 5, 790, true, P.run, false), zt(lx + 16, 794, 'Valve open', { key: 'lgv1t', fs: 11, c: P.mute })); lx += 30 + textW('Valve open', 11) + 14;
  E.push(zValve('lgv2', lx + 5, 790, false, P.run, false), zt(lx + 16, 794, 'Closed', { key: 'lgv2t', fs: 11, c: P.mute })); lx += 30 + textW('Closed', 11) + 14;
  E.push(zMeter('lgm', lx + 5, 790, false), zt(lx + 16, 794, 'Flow meter', { key: 'lgmt', fs: 11, c: P.mute })); lx += 30 + textW('Flow meter', 11) + 14;
  E.push(zPump('lgp', lx + 5, 790, false, P.run, 90, 5), zt(lx + 16, 794, 'Dosing pump', { key: 'lgpt', fs: 11, c: P.mute }));
  return E;
}

// ── filling halls: each line as its flow of stations with live speed, OEE, units, SKU and stops ──
const STATIONS = ['Depal', 'Filler', 'Capper', 'Labeller', 'Checkweigher', 'Case packer', 'Palletiser'];
const HEADS = { S1: 12, S4: 8, P20: 4, D209: 2, IBC: 1, GC: 8, GT: 6, GP: 2, GD: 1 };
// which station a stop sits at (the simulation names the reason; the station is placed deterministically from it)
function stopAt(l) {
  const s = l.state, r = ZH(l.id + '|' + l.since);
  if (s === 'Fault') return 1 + r % 4; if (s === 'Jam') return 2 + r % 4; if (/^Starved – resin/.test(s)) return 0; if (/^Starved/.test(s) || /^Waiting/.test(s)) return 1; if (/^Blocked/.test(s)) return 6; if (s === 'Changeover') return 1; return -1;
}
function lineSpeed(l) { return l.state === 'Running' ? Math.round(l.rate * c01((l.oee24 && l.oee24.p) || l.oee || 0.9) / 10) * 10 : 0; }
// one filling line as its flow of stations (shared by the filling halls and the grease plant's fill-off)
const ZSX0 = 96, ZSW = 246, zStX = i => ZSX0 + 16 + i * (ZSW - 32) / 6;
function zLineRow(l, x, y, colW, rowH = 34) {
  const SX0 = ZSX0, SW = ZSW, stX = zStX, E = [];
  const tn = lineTone(l), wo = l.wo, col = wo ? famColor(wo.code) : P.idle, run2 = tn === 'run', cy = y + rowH / 2, K2 = [], st = stopAt(l), noCase = /^(D209|IBC|GD|GP)$/.test(l.fmt);
  K2.push(rect(x, y + 2, colW, rowH - 4, { fill: P.bld, stroke: 'none' }, { key: 'bg', rx: 6 }));
  K2.push(zt(x + 8, y + 15, l.id, { key: 'id', fs: 12, fw: 500 }), zt(x + 8, y + 28, clip(l.state === 'Idle – no orders' ? 'No orders' : l.state, SX0 - 12, 11), { key: 'st', fs: 11, c: zTone(tn) }));
  // conveyor and moving packs
  K2.push(h('line', { key: 'cv', x1: x + SX0 + 4, x2: x + SX0 + SW - 4, y1: cy, y2: cy, stroke: P.pipe, strokeWidth: 3, strokeLinecap: 'round' }));
  if (run2 && wo) { const pitch = (SW - 32) / 6, packs = []; for (let i = 0; i < 6; i++) packs.push(rect(x + SX0 + 16 + i * pitch + pitch / 2 - 3, cy - 3, 6, 6, { fill: col }, { key: 'pk' + i, rx: 1.2 })); K2.push(h('g', { key: 'belt', className: LITE() ? undefined : 'shd-belt', style: { '--p': pitch.toFixed(1) + 'px', animationDuration: Math.max(0.7, 2.6 - Math.log10(Math.max(10, l.rate)) * 0.5).toFixed(2) + 's' } }, ...packs)); }
  STATIONS.forEach((s, i) => {
    const sx = x + stX(i), bad = st === i, skip = i === 5 && noCase, sc = bad ? stc(tn === 'off' ? 'warn' : tn) : skip ? P.track : P.shellBd, sf = P.shellA, sw2 = bad ? 1.8 : 1, dash = skip ? '2 2' : undefined;
    if (i === 0) K2.push(rect(sx - 9, cy - 8, 18, 16, { fill: sf, stroke: sc, strokeWidth: sw2 }, { key: 's0', rx: 2 }), h('path', { key: 's0l', d: `M${sx - 6} ${cy - 3}H${sx + 6}M${sx - 6} ${cy + 2}H${sx + 6}`, stroke: sc, strokeWidth: 0.9 }));
    if (i === 1) { const n = Math.min(12, HEADS[l.fmt] || 4); K2.push(h('circle', { key: 's1', cx: sx, cy, r: 10, fill: sf, stroke: sc, strokeWidth: sw2 })); const heads = []; for (let k2 = 0; k2 < n; k2++) { const an = k2 / n * Math.PI * 2; heads.push(h('circle', { key: 'hd' + k2, cx: sx + Math.cos(an) * 6.4, cy: cy + Math.sin(an) * 6.4, r: 1.6, fill: run2 ? col : P.shellBd })); } K2.push(h('g', { key: 's1h', className: run2 && !LITE() ? 'shd-spin' : undefined }, ...heads)); }
    if (i === 2) K2.push(h('circle', { key: 's2', cx: sx, cy, r: 6.5, fill: sf, stroke: sc, strokeWidth: sw2 }), h('circle', { key: 's2c', cx: sx, cy, r: 2.2, fill: sc }));
    if (i === 3) K2.push(rect(sx - 7, cy - 8, 11, 16, { fill: sf, stroke: sc, strokeWidth: sw2 }, { key: 's3', rx: 2 }), h('circle', { key: 's3r', cx: sx + 7, cy: cy - 3, r: 3.4, fill: sf, stroke: sc, strokeWidth: 0.9 }));
    if (i === 4) K2.push(rect(sx - 9, cy - 5, 18, 10, { fill: sf, stroke: sc, strokeWidth: sw2 }, { key: 's4', rx: 2 }), h('path', { key: 's4t', d: `M${sx - 3} ${cy}l2 2l4 -4`, stroke: run2 ? P.ok : sc, strokeWidth: 1.1, fill: 'none' }));
    if (i === 5) K2.push(rect(sx - 8, cy - 8, 16, 16, { fill: skip ? 'none' : sf, stroke: sc, strokeWidth: sw2, strokeDasharray: dash }, { key: 's5', rx: 2 }), skip ? null : h('path', { key: 's5f', d: `M${sx - 8} ${cy - 8}l8 5l8 -5`, stroke: sc, strokeWidth: 0.9, fill: 'none' }));
    if (i === 6) K2.push(rect(sx - 9, cy - 9, 18, 18, { fill: sf, stroke: sc, strokeWidth: sw2 }, { key: 's6', rx: 2 }), h('path', { key: 's6g', d: `M${sx} ${cy - 9}V${cy + 9}M${sx - 9} ${cy}H${sx + 9}`, stroke: sc, strokeWidth: 0.8 }));
    if (bad) K2.push(h('circle', { key: 'bd' + i, cx: sx + 9, cy: cy - 9, r: 3.2, fill: stc(tn === 'off' ? 'warn' : tn) }));
  });
  // order, live speed, OEE and units
  const ix = x + SX0 + SW + 14, iw = colW - SX0 - SW - 22, sp = lineSpeed(l), o24 = l.oee24 ? l.oee24.oee : 0;
  K2.push(zt(ix, y + 15, clip(wo ? `${shortOf(wo.code)} · ${wo.packLabel}` : FMT_LABEL[l.fmt] || l.fmt, iw, 11.5), { key: 'sku', fs: 11.5, c: wo ? P.txt : P.mute }));
  const l2 = wo ? `${sp ? D.fmt(sp) + ' u/h' : 'stopped'} · OEE ${PCT(o24)} · ${D.fmt(wo.done)}/${D.fmt(wo.units)}` : `OEE ${PCT(o24)} · ${D.fmt(l.unitsToday)} today${l.coToday ? ' · changeovers ' + HRS(l.coToday * 60) : ''}`;
  K2.push(zt(ix, y + 28, clip(l2, iw, 11), { key: 'l2', fs: 11, c: P.mute }));
  if (wo) K2.push(rect(ix, y + rowH - 4, iw, 1.6, { fill: P.track }, { key: 'wb' }), rect(ix, y + rowH - 4, iw * c01(wo.done / Math.max(1, wo.units)), 1.6, { fill: col }, { key: 'wf' }));
  E.push(hit('line', l.id, [x, y + 2, colW, rowH - 4], K2, { key: 'ln' + l.id, pad: 0, rx: 6, title: `${l.id} · ${l.state}${wo ? ' · ' + shortOf(wo.code) + ' ' + wo.packLabel : ''}${l.coToday ? ' · changeovers today ' + HRS(l.coToday * 60) : ''}` }));
  return E[0];
}
function dFillHalls() {
  const E = [], colW = 576, rowH = 34, cols = [{ x: 16, groups: [['P', S.lines.filter(l => l.hall === 'P')]] }, { x: 608, groups: [['D', S.lines.filter(l => l.hall === 'D')], ['G', S.lines.filter(l => l.hall === 'G')]] }];
  const SX0 = ZSX0, SW = ZSW, stX = zStX; // station band within a column
  cols.forEach((cl, ci) => {
    let y = 22;
    cl.groups.forEach(([hall, lines], gi) => {
      if (gi) y += 12;
      const run = lines.filter(l => l.state === 'Running').length;
      E.push(...zSect(cl.x, y, HUB.info.HALLS[hall], `${run} of ${lines.length} running`));
      if (gi === 0) { // station names, staggered so each reads whole
        STATIONS.forEach((s, i) => E.push(zt(cl.x + stX(i), y + (i % 2 ? 30 : 18), s, { key: `sn${ci}${i}`, fs: 11, c: P.mute, a: 'middle' })));
        E.push(zt(cl.x + SX0 + SW + 14, y + 18, 'Order · speed · OEE · units', { key: 'ih' + ci, fs: 11, c: P.mute }));
        y += 40;
      } else y += 12;
      lines.forEach(l => {
        E.push(zLineRow(l, cl.x, y, colW, rowH));
        y += rowH;
      });
      y += 8;
    });
  });
  // the hall's day under hall P: big light figures, then blow moulding
  const K = S.kpi, fy = 598, figs = [['Packed today', T0(K.out.pkg)], ['Units today', D.fmt(S.today.units)], ['Lines running', `${K.lines.running} / 34`], ['Changeover share', PCT(K.lines.coShare)]];
  E.push(...zSect(16, fy, 'Today'));
  figs.forEach(([l, v], i) => { const x = 16 + i * 144; E.push(zt(x, fy + 42, v, { key: 'fv' + i, fs: 28, fw: 300, ls: '-0.03em' }), zt(x, fy + 60, l, { key: 'fl' + i, fs: 11.5, c: P.mute })); });
  E.push(zt(16, fy + 92, `OEE 24 h · P ${PCT(K.lines.hall.P)} · D ${PCT(K.lines.hall.D)} · G ${PCT(K.lines.hall.G)}`, { key: 'oee', fs: 11.5, c: P.txt2 }));
  E.push(...zSect(16, fy + 122, 'Blow moulding', 'bottles and cans blown on site'));
  const bm = zChips(S.blow.map(m => ({ kind: 'blow', id: m.id, col: m.fault ? P.crit : m.state === 'Running' ? P.run : P.idle, label: `${m.id} · ${m.fault ? 'Fault' : m.state}`, key: 'bm' + m.id, maxRows: 1 })), 16, fy + 134, 560);
  E.push(...bm.els);
  return E;
}

// ── tank farms: every tank with level, temperature, product and quality; the headers to the halls, jetties and bays ──
const STREAMS = {
  bot: [['mIn', 'Marine in', 'in'], ['mOut', 'Marine out · re-export', 'out'], ['xIn', 'ISO & road in', 'in'], ['toB', 'To blend halls', 'out'], ['xOut', 'ISO & road out', 'out']],
  add: [['mIn', 'Marine in · J5', 'in'], ['xIn', 'ISO discharge in', 'in'], ['toB', 'To blend halls', 'out']],
  fpt: [['bIn', 'From blend halls', 'in'], ['toF', 'To filling halls', 'out'], ['xOut', 'Bulk & ISO out', 'out'], ['mOut', 'Marine out', 'out']],
};
function tankStreams(t) {
  const G = geometry(), fin = t.zone === 'FPT', out = [];
  const cls = (who, dir) => { const e = endpoint(who, G); if (!e) return null; if (e.rack === 'N') return dir > 0 ? 'mIn' : 'mOut'; if (e.area === 'iso' || e.area === 'bulk') return dir > 0 ? 'xIn' : 'xOut'; return dir > 0 ? 'bIn' : fin ? 'toF' : 'toB'; };
  if (t.pIn > 0.01) { let src = t.recv || null; if (!src) { const bt = (t.batch || t.inBatch) && S.batches.find(b => b.id === (t.inBatch || t.batch)); src = bt ? bt.blender : t.duty; } const s = cls(src, 1); if (s) out.push({ s, dir: 1, who: src, rate: t.pIn * 12 }); }
  if (t.pOut > 0.01 && t.duty) { const s = cls(t.duty, -1); if (s) out.push({ s, dir: -1, who: t.duty, rate: t.pOut * 12 }); }
  return out;
}
// a finished grade's short name on two lines: the product stem, then its grade (SAE, ISO VG and NLGI grades stay whole)
function splitGrade(n) { const m = /^(.*?)\s+((?:SAE|ISO VG|ISO|VG|NLGI)\s+\S+|\S+)$/.exec(String(n || '')); return m ? [m[1], m[2]] : [String(n || ''), '']; }
// fit a label in a width: as is, then with condensed spacing, and only then cut short
function fitText(s, w, fs) { s = String(s || ''); if (textW(s, fs) <= w - 1) return [s]; if (textW(s, fs) - s.length * 0.5 <= w - 1) return [s, '-0.5px']; const c = s.replace(/\s*·\s*/g, '·').replace(/ Series$/, ''); if (textW(c, fs) - c.length * 0.5 <= w - 1) return [c, '-0.5px']; return [clip(c, w, fs)]; }
const FPT_SHORT = { bIn: 'From blending', toF: 'To filling', xOut: 'Bulk & ISO', mOut: 'Marine out' };
function dFarm(fz) {
  const E = [], STR = STREAMS[fz], all = Object.values(S._all), by = id => all.filter(t => t.bund === id).sort((a, c) => a.id < c.id ? -1 : 1);
  // rows of tanks: each header band has a row of bunds above it and one below it
  let rows;
  if (fz === 'bot') rows = [[...by('BOT-A'), ...by('BOT-B'), ...by('BOT-C')], [...by('BOT-D'), ...by('BOT-E'), ...by('BOT-F')], by('AUX'), []];
  else if (fz === 'add') { const l = by('ADD'); rows = [l.slice(0, 10), l.slice(10)]; }
  else { const l = ['FPT-1', 'FPT-2', 'FPT-3', 'FPT-4', 'FPT-5', 'FPT-6', 'FPT-7', 'FPT-8'].flatMap(by), per = Math.ceil(l.length / 6); rows = []; for (let i = 0; i < 6; i++) rows.push(l.slice(i * per, (i + 1) * per)); }
  const bands = rows.length / 2, LX = 16, fpt = fz === 'fpt', LX1 = fpt ? 1096 : 1010;
  const maxN = Math.max(...rows.map(c => c.length + new Set(c.map(t => t.bund)).size * 0.3));
  const cw = Math.min(fz === 'add' ? 98 : 84, Math.floor((LX1 - LX - 24) / maxN)), tw = Math.min(fz === 'add' ? 54 : 44, cw - 20);
  const th = fpt ? 22 : fz === 'add' ? 88 : 54, lines = fpt ? 4 : 5, txH = lines * 13 + 6, pipeGap = fpt ? 10 : 12, labH = fpt ? 0 : 13;
  const upH = labH + 8 + txH + th + 14, dnH = 8 + 8 + th + 6 + txH + (fpt ? 6 : 22), bandGap = fpt ? 2 : 22;
  // the slop and service tanks have their own short header: flush oil to the halls, slop out by road
  const strOf = bi => fz === 'bot' && bi === 1 ? [['flush', 'Flush oil to blend halls', 'out'], ['slop', 'Slop out by road', 'out']] : STR;
  const flowsBy = {}, firstX = {};
  let y = fpt ? 4 : fz === 'add' ? 40 : 14;
  for (let bi = 0; bi < bands; bi++) {
    const BS = strOf(bi), bandH = BS.length * pipeGap, ryUp = y + labH + 8, hy0 = y + upH, ryDn = hy0 + bandH + 8;
    const pipeY = s => hy0 + Math.max(0, BS.findIndex(x => x[0] === s)) * pipeGap + 4;
    BS.forEach(([s, label], i) => { const yy = hy0 + i * pipeGap + 4; E.push(...zPipe('hd' + bi + s, [[LX, yy], [LX1, yy]], { w: 2.2 }), zt(LX1 + (fpt ? 26 : 32), yy + 4, clip(fpt ? FPT_SHORT[s] || label : label, 1200 - LX1 - (fpt ? 28 : 40), 11), { key: 'hl' + bi + s, fs: 11, c: P.mute })); });
    [0, 1].forEach(side => {
      const ch = rows[bi * 2 + side] || []; if (!ch.length) return;
      const up = side === 0, ry = up ? ryUp : ryDn;
      let x = LX + 4, prevB = null, bx0 = x; const frames = [];
      ch.forEach(t => {
        if (t.bund !== prevB) { if (prevB) { frames.push([prevB, bx0, x + 2]); x += 10; } prevB = t.bund; bx0 = x; x += 6; }
        const cx = x + cw / 2, free = t.free || t.state === 'Free', f = c01(t.vol / t.nominal), col = free ? P.mute : zColOf(t.code), hold = !free && (t.state === 'QC hold' || t.q !== 'Released'), tn = free ? 'idle' : hold ? 'warn' : tone(t.status);
        const K2 = [], strs = tankStreams(t), sx = x + (fpt ? 3 : 4), sw2 = cw - (fpt ? 4 : 8);
        const bodyY = up ? ry + txH : ry + 8, tyT = up ? ry : ry + 8 + th + 6;
        // text: id, product, fill, temperature and quality
        const pc = Math.round(f * 100) + ' %', tc = t.temp != null ? Math.round(t.temp) + ' °C' : '', ql = free ? '' : t.state === 'QC hold' ? 'QC hold' : t.q === 'Released' ? '' : t.q === 'On hold' ? 'On hold' : 'In test';
        K2.push(zt(sx, tyT + 11, t.id, { key: 'id', fs: 11.5, fw: 500 }), zt(sx, tyT + 24, clip(free ? 'Free · clean' : compShort(t.code), sw2, 11), { key: 'pr', fs: 11, c: P.txt2 }));
        if (fpt) { const [stem, grade] = splitGrade(free ? '' : shortOf(t.code)), fs2 = fitText(stem, sw2, 11), fg = fitText(grade, sw2, 11); K2.push(zt(sx, tyT + 37, fg[0], { key: 'gd', fs: 11, c: P.txt2, ls: fg[1] }), zt(sx, tyT + 50, clip(free ? '' : `${Math.round(f * 100)}% · ${tc.replace(' ', '')}`, sw2, 11), { key: 'fv', fs: 11, c: hold ? P.warn : P.mute })); K2[1] = zt(sx, tyT + 24, free ? 'Free · clean' : fs2[0], { key: 'pr', fs: 11, c: P.txt2, ls: fs2[1] }); }
        else K2.push(zt(sx, tyT + 37, free ? '' : pc, { key: 'fv', fs: 11, c: P.txt2 }), zt(sx, tyT + 50, tc, { key: 'tc', fs: 11, c: P.mute }), zt(sx, tyT + 63, ql, { key: 'tq', fs: 11, c: P.warn }));
        // tank side-on: shell, liquid at the live level (hatched while not released), high-level mark, cone roof, heating coil
        const bx = cx - tw / 2;
        K2.push(rect(bx, bodyY, tw, th, { fill: P.shellA, stroke: tn === 'warn' ? P.warn : P.shellBd, strokeWidth: tn === 'warn' ? 1.4 : 1, strokeDasharray: free ? '3 2' : hold ? '4 2' : undefined }, { key: 'sh', rx: 2 }));
        if (!free && f > 0.004) { const lh = (th - 2) * f, ly = bodyY + th - 1 - lh; K2.push(rect(bx + 1, ly, tw - 2, lh, { fill: col, opacity: ctx.theme === 'dark' ? 0.62 : 0.5 }, { key: 'lq', rx: 1 }), h('line', { key: 'ls', x1: bx + 1, x2: bx + tw - 1, y1: ly, y2: ly, stroke: col, strokeWidth: 1.4 })); if (hold) K2.push(rect(bx + 1, ly, tw - 2, lh, { fill: 'url(#shdHatch)' }, { key: 'lqh', rx: 1 })); }
        if (t.hla) { const hy = bodyY + th - th * t.hla / t.nominal; K2.push(h('line', { key: 'hla', x1: bx - 3, x2: bx + 3, y1: hy, y2: hy, stroke: P.mute, strokeWidth: 1 })); }
        K2.push(h('path', { key: 'roof', d: `M${bx - 1} ${bodyY}L${cx} ${bodyY - (fpt ? 4 : 6)}L${bx + tw + 1} ${bodyY}`, fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.9 }));
        if (t.heated) K2.push(h('path', { key: 'coil', d: `M${bx + 4} ${bodyY + th - 4}l3 -3l3 3l3 -3l3 3`, stroke: HEAT, strokeWidth: 1.2, fill: 'none' }));
        // nozzle to the header through a valve, into the pipe of each stream the tank is on
        const nx = bx + tw + 6, ny = up ? bodyY + th - 4 : bodyY + 4, ends = strs.length ? strs : [null];
        ends.forEach((s2, k3) => {
          const live = !!s2 && BS.some(x => x[0] === s2.s), yy = live ? pipeY(s2.s) : (up ? hy0 + 1 : hy0 + bandH - 2), xx = nx + k3 * 5;
          if (live) { (flowsBy[s2.s + bi] = flowsBy[s2.s + bi] || []).push(col); firstX[s2.s + bi] = Math.min(firstX[s2.s + bi] ?? 1e9, xx); }
          K2.push(...zPipe('nz' + k3, [[bx + tw, ny], [xx, ny], [xx, live ? yy : (up ? yy - 4 : yy + 4)]], { col: live ? col : P.pipe, w: live ? 2 : 1.4, live, r: 3 }));
          K2.push(zValve('nv' + k3, xx, (ny + (up ? hy0 : hy0 + bandH)) / 2, live, col, true, 3.6));
          if (live) K2.push(h('circle', { key: 'nj' + k3, cx: xx, cy: yy, r: 2.2, fill: col }));
        });
        E.push(hit('tank', t.id, [x + 1, up ? ry - 2 : ry + 2, cw - 2, txH + th + 10], K2, { key: 'tk' + t.id, pad: 0, rx: 5, title: `${t.id} · ${free ? 'Free, clean swing tank' : shortOf(t.code)} · ${Math.round(f * 100)} % · ${D.fmt(t.vol)} of ${D.fmt(t.nominal)} kL${tc ? ' · ' + tc : ''} · ${free ? 'Free' : t.state === 'QC hold' ? 'Quality hold' : t.q}${fpt ? ' · ' + t.bund.replace('FPT-', 'bund ') : ''}` }));
        x += cw;
      });
      if (prevB) frames.push([prevB, bx0, x + 2]);
      frames.forEach(([b, fx0, fx1], i) => {
        const fy0 = up ? ry - 8 : ry - 2, fh = txH + th + 16;
        E.unshift(rect(fx0 - 2, fy0, fx1 - fx0 + 2, fh, { fill: P.bund, stroke: P.wall, strokeWidth: 1.4 }, { key: 'bf' + bi + side + i, rx: 4 }), rect(fx0 + 0.5, fy0 + 2.5, fx1 - fx0 - 3, fh - 5, { fill: 'none', stroke: P.bundBd, strokeWidth: 0.6 }, { key: 'bfi' + bi + side + i, rx: 3 }));
        const lab = BUND_LABEL[b] ? 'Bund ' + BUND_LABEL[b] : b === 'ADD' ? 'Heated, nitrogen-blanketed tanks' : b.replace('FPT-', 'Bund ');
        if (up || !fpt) E.push(zt(fx0, up ? fy0 - 5 : fy0 + fh + 14, clip(lab, Math.max(70, fx1 - fx0 + 30), 11), { key: 'bl' + bi + side + i, fs: 11, c: P.mute }));
      });
    });
    // live headers carry pulses from the first connected tank to the pump; outgoing headers end in a pump, inbound in an arrow
    BS.forEach(([s, , dir], i) => {
      const yy = hy0 + i * pipeGap + 4, cols2 = flowsBy[s + bi] || [], on = cols2.length > 0;
      if (on) E.push(...zPipe('hl' + bi + s, [[firstX[s + bi], yy], [LX1, yy]], { w: 2.2, col: cols2[0], live: true }));
      if (dir === 'out') E.push(zPump('pp' + bi + s, LX1 + 14, yy, on, cols2[0] || P.run, 0, 5.4));
      else E.push(h('path', { key: 'pa' + bi + s, d: `M${LX1 + 22} ${yy - 4}L${LX1 + 12} ${yy}L${LX1 + 22} ${yy + 4}`, fill: 'none', stroke: on ? cols2[0] : P.shellBd, strokeWidth: 1.4 }));
    });
    y = ryDn + (rows[bi * 2 + 1] && rows[bi * 2 + 1].length ? dnH : 0) + bandGap;
  }
  // free space below: stock by material with cover
  if (fz !== 'fpt') {
    const list = (fz === 'bot' ? S.kpi.base : S.kpi.add).filter(b => b.t > 0 || fz === 'bot'), py = y + 14, colN = list.length > 12 ? 3 : 2, colW = (1200 - 32 - 24 * (colN - 1)) / colN, rh = Math.max(19, Math.min(24, (786 - py - 26) / Math.ceil(list.length / colN)));
    E.push(...zSect(LX, py, fz === 'bot' ? 'Base-oil stock' : 'Additive stock', 'tonnes in tank · cover at the current blending and re-export rate'));
    list.forEach((b, i) => {
      const per = Math.ceil(list.length / colN), cx = LX + Math.floor(i / per) * (colW + 24), yy = py + 26 + (i % per) * rh; if (yy > 790) return;
      const C = HUB.info.COMP[b.code] || {}, d = b.days, dc = d < 2 ? P.crit : d < 3.5 ? P.warn : P.txt;
      const bw2 = colN > 2 ? 60 : 116;
      E.push(h('circle', { key: 'sw' + i, cx: cx + 5, cy: yy - 4, r: 4, fill: C.color || P.mute }), zt(cx + 16, yy, clip(C.label || b.code, colW - bw2 - 160, 11.5), { key: 'sl' + i, fs: 11.5, c: P.txt2 }));
      E.push(zt(cx + colW - bw2 - 74, yy, T0(b.t), { key: 'st' + i, fs: 11.5, a: 'end' }), zt(cx + colW - bw2 - 12, yy, DAYS(d), { key: 'sd' + i, fs: 11.5, c: dc, a: 'end' }));
      E.push(rect(cx + colW - bw2, yy - 7, bw2, 5, { fill: P.track }, { key: 'sb' + i, rx: 2.5 }), rect(cx + colW - bw2, yy - 7, bw2 * c01(b.pct), 5, { fill: C.color || P.mute, opacity: 0.8 }, { key: 'sf' + i, rx: 2.5 }));
    });
  }
  return E;
}

// ── warehouse and docks: aisles with their stacker cranes, the drum store, every dock and its truck ──
function dWarehouse() {
  const E = [], W = S.warehouse, K = S.kpi, hb = c01(K.wh.hbw), dr = c01(K.wh.drm), X0 = 16;
  // high-bay store: ten aisles, a rack each side, one stacker crane per aisle
  E.push(...zSect(X0, 20, 'High-bay store', `${PCT(hb)} · ${D.fmt(W.hbw.occ)} of ${D.fmt(W.hbw.cap)} pallets`));
  E.push(rect(X0, 30, 744, 404, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'hbw', rx: 6 }));
  const RX0 = X0 + 98, RX1 = X0 + 676, bays = 46, bw = (RX1 - RX0) / bays;
  W.cranes.forEach((c, i) => {
    const y = 40 + i * 39, K2 = [], tn = c.fault ? 'crit' : 'run';
    [0, 1].forEach(sd => { const ry = y + sd * 24; for (let j = 0; j < bays; j++) { const on = (ZH(c.id + sd + j) % 1000) / 1000 < hb; K2.push(rect(RX0 + j * bw + 0.6, ry, bw - 1.2, 9, { fill: on ? P.mute : 'none', opacity: on ? 0.42 : 1, stroke: P.bldBd, strokeWidth: 0.5 }, { key: `r${sd}-${j}`, rx: 1 })); } });
    K2.push(h('line', { key: 'rail', x1: RX0, x2: RX1, y1: y + 16.5, y2: y + 16.5, stroke: P.track, strokeWidth: 1 }));
    // the crane runs along its aisle; its place follows the clock, so it moves with the simulation
    const ph = (D.NOW * 0.37 + i * 2.3) % (Math.PI * 2), pos = c.fault ? 0.08 : 0.5 + 0.46 * Math.sin(ph * (1 + (i % 3) * 0.17)), cxp = RX0 + 8 + pos * (RX1 - RX0 - 16);
    K2.push(h('g', { key: 'crn', className: 'shd-move', style: { transform: `translateX(${cxp.toFixed(1)}px)` } }, rect(-7, y + 11, 14, 11, { fill: stc(tn), opacity: 0.9 }, { key: 'cb', rx: 2 }), rect(-2, y + 13, 4, 7, { fill: P.bg, opacity: 0.85 }, { key: 'cm', rx: 1 })));
    K2.push(zt(X0 + 10, y + 15, c.id, { key: 'id', fs: 11.5, fw: 500 }), zt(X0 + 10, y + 28, c.fault ? 'Fault' : 'In service', { key: 'st', fs: 11, c: c.fault ? P.crit : P.mute }));
    // pick-and-drop station at the front of the aisle
    K2.push(rect(RX1 + 6, y + 11, 12, 11, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 0.9 }, { key: 'pd', rx: 2 }));
    E.push(hit('sc', c.id, [X0 + 4, y - 2, RX1 + 20 - X0 - 4, 37], K2, { key: 'ai' + c.id, pad: 0, rx: 4, title: `${c.id} · stacker crane · ${c.fault ? 'Fault' : c.state}` }));
  });
  // conveyor loop to the filling halls (in) and the docks (out)
  E.push(...zPipe('cin', [[RX1 + 40, 432], [RX1 + 40, 40], [RX1 + 30, 40]], { w: 4, col: P.shellBd, live: S.today.palIn > 0, cap: 'butt' }), ...zPipe('cout', [[RX1 + 52, 40], [RX1 + 52, 470]], { w: 4, col: P.shellBd, live: true, cap: 'butt' }));
  E.push(zt(X0 + 10, 452, `In from the filling halls · ${D.fmt(S.today.palIn)} pallets today`, { key: 'pin', fs: 11.5, c: P.txt2 }), zt(RX1 + 60, 452, `${D.fmt(S.today.palOut)} picked`, { key: 'pout', fs: 11.5, c: P.txt2, a: 'end' }));
  // drum and IBC store: block stacking
  E.push(...zSect(800, 20, 'Drum & IBC store', `${PCT(dr)} · ${D.fmt(W.drm.occ)} pallets`));
  E.push(rect(800, 30, 384, 300, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'drm', rx: 6 }));
  for (let i = 0; i < 16; i++) for (let j = 0; j < 12; j++) { const on = (i * 12 + j) / 192 < dr; E.push(rect(812 + i * 22.5, 42 + j * 23.5, 18, 18, { fill: on ? P.mute : 'none', opacity: on ? 0.5 : 1, stroke: P.bldBd, strokeWidth: 0.6 }, { key: `dm${i}-${j}`, rx: 2 })); }
  const G_ = S.gate, pk = c01(G_.park.occ / G_.park.cap);
  E.push(...zSect(800, 360, 'Gate & truck park', `${G_.queue} waiting · ${G_.onSite} on site`));
  E.push(rect(800, 370, 384, 64, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'pms', rx: 6 }));
  for (let i = 0; i < 44; i++) for (let j = 0; j < 2; j++) { const on = (i * 2 + j) / 88 < pk; E.push(rect(812 + i * 8.2, 382 + j * 14, 6, 11, { fill: on ? P.mute : 'none', opacity: on ? 0.55 : 1, stroke: P.bldBd, strokeWidth: 0.5 }, { key: `pk${i}-${j}`, rx: 1 })); }
  E.push(zt(812, 426, `Park ${G_.park.occ} of ${G_.park.cap} · trucks today ${S.today.trucksIn}`, { key: 'gate', fs: 11, c: G_.queue >= 20 ? P.warn : P.mute }));
  // dispatch docks: two rows of 32 doors along the south wall, each truck shown loading
  const docks = S.bays.filter(b => b.cls === 'PKG'), pitch = (1200 - 2 * X0) / 32;
  E.push(...zSect(X0, 492, 'Dispatch docks', `${K.docks.PKG || 0} of 64 in use · packaged turnaround ${K.ta.PKG ? HRS(K.ta.PKG.avg) : '—'}`));
  docks.forEach((b, i) => {
    const r = Math.floor(i / 32), j = i % 32, x = X0 + j * pitch, y = 504 + r * 146, busy = b.state !== 'Free', tr = busy && b.truck ? S.trucks.find(t => t.id === b.truck) : null, K2 = [];
    const tn = b.fault ? 'crit' : busy ? (/Loading/.test(b.state) || (tr && tr.state === 'At bay') ? 'run' : 'idle') : 'idle';
    K2.push(rect(x + 3, y + 14, pitch - 6, 4, { fill: busy ? stc(tn === 'idle' ? 'off' : tn) : P.bldBd }, { key: 'door', rx: 1 }));
    K2.push(zt(x + pitch / 2, y + 10, b.id.slice(2), { key: 'n', fs: 11, c: busy ? P.txt2 : P.faint, a: 'middle' }));
    if (busy) {
      const tw2 = pitch - 12, txx = x + 6, f = c01(b.pct);
      K2.push(rect(txx, y + 22, tw2, 76, { fill: P.shellA, stroke: b.fault ? P.crit : P.shellBd, strokeWidth: b.fault ? 1.6 : 1 }, { key: 'tr', rx: 2 }));
      K2.push(rect(txx + 2, y + 24, tw2 - 4, 72 * f, { fill: b.fault ? P.crit : P.run, opacity: 0.55 }, { key: 'ld', rx: 1 }));
      for (let k3 = 1; k3 < 6; k3++) K2.push(h('line', { key: 'pl' + k3, x1: txx + 2, x2: txx + tw2 - 2, y1: y + 22 + k3 * 12.7, y2: y + 22 + k3 * 12.7, stroke: P.bldBd, strokeWidth: 0.5 }));
      K2.push(rect(txx + 1, y + 101, tw2 - 2, 15, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 1 }, { key: 'cab', rx: 3 }));
      K2.push(zt(x + pitch / 2, y + 132, Math.round(f * 100) + '%', { key: 'pc', fs: 11, c: P.mute, a: 'middle' }));
    } else K2.push(rect(x + 6, y + 22, pitch - 12, 94, { fill: 'none', stroke: P.track, strokeWidth: 1, strokeDasharray: '3 3' }, { key: 'em', rx: 2 }));
    E.push(hit('bay', b.id, [x + 2, y, pitch - 4, 136], K2, { key: 'dk' + b.id, pad: 0, rx: 4, title: `${b.id} · ${b.fault ? 'Blocked' : b.state}${tr ? ' · ' + tr.plate + ' · ' + cargoOf(tr) : ''}` }));
  });
  return E;
}

// ── marine: jetty heads with loading arms, each ship's cargo tanks, hoses and flow ──
const SHIP_L = { IMP: 430, CST: 340, BXP: 370, ADD: 300, FBC: 290, SPOB: 210, BXB: 190, FDR: 400 };
function dMarine() {
  const E = [], cw = (1200 - 32) / 9, QY = 556, X0 = 16, MY = 300; // MY: the manifold line every ship lies along
  E.push(rect(0, 0, 1200, QY, { fill: P.water }, { key: 'sea' }), rect(0, 0, 1200, QY, { fill: 'url(#shpWaves)', opacity: 0.8 }, { key: 'wv' }));
  E.push(rect(0, QY, 1200, 48, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.8 }, { key: 'quay' }));
  E.push(zt(16, 26, 'Java Sea', { key: 'sea-t', fs: 12, c: P.faint, ls: '.04em' }));
  const anch = S.vessels.filter(v => v.state === 'At anchorage');
  E.push(zt(1184, 26, anch.length ? `At anchorage: ${anch.slice(0, 3).map(v => v.name).join(', ')}${anch.length > 3 ? ' +' + (anch.length - 3) : ''}` : 'No ship at anchorage', { key: 'anc', fs: 11.5, c: anch.length > 2 ? P.warn : P.mute, a: 'end' }));
  // quay pipe rack: base oil, additives, finished product
  [QY + 12, QY + 20, QY + 28].forEach((y, i) => E.push(...zPipe('qr' + i, [[0, y], [1200, y]], { w: 2, col: P.pipe })));
  E.push(zt(1184, QY + 43, 'Quay pipe rack → tank farms', { key: 'qrl', fs: 11, c: P.mute, a: 'end' }));
  S.jetties.forEach((j, i) => {
    const x0 = X0 + i * cw, v = j.vessel ? S.vessels.find(y => y.id === j.vessel) : null, quay = j.id === 'J8' || j.id === 'J9', K2 = [];
    const live = !!v && /Discharging|Loading|Exchange/.test(v.state) && !v.pause, inb = !!v && HUB.info.VCLS[v.cls] && HUB.info.VCLS[v.cls].dir === 'in';
    const cur = v ? v.parcels[v.pi] || v.parcels.find(p => p.state === 'Pumping') || v.parcels[0] : null, col = cur ? zColOf(cur.code) : P.run;
    const px0 = x0 + 6, px1 = x0 + 40, bw = v ? (v.cls === 'FDR' ? 60 : v.cls === 'SPOB' || v.cls === 'BXB' ? 42 : 54) : 54, xL = x0 + 70, xR = xL + bw, sx = (xL + xR) / 2;
    const hose = /J5|J6|J7/.test(j.id), nArms = /J1|J2/.test(j.id) ? 3 : 2, flowOn = live && v.cls !== 'FDR';
    if (!quay) {
      // trestle from the quay to the jetty head, the head platform with its arms, breasting dolphins in line with the ship's side
      K2.push(rect((px0 + px1) / 2 - 4, MY + 30, 8, QY - MY - 30, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.8 }, { key: 'trs' }));
      K2.push(rect(px0, MY - 34, px1 - px0, 68, { fill: P.quay, stroke: P.bundBd, strokeWidth: 1 }, { key: 'head', rx: 3 }));
      [-1, 1].forEach(sd => K2.push(rect(xL - 16, MY + sd * 120 - 6, 12, 12, { fill: P.quay, stroke: P.bundBd, strokeWidth: 0.8 }, { key: 'dol' + sd, rx: 2 }), h('line', { key: 'cw' + sd, x1: px1, x2: xL - 16, y1: MY + sd * 26, y2: MY + sd * 120, stroke: P.bundBd, strokeWidth: 1, strokeDasharray: '2 3' })));
      K2.push(...zPipe('tp', [[(px0 + px1) / 2, MY + 10], [(px0 + px1) / 2, QY + 12 + (inb ? 0 : 8)]], { col: flowOn ? col : P.pipe, w: 2.6, live: flowOn, dur: flowOn && v.rate ? Math.max(0.4, 1.4 - v.rate / 1500) : undefined }));
      K2.push(zValve('tv', (px0 + px1) / 2, MY + 60, flowOn, col, true));
      // arms (or hoses): parked when no ship is connected
      for (let a = 0; a < (hose ? 3 : nArms); a++) {
        const ay = MY - 18 + a * 18, on = flowOn && a === 0, c2 = on ? col : P.shellBd;
        K2.push(h('circle', { key: 'ab' + a, cx: px1 - 6, cy: ay, r: 3.4, fill: P.bg, stroke: c2, strokeWidth: 1.2 }));
        if (!v) { K2.push(h('path', { key: 'ap' + a, d: `M${px1 - 6} ${ay}L${px1 + 6} ${ay - 9}L${px1 + 1} ${ay - 14}`, fill: 'none', stroke: c2, strokeWidth: 1.8, strokeLinejoin: 'round' })); continue; }
        if (hose) { const d2 = `M${px1 - 6} ${ay}C${px1 + 14} ${ay + 14} ${xL - 18} ${ay - 10} ${xL} ${ay}`; K2.push(h('path', { key: 'hs' + a, d: d2, fill: 'none', stroke: c2, strokeWidth: on ? 2.6 : 1.6 })); if (on) K2.push(h('path', { key: 'hsp' + a, d: d2, fill: 'none', stroke: P.pulse, strokeWidth: 1.1, strokeDasharray: '1 9', opacity: 0.7, className: LITE() ? undefined : 'shd-pulse' })); }
        else { const jx = (px1 - 6 + xL) / 2, jy = ay - 16; K2.push(...zPipe('arm' + a, [[px1 - 6, ay], [jx, jy], [xL, ay]], { col: c2, w: on ? 2.8 : 1.8, live: on, r: 1 }), h('circle', { key: 'aj' + a, cx: jx, cy: jy, r: 2.6, fill: c2 })); }
        K2.push(h('circle', { key: 'mf' + a, cx: xL, cy: ay, r: 2.8, fill: on ? col : P.hullBd }));
      }
    } else K2.push(rect(x0 + 4, QY - 44, cw - 8, 44, { fill: P.quay, stroke: P.bundBd, strokeWidth: 1 }, { key: 'qf', rx: 2 }), ...[0, 1, 2].map(k3 => rect(x0 + 14 + k3 * 36, QY - 30, 26, 10, { fill: 'none', stroke: P.bundBd, strokeWidth: 0.8 }, { key: 'tt' + k3, rx: 1 })));
    E.push(hit('jetty', j.id, quay ? [x0 + 4, QY - 44, cw - 8, 44] : [px0, MY - 34, px1 - px0 + 4, QY - MY + 34], K2, { key: 'jt' + j.id, pad: 0, rx: 4, title: `${j.id} · ${j.name} · ${j.role}` }));
    if (v) {
      // the ship, bow north: hull, deckhouse aft, cargo tanks in pairs filled with what is aboard
      const L = SHIP_L[v.cls] || 260, V2 = [], qx = quay ? x0 + cw / 2 - bw / 2 : xL, qxR = qx + bw, qsx = (qx + qxR) / 2;
      const sy0 = quay ? QY - 50 - L : MY - L * 0.52, sy1 = sy0 + L, bow = Math.min(48, L * 0.16);
      V2.push(h('path', { key: 'hull', d: `M${qx} ${sy1 - 8}V${sy0 + bow}Q${qx} ${sy0 + 10} ${qsx} ${sy0}Q${qxR} ${sy0 + 10} ${qxR} ${sy0 + bow}V${sy1 - 8}Q${qxR} ${sy1} ${qxR - 8} ${sy1}H${qx + 8}Q${qx} ${sy1} ${qx} ${sy1 - 8}Z`, fill: P.hull, stroke: v.pause ? P.warn : P.hullBd, strokeWidth: v.pause ? 1.8 : 1.1 }));
      V2.push(rect(qx + 6, sy1 - 38, bw - 12, 30, { fill: P.shellB, stroke: P.hullBd, strokeWidth: 0.8 }, { key: 'house', rx: 3 }), rect(qx + 12, sy1 - 30, bw - 24, 6, { fill: P.hullBd, opacity: 0.5 }, { key: 'brdg', rx: 1 }));
      const tot = v.parcels.reduce((a, p) => a + p.t, 0), deck0 = sy0 + bow + 4, deck1 = sy1 - 46;
      if (v.cls === 'FDR') {
        const prog = v.moves ? v.moves.done / Math.max(1, v.moves.planned) : 0, n = Math.floor((deck1 - deck0) / 13);
        for (let r2 = 0; r2 < n; r2++) for (let c2 = 0; c2 < 4; c2++) { const on = ((r2 * 4 + c2) * 0.618) % 1 < 1 - prog * 0.6; V2.push(rect(qx + 6 + c2 * ((bw - 12) / 4), deck0 + r2 * 13, (bw - 12) / 4 - 1.5, 11, { fill: on ? P.box : 'none', stroke: P.hullBd, strokeWidth: 0.5 }, { key: `bx${r2}-${c2}`, rx: 1 })); }
        [0.3, 0.65].forEach((p2, k3) => { const yy = deck0 + (deck1 - deck0) * p2; V2.push(h('line', { key: 'cr' + k3, x1: qx - 16, x2: qxR + 4, y1: yy, y2: yy, stroke: live ? P.run : P.shellBd, strokeWidth: 2.4 }), h('circle', { key: 'crb' + k3, cx: qxR + 4, cy: yy, r: 3.2, fill: live ? P.run : P.shellBd })); });
      } else {
        const n = Math.max(4, Math.min(8, Math.round((deck1 - deck0) / 34))), th2 = (deck1 - deck0) / n, owner = [];
        v.parcels.forEach((p, pi) => { const k3 = Math.max(1, Math.round((tot ? p.t / tot : 1 / v.parcels.length) * n)); for (let q = 0; q < k3 && owner.length < n; q++) owner.push(pi); });
        while (owner.length < n) owner.push(Math.max(0, v.parcels.length - 1));
        for (let r2 = 0; r2 < n; r2++) {
          const p = v.parcels[owner[r2]], pc = p ? zColOf(p.code) : P.mute, mine = owner.filter(o => o === owner[r2]).length, idx = owner.slice(0, r2 + 1).filter(o => o === owner[r2]).length - 1;
          const pf = p ? c01(p.done / Math.max(1, p.t)) : 0, aboard = inb ? 1 - pf : pf, full = (mine - idx - 0.5) / mine <= aboard + 1e-6;
          [0, 1].forEach(sd => V2.push(rect(qx + 6 + sd * ((bw - 12) / 2), deck0 + r2 * th2 + 1, (bw - 12) / 2 - 1.5, th2 - 3, { fill: full ? pc : 'none', fillOpacity: 0.72, stroke: P.hullBd, strokeWidth: 0.6 }, { key: `ct${r2}-${sd}`, rx: 1.5 })));
        }
        V2.push(rect(qx + 3, MY - 24, 4, 48, { fill: P.hullBd }, { key: 'mfd', rx: 1 })); // manifold on the port side
      }
      E.push(hit('vessel', v.id, [qx - 2, sy0 - 2, bw + 4, L + 4], V2, { key: 'vh' + v.id, pad: 0, rx: 6, title: `${v.name} · ${v.label} · ${v.pause ? 'Paused · ' + v.pause.reason : v.state}` }));
    } else E.push(zt(quay ? x0 + cw / 2 : sx, quay ? QY - 70 : MY + 4, j.closed ? 'closed' : 'free', { key: 'fr' + i, fs: 12, c: P.faint, a: 'middle' }));
    // under the quay: jetty, ship, state, cargo, rate and progress
    const ty = QY + 72, tw = cw - 14;
    E.push(zt(x0 + 6, ty, j.id, { key: 'jid' + i, fs: 13, fw: 500 }), zt(x0 + 12 + textW(j.id, 13, 500), ty, clip(quay ? 'feeder quay' : j.loa >= 200 ? 'deep water' : j.loa >= 130 ? 'coastal' : j.id === 'J5' ? 'additives' : 'barges', tw - 30, 11), { key: 'jr' + i, fs: 11, c: P.mute }));
    if (v) {
      const done = v.parcels.reduce((a, p) => a + p.done, 0), tot = v.parcels.reduce((a, p) => a + p.t, 0), prog = v.moves ? v.moves.done / Math.max(1, v.moves.planned) : tot ? done / tot : 0;
      E.push(zt(x0 + 6, ty + 20, clip(v.name, tw, 12, 500), { key: 'vn' + i, fs: 12, fw: 500 }), zt(x0 + 6, ty + 35, clip(v.pause ? 'Paused · ' + v.pause.reason : v.state, tw, 11), { key: 'vs' + i, fs: 11, c: v.pause ? P.warn : live ? P.run : P.mute }));
      const big = v.moves ? String(Math.round(v.moves.done)) : String(Math.round(prog * 100));
      E.push(zt(x0 + 6, ty + 60, big, { key: 'pg' + i, fs: 22, fw: 300, ls: '-0.02em' }), zt(x0 + 9 + textW(big, 22, 300), ty + 60, v.moves ? `of ${v.moves.planned} moves` : '%', { key: 'pgu' + i, fs: 11, c: P.mute }));
      if (!v.moves) {
        E.push(zt(x0 + 6, ty + 76, clip(`${D.fmt(done)} of ${D.fmt(tot)} t`, tw, 11), { key: 'pt' + i, fs: 11, c: P.mute }));
        if (cur) E.push(h('circle', { key: 'cc' + i, cx: x0 + 10, cy: ty + 88, r: 4, fill: col }), zt(x0 + 18, ty + 92, clip(compShort(cur.code), tw - 14, 11), { key: 'cn' + i, fs: 11, c: P.txt2 }));
        if (v.rate && live) E.push(zt(x0 + 6, ty + 108, clip(`${D.fmt(v.rate)} t/h ${inb ? 'ashore' : 'aboard'}`, tw, 11), { key: 'rt' + i, fs: 11, c: P.mute }));
      }
      E.push(rect(x0 + 6, ty + 118, tw, 2, { fill: P.track }, { key: 'pb' + i }), rect(x0 + 6, ty + 118, tw * c01(prog), 2, { fill: live ? col : P.mute }, { key: 'pf' + i }));
    } else {
      const next = S.vessels.filter(x => (x.state === 'Expected' || x.state === 'At anchorage') && j.cls.includes(x.cls)).sort((a, b) => a.eta - b.eta)[0];
      E.push(zt(x0 + 6, ty + 20, j.closed ? 'Closed' : 'Free', { key: 'vn' + i, fs: 12, fw: 500, c: P.mute }));
      if (next) E.push(zt(x0 + 6, ty + 35, clip(`Next ${next.name}`, tw, 11), { key: 'nx' + i, fs: 11, c: P.mute }), zt(x0 + 6, ty + 50, next.state === 'At anchorage' ? 'at anchorage' : D.tm(next.eta, tz, { tz: false }), { key: 'nt' + i, fs: 11, c: next.state === 'At anchorage' ? P.warn : P.mute }));
    }
  });
  return E;
}

// ── ISO and rail: crane positions, the yard's slots, wash bays, the rail tracks with their trains and gantries ──
function dIsoRail() {
  const E = [], X0 = 16, bays = ['A', 'B', 'C', 'D'], n = S.isoCranes.length, pitch = (1200 - 2 * X0 - 3 * 14) / n;
  E.push(...zSect(X0, 20, 'ISO station', `${S.kpi.iso.busy} of 18 positions working · ${S.kpi.iso.fills} fills · ${S.kpi.iso.disch} discharges today`));
  const HY = 196; let x = X0;
  E.push(...zPipe('ihd', [[X0, HY], [1184, HY]], { w: 3, live: S.isoCranes.some(c => c.iso && /Filling|Discharging/.test(c.step || '')) }), zt(1184, HY + 18, 'Station header ↔ tank farms', { key: 'ihl', fs: 11, c: P.mute, a: 'end' }));
  bays.forEach((bay, bi) => {
    const cs = S.isoCranes.filter(c => c.bay === bay), bx0 = x;
    E.push(rect(bx0 - 4, 32, cs.length * pitch + 8, 150, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'ib' + bay, rx: 6 }), zt(bx0 + 4, 48, `Bay ${bay}`, { key: 'ibl' + bay, fs: 11.5, fw: 500, c: P.txt2 }));
    cs.forEach(c => {
      const cx = x + pitch / 2, iso = c.iso, tn = craneTone(c), col = iso && iso.code ? zColOf(iso.code) : P.mute, work = !!iso && /Filling|Discharging/.test(c.step || ''), K2 = [];
      K2.push(rect(x + 3, 58, pitch - 6, 54, { fill: 'none', stroke: P.track, strokeWidth: 1, strokeDasharray: '3 2' }, { key: 'gf', rx: 2 }));
      if (iso) {
        const f = c01(iso.t / 26), tw = pitch - 14, ty = 72;
        K2.push(rect(x + 7, ty, tw, 24, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 'fr', rx: 3 }));
        K2.push(rect(x + 9, ty + 2, (tw - 4) * f, 20, { fill: col, opacity: 0.8 }, { key: 'lq', rx: 9 }));
      }
      K2.push(...zPipe('hs', [[cx, 98], [cx, HY]], { col: work ? col : P.pipe, w: 2, live: work }), zValve('v', cx, 150, work, col, true, 4.4));
      if (tn === 'crit' || tn === 'warn') K2.push(rect(x + 5, 56, pitch - 10, 3, { fill: stc(tn) }, { key: 'al' }));
      K2.push(zt(cx, 126, c.id.replace('IC-', ''), { key: 'id', fs: 11.5, fw: 500, a: 'middle' }), zt(cx, 140, clip(iso ? (c.op === 'fill' ? 'fill' : 'disch.') : c.fault ? 'fault' : 'free', pitch - 4, 11), { key: 'op', fs: 11, c: zTone(tn), a: 'middle' }));
      if (iso) K2.push(zt(cx, 172, clip(compShort(iso.code), pitch - 4, 11), { key: 'pr', fs: 11, c: P.txt2, a: 'middle' }));
      E.push(hit('crane', c.id, [x + 1, 54, pitch - 2, 124], K2, { key: 'ic' + c.id, pad: 0, rx: 4, title: `${c.id} · bay ${c.bay} · ${c.fault ? 'Fault' : c.step || 'Free'}${iso ? ' · ' + iso.id + ' · ' + shortOf(iso.code) : ''}` }));
      x += pitch;
    });
    x += 14;
  });
  // yard: five blocks of 25 rows × 2 tiers
  E.push(...zSect(X0, 248, 'ISO yard', `${S.iso.occ} of 250 · heating ${S.iso.heatUsed} of 30`));
  const bySlot = {}; S.isos.forEach(t => { if (t.slot >= 0) bySlot[t.slot] = t; });
  const cwY = 27, chY = 13;
  YARD_BLOCKS.forEach((bl, bi) => {
    const y0 = 262 + bi * 46; E.push(zt(X0, y0 + 19, bl, { key: 'yb' + bl, fs: 11.5, fw: 500, c: P.txt2 }));
    for (let i = 0; i < 50; i++) {
      const slot = bi * 50 + i, t = bySlot[slot], row = i >> 1, tier = i % 2, heat = slot >= 150 && slot < 180, sx = X0 + 40 + row * (cwY + 1.5), sy = y0 + tier * (chY + 3);
      E.push(hit(t ? 'iso' : 'slot', t ? t.id : String(slot), [sx, sy, cwY, chY], [rect(sx, sy, cwY, chY, { fill: t ? ISO_COL[t.cat] : 'none', opacity: t ? 0.92 : 1, stroke: heat ? HEAT : P.bldBd, strokeWidth: heat ? 1 : 0.6 }, { rx: 2 })], { key: 'ys' + slot, pad: 0.5, title: t ? `${t.id} · ${(ISO_CAT[t.cat] || [t.cat])[0]}${t.code ? ' · ' + shortOf(t.code) : ''}` : `${slotName(slot)} · free${heat ? ' · steam heating point' : ''}` }));
    }
  });
  // wash bays and the legend
  const wx = 790; E.push(...zSect(wx, 248, 'Wash bays'));
  S.iso.wash.forEach((w, i) => {
    const y = 262 + i * 36, on = !!w.iso, K2 = [rect(wx, y, 180, 28, { fill: on ? P.selSoft : P.bld, stroke: on ? P.run : P.bldBd, strokeWidth: 1 }, { key: 'b', rx: 4 }), zt(wx + 10, y + 18, w.id, { key: 'i', fs: 11.5, fw: 500 }), zt(wx + 52, y + 18, clip(on ? `washing ${w.iso.id}` : 'free', 120, 11), { key: 's', fs: 11, c: on ? P.txt2 : P.mute })];
    E.push(hit('wash', w.id, [wx, y, 180, 28], K2, { key: 'tw' + w.id, pad: 0, rx: 4, title: `${w.id} · ${on ? 'washing ' + w.iso.id : 'free'}` }));
  });
  [['EC', 'Clean empty'], ['ED', 'Dirty empty'], ['FO', 'Full out'], ['IF', 'Full in'], ['ER', 'To return'], ['RP', 'Repair']].forEach(([c, l], i) => { const lx = 1000 + (i % 2) * 96, ly = 270 + Math.floor(i / 2) * 22; E.push(rect(lx, ly - 9, 10, 10, { fill: ISO_COL[c] }, { key: 'lg' + c, rx: 2 }), zt(lx + 15, ly, `${l} ${S.iso.byCat[c] || 0}`, { key: 'lt' + c, fs: 11, c: P.mute })); });
  E.push(rect(1000, 327, 10, 10, { fill: 'none', stroke: HEAT, strokeWidth: 1 }, { key: 'lgh', rx: 2 }), zt(1015, 336, 'Steam heating point', { key: 'lgh2', fs: 11, c: P.mute }));
  // rail: three tracks with their trains, the gantries across them and the container yard
  const RY = [586, 628, 670];
  E.push(...zSect(X0, 532, 'Rail terminal', `${D.fmt(S.kpi.rail.movesToday)} moves today · container yard ${S.rail.icy.teu} of ${S.rail.icy.cap} TEU`));
  S.rail.tracks.forEach((tk, i) => {
    const y = RY[i], tr = tk.train ? S.trains.find(t => t.id === tk.train) : null, K2 = [];
    K2.push(rect(X0 + 150, y - 6, 1018, 12, { fill: 'url(#shpTies)' }, { key: 'ties' }), h('line', { key: 'r1', x1: X0 + 150, x2: 1184, y1: y - 3, y2: y - 3, stroke: P.rail, strokeWidth: 1 }), h('line', { key: 'r2', x1: X0 + 150, x2: 1184, y1: y + 3, y2: y + 3, stroke: P.rail, strokeWidth: 1 }));
    K2.push(zt(X0, y - 2, tk.id, { key: 'id', fs: 11.5, fw: 500 }), zt(X0, y + 12, clip(tr ? `${tr.id} · ${tr.state === 'Working' ? Math.round(tr.done) + '/' + tr.moves + ' moves' : String(tr.state).toLowerCase()}` : tk.role.replace(/ · .*/, '').toLowerCase(), 132, 11), { key: 'st', fs: 11, c: tr ? (tr.state === 'Working' ? P.run : P.mute) : P.faint }));
    if (tr) {
      const nw = Math.min(30, tr.wagons || 18), ww = 30, work = tr.state === 'Working', fr = tr.moves ? c01(tr.done / tr.moves) : 0;
      K2.push(rect(X0 + 156, y - 8, 30, 16, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 1 }, { key: 'loco', rx: 4 }));
      for (let w2 = 0; w2 < nw; w2++) { const wx2 = X0 + 190 + w2 * (ww + 2.5), on = work ? ((w2 * 0.618) % 1) > fr * 0.7 : true; K2.push(rect(wx2, y - 7, ww, 14, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 0.7 }, { key: 'w' + w2, rx: 1.5 }), on ? rect(wx2 + 2, y - 5, ww - 4, 10, { fill: P.box }, { key: 'bx' + w2, rx: 1 }) : null); }
    }
    E.push(hit(tr ? 'train' : 'track', tr ? tr.id : tk.id, [X0, y - 16, 1168, 32], K2, { key: 'rt' + tk.id, pad: 0, rx: 4, title: tr ? `${tr.id} · ${tr.name} · ${tr.step}` : `${tk.id} · ${tk.role} · free` }));
  });
  S.rail.cranes.forEach((c, i) => {
    const tn = c.fault ? 'crit' : c.state === 'Working' ? 'run' : 'idle', base = 260 + i * 240, xx = base + (c.state === 'Working' ? Math.sin(D.NOW * 0.21 + i) * 60 : 0), K2 = [];
    K2.push(h('g', { key: 'g', className: 'shd-move', style: { transform: `translateX(${xx.toFixed(1)}px)` } }, rect(-4, 566, 8, 154, { fill: 'none', stroke: tn === 'idle' ? P.shellBd : stc(tn), strokeWidth: 1.6 }, { key: 'l', rx: 2 }), rect(-14, 564, 28, 6, { fill: tn === 'idle' ? P.shellBd : stc(tn), opacity: 0.9 }, { key: 'b', rx: 2 }), rect(-14, 716, 28, 6, { fill: tn === 'idle' ? P.shellBd : stc(tn), opacity: 0.9 }, { key: 'b2', rx: 2 })));
    E.push(hit('rmg', c.id, [base - 76, 560, 152, 166], K2, { key: 'rm' + c.id, pad: 0, rx: 4, title: `${c.id} · rail-mounted gantry · ${c.fault ? 'Fault' : c.state}` }));
    E.push(zt(base, 740, `${c.id} · ${c.fault ? 'fault' : c.state.toLowerCase()}`, { key: 'rml' + i, fs: 11, c: zTone(tn), a: 'middle' }));
  });
  const teuF = c01(S.rail.icy.teu / S.rail.icy.cap);
  for (let i = 0; i < 60; i++) for (let j = 0; j < 2; j++) { const on = (i * 2 + j) / 120 < teuF; E.push(rect(X0 + 150 + i * 17, 700 + j * 9, 15, 7, { fill: on ? P.box : 'none', stroke: P.bldBd, strokeWidth: 0.5 }, { key: `cy${i}-${j}`, rx: 1 })); }
  E.push(zt(X0, 712, 'Container yard', { key: 'cyl', fs: 11, c: P.mute }));
  const nextT = S.trains.filter(t => t.state === 'Expected').sort((a, b) => a.eta - b.eta)[0];
  E.push(zt(X0, 772, nextT ? `Next train ${nextT.id} · ${nextT.name} · ${D.tm(nextT.eta, tz, { tz: false })}` : 'No train due', { key: 'nxt', fs: 11.5, c: P.txt2 }), zt(1184, 772, `Staged for Jakarta ${S.rail.icy.full.JKT} · Surabaya ${S.rail.icy.full.SUB} · feeder ${S.rail.icy.full.FDR}`, { key: 'stg', fs: 11.5, c: P.mute, a: 'end' }));
  return E;
}
// ── plant equipment without a record of its own in the simulation (utilities, gate lanes and weighbridges, forklifts,
// grease raw-material hoppers): each is derived from the live state it depends on, and opens the 'eq' drawer ──
const RAW = ['LIOH', '12HSA', 'AZA', 'CASUL', 'MOS2'];
function eqAll() {
  const U_ = S.utilities, gd = !!S.gridDown, runL = S.lines.filter(l => l.state === 'Running').length, out = [];
  const add = (id, group, label, state, tn, rows, note) => out.push({ id, group, label, state, tone: tn, rows, note });
  U_.steam.boilers.forEach(b => add(b.id, 'steam', 'Steam boiler · 6 t/h', b.state, b.state === 'Running' ? 'run' : b.state === 'Trip' ? 'crit' : 'idle', [['State', b.state], ['Steam', b.load ? `${D.fmt(b.load, 1)} t/h` : '—'], ['Site demand', `${D.fmt(U_.steam.demand, 1)} of ${U_.steam.cap} t/h`]], 'Fire-tube boilers on gas, two running and one on standby. A trip starts the standby boiler.'));
  add('GRID', 'power', 'PLN grid incomer · 150/20 kV', gd ? 'Outage' : 'Supplying', gd ? 'warn' : 'run', [['State', gd ? 'Outage · site on gensets' : 'Supplying the site'], ['Site load', `${D.fmt(U_.power.mw, 1)} MW`], ['Source', U_.power.source]], 'Two 150/20 kV transformers feed the 20 kV ring of site substations.');
  for (let i = 1; i <= 4; i++) add('GEN-' + i, 'power', 'Diesel genset · 1.6 MW', gd ? 'Running' : 'Standby', gd ? 'run' : 'idle', [['State', gd ? 'Running · island mode' : 'Standby · auto-start on grid loss'], ['Load', gd ? `${D.fmt(U_.power.mw / 4, 2)} MW` : '—']], 'Four gensets start and take the essential load within about a minute of a grid outage.');
  const airF = 14 + runL * 1.1 + S.blenders.filter(b => b.batch).length * 0.4;
  [['AIR-1', true], ['AIR-2', airF > 30], ['AIR-3', false]].forEach(([id, on]) => add(id, 'air', 'Oil-free screw compressor · 25 Nm³/min', on ? 'Running' : 'Standby', on ? 'run' : 'idle', [['State', on ? 'Running' : 'Standby'], ['Header pressure', `${D.fmt(U_.air.bar, 1)} bar`], ['Site air demand', `${D.fmt(airF, 1)} Nm³/min`]], 'Instrument and process air for the filling lines, valves and blenders, through dryers to 7.5 bar.'));
  add('N2', 'air', 'Liquid nitrogen tank and vaporisers', 'In service', 'run', [['Nitrogen use', `${D.fmt(U_.n2.nm3h)} Nm³/h`], ['Liquid stock', `${D.fmt(U_.n2.ln2Days, 1)} days`]], 'Blankets the additive and synthetic tanks and purges lines and blenders.');
  add('FW-J', 'fire', 'Fire water jockey pump', 'Running', 'run', [['State', 'Holding the ring main'], ['Ring main', '10.2 bar']], 'Keeps the fire water ring main pressurised; the main pumps start if pressure falls.');
  add('FW-1', 'fire', 'Electric fire pump · 1,000 m³/h', 'Standby', 'ok', [['State', 'Standby · tested weekly'], ['Starts at', '8.0 bar']], 'Duty fire pump, NFPA 20.');
  add('FW-2', 'fire', 'Diesel fire pump · 1,000 m³/h', 'Standby', 'ok', [['State', 'Standby · tested weekly'], ['Starts at', '7.5 bar']], 'Back-up fire pump, independent of site power.');
  add('FWT', 'fire', 'Fire water tanks · 2 × 5,000 m³', 'Full', 'ok', [['Level', '98 %'], ['Reserve', '6 h at design flow']], 'Fire water reserve for the tank farms, jetties and warehouse.');
  add('FOAM', 'fire', 'Foam concentrate · AR-AFFF 3 %', 'Ready', 'ok', [['Stock', '28 of 30 m³'], ['Proportioners', 'Tank farms · jetties · warehouse']], 'Foam for bund and tank-top fires.');
  const rain = S.weather.state === 'Thunderstorm' ? 38 : S.weather.state !== 'Clear' ? 14 : 0, owsIn = Math.round(6 + rain + S.iso.wash.filter(w => w.iso).length * 3);
  add('OWS', 'water', 'Oily water separator', owsIn > 40 ? 'High inflow' : 'In service', owsIn > 40 ? 'warn' : 'run', [['Inflow', `${owsIn} m³/h`], ['Oil in outlet', '< 15 ppm'], ['Sources', rain ? 'bund and road drainage, rain' : 'bund and road drainage, ISO wash']], 'Drainage from bunds, roads and wash bays; recovered oil goes to the slop tanks.');
  add('WWTP', 'water', 'Wastewater treatment', 'In service', 'run', [['Throughput', `${Math.round(owsIn * 0.8 + 4)} m³/h`], ['Discharge', 'Permitted outfall']], 'Biological treatment of OWS outlet and sanitary water.');
  S.gate.inLanes.forEach(l => add(l.id, 'gate', 'Gate-in lane', l.state, l.state === 'Open' ? 'run' : 'warn', [['State', l.state], ['Queue at the gate', `${S.gate.queue} trucks`]], 'Document check, seal and safety check before the inbound weighbridge.'));
  S.gate.outLanes.forEach(l => add(l.id, 'gate', 'Gate-out lane', l.state, l.state === 'Open' ? 'run' : 'warn', [['State', l.state], ['On site', `${S.gate.onSite} trucks`]], 'Paperwork and seal check on the way out.'));
  S.gate.weighbridges.forEach(w => add(w.id, 'gate', `Weighbridge · ${w.dir === 'in' ? 'inbound' : 'outbound'}`, w.fault ? 'Fault' : w.state, w.fault ? 'crit' : 'run', [['State', w.fault ? 'Fault' : w.state], w.fault ? ['Back in service', TM(w.fault.until)] : null, ['Direction', w.dir === 'in' ? 'Tare in' : 'Gross out']], '60 t axle-weighing weighbridge.'));
  // container-stuffing forklifts: one to each box in work, the rest charging
  const stf = S.bays.filter(b => b.cls === 'STF' && b.box);
  for (let i = 0; i < 10; i++) { const b = stf[i]; add('FLT-' + String(i + 1).padStart(2, '0'), 'stuff', 'Electric forklift · 2.5 t', b ? 'Loading' : 'Charging', b ? 'run' : 'idle', [['State', b ? `Loading ${b.box.id}` : 'On charge'], b ? ['Bay', b.id] : null, b ? ['Box', `${b.box.size} for ${({ JKT: 'Jakarta', SUB: 'Surabaya', FDR: 'the feeder' })[b.box.dest] || b.box.dest}`] : null, b ? ['Progress', `${Math.round(b.pct * 100)} %`] : null], 'Loads pallets from the staging lanes into the containers.'); }
  const st = HUB.store();
  RAW.forEach(c => { const C = HUB.info.COMP[c] || {}, t = st[c] || 0; add('RM-' + c, 'grease', `${C.label || c} hopper`, t < 8 ? 'Low' : 'In stock', t < 8 ? 'warn' : 'run', [['Material', C.label || c], ['In store', T0(t, 1)], ['Fed to', 'Contactors and open kettles']], 'Bagged thickener raw material, discharged into a weigh hopper and charged by screw conveyor.'); });
  return out;
}
const eqById = id => eqAll().find(x => x.id === id);
function dEq(x) { return [dl(x.rows.filter(Boolean).map(r => [r[0], r[1], { f: 'sans' }])), x.note ? para(x.note) : null]; }
// a pressable equipment box in a detail: opens the eq drawer
const zEq = (id, box, kids, title) => hit('eq', id, box, kids, { key: 'eq' + id, pad: 0, rx: 4, title: title || id });
// a stage strip: one segment per step, done in grey, the current one in the accent with its progress
function zStages(key, x, y, w, steps, si, since, until, col) {
  const tot = steps.reduce((a, s) => a + s[1], 0) || 1, out = []; let cx = x;
  steps.forEach(([n, m], i) => {
    const sw = Math.max(3, w * m / tot - 2), done = i < si, now = i === si, f = now && until > since ? c01((D.NOW - since) / (until - since)) : 0;
    out.push(rect(cx, y, sw, 5, { fill: done ? P.mute : P.track, opacity: done ? 0.55 : 1 }, { key: key + 's' + i, rx: 2 }));
    if (now) out.push(rect(cx, y, sw * f, 5, { fill: col || P.run }, { key: key + 'f' + i, rx: 2 }));
    cx += sw + 2;
  });
  return out;
}

// ── grease plant: raw materials, contactors and kettles through their stages, mills, hoppers and the fill-off lines ──
function dGrease() {
  const E = [], st = HUB.store(), G_ = S.grease, X0 = 16;
  E.push(...zSect(X0, 22, 'Raw materials', 'bag store to weigh hoppers'));
  RAW.forEach((c, i) => {
    const C = HUB.info.COMP[c] || {}, t = st[c] || 0, f = c01(t / 60), x = X0 + i * 112, y = 36, K2 = [];
    K2.push(h('path', { key: 'h', d: `M${x + 18} ${y}H${x + 74}V${y + 54}L${x + 54} ${y + 74}H${x + 38}L${x + 18} ${y + 54}Z`, fill: P.shellA, stroke: t < 8 ? P.warn : P.shellBd, strokeWidth: 1.1 }));
    if (f > 0.01) K2.push(rect(x + 19, y + 54 - 52 * f, 54, 52 * f, { fill: P.mute, opacity: 0.5 }, { key: 'f' }));
    K2.push(zt(x + 46, y + 92, clip(c === 'LIOH' ? 'Lithium hydroxide' : c === '12HSA' ? '12-HSA' : C.short || c, 106, 11.5), { key: 'n', fs: 11.5, fw: 500, a: 'middle' }), zt(x + 46, y + 106, T0(t, 1), { key: 't', fs: 11, c: t < 8 ? P.warn : P.mute, a: 'middle' }));
    E.push(zEq('RM-' + c, [x + 10, y - 4, 92, 116], K2, `${C.label || c} · ${T0(t, 1)} in store`));
  });
  // thermal oil heaters feed the reactors
  const aux = id => G_.aux.find(a => a.id === id);
  E.push(...zSect(600, 22, 'Thermal oil', `${D.fmt(S.utilities.thermal.mw, 1)} MW to the reactors`));
  ['TOH-1', 'TOH-2'].forEach((id, i) => { const a = aux(id); if (!a) return; const on = a.state === 'Running' && !a.fault, x = 600 + i * 150, K2 = [rect(x, 38, 130, 50, { fill: P.shellA, stroke: a.fault ? P.crit : on ? HEAT : P.shellBd, strokeWidth: 1.2 }, { key: 'b', rx: 6 })]; for (let k = 0; k < 5; k++) K2.push(h('path', { key: 'c' + k, d: `M${x + 14 + k * 22} ${76}q5 -14 10 0t10 0`, fill: 'none', stroke: on ? HEAT : P.shellBd, strokeWidth: 1.4 })); K2.push(zt(x + 10, 54, id, { key: 'i', fs: 12, fw: 500 }), zt(x + 120, 54, a.fault ? 'Fault' : a.state, { key: 's', fs: 11, c: a.fault ? P.crit : on ? P.txt2 : P.mute, a: 'end' })); E.push(hit('gaux', id, [x, 38, 130, 50], K2, { key: 'ga' + id, pad: 0, rx: 6, title: `${id} · thermal-oil heater · ${a.fault ? 'Fault' : a.state}` })); });
  E.push(...zPipe('tho', [[600, 100], [1184, 100]], { w: 2, col: HEAT, dash: '6 4' }), zt(1184, 116, 'Thermal-oil loop to contactors and kettles', { key: 'thl', fs: 11, c: P.mute, a: 'end' }));
  // saponification: contactors and open kettles; finishing kettles; each with its stage strip
  const unitBox = (u, x, y, w) => {
    const bt = u.batch, tn = unitTone(u), col = bt ? famColor(bt.code) : P.idle, K2 = [], run = tn === 'run';
    K2.push(rect(x, y, w, 76, { fill: P.bld }, { key: 'bg', rx: 6 }));
    const vx = x + 10, vy = y + 12, vw = 40, vh = 46;
    K2.push(h('path', { key: 'v', d: `M${vx} ${vy + 5}Q${vx} ${vy} ${vx + 5} ${vy}H${vx + vw - 5}Q${vx + vw} ${vy} ${vx + vw} ${vy + 5}V${vy + vh - 8}Q${vx + vw} ${vy + vh + 4} ${vx + vw / 2} ${vy + vh + 4}Q${vx} ${vy + vh + 4} ${vx} ${vy + vh - 8}Z`, fill: P.shellA, stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : P.shellBd, strokeWidth: 1.1 }));
    if (bt) K2.push(rect(vx + 1.5, vy + vh * 0.3, vw - 3, vh * 0.6, { fill: col, opacity: ctx.theme === 'dark' ? 0.5 : 0.42 }, { key: 'lq', rx: 4 }));
    if (/Saponif|Reaction|Complex|Dehydrat|Heating/.test(u.step || '') && run) K2.push(h('path', { key: 'jk', d: `M${vx - 4} ${vy + 8}V${vy + vh - 4}M${vx + vw + 4} ${vy + 8}V${vy + vh - 4}`, stroke: HEAT, strokeWidth: 1.6, strokeDasharray: '3 2' }));
    K2.push(h('path', { key: 'ag', className: run && !LITE() ? 'shd-agit' : undefined, d: `M${vx + vw / 2 - 11} ${vy + vh - 6}H${vx + vw / 2 + 11}`, stroke: run ? P.txt : P.shellBd, strokeWidth: 2, strokeLinecap: 'round' }));
    const tx = x + 60, tw = w - 68;
    K2.push(zt(tx, y + 18, u.id, { key: 'id', fs: 12, fw: 500 }), zt(tx + tw, y + 18, `${u.size} t`, { key: 'sz', fs: 11, c: P.mute, a: 'end' }));
    K2.push(zt(tx, y + 33, clip(unitState(u), tw, 11), { key: 'st', fs: 11, c: zTone(tn) }), zt(tx, y + 48, clip(bt ? shortOf(bt.code) : u.kind, tw, 11), { key: 'gr', fs: 11, c: bt ? P.txt2 : P.mute }));
    if (bt && u.steps) K2.push(...zStages('sg', tx, y + 58, tw, u.steps, u.si, u.since, u.stepUntil, col));
    return hit('gunit', u.id, [x, y, w, 76], K2, { key: 'gu' + u.id, pad: 0, rx: 6, title: `${u.id} · ${u.kind} · ${unitState(u)}${bt ? ' · ' + shortOf(bt.code) : ''}` });
  };
  const sap = G_.units.filter(u => u.kind !== 'Finishing kettle'), fin = G_.units.filter(u => u.kind === 'Finishing kettle');
  E.push(...zSect(X0, 162, 'Saponification', 'charge, saponify, dehydrate'));
  sap.forEach((u, i) => E.push(unitBox(u, X0, 174 + i * 82, 300)));
  E.push(...zSect(340, 162, 'Finishing kettles', 'cut back, cool, additives, mill'));
  fin.forEach((u, i) => E.push(unitBox(u, 340 + (i % 2) * 262, 174 + Math.floor(i / 2) * 82, 254)));
  // transfers between stages: live when a reactor transfers or a finishing kettle mills
  const xfer = sap.some(u => /Transfer/.test(u.step || '') && u.batch), mill = fin.some(u => /Milling/.test(u.step || '') && u.batch);
  [0, 1, 2].forEach(k => E.push(...zPipe('x1' + k, [[X0 + 300, 212 + k * 82], [340, 212 + k * 82]], { w: 2.4, col: xfer ? P.run : P.pipe, live: xfer })));
  [0, 1, 2, 3].forEach(k => E.push(...zPipe('x2' + k, [[856, 199 + k * 60], [880, 199 + k * 60]], { w: 2.4, col: mill ? P.run : P.pipe, live: mill }), ...zPipe('x3' + k, [[984, 199 + k * 60], [1004, 199 + k * 60]], { w: 2.4, col: mill ? P.run : P.pipe, live: mill })));
  // homogenisers and deaerators, then the hoppers
  E.push(...zSect(880, 162, 'Milling'));
  ['HM-1', 'HM-2', 'DA-1', 'DA-2'].forEach((id, i) => { const a = aux(id); if (!a) return; const on = a.state === 'Running' && !a.fault, y = 174 + i * 60, K2 = [rect(880, y, 104, 50, { fill: P.bld, stroke: a.fault ? P.crit : on ? P.run : 'none', strokeWidth: 1.2 }, { key: 'b', rx: 6 }), h('circle', { key: 'c', cx: 902, cy: y + 25, r: 12, fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }), h('path', { key: 'r', className: on && !LITE() ? 'shd-spin' : undefined, d: `M${896} ${y + 25}H${908}M${902} ${y + 19}V${y + 31}`, stroke: on ? P.run : P.shellBd, strokeWidth: 1.6 }), zt(920, y + 22, id, { key: 'i', fs: 12, fw: 500 }), zt(920, y + 37, a.fault ? 'Fault' : a.state, { key: 's', fs: 11, c: a.fault ? P.crit : on ? P.run : P.mute })]; E.push(hit('gaux', id, [880, y, 104, 50], K2, { key: 'ga' + id, pad: 0, rx: 6, title: `${id} · ${a.kind} · ${a.fault ? 'Fault' : a.state}` })); });
  E.push(...zSect(1004, 162, 'Hoppers'));
  G_.hoppers.forEach((hp, i) => {
    const x = 1004 + (i % 2) * 92, y = 174 + Math.floor(i / 2) * 140, f = c01(hp.t / hp.size), col = hp.code ? famColor(hp.code) : P.idle, rel = hp.q === 'Released', K2 = [];
    K2.push(h('path', { key: 'h', d: `M${x} ${y}H${x + 78}V${y + 70}L${x + 50} ${y + 92}H${x + 28}L${x} ${y + 70}Z`, fill: P.shellA, stroke: hp.code && !rel ? P.warn : P.shellBd, strokeWidth: 1.1, strokeDasharray: hp.code && !rel ? '4 2' : undefined }));
    if (f > 0.01) { K2.push(rect(x + 1, y + 70 - 68 * f, 76, 68 * f, { fill: col, opacity: 0.55 }, { key: 'f' })); if (!rel) K2.push(rect(x + 1, y + 70 - 68 * f, 76, 68 * f, { fill: 'url(#shdHatch)' }, { key: 'fh' })); }
    K2.push(zt(x, y + 108, hp.id, { key: 'id', fs: 12, fw: 500 }), zt(x + 78, y + 108, `${D.fmt(hp.t, 1)} t`, { key: 't', fs: 11, c: P.mute, a: 'end' }), zt(x, y + 122, clip(hp.code ? shortOf(hp.code) : 'Empty', 80, 11), { key: 'p', fs: 11, c: hp.code ? P.txt2 : P.mute }), zt(x, y + 135, hp.code ? (rel ? 'Released' : hp.q === 'On hold' ? 'On hold' : 'In test') : '', { key: 'q', fs: 11, c: rel ? P.mute : P.warn }));
    E.push(hit('hopper', hp.id, [x - 2, y - 2, 82, 140], K2, { key: 'hp' + hp.id, pad: 0, rx: 4, title: `${hp.id} · ${hp.code ? shortOf(hp.code) + ' · ' + D.fmt(hp.t, 1) + ' t · ' + hp.q : 'empty'}` }));
  });
  // fill-off: the grease lines in hall G
  const gl = S.lines.filter(l => l.hall === 'G');
  E.push(...zSect(X0, 630, 'Fill-off · hall G', `${gl.filter(l => l.state === 'Running').length} of ${gl.length} running`));
  gl.forEach((l, i) => E.push(zLineRow(l, X0 + (i % 2) * 592, 642 + Math.floor(i / 2) * 40, 576)));
  STATIONS.forEach((s, i) => { if (i % 2 === 0) E.push(zt(X0 + zStX(i), 736, s, { key: 'gsn' + i, fs: 11, c: P.faint, a: 'middle' })); });
  return E;
}

// ── quality lab: benches and instruments, the samples queued, in test and reported, and turnaround ──
function dLab() {
  const E = [], L = S.lab, K = S.kpi.lab, X0 = 16, ins = L.instruments;
  E.push(...zSect(X0, 22, 'Benches and instruments', `${L.inTest || K.inTest} of ${L.cap} test streams busy`));
  const cw = (1200 - 2 * X0 - 6 * 8) / 7;
  ins.forEach((x, i) => {
    const cx = X0 + (i % 7) * (cw + 8), cy = 36 + Math.floor(i / 7) * 112, up = x.n - x.down, tn = x.down ? (up ? 'warn' : 'crit') : 'ok', K2 = [];
    K2.push(rect(cx, cy, cw, 102, { fill: P.bld, stroke: x.down ? stc(tn) : 'none', strokeWidth: 1.2 }, { key: 'b', rx: 6 }));
    K2.push(zt(cx + 10, cy + 20, x.id, { key: 'i', fs: 13, fw: 500 }), zt(cx + cw - 10, cy + 20, `${up}/${x.n}`, { key: 'n', fs: 11.5, c: x.down ? stc(tn) : P.mute, a: 'end' }), zt(cx + 10, cy + 36, clip(x.label, cw - 20, 11), { key: 'l', fs: 11, c: P.mute }));
    const per = Math.min(6, x.n), uw = (cw - 20 - (per - 1) * 4) / per;
    for (let k = 0; k < x.n; k++) { const ux = cx + 10 + (k % per) * (uw + 4), uy = cy + 50 + Math.floor(k / per) * 22, dn = k >= up; K2.push(rect(ux, uy, uw, 16, { fill: dn ? 'none' : P.shellA, stroke: dn ? stc(tn) : P.shellBd, strokeWidth: 1, strokeDasharray: dn ? '3 2' : undefined }, { key: 'u' + k, rx: 3 }), dn ? null : rect(ux + 3, uy + 6, uw - 6, 4, { fill: P.run, opacity: 0.6 }, { key: 'ul' + k, rx: 2 })); }
    if (x.down && x.until) K2.push(zt(cx + 10, cy + 94, clip(`back ${hh(x.until)}`, cw - 20, 11), { key: 'bk', fs: 11, c: stc(tn) }));
    E.push(hit('instr', x.id, [cx, cy, cw, 102], K2, { key: 'in' + x.id, pad: 0, rx: 6, title: `${x.label} · ${up} of ${x.n} in service` }));
  });
  // turnaround figures
  const fy = 290, figs = [['Queued', String(L.queue)], ['In test', String(L.inTest)], ['Reported today', String(L.doneToday || 0)], ['Turnaround', HRS(K.tatAvg)], ['P90', HRS(K.tatP90)], ['On time', PCT(L.onTime)]];
  figs.forEach(([l, v], i) => { const x = X0 + i * 196; E.push(zt(x, fy + 30, v, { key: 'fv' + i, fs: 28, fw: 300, ls: '-0.03em' }), zt(x, fy + 48, l, { key: 'fl' + i, fs: 11.5, c: P.mute })); });
  // the sample pipeline: three lanes
  const lanes = [['Queued', S.samples.filter(x => x.status === 'Queued').sort((a, b) => a.at - b.at)], ['In test', S.samples.filter(x => x.status === 'In test').sort((a, b) => (a.due || 0) - (b.due || 0))], ['Reported', S.samples.filter(x => x.status === 'Passed' || x.status === 'Failed').sort((a, b) => b.done - a.done)]];
  const lw = (1200 - 2 * X0 - 2 * 16) / 3, ly = 372, rh = 26, maxR = Math.floor((790 - ly - 30) / rh);
  lanes.forEach(([name, list], li) => {
    const lx = X0 + li * (lw + 16);
    E.push(rect(lx, ly, lw, 790 - ly, { fill: P.bld }, { key: 'lane' + li, rx: 8 }), zt(lx + 12, ly + 22, name, { key: 'ln' + li, fs: 13, fw: 500, c: P.txt2 }), zt(lx + lw - 12, ly + 22, String(list.length), { key: 'lc' + li, fs: 13, c: P.mute, a: 'end' }));
    list.slice(0, maxR).forEach((x, i) => {
      const y = ly + 34 + i * rh, tn = smpTone(x), K2 = [h('circle', { key: 'd', cx: lx + 16, cy: y + 12, r: 3.5, fill: stc(tn === 'idle' ? 'off' : tn) })];
      K2.push(zt(lx + 26, y + 16, x.id.replace('S-MLB-', ''), { key: 'i', fs: 11.5, fw: 500 }), zt(lx + 112, y + 16, clip(`${x.type} · ${shortOf(x.code)}`, lw - 190, 11), { key: 't', fs: 11, c: P.txt2 }));
      const right = li === 0 ? `waiting ${D.dur(D.NOW - x.at)}` : li === 1 ? `due ${hh(x.due)}` : `${x.status} · ${D.dur(x.done - x.at)}`;
      K2.push(zt(lx + lw - 12, y + 16, right, { key: 'r', fs: 11, c: x.status === 'Failed' ? P.crit : li === 0 && D.NOW - x.at > 120 ? P.warn : P.mute, a: 'end' }));
      E.push(hit('sample', x.id, [lx + 6, y + 1, lw - 12, rh - 2], K2, { key: 'sm' + x.id, pad: 0, rx: 4, title: `${x.id} · ${x.type} · ${shortOf(x.code)} · ${x.status}` }));
    });
    if (list.length > maxR) E.push(zt(lx + 12, 782, `+${list.length - maxR} more in the Quality lab tab`, { key: 'lm' + li, fs: 11, c: P.mute }));
  });
  return E;
}

// ── utilities: steam, power and gensets, compressed air and nitrogen, fire water and foam, wastewater ──
function dUtil() {
  const E = [], U_ = S.utilities, eq = eqAll(), X0 = 16, byId = id => eq.find(x => x.id === id);
  const box = (id, x, y, w, hh2, glyph) => { const e = byId(id); if (!e) return; const tn = e.tone, K2 = [rect(x, y, w, hh2, { fill: P.bld, stroke: tn === 'warn' || tn === 'crit' ? stc(tn) : 'none', strokeWidth: 1.2 }, { key: 'b', rx: 6 })]; if (glyph) K2.push(...glyph(x, y, tn)); K2.push(zt(x + 10, y + hh2 - 28, e.id, { key: 'i', fs: 12, fw: 500 }), zt(x + 10, y + hh2 - 13, clip(e.state, w - 20, 11), { key: 's', fs: 11, c: tn === 'run' ? P.run : tn === 'ok' ? P.ok : zTone(tn) })); E.push(zEq(id, [x, y, w, hh2], K2, `${e.id} · ${e.label} · ${e.state}`)); };
  const on = tn => tn === 'run';
  // steam
  E.push(...zSect(X0, 22, 'Steam', `${D.fmt(U_.steam.demand, 1)} of ${U_.steam.cap} t/h · heated tanks, kettles, ISO heating, blending`));
  U_.steam.boilers.forEach((b, i) => box(b.id, X0 + i * 190, 36, 178, 112, (x, y, tn) => [rect(x + 12, y + 14, 120, 34, { fill: P.shellA, stroke: on(tn) ? HEAT : P.shellBd, strokeWidth: 1.2 }, { key: 'g', rx: 17 }), rect(x + 140, y + 10, 10, 40, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.8 }, { key: 'st', rx: 2 }), rect(x + 14, y + 52, 118 * c01(b.load / 10), 4, { fill: HEAT }, { key: 'ld', rx: 2 }), zt(x + 168, y + 80, b.load ? `${D.fmt(b.load, 1)} t/h` : '', { key: 'lv', fs: 11, c: P.mute, a: 'end' })]));
  E.push(...zPipe('sh', [[X0 + 80, 160], [X0 + 3 * 190 + 40, 160], [X0 + 3 * 190 + 40, 92], [700, 92]], { w: 3, col: HEAT, live: U_.steam.demand > 0 }));
  [['Heated tanks', 'BS150, 600N, additives'], ['Kettles', 'simple batch, grease plant'], ['ISO heating', `${S.iso.heatUsed} of 30 points`]].forEach(([n, s2], i) => { const x = 712 + i * 160; E.push(rect(x, 60, 150, 64, { fill: P.bld }, { key: 'sc' + i, rx: 6 }), zt(x + 10, 84, n, { key: 'scn' + i, fs: 12, fw: 500 }), zt(x + 10, 100, clip(s2, 132, 11), { key: 'scs' + i, fs: 11, c: P.mute })); });
  // power
  const gd = !!S.gridDown;
  E.push(...zSect(X0, 190, 'Power', `${D.fmt(U_.power.mw, 1)} MW · ${gd ? 'on gensets' : 'PLN grid'}`));
  box('GRID', X0, 204, 230, 112, (x, y, tn) => [h('path', { key: 't', d: `M${x + 30} ${y + 10}L${x + 50} ${y + 60}M${x + 70} ${y + 10}L${x + 50} ${y + 60}M${x + 36} ${y + 26}H${x + 64}M${x + 40} ${y + 40}H${x + 60}`, stroke: tn === 'warn' ? P.warn : P.shellBd, strokeWidth: 1.4 }), h('circle', { key: 'x1', cx: x + 120, cy: y + 36, r: 14, fill: 'none', stroke: P.shellBd, strokeWidth: 1.2 }), h('circle', { key: 'x2', cx: x + 138, cy: y + 36, r: 14, fill: 'none', stroke: P.shellBd, strokeWidth: 1.2 }), zt(x + 220, y + 80, '150/20 kV', { key: 'kv', fs: 11, c: P.mute, a: 'end' })]);
  E.push(...zPipe('bus', [[X0 + 230, 260], [1184, 260]], { w: 4, col: gd ? P.warn : P.run, cap: 'butt' }), zt(1184, 252, '20 kV site ring', { key: 'busl', fs: 11, c: P.mute, a: 'end' }));
  for (let i = 1; i <= 4; i++) box('GEN-' + i, X0 + 250 + (i - 1) * 150, 280, 138, 96, (x, y, tn) => [rect(x + 10, y + 10, 70, 28, { fill: P.shellA, stroke: on(tn) ? P.run : P.shellBd, strokeWidth: 1.1 }, { key: 'g', rx: 4 }), h('circle', { key: 'a', cx: x + 100, cy: y + 24, r: 13, fill: 'none', stroke: on(tn) ? P.run : P.shellBd, strokeWidth: 1.2 }), zt(x + 100, y + 28, 'G', { key: 'gt', fs: 11, fw: 600, c: on(tn) ? P.run : P.mute, a: 'middle' }), h('line', { key: 'br', x1: x + 69, x2: x + 69, y1: y - 20, y2: y, stroke: on(tn) ? P.run : P.shellBd, strokeWidth: 1.6, strokeDasharray: on(tn) ? undefined : '3 3' })]);
  E.push(zt(X0 + 870, 300, `Load ${D.fmt(U_.power.mw, 1)} MW`, { key: 'ld', fs: 22, fw: 300, ls: '-0.02em' }), zt(X0 + 870, 318, gd ? 'Grid outage · gensets carry the site' : 'Gensets on standby, auto-start on grid loss', { key: 'lds', fs: 11.5, c: gd ? P.warn : P.mute }));
  // air and nitrogen
  E.push(...zSect(X0, 406, 'Compressed air and nitrogen', `${D.fmt(U_.air.bar, 1)} bar · ${D.fmt(U_.n2.nm3h)} Nm³/h N₂`));
  ['AIR-1', 'AIR-2', 'AIR-3'].forEach((id, i) => box(id, X0 + i * 150, 420, 138, 96, (x, y, tn) => [rect(x + 10, y + 10, 82, 30, { fill: P.shellA, stroke: on(tn) ? P.run : P.shellBd, strokeWidth: 1.1 }, { key: 'c', rx: 4 }), h('circle', { key: 'f', className: on(tn) && !LITE() ? 'shd-spin' : undefined, cx: x + 112, cy: y + 25, r: 10, fill: 'none', stroke: on(tn) ? P.run : P.shellBd, strokeWidth: 1.2, strokeDasharray: '4 3' })]));
  box('N2', X0 + 460, 420, 160, 96, (x, y, tn) => [rect(x + 14, y + 6, 26, 48, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1.1 }, { key: 'v', rx: 13 }), rect(x + 16, y + 6 + 46 * (1 - c01(U_.n2.ln2Days / 12)), 22, 46 * c01(U_.n2.ln2Days / 12), { fill: P.run, opacity: 0.35 }, { key: 'l', rx: 11 }), ...[0, 1, 2].map(k => h('path', { key: 'vp' + k, d: `M${x + 60 + k * 26} ${y + 10}v40`, stroke: P.shellBd, strokeWidth: 3, strokeDasharray: '2 2' }))]);
  // fire water and foam
  E.push(...zSect(660, 406, 'Fire water and foam', 'ring main 10.2 bar'));
  [['FWT', 660, 112], ['FW-J', 784, 100], ['FW-1', 896, 100], ['FW-2', 1008, 100], ['FOAM', 1120, 64]].forEach(([id, x, w]) => box(id, x, 420, w, 96, (bx, by, tn) => id === 'FWT' ? [rect(bx + 10, by + 10, 40, 40, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 't1', rx: 3 }), rect(bx + 11, by + 12, 38, 37, { fill: 'oklch(0.62 0.08 230)', opacity: 0.45 }, { key: 'w1' }), rect(bx + 58, by + 10, 40, 40, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 't2', rx: 3 }), rect(bx + 59, by + 12, 38, 37, { fill: 'oklch(0.62 0.08 230)', opacity: 0.45 }, { key: 'w2' })] : id === 'FOAM' ? [rect(bx + 14, by + 10, 36, 40, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 'f', rx: 4 })] : [zPump('p', bx + 30, by + 28, tn === 'run', P.run, 0, 12)]));
  E.push(...zPipe('fwr', [[660, 530], [1184, 530]], { w: 2.4, col: P.shellBd, dash: '8 5' }), zt(1184, 546, 'Fire water ring main to tank farms, jetties and warehouse', { key: 'fwl', fs: 11, c: P.mute, a: 'end' }));
  // wastewater
  E.push(...zSect(X0, 590, 'Wastewater', 'bund and road drainage to the oily water separator, then treatment'));
  const ows = byId('OWS');
  [['Bund drains', 'tank farms'], ['Road drains', 'gate, bays'], ['ISO wash', `${S.iso.wash.filter(w => w.iso).length} of 4 bays washing`]].forEach(([n, s2], i) => { const y = 606 + i * 58; E.push(rect(X0, y, 190, 48, { fill: P.bld }, { key: 'ws' + i, rx: 6 }), zt(X0 + 10, y + 20, n, { key: 'wsn' + i, fs: 12, fw: 500 }), zt(X0 + 10, y + 36, s2, { key: 'wss' + i, fs: 11, c: P.mute }), ...zPipe('wp' + i, [[X0 + 190, y + 24], [X0 + 236, y + 24], [X0 + 236, 680], [X0 + 260, 680]], { w: 2, col: P.pipe, live: true })); });
  box('OWS', X0 + 260, 620, 220, 120, (x, y) => [rect(x + 12, y + 14, 196, 40, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1.1 }, { key: 'o', rx: 6 }), ...[0, 1, 2, 3].map(k => h('line', { key: 'pl' + k, x1: x + 50 + k * 34, x2: x + 50 + k * 34, y1: y + 18, y2: y + 50, stroke: P.shellBd, strokeWidth: 1 })), rect(x + 14, y + 16, 50, 5, { fill: 'oklch(0.55 0.08 70)', opacity: 0.7 }, { key: 'oil', rx: 2 }), zt(x + 208, y + 92, ows.rows[0][1], { key: 'in', fs: 11, c: P.mute, a: 'end' })]);
  E.push(...zPipe('ow2', [[X0 + 480, 680], [X0 + 540, 680]], { w: 2, col: P.pipe, live: true }), ...zPipe('ow3', [[X0 + 340, 620], [X0 + 340, 596], [X0 + 700, 596]], { w: 1.6, col: 'oklch(0.55 0.08 70)', dash: '4 3' }), zt(X0 + 708, 600, 'recovered oil → slop tanks SL-1, SL-2', { key: 'rol', fs: 11, c: P.mute }));
  box('WWTP', X0 + 540, 620, 200, 120, (x, y) => [h('circle', { key: 'c1', cx: x + 46, cy: y + 38, r: 26, fill: P.shellA, stroke: P.shellBd, strokeWidth: 1.1 }), h('circle', { key: 'c2', cx: x + 110, cy: y + 38, r: 26, fill: P.shellA, stroke: P.shellBd, strokeWidth: 1.1 }), h('path', { key: 'a', className: LITE() ? undefined : 'shd-spin', d: `M${x + 36} ${y + 38}H${x + 56}M${x + 46} ${y + 28}V${y + 48}`, stroke: P.run, strokeWidth: 1.4 })]);
  E.push(...zPipe('ow4', [[X0 + 740, 680], [1184, 680]], { w: 2, col: P.pipe, live: true }), zt(1184, 672, 'Permitted outfall', { key: 'ofl', fs: 11, c: P.mute, a: 'end' }));
  E.push(zt(X0 + 780, 730, S.weather.state === 'Clear' ? `${S.weather.tempC} °C · clear` : `${S.weather.text} · drainage up`, { key: 'wx', fs: 11.5, c: S.weather.state === 'Thunderstorm' ? P.warn : P.mute }));
  return E;
}

// ── gate: the queue on the road, in and out lanes, weighbridges, the truck park ──
function dGate() {
  const E = [], G_ = S.gate, X0 = 16, tr = S.trucks.filter(x => x.state !== 'Gone');
  const truck = (x, k, cx, cy, rot) => { const col = x.code ? famColor(x.code) : P.mute, tn = truckTone(x), K2 = [rect(-14, -6, 22, 12, { fill: x.cls === 'BLK' || x.cls === 'UNL' ? col : P.shellA, opacity: x.cls === 'BLK' || x.cls === 'UNL' ? 0.75 : 1, stroke: tn === 'warn' ? P.warn : P.shellBd, strokeWidth: 0.9 }, { key: 'tl', rx: 2 }), rect(9, -5, 7, 10, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.8 }, { key: 'cb', rx: 2 })]; return hit('truck', x.id, [cx - 16, cy - 8, 32, 16], [h('g', { key: 'g', transform: `translate(${cx} ${cy}) rotate(${rot || 0})` }, ...K2)], { key: k + x.id, pad: 1, rx: 3, title: `${x.plate} · ${truckType(x)} · ${x.state}${x.state === 'Queue' ? ' · waiting ' + D.dur(D.NOW - x.arr) : ''}` }); };
  // the public road and the queue
  E.push(rect(0, 40, 1200, 56, { fill: P.road }, { key: 'road' }), h('line', { key: 'rl', x1: 0, x2: 1200, y1: 68, y2: 68, stroke: P.roadLine, strokeWidth: 1, strokeDasharray: '12 10' }), zt(X0, 30, 'Jalan raya Kendal · trucks queue on the approach lane', { key: 'rn', fs: 11.5, c: P.mute }));
  const q = tr.filter(x => x.state === 'Queue').sort((a, b) => a.arr - b.arr);
  q.slice(0, 30).forEach((x, i) => E.push(truck(x, 'q', 560 - i * 36, 82, 0)));
  E.push(zt(1184, 30, `${G_.queue} waiting${q.length ? ' · longest ' + D.dur(D.NOW - q[0].arr) : ''}`, { key: 'qn', fs: 11.5, c: G_.queue >= 20 ? P.warn : P.txt2, a: 'end' }));
  // gate house, lanes and weighbridges
  E.push(...zPipe('ent', [[600, 96], [600, 140]], { w: 30, col: P.road, cap: 'butt' }));
  E.push(rect(560, 140, 260, 60, { fill: P.bld, stroke: P.bldBd, strokeWidth: 1 }, { key: 'gh', rx: 6 }), zt(574, 164, 'Gate house', { key: 'ghn', fs: 12.5, fw: 500 }), zt(574, 182, `${G_.onSite} trucks on site · park ${G_.park.occ} of ${G_.park.cap}`, { key: 'ghs', fs: 11, c: P.mute }));
  const lane = (l, x, y, dir) => { const e = { tone: l.state === 'Open' ? 'run' : 'warn' }, K2 = [rect(x, y, 70, 90, { fill: P.road }, { key: 'r', rx: 3 }), rect(x, y + (dir === 'in' ? 0 : 86), 70, 4, { fill: e.tone === 'run' ? P.run : P.warn, opacity: 0.8 }, { key: 'bar', rx: 1 }), zt(x + 35, y + 66, l.id, { key: 'i', fs: 11.5, fw: 500, a: 'middle' }), zt(x + 35, y + 80, l.state.toLowerCase(), { key: 's', fs: 11, c: e.tone === 'run' ? P.mute : P.warn, a: 'middle' })]; E.push(zEq(l.id, [x, y, 70, 90], K2, `${l.id} · ${dir === 'in' ? 'gate-in' : 'gate-out'} lane · ${l.state}`)); };
  E.push(...zSect(X0, 240, 'In', 'gate-in lanes, then the inbound weighbridges'), ...zSect(620, 240, 'Out', 'outbound weighbridges, then the gate-out lanes'));
  G_.inLanes.forEach((l, i) => lane(l, X0 + i * 92, 254, 'in'));
  G_.outLanes.forEach((l, i) => lane(l, 620 + i * 92, 254, 'out'));
  G_.weighbridges.forEach((w, i) => {
    const inb = w.dir === 'in', x = inb ? X0 + (i % 4) * 138 : 620 + (i % 4) * 138, y = 372, K2 = [rect(x, y, 124, 60, { fill: P.bld, stroke: w.fault ? P.crit : 'none', strokeWidth: 1.2 }, { key: 'b', rx: 6 }), rect(x + 10, y + 10, 104, 16, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 'pl', rx: 2 }), zt(x + 10, y + 46, w.id, { key: 'i', fs: 12, fw: 500 }), zt(x + 114, y + 46, w.fault ? 'Fault' : inb ? 'tare in' : 'gross out', { key: 's', fs: 11, c: w.fault ? P.crit : P.mute, a: 'end' })];
    E.push(zEq(w.id, [x, y, 124, 60], K2, `${w.id} · ${inb ? 'inbound' : 'outbound'} weighbridge · ${w.fault ? 'Fault' : w.state}`));
  });
  // trucks moving through the gate
  const gin = tr.filter(x => x.state === 'Gate-in'), gout = tr.filter(x => x.state === 'Weigh-out' || x.state === 'Gate-out');
  gin.slice(0, 6).forEach((x, i) => E.push(truck(x, 'gi', X0 + 35 + i * 92, 280, 90)));
  gout.slice(0, 6).forEach((x, i) => E.push(truck(x, 'go', 620 + 35 + i * 92, 280, -90)));
  // truck park: 220 stalls, the parked trucks in their stalls
  E.push(...zSect(X0, 470, 'Truck park', `${G_.park.occ} of ${G_.park.cap} stalls · waiting to be called to a bay`));
  const park = tr.filter(x => x.state === 'Park').sort((a, b) => a.arr - b.arr), cols = 44, sw = (1200 - 2 * X0) / cols;
  for (let i = 0; i < G_.park.cap; i++) {
    const r = Math.floor(i / cols), c = i % cols, x = X0 + c * sw, y = 484 + r * 58, t = park[i];
    E.push(rect(x + 2, y, sw - 4, 50, { fill: 'none', stroke: P.bldBd, strokeWidth: 0.7 }, { key: 'st' + i, rx: 2 }));
    if (t) E.push(hit('truck', t.id, [x + 4, y + 3, sw - 8, 44], [rect(x + 5, y + 4, sw - 10, 30, { fill: t.code ? famColor(t.code) : P.mute, opacity: 0.6 }, { key: 'b', rx: 2 }), rect(x + 5, y + 36, sw - 10, 10, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.8 }, { key: 'c', rx: 2 })], { key: 'pk' + t.id, pad: 0, rx: 2, title: `${t.plate} · ${truckType(t)} · parked ${D.dur(D.NOW - (t.gin || t.arr))}` }));
  }
  const K = S.kpi;
  E.push(zt(X0, 790, `Turnaround packaged ${K.ta.PKG ? HRS(K.ta.PKG.avg) : '—'} · bulk ${K.ta.BLK ? HRS(K.ta.BLK.avg) : '—'} · trucks today ${S.today.trucksIn}`, { key: 'ta', fs: 11.5, c: P.txt2 }));
  return E;
}

// ── bulk bays: tanker loading and discharge with their flows, materials receiving ──
function dBulk() {
  const E = [], X0 = 16;
  const tankOf = (b, x) => x ? Object.values(S._all).find(t => t.duty && (t.duty === x.id || t.duty === x.plate || t.duty === b.id)) : null;
  const row = (cls, title, sub, y0, h0, flowLabel) => {
    const bays = S.bays.filter(b => b.cls === cls), n = bays.length, pitch = (1200 - 2 * X0) / n;
    E.push(...zSect(X0, y0 - 10, title, `${bays.filter(b => b.state !== 'Free').length} of ${n} busy · ${sub}`));
    const hy = y0 + 8, live = [];
    bays.forEach((b, i) => {
      const x = X0 + i * pitch, busy = b.state !== 'Free', tr = busy && b.truck ? S.trucks.find(t => t.id === b.truck) : null, col = tr && tr.code ? famColor(tr.code) : P.mute, tk = cls === 'MAT' ? null : tankOf(b, tr);
      const flowing = !!tk && (tk.pIn > 0.01 || tk.pOut > 0.01), K2 = [], cx = x + pitch / 2, by = y0 + 30, bw = Math.min(56, pitch - 12), bh = h0 - 40;
      K2.push(rect(cx - bw / 2 - 4, by - 4, bw + 8, bh + 8, { fill: P.road }, { key: 'lane', rx: 4 }));
      if (cls !== 'MAT') { K2.push(...zPipe('dr', [[cx, hy], [cx, by + 8]], { col: flowing ? col : P.pipe, w: 2, live: flowing }), zValve('v', cx, hy + 12, flowing, col, true, 4)); if (flowing) live.push(col); }
      if (tr) {
        if (cls === 'MAT') { K2.push(rect(cx - bw / 2, by + 8, bw, bh - 30, { fill: P.shellA, stroke: P.shellBd, strokeWidth: 1 }, { key: 'fb', rx: 2 })); const n2 = 6, f = c01(b.pct); for (let k = 0; k < n2; k++) K2.push(rect(cx - bw / 2 + 4, by + 12 + k * ((bh - 38) / n2), bw - 8, (bh - 38) / n2 - 3, { fill: (k + 0.5) / n2 > f ? P.box : 'none', stroke: P.bldBd, strokeWidth: 0.6 }, { key: 'pl' + k, rx: 1 })); }
        else { const comp = 4, f = c01(cls === 'BLK' ? b.pct : 1 - b.pct); K2.push(rect(cx - bw / 2, by + 8, bw, bh - 30, { fill: P.shellA, stroke: b.fault ? P.crit : P.shellBd, strokeWidth: 1 }, { key: 'tk', rx: bw / 2 > 14 ? 10 : 4 })); for (let k = 0; k < comp; k++) { const cy2 = by + 10 + k * ((bh - 34) / comp), ch2 = (bh - 34) / comp - 2, ff = c01(f * comp - (comp - 1 - k)); K2.push(rect(cx - bw / 2 + 3, cy2 + ch2 * (1 - ff), bw - 6, ch2 * ff, { fill: col, opacity: 0.7 }, { key: 'c' + k, rx: 2 })); } }
        K2.push(rect(cx - bw / 2 + 2, by + bh - 20, bw - 4, 16, { fill: P.shellB, stroke: P.shellBd, strokeWidth: 0.9 }, { key: 'cab', rx: 3 }));
      } else K2.push(rect(cx - bw / 2, by + 8, bw, bh - 12, { fill: 'none', stroke: P.track, strokeDasharray: '3 3' }, { key: 'em', rx: 3 }));
      K2.push(zt(cx, y0 + h0 + 6, b.id.replace(/^[A-Z]+-/, ''), { key: 'n', fs: 11, c: busy ? P.txt2 : P.faint, a: 'middle' }));
      if (tr && pitch > 70) K2.push(zt(cx, y0 + h0 + 20, clip(cls === 'MAT' ? `${Math.round(b.pct * 100)} %` : `${shortOf(tr.code)}`, pitch - 6, 11), { key: 'p', fs: 11, c: P.mute, a: 'middle' }), zt(cx, y0 + h0 + 34, cls === 'MAT' ? '' : clip(`${Math.round(b.pct * 100)} %${tk ? (cls === 'BLK' ? ' ← ' : ' → ') + tk.id : ''}`, pitch - 6, 11), { key: 'pc', fs: 11, c: flowing ? P.txt2 : P.mute, a: 'middle' }));
      E.push(hit('bay', b.id, [x + 2, y0 + 20, pitch - 4, h0 + 18], K2, { key: 'bb' + b.id, pad: 0, rx: 4, title: `${b.id} · ${b.fault ? 'Blocked' : b.state}${tr ? ' · ' + tr.plate + ' · ' + cargoOf(tr) : ''}${tk ? ' · tank ' + tk.id : ''}` }));
    });
    if (cls !== 'MAT') { E.unshift(...zPipe('h' + cls, [[X0, hy], [1184, hy]], { w: 3, col: live[0] || P.pipe, live: live.length > 0 })); E.push(zt(1184, hy - 6, flowLabel, { key: 'fl' + cls, fs: 11, c: P.mute, a: 'end' })); }
  };
  row('BLK', 'Bulk tanker loading', 'finished product and base-oil re-export', 40, 170, 'Loading header ← finished-product and base-oil tanks');
  row('UNL', 'Tanker & ISO discharge', 'road tankers and ISO tanks into the tank farms', 300, 170, 'Discharge header → base-oil and additive tanks');
  row('MAT', 'Materials receiving', 'packaging, additives in drums and IBCs, bagged thickeners', 560, 170, '');
  return E;
}

// ── container stuffing: boxes in work with their pallets, forklifts, staged boxes by destination ──
function dStuff() {
  const E = [], X0 = 16, bays = S.bays.filter(b => b.cls === 'STF'), eq = eqAll().filter(x => x.group === 'stuff');
  E.push(...zSect(X0, 22, 'Stuffing bays', `${bays.filter(b => b.box).length} of ${bays.length} in work · ${S.kpi.stuffing.boxes} boxes today`));
  E.push(rect(X0, 248, 1168, 40, { fill: P.road }, { key: 'stg', rx: 4 }), zt(X0 + 10, 273, 'Staging lane · pallets from the warehouse', { key: 'stgl', fs: 11.5, c: P.mute }));
  const pitch = 1168 / 14, fl = {};
  eq.forEach((f, i) => { const b = bays.find(x => x.box && f.rows[1] && f.rows[1][1] === x.id); if (b) fl[b.id] = f; });
  bays.forEach((b, i) => {
    const r = Math.floor(i / 14), c = i % 14, x = X0 + c * pitch, top = r === 0, y = top ? 40 : 300, K2 = [], bx = b.box, big = bx && /40/.test(bx.size), cw = pitch - 18, cl = big ? 148 : 84, cx = x + 9, cy = top ? 240 - cl : 302;
    K2.push(rect(x + 4, y, pitch - 8, 200, { fill: P.bld }, { key: 'bg', rx: 6 }));
    if (bx) {
      const f = c01(b.pct), slots = big ? 10 : 6, sh = (cl - 10) / slots;
      K2.push(rect(cx, cy, cw, cl, { fill: P.shellA, stroke: P.box, strokeWidth: 1.4 }, { key: 'box', rx: 2 }));
      for (let k = 0; k < slots; k++) { const on = top ? (slots - 1 - k) / slots < f : k / slots < f; K2.push(rect(cx + 4, cy + 5 + k * sh, cw - 8, sh - 3, { fill: on ? P.mute : 'none', opacity: on ? 0.6 : 1, stroke: P.bldBd, strokeWidth: 0.5 }, { key: 'sl' + k, rx: 1 })); }
      K2.push(zt(x + pitch / 2, top ? y + 32 : y + 192, clip(`${({ JKT: 'Jakarta', SUB: 'Surabaya', FDR: 'Feeder' })[bx.dest] || bx.dest} · ${Math.round(f * 100)} %`, pitch - 10, 11), { key: 'ds', fs: 11, c: P.mute, a: 'middle' }));
    } else K2.push(rect(cx, cy, cw, 84, { fill: 'none', stroke: P.track, strokeDasharray: '3 3' }, { key: 'em', rx: 2 }));
    K2.push(zt(x + pitch / 2, top ? y + 17 : y + 177, `${b.id.replace('CS-', '')}${bx ? ' · ' + bx.size : ''}`, { key: 'n', fs: 11.5, fw: bx ? 500 : 400, c: bx ? P.txt : P.faint, a: 'middle' }));
    E.push(hit('bay', b.id, [x + 4, y, pitch - 8, 200], K2, { key: 'sb' + b.id, pad: 0, rx: 6, title: `${b.id} · ${bx ? bx.size + ' for ' + bx.dest + ' · ' + Math.round(b.pct * 100) + ' %' : 'free'}` }));
    // the forklift serving this box shuttles between the staging lane and the container door
    const f = fl[b.id];
    if (f) { const ph = ((D.NOW * 0.9 + i * 7) % 10) / 10, dy = (top ? -1 : 1) * (8 + ph * 26), fx = x + pitch / 2, fy = 268; E.push(zEq(f.id, [fx - 10, fy - 10, 20, 20], [h('g', { key: 'g', className: 'shd-move', style: { transform: `translate(${fx}px, ${(fy + dy).toFixed(1)}px)` } }, rect(-7, -6, 14, 12, { fill: P.rail, opacity: 0.9 }, { key: 'b', rx: 2 }), rect(-5, top ? -11 : 6, 10, 5, { fill: P.box }, { key: 'p', rx: 1 }))], `${f.id} · ${f.state}`)); }
  });
  // forklift fleet and staged boxes
  E.push(...zSect(X0, 540, 'Forklifts', `${eq.filter(x => x.state === 'Loading').length} of ${eq.length} loading`));
  eq.forEach((f, i) => { const x = X0 + i * 116, on = f.state === 'Loading', K2 = [rect(x, 552, 106, 54, { fill: P.bld }, { key: 'b', rx: 6 }), rect(x + 10, 564, 18, 14, { fill: on ? P.rail : P.shellA, stroke: P.shellBd, strokeWidth: 0.8 }, { key: 'g', rx: 2 }), zt(x + 36, 574, f.id, { key: 'i', fs: 11.5, fw: 500 }), zt(x + 10, 596, clip(on ? f.rows[0][1].replace('Loading ', '') : 'on charge', 90, 11), { key: 's', fs: 11, c: on ? P.txt2 : P.mute })]; E.push(zEq(f.id, [x, 552, 106, 54], K2, `${f.id} · ${f.state}`)); });
  E.push(...zSect(X0, 640, 'Staged for dispatch', 'stuffed and sealed, waiting for the train or the feeder'));
  const staged = S.boxes.filter(x => x.state === 'Staged');
  [['JKT', 'Jakarta liner'], ['SUB', 'Surabaya liner'], ['FDR', 'Container feeder']].forEach(([d, n], i) => {
    const list = staged.filter(x => x.dest === d), x0 = X0 + i * 392;
    E.push(zt(x0, 670, `${n} · ${list.length}`, { key: 'sd' + d, fs: 12, fw: 500, c: P.txt2 }));
    list.slice(0, 40).forEach((bx, k) => { const x = x0 + (k % 10) * 38, y = 682 + Math.floor(k / 10) * 26; E.push(hit('box', bx.id, [x, y, 34, 20], [rect(x, y, /40/.test(bx.size) ? 34 : 22, 20, { fill: P.box, stroke: P.bldBd, strokeWidth: 0.6 }, { key: 'b', rx: 2 })], { key: 'bx' + bx.id, pad: 0, rx: 2, title: `${bx.id} · ${bx.size} · ${bx.pallets} pallets · cut-off ${hh(bx.cutoff)}` })); });
  });
  return E;
}

// ── phone: the drilled zone as a vertical list of compact cards with the same live figures; each opens its drawer ──
function eqTile(e) { return tile({ key: 'eq' + e.id, id: e.id, state: e.state, tone: e.tone === 'ok' ? 'ok' : e.tone, line1: e.label, line2: (() => { const r = e.rows.filter(Boolean); return ((r.find((x, i) => i > 0 && x[1] !== '—') || r[0] || [])[1]) || ''; })(), on: isSel('eq', e.id), onClick: () => A.sel('eq', e.id) }); }
function bayTile(b) {
  const tr = b.truck ? S.trucks.find(t => t.id === b.truck) : null, tn = b.fault ? 'crit' : b.state === 'Free' ? 'idle' : 'run';
  return tile({ key: 'bt' + b.id, id: b.id, state: b.fault ? 'Blocked' : b.state, tone: tn, sw: tr && tr.code ? sw(famColor(tr.code)) : null, line1: b.box ? `${b.box.size} for ${({ JKT: 'Jakarta', SUB: 'Surabaya', FDR: 'feeder' })[b.box.dest] || b.box.dest}` : tr ? cargoOf(tr) : 'Free', line2: tr ? tr.plate : b.box ? `${b.box.pallets} pallets · ready ${hh(b.box.until)}` : HUB.info.BAY_CLASSES[b.cls], frac: b.state !== 'Free' ? c01(b.pct) : null, on: isSel('bay', b.id), onClick: () => A.sel('bay', b.id) });
}
function drillList(g) {
  const sec = (title, sub, kids, key) => section(title, sub ? note(sub) : null, kids, { key: 'dl-' + (key || title) });
  const tiles = (arr, min = 160) => grid(Math.max(min, 280), arr, 8); // one card a row at phone width
  const byBund = (zones) => { const all = Object.values(S._all).filter(t => zones.includes(t.zone)), bunds = [...new Set(all.map(t => t.bund))]; return bunds.map(b => { const ts = all.filter(t => t.bund === b).sort((x, y) => x.id < y.id ? -1 : 1); return sec(BUND_LABEL[b] ? 'Bund ' + BUND_LABEL[b] : b === 'ADD' ? 'Additive tanks · heated, nitrogen-blanketed' : b.replace('FPT-', 'Bund '), `${ts.length} tanks`, [tiles(ts.map(tankTile))], b); }); };
  const eq = eqAll();
  switch (g) {
    case 'blend': return [['North hall', '2 in-line · 4 automated batch'], ['South hall', '1 in-line · 6 automated batch'], ['Kettle hall', '10 simple batch kettles']].map(([hl, s2]) => sec(hl, s2, [tiles(S.blenders.filter(b => b.hall === hl).map(blenderTile))]));
    case 'fill': return ['P', 'D', 'G'].map(hl => { const ls = S.lines.filter(l => l.hall === hl); return sec(HUB.info.HALLS[hl], `${ls.filter(l => l.state === 'Running').length} of ${ls.length} running`, [tiles(ls.map(lineTile))]); });
    case 'bot': return byBund(['BOT', 'AUX']);
    case 'add': return byBund(['ADD']);
    case 'fpt': return byBund(['FPT']);
    case 'wh': return [sec('Stacker cranes', `high-bay store ${PCT(S.kpi.wh.hbw)}`, [tiles(S.warehouse.cranes.map(c => tile({ key: 'sc' + c.id, id: c.id, state: c.fault ? 'Fault' : 'In service', tone: c.fault ? 'crit' : 'run', line1: 'Stacker crane', on: isSel('sc', c.id), onClick: () => A.sel('sc', c.id) })))]),
      sec('Dispatch docks', `${S.kpi.docks.PKG || 0} of 64 in use`, [tiles(S.bays.filter(b => b.cls === 'PKG' && b.state !== 'Free').map(bayTile)), div({ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0,1fr))', gap: 4 }, ...S.bays.filter(b => b.cls === 'PKG').map(bayCell))])];
    case 'marine': return [sec('Jetties', `${S.kpi.berths.busy} of 9 busy`, [tiles(S.jetties.map(j => { const v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null; return v ? vesselCard(v) : tile({ key: 'j' + j.id, id: j.id, state: j.closed ? 'Closed' : 'Free', tone: 'idle', line1: j.role, line2: `${j.loa} m LOA · ${j.draft} m draft`, on: isSel('jetty', j.id), onClick: () => A.sel('jetty', j.id) }); }), 200)])];
    case 'iso': return [sec('ISO station', `${S.kpi.iso.busy} of 18 working`, [tiles(S.isoCranes.map(isoCraneTile))]), sec('Wash bays', null, [tiles(S.iso.wash.map(w => tile({ key: 'w' + w.id, id: w.id, state: w.iso ? 'Washing' : 'Free', tone: w.iso ? 'run' : 'idle', line1: w.iso ? w.iso.id : 'Free', on: isSel('wash', w.id), onClick: () => A.sel('wash', w.id) })))]),
      sec('Rail', `${D.fmt(S.kpi.rail.movesToday)} moves today`, [tiles([...S.rail.tracks.map(tk => { const tr = tk.train ? S.trains.find(t => t.id === tk.train) : null; return tile({ key: 'tk' + tk.id, id: tk.id, state: tr ? tr.state : 'Free', tone: tr ? (tr.state === 'Working' ? 'run' : 'idle') : 'idle', line1: tr ? tr.name : tk.role, line2: tr && tr.moves ? `${Math.round(tr.done)} of ${tr.moves} moves` : '', frac: tr && tr.moves ? tr.done / tr.moves : null, on: tr ? isSel('train', tr.id) : isSel('track', tk.id), onClick: () => tr ? A.sel('train', tr.id) : A.sel('track', tk.id) }); }), ...S.rail.cranes.map(c => tile({ key: 'rm' + c.id, id: c.id, state: c.fault ? 'Fault' : c.state, tone: c.fault ? 'crit' : c.state === 'Working' ? 'run' : 'idle', line1: 'Rail-mounted gantry', on: isSel('rmg', c.id), onClick: () => A.sel('rmg', c.id) }))])]), sec('ISO yard', `${S.iso.occ} of 250`, [div({ overflowX: 'auto', minWidth: 0 }, div({ minWidth: 420 }, yardMap()))])];
    case 'grease': return [sec('Saponification', 'contactors and open kettles', [tiles(S.grease.units.filter(u => u.kind !== 'Finishing kettle').map(greaseTile))]), sec('Finishing kettles', null, [tiles(S.grease.units.filter(u => u.kind === 'Finishing kettle').map(greaseTile))]),
      sec('Mills and heaters', null, [tiles(S.grease.aux.map(x => tile({ key: 'ga' + x.id, id: x.id, state: x.fault ? 'Fault' : x.state, tone: x.fault ? 'crit' : x.state === 'Running' ? 'run' : 'idle', line1: x.kind, on: isSel('gaux', x.id), onClick: () => A.sel('gaux', x.id) })))]), sec('Hoppers', null, [tiles(S.grease.hoppers.map(hopperTile))]), sec('Raw materials', 'bag store', [tiles(eq.filter(e => e.group === 'grease').map(eqTile))]), sec('Fill-off · hall G', null, [tiles(S.lines.filter(l => l.hall === 'G').map(lineTile))])];
    case 'lab': { const L = S.lab, smp = st => S.samples.filter(x => st.includes(x.status)), sTile = x => tile({ key: 'sm' + x.id, id: x.id.replace('S-MLB-', ''), state: x.status, tone: smpTone(x), line1: `${x.type} · ${shortOf(x.code)}`, line2: x.status === 'Queued' ? `waiting ${D.dur(D.NOW - x.at)}` : x.status === 'In test' ? `due ${hh(x.due)}` : `reported ${hh(x.done)}`, on: isSel('sample', x.id), onClick: () => A.sel('sample', x.id) });
      return [sec('Instruments', `${L.inTest} of ${L.cap} test streams busy · TAT ${HRS(S.kpi.lab.tatAvg)}`, [tiles(L.instruments.map(x => tile({ key: 'in' + x.id, id: x.id, state: `${x.n - x.down} of ${x.n}`, tone: x.down ? 'warn' : 'ok', line1: x.label, on: isSel('instr', x.id), onClick: () => A.sel('instr', x.id) })))]), sec('Queued', `${L.queue} samples`, [tiles(smp(['Queued']).slice(0, 12).map(sTile))]), sec('In test', `${L.inTest} samples`, [tiles(smp(['In test']).slice(0, 12).map(sTile))]), sec('Reported', 'latest', [tiles(smp(['Passed', 'Failed']).sort((a, b) => b.done - a.done).slice(0, 8).map(sTile))])]; }
    case 'util': return [['steam', 'Steam'], ['power', 'Power'], ['air', 'Compressed air and nitrogen'], ['fire', 'Fire water and foam'], ['water', 'Wastewater']].map(([gr, t]) => sec(t, null, [tiles(eq.filter(e => e.group === gr).map(eqTile))], gr));
    case 'gate': { const tr = S.trucks.filter(x => x.state !== 'Gone'), tT = x => tile({ key: 't' + x.id, id: x.plate, sans: false, state: x.state, tone: truckTone(x), line1: `${truckType(x)} · ${cargoOf(x)}`, line2: `arrived ${hh(x.arr)} · ${D.dur(D.NOW - x.arr)}`, on: isSel('truck', x.id), onClick: () => A.sel('truck', x.id) });
      const q = tr.filter(x => x.state === 'Queue').sort((a, b) => a.arr - b.arr), pk = tr.filter(x => x.state === 'Park'), mv = tr.filter(x => /Gate-in|Weigh-out|Gate-out/.test(x.state));
      return [sec('Queue', `${S.gate.queue} trucks`, [q.length ? tiles(q.slice(0, 12).map(tT)) : empty('No truck is waiting at the gate.')]), mv.length ? sec('Passing the gate', null, [tiles(mv.slice(0, 8).map(tT))]) : null, sec('Truck park', `${S.gate.park.occ} of ${S.gate.park.cap}`, [pk.length ? tiles(pk.slice(0, 12).map(tT)) : empty('The park is empty.')]), sec('Lanes and weighbridges', `${S.gate.inLanes.filter(l => l.state === 'Open').length} of 6 in · ${S.gate.outLanes.filter(l => l.state === 'Open').length} of 6 out open`, [grid(150, eq.filter(e => e.group === 'gate').map(eqTile), 8)])].filter(Boolean); }
    case 'bulk': return [['BLK', 'Bulk tanker loading'], ['UNL', 'Tanker & ISO discharge'], ['MAT', 'Materials receiving']].map(([c, t]) => { const bs = S.bays.filter(b => b.cls === c); return sec(t, `${bs.filter(b => b.state !== 'Free').length} of ${bs.length} busy`, [tiles(bs.map(bayTile))], c); });
    case 'stuff': return [sec('Stuffing bays', `${S.kpi.stuffing.inWork} of 28 in work`, [tiles(S.bays.filter(b => b.cls === 'STF').map(bayTile))]), sec('Forklifts', null, [tiles(eq.filter(e => e.group === 'stuff').map(eqTile))])];
    default: return [];
  }
}

const DETAIL = { grease: dGrease, lab: dLab, util: dUtil, gate: dGate, bulk: dBulk, stuff: dStuff, blend: dBlendHalls, fill: dFillHalls, bot: () => dFarm('bot'), add: () => dFarm('add'), fpt: () => dFarm('fpt'), wh: dWarehouse, marine: dMarine, iso: dIsoRail };
// the drilled zone's headline figures for the bar above the plan
function drillFigures(g) {
  const K = S.kpi;
  switch (g) {
    case 'blend': return [['Busy', `${K.blend.inProcess} / 23`], ['Blended today', T0(K.blend.t)], ['Batches started', D.fmt(K.blend.batches)], ['Right first time', K.blend.rft == null ? '—' : PCT(K.blend.rft, 1)]];
    case 'fill': return [['Running', `${K.lines.running} / 34`], ['Packed today', T0(K.out.pkg)], ['Units today', D.fmt(S.today.units)]];
    case 'bot': return [['Base oil in stock', T0(K.base.reduce((a, b) => a + b.t, 0))], ['Lowest cover', DAYS(Math.min(...K.base.map(b => b.days)))], ['Tanks', String(S._tanks.BOT.length + S._tanks.AUX.length)]];
    case 'add': return [['Additives in stock', T0(K.add.reduce((a, b) => a + b.t, 0))], ['Lowest cover', DAYS(Math.min(...K.add.filter(a => a.days < 90).map(a => a.days)))], ['Heated tanks', '20']];
    case 'fpt': return [['Released stock', T0(K.fin.rel)], ['Cover', DAYS(K.fin.days)], ['In quality hold', T0(K.fin.qc)]];
    case 'wh': return [['High-bay store', PCT(K.wh.hbw)], ['Drum store', PCT(K.wh.drm)], ['Docks busy', `${K.docks.PKG || 0} / 64`], ['At the gate', String(S.gate.queue)]];
    case 'marine': return [['Berths busy', `${K.berths.busy} / 9`], ['At anchorage', String(K.berths.anchorage)], ['Received by sea today', T0(K.rec.sea)]];
    case 'iso': return [['ISO yard', `${S.iso.occ} / 250`], ['Positions working', `${K.iso.busy} / 18`], ['Trains working', String(S.trains.filter(t => t.state === 'Working').length)]];
    case 'grease': return [['Made today', T0(K.grease.t, 1)], ['Units busy', `${K.grease.inProcess} / 11`], ['In hoppers', T0(K.grease.hoppers, 1)]];
    case 'lab': return [['Queued', String(K.lab.queue)], ['In test', String(K.lab.inTest)], ['Turnaround', HRS(K.lab.tatAvg)], ['P90', HRS(K.lab.tatP90)]];
    case 'util': return [['Steam', `${D.fmt(S.utilities.steam.demand, 1)} t/h`], ['Power', `${D.fmt(S.utilities.power.mw, 1)} MW`], ['Nitrogen', `${D.fmt(S.utilities.n2.nm3h)} Nm³/h`]];
    case 'gate': return [['Queue', String(S.gate.queue)], ['On site', String(S.gate.onSite)], ['Park', `${S.gate.park.occ} / ${S.gate.park.cap}`], ['Turnaround', K.ta.PKG ? HRS(K.ta.PKG.avg) : '—']];
    case 'bulk': return [['Loading', `${K.docks.BLK || 0} / 12`], ['Discharge', `${K.docks.UNL || 0} / 12`], ['Receiving', `${K.docks.MAT || 0} / 24`]];
    case 'stuff': return [['In work', `${K.stuffing.inWork} / 28`], ['Stuffed today', String(K.stuffing.boxes)], ['Staged', String(S.boxes.filter(x => x.state === 'Staged').length)]];
    default: return [];
  }
}
// open the 3D view of a zone (lazy module); live data keeps driving it while it is open
let H3D = null;
function open3D(kind, focus) {
  const go = m => m.openHub3D({ D, kind, focus, theme: ctx.theme === 'light' ? 'light' : 'dark', reduced: reducedMotion(), onPick: (k2, id) => A.sel && A.sel(k2, id) });
  if (H3D) return go(H3D);
  import('./hub3d.js?v=42').then(m => { H3D = m; go(m); }).catch(e => { console.error(e); if (ctx.toast) ctx.toast('The 3D view could not open in this browser.'); });
}
export { open3D };

// ── header and tabs ──
function header() {
  const K = S.kpi, W = S.weather, mob = ctx.mobile, t = D.term('MLB'), compact = !!(ST.drill && DRILL_GROUPS[ST.drill] && ST.tab === 'plan'); // drilled into a zone: the headline figures give way to the detail
  const outPct = K.out.pct, outT = outPct == null ? null : outPct < .92 ? 'warn' : null;
  const kp = [
    figure('Output today', T0(K.out.today), outPct != null ? `${PCT(outPct)} of plan to now` : `plan ${D.fmt(HUB.info.PLAN)} t/d`, outT, () => A.tab('fill')),
    figure('Dispatched', T0(K.disp.road + K.disp.rail + K.disp.sea), `road ${D.fmt(K.disp.road)} · rail ${D.fmt(K.disp.rail)} · sea ${D.fmt(K.disp.sea)}`, null, () => A.tab('wh')),
    figure('Blended today', T0(K.blend.t), `${K.blend.batches} batches · ${K.blend.inProcess} in process`, K.blend.waiting ? 'warn' : null, () => A.tab('blend')),
    figure('Filling lines running', `${K.lines.running}${NB}/${NB}34`, `OEE P ${PCT(K.lines.hall.P)} · D ${PCT(K.lines.hall.D)}`, null, () => A.tab('fill')),
    figure('High-bay store', PCT(K.wh.hbw), `drum store ${PCT(K.wh.drm)}`, Math.max(K.wh.hbw, K.wh.drm) >= .88 ? 'warn' : null, () => A.tab('wh')),
    figure('ISO yard', `${S.iso.occ}${NB}/${NB}250`, `${K.iso.fills} fills · ${K.iso.disch} discharges`, K.iso.occ >= .9 ? 'warn' : null, () => A.tab('iso')),
    figure('Berths busy', `${K.berths.busy}${NB}/${NB}9`, `${K.berths.anchorage} at anchorage · ${K.berths.expected72} due in 72 h`, K.berths.anchorage > 2 ? 'warn' : null, () => A.tab('marine')),
    figure('Lab samples', String(K.lab.queue + K.lab.inTest), `TAT ${HRS(K.lab.tatAvg)} · RFT ${PCT(K.blend.rft)}`, null, () => A.tab('lab')),
  ];
  const ok = t.status === 'Operating';
  return h('div', { key: 'hdr', style: { flex: 'none', padding: mob ? '14px 14px 12px' : compact ? '14px 22px 10px' : '18px 22px 16px', display: 'flex', flexDirection: 'column', gap: mob ? 12 : 16, minWidth: 0 } },
    div({ display: 'flex', alignItems: 'flex-end', gap: '6px 18px', flexWrap: 'wrap', minWidth: 0 },
      div({ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: '1 1 380px' },
        h('h1', { style: { margin: 0, fontSize: mob ? 22 : compact ? 22 : 30, fontWeight: 500, letterSpacing: '-.02em', lineHeight: 1.12, minWidth: 0, overflowWrap: 'anywhere' } }, t.name),
        div({ fontSize: 12.5, color: 'var(--ink3)', display: 'flex', alignItems: 'center', gap: '4px 14px', flexWrap: 'wrap', minWidth: 0 },
          span({ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink2)' }, dot(ok ? 'ok' : 'warn', 7), ok ? 'Operating' : t.status),
          span({}, `${t.area} · ${t.kind}`), span({ fontFamily: 'var(--fnum)' }, `Local ${D.tm(D.NOW, tz, { date: true })}`))),
      div({ display: 'flex', gap: '4px 14px', alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, color: 'var(--ink3)' },
        span({ title: `${W.season} · wind ${W.wind} km/h`, color: W.state === 'Thunderstorm' ? 'var(--warnInk)' : 'var(--ink3)' }, `${W.text} · ${W.tempC} °C`),
        S.gridDown ? span({ color: 'var(--warnInk)' }, 'On gensets') : null)),
    compact ? null : h('div', { style: { display: 'grid', gridTemplateColumns: mob ? 'repeat(2, minmax(0,1fr))' : 'repeat(auto-fit, minmax(150px, 1fr))', gap: mob ? '14px 12px' : '8px 20px', minWidth: 0 } }, ...kp));
}
function tabBar(cur) {
  return h('div', { key: 'tabs', role: 'tablist', 'aria-label': 'Superhub views', className: 'sh-tabs', style: { flex: 'none', display: 'flex', gap: 0, overflowX: 'auto', borderBottom: '1px solid var(--line2)', padding: ctx.mobile ? '0 8px' : '0 12px', scrollbarWidth: 'thin' } },
    ...TABS.map(([id, label]) => h('button', { key: id, role: 'tab', 'aria-selected': cur === id ? 'true' : 'false', onClick: () => A.tab(id), className: 'sh-tab', style: { flex: 'none', height: 42, padding: '0 12px', border: 0, borderBottom: `2px solid ${cur === id ? 'var(--ink)' : 'transparent'}`, background: 'transparent', color: cur === id ? 'var(--ink)' : 'var(--ink3)', fontWeight: 500, fontSize: 13.5, whiteSpace: 'nowrap', cursor: 'pointer' } }, label)), h('style', { key: 'css' }, CSS));
}

// ── site plan tab ──
const ZONES = { marine: 'Marine · 9 jetties', bot: 'Base-oil tank farm', add: 'Additive store', lab: 'QC laboratory', util: 'Utilities', blend: 'Blend halls', grease: 'Grease plant', fpt: 'Finished-product tanks', fill: 'Filling halls', wh: 'Warehouse', docks: 'Dispatch docks', bulk: 'Bulk & receiving bays', iso: 'ISO station & yard', stuff: 'Container stuffing', rail: 'Rail & container yard', gate: 'Gate & truck park' };
function zoneCards() { // phone: the zones as cards, each with its headline figure, instead of the scaled plan
  const K = S.kpi, z = (id, big, sub, t) => { const on = ST.zone === id, warn = t === 'warn' || t === 'crit';
    return h('button', { key: 'zc' + id, onClick: () => DRILL[id] && A.drill ? A.drill(DRILL[id]) : A.zone(id), 'aria-pressed': on ? 'true' : 'false', title: ZONES[id], className: 'sh-tile sh-card', style: { display: 'flex', flexDirection: 'column', gap: 2, padding: '11px 12px 12px', minWidth: 0, textAlign: 'left', font: 'inherit', color: 'var(--ink)', background: on ? 'var(--accSoft)' : 'var(--surf2)', border: 0, borderRadius: 'var(--r-c)', boxShadow: on ? 'inset 0 0 0 1px var(--acc)' : 'none', cursor: 'pointer' } },
      span({ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500, color: 'var(--ink2)', minWidth: 0 }, warn ? dot(t, 6) : null, span({ ...ell }, id === 'fpt' ? 'Finished products' : ZONES[id])),
      num(big, 22, warn ? TINK[t] : null), span({ fontSize: 11.5, color: 'var(--ink3)', ...ell }, sub)); };
  return grid(150, [
    z('marine', `${K.berths.busy}${NB}/${NB}9`, `berths busy · ${K.berths.anchorage} at anchorage`, K.berths.anchorage > 2 ? 'warn' : null),
    z('bot', DAYS(Math.min(...K.base.map(b => b.days))), `base-oil cover · ${S._tanks.BOT.filter(t => t.status === 'Receiving').length} receiving`),
    z('add', DAYS(Math.min(...K.add.filter(a => a.days < 90).map(a => a.days))), 'additive cover · 20 heated tanks'),
    z('blend', `${K.blend.inProcess}${NB}/${NB}23`, `blenders busy · ${T0(K.blend.t)} today`), z('grease', String(K.grease.inProcess), `kettles busy · ${T0(K.grease.t)} today`),
    z('lab', String(K.lab.queue + K.lab.inTest), `samples · TAT ${HRS(K.lab.tatAvg)}`), z('fpt', DAYS(K.fin.days), `released · ${T0(K.fin.qc)} in QC`),
    z('fill', `${K.lines.running}${NB}/${NB}34`, `lines running · ${D.fmt(S.today.units)} units`), z('wh', PCT(K.wh.hbw), `high-bay · drum store ${PCT(K.wh.drm)}`, Math.max(K.wh.hbw, K.wh.drm) >= .88 ? 'warn' : null),
    z('docks', `${K.docks.PKG || 0}${NB}/${NB}64`, `docks busy · ${S.gate.queue} at the gate`), z('bulk', `${(K.docks.BLK || 0) + (K.docks.UNL || 0) + (K.docks.MAT || 0)}${NB}/${NB}48`, 'bulk and receiving bays busy'),
    z('iso', `${S.iso.occ}${NB}/${NB}250`, `in the yard · ${K.iso.busy}/18 cranes working`, K.iso.occ >= .9 ? 'warn' : null), z('stuff', `${K.stuffing.inWork}${NB}/${NB}28`, `boxes in work · ${K.stuffing.boxes} today`),
    z('rail', String(S.trains.filter(t => t.state === 'Working').length), `trains working · ${Math.round(K.rail.movesToday)} moves`), z('util', `${S.utilities.steam.demand.toFixed(1)}${NB}t/h`, `steam · ${S.utilities.power.mw.toFixed(1)} MW`), z('gate', String(S.gate.onSite), `trucks on site · park ${S.gate.park.occ}/220`),
  ], 8);
}
function hourly(key, hours, color, label) {
  const pts = HUB.series(key, hours).map(p => ({ t: p.t, v: p.v * 4 })); // per 15 min → per hour
  if (pts.length < 3) return empty('Collecting history…');
  const xt = []; for (let x = Math.ceil(pts[0].t / 360) * 360; x <= D.NOW; x += 360) xt.push({ t: x, label: D.tm(x, tz, { tz: false }) });
  return D.lineChart(h, { w: 560, h: 170, l: 46, series: [{ pts, color, label, unit: 't/h', area: true }], y0: 0, y1: Math.ceil(Math.max(10, ...pts.map(p => p.v)) * 1.1 / 100) * 100, xTicks: xt, hover: ST.hv && ST.hv[key], onHover: v => A.hover(key, v), tz, aria: label + ' per hour' });
}
// trend charts from the 15-minute history (48 h ring)
const niceMax = v => { const x = Math.max(v, 1e-6) * 1.08, p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
const ticksFor = (t0, hours) => { const xt = [], step = hours > 30 ? 720 : 360; for (let x = Math.ceil(t0 / step) * step; x <= D.NOW; x += step) xt.push({ t: x, label: D.tm(x, tz, { tz: false }) }); return xt; };
function trend(title, specs, o = {}) {
  const hours = o.hours || 24, hk = o.key || title;
  const roll = (pts, n) => n > 1 && pts.length > n ? pts.map((p, i) => { const a = pts.slice(Math.max(0, i - n + 1), i + 1); return { t: p.t, v: a.reduce((x, q) => x + q.v, 0) / a.length }; }).slice(n - 1) : pts; // rolling mean for quantities booked when a batch ends
  const series = specs.map(sp => ({ pts: roll(HUB.series(sp.key, hours).map(p => ({ t: p.t, v: p.v * (sp.mul || 1) })), sp.smooth || 0), color: sp.color, label: sp.label, unit: o.unit || '', dp: o.dp || 0, area: specs.length === 1 }));
  const ok = series[0].pts.length >= 3, top = ok ? Math.max(...series.flatMap(x => x.pts.map(p => p.v))) : 0;
  const body = ok ? [D.lineChart(h, { w: o.wide && !ctx.tablet ? 1120 : 560, h: o.h || (o.wide && !ctx.tablet ? 190 : 170), l: 46, series, y0: 0, y1: o.y1 || niceMax(top), xTicks: ticksFor(series[0].pts[0].t, hours), hover: ST.hv && ST.hv[hk], onHover: v => A.hover(hk, v), tz, aria: title }),
    specs.length > 1 ? div({ display: 'flex', gap: '4px 14px', flexWrap: 'wrap', fontSize: 12, color: 'var(--ink2)' }, ...specs.map(sp => span({ display: 'inline-flex', alignItems: 'center', gap: 6 }, span({ width: 14, height: 2, background: sp.color, display: 'inline-block', flex: 'none' }), sp.label))) : null] : [empty('Collecting history…')];
  return section(title, o.sub ? span({ fontSize: 12, color: 'var(--ink3)' }, o.sub) : null, body, { key: 'tr-' + hk });
}
// today's material flow, received → stocked → blended → filled → shipped; each stage opens its tab
function flowStrip() {
  const K = S.kpi, X = S.today, base = K.base.reduce((a, b) => a + b.t, 0), add = K.add.reduce((a, b) => a + b.t, 0);
  const stage = (title, rows, col, tab) => h('button', { key: 'fs-' + tab, onClick: () => A.tab(tab), title: `Open ${TABS.find(t => t[0] === tab)[1]}`, className: 'sh-tile sh-card', style: { display: 'flex', flexDirection: 'column', gap: 5, padding: '11px 12px 12px', minWidth: 0, textAlign: 'left', font: 'inherit', color: 'var(--ink)', background: 'var(--surf2)', border: 0, borderRadius: 'var(--r-c)', overflow: 'hidden', cursor: 'pointer' } },
    span({ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 500 }, dot(col, 6), title),
    ...rows.map(([l, v]) => div({ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, minWidth: 0, fontSize: 12.5 }, span({ ...ell, color: 'var(--ink3)' }, l), span({ fontFamily: 'var(--fnum)', flex: 'none', color: 'var(--ink)' }, v))));
  const st = [
    stage('Received', [['By sea', T0(K.rec.sea)], ['Rail ISO tanks', T0(K.rec.rail)], ['Road tankers & ISO', T0(K.rec.road + K.rec.iso)], ['Cross-dock pallets', T0(K.hub.xd)]], 'var(--ink3)', 'marine'),
    stage('In stock', [['Base oils', T0(base)], ['Additives', T0(add)], ['Finished, released', T0(K.fin.rel)], ['Cross-dock floor', T0(K.hub.xdStock)]], 'var(--ink3)', 'tanks'),
    stage('Blended', [['Liquid blends', T0(K.blend.t)], ['Grease', T0(K.grease.t, 1)], ['Batches started', D.fmt(K.blend.batches)], ['Blenders busy', `${K.blend.inProcess}/23`]], 'var(--acc)', 'blend'),
    stage('Filled', [['Packed', T0(K.out.pkg)], ['Units', D.fmt(X.units)], ['Bulk & ISO loaded', T0(K.out.bulk)], ['Lines running', `${K.lines.running}/34`]], 'var(--acc)', 'fill'),
    stage('Shipped', [['Road', T0(K.disp.road)], ['Rail', T0(K.disp.rail)], ['Sea', T0(K.disp.sea)], ['Base oil re-exported', T0(K.hub.reexp)]], 'var(--ok)', 'wh'),
  ];
  const arrow = i => span({ key: 'fa' + i, alignSelf: 'center', textAlign: 'center', color: 'var(--ink4)', fontSize: 15 }, '→');
  const body = ctx.tablet ? grid(170, st, 8) : div({ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 16px minmax(0,1fr) 16px minmax(0,1fr) 16px minmax(0,1fr) 16px minmax(0,1fr)', gap: 6, alignItems: 'stretch', minWidth: 0 }, ...st.flatMap((x, i) => i ? [arrow(i), x] : [x]));
  return section('Material flow today', span({ fontSize: 12, color: 'var(--ink3)' }, 'since 00:00 WIB · press a stage for details'), [body], { key: 'flow' });
}
function planTab() {
  const K = S.kpi;
  const dg = ST.drill && DRILL_GROUPS[ST.drill] ? ST.drill : null;
  const cards = ctx.mobile && (ST.pv || 'cards') === 'cards' && !dg;
  const lg = (mark, label) => span({ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }, mark, label);
  // drilled: a breadcrumb back to the whole plan, the zone's headline figures, its details and (where it helps) 3D
  const crumbs = dg ? div({ display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', minWidth: 0 },
    h('button', { key: 'back', onClick: () => A.drill(null), title: 'Back to the site plan (Esc)', 'aria-label': 'Back to the site plan', className: 'sh-press', style: { flex: 'none', width: 32, height: 32, border: 0, borderRadius: 99, background: 'var(--surf2)', color: 'var(--ink)', display: 'grid', placeItems: 'center', cursor: 'pointer' } }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M10 3L5 8l5 5' }))),
    h('nav', { key: 'bc', 'aria-label': 'Breadcrumb', style: { display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, flex: '1 1 auto' } },
      h('button', { onClick: () => A.drill(null), className: 'sh-link', style: { border: 0, background: 'transparent', padding: 0, font: 'inherit', fontSize: 17, fontWeight: 500, letterSpacing: '-.01em', color: 'var(--ink3)', cursor: 'pointer', whiteSpace: 'nowrap' } }, 'Site plan'),
      span({ color: 'var(--ink4)', fontSize: 17 }, '/'),
      h('h2', { style: { margin: 0, fontSize: 17, fontWeight: 500, letterSpacing: '-.01em', ...ell }, 'aria-current': 'page' }, DRILL_GROUPS[dg].title)),
    div({ display: 'flex', gap: ctx.mobile ? 14 : 22, alignItems: 'flex-end', flexWrap: 'wrap', minWidth: 0 }, ...drillFigures(dg).map(([l, v]) => div({ key: 'df' + l, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }, num(v, ctx.mobile ? 17 : 20), span({ fontSize: 11.5, color: 'var(--ink3)', whiteSpace: 'nowrap' }, l)))),
    div({ display: 'flex', gap: 8, flexWrap: 'wrap' },
      ctx.mobile ? seg([['list', 'List'], ['map', 'Schematic']], ST.dv || 'list', v => A.set({ dv: v }), 'Zone view') : null,
      btn('Zone details', () => A.zone(DRILL_GROUPS[dg].zones[0]), { key: 'zd' }),
      DRILL_GROUPS[dg].three ? btn('View in 3D', () => open3D(DRILL_GROUPS[dg].three), { key: '3d', primary: true, icon: h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M8 1.8L13.6 5v6L8 14.2L2.4 11V5z M2.4 5L8 8.2L13.6 5 M8 8.2v6' })) }) : null)) : null;
  const ring = dash => h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true', style: { flex: 'none' } }, h('circle', { cx: 7, cy: 7, r: 5, fill: 'none', stroke: 'var(--surf3)', strokeWidth: 2.2 }), h('path', { d: 'M7 2A5 5 0 1 1 2.2 8.4', fill: 'none', stroke: 'var(--ink3)', strokeWidth: 2.2, strokeDasharray: dash ? '2.4 1.6' : undefined }));
  const flowMark = h('svg', { width: 22, height: 10, viewBox: '0 0 22 10', 'aria-hidden': 'true', style: { flex: 'none' } }, h('path', { d: 'M1 5H21', stroke: 'var(--acc)', strokeWidth: 2.2, strokeLinecap: 'round' }), h('path', { d: 'M1 5H21', stroke: '#fff', strokeWidth: 1, strokeDasharray: '1 5', strokeLinecap: 'round', opacity: 0.8 }));
  const planBox = h('section', { key: 'planbox', 'aria-label': 'Site plan', 'data-plan-box': '1', className: 'tn-rise', style: { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, scrollMarginTop: 8 } },
    dg ? crumbs : div({ display: 'flex', alignItems: 'baseline', gap: '6px 14px', flexWrap: 'wrap', minWidth: 0 },
      h('h2', { style: { margin: 0, fontSize: 17, fontWeight: 500, letterSpacing: '-.01em', flex: '1 1 auto' } }, 'Site plan'),
      h('a', {href:'https://cjip.jatengprov.go.id/detail-kawasan-industri/kek-kendal',target:'_blank',rel:'noopener noreferrer',style:{color:'var(--ink2)',fontSize:12.5}},'Kendal · Fictional plant layout'),
      span({ fontSize: 12.5, color: 'var(--ink3)' }, ctx.mobile ? 'Tap a zone or an asset for details' : 'Press a zone to zoom in, or an asset for its details'),
      ctx.mobile ? seg([['cards', 'Zones'], ['map', 'Plan']], ST.pv || 'cards', v => A.set({ pv: v }), 'Plan view') : null),
    cards ? zoneCards() : dg && ctx.mobile && (ST.dv || 'list') === 'list' ? h('div', { 'data-drill-list': dg, style: { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 } }, ...drillList(dg)) : div({ overflowX: ctx.mobile || ctx.tablet || dg ? 'auto' : 'visible', minWidth: 0, borderRadius: 'var(--r-p)' }, div({ minWidth: ctx.mobile || ctx.tablet || dg ? 1200 : 0, maxWidth: dg ? 'max(1200px, min(1640px, calc((100vh - 250px) * 1.5)))' : 1640, margin: '0 auto' }, plan())),
    cards || (dg && ctx.mobile && (ST.dv || 'list') === 'list') ? null : dg ? div({ display: 'flex', gap: '6px 18px', flexWrap: 'wrap', fontSize: 12, color: 'var(--ink3)', alignItems: 'center' },
      lg(flowMark, 'Product flowing'), lg(dot('run', 7), 'Running'), lg(dot('warn', 7), 'Waiting'), lg(dot('crit', 7), 'Stopped'), span({}, `Press any item for its details · Esc or Back returns to the site plan`))
      : div({ display: 'flex', gap: '6px 18px', flexWrap: 'wrap', fontSize: 12, color: 'var(--ink3)', alignItems: 'center' },
      lg(ring(false), 'Tank fill in the product colour'), lg(ring(true), 'Awaiting release'), lg(flowMark, 'Live flow'), lg(dot('run', 7), 'Running'), lg(dot('warn', 7), 'Waiting'), lg(dot('crit', 7), 'Stopped'), span({}, 'Tanks to scale · press a zone to zoom in · press a tank, ship or machine for its details')));
  const ev = S.events.slice(0, 9).map((e, i) => div({ key: 'e' + i, display: 'grid', gridTemplateColumns: '54px 16px minmax(0,1fr)', gap: 8, alignItems: 'start', padding: '6px 0', borderBottom: '1px solid var(--line2)' }, span({ fontFamily: 'var(--fnum)', fontSize: 12, color: 'var(--ink3)' }, D.tm(e.at, tz, { tz: false })), span({ display: 'flex', alignItems: 'center', height: 18 }, dot(evTone(e), 6)), span({ fontSize: 12.5, minWidth: 0, overflowWrap: 'anywhere' }, `${e.area} · ${e.text}`)));
  const disp = [['Road', K.disp.road, K.disp.roadPlan], ['Rail', K.disp.rail, K.disp.railPlan], ['Sea', K.disp.sea, K.disp.seaPlan]].map(([m, v, p]) => div({ key: m, display: 'flex', flexDirection: 'column', gap: 4 }, div({ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }, span({}, m), span({ fontFamily: 'var(--fnum)', ...ell }, `${T0(v)} of ${T0(p)} plan`)), bar(p ? v / p : 0, 'var(--ink3)', 7)));
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    planBox,
    flowStrip(),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1.2fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      section('Output, last 24 h', span({ fontSize: 12, color: 'var(--ink3)' }, 'packaged + bulk, t/h'), [hourly('out', 24, 'var(--acc)', 'Output')], { key: 'outc' }),
      section('Dispatch today by mode', span({ fontSize: 12, color: 'var(--ink3)', fontFamily: 'var(--fnum)' }, `${T0(K.disp.road + K.disp.rail + K.disp.sea)} shipped`), [...disp, kv('Base-oil re-export', `${T0(K.hub.reexp)} of ${T0(K.hub.plan)} plan`), kv('Re-export by sea · ISO · road', `${T0(K.hub.sea)} · ${T0(K.hub.iso)} · ${T0(K.hub.road)}`), kv('Cross-dock pallets received', T0(K.hub.xd)), kv('Receipts by sea', T0(K.rec.sea)), kv('Receipts by rail ISO', T0(K.rec.rail)), kv('Receipts by road tanker and ISO', T0(K.rec.road + K.rec.iso), { last: true })], { key: 'dispc' })),
    section('Latest events', btn('All events', () => A.tab('log')), ev.length ? ev : [empty('No events yet.')], { key: 'evc' }));
}

// ── marine ──
function vesselCard(v) {
  const j = v.jetty ? S.jetties.find(x => x.id === v.jetty) : null, tn = v.pause ? 'warn' : tone(v.state), tot = v.parcels.reduce((a, p) => a + p.t, 0), done = v.parcels.reduce((a, p) => a + p.done, 0);
  const prog = v.moves ? v.moves.done / Math.max(1, v.moves.planned) : tot ? done / tot : 0;
  return tile({ key: 'vc' + v.id, id: j ? j.id : v.state === 'At anchorage' ? 'ANCH' : 'ETA', sw: span({ width: 9, height: 9, display: 'inline-block', background: VC[v.cls] }), state: v.pause ? v.pause.reason : v.state, tone: tn, line1: `${v.name} · ${v.cls}`, line2: v.moves ? `${Math.round(v.moves.done)}/${v.moves.planned} moves · ${v.step}` : `${T0(done)} of ${T0(tot)} · ${v.parcels.map(p => shortOf(p.code)).join(', ')}`, frac: prog, on: ST.sel && ST.sel.id === v.id, onClick: () => A.sel('vessel', v.id) });
}
function marineTab() {
  const K = S.kpi, vs = S.vessels.filter(v => v.state !== 'Departed').sort((a, b) => a.eta - b.eta);
  const jet = S.jetties.map(j => { const v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null; return v ? vesselCard(v) : tile({ key: 'j' + j.id, id: j.id, state: j.closed ? 'Closed' : 'Free', tone: 'idle', line1: j.role, line2: `${j.loa} m LOA · ${j.draft} m draft`, onClick: () => A.zone('marine') }); });
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(170, [kpi('Berths in use', `${K.berths.busy}/9`), kpi('At anchorage', String(K.berths.anchorage), null, K.berths.anchorage > 2 ? 'warn' : null), kpi('Due in 72 h', String(K.berths.expected72)), kpi('Received by sea today', T0(K.rec.sea)), kpi('Loaded to ships today', T0(S.today.sea))], 8),
    section('Jetties', span({ fontSize: 12, color: 'var(--ink3)' }, 'J1–J4 base oil in & re-export · J5 additives & barges · J6–J7 barges · J8–J9 feeders'), [grid(250, jet, 8)]),
    section('Line-up · next 10 days', span({ fontSize: 12, color: 'var(--ink3)' }, `${vs.length} vessels`), [table([
      { label: 'ETA', w: '118px', f: v => TM(v.ata || v.eta), mono: true }, { label: 'Vessel', w: 'minmax(140px,1.4fr)', f: v => [span({ width: 8, height: 8, display: 'inline-block', background: VC[v.cls], flex: 'none' }), span({ ...ell }, v.name)] },
      { label: 'Type', w: 'minmax(110px,1fr)', f: v => v.label }, { label: 'Cargo', w: 'minmax(140px,1.4fr)', f: v => v.cls === 'FDR' ? 'Containers and ISO tanks' : v.parcels.map(p => `${shortOf(p.code)} ${D.fmt(p.t)}`).join(' · ') },
      { label: 'Berth', w: '64px', f: v => v.jetty || '—', mono: true }, { label: 'State', w: 'minmax(110px,1fr)', f: v => chip(v.pause ? 'Paused' : v.state) }], vs, { onRow: v => A.sel('vessel', v.id), selected: v => ST.sel && ST.sel.id === v.id, key: v => v.id, scroll: true, minW: 760, max: 420, sticky: true })], { pad: 0 }));
}

// ── tank farms ──
function tankTile(t) {
  const G = HUB.info.GRADE[t.code], C = HUB.info.COMP[t.code], f = t.vol / t.nominal, state = t.free ? 'Free · clean' : t.state === 'QC hold' ? 'QC hold' : t.status;
  return tile({ key: 'tt' + t.id, id: t.id, sw: sw(famColor(t.code), !G), state, tone: t.free ? 'idle' : t.q === 'On hold' ? 'warn' : t.state === 'QC hold' ? 'warn' : tone(t.status), line1: t.free ? 'Unassigned swing tank' : (G ? G.short : C ? C.short : shortOf(t.code)), line2: `${D.fmt(t.vol)} of ${D.fmt(t.nominal)} kL · ${PCT(f)}${t.heated ? ' · ' + t.heated + ' °C' : ''}`, frac: f, barColor: famColor(t.code), on: ST.sel && ST.sel.id === t.id, onClick: () => A.sel('tank', t.id) });
}
function tanksTab() {
  const v = ST.tv || 'bot', K = S.kpi;
  const bar_ = seg([['bot', 'Base oils'], ['add', 'Additives'], ['fpt', 'Finished products'], ['aux', 'Slop & service']], v, x => A.set({ tv: x }), 'Tank group');
  let body = [];
  if (v === 'bot' || v === 'add') {
    const list = v === 'bot' ? K.base : K.add;
    body.push(section(v === 'bot' ? 'Base-oil stocks' : 'Additive stocks', span({ fontSize: 12, color: 'var(--ink3)' }, 'cover = stock above heel ÷ blending and re-export use'), [table([
      { label: 'Stock', w: 'minmax(150px,2fr)', f: b => [sw(HUB.info.COMP[b.code].color, true), span({ ...ell }, HUB.info.COMP[b.code].label)] }, { label: 'Tonnes', w: '96px', f: b => T0(b.t), mono: true, align: 'right' },
      { label: 'Cover', w: '76px', f: b => DAYS(b.days), mono: true, align: 'right', color: b => covInk(b.days) }, { label: 'Fill', w: 'minmax(80px,1fr)', f: b => div({ flex: 1, minWidth: 40 }, bar(b.pct, 'var(--ink3)', 6)) }], list.filter(b => b.t > 0 || v === 'bot'), { scroll: true, minW: 420 })], { pad: 0 }));
    if (v === 'add') { const st = HUB.store(); body.push(section('Drum, IBC and bag store', null, [table([{ label: 'Material', w: 'minmax(160px,2fr)', f: r => HUB.info.COMP[r[0]].label }, { label: 'Stock', w: '96px', f: r => T0(r[1], 1), mono: true, align: 'right' }, { label: 'Store', w: '110px', f: r => /^(LIOH|12HSA|AZA|CASUL|MOS2)$/.test(r[0]) ? 'Bag store' : 'Drum/IBC store' }], Object.entries(st), {})], { pad: 0 })); }
  }
  const tanks = S._tanks[v === 'bot' ? 'BOT' : v === 'add' ? 'ADD' : v === 'fpt' ? 'FPT' : 'AUX'];
  let shown = tanks;
  if (v === 'fpt') {
    const fam = ST.fam || 'all', fams = [['all', 'All'], ...Object.entries(HUB.info.FAMILIES).filter(([kk]) => kk !== 'GR').map(([kk, F]) => [kk, F.name.replace(/ oils?$/, '').replace(/^Heavy-duty diesel engine$/, 'HD diesel engine')])];
    body.push(div({ display: 'flex', gap: 6, flexWrap: 'wrap', minWidth: 0 }, ...fams.map(([id, lab]) => h('button', { key: id, onClick: () => A.set({ fam: id }), 'aria-pressed': fam === id ? 'true' : 'false', className: 'sh-seg', style: { height: 28, padding: '0 9px', border: '1px solid ' + (fam === id ? 'var(--ink)' : 'var(--line)'), background: fam === id ? 'var(--ink)' : 'var(--surf)', color: fam === id ? 'var(--surf)' : 'var(--ink)', fontSize: 12, whiteSpace: 'nowrap', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 } }, id !== 'all' ? sw(HUB.info.FAMILIES[id].color) : null, lab))));
    if (fam !== 'all') shown = tanks.filter(t => !t.free && HUB.info.GRADE[t.code] && HUB.info.GRADE[t.code].P.fam === fam);
    const st = {}; tanks.forEach(t => { const x = t.free ? 'Free' : t.state; st[x] = (st[x] || 0) + 1; });
    body.push(div({ display: 'flex', gap: 8, flexWrap: 'wrap' }, ...Object.entries(st).map(([x, n]) => chip(`${x} ${n}`, x === 'Free' ? 'idle' : x === 'QC hold' ? 'warn' : tone(x)))));
  }
  if (v === 'bot') body.push(trend('Base-oil stock, last 48 h', [{ key: 'boG1', label: 'Group I', color: 'oklch(0.66 0.12 70)' }, { key: 'boG2', label: 'Group II', color: 'oklch(0.60 0.10 125)' }, { key: 'boG3', label: 'Group III', color: 'oklch(0.58 0.09 190)' }, { key: 'boSP', label: 'Synthetics & specialty', color: 'oklch(0.56 0.11 285)' }], { hours: 48, unit: 't', sub: 'tonnes in tank', wide: true }));
  if (v === 'add') body.push(trend('Additive stock, last 48 h', [{ key: 'addT', label: 'Additives in tank', color: 'oklch(0.58 0.11 310)' }], { hours: 48, unit: 't', sub: 'tonnes in the 20 heated tanks', wide: true }));
  if (v === 'fpt') body.push(trend('Released finished product, last 48 h', [{ key: 'finRel', label: 'Released stock', color: 'var(--acc)' }], { hours: 48, unit: 't', sub: 'tonnes released in tanks', wide: true }));
  body.push(section(v === 'fpt' ? 'Finished-product tanks · 60 dedicated, 36 swing' : 'Tanks', span({ fontSize: 12, color: 'var(--ink3)' }, `${shown.length} tanks`), [grid(200, shown.map(tankTile), 8)]));
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }, div({ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }, bar_), ...body);
}

// ── shared helpers for the process tabs ──
const FMT_LABEL = { S1: '1 L bottles', S4: '4–5 L bottles', P20: '18–20 L pails', D209: '209 L drums', IBC: '1,000 L IBCs', BLK: 'Bulk', GC: 'Grease cartridges', GT: 'Grease tubs', GP: 'Grease pails', GD: 'Grease drums' };
const c01 = v => Math.max(0, Math.min(1, v || 0));
const GRD = c => HUB.info.GRADE[c];
const isSel = (kind, id) => !!(ST.sel && ST.sel.kind === kind && ST.sel.id === id);
const hh = m => m == null || !isFinite(m) ? '—' : D.tm(m, tz, { tz: false });
const note = t => span({ fontSize: 12, color: 'var(--ink3)', ...ell }, t);
function blenderTone(b) { return b.fault ? 'crit' : b.pm ? 'off' : b.state === 'Waiting raw material' || b.step === 'Waiting heat' ? 'warn' : b.batch ? 'run' : 'idle'; }
function blenderState(b) { return b.fault ? 'Fault' : b.pm ? 'Planned maintenance' : b.state === 'Waiting raw material' ? 'Waiting raw material' : b.batch ? b.step : 'Idle'; }
function batchProg(bt) {
  if (!bt) return null;
  if (bt.type === 'ILB' && bt.step === 'Blending') return bt.t ? c01(bt.done / bt.t) : 0;
  return bt.eta > bt.start ? c01((D.NOW - bt.start) / (bt.eta - bt.start)) : 0;
}
const sizeOf = b => b.type === 'ILB' ? `In-line · ${b.size} m³/h` : `${b.type === 'ABB' ? 'Automated batch' : 'Simple batch'} · ${b.size} m³${b.heated ? ' · heated' : ''}`;
function unitTone(u) { return u.fault ? 'crit' : /^Waiting/.test(u.state) ? 'warn' : u.batch ? 'run' : u.keep ? 'off' : 'idle'; }
function unitState(u) { return u.fault ? 'Fault' : /^Waiting/.test(u.state) ? u.state : u.batch ? u.step : u.keep ? 'Turnaround' : 'Idle'; }
function lineTone(l) {
  const s = l.state;
  if (s === 'Running') return 'run';
  if (s === 'Fault' || s === 'Stopped – power') return 'crit';
  if (/^Starved|^Blocked|^Jam/.test(s)) return 'warn';
  if (s === 'Idle – no orders' || s === 'Ready') return 'idle';
  return 'off'; // changeover, break, planned maintenance, waiting for a batch in process
}
function batchTone(bt) { return bt.state === 'Cancelled' ? 'off' : bt.state === 'Released' ? 'ok' : bt.state === 'In progress' ? 'run' : bt.state === 'QC hold' ? 'warn' : /Adjust|hold/i.test(bt.state) ? 'crit' : 'idle'; }
const batchChip = bt => chip(bt.state === 'QC hold' ? 'Awaiting release' : bt.state, batchTone(bt));

// ── blending ──
function blenderTile(b) {
  const bt = b.batch;
  return tile({ key: 'bl' + b.id, id: b.id, state: blenderState(b), tone: blenderTone(b), sw: bt ? sw(famColor(bt.code)) : null,
    line1: bt ? `${shortOf(bt.code)} · ${T0(bt.t, 1)}` : b.last ? `Last ran ${shortOf(b.last)}` : sizeOf(b),
    line2: bt ? `${bt.id.slice(-4)} → ${bt.dst} · ready ${hh(bt.eta)}` : sizeOf(b),
    frac: bt ? batchProg(bt) : null, on: isSel('blender', b.id), onClick: () => A.sel('blender', b.id) });
}
function greaseTile(u) {
  const bt = u.batch;
  return tile({ key: 'gu' + u.id, id: u.id, state: unitState(u), tone: unitTone(u), sw: bt ? sw(famColor(bt.code)) : null,
    line1: bt ? `${shortOf(bt.code)} · ${T0(bt.t, 1)}` : u.kind, line2: bt ? `${bt.id.slice(-4)} · ready ${hh(bt.eta)}` : `${u.size} t ${u.kind.toLowerCase()}`,
    frac: bt && u.stepUntil && u.since ? c01((D.NOW - u.since) / Math.max(30, (bt.eta || u.stepUntil) - u.since)) : null, on: isSel('gunit', u.id), onClick: () => A.sel('gunit', u.id) });
}
function hopperTile(hp) {
  const tn = !hp.code ? 'idle' : hp.q === 'Released' ? 'ok' : hp.q === 'On hold' ? 'crit' : 'warn';
  return tile({ key: 'hp' + hp.id, id: hp.id, state: hp.code ? (hp.q === 'Awaiting test results' ? 'In test' : hp.q) : 'Empty', tone: tn, sw: hp.code ? sw(famColor(hp.code)) : null,
    line1: hp.code ? shortOf(hp.code) : 'Empty, clean', line2: `${D.fmt(hp.t, 1)} of ${hp.size} t${hp.batch ? ' · ' + hp.batch.slice(-9) : ''}`, frac: hp.t / hp.size, barColor: hp.code ? famColor(hp.code) : null, on: isSel('hopper', hp.id), onClick: () => A.sel('hopper', hp.id) });
}
function batchTable(rows, o = {}) {
  return table([
    { label: 'Batch', w: '132px', f: b => b.id.replace('BLD-MLB-', ''), mono: true },
    { label: 'Grade', w: 'minmax(150px,1.6fr)', f: b => [sw(famColor(b.code)), span({ ...ell }, (GRD(b.code) || {}).label || b.code)] },
    { label: 'Unit', w: '70px', f: b => b.blender, mono: true },
    { label: 'Tonnes', w: '72px', f: b => D.fmt(b.state === 'In progress' && !b.grease ? b.done : b.t, 1), mono: true, align: 'right' },
    { label: 'Started', w: '86px', f: b => hh(b.start), mono: true },
    { label: 'Into', w: '62px', f: b => b.grease ? (b.hopper || '—') : b.dst, mono: true },
    { label: 'Step / state', w: 'minmax(150px,1.3fr)', f: b => b.state === 'In progress' ? span({ ...ell, color: 'var(--ink)' }, b.grease ? String(b.step || '').replace(/^[A-Z]+-\d+ · /, '') : b.step) : batchChip(b) },
  ], rows, { onRow: b => A.sel('batch', b.id), selected: b => isSel('batch', b.id), key: b => b.id, scroll: true, minW: 800, max: o.max || 460, sticky: true, empty: o.empty || 'No batches in this view.' });
}
function blendTab() {
  const K = S.kpi, B = S.blenders, bf = ST.bf || 'live';
  const fills = S._tanks.FPT.filter(k => k.fill).sort((a, b) => (b.fill.flowing - a.fill.flowing) || ((a.vol - a.heel) / a.nominal - (b.vol - b.heel) / b.nominal));
  const halls = [['North hall', 'ILB-1, ILB-2 in-line, 100 m³/h · ABB-01..04 automated batch, 70 m³'], ['South hall', 'ILB-3 in-line, 80 m³/h · ABB-05..10 automated batch, 25–50 m³'], ['Kettle hall', 'SBB-01..10 simple batch kettles, 10–30 m³']];
  const camp = HUB.campaigns();
  let rows = S.batches;
  if (bf === 'live') rows = rows.filter(b => b.state === 'In progress');
  else if (bf === 'qc') rows = rows.filter(b => b.state === 'QC hold' || b.state === 'Adjusting' || b.state === 'On hold');
  else if (bf === 'rel') rows = rows.filter(b => b.state === 'Released');
  else if (bf === 'grease') rows = rows.filter(b => b.grease);
  const wait = B.filter(b => b.state === 'Waiting raw material');
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [
      kpi('Blended today', T0(K.blend.t), `${K.blend.batches} batches started`),
      kpi('Blenders busy', `${K.blend.inProcess}/23`, `ILB ${K.blend.byRoute.ILB} · ABB ${K.blend.byRoute.ABB} · SBB ${K.blend.byRoute.SBB}`, 'run'),
      kpi('Right first time', K.blend.rft == null ? '—' : PCT(K.blend.rft, 1), 'release tests today', K.blend.rft != null && K.blend.rft < .95 ? 'warn' : null),
      kpi('Waiting raw material', String(wait.length), wait.length ? wait.map(b => b.id).join(', ') : 'none', wait.length ? 'warn' : null),
      kpi('Tank fills open', String(fills.length), `${fills.filter(k => k.fill.flowing).length} receiving product`),
      kpi('Grease today', T0(K.grease.t, 1), `${K.grease.inProcess} units busy · hoppers ${T0(K.grease.hoppers, 1)}`),
    ], 8),
    trend('Blended per hour, last 24 h', [{ key: 'blendT', label: 'Liquid blends', color: 'var(--acc)', mul: 4, smooth: 8 }, { key: 'greaseT', label: 'Grease', color: 'oklch(0.70 0.13 92)', mul: 4, smooth: 8 }], { unit: 't/h', sub: 'rolling 2 h, t per hour', wide: true }),
    ...halls.map(([hall, sub]) => section(hall, note(sub), [grid(196, B.filter(b => b.hall === hall).map(blenderTile), 8)], { key: 'h-' + hall })),
    section('Grease plant', note('3 contactors and 2 open kettles saponify; 6 finishing kettles cut back, mill and deaerate into 4 hoppers'), [
      grid(196, S.grease.units.map(greaseTile), 8),
      div({ fontSize: 12.5, fontWeight: 500, marginTop: 4 }, 'Hoppers to the grease filling lines'),
      grid(196, S.grease.hoppers.map(hopperTile), 8),
      div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...S.grease.aux.map(x => chipBtn(`${x.id} · ${x.fault ? 'Fault' : x.state}`, x.fault ? 'crit' : x.state === 'Running' ? 'run' : 'idle', () => A.sel('gaux', x.id), isSel('gaux', x.id), `${x.kind} ${x.id}`))),
    ], { key: 'grease' }),
    section('Dedicated tank fills', note('several batches run into one tank, then one release test'), [fills.length ? table([
      { label: 'Tank', w: '72px', f: k => k.id, mono: true },
      { label: 'Grade', w: 'minmax(150px,1.6fr)', f: k => [sw(famColor(k.code)), span({ ...ell }, (GRD(k.code) || {}).label || k.code)] },
      { label: 'Batches', w: '70px', f: k => String(k.fill.batches.length), mono: true, align: 'right' },
      { label: 'Level', w: 'minmax(110px,1fr)', f: k => div({ flex: 1, minWidth: 60, display: 'flex', flexDirection: 'column', gap: 3 }, bar(k.vol / k.nominal, famColor(k.code), 6), span({ fontSize: 11, color: 'var(--ink3)', fontFamily: 'var(--fnum)' }, `${D.fmt(k.vol)} → ${D.fmt(k.fill.target)} kL`)) },
      { label: 'State', w: 'minmax(120px,1fr)', f: k => chip(k.fill.flowing ? 'Receiving blend' : 'Fill planned', k.fill.flowing ? 'run' : 'idle') },
    ], fills, { onRow: k => A.sel('tank', k.id), selected: k => isSel('tank', k.id), key: k => k.id, scroll: true, minW: 640, max: 380, sticky: true }) : empty('No dedicated tank is being refilled right now.')], { key: 'fills', pad: fills.length ? 0 : undefined }),
    section('Low-runner campaigns', note('released swing-tank batches being filled out by format'), [camp.length ? table([
      { label: 'Tank', w: '72px', f: c => c.tank, mono: true },
      { label: 'Grade', w: 'minmax(150px,1.6fr)', f: c => [sw(famColor(c.code)), span({ ...ell }, (GRD(c.code) || {}).label || c.code)] },
      { label: 'Left to fill', w: 'minmax(180px,2fr)', f: c => Object.entries(c.left).filter(([, v]) => v > .3).map(([f, v]) => `${FMT_LABEL[f] || f} ${D.fmt(v)} kL`).join(' · ') || 'On the lines' },
      { label: 'Released', w: '86px', f: c => hh(c.at), mono: true },
    ], camp, { onRow: c => A.sel('tank', c.tank), selected: c => isSel('tank', c.tank), key: c => c.tank + c.code, scroll: true, minW: 600 }) : empty('No campaign is waiting on the filling lines.')], { key: 'camp', pad: camp.length ? 0 : undefined }),
    section('Batches, last 48 h', seg([['live', 'In progress'], ['qc', 'Awaiting release'], ['rel', 'Released'], ['grease', 'Grease'], ['all', 'All']], bf, x => A.set({ bf: x }), 'Batch filter'), [batchTable(rows)], { key: 'batches', pad: 0 }));
}

// ── filling ──
// bought-in materials keep 40 h of cover by booked deliveries; blow-moulded bottles and cans are a running buffer of a few hours
const matTone = m => { const inHouse = !m.load && m.id !== 'resin', c = m.coverH; return inHouse ? (c < 1.5 ? 'crit' : c < 3 ? 'warn' : 'idle') : (c < 12 ? 'crit' : c < 24 ? 'warn' : 'idle'); };
function lineTile(l) {
  const w = l.wo, tn = lineTone(l);
  return tile({ key: 'ln' + l.id, id: l.id, state: l.state, tone: tn, sw: w ? sw(famColor(w.code)) : null,
    line1: w ? `${shortOf(w.code)} · ${w.packLabel}` : FMT_LABEL[l.fmt] || l.fmt,
    line2: w ? `${D.fmt(w.done)} of ${D.fmt(w.units)} · done ${hh(w.eta)}` : `OEE 24 h ${PCT(l.oee24.oee)} · ${D.fmt(l.unitsToday)} today`,
    frac: w ? c01(w.done / Math.max(1, w.units)) : null, on: isSel('line', l.id), onClick: () => A.sel('line', l.id) });
}
function fillTab() {
  const K = S.kpi, X = S.today, L = S.lines;
  const byState = {}; L.forEach(l => { const k = l.state.replace(/ – .*/, ''); byState[k] = (byState[k] || 0) + 1; });
  const mats = Object.values(S.materials);
  const hallSub = { P: '15 lines · bottles, cans and pails', D: '13 drum lines and 2 IBC lines', G: '4 grease lines · cartridges, tubs, pails and drums' };
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [
      kpi('Packed today', T0(K.out.pkg), `${D.fmt(X.units)} units`),
      kpi('Lines running', `${K.lines.running}/34`, Object.entries(byState).filter(([k2]) => k2 !== 'Running').slice(0, 3).map(([k2, n]) => `${k2.toLowerCase()} ${n}`).join(' · '), 'run'),
      kpi('OEE, 24 h', `P ${PCT(K.lines.hall.P)}`, `D ${PCT(K.lines.hall.D)} · G ${PCT(K.lines.hall.G)}`),
      kpi('Changeover share', PCT(K.lines.coShare), 'of planned time today', K.lines.coShare > .2 ? 'warn' : null),
      kpi('Work orders today', String(X.wos), `${S.lines.filter(l => l.wo).length} open now`),
      kpi('Pallets to store', D.fmt(X.palIn), `${D.fmt(X.palOut)} picked for dispatch`),
      kpi('Rejected packs', D.fmt(X.rejected), T0(X.rejectedT, 2) + ' rejected today'),
      kpi('Capacity lost', D.fmt(X.materialLost), 'units blocked by packaging or space'),
    ], 8),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      trend('Packed per hour, last 24 h', [{ key: 'pkgT', label: 'Packed', color: 'var(--acc)', mul: 4 }, { key: 'bulkT', label: 'Bulk & ISO', color: 'var(--ink3)', mul: 4 }], { unit: 't/h', sub: 't per hour' }),
      trend('Lines running, last 24 h', [{ key: 'linesRun', label: 'Lines running', color: 'var(--acc)' }], { unit: 'lines', y1: 34, sub: 'of 34' })),
    ...['P', 'D', 'G'].map(hl => section(HUB.info.HALLS[hl], note(hallSub[hl]), [grid(196, L.filter(l => l.hall === hl).map(lineTile), 8)], { key: 'hall' + hl })),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1.3fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      section('Packaging materials', note('booked deliveries keep 40 h of cover; bottles and cans are blown on site'), [table([
        { label: 'Material', w: 'minmax(150px,2fr)', f: m => m.label },
        { label: 'Stock', w: '96px', f: m => `${D.fmt(m.stock)}${m.unit === 'pcs' ? '' : ' ' + m.unit}`, mono: true, align: 'right' },
        { label: 'Cover', w: '72px', f: m => m.coverH >= 999 ? '—' : HRS(m.coverH * 60), mono: true, align: 'right', color: m => matTone(m) === 'crit' ? 'var(--critInk)' : matTone(m) === 'warn' ? 'var(--warnInk)' : 'var(--ink)' },
        { label: 'Fill', w: 'minmax(70px,1fr)', f: m => div({ flex: 1, minWidth: 40 }, bar(m.stock / m.cap, matTone(m) === 'idle' ? 'var(--ink3)' : TC[matTone(m)], 6)) },
      ], mats, { scroll: true, minW: 440 })], { key: 'mats', pad: 0 }),
      section('Blow moulding', note('in-house 1 L bottles and 4–5 L cans'), [grid(150, S.blow.map(m => tile({ key: 'bm' + m.id, id: m.id, state: m.fault ? 'Fault' : m.state, tone: m.fault ? 'crit' : m.state === 'Running' ? 'run' : /Starved/.test(m.state) ? 'warn' : 'idle', line1: m.makes === 'bottles' ? '1 L bottles' : '4/5 L cans', line2: `${D.fmt(m.rate)} per hour`, on: isSel('blow', m.id), onClick: () => A.sel('blow', m.id) })), 8),
        kv('Bottle buffer', `${D.fmt(S.materials.bottles.stock)} pcs · ${HRS(S.materials.bottles.coverH * 60)}`), kv('Can buffer', `${D.fmt(S.materials.cans.stock)} pcs · ${HRS(S.materials.cans.coverH * 60)}`), kv('HDPE resin', `${D.fmt(S.materials.resin.stock, 1)} t`, { last: true })], { key: 'blow' })),
    section('Work orders', note(`${S.wos.length} most recent`), [table([
      { label: 'Order', w: '104px', f: w => w.id, mono: true },
      { label: 'Line', w: '62px', f: w => w.line, mono: true },
      { label: 'Grade', w: 'minmax(150px,1.6fr)', f: w => [sw(famColor(w.code)), span({ ...ell }, w.label)] },
      { label: 'Pack', w: 'minmax(96px,1fr)', f: w => w.packLabel },
      { label: 'Units', w: '120px', f: w => `${D.fmt(w.done)} / ${D.fmt(w.units)}`, mono: true, align: 'right' },
      { label: 'Start', w: '78px', f: w => hh(w.start), mono: true },
      { label: 'State', w: '118px', f: w => chip(w.state === 'Running' ? (w.camp ? 'Campaign' : 'Running') : w.state, w.state === 'Running' ? 'run' : w.state === 'Done' ? 'ok' : 'warn') },
    ], S.wos.slice(0, 80), { onRow: w => A.sel('line', w.line), selected: w => isSel('line', w.line) && !w.end, key: w => w.id, scroll: true, minW: 820, max: 420, sticky: true })], { key: 'wos', pad: 0 }));
}

// ── warehouse, docks and gate ──
const TRUCK_CLS = { PKG: 'Packaged', BLK: 'Bulk tanker', MAT: 'Materials', UNL: 'Discharge', ISO: 'ISO tank', BOX: 'Empty box', XDK: 'Cross-dock' };
const truckType = x => x.cls === 'BLK' && x.base ? 'Re-export' : TRUCK_CLS[x.cls] || x.cls;
function truckTone(x) { return x.state === 'At bay' || x.state === 'Gate-in' || x.state === 'Weigh-out' || x.state === 'Gate-out' || x.state === 'Yard' ? 'run' : x.state === 'Queue' && D.NOW - x.arr > 60 ? 'warn' : 'idle'; }
function cargoOf(x) {
  if (x.cls === 'PKG') return x.palGot ? `${Math.round(x.palGot)} pallets · ${T0(x.t, 1)}` : `${x.pallets} pallets booked`;
  if (x.cls === 'BLK') return `${shortOf(x.code)} · ${T0(x.done || 0, 1)} of ${T0(x.payload, 1)}${x.base ? ' · base-oil re-export' : ''}`;
  if (x.cls === 'XDK') return `${x.pallets} pallets · ${T0(x.t, 1)} from ${x.from}`;
  if (x.cls === 'UNL') return `${shortOf(x.code)} · ${T0(x.done || 0, 1)} of ${T0(x.payload, 1)}${x.iso ? ' · ISO' : ''}${x.from ? ' from ' + x.from : ''}`;
  if (x.cls === 'MAT') { const L = x.load || {}; return L.store ? `${shortOf(L.store)} · ${T0(L.t, 1)}` : L.mat && S.materials[L.mat] ? `${S.materials[L.mat].label} · ${D.fmt(L.qty)}` : 'Delivery'; }
  if (x.cls === 'ISO') return x.note || ((x.job || {}).drop ? 'Dropping a clean empty ISO' : 'Collecting an ISO tank');
  if (x.cls === 'BOX') return 'Empty 20/40 ft box to the container yard';
  return '';
}
function bayCell(b) {
  const t = b.fault ? 'crit' : b.state === 'Free' ? 'idle' : 'run', on = isSel('bay', b.id);
  return h('button', { key: 'bay' + b.id, onClick: () => A.sel('bay', b.id), 'aria-pressed': on ? 'true' : 'false', title: `${b.id} · ${b.fault ? 'Blocked' : b.state}`, className: 'sh-cell', style: { minWidth: 0, height: 30, padding: 0, border: '1px solid ' + (on ? 'var(--acc)' : 'var(--line)'), background: t === 'idle' ? 'var(--surf)' : TSOFT[t], color: t === 'idle' ? 'var(--ink3)' : TINK[t], fontFamily: 'var(--fnum)', fontSize: 11, position: 'relative', overflow: 'hidden', cursor: 'pointer', boxShadow: on ? 'inset 0 0 0 1px var(--acc)' : 'none' } },
    span({ position: 'relative', zIndex: 1 }, b.id.replace(/^[A-Z]+-/, '')),
    b.state !== 'Free' && b.pct ? span({ position: 'absolute', left: 0, bottom: 0, height: 3, width: (c01(b.pct) * 100).toFixed(0) + '%', background: TC[t] }) : null);
}
const orderRisk = o => o.delivered == null && (o.eta ?? (Math.max(S.slot, o.appointment) + o.transit + 60)) > o.due;
const orderTone = o => o.delivered != null ? (o.inFull && o.onTime ? 'ok' : 'warn')
  : D.NOW > o.due || o.state === 'Unfilled' ? 'crit' : orderRisk(o) || o.short ? 'warn' : 'run';
const traceText = (o, q) => !q || [o.id, o.code, o.customer, o.contract, o.plate, o.truck, o.pack, o.pod, ...(o.sources || [])]
  .some(v => v && v.toLowerCase().includes(q)) || o.lots?.some(l => traceText(l, q));

function exportOrders(rows) {
  const header = ['Simulation', 'Order', 'Contract', 'Customer', 'Grade', 'Pack', 'Ordered units',
    'Ordered tonnes', 'Allocated units', 'Short tonnes', 'Truck', 'Plate', 'Bay', 'Status', 'Appointment WIB',
    'Gate-out WIB', 'Shipped tonnes', 'Promised WIB', 'ETA WIB', 'Delivered WIB', 'POD', 'OTIF',
    'Picked lots and units', 'Source references'];
  const stamp = m => m == null ? '' : D.tm(m, tz, { date: true, tz: false });
  const lines = rows.map(o => ['MLB model', o.id, o.contract, o.customer, o.code, o.pack, o.units, o.qty.toFixed(4),
    o.allocated, o.short?.toFixed(4), o.truck, o.plate, o.bay, o.state, stamp(o.appointment), stamp(o.gate),
    o.shipped.toFixed(4), stamp(o.due), stamp(o.eta), stamp(o.delivered), o.pod,
    o.delivered == null ? (o.due < S.slot ? 'Missed' : 'Pending') : o.onTime && o.inFull ? 'Met' : 'Missed',
    o.lots.map(l => l.id + ' × ' + l.units).join(' | '), [...new Set([...o.sources, ...o.lots.flatMap(l => l.sources)])].join(' | ')]);
  const cell = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
  const csv = [header, ...lines].map(row => row.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = 'MLB-orders-simulation.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function ordersTab() {
  const stats = S.orderStats, filter = ST.orderFilter || 'open', q = (ST.orderQuery || '').trim().toLowerCase();
  const rows = S.orders.filter(o => (filter === 'all' || (filter === 'open' ? o.delivered == null
    : filter === 'risk' ? orderRisk(o) || o.short || o.inFull === false : o.delivered != null)) && traceText(o, q));
  rows.sort((a, b) => (a.delivered != null) - (b.delivered != null) || (a.delivered == null ? a.due - b.due : b.delivered - a.delivered));
  const page = Math.min(ST.orderPage || 0, Math.max(0, Math.ceil(rows.length / 50) - 1));
  const matches = q ? HUB.lots().filter(l => traceText(l, q)) : [];
  const boxes = q ? S.boxes.filter(b => traceText(b, q)) : [];
  const opts = { onRow: o => A.sel('order', o.id), selected: o => isSel('order', o.id), key: o => o.id, sticky: true, scroll: true, minW: 910, max: 490, empty: 'No orders match these filters.' };
  const due = S.orders.filter(o => o.due <= S.slot && o.due > S.slot - 1440);
  const byContract = [...new Set(S.orders.map(o => o.contract))].sort().map(id => {
    const lines = due.filter(o => o.contract === id), all = S.orders.filter(o => o.contract === id);
    return { id, customer: all[0].customer, n: lines.length, met: lines.filter(o => o.inFull && o.onTime).length,
      open: all.filter(o => o.delivered == null).length, late: all.filter(o => o.delivered == null && o.due < S.slot).length };
  });
  const search = h('input', { type: 'search', value: ST.orderQuery || '', placeholder: 'Order, customer, lot, receipt or truck', 'aria-label': 'Search orders and lots',
    onChange: e => A.set({ orderQuery: e.target.value, orderFilter: 'all', orderPage: 0 }),
    style: { flex: '1 1 250px', minWidth: 0, width: '100%', maxWidth: 360, padding: '8px 10px', background: 'var(--surf)', color: 'var(--ink)', border: '1px solid var(--line)', fontSize: 13 } });
  return div({ display: 'flex', flexDirection: 'column', gap: 12 },
    grid(152, [
      kpi('On time and in full', PCT(stats.otif, 1), stats.met + ' of ' + stats.due + ' due in the past 24 h'),
      kpi('Open orders', D.fmt(stats.open), stats.transit + ' in transit'),
      kpi('Overdue', D.fmt(stats.late), 'past promised delivery', stats.late ? 'crit' : 'ok'),
      kpi('At risk', D.fmt(stats.risk), 'ETA after promise', stats.risk ? 'warn' : 'ok'),
      kpi('Short or unfilled', D.fmt(stats.short), 'this simulation run', stats.short ? 'warn' : 'ok'),
    ]),
    section('Road orders', note('Simulated distributor contracts · WIB'), [
      div({ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }, search,
        seg([['open', 'Open'], ['risk', 'Exceptions'], ['done', 'Delivered'], ['all', 'All']], filter, v => A.set({ orderFilter: v, orderPage: 0 }), 'Order status'),
        rows.length ? btn('Export ' + D.fmt(rows.length) + ' orders', () => exportOrders(rows)) : null),
      table([
        { label: 'Sales order', w: '122px', f: o => o.id, mono: true },
        { label: 'Customer', w: 'minmax(140px,1.5fr)', f: o => o.customer },
        { label: 'Grade · pack', w: 'minmax(160px,1.7fr)', f: o => o.code + ' · ' + o.pack },
        { label: 'Ordered', w: '80px', align: 'right', f: o => T0(o.qty, 2), mono: true },
        { label: 'Promised', w: '106px', f: o => D.tm(o.due, tz, { tz: false }), mono: true },
        { label: 'ETA / received', w: '110px', f: o => D.tm(o.delivered ?? o.eta, tz, { tz: false }) || '—', mono: true },
        { label: 'Status', w: '136px', f: o => chip(o.short > 0 && o.state === 'Scheduled' ? 'Stock short' : o.state, orderTone(o)) },
      ], rows.slice(50 * page, 50 * page + 50), opts),
      div({ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
        note(rows.length ? (page * 50 + 1) + '–' + Math.min(rows.length, (page + 1) * 50) + ' of ' + rows.length : '0 orders'),
        page ? btn('Previous', () => A.set({ orderPage: page - 1 })) : null,
        rows.length > (page + 1) * 50 ? btn('Next', () => A.set({ orderPage: page + 1 })) : null),
      para('Select a row for its lot history and simulated proof of delivery. Before departure the risk estimate allows one hour for loading and gate checks.'),
    ]),
    q ? section('Stock and containers matching this search', note(matches.length + ' stored lots · ' + boxes.length + ' recent containers'), [
      table([
        { label: 'Lot', w: 'minmax(152px,1fr)', f: l => l.id, mono: true },
        { label: 'Grade', w: 'minmax(108px,1fr)', f: l => l.code },
        { label: 'Format', w: 'minmax(110px,1fr)', f: l => HUB.info.PACKS[l.pack]?.[0] || l.pack },
        { label: 'Units', w: '86px', f: l => D.fmt(l.units), align: 'right' },
        { label: 'Origin', w: '112px', f: l => l.external ? 'Cross-dock' : 'Plant' },
      ], matches, { minW: 640, scroll: true, max: 245, empty: 'No matching on-hand lots.', onRow: l => A.set({ orderQuery: l.id, orderFilter: 'all', orderPage: 0 }) }),
      boxes.length ? div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...boxes.map(b => btn(b.id, () => A.sel('box', b.id)))) : null,
      para('Commingled stock includes all known contributing receipts. Opening balances have no earlier lot history.'),
    ]) : null,
    section('Contract performance', note('Customer delivery promises due in the past 24 hours'), [table([
      { label: 'Contract', w: '86px', f: c => c.id },
      { label: 'Customer', w: 'minmax(160px,2fr)', f: c => c.customer },
      { label: 'Open', w: '74px', f: c => String(c.open), align: 'right' },
      { label: 'Overdue', w: '78px', f: c => String(c.late), align: 'right' },
      { label: 'Met / due', w: '112px', f: c => c.met + ' / ' + c.n, align: 'right' },
      { label: 'OTIF', w: '88px', f: c => PCT(c.n ? c.met / c.n : null, 1), align: 'right' },
    ], byContract, { minW: 660, scroll: true, onRow: c => A.set({ orderQuery: c.customer, orderFilter: 'all', orderPage: 0 }) })]));
}

function showTrace(id) {
  A.close(); A.tab('orders', { orderQuery: id, orderFilter: 'all', orderPage: 0 });
}
function traceLinks(ids) {
  return div({ display: 'flex', flexWrap: 'wrap', gap: '6px 12px' }, ...[...new Set(ids)].map(id => {
    const batch = S.batches.find(b => b.id === id), sample = S.samples.find(s => s.id === id);
    if (batch || sample) return link(id, () => A.sel(batch ? 'batch' : 'sample', id));
    return span({ fontSize: 12, overflowWrap: 'anywhere', color: 'var(--ink2)' }, id);
  }));
}
function dOrder(o) {
  const x = S.trucks.find(t => t.id === o.truck), k = GRD(o.code);
  const active = S.lines.filter(l => l.wo && l.wo.sku === o.sku);
  const qty = o.units ? D.fmt(o.units) + ' × ' + o.pack : 'Bulk';
  return [
    dl([['Contract', o.contract], ['Customer', o.customer, { f: 'sans', wrap: true }],
      ['Grade', k ? link(k.label, () => A.sel('grade', o.code)) : shortOf(o.code), { f: 'sans', wrap: true }],
      ['Quantity', qty, { f: 'sans', wrap: true }], ['Ordered', T0(o.qty, 3)],
      o.allocated != null ? ['Allocated packs', D.fmt(o.allocated) + ' / ' + D.fmt(o.units)] : null,
      ['Dispatched', o.gate != null ? T0(o.shipped, 3) : 'Awaiting gate-out'],
      o.short ? ['Shortfall', T0(o.short, 3)] : null, ['Delivery due', TM(o.due)],
      ['Status', chip(o.state, orderTone(o))], ['Booking attempts', String(o.attempts)],
      ['Truck', x ? link(o.plate, () => A.sel('truck', x.id)) : o.plate || 'Rebooking']]),
    o.short ? para('Dispatch is waiting for the ordered grade and pack. The original promise stays in effect when a truck is rebooked.') : null,
    o.short && o.sku != null ? sub('Filling schedule', active.length ? dl(active.map(l => [l.id, link(l.wo.id + ' · ' + TM(l.wo.eta), () => A.sel('line', l.id))])) :
      para('No matching work order is running. Review released product, packaging and demand before confirming the next slot.')) : null,
    sub('Movement', dl([['Order booked', TM(o.at)], ['Appointment', TM(o.appointment)], ['Picked', TM(o.picked)], ['Loading finished', TM(o.loaded)],
      ['Gate-out', TM(o.gate)], ['Estimated arrival', TM(o.eta)], ['Delivered', TM(o.delivered)], ['Simulated POD', o.pod],
      o.delivered != null ? ['On time and in full', o.onTime && o.inFull ? 'Yes' : 'No'] : null])),
    o.lots.length ? sub('Picked lots', ...o.lots.map(l => div({ key: l.id, padding: '8px 0', borderTop: '1px solid var(--line2)' },
      ctx.embed ? note(l.id) : link(l.id, () => showTrace(l.id)),
      para(D.fmt(l.units) + ' units · ' + (l.external ? 'Cross-dock' : 'Plant')), traceLinks(l.sources)))) : null,
    o.sources.length ? sub('Source lots', traceLinks(o.sources)) : null,
  ];
}

function whTab() {
  const K = S.kpi, W = S.warehouse, G_ = S.gate, X = S.today, tf = ST.tf || 'all';
  const on = S.trucks.filter(x => x.state !== 'Gone');
  const tr = (tf === 'all' ? on : on.filter(x => x.cls === tf)).sort((a, b) => a.arr - b.arr);
  const ta = c => K.ta[c] ? `${HRS(K.ta[c].avg)} avg · ${HRS(K.ta[c].p90)} P90 · ${K.ta[c].n} trucks` : 'no trucks out yet today';
  const zones = [['PKG', 'Packaged dispatch docks', 'D-01..64'], ['STF', 'Container stuffing', 'CS-01..28'], ['BLK', 'Bulk tanker loading', 'BT-01..12'], ['MAT', 'Materials receiving', 'RC-01..24'], ['UNL', 'Tanker & ISO discharge', 'UL-01..12']];
  const store = (label, z, cover, tgt) => div({ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 },
    div({ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, minWidth: 0 }, span({ ...ell, fontWeight: 500 }, label), span({ fontFamily: 'var(--fnum)', flex: 'none' }, `${D.fmt(z.occ)} / ${D.fmt(z.cap)} pallets`)),
    bar(z.pct, z.pct >= .88 ? 'var(--warn)' : 'var(--ink3)', 10),
    div({ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: 'var(--ink3)', flexWrap: 'wrap' }, span({}, `${PCT(z.pct)} full`), span({}, `cover ${DAYS(cover)} · target ${tgt} d`)));
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [
      kpi('High-bay store', PCT(K.wh.hbw), `${D.fmt(W.hbw.occ)} pallets · ${DAYS(K.wh.coverHBW)}`, K.wh.hbw >= .88 ? 'warn' : null),
      kpi('Drum & IBC store', PCT(K.wh.drm), `${D.fmt(W.drm.occ)} pallets · ${DAYS(K.wh.coverDRM)}`, K.wh.drm >= .88 ? 'warn' : null),
      kpi('Gate queue', String(G_.queue), `${G_.onSite} trucks on site · park ${G_.park.occ}/220`, G_.queue >= 20 ? 'warn' : null),
      kpi('Trucks today', String(X.trucksIn), `${X.trucksOut} out · ${D.fmt(X.palOut)} pallets picked`),
      kpi('Packaged turnaround', K.ta.PKG ? HRS(K.ta.PKG.avg) : '—', K.ta.PKG ? `P90 ${HRS(K.ta.PKG.p90)}` : 'no trucks out yet', K.ta.PKG && K.ta.PKG.avg > 240 ? 'warn' : null),
      kpi('Boxes stuffed today', String(X.boxes), `${K.stuffing.inWork} in work · plan ≈ ${K.stuffing.plan}/d`),
    ], 8),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      section('Stores', note('automated high-bay with 10 stacker cranes; block-stacked drum and IBC store'), [
        store('High-bay store · small packs and pails', W.hbw, K.wh.coverHBW, 8), store('Drum & IBC store', W.drm, K.wh.coverDRM, 4.8),
        div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...W.cranes.map(c => chipBtn(`${c.id} ${c.fault ? 'Fault' : 'OK'}`, c.fault ? 'crit' : 'ok', () => A.sel('sc', c.id), isSel('sc', c.id), `Stacker crane ${c.id}`))),
      ], { key: 'stores' }),
      section('Gate', note('6 in-lanes, 6 out-lanes, 8 weighbridges, 220-truck park'), [
        kv('Queue outside', `${G_.queue} trucks`, { color: G_.queue >= 20 ? 'var(--warnInk)' : 'var(--ink)' }), kv('In the park', `${G_.park.occ} of 220`), kv('On site', `${G_.onSite} trucks`),
        kv('Gate system', G_.outage ? 'Outage · manual check-in' : 'Normal', { f: 'sans', color: G_.outage ? 'var(--warnInk)' : 'var(--ink)' }),
        kv('Turnaround · packaged', ta('PKG'), { f: 'sans' }), kv('Turnaround · bulk', ta('BLK'), { f: 'sans' }), kv('Turnaround · cross-dock', ta('XDK'), { f: 'sans' }), kv('Turnaround · materials', ta('MAT'), { f: 'sans' }), kv('Turnaround · discharge', ta('UNL'), { f: 'sans', last: true }),
      ], { key: 'gate' })),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      trend('Store fill, last 48 h', [{ key: 'whHBW', label: 'High-bay store', color: 'var(--acc)' }, { key: 'whDRM', label: 'Drum & IBC store', color: 'oklch(0.62 0.10 60)' }], { hours: 48, unit: '%', y1: 100, sub: '% of pallet places' }),
      trend('Trucks, last 24 h', [{ key: 'onSite', label: 'On site', color: 'var(--acc)' }, { key: 'gateQ', label: 'Queue at the gate', color: 'var(--warn)' }, { key: 'docksPKG', label: 'Docks in use', color: 'var(--ink3)' }], { unit: 'trucks', sub: 'count' })),
    section('Truck bays · 140', note('press a bay for the truck or box in it'), zones.map(([cls, label, ids]) => {
      const list = S.bays.filter(b => b.cls === cls), busy = list.filter(b => b.state !== 'Free').length;
      return div({ key: 'z' + cls, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 },
        div({ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, minWidth: 0, flexWrap: 'wrap' }, span({ fontWeight: 500 }, label), span({ color: 'var(--ink3)', fontFamily: 'var(--fnum)' }, `${ids} · ${busy}/${list.length} in use`)),
        div({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${ctx.mobile ? 34 : 38}px, 1fr))`, gap: 4, minWidth: 0 }, ...list.map(bayCell)));
    }), { key: 'bays' }),
    section('Trucks on site', seg([['all', 'All'], ['PKG', 'Packaged'], ['XDK', 'Cross-dock'], ['BLK', 'Bulk'], ['MAT', 'Materials'], ['UNL', 'Discharge'], ['ISO', 'ISO']], tf, x => A.set({ tf: x }), 'Truck filter'), [table([
      { label: 'Plate', w: '104px', f: x => x.plate, mono: true },
      { label: 'Haulier', w: 'minmax(140px,1.3fr)', f: x => x.carrier.replace(/^PT /, '') },
      { label: 'Type', w: '96px', f: x => truckType(x) },
      { label: 'Cargo', w: 'minmax(170px,1.8fr)', f: x => cargoOf(x) },
      { label: 'Bay', w: '62px', f: x => x.bay || '—', mono: true },
      { label: 'On site', w: '84px', f: x => D.dur(D.NOW - x.arr), mono: true, align: 'right' },
      { label: 'State', w: '112px', f: x => chip(x.state, truckTone(x)) },
    ], tr, { onRow: x => A.sel('truck', x.id), selected: x => isSel('truck', x.id), key: x => x.id, scroll: true, minW: 860, max: 460, sticky: true, empty: 'No trucks of this type on site.' })], { key: 'trucks', pad: 0 }),
    section('Containers stuffed for rail and feeder', note(`${S.rail.icy.dryEmpty} dry empties in the container yard`), [table([
      { label: 'Container', w: '132px', f: x => x.id, mono: true },
      { label: 'Size', w: '56px', f: x => x.size, mono: true },
      { label: 'For', w: '70px', f: x => ({ JKT: 'Jakarta', SUB: 'Surabaya', FDR: 'Feeder' })[x.dest] || x.dest },
      { label: 'Pallets', w: '70px', f: x => String(x.pallets), mono: true, align: 'right' },
      { label: 'Tonnes', w: '70px', f: x => D.fmt(x.t, 1), mono: true, align: 'right' },
      { label: 'Bay', w: '62px', f: x => x.bay, mono: true },
      { label: 'State', w: 'minmax(120px,1fr)', f: x => chip(x.state === 'Staged' ? `Staged ${hh(x.staged)}` : `Stuffing · ready ${hh(x.until)}`, x.state === 'Staged' ? 'ok' : 'run') },
    ], S.boxes.slice(0, 40), { onRow: x => A.sel('box', x.id), selected: x => isSel('box', x.id), key: x => x.id, scroll: true, minW: 640, max: 360, sticky: true, empty: 'No containers stuffed yet.' })], { key: 'boxes', pad: 0 }));
}

// ── ISO station, yard and rail ──
const ISO_CAT = { EC: ['Clean empty', 'oklch(0.80 0.03 230)'], ED: ['Dirty empty, to wash', 'oklch(0.70 0.07 60)'], FO: ['Full, outbound', 'oklch(0.58 0.12 150)'], IF: ['Inbound full', 'oklch(0.58 0.12 280)'], ER: ['Empty, to return', 'oklch(0.72 0.02 260)'], RP: ['Repair', 'oklch(0.60 0.15 25)'] };
const craneTone = c => c.fault ? 'crit' : c.pm ? 'off' : c.iso ? 'run' : 'idle';
function isoCraneTile(c) {
  const x = c.iso, fr = x ? (c.op === 'fill' ? c01(x.t / Math.max(1, c.target || 20)) : c.step === 'Discharging' ? c01(1 - x.t / 21) : null) : null;
  return tile({ key: 'ic' + c.id, id: c.id, state: c.fault ? 'Fault' : c.step || 'Free', tone: craneTone(c), sw: x && x.code ? sw(famColor(x.code), !GRD(x.code)) : null,
    line1: x ? `${c.op === 'fill' ? 'Fill' : 'Discharge'} · ${shortOf(x.code)}` : `Bay ${c.bay}`, line2: x ? `${x.id} · ${T0(x.t, 1)}` : c.role, frac: fr, on: isSel('crane', c.id), onClick: () => A.sel('crane', c.id) });
}
// why an inbound full ISO tank is still in the yard
function isoInbound(x) {
  if (!x.qcOK) return 'Receipt sample in test';
  if (D.NOW < x.heatUntil) return `Heating to ${hh(x.heatUntil)}`;
  const C = HUB.info.COMP[x.code], add = C && C.kind === 'additive', ks = [...S._tanks.BOT, ...S._tanks.ADD].filter(k => k.code === x.code && k.state !== 'QC hold');
  if (!ks.length) return 'Ready to discharge';
  const room = Math.max(...ks.map(k => k.moc - k.vol)) * (C ? C.dens / 1000 : .88);
  if (add && Math.min(...ks.map(k => k.vol / k.moc)) > .55) return 'Rolling stock · tank above 55 %';
  return room < x.t + 2 ? 'Waiting for tank room' : 'Ready · next free crane';
}
function yardMap() {
  const bySlot = {}; S.isos.forEach(x => { if (x.slot >= 0) bySlot[x.slot] = x; });
  const P2 = PAL[ctx.theme === 'dark' ? 'dark' : 'light'], kids = [], cw = 15, ch = 9, gap = 1;
  ['Y-A', 'Y-B', 'Y-C', 'Y-D', 'Y-E'].forEach((bl, bi) => {
    const y0 = 8 + bi * 50; kids.push(h('text', { key: 't' + bl, x: 0, y: y0 + 20, style: { fontSize: 11, fill: P2.mute, fontFamily: 'var(--fnum)' } }, bl));
    for (let i = 0; i < 50; i++) {
      const slot = bi * 50 + i, x = bySlot[slot], row = i >> 1, tier = i % 2, heat = slot >= 150 && slot < 180, on = x ? isSel('iso', x.id) : isSel('slot', String(slot));
      kids.push(h('rect', { key: 's' + slot, x: 34 + row * (cw + gap), y: y0 + tier * (ch + 3), width: cw, height: ch, className: 'sh-slot', onClick: () => x ? A.sel('iso', x.id) : A.sel('slot', String(slot)),
        style: { fill: x ? ISO_CAT[x.cat][1] : P2.tank, stroke: on ? P2.sel : heat ? 'var(--warn)' : P2.tankBd, strokeWidth: on ? 2 : heat ? 1 : .5, cursor: 'pointer' } },
        h('title', null, x ? `${x.id} · ${x.type || 'T11'} · ${ISO_CAT[x.cat][0]}${x.code ? ' · ' + shortOf(x.code) : ''} · ${x.loc}` : `${bl} slot ${row + 1}/${tier + 1} · free${heat ? ' · steam heating point' : ''}`)));
    }
  });
  return h('svg', { viewBox: '0 0 440 254', width: '100%', role: 'img', 'aria-label': `ISO yard, ${S.iso.occ} of 250 slots occupied`, style: { display: 'block', maxWidth: 760 } }, ...kids);
}
function isoTab() {
  const K = S.kpi, Y = S.iso, icy = S.rail.icy, iv = ST.iv || 'IF';
  const inYard = S.isos.filter(x => iv === 'all' ? true : x.cat === iv).sort((a, b) => (a.slot < 0) - (b.slot < 0) || a.since - b.since);
  const trains = S.trains.filter(t => t.state !== 'Departed' || t.atd > D.NOW - 720).sort((a, b) => (a.ata || a.eta) - (b.ata || b.eta));
  const svc = { JKT: 'Jakarta liner', SUB: 'Surabaya liner', ISO: 'Base-oil ISO shuttle' };
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [
      kpi('ISO yard', `${Y.occ}/250`, Object.entries(Y.byCat).map(([c, n]) => `${c} ${n}`).join(' · '), Y.occ >= 225 ? 'warn' : null),
      kpi('ISO fills today', String(K.iso.fills), `plan ≈ ${Math.round(K.iso.fillPlan)} per day`),
      kpi('ISO discharges today', String(K.iso.disch), `${S.isos.filter(x => x.cat === 'IF').length} full inbound waiting`),
      kpi('Cranes working', `${K.iso.busy}/18`, `${Y.orders.length} fill orders open`, 'run'),
      kpi('Heating points', `${Y.heatUsed}/30`, 'Y-D steam points'),
      kpi('Rail moves today', D.fmt(K.rail.movesToday), `${D.fmt(K.rail.movesHour)} moves/h now`),
      kpi('ISO turnaround P90', HRS(K.iso.dwellP90), K.iso.exited + ' hand-offs in 24 h'),
      kpi('Beyond free time', D.fmt(K.iso.overFree), HRS(K.iso.excessMins) + ' excess dwell', K.iso.overFree ? 'warn' : 'ok'),
    ], 8),
    section('Next ISO returns and collections', note('Simulated free time by arrival mode · road 24 h, rail 48 h, sea 72 h'), [table([
      { label: 'ISO tank', w: '138px', f: x => x.id, mono: true },
      { label: 'Location', w: 'minmax(125px,1fr)', f: x => x.loc },
      { label: 'State', w: 'minmax(136px,1fr)', f: x => ISO_CAT[x.cat]?.[0] || x.cat },
      { label: 'Yard dwell', w: '94px', f: x => HRS(D.NOW - x.arrived), align: 'right' },
      { label: 'Free until', w: '136px', f: x => TM(x.freeUntil), mono: true },
      { label: 'Time left', w: '100px', f: x => x.freeUntil < D.NOW ? chip(HRS(D.NOW - x.freeUntil) + ' late', 'warn') : HRS(x.freeUntil - D.NOW) },
    ], S.isos.filter(x => x.freeUntil <= D.NOW + 720).sort((a,b) => a.freeUntil - b.freeUntil),
    { onRow: x => A.sel('iso', x.id), key: x => x.id, scroll: true, minW: 822, max: 240, empty: 'No free-time limits within 12 hours.' })]),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      trend('ISO yard, last 48 h', [{ key: 'isoOcc', label: 'Tanks in the yard', color: 'var(--acc)' }], { hours: 48, unit: 'tanks', y1: 250, sub: 'of 250 slots' }),
      trend('Rail crane moves per hour, last 48 h', [{ key: 'railMoves', label: 'Moves', color: 'oklch(0.58 0.09 250)', mul: 4, smooth: 4 }], { hours: 48, unit: 'moves/h', sub: '4 rail-mounted gantries' })),
    section('ISO station · 18 positions', note('A base-oil discharge & mineral fill · B mineral & synthetic fill · C heated additive discharge & heavy fill · D clean, food-grade & PAG fill'), [grid(196, S.isoCranes.map(isoCraneTile), 8)], { key: 'cranes' }),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1.25fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      section('ISO yard · 5 blocks × 25 rows × 2 tiers', note('SJIU T11 tanks · press a tank'), [
        div({ overflowX: 'auto', minWidth: 0 }, div({ minWidth: 420 }, yardMap())),
        div({ display: 'flex', gap: '6px 14px', flexWrap: 'wrap', fontSize: 12 }, ...Object.entries(ISO_CAT).map(([c, [label, col]]) => span({ display: 'inline-flex', alignItems: 'center', gap: 5 }, span({ width: 10, height: 10, background: col, display: 'inline-block' }), `${label} ${Y.byCat[c] || 0}`)), span({ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ink3)' }, span({ width: 10, height: 10, border: '1px solid var(--warn)', display: 'inline-block' }), 'Steam heating point')),
        div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...Y.wash.map(w => chipBtn(`${w.id} ${w.iso ? 'washing ' + w.iso.id : 'free'}`, w.iso ? 'run' : 'idle', () => A.sel('wash', w.id), isSel('wash', w.id), `Wash bay ${w.id}`)), Y.divert ? chip(`${Y.divert} diverted to the depot`, 'warn') : null),
      ], { key: 'yard' }),
      section('Fill orders', note(`${Y.orders.length} waiting for a crane`), [table([
        { label: 'Order', w: '104px', f: o => o.id.replace('ISO-ORD-', 'ORD '), mono: true },
        { label: 'Grade', w: 'minmax(130px,1.5fr)', f: o => [sw(famColor(o.code)), span({ ...ell }, shortOf(o.code))] },
        { label: 'Leaves by', w: '64px', f: o => ({ road: 'Road', rail: 'Rail', sea: 'Feeder' })[o.mode] },
        { label: 'Due', w: '96px', f: o => D.tm(o.due, tz, { tz: false }), mono: true, align: 'right', color: o => o.due - D.NOW < 360 ? 'var(--warnInk)' : 'var(--ink)' },
      ], Y.orders.slice().sort((a, b) => a.due - b.due), { onRow: o => A.sel('grade', o.code), key: o => o.id, scroll: true, minW: 420, max: 360, sticky: true, empty: 'Every fill order has a crane.' })], { key: 'orders', pad: 0 })),
    section('ISO tanks', seg([['IF', 'Inbound full'], ['FO', 'Full outbound'], ['EC', 'Clean empty'], ['ED', 'To wash'], ['ER', 'To return'], ['RP', 'Repair'], ['all', 'All']], iv, x => A.set({ iv: x }), 'ISO filter'), [table([
      { label: 'Tank', w: '128px', f: x => x.id, mono: true },
      { label: 'Type', w: '48px', f: x => x.type || 'T11', mono: true },
      { label: 'Category', w: 'minmax(120px,1fr)', f: x => [span({ width: 9, height: 9, display: 'inline-block', background: ISO_CAT[x.cat][1], flex: 'none' }), span({ ...ell }, ISO_CAT[x.cat][0])] },
      { label: 'Product', w: 'minmax(140px,1.4fr)', f: x => x.code ? shortOf(x.code) : '—' },
      { label: 'Tonnes', w: '66px', f: x => x.t ? D.fmt(x.t, 1) : '—', mono: true, align: 'right' },
      { label: 'Location', w: '128px', f: x => x.loc || '—', mono: true },
      { label: 'Status', w: 'minmax(150px,1.3fr)', f: x => x.cat === 'IF' ? isoInbound(x) : x.cat === 'FO' ? `${({ road: 'Road', rail: 'Rail', sea: 'Feeder' })[x.mode] || ''} · due ${hh(x.due)}` : x.cat === 'RP' ? (x.repairUntil ? `Back ${hh(x.repairUntil)}` : 'Repair') : '—' },
    ], inYard, { onRow: x => A.sel('iso', x.id), selected: x => isSel('iso', x.id), key: x => x.id, scroll: true, minW: 820, max: 420, sticky: true, empty: 'No ISO tanks in this category.' })], { key: 'isos', pad: 0 }),
    div({ display: 'grid', gridTemplateColumns: ctx.tablet ? 'minmax(0,1fr)' : 'minmax(0,1.4fr) minmax(0,1fr)', gap: 12, minWidth: 0 },
      section('Trains', note('every day · SUB liners 01:00, 09:00, 17:00 · JKT liners 03:30, 11:30, 19:30 · ISO shuttle 21:00'), [table([
        { label: 'Train', w: '78px', f: t => t.id, mono: true },
        { label: 'Service', w: 'minmax(130px,1.3fr)', f: t => svc[t.service] || t.name },
        { label: 'Due', w: '96px', f: t => hh(t.ata || t.eta), mono: true, color: t => t.eta - t.sched > 120 && !t.ata ? 'var(--warnInk)' : 'var(--ink)' },
        { label: 'Track', w: '56px', f: t => t.track || '—', mono: true },
        { label: 'Moves', w: '72px', f: t => t.moves ? `${Math.round(t.done)}/${t.moves}` : '—', mono: true, align: 'right' },
        { label: 'State', w: 'minmax(110px,1fr)', f: t => chip(t.state, t.state === 'Working' ? 'run' : t.state === 'Cancelled' ? 'off' : t.state === 'Departed' ? 'ok' : t.state === 'Expected' && t.eta - t.sched > 120 ? 'warn' : tone(t.state)) },
      ], trains, { onRow: t => A.sel('train', t.id), selected: t => isSel('train', t.id), key: t => t.id, scroll: true, minW: 600 })], { key: 'trains', pad: 0 }),
      section('Rail cranes & container yard', null, [
        grid(150, S.rail.cranes.map(c => tile({ key: 'rmg' + c.id, id: c.id, state: c.fault ? 'Fault' : c.state, tone: c.fault ? 'crit' : c.state === 'Working' ? 'run' : 'idle', line1: c.train ? `On ${c.train}` : 'Rail-mounted gantry', line2: `${D.fmt(c.movesToday)} moves today`, on: isSel('rmg', c.id), onClick: () => A.sel('rmg', c.id) })), 8),
        kv('Dry empties', `${icy.dryEmpty} boxes`), kv('Stuffed, staged', `JKT ${icy.full.JKT} · SUB ${icy.full.SUB} · feeder ${icy.full.FDR}`), kv('ISO tanks staged', String(S.isos.filter(x => /^ICY/.test(x.loc)).length)), kv('Yard use', `${icy.teu} of ${icy.cap} TEU`, { last: true }),
      ], { key: 'rmg' })));
}

// ── quality laboratory ──
const smpTone = x => x.status === 'Passed' ? 'ok' : x.status === 'Failed' ? 'crit' : x.status === 'In test' ? 'run' : x.status === 'Retained' ? 'off' : D.NOW - x.at > 120 ? 'warn' : 'idle';
function labTab() {
  const K = S.kpi, Lb = S.lab, lf = ST.lf || 'open';
  let rows = S.samples;
  if (lf === 'open') rows = rows.filter(x => x.status === 'Queued' || x.status === 'In test');
  else if (lf === 'rel') rows = rows.filter(x => x.type === 'Release' || x.type === 'Grease');
  else if (lf === 'rec') rows = rows.filter(x => x.type === 'Receipt' || x.type === 'Vessel parcel');
  else if (lf === 'fail') rows = rows.filter(x => x.status === 'Failed');
  const holds = [...S._tanks.FPT.filter(k => k.state === 'QC hold' || k.state === 'Adjusting' || k.state === 'On hold' || k.q === 'On hold'), ...S._tanks.BOT.filter(k => k.state === 'QC hold'), ...S._tanks.ADD.filter(k => k.state === 'QC hold')];
  const hop = S.grease.hoppers.filter(hp => hp.code && hp.q !== 'Released');
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [
      kpi('Queued', String(K.lab.queue), 'in-process first, then release, then receipt', K.lab.queue > 20 ? 'warn' : null),
      kpi('In test', `${K.lab.inTest}/${Lb.cap}`, 'parallel test streams', 'run'),
      kpi('Completed today', String(K.lab.done || 0), `${K.lab.samples} samples logged`),
      kpi('Turnaround', HRS(K.lab.tatAvg), `P90 ${HRS(K.lab.tatP90)}`),
      kpi('On time', K.lab.onTime == null ? '—' : PCT(K.lab.onTime), 'within 5 h · turbine oils 9 h', K.lab.onTime != null && K.lab.onTime < .9 ? 'warn' : null),
      kpi('Right first time', K.blend.rft == null ? '—' : PCT(K.blend.rft, 1), 'initial release and grease tests only', K.blend.rft != null && K.blend.rft < .95 ? 'warn' : null),
    ], 8),
    section('Quality investigations', note('Release requires a passing result on a linked sample'), [
      table([
        { label: 'Source', w: '100px', f: c => c.asset },
        { label: 'First test', w: '144px', f: c => c.id },
        { label: 'Finding', w: 'minmax(120px,1fr)', f: c => c.history[0].prop },
        { label: 'Disposition', w: 'minmax(162px,1fr)', f: c => c.history.at(-1).remedy },
        { label: 'Next sample', w: '134px', f: c => c.next != null ? TM(c.next) : c.sample || '—' },
        { label: 'Status', w: '148px', f: c => chip(c.state, c.closed == null ? 'warn' : 'ok') },
      ], S.qaCases, { key: c => c.id, minW: 890, max: 260, scroll: true, empty: 'No investigations this run.', onRow: c => A.sel('qa', c.id) }),
    ]),
    trend('Samples in the lab, last 24 h', [{ key: 'labQ', label: 'Queued and in test', color: 'var(--acc)' }], { unit: 'samples', sub: '24 parallel test streams', wide: true }),
    section('Instruments', note('an instrument out of service slows the tests that need it'), [div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...Lb.instruments.map(x => chipBtn(`${x.label} · ${x.n - x.down}/${x.n}${x.down ? ' · back ' + hh(x.until) : ''}`, x.down ? 'warn' : 'ok', () => A.sel('instr', x.id), isSel('instr', x.id), `${x.label}: ${x.n} units`)))], { key: 'inst' }),
    section('Awaiting release', note(`${holds.length} tanks and ${hop.length} hoppers held for results`), [holds.length || hop.length ? table([
      { label: 'Where', w: '72px', f: r => r.id, mono: true },
      { label: 'Product', w: 'minmax(150px,1.6fr)', f: r => [sw(famColor(r.code), !GRD(r.code)), span({ ...ell }, (GRD(r.code) || HUB.info.COMP[r.code] || {}).label || r.code)] },
      { label: 'Quantity', w: '96px', f: r => r.size ? T0(r.t, 1) : KL(Math.max(0, r.vol - r.heel)), mono: true, align: 'right' },
      { label: 'Batch', w: '132px', f: r => (r.batch || '—').replace('BLD-MLB-', ''), mono: true },
      { label: 'Held since', w: '86px', f: r => hh(r.since), mono: true },
      { label: 'State', w: 'minmax(130px,1fr)', f: r => r.size ? chip(r.q === 'Awaiting test results' ? 'In test' : r.q, r.q === 'On hold' ? 'crit' : 'warn') : chip(r.state === 'Adjusting' ? 'Adjusting · re-test' : r.q === 'On hold' ? 'On hold' : 'Awaiting results', r.state === 'Adjusting' || r.q === 'On hold' ? 'crit' : 'warn') },
    ], [...holds, ...hop], { onRow: r => r.size ? A.sel('hopper', r.id) : A.sel('tank', r.id), selected: r => isSel(r.size ? 'hopper' : 'tank', r.id), key: r => r.id, scroll: true, minW: 700, max: 320, sticky: true }) : empty('Nothing is held for results.')], { key: 'holds', pad: holds.length || hop.length ? 0 : undefined }),
    section('Samples', seg([['open', 'Open'], ['rel', 'Release'], ['rec', 'Receipt'], ['fail', 'Failed'], ['all', 'All']], lf, x => A.set({ lf: x }), 'Sample filter'), [table([
      { label: 'Sample', w: '112px', f: x => x.id.replace('S-MLB-', ''), mono: true },
      { label: 'Type', w: '92px', f: x => x.type },
      { label: 'Product', w: 'minmax(140px,1.5fr)', f: x => [sw(famColor(x.code), !GRD(x.code)), span({ ...ell }, shortOf(x.code))] },
      { label: 'Batch / source', w: 'minmax(120px,1.1fr)', f: x => String(x.batch || x.src || '—').replace('BLD-MLB-', '') },
      { label: 'Taken', w: '70px', f: x => hh(x.at), mono: true },
      { label: 'Result due', w: '84px', f: x => x.done ? hh(x.done) : x.due ? hh(x.due) : '—', mono: true },
      { label: 'Status', w: '104px', f: x => chip(x.status, smpTone(x)) },
    ], rows.slice(0, 160), { onRow: x => A.sel('sample', x.id), selected: x => isSel('sample', x.id), key: x => x.id, scroll: true, minW: 760, max: 520, sticky: true, empty: 'No samples in this view.' })], { key: 'smp', pad: 0 }));
}

// ── products ──
function productsTab() {
  const q = (ST.q || '').trim().toLowerCase(), pf = ST.pf || 'all', ps = ST.ps || 'cover';
  const FAM = HUB.info.FAMILIES;
  const allRows = HUB.info.GRADES.map(G => ({ G, st: HUB.gradeStock(G.code) }));
  let rows = allRows;
  if (pf !== 'all') rows = rows.filter(r => r.G.P.fam === pf);
  if (q) rows = rows.filter(r => (r.G.label + ' ' + r.G.code + ' ' + r.G.short + ' ' + FAM[r.G.P.fam].name).toLowerCase().includes(q));
  const cov = r => r.st && r.st.cover != null ? r.st.cover : 999;
  rows.sort(ps === 'name' ? (a, b) => a.G.label.localeCompare(b.G.label) : ps === 'demand' ? (a, b) => (b.G.d || 0) - (a.G.d || 0) : (a, b) => cov(a) - cov(b));
  const famBtns = [['all', 'All families'], ...Object.entries(FAM).map(([k2, F]) => [k2, F.name])];
  const low = allRows.filter(r => r.st && r.st.cover != null && r.G.d > 1 && r.st.cover < 2).length;
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    grid(160, [kpi('Products', '84', '13 families'), kpi('Grades', '169', `${HUB.info.GRADES.filter(G => G.runner).length} runners with dedicated tanks`), kpi('Released finished stock', T0(S.kpi.fin.rel), `${DAYS(S.kpi.fin.days)} of liquid demand`), kpi('In quality hold', T0(S.kpi.fin.qc), 'tanks awaiting release'), kpi('Grades under 2 days', String(low), 'released + warehouse cover', low > 6 ? 'warn' : null)], 8),
    section('Grades', div({ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 },
      h('input', { type: 'search', value: ST.q || '', onChange: e => A.set({ q: e.target.value }), placeholder: 'Search products and grades', 'aria-label': 'Search products and grades', style: { height: 30, width: 230, maxWidth: '100%', padding: '0 9px', border: '1px solid var(--line)', background: 'var(--surf)', color: 'var(--ink)', fontSize: 12.5, minWidth: 0 } }),
      h('select', { value: pf, onChange: e => A.set({ pf: e.target.value }), 'aria-label': 'Product family', style: { height: 30, maxWidth: 230, padding: '0 6px', border: '1px solid var(--line)', background: 'var(--surf)', color: 'var(--ink)', fontSize: 12.5, minWidth: 0 } }, ...famBtns.map(([id, lab]) => h('option', { key: id, value: id }, lab))),
      seg([['cover', 'Lowest cover'], ['demand', 'Demand'], ['name', 'Name']], ps, x => A.set({ ps: x }), 'Sort')), [table([
      { label: 'Grade', w: 'minmax(220px,2.4fr)', f: r => [sw(r.G.P.color), span({ ...ell }, r.G.label)] },
      { label: 'Family', w: 'minmax(120px,1.1fr)', f: r => FAM[r.G.P.fam].name },
      { label: 'Released', w: '86px', f: r => r.G.P.fam === 'GR' ? '—' : D.fmt(r.st.rel), mono: true, align: 'right' },
      { label: 'In QC', w: '72px', f: r => r.st.qc ? D.fmt(r.st.qc) : '—', mono: true, align: 'right' },
      { label: 'Warehouse', w: '86px', f: r => D.fmt(r.st.wh), mono: true, align: 'right' },
      { label: 'Demand', w: '80px', f: r => D.fmt(r.G.d, 1), mono: true, align: 'right' },
      { label: 'Cover', w: '68px', f: r => r.st.cover == null ? '—' : DAYS(r.st.cover), mono: true, align: 'right', color: r => r.st.cover != null && r.st.cover < 1.5 && r.G.d > 1 ? 'var(--critInk)' : r.st.cover != null && r.st.cover < 3 && r.G.d > 1 ? 'var(--warnInk)' : 'var(--ink)' },
      { label: 'Tanks', w: 'minmax(90px,.9fr)', f: r => r.st.tanks.length ? r.st.tanks.join(' ') : r.G.P.fam === 'GR' ? 'Hoppers' : 'Swing', mono: true },
    ], rows, { onRow: r => A.sel('grade', r.G.code), selected: r => isSel('grade', r.G.code), key: r => r.G.code, scroll: true, minW: 940, max: 620, sticky: true, empty: 'No grade matches the search.' })], { key: 'grades', pad: 0 }),
    note('Tonnes; demand is the planned average per day; cover = (released tank stock + warehouse stock) ÷ demand. Grease stock sits in the hoppers and the warehouse.'));
}

// ── events ──
const evTone = e => e.sev === 'critical' ? 'crit' : e.sev === 'attention' ? 'warn' : 'idle';
function logTab() {
  const ar = ST.ar || 'all';
  const areas = [...new Set(S.events.map(e => e.area))].sort();
  const evs = (ar === 'all' ? S.events : S.events.filter(e => e.area === ar)).slice(0, 220);
  return div({ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
    section('Event log', h('select', { value: ar, onChange: e => A.set({ ar: e.target.value }), 'aria-label': 'Area', style: { height: 30, padding: '0 6px', border: '1px solid var(--line)', background: 'var(--surf)', color: 'var(--ink)', fontSize: 12.5, maxWidth: '100%' } }, h('option', { value: 'all' }, 'All areas'), ...areas.map(a => h('option', { key: a, value: a }, a))), [
      ...evs.map((e, i) => div({ key: 'e' + i, display: 'grid', gridTemplateColumns: ctx.mobile ? '48px 16px minmax(0,1fr)' : '62px 16px 96px minmax(0,1fr)', gap: 8, alignItems: 'start', padding: '6px 0', borderBottom: '1px solid var(--line2)' },
        span({ fontFamily: 'var(--fnum)', fontSize: 12, color: 'var(--ink3)' }, hh(e.at)), span({ display: 'flex', alignItems: 'center', height: 18 }, dot(evTone(e), 6)),
        ctx.mobile ? null : span({ fontSize: 12, color: 'var(--ink3)', ...ell }, e.area),
        span({ fontSize: 12.5, minWidth: 0, overflowWrap: 'anywhere' }, ctx.mobile ? `${e.area} · ${e.text}` : e.text))),
      evs.length ? null : empty('No events in this area yet.'),
    ], { key: 'evlog' }));
}

// ── detail drawer: a zone of the site plan or one asset ──
const KIND = { order: 'Road order', qa: 'Quality investigation', vessel: 'Vessel', tank: 'Tank', blender: 'Blender', gunit: 'Grease unit', hopper: 'Grease hopper', batch: 'Batch', line: 'Filling line', blow: 'Blow moulder', sample: 'Sample', truck: 'Truck', bay: 'Truck bay', box: 'Container', crane: 'ISO crane position', iso: 'ISO tank', train: 'Train', rmg: 'Rail crane', grade: 'Product grade', sc: 'Stacker crane', wash: 'Wash bay', jetty: 'Jetty', track: 'Rail track', slot: 'ISO yard slot', gaux: 'Grease plant', instr: 'Lab instrument', eq: 'Equipment' };
function dl(rows) {
  const list = rows.filter(Boolean);
  return div({ display: 'flex', flexDirection: 'column', minWidth: 0 }, ...list.map((r, i) => kv(r[0], r[1] == null || r[1] === '' ? '—' : r[1], { w: 118, ...(r[2] || {}), last: i === list.length - 1 })));
}
function sub(title, ...kids) { return div({ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }, h('h3', { style: { margin: 0, fontSize: 12.5, fontWeight: 500, color: 'var(--ink2)' } }, title), ...kids); }
function link(label, onClick, title) { return h('button', { onClick, title: title || label, className: 'sh-link', style: { border: 0, background: 'transparent', padding: 0, color: 'var(--acc)', font: 'inherit', fontSize: 13, cursor: 'pointer', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, label); }
// a compact pressable row for lists inside the drawer
function itemRow(o) {
  const tn = o.tone || 'idle';
  return h('button', { key: o.key, onClick: o.onClick, className: 'sh-row', 'aria-pressed': o.on ? 'true' : 'false', style: { display: 'grid', gridTemplateColumns: '10px 64px minmax(0,1fr) auto', gap: 8, alignItems: 'center', width: '100%', minWidth: 0, padding: '7px 8px', border: 0, borderBottom: '1px solid var(--line2)', background: o.on ? 'var(--accSoft)' : 'transparent', color: 'var(--ink)', font: 'inherit', textAlign: 'left', cursor: 'pointer' } },
    dot(tn, 8), span({ fontFamily: 'var(--fid)', fontSize: 12.5, fontWeight: 500, ...ell }, o.id), span({ fontSize: 12.5, ...ell }, o.label), span({ fontSize: 11.5, color: TINK[tn], ...ell, maxWidth: 150, textAlign: 'right' }, o.right || ''));
}
function steps(list, si, t0) { // [[name, minutes]] with the current index
  let at = t0;
  return div({ display: 'flex', flexDirection: 'column', minWidth: 0 }, ...list.map(([name, m], i) => {
    const a = at; at += m; const st = i < si ? 'done' : i === si ? 'now' : 'next';
    return div({ display: 'grid', gridTemplateColumns: '14px minmax(0,1fr) 54px 58px', gap: 8, alignItems: 'center', padding: '5px 0', borderBottom: '1px solid var(--line2)', minWidth: 0, color: st === 'next' ? 'var(--ink3)' : 'var(--ink)' },
      span({ width: 9, height: 9, display: 'inline-block', background: st === 'done' ? 'var(--ok)' : st === 'now' ? 'var(--acc)' : 'transparent', border: st === 'next' ? '1px solid var(--ink4)' : 0 }, null),
      span({ fontSize: 12.5, fontWeight: st === 'now' ? 600 : 400, ...ell }, name), span({ fontFamily: 'var(--fnum)', fontSize: 12, textAlign: 'right' }, `${m} min`), span({ fontFamily: 'var(--fnum)', fontSize: 12, textAlign: 'right', color: 'var(--ink3)' }, hh(a)));
  }));
}
function tankChart(t) {
  const hist = D.tankHistory(t, 24, 30), pts = hist.map(p => ({ t: p.t, v: p.v }));
  const xt = []; for (let x = Math.ceil(pts[0].t / 360) * 360; x <= D.NOW; x += 360) xt.push({ t: x, label: hh(x) });
  return D.lineChart(h, { w: 400, h: 150, l: 52, series: [{ pts, color: famColor(t.code) === 'var(--ink3)' ? 'var(--ink)' : famColor(t.code), label: 'Volume', unit: 'kL', area: true }], refs: [{ v: t.hla, label: 'High level (HLA)', color: 'var(--ink3)' }], y0: 0, y1: t.nominal, xTicks: xt, hover: ST.hv && ST.hv.tank, onHover: v => A.hover('tank', v), tz, aria: `${t.id} volume, last 24 h` });
}
const findTank = id => S._all[id];
// safety data sheet: the shell provides ctx.openSds(code); without it the button is not shown
const SDS_SKIP = /^(SLOP|FLUSH|REWORK)$/;
function sdsBtn(code) {
  if (!code || SDS_SKIP.test(code) || !ctx || typeof ctx.openSds !== 'function') return null;
  return div({ key: 'sds', display: 'flex', gap: 8, flexWrap: 'wrap' }, btn('Safety data sheet', () => ctx.openSds(code), { key: 'sdsb', title: `Safety data sheet · ${shortOf(code)}`, icon: h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M4 1.8h5.4L12.5 5v9.2H4z M9.2 1.8V5h3.3 M6 8h4.5 M6 10.5h4.5' })) }));
}
function dTank(t) {
  const G = GRD(t.code), C = HUB.info.COMP[t.code], m = D.movements(t, D.dayStart(0, tz), D.NOW), f = t.fill;
  const users = t.zone === 'BOT' || t.zone === 'ADD' ? S.blenders.filter(b => b.batch && b.batch.comps && b.batch.comps.some(c => c.c === t.code)).map(b => b.id) : [];
  return [
    dl([['Product', t.free ? 'Free, clean swing tank' : G ? link(G.label, () => A.sel('grade', G.code)) : C ? C.label : shortOf(t.code), { f: 'sans' }], ['State', t.free ? 'Free' : t.state === 'QC hold' ? 'Quality hold · settling' : t.status, { f: 'sans' }], ['Quality', t.q, { f: 'sans', color: t.q === 'Released' ? 'var(--ink)' : 'var(--warnInk)' }],
      ['Volume', `${KL(t.vol)} · ${PCT(t.vol / t.nominal)}`], ['Ullage to MOC', KL(Math.max(0, t.moc - t.vol))], ['Nominal · MOC · HLA', `${D.fmt(t.nominal)} · ${D.fmt(t.moc)} · ${D.fmt(t.hla)} kL`], ['Heel', KL(t.heel)],
      ['Temperature', t.heated ? `${D.fmt(t.temp, 1)} °C · heated to ${t.heated} °C` : `${D.fmt(t.temp, 1)} °C`], ['Batch', t.batch ? t.batch.replace('BLD-MLB-', '') : null], t.duty ? ['Working with', t.duty, { f: 'sans' }] : null,
      ['Service', `${t.material} · ${t.roof}`, { f: 'sans' }], t.zone === 'FPT' ? ['Duty', t.dedicated ? 'Dedicated to one grade' : t.use === 'swing' ? 'Swing tank for low runners' : `Reserved for ${t.use}`, { f: 'sans' }] : null]),
    t.free ? null : sdsBtn(t.code),
    ctx && ctx.embed ? null : div({ key: 't3d', display: 'flex' }, btn('View in 3D', () => import('./tank3d.js?v=45').then(m => m.openTank3D({ D, termId: t.term, tankId: t.id, theme: ctx.theme === 'light' ? 'light' : 'dark', reduced: reducedMotion() })), { key: 't3db', title: `${t.id} in 3D, cut away to show the level` })),
    f ? sub('Tank fill in progress', dl([['Target', KL(f.target)], ['Batches', String(f.batches.length)], ['Opened', hh(f.opened)], ['Product flowing', f.flowing ? 'Yes' : 'Not yet', { f: 'sans' }]])) : null,
    sub('Volume, last 24 h', tankChart(t)),
    sub('Today since 00:00', dl([['Opening', KL(m.open)], ['Received', KL(m.rec)], ['Dispatched', KL(m.dis)], ['Now', KL(t.vol)]])),
    users.length ? sub('Feeding blends on', div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...users.map(id => btn(id, () => A.sel('blender', id))))) : null,
  ];
}
function dVessel(v) {
  const j = v.jetty ? S.jetties.find(x => x.id === v.jetty) : null, C = HUB.info.VCLS[v.cls];
  return [
    dl([['Type', v.label, { f: 'sans' }], ['Voyage', v.voyage], ['Size', `${v.loa} m LOA · ${D.fmt(v.dwt)} DWT`], ['State', v.pause ? `Paused · ${v.pause.reason}` : v.state, { f: 'sans' }], ['Step', v.step, { f: 'sans', wrap: true }], ['Berth', j ? `${j.name} · ${j.role}` : '—', { f: 'sans' }],
      ['ETA', TM(v.eta)], v.ata ? ['Arrived', TM(v.ata)] : null, v.anchorSince && v.state === 'At anchorage' ? ['At anchorage', D.dur(D.NOW - v.anchorSince)] : null, v.berthAt ? ['Berthed', TM(v.berthAt)] : null, v.startAt ? ['Cargo started', TM(v.startAt)] : null, v.rate ? ['Pump rate', `${D.fmt(v.rate)} t/h`] : null, v.atd ? ['Departed', TM(v.atd)] : null]),
    v.moves ? sub('Container exchange', dl([['Moves', `${Math.round(v.moves.done)} of ${v.moves.planned}`], ['Ship\'s cranes', '2 × 40 t']]), bar(v.moves.done / Math.max(1, v.moves.planned), 'var(--acc)', 7)) : null,
    v.parcels.length ? sub(C.dir === 'in' ? 'Parcels to discharge' : 'Parcels to load', table([
      { label: 'Product', w: 'minmax(110px,1.6fr)', f: p => [sw(famColor(p.code), !GRD(p.code)), span({ ...ell }, shortOf(p.code))] },
      { label: 'Tonnes', w: '96px', f: p => `${D.fmt(p.done)} / ${D.fmt(p.t)}`, mono: true, align: 'right' },
      { label: 'State', w: '86px', f: p => chip(p.state, p.state === 'Pumping' ? 'run' : p.state === 'Done' ? 'ok' : 'idle') },
    ], v.parcels, { key: p => p.code })) : null,
    v.parcels.some(p => p.trf) ? div({ display: 'flex', gap: 8, flexWrap: 'wrap' }, btn('Open in Transfers', () => A.go('transfers', { terminalId: 'MLB', focus: { type: 'transfer', id: v.parcels.find(p => p.trf).trf } }))) : null,
  ];
}
function dBatch(bt) {
  const G = GRD(bt.code), k2 = bt.dst ? findTank(bt.dst) : null, unit = bt.grease ? S.grease.units.find(u => u.batch === bt) : S.blenders.find(b => b.batch === bt);
  const smp = id => { const x = S.samples.find(y => y.id === id); return x ? link(`${x.id.replace('S-MLB-', '')} · ${x.status}`, () => A.sel('sample', x.id)) : id; };
  return [
    dl([['Grade', G ? link(G.label, () => A.sel('grade', G.code)) : bt.code, { f: 'sans' }], ['Made on', link(bt.blender, () => A.sel(bt.grease ? 'gunit' : 'blender', bt.blender)), { f: 'sans' }], ['Route', bt.type, { f: 'sans' }],
      ['Quantity', bt.state === 'In progress' && !bt.grease ? `${T0(bt.done, 1)} of ${T0(bt.t, 1)}` : T0(bt.t, 1)], ['Into', bt.grease ? (bt.hopper ? link(bt.hopper, () => A.sel('hopper', bt.hopper)) : 'Hopper, at milling') : k2 ? link(k2.id, () => A.sel('tank', k2.id)) : bt.dst, { f: 'sans' }],
      ['Started', TM(bt.start)], bt.end ? ['Finished', TM(bt.end)] : ['Expected', TM(bt.eta)], ['State', bt.state === 'QC hold' ? 'Awaiting release' : bt.state, { f: 'sans' }], bt.rel ? ['Released', TM(bt.rel)] : null,
      bt.ipSample || bt.sample ? ['In-process sample', smp(bt.ipSample || bt.sample), { f: 'sans' }] : null, bt.relSample ? ['Release sample', smp(bt.relSample), { f: 'sans' }] : null]),
    sdsBtn(bt.code),
    bt.steps ? sub('Steps', steps(bt.steps, bt.state === 'In progress' ? bt.si : bt.steps.length, bt.start)) : unit && unit.steps && unit.batch === bt ? sub(`Steps on ${unit.id}`, steps(unit.steps, unit.si, unit.since)) : null,
    bt.comps ? sub('Recipe, % m/m', table([
      { label: 'Component', w: 'minmax(120px,2fr)', f: c => [sw((HUB.info.COMP[c.c] || {}).color || 'var(--ink3)', true), span({ ...ell }, (HUB.info.COMP[c.c] || {}).label || c.c)] },
      { label: '%', w: '54px', f: c => D.fmt(c.pct, c.pct < 1 ? 2 : 1), mono: true, align: 'right' },
      bt.grease ? null : { label: 'Charged', w: '90px', f: c => c.need != null ? `${D.fmt(c.drawn || 0, 2)} / ${D.fmt(c.need, 2)} t` : '—', mono: true, align: 'right' },
    ].filter(Boolean), bt.comps, { key: c => c.c })) : null,
    bt.sources?.length ? sub('Receipt genealogy', traceLinks(bt.sources)) : null,
    !ctx.embed ? btn('Find affected lots and customers', () => showTrace(bt.id)) : null,
  ];
}
function dBlender(b) {
  const bt = b.batch, recent = S.batches.filter(x => x.blender === b.id && x !== bt).slice(0, 6);
  return [
    dl([['Type', sizeOf(b), { f: 'sans' }], ['Hall', b.hall, { f: 'sans' }], ['Families', b.fams.map(f => HUB.info.FAMILIES[f].name.replace(/ oils?$/, '')).join(', '), { f: 'sans', wrap: true }], ['Classes', b.segs.join(' · ')], ['State', blenderState(b), { f: 'sans' }],
      b.stepUntil && bt ? ['Step ends', TM(b.stepUntil)] : null, b.fault ? ['Back in service', TM(b.fault.until)] : null, b.pm ? ['Maintenance until', TM(b.pm.until)] : null, b.last ? ['Last grade', shortOf(b.last), { f: 'sans' }] : null, ['Busy today', HRS(b.busyMin)]]),
    bt ? sub('Batch on the blender', itemRow({ key: bt.id, id: bt.id.slice(-4), label: `${(GRD(bt.code) || {}).label || bt.code} · ${T0(bt.t, 1)}`, right: bt.step, tone: blenderTone(b), onClick: () => A.sel('batch', bt.id) }), bar(batchProg(bt), 'var(--acc)', 6)) : null,
    recent.length ? sub('Recent batches', ...recent.map(x => itemRow({ key: x.id, id: x.id.slice(-4), label: `${shortOf(x.code)} · ${T0(x.t, 1)}`, right: x.state === 'QC hold' ? 'Awaiting release' : x.state, tone: batchTone(x), onClick: () => A.sel('batch', x.id) }))) : null,
  ];
}
function dGunit(u) {
  const bt = u.batch;
  return [
    dl([['Kind', `${u.kind} · ${u.size} t`, { f: 'sans' }], ['State', unitState(u), { f: 'sans' }], u.stepUntil ? ['Step ends', TM(u.stepUntil)] : null, u.fault ? ['Back in service', TM(u.fault.until)] : null]),
    bt ? sub('Batch', itemRow({ key: bt.id, id: bt.id.slice(-4), label: `${(GRD(bt.code) || {}).label || bt.code} · ${T0(bt.t, 1)}`, right: u.step, tone: 'run', onClick: () => A.sel('batch', bt.id) })) : null,
    bt && u.steps ? sub('Steps', steps(u.steps, u.si, u.since)) : null,
  ];
}
function dHopper(hp) {
  const bt = hp.batch ? S.batches.find(x => x.id === hp.batch) : null;
  return [dl([['Grease', hp.code ? link((GRD(hp.code) || {}).label || hp.code, () => A.sel('grade', hp.code)) : 'Empty', { f: 'sans' }], ['Contents', `${D.fmt(hp.t, 2)} of ${hp.size} t`], ['Quality', hp.q, { f: 'sans' }], ['Batch', hp.batch ? (bt ? link(hp.batch.replace('BLD-MLB-', ''), () => A.sel('batch', bt.id)) : hp.batch.replace('BLD-MLB-', '')) : null, { f: 'sans' }], hp.relAt ? ['Released', TM(hp.relAt)] : null, ['Feeds', 'PL-16 cartridges · PL-17 tubs · PL-18 pails · DL-14 drums', { f: 'sans', wrap: true }]]), bar(hp.t / hp.size, hp.code ? famColor(hp.code) : 'var(--ink3)', 8), sdsBtn(hp.code)];
}
function dLine(l) {
  const w = l.wo, o = l.oee24, os = l.oeeShift, wos = S.wos.filter(x => x.line === l.id).slice(0, 6);
  return [
    dl([['Hall', HUB.info.HALLS[l.hall], { f: 'sans' }], ['Format', FMT_LABEL[l.fmt] || l.fmt, { f: 'sans' }], ['Rated speed', `${D.fmt(l.rate)} units/h`], ['Families', l.fams.map(f => HUB.info.FAMILIES[f].name.replace(/ oils?$/, '')).join(', '), { f: 'sans', wrap: true }],
      ['State', l.state, { f: 'sans', color: TINK[lineTone(l)] === 'var(--ink3)' ? 'var(--ink)' : TINK[lineTone(l)] }], ['Since', `${TM(l.since)} · ${D.dur(D.NOW - l.since)}`], l.until ? ['Expected back', TM(l.until)] : null]),
    w ? sub('Work order', dl([['Order', w.id], w.due != null ? ['Customer due', TM(w.due)] : null, ['Grade', link(w.label, () => A.sel('grade', w.code)), { f: 'sans' }], ['Pack', w.packLabel, { f: 'sans' }], ['Units', `${D.fmt(w.done)} of ${D.fmt(w.units)} · ${D.fmt(w.good)} good`], ['Started', TM(w.start)], ['Expected done', TM(w.eta)], w.camp ? ['Source', 'Low-runner campaign', { f: 'sans' }] : null]), bar(w.done / Math.max(1, w.units), 'var(--acc)', 7)) : null,
    sub('Performance', grid(110, [kpi('OEE 24 h', PCT(o.oee)), kpi('Availability', PCT(o.a)), kpi('Performance', PCT(o.p)), kpi('Quality', PCT(o.q, 1)), kpi('OEE this shift', PCT(os.oee)), kpi('Units today', D.fmt(l.unitsToday))], 6), dl([['Tonnes today', T0(l.tToday, 1)], ['Changeovers today', HRS(l.coToday)], ['Standard OEE', PCT(l.oee)]])),
    wos.length ? sub('Recent work orders', ...wos.map(x => itemRow({ key: x.id, id: x.id.slice(-4), label: `${shortOf(x.code)} · ${x.packLabel} · ${D.fmt(x.done)}/${D.fmt(x.units)}`, right: x.state, tone: x.state === 'Running' ? 'run' : x.state === 'Done' ? 'ok' : 'warn', onClick: () => A.sel('grade', x.code) }))) : null,
  ];
}
function dSample(x) {
  return [
    dl([['Type', x.type, { f: 'sans' }], ['Product', GRD(x.code) ? link(GRD(x.code).label, () => A.sel('grade', x.code)) : shortOf(x.code), { f: 'sans' }], ['Batch / source', String(x.batch || '—').replace('BLD-MLB-', ''), { f: 'sans' }], ['Sampled from', x.src, { f: 'sans' }], ['Taken by', x.by, { f: 'sans' }],
      ['Taken', TM(x.at)], x.start ? ['Testing started', TM(x.start)] : null, x.done ? ['Result', TM(x.done)] : x.due ? ['Result due', TM(x.due)] : null, ['Status', x.status, { f: 'sans', color: x.status === 'Failed' ? 'var(--critInk)' : 'var(--ink)' }], x.done ? ['Turnaround', D.dur(x.done - x.at)] : null]),
    x.caseId ? link('Investigation · ' + x.caseId, () => A.sel('qa', x.caseId)) : null,
    x.tests && x.tests.length ? sub('Results', table([
      { label: 'Property', w: 'minmax(130px,2fr)', f: r => r.prop },
      { label: 'Spec', w: 'minmax(70px,1fr)', f: r => r.spec || '—', mono: true },
      { label: 'Result', w: '74px', f: r => r.result, mono: true, align: 'right', color: r => r.status === 'Failed' ? 'var(--critInk)' : 'var(--ink)' },
    ], x.tests, { key: r => r.prop })) : x.status === 'Retained' ? empty('Retain sample stored for 12 months; no tests run.') : empty('Results appear here when the tests finish.'),
    div({ display: 'flex', gap: 8, flexWrap: 'wrap' }, btn('Open in Quality', () => A.go('quality', { terminalId: 'MLB' }))),
  ];
}
function dTruck(x) {
  return [dl([['Plate', x.plate], x.order ? ['Order', link(x.order.id, () => A.sel('order', x.order.id))] : null, ['Haulier', x.carrier, { f: 'sans' }], ['Type', truckType(x), { f: 'sans' }], ['Cargo', cargoOf(x), { f: 'sans', wrap: true }], ['State', x.state, { f: 'sans' }], x.bay ? ['Bay', link(x.bay, () => A.sel('bay', x.bay)), { f: 'sans' }] : null,
    ['Arrived', TM(x.arr)], x.gin ? ['Gate-in', TM(x.gin)] : null, x.bayAt ? ['At bay since', TM(x.bayAt)] : null, x.until && x.state !== 'Gone' ? ['Next step', TM(x.until)] : null, ['On site', D.dur((x.gout || D.NOW) - x.arr)], x.note ? ['Note', x.note, { f: 'sans', wrap: true, color: 'var(--warnInk)' }] : null])];
}
function dBay(b) {
  const x = b.truck ? S.trucks.find(y => y.id === b.truck) : null;
  return [dl([['Class', HUB.info.BAY_CLASSES[b.cls], { f: 'sans' }], ['State', b.fault ? 'Blocked · breakdown' : b.state, { f: 'sans' }], ['Since', TM(b.since)], b.until ? ['Expected free', TM(b.until)] : null, b.state !== 'Free' ? ['Progress', PCT(b.pct)] : null, b.fault ? ['Clear by', TM(b.fault.until)] : null]),
    x ? sub('Truck', itemRow({ key: x.id, id: x.plate, label: cargoOf(x), right: x.state, tone: truckTone(x), onClick: () => A.sel('truck', x.id) })) : null,
    b.box ? sub('Container', itemRow({ key: b.box.id, id: b.box.size, label: `${b.box.id} · ${b.box.pallets} pallets`, right: `ready ${hh(b.box.until)}`, tone: 'run', onClick: () => A.sel('box', b.box.id) })) : null];
}
function dBox(x) { return [dl([['Size', x.size], ['For', ({ JKT: 'Jakarta liner · Cikarang dry port', SUB: 'Surabaya liner', FDR: 'Container feeder' })[x.dest] || x.dest, { f: 'sans' }], ['Stuffing bay', x.bay], ['Pallets', String(x.pallets)], ['Weight', T0(x.t, 1)], ['Started', TM(x.start)], x.staged ? ['Staged', TM(x.staged)] : ['Ready', TM(x.until)], ['Cut-off', TM(x.cutoff)], ['State', x.state, { f: 'sans' }]]), x.lots?.length ? sub('Packed lots', ...x.lots.map(l => para(l.id + ' · ' + l.code + ' · ' + D.fmt(l.units) + ' × ' + l.pack))) : null]; }
function dCrane(c) {
  const x = c.iso, k2 = c.src ? findTank(c.src) : c.dst ? findTank(c.dst) : null;
  return [dl([['Bay', `${c.bay} · ${c.role}`, { f: 'sans', wrap: true }], ['State', c.fault ? 'Fault' : c.step || 'Free', { f: 'sans' }], c.until && x ? ['Step ends', TM(c.until)] : null, x ? ['ISO tank', link(x.id, () => A.sel('iso', x.id)), { f: 'sans' }] : null, x ? ['Operation', c.op === 'fill' ? 'Fill from tank' : 'Discharge to tank', { f: 'sans' }] : null,
    k2 && x ? [c.op === 'fill' ? 'From tank' : 'To tank', link(k2.id, () => A.sel('tank', k2.id)), { f: 'sans' }] : null, x ? ['Product', shortOf(x.code), { f: 'sans' }] : null, x ? ['In the tank', T0(x.t, 1) + (c.op === 'fill' && c.target ? ` of ${D.fmt(c.target, 1)}` : '')] : null, x && c.rate ? ['Rate', `${D.fmt(c.rate)} kL/h`] : null, ['Moves today', D.fmt(c.movesToday)], c.fault ? ['Back in service', TM(c.fault.until)] : null])];
}
function dIso(x) {
  const cat = ISO_CAT[x.cat] || [x.cat];
  return [dl([['Category', cat[0], { f: 'sans' }], ['Tank type', `${x.type || 'T11'} · IMO portable tank`, { f: 'sans' }], ['Owner code', x.own], ['Product', x.code ? (GRD(x.code) ? link(GRD(x.code).label, () => A.sel('grade', x.code)) : shortOf(x.code)) : '—', { f: 'sans' }], ['Contents', x.t ? T0(x.t, 1) : 'Empty'], ['Location', x.loc || '—'], x.heat ? ['Heating until', TM(x.heatUntil)] : null, x.tempC ? ['Temperature', `${x.tempC} °C`] : null,
    ['Arrived', TM(x.arrived)], ['Yard dwell', HRS(D.NOW - x.arrived)], ['Free time ends', TM(x.freeUntil)], ['Mode', ({ road: 'Road', rail: 'Rail', sea: 'Feeder' })[x.mode] || x.mode, { f: 'sans' }], x.due ? ['Due out', TM(x.due)] : null, x.cat === 'IF' ? ['Receipt test', x.qcOK ? 'Passed' : 'In the lab', { f: 'sans' }] : null, x.repairUntil ? ['Repair until', TM(x.repairUntil)] : null, x.order ? ['Fill order', x.order] : null]), sdsBtn(x.code)];
}
function dTrain(t) {
  return [dl([['Service', t.name, { f: 'sans', wrap: true }], ['Scheduled', TM(t.sched)], ['Expected', TM(t.eta), { color: t.eta - t.sched > 120 ? 'var(--warnInk)' : 'var(--ink)' }], t.ata ? ['Arrived', TM(t.ata)] : null, t.atd ? ['Departed', TM(t.atd)] : null, ['State', t.state, { f: 'sans' }], ['Step', t.step, { f: 'sans', wrap: true }], ['Track', t.track || '—'], ['Wagons', String(t.wagons)],
    ['Crane moves', t.moves ? `${Math.round(t.done)} of ${t.moves}` : 'Planned at arrival'], ['Boxes in · out (plan)', `${t.inPlan} · ${t.outPlan}`], t.outT ? ['Shipped', T0(t.outT)] : null]), t.moves ? bar(t.done / t.moves, 'var(--acc)', 7) : null];
}
function dGrade(G) {
  const st = HUB.gradeStock(G.code), wh = HUB.whOf(G.code), F = HUB.info.FAMILIES[G.P.fam];
  const segName = { MIN: 'Mineral', SYN: 'Synthetic', CLEAN: 'Clean (turbine, ashless)', FG: 'Food grade H1', PAG: 'PAG', GRS: 'Grease' }[G.P.seg] || G.P.seg;
  const tanks = st.tanks.map(findTank).filter(Boolean);
  return [
    dl([['Product', G.P.name, { f: 'sans', wrap: true }], ['Grade', G.grade, { f: 'sans' }], ['Family', F.name, { f: 'sans' }], ['Class', segName, { f: 'sans' }], ['Blend route', G.P.route, { f: 'sans' }], ['Packs', G.P.packs.map(p => (HUB.info.PACKS[p] || [p])[0]).join(', '), { f: 'sans', wrap: true }], ['Density', `${D.fmt(G.dens)} kg/m³`], ['Demand', `${D.fmt(G.d, 1)} t/d`], ['Storage', G.runner ? `Dedicated tank${G.tanks.length > 1 ? 's' : ''}` : G.P.fam === 'GR' ? 'Grease hoppers' : 'Swing tanks by campaign', { f: 'sans' }]]),
    sdsBtn(G.code),
    sub('Stock', dl([G.P.fam !== 'GR' ? ['Released in tanks', T0(st.rel, 1)] : null, st.qc ? ['In quality hold', T0(st.qc, 1)] : null, st.wip ? ['Being blended', T0(st.wip, 1)] : null, ['In the warehouse', T0(st.wh, 1)], ['Cover', st.cover == null ? '—' : DAYS(st.cover), { color: st.cover != null && st.cover < 1.5 ? 'var(--critInk)' : 'var(--ink)' }]])),
    tanks.length ? sub('Tanks', ...tanks.map(t => itemRow({ key: t.id, id: t.id, label: `${KL(t.vol)} · ${PCT(t.vol / t.nominal)}`, right: t.state === 'QC hold' ? 'Quality hold' : t.status, tone: t.state === 'QC hold' || t.q === 'On hold' ? 'warn' : tone(t.status), onClick: () => A.sel('tank', t.id) }))) : null,
    wh.length ? sub('Warehouse by pack', table([
      { label: 'Pack', w: 'minmax(105px,1.5fr)', f: r => r.label },
      ...[['Plant', 'units'], ['Cross-dock', 'crossDock'], ['Committed', 'committed'], ['Free', 'free']].map(([label, id]) =>
        ({ label, w: '80px', f: r => D.fmt(r[id]), mono: true, align: 'right' })),
      { label: 'Plant cover', w: '86px', f: r => DAYS(r.days), mono: true, align: 'right' },
    ], wh, { key: r => r.pack, minW: 572, scroll: true }), para('Free packs include cross-dock stock after open road orders. Plant cover excludes outside receipts.')) : null,
    sub('Recipe, % m/m', table([{ label: 'Component', w: 'minmax(130px,2fr)', f: ([c]) => [sw((HUB.info.COMP[c] || {}).color || 'var(--ink3)', true), span({ ...ell }, (HUB.info.COMP[c] || {}).label || c)] }, { label: '%', w: '60px', f: ([, p]) => D.fmt(p, p < 1 ? 2 : 1), mono: true, align: 'right' }], G.recipe, { key: r => r[0] }), note('Treat rates and thickener contents are planning assumptions, not product disclosures.')),
  ];
}
function zoneBody(id) {
  const K = S.kpi, open = (tab, extra) => ctx.embed ? null : btn(`Open ${TABS.find(t => t[0] === tab)[1]}`, () => A.tab(tab, extra), { primary: true });
  const tankRows = list => list.map(t => itemRow({ key: t.id, id: t.id, label: `${t.free ? 'Free' : shortOf(t.code)} · ${PCT(t.vol / t.nominal)}`, right: t.free ? 'Clean' : t.state === 'QC hold' ? 'Quality hold' : t.status, tone: t.free ? 'idle' : t.state === 'QC hold' || t.q === 'On hold' ? 'warn' : tone(t.status), on: isSel('tank', t.id), onClick: () => A.sel('tank', t.id) }));
  switch (id) {
    case 'marine': return [dl([['Berths in use', `${K.berths.busy} of 9`], ['At anchorage', String(K.berths.anchorage)], ['Due in 72 h', String(K.berths.expected72)], ['Received by sea today', T0(K.rec.sea)], ['Loaded today', T0(S.today.sea)]]),
      sub('Jetties', ...S.jetties.map(j => { const v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null; return itemRow({ key: j.id, id: j.id, label: v ? v.name : j.role, right: v ? (v.pause ? 'Paused' : v.state) : 'Free', tone: v ? (v.pause ? 'warn' : 'run') : 'idle', on: v && isSel('vessel', v.id), onClick: () => v ? A.sel('vessel', v.id) : A.tab('marine') }); })), open('marine')];
    case 'bot': return [dl(K.base.map(b => [b.label, `${T0(b.t)} · ${DAYS(b.days)}`, { color: covInk(b.days) }])), sub('Tanks', ...tankRows(S._tanks.BOT)), open('tanks', { tv: 'bot' })];
    case 'add': return [dl(K.add.map(b => [HUB.info.COMP[b.code].label, `${T0(b.t)} · ${DAYS(b.days)}`, { color: covInk(b.days) }])), sub('Tanks', ...tankRows(S._tanks.ADD)), open('tanks', { tv: 'add' })];
    case 'fpt': { const fp = S._tanks.FPT, by = {}; fp.forEach(t => { const x = t.free ? 'Free' : t.state; by[x] = (by[x] || 0) + 1; }); return [dl([['Released stock', `${T0(K.fin.rel)} · ${DAYS(K.fin.days)}`], ['In quality hold', T0(K.fin.qc)], ...Object.entries(by).map(([x, n]) => [x, String(n)])]), sub('Being filled or tested', ...tankRows(fp.filter(t => t.fill || t.state === 'QC hold' || t.state === 'Blending' || t.state === 'Adjusting'))), open('tanks', { tv: 'fpt' })]; }
    case 'blend': return [dl([['Blended today', T0(K.blend.t)], ['Busy', `${K.blend.inProcess} of 23`], ['Right first time', K.blend.rft == null ? '—' : PCT(K.blend.rft, 1)]]), sub('Blenders', ...S.blenders.map(b => itemRow({ key: b.id, id: b.id, label: b.batch ? `${shortOf(b.batch.code)} · ${T0(b.batch.t, 1)}` : sizeOf(b), right: blenderState(b), tone: blenderTone(b), on: isSel('blender', b.id), onClick: () => A.sel('blender', b.id) }))), open('blend')];
    case 'grease': return [dl([['Made today', T0(K.grease.t, 1)], ['Units busy', String(K.grease.inProcess)], ['In hoppers', T0(K.grease.hoppers, 1)]]), sub('Units', ...S.grease.units.map(u => itemRow({ key: u.id, id: u.id, label: u.batch ? shortOf(u.batch.code) : u.kind, right: unitState(u), tone: unitTone(u), onClick: () => A.sel('gunit', u.id) }))), sub('Hoppers', ...S.grease.hoppers.map(hp => itemRow({ key: hp.id, id: hp.id, label: hp.code ? `${shortOf(hp.code)} · ${D.fmt(hp.t, 1)} t` : 'Empty', right: hp.q, tone: !hp.code ? 'idle' : hp.q === 'Released' ? 'ok' : 'warn', onClick: () => A.sel('hopper', hp.id) }))), open('blend')];
    case 'lab': return [dl([['Queued', String(K.lab.queue)], ['In test', `${K.lab.inTest} of ${S.lab.cap}`], ['Completed today', String(K.lab.done || 0)], ['Turnaround', `${HRS(K.lab.tatAvg)} · P90 ${HRS(K.lab.tatP90)}`], ['Right first time', K.blend.rft == null ? '—' : PCT(K.blend.rft, 1)]]), sub('Instruments', div({ display: 'flex', gap: 6, flexWrap: 'wrap' }, ...S.lab.instruments.map(x => chip(`${x.label} ${x.n - x.down}/${x.n}`, x.down ? 'warn' : 'ok')))), open('lab')];
    case 'util': { const U_ = S.utilities; return [dl([['Steam demand', `${U_.steam.demand.toFixed(1)} of ${U_.steam.cap} t/h`], ...U_.steam.boilers.map(b => [b.id, `${b.state}${b.load ? ' · ' + b.load + ' t/h' : ''}`, { f: 'sans', color: b.state === 'Trip' ? 'var(--critInk)' : 'var(--ink)' }]), ['Power', `${U_.power.mw.toFixed(1)} MW · ${U_.power.source}`, { f: 'sans' }], ['Nitrogen', `${U_.n2.nm3h} Nm³/h`], ['Instrument air', `${U_.air.bar} bar`], ['Thermal oil', `${U_.thermal.mw} MW`], ['Weather', `${S.weather.text} · ${S.weather.tempC} °C · wind ${S.weather.wind} km/h`, { f: 'sans', wrap: true }]])]; }
    case 'fill': return [dl([['Packed today', T0(K.out.pkg)], ['Units today', D.fmt(S.today.units)], ['Running', `${K.lines.running} of 34`], ['OEE 24 h', `P ${PCT(K.lines.hall.P)} · D ${PCT(K.lines.hall.D)} · G ${PCT(K.lines.hall.G)}`]]), sub('Lines', ...S.lines.map(l => itemRow({ key: l.id, id: l.id, label: l.wo ? `${shortOf(l.wo.code)} · ${l.wo.packLabel}` : FMT_LABEL[l.fmt], right: l.state, tone: lineTone(l), on: isSel('line', l.id), onClick: () => A.sel('line', l.id) }))), open('fill')];
    case 'wh': case 'docks': case 'gate': return [dl([['High-bay store', `${PCT(K.wh.hbw)} · ${D.fmt(S.warehouse.hbw.occ)} pallets`], ['Drum & IBC store', `${PCT(K.wh.drm)} · ${D.fmt(S.warehouse.drm.occ)} pallets`], ['Docks in use', `${K.docks.PKG || 0} of 64`], ['Gate queue', `${S.gate.queue} trucks`], ['On site', `${S.gate.onSite} trucks`], ['Park', `${S.gate.park.occ} of 220`], ['Packaged turnaround', K.ta.PKG ? `${HRS(K.ta.PKG.avg)} · P90 ${HRS(K.ta.PKG.p90)}` : '—']]), open('wh')];
    case 'bulk': return [sub('Bays in use', ...S.bays.filter(b => (b.cls === 'BLK' || b.cls === 'UNL' || b.cls === 'MAT') && b.state !== 'Free').map(b => { const x = S.trucks.find(y => y.id === b.truck); return itemRow({ key: b.id, id: b.id, label: x ? cargoOf(x) : b.state, right: x ? x.plate : '', tone: b.fault ? 'crit' : 'run', onClick: () => A.sel('bay', b.id) }); })), open('wh')];
    case 'iso': return [dl([['In the yard', `${S.iso.occ} of 250`], ['Fleet', 'SJIU · T11 portable tanks', { f: 'sans' }], ...Object.entries(S.iso.byCat).map(([c, n]) => [ISO_CAT[c][0], String(n)]), ['Heating points', `${S.iso.heatUsed} of 30`], ['Fills · discharges today', `${K.iso.fills} · ${K.iso.disch}`]]), sub('Crane positions', ...S.isoCranes.map(c => itemRow({ key: c.id, id: c.id, label: c.iso ? `${c.op === 'fill' ? 'Fill' : 'Discharge'} ${shortOf(c.iso.code)}` : c.role, right: c.fault ? 'Fault' : c.step || 'Free', tone: craneTone(c), on: isSel('crane', c.id), onClick: () => A.sel('crane', c.id) }))), open('iso')];
    case 'stuff': return [dl([['Stuffed today', String(K.stuffing.boxes)], ['In work', `${K.stuffing.inWork} of 28`], ['Dry empties', String(S.rail.icy.dryEmpty)]]), sub('Bays', ...S.bays.filter(b => b.cls === 'STF' && b.box).map(b => itemRow({ key: b.id, id: b.id, label: `${b.box.size} for ${({ JKT: 'Jakarta', SUB: 'Surabaya', FDR: 'feeder' })[b.box.dest]}`, right: `${Math.round(b.pct * 100)} %`, tone: 'run', onClick: () => A.sel('box', b.box.id) }))), open('wh')];
    case 'rail': return [dl([['Moves today', D.fmt(K.rail.movesToday)], ['Moves now', `${D.fmt(K.rail.movesHour)} per hour`], ['Container yard', `${S.rail.icy.teu} of ${S.rail.icy.cap} TEU`]]), sub('Trains', ...S.trains.filter(t => t.state !== 'Departed' && t.state !== 'Cancelled').sort((a, b) => a.eta - b.eta).slice(0, 6).map(t => itemRow({ key: t.id, id: t.id, label: t.name, right: t.state === 'Expected' ? hh(t.eta) : t.state, tone: t.state === 'Working' ? 'run' : 'idle', on: isSel('train', t.id), onClick: () => A.sel('train', t.id) }))), sub('Rail cranes', ...S.rail.cranes.map(c => itemRow({ key: c.id, id: c.id, label: c.train ? `On ${c.train}` : 'Rail-mounted gantry', right: c.fault ? 'Fault' : c.state, tone: c.fault ? 'crit' : c.state === 'Working' ? 'run' : 'idle', onClick: () => A.sel('rmg', c.id) }))), open('iso')];
    default: return [empty('No details for this zone.')];
  }
}
// ── equipment without a tab of its own ──
const para = t => h('p', { style: { margin: 0, fontSize: 12.5, lineHeight: 1.45, color: 'var(--ink3)' } }, t);
const openTab = (tab, extra) => ctx.embed ? null : btn(`Open ${TABS.find(t => t[0] === tab)[1]}`, () => A.tab(tab, extra), { primary: true });
const YARD_BLOCKS = ['Y-A', 'Y-B', 'Y-C', 'Y-D', 'Y-E'];
const slotName = n => { const i = n % 50; return `${YARD_BLOCKS[Math.floor(n / 50)]}-${String((i >> 1) + 1).padStart(2, '0')}-${(i % 2) + 1}`; };
function dSc(c) {
  const W = S.warehouse, up = W.cranes.filter(x => !x.fault).length;
  return [dl([['State', c.fault ? 'Fault · out of service' : 'In service', { f: 'sans', color: c.fault ? 'var(--critInk)' : 'var(--ink)' }], c.fault ? ['Back in service', TM(c.fault.until)] : null, ['Store', 'High-bay · small packs and pails', { f: 'sans' }], ['Store fill', `${PCT(S.kpi.wh.hbw)} · ${D.fmt(W.hbw.occ)} pallets`], ['Cranes in service', `${up} of ${W.cranes.length}`], ['Pallets stored today', D.fmt(S.today.palIn)], ['Pallets picked today', D.fmt(S.today.palOut)]]),
    para('Each aisle of the high-bay store has one stacker crane. With three or more cranes down, the packaging lines that feed the store stop.'), openTab('wh')];
}
function dWash(w) {
  const x = w.iso, wait = S.isos.filter(y => y.cat === 'ED' && y.slot >= 0).length;
  return [dl([['State', x ? 'Washing' : 'Free', { f: 'sans' }], x ? ['ISO tank', link(x.id, () => A.sel('iso', x.id)), { f: 'sans' }] : null, x && x.code ? ['Last product', shortOf(x.code), { f: 'sans' }] : null, x ? ['Clean by', TM(w.until)] : null, ['Dirty empties waiting', String(wait)], ['Wash bays busy', `${S.iso.wash.filter(y => y.iso).length} of ${S.iso.wash.length}`]]),
    para('Hot-water and steam wash with a detergent rinse. A washed tank returns to the yard as a clean empty, ready for the next fill.'), openTab('iso')];
}
function dJetty(j) {
  const v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null, VC_ = HUB.info.VCLS;
  const next = S.vessels.filter(x => (x.state === 'Expected' || x.state === 'At anchorage') && j.cls.includes(x.cls)).sort((a, b) => a.eta - b.eta).slice(0, 4);
  return [dl([['Berth', j.name, { f: 'sans' }], ['Role', j.role, { f: 'sans', wrap: true }], ['Max LOA', `${j.loa} m`], ['Draft', `${j.draft} m`], ['Equipment', j.kit, { f: 'sans', wrap: true }], ['Takes', j.cls.map(c => VC_[c].label).join(', '), { f: 'sans', wrap: true }], ['State', j.closed ? 'Closed' : v ? (v.pause ? 'Paused' : v.state) : 'Free', { f: 'sans' }]]),
    v ? sub('Alongside', itemRow({ key: v.id, id: v.cls, label: v.name, right: v.pause ? 'Paused' : v.state, tone: v.pause ? 'warn' : 'run', onClick: () => A.sel('vessel', v.id) })) : null,
    next.length ? sub('Next ships that can use this berth', ...next.map(x => itemRow({ key: x.id, id: x.cls, label: x.name, right: x.state === 'At anchorage' ? 'At anchorage' : TM(x.eta), tone: x.state === 'At anchorage' ? 'warn' : 'idle', onClick: () => A.sel('vessel', x.id) }))) : null,
    openTab('marine')];
}
function dTrack(tk) {
  const tr = tk.train ? S.trains.find(t => t.id === tk.train) : null, next = S.trains.filter(t => t.state === 'Expected').sort((a, b) => a.eta - b.eta).slice(0, 4);
  return [dl([['Track', tk.role, { f: 'sans' }], ['State', tr ? 'Occupied' : 'Free', { f: 'sans' }], ['Rail cranes working', `${S.rail.cranes.filter(c => c.state === 'Working').length} of ${S.rail.cranes.length}`]]),
    tr ? sub('On the track', itemRow({ key: tr.id, id: tr.service, label: `${tr.id} · ${tr.name}`, right: tr.state, tone: 'run', onClick: () => A.sel('train', tr.id) })) : null,
    next.length ? sub('Next trains', ...next.map(t => itemRow({ key: t.id, id: t.service, label: `${t.id} · ${t.name}`, right: hh(t.eta), tone: 'idle', onClick: () => A.sel('train', t.id) }))) : null,
    openTab('iso')];
}
function dSlot(n) {
  const i = n % 50, heat = n >= 150 && n < 180, x = S.isos.find(y => y.slot === n);
  return [dl([['Block', YARD_BLOCKS[Math.floor(n / 50)]], ['Row · tier', `${(i >> 1) + 1} · ${(i % 2) + 1}`], ['Steam heating point', heat ? 'Yes' : 'No', { f: 'sans' }], ['State', x ? 'Occupied' : 'Free', { f: 'sans' }], ['Yard', `${S.iso.occ} of 250 slots in use`]]),
    x ? sub('ISO tank in this slot', itemRow({ key: x.id, id: x.cat, label: x.id, right: x.code ? shortOf(x.code) : '', tone: 'run', onClick: () => A.sel('iso', x.id) })) : null, openTab('iso')];
}
const GAUX_NOTE = { Homogeniser: 'Mills finished grease on its way to a holding hopper. With both homogenisers down, the kettles wait.', Deaerator: 'Draws entrained air out of the grease before it is filled.', 'Thermal-oil heater': 'Heats the contactors and kettles of the grease plant.' };
function dGaux(x) {
  return [dl([['Equipment', x.kind, { f: 'sans' }], ['State', x.fault ? 'Fault' : x.state, { f: 'sans', color: x.fault ? 'var(--critInk)' : 'var(--ink)' }], x.fault ? ['Back in service', TM(x.fault.until)] : null, ['Grease units busy', String(S.kpi.grease.inProcess)], ['Made today', T0(S.kpi.grease.t, 1)]]),
    GAUX_NOTE[x.kind] ? para(GAUX_NOTE[x.kind]) : null, openTab('blend')];
}
function dInstr(x) {
  return [dl([['Units in service', `${x.n - x.down} of ${x.n}`], x.down ? ['Back in service', TM(x.until)] : null, ['Lab queue', `${S.kpi.lab.queue} samples`], ['In test', `${S.kpi.lab.inTest} of ${S.lab.cap}`], ['Turnaround', `${HRS(S.kpi.lab.tatAvg)} · P90 ${HRS(S.kpi.lab.tatP90)}`]]),
    para('Tests that need this instrument wait while units are out of service.'), openTab('lab')];
}
function findSel(sel) {
  const id = sel.id;
  switch (sel.kind) {
    case 'order': return S.orders.find(x => x.id === id);
    case 'qa': return S.qaCases.find(x => x.id === id);
    case 'vessel': return S.vessels.find(x => x.id === id);
    case 'tank': return findTank(id);
    case 'blender': return S.blenders.find(x => x.id === id);
    case 'gunit': return S.grease.units.find(x => x.id === id);
    case 'hopper': return S.grease.hoppers.find(x => x.id === id);
    case 'batch': return S.batches.find(x => x.id === id);
    case 'line': return S.lines.find(x => x.id === id);
    case 'blow': return S.blow.find(x => x.id === id);
    case 'sample': return S.samples.find(x => x.id === id);
    case 'truck': return S.trucks.find(x => x.id === id);
    case 'bay': return S.bays.find(x => x.id === id);
    case 'box': return S.boxes.find(x => x.id === id);
    case 'crane': return S.isoCranes.find(x => x.id === id);
    case 'iso': return S.isos.find(x => x.id === id) || S.isoCranes.map(c => c.iso).find(x => x && x.id === id) || S.iso.wash.map(w => w.iso).find(x => x && x.id === id);
    case 'train': return S.trains.find(x => x.id === id);
    case 'rmg': return S.rail.cranes.find(x => x.id === id);
    case 'grade': return GRD(id);
    case 'sc': return S.warehouse.cranes.find(x => x.id === id);
    case 'wash': return S.iso.wash.find(x => x.id === id);
    case 'jetty': return S.jetties.find(x => x.id === id);
    case 'track': return S.rail.tracks.find(x => x.id === id);
    case 'slot': { const n = +id; return Number.isInteger(n) && n >= 0 && n < 250 ? { id: n } : null; }
    case 'gaux': return S.grease.aux.find(x => x.id === id);
    case 'instr': return S.lab.instruments.find(x => x.id === id);
    case 'eq': return eqById(id);
    default: return null;
  }
}
// the drawer's content: kicker, title, subtitle, tone and body of the selected asset or zone
function parts() {
  const sel = ST.sel, zone = !sel && ST.zone;
  if (!sel && !zone) return null;
  let kicker, title, subT = null, body, t = 'idle';
  if (sel) {
    const o = findSel(sel);
    kicker = KIND[sel.kind] || 'Detail';
    if (!o) { title = sel.id; body = [empty(sel.kind === 'truck' ? 'This truck has left the site.' : sel.kind === 'iso' ? 'This ISO tank has left the site.' : sel.kind === 'sample' ? 'This sample is no longer in the recent list.' : 'This item is no longer on site.')]; }
    else switch (sel.kind) {
      case 'order': title = o.id; subT = o.customer; t = orderTone(o); body = dOrder(o); break;
      case 'qa':
        title = o.asset; subT = o.state; t = o.closed == null ? 'warn' : 'ok';
        body = [dl([['Opened', TM(o.opened)], ['Product', shortOf(o.code)], ['Owner', 'Quality officer'], ['Closed', TM(o.closed)]]),
          ...o.history.map(v => sub(v.outcome + ' · ' + TM(v.at), traceLinks([v.id]), para([v.prop, v.remedy].filter(Boolean).join(' · ')))),
          o.closed == null ? para(o.next != null ? 'Resample due ' + TM(o.next) : 'Awaiting ' + o.sample) : null]; break;
      case 'vessel': title = o.name; subT = o.label; t = o.pause ? 'warn' : tone(o.state); body = dVessel(o); break;
      case 'tank': title = o.id; subT = o.free ? 'Free swing tank' : (GRD(o.code) || HUB.info.COMP[o.code] || { label: shortOf(o.code) }).label; t = o.free ? 'idle' : o.state === 'QC hold' || o.q === 'On hold' ? 'warn' : tone(o.status); body = dTank(o); break;
      case 'blender': title = o.id; subT = sizeOf(o); t = blenderTone(o); body = dBlender(o); break;
      case 'gunit': title = o.id; subT = o.kind; t = unitTone(o); body = dGunit(o); break;
      case 'hopper': title = o.id; subT = 'Grease hopper · 15 t'; t = !o.code ? 'idle' : o.q === 'Released' ? 'ok' : 'warn'; body = dHopper(o); break;
      case 'batch': title = o.id.replace('BLD-MLB-', ''); subT = (GRD(o.code) || {}).label || o.code; t = batchTone(o); body = dBatch(o); break;
      case 'line': title = o.id; subT = `${HUB.info.HALLS[o.hall]} · ${FMT_LABEL[o.fmt]}`; t = lineTone(o); body = dLine(o); break;
      case 'blow': title = o.id; subT = o.makes === 'bottles' ? '1 L bottle blow moulder' : '4/5 L can blow moulder'; t = o.fault ? 'crit' : o.state === 'Running' ? 'run' : 'warn'; body = [dl([['State', o.fault ? 'Fault' : o.state, { f: 'sans' }], ['Rate', `${D.fmt(o.rate)} per hour`], ['Buffer', `${D.fmt(S.materials[o.makes].stock)} pcs · ${HRS(S.materials[o.makes].coverH * 60)}`], o.fault ? ['Back in production', TM(o.fault.until)] : null])]; break;
      case 'sample': title = o.id.replace('S-MLB-', ''); subT = `${o.type} · ${shortOf(o.code)}`; t = smpTone(o); body = dSample(o); break;
      case 'truck': title = o.plate; subT = `${truckType(o)} · ${o.carrier}`; t = truckTone(o); body = dTruck(o); break;
      case 'bay': title = o.id; subT = HUB.info.BAY_CLASSES[o.cls]; t = o.fault ? 'crit' : o.state === 'Free' ? 'idle' : 'run'; body = dBay(o); break;
      case 'box': title = o.id; subT = `${o.size} container`; t = o.state === 'Staged' ? 'ok' : 'run'; body = dBox(o); break;
      case 'crane': title = o.id; subT = `ISO station bay ${o.bay}`; t = craneTone(o); body = dCrane(o); break;
      case 'iso': title = o.id; subT = (ISO_CAT[o.cat] || [o.cat])[0]; t = o.cat === 'RP' ? 'warn' : 'idle'; body = dIso(o); break;
      case 'train': title = o.id; subT = o.name; t = o.state === 'Working' ? 'run' : tone(o.state); body = dTrain(o); break;
      case 'rmg': title = o.id; subT = 'Rail-mounted gantry crane'; t = o.fault ? 'crit' : o.state === 'Working' ? 'run' : 'idle'; body = [dl([['State', o.fault ? 'Fault' : o.state, { f: 'sans' }], ['Train', o.train || '—'], ['Moves today', D.fmt(o.movesToday)]])]; break;
      case 'grade': title = o.short; subT = o.label; body = dGrade(o); break;
      case 'sc': title = o.id; subT = 'Stacker crane · high-bay store'; t = o.fault ? 'crit' : 'run'; body = dSc(o); break;
      case 'wash': title = o.id; subT = 'ISO tank wash bay'; t = o.iso ? 'run' : 'idle'; body = dWash(o); break;
      case 'jetty': title = o.id; subT = `${o.name} · ${o.role}`; t = o.closed ? 'warn' : o.vessel ? 'run' : 'idle'; body = dJetty(o); break;
      case 'track': title = o.id; subT = o.role; t = o.train ? 'run' : 'idle'; body = dTrack(o); break;
      case 'slot': title = slotName(o.id); subT = `ISO yard slot${o.id >= 150 && o.id < 180 ? ' · steam heating point' : ''}`; t = S.isos.some(y => y.slot === o.id) ? 'run' : 'idle'; body = dSlot(o.id); break;
      case 'gaux': title = o.id; subT = o.kind; t = o.fault ? 'crit' : o.state === 'Running' ? 'run' : 'idle'; body = dGaux(o); break;
      case 'instr': title = o.label; subT = 'QC laboratory instrument'; t = o.down ? 'warn' : 'ok'; body = dInstr(o); break;
      case 'eq': title = o.id; subT = o.label; t = o.tone === 'ok' ? 'ok' : o.tone; body = dEq(o); break;
      default: title = sel.id; body = [empty('No details.')];
    }
  } else { kicker = 'Zone'; title = ZONES[zone] || zone; const dg = DRILL[zone]; body = [dg && A.drill && !ctx.embed && ST.drill !== dg ? div({ key: 'zoom', display: 'flex', gap: 8, flexWrap: 'wrap' }, btn('Zoom into zone', () => A.drill(dg), { key: 'zb', primary: true }), DRILL_GROUPS[dg].three ? btn('View in 3D', () => open3D(DRILL_GROUPS[dg].three), { key: 'z3' }) : null) : null, ...zoneBody(zone)]; }
  return { kicker, title, subT, t, body: body.filter(Boolean), sel, zone, mono: !!sel && sel.kind !== 'grade' && sel.kind !== 'vessel' && sel.kind !== 'instr' };
}
function drawer() {
  const p = parts(); if (!p) return null;
  const { kicker, title, subT, t, body, sel, zone } = p;
  const mob = ctx.mobile;
  return h('aside', { key: 'drawer', className: 'tn-drawer sh-drawer', role: 'complementary', 'aria-label': `${kicker}: ${title}`, style: { position: 'absolute', top: 0, right: 0, bottom: 0, width: mob ? '100%' : 'min(440px, 100%)', zIndex: 6, background: 'var(--surf)', borderLeft: '1px solid var(--pBd)', boxShadow: mob ? 'none' : '-10px 0 28px rgba(20,24,28,.12)', display: 'flex', flexDirection: 'column', minWidth: 0 } },
    div({ flex: 'none', display: 'flex', alignItems: 'flex-start', gap: 10, padding: '16px 16px 12px', borderBottom: '1px solid var(--line2)', minWidth: 0 },
      div({ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 },
        h('h2', { style: { margin: 0, fontSize: 22, fontWeight: 500, letterSpacing: '-.015em', lineHeight: 1.2, fontFamily: sel && sel.kind !== 'grade' && sel.kind !== 'vessel' && sel.kind !== 'instr' ? 'var(--fid)' : 'var(--fsans)', overflowWrap: 'anywhere' } }, title),
        span({ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: 'var(--ink3)', overflowWrap: 'anywhere', minWidth: 0 }, t !== 'idle' ? dot(t, 7) : null, span({ minWidth: 0 }, subT ? `${kicker} · ${subT}` : kicker))),
      sel && ST.zone ? h('button', { onClick: () => A.back(), title: 'Back to the zone', 'aria-label': 'Back to the zone', className: 'sh-press', style: { flex: 'none', height: 32, padding: '0 10px', border: '1px solid var(--line)', background: 'var(--surf)', color: 'var(--ink)', fontSize: 12.5, cursor: 'pointer' } }, 'Back') : null,
      h('button', { onClick: () => A.close(), title: 'Close (Esc)', 'aria-label': 'Close details', className: 'sh-press', style: { flex: 'none', width: 32, height: 32, border: '1px solid var(--line)', background: 'var(--surf)', color: 'var(--ink)', fontSize: 18, lineHeight: 1, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, '×')),
    h('div', { key: 'dbody-' + (sel ? sel.kind + sel.id : zone), className: 'tn-fade', style: { flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '12px 14px 18px', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 } }, ...body.filter(Boolean)));
}

// ── entry point ──
let TANKS0 = null;
function prime(h_, D_, ctx_, st, act) {
  h = h_; D = D_; ctx = ctx_; I = ctx_.I; ST = st || {}; A = act; HUB = D_.HUB; S = HUB && HUB.state;
  if (!S || !S.ready) return false;
  if (!TANKS0) {
    TANKS0 = { BOT: [], ADD: [], FPT: [], AUX: [] }; const all = {};
    D.term('MLB').tanks.forEach(t => { TANKS0[t.zone].push(t); all[t.id] = t; });
    TANKS0.FPT.sort((a, b) => a.id < b.id ? -1 : 1); S._all = all;
  }
  S._tanks = TANKS0;
  return true;
}
// details of one asset ({ sel: { kind, id } }) or zone ({ zone }) for another host, such as the mobile app (ctx.embed hides links to desktop tabs)
export function detail(h_, D_, ctx_, st, act) { return prime(h_, D_, ctx_, st, act) ? parts() : null; }
// the whole site plan on its own, for a host that only shows it (wall mode): nothing on it opens anything
export function sitePlan(h_, D_, ctx_) { const none = () => {}; return prime(h_, D_, ctx_, {}, { sel: none, zone: none, drill: none, tab: none, set: none, hover: none, close: none, back: none, go: none }) ? plan() : null; }
export function view(h_, D_, ctx_, st, act) {
  if (!prime(h_, D_, ctx_, st, act)) return null;
  const tab = TABS.some(([id]) => id === ST.tab) ? ST.tab : 'plan';
  const tabs = { plan: planTab, orders: ordersTab, marine: marineTab, tanks: tanksTab, blend: blendTab, fill: fillTab, wh: whTab, iso: isoTab, lab: labTab, products: productsTab, log: logTab };
  return { header: header(), tabs: tabBar(tab), body: h('div', { key: 'tab-' + tab, className: 'tn-fade', style: { display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 } }, tabs[tab]()), drawer: drawer() };
}
// resolve an asset id from a search result or a focus link to a selection
export function resolve(D_, id) {
  const S2 = D_.HUB && D_.HUB.state; if (!S2 || !id) return null;
  const x = String(id).split(' ')[0];
  if (S2.orders.some(o => o.id === x)) return { kind: 'order', id: x };
  if (D_.term('MLB').tanks.some(t => t.id === x)) return { kind: 'tank', id: x };
  if (S2.blenders.some(b => b.id === x)) return { kind: 'blender', id: x };
  if (S2.lines.some(l => l.id === x)) return { kind: 'line', id: x };
  if (S2.isoCranes.some(c => c.id === x)) return { kind: 'crane', id: x };
  if (S2.grease.units.some(u => u.id === x)) return { kind: 'gunit', id: x };
  if (S2.grease.hoppers.some(u => u.id === x)) return { kind: 'hopper', id: x };
  if (S2.blow.some(m => m.id === x)) return { kind: 'blow', id: x };
  if (S2.rail.cranes.some(c => c.id === x)) return { kind: 'rmg', id: x };
  if (S2.bays.some(b => b.id === x)) return { kind: 'bay', id: x };
  if (S2.batches.some(b => b.id === id)) return { kind: 'batch', id };
  if (S2.samples.some(b => b.id === id)) return { kind: 'sample', id };
  if (D_.HUB.info.GRADE[id]) return { kind: 'grade', id };
  if (S2.warehouse.cranes.some(c => c.id === x)) return { kind: 'sc', id: x };
  if (S2.grease.aux.some(u => u.id === x)) return { kind: 'gaux', id: x };
  if (S2.iso.wash.some(w => w.id === x)) return { kind: 'wash', id: x };
  if (S2.jetties.some(j => j.id === x)) return { kind: 'jetty', id: x };
  if (S2.rail.tracks.some(t => t.id === x)) return { kind: 'track', id: x };
  const jn = S2.jetties.find(j => j.name === id); if (jn) return { kind: 'jetty', id: jn.id };
  const ins = S2.lab.instruments.find(i => i.label === id || i.id === x); if (ins) return { kind: 'instr', id: ins.id };
  const ves = S2.vessels.find(v => v.name === id); if (ves) return { kind: 'vessel', id: ves.id };
  if (S2.trains.some(t => t.id === id)) return { kind: 'train', id };
  if (S2.isos.some(t => t.id === id)) return { kind: 'iso', id };
  return null;
}
// plain helpers for hosts that draw their own screens (the mobile app): labels and tones as the console shows them
export function info(D_) {
  D = D_; HUB = D_.HUB; S = HUB && HUB.state;
  return { truckType, truckTone, cargoOf, lineTone, FMT: FMT_LABEL, HALLS: HUB.info.HALLS, VCLS: HUB.info.VCLS, grade: c => GRD(c) || HUB.info.COMP[c] || { label: shortOf(c) } };
}
