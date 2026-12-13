// Run with node tests/lube-check.mjs. Does not require a server or any connected systems.
import assert from 'node:assert/strict';
import { packLimit, countFirstRelease } from '../superhub.js';
import * as UI from '../superhub-ui.js';

const stock = Object.fromEntries(Object.entries({
  bottles: 60, labels: 1000, caps: 1000, cartons: 100, pallets: 10, film: 2,
}).map(([id, stock]) => [id, { stock }]));
const use = { bottles: 1, labels: 1, caps: 1, cartons: 1 / 12 };
assert.deepEqual(packLimit(stock, use, 960, 672), { units: 60, constraint: 'bottles' });
stock.labels.stock = 3;
assert.deepEqual(packLimit(stock, use, 960, 602), { units: 3, constraint: 'labels' });
stock.labels.stock = 60;
assert.equal(packLimit(stock, use, 960, 602, 0).units, 0);
stock.cartons.stock = 1;
assert.equal(packLimit(stock, use, 960, 602).units, 12);
delete stock.film;
assert.equal(packLimit(stock, use, 960, 602).units, 0);
const day = { rftN: 0, rftPass: 0 };
countFirstRelease(day, { type: 'Release', fail: true });
countFirstRelease(day, { type: 'Release', fail: false, retest: true });
assert.deepEqual(day, { rftN: 1, rftPass: 0 });
countFirstRelease(day, { type: 'Grease', fail: false });
countFirstRelease(day, { type: 'Receipt', fail: false });
assert.deepEqual(day, { rftN: 2, rftPass: 1 });

const saved = Date.now;
Date.now = () => Date.parse('2026-12-11T20:00:00Z');
const D = await import('../data.js');
Date.now = saved;
const H = D.HUB, S = H.state;
const almost = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' != ' + y);

function checkRun() {
  assert.ok(S.orders.length && S.boxes.length && S.isoMoves.length);
  assert.equal(new Set(S.orders.map(o => o.id)).size, S.orders.length);
  const due = S.orders.filter(o => o.due <= S.slot && o.due > S.slot - 1440);
  assert.equal(S.orderStats.due, due.length);
  assert.equal(S.orderStats.met, due.filter(o => o.delivered != null && o.delivered <= o.due && o.shipped >= o.qty - 1e-6).length);
  for (const o of S.orders) {
    assert.ok(o.contract && o.customer && o.qty > 0 && o.due > o.at);
    assert.ok(o.appointment > o.at);
    if (o.sku != null) {
      assert.ok(Number.isInteger(o.allocated) && o.allocated >= 0 && o.allocated <= o.units);
      if (o.picked != null) assert.equal(o.allocated, o.units);
    }
    if (o.gate == null) assert.equal(o.shipped, 0);
    else assert.ok(o.gate >= o.loaded && o.loaded >= o.picked);
    if (o.delivered != null) assert.ok(o.pod && o.gate != null && o.delivered >= o.gate);
    if (o.picked == null) { assert.equal(o.lots.length, 0); continue; }
    if (o.type === 'PKG') {
      assert.equal(o.lots.reduce((n, l) => n + l.units, 0), o.units);
      for (const l of o.lots) {
        assert.equal(l.code, o.code);
        assert.equal(H.info.PACKS[l.pack][0], o.pack);
        assert.ok(Number.isInteger(l.units) && l.units > 0 && l.sources.length);
      }
    } else if (o.shipped > 0) assert.ok(o.sources.length);
  }
  for (const x of S.trucks) {
    if (x.order) assert.equal(x.order.code, x.code);
    if (x.cls === 'UNL' && x.bayAt != null) assert.ok(x.qcOK && x.receipt);
  }
  for (const b of S.boxes) almost(b.lots.reduce((a, l) => a + l.units / H.info.PACKS[l.pack][2], 0), b.pallets);
  for (const w of S.wos) {
    assert.ok(Number.isInteger(w.done) && Number.isInteger(w.good));
    assert.ok(w.done >= w.good && w.good >= 0 && w.done <= w.units);
  }
  for (const m of Object.values(S.materials)) assert.ok(Number.isFinite(m.stock) && m.stock >= 0);
  const balances = new Map(), stored = { HBW: 0, DRM: 0 };
  for (const l of H.lots()) {
    assert.ok(l.units > 0 && Number.isInteger(l.units) && l.sources.length);
    const [, , perPallet, zone] = H.info.PACKS[l.pack];
    stored[zone] += l.units / perPallet;
    const key = [l.code, l.pack, l.external].join('/');
    balances.set(key, (balances.get(key) || 0) + l.units);
  }
  for (const zone of ['HBW', 'DRM']) {
    const depot = S.warehouse[zone.toLowerCase()];
    almost(stored[zone], depot.pct * depot.cap);
    assert.ok(stored[zone] + S.warehouse.inbound[zone] <= depot.cap + 1e-6);
  }
  for (const g of H.info.GRADES) for (const b of H.whOf(g.code)) {
    const units = ext => balances.get([g.code, b.pack, ext].join('/')) || 0;
    assert.equal(b.units, units(false));
    assert.equal(b.crossDock, units(true));
    assert.equal(b.free, Math.max(0, b.units + b.crossDock - b.committed));
  }
  for (const c of S.qaCases) {
    assert.equal(c.history[0].outcome, 'Failed');
    if (c.closed != null) {
      assert.equal(c.history.at(-1).outcome, 'Passed');
      assert.notEqual(c.history.at(-1).id, c.id);
      assert.ok(c.closed > c.opened);
    } else assert.equal(c.history.at(-1).outcome, 'Failed');
  }
  const slots = S.isos.filter(x => x.slot >= 0).map(x => x.slot);
  assert.equal(new Set(slots).size, slots.length);
  assert.equal(S.kpi.iso.overFree, S.isos.filter(x => x.freeUntil < S.slot).length);
  for (const x of S.isoMoves) {
    assert.equal(x.dwell, x.exit - x.arrival);
    assert.ok(x.dwell >= 0 && x.over >= 0 && x.over <= x.dwell);
  }
}
checkRun();
const initial = new Map(S.orders.map(o => [o.id, [o.code, o.pack, o.qty, o.due]]));
for (let n = 0; n < 6; n++) {
  D.tick(D.NOW + 60);
  checkRun();
}
for (const [id, contract] of initial) {
  const o = S.orders.find(o => o.id === id);
  assert.deepEqual([o.code, o.pack, o.qty, o.due], contract);
}
assert.ok(S.orders.some(o => o.lots.some(l => l.id.startsWith('WO-'))));
assert.ok(S.qaCases.some(c => c.closed != null));

// Exercise the desktop tabs and the detail renderer shared with mobile.
const h = (tag, props, ...children) => ({ tag, props, children });
const act = new Proxy({}, { get: () => () => {} });
for (const mobile of [true, false]) {
  const ctx = { theme: 'light', I: D.icons(h), mobile, tablet: mobile, embed: mobile };
  for (const tab of ['orders', 'iso', 'fill', 'lab', 'blend', 'wh']) {
    assert.ok(UI.view(h, D, ctx, { tab, hv: {}, orderQuery: 'WO-', orderFilter: 'all' }, act).body);
  }
  for (const [kind, o] of [['qa', S.qaCases[0]], ['order', S.orders.find(o => o.lots.length)], ['iso', S.isos[0]], ['box', S.boxes[0]]]) {
    const view = UI.detail(h, D, ctx, { hv: {}, sel: { kind, id: o.id } }, act);
    assert.ok(view.body.length && view.title);
  }
}
console.log('Superhub checks passed · ' + S.orders.length + ' orders, ' + S.qaCases.length + ' quality investigations, ' + S.isoMoves.length + ' ISO exits');
