// Simulated SPBU network. The same dispatch IDs back the map, appointment and signed receipt.
import { h, fmt, Section, Group, Row, Stat, StateText, Empty, Seg, KV, Btn, useState, useApp } from './kit.js';
import { Screen } from './shell.js';
import * as W from '../sim/world.js?v=42';

const tname = t => (t && (t.short || t.name)) || '';
const due = (app, m, tz) => Number.isFinite(m) ? app.D.tm(m, tz) : 'Held';
const pct = n => n == null ? '—' : Math.round(n * 100) + '%';
const mapOf = (app, id) => app.push('map', ['stn:' + id]);
const field = { width: '100%', fontSize: 16, padding: 12, marginTop: 6, borderRadius: 10, background: 'var(--fill)', color: 'var(--ink)', border: 0 };

function ReceiptForm({ o }) {
  const app = useApp();
  const [qty, setQty] = useState(''), [note, setNote] = useState(''), [error, setError] = useState('');
  const accepted = Number(qty), short = accepted < o.kl - 1e-6;
  const valid = !!qty.trim() && Number.isFinite(accepted) && accepted >= 0 && accepted <= o.acceptedKL + 1e-6 && (!short || note.trim());
  const sign = () => {
    if (!valid || !app.perm.act) return;
    const result = app.D.act('order.accept', { id: o.order, term: o.term, accepted, note: note.trim() },
      app.user.name || app.role.name, { term: o.term });
    if (!result) { setError('Receipt changed. Reopen the order and check the amount.'); return; }
    app.closeSheet(); app.toast(result.localOnly ? 'Signed on this device' : 'Delivery receipt signed');
  };
  return h('div', { style: { display: 'grid', gap: 14, padding: '16px var(--gut)' } },
    h('label', null, 'Accepted volume in kL', h('input', { type: 'number', inputMode: 'decimal', step: 'any', min: 0, max: o.acceptedKL,
      placeholder: 'Up to ' + fmt(o.acceptedKL, 3) + ' kL', value: qty, onChange: e => setQty(e.target.value), style: field })),
    h('label', null, 'Shortage reason or receipt note', h('input', { type: 'text', maxLength: 300, placeholder: 'Required for a short delivery',
      value: note, onChange: e => setNote(e.target.value), style: field })),
    error ? h('span', { role: 'alert', style: { color: 'var(--crit)' } }, error) : null,
    h(Btn, { icon: 'check', disabled: !valid, onPress: sign }, 'Sign delivery receipt'));
}

function LoadSheet({ id, order }) {
  const app = useApp(), S = W.stationState(id, app.D.NOW);
  const o = S?.appointments.find(x => x.order === order);
  if (!o) return h(Empty, { title: 'Schedule changed', text: 'Reopen the latest appointment.' });
  const at = m => due(app, m, S.tz), received = o.confirmed && o.acceptAt <= app.D.NOW;
  return h('div', null,
    h(KV, { rows: [
      ['Destination', o.dest], ['Grade', o.code + ' · ' + o.kl + ' kL'], ['Status', o.stage], o.issue && ['Review', o.issue],
      ['Order', o.order], o.confirmed && ['Truck', o.plate], o.transfer && ['Transfer', o.transfer],
      o.batch && ['Batch', o.batch], ['Bay', o.bay ? o.bay + ' · ' + at(o.slot) : 'Unassigned'],
      o.ticket && ['Meter ticket', o.ticket], o.seals && ['Seals', o.seals.join(' · ')],
      ['Gate out', at(o.dep)], ['Truck arrival', at(o.arr)], ['Unload complete', at(o.acceptAt)],
      received && [o.signedBy ? 'Accepted' : 'Provisional', fmt(o.acceptedKL, 3) + ' kL'],
      received && o.shortKL > 0 && ['Short', fmt(o.shortKL, 3) + ' kL'],
      o.signedBy && ['Signed by', o.signedBy], o.signedBy && ['Signed at', at(o.signedAt)],
      o.proof && ['Receipt', o.proof], o.note && ['Note', o.note]
    ] }),
    !o.confirmed ? h('div', { className: 'grp-f' }, 'Suggested schedule only. The station balance changes after a confirmed load is unloaded.') : null,
    received && !o.signedBy && app.perm.act ? h(ReceiptForm, { o }) : null,
    h('div', { style: { padding: '12px var(--gut)' } }, h(Btn, { kind: 'secondary', icon: 'map', onPress: () => mapOf(app, o.st) }, 'Show station on map')));
}
const openLoad = (app, o) => app.sheet({ title: o.confirmed ? 'Delivery order' : 'Proposed load', body: () => h(LoadSheet, { id: o.term, order: o.order }) });

function riskRow(app, s, withTerm) {
  const n = s.next, dry = s.status === 'dry', held = !Number.isFinite(n.acceptAt);
  const value = held ? 'Held' : (s.slackMin < 0 ? '−' : '+') + Math.abs(s.slackMin / 60).toFixed(1) + ' h';
  return h(Row, { key: s.id + s.code, icon: 'drop', iconSoft: !s.atRisk, iconBg: dry ? 'var(--crit)' : s.atRisk ? 'var(--warn)' : undefined,
    title: s.name + ' · ' + s.code, two: true, wrap: true,
    sub: (withTerm ? s.tName + ' · ' : '') + (dry ? 'Empty' : 'Runs out ' + due(app, s.runoutAt, s.tz)) + ' · ' + fmt(s.stock, 1) + ' kL',
    sub2: h(StateText, { t: dry ? 'crit' : s.atRisk ? 'warn' : 'idle' }, s.action),
    value, valueSub: 'buffer', onPress: () => withTerm ? mapOf(app, s.id) : openLoad(app, n) });
}

function loadRow(app, o, tz) {
  return h(Row, { key: o.order, icon: 'truck', iconSoft: !o.late && !o.shortKL, iconBg: o.shortKL ? 'var(--crit)' : o.late ? 'var(--warn)' : undefined,
    title: o.dest + ' · ' + o.code, wrap: true, two: true, sub: (o.plate || 'Proposed') + ' · ' + (o.bay ? 'Bay ' + o.bay : 'No bay') + ' · ' + due(app, o.slot, tz),
    sub2: o.issue || o.stage, value: fmt(o.kl) + ' kL', valueSub: o.signedBy ? 'signed' : o.late ? 'late' : '', onPress: () => openLoad(app, o) });
}

function TerminalOrders({ app, S }) {
  const [mode, setMode] = useState('risk');
  const receipts = S.appointments.filter(x => x.confirmed && x.acceptAt <= app.D.NOW)
    .sort((a, b) => Number(!!a.signedBy) - Number(!!b.signedBy) || b.acceptAt - a.acceptAt);
  const open = S.appointments.filter(x => x.acceptAt > app.D.NOW);
  const rows = mode === 'receipts' ? receipts : open;
  return h(Screen, { title: S.tName + ' stations' },
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'At risk', icon: 'warn', value: fmt(S.atRisk), unit: 'of ' + S.n, sub: S.dry + ' with an empty grade', t: S.dry ? 'crit' : S.atRisk ? 'warn' : undefined }),
      h(Stat, { label: 'On time and full', icon: 'truck', value: pct(S.otif), sub: S.onTime + ' of ' + S.due + ' orders due today' }),
      h(Stat, { label: 'Gate to exit', icon: 'clock', value: S.sample ? fmt(S.turnaround) : '—', unit: 'min', sub: S.sample ? '90th percentile ' + S.p90 + ' min' : 'No gate exits today' }),
      h(Stat, { label: 'Bays occupied', icon: 'chart', value: pct(S.bayUtil), sub: S.onRoad + ' station trucks out' }))),
    h(Section, null, h(Seg, { label: 'Station dispatch', items: [['risk', 'Priority'], ['bookings', 'Bookings'], ['receipts', 'Receipts']], value: mode, onChange: setMode })),
    mode === 'risk' ? h(Section, { title: 'Most urgent grade at each station', small: true, foot: 'Buffer is the time from projected unload to stockout. A negative value predicts a shortage. Tap a row for the order and map.' },
      h(Group, null, ...S.priority.map(s => riskRow(app, s, false)))) :
      h(Section, { title: mode === 'receipts' ? 'Unloaded this run' : 'Confirmed and proposed loads', small: true,
        foot: mode === 'receipts' ? 'Unloading adds provisional stock. Operators can sign for the accepted volume and record any shortage.' : 'Proposed loads reserve no stock. Times are local to the terminal.' },
        rows.length ? h(Group, null, ...rows.map(o => loadRow(app, o, S.tz))) : h(Empty, { title: 'No matching orders' })));
}

export function StationsScreen({ p, app }) {
  const D = app.D, one = p?.[0] ? W.stationState(p[0], D.NOW) : null;
  if (one) return h(TerminalOrders, { app, S: one });
  const N = W.stationNetwork(D.NOW);
  return h(Screen, { title: 'Fuel stations' },
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'At risk', icon: 'warn', value: fmt(N.atRisk), unit: 'of ' + N.n, sub: N.dry + ' with an empty grade', t: N.dry ? 'crit' : N.atRisk ? 'warn' : undefined }),
      h(Stat, { label: 'On time and full', icon: 'truck', value: pct(N.otif), sub: N.onTime + ' of ' + N.due + ' due today' }),
      h(Stat, { label: 'Unloaded today', icon: 'drop', value: fmt(N.delivered), unit: 'of ' + N.planned, sub: fmt(N.acceptedKL, 1) + ' kL received' }),
      h(Stat, { label: 'Trucks out', icon: 'map', value: fmt(N.onRoad), sub: N.unloading + ' unloading now', onPress: () => app.push('map', ['java']) }))),
    h(Section, { title: 'Delivery priority', small: true, foot: 'A negative buffer means the grade could run out before unloading finishes. Tap a station to open the map.' },
      h(Group, null, ...N.priority.slice(0, 5).map(s => riskRow(app, s, true)))),
    h(Section, { title: 'By fuel terminal', small: true, foot: 'Open a terminal for proposed loads, booked trucks and delivery receipts.' },
      h(Group, null, ...N.terms.map(x => h(Row, { key: x.term, icon: 'truck', iconSoft: !x.atRisk, iconBg: x.atRisk ? 'var(--warn)' : undefined,
        title: x.tName, sub: x.n + ' stations · ' + x.delivered + ' unloaded', sub2: x.proposals + ' proposed loads',
        value: String(x.atRisk), valueSub: 'at risk', onPress: () => app.push('stations', [x.term]) })))),
    h(Section, { title: 'Lowest stock', small: true, foot: 'Both grades combined, at usual sales.' },
      h(Group, null, ...N.lowest.slice(0, 8).map(s => h(Row, { key: s.id, title: s.name, sub: s.tName + ' · ' + s.town,
        value: s.days.toFixed(1), valueSub: 'days', onPress: () => mapOf(app, s.id) })))));
}
export const WORLD_SCREENS = { stations: StationsScreen };
export const worldTitle = (D, e) => e.s !== 'stations' ? null : e.p && e.p[0] ? tname(D.term(e.p[0])) + ' stations' : 'Fuel stations';
