// Terminal schematic: an operator overview mimic in the console's own world. A quiet graphite field (the ISA-101 discipline:
// grey for normal, colour for product identity and for state), cylinders with their real roof types, valves that show the
// line-up, pumps that turn while they run, and each live movement flowing in its product colour.
// Every label is fitted with real text measurement, so labels never collide; elements carry stable keys so selection,
// hover and live updates transition smoothly instead of being re-created.
import { DY, FADE_IN, H, M1X, M2X, NOW_, OW, OX, PAL, PCX, QUAY, ROADX, RY, SANS, STATE_OK, STATIC, SUCX, TX0, TX1, T_FAST, T_SLOW, UH, UY, W, WATER, clip, hashS, pick, rpath, setNow, textW, tx, wave2, wrapW, ROADW, RACK0, RACK1 } from './sch-base.js?v=42';
import { route } from './sch-layout.js?v=44';
import { tank, planTank } from './sch-tanks.js?v=42';
import { renderAtlas } from './atlas-plan.js?v=1';
export { W, H } from './sch-base.js?v=42';
export { mapSources } from './site-atlas.js?v=1';
export { layout, route } from './sch-layout.js?v=44';

// Shed geometry for the plan: fit the sheds into the gantry area at one scale (turned 90° when that fits better), and for every
// bay its lane centre, its loading arm and the point on the shed's header above it, in shed and in plan coordinates.
function shedGeo(n, sheds, real) {
  const pad = 8, ax0 = n.x + pad, ay0 = n.y + 8, aw = n.w - 2 * pad, ah = n.h - 8 - 22;
  const corners = (g, rot) => { const [x, y, l, w, a] = g, an = (a + rot) * Math.PI / 180, c = Math.cos(an), s2 = Math.sin(an), [X, Y] = rot ? [-y, x] : [x, y];
    return [[-l / 2, -w / 2 - 8], [l / 2, -w / 2 - 8], [l / 2, w / 2 + 8], [-l / 2, w / 2 + 8]].map(([u, v]) => [X + u * c - v * s2, Y + u * s2 + v * c]); };
  const fit = rot => { const P = sheds.flatMap(g => corners(g, rot)), xs = P.map(p => p[0]), ys = P.map(p => p[1]), bw2 = Math.max(...xs) - Math.min(...xs), bh2 = Math.max(...ys) - Math.min(...ys);
    return { rot, s: Math.min(aw / bw2, ah / bh2, 4.5), x0: Math.min(...xs), y0: Math.min(...ys), bw2, bh2 }; };
  // mapped sheds keep their true angle to the plan's north; a modelled shed turns to whichever way fits best
  const f0 = fit(0), f1 = fit(90), F = real || f1.s <= f0.s * 1.15 ? f0 : f1, s2 = F.s;
  const ox = ax0 + (aw - F.bw2 * s2) / 2 - F.x0 * s2, oy = ay0 + (ah - F.bh2 * s2) / 2 - F.y0 * s2, cxCol = n.x - 8;
  const out = { s2, cx: cxCol, sh: [], bay: {} }; let no0 = 0;
  sheds.forEach((g, si) => {
    const [x, y, l, w, a, nb, opt] = g, [X, Y] = F.rot ? [-y, x] : [x, y], cx = ox + X * s2, cy = oy + Y * s2, lp = l * s2, wp = w * s2, pitch = lp / nb, ang = a + F.rot, along = w < 18 && !(opt && opt.across);
    const an = ang * Math.PI / 180, c = Math.cos(an), sn = Math.sin(an), toG = (u, v) => [cx + u * c - v * sn, cy + u * sn + v * c];
    // the header runs along the long side that faces the pumps (to the left on the plan)
    const side = toG(0, -wp / 2)[0] <= toG(0, wp / 2)[0] ? -1 : 1, hv = side * (wp / 2 + 5);
    const lanes = along ? Math.max(1, Math.round(w / 7)) : 1, slots = Math.ceil(nb / lanes), pA = along ? lp / slots : pitch, lw = wp / lanes;
    const endU = toG(-lp / 2, hv)[0] <= toG(lp / 2, hv)[0] ? -lp / 2 : lp / 2, feed = toG(endU, hv);
    out.sh.push({ cx, cy, ang, lp, wp, pitch, along, lanes, slots, pA, lw, nb, no0, hv, side, feed });
    for (let j = 0; j < nb; j++) { const lane = Math.floor(j / slots), mm = along ? j % slots : j, lx = -lp / 2 + (mm + 0.5) * pA, ly = along ? (lane - (lanes - 1) / 2) * lw : 0;
      const av = along ? ly + side * lw * 0.36 : side * (wp / 2 - 2.5);
      out.bay[no0 + j + 1] = { si, lx, ly, av, arm: toG(lx, av), hp: toG(lx, hv) }; }
    no0 += nb;
  });
  return out;
}

export function siteSheds(L, t) {
  if (L.top?.kind !== 'gantry' || !t.truck) return null;
  const mapped = L.real?.sheds;
  return shedGeo(L.top, mapped?.length ? mapped : [[0, 0, Math.max(40, t.truck * 6.5), 22, 0, t.truck, { across: true }]], !!mapped?.length);
}

// Place illustrative service roads only in clear strips outside the mapped
// storage footprint. Both the overhead drawing and the 3D yard use this mask.
export function siteMargins(L) {
  const a = [...Object.values(L.tanks), ...(L.real?.extra || [])];
  const top = Math.min(...a.map(t => t.cy - t.r));
  const bottom = Math.max(...a.map(t => t.cy + t.r));
  return {
    north: top > 218 ? Math.min(310, top - 71) : null,
    south: bottom < 678 ? Math.max(566, bottom + 71) : null
  };
}

// Dense groups of small tanks need staggered callouts. Reserve the tank bodies,
// pipe headers and every placed label before placing the next one.
function tankTags(L) {
  const a = Object.values(L.tanks), tags = {};
  const used = [[M1X - 15, RY - 12, M2X + 16, DY + 12]];
  for (const t of [...a, ...(L.real?.extra || [])]) {
    const r = t.r + 5;
    used.push([t.cx - r, t.cy - r, t.cx + r, t.cy + r]);
  }
  for (const { cx, cy, r, k, row } of a.sort((a, b) => a.r - b.r)) {
    const side = row ? 1 : -1;
    let pos;
    outer: for (const sign of [side, -side]) {
      for (const dy of [0, 18, 36, 54, 72]) for (const dx of [0, -18, 18, -36, 36, -52, 52]) {
        const x = cx + dx, y = cy + sign * (r + 15 + dy);
        if (x < M1X + 15 || x > M2X - 11 || y < 18 || y > UY - 24) continue;
        if (used.some(b => x + 18 > b[0] && x - 18 < b[2] && y - 8 < b[3] && y + 8 > b[1])) continue;
        pos = {x, y};
        break outer;
      }
    }
    if (pos) {
      tags[k.id] = pos;
      used.push([pos.x - 18, pos.y - 8, pos.x + 18, pos.y + 8]);
    }
  }
  return tags;
}

export function render(h, D, t, L, o) {
  setNow(D.NOW);
  if (o.plan && L.atlas) return renderAtlas(h,D,t,L,o);
  const dark = o.theme === 'dark', C = o.contrast === 'high' ? { ...PAL[dark ? 'dark' : 'light'], ...PAL[dark ? 'darkHC' : 'lightHC'] } : PAL[dark ? 'dark' : 'light'];
  // progressive detail: the fitted overview stays calm; instruments, closed valves, line sizes and bund internals fade in on zoom
  // light graphics: no blur filters, glows or halo gradient, and no animated pulses (arrowheads keep the direction)
  const lite = o.gfx === 'light', plan = !!o.plan, zoom = W / Math.max(1, o.view.w), fine = zoom >= 1.3, deep = zoom >= 1.6; o = { ...o, deep, lite };
  const DEEP = { opacity: deep ? 1 : 0, transition: tx(['opacity', T_SLOW]), pointerEvents: 'none' };
  const micro = (key, x, y, str, st = {}) => h('text', { key, x, y, fontFamily: SANS, fontSize: 7.2, fill: C.mute, ...st }, str);
  const FINE = { opacity: fine ? 1 : 0, transition: tx(['opacity', T_SLOW]), pointerEvents: fine ? 'auto' : 'none' };
  const MAIN = [], late = [], top = []; let K = MAIN;
  // static layers (ground, roads, bunds, idle pipework, buildings) are built once per terminal, view mode and zoom band and
  // reused as the same React elements on every live update, so React skips them instead of diffing thousands of nodes
  const ck = [t.id, plan, dark, o.contrast === 'high', fine, deep, o.focus.size > 0, o.present ? 1 : 0, lite].join('|'), SC = STATIC.get(ck) || {}; if (!STATIC.has(ck)) { if (STATIC.size > 40) STATIC.clear(); STATIC.set(ck, SC); }
  const cached = (part, build) => { if (!SC[part]) { const keep = K; K = []; build(); SC[part] = h('g', { key: 'st-' + part }, ...K); K = keep; } K.push(SC[part]); };
  const T = (key, x, y, s, st = {}) => h('text', { key, x, y, fontFamily: SANS, fontSize: 12, fill: C.mute, ...st }, s);
  const dim = o.focus.size > 0;
  const pipe = (key, pp, w = 1.6, col = C.pipe) => K.push(h('path', { key, d: rpath(pp), fill: 'none', stroke: col, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round', style: { opacity: dim ? 0.55 : 1, transition: tx(['opacity']) } }));
  const header = (key, pp) => { K.push(h('path', { key: key + 'o', d: rpath(pp, 10), fill: 'none', stroke: C.head, strokeWidth: 8, strokeLinecap: 'round', style: { opacity: dim ? 0.6 : 1, transition: tx(['opacity']) } }), h('path', { key: key + 'i', d: rpath(pp, 10), fill: 'none', stroke: C.bg, strokeWidth: 4.4, strokeLinecap: 'round' })); };
  const eqById = id => L.eqs.find(x => x.id === id);
  const stroke = id => { const e = eqById(id); if (o.selEq === id) return C.sel; if (e && /Comms|Fault|Trip/.test(e.status)) return C.warn; return C.eqBd; };
  const sw = id => o.selEq === id ? 2.2 : 1.2;
  const eqSt = id => ({ stroke: stroke(id), strokeWidth: sw(id), transition: tx(['stroke'], ['stroke-width'], ['fill']) });
  const G = (id, kids, label, extra = {}) => { const e = eqById(id); return h('g', { key: 'eq-' + id, style: { cursor: 'pointer', transition: tx(['transform', T_FAST], ['opacity']) }, onClick: ev => { ev.stopPropagation(); o.onEq(id); }, onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onEq(id); } }, role: 'button', tabIndex: 0, 'aria-pressed': o.selEq === id, 'aria-label': `${label}${e ? ' · ' + e.status : ''}`, ...extra }, ...kids, h('title', { key: 'title' }, `${label}${e ? ' · ' + e.status : ''}`)); };
  const rd = (e, k) => { const r = e && e.readings.find(x => x.k === k); return r && r.v != null ? r.v : null; };
  const dot = (key, x, y, st) => h('circle', { key, cx: x, cy: y, r: 3.2, fill: st === 'run' ? C.ok : st === 'warn' ? C.warn : st === 'crit' ? C.crit : C.faint });
  const eqDot = (key, id, x, y) => { const e = eqById(id); return dot(key, x, y, !e ? 'idle' : /Comms|Fault|Trip/.test(e.status) ? 'warn' : STATE_OK.test(e.status) ? 'run' : 'idle'); };
  // ISA-style valve (bow tie): filled when open on a live route, outlined when closed
  const valve = (key, x, y, open, col, vert = false) => h('path', { key, d: vert ? `M${x - 5} ${y - 6}L${x + 5} ${y - 6}L${x - 5} ${y + 6}L${x + 5} ${y + 6}Z` : `M${x - 6} ${y - 5}L${x - 6} ${y + 5}L${x + 6} ${y - 5}L${x + 6} ${y + 5}Z`, fill: open ? col : C.bg, stroke: open ? col : C.eqBd, strokeWidth: 1.1, strokeLinejoin: 'round', style: { transition: tx(['fill'], ['stroke']) } });

  // ── definitions: cylinder shading, hatch, flow animation ──
  K.push(h('defs', { key: 'defs' },
    h('pattern', { id: 'tnHold', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: C.hatch, strokeWidth: 2.2 })),
    h('pattern', { id: 'scDots', width: 22, height: 22, patternUnits: 'userSpaceOnUse' }, h('circle', { cx: 1, cy: 1, r: 0.9, fill: C.grid })),
    h('pattern', { id: 'scWaves', width: 103, height: 67, patternUnits: 'userSpaceOnUse' }, h('path', { d: 'M4 11h16m3 0h3M54 9h14m12 16h12M29 32h31m-21 5h11M9 55h8m4 0h2M62 54h9m4 0h17', fill: 'none', stroke: C.wave, strokeWidth: 1, strokeLinecap: 'round', opacity: .5 })),
    h('linearGradient', { id: 'scDepth', x1: 0, x2: 1, y1: 0, y2: 0 }, h('stop', { offset: 0, stopColor: dark ? '#092733' : '#91c5d0' }), h('stop', { offset: .8, stopColor: C.water }), h('stop', { offset: 1, stopColor: dark ? '#1d4c57' : '#c0ebe7' })),
    h('pattern', { id: 'scPanels', width: 7, height: 6, patternUnits: 'userSpaceOnUse' }, h('path', { d: 'M1 0V6', stroke: '#fff', opacity: .2 })),
    h('linearGradient', { id: 'scShell', x1: 0, x2: 1, y1: 0, y2: 0 }, h('stop', { offset: 0, stopColor: C.shellA }), h('stop', { offset: 0.42, stopColor: C.shellB }), h('stop', { offset: 1, stopColor: C.shellC })),
    h('radialGradient', { id: 'scRoof', cx: 0.38, cy: 0.34, r: 0.75 }, h('stop', { offset: 0, stopColor: C.shellB }), h('stop', { offset: 1, stopColor: C.shellA })),
    h('linearGradient', { id: 'scLiq', x1: 0, x2: 1, y1: 0, y2: 0 }, h('stop', { offset: 0, stopColor: '#000', stopOpacity: dark ? 0.42 : 0.26 }), h('stop', { offset: 0.38, stopColor: '#fff', stopOpacity: dark ? 0.1 : 0.16 }), h('stop', { offset: 0.5, stopColor: '#fff', stopOpacity: 0 }), h('stop', { offset: 1, stopColor: '#000', stopOpacity: dark ? 0.5 : 0.3 })),
    h('radialGradient', { id: 'scHalo' }, h('stop', { offset: 0, stopColor: C.sel, stopOpacity: dark ? 0.09 : 0.06 }), h('stop', { offset: 0.6, stopColor: C.sel, stopOpacity: dark ? 0.03 : 0.02 }), h('stop', { offset: 1, stopColor: C.sel, stopOpacity: 0 })),
    h('filter', { id: 'scBloom', x: '-20%', y: '-20%', width: '140%', height: '140%' }, h('feGaussianBlur', { stdDeviation: 3 })),
    h('style', null, '@keyframes scSpin{to{transform:rotate(360deg)}}.sc-imp{transform-box:fill-box;transform-origin:center;animation:scSpin 1.6s linear infinite}@keyframes scIn{from{opacity:0;transform:translateY(6px) scale(.9)}}.sc-in{transform-box:fill-box;transform-origin:center;animation:scIn .8s cubic-bezier(.2,.7,.2,1) backwards}@keyframes scDraw{from{stroke-dashoffset:1}}.sc-draw{animation:scDraw 1.4s cubic-bezier(.4,0,.2,1) backwards}@keyframes scBlink{50%{opacity:.25}}.sc-blink{animation:scBlink 1.6s ease-in-out infinite}g[role=button]{outline:none}g[role=button]:focus-visible{filter:drop-shadow(0 0 2px ' + C.sel + ') drop-shadow(0 0 5px ' + C.sel + ')}')));
  cached('A', () => {
  K.push(h('rect', { key: 'bg', x: -2400, y: -1400, width: W + 4800, height: H + 2800, fill: C.bg }));
  if (!plan) K.push(h('rect', { key: 'grid', x: -2400, y: -1400, width: W + 4800, height: H + 2800, fill: 'url(#scDots)' }));
  else {
    const fx0 = L.marine ? QUAY + 6 : 6;
    K.push(h('rect', { key: 'land', x: fx0, y: 6, width: W - 6 - fx0, height: UY - 16, rx: 26, fill: C.land }));
    const { north, south } = siteMargins(L);
    K.push(h('rect', { key: 'grain', x: fx0, y: 6, width: W - 6 - fx0, height: UY - 16, rx: 26, fill: 'url(#scDots)', opacity: dark ? .9 : .65 }));
    [north, south].forEach((y, i) => {
      if (!y) return;
      const d = `M324 438V${y}H1160V438`, ty = y + (i ? 30 : -30);
      K.push(h('g', { key: 'service-' + i, pointerEvents: 'none' },
        h('path', { d, fill: 'none', stroke: C.bundBd, strokeWidth: 21, strokeLinejoin: 'round' }),
        h('path', { d, fill: 'none', stroke: C.road, strokeWidth: 18, strokeLinejoin: 'round' }),
        h('path', { d, fill: 'none', stroke: C.eq, strokeWidth: 1.3, strokeDasharray: '10 9' }),
        ...Array.from({length: 41}, (_, j) => {
          const x = 353 + 19 * j, r = 5 + (j * 11) % 4;
          return j % 9 === 2 ? null : h('g', { key: j, opacity: .74 },
            h('circle', { cx: x + 2, cy: ty + 2, r: r + 1, fill: dark ? '#10252a' : '#afc7b8' }),
            h('circle', { cx: x, cy: ty, r, fill: dark ? '#315f56' : '#98bda7' }),
            h('circle', { cx: x - 2, cy: ty - 2, r: r * .67, fill: dark ? '#427368' : '#b0cfb7' }));
        })));
    });
    if (!(L.real && L.real.outline)) K.push(h('rect', { key: 'fence', x: fx0 + 4, y: 10, width: W - 14 - fx0, height: UY - 24, rx: 22, fill: 'none', stroke: C.fence, strokeWidth: 1.2, strokeDasharray: '6 4' }));
    const rd = (key, x, y, w, hh) => K.push(h('rect', { key, x, y, width: w, height: hh, rx: Math.min(w, hh) / 2, fill: C.road }));
    // the perimeter road hugs the bunds (fire-truck access on every side); the rack road runs from the receipt manifold to the pump house
    const PB = L.planBunds || [], fx = PB.length ? Math.min(...PB.map(b => b.x)) - 40 : TX0, fX = PB.length ? Math.max(...PB.map(b => b.x + b.w)) + 24 : TX1, fy = PB.length ? Math.min(...PB.map(b => b.y)) - 40 : 14, fY = PB.length ? Math.max(...PB.map(b => b.y + b.h)) + 26 : UY - 30;
    if (!L.real) { rd('r-ring-t', fx, fy, fX - fx + 16, 16); rd('r-ring-b', fx, fY, fX - fx + 16, 16); rd('r-ring-l', fx, fy, 16, fY - fy + 16); rd('r-ring-r', fX, fy, 16, fY - fy + 16); }
    rd('r-rack', M1X - 6, RACK0 + 2, M2X + 30 - M1X, RACK1 - RACK0 - 4);
    K.push(h('line', { key: 'r-cl', x1: M1X + 30, x2: M2X, y1: (RACK0 + RACK1) / 2 + 22, y2: (RACK0 + RACK1) / 2 + 22, stroke: C.roadLine, strokeWidth: 1, strokeDasharray: '10 8' }));
    L.farm = [fx, fy, fX + 16, fY + 16];
    if (!L.real) PB.forEach((b, i) => { const nx = (PB[i + 1] && PB[i + 1].row === b.row) ? PB[i + 1] : null; if (nx) rd('r-gap' + i, b.x + b.w + 4, b.row === 0 ? fy : RACK1 - 4, ROADW - 8, b.row === 0 ? RACK0 + 4 - fy : fY + 6 - RACK1); });
    // the real site boundary (OpenStreetMap), clipped to the farm, and the mapped tanks this model does not carry
    if (L.real && L.real.outline) K.push(h('clipPath', { key: 'site-clip', id: 'scSite-' + t.id }, h('rect', { x: M1X - 20, y: 14, width: M2X - M1X + 60, height: UY - 34, rx: 18 })),
      h('path', { key: 'site', d: 'M' + L.real.outline.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z', fill: 'none', stroke: C.fence, strokeWidth: 1.4, strokeDasharray: '7 4', clipPath: `url(#scSite-${t.id})` }, h('title', null, L.real.note.startsWith('Tank layout traced') ? 'Site boundary · traced from satellite imagery' : 'Site boundary · OpenStreetMap')));
    if (L.real) L.real.extra.forEach((e, i) => K.push(h('g', { key: 'xt' + i }, h('circle', { cx: e.cx, cy: e.cy, r: e.r, fill: C.bund, stroke: C.faint, strokeWidth: 1, strokeDasharray: '3 2.5' }), h('title', null, `Mapped tank · Ø ${Math.round(e.d)} m · not in this model (additive, slop, water or another operator's)`))));
    // rack sleepers along the central road (fine detail)
    K.push(h('g', { key: 'sleepers', style: FINE }, ...Array.from({ length: Math.floor((M2X - M1X) / 16) }, (_, i) => h('line', { key: i, x1: M1X + 14 + i * 16, x2: M1X + 14 + i * 16, y1: RY - 8, y2: DY + 8, stroke: C.bundBd, strokeWidth: 0.8 }))));
  }

  if (!lite) K.push(h('ellipse', { key: 'halo', cx: (TX0 + TX1) / 2, cy: (RY + DY) / 2, rx: 620, ry: 470, fill: 'url(#scHalo)', style: { pointerEvents: 'none' } }));
  // ── utilities and safety band ──
  K.push(h('rect', { key: 'ub', x: 16, y: UY, width: W - 32, height: UH, rx: 14, fill: C.bund, stroke: C.bundBd }));
  K.push(T('ubt', 30, UY - 9, 'Utilities and safety', { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));

  });
  // ── inlet zone ──
  if (L.marine) {
    K.push(h('rect', { key: 'water', x: -2400, y: -1400, width: WATER + 2400, height: H + 2800, fill: C.water }));
    K.push(h('rect', { key: 'sea', x: 0, y: 0, width: WATER, height: H, fill: 'url(#scDepth)' }));
    K.push(h('rect', { key: 'waves', x: 0, y: 0, width: WATER, height: H, fill: 'url(#scWaves)' }));
    K.push(h('rect', { key: 'quay', x: WATER, y: -1400, width: QUAY - WATER, height: H + 2800, fill: C.quay }));
    K.push(h('line', { key: 'quayline', x1: WATER, x2: WATER, y1: -1400, y2: H + 1400, stroke: C.waterBd, strokeWidth: 1 }));
    K.push(h('line', { key: 'quaycurb', x1: WATER + 3, x2: WATER + 3, y1: 0, y2: H, stroke: '#edb952', strokeDasharray: '10 12', strokeWidth: 4 }));
    K.push(T('basin', 14, 24, t.marine.some(n => /River/.test(n)) ? 'River berth' : 'Harbour basin', { fill: C.faint, fontSize: 11.5 }));
    L.berths.forEach((b, bi) => {
      const kb = 'b' + bi + '-', y0 = b.y - b.len / 2, y1 = b.y + b.len / 2, cx = 54, hw = 24;
      const tr = o.active.find(x => x.berth === b.name && x.vessel);
      const alongside = tr && tr.active, P = tr ? D.prod(tr.code) : null;
      // trestle (pipe rack on piles) from the quay to the jetty head, the jetty head platform and its dolphins
      K.push(h('rect', { key: kb + 'trestle', x: 150, y: b.y - 7, width: WATER - 150, height: 14, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.8 }));
      K.push(h('g', { key: kb + 'piles', style: FINE }, ...Array.from({ length: Math.floor((WATER - 158) / 9) + 1 }, (_, i) => h('line', { key: i, x1: 158 + i * 9, x2: 158 + i * 9, y1: b.y - 7, y2: b.y + 7, stroke: C.bundBd, strokeWidth: 0.6 }))));
      K.push(h('rect', { key: kb + 'head', x: 104, y: b.y - 40, width: 46, height: 80, rx: 4, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
      const bd1 = b.len * 0.3, md = b.len * 0.5 + 8;
      [-1, 1].forEach(s => {
        K.push(h('rect', { key: kb + 'bd' + s, x: 86, y: b.y + s * bd1 - 9, width: 12, height: 18, rx: 2, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
        K.push(h('line', { key: kb + 'bdw' + s, x1: 98, x2: 104, y1: b.y + s * bd1, y2: b.y + s * (bd1 - 14), stroke: C.bundBd, strokeWidth: 1 }));
        K.push(h('circle', { key: kb + 'md' + s, cx: 120, cy: b.y + s * md, r: 6, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
        K.push(h('line', { key: kb + 'mdw' + s, x1: 120, x2: 127, y1: b.y + s * (md - 6), y2: b.y + s * 40, stroke: C.bundBd, strokeWidth: 0.8, strokeDasharray: '2 2' }));
      });
      // berth name and status on the jetty head
      K.push(T(kb + 'name', 127, b.y - 48, clip(b.name, 120, 12, 600), { fill: C.txt, fontWeight: 600, textAnchor: 'middle' }));
      // the ship: bow up, cargo tanks port and starboard, manifold amidships facing the jetty, deckhouse aft
      const hull = `M${cx} ${y0}C${cx + hw * 0.7} ${y0 + 22} ${cx + hw} ${y0 + 50} ${cx + hw} ${y0 + 74}L${cx + hw} ${y1 - 14}Q${cx + hw} ${y1} ${cx + hw - 12} ${y1}L${cx - hw + 12} ${y1}Q${cx - hw} ${y1} ${cx - hw} ${y1 - 14}L${cx - hw} ${y0 + 74}C${cx - hw} ${y0 + 50} ${cx - hw * 0.7} ${y0 + 22} ${cx} ${y0}Z`;
      if (tr) {
        K.push(h('path', { key: kb + 'shadow', d: hull, transform: 'translate(4 6)', fill: '#0e405a', opacity: .32 }),
          h('path', { key: kb + 'hull', d: hull, fill: '#be573a', stroke: '#1c3d49', strokeWidth: 3 }),
          h('path', { key: kb + 'bow', d: `M${cx - 10} ${y0 + 43}h20m-10 0v-24`, stroke: '#f8c878', strokeWidth: 2 }),
          h('circle', { key: kb + 'winch', cx, cy: y0 + 34, r: 4, fill: '#394d58', stroke: '#fff' }));
        // mooring lines: bow and stern to the mooring dolphins, springs to the jetty head
        [[cx + 6, y0 + 22, 120, b.y - md], [cx + 10, y1 - 10, 120, b.y + md], [cx + hw, b.y - 30, 104, b.y - 12], [cx + hw, b.y + 30, 104, b.y + 12]].forEach(([a1, a2, a3, a4], i) => K.push(h('line', { key: kb + 'ml' + i, x1: a1, y1: a2, x2: a3, y2: a4, stroke: C.mute, strokeWidth: 0.8 })));
        const c0 = y0 + 54, c1 = y1 - 46, n = 6, step = (c1 - c0) / n;
        const m = String(tr.comp || '').match(/(\d)\s*[–-]\s*(\d)/), act = new Set();
        if (m) { for (let i = +m[1]; i <= +m[2]; i++) { act.add(i + 'P'); act.add(i + 'S'); } } else (String(tr.comp || '').match(/\d[PSC]/g) || []).forEach(x => { act.add(x); if (x.endsWith('C')) { act.add(x[0] + 'P'); act.add(x[0] + 'S'); } });
        for (let i = 0; i < n; i++) ['P', 'S'].forEach((sd, j) => { const on = act.has((i + 1) + sd); K.push(h('rect', { key: kb + 'c' + i + sd, x: j ? cx + 1.5 : cx - hw + 5, y: c0 + i * step + 1.5, width: hw - 6.5, height: step - 3, rx: 2, fill: on ? P.color : C.bund, fillOpacity: on ? 0.75 : 1, stroke: C.bundBd, strokeWidth: 0.7 })); });
        K.push(h('rect', { key: kb + 'house', x: cx - hw + 6, y: y1 - 40, width: hw * 2 - 12, height: 26, rx: 3, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.9 }));
        K.push(h('rect', { key: kb + 'funnel', x: cx - 5, y: y1 - 12, width: 10, height: 7, rx: 2, fill: '#173746' }),
          h('path', { key: kb + 'bridge', d: `M${cx - 15} ${y1 - 35}h30m-24 7h18`, stroke: '#548195', strokeDasharray: '5 1', strokeWidth: 4 }),
          h('path', { key: kb + 'pipe', d: `M${cx} ${c0 - 5}V${y1 - 40}`, stroke: '#f7e5bf', strokeWidth: 1.3 }));
        K.push(h('line', { key: kb + 'manif', x1: cx - hw + 4, x2: cx + hw, y1: b.y, y2: b.y, stroke: C.shellBd, strokeWidth: 1.6 }));
        const vn = pick([tr.vessel], step * n - 8, [12, 11.5, 11, 10.5], 600), my = (c0 + c1) / 2;
        K.push(h('text', { key: kb + 'vessel', x: cx, y: my, transform: `rotate(-90 ${cx} ${my})`, textAnchor: 'middle', dominantBaseline: 'middle', fontFamily: SANS, fontSize: vn.fs, fontWeight: 600, fill: C.txt, paintOrder: 'stroke', stroke: C.hullFill, strokeWidth: 5 }, vn.s, vn.s !== tr.vessel ? h('title', null, tr.vessel) : null));
        const voy = clip(`${tr.state === 'Delayed' ? 'At anchor · delayed' : tr.state}`, 180, 11), vw = textW(voy, 11);
        K.push(T(kb + 'voy', Math.max(6 + vw / 2, Math.min(WATER - 6 - vw / 2, cx + 20)), y1 + 17, voy, { textAnchor: 'middle', fontSize: 11, fill: tr.state === 'In progress' ? C.mute : C.pause }));
      } else {
        K.push(h('path', { key: kb + 'hull', d: hull, fill: 'none', stroke: C.waterBd, strokeWidth: 1, strokeDasharray: '5 4' }));
        K.push(T(kb + 'vacant', cx, b.y + 4, 'Vacant', { textAnchor: 'middle', fill: C.faint, fontSize: 11.5 }));
      }
      const liveJetty = tr?.type === 'Ship-to-shore' && o.on3d;
      if (!o.replay && (liveJetty || o.onSite)) {
        const open = e => { e.stopPropagation(); if (liveJetty) o.on3d(tr.id); else o.onSite('ship:' + b.name); };
        const label = `Inspect ${tr ? tr.vessel + ' at ' : ''}${b.name} in 3D`;
        K.push(h('path', { key: kb + 'open', d: hull, fill: 'transparent', role: 'button', tabIndex: 0, 'aria-label': label,
          style: { cursor: 'pointer' }, onClick: open, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e); } } }, h('title', null, label)));
      }
      // marine loading arm bank on the jetty head: the live arm reaches the ship's manifold, the others are parked
      const nA = Math.max(b.nArms, 2), liveI = Math.min(nA - 1, b.live + (nA > 3 ? 1 : 0)), ay0 = b.y - 28, aStep = 56 / (nA - 1), armSel = o.selEq === b.arm;
      const kids = [];
      for (let i = 0; i < nA; i++) {
        const ay = ay0 + i * aStep, isLive = i === liveI, conn = isLive && alongside;
        kids.push(h('rect', { key: 'ab' + i, x: 110, y: ay - 3, width: 7, height: 6, rx: 1.5, fill: C.eq, stroke: isLive ? (armSel ? C.sel : C.eqBd) : C.bundBd, strokeWidth: isLive ? 1.2 : 0.8 }));
        if (conn) kids.push(h('path', { key: 'aa' + i, d: `M110 ${ay}L${cx + hw + 14} ${ay - 6}L${cx + hw} ${b.y}`, fill: 'none', stroke: armSel ? C.sel : P.color, strokeWidth: 2.2, strokeLinejoin: 'round', strokeLinecap: 'round' }));
        else kids.push(h('path', { key: 'aa' + i, d: `M110 ${ay}L101 ${ay - 2.5}L104 ${ay + 2}`, fill: 'none', stroke: isLive && armSel ? C.sel : C.mute, strokeWidth: 1.2, strokeLinejoin: 'round', strokeLinecap: 'round' }));
      }
      kids.push(h('rect', { key: 'hit', x: 98, y: ay0 - 8, width: 24, height: 72, fill: 'transparent' }));
      K.push(G(b.arm, kids, `${b.name} marine loading arms · ${b.arm} ${alongside ? 'connected' : 'parked'}`));
      K.push(T(kb + 'armt', 127, b.y + 54, b.arm, { textAnchor: 'middle', fontSize: 10.5, fill: C.faint }));
      // jetty line with its meter skid on the quay
      const bd = alongside && tr.marine && D.berthDetail ? D.berthDetail(tr) : null;
      if (bd) { const lr = n => Math.round((8 + (hashS(tr.id + n) % 14)) * wave2(tr.id + n, NOW_)), cx2 = 206, cy2 = b.y + 78;
        K.push(h('g', { key: kb + 'l2', style: DEEP },
          h('rect', { x: cx2 - 5, y: cy2 - 9, width: 104, height: 84, rx: 5, fill: C.eq, stroke: C.bundBd, strokeWidth: 0.6 }),
          micro('h', cx2, cy2, `${b.name} detail`, { fontWeight: 600, fill: C.txt }),
          micro('e', cx2, cy2 + 9, 'ESD-1 and ESD-2 ready'),
          micro('e2', cx2, cy2 + 65, 'Emergency release armed', { fill: C.faint }),
          micro('a', cx2, cy2 + 17, `${b.arm} envelope within limits`),
          micro('p', cx2, cy2 + 25, `Ship ${D.fmt(bd.vesselPress, 1) ?? '—'} · shore ${D.fmt(bd.press, 1) ?? '—'} bar`),
          micro('t', cx2, cy2 + 33, `Cargo ${D.fmt(bd.temp, 1) ?? '—'} °C · ${D.fmt(bd.dens, 1) ?? '—'} kg/m³`),
          micro('q', cx2, cy2 + 41, `${D.fmt(bd.done)} of ${D.fmt(bd.planned)} kL`),
          micro('m', cx2, cy2 + 49, `Mooring ${['H', 'B', 'S', 'S2'].map(n => lr(n)).join(' / ')} t`),
          micro('d', cx2, cy2 + 57, `Gangway landed`, { fill: C.faint }))); }
      if (bd) [[`${b.arm} · ERS armed`, C.txt], [`${Math.round(bd.pct * 100)}% discharged`, C.mute], [`Draft ${D.fmt(bd.ship.draft, 1)} m`, C.faint]]
        .forEach(([txt, col], li) => K.push(T(kb + 'bd' + li, 206, b.y + 30 + li * 15, clip(txt, 100, 11), { fontSize: 11, fill: col })));
    });
  } else {
    const name = t.pipeIn || 'Pipeline receipt', road = /Road/.test(name), sel = o.selEq === 'PL-IN', e = eqById('PL-IN'), pin = road ? null : rd(e, 'Inlet pressure');
    K.push(T('corridor', 14, 24, road ? 'Road receipt' : 'Pipeline corridor', { fill: C.faint, fontSize: 11.5 }));
    if (!road) {
      // incoming line with its pig receiver (barrel, reducer, closure) and the pipeline's own tag
      late.push(G('PR-1', [h('path', { key: 'b', d: `M54 ${RY - 26}h46a6 6 0 0 1 6 6v8l10 6l-10 6v8a6 6 0 0 1 -6 6h-46z`, fill: C.eq, style: eqSt('PR-1') }), h('rect', { key: 'cl', x: 48, y: RY - 30, width: 6, height: 34, rx: 2, fill: C.eq, style: eqSt('PR-1') }), T('t', 79, RY - 10, 'PIG', { textAnchor: 'middle', fontSize: 10.5, fill: C.txt, fontWeight: 600 })], 'Pig receiver PR-1'));
      K.push(T('prt', 48, RY - 38, 'Pig receiver', { fontSize: 11, fill: C.faint }));
      // inlet station: emergency shutdown valve, pressure and temperature transmitters on the incoming line
      const ptr = D.TRANSFERS.find(x => x.term === t.id && x.type === 'Pipeline receipt' && x.state === 'In progress');
      late.push(h('g', { key: 'sdv', style: FINE }, valve('v', 136, RY, true, C.act), h('rect', { x: 131, y: RY - 19, width: 10, height: 8, rx: 1.5, fill: C.eq, stroke: C.eqBd }), h('line', { x1: 136, x2: 136, y1: RY - 11, y2: RY - 5, stroke: C.eqBd }), h('text', { x: 136, y: RY + 22, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.faint }, 'SDV'), h('title', null, 'Inlet shutdown valve SDV-01 · open')));
      [['PT', 160, pin != null ? `${D.fmt(pin, 1)} bar` : '—'], ['TT', 186, (() => { const tt = ptr ? (ptr.temp ?? (t.tanks.find(k => k.id === ptr.dst) || {}).temp) : null; return tt != null ? `${D.fmt(tt, 1)} °C` : '—'; })()]].forEach(([tag, x, v]) => late.push(h('g', { key: 'inst-' + tag, style: FINE },
        h('line', { x1: x, x2: x, y1: RY - 22, y2: RY - 2, stroke: C.eqBd, strokeWidth: 0.8, strokeDasharray: '2 2' }), h('circle', { cx: x, cy: RY - 31, r: 9, fill: C.eq, stroke: C.eqBd, strokeWidth: 1 }),
        h('text', { x, y: RY - 28, textAnchor: 'middle', fontFamily: SANS, fontSize: 8.5, fontWeight: 600, fill: C.mute }, tag), h('text', { x, y: RY - 45, textAnchor: 'middle', fontFamily: SANS, fontSize: 9, fill: C.mute }, v))));
    }

    late.push(G('PL-IN', [h('rect', { key: 'b', x: 8, y: RY - 110, width: 150, height: 40, rx: 10, fill: C.eq, style: { stroke: sel ? C.sel : C.eqBd, strokeWidth: sel ? 2.2 : 1.2, transition: tx(['stroke'], ['stroke-width']) } }),
      h('text', { key: 'n', x: 18, y: RY - 94, fontFamily: SANS, fontSize: 11.5, fontWeight: 600, fill: C.txt }, clip(name, 132, 11.5, 600)),
      h('text', { key: 'v', x: 18, y: RY - 78, fontFamily: SANS, fontSize: 11, fill: C.mute }, road ? 'Tankers unload below' : pin != null ? `Inlet ${D.fmt(pin, 1)} bar(g)` : 'Inlet line')], name));
  }

  // ── bunds: concrete wall with its inner face, a sump and drain valve, title outside ──
  // ── which tank valves are open: every tank on a live route ──
  const live = new Map(); o.active.forEach(tr => { if (tr.state !== 'In progress') return; const c = D.prod(tr.code).color; (tr.srcs || [[tr.src]]).forEach(([s]) => s && live.set(s, c)); if (tr.dst && L.tanks[tr.dst]) live.set(tr.dst, c); });

  const tanksArr = Object.values(L.tanks);
  if (plan) o.tags = SC.tags || (SC.tags = tankTags(L));
  // the gantry on the plan: real sheds where mapped, otherwise one modelled shed with a lane per bay
  const GX = plan ? siteSheds(L,t) : null;
  cached('B', () => {
  const bundTitles = [];
  if (plan) (L.planBunds || []).forEach(b => {
    if (b.hull) return; // true layouts show the tanks as they stand, without drawn bund groupings
    // bund wall (double line for its thickness), low intermediate walls between tank pairs, stair crossings on the road side
    if (b.hull) { const d = 'M' + b.hull.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z'; K.push(h('path', { key: 'bund-' + b.id, d, fill: C.bund, stroke: C.bundBd, strokeWidth: 2.4, strokeLinejoin: 'round' }), h('path', { key: 'bundi-' + b.id, d, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.8, transform: `translate(${b.x + b.w / 2} ${b.y + b.h / 2}) scale(${((b.w - 7) / b.w).toFixed(4)} ${((b.h - 7) / b.h).toFixed(4)}) translate(${-(b.x + b.w / 2)} ${-(b.y + b.h / 2)})` })); }
    else { K.push(h('rect', { key: 'bund-' + b.id, x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, fill: C.bund, stroke: C.bundBd, strokeWidth: 2.4 }));
    K.push(h('rect', { key: 'bundi-' + b.id, x: b.x + 3.5, y: b.y + 3.5, width: b.w - 7, height: b.h - 7, rx: 5, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.8 })); }
    for (let c = 1; c < b.cols; c++) K.push(h('line', { key: 'bw-' + b.id + c, x1: b.x + b.mg + b.cell * c, x2: b.x + b.mg + b.cell * c, y1: b.y + 8, y2: b.y + b.h - 8, stroke: C.bundBd, strokeWidth: 0.9, strokeDasharray: '5 4' }));
    if (b.rows === 2) K.push(h('line', { key: 'bh-' + b.id, x1: b.x + 8, x2: b.x + b.w - 8, y1: b.y + b.mg + b.cell, y2: b.y + b.mg + b.cell, stroke: C.bundBd, strokeWidth: 0.9, strokeDasharray: '5 4' }));
    const ey = b.row === 0 ? b.y + b.h : b.y; if (!b.hull) [0.2, 0.8].forEach((f, i) => K.push(h('rect', { key: 'st-' + b.id + i, x: b.x + b.w * f - 4, y: ey - 3, width: 8, height: 6, rx: 1.5, fill: C.land, stroke: C.bundBd, strokeWidth: 0.8 })));
    let ty = b.row === 0 ? b.y - 9 : b.y + b.h + 17, tx0 = b.x; const title = `Bund ${b.id}`, w0 = textW(title, 12.5, 600);
    const sub = pick([`${b.codes.join(' / ')} · ${b.n} tank${b.n === 1 ? '' : 's'} · ${D.fmt(b.nom)} kL`, `${b.codes.join(' / ')} · ${D.fmt(b.nom)} kL`, b.codes.join(' / ')], Math.max(b.w, b.hull ? 260 : 0) - w0 - 10, [11.5]);
    // titles of irregular (true layout) bunds step aside rather than overprint a neighbour's title or tanks
    if (b.hull) { const wT = w0 + (sub.s ? 8 + textW(sub.s, 11.5) : 0), clash = (x, y) => bundTitles.some(q => x < q[2] && x + wT > q[0] && y - 13 < q[3] && y + 3 > q[1]) || tanksArr.some(a => x < a.x1 + 6 && x + wT > a.x0 - 6 && y - 13 < a.base + 4 && y + 3 > a.top - 22);
      const tries = [[b.x, ty], [b.x + b.w - wT, ty], [b.x, ty + (b.row === 0 ? -16 : 16)], [b.x + b.w - wT, ty + (b.row === 0 ? -16 : 16)]], ok = tries.find(([x, y]) => !clash(x, y)) || tries[0]; [tx0, ty] = ok; bundTitles.push([tx0, ty - 13, tx0 + wT, ty + 3]); }
    K.push(T('bundt-' + b.id, tx0, ty, title, { fill: C.txt, fontWeight: 600, fontSize: 12.5 }));
    if (sub.s) K.push(T('bunds-' + b.id, tx0 + w0 + 8, ty, sub.s, { fontSize: 11.5 }));
  });
  else L.bunds.forEach(b => {
    K.push(h('rect', { key: 'bund-' + b.id, x: b.x, y: b.y, width: b.w, height: b.h, rx: 16, fill: C.bund, stroke: C.bundBd, strokeWidth: 1.2 }));
    // a bund drawn in two ranks: the step between the far rank and the near rank
    if (b.split) K.push(h('line', { key: 'bundr-' + b.id, x1: b.x + 10, x2: b.x + b.w - 10, y1: b.split, y2: b.split, stroke: C.bundBd, strokeWidth: 0.9, strokeDasharray: '5 4' }));
    const sx = b.x + 14, sy = b.row === 0 ? b.y + 14 : b.y + b.h - 14;
    K.push(h('g', { key: 'bundf-' + b.id, style: FINE }, h('rect', { x: b.x + 4, y: b.y + 4, width: b.w - 8, height: b.h - 8, rx: 12, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.7 }), h('rect', { x: sx - 5, y: sy - 5, width: 10, height: 10, rx: 2, fill: 'none', stroke: C.bundBd, strokeWidth: 0.9 }), h('path', { d: `M${sx - 3} ${sy - 3}l6 6m0 -6l-6 6`, stroke: C.bundBd, strokeWidth: 0.7 }), h('title', null, `Bund ${b.id} · sump and drain valve · sized for 110% of the largest tank`)));
    const ty = b.row === 0 ? b.y - 11 : b.y + b.h + 19;
    const title = `Bund ${b.id}`, w0 = textW(title, 12.5, 600);
    K.push(T('bundt-' + b.id, b.x, ty, title, { fill: C.txt, fontWeight: 600, fontSize: 12.5 }));
    const codes = b.codes.join(' / '), tanks = `${b.n} tank${b.n === 1 ? '' : 's'}`, nom = `${D.fmt(b.nom)} kL`;
    const sub = pick([`${codes} · ${tanks} · ${nom} nominal`, `${codes} · ${tanks} · ${nom}`, `${codes} · ${nom}`, codes], b.w - w0 - 10, [11.5]);
    if (sub.s) K.push(T('bunds-' + b.id, b.x + w0 + 8, ty, sub.s, { fontSize: 11.5 }));
  });

  // ── pipework ──
  tanksArr.forEach(a => pipe('tp-' + a.k.id, a.path ? [...a.path, [a.gapX, a.row === 0 ? DY : RY]] : [[a.nozX, a.nozY], [a.gapX, a.nozY], [a.gapX, a.row === 0 ? DY : RY]]));
  if (L.marine) {
    L.berths.forEach((b, bi) => pipe('bp-' + bi, [[150, b.y], [312, b.y], [312, RY], [M1X, RY]], 2));
    pipe('road', [[ROADX, UY - 30], [ROADX, RY]]);
  } else if (/Road/.test(t.pipeIn || '')) pipe('road-in', [[150, RY + 96], [150, RY], [M1X, RY]], 2);
  else { pipe('pl-a', [[0, RY], [48, RY]]); pipe('pl-b', [[116, RY], [M1X, RY]], 2); if (L.tanks && (D.unloadBoard && D.unloadBoard(t) || t.tanks.some(k => /FAME|HEFA/.test(k.code)))) pipe('road-in', [[150, RY + 96], [150, RY]]); }
  header('hdr-r', [[M1X + 10, RY], [M2X + 8, RY]]);
  header('hdr-d', [[M1X + 10, DY], [M2X + 8, DY]]);
  if (L.pys.length) { pipe('ph-in', [[M2X + 8, DY], [SUCX, DY]], 2); pipe('ph-col', [[SUCX, Math.min(...L.pys)], [SUCX, Math.max(...L.pys)]], 2); }
  L.pr.forEach(p => { pipe('pi-' + p.id, [[SUCX, p.py], [PCX - 12, p.py]]); if (p.node && GX && p.node === L.top) pipe('po-' + p.id, [[PCX + 14, p.py], [GX.cx, p.py]]); else if (p.node) pipe('po-' + p.id, [[PCX + 14, p.py], [p.lx, p.py], [p.lx, p.ey], [p.node.x, p.ey]]); });
  // gantry collector: up from the pumps, then a feed into each shed's header
  if (GX) { const ys = GX.sh.map(S2 => S2.feed[1]).concat(L.pr.filter(p => p.node === L.top).map(p => p.py)); pipe('gty-col', [[GX.cx, Math.min(...ys)], [GX.cx, Math.max(...ys)]], 2); GX.sh.forEach((S2, si) => pipe('gty-feed' + si, [[GX.cx, S2.feed[1]], S2.feed], 2)); }
  if (L.blend) { const bb = L.blendBox, pb = L.pr.find(p => p.out === 'blend'); if (pb) pipe('pb-' + pb.id, [[PCX + 14, pb.py], [1272, pb.py], [1272, bb.y + bb.h / 2], [bb.x + bb.w, bb.y + bb.h / 2]]); pipe('blend-ret', [[bb.x, bb.y + bb.h / 2], [M2X + 8, bb.y + bb.h / 2], [M2X + 8, RY]]); }
  K.push(T('hdr-rt', M1X + 30, RY - 10, plan ? (fine ? 'Pipe rack · receipt header 16"' : 'Pipe rack') : fine ? 'Receipt header · 16"' : 'Receipt header', { fontSize: 11, fill: C.faint }));
  K.push(T('hdr-dt', M1X + 30, DY + 20, fine ? 'Dispatch header · 14"' : plan ? '' : 'Dispatch header', { fontSize: 11, fill: C.faint }));
  });
  // tank inlet / outlet valves (MOV) on each nozzle
  tanksArr.forEach(a => { const col = live.get(a.k.id), vx = a.valve ? a.valve[0] : plan ? a.gapX : (a.nozX + a.gapX) / 2, vy = a.valve ? a.valve[1] : plan ? (a.row === 0 ? a.edge + 9 : a.edge - 9) : a.nozY; K.push(h('g', { key: 'movg-' + a.k.id, style: col ? { opacity: 1 } : FINE }, valve('mov', vx, vy, !!col, col || C.act, a.valve ? a.valve[2] : plan))); });

  // ── movements: each in its product colour, flowing; the selected one in the selection blue with a halo ──
  const drawn = [];
  const gBoard = GX && D.gantryBoard ? D.gantryBoard(t) : null;
  o.active.forEach(tr => { const sel = o.selIds.includes(tr.id), col = D.prod(tr.code).color;
    let rs = route(L, tr);
    if (GX && tr.node === 'gantry' && gBoard) { const myBays = gBoard.bays.filter(b => b.tr === tr.id && /Loading|Earth/.test(b.phase || '')).map(b => b.bay);
      rs = rs.flatMap(pp => { const k = pp.findIndex(q => q[0] === PCX + 14); if (k < 0) return [pp]; const head = pp.slice(0, k + 1), py = pp[k][1];
        return (myBays.length ? myBays : []).map(no => { const B = GX.bay[no], S2 = GX.sh[B.si]; return [...head, [GX.cx, py], [GX.cx, S2.feed[1]], S2.feed, B.hp, B.arm]; }); }); }
    rs.forEach((pp, i) => { if (pp.length) drawn.push({ id: tr.id + '-' + i, pp, sel, col, paused: tr.state !== 'In progress' }); }); });
  const head = (pp, col, key) => { const n = pp.length; if (n < 2) return null; const [ax, ay] = pp[n - 2], [bx, by] = pp[n - 1], ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
    return h('path', { key, d: 'M-6 -4.5L2 0L-6 4.5Z', fill: col, transform: `translate(${bx - Math.cos(ang * Math.PI / 180) * 3},${by - Math.sin(ang * Math.PI / 180) * 3}) rotate(${ang})` }); };
  drawn.forEach(d => { const dd = rpath(d.pp); K.push(h('g', { key: 'mv-' + d.id, style: { opacity: dim && !d.sel ? 0.35 : 1, transition: tx(['opacity']) } }, d.paused || lite ? null : h('path', { key: 'glow', d: dd, fill: 'none', stroke: d.col, strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: dark ? 0.16 : 0.12, filter: 'url(#scBloom)' }), head(d.pp, d.paused ? C.pause : d.col, 'hd'),
    h('path', { key: 'l', d: dd, fill: 'none', stroke: d.paused ? C.pause : d.col, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round', ...(d.paused ? { strokeDasharray: '7 5' } : { pathLength: 1, strokeDasharray: 1, className: 'sc-draw', style: { animationDelay: '500ms' } }) }),
    d.paused ? null : h('path', { key: 'f', d: dd, fill: 'none', stroke: C.pulse, strokeWidth: 1.1, strokeLinecap: 'round', strokeDasharray: '1 11', opacity: 0.7, style: lite ? undefined : { animation: 'tnflow 1.1s linear infinite' } }))); });
  drawn.filter(d => d.sel).forEach(d => { const dd = rpath(d.pp); K.push(h('g', { key: 'sel-' + d.id, style: FADE_IN },
    h('path', { key: 'halo', d: dd, fill: 'none', stroke: C.selSoft, strokeWidth: 13, strokeLinecap: 'round', strokeLinejoin: 'round' }), head(d.pp, d.paused ? C.pause : C.sel, 'hd'),
    h('path', { key: 'l', d: dd, fill: 'none', stroke: d.paused ? C.pause : C.sel, strokeWidth: 3.6, strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: d.paused ? '7 5' : undefined }),
    d.paused ? null : h('path', { key: 'f', d: dd, fill: 'none', stroke: '#ffffff', strokeWidth: 1.6, strokeLinecap: 'round', strokeDasharray: '2 10', style: lite ? undefined : { animation: 'tnflow .9s linear infinite' } }))); });

  // ── metering: a skid per jetty line (or the pipeline inlet) with the prover loop and an automatic sampler ──
  const meter = (id, x, y) => { const e = eqById(id), f = rd(e, 'Flow'); return G(id, [
    h('rect', { key: 'b', x, y: y - 12, width: 40, height: 24, rx: 7, fill: C.eq, style: eqSt(id) }),
    h('text', { key: 'q', x: x + 20, y: y + 4, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fontWeight: 600, fill: C.txt }, 'FQ'),
    h('text', { key: 'i', x: x + 20, y: y - 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, f != null ? `${id} · ${D.fmt(f)} kL/h` : id)], 'Flow meter ' + id); };
  const prover = (x, y) => K.push(G('PV-1', [h('path', { key: 'l', d: `M${x} ${y}v-26a8 8 0 0 1 8 -8h22a8 8 0 0 1 8 8v26`, fill: 'none', style: eqSt('PV-1') }), h('circle', { key: 's', cx: x + 19, cy: y - 34, r: 4, fill: C.eq, style: eqSt('PV-1') })], 'Meter prover PV-1'));
  if (L.marine) { L.berths.forEach((b, i) => { if (b.meter) late.push(meter(b.meter, 236, b.y)); }); if (L.berths[0] && eqById('PV-1')) prover(238, L.berths[0].y - 16); }
  else if (L.meters[0]) { late.push(meter(L.meters[0].id, 208, RY)); if (eqById('PV-1')) prover(212, RY - 18); }

  // ── road-tanker unloading bays ──
  const ub = D.unloadBoard ? D.unloadBoard(t) : null;
  const unloadBlock = (bx, by0, bw, link) => {
    const slots = ub ? ub.bays : [], nU = Math.max(2, slots.length), rowH = 48 / nU;
    K.push(h('rect', { key: 'road-b', x: bx, y: by0, width: bw, height: 54, rx: 10, fill: C.eq, stroke: C.eqBd, strokeWidth: 1.2 }));
    K.push(T('road-t', bx, by0 - 8, pick(ub ? [`Road unloading · ${D.fmt(ub.kLh)} kL/h · ${ub.queue} waiting`, `Road unloading · ${D.fmt(ub.kLh)} kL/h`, `Road · ${D.fmt(ub.kLh)} kL/h`, 'Road unloading'] : ['Road unloading'], bw + 8, [11]).s, { fontSize: 11, fill: C.mute }));
    for (let i = 0; i < nU; i++) { const s0 = slots[i], cy = by0 + 3 + rowH * (i + 0.5), lab = s0 ? 'U' + s0.bay : 'U' + (i + 1);
      K.push(T('road-u' + i, bx + 8, cy + 3.5, lab, { fontSize: 10.5, fill: s0 ? C.mute : C.faint }));
      if (s0 && s0.truck) { const tx0 = bx + 28, tl = bw - 64, th2 = Math.min(12, rowH - 4), ty0 = cy - th2 / 2, comps = s0.truck.comps, cw = tl / comps.length, col = s0.prod ? s0.prod.color : C.mute;
        K.push(h('rect', { key: 'rt' + i, x: tx0, y: ty0, width: tl, height: th2, rx: th2 / 2, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }));
        comps.forEach((c, j) => { const f = c.cap ? c.v / c.cap : 0, hh = th2 * f; if (hh > 0.2) K.push(h('rect', { key: 'rtc' + i + '-' + j, x: tx0 + j * cw + 0.6, y: ty0 + th2 - hh, width: cw - 1.2, height: hh, rx: 1.5, fill: col, style: { transition: tx(['height', T_SLOW], ['y', T_SLOW]) } })); });
        K.push(h('rect', { key: 'rcab' + i, x: tx0 + tl + 2, y: ty0 + 0.5, width: 9, height: th2 - 1, rx: 2.5, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }));
        K.push(dot('rdot' + i, bx + bw - 10, cy, /Unloading/.test(s0.phase) ? 'run' : 'idle'));
        if (o.on3d) K.push(h('rect', { key: 'rhit' + i, x: bx + 2, y: cy - rowH / 2, width: bw - 4, height: rowH, rx: 6, fill: 'transparent', style: { cursor: 'pointer' }, onClick: ev => { ev.stopPropagation(); o.on3d(s0.tr, s0.bay); } }, h('title', null, `${lab} · ${s0.phase} · ${s0.truck.plate} · open 3D view`))); }
      else K.push(T('road-i' + i, bx + 28, cy + 3.5, 'Idle', { fontSize: 10.5, fill: C.faint })); }
    link();
  };
  if (!L.marine && (ub || t.tanks.some(k => /FAME|HEFA/.test(k.code)) || /Road/.test(t.pipeIn || ''))) unloadBlock(20, RY + 96, 196, () => {});
  if (L.marine) unloadBlock(206, UY - 84, 120, () => {});

  // ── manifolds: the header block with a valve per header ──
  [['M-01', M1X, 'Receipt manifold M-01'], ['M-02', M2X, 'Dispatch manifold M-02']].forEach(([id, x, lab]) => late.push(G(id, [
    h('rect', { key: 'b', x, y: RY - 22, width: 18, height: DY - RY + 44, rx: 6, fill: C.eq, style: eqSt(id) }),
    valve('v1', x + 9, RY, true, C.act, true), valve('v2', x + 9, DY, true, C.act, true),
    h('text', { key: 'i', x: x + 9, y: RY - 30, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, id)], lab)));

  // ── pump house: centrifugal pumps, impeller turning while running, discharge pressure under each ──
  if (L.pys.length) {
    const y0 = Math.min(...L.pys) - 32, y1 = Math.max(...L.pys) + 36;
    K.push(h('rect', { key: 'ph', x: 1182, y: y0, width: 84, height: y1 - y0, rx: 12, fill: C.bund, stroke: C.bundBd }));
    K.push(T('pht', 1182, y0 - 8, 'Pump house', { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));
    L.pr.forEach(p => { const e = eqById(p.id), run = e && e.status === 'Running', dp = rd(e, 'Discharge pressure');
      late.push(G(p.id, [
        h('path', { key: 'n', d: `M${PCX} ${p.py - 13}H${PCX + 14}V${p.py - 5}`, fill: 'none', style: { stroke: stroke(p.id), transition: tx(['stroke']) }, strokeWidth: 1.3 }),
        h('circle', { key: 'c', cx: PCX, cy: p.py, r: 13, style: { fill: C.eq, ...eqSt(p.id) } }),
        h('g', { key: 'imp', className: run ? 'sc-imp' : undefined }, h('path', { d: `M${PCX} ${p.py - 7}V${p.py + 7}M${PCX - 6} ${p.py - 3.5}L${PCX + 6} ${p.py + 3.5}M${PCX - 6} ${p.py + 3.5}L${PCX + 6} ${p.py - 3.5}`, stroke: run ? C.ok : C.faint, strokeWidth: 1.6, strokeLinecap: 'round' })),
        h('text', { key: 'i', x: PCX - 18, y: p.py + 4, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fontWeight: 600, fill: C.txt }, p.id.replace('P-0', 'P')),
        h('text', { key: 'p', x: PCX, y: p.py + 26, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: run ? C.mute : C.faint }, run && dp != null ? `${D.fmt(dp, 1)} bar` : e && e.note ? 'Maint.' : 'Standby'),
        h('g', { key: 'l2', style: DEEP }, micro('a', PCX, p.py + 34, run ? `${D.fmt(rd(e, 'Motor current')) ?? '—'} A · ${D.fmt(rd(e, 'Vibration'), 1) ?? '—'} mm/s` : e && e.note ? clip(e.note, 70, 6.8) : 'Ready', { textAnchor: 'middle' }))], `Pump ${p.id}`)); });
  }

  // ── outlets ──
  const box = (n, kids, label, extra) => late.push(G(n.id, [h('rect', { key: 'b', x: n.x, y: n.y, width: n.w, height: n.h, rx: 12, fill: C.eq, style: eqSt(n.id) }), ...kids], label, extra));
  [L.top, L.bot].filter(Boolean).forEach(n => {
    if (n.kind === 'gantry') {
      const bays = t.truck, bh = (n.h - 16) / bays, board = D.gantryBoard ? D.gantryBoard(t) : null;
      const kids = [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, clip(board ? `Gantry · ${bays} bays · ${D.fmt(board.trucksH, 1)} trucks/h · ${board.queue} waiting` : `Gantry · ${bays} bays`, n.w, 11.5, 500))];
      // canopy: the roof edge and columns behind the bays
      const bayState = b => b.idle ? null : b.phase === 'Isolated' ? 'crit' : /Loading/.test(b.phase) ? 'run' : /Stopped/.test(b.phase || '') ? 'warn' : 'idle';
      const bayTitle = (b, no) => `Bay ${no} · ${b.idle ? 'Idle' : b.phase}${b.truck ? ' · ' + b.truck.plate + (b.phase === 'Loading' ? ' · ' + Math.round(b.frac * 100) + '%' : '') : ''}`;
      if (GX) {
        // the filling sheds drawn straight on the plan (no panel): each at its own angle, every bay its own button that opens
        // that bay in 3D; the gantry header runs along the shed's pump side with a drop to each bay's loading arm
        GX.sh.forEach((S2, si) => {
          const { lp, wp, pitch, ang, along, lanes, slots, pA, lw, nb, no0, hv, side } = S2, sk = [
            h('rect', { key: 'apron', x: -lp / 2 - 5, y: -wp / 2 - 14, width: lp + 10, height: wp + 28, rx: 6, fill: C.road }),
            h('rect', { key: 'edge', x: -lp / 2 + 2, y: -wp / 2 + 4, width: lp, height: wp, fill: '#18333e', opacity: .3 }),
            h('rect', { key: 'roof', x: -lp / 2, y: -wp / 2, width: lp, height: wp, rx: 2, fill: dark ? '#1a2f37' : '#697e85', stroke: C.shellBd, strokeWidth: 1 }),
            h('path', { key: 'curb', d: `M${-lp / 2} ${-wp / 2}h${lp}m0 ${wp}h${-lp}`, stroke: '#f9c354', strokeDasharray: '6 4', strokeWidth: 2 })
          ];
          if (lanes > 1) sk.push(h('line', { key: 'ld', x1: -lp / 2 + 2, x2: lp / 2 - 2, y1: 0, y2: 0, stroke: C.bayLine, strokeWidth: 0.8, strokeDasharray: '3 2' }));
          for (let m = 1; m < (along ? slots : nb); m++) sk.push(h('line', { key: 'is' + m, x1: -lp / 2 + m * pA, x2: -lp / 2 + m * pA, y1: -wp / 2 + 2, y2: wp / 2 - 2, stroke: C.bayLine, strokeWidth: 0.8 }));
          sk.push(h('path', { key: 'hdr', d: `M${-lp / 2} ${hv}H${lp / 2}`, fill: 'none', stroke: C.pipe, strokeWidth: 1.6, strokeLinecap: 'round' }));
          for (let j = 0; j < nb; j++) {
            const no = no0 + j + 1, b = board ? board.bays[no - 1] || { idle: true } : { idle: true }, B = GX.bay[no], st = bayState(b), loading = /Loading/.test(b.phase || '') && !b.stopped, col = b.prod ? b.prod.color : C.mute;
            const { lx, ly } = B;
            // the drop from the header to the bay's loading arm
            sk.push(h('path', { key: 'drop' + j, d: `M${lx} ${hv}V${B.av}`, stroke: loading ? col : C.pipe, strokeWidth: loading ? 1.8 : 1.2, strokeLinecap: 'round' }), h('circle', { key: 'arm' + j, cx: lx, cy: B.av, r: 2.1, fill: loading ? C.pulse : C.eq, stroke: loading ? col : C.eqBd, strokeWidth: 1 }));
            if (b.truck && b.phase !== 'Isolated') {
              const tw2 = along ? Math.max(3, lw * 0.55) : Math.max(2.5, pitch * 0.58), tl2 = along ? pA * 0.86 : Math.max(wp * 0.8, 11 * GX.s2), comps = b.truck.comps, ch = (tl2 - tw2) / comps.length, v0 = -tl2 / 2 + tw2;
              const tk = [h('rect', { key: 'cab', x: -tw2 / 2, y: -tl2 / 2, width: tw2, height: tw2 * 0.9, rx: 1, fill: '#f9fdff', stroke: '#435660', strokeWidth: 0.6 }),
                h('rect', { key: 'glass', x: -tw2 * .42, y: -tl2 / 2 + .9, width: tw2 * .84, height: tw2 * .24, rx: .7, fill: '#34556a' }),
                h('rect', { key: 'tk', x: -tw2 / 2, y: v0, width: tw2, height: tl2 - tw2, rx: Math.min(2, tw2 / 2), fill: C.bund, stroke: C.shellBd, strokeWidth: 0.6 })];
              comps.forEach((c, ci) => { const fr = c.cap ? c.v / c.cap : 0; if (fr > 0.02) tk.push(h('rect', { key: 'c' + ci, x: -tw2 / 2 + 0.6, y: v0 + ci * ch + ch * (1 - fr) + 0.4, width: tw2 - 1.2, height: Math.max(0, ch * fr - 0.8), fill: col, style: { transition: tx(['height', T_SLOW], ['y', T_SLOW]) } })); });
              sk.push(h('g', { key: 'trk' + j, transform: `translate(${lx.toFixed(1)} ${ly.toFixed(1)})${along ? ' rotate(-90)' : side < 0 ? '' : ' rotate(180)'}` }, ...tk));
            } else if (b.phase === 'Isolated') sk.push(h('path', { key: 'x' + j, d: `M${lx - pA * 0.3} ${ly - lw * 0.3}L${lx + pA * 0.3} ${ly + lw * 0.3}M${lx + pA * 0.3} ${ly - lw * 0.3}L${lx - pA * 0.3} ${ly + lw * 0.3}`, stroke: C.crit, strokeWidth: 1.2 }));
            const ny = -side * (wp / 2 + 4) + (side < 0 ? 7 : 0);
            if (st) sk.push(h('circle', { key: 'sd' + j, cx: lx + Math.min(4, pA * 0.3), cy: B.av, r: 1.8, fill: st === 'run' ? C.ok : st === 'warn' ? C.warn : st === 'crit' ? C.crit : C.faint }));
            if (pA >= 11 || j === 0 || (j + 1) % 5 === 0 || j === nb - 1) sk.push(h('text', { key: 'n' + j, x: lx, y: ny, textAnchor: 'middle', fontFamily: SANS, fontSize: 9, fill: C.faint, transform: `rotate(${-ang} ${lx} ${ny - 3})` }, String(no)));
            const go = ev => {
              ev.stopPropagation();
              // An empty lane has no truck assignment. The detailed gantry
              // viewer uses a terminal movement to load the shed, then selects
              // the requested lane independently of the movement's own bays.
              const ref = b.tr || o.active.find(x => x.term === t.id && x.node === 'gantry' && x.state !== 'Completed')?.id;
              if (!o.replay && ref && o.on3d) o.on3d(ref, no);
              else if (!o.replay && o.onSite) o.onSite('bay:' + no);
              else o.onEq('GTY');
            };
            sk.push(h('rect', { key: 'hit' + j, x: lx - pA / 2, y: along ? ly - lw / 2 : -wp / 2 - 6, width: pA, height: along ? lw : wp + 12, fill: 'transparent', role: 'button', tabIndex: 0, 'aria-label': `${bayTitle(b, no)} · open bay ${no} in 3D`, style: { cursor: 'pointer' }, onClick: go, onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(ev); } } }, h('title', null, `${bayTitle(b, no)} · open in 3D`)));
          }
          kids.push(h('g', { key: 'shed' + si, transform: `translate(${S2.cx.toFixed(1)} ${S2.cy.toFixed(1)}) rotate(${ang})` }, ...sk));
        });
        if (L.real && L.real.sheds.length) { const sheds = L.real.sheds, longest = Math.max(...sheds.map(g => g[2]));
          kids.push(h('text', { key: 'src', x: n.x, y: n.y + n.h - 4, fontFamily: SANS, fontSize: 10, fill: C.faint }, clip(`${sheds.length > 1 ? sheds.length + ' filling sheds' : 'Filling shed'}, real shape · ${sheds.length > 1 ? 'longest ' : ''}${longest} m · ${sheds.some(g => g[6] && g[6].src === 'photo') ? 'satellite imagery' : 'OpenStreetMap'}`, n.w, 10))); }
      } else if ((n.h - 16) / bays < 20) {
        // many bays: a compact grid, each cell the bay number, its truck's progress in the product colour and its state
        const cols = Math.ceil(bays / Math.floor((n.h - 20) / 20)), rows = Math.ceil(bays / cols), cw = (n.w - 16) / cols, rh = (n.h - 16) / rows;
        for (let i = 0; i < bays; i++) { const no = i + 1, b = board ? board.bays[i] || { idle: true } : { idle: true }, x = n.x + 8 + Math.floor(i / rows) * cw, y = n.y + 8 + (i % rows) * rh, st = bayState(b), col = b.prod ? b.prod.color : C.mute;
          kids.push(h('text', { key: 't' + i, x: x + 4, y: y + rh / 2 + 4, fontFamily: SANS, fontSize: 10.5, fill: b.idle ? C.faint : C.mute }, String(no)));
          kids.push(h('rect', { key: 'bt' + i, x: x + 24, y: y + rh / 2 - 3, width: cw - 40, height: 6, rx: 3, fill: C.ringTrack }));
          if (b.truck && b.phase === 'Loading') kids.push(h('rect', { key: 'bf' + i, x: x + 24, y: y + rh / 2 - 3, width: Math.max(2, (cw - 40) * (b.frac || 0)), height: 6, rx: 3, fill: col, style: { transition: tx(['width', T_SLOW]) } }));
          if (st) kids.push(dot('sd' + i, x + cw - 8, y + rh / 2, st));
          kids.push(h('rect', { key: 'hit' + i, x, y, width: cw, height: rh, fill: 'transparent', style: { cursor: b.tr && o.on3d ? 'pointer' : 'default' }, onClick: b.tr && o.on3d ? ev => { ev.stopPropagation(); o.on3d(b.tr, no); } : undefined }, h('title', null, bayTitle(b, no)))); }
      } else {
      kids.push(h('rect', { key: 'can', x: n.x + 6, y: n.y + 6, width: n.w - 12, height: n.h - 12, rx: 8, fill: 'none', stroke: C.bayLine, strokeDasharray: '1 4', strokeLinecap: 'round' }));
      for (let i = 0; i < bays; i++) {
        const y = n.y + 8 + i * bh, no = i + 1, b = board ? board.bays[i] : { idle: true }, cy = y + bh / 2;
        if (i) kids.push(h('line', { key: 'l' + i, x1: n.x + 8, x2: n.x + n.w - 8, y1: y, y2: y, stroke: C.bayLine }));
        kids.push(h('text', { key: 't' + i, x: n.x + 12, y: cy + 4, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: b.idle ? C.faint : C.mute }, String(no)));
        const sc = b.idle ? null : b.phase === 'Isolated' ? 'crit' : /Loading/.test(b.phase) ? 'run' : /Stopped/.test(b.phase || '') ? 'warn' : 'idle';
        // batch controller and loading arm riser at the bay's island
        kids.push(h('rect', { key: 'bc' + i, x: n.x + 26, y: cy - 5, width: 8, height: 10, rx: 2, fill: C.bund, stroke: C.bayLine }));
        if (b.truck && b.phase !== 'Isolated') {
          const tx0 = n.x + 44, tl = 112, th2 = Math.min(14, bh - 9), ty0 = cy - th2 / 2, comps = b.truck.comps, cw = tl / comps.length, col = b.prod ? b.prod.color : C.mute, loading = /Loading/.test(b.phase) && !b.stopped;
          kids.push(h('rect', { key: 'tk' + i, x: tx0, y: ty0, width: tl, height: th2, rx: th2 / 2, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }));
          comps.forEach((c, j) => { const f = c.cap ? c.v / c.cap : 0, hh = th2 * f; if (hh > 0.2) kids.push(h('rect', { key: 'tc' + i + '-' + j, x: tx0 + j * cw + 0.8, y: ty0 + th2 - hh, width: cw - 1.6, height: hh, rx: 2, fill: col, style: { transition: tx(['height', T_SLOW], ['y', T_SLOW]) } })); if (j) kids.push(h('line', { key: 'td' + i + '-' + j, x1: tx0 + j * cw, x2: tx0 + j * cw, y1: ty0 + 1, y2: ty0 + th2 - 1, stroke: C.shellBd, strokeWidth: 0.6 })); });
          kids.push(h('rect', { key: 'cab' + i, x: tx0 + tl + 3, y: ty0 + 0.5, width: 14, height: th2 - 1, rx: 3, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }));
          if ((loading || /Earth/.test(b.phase)) && b.truck.active >= 0) { const ax = tx0 + (b.truck.active + 0.5) * cw; kids.push(h('path', { key: 'arm' + i, d: `M${n.x + 34} ${cy}H${ax}`, stroke: loading ? col : C.mute, strokeWidth: 1.6, strokeLinecap: 'round' }), h('circle', { key: 'armh' + i, cx: ax, cy, r: 3, fill: loading ? C.pulse : 'none', stroke: loading ? col : C.mute, strokeWidth: 1.4 })); }
          const lab = b.phase === 'Loading' ? Math.round(b.frac * 100) + '%' : /Pulling/.test(b.phase) ? 'In' : /Earth/.test(b.phase) ? 'Earth' : /Arm up/.test(b.phase) ? 'Out' : 'Stop';
          kids.push(h('text', { key: 'pc' + i, x: n.x + n.w - 18, y: cy + 4, textAnchor: 'end', fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: loading ? C.txt : C.mute }, lab));
          { const pre = comps.reduce((a2, c) => a2 + (c.cap || 0), 0) * 1000, del = comps.reduce((a2, c) => a2 + (c.v || 0), 0) * 1000, on = /Loading|Earth|Arm up/.test(b.phase);
            kids.push(h('g', { key: 'l2' + i, style: DEEP }, micro('b', tx0, ty0 + th2 + 7, clip(`${b.truck.plate} · ${D.fmt(del)} / ${D.fmt(pre)} L`, n.w - 108, 7.2)), ...['E', 'O', 'V', 'D'].map((pp, j) => h('g', { key: 'pm' + j }, h('circle', { cx: n.x + n.w - 56 + j * 10, cy: ty0 + th2 + 5, r: 2, fill: on && (pp !== 'V' && pp !== 'D' || loading) ? C.ok : C.faint }), micro('pt' + j, n.x + n.w - 53 + j * 10, ty0 + th2 + 7, pp, { fontSize: 5.5 }))))); }
        } else if (b.phase === 'Isolated') kids.push(h('text', { key: 'iso' + i, x: n.x + 44, y: cy + 4, fontFamily: SANS, fontSize: 11, fill: C.crit }, clip('Isolated · ' + (b.fault || 'arm fault').toLowerCase(), n.w - 70, 11)));
        else kids.push(h('text', { key: 'idle' + i, x: n.x + 44, y: cy + 4, fontFamily: SANS, fontSize: 11, fill: C.faint }, 'Idle'));
        if (sc) kids.push(dot('sd' + i, n.x + n.w - 10, cy, sc));
        if (b.tr && o.on3d) kids.push(h('rect', { key: 'hit' + i, x: n.x + 2, y: y + 1, width: n.w - 4, height: bh - 2, rx: 6, fill: 'transparent', style: { cursor: 'pointer' }, onClick: ev => { ev.stopPropagation(); o.on3d(b.tr, no); } }, h('title', null, `Bay ${no} · ${b.phase}${b.truck ? ' · ' + b.truck.plate : ''}${/Loading|Earth/.test(b.phase) ? ' · earth OK · overfill OK · vapour hose connected' : ''} · open 3D view`)));
      }
      }
      if (GX) { late.push(G(n.id, [kids[0]], `Truck loading gantry · ${bays} bays`)); late.push(h('g', { key: 'gty-open' }, ...kids.slice(1))); }
      else box(n, kids, `Truck loading gantry · ${bays} bays`);
      // vapour recovery: vapour collected from every bay goes to the VRU; additive is injected at each bay's meter
      const vy = n.y + n.h + 22, vru = eqById('VRU-1'), add = eqById('ADD-1');
      if (vru) { K.push(h('path', { key: 'vap', d: rpath([[n.x + 60, n.y + n.h], [n.x + 60, vy + 14]]), fill: 'none', stroke: C.mute, strokeWidth: 1.3, strokeDasharray: '4 3' }));
        const run = vru.status === 'Running', eff = rd(vru, 'Recovery efficiency');
        late.push(G('VRU-1', [h('rect', { key: 'b', x: n.x, y: vy + 14, width: 112, height: 40, rx: 9, fill: C.eq, style: eqSt('VRU-1') }),
          h('rect', { key: 'c1', x: n.x + 9, y: vy + 21, width: 9, height: 26, rx: 4.5, fill: 'none', stroke: C.eqBd }), h('rect', { key: 'c2', x: n.x + 22, y: vy + 21, width: 9, height: 26, rx: 4.5, fill: 'none', stroke: C.eqBd }),
          h('text', { key: 't', x: n.x + 38, y: vy + 31, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'VRU'),
          h('text', { key: 'v', x: n.x + 38, y: vy + 45, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, run && eff != null ? `${D.fmt(eff, 1)}% recovered` : 'Standby'),
          eqDot('d', 'VRU-1', n.x + 103, vy + 23)], 'Vapour recovery unit VRU-1'));
        K.push(T('vapt', n.x + 66, vy + 6, 'Vapour', { fontSize: 10, fill: C.faint })); }
      if (add) { const lvl = rd(add, 'Additive tank level');
        late.push(G('ADD-1', [h('rect', { key: 'b', x: n.x + 124, y: vy + 14, width: 112, height: 40, rx: 9, fill: C.eq, style: eqSt('ADD-1') }),
          h('rect', { key: 'tk', x: n.x + 133, y: vy + 21, width: 13, height: 26, rx: 3, fill: 'none', stroke: C.eqBd }), lvl != null ? h('rect', { key: 'lv', x: n.x + 134, y: vy + 46 - 24 * lvl / 100, width: 11, height: 24 * lvl / 100, rx: 2, fill: C.mute, opacity: 0.6 }) : null,
          h('text', { key: 't', x: n.x + 152, y: vy + 31, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Additive'),
          h('text', { key: 'v', x: n.x + 152, y: vy + 45, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, lvl != null ? `Tank ${lvl}%` : ''),
          eqDot('d', 'ADD-1', n.x + 227, vy + 23)], 'Additive injection skid ADD-1'));
        K.push(h('path', { key: 'addl', d: rpath([[n.x + 180, vy + 14], [n.x + 180, n.y + n.h]]), fill: 'none', stroke: C.mute, strokeWidth: 1.1, strokeDasharray: '1 3', strokeLinecap: 'round' })); }
    } else if (n.kind === 'hydrant') {
      // aviation: issue filtration (filter water separators, then a microfilter) feeding the airport hydrant loop and its pit valves
      const e = eqById('HYD'), pr = rd(e, 'Hydrant pressure'), kids = [];
      const htr = D.TRANSFERS.filter(x => x.term === t.id && x.node === 'hydrant' && x.state === 'In progress'), act = htr.length > 0, hcol = act ? D.prod(htr[0].code).color : null, hq = htr.reduce((a2, x) => a2 + (x.flow || 0), 0);
      kids.push(h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Filtration and hydrant'));
      const iy = n.y + 30, oy = n.y + 136, f1 = n.x + 24, f2 = n.x + 74, mfx = n.x + 128;
      const run = (key, pp) => { kids.push(h('path', { key, d: rpath(pp, 6), fill: 'none', stroke: act ? hcol : C.head, strokeWidth: act ? 2.6 : 2, strokeLinecap: 'round', strokeLinejoin: 'round' })); if (act) kids.push(h('path', { key: key + 'f', d: rpath(pp, 6), fill: 'none', stroke: C.pulse, strokeWidth: 1, strokeDasharray: '1 11', opacity: 0.7, style: { animation: 'tnflow 1.1s linear infinite' } })); };
      run('ih', [[n.x, iy], [f1 + 11, iy], [f1 + 11, iy + 14]]);
      kids.push(h('path', { key: 'ih2', d: rpath([[f1 + 11, iy], [f2 + 11, iy], [f2 + 11, iy + 14]], 6), fill: 'none', stroke: C.head, strokeWidth: 2, strokeLinecap: 'round' }));
      kids.push(h('path', { key: 'oh2', d: rpath([[f2 + 11, oy - 18], [f2 + 11, oy], [f1 + 11, oy]], 6), fill: 'none', stroke: C.head, strokeWidth: 2, strokeLinecap: 'round' }));
      run('oh', [[f1 + 11, oy - 18], [f1 + 11, oy], [mfx + 9, oy], [mfx + 9, oy - 8]]);
      // the airport side: every apron of the real airport as a row, one mark per stand; the hydrant main branches only to the
      // aprons it serves (the others are fuelled by refuellers). Marks: fuelling (product colour), aircraft on stand, vacant.
      const HD = D.hydrantDetail ? D.hydrantDetail(t) : null, aps = HD ? HD.aprons : [], ry0 = n.y + 214, rowH = 56, mx = n.x + n.w - 16, hydRows = aps.map((a2, i) => a2.hyd ? i : -1).filter(i => i >= 0), lastHyd = hydRows.length ? hydRows[hydRows.length - 1] : 0;
      run('mf', [[mfx + 9, oy - 44], [mfx + 9, oy - 58], [mx, oy - 58], [mx, ry0 + lastHyd * rowH + 25]]);
      kids.push(h('text', { key: 'hp', x: mx - 4, y: n.y + 38, textAnchor: 'end', fontFamily: SANS, fontSize: 21, fontWeight: 300, letterSpacing: '-0.03em', fill: C.txt }, pr != null ? `${D.fmt(pr, 1)} bar` : '—'));
      kids.push(h('text', { key: 'hpl', x: mx - 4, y: n.y + 53, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, 'Hydrant pressure'));
      kids.push(h('text', { key: 'hq', x: mx - 4, y: n.y + 67, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: act ? C.txt : C.faint }, act ? `${D.fmt(hq)} kL/h` : 'No flow'));
      if (HD) kids.push(h('text', { key: 'apl', x: n.x + 14, y: ry0 - 14, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.mute }, clip(`${HD.airport.name} · ${HD.airport.icao}`, n.w - 28, 11, 500)));
      aps.forEach((ap, i) => {
        const y = ry0 + i * rowH, fu = ap.stands.filter(x => x.fuel).length, occ = ap.stands.filter(x => x.occupied).length, x0 = n.x + 14, x1 = mx - 12, step = Math.min(7.5, (x1 - x0) / ap.stands.length), tw = Math.max(1.8, step - 1.8), ty = y + 18;
        kids.push(h('text', { key: 'an' + i, x: x0, y: y + 10, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.txt }, clip(ap.name, n.w - 96, 11, 500)));
        kids.push(h('text', { key: 'ac' + i, x: x1 + 4, y: y + 10, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: fu ? C.txt : C.mute }, ap.hyd ? `${fu} / ${ap.stands.length}` : `${ap.stands.length}`));
        if (ap.hyd) kids.push(h('path', { key: 'ab' + i, d: `M${mx} ${ty + 5}H${x1 + 2}`, stroke: fu ? hcol || C.head : C.head, strokeWidth: fu ? 2.4 : 2, strokeLinecap: 'round' }));
        ap.stands.forEach((st, j) => { const cx3 = x0 + j * step, col = st.fuel ? (hcol || C.sel) : st.occupied ? (ap.hyd ? C.mute : C.faint) : null;
          kids.push(h('rect', { key: 's' + i + '-' + j, x: cx3, y: ty, width: tw, height: 10, rx: Math.min(1.5, tw / 2), fill: col || 'none', stroke: col ? 'none' : C.eqBd, strokeWidth: 0.7, strokeDasharray: ap.hyd ? undefined : '1.5 1.5' }, h('title', null, `Stand ${st.id} · ${st.occupied ? `${st.reg} · ${st.cat} · ` : ''}${st.state}${st.fuel ? ` · ${D.fmt(st.rate)} L/min` : ''}`))); });
        kids.push(h('text', { key: 'as' + i, x: x0, y: ty + 23, fontFamily: SANS, fontSize: 10, fill: C.faint }, clip(`${ap.hyd ? 'Hydrant' : 'Refuellers'} · ${occ} occupied${ap.est ? ' · count est.' : ''}`, n.w - 28, 10)));
        if (fu) kids.push(h('g', { key: 'ad' + i, style: DEEP }, ...ap.stands.map((st, j) => st.fuel ? micro('m' + j, x0 + j * step + tw / 2, ty - 2, st.id, { textAnchor: 'middle', fontSize: 5.6, fill: C.txt }) : null).filter(Boolean)));
      });
      if (HD) kids.push(h('text', { key: 'apt', x: n.x + 14, y: n.y + n.h - 10, fontFamily: SANS, fontSize: 10, fill: C.faint }, clip(`${HD.fuelling.length} stands fuelling · ${HD.dispUsed} of ${HD.airport.dispensers} dispensers · ${HD.refuelling} by refueller`, n.w - 28, 10)));
      box(n, kids, 'Hydrant network supply');
      ['FWS-1', 'FWS-2'].forEach((id, i) => { const f = eqById(id); if (!f) return; const fxx = i ? f2 : f1, fy = iy + 14, dp = rd(f, 'Differential pressure'), on = f.status === 'Running';
        late.push(G(id, [h('rect', { key: 'v', x: fxx, y: fy, width: 22, height: oy - 18 - fy, rx: 11, fill: C.eq, style: eqSt(id) }),
          h('line', { key: 'e1', x1: fxx + 4, x2: fxx + 18, y1: fy + 30, y2: fy + 30, stroke: C.eqBd, strokeWidth: 0.8 }), h('line', { key: 'e2', x1: fxx + 4, x2: fxx + 18, y1: fy + 56, y2: fy + 56, stroke: C.eqBd, strokeWidth: 0.8 }),
          h('text', { key: 'n', x: fxx + 11, y: oy + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, id.replace('FWS-', 'FWS ')),
          h('text', { key: 'd', x: fxx + 11, y: oy + 31, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: on ? C.mute : C.faint }, dp != null ? `ΔP ${D.fmt(dp, 2)}` : ''),
          dot('s', fxx + 11, fy + 14, on ? 'run' : 'idle'),
          h('g', { key: 'l2', style: DEEP }, h('rect', { x: fxx - 3, y: oy + 36, width: 28, height: 3, rx: 1.5, fill: C.ringTrack }), h('rect', { x: fxx - 3, y: oy + 36, width: 28 * Math.min(1, (dp || 0) / 1.0), height: 3, rx: 1.5, fill: (dp || 0) > 0.8 ? C.warn : C.ok }), micro('lim', fxx + 11, oy + 46, 'limit 1.0', { textAnchor: 'middle', fontSize: 5.8 }))], `Filter water separator ${id} · ΔP ${dp} bar, change at 1.0 bar`)); });
      if (eqById('MF-1')) { const m2 = eqById('MF-1'), dp = rd(m2, 'Differential pressure'); late.push(G('MF-1', [h('rect', { key: 'v', x: mfx, y: oy - 44, width: 18, height: 36, rx: 9, fill: C.eq, style: eqSt('MF-1') }), h('text', { key: 'n', x: mfx + 9, y: oy + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, 'MF'), h('text', { key: 'd', x: mfx + 9, y: oy + 31, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, dp != null ? `ΔP ${D.fmt(dp, 2)}` : '')], `Microfilter MF-1 · ΔP ${dp} bar`)); }
    } else if (n.kind === 'pipeout') {
      const e = eqById('PL-OUT'), pr = rd(e, 'Line pressure'), lab = t.pipeOut || 'Pipeline dispatch';
      box(n, [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Pipeline out'),
        h('path', { key: 'ar', d: `M${n.x + 16} ${n.y + 30}H${n.x + n.w - 18}M${n.x + n.w - 26} ${n.y + 22}l8 8-8 8`, stroke: C.head, fill: 'none', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        ...wrapW(lab, n.w - 28, 12, 2, 500).map((ln, i) => h('text', { key: 'w' + i, x: n.x + 16, y: n.y + 64 + i * 16, fontFamily: SANS, fontSize: 12, fontWeight: 500, fill: C.txt }, ln)),
        h('text', { key: 'p', x: n.x + 16, y: n.y + 106, fontFamily: SANS, fontSize: 22, fontWeight: 300, fill: C.txt }, pr != null ? `${D.fmt(pr, 1)} bar(g)` : '—'),
        h('text', { key: 'pl', x: n.x + 16, y: n.y + 124, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, 'Line pressure at the launcher')], lab);
      if (eqById('PL-1')) late.push(G('PL-1', [h('path', { key: 'b', d: `M${n.x + n.w - 86} ${n.y + n.h - 40}h46a6 6 0 0 1 6 6v6l9 5-9 5v6a6 6 0 0 1 -6 6h-46z`, fill: C.eq, style: eqSt('PL-1') }), h('text', { key: 't', x: n.x + n.w - 62, y: n.y + n.h - 20, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, 'PIG')], 'Pig launcher PL-1'));
    } else {
      box(n, [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Ship loading'),
        h('path', { key: 'ar', d: `M${n.x + 16} ${n.y + 30}H${n.x + n.w - 18}M${n.x + n.w - 26} ${n.y + 22}l8 8-8 8`, stroke: C.head, fill: 'none', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        ...wrapW('Export through the jetty lines. Loading pumps line up to the berth in use.', n.w - 28, 11.5, 4).map((ln, i) => h('text', { key: 'w' + i, x: n.x + 16, y: n.y + 62 + i * 15, fontFamily: SANS, fontSize: 11.5, fill: C.txt }, ln))], 'Ship loading via berths');
      { const ex = D.TRANSFERS.find(x => x.term === t.id && x.node === 'ship' && x.state === 'In progress'), col = ex ? D.prod(ex.code).color : C.pipe, ly = UY - 16, b0 = L.berths[L.berths.length - 1];
        const pp = [[n.x + n.w / 2, n.y + n.h], [n.x + n.w / 2, ly], [ROADX + 22, ly], [ROADX + 22, b0 ? b0.y + 16 : RY], [150, b0 ? b0.y + 16 : RY]];
        K.push(h('path', { key: 'export', d: rpath(pp, 10), fill: 'none', stroke: col, strokeWidth: ex ? 3 : 2, strokeDasharray: ex ? undefined : '8 5', strokeLinecap: 'round', strokeLinejoin: 'round' }));
        K.push(T('exportt', n.x + n.w / 2 - 8, ly - 7, ex ? `Export line · ${D.fmt(ex.flow)} kL/h to ${ex.berth || 'the jetty'}` : 'Export line to the jetty · idle', { fontSize: 11, fill: C.mute, textAnchor: 'end' })); }
    }
  });
  if (L.blend) { const bb = L.blendBox, e = eqById('BS-1'), bl = D.BLENDS.find(b => b.term === t.id && b.state === 'In progress'), comp = bl && bl.comps.find(c => /FAME|HEFA|HOMC/.test(c.c)), tot = bl ? bl.comps.reduce((a, c) => a + (c.flow || 0), 0) : 0;
    late.push(G('BS-1', [h('rect', { key: 'b', x: bb.x, y: bb.y, width: bb.w, height: bb.h, rx: 12, fill: C.eq, style: eqSt('BS-1') }),
      h('circle', { key: 'rc', cx: bb.x + 18, cy: bb.y + 22, r: 8, fill: 'none', stroke: C.eqBd }), h('text', { key: 'rct', x: bb.x + 18, y: bb.y + 25, textAnchor: 'middle', fontFamily: SANS, fontSize: 7.5, fontWeight: 600, fill: C.mute }, 'FFC'),
      h('text', { key: 'i', x: bb.x + 32, y: bb.y + 26, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'BS-1'),
      h('text', { key: 'm', x: bb.x + 10, y: bb.y + 48, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, clip(comp && tot ? `${D.prod(comp.c).short} ${D.fmt(comp.flow / tot * 100, 1)}%` : `${t.blend.mode} blend`, bb.w - 18, 10.5)),
      h('text', { key: 'r', x: bb.x + 10, y: bb.y + 63, fontFamily: SANS, fontSize: 10.5, fill: C.faint }, clip(tot ? `${D.fmt(tot)} kL/h` : e ? e.status : '', bb.w - 18, 10.5)),
      eqDot('d', 'BS-1', bb.x + bb.w - 10, bb.y + 12)], 'Blend skid BS-1'));
    K.push(T('bst', bb.x, bb.y - 8, 'Blending', { fontSize: 11.5, fill: C.mute, fontWeight: 500 })); }

  // ── utilities: fire water, foam, oily water separator, slop tank ──
  const ux = [{ id: 'FW-1', w: 230 }, { id: 'FOAM-1', w: 150 }, { id: 'OWS-1', w: 170 }, { id: 'SLOP-1', w: 150 }];
  let uxx = L.marine ? 360 : 260; const cyU = UY + UH / 2;
  ux.forEach(u => { const e = eqById(u.id); if (!e) return; const x = uxx, kids = [];
    if (u.id === 'FW-1') { const lvl = rd(e, 'Fire water tank level'), p = rd(e, 'Ring main pressure');
      kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 9, width: 22, height: 30, rx: 4, fill: 'none', stroke: C.eqBd }), h('rect', { key: 'lv', x: x + 9, y: UY + 38 - 28 * (lvl || 0) / 100, width: 20, height: 28 * (lvl || 0) / 100, rx: 3, fill: C.water, stroke: 'none' }));
      ['J', 'E', 'D'].forEach((l, i) => kids.push(h('circle', { key: 'p' + i, cx: x + 44 + i * 18, cy: cyU, r: 7, fill: C.eq, stroke: i === 0 ? C.ok : C.eqBd, strokeWidth: 1.2 }), h('text', { key: 'pt' + i, x: x + 44 + i * 18, y: cyU + 3.5, textAnchor: 'middle', fontFamily: SANS, fontSize: 8.5, fontWeight: 600, fill: C.mute }, l)));
      kids.push(h('text', { key: 't', x: x + 106, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Fire water'), h('text', { key: 'v', x: x + 106, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${lvl}% · ${D.fmt(p, 1)} bar(g)`)); }
    else if (u.id === 'FOAM-1') { const lvl = rd(e, 'Concentrate level'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 12, width: 26, height: 24, rx: 12, fill: 'none', stroke: C.eqBd }), h('text', { key: 't', x: x + 42, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Foam AFFF'), h('text', { key: 'v', x: x + 42, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${lvl}% concentrate`)); }
    else if (u.id === 'OWS-1') { const v = rd(e, 'Oil in water, outlet'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 13, width: 30, height: 22, rx: 3, fill: 'none', stroke: C.eqBd }), ...[0, 1, 2, 3].map(i => h('line', { key: 'pl' + i, x1: x + 13 + i * 6, x2: x + 17 + i * 6, y1: UY + 31, y2: UY + 17, stroke: C.eqBd, strokeWidth: 0.8 })), h('text', { key: 't', x: x + 46, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Oily water sep.'), h('text', { key: 'v', x: x + 46, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: v > 15 ? C.crit : C.mute }, `${v} mg/L · limit 15`)); }
    else { const v = rd(e, 'Level'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 14, width: 34, height: 20, rx: 10, fill: 'none', stroke: C.eqBd, strokeDasharray: '3 2' }), h('rect', { key: 'lv', x: x + 10, y: UY + 32 - 16 * v / 100, width: 30, height: 16 * v / 100, rx: 3, fill: C.mute, opacity: 0.45 }), h('text', { key: 't', x: x + 50, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Slop tank'), h('text', { key: 'v', x: x + 50, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${v}% · underground`)); }
    kids.push(h('rect', { key: 'hit', x, y: UY + 2, width: u.w - 8, height: UH - 4, rx: 10, fill: 'transparent', style: { stroke: o.selEq === u.id ? C.sel : 'transparent', strokeWidth: 1.6 } }));
    K.push(G(u.id, kids, e.name)); uxx += u.w; });
  K.push(T('ubn', W - 32, cyU + 4, 'ESD tested weekly · gas detection on line', { fontSize: 10.5, fill: C.faint, textAnchor: 'end' }));

  if (plan) {
    const g = L.top && L.top.kind === 'gantry' && D.gantryBoard ? D.gantryBoard(t) : null;
    if (g) { const qx = OX, qy = Math.max(446, L.top.y + L.top.h + 112), nq = Math.min(10, g.queue);
      K.push(h('rect', { key: 'lot', x: qx, y: qy, width: OW, height: 92, rx: 12, fill: C.road }));
      K.push(T('lott', qx, qy - 8, `Truck queue · ${g.queue} waiting`, { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));
      for (let i = 0; i < 10; i++) { const cx2 = qx + 14 + (i % 5) * 44, cy2 = qy + 14 + Math.floor(i / 5) * 40; K.push(h('rect', { key: 'lsl' + i, x: cx2 - 2, y: cy2 - 4, width: 40, height: 28, rx: 3, fill: 'none', stroke: C.roadLine, strokeWidth: 0.8, strokeDasharray: '3 3' }));
        if (i < nq) K.push(h('g', { key: 'lq' + i }, h('rect', { x: cx2 + 2, y: cy2 + 2, width: 26, height: 16, rx: 5, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }), h('rect', { x: cx2 + 29, y: cy2 + 3, width: 7, height: 14, rx: 2, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }))); }
      K.push(h('g', { key: 'gate' }, h('rect', { x: OX + OW - 54, y: qy + 98, width: 54, height: 22, rx: 5, fill: C.eq, stroke: C.eqBd }), h('text', { x: OX + OW - 27, y: qy + 113, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, 'Gate'),
        h('rect', { x: OX, y: qy + 98, width: 120, height: 22, rx: 5, fill: 'none', stroke: C.eqBd, strokeDasharray: '3 2' }), h('text', { x: OX + 60, y: qy + 113, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, 'Weighbridge'))); }
    cached('C', () => {
    const occ = [L.farm, [M1X - 30, RACK0 - 40, M2X + 40, RACK1 + 40], [1170, 300, W, UY], [OX - 30, 20, W, 560]];
    if (L.marine) { occ.push([0, 0, 336, UY]); } else occ.push([0, RY - 130, 270, RY + 170]);
    occ.push(L.marine ? [QUAY, 20, QUAY + Math.max(150, 52 + 50 * (L.scale || 2)), 128] : [20, UY - 142, 245, UY - 40], [0, 0, 150, 36]);
    const {north,south}=siteMargins(L);
    if(north)occ.push([312,north-41,1172,north+11]);
    if(south)occ.push([312,south-11,1172,south+41]);
    for (const a of [...tanksArr, ...(L.real?.extra || [])]) occ.push([a.cx-a.r-12,a.cy-a.r-25,a.cx+a.r+12,a.cy+a.r+25]);
    const blds = [['Control room', 112, 52, 'Operations, ESD and fire panel'], ['Laboratory', 92, 46, 'Quality testing and retained samples'], ['Fire station', 128, 58, 'Fire water tanks, jockey, electric and diesel pumps', 'fire'], ['Workshop', 100, 48, 'Maintenance workshop and store'], ['Substation', 84, 40, '20 kV substation and emergency generator'], ['Admin and car park', 138, 58, 'Offices, permits and visitor car park', 'park']];
    const free = (x, y, w, hh) => x > (L.marine ? QUAY + 14 : 14) && x + w < W - 14 && y > 24 && y + hh < UY - 24 && !occ.some(q => x < q[2] + 14 && x + w > q[0] - 14 && y < q[3] + 14 && y + hh > q[1] - 14);
    blds.forEach(([name, w, hh, note, kind], bi) => { let spot = null;
      for (let y = 30; y < UY - 60 && !spot; y += 12) for (let x = 20; x < W - 40 && !spot; x += 12) if (free(x, y, w, hh)) spot = [x, y];
      if (!spot) return; const [x, y] = spot; occ.push([x, y, x + w, y + hh]);
      const kids = [h('rect', { key: 'sh', x: x + 3, y: y + 4, width: w, height: hh, rx: 6, fill: '#000', opacity: 0.22 }), h('rect', { key: 'b', x, y, width: w, height: hh, rx: 6, fill: C.building, stroke: C.bundBd, strokeWidth: 1 })];
      kids.push(h('rect', { key:'panels', x:x+4, y:y+22, width:w-8,height:hh-26, fill:'url(#scPanels)' }),
        h('path', { key:'fascia', d:`M${x+7} ${y+hh-3}h${w-14}`, stroke: C.shellBd, strokeWidth:1.4 }));
      if (kind === 'fire') [0, 1].forEach(i => kids.push(h('circle', { key: 'ft' + i, cx: x + w - 18 - i * 30, cy: y + hh / 2 + 4, r: 12, fill: C.water, stroke: C.bundBd })));
      if (kind === 'park') for (let i = 0; i < 6; i++) kids.push(h('line', { key: 'pk' + i, x1: x + 64 + i * 11, x2: x + 64 + i * 11, y1: y + 22, y2: y + hh - 6, stroke: C.roadLine, strokeWidth: 0.8 }));
      kids.push(h('text', { key: 't', x: x + 9, y: y + 17, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.txt2 }, clip(name, (kind ? w - 70 : w - 14) + (kind === 'park' ? 50 : 0), 11, 500)), h('title', { key: 'ti' }, `${name} · ${note}`));
      K.push(h('g', { key: 'bld' + bi }, ...kids)); });
    });
    // north arrow and scale bar
    const nx = L.marine ? QUAY + 26 : 34, ny = L.marine ? 52 : UY - 70, m50 = 50 * (L.scale || 2);
    const nr = L.real ? Math.atan2(L.real.north[0], -L.real.north[1]) * 180 / Math.PI : 0;
    if (L.real) K.push(h('g', {key:'site-note'}, ...wrapW(L.real.note, L.marine ? 134 : 199, 10.5, 4)
      .map((line,i) => T('source-'+i, nx-6, (L.marine ? ny + 32 : ny - 60) + i*13, line, { fontSize:10.5, fill:C.mute })),
      h('title',null,L.real.note)));
    K.push(h('g', { key: 'north' }, h('path', { d: `M${nx} ${ny - 16}l6 16l-6 -4l-6 4z`, fill: C.mute, transform: `rotate(${nr.toFixed(1)} ${nx} ${ny - 4})` }, h('title', null, 'True north')), h('text', { x: nx, y: ny + 14, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.mute }, 'N'),
      h('path', { d: `M${nx + 22} ${ny + 4}v-5M${nx + 22} ${ny + 4}h${m50}v-5M${nx + 22 + m50 / 2} ${ny + 4}v-3`, fill: 'none', stroke: C.mute, strokeWidth: 1.2 }), h('text', { x: nx + 22 + m50 / 2, y: ny + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, '50 m')));
  }
  // ── live tags on the pipe runs: each route's own longest free segment, never on another tag or a box ──
  const boxes = [L.top, L.bot].filter(Boolean).map(n => [n.x - 4, n.y - 24, n.x + n.w + 4, n.y + n.h + 74]);
  if (L.pys.length) boxes.push([1176, Math.min(...L.pys) - 46, 1270, Math.max(...L.pys) + 40]);
  if (L.blendBox) { const bb = L.blendBox; boxes.push([bb.x - 4, bb.y - 22, bb.x + bb.w + 4, bb.y + bb.h + 4]); }
  if (L.marine) L.berths.forEach(b => boxes.push([226, b.y - 36, 282, b.y + 14], [200, b.y + 16, 306, b.y + 62])); else boxes.push([40, RY - 44, 126, RY + 12], [126, RY - 44, 196, RY + 28], [196, RY - 58, 258, RY + 14], [4, RY - 114, 162, RY - 66]);
  boxes.push(L.marine ? [200, UY - 100, 330, UY - 26] : [16, RY + 80, 220, RY + 154]);
  const hit = bx => boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]);
  o.active.forEach(tr => { const pp = (route(L, tr)[0] || []); if (pp.length < 2) return;
    const inBund = (x, y) => (plan ? L.planBunds : L.bunds).some(b => x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 40 && y < b.y + b.h + 30);
    const segs = []; for (let i = 0; i < pp.length - 1; i++) { const [ax, ay] = pp[i], [bx2, by2] = pp[i + 1], len = Math.hypot(bx2 - ax, by2 - ay); if (len < 40 || inBund((ax + bx2) / 2, (ay + by2) / 2)) continue; const shared = ay === by2 && (ay === RY || ay === DY); segs.push({ x: (ax + bx2) / 2, y: (ay + by2) / 2, len, shared }); }
    segs.sort((a2, b2) => (a2.shared - b2.shared) || (b2.len - a2.len));
    const flow = tr.state === 'In progress' && (tr.flow ?? tr.lastFlow) ? `${D.fmt(tr.flow ?? tr.lastFlow)} kL/h` : tr.state;
    const txt = `${tr.id.replace(/^(TRF|BLD)-[A-Z]+-/, '')} · ${flow}`, tw = textW(txt, 10.5, 500) + 24, th = 18;
    for (const g of segs) { const bx3 = [g.x - tw / 2, g.y - th / 2, g.x + tw / 2, g.y + th / 2]; if (hit(bx3)) continue; boxes.push(bx3);
      const sel = o.selIds.includes(tr.id), col = D.prod(tr.code).color, can = o.on3d && (tr.node === 'gantry' || tr.type === 'Road receipt' || tr.marine);
      top.push(h('g', { key: 'tag-' + tr.id, style: { cursor: can ? 'pointer' : 'default', ...FADE_IN }, onClick: can ? ev => { ev.stopPropagation(); o.on3d(tr.id); } : undefined },
        h('rect', { x: bx3[0], y: bx3[1], width: tw, height: th, rx: th / 2, fill: C.eq, stroke: sel ? C.sel : tr.state === 'Paused' ? C.pause : col, strokeWidth: sel ? 1.6 : 1.1 }),
        h('circle', { cx: bx3[0] + 10, cy: g.y, r: 3.4, fill: col }),
        h('text', { x: bx3[0] + 17, y: g.y + 3.7, fontFamily: SANS, fontSize: 10.5, fontWeight: 500, fill: tr.state === 'Paused' ? C.pause : C.txt }, txt),
        h('title', null, `${tr.id} · ${tr.type} · ${flow}${can ? ' · open 3D view' : ''}`)));
      break; } });

  K.push(...late);
  tanksArr.forEach((a, i) => K.push(h('g', { key: 'in-' + a.k.term + a.k.id, className: 'sc-in', style: { animationDelay: `${60 + i * 45}ms` } }, (plan ? planTank : tank)(h, D, a, o, C, live.get(a.k.id)))));
  K.push(...top);
  const vh = o.view.w * H / W;
  return h('svg', { ref: o.svgRef, viewBox: `${o.view.x} ${o.view.y} ${o.view.w} ${vh}`, width: '100%', style: o.present ? { display: 'block', width: '100%', height: '100%', background: C.bg, fontVariantNumeric: 'tabular-nums' } : { display: 'block', aspectRatio: `${W} / ${H}`, background: C.bg, fontVariantNumeric: 'tabular-nums' }, role: 'group', 'aria-label': `Illustrative operational schematic of ${t.name}` }, ...K);
}
