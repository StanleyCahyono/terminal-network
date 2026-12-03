// Fuel stations on the phone: the stations each fuel terminal supplies by road, those running low, today's deliveries
// and the stations lowest on stock. Tapping a station opens the network map focused on it. Simulated by sim/world.js
// (the stations, their stock and the road tankers are fictional; deliveries follow the terminals' gantry loadings).
import { h, fmt, Section, Group, Row, Stat, StateText, Empty } from './kit.js';
import { Screen } from './shell.js';
import * as W from '../sim/world.js?v=2';

const tname = t => (t && (t.short || t.name)) || '';
const daysTxt = d => d < 10 ? d.toFixed(1) : '10+';
function stationRow(app, D, s, withTerm) {
  const T = D.term(s.term), n = s.next;
  const sub2 = s.status === 'dry' ? h(StateText, { t: 'crit' }, 'Dry') : s.status === 'low' ? h(StateText, { t: 'warn' }, n && n.onRoad ? `Running low · truck arrives ${D.tm(n.arr, T.tz)}` : 'Running low') : n && n.onRoad ? `Truck arrives ${D.tm(n.arr, T.tz)}` : `${fmt(s.stock)} of ${fmt(s.cap)} kL`;
  return h(Row, { key: s.id, icon: 'drop', iconSoft: s.status === 'ok', iconBg: s.status === 'dry' ? 'var(--crit)' : s.status === 'low' ? 'var(--warn)' : undefined, title: s.name, sub: withTerm ? `${s.town} · ${tname(T)}` : `${s.town} · ${s.km} km by road`, sub2, value: daysTxt(s.days), valueSub: 'days', onPress: () => app.push('map', ['stn:' + s.id]), label: `${s.name}, ${s.town}, ${daysTxt(s.days)} days of stock. Show on the map` });
}
export function StationsScreen({ p, app }) {
  const D = app.D, N = W.stationNetwork(D.NOW), one = p && p[0] ? N.terms.find(x => x.term === p[0]) : null;
  if (one) {
    const T = D.term(one.term), list = one.stations.slice().sort((a, b) => a.days - b.days);
    return h(Screen, { title: `${tname(T)} stations` },
      h(Section, null, h('div', { className: 'grid2' },
        h(Stat, { label: 'Stations', icon: 'drop', value: fmt(one.n), sub: one.low ? `${one.low} running low` : 'none running low', t: one.low ? 'warn' : undefined }),
        h(Stat, { label: 'Deliveries today', icon: 'truck', value: `${one.delivered}`, unit: `of ${one.planned}`, sub: `${one.onRoad} road tankers out now` }))),
      h(Section, { title: 'Lowest stock first', small: true, foot: `Days of stock at each station's usual sales. ${tname(T)} time. Simulated stations.` }, h(Group, null, ...list.map(s => stationRow(app, D, s, false)))));
  }
  return h(Screen, { title: 'Fuel stations' },
    h(Section, null, h('div', { className: 'grid2' },
      h(Stat, { label: 'Stations', icon: 'drop', value: fmt(N.n), sub: `from ${N.terms.length} fuel terminals` }),
      h(Stat, { label: 'Running low', icon: 'warn', value: fmt(N.low), sub: N.low ? 'under two thirds of a day' : 'all stocked', t: N.low ? 'warn' : undefined }),
      h(Stat, { label: 'Deliveries today', icon: 'truck', value: fmt(N.delivered), unit: `of ${fmt(N.planned)}`, sub: 'made, by terminal time' }),
      h(Stat, { label: 'On the road', icon: 'map', value: fmt(N.terms.reduce((a, x) => a + x.onRoad, 0)), sub: 'road tankers to stations', onPress: () => app.push('map', ['java']) }))),
    h(Section, { title: 'By fuel terminal', small: true }, h(Group, null, ...N.terms.map(x => { const T = D.term(x.term);
      return h(Row, { key: x.term, icon: 'truck', iconSoft: !x.low, iconBg: x.low ? 'var(--warn)' : undefined, title: tname(T), sub: `${x.n} stations · ${x.delivered} of ${x.planned} deliveries today`, sub2: x.low ? h(StateText, { t: 'warn' }, `${x.low} running low`) : `Average ${x.avgDays.toFixed(1)} days of stock`, value: x.low ? String(x.low) : '—', valueSub: 'low', onPress: () => app.push('stations', [x.term]) }); }))),
    h(Section, { title: 'Lowest stock', small: true, foot: 'Tap a station to see it on the map. Stations, stock and road tankers are simulated.' },
      N.lowest.length ? h(Group, null, ...N.lowest.slice(0, 8).map(s => stationRow(app, D, s, true))) : h(Empty, { icon: 'check', title: 'No stations', text: 'No fuel terminal supplies stations by road.' })));
}
export const WORLD_SCREENS = { stations: StationsScreen };
export const worldTitle = (D, e) => e.s !== 'stations' ? null : e.p && e.p[0] ? `${tname(D.term(e.p[0]))} stations` : 'Fuel stations';
