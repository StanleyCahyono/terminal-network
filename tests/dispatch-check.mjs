// Run with node tests/dispatch-check.mjs. Use a fixed run to exercise event timing, not wall time.
import assert from 'node:assert/strict';
globalThis.window = globalThis;
globalThis.location = { reload() {} };
const db = new Map();
globalThis.localStorage = { getItem: k => db.get(k) ?? null, setItem: (k, v) => db.set(k, v) };
Date.now = () => Date.UTC(2026, 11, 11, 19, 45);
const D = await import('../data.js');
const W = await import('../sim/world.js?v=42');
const E = await import('../sim/dispatch.js?v=42');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' differs from ' + b);

const net = W.stationNetwork();
assert.ok(net.n > 150 && net.priority.length === net.n);
assert.equal(W.stationStatus(0), 'dry');
assert.equal(W.stationStatus(0.05), 'low');
const orders = new Map();
for (const t of D.TERMINALS.filter(x => x.truck && !x.superhub)) {
  const rows = E.dispatchOrders(t), p = D.truckPerformance(t), g = D.gantryBoard(t), j = D.truckJourney(t);
  assert.equal(j.stages.reduce((a, s) => a + s.avg, 0), p.tat);
  assert.equal(g.queue, j.stages.find(s => s.key === 'queue').n);
  assert.equal(g.today, rows.filter(o => o.loadedAt <= D.NOW && o.loadedAt >= D.NOW - D.clockMin(D.NOW, t.tz)).length);
  assert.ok(p.util >= 0 && p.util <= 1.000001);
  for (const o of rows) {
    assert.ok(!orders.has(o.order));
    orders.set(o.order, o);
    assert.equal(o.comps.reduce((a, b) => a + b, 0), o.kl);
    assert.equal(o.seals.length, o.comps.length);
    assert.ok(o.loadAt <= o.loadedAt && o.loadedAt <= o.bayOut && o.bayOut <= o.dep);
  }
  for (const b of g.bays.filter(b => b.phase === 'Loading')) {
    const o = orders.get(b.truck.order);
    assert.equal(o.dest, b.truck.dest);
    assert.equal(o.plate, b.truck.plate);
    assert.equal(o.code, b.code);
    assert.ok(Math.abs(b.gov - E.metered(o, D.NOW)) <= 0.0051);
  }
  for (const tr of D.TRANSFERS.filter(tr => tr.term === t.id && tr.node === 'gantry')) {
    near(rows.filter(o => o.transfer === tr.id).reduce((n, o) => n + E.metered(o, D.NOW), 0), tr.qty);
  }
}
for (const s of net.terms) {
  for (const a of s.appointments) {
    if (!a.confirmed) {
      assert.equal(a.acceptedKL, 0);
      assert.equal(a.ticket, null);
      continue;
    }
    const o = orders.get(a.order);
    assert.equal(a.plate, o.plate);
    assert.equal(a.dest, o.dest);
    assert.equal(a.batch, o.batch);
    if (Number.isFinite(a.arr)) near(a.acceptAt - a.arr, E.UNLOAD);
    if (a.acceptAt <= D.NOW) near(a.acceptedKL + a.shortKL, o.kl);
    else assert.equal(a.acceptedKL, 0);
  }
  for (const station of s.stations) {
    assert.equal(station.grades.length, 2);
    for (const grade of station.grades) {
      assert.ok(grade.stock >= 0 && grade.stock <= grade.cap && grade.next);
      near(grade.opening + grade.acceptedKL - E.demandBetween(grade, E.OPENING, D.NOW) + grade.lostKL, grade.stock);
    }
  }
  for (const vehicle of W.trucks(s.term)) {
    assert.equal(orders.get(vehicle.order).plate, vehicle.plate);
    assert.equal(orders.get(vehicle.order).code, vehicle.code);
  }
}
const sby = W.stationState('SBY');
for (const station of sby.stations) assert.ok(sby.appointments.some(a => a.st === station.id && a.acceptAt >= D.NOW && a.acceptAt <= D.NOW + 4320));
const o = sby.appointments.filter(a => a.confirmed && a.acceptAt <= D.NOW && a.acceptedKL > 1).sort((a, b) => b.acceptAt - a.acceptAt)[0];
assert.ok(o);
const gradeAt = t => W.stationState('SBY', t).stations.find(s => s.id === o.st).grades.find(g => g.code === o.code);
assert.ok(gradeAt(o.arr).stock >= gradeAt(o.acceptAt - 0.01).stock);
assert.ok(Math.abs(gradeAt(o.acceptAt + 0.01).stock - gradeAt(o.acceptAt - 0.01).stock - o.acceptedKL) < 0.01);
const receive = (accepted, note, id = o.order) => D.act('order.accept', { term: 'SBY', id, accepted, note }, 'Dispatch test');
assert.equal(receive(o.kl + 1, 'invalid'), null);
assert.equal(receive(o.acceptedKL - 1, ''), null);
assert.equal(receive(0, 'Invalid', sby.appointments.find(a => !a.confirmed)?.order || 'Missing'), null);
const signed = receive(o.acceptedKL - 1, 'One kL returned');
assert.ok(signed);
assert.equal(signed.payload.ticket, o.ticket);
assert.equal(receive(o.acceptedKL, 'duplicate'), null);
assert.equal(gradeAt(D.NOW).last.signedBy, 'Dispatch test');
near(gradeAt(D.NOW).last.shortKL, o.shortKL + 1);

// A fault in the only bay must stop the draw even if the truck was partly loaded.
const tr = { term: 'SBY', id: 'TEST-101', node: 'gantry', code: 'R92', src: 'T-02', dst: 'Gantry bay 110',
  start: D.NOW, truck: 24, planned: 48, flow0: 60, state: 'In progress', pauses: [] };
const tank = D.tank('SBY', tr.src), initial = tank.vol, start = tr.start;
E.syncGantry(tr, start);
E.advanceGantry(tr, start, start + 18);
near(initial, tank.vol);
E.advanceGantry(tr, start + 18, start + 27);
near(initial - tank.vol, 9);
const fault = { term: tr.term, asset: tr.dst, since: start + 27, status: 'Open' };
D.EXCEPTIONS.push(fault);
E.advanceGantry(tr, start + 27, start + 57);
near(initial - tank.vol, 9);
assert.equal(tr.flow, 0);
fault.status = 'Resolved'; fault.res = { at: start + 57 };
const end = E.advanceGantry(tr, start + 57, start + 120);
near(end - start, 12 + 2 * 35 + 30);
near(initial - tank.vol, 48);
console.log('Dispatch tests passed for ' + orders.size + ' metered or scheduled loads and ' + net.n + ' stations.');
