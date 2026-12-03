// What if and Activity screens for the phone.
// What if: build a scenario from ready-made disruptions or your own events and compare the next 72 hours of sellable stock
// against the plan (D.runScenario, the console's model). Nothing changes in the live network. The scenario is kept on
// this phone (D.ui 'wif-app').
// Activity: the shared action journal (D.JOURNAL), newest first, live as actions arrive from this phone, other tabs and
// other devices, with the sharing status from sync.js.
import { h, useState, useMemo, useRef, useEffect, useLayoutEffect, ic, cx, fmt, hm, when, ago, plabel, swatch, plural, Pill, StateText, Sw, Press, Section, Group, Row, Stat, Chips, Btn, Empty, haptic } from './kit.js';
import { Screen } from './shell.js';

const inH = hh => hh < 1 ? 'within the hour' : `in ${Math.round(hh)} h`;
const days = d => d == null || !isFinite(d) ? '—' : d >= 10 ? '10+ d' : `${d.toFixed(1)} d`;
const shortName = t => (t && (t.short || t.name)) || '';

// options for the add-an-event form, from the live network (same rules as the console's form)
function formModel(D, f) {
  const T = D.TERMINALS.filter(t => !t.superhub);
  const okT = { shipDelay: t => t.marine && t.marine.length, berthClosed: t => t.marine && t.marine.length, weather: t => t.marine && t.marine.length, gantryClosed: t => t.truck > 0, pipelineOut: t => /Pipeline/.test(t.pipeIn || ''), demand: () => true }[f.type] || (() => true);
  const terms = T.filter(okT), term = f.term === 'all' && f.type === 'demand' ? null : terms.find(t => t.id === f.term) || terms[0] || null;
  const ships = term ? D.TRANSFERS.filter(x => x.term === term.id && x.marine && ['Scheduled', 'Delayed', 'Paused'].includes(x.state)).sort((a, b) => a.start - b.start) : [];
  const ty = D.SCENARIO_TYPES.find(x => x.type === f.type);
  const codes = term ? [...new Set(term.tanks.filter(k => k.kind === 'product').map(k => k.code))] : [...new Set(T.flatMap(t => t.tanks.filter(k => k.kind === 'product').map(k => k.code)))];
  return { terms, term, ships, ty, codes };
}

function Select({ label, value, options, onChange }) {
  return h('label', { className: 'wf-sel' }, h('span', null, label), h('select', { value, onChange: e => { haptic(4); onChange(e.target.value); }, 'aria-label': label }, ...options.map(([v, l]) => h('option', { key: v, value: v }, l))), ic('chevD', 18, { w: 2.2 }));
}
function AddEvent({ app, onAdd }) {
  const D = app.D, [f, setF] = useState({ type: 'shipDelay', term: '', tr: 'all', berth: '', code: '', hours: 24, pct: 130 }), set = o => setF(x => ({ ...x, ...o }));
  const F = formModel(D, f), termVal = f.type === 'demand' && f.term === 'all' ? 'all' : (F.term ? F.term.id : '');
  const ty = F.ty || D.SCENARIO_TYPES[0], hours = ty.hours && ty.hours.includes(f.hours) ? f.hours : ty.hours ? ty.hours[Math.min(1, ty.hours.length - 1)] : null, pctV = ty.pcts && ty.pcts.includes(f.pct) ? f.pct : ty.pcts ? ty.pcts[3] : null;
  const canAdd = f.type === 'demand' || !!F.term;
  const add = () => { if (!canAdd) return; const e = { type: f.type, term: termVal };
    if (f.type === 'shipDelay') Object.assign(e, { tr: F.ships.some(x => x.id === f.tr) ? f.tr : 'all', hours });
    if (f.type === 'berthClosed') Object.assign(e, { berth: F.term.marine.includes(f.berth) ? f.berth : F.term.marine[0], hours });
    if (f.type === 'gantryClosed' || f.type === 'pipelineOut' || f.type === 'weather') Object.assign(e, { hours });
    if (f.type === 'demand') Object.assign(e, { pct: pctV, ...(f.code ? { code: f.code } : {}) });
    onAdd(e); };
  return h('div', { className: 'sheet-pad wf-form' },
    h(Select, { label: 'What happens', value: f.type, options: D.SCENARIO_TYPES.map(x => [x.type, x.label]), onChange: v => set({ type: v, tr: 'all', berth: '', code: '' }) }),
    h(Select, { label: 'Where', value: termVal, options: [...(f.type === 'demand' ? [['all', 'Whole network']] : []), ...F.terms.map(t => [t.id, t.name])], onChange: v => set({ term: v, tr: 'all', berth: '' }) }),
    f.type === 'shipDelay' && F.term ? h(Select, { label: 'Which ship', value: F.ships.some(x => x.id === f.tr) ? f.tr : 'all', options: [['all', 'Every ship due there'], ...F.ships.map(x => [x.id, `${x.vessel} · ${plabel(x.code)} · ${when(x.start, F.term.tz)}`])], onChange: v => set({ tr: v }) }) : null,
    f.type === 'berthClosed' && F.term ? h(Select, { label: 'Berth', value: F.term.marine.includes(f.berth) ? f.berth : F.term.marine[0], options: F.term.marine.map(b => [b, b]), onChange: v => set({ berth: v }) }) : null,
    f.type === 'demand' ? h(Select, { label: 'Product', value: f.code, options: [['', 'All products'], ...F.codes.map(c => [c, plabel(c)])], onChange: v => set({ code: v }) }) : null,
    ty.hours ? h('div', { className: 'wf-q' }, h('span', null, 'For how long'), h(Chips, { value: String(hours), onChange: v => set({ hours: +v }), label: 'For how long', items: ty.hours.map(x => [String(x), `${x} h`]) })) : null,
    ty.pcts ? h('div', { className: 'wf-q' }, h('span', null, 'Demand'), h(Chips, { value: String(pctV), onChange: v => set({ pct: +v }), label: 'Demand', items: ty.pcts.map(x => [String(x), `${x} %`]) })) : null,
    !canAdd ? h('div', { className: 'lock' }, 'No terminal has this equipment.') : null,
    h(Btn, { kind: 'primary', icon: 'plus', onPress: add, disabled: !canAdd }, 'Add to scenario'));
}

// plan (dashed, grey) and scenario (product colour) over the next 72 hours, with a scrub readout
function WifChart({ r }) {
  const ref = useRef(null), [w, setW] = useState(340), [hi, setHi] = useState(null);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth || 340)); ro.observe(el); setW(el.clientWidth || 340); return () => ro.disconnect(); }, []);
  const H = 176, L = 8, R = 8, T = 24, B = 22, iw = Math.max(10, w - L - R), ih = H - T - B;
  const pb = r.base.pts.map(p => Math.max(0, p.v)), ps = r.sc.pts.map(p => Math.max(0, p.v)), n = Math.max(pb.length, ps.length), last = n - 1 || 1;
  const vmax = Math.max((r.sc.safety || 0) * 1.4, ...pb, ...ps, 1) * 1.1, X = i => L + i / last * iw, Y = v => T + (1 - v / vmax) * ih;
  const line = a => a.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  const area = ps.length ? line(ps) + `L${X(ps.length - 1).toFixed(1)} ${T + ih}L${X(0)} ${T + ih}Z` : '';
  const col = swatch(r.code), scrub = e => { const b = ref.current.getBoundingClientRect(), x = (e.touches ? e.touches[0].clientX : e.clientX) - b.left; setHi(Math.max(0, Math.min(last, Math.round((x - L) / iw * last)))); };
  const fmtK = v => v >= 10000 ? Math.round(v / 1000) + 'k' : fmt(v);
  return h('div', { ref, className: 'chart', style: { height: H }, onTouchStart: scrub, onTouchMove: scrub, onTouchEnd: () => setHi(null), onMouseMove: scrub, onMouseLeave: () => setHi(null), role: 'img', 'aria-label': `Sellable stock of ${r.prod.label} at ${r.short} over 72 hours: plan ${r.base.stockoutH != null ? 'runs out ' + inH(r.base.stockoutH) : 'holds'}, scenario ${r.sc.stockoutH != null ? 'runs out ' + inH(r.sc.stockoutH) : 'holds'}.` },
    h('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}` },
      [0, .5, 1].map(f => h('line', { key: f, x1: L, x2: L + iw, y1: T + ih * f, y2: T + ih * f, stroke: 'var(--sep)', strokeWidth: 1 })),
      r.sc.safety ? h('g', null, h('line', { x1: L, x2: L + iw, y1: Y(r.sc.safety), y2: Y(r.sc.safety), stroke: 'var(--warn)', strokeDasharray: '3 3', strokeWidth: 1.1 }), h('text', { x: L + iw, y: Y(r.sc.safety) - 4, textAnchor: 'end', fontSize: 11, fill: 'var(--warnInk)', fontWeight: 600 }, 'Safety stock')) : null,
      h('path', { d: area, fill: col, opacity: .12 }),
      h('path', { d: line(pb), fill: 'none', stroke: 'var(--ink3)', strokeWidth: 1.6, strokeDasharray: '5 4' }),
      h('path', { d: line(ps), fill: 'none', stroke: col, strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' }),
      ...[0, 24, 48, 72].filter(x => x <= last).map(x => h('text', { key: x, x: Math.max(L + 12, Math.min(L + iw - 16, X(x))), y: H - 5, textAnchor: 'middle', fontSize: 11, fill: 'var(--ink3)' }, x ? `+${x} h` : 'Now')),
      h('text', { x: L, y: 13, fontSize: 11.5, fill: 'var(--ink3)' }, `${fmtK(vmax)} kL`),
      hi != null ? h('g', null, h('line', { x1: X(hi), x2: X(hi), y1: T - 2, y2: T + ih, stroke: 'var(--ink3)', strokeWidth: 1 }), h('circle', { cx: X(hi), cy: Y(ps[hi] || 0), r: 4.5, fill: col, stroke: 'var(--surf)', strokeWidth: 2 })) : null),
    hi != null ? h('div', { className: 'chart-tip', style: { left: Math.max(78, Math.min(w - 78, X(hi))) } }, `+${hi} h · plan ${fmtK(pb[hi] || 0)} · now ${fmtK(ps[hi] || 0)} kL`) : null);
}

export function WhatIf({ app }) {
  const D = app.D, [st, setSt] = useState(() => { const v = D.ui.load('wif-app', { events: [], sel: null }); return { events: Array.isArray(v.events) ? v.events : [], sel: v.sel || null }; });
  const stRef = useRef(st); stRef.current = st;
  const save = n => { setSt(n); D.ui.save('wif-app', n); };
  const events = st.events, evKey = JSON.stringify(events), chartRef = useRef(null);
  const R = useMemo(() => D.runScenario(events), [evKey, Math.floor(D.NOW / 5)]);
  const presets = useMemo(() => D.scenarioPresets(), [Math.floor(D.NOW / 30)]);
  const S = R.summary, rows = R.rows, key = r => r.term + ':' + r.code, active = rows.find(r => key(r) === st.sel) || rows.find(r => r.worse) || rows[0];
  const addEvent = () => app.sheet({ title: 'Add an event', body: () => h(AddEvent, { app, onAdd: e => { const cur = stRef.current; save({ ...cur, events: [...cur.events, e] }); app.closeSheet(); app.toast(`Added · ${D.describeEvent(e)}`, 'plus'); } }) });
  const pick = r => { save({ ...st, sel: key(r) }); const el = chartRef.current; if (el) el.scrollIntoView({ behavior: app.reduced ? 'auto' : 'smooth', block: 'center' }); };
  const outTxt = (p, tz) => p.stockoutH != null ? when(D.NOW + p.stockoutH * 60, tz) : 'none';
  const effect = r => r.st === 'crit' ? [`Runs out ${inH(r.sc.stockoutH)}`, 'crit'] : r.newOut ? ['New stock-out', 'warn'] : r.sc.stockoutH != null && r.base.stockoutH != null && r.sc.stockoutH < r.base.stockoutH - 0.5 ? [`Runs out ${Math.round(r.base.stockoutH - r.sc.stockoutH)} h earlier`, 'warn'] : r.unmet ? [`${fmt(r.unmet)} kL truck demand unmet`, 'warn'] : r.worse ? [`Down ${fmt(r.gap)} kL at +${r.gapH} h`, 'warn'] : ['No change', 'idle'];
  return h(Screen, { title: 'What if', large: true, sub: 'Test a disruption against the next 72 hours of sellable stock. The live network does not change.' },
    h(Section, { title: 'Ready-made', small: true }, h('div', { className: 'grp' }, ...presets.map(p => { const on = JSON.stringify(p.events) === evKey;
      return h('button', { key: p.id, className: 'opt', 'aria-pressed': on ? 'true' : 'false', onClick: () => { haptic(5); save({ events: on ? [] : p.events, sel: null }); } }, h('span', { className: 'ell', style: { flex: 1 } }, p.label), on ? h('span', { className: 'ck' }, ic('check', 20, { w: 2.4 })) : null); }))),
    h(Section, { title: `Your scenario${events.length ? ' · ' + events.length : ''}`, small: true, action: events.length ? 'Clear' : null, onAction: () => { haptic(8); save({ events: [], sel: null }); app.toast('Scenario cleared'); } },
      h(Group, null, ...events.map((e, i) => h(Row, { key: i + JSON.stringify(e), icon: e.type === 'shipDelay' || e.type === 'berthClosed' || e.type === 'weather' ? 'ship' : e.type === 'gantryClosed' ? 'truck' : e.type === 'pipelineOut' ? 'pipe' : 'chart', iconSoft: true, title: D.describeEvent(e), wrap: true,
        right: h('button', { className: 'wf-x', onClick: () => { haptic(6); save({ ...st, events: events.filter((_, j) => j !== i), sel: null }); }, 'aria-label': `Remove: ${D.describeEvent(e)}` }, ic('close', 16, { w: 2.4 })) })),
        h(Row, { icon: 'plus', iconBg: 'var(--acc)', title: 'Add an event', sub: 'Ship late, berth or gantry closed, pipeline out, demand', onPress: addEvent }))),
    !events.length ? h(Empty, { icon: 'fork', title: 'No scenario yet', text: 'Pick a ready-made scenario or add an event to see how the next 72 hours change.' }) : [
      h(Section, { key: 'figs' }, h('div', { className: 'grid2' },
        h(Stat, { label: 'Worse off', icon: 'tank', value: fmt(S.worse), sub: `of ${plural(S.products, 'product')} touched`, t: S.worse ? 'warn' : 'ok' }),
        h(Stat, { label: 'New stock-outs', icon: 'warn', value: fmt(S.newStockouts), sub: 'within 72 h', t: S.newStockouts ? 'crit' : 'ok' }),
        h(Stat, { label: 'First stock-out', icon: 'clock', value: S.earliest ? hm(D.NOW + S.earliest.sc.stockoutH * 60, S.earliest.tz) : '—', sub: S.earliest ? `${S.earliest.prod.short || S.earliest.code} · ${S.earliest.short.replace(/^(IT|FT|AFT) /, '')}` : 'none within 72 h', t: S.earliest ? (S.earliest.sc.stockoutH <= 24 ? 'crit' : 'warn') : 'ok', ellSub: true }),
        h(Stat, { label: 'Unmet demand', icon: 'truck', value: fmt(S.unmet), unit: 'kL', sub: S.unmet ? 'trucks turned away' : 'every truck loads', t: S.unmet ? 'warn' : 'ok' }))),
      active ? h(Section, { key: 'chart', title: 'Plan and scenario', small: true }, h('div', { ref: chartRef, className: 'card', style: { padding: '14px 10px 6px' } },
        h('div', { className: 'wf-ch' }, h(Sw, { c: active.code }), h('b', { className: 'ell' }, `${plabel(active.code)} · ${active.short}`)),
        h('div', { className: 'wf-leg' }, h('span', null, h('i', { style: { borderColor: 'var(--ink3)', borderTopStyle: 'dashed' } }), 'Plan'), h('span', null, h('i', { style: { borderColor: swatch(active.code) } }), 'Scenario'), h('span', null, `Cover ${days(active.base.days)} → ${days(active.sc.days)}`)),
        h(WifChart, { r: active }))) : null,
      h(Section, { key: 'rows', title: `Effect · ${plural(rows.length, 'product')}`, small: true, foot: rows.length > 40 ? `The 40 most affected of ${rows.length} products.` : 'Ranked by how much worse the scenario is. Tap a product for its chart.' },
        rows.length ? h(Group, null, ...rows.slice(0, 40).map(r => { const [txt, tone] = effect(r), on = active && key(r) === key(active);
          return h(Row, { key: key(r), lead: h(Sw, { c: r.code }), title: `${plabel(r.code)} · ${r.short}`, strong: on, sub: `Cover ${days(r.base.days)} → ${days(r.sc.days)} · stock-out ${outTxt(r.base, r.tz)} → ${outTxt(r.sc, r.tz)}`, two: true, sub2: h(StateText, { t: r.worse ? tone : 'idle' }, txt), chevron: false, right: on ? h('span', { style: { color: 'var(--acc)' } }, ic('check', 20, { w: 2.4 })) : null, onPress: () => pick(r), label: `${r.prod.label} at ${r.name}: ${txt}` }); }))
          : h('div', { className: 'card', style: { color: 'var(--ink3)', fontSize: 15 } }, 'The scenario does not touch any product.'))]);
}

// ── Activity: the shared action journal ──
const ACT_ICON = { 'sample.decide': 'shield', 'blend.release': 'flask', 'blend.create': 'flask', 'blend.patch': 'flask', 'transfer.note': 'bubble', 'term.set': 'sliders', 'tank.set': 'sliders', 'ex.ack': 'check', 'ex.resolve': 'check' };
function target(D, a) {
  const p = a.payload || {};
  if (a.type === 'sample.decide' && D.SAMPLES.some(x => x.id === p.sample)) return ['sample', [p.sample]];
  if ((a.type === 'blend.release' || a.type === 'blend.patch') && D.BLENDS.some(b => b.id === p.id)) return ['batch', [p.id]];
  if (a.type === 'blend.create' && p.blend && D.BLENDS.some(b => b.id === p.blend.id)) return ['batch', [p.blend.id]];
  if (a.type === 'transfer.note' && D.TRANSFERS.some(x => x.id === p.id)) return ['transfer', [p.id]];
  if (a.type === 'tank.set' && D.term(p.term) && !D.term(p.term).superhub) return ['tank', [p.term, p.tank]];
  if (a.type === 'term.set' && D.term(p.term)) return D.term(p.term).superhub ? ['hub', []] : ['terminal', [p.term]];
  return null;
}
export function Activity({ app }) {
  const D = app.D, [, force] = useState(0);
  useEffect(() => D.onAction(() => force(n => n + 1)), []);
  const list = D.JOURNAL.slice().reverse(), people = new Set(list.map(a => a.who.split(' · ')[0])).size;
  return h(Screen, { title: 'Activity', large: true, sub: list.length ? `${plural(list.length, 'action')} this run · ${plural(people, 'person', 'people')}` : 'Actions people take this run' },
    h(Section, null, h(Group, null, h(Row, { icon: 'cloud', iconBg: /only/i.test(app.syncTxt) ? 'var(--ink4)' : 'var(--ok)', title: 'Sharing', sub: app.syncTxt, two: true }))),
    h(Section, { title: list.length ? 'Newest first' : null, small: true, foot: 'Releases, holds, notes, blends and configuration changes from the console and the app. Kept for this run (until 05:20 or 17:20 WIB).' },
      list.length ? h(Group, null, ...list.slice(0, 200).map(a => { const T = a.term && D.term(a.term), tz = T ? T.tz : 'WIB', go = target(D, a), held = a.type === 'sample.decide' && a.payload && a.payload.decision !== 'Released';
        return h(Row, { key: a.id, icon: ACT_ICON[a.type] || 'history', iconBg: a.type === 'sample.decide' ? (held ? 'var(--warn)' : 'var(--ok)') : undefined, iconSoft: a.type !== 'sample.decide', title: a.label, wrap: true, sub: `${a.who.split(' · ')[0]} · ${T ? shortName(T) : 'Network'}`, value: when(a.at, tz), valueSub: ago(a.at), onPress: go ? () => app.push(go[0], go[1]) : undefined, chevron: go ? undefined : false }); }))
        : h(Empty, { icon: 'history', title: 'Nothing yet this run', text: 'When someone releases or holds a batch, plans a blend or adds a note, it appears here straight away.' })));
}
