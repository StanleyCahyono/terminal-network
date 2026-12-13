import { settlementRows, recordSettlement } from './sim/settlements.js?v=42';
// Insights: the questions a terminal manager asks every morning, answered from the live simulation.
// Stock cover and a 72 h stock-out forecast (with what-if delays on inbound ships), ships and demurrage,
// losses and gains, truck turnaround. Built as React elements from data.js so it updates with every tick.

const cls = (...a) => a.filter(Boolean).join(' ');
const usd = v => '$' + Math.round(v).toLocaleString('en-US');
const pctTxt = (v, dp = 2) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(dp) + '%';
// status of one product at one terminal: critical if it runs out within a day, attention if it runs out within 72 h or holds under three days
// nothing sellable now counts as attention while a release is due within the day (receipt, blend or laboratory), critical otherwise
export function coverState(c) { if (!c) return 'none';
  if (c.heldNow) return c.heldH != null && c.heldH <= 24 ? 'warn' : 'crit';
  if ((c.stockoutH != null && c.stockoutH <= 24) || c.days < 1) return 'crit'; if (c.stockoutH != null || c.days < 3) return 'warn'; return c.days < 7 ? 'mid' : 'ok'; }
const cellNote = r => r.heldNow ? (r.heldH != null ? `held ${r.heldH} h` : 'none free') : r.stockoutH != null ? `out ${Math.round(r.stockoutH)} h` : 'days';
const daysTxt = d => d >= 30 ? '30+' : d >= 9.95 ? String(Math.round(d)) : d.toFixed(1);
const klTxt = (D, v) => Math.abs(v) < 1 ? '<1 kL' : `${D.sgn(v)} kL`;
const inH = h => h <= 0 ? 'now' : h < 1 ? 'within the hour' : `in ${Math.round(h)} h`;

// all numbers for the page in one pass; the page keeps the result per tick
export function insightsModel(D) {
  const terms = D.TERMINALS.filter(t => !t.superhub);
  const cover = terms.map(t => ({ t, rows: D.stockCover(t) }));
  const codes = D.PRODUCTS.map(p => p.code).filter(c => cover.some(x => x.rows.some(r => r.code === c)));
  const flat = cover.flatMap(x => x.rows.map(r => ({ ...r, t: x.t })));
  const outs = flat.filter(r => r.stockoutH != null).sort((a, b) => a.stockoutH - b.stockoutH), held = flat.filter(r => r.heldNow);
  const lowest = flat.filter(r => !r.heldNow).sort((a, b) => a.days - b.days)[0];
  const calls = D.demurrage(null, { includeCompleted: true }).filter(d => !D.term(d.term).superhub);
  const dem = calls.filter(d => !d.completed), closed = settlementRows(calls);
  const occ = terms.map(t => ({ t, o: D.berthOccupancy(t) })).filter(x => x.o);
  const lg = terms.map(t => ({ t, ...D.lossGain(t) }));
  const thr = lg.reduce((a, x) => a + x.throughput, 0) || 1, lgNet = lg.reduce((a, x) => a + x.kl, 0) * 100 / thr;
  const trucks = terms.map(t => ({ t, p: D.truckPerformance(t) })).filter(x => x.p);
  const tatNet = trucks.length ? trucks.reduce((a, x) => a + x.p.tat * x.p.today, 0) / Math.max(1, trucks.reduce((a, x) => a + x.p.today, 0)) : 0;
  return { terms, cover, codes, flat, outs, held, lowest, dem, closed, occ, lg, lgNet, trucks, tatNet };
}

function strip(h, D, M, o) {
  const out0 = M.outs[0], low = M.lowest, overs = M.dem.filter(d => d.over), proj = M.dem.reduce((a, d) => a + d.projected, 0), acc = M.dem.reduce((a, d) => a + d.accrued, 0);
  const lgOut = M.lg.filter(x => x.over);
  const w = M.trucks.reduce((a, x) => a + x.p.wait * x.p.today, 0) / Math.max(1, M.trucks.reduce((a, x) => a + x.p.today, 0));
  const items = [
    { k: 'Stock-outs in 72 h', v: M.outs.length, st: M.outs.some(r => r.stockoutH <= 24) ? 'crit' : M.outs.length ? 'warn' : 'ok', sub: (out0 ? `First: ${D.prod(out0.code).short} at ${out0.t.short || out0.t.name}, ${inH(out0.stockoutH)}` : 'No new stock-outs in 72 h') + (M.held.length ? ` · ${M.held.length} with no free stock` : ''), on: out0 ? () => o.pick(out0.t.id, out0.code) : null },
    { k: 'Lowest cover', v: low ? low.days.toFixed(1) : '—', u: 'days', st: coverState(low), sub: low ? `${D.prod(low.code).short} at ${low.t.short || low.t.name}, sellable stock only` : '', on: low ? () => o.pick(low.t.id, low.code) : null },
    { k: 'Demurrage forecast', v: usd(proj), st: overs.length ? 'crit' : proj > 0 ? 'warn' : 'ok', sub: overs.length ? `${usd(acc)} accrued · ${overs.length} ship${overs.length > 1 ? 's' : ''} past laytime` : proj > 0 ? 'No ship past laytime yet' : `${M.dem.length} ships within laytime` },
    { k: 'Losses and gains today', v: pctTxt(M.lgNet), st: Math.abs(M.lgNet) > D.LG_TOL ? 'crit' : lgOut.length ? 'warn' : 'ok', sub: lgOut.length ? `${lgOut.length} terminal${lgOut.length > 1 ? 's' : ''} outside ±${D.LG_TOL.toFixed(2)}%` : `All terminals within ±${D.LG_TOL.toFixed(2)}%` },
    { k: 'Truck turnaround', v: Math.round(M.tatNet), u: 'min', st: M.tatNet > 90 ? 'warn' : 'ok', sub: `Gate to gate · ${Math.round(w)} min of it waiting` },
  ];
  return h('section', { className: 'in-strip', 'aria-label': 'Headline figures' }, ...items.map((x, i) => h(x.on ? 'button' : 'div', { key: i, type: x.on ? 'button' : undefined, className: 'in-kpi', 'data-st': x.st, onClick: x.on || undefined },
    h('span', { className: 'in-kk' }, h('i', { className: 'in-dot', 'aria-hidden': true }), x.k),
    h('span', { className: 'in-kv' }, h('b', null, x.v), x.u ? h('small', null, ' ' + x.u) : null),
    h('span', { className: 'in-ks' }, x.sub))));
}

// terminals × products: days of sellable cover, coloured by state (number and legend carry the meaning, not colour alone)
function heatmap(h, D, M, o) {
  const cols = M.codes, sel = o.sel;
  return h('div', { className: 'in-hm-wrap' },
    h('div', { className: 'in-hm', role: 'grid', 'aria-label': 'Days of cover by terminal and product', style: { gridTemplateColumns: `minmax(180px,1.4fr) repeat(${cols.length}, minmax(54px,1fr))` } },
      h('span', { className: 'in-hm-h in-hm-c0', role: 'columnheader' }, 'Terminal'),
      ...cols.map(c => h('span', { key: 'h' + c, className: 'in-hm-h', role: 'columnheader', title: D.prod(c).label }, h('i', { style: { background: D.prod(c).color } }), D.prod(c).short)),
      ...M.cover.flatMap(({ t, rows }) => [
        h('button', { key: 'r' + t.id, type: 'button', className: cls('in-hm-t', o.focus === t.id && 'on'), onClick: () => o.onTerm(t.id), title: `Open ${t.name}` }, h('b', null, t.short || t.name), h('small', null, t.tz)),
        ...cols.map(c => { const r = rows.find(x => x.code === c); if (!r) return h('span', { key: t.id + c, className: 'in-hm-x', 'aria-hidden': true }, '—');
          const st = coverState(r), on = sel && sel.t === t.id && sel.code === c;
          return h('button', { key: t.id + c, type: 'button', className: cls('in-cell', on && 'sel'), 'data-st': st, 'aria-pressed': on ? 'true' : 'false', onClick: () => o.pick(t.id, c),
            title: `${D.prod(c).label} at ${t.name}: ${D.fmt(r.sellable)} kL sellable, demand about ${D.fmt(r.demand)} kL a day, ${r.days.toFixed(1)} days of cover${r.heldNow ? (r.heldH != null ? `, nothing sellable until a release in ${r.heldH} h` : ', no free stock in 72 h') : ''}${r.stockoutH != null ? `, runs out ${inH(r.stockoutH)}` : ''}` },
            h('b', null, daysTxt(r.days)), h('small', null, cellNote(r))); }),
      ])),
    h('div', { className: 'in-hm-list', role: 'list', 'aria-label': 'Days of cover by terminal' }, ...M.cover.map(({ t, rows }) => h('div', { key: t.id, className: 'in-hl', role: 'listitem' },
      h('button', { type: 'button', className: cls('in-hm-t', o.focus === t.id && 'on'), onClick: () => o.onTerm(t.id) }, h('b', null, t.short || t.name), h('small', null, t.tz)),
      h('div', { className: 'in-hl-cells' }, ...rows.map(r => { const st = coverState(r), on = sel && sel.t === t.id && sel.code === r.code;
        return h('button', { key: r.code, type: 'button', className: cls('in-cell', on && 'sel'), 'data-st': st, 'aria-pressed': on ? 'true' : 'false', onClick: () => o.pick(t.id, r.code), 'aria-label': `${D.prod(r.code).label}: ${daysTxt(r.days)} days, ${cellNote(r)}` },
          h('span', { className: 'in-cp' }, h('i', { style: { background: D.prod(r.code).color } }), D.prod(r.code).short), h('b', null, daysTxt(r.days)), h('small', null, cellNote(r))); }))))),
    h('div', { className: 'in-legend' }, ...[['crit', 'Runs out within 24 h, under 1 day, or all on hold'], ['warn', 'Runs out within 72 h, under 3 days, or held until a release'], ['mid', '3 to 7 days'], ['ok', '7 days or more']].map(([st, l]) => h('span', { key: st }, h('i', { className: 'in-sw', 'data-st': st }), l))));
}

// 72 h projection of sellable stock for the picked product, with inbound releases and the one-day safety line
function projection(h, D, M, o) {
  const t = D.term(o.sel.t), P = D.prod(o.sel.code), p = D.projection(t, o.sel.code, { delays: o.delays });
  const W = Math.max(280, o.projW || 560), H = 230, L = 58, R = 14, T = 26, B = 30, iw = W - L - R, ih = H - T - B;
  // stock cannot go below zero: the projection is drawn clamped, and hours with demand that cannot be met are shaded
  const pv = p.pts.map(x => ({ h: x.h, v: Math.max(0, x.v), short: x.v <= 0 }));
  const vmax = Math.max(p.safety * 1.6, ...pv.map(x => x.v), 1) * 1.08, vmin = 0;
  const X = hh => L + hh / 72 * iw, Y = v => T + (1 - (v - vmin) / (vmax - vmin)) * ih;
  const line = pv.map((x, i) => (i ? 'L' : 'M') + X(x.h).toFixed(1) + ' ' + Y(x.v).toFixed(1)).join('');
  const area = line + `L${X(72)} ${Y(0)}L${X(0)} ${Y(0)}Z`;
  const bands = []; pv.forEach((x, i) => { if (!x.short) return; const last = bands[bands.length - 1]; if (last && last.b === i - 1) last.b = i; else bands.push({ a: i, b: i }); });
  const step = vmax > 40000 ? 10000 : vmax > 16000 ? 5000 : vmax > 6000 ? 2000 : vmax > 2400 ? 1000 : 500;
  const ticks = []; for (let v = 0; v <= vmax; v += step) ticks.push(v);
  const tz = t.tz, hover = o.hover != null && o.hover >= 0 && o.hover <= 72 ? Math.round(o.hover) : null;
  const evs = p.events.filter(e => !e.draw && e.rel != null && e.rel <= 72);
  const kids = [
    ...bands.map((b, i) => h('rect', { key: 'sb' + i, x: X(Math.max(0, b.a - 0.5)), width: Math.max(2, X(Math.min(72, b.b + 0.5)) - X(Math.max(0, b.a - 0.5))), y: T, height: ih, className: 'in-short' })),
    ...ticks.map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), className: v === 0 ? 'in-ax0' : 'in-grid' }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'in-tk' }, D.fmt(v)))),
    h('text', { key: 'unit', x: L - 8, y: T - 12, textAnchor: 'end', className: 'in-tk' }, 'kL'),
    ...(W < 560 ? [0, 24, 48, 72] : [0, 12, 24, 36, 48, 60, 72]).map(hh => h('text', { key: 'x' + hh, x: X(hh), y: H - 9, textAnchor: hh === 0 ? 'start' : hh === 72 ? 'end' : 'middle', className: 'in-tk' }, hh === 0 ? 'Now' : hh % 24 || W < 560 ? `+${hh} h` : D.tm(D.NOW + hh * 60, tz, { tz: false }))),
    h('line', { key: 'safe', x1: L, x2: W - R, y1: Y(p.safety), y2: Y(p.safety), className: 'in-safe' }),
    h('text', { key: 'safeT', x: W - R, y: Y(p.safety) - 6, textAnchor: 'end', className: 'in-tk in-tk-s' }, '1 day of demand'),
    h('path', { key: 'area', d: area, fill: P.color, opacity: 0.14 }),
    h('path', { key: 'line', d: line, fill: 'none', stroke: P.color, strokeWidth: 2, strokeLinejoin: 'round' }),
    ...evs.map((e, i) => { const x = X(e.rel), up = i % 2; return h('g', { key: 'e' + i, className: 'in-ev' },
      h('line', { x1: x, x2: x, y1: T - 4 + up * 13, y2: T + ih, className: 'in-evl' }),
      h('text', { x: Math.min(x + 4, W - R - 4), y: T + 5 + up * 13 - 8, textAnchor: x > W - 150 ? 'end' : 'start', className: 'in-tk in-evt' }, `+${D.fmt(e.kl)} kL · ${e.label}`)); }),
  ];
  if (p.stockoutH != null) { const x = X(p.stockoutH); kids.push(h('g', { key: 'out' }, h('line', { x1: x, x2: x, y1: T, y2: T + ih, className: 'in-outl' }), h('circle', { cx: x, cy: Y(0), r: 5, className: 'in-outc' }), h('text', { x: x + (x > W - 140 ? -8 : 8), y: Y(0) - 8, textAnchor: x > W - 140 ? 'end' : 'start', className: 'in-tk in-outt' }, 'Stock-out, demand not met'))); }
  let tip = null;
  if (hover != null) { const pt = pv[hover], x = X(hover), right = x > W * 0.62; kids.push(h('line', { key: 'cx', x1: x, x2: x, y1: T, y2: T + ih, className: 'in-cross' }), h('circle', { key: 'cd', cx: x, cy: Y(pt.v), r: 4.5, fill: P.color, className: 'in-cdot' }));
    tip = h('div', { className: 'in-tip', style: { left: x + (right ? -12 : 12) + 'px', top: T + 'px', transform: right ? 'translateX(-100%)' : 'none' } }, h('b', null, D.tm(D.NOW + hover * 60, tz, { date: true })), h('span', null, pt.short ? 'Out of stock, demand not met' : `${D.fmt(pt.v)} kL sellable`), pt.short || !p.demand ? null : h('span', null, `${(pt.v / p.demand).toFixed(1)} days of cover`)); }
  const move = e => { const r = e.currentTarget.getBoundingClientRect(), hh = ((e.clientX - r.left) / r.width * W - L) / iw * 72; o.setHover(hh < -2 || hh > 74 ? null : Math.max(0, Math.min(72, hh))); };
  const verdict = p.stockoutH != null ? { st: p.stockoutH <= 24 ? 'crit' : 'warn', txt: `Runs out ${inH(p.stockoutH)}, ${D.tm(D.NOW + p.stockoutH * 60, tz, { date: true })}` }
    : p.heldNow ? { st: p.heldH != null && p.heldH <= 24 ? 'warn' : 'crit', txt: p.heldH != null ? `Nothing sellable until ${D.tm(D.NOW + p.heldH * 60, tz, { date: true })}` : 'No free stock forecast within 72 h' }
    : p.lowH != null ? { st: 'warn', txt: `Falls under one day of demand ${inH(p.lowH)}` } : { st: 'ok', txt: 'Holds more than one day of demand for the next 72 h' };
  const delayable = p.events.filter(e => e.delayable), draws = p.events.filter(e => e.draw);
  return h('div', { className: 'in-proj' },
    h('div', { className: 'in-proj-h' }, h('h3', null, `${P.label} at ${t.name}`), h('span', { className: 'in-verdict', 'data-st': verdict.st }, h('i', { className: 'in-dot', 'aria-hidden': true }), verdict.txt)),
    h('div', { className: 'in-proj-sub' }, `${D.fmt(p.start)} kL available · ${D.fmt(p.reserved)} kL reserved · ${D.fmt(p.demand)} kL/day expected`),
    h('div', { className: 'in-proj-sub' }, p.stats ? `${p.stats.n} days · ${p.stats.simulatedDays} estimated · 90th percentile ${D.fmt(p.stats.p90)} kL/day · marine release estimated ${D.RELEASE_LAG / 60} h after discharge, subject to lab approval` : 'Forecast history is unavailable for this release.'),
    h('div', { className: 'in-chart', ref: o.projRef, onPointerMove: move, onPointerLeave: () => o.setHover(null) },
      h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Projected sellable ${P.label} at ${t.name} over 72 hours. ${verdict.txt}.` }, ...kids), tip),
    h('div', { className: 'in-inb' },
      h('div', { className: 'in-inb-h' }, h('b', null, draws.length ? 'Receipts and commitments' : 'Inbound'), h('span', null, delayable.length ? 'Delay a ship to see what happens to cover' : evs.length ? '' : 'Nothing inbound within 72 h')),
      ...p.events.map(e => { const d = o.delays?.[e.id] || 0, rel = e.rel != null ? D.tm(D.NOW + e.rel * 60, tz, { date: true }) : e.relAt == null ? 'pending approval' : 'after 72 h';
        return h('div', { key: e.id, className: 'in-inb-r' },
          h('span', { className: 'in-inb-n' }, h('b', null, e.label), h('small', null, e.draw
            ? `−${D.fmt(-e.kl)} kL · until ${D.tm(e.relAt, tz, { date: true })}${e.reserved ? ' · ' + D.fmt(e.reserved) + ' kL reserved' : ''}`
            : `${D.fmt(e.kl)} kL · ${e.relAt == null ? rel : 'sellable ' + rel}${e.residual ? ' · ' + D.fmt(e.residual) + ' kL short of space' : ''}`)),
          e.delayable ? h('span', { className: 'in-seg', role: 'group', 'aria-label': `Delay for ${e.label}` }, ...[0, 12, 24].map(m => h('button', { key: m, type: 'button', 'aria-pressed': d === m * 60 ? 'true' : 'false', onClick: () => o.setDelay(e.id, m * 60) }, m ? `+${m} h` : 'On time')))
            : h('span', { className: 'in-inb-s' }, e.kind === 'dispatch' ? 'Booked out' : e.draw ? 'Blend draw' : e.kind === 'lab' ? 'Awaiting results' : e.kind === 'hold' ? 'On hold' : e.kind === 'ship' ? 'Discharging' : e.kind === 'blend' ? 'Blending' : 'Receiving')); })));
}

function ships(h, D, M, o) {
  const rows = M.dem;
  if (!rows.length) return h('div', { className: 'in-empty' }, 'No ships at anchor or alongside.');
  return h('div', { className: 'in-tbl in-ships', role: 'table', 'aria-label': 'Ships at anchor or alongside' },
    h('div', { className: 'in-tr in-th', role: 'row' }, ...['Ship', 'Laytime', 'Demurrage', 'Rate'].map(x => h('span', { key: x, role: 'columnheader' }, x))),
    ...rows.map(d => { const sc = Math.max(d.allowed * 1.25, d.projUsed * 1.05, 1), w = v => Math.min(100, v / sc * 100) + '%';
      const st = d.over ? 'crit' : d.willOver ? 'warn' : 'ok';
      return h('button', { key: d.id, type: 'button', className: 'in-tr', role: 'row', 'data-st': st, onClick: () => o.onShip(d), title: `Open ${d.vessel} in Transfers` },
        h('span', { className: 'in-ship' }, h('b', null, d.vessel + ' · ' + d.direction), h('small', null, `${D.term(d.term).short || d.tName} · ${d.waiting ? `at anchor ${Math.round(d.waitH)} h${d.reason ? ', ' + d.reason.charAt(0).toLowerCase() + d.reason.slice(1) : ''}` : d.berth} · ${d.codes.map(c => D.prod(c).short).join(', ')} · ${D.fmt(d.qty)} kL`)),
        h('span', { className: 'in-lay' },
          h('span', { className: 'in-lay-bar', 'aria-hidden': true }, h('i', { className: 'in-lay-p', style: { width: w(d.projUsed) } }), h('i', { className: 'in-lay-u', style: { width: w(d.used) } }), h('i', { className: 'in-lay-a', style: { left: w(d.allowed) } })),
          h('small', null, `${d.used.toFixed(1)} of ${d.allowed} h used · ${d.projUsed > d.allowed ? `${(d.projUsed - d.allowed).toFixed(1)} h over at finish` : `finishes at ${d.projUsed.toFixed(1)} h`}`)),
        h('span', { className: 'in-dem' }, h('b', null, d.projected > 0 ? usd(d.projected) : '—'), h('small', null, d.accrued > 0 ? `${usd(d.accrued)} so far · ${usd(d.perHour)} an hour` : d.projected > 0 ? 'starts at laytime end' : 'within laytime')),
        h('span', { className: 'in-rate' }, usd(d.rate), h('small', null, d.estimated ? 'a day · est.' : 'a day')));
    }));
}


function closedCalls(h, D, M, o) {
  const rows = M.closed;
  if (!rows?.length) return null;
  const dollars = v => '$' + v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const sum = key => dollars(rows.reduce((s, c) => s + c[key], 0));
  const flex = { display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'baseline' };
  const formField = { width: '100%', border: '1px solid var(--line)', borderRadius: 6, color: 'var(--ink)', background: 'var(--surf)', font: 'inherit', padding: '7px 8px', marginTop: 4, boxSizing: 'border-box' };
  const button = { ...formField, cursor: 'pointer', width: 'auto' };
  const field = (r, key, title) => h('label', { style: { flex: key === 'note' ? '2 1 190px' : '1 1 100px' } }, title,
    h('input', { name: key, type: key === 'note' ? 'text' : 'number', step: '0.01', min: 0, maxLength: 240, required: true,
      defaultValue: key === 'note' ? '' : r[key].toFixed(2), style: formField }));
  const save = (ev, r) => {
    ev.preventDefault();
    const form = ev.currentTarget, message = form.querySelector('output');
    try {
      recordSettlement(r, Object.fromEntries(new FormData(form)), o.actor);
      o.refreshSettlement();
    } catch (error) { message.textContent = error.message; }
  };
  return h('details', { style: { marginTop: 16, fontSize: 13, color: 'var(--ink2)' } },
    h('summary', { style: { cursor: 'pointer', fontWeight: 500, color: 'var(--ink)' } },
      'Demurrage register · ' + rows.length + ' completed calls · ' + sum('open') + ' open'),
    h('div', { style: { ...flex, padding: '12px 0' }},
      ...[['accrued', 'Accrued'], ['claimed', 'Claimed'], ['disputed', 'Disputed'], ['settled', 'Settled']].map(([key, label]) =>
        h('span', { key }, label + ' ', h('b', null, sum(key))))),
    h('p', { style: { margin: '0 0 12px' } }, 'Open includes disputed amounts. Claims default to estimated accrual until reviewed. Decisions stay on this device.'),
    ...rows.map(r => h('details', { key: r.chargeKey, style: { borderTop: '1px solid var(--line)', padding: '10px 0' } },
      h('summary', { style: { cursor: 'pointer', color: 'var(--ink)' } },
        [r.vessel, r.voyage || r.id, r.tName, dollars(r.accrued) + ' accrued', dollars(r.open) + ' open'].join(' · ')),
      h('div', { style: { ...flex, padding: '10px 0' } },
        h('span', null, [r.direction, r.berth, new Date(r.finished).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'].join(' · ')),
        h('span', null, r.used.toFixed(1) + ' of ' + r.allowed + ' h · ' + usd(r.rate) + '/day' + (r.estimated ? ' estimated' : '')),
        r.current ? h('button', { type: 'button', style: button, onClick: () => o.onShip(r) }, 'Open transfer') : h('span', null, 'Archived call')),
      h('div', { style: flex }, h('span', null, dollars(r.claimed) + ' claimed'), h('span', null, dollars(r.disputed) + ' disputed'), h('span', null, dollars(r.settled) + ' settled')),
      o.actor?.allowed ? h('form', { key: r.version || 'new', onSubmit: ev => save(ev, r), style: { ...flex, alignItems: 'end', marginTop: 10 } },
        field(r, 'claimed', 'Claim total (USD)'), field(r, 'disputed', 'In dispute (USD)'), field(r, 'settled', 'Settled to date (USD)'),
        field(r, 'note', 'Decision or document reference'), h('button', { style: button, type: 'submit' }, 'Save decision'),
        h('output', { role: 'status', style: { width: '100%', color: 'var(--critInk)' } })) :
        h('p', null, 'A shift supervisor can record a decision.'),
      ...r.history.map(x => h('p', { key: x.ts, style: { overflowWrap: 'anywhere', marginBottom: 0 } },
        [new Date(x.ts).toISOString().slice(0,16).replace('T',' ') + ' UTC', x.who, x.note, dollars(x.claimed) + ' claimed',
          dollars(x.disputed) + ' disputed', dollars(x.settled) + ' settled'].join(' · '))))));
}

function berths(h, D, M) {
  return h('div', { className: 'in-occ' }, h('div', { className: 'in-occ-h' }, h('b', null, 'Berth occupancy'), h('span', null, 'Last 24 h')),
    ...M.occ.map(({ t, o }) => h('div', { key: t.id, className: 'in-occ-r', title: o.berths.map(b => `${b.name} ${Math.round(b.pct * 100)}%`).join(' · ') },
      h('span', null, t.short || t.name), h('span', { className: 'in-bar' }, h('i', { style: { width: Math.round(o.pct * 100) + '%' } })), h('b', null, Math.round(o.pct * 100) + '%'))));
}

// 30 days of book-to-physical differences per terminal: bars diverge from zero inside a shaded tolerance band
function spark(h, D, x) {
  const W = 30 * 7, H = 44, mid = H / 2, k = (H / 2 - 2) / 0.4, tol = D.LG_TOL * k;
  return h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', className: 'in-spark', role: 'img', 'aria-label': `30 days of losses and gains, ${x.overDays} outside tolerance` },
    h('rect', { x: 0, y: mid - tol, width: W, height: tol * 2, className: 'in-tolb' }), h('line', { x1: 0, x2: W, y1: mid, y2: mid, className: 'in-ax0' }),
    ...x.series.map((d, i) => { const v = Math.max(-0.4, Math.min(0.4, d.v)), hh = Math.max(1, Math.abs(v) * k), out = Math.abs(d.v) > D.LG_TOL;
      return h('rect', { key: i, x: i * 7 + 1, y: v >= 0 ? mid - hh : mid, width: 5, height: hh, rx: 1, className: cls('in-sb', out && 'out', i === 29 && 'today') }, h('title', null, `${i === 29 ? 'Today' : i === 28 ? 'Yesterday' : `${29 - i} days ago`}: ${pctTxt(d.v)}`)); }));
}
function losses(h, D, M) {
  return h('div', { className: 'in-tbl in-lg', role: 'table', 'aria-label': 'Losses and gains by terminal' },
    h('div', { className: 'in-tr in-th', role: 'row' }, ...['Terminal', 'Last 30 days', 'Today', '30-day average', 'Days outside'].map(x => h('span', { key: x, role: 'columnheader' }, x))),
    ...M.lg.map(x => h('div', { key: x.t.id, className: 'in-tr', role: 'row', 'data-st': x.over ? 'crit' : 'ok' },
      h('span', { className: 'in-ship' }, h('b', null, x.t.short || x.t.name), h('small', null, `${D.fmt(x.throughput)} kL moved today`)),
      h('span', null, spark(h, D, x)),
      h('span', { className: 'in-num' }, h('b', { className: x.over ? 'in-bad' : '' }, x.throughput ? pctTxt(x.today) : '—'), h('small', null, klTxt(D, x.kl))),
      h('span', { className: 'in-num' }, pctTxt(x.avg30, 3)),
      h('span', { className: 'in-num' }, x.overDays ? `${x.overDays} of 30` : 'None'))));
}
function marineR1(h, D, M) {
  const rows = M.lg.flatMap(x => x.marine.map(m => ({ ...m, t: x.t })));
  if (!rows.length) return null;
  return h('div', { className: 'in-r1' }, h('div', { className: 'in-occ-h' }, h('b', null, 'Ship receipts against bill of lading'), h('span', null, `Tolerance ±${D.R1_TOL.toFixed(2)}%`)),
    ...rows.map(m => h('div', { key: m.id, className: 'in-r1-r', 'data-st': Math.abs(m.r1) > D.R1_TOL ? 'crit' : 'ok' },
      h('span', null, h('b', null, m.vessel), h('small', null, `${m.t.short || m.t.name} · ${D.prod(m.code).short}${m.shortQty ? ' · ' + D.fmt(m.shortQty) + ' kL outstanding' : m.provisional ? ' · provisional' : ''}`)),
      h('span', { className: 'in-num' }, D.fmt(m.bl), h('small', null, 'B/L kL')), h('span', { className: 'in-num' }, D.fmt(m.shore), h('small', null, 'shore kL')),
      h('b', { className: cls('in-num', Math.abs(m.r1) > D.R1_TOL && 'in-bad') }, pctTxt(m.r1)))));
}

function trucks(h, D, M, o) {
  const max = Math.max(...M.trucks.map(x => x.p.tat), 60);
  return h('div', { className: 'in-tbl in-trk', role: 'table', 'aria-label': 'Truck turnaround by terminal' },
    h('div', { className: 'in-tr in-th', role: 'row' }, ...['Terminal', 'Gate to gate', 'Bay use', 'Loaded today', 'Loading orders', 'Turned away'].map(x => h('span', { key: x, role: 'columnheader' }, x))),
    ...M.trucks.map(({ t, p }) => h('button', { key: t.id, type: 'button', className: 'in-tr', role: 'row', onClick: () => o.onTerm(t.id), title: `Open ${t.name}` },
      h('span', { className: 'in-ship' }, h('b', null, t.short || t.name), h('small', null, `${t.truck} bays · ${D.fmt(p.trucksH, 1)} trucks an hour`)),
      h('span', { className: 'in-tat' }, h('span', { className: 'in-tat-bar', style: { width: Math.round(p.tat / max * 100) + '%' }, 'aria-hidden': true }, h('i', { className: 'w', style: { flex: p.wait } }), h('i', { className: 'l', style: { flex: p.load } }), h('i', { className: 'g', style: { flex: p.gate } })), h('small', null, h('b', null, `${p.tat} min`), ` · wait ${p.wait} · load ${p.load} · gate ${p.gate}`)),
      h('span', { className: 'in-num', title: `Share of bay time with a truck at the bay over the last 24 h · ${p.busyNow} of ${t.truck} bays occupied now` }, Math.round(p.util * 100) + '%', h('small', null, `${p.busyNow} of ${t.truck} now`)),
      h('span', { className: 'in-num' }, D.fmt(p.today), h('small', null, `${p.queue} waiting`)),
      h('span', { className: 'in-num' }, `${D.fmt(p.dos.loaded)} of ${D.fmt(p.dos.issued)}`, h('small', null, `${p.dos.pending} open`)),
      h('span', { className: 'in-num', title: p.rejects.filter(r => r.n).map(r => `${r.k}: ${r.n}`).join('\n') || 'None today' }, p.rejected ? h('b', { className: 'in-warn' }, p.rejected) : 'None', p.rejected ? h('small', null, p.rejects.filter(r => r.n).sort((a, b) => b.n - a.n)[0].k) : null))),
    h('div', { className: 'in-legend in-legend-t' }, h('span', null, h('i', { className: 'in-sw w' }), 'Waiting for a bay'), h('span', null, h('i', { className: 'in-sw l' }), 'At the bay, loading'), h('span', null, h('i', { className: 'in-sw g' }), 'Gate and paperwork')));
}
// loads per hour over the last 24 h, one row per terminal: a single-hue scale, values on hover
function hourly(h, D, M) {
  const max = Math.max(1, ...M.trucks.flatMap(x => x.p.hourly.map(c => c.n)));
  const hrs = M.trucks[0] ? M.trucks[0].p.hourly.map(c => c.hr) : [];
  return h('div', { className: 'in-hr' }, h('div', { className: 'in-occ-h' }, h('b', null, 'Trucks loaded per hour'), h('span', null, 'Last 24 h, local time')),
    h('div', { className: 'in-hr-g', style: { gridTemplateColumns: `minmax(84px,auto) repeat(24, minmax(10px,1fr))` } },
      h('span', null), ...hrs.map((hr, i) => h('span', { key: 'h' + i, className: 'in-hr-x' }, i % 3 === 0 ? String(hr).padStart(2, '0') : '')),
      ...M.trucks.flatMap(({ t, p }) => [h('span', { key: t.id, className: 'in-hr-t' }, t.short || t.name),
        ...p.hourly.map((c, i) => h('span', { key: t.id + i, className: 'in-hr-c', style: { '--k': (c.n / max * 100).toFixed(0) + '%' }, title: `${t.short || t.name} ${String(c.hr).padStart(2, '0')}:00 ${t.tz}: ${c.n} trucks${i === 23 ? ' so far' : ''}` }))])),
    h('div', { className: 'in-legend' }, h('span', null, 'Fewer'), h('span', { className: 'in-ramp', 'aria-hidden': true }), h('span', null, `More (${max} an hour)`)));
}

export function insightsView(h, D, o) {
  const M = o.model || insightsModel(D);
  if (!o.sel || !D.term(o.sel.t)) { const pool = o.focus ? M.flat.filter(r => r.t.id === o.focus) : M.flat; const w = pool.slice().sort((a, b) => (a.stockoutH ?? 999) - (b.stockoutH ?? 999) || a.days - b.days)[0]; o = { ...o, sel: w ? { t: w.t.id, code: w.code } : null }; }
  const sec = (key, title, sub, ...body) => h('section', { key, className: 'in-sec', 'aria-label': title }, h('header', { className: 'in-sh' }, h('h2', null, title), sub ? h('p', null, sub) : null), ...body);
  return h('div', { className: 'in-root' }, h('style', null, INS_CSS),
    strip(h, D, M, o),
    sec('cover', 'Stock cover', 'Available stock excludes reserves, tank bottoms and quality holds. Booked dispatches replace forecast demand up to the daily estimate. Select a cell for the 72-hour outlook.',
      h('div', { className: 'in-cover' }, heatmap(h, D, M, o), o.sel ? projection(h, D, M, o) : null)),
    sec('ships', 'Ships and demurrage', 'Loading and discharge share the berth calendar. The model uses a six-hour notice period or earlier berthing unless the call specifies other terms. Estimated charges are provisional.',
      h('div', { className: 'in-split' }, ships(h, D, M, o), berths(h, D, M)), closedCalls(h, D, M, o)),
    sec('lg', 'Losses and gains', `Today compares gauge readings with the movement ledger. Prior days use signed cutoffs where available and simulated figures otherwise. Tolerance ±${D.LG_TOL.toFixed(2)}% of throughput.`,
      h('div', { className: 'in-split' }, losses(h, D, M), marineR1(h, D, M))),
    sec('trucks', 'Truck turnaround', 'Gate in to gate out at the loading gantries, today.', trucks(h, D, M, o), hourly(h, D, M)));
}

export const INS_CSS = `
.in-root{container-type:inline-size;display:flex;flex-direction:column;gap:40px;min-width:0}
.in-root [data-st]{--st:var(--ink3);--stInk:var(--ink2);--stSoft:transparent}
.in-root [data-st="crit"]{--st:var(--crit);--stInk:var(--critInk);--stSoft:var(--critSoft)}
.in-root [data-st="warn"]{--st:var(--warn);--stInk:var(--warnInk);--stSoft:var(--warnSoft)}
.in-root [data-st="ok"]{--st:var(--ok);--stInk:var(--ink2)}
.in-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--st);flex:none}
.in-strip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:28px;padding-bottom:4px}
.in-kpi{all:unset;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:0;padding:2px 0 0;border-top:2px solid var(--line);cursor:default}
.in-kpi[data-st="crit"],.in-kpi[data-st="warn"]{border-top-color:var(--st)}
button.in-kpi{cursor:pointer;border-radius:0}
button.in-kpi:hover .in-kv b{color:var(--acc)}
button.in-kpi:focus-visible{outline:2px solid var(--acc);outline-offset:4px}
.in-kk{display:flex;align-items:center;gap:7px;margin-top:10px;font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.in-kv{font-size:30px;line-height:1.1;letter-spacing:-.03em;white-space:nowrap}
.in-kv b{font-weight:500;transition:color var(--t-med) var(--ease-out)}
.in-kv small{font-size:14px;color:var(--ink3);letter-spacing:0}
.in-ks{font-size:12px;color:var(--ink2);text-wrap:pretty}
.in-sec{display:flex;flex-direction:column;gap:16px;min-width:0}
.in-sh{display:flex;flex-direction:column;gap:4px;max-width:780px}
.in-sh h2{margin:0;font-size:19px;line-height:1.2}
.in-sh p{margin:0;font-size:12.5px;color:var(--ink3);text-wrap:pretty}
.in-cover{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:20px;align-items:start}
.in-split{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(260px,1fr);gap:20px;align-items:start}
.in-hm-wrap,.in-proj,.in-tbl,.in-occ,.in-r1,.in-hr{background:var(--surf);border:1px solid var(--pBd);border-radius:var(--r-p);min-width:0}
.in-hm-wrap{padding:14px 14px 12px;overflow-x:auto}
.in-hm-list{display:none;flex-direction:column;gap:12px}
.in-hl{display:flex;flex-direction:column;gap:6px}
.in-hl .in-hm-t{position:static;min-height:0;padding:0}
.in-hl-cells{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:4px}
.in-hl .in-cell{min-height:56px;padding:6px 4px}
.in-cp{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--ink3)}
.in-cp i{width:7px;height:7px;border-radius:2px}
.in-hm{display:grid;gap:3px;min-width:min-content}
.in-hm-h{font-size:11.5px;color:var(--ink3);display:flex;align-items:center;justify-content:center;gap:5px;padding:0 0 6px;white-space:nowrap}
.in-hm-h i{width:8px;height:8px;border-radius:2px;flex:none}
.in-hm-c0{justify-content:flex-start}
.in-hm-t{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:6px;padding:0 8px 0 4px;min-height:42px;border-radius:8px;white-space:nowrap;position:sticky;left:0;background:var(--surf);z-index:1}
.in-hm-t b{font-weight:500;font-size:13px;overflow:hidden;text-overflow:ellipsis}
.in-hm-t small{font-size:11px;color:var(--ink4)}
.in-hm-t.on b{color:var(--acc)}
.in-hm-t:hover b{text-decoration:underline}
.in-hm-t:focus-visible{outline:2px solid var(--acc)}
.in-hm-x{display:flex;align-items:center;justify-content:center;color:var(--ink4);font-size:12px}
.in-cell{all:unset;box-sizing:border-box;cursor:pointer;min-height:42px;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;background:var(--surf2);color:var(--ink);transition:background-color var(--t-med) var(--ease-out),box-shadow var(--t-fast) var(--ease-out)}
.in-cell b{font-size:14px;font-weight:500;line-height:1.15}
.in-cell small{font-size:11px;color:var(--ink3);line-height:1.2}
.in-cell[data-st="ok"]{background:transparent;box-shadow:inset 0 0 0 1px var(--line2)}
.in-cell[data-st="crit"],.in-cell[data-st="warn"]{background:var(--stSoft)}
.in-cell[data-st="crit"] b,.in-cell[data-st="warn"] b,.in-cell[data-st="crit"] small,.in-cell[data-st="warn"] small{color:var(--stInk)}
.in-cell:hover{box-shadow:inset 0 0 0 1px var(--ink4)}
.in-cell.sel{box-shadow:inset 0 0 0 2px var(--ink)}
.in-cell:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.in-legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:12px;font-size:11.5px;color:var(--ink3);align-items:center}
.in-legend span{display:inline-flex;align-items:center;gap:6px}
.in-sw{width:12px;height:12px;border-radius:3px;background:var(--surf2);flex:none}
.in-sw[data-st="crit"],.in-sw[data-st="warn"]{background:var(--stSoft);box-shadow:inset 0 0 0 1px var(--st)}
.in-sw[data-st="ok"]{background:transparent;box-shadow:inset 0 0 0 1px var(--line)}
.in-proj{padding:16px 16px 6px;display:flex;flex-direction:column;gap:6px}
.in-proj-h{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 14px}
.in-proj-h h3{margin:0;font-size:16px}
.in-verdict{display:inline-flex;align-items:center;gap:7px;font-size:13px;color:var(--stInk)}
.in-verdict[data-st="ok"]{color:var(--ink2)}
.in-proj-sub{font-size:12px;color:var(--ink3);text-wrap:pretty}
.in-chart{position:relative;margin:6px 0 0;touch-action:pan-y;min-width:0}
.in-chart svg{display:block;max-width:100%;overflow:visible}
.in-tk{font-size:11px;fill:var(--ink3);font-family:var(--fnum)}
.in-tk-s{fill:var(--ink3)}
.in-grid{stroke:var(--line2);stroke-width:1}
.in-ax0{stroke:var(--line);stroke-width:1}
.in-safe{stroke:var(--ink4);stroke-width:1.2;stroke-dasharray:4 4}
.in-evl{stroke:var(--ink3);stroke-width:1;stroke-dasharray:2 3}
.in-evt{fill:var(--ink2)}
.in-short{fill:var(--critSoft);opacity:.6}
.in-outl{stroke:var(--crit);stroke-width:1.4}
.in-outc{fill:var(--crit);stroke:var(--surf);stroke-width:2}
.in-outt{fill:var(--critInk);font-weight:500}
.in-cross{stroke:var(--ink3);stroke-width:1}
.in-cdot{stroke:var(--surf);stroke-width:2}
.in-tip{position:absolute;pointer-events:none;background:var(--surf3);color:var(--ink);border-radius:10px;padding:7px 10px;font-size:12px;display:flex;flex-direction:column;gap:1px;white-space:nowrap;box-shadow:var(--shadow);z-index:2}
.in-tip b{font-weight:500}
.in-tip span{color:var(--ink2)}
.in-inb{border-top:1px solid var(--line2);margin:6px -16px 0;padding:10px 16px 8px;display:flex;flex-direction:column}
.in-inb-h{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;font-size:12px;color:var(--ink3);padding-bottom:4px}
.in-inb-h b{font-size:13px;color:var(--ink);font-weight:500}
.in-inb-r{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line2)}
.in-inb-r:first-of-type{border-top:0}
.in-inb-n{display:flex;flex-direction:column;min-width:0}
.in-inb-n b{font-weight:500;font-size:13px}
.in-inb-n small{font-size:12px;color:var(--ink3)}
.in-inb-s{font-size:12px;color:var(--ink3)}
.in-seg{display:inline-grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid var(--line);border-radius:9px;overflow:hidden;flex:none}
.in-seg button{border:0;background:transparent;padding:0 10px;height:28px;font-size:12px;color:var(--ink2);white-space:nowrap}
.in-seg button:hover{background:var(--surf2)}
.in-seg button[aria-pressed="true"]{background:var(--ink);color:var(--surf)}
.in-empty{padding:18px;color:var(--ink3)}
.in-tbl{display:flex;flex-direction:column;overflow:hidden}
.in-tr{all:unset;box-sizing:border-box;display:grid;align-items:center;column-gap:16px;padding:10px 16px;border-top:1px solid var(--line2);min-width:0}
button.in-tr{cursor:pointer;transition:background-color var(--t-fast) var(--ease-out)}
button.in-tr:hover{background:var(--surf2)}
button.in-tr:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.in-th{border-top:0;padding-top:12px;padding-bottom:8px;font-size:12px;color:var(--ink3)}
.in-tr>span{min-width:0;display:flex;flex-direction:column;gap:2px}
.in-tr small{font-size:11.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.in-ship b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.in-ships .in-tr{grid-template-columns:minmax(150px,1.3fr) minmax(170px,1.4fr) minmax(110px,.8fr) 82px}
.in-tr[data-st="crit"] .in-ship b::before,.in-tr[data-st="warn"] .in-ship b::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--st);margin:0 7px 1px 0}
.in-lay-bar{position:relative;display:block;height:8px;border-radius:4px;background:var(--surf2);overflow:visible}
.in-lay-p,.in-lay-u{position:absolute;left:0;top:0;bottom:0;border-radius:4px}
.in-lay-p{background:repeating-linear-gradient(135deg,var(--holdA) 0 2px,var(--holdB) 2px 5px)}
.in-lay-u{background:var(--ink2)}
[data-st="crit"] .in-lay-u{background:var(--crit)}
.in-lay-a{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:var(--ink);border-radius:1px}
.in-dem b{font-weight:500}
[data-st="crit"] .in-dem b{color:var(--critInk)}
[data-st="warn"] .in-dem b{color:var(--warnInk)}
.in-rate{font-family:var(--fnum);text-align:right;align-items:flex-end}
.in-occ,.in-r1,.in-hr{padding:14px 16px}
.in-occ-h{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 10px;align-items:baseline;padding-bottom:8px}
.in-occ-h b{font-weight:500;font-size:13px}
.in-occ-h span{font-size:12px;color:var(--ink3)}
.in-occ-r{display:grid;grid-template-columns:minmax(70px,auto) 1fr 40px;gap:10px;align-items:center;padding:6px 0;font-size:13px}
.in-occ-r b{font-weight:500;text-align:right;font-family:var(--fnum)}
.in-bar{display:block;height:6px;border-radius:3px;background:var(--surf2);overflow:hidden}
.in-bar i{display:block;height:100%;border-radius:3px;background:var(--acc)}
.in-lg .in-tr{grid-template-columns:minmax(120px,1fr) 220px minmax(80px,.6fr) minmax(90px,.6fr) minmax(80px,.5fr)}
.in-num{font-family:var(--fnum);text-align:right;align-items:flex-end}
.in-tr>.in-num{align-items:flex-end}
.in-num b{font-weight:500}
.in-bad{color:var(--critInk)}
.in-warn{color:var(--warnInk)}
.in-spark{display:block;width:100%;max-width:210px}
.in-tolb{fill:var(--surf2)}
.in-sb{fill:var(--ink3)}
.in-sb.out{fill:var(--crit)}
.in-sb.today{fill:var(--ink)}
.in-sb.today.out{fill:var(--crit);stroke:var(--ink);stroke-width:1}
.in-r1-r{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(64px,.8fr) minmax(64px,.8fr) 64px;gap:10px;align-items:center;padding:7px 0;border-top:1px solid var(--line2);font-size:13px}
.in-r1-r>span{display:flex;flex-direction:column;min-width:0}
.in-r1-r b{font-weight:500}
.in-r1-r small{font-size:11.5px;color:var(--ink3)}
.in-trk .in-tr{grid-template-columns:minmax(120px,1fr) minmax(200px,1.6fr) 70px minmax(80px,.6fr) minmax(100px,.7fr) minmax(110px,.9fr)}
.in-tat-bar{display:flex;gap:2px;height:8px}
.in-tat-bar i{display:block;height:100%;border-radius:2px;min-width:3px}
.in-tat-bar .w,.in-sw.w{background:var(--warn)}
.in-tat-bar .l,.in-sw.l{background:var(--acc)}
.in-tat-bar .g,.in-sw.g{background:var(--ink4)}
.in-tat small b{color:var(--ink);font-weight:500}
.in-legend-t{padding:4px 16px 14px;margin:0}
.in-hr{overflow-x:auto}
.in-hr-g{display:grid;gap:3px;min-width:520px}
.in-hr-x{font-size:11px;color:var(--ink3);font-family:var(--fnum)}
.in-hr-t{font-size:12.5px;padding-right:8px;white-space:nowrap;align-self:center}
.in-hr-c{height:22px;border-radius:4px;background:color-mix(in srgb,var(--acc) var(--k),var(--surf2))}
.in-ramp{width:120px;height:10px;border-radius:3px;background:linear-gradient(90deg,var(--surf2),var(--acc))}
@container (max-width: 1180px){
  .in-cover{grid-template-columns:minmax(0,1fr)}
  .in-strip{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@container (max-width: 980px){
  .in-split{grid-template-columns:minmax(0,1fr)}
  .in-trk .in-tr{grid-template-columns:minmax(110px,1fr) minmax(170px,1.6fr) 60px minmax(80px,.7fr)}
  .in-trk .in-tr>:nth-child(n+5){display:none}
}
@container (max-width: 600px){
  .in-hm{display:none}
  .in-hm-list{display:flex}
  .in-hr-g{min-width:0;grid-template-columns:minmax(60px,auto) repeat(24,minmax(0,1fr))!important;gap:2px}
  .in-hr-t{font-size:11.5px;overflow:hidden;text-overflow:ellipsis;max-width:84px}
  .in-hr-c{height:18px;border-radius:3px}
}
@container (max-width: 680px){
  .in-root{gap:32px}
  .in-strip{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
  .in-kv{font-size:26px}
  .in-ships .in-tr{grid-template-columns:minmax(0,1fr) minmax(90px,auto)}
  .in-ships .in-lay{grid-column:1 / -1;order:3}
  .in-ships .in-rate{display:none}
  .in-ships .in-th{display:none}
  .in-ships .in-ship small{white-space:normal}
  .in-lg .in-tr{grid-template-columns:minmax(0,1fr) minmax(80px,140px) 74px;column-gap:10px}
  .in-lg .in-tr>:nth-child(n+4){display:none}
  .in-lg .in-th{display:none}
  .in-trk .in-tr{grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}
  .in-trk .in-tr>:nth-child(n+3){display:none}
  .in-trk .in-th{display:none}
  .in-inb-r{flex-wrap:wrap}
}
@media (prefers-reduced-motion: reduce){.in-root *{transition:none!important}}
`;
