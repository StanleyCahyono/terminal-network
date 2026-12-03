// What-if screen: build a scenario from ready-made disruptions or your own events, and compare the next 72 hours of
// sellable stock against the plan for every product it touches. Nothing changes in the live network.
// The model is runScenario() in sim/scenario.js (re-exported by data.js).
export const SC_CSS = `
.wf{display:flex;flex-direction:column;gap:28px;min-width:0}
.wf h1{margin:0;font-size:30px;font-weight:500;letter-spacing:-.01em}
.wf-sub{color:var(--ink3);font-size:13.5px;margin-top:6px;max-width:720px;line-height:1.45}
.wf-grid{display:grid;grid-template-columns:minmax(300px,380px) minmax(0,1fr);gap:28px;align-items:start}
.wf-m .wf-grid{grid-template-columns:minmax(0,1fr)}
.wf-card{background:var(--surf);border:1px solid var(--pBd);border-radius:var(--r-p,18px);padding:18px;min-width:0}
.wf-card h2{margin:0 0 12px;font-size:15px;font-weight:500}
.wf-chips{display:flex;flex-wrap:wrap;gap:8px}
.wf-chip{all:unset;box-sizing:border-box;cursor:pointer;padding:8px 12px;border-radius:99px;border:1px solid var(--line);font-size:12.5px;color:var(--ink);line-height:1.25;max-width:100%}
.wf-chip:hover{background:var(--surf2)}.wf-chip:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.wf-chip[aria-pressed="true"]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.wf-evs{display:flex;flex-direction:column;gap:6px;margin:4px 0 14px}
.wf-ev{display:flex;align-items:center;gap:10px;padding:9px 10px 9px 12px;border-radius:12px;background:var(--surf2);font-size:13px;line-height:1.35}
.wf-ev span{flex:1;min-width:0}
.wf-x{all:unset;cursor:pointer;width:26px;height:26px;border-radius:99px;display:grid;place-items:center;color:var(--ink3);flex:none}
.wf-x:hover{background:var(--line);color:var(--ink)}.wf-x:focus-visible{outline:2px solid var(--acc)}
.wf-empty{font-size:12.5px;color:var(--ink3);margin:2px 0 14px}
.wf-form{display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--line);padding-top:14px}
.wf-row{display:flex;flex-direction:column;gap:5px}
.wf-row label{font-size:11.5px;color:var(--ink3)}
.wf-sel{height:36px;border:1px solid var(--line);border-radius:10px;background:var(--surf);color:var(--ink);padding:0 10px;font:inherit;font-size:13px;min-width:0}
.wf-seg{display:flex;flex-wrap:wrap;gap:6px}
.wf-seg button{all:unset;cursor:pointer;padding:7px 11px;border-radius:99px;border:1px solid var(--line);font-size:12.5px}
.wf-seg button[aria-pressed="true"]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.wf-seg button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.wf-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.wf-btn{all:unset;cursor:pointer;height:36px;padding:0 16px;border-radius:99px;display:inline-flex;align-items:center;font-size:13px;font-weight:500;background:var(--acc);color:var(--accInk,#fff)}
.wf-btn:disabled{opacity:.4;cursor:not-allowed}.wf-btn:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.wf-btn2{background:transparent;color:var(--ink);border:1px solid var(--line);font-weight:400}
.wf-figs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
.wf-m .wf-figs{grid-template-columns:repeat(2,minmax(0,1fr))}
.wf-fig b{display:block;font-size:30px;font-weight:300;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}
.wf-fig span{display:block;font-size:12px;color:var(--ink3);margin-top:4px}
.wf-fig[data-st="crit"] b{color:var(--critInk,#f0473d)}.wf-fig[data-st="warn"] b{color:var(--warnInk,#f2a43a)}
.wf-tbl{width:100%;border-collapse:collapse;font-size:13px}
.wf-tbl th{text-align:left;font-weight:400;font-size:11.5px;color:var(--ink3);padding:0 10px 8px 0;white-space:nowrap}
.wf-tbl td{padding:10px 10px 10px 0;border-top:1px solid var(--line);vertical-align:top;font-variant-numeric:tabular-nums}
.wf-tbl tr.wf-r{cursor:pointer}.wf-tbl tr.wf-r:hover td{background:var(--surf2)}
.wf-tbl tr.wf-r[aria-selected="true"] td{background:var(--surf2)}
.wf-tbl tr.wf-r:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.wf-dot{display:inline-block;width:8px;height:8px;border-radius:99px;margin-right:8px;vertical-align:1px}
.wf-st{font-size:12px;white-space:nowrap}
.wf-st[data-st="crit"]{color:var(--critInk,#f0473d)}.wf-st[data-st="warn"]{color:var(--warnInk,#f2a43a)}.wf-st[data-st="ok"],.wf-st[data-st="low"]{color:var(--ink3)}
.wf-wrap{overflow-x:auto;min-width:0}
.wf-chart{position:relative;margin-top:6px}
.wf-chart svg{display:block;max-width:100%;height:auto}
.wf-tk{font-size:11px;fill:var(--ink3);font-family:inherit}
.wf-leg{display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:var(--ink2);margin-top:8px}
.wf-leg i{display:inline-block;width:20px;height:0;border-top:2px solid;vertical-align:4px;margin-right:6px}
.wf-note{font-size:12px;color:var(--ink3);line-height:1.45}
`;
const inH = h => h < 1 ? 'within the hour' : `in ${Math.round(h)} h`;
const days = d => d == null || !isFinite(d) ? '—' : d >= 10 ? '10+ d' : `${d.toFixed(1)} d`;

// options for the "add an event" form, from the live network
function formModel(D, f) {
  const T = D.TERMINALS.filter(t => !t.superhub);
  const okT = { shipDelay: t => t.marine, berthClosed: t => t.marine, weather: t => t.marine && t.marine.length, gantryClosed: t => t.truck > 0, pipelineOut: t => /Pipeline/.test(t.pipeIn || ''), demand: () => true }[f.type] || (() => true);
  const terms = T.filter(okT);
  const term = f.term === 'all' && f.type === 'demand' ? null : terms.find(t => t.id === f.term) || terms[0] || null;
  const ships = term ? D.TRANSFERS.filter(x => x.term === term.id && x.marine && ['Scheduled', 'Delayed', 'Paused'].includes(x.state)).sort((a, b) => a.start - b.start) : [];
  const ty = D.SCENARIO_TYPES.find(x => x.type === f.type);
  const codes = term ? [...new Set(term.tanks.filter(k => k.kind === 'product').map(k => k.code))] : [...new Set(T.flatMap(t => t.tanks.filter(k => k.kind === 'product').map(k => k.code)))];
  return { terms, term, ships, ty, codes };
}

export function scenarioView(h, D, o) {
  const { events, sel, form: f, mobile } = o, F = formModel(D, f), R = D.runScenario(events), presets = D.scenarioPresets();
  const tz = 'WIB', set = o.setForm;
  const evKey = JSON.stringify(events);
  // builder
  const preset = presets.map(p => h('button', { key: p.id, type: 'button', className: 'wf-chip', 'aria-pressed': JSON.stringify(p.events) === evKey ? 'true' : 'false', onClick: () => o.setEvents(p.events) }, p.label));
  const evRows = events.map((e, i) => h('div', { key: i, className: 'wf-ev' }, h('span', null, D.describeEvent(e)),
    h('button', { type: 'button', className: 'wf-x', 'aria-label': `Remove: ${D.describeEvent(e)}`, onClick: () => o.setEvents(events.filter((_, j) => j !== i)) }, h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': true }, h('path', { d: 'M2 2l8 8M10 2l-8 8', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' })))));
  const sel1 = (label, value, opts, onChange, id) => h('div', { className: 'wf-row' }, h('label', { htmlFor: id }, label), h('select', { id, className: 'wf-sel', value, onChange: e => onChange(e.target.value) }, ...opts.map(([v, l]) => h('option', { key: v, value: v }, l))));
  const seg = (label, vals, cur, fmt, onPick) => h('div', { className: 'wf-row' }, h('label', null, label), h('div', { className: 'wf-seg', role: 'group', 'aria-label': label }, ...vals.map(v => h('button', { key: v, type: 'button', 'aria-pressed': cur === v ? 'true' : 'false', onClick: () => onPick(v) }, fmt(v)))));
  const termOpts = [...(f.type === 'demand' ? [['all', 'Whole network']] : []), ...F.terms.map(t => [t.id, t.name])];
  const termVal = f.type === 'demand' && f.term === 'all' ? 'all' : (F.term ? F.term.id : '');
  const form = [
    sel1('What happens', f.type, D.SCENARIO_TYPES.map(x => [x.type, x.label]), v => set({ type: v, tr: 'all', berth: null, code: '' }), 'wf-type'),
    sel1('Where', termVal, termOpts, v => set({ term: v, tr: 'all', berth: null }), 'wf-term'),
  ];
  if (f.type === 'shipDelay') form.push(sel1('Which ship', f.tr || 'all', [['all', 'Every ship due there'], ...F.ships.map(x => [x.id, `${x.vessel} · ${D.prod(x.code).short || x.code} · ${D.fmt(x.planned)} kL · ${D.tm(x.start, F.term.tz, { date: true })}`])], v => set({ tr: v }), 'wf-ship'));
  if (f.type === 'berthClosed' && F.term) form.push(sel1('Berth', f.berth || F.term.marine[0], F.term.marine.map(b => [b, b]), v => set({ berth: v }), 'wf-berth'));
  if (f.type === 'demand') form.push(sel1('Product', f.code || '', [['', 'All products'], ...F.codes.map(c => [c, D.prod(c).label])], v => set({ code: v }), 'wf-code'));
  if (F.ty && F.ty.hours) form.push(seg('For how long', F.ty.hours, f.hours, v => `${v} h`, v => set({ hours: v })));
  if (F.ty && F.ty.pcts) form.push(seg('Demand', F.ty.pcts, f.pct, v => `${v} %`, v => set({ pct: v })));
  const canAdd = f.type === 'demand' || !!F.term;
  const add = () => { if (!canAdd) return; const e = { type: f.type, term: termVal };
    if (f.type === 'shipDelay') Object.assign(e, { tr: f.tr || 'all', hours: f.hours });
    if (f.type === 'berthClosed') Object.assign(e, { berth: f.berth || F.term.marine[0], hours: f.hours });
    if (f.type === 'gantryClosed' || f.type === 'pipelineOut' || f.type === 'weather') Object.assign(e, { hours: f.hours });
    if (f.type === 'demand') Object.assign(e, { pct: f.pct, ...(f.code ? { code: f.code } : {}) });
    o.setEvents([...events, e]); };
  const builder = h('section', { className: 'wf-card', 'aria-label': 'Scenario' },
    h('h2', null, 'Ready-made'), h('div', { className: 'wf-chips' }, ...preset),
    h('h2', { style: { marginTop: 20 } }, 'Your scenario'),
    events.length ? h('div', { className: 'wf-evs' }, ...evRows) : h('div', { className: 'wf-empty' }, 'No events yet. Pick a ready-made scenario or add one below.'),
    h('div', { className: 'wf-form' }, ...form,
      h('div', { className: 'wf-btns' }, h('button', { type: 'button', className: 'wf-btn', disabled: !canAdd, onClick: add }, 'Add to scenario'),
        events.length ? h('button', { type: 'button', className: 'wf-btn wf-btn2', onClick: () => o.setEvents([]) }, 'Clear') : null)));

  // results
  const S = R.summary, rows = R.rows, active = rows.find(r => r.term + ':' + r.code === sel) || rows.find(r => r.worse) || rows[0];
  const figs = h('div', { className: 'wf-figs' },
    h('div', { className: 'wf-fig', 'data-st': S.worse ? 'warn' : '' }, h('b', null, events.length ? S.worse : '—'), h('span', null, 'Products worse off')),
    h('div', { className: 'wf-fig', 'data-st': S.newStockouts ? 'crit' : '' }, h('b', null, events.length ? S.newStockouts : '—'), h('span', null, 'New stock-outs within 72 h')),
    h('div', { className: 'wf-fig', 'data-st': S.earliest && S.earliest.sc.stockoutH <= 24 ? 'crit' : S.earliest ? 'warn' : '' }, h('b', null, S.earliest ? D.tm(D.NOW + S.earliest.sc.stockoutH * 60, S.earliest.tz) : '—'), h('span', null, S.earliest ? `First stock-out · ${S.earliest.prod.short || S.earliest.code} at ${S.earliest.short}` : 'No stock-out within 72 h')),
    h('div', { className: 'wf-fig', 'data-st': S.unmet ? 'warn' : '' }, h('b', null, events.length ? D.fmt(S.unmet) : '—'), h('span', null, 'kL of truck demand unmet')));
  const outTxt = (p, tz2) => p.stockoutH != null ? `${D.tm(D.NOW + p.stockoutH * 60, tz2, { date: true })}` : 'None in 72 h';
  const stTxt = r => r.st === 'crit' ? `Runs out ${inH(r.sc.stockoutH)}` : r.newOut ? 'New stock-out' : r.unmet ? `${D.fmt(r.unmet)} kL unmet` : r.worse ? `Down ${D.fmt(r.gap)} kL at +${r.gapH} h` : 'No change';
  const table = rows.length ? h('div', { className: 'wf-wrap' }, h('table', { className: 'wf-tbl' },
    h('thead', null, h('tr', null, ...['Product', 'Cover · plan → scenario', 'Stock-out · plan → scenario', 'Effect'].map(x => h('th', { key: x, scope: 'col' }, x)))),
    h('tbody', null, ...rows.slice(0, 40).map(r => { const k = r.term + ':' + r.code, on = active && k === active.term + ':' + active.code;
      return h('tr', { key: k, className: 'wf-r', tabIndex: 0, 'aria-selected': on ? 'true' : 'false', onClick: () => o.setSel(k), onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.setSel(k); } } },
        h('td', null, h('i', { className: 'wf-dot', style: { background: r.prod.color }, 'aria-hidden': true }), h('b', { style: { fontWeight: 500 } }, r.prod.label), h('div', { className: 'wf-note' }, r.name)),
        h('td', null, `${days(r.base.days)} → ${days(r.sc.days)}`),
        h('td', null, h('div', null, outTxt(r.base, r.tz)), h('div', { className: 'wf-note' }, '→ ' + outTxt(r.sc, r.tz))),
        h('td', null, h('span', { className: 'wf-st', 'data-st': r.worse ? r.st === 'ok' || r.st === 'low' ? 'warn' : r.st : 'ok' }, stTxt(r)))); }))),
    rows.length > 40 ? h('div', { className: 'wf-note', style: { marginTop: 8 } }, `Showing the 40 most affected of ${rows.length} products.`) : null)
    : h('div', { className: 'wf-note' }, 'Pick a ready-made scenario or add an event to see how the next 72 hours change.');
  const results = h('section', { className: 'wf-card', 'aria-label': 'Effect on stock', style: { display: 'flex', flexDirection: 'column', gap: 18 } }, figs, table, active && events.length ? chart(h, D, active, o) : null);
  return h('div', { className: 'wf' + (mobile ? ' wf-m' : '') },
    h('div', null, h('h1', null, 'What if'), h('div', { className: 'wf-sub' }, 'Test a disruption against the next 72 hours of sellable stock at every terminal it touches. The live network does not change.')),
    h('div', { className: 'wf-grid' }, builder, results));
}

// plan (grey, dashed) and scenario (product colour) for one product over 72 h
function chart(h, D, r, o) {
  const W = Math.max(300, Math.min(820, o.width || 720)), H = 240, L = 60, Rr = 14, T = 22, B = 28, iw = W - L - Rr, ih = H - T - B;
  const pb = r.base.pts.map(p => Math.max(0, p.v)), ps = r.sc.pts.map(p => Math.max(0, p.v));
  const vmax = Math.max(r.sc.safety * 1.6, ...pb, ...ps, 1) * 1.08;
  const X = hh => L + hh / 72 * iw, Y = v => T + (1 - v / vmax) * ih;
  const line = a => a.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  const step = vmax > 40000 ? 10000 : vmax > 16000 ? 5000 : vmax > 6000 ? 2000 : vmax > 2400 ? 1000 : vmax > 900 ? 250 : 100;
  const ticks = []; for (let v = 0; v <= vmax; v += step) ticks.push(v);
  const kids = [
    ...ticks.map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - Rr, y1: Y(v), y2: Y(v), stroke: 'var(--line)', strokeWidth: v === 0 ? 1.2 : 0.8 }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'wf-tk' }, D.fmt(v)))),
    ...[0, 12, 24, 36, 48, 60, 72].filter(x => W >= 560 || x % 24 === 0).map(x => h('text', { key: 'x' + x, x: X(x), y: H - 8, textAnchor: x === 0 ? 'start' : x === 72 ? 'end' : 'middle', className: 'wf-tk' }, x === 0 ? 'Now' : `+${x} h`)),
    h('line', { key: 'safe', x1: L, x2: W - Rr, y1: Y(r.sc.safety), y2: Y(r.sc.safety), stroke: 'var(--ink4)', strokeDasharray: '2 4' }),
    h('text', { key: 'safeT', x: W - Rr, y: Y(r.sc.safety) - 6, textAnchor: 'end', className: 'wf-tk' }, '1 day of demand'),
    h('path', { key: 'base', d: line(pb), fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.6, strokeDasharray: '5 4' }),
    h('path', { key: 'area', d: line(ps) + `L${X(72)} ${Y(0)}L${X(0)} ${Y(0)}Z`, fill: r.prod.color, opacity: 0.12 }),
    h('path', { key: 'sc', d: line(ps), fill: 'none', stroke: r.prod.color, strokeWidth: 2.2, strokeLinejoin: 'round' }),
  ];
  if (r.sc.stockoutH != null) { const x = X(r.sc.stockoutH); kids.push(h('g', { key: 'out' }, h('line', { x1: x, x2: x, y1: T, y2: T + ih, stroke: 'var(--crit)', strokeWidth: 1.2 }), h('text', { x: x + (x > W - 140 ? -6 : 6), y: T + 12, textAnchor: x > W - 140 ? 'end' : 'start', className: 'wf-tk', style: { fill: 'var(--critInk)' } }, `Runs out ${D.tm(D.NOW + r.sc.stockoutH * 60, r.tz, { date: true })}`))); }
  return h('div', null,
    h('h2', { style: { margin: '6px 0 2px', fontSize: 15, fontWeight: 500 } }, `${r.prod.label} at ${r.name}`),
    h('div', { className: 'wf-note' }, `Demand about ${D.fmt(r.sc.demand)} kL a day · ${D.fmt(r.sc.start)} kL sellable now`),
    h('div', { className: 'wf-chart' }, h('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Sellable ${r.prod.label} at ${r.name} over 72 hours, plan against scenario` }, ...kids)),
    h('div', { className: 'wf-leg' }, h('span', null, h('i', { style: { borderColor: 'var(--ink3)', borderTopStyle: 'dashed' } }), 'Plan'), h('span', null, h('i', { style: { borderColor: r.prod.color } }), 'Scenario')));
}
