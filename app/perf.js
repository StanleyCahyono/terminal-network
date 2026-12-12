// Phone screens for performance (money, equipment and safety, energy and emissions) and quality trends.
// Model: sim/perf.js. Charts: the same SVG builders as the console (perf-ui.js). Every figure is simulated.
import { h, useState, useRef, useLayoutEffect, fmt, plabel, Section, Group, Row, KV, Stat, Seg, Chips, Empty, StateText, Sw } from './kit.js';
import { Screen } from './shell.js';
import { useMem, short } from './screens.js';
import * as P from '../sim/perf.js?v=47';
import { money, idr, feeSummary, PROP_SHORT, ST_WORD, lineChart, barChart, iChart, ENERGY_SERIES, PF_CSS } from '../perf-ui.js?v=47';

// the chart styles are shared with the console; injected once
function css() { if (typeof document === 'undefined' || document.getElementById('pf-css')) return; const st = document.createElement('style'); st.id = 'pf-css'; st.textContent = PF_CSS + PHONE_CSS; document.head.appendChild(st); }
const PHONE_CSS = `.pf-m{gap:0}.pf-m .pf-tip{font-size:12.5px}.pf-mlg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px;color:var(--ink3);padding:8px 2px 0}.pf-mlg span{display:inline-flex;align-items:center;gap:6px}.pf-mlg i{width:10px;height:10px;border-radius:3px}`;

// a chart card measured to its width; render(w, hover, setHover)
function Chart({ render, pad = '12px 10px 8px' }) {
  const ref = useRef(null), [w, setW] = useState(0), [hi, setHi] = useState(null);
  useLayoutEffect(() => { css(); const el = ref.current; if (!el) return; const f = () => setW(el.clientWidth); f(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  return h('div', { className: 'card', style: { padding: pad } }, h('div', { ref, className: 'pf-root pf-m' }, w ? render(w, hi, i => { if (i !== hi) setHi(i); }) : null));
}
const legend = items => h('div', { className: 'pf-mlg' }, ...items.map(([c, l]) => h('span', { key: l }, h('i', { style: { background: c } }), l)));
const tone = st => st === 'crit' ? 'crit' : st === 'warn' ? 'warn' : st === 'ok' ? 'ok' : 'idle';
const perKl = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(2);
const sgnPctS = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1) + '%';
const day = (D, m, tz) => D.tm(m, tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '');

// ── Performance ──
function Perf({ p, app }) {
  const D = app.D, tid = p[0] || null, T = tid ? D.term(tid) : null, ids = tid ? [tid] : null;
  const [tab, setTab] = useMem('tab', 'money'), [days, setDays] = useMem('days', 30);
  return h(Screen, { title: 'Performance', navTitle: T ? `${short(T)} performance` : 'Performance', large: true, sub: `${T ? short(T) : 'All terminals and the superhub'} · updated ${D.tm(D.NOW, 'WIB')}` },
    h(Section, null, h(Seg, { value: tab, onChange: setTab, label: 'Section', items: [['money', 'Money'], ['equip', 'Equipment'], ['energy', 'Energy']] })),
    tab !== 'equip' ? h(Section, null, h(Chips, { value: String(days), onChange: v => setDays(+v), label: 'Period', items: [['30', 'Last 30 days'], ['90', 'Last 90 days']] })) : null,
    tab === 'money' ? h(MoneyBody, { app, ids, days }) : tab === 'equip' ? h(EquipBody, { app, ids }) : h(EnergyBody, { app, ids, days }));
}
function MoneyBody({ app, ids, days }) {
  const D = app.D, M = P.moneyModel(days, ids), T = M.tot, one = ids && M.terms[0];
  const { fuel, rate, basis, lines } = feeSummary(M, P.THROUGHPUT);
  const [code, setCode] = useMem('prod', 'R92'), ph = P.priceHistory(code, days), Pp = D.prod(code);
  const rows = M.net.map(r => ({ ...r, x: r.date, v: r.margin }));
  return h(React.Fragment, null,
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'Stock value', icon: 'tank', value: money(M.value.usd), sub: `${idr(M.value.idr)} at ${fmt(M.fx)} rupiah per US$ · ${P.fxSource()}` }),
      h(Stat, { label: fuel ? 'Gross fuel fee' : 'Hub tolls', icon: 'transfer', value: fuel ? rate : money(T.hubFees), sub: basis }),
      h(Stat, { label: 'Demurrage', icon: 'ship', value: money(T.dem), sub: `${(T.dem / Math.max(1, T.fees) * 100).toFixed(1)}% of service fees`, t: T.dem > T.fees * 0.04 ? 'warn' : undefined }),
      h(Stat, { label: 'Margin', icon: 'chart', value: money(T.margin), sub: `${perKl(T.perKl)} per kL handled`, t: T.margin < 0 ? 'warn' : undefined }))),
    h(Section, { title: 'Service fees', small: true, foot: fuel ? `${fmt(T.billableKl)} billable fuel kL over ${days} days. Only fuel throughput enters the gross rate.` : null },
      h(KV, { rows: lines.map(([name, amount]) => [name, money(amount)]) })),
    h(Section, { title: 'Margin per day', small: true, foot: `Service fees less operating cost, energy and demurrage. Stock differences of ${(T.lg >= 0 ? '+' : '') + money(T.lg)} are shown separately.` },
      h(Chart, { render: (w, hi, set) => barChart(h, { W: w, H: 190, L: 48, rows, fmt: v => money(v), tick: v => money(v, 1), aria: `Margin per day over ${days} days`, hi, onHi: set, tip: i => [rows[i].date, `Margin ${money(rows[i].margin)}`, `Service fees ${money(rows[i].fees)}`, fuel ? `Fuel throughput ${money(rows[i].throughputFees)}` : null, rows[i].dem ? `Demurrage ${money(-rows[i].dem)}` : null] }) })),
    one ? h(Section, { title: 'Stock value by product', small: true }, h(Group, null, ...one.value.rows.map(r => h(Row, { key: r.code, lead: h(Sw, { c: r.code }), title: plabel(r.code), sub: `${fmt(r.kl)} kL at US$ ${fmt(r.usdKl)} a kL`, value: money(r.usd) }))))
      : h(Section, { title: 'Terminals by margin', small: true }, h(Group, null, ...M.terms.map(x => h(Row, { key: x.t.id, title: short(x.t), sub: `${x.t.superhub ? 'Hub tolls' : 'Service fees'} ${money(x.fees)}${Number.isFinite(x.grossUsdKl) ? ` · ${perKl(x.grossUsdKl)}/kL fuel` : ''}${x.dem ? ` · demurrage ${money(x.dem)}` : ''}`, sub2: x.margin < 0 ? h(StateText, { t: 'warn' }, 'Loss over the period') : null, value: money(x.margin), valueSub: `${perKl(x.perKl)}/kL`, onPress: () => app.push('perf', [x.t.id]) })))),
    h(Section, { title: 'Market price', small: true, foot: `Daily assessments in the style of MOPS, US$ a barrel. Today Rp ${fmt(ph[ph.length - 1].idrL)} a litre at ${fmt(ph[ph.length - 1].fx)} rupiah per US$.` },
      h(Chips, { value: code, onChange: setCode, label: 'Product', items: D.PRODUCTS.map(x => [x.code, x.short]) }),
      h(Chart, { render: (w, hi, set) => lineChart(h, { W: w, H: 180, L: 44, pts: ph.map(r => ({ x: r.date, v: r.usdBbl })), color: Pp.color, unit: 'US$/bbl', fmt: v => v.toFixed(1), aria: `${Pp.label} price`, hi, onHi: set, tip: i => [ph[i].date, `US$ ${ph[i].usdBbl.toFixed(2)} a barrel`, `Rp ${fmt(ph[i].idrL)} a litre`] }) })));
}
function EquipBody({ app, ids }) {
  const D = app.D, E = P.equipmentModel(ids), one = ids && E.terms[0], open = (kind, x) => app.push('perfItem', [kind, x.term, String(x.id)]);
  const lti = E.ltiMin, nm = E.months.map(m => ({ x: m.label, v: m.n }));
  return h(React.Fragment, null,
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'Pumps to watch', icon: 'gauge', value: fmt(E.watch.length), sub: E.watch[0] ? `Highest ${E.watch[0].id}, ${E.watch[0].week} mm/s` : 'All in the good zone', t: E.pumps.some(x => x.st === 'crit') ? 'crit' : E.watch.length ? 'warn' : 'ok' }),
      h(Stat, { label: 'Meters drifting', icon: 'drop', value: fmt(E.drifting.length), sub: 'against ±0.25%', t: E.meters.some(m => m.st === 'crit') ? 'crit' : E.drifting.length ? 'warn' : 'ok' }),
      h(Stat, { label: 'Inspections due', icon: 'tank', value: fmt(E.due.length), sub: `${E.overdue.length} overdue · 90 days`, t: E.overdue.length ? 'crit' : E.due.length ? 'warn' : 'ok' }),
      h(Stat, { label: 'Without injury', icon: 'shield', value: lti ? fmt(lti.ltiDays) : '—', unit: 'days', sub: lti ? (one ? `Since ${lti.ltiSince}` : `Lowest ${short(lti.t)}`) : '' }))),
    h(Section, { title: 'Pump health', small: true, foot: 'Highest vibration this week. Good below 2.8 mm/s, watch to 4.5, act above.' }, h(Group, null, ...E.pumps.slice(0, one ? 20 : 8).map(x => h(Row, { key: x.term + x.id, icon: 'gauge', iconBg: x.st === 'crit' ? 'var(--crit)' : x.st === 'warn' ? 'var(--warn)' : undefined, iconSoft: x.st !== 'crit' && x.st !== 'warn', title: `${x.id} · ${short(x.t)}`, sub: h(StateText, { t: tone(x.st) }, ST_WORD[x.st]), sub2: `${fmt(x.hours)} running hours`, value: x.week.toFixed(1), valueSub: 'mm/s', onPress: () => open('pump', x) })))),
    h(Section, { title: 'Meter accuracy', small: true }, h(Group, null, ...E.meters.slice(0, one ? 20 : 6).map(m => h(Row, { key: m.term + m.id, icon: 'drop', iconSoft: true, title: `${m.id} · ${short(m.t)}`, sub: h(StateText, { t: tone(m.st) }, `${ST_WORD[m.st]} · factor ${m.factor.toFixed(4)}`), value: (m.drift > 0 ? '+' : '') + m.drift.toFixed(3) + '%', valueSub: 'drift', onPress: () => open('meter', m) })))),
    h(Section, { title: 'Tank inspections, API 653', small: true }, h(Group, null, ...E.tanks.slice(0, 8).map(k => h(Row, { key: k.term + k.id, icon: 'tank', iconSoft: true, title: `${k.id} · ${short(k.t)}`, sub: h(StateText, { t: k.st === 'active' ? 'run' : tone(k.st) }, k.st === 'crit' ? `${k.kind} overdue` : k.st === 'warn' ? `${k.kind} due soon` : k.st === 'active' ? 'In inspection' : 'In date'), value: day(D, Math.min(k.extDue, k.intDue), k.t.tz), valueSub: 'next due', onPress: () => open('tank', k) })))),
    h(Section, { title: 'Open work permits', small: true }, h(Group, null, ...E.byType.filter(x => x.n).map(x => h(Row, { key: x.k, icon: 'wrench', iconSoft: true, title: x.k, value: String(x.n) })))),
    h(Section, { title: 'Near misses reported', small: true, foot: one ? `${fmt(E.near[0].ltiDays)} days without a lost-time injury.` : null },
      h(Chart, { render: (w, hi, set) => barChart(h, { W: w, H: 160, L: 34, rows: nm, unit: 'reports', aria: 'Near misses per month', hi, onHi: set, tip: i => [nm[i].x, `${nm[i].v} reported`] }) }),
      one ? h(Group, null, ...E.near[0].list.slice(0, 5).map((x, i) => h(Row, { key: i, title: x.what, two: true, sub: `${x.date} · ${x.where}`, sub2: h(StateText, { t: x.closed ? 'ok' : 'warn' }, x.closed ? 'Closed' : 'Actions open'), onPress: () => app.push('perfItem', ['near', one.t.id, String(i)]) }))) : null));
}
function EnergyBody({ app, ids, days }) {
  const D = app.D, E = P.energyModel(days, ids), T = E.tot, one = ids && E.terms[0], src = one ? one.rows : E.net;
  const rows = src.map(r => ({ x: r.date, pumps: r.pumps / 1000, lighting: r.lighting / 1000, heating: r.heating / 1000, other: r.other / 1000 }));
  const used = ENERGY_SERIES.filter(s => rows.some(r => r[s.k] > 0)), ch = E.prevPerKl ? (T.perKl - E.prevPerKl) / E.prevPerKl * 100 : 0;
  const mwh = v => fmt(v / 1000, v < 1e5 ? 1 : 0);
  return h(React.Fragment, null,
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'Energy used', icon: 'bolt', value: mwh(T.kwh), unit: 'MWh', sub: `${mwh(T.heating)} MWh of it heat` }),
      h(Stat, { label: 'CO₂e', icon: 'cloud', value: fmt(T.co2), unit: 't', sub: `over ${days} days` }),
      h(Stat, { label: 'CO₂e per kL', icon: 'chart', value: T.perKl.toFixed(T.perKl < 10 ? 2 : 1), unit: 'kg', sub: `${sgnPctS(ch)} on the period before`, t: ch > 8 ? 'warn' : undefined }),
      h(Stat, { label: 'Vapour recovered', icon: 'drop', value: fmt(T.vru, T.vru < 100 ? 1 : 0), unit: 'kL', sub: T.vru ? 'at the truck gantries' : 'no recovery unit here' }))),
    h(Section, { title: 'Energy per day', small: true, foot: 'Grid power by use, and steam for heated lubricant storage and blending at the superhub.' },
      h(Chart, { render: (w, hi, set) => h('div', null, barChart(h, { W: w, H: 190, L: 40, rows, series: used, unit: 'MWh', fmt: v => fmt(v, v < 10 ? 1 : 0), aria: 'Energy per day by use', hi, onHi: set, tip: i => [rows[i].x, ...used.map(s => [s.color, `${s.label} ${fmt(rows[i][s.k], 1)} MWh`])] }), legend(used.map(s => [s.color, s.label]))) })),
    h(Section, { title: 'CO₂e per kL handled', small: true },
      h(Chart, { render: (w, hi, set) => lineChart(h, { W: w, H: 170, L: 44, pts: src.map(r => ({ x: r.date, v: r.perKl })), color: 'var(--acc)', unit: 'kg/kL', y0: 0, area: true, fmt: v => v.toFixed(v < 10 ? 2 : 1), aria: 'CO2e per kL handled per day', hi, onHi: set }) })),
    one ? null : h(Section, { title: 'Terminals by intensity', small: true, foot: 'kg CO₂e per kL handled. The superhub blends and heats lubricants, so it is not comparable with fuel handling.' }, h(Group, null, ...E.terms.map(x => h(Row, { key: x.t.id, icon: x.t.superhub ? 'factory' : 'bolt', iconSoft: true, title: short(x.t), sub: `${mwh(x.elec)} MWh power${x.heating ? ` · ${mwh(x.heating)} MWh heat` : ''}`, value: x.perKl.toFixed(x.perKl < 10 ? 2 : 1), valueSub: 'kg/kL', onPress: () => app.push('perf', [x.t.id]) })))));
}
// one pump, meter, tank inspection or near miss
function PerfItem({ p, app }) {
  const D = app.D, [kind, term, id] = p, t = D.term(term);
  if (!t) return h(Screen, { title: 'Not found' }, h(Empty, { title: 'Not found' }));
  if (kind === 'pump') { const x = P.pumps(t).find(q => q.id === id); if (!x) return h(Screen, { title: id }, h(Empty, { title: 'Not found' }));
    return h(Screen, { title: `${x.id} · ${x.name}`, sub: `${t.name} · ${x.status}` },
      h(Section, { title: 'Vibration, 60 days', small: true, foot: 'Shaded: watch from 2.8 mm/s, act from 4.5 mm/s (ISO 10816).' },
        h(Chart, { render: (w, hi, set) => lineChart(h, { W: w, H: 180, L: 34, pts: x.hist.map(q => ({ x: q.date, v: q.v })), color: 'var(--acc)', unit: 'mm/s', y0: 0, fmt: v => v.toFixed(1), zones: [[P.VIB.good, P.VIB.watch, 'warn'], [P.VIB.watch, 20, 'crit']], aria: `Vibration of ${x.id}`, hi, onHi: set }) })),
      h(Section, null, h(KV, { rows: [['Status', ST_WORD[x.st]], ['Highest this week', `${x.week} mm/s`], ['Running hours', `${fmt(x.hours)} of ${fmt(x.service)}`], ['Duty', `${x.duty} h a day`], ['Next service', x.due != null ? day(D, x.due, t.tz) : 'Over a year'], x.wo ? ['Work order', `${x.wo.id} · ${x.wo.state}`] : null] })),
      x.wo ? h(Section, { small: true, foot: x.wo.scope }) : null); }
  if (kind === 'meter') { const m = P.meters(t).find(q => q.id === id); if (!m) return h(Screen, { title: id }, h(Empty, { title: 'Not found' })); const tol = m.ref * P.MF_TOL / 100;
    return h(Screen, { title: `${m.id} · ${m.name}`, sub: t.name },
      h(Section, { title: 'Meter factor at each proving', small: true, foot: 'Shaded band: ±0.25% around the established factor.' },
        h(Chart, { render: (w, hi, set) => lineChart(h, { W: w, H: 180, L: 52, pts: m.pts.map(q => ({ x: q.date, v: q.f })), color: 'var(--acc)', fmt: v => v.toFixed(4), band: [m.ref - tol, m.ref + tol], refs: [{ v: m.ref }], aria: `Meter factor of ${m.id}`, hi, onHi: set }) })),
      h(Section, null, h(KV, { rows: [['Status', ST_WORD[m.st]], ['Factor', m.factor.toFixed(4)], ['Established', m.ref.toFixed(4)], ['Drift', `${m.drift > 0 ? '+' : ''}${m.drift.toFixed(3)}%`], ['Last proving', day(D, m.last, t.tz)], ['Next proving', day(D, m.next, t.tz)]] }))); }
  if (kind === 'tank') { const k = P.tankInspections(t).find(q => q.id === id); if (!k) return h(Screen, { title: id }, h(Empty, { title: 'Not found' })); const yr = m => day(D, m, t.tz) + ' ' + new Date(Date.now() + (m - D.NOW) * 60000).getFullYear();
    return h(Screen, { title: `${k.id} · ${plabel(k.code)}`, sub: `${t.name} · API 653` },
      h(Section, null, h(KV, { rows: [['Last external', yr(k.extAt)], ['External due', yr(k.extDue), k.extDue < D.NOW ? { color: 'var(--critInk)' } : null], ['Last internal', yr(k.intAt)], ['Internal due', k.wo && k.wo.state === 'In progress' ? 'Under way' : yr(k.intDue), k.intDue < D.NOW && !k.wo ? { color: 'var(--critInk)' } : null], k.wo ? ['Work order', `${k.wo.id} · ${k.wo.state}`] : null] })),
      h(Section, { small: true, foot: 'External inspection at least every 5 years, internal every 10.' })); }
  if (kind === 'near') { const N = P.nearMisses(t), x = N.list[+id]; if (!x) return h(Screen, { title: 'Near miss' }, h(Empty, { title: 'Not found' }));
    return h(Screen, { title: 'Near miss', sub: `${t.name} · ${x.date}` }, h(Section, null, h('div', { className: 'card' }, h('p', { style: { margin: 0, fontSize: 17 } }, x.what))),
      h(Section, null, h(KV, { rows: [['Where', x.where], ['Status', x.closed ? 'Closed' : 'Actions open'], ['Days without a lost-time injury', fmt(N.ltiDays)]] }))); }
  return h(Screen, { title: 'Not found' }, h(Empty, { title: 'Not found' }));
}

// ── Quality trends ──
function QTrends({ p, app }) {
  const D = app.D, tid = p[0] || null, T = tid ? D.term(tid) : null, Q = P.qualityModel(tid ? [tid] : null), rank = { crit: 0, warn: 1, ok: 2 };
  const list = Q.series.slice().sort((a, b) => rank[a.st] - rank[b.st] || a.term.localeCompare(b.term));
  const [f, setF] = useMem('f', 'flag'), shown = f === 'flag' ? list.filter(s => s.st !== 'ok') : list;
  return h(Screen, { title: 'Quality trends', navTitle: T ? `${short(T)} trends` : 'Trends', large: true, sub: `${T ? short(T) : 'All terminals'} · last 60 days` },
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'Drifting', icon: 'chart', value: fmt(Q.drifting.length - Q.outSpec.length), sub: 'control rule in the last 5 batches', t: Q.drifting.length > Q.outSpec.length ? 'warn' : 'ok' }),
      h(Stat, { label: 'Off specification', icon: 'shield', value: fmt(Q.outSpec.length), sub: `of ${list.length} products`, t: Q.outSpec.length ? 'crit' : 'ok' }))),
    h(Chips, { value: f, onChange: setF, label: 'Show', items: [['flag', 'Flagged', Q.drifting.length], ['all', 'All', list.length]] }),
    h(Section, { foot: 'A batch beyond the three-sigma control limits, or seven in a row on one side of the average, means the process has moved.' },
      shown.length ? h(Group, null, ...shown.map(s => { const bad = s.props.filter(q => q.st !== 'ok');
        return h(Row, { key: s.id, lead: h(Sw, { c: s.code }), title: `${s.label} · ${short(s.t)}`, sub: h(StateText, { t: tone(s.st) }, s.st === 'crit' ? 'Outside specification' : s.st === 'warn' ? bad.map(q => PROP_SHORT[q.k]).join(', ') : 'In control'), value: String(s.batches), valueSub: 'batches', onPress: () => app.push('qseries', [s.id]) }); }))
        : h(Empty, { icon: 'check', title: 'Nothing flagged', text: 'Every product is in control and within specification.' })));
}
function QSeries({ p, app }) {
  const D = app.D, [term] = String(p[0] || '').split(':'), s = P.qualityTrends(D.term(term) || D.TERMINALS[0]).find(x => x.id === p[0]);
  const [k, setK] = useMem('k', null);
  if (!s) return h(Screen, { title: 'Trend' }, h(Empty, { title: 'Not found' }));
  const q = s.props.find(x => x.k === k) || s.props.find(x => x.st !== 'ok') || s.props[0];
  const flagged = q.pts.map((x, i) => ({ x, i, out: q.outSpec.includes(i), fl: q.flags.filter(f => f.i === i).map(f => f.rule) })).filter(r => (r.out || r.fl.length) && r.i >= q.pts.length - 12).reverse();
  return h(Screen, { title: s.label, sub: `${s.t.name} · ${s.batches} batches` },
    h(Section, null, h(Seg, { value: q.k, onChange: setK, label: 'Property', items: s.props.map(x => [x.k, PROP_SHORT[x.k]]) })),
    h(Section, { title: q.label, small: true, foot: `${q.method} · average ${fmt(q.mean, q.dp)} ${q.unit} · control limits ${fmt(q.lcl, q.dp)} to ${fmt(q.ucl, q.dp)} · specification ${q.spec.lo != null ? 'min ' + q.spec.lo : ''}${q.spec.lo != null && q.spec.hi != null ? ', ' : ''}${q.spec.hi != null ? 'max ' + q.spec.hi : ''}` },
      h(Chart, { render: (w, hi, set) => iChart(h, { prop: q, W: w, H: 230, color: s.color, hi, onHi: set, recent: P.RECENT }) }),
      h('div', { style: { padding: '8px var(--gut) 0' } }, h(StateText, { t: tone(q.st) }, q.why))),
    h(Section, { title: 'Flagged batches', small: true }, flagged.length ? h(Group, null, ...flagged.map(r => h(Row, { key: r.i, title: r.x.batch, sub: `${r.x.date} · ${r.x.src}${r.x.tank !== '—' ? ' · ' + r.x.tank : ''}`, sub2: h(StateText, { t: r.out ? 'crit' : 'warn' }, r.out ? 'Outside specification' : r.fl.includes('beyond') ? 'Beyond control limits' : '7 in a row one side'), value: fmt(r.x.v, q.dp), valueSub: q.unit, onPress: r.x.sample ? () => app.push('sample', [r.x.sample]) : undefined }))) : h(Empty, { icon: 'check', title: 'No flagged batches', text: 'Every recent batch is inside the control limits and specification.' })));
}

export const PERF_SCREENS = { perf: Perf, perfItem: PerfItem, qtrends: QTrends, qseries: QSeries };
export function perfTitle(D, e) {
  const p = e.p || [];
  switch (e.s) {
    case 'perf': return p[0] ? `${short(D.term(p[0]))} performance` : 'Performance';
    case 'perfItem': return p[0] === 'near' ? 'Near miss' : p[2] || 'Detail';
    case 'qtrends': return p[0] ? `${short(D.term(p[0]))} trends` : 'Trends';
    case 'qseries': { const [t, c] = String(p[0] || '').split(':'); return c ? `${(D.prod(c) || {}).short || c} · ${t}` : 'Trend'; }
    default: return null;
  }
}
