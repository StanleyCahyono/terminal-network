// Network map for the phone: a light 2D map of the archipelago drawn as SVG from geo/indonesia.json (the coastlines the
// console's 3D map uses), every terminal as a dot sized by storage and coloured by state, ships alongside and at anchor
// next to their terminal, ships under way on the sea lanes with a short trail, and close up the fuel stations each fuel
// terminal supplies by road (sim/world.js, simulated). The overview shows it as a card; the map screen fills the phone
// and pans and pinches, and a tap on a ship under way or a station opens its details.
// Light graphics: no animations or pulses, presets jump instead of gliding. Reduced motion: nothing animates.
import { h, useState, useEffect, useRef, useMemo, useLayoutEffect, ic, cx, haptic, fmt, pct, big, plabel, swatch, when, Section, Group, Row, Chips, StateText, Sw, KV, Bar } from './kit.js';
import { Screen } from './shell.js';
import * as W from '../sim/world.js?v=42';

// ── projection: equirectangular around the middle of the archipelago, 10 map units per degree of latitude ──
const LON0 = 117.5, LAT0 = -2.5, COS0 = Math.cos(LAT0 * Math.PI / 180), K = 10;
const PX = lon => (lon - LON0) * COS0 * K, PY = lat => -(lat - LAT0) * K;
export const VIEWS = {
  all: { label: 'Indonesia', box: [94.6, -11.2, 138.9, 6.4] },
  java: { label: 'Java', box: [105.3, -8.9, 115.6, -5.7] },
  sumatra: { label: 'Sumatra', box: [95.2, -6.2, 108.2, 4.6] },
  east: { label: 'East', box: [113.8, -9.8, 137.6, 0.4] },
};
const BOUND = [90, -15, 146, 11];
const GB = { x0: PX(91.5), x1: PX(145.5), y0: PY(10.5), y1: PY(-14.5) }; // the box geo/indonesia.json is clipped to, in map units
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const motionOn = () => document.documentElement.dataset.motion !== 'off' && document.documentElement.dataset.gfx !== 'light';
const isLight = () => document.documentElement.dataset.gfx === 'light';

// ── coastlines: fetched once, decoded to SVG paths in map units and to lon/lat rings for the land test ──
let GEO = null;
export function loadGeo() {
  if (!GEO) GEO = fetch(new URL('../geo/indonesia.json', import.meta.url).href).then(r => { if (!r.ok) throw new Error('geo ' + r.status); return r.json(); }).then(doc => {
    const u = doc.unit || 0.01, idx = [], main = [], other = [];
    doc.countries.forEach(c => c.polys.forEach(p => {
      const rings = p.map(f => { const pts = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; pts.push([x * u, y * u]); } return pts; });
      let a = 1e9, b = 1e9, cc = -1e9, d = -1e9; rings[0].forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); cc = Math.max(cc, x); d = Math.max(d, y); });
      idx.push({ rings, box: [a, b, cc, d] });
      const s = rings.map(r => 'M' + r.map(([lo, la]) => PX(lo).toFixed(1) + ' ' + PY(la).toFixed(1)).join('L') + 'Z').join('');
      (c.main ? main : other).push(s);
    }));
    return { idx, main: main.join(''), other: other.join('') };
  });
  return GEO;
}
function inRing(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function onLand(G, lon, lat) { for (const { rings, box } of G.idx) { if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue; if (inRing(rings[0], lon, lat) && !rings.slice(1).some(r => inRing(r, lon, lat))) return true; } return false; }
// the direction from a terminal towards open water (screen angle, 0 = east, counter-clockwise), found by sampling the coast
const SEA = {};
function seaDir(G, t) {
  if (SEA[t.id]) return SEA[t.id]; let best = { a: -Math.PI / 2, score: -1 };
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; let score = 0; [0.08, 0.15, 0.25, 0.4, 0.6, 0.9].forEach((r, i) => { if (!onLand(G, t.lon + Math.cos(a) * r / COS0, t.lat + Math.sin(a) * r)) score += 6 - i * 0.6; }); if (score > best.score) best = { a, score }; }
  return (SEA[t.id] = best.a);
}

// ── live model: terminals with storage, state and live movements; ships per terminal ──
export function mapModel(D) {
  const maxS = Math.max(...D.TERMINALS.map(t => t.tanks.reduce((a, k) => a + k.nominal, 0)));
  const terms = D.TERMINALS.map(t => {
    const S = t.tanks.reduce((a, k) => a + k.nominal, 0), sm = t.superhub ? null : D.tsum(t, []), live = D.TRANSFERS.filter(x => x.term === t.id && (x.state === 'In progress' || x.state === 'Paused')).length;
    return { t, S, s: Math.sqrt(S / maxS), fill: sm && sm.cap ? sm.inv / sm.cap : null, inv: sm ? sm.inv : null, live, st: t.status === 'Operating' ? 'ok' : t.status === 'Restricted' ? 'warn' : 'crit' };
  });
  const seen = new Map(), NOW = D.NOW;
  D.TRANSFERS.filter(x => (x.marine || x.type === 'Ship loading') && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(x.state)).forEach(x => {
    const along = (x.active || x.state === 'In progress' || x.state === 'Paused') && x.state !== 'Scheduled' && x.state !== 'Delayed';
    if (!along && x.arrive != null && x.arrive > NOW) return; // ships still at sea are drawn under way (below)
    if (!along && x.arrive == null && x.start > NOW) return;
    const vessel = x.vessel || x.id, key = x.term + '|' + vessel, prev = seen.get(key);
    const s = { id: x.id, term: x.term, vessel, along, state: x.state, due: !along && x.arrive != null && x.arrive > NOW, code: x.code, berth: x.berth, flowing: x.state === 'In progress' };
    if (!prev || (s.along && !prev.along) || (!prev.along && !s.along && x.start < (D.TRANSFERS.find(y => y.id === prev.id) || {}).start)) seen.set(key, s);
  });
  const ships = [...seen.values()], sea = W.voyages(NOW).filter(v => v.atSea && v.pos);
  return { terms, ships, sea, along: ships.filter(s => s.along).length, anchor: ships.filter(s => !s.along && !s.due).length, due: ships.filter(s => s.due).length };
}

// ── the view: centre (map units) and scale (map units per screen pixel) ──
// fit a lon/lat box into the map, leaving room (pixels) for controls drawn over its top edge
function fitBox(box, cw, ch, top = 8) { const x0 = PX(box[0]), x1 = PX(box[2]), y0 = PY(box[3]), y1 = PY(box[1]), s = Math.max((x1 - x0) / Math.max(1, cw - 16), (y1 - y0) / Math.max(1, ch - top - 8)); return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - (top - 8) / 2 * s, s }; }
function clampView(v, cw, ch) {
  const all = fitBox(VIEWS.all.box, cw, ch), s = clamp(v.s, 0.012, all.s * 1.5);
  const bx0 = PX(BOUND[0]), bx1 = PX(BOUND[2]), by0 = PY(BOUND[3]), by1 = PY(BOUND[1]);
  return { s, cx: clamp(v.cx, bx0 + cw * s * .25, bx1 - cw * s * .25), cy: clamp(v.cy, by0 + ch * s * .25, by1 - ch * s * .25) };
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// ── the map itself ──
const stBox = sid => { const s = W.stationById(sid); return s ? [s.lon - 0.42, s.lat - 0.3, s.lon + 0.42, s.lat + 0.3] : null; };
export function NetMap({ app, preset = 'all', onPreset, interactive = false, height = 230, label, top = 8, focus = null }) {
  const D = app.D, wrap = useRef(null), [G, setG] = useState(null), [err, setErr] = useState(false), [sz, setSz] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(null), viewRef = useRef(null); viewRef.current = view;
  const anim = useRef(0), gest = useRef({ pts: new Map(), moved: false, start: null });
  useEffect(() => { let on = true; loadGeo().then(g => { if (on) setG(g); }).catch(() => { if (on) setErr(true); }); return () => { on = false; }; }, []);
  useLayoutEffect(() => { const el = wrap.current; if (!el) return; const f = () => setSz({ w: el.clientWidth, h: el.clientHeight }); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  // a preset glides (or jumps in light graphics and reduced motion) to its box
  useEffect(() => {
    const B = (focus && stBox(focus)) || (VIEWS[preset] && VIEWS[preset].box);
    if (!sz.w || !B) return; const to = fitBox(B, sz.w, sz.h, top), from = viewRef.current;
    cancelAnimationFrame(anim.current);
    if (!from || !motionOn()) { setView(to); return; }
    const t0 = performance.now(), d = 480, ls = Math.log(from.s), le = Math.log(to.s);
    const step = now => { const k = ease(Math.min(1, (now - t0) / d)); setView({ cx: from.cx + (to.cx - from.cx) * k, cy: from.cy + (to.cy - from.cy) * k, s: Math.exp(ls + (le - ls) * k) }); if (k < 1) anim.current = requestAnimationFrame(step); };
    anim.current = requestAnimationFrame(step); return () => cancelAnimationFrame(anim.current);
  }, [preset, focus, sz.w, sz.h]);
  const M = useMemo(() => mapModel(D), [app.rev]);

  // ── pan and pinch (map screen only) ──
  const ptr = e => { const r = wrap.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = e => { if (!interactive) return; cancelAnimationFrame(anim.current); const g = gest.current; if (!g.pts.size) g.moved = false; g.pts.set(e.pointerId, ptr(e)); g.start = { view: viewRef.current, pts: new Map(g.pts) }; };
  const move = e => {
    const g = gest.current; if (!interactive || !g.pts.has(e.pointerId) || !g.start || !g.start.view) return;
    g.pts.set(e.pointerId, ptr(e)); const v0 = g.start.view, ids = [...g.pts.keys()];
    if (ids.length === 1) { const a = g.start.pts.get(ids[0]), b = g.pts.get(ids[0]); if (!a) return; const dx = b.x - a.x, dy = b.y - a.y; if (!g.moved && Math.hypot(dx, dy) < 6) return; if (!g.moved) { g.moved = true; try { wrap.current.setPointerCapture(e.pointerId); } catch (x) {} } setView(clampView({ cx: v0.cx - dx * v0.s, cy: v0.cy - dy * v0.s, s: v0.s }, sz.w, sz.h)); onPreset && onPreset(null); return; }
    const [i, j] = ids, a0 = g.start.pts.get(i), b0 = g.start.pts.get(j), a1 = g.pts.get(i), b1 = g.pts.get(j); if (!a0 || !b0) return;
    g.moved = true; const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1, m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }, m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
    const s = v0.s * d0 / d1, wx = v0.cx + (m0.x - sz.w / 2) * v0.s, wy = v0.cy + (m0.y - sz.h / 2) * v0.s; // the map point under the fingers stays under them
    setView(clampView({ s, cx: wx - (m1.x - sz.w / 2) * s, cy: wy - (m1.y - sz.h / 2) * s }, sz.w, sz.h)); onPreset && onPreset(null);
  };
  const up = e => { const g = gest.current; g.pts.delete(e.pointerId); g.start = g.pts.size ? { view: viewRef.current, pts: new Map(g.pts) } : null; };
  const wheel = e => { if (!interactive || !view) return; e.preventDefault(); const p = ptr(e), f = Math.exp(e.deltaY * 0.0015), s = view.s * f, wx = view.cx + (p.x - sz.w / 2) * view.s, wy = view.cy + (p.y - sz.h / 2) * view.s; setView(clampView({ s, cx: wx - (p.x - sz.w / 2) * s, cy: wy - (p.y - sz.h / 2) * s }, sz.w, sz.h)); onPreset && onPreset(null); };
  useEffect(() => { const el = wrap.current; if (!el || !interactive) return; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); });
  const zoomBy = f => { if (!view) return; haptic(4); setView(clampView({ ...view, s: view.s * f }, sz.w, sz.h)); onPreset && onPreset(null); };
  const tap = fn => e => { e.stopPropagation(); if (gest.current.moved) return; haptic(5); fn(); };

  // ── terminals and ships in screen pixels, pushed apart where sites crowd ──
  let overlay = null;
  if (view && G && sz.w) {
    const s = view.s, vx = view.cx - sz.w * s / 2, vy = view.cy - sz.h * s / 2, toX = lon => (PX(lon) - vx) / s, toY = lat => (PY(lat) - vy) / s;
    const zoomK = clamp(Math.log2(fitBox(VIEWS.all.box, sz.w, sz.h).s / s) * 0.25 + 1, 1, 1.5);
    const items = M.terms.map(m => ({ ...m, ax: toX(m.t.lon), ay: toY(m.t.lat), r: (3.2 + 5 * m.s) * zoomK })).map(m => ({ ...m, x: m.ax, y: m.ay }));
    for (let it = 0; it < 80; it++) { let mv = false; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, need = a.r + b.r + 2; if (d < need) { const k = (need - d) / 2 + 0.01, ux = d > 0.02 ? dx / d : Math.cos(i + j), uy = d > 0.02 ? dy / d : Math.sin(i + j); a.x -= ux * k; a.y -= uy * k; b.x += ux * k; b.y += uy * k; mv = true; } } if (!mv) break; }
    // tap targets: at least 15 px where there is room, never reaching into a neighbour's
    items.forEach(m => { const dn = Math.min(...items.filter(o => o !== m).map(o => Math.hypot(o.x - m.x, o.y - m.y))); m.hr = Math.max(m.r + 1, Math.min(Math.max(m.r + 6, 15), dn / 2)); });
    const byId = Object.fromEntries(items.map(m => [m.t.id, m])), on = m => m.x > -30 && m.x < sz.w + 30 && m.y > -30 && m.y < sz.h + 30;
    // ships: alongside on the sea side of the dot, waiting ones further out
    const shipEls = [], groups = {}; M.ships.forEach(sh => (groups[sh.term] = groups[sh.term] || []).push(sh));
    Object.entries(groups).forEach(([tid, list]) => { const m = byId[tid]; if (!m || !on(m)) return; const a = seaDir(G, m.t), ux = Math.cos(a), uy = -Math.sin(a), along = list.filter(x => x.along), wait = list.filter(x => !x.along).slice(0, 4);
      along.forEach((sh, i) => { const side = (i - (along.length - 1) / 2) * 7.5 * zoomK, rr = m.r + 6 * zoomK; shipEls.push({ sh, x: m.x + ux * rr - uy * side, y: m.y + uy * rr + ux * side, rot: Math.atan2(-uy, -ux) * 180 / Math.PI }); });
      wait.forEach((sh, i) => { const rr = m.r + (16 + i * 5 + (sh.due ? 5 : 0)) * zoomK, aa = a + (i % 2 ? 1 : -1) * (0.38 + 0.2 * Math.floor(i / 2)); shipEls.push({ sh, x: m.x + Math.cos(aa) * rr, y: m.y - Math.sin(aa) * rr, rot: (sh.vessel.length * 47) % 180 }); }); });
    // labels: largest sites first, right of the dot, else left, else above; skipped where they would collide
    const boxes = items.filter(on).map(m => [m.x - m.r, m.y - m.r, m.x + m.r, m.y + m.r]), hit = b => boxes.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]);
    const showLab = s < 0.09 || sz.w > 330, labels = [];
    if (showLab) items.filter(on).sort((a, b) => b.S - a.S).forEach(m => { const txt = String(m.t.short || m.t.name).replace(/^(IT|FT|AFT) /, ''), w = txt.length * 6.1 + 4, hh = 13;
      const cands = [[m.x + m.r + 4, m.y - hh / 2, 'start'], [m.x - m.r - 4 - w, m.y - hh / 2, 'end'], [m.x - w / 2, m.y - m.r - 3 - hh, 'middle'], [m.x - w / 2, m.y + m.r + 3, 'middle']];
      for (const [x, y, an] of cands) { const b = [x, y, x + w, y + hh]; if (b[0] < 2 || b[2] > sz.w - 2 || b[1] < 2 || b[3] > sz.h - 2 || hit(b)) continue; boxes.push(b); labels.push({ id: m.t.id, txt, x: an === 'start' ? x : an === 'end' ? x + w : x + w / 2, y: y + hh - 3, an }); break; } });
    // ships under way: heading-up marks with a short trail; amber where the berths ahead are closed for weather
    const onS = (x, y) => x > -20 && x < sz.w + 20 && y > -20 && y < sz.h + 20;
    const seaEls = M.sea.map(v => ({ v, x: toX(v.pos[0]), y: toY(v.pos[1]) })).filter(e => onS(e.x, e.y));
    // close up: the roads and fuel stations around the fuel terminals in view
    const near = s < 0.1, stEls = [], roadEls = [];
    if (near) W.STATION_TERMS.forEach(id => { const T = D.term(id), tx = toX(T.lon), ty = toY(T.lat); if (tx < -sz.w || tx > sz.w * 2 || ty < -sz.h || ty > sz.h * 2) return;
      const SS = W.stationState(id, D.NOW); W.roadsOf(id).forEach((pts, i) => roadEls.push(h('polyline', { key: 'r' + id + i, className: 'nm-road', points: pts.map(p => toX(p[0]).toFixed(1) + ',' + toY(p[1]).toFixed(1)).join(' ') })));
      (SS ? SS.stations : []).forEach(st => { const x = toX(st.lon), y = toY(st.lat); if (onS(x, y)) stEls.push({ st, x, y }); }); });
    const pulse = motionOn();
    overlay = h('svg', { className: 'nm-ov', width: sz.w, height: sz.h, viewBox: `0 0 ${sz.w} ${sz.h}`, role: 'group', 'aria-label': 'Terminals and ships' },
      ...roadEls,
      ...stEls.map(({ st, x, y }) => h('circle', { key: 'st' + st.id, className: cx('nm-st', st.status !== 'ok' && st.status), cx: x.toFixed(1), cy: y.toFixed(1), r: 3.4 })),
      ...stEls.filter(e => e.st.id === focus).map(({ st, x, y }) => h('circle', { key: 'sf' + st.id, className: 'nm-st-on', cx: x.toFixed(1), cy: y.toFixed(1), r: 8 })),
      ...items.filter(m => Math.hypot(m.x - m.ax, m.y - m.ay) > 2.5 && on(m)).map(m => h('g', { key: 'l' + m.t.id, className: 'nm-lead' }, h('line', { x1: m.ax, y1: m.ay, x2: m.x, y2: m.y }), h('circle', { cx: m.ax, cy: m.ay, r: 1.6 }))),
      ...seaEls.map(({ v }) => h('polyline', { key: 'w' + v.id, className: 'nm-trail', points: v.trail.map(p => toX(p[0]).toFixed(1) + ',' + toY(p[1]).toFixed(1)).join(' ') })),
      ...seaEls.map(({ v, x, y }) => h('g', { key: 'v' + v.id, className: cx('nm-ship', 'sea', v.closure && 'closed'), 'data-voyage': v.id, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${v.hdg.toFixed(0)}) scale(${(0.8 * zoomK).toFixed(2)})` }, h('path', { d: 'M0 -6.5L2.6 -3.4V5.2H-2.6V-3.4Z' }))),
      ...shipEls.map(({ sh, x, y, rot }) => h('g', { key: 's' + sh.term + sh.vessel, className: cx('nm-ship', sh.along ? 'along' : sh.due ? 'due' : 'wait', sh.state === 'Delayed' && 'late'), transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)}) scale(${(0.8 * zoomK).toFixed(2)})`, style: sh.along ? { '--pc': swatch(sh.code) } : null },
        h('path', { d: 'M0 -6.5L2.6 -3.4V5.2H-2.6V-3.4Z' }))),
      ...items.filter(on).map(m => h('g', { key: 't' + m.t.id, className: cx('nm-t', 'st-' + m.st), transform: `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})` },
        pulse && m.live ? h('circle', { className: 'nm-pulse', r: m.r }) : null,
        h('circle', { className: 'nm-dot', r: m.r }))),
      ...labels.map(l => h('text', { key: 'x' + l.id, className: 'nm-lab', x: l.x, y: l.y, textAnchor: l.an }, l.txt)),
      // hit targets last, so a tap on a ship or a label still finds its terminal; ships on top of their terminal
      ...items.filter(on).map(m => h('circle', { key: 'h' + m.t.id, className: 'nm-hit', cx: m.x, cy: m.y, r: m.hr, role: 'button', tabIndex: 0, 'aria-label': `${m.t.name}, ${m.t.status}${m.fill != null ? `, ${pct(m.fill)} full` : ''}${m.live ? `, ${m.live} live` : ''}`, 'data-term': m.t.id,
        onClick: tap(() => app.push(m.t.superhub ? 'hub' : 'terminal', m.t.superhub ? [] : [m.t.id])), onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); app.push(m.t.superhub ? 'hub' : 'terminal', m.t.superhub ? [] : [m.t.id]); } } })),
      ...(interactive ? shipEls.map(({ sh, x, y }) => h('circle', { key: 'hs' + sh.term + sh.vessel, className: 'nm-hit', cx: x, cy: y, r: 9, role: 'button', 'aria-label': `${sh.vessel}, ${sh.along ? (sh.state === 'Paused' ? 'paused alongside' : 'alongside') : sh.due ? 'due' : 'at anchor'} at ${D.term(sh.term).short || D.term(sh.term).name}`, 'data-ship': sh.id, onClick: tap(() => app.push('transfer', [sh.id])) })) : []),
      ...(interactive ? seaEls.map(({ v, x, y }) => h('circle', { key: 'hv' + v.id, className: 'nm-hit', cx: x, cy: y, r: 10, role: 'button', tabIndex: 0, 'aria-label': `${v.vessel}, under way to ${v.toName}${v.etaAt != null ? ', due ' + D.tm(v.etaAt, v.tz) : ''}`, 'data-voyage': v.id, onClick: tap(() => openVoyage(app, v.id)), onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVoyage(app, v.id); } } })) : []),
      ...(interactive ? stEls.map(({ st, x, y }) => h('circle', { key: 'hst' + st.id, className: 'nm-hit', cx: x, cy: y, r: 9, role: 'button', tabIndex: 0, 'aria-label': `${st.name}, ${st.town}, ${st.days.toFixed(1)} days of stock`, 'data-station': st.id, onClick: tap(() => openStation(app, st.id)), onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStation(app, st.id); } } })) : []));
  }
  const vb = view && sz.w ? `${(view.cx - sz.w * view.s / 2).toFixed(2)} ${(view.cy - sz.h * view.s / 2).toFixed(2)} ${(sz.w * view.s).toFixed(2)} ${(sz.h * view.s).toFixed(2)}` : '0 0 1 1';
  return h('div', { ref: wrap, className: cx('nm', interactive && 'nm-live'), style: { height }, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, role: 'region', 'aria-label': label || 'Network map' },
    G ? h('svg', { className: 'nm-land', width: sz.w || 1, height: sz.h || 1, viewBox: vb, preserveAspectRatio: 'none', 'aria-hidden': true },
      h('defs', null, ...[['nmfT', 0, 0, 0, 1], ['nmfB', 0, 1, 0, 0], ['nmfL', 0, 0, 1, 0], ['nmfR', 1, 0, 0, 0]].map(([id, x1, y1, x2, y2]) => h('linearGradient', { key: id, id, x1, y1, x2, y2 }, h('stop', { offset: 0, className: 'nm-fs', stopOpacity: 1 }), h('stop', { offset: 1, className: 'nm-fs', stopOpacity: 0 })))),
      h('path', { className: 'nm-n', d: G.other }), h('path', { className: 'nm-i', d: G.main }),
      // the coastline file is clipped to its box: fade the land into the sea there, and keep the sea beyond it plain
      h('g', { className: 'nm-edge' }, h('rect', { x: GB.x0, y: GB.y0, width: GB.x1 - GB.x0, height: 22, fill: 'url(#nmfT)' }), h('rect', { x: GB.x0, y: GB.y1 - 22, width: GB.x1 - GB.x0, height: 22, fill: 'url(#nmfB)' }),
        h('rect', { x: GB.x0, y: GB.y0, width: 22, height: GB.y1 - GB.y0, fill: 'url(#nmfL)' }), h('rect', { x: GB.x1 - 22, y: GB.y0, width: 22, height: GB.y1 - GB.y0, fill: 'url(#nmfR)' }),
        h('path', { d: `M${GB.x0 - 2000} ${GB.y0 - 2000}H${GB.x1 + 2000}V${GB.y1 + 2000}H${GB.x0 - 2000}ZM${GB.x0 + 0.5} ${GB.y0 + 0.5}V${GB.y1 - 0.5}H${GB.x1 - 0.5}V${GB.y0 + 0.5}Z`, fillRule: 'evenodd', className: 'nm-out' }))) : h('div', { className: 'nm-wait' }, err ? 'The map could not load. Terminals are listed below.' : 'Loading the map…'),
    overlay,
    interactive ? h('div', { className: 'nm-zoom' }, h('button', { onClick: () => zoomBy(0.6), 'aria-label': 'Zoom in' }, ic('plus', 20, { w: 2.2 })), h('button', { onClick: () => zoomBy(1 / 0.6), 'aria-label': 'Zoom out' }, ic('minus', 20, { w: 2.2 }))) : null);
}

// legend: what the dots and ship marks mean
export function MapLegend({ M }) {
  return h('div', { className: 'nm-leg' },
    h('span', null, h('i', { className: 'nm-k st-ok' }), 'Operating'), h('span', null, h('i', { className: 'nm-k st-warn' }), 'Restricted'),
    h('span', null, h('i', { className: 'nm-ks along' }), `${M.along} alongside`), h('span', null, h('i', { className: 'nm-ks wait' }), `${M.anchor + M.due} waiting`),
    h('span', null, h('i', { className: 'nm-ks sea' }), `${M.sea.length} under way`));
}

// a ship under way: where it is going, its cargo, when it arrives, and the weather at its berth
function VoyageSheet({ app, id }) {
  const D = app.D, v = W.voyage(id, D.NOW);
  if (!v) return h('div', { style: { padding: '8px 20px 28px', color: 'var(--ink3)', fontSize: 15 } }, 'This ship has arrived or sailed out of the picture.');
  const dT = D.term(v.to), etz = dT ? dT.tz : 'WIB', P = v.code ? D.prod(v.code) : null, tr = v.tr ? D.TRANSFERS.find(x => x.id === v.tr) : null;
  const rows = [['Cargo', P ? `${P.label}${v.qty ? ' · ' + fmt(v.qty) + ' kL' : ''}` : (v.label || '—')], ['From', v.fromName], ['To', v.toName + (v.berth ? ' · ' + v.berth : '')],
    v.atSea ? ['Due', D.tm(v.etaAt, etz)] : ['Due', D.tm(v.eta, v.tz)], v.atSea ? ['Speed', `${v.speedNow.toFixed(1)} kn, heading ${W.compass(v.hdg)}`] : null, v.atSea ? ['To go', `${fmt(v.left)} nm`] : null, v.voyage ? ['Voyage', v.voyage] : null];
  return h('div', { className: 'vs', style: { padding: '0 0 24px' } },
    h('div', { style: { padding: '0 var(--gut) 12px' } }, h('div', { style: { fontSize: 15, color: 'var(--ink2)', marginBottom: 8 } }, v.kind === 'departing' ? `Sailed from ${v.fromName}` : v.kind === 'planned' ? `Next call at ${v.tName}` : `Inbound to ${v.tName}`),
      h(Bar, { v: v.progress }), h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--ink3)', marginTop: 6 } }, h('span', null, `${pct(v.progress)} of the way`), h('span', null, v.atSea ? `${fmt(v.left)} nm to go` : ''))),
    h(KV, { rows: rows.filter(Boolean) }),
    v.closureText ? h('div', { style: { margin: '12px var(--gut) 0', display: 'flex', gap: 8, color: 'var(--warnInk)', fontSize: 14, lineHeight: 1.4 } }, h('span', { style: { flex: 'none', marginTop: 1 } }, ic('warn', 16, { w: 2.2 })), v.closureText) : null,
    tr ? h('div', { style: { padding: '14px var(--gut) 0' } }, h('button', { className: 'btn secondary', onClick: () => app.push('transfer', [tr.id]) }, 'Open transfer')) : null,
    h('p', { style: { margin: '12px var(--gut) 0', fontSize: 12.5, color: 'var(--ink3)' } }, v.kind === 'planned' ? 'Next call, not yet nominated as a transfer.' : 'Position worked out from the planned times.'));
}
export const openVoyage = (app, id) => { const v = W.voyage(id, app.D.NOW); app.sheet({ title: v ? v.vessel : 'Ship', body: () => h(VoyageSheet, { app, id }) }); };
function StationSheet({ app, id }) {
  const D = app.D, T = D.term(id.split('-')[0]), S = T && W.stationState(T.id, D.NOW), s = S && S.stations.find(x => x.id === id);
  if (!s) return h('div', { style: { padding: '8px 20px 28px', color: 'var(--ink3)' } }, 'Station not found.');
  const n = s.next || s.priorityGrade.next, at = x => D.tm(x, T.tz), name = T.short || T.name;
  const status = n.issue || (!Number.isFinite(n.acceptAt) ? 'Held at terminal' : !n.confirmed ? 'Proposed' : n.unloading ? 'Unloading' : n.onRoad ? 'En route' : 'Booked');
  return h('div', { style: { padding: '0 0 24px' } },
    h('div', { style: { padding: '0 var(--gut) 12px' } }, h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 6 } }, h('b', { className: 'num', style: { fontSize: 34, fontWeight: 300, letterSpacing: '-.03em', color: s.status === 'ok' ? 'var(--ink)' : s.status === 'dry' ? 'var(--critInk)' : 'var(--warnInk)' } }, s.days < 10 ? s.days.toFixed(1) : '10+'), h('span', { style: { color: 'var(--ink3)' } }, 'days of stock')),
      h(Bar, { v: s.fill, color: s.status === 'dry' ? 'var(--crit)' : s.status === 'low' ? 'var(--warn)' : 'var(--ink2)' })),
    h(KV, { rows: [['Stock', `${fmt(s.stock)} of ${fmt(s.cap)} kL`], ['Sales', `About ${fmt(s.sales)} kL a day`],
      ...s.grades.map(g => [g.code + ' · ' + fmt(g.stock, 1) + ' kL', g.stock <= 0 ? 'Empty' : 'Runs out ' + at(g.runoutAt), g.atRisk ? { color: 'var(--warnInk)' } : null]),
      ['Supplied from', `${name} · ${s.km} km`], ['Next delivery', n.kl + ' kL ' + n.code + ' · ' + status],
      n.plate && ['Truck', n.plate], Number.isFinite(n.acceptAt) && !n.issue && ['Unload complete', at(n.acceptAt)],
      ['Last delivery', s.last ? fmt(s.last.acceptedKL, 1) + ' kL ' + s.last.code + ' · ' + at(s.last.acceptAt) + (s.last.signedBy ? ' · signed' : ' · provisional') : 'None this run']] }),
    h('div', { style: { padding: '14px var(--gut) 0' } }, h('button', { className: 'btn secondary', onClick: () => app.push('stations', [T.id]) }, 'Open dispatch and receipts')));
}
export const openStation = (app, id) => { const s = W.stationById(id); app.sheet({ title: s ? s.name : 'Fuel station', body: () => h(StationSheet, { app, id }) }); };

// overview card: fitted map with a Java preset; expand opens the map screen
export function MapCard({ app }) {
  const [v, setV] = useState('all'), M = useMemo(() => mapModel(app.D), [app.rev]);
  return h(Section, { title: 'Network', action: 'Full map', onAction: () => app.push('map', [v]) },
    h('div', { className: 'card nm-card' },
      h(NetMap, { app, preset: v, height: 230, top: 50, label: 'Network map. Tap a terminal to open it.' }),
      h('div', { className: 'nm-bar' }, h('div', { className: 'nm-seg', role: 'group', 'aria-label': 'Map view' }, ...['all', 'java'].map(k => h('button', { key: k, 'aria-pressed': v === k ? 'true' : 'false', onClick: () => { haptic(4); setV(k); } }, VIEWS[k].label))))),
    h(MapLegend, { M }));
}

// full-screen map: presets, pinch and drag, and the ships listed below
export function MapScreen({ p, app }) {
  const focus0 = p[0] && String(p[0]).startsWith('stn:') ? String(p[0]).slice(4) : null;
  const D = app.D, [v, setV0] = useState(VIEWS[p[0]] ? p[0] : focus0 ? null : 'all'), [focus, setFocus] = useState(focus0), M = useMemo(() => mapModel(D), [app.rev]);
  const setV = x => { setFocus(null); setV0(x); };
  const sea = M.sea.filter(x => x.kind !== 'departing').sort((a, b) => a.etaAt - b.etaAt), NW = W.stationNetwork(D.NOW);
  const ships = M.ships.slice().sort((a, b) => (b.along - a.along) || (a.term + a.vessel).localeCompare(b.term + b.vessel));
  return h(Screen, { title: 'Network map' },
    h('div', { style: { paddingTop: 6 } }, h(Chips, { value: v || '', onChange: x => setV(x), label: 'Map view', items: Object.entries(VIEWS).map(([k, x]) => [k, x.label]) })),
    h('div', { className: 'card nm-card nm-full' }, h(NetMap, { app, preset: v, onPreset: setV, focus, interactive: true, height: 'min(440px, 54vh)', label: 'Network map. Drag to pan, pinch to zoom, tap a terminal, ship or station to open it.' })),
    h(MapLegend, { M }),
    h(Section, { small: true }, h(Group, null, h(Row, { icon: 'drop', iconBg: NW.low ? 'var(--warn)' : '#2f6fc0', title: 'Fuel stations', sub: `${NW.n} stations · ${NW.delivered} of ${NW.planned} deliveries today`, value: NW.low ? String(NW.low) : null, valueSub: NW.low ? 'running low' : null, onPress: () => app.push('stations') }))),
    sea.length ? h(Section, { title: `Under way · ${sea.length}`, small: true, foot: 'Ships due in the next two days, on their sea lanes. Positions are worked out from the planned times.' }, h(Group, null, ...sea.slice(0, 12).map(x => { const dT = D.term(x.to);
      return h(Row, { key: x.id, icon: 'ship', iconSoft: !x.closure, iconBg: x.closure ? 'var(--warn)' : undefined, title: x.vessel, sub: `${x.fromName} → ${x.toName}`, sub2: x.closure ? h(StateText, { t: 'warn' }, 'Berths closed for weather on arrival') : `${fmt(x.left)} nm to go · ${x.speedNow.toFixed(1)} kn`, value: D.tm(x.etaAt, dT ? dT.tz : 'WIB', { tz: false }), valueSub: 'due', onPress: () => openVoyage(app, x.id) }); }))) : null,
    h(Section, { title: `At the terminals · ${ships.length}`, small: true, foot: 'Ships alongside and at anchor.' }, ships.length ? h(Group, null, ...ships.map(sh => { const T = D.term(sh.term);
      return h(Row, { key: sh.term + sh.vessel, lead: h(Sw, { c: sh.code }), title: sh.vessel, sub: `${T.short || T.name}${sh.berth ? ' · ' + sh.berth : ''}`, sub2: h(StateText, { t: sh.along ? (sh.state === 'Paused' ? 'warn' : 'ok') : sh.state === 'Delayed' ? 'warn' : 'idle' }, sh.along ? (sh.state === 'Paused' ? 'Paused alongside' : 'Alongside') : sh.due ? 'Due' : sh.state === 'Delayed' ? 'Delayed at anchor' : 'At anchor'), onPress: () => app.push('transfer', [sh.id]) }); }))
      : h('div', { className: 'card', style: { color: 'var(--ink3)', fontSize: 15 } }, 'No ships at the terminals.')));
}
