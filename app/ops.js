// Terminal operations for the phone: the berth timeline (ship schedule), the truck journey through the site and the
// maintenance work orders. Same models as the console (D.shipSchedule, D.truckJourney, D.maintFor), laid out for touch.
import { h, useState, useMemo, useRef, useLayoutEffect, ic, cx, fmt, pct, hm, when, durS, plabel, swatch, plural, Pill, StateText, Sw, Press, Section, Group, Row, KV, Fig, Btn } from './kit.js';

// ── ship schedule: one lane per berth, 12 h back to 72 h ahead, scrolling sideways inside its card ──
const PXH = 13; // pixels per hour
export function ShipSchedule({ app, t }) {
  const D = app.D, from = Math.floor((D.NOW - 12 * 60) / 60) * 60, to = from + 84 * 60, sc = useRef(null), tz = t.tz;
  const S = useMemo(() => D.shipSchedule({ term: t.id, from, to }), [app.rev, t.id, from]);
  const g = S.groups[0];
  useLayoutEffect(() => { const el = sc.current; if (el) el.scrollLeft = Math.max(0, (D.NOW - from) / 60 * PXH - 70); }, [t.id]);
  if (!g) return null;
  const X = m => (Math.max(from, Math.min(to, m)) - from) / 60 * PXH, W = (to - from) / 60 * PXH;
  // hour ticks every 6 h on the local clock, with the date at local midnight
  const ticks = []; for (let m = from; m <= to; m += 60) { const c = Math.round(D.clockMin(m, tz)) % 1440; if (c % 360 === 0) ticks.push({ m, c, day: c === 0 }); }
  const cfs = S.conflicts, T = S.totals;
  const barCls = b => cx('ss-b', b.state === 'Completed' ? 'done' : b.state === 'In progress' ? 'run' : b.state === 'Paused' ? 'pause' : b.state === 'Delayed' ? 'late' : 'plan', b.conflict && 'cf');
  return h(Section, { title: 'Ship schedule', small: true, foot: `${T.alongside} alongside · ${T.anchor} at anchor${T.projected ? ` · demurrage forecast $${fmt(Math.round(T.projected))}` : ''}. Tap a call to open it.` },
    h('div', { className: 'card ss-card' },
      h('div', { ref: sc, className: 'ss-scroll' }, h('div', { className: 'ss-in', style: { width: W + 74 } },
        h('div', { className: 'ss-row ss-ax' }, h('div', { className: 'ss-l' }), h('div', { className: 'ss-tr', style: { width: W } },
          ...ticks.filter(k => Math.abs(X(k.m) - X(D.NOW)) > (k.day ? 46 : 36)).map(k => h('span', { key: k.m, className: cx('ss-tk', k.day && 'day'), style: { left: X(k.m) } }, k.day ? D.tm(k.m, tz, { date: true, tz: false }).replace(/\s*\d\d:\d\d$/, '') : hm(k.m, tz))),
          h('span', { className: 'ss-nowl', style: { left: X(D.NOW) } }, 'Now'))),
        ...g.berths.map(b => { const busy = b.bars.find(x => x.state === 'In progress' || x.state === 'Paused');
          return h('div', { key: b.name, className: 'ss-row' },
            h('div', { className: 'ss-l' }, h('b', null, b.name), h('span', null, busy ? (busy.state === 'Paused' ? 'Paused' : 'Busy') : 'Free')),
            h('div', { className: 'ss-tr', style: { width: W } },
              ...ticks.map(k => h('i', { key: k.m, className: cx('ss-grid', k.day && 'day'), style: { left: X(k.m) } })),
              ...cfs.filter(c => c.berth === b.name).map(c => h('i', { key: c.id, className: 'ss-ov', style: { left: X(c.from), width: Math.max(3, X(c.to) - X(c.from)) } })),
              ...b.bars.map(x => { const l = X(x.start), w = Math.max(8, X(x.end) - l), wait = x.arrive < x.start - 30 ? [X(x.arrive), l] : null;
                return h(React.Fragment, { key: x.id }, wait ? h('i', { className: 'ss-wait', style: { left: wait[0], width: Math.max(0, wait[1] - wait[0]) } }) : null,
                  h(Press, { className: barCls(x), style: { left: l, width: w, '--pc': swatch(x.code) }, onPress: () => app.push('transfer', [x.id]), label: `${x.vessel}, ${plabel(x.code)}, ${x.state}, ${when(x.start, tz)} to ${when(x.end, tz)}${x.conflict ? ', berth conflict' : ''}` },
                    x.state === 'In progress' || x.state === 'Paused' ? h('i', { className: 'ss-p', style: { width: (x.pct * 100).toFixed(1) + '%' } }) : null,
                    w > 44 ? h('span', { className: 'ss-v' }, x.vessel.replace(/^MT /, '')) : null, w > 90 ? h('span', { className: 'ss-c' }, plabel(x.code)) : null)); }),
              h('i', { className: 'ss-now', style: { left: X(D.NOW) } }))); }))),
      h('div', { className: 'ss-key' }, h('span', null, h('i', { className: 'k run' }), 'Alongside'), h('span', null, h('i', { className: 'k plan' }), 'Planned'), h('span', null, h('i', { className: 'k cf' }), 'Conflict'), h('span', null, h('i', { className: 'k wait' }), 'At anchor'))),
    cfs.length ? h(Group, { style: { marginTop: 12 } }, ...cfs.map(c => h(Row, { key: c.id, icon: 'warn', iconBg: 'var(--warn)', title: `${c.berth} · ${durS(c.mins)} overlap`, sub: c.text, two: true, sub2: c.fix, onPress: () => app.push('transfer', [c.b]), label: `Berth conflict: ${c.text}` }))) : null);
}

// ── truck journey: gate → weighbridge → queue → bay → weighbridge → exit, live counts and average minutes ──
const JCOL = { queue: 'var(--warn)', bay: 'var(--acc)' }, SHORT = { wbIn: 'Weigh in', wbOut: 'Weigh out' };
export function TruckJourney({ app, t }) {
  const D = app.D, j = useMemo(() => D.truckJourney(t), [app.rev, t.id]);
  if (!j) return null;
  const max = Math.max(1, ...j.hourly.map(x => x.n)), peak = j.hourly.reduce((a, x) => x.n > a.n ? x : a, j.hourly[0]);
  const open = s => app.sheet({ title: `${s.label} · ${plural(s.n, 'truck')}`, body: () => h(StageTrucks, { app, s }) });
  return h(Section, { title: 'Truck journey', small: true, foot: `Average turnaround ${j.total} min, gate in to gate out. Tap a stage for its trucks.` },
    h('div', { className: 'card tj' },
      h('div', { className: 'figs', style: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } }, h(Fig, { l: 'On site', v: fmt(j.inside), u: 'trucks' }), h(Fig, { l: 'Loaded per hour', v: fmt(j.trucksH, 1) }), h(Fig, { l: 'Loaded today', v: fmt(j.today) })),
      h('div', { className: 'tj-bar', role: 'img', 'aria-label': 'Turnaround by stage: ' + j.stages.map(s => `${s.label} ${s.avg} min`).join(', ') }, ...j.stages.filter(s => s.avg > 0).map(s => h('i', { key: s.key, style: { flexGrow: s.avg, background: JCOL[s.key] || 'var(--fill2)' } }))),
      h('div', { className: 'tj-grid' }, ...j.stages.map((s, i) => h(Press, { key: s.key, className: 'tj-st', onPress: () => open(s), label: `${s.label}: ${s.n} trucks now, average ${s.avg} minutes`, style: { '--jc': JCOL[s.key] || 'transparent' } },
        h('span', { className: 'tj-l' }, h('em', null, i + 1), SHORT[s.key] || s.label), h('b', { className: 'num' }, s.n), h('span', { className: 'tj-m' }, `${s.avg} min avg`)))),
      h('div', { className: 'tj-sp' }, h('div', { className: 'tj-sph' }, h('span', null, 'Trucks out per hour'), h('span', null, `peak ${peak.n} at ${String(peak.hr).padStart(2, '0')}:00`)),
        h('div', { className: 'tj-bars', 'aria-hidden': true }, ...j.hourly.map((x, i) => h('i', { key: i, 'data-now': i === j.hourly.length - 1 ? 'true' : 'false', style: { height: Math.max(2, x.n / max * 100) + '%' } }))))));
}
function StageTrucks({ app, s }) {
  return h('div', null, h('div', { className: 'grp-f', style: { padding: '0 calc(var(--gut) + 4px) 10px' } }, s.sub + (s.avg ? ` · ${s.avg} min on average` : '')),
    s.trucks.length ? h(Group, null, ...s.trucks.slice(0, 40).map((k, i) => h(Row, { key: k.plate + i, lead: k.code ? h(Sw, { c: k.code }) : null, title: k.plate, mono: true, sub: [k.code ? plabel(k.code) : null, k.bay ? `Bay ${k.bay}` : null, k.phase && k.phase !== 'Loading' ? k.phase : null, k.next != null ? `bay in about ${k.next} min` : null].filter(Boolean).join(' · '), value: `${k.mins} min`, valueSub: 'in stage' })))
      : h('div', { className: 'empty', style: { padding: '24px 32px' } }, h('p', null, 'No trucks in this stage right now.')),
    s.trucks.length > 40 ? h('div', { className: 'grp-f' }, `+ ${s.trucks.length - 40} more, longest in stage first`) : null);
}

// ── maintenance: work orders that take a tank or a pump out of service ──
export const woLine = (D, w, tz) => w.state === 'In progress' ? `Out of service · back ${when(w.end, tz)}` : w.state === 'Planned' ? `Out of service ${when(Math.max(w.start, D.NOW), tz)} to ${when(w.end, tz)}` : `Completed ${when(w.end, tz)}`;
const woTone = w => w.state === 'In progress' ? 'warn' : w.state === 'Planned' ? 'idle' : 'ok';
export function WORow({ app, t, w, asset = true }) {
  return h(Row, { icon: 'wrench', iconBg: w.state === 'In progress' ? 'var(--warn)' : undefined, iconSoft: w.state !== 'In progress', title: asset ? `${w.asset} · ${w.scope}` : w.scope, sub: woLine(app.D, w, t.tz), sub2: w.id, right: h(Pill, { t: woTone(w) }, w.state), onPress: () => app.sheet({ title: w.id, body: () => h(WOSheet, { app, t, w }) }) });
}
export function Maintenance({ app, t }) {
  const D = app.D, all = D.maintFor(t.id), open = all.filter(w => w.state !== 'Completed').sort((a, b) => (a.state === 'In progress' ? 0 : 1) - (b.state === 'In progress' ? 0 : 1) || a.start - b.start), done = all.filter(w => w.state === 'Completed' && w.end > D.NOW - 1440);
  const n = open.filter(w => w.state === 'In progress').length;
  return h(Section, { title: `Maintenance · ${open.length}`, small: true, foot: open.length ? `${n} in progress, ${open.length - n} planned${done.length ? ` · ${done.length} completed in the last 24 h` : ''}.` : null },
    open.length ? h(Group, null, ...open.map(w => h(WORow, { key: w.id, app, t, w })))
      : h('div', { className: 'card', style: { color: 'var(--ink3)', fontSize: 15 } }, done.length ? `No work orders open. ${plural(done.length, 'work order')} completed in the last 24 hours.` : 'No work orders open or planned.'));
}
function WOSheet({ app, t, w }) {
  const D = app.D, tz = t.tz, k = w.kind === 'tank' ? t.tanks.find(x => x.id === w.asset) : null;
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
    h(KV, { rows: [['Asset', `${w.asset} · ${w.kind === 'tank' ? 'tank' : 'pump'}`], ['Scope', w.scope], ['State', w.state], [w.state === 'Planned' ? 'Starts' : 'Started', when(w.state === 'Planned' ? Math.max(w.start, D.NOW) : w.start, tz)], [w.state === 'Completed' ? 'Completed' : 'Back in service', when(w.end, tz)], ['Duration', durS(w.end - w.start)], w.planned0 != null ? ['Planned start', `${when(w.planned0, tz)} · moved while the equipment was busy`] : null] }),
    h('div', { className: 'grp-f', style: { paddingTop: 0 } }, w.state === 'In progress' ? (w.kind === 'tank' ? 'The tank is isolated and takes no receipts or dispatches until the work order closes.' : 'The pump is locked out; duty has moved to a pump in service.') : w.state === 'Planned' ? 'Isolation starts once the equipment has no movement running.' : 'Returned to service.'),
    k ? h('div', { style: { padding: '0 var(--gut)' } }, h(Btn, { kind: 'secondary', icon: 'tank', onPress: () => app.push('tank', [t.id, k.id]) }, `Open ${k.id}`)) : null);
}
