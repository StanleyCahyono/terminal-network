// Tank drawings: the process view's cylinder in elevation and the site plan's top-down tank.
import { SANS, T_FAST, T_SLOW, tx, FADE_IN, clip, pick, pickFit, textW, SHORT } from './sch-base.js?v=42';

// ── tank: an upright cylinder in elevation with its roof type, radar gauge, level, alarm marks and live tag ──
export function tank(h, D, a, o, C, liveCol) {
  const k = a.k, st = D.stock(k), p = D.prod(k.code);
  const { cx, tw, th, x0, x1, top, base } = a, ry = Math.min(6, tw * 0.11);
  const sel = o.selTank === k.id, rel = o.related.has(k.id), hov = o.hover === k.id;
  const faded = (o.focus.size > 0 && !o.focus.has(k.id)) || (!o.has(k.code) && k.kind !== 'component');
  const E = [], oos = k.status === 'Out of service', roof = k.roof || '';
  const efr = roof.includes('External'), ifr = roof.includes('Internal'), dome = roof.includes('Dome');
  const fill = Math.min(1, st.fill), ly = base - th * fill, hhF = Math.min(0.985, k.hla / k.nominal + 0.035), ullage = Math.max(0, k.nominal * hhF - k.vol), landed = (efr || ifr) && fill < 0.07 && !oos;
  const on = sel || hov || rel;
  const fT = a.frameT ?? top - 40;
  E.push(h('rect', { key: 'frame', x: a.s0 + 2, y: fT, rx: 12, width: a.slot - 4, height: a.frameB - fT, strokeWidth: sel ? 1.6 : 1, strokeDasharray: sel ? undefined : '4 3', style: { fill: sel ? C.selSoft : C.selSoft0, stroke: sel || rel ? C.sel : C.mute, opacity: on ? (sel ? 1 : 0.8) : 0, transition: tx(['opacity'], ['fill'], ['stroke']) } }));
  // ground shadow, shell body with a curved base, shading across the cylinder
  E.push(h('ellipse', { key: 'shadow', cx, cy: base + 2, rx: tw / 2 + 5, ry: ry + 2, fill: '#000', opacity: 0.18 }));
  const body = `M${x0} ${top}L${x0} ${base}A${tw / 2} ${ry} 0 0 0 ${x1} ${base}L${x1} ${top}Z`;
  E.push(h('path', { key: 'shell', d: body, fill: 'url(#scShell)' }));
  const liq = { transition: tx(['y', T_SLOW], ['height', T_SLOW], ['cy', T_SLOW], ['d', T_SLOW]) };
  if (!oos && fill > 0) {
    E.push(h('path', { key: 'liq', d: `M${x0 + 0.6} ${ly}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${ly}Z`, fill: p.color, fillOpacity: C.liquidA, style: liq }));
    E.push(h('path', { key: 'liqs', d: `M${x0 + 0.6} ${ly}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${ly}Z`, fill: 'url(#scLiq)', style: liq }));
    if (k.q !== 'Released') E.push(h('path', { key: 'hold', d: `M${x0} ${ly}L${x0} ${base}A${tw / 2} ${ry} 0 0 0 ${x1} ${base}L${x1} ${ly}Z`, fill: 'url(#tnHold)', style: liq }));
    if (k.water) { const wh = Math.max(1.5, th * Math.min(0.04, k.water / 1000)); E.push(h('path', { key: 'water', d: `M${x0 + 0.6} ${base - wh}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${base - wh}Z`, fill: C.waterLvl })); }
    // liquid surface: a lit ellipse, or the floating deck that rides on it
    if (efr || ifr) E.push(h('ellipse', { key: 'deck', cx, cy: ly, rx: tw / 2 - 1.5, ry: ry * 0.9, fill: C.deck, stroke: C.shellBd, strokeWidth: 0.9, style: liq }));
    else E.push(h('ellipse', { key: 'surf', cx, cy: ly, rx: tw / 2 - 0.8, ry: ry * 0.85, fill: p.color, stroke: '#fff', strokeOpacity: 0.35, strokeWidth: 0.8, style: liq }));
  } else if (efr || ifr) E.push(h('ellipse', { key: 'deck', cx, cy: base - 3, rx: tw / 2 - 1.5, ry: ry * 0.9, fill: C.deck, stroke: C.shellBd, strokeWidth: 0.9 }));
  E.push(h('path', { key: 'outline', d: body, fill: 'none', strokeDasharray: oos ? '4 3' : undefined, style: { stroke: sel ? C.sel : C.shellBd, strokeWidth: sel ? 2 : 1.2, transition: tx(['stroke'], ['stroke-width']) } }));
  // roof by type; a floating roof shows its rim, wind girder and rolling ladder down to the deck
  if (efr) {
    E.push(h('ellipse', { key: 'rim', cx, cy: top, rx: tw / 2, ry, fill: 'none', stroke: C.shellBd, strokeWidth: 1.2 }));
    E.push(h('line', { key: 'girder', x1: x0 - 2, x2: x1 + 2, y1: top + 6, y2: top + 6, stroke: C.shellBd, strokeWidth: 1 }));
    if (!oos) E.push(h('line', { key: 'ladder', x1: x1 - 4, y1: top + 1, x2: cx + tw * 0.12, y2: (fill > 0 ? ly : base - 3) - 1, stroke: C.shellBd, strokeWidth: 1, strokeDasharray: '2 1.5', style: liq }));
  } else {
    const rh = dome ? tw * 0.2 : Math.max(5, tw * 0.1);
    E.push(h('path', { key: 'roof', d: dome ? `M${x0} ${top}Q${cx} ${top - rh * 2} ${x1} ${top}A${tw / 2} ${ry} 0 0 1 ${x0} ${top}Z` : `M${x0} ${top}L${cx} ${top - rh}L${x1} ${top}A${tw / 2} ${ry} 0 0 1 ${x0} ${top}Z`, fill: 'url(#scShell)', stroke: C.shellBd, strokeWidth: 1.2, strokeLinejoin: 'round' }));
  }
  // radar level gauge on the roof (on the gauge pole for a floating roof)
  const gx = cx + tw * 0.24, gy = efr ? top - 4 : top - (dome ? tw * 0.13 : Math.max(5, tw * 0.1) * 0.5) - 1;
  E.push(h('path', { key: 'radar', d: `M${gx} ${gy}v-6m-3.5 0h7`, stroke: C.shellBd, strokeWidth: 1.2, strokeLinecap: 'round' }));
  // independent alarm marks on the right of the shell: high level (HLA) and the separate high-high switch (LSHH)
  const hy = base - th * (k.hla / k.nominal), hhy = base - th * hhF;
  E.push(h('path', { key: 'hla', d: `M${x1 + 2} ${hy}l6 -3.5v7z`, fill: C.mute }));
  E.push(h('line', { key: 'lshh', x1: x1 + 2, x2: x1 + 9, y1: hhy, y2: hhy, stroke: fill >= k.hla / k.nominal ? C.crit : C.faint, strokeWidth: 1.3 }));
  const landT = landed && pickFit(['Roof landed', 'Landed'], tw - 2, [9.5]);
  if (landT) E.push(h('text', { key: 'landed', x: cx, y: base - 10, textAnchor: 'middle', fontFamily: SANS, fontSize: 9.5, fill: C.warn }, landT.s));
  // side-entry mixer while blending
  if (k.status === 'Blending') E.push(h('g', { key: 'mixer' }, h('line', { x1: x0 - 7, x2: x0, y1: base - 12, y2: base - 12, stroke: C.shellBd, strokeWidth: 1.4 }), h('g', { className: 'sc-imp' }, h('path', { d: `M${x0 - 10} ${base - 16}v8M${x0 - 14} ${base - 12}h8`, stroke: liveCol || C.mute, strokeWidth: 1.4, strokeLinecap: 'round' }))));
  // id + alarm + hold
  const idDy = a.idDy === 16 ? (efr ? 14 : 16) : (efr ? 15 : 22);
  E.push(h('text', { key: 'id', x: cx, y: top - idDy, textAnchor: 'middle', fontFamily: SANS, fontSize: 12, fontWeight: 600, style: { fill: sel ? C.sel : C.txt, transition: tx(['fill']) } }, k.id));
  const sev = null; // alarms are not shown in this product
  if (sev) { const ax = cx + 27, ay = top - (efr ? 30 : 36); E.push(sev === 'critical' ? h('rect', { key: 'alarm', className: 'sc-blink', x: ax - 5, y: ay - 1, width: 10, height: 10, transform: `rotate(45 ${ax} ${ay + 4})`, fill: C.crit }) : h('path', { key: 'alarm', d: `M${ax} ${ay - 1}l6.5 11h-13z`, fill: C.warn })); }
  if (k.q === 'On hold' && !a.compact) { const ax = cx - 36, ay = top - (efr ? 26 : 32); E.push(h('rect', { key: 'hold-i', x: ax, y: ay, width: 11, height: 11, rx: 2, fill: 'none', stroke: C.txt, strokeWidth: 1.2 }), h('path', { key: 'hold-b', d: `M${ax + 3.8} ${ay + 3}v5M${ax + 7.2} ${ay + 3}v5`, stroke: C.txt, strokeWidth: 1.4 })); }
  // tag: product, headline value, second line, status, each fitted into the slot
  const tx0 = a.s0 + 8, tw2 = a.tagW, ty = a.tagY, dy = a.tagDy, wide = a.wide;
  const temp = k.tempSrc === 'unavailable' ? 'Temp n/a' : D.fmt(k.temp, 1) + ' °C';
  const big = o.mode === 'available' ? D.fmt(st.avail) : o.mode === 'temp' ? temp : o.mode === 'status' ? (k.q === 'Released' ? 'Released' : k.q === 'On hold' ? 'On hold' : 'Awaiting') : Math.round(st.fill * 100) + '%';
  const bigAlt = o.mode === 'temp' && k.tempSrc !== 'unavailable' ? [D.fmt(k.temp, 1) + '°C'] : (SHORT[big] || []);
  const l2 = o.mode === 'temp' ? `${D.fmt(st.level)} mm` : o.mode === 'status' ? (k.activity ? k.activity.ref.replace(/^(TRF|BLD)-[A-Z]+-/, '') : '—') : `${D.fmt(k.vol)} kL`;
  const l3 = k.status, l3c = sev === 'critical' ? C.crit : /Receiving|Dispatching|Blending/.test(l3) ? C.txt : C.mute;
  if (a.compact) tagCompact(h, D, a, o, C, E, { k, p, big, bigAlt, l2, l3, l3c });
  else {
    const f1 = pick([p.short], tw2 - 14, wide ? [12.5, 12] : [12, 11.5], 500);
    const f2 = pick([big, ...bigAlt], tw2, wide ? [22, 20, 18, 16] : [20, 18, 16, 15], 300);
    const f3 = pick([l2], tw2, wide ? [12.5, 12, 11.5] : [12, 11.5, 11]);
    const f4 = pick([l3, ...(SHORT[l3] || [])], tw2, wide ? [12, 11.5, 11] : [11.5, 11]);
    E.push(h('rect', { key: 'sw', x: tx0, y: ty - 9, width: 9, height: 9, rx: 4.5, fill: p.kind === 'component' ? 'none' : p.color, stroke: p.kind === 'component' ? p.color : 'none', strokeWidth: 1.6 }));
    if (o.deep) { const gsv = k.vol * D.vcf(k.code, k.temp || 30), ull = Math.max(0, k.nominal * Math.min(0.985, k.hla / k.nominal + 0.035) - k.vol);
      E.push(h('text', { key: 'l2', x: tx0, y: ty + dy[3] + 10, fontFamily: SANS, fontSize: 6.8, fill: C.mute, style: FADE_IN }, clip(`GSV ${D.fmt(gsv)} kL · ${D.fmt(k.temp, 1)} °C · ${D.fmt(k.dens15, 1)} kg/m³ · room to HH ${D.fmt(ull)} kL`, tw2 + 10, 6.8))); }
    E.push(h('g', { key: 'tag-' + o.mode, style: FADE_IN },
      h('text', { key: 'p', x: tx0 + 14, y: ty, fontFamily: SANS, fontSize: f1.fs, fontWeight: 500, fill: C.mute }, f1.s),
      h('text', { key: 'v', x: tx0 - 1, y: ty + dy[1], fontFamily: SANS, fontSize: f2.fs, fontWeight: 300, fill: C.txt, letterSpacing: '-0.03em' }, f2.s),
      h('text', { key: 'l2', x: tx0, y: ty + dy[2], fontFamily: SANS, fontSize: f3.fs, fill: C.txt2 }, f3.s),
      h('text', { key: 'l3', x: tx0, y: ty + dy[3], fontFamily: SANS, fontSize: f4.fs, fill: l3c }, f4.s)));
  }
  return h('g', { key: 'tank-' + k.term + '-' + k.id, style: { cursor: 'pointer', opacity: faded ? 0.35 : 1, transition: tx(['opacity'], ['transform', T_FAST]) }, onClick: ev => { ev.stopPropagation(); o.onTank(k.id); }, onMouseEnter: () => o.onHover(k.id), onMouseLeave: () => o.onHover(null), onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onTank(k.id); } }, role: 'button', tabIndex: 0, 'aria-pressed': sel, 'aria-label': `${k.id} ${p.label}, ${Math.round(st.fill * 100)}% full, ${D.fmt(k.vol)} kL, ${k.status}, ${k.q}` }, ...E, h('title', { key: 'title' }, `${k.id} · ${p.label} · ${D.fmt(k.vol)} kL (${Math.round(st.fill * 100)}%) · ${k.status} · ${k.q}\n${roof}${landed ? ' · roof landed on its legs' : ''}\nUllage to the high-high switch (LSHH): ${D.fmt(ullage)} kL${k.water ? ` · water bottom ${k.water} mm` : ''}`));
}

// compact tag for narrow slots: centred under the tank, id above it; the % and product always show, and volume and
// status only where they fit whole (never cut with an ellipsis). The far-and-near ranked farm has room for three lines.
function tagCompact(h, D, a, o, C, E, { k, p, big, bigAlt, l2, l3, l3c }) {
  const { cx, tagY: ty, tagDy: dy, labW: lw } = a, kids = [];
  const f2 = pickFit([big, ...bigAlt], lw, a.ranked ? [16, 15, 14, 13, 12] : [18, 17, 16, 15, 14, 13, 12], 300) || pick([big, ...bigAlt], lw, [12], 300);
  kids.push(h('text', { key: 'v', x: cx, y: ty, textAnchor: 'middle', fontFamily: SANS, fontSize: f2.fs, fontWeight: 300, fill: C.txt, letterSpacing: '-0.03em' }, f2.s));
  if (k.q === 'On hold') { const ax = Math.max(a.s0 + 1, cx - textW(f2.s, f2.fs, 300) / 2 - 15), ay = ty - 10;
    kids.push(h('rect', { key: 'hold-i', x: ax, y: ay, width: 11, height: 11, rx: 2, fill: 'none', stroke: C.txt, strokeWidth: 1.2 }), h('path', { key: 'hold-b', d: `M${ax + 3.8} ${ay + 3}v5M${ax + 7.2} ${ay + 3}v5`, stroke: C.txt, strokeWidth: 1.4 })); }
  const sizes = [12, 11.5, 11], comp = p.kind === 'component';
  let f1 = pickFit([p.short], lw - 13, sizes, 500), sw = !!f1; if (!f1) f1 = pickFit([p.short], lw, sizes, 500);
  if (f1) { const w1 = textW(f1.s, f1.fs, 500) + (sw ? 13 : 0), x1 = cx - w1 / 2;
    if (sw) kids.push(h('rect', { key: 'sw', x: x1, y: ty + dy[1] - 8.5, width: 9, height: 9, rx: 4.5, fill: comp ? 'none' : p.color, stroke: comp ? p.color : 'none', strokeWidth: 1.6 }));
    kids.push(h('text', { key: 'p', x: x1 + (sw ? 13 : 0), y: ty + dy[1], fontFamily: SANS, fontSize: f1.fs, fontWeight: 500, fill: C.mute }, f1.s)); }
  const f3 = pickFit([l2], lw, [11.5, 11]);
  if (f3) kids.push(h('text', { key: 'l2', x: cx, y: ty + dy[2], textAnchor: 'middle', fontFamily: SANS, fontSize: f3.fs, fill: C.txt2 }, f3.s));
  const f4 = dy.length > 3 ? pickFit([l3, ...(SHORT[l3] || [])], lw, [11.5, 11]) : null;
  if (f4) kids.push(h('text', { key: 'l3', x: cx, y: ty + dy[3], textAnchor: 'middle', fontFamily: SANS, fontSize: f4.fs, fill: l3c }, f4.s));
  if (o.deep) { const gsv = k.vol * D.vcf(k.code, k.temp || 30), ull = Math.max(0, k.nominal * Math.min(0.985, k.hla / k.nominal + 0.035) - k.vol);
    const fd = pickFit([`GSV ${D.fmt(gsv)} kL · ${D.fmt(k.temp, 1)} °C · room ${D.fmt(ull)}`, `GSV ${D.fmt(gsv)} kL · ${D.fmt(k.temp, 1)} °C`, `GSV ${D.fmt(gsv)} kL`, `${D.fmt(k.temp, 1)} °C`], lw + 6, [6.8]);
    if (fd) E.push(h('text', { key: 'l2', x: cx, y: ty + dy[dy.length - 1] + 9, textAnchor: 'middle', fontFamily: SANS, fontSize: 6.8, fill: C.mute, style: FADE_IN }, fd.s)); }
  E.push(h('g', { key: 'tag-' + o.mode, style: FADE_IN }, ...kids));
}

// ── site-plan tank: seen from above, to its real diameter. Roof by type (floating deck and pontoon with the rolling ladder,
// cone roof spokes and centre vent, dome highlight), fill as a ring in the product colour, the live % at the centre ──
export function planTank(h, D, a, o, C, liveCol) {
  const k = a.k, st = D.stock(k), p = D.prod(k.code), { cx, cy, r } = a;
  const sel = o.selTank === k.id, rel = o.related.has(k.id), hov = o.hover === k.id;
  const faded = (o.focus.size > 0 && !o.focus.has(k.id)) || (!o.has(k.code) && k.kind !== 'component');
  const roof = k.roof || '', efr = roof.includes('External'), ifr = roof.includes('Internal'), dome = roof.includes('Dome'), oos = k.status === 'Out of service';
  const fill = Math.max(0, Math.min(1, st.fill)), E = [], R2 = r + 4, circ = 2 * Math.PI * R2;
  E.push(h('circle', { key: 'halo', cx, cy, r: r + 11, style: { fill: sel ? C.selSoft : C.selSoft0, stroke: sel || rel ? C.sel : C.mute, strokeWidth: sel ? 1.6 : 1, strokeDasharray: sel ? undefined : '4 3', opacity: sel || hov || rel ? 1 : 0, transition: tx(['opacity'], ['fill']) } }));
  E.push(h('circle', { key: 'shadow', cx: cx + 2.5, cy: cy + 3.5, r, fill: '#000', opacity: 0.28 }));
  E.push(h('circle', { key: 'shell', cx, cy, r, fill: 'url(#scRoof)', stroke: sel ? C.sel : C.shellBd, strokeWidth: sel ? 2 : 1.1, strokeDasharray: oos ? '4 3' : undefined }));
  E.push(h('circle', { key: 'tint', cx, cy, r: r - 1, fill: p.color, opacity: oos ? 0 : 0.16 }));
  if (efr || ifr) {
    E.push(h('circle', { key: 'deck', cx, cy, r: r * 0.84, fill: 'none', stroke: C.shellBd, strokeWidth: 0.9, opacity: efr ? 1 : 0.6 }));
    if (efr) { E.push(h('circle', { key: 'pont', cx, cy, r: r * 0.7, fill: 'none', stroke: C.shellBd, strokeWidth: 0.6, strokeDasharray: '2 2' })); E.push(h('line', { key: 'ladder', x1: cx + r * 0.84, y1: cy, x2: cx + r * 0.2, y2: cy - r * 0.18, stroke: C.shellBd, strokeWidth: 1.1 })); }
  }
  if (!efr) { const n = 12; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; E.push(h('line', { key: 'sp' + i, x1: cx + Math.cos(an) * r * 0.2, y1: cy + Math.sin(an) * r * 0.2, x2: cx + Math.cos(an) * (r - 1.5), y2: cy + Math.sin(an) * (r - 1.5), stroke: C.shellBd, strokeWidth: 0.5, opacity: dome ? 0.25 : 0.45 })); } E.push(h('circle', { key: 'vent', cx, cy, r: Math.max(1.8, r * 0.08), fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 })); }
  E.push(h('path', { key: 'spec', d: `M${cx - r * 0.72} ${cy - r * 0.42}A${r * 0.84} ${r * 0.84} 0 0 1 ${cx + r * 0.12} ${cy - r * 0.83}`, fill: 'none', stroke: '#ffffff', strokeOpacity: 0.22, strokeWidth: 1.6, strokeLinecap: 'round' }));
  if (liveCol && !o.lite) E.push(h('circle', { key: 'glow', cx, cy, r: R2, fill: 'none', stroke: liveCol, strokeWidth: 9, opacity: 0.22, filter: 'url(#scBloom)' }));
  // fill ring: track, then the live arc from twelve o'clock; hatched (dashed) while held for quality
  E.push(h('circle', { key: 'track', cx, cy, r: R2, fill: 'none', stroke: C.ringTrack, strokeWidth: 3 }));
  if (!oos && fill > 0) { const f = Math.min(0.9999, fill), an = -Math.PI / 2 + f * Math.PI * 2, x2 = cx + Math.cos(an) * R2, y2 = cy + Math.sin(an) * R2;
    E.push(h('path', { key: 'ring', d: `M${cx} ${cy - R2}A${R2} ${R2} 0 ${f > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`, fill: 'none', stroke: p.color, strokeWidth: 3, strokeDasharray: k.q !== 'Released' ? '3 2' : undefined, style: { transition: tx(['d', T_SLOW]) } })); }
  // high-level and high-high marks on the ring
  [[k.hla / k.nominal, C.mute], [Math.min(0.985, k.hla / k.nominal + 0.035), fill >= k.hla / k.nominal ? C.crit : C.faint]].forEach(([f, col], i) => { const an = -Math.PI / 2 + f * Math.PI * 2; E.push(h('line', { key: 'm' + i, x1: cx + Math.cos(an) * (R2 - 3), y1: cy + Math.sin(an) * (R2 - 3), x2: cx + Math.cos(an) * (R2 + 4), y2: cy + Math.sin(an) * (R2 + 4), stroke: col, strokeWidth: 1.5 })); });
  if (k.status === 'Blending') E.push(h('g', { key: 'mixer', className: 'sc-imp' }, h('path', { d: `M${cx - r * 0.5} ${cy}h${r}M${cx} ${cy - r * 0.5}v${r}`, stroke: liveCol || C.mute, strokeWidth: 1.4, strokeLinecap: 'round', opacity: 0.8 })));
  // labels: id above, value at the centre (or beside a small tank), product below
  const temp = k.tempSrc === 'unavailable' ? 'n/a' : D.fmt(k.temp, 1) + '°';
  const big = o.mode === 'available' ? D.fmt(st.avail) : o.mode === 'temp' ? temp : o.mode === 'status' ? (k.q === 'Released' ? 'Rel.' : k.q === 'On hold' ? 'Hold' : 'Await.') : Math.round(st.fill * 100) + '%';
  const fs = Math.max(7.5, Math.min(18, r * .78, r * 1.68 / (Math.max(3, big.length) * .54))), inside = r >= 11 && big.length * fs * .53 <= r * 2.15;
  const tag = o.tags?.[k.id];
  if (tag && (tag.x !== cx || Math.abs(tag.y - cy) > r + 17)) {
    const dx = tag.x - cx, dy = tag.y - cy, scale = (r + 6) / Math.hypot(dx, dy);
    E.push(h('line', { key: 'leader', x1: cx + dx * scale, y1: cy + dy * scale, x2: tag.x, y2: tag.y, stroke: C.mute, strokeWidth: .9 }));
  }
  E.push(h('text', { key: 'id', x: tag?.x ?? cx, y: tag ? tag.y + 4 : cy - R2 - 7, textAnchor: 'middle', paintOrder: 'stroke', stroke: C.land, strokeWidth: 4, strokeLinejoin: 'round', fontFamily: SANS, fontSize: 11.5, fontWeight: 600, style: { fill: sel ? C.sel : C.txt, transition: tx(['fill']) } }, k.id));
  E.push(h('g', { key: 'tag-' + o.mode, style: FADE_IN },
    inside && h('text', { key: 'v', x: cx, y: cy + fs * 0.32, textAnchor: 'middle', fontFamily: SANS, fontSize: fs, fontWeight: 600, letterSpacing: '-0.03em', fill: C.txt, paintOrder: 'stroke', stroke: C.shell, strokeWidth: 3, strokeOpacity: 0.88 }, big),
    inside && r >= 26 ? h('text', { key: 'p', x: cx, y: cy + fs * 0.32 + 14, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fontWeight: 500, fill: C.mute }, p.short) : null));
  const sev = null; // alarms are not shown in this product
  if (sev) { const ax = cx + R2 * 0.75 + 6, ay = cy - R2 * 0.75 - 6; E.push(sev === 'critical' ? h('rect', { key: 'alarm', className: 'sc-blink', x: ax - 5, y: ay - 5, width: 10, height: 10, transform: `rotate(45 ${ax} ${ay})`, fill: C.crit }) : h('path', { key: 'alarm', d: `M${ax} ${ay - 6}l6.5 11h-13z`, fill: C.warn })); }
  if (k.q === 'On hold') E.push(h('g', { key: 'hold' }, h('rect', { x: cx - R2 * 0.75 - 12, y: cy - R2 * 0.75 - 11, width: 11, height: 11, rx: 2, fill: C.land, stroke: C.txt, strokeWidth: 1.2 }), h('path', { d: `M${cx - R2 * 0.75 - 8.2} ${cy - R2 * 0.75 - 8}v5M${cx - R2 * 0.75 - 4.8} ${cy - R2 * 0.75 - 8}v5`, stroke: C.txt, strokeWidth: 1.4 })));
  const ull = Math.max(0, k.nominal * Math.min(0.985, k.hla / k.nominal + 0.035) - k.vol);
  if (o.deep) E.push(h('text', { key: 'l2', x: cx, y: cy + R2 + 8.5, textAnchor: 'middle', fontFamily: SANS, fontSize: 6.2, fill: C.mute, style: FADE_IN }, `GSV ${D.fmt(k.vol * D.vcf(k.code, k.temp || 30))} kL · ${D.fmt(k.temp, 1)} °C · room ${D.fmt(ull)}`));
  return h('g', { key: 'ptank-' + k.term + '-' + k.id, style: { cursor: 'pointer', opacity: faded ? 0.35 : 1, transition: tx(['opacity']) }, onClick: ev => { ev.stopPropagation(); o.onTank(k.id); }, onMouseEnter: () => o.onHover(k.id), onMouseLeave: () => o.onHover(null), onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onTank(k.id); } }, role: 'button', tabIndex: 0, 'aria-pressed': sel, 'aria-label': `${k.id} ${p.label}, ${Math.round(st.fill * 100)}% full, ${D.fmt(k.vol)} kL, ${k.status}, ${k.q}` },
    ...E, h('title', { key: 'title' }, `${k.id} · ${p.label} · ${D.fmt(k.vol)} kL (${Math.round(st.fill * 100)}%) · ${k.status} · ${k.q}\n${roof} · Ø ${a.dm || k.diam} m × ${k.height} m${a.est ? ' · position approximate' : a.dm ? ' · position from OpenStreetMap' : ''}\nUllage to the high-high switch (LSHH): ${D.fmt(ull)} kL`));
}

