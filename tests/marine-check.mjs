// Run with node tests/marine-check.mjs. No network, browser or persistent data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { berthBlocker, berthPlan, workingWindow } from '../sim/berth.js?v=42';
Date.now = () => Date.UTC(2026, 11, 11, 10, 20);
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem(k) { return this[k] ?? null; }, setItem(k, v) { this[k] = v; }
}, configurable: true });
const D = await import('../data.js');
const F = await import('../sim/forecast.js?v=42');
const W = await import('../sim/world.js?v=42');
const { dayNo } = await import('../sim/clock.js?v=42');
const { resourceConflicts } = await import('../sim/records.js?v=42');
const { statement, archive } = await import('../sim/books.js?v=42');
const { settle } = await import('../sim/engine.js?v=42');
const { settlementRows, recordSettlement, recordAccrual } = await import('../sim/settlements.js?v=42');
const close = (v, wanted) => assert.ok(Math.abs(v - wanted) < 1e-6, v + ' ≠ ' + wanted);
const now = D.NOW;
const first = { id: 'a', term: 'TEST', vessel: 'Test A', berth: '1', start: now, arrive: now,
  planned: 800, recv: 0, qty: 0, flow0: 100, state: 'Scheduled', type: 'Ship-to-shore', marine: true, code: 'R92', dst: 'T-01' };
const next = { ...first, id: 'b', vessel: 'Test B', start: now + 510 };
const closure = { from: now + 120, to: now + 360 };
const interrupt = workingWindow(now, 480, [{ from: now + 150, to: now + 240 }, closure, closure]);
close(interrupt.end, now + 720);
assert.deepEqual(interrupt.pauses, [[now + 120, now + 360]]);
const slots = berthPlan([next, first], now, () => [closure]);
close(slots.get('b').start, now + 780);
close(berthBlocker(next, [first, next], now).free, now + 540);
assert.ok(berthBlocker({ ...next, start: now }, [first], now));
assert.equal(berthBlocker(first, [next], now), null);
const finished = { ...first, state: 'Completed', end: now - 30 };
close(berthBlocker({ ...next, start: now }, [finished], now).free, now + 30);

// Resource checks are computed from intervals and include work-order assets.
const cal = [{ id: 'load', lane: 'T-22', a: now, b: now + 90, type: 'Dispatch', label: 'Load' },
  { id: 'wo', lane: 'Maintenance', resources: ['T-22'], a: now + 30, b: now + 120, type: 'Maintenance', label: 'Inspection' }];
assert.equal(resourceConflicts(cal, 'WIB').length, 1);
cal[1].a = cal[0].b;
assert.equal(resourceConflicts(cal, 'WIB').length, 0);

// A 100 kL daily order, 40 kL already reserved, consumes 60 further free kL.
const fake = { id: 'TEST', tz: 'WIB', tanks: [{ id: 'T-01', code: 'R92', status: 'Idle', q: 'Released',
  vol: 1000, heel: 100, moc: 3500, nominal: 4000, diam: 16, reserved: 40, hla: 3300 }],
  demandHistory: { R92: [{ day: dayNo(now, 'WIB') - 1, kl: 100 }] } };
const draw = { ...first, type: 'Truck dispatch', vessel: null, berth: null, marine: false, src: 'T-01', dst: 'Gantry', planned: 100 };
D.TRANSFERS.push(draw);
const p = D.projection(fake, 'R92');
assert.equal(p.start, 860);
close(p.pts[24].v, 800);
assert.equal(p.events[0].reserved, 40);
fake.tanks[0].vol *= 0.5;
assert.equal(D.demandDay(fake, 'R92'), 100);
D.TRANSFERS.pop();
D.TRANSFERS.push(first);
const base = D.projection(fake, 'R92'), storm = D.projection(fake, 'R92', { closures: [closure] });
close(storm.events[0].rel - base.events[0].rel, 4);
D.TRANSFERS.pop();

// Independent gauges are required. A 10,000 kL nomination never shrinks
// when the receiving space runs out after 9,200 kL.
const short = { ...first, id: 'TEST-SHORT', term: 'PLM', planned: 10000, qty: 9200, state: 'In progress' };
settle(short, now, []);
assert.equal(short.planned, 10000);
assert.equal(short.recv, 9200);
assert.equal(short.shortQty, 800);
const rec = D.cargoReconciliation(short);
assert.ok(rec.review && !rec.complete && rec.missing.includes('meter ticket'));
assert.equal(rec.pct, null);
const measured = D.cargoReconciliation({ ...short, billOfLadingKl: 10000, arrivalKl: 10000, meterTicketKl: 9201, gaugeKl: 9200 });
assert.ok(measured.complete && measured.over);
close(measured.pct, -8);

// Outbound calls contribute to exposure, occupancy and the local-day ledger.
const terminal = D.term('SMB'), baseline = F.dailyDemurrage(terminal);
const out = { ...first, id: 'TEST-OUT', term: terminal.id, berth: terminal.marine[0], voyage: 'X1', type: 'Ship loading',
  marine: false, start: now - 300, arrive: now - 300, state: 'In progress', charter: { laytimeHours: 1, usdPerDay: 24000 } };
D.TRANSFERS.push(out);
const charge = D.demurrage(terminal.id).find(c => c.id === out.id);
close(charge.accrued, 4000);
assert.ok(D.berthOccupancy(terminal).berths[0].pct >= 300 / 1440);
out.state = 'Completed'; out.end = now;
assert.ok(!D.demurrage(terminal.id).some(c => c.id === out.id));
assert.equal(F.dailyDemurrage(terminal), baseline + 4000);
out.charter.excluded = [{ from: now - 120, to: now - 60 }];
assert.equal(F.dailyDemurrage(terminal), baseline + 3000);
const finalCall = D.demurrage(terminal.id, { includeCompleted: true }).find(c => c.id === out.id);
recordAccrual(finalCall);
const archivedCall = () => settlementRows([]).find(r => r.id === out.id);
close(archivedCall().accrued, 3000);
const actor = { name: 'Test supervisor', allowed: true };
const decision = { claimed: 3000, disputed: 500, settled: 2500, note: 'Test document' };
assert.throws(() => recordSettlement(archivedCall(), decision, { allowed: false }));
assert.throws(() => recordSettlement(archivedCall(), { ...decision, disputed: 1500 }, actor));
recordSettlement(archivedCall(), decision, actor);
close(archivedCall().open, 500);
recordSettlement(archivedCall(), { ...decision, claimed: 2500, disputed: 0, note: 'Credit note' }, actor);
close(archivedCall().open, 0);
close(archivedCall().accrued, 3000);
assert.equal(archivedCall().history.length, 2);
D.TRANSFERS.pop();

// The live engine, map and planner share one calendar. Inject a test window
// for this process and verify there is no flow while the berth is closed.
const site = D.term('PLM'), windows = W.berthClosures(site.id), ship = D.TRANSFERS.find(x => x.term === site.id && x.marine && x.state === 'In progress');
const q = ship.qty;
windows.splice(0, windows.length, { from: now, to: now + 10, reason: 'test' });
D.tick(now + 5);
assert.equal(ship.state, 'Paused');
close(ship.qty, q);
D.tick(now + 15);
assert.ok(ship.qty > q && ship.state === 'In progress');
const k = site.tanks[0], kg = k.vol;
k.vol -= 3;
close(D.lossGain(site).kl, statement(site).variance);
k.vol = kg;

// Smoke test every terminal plus the two screen scripts.
for (const t of D.TERMINALS.filter(t => !t.superhub)) {
  assert.ok(D.stockCover(t).every(c => Number.isFinite(c.days) && c.demand > 0));
  assert.ok(D.scheduleFor(t.id).conflicts.every(c => c.to > c.from));
  const history = D.dailyHistory(t, 30);
  D.lossGain(t).series.forEach((r, i) => close(r.v, history[i].lgPct));
}
const yday = D.dailyHistory(site, 2)[0];
assert.ok(archive({ id: 'signed-yesterday', type: 'close.sign', term: site.id, ts: Date.now(), payload: {
  snapshot: { period: 'day', day: yday.day, report: { ...yday, lgKl: -8 }, rows: [{ code: 'R92', dis: 7000 }] }
} }));
assert.equal(D.dailyHistory(site, 2)[0].lgKl, -8);
assert.equal(F.demandStats(site, 'R92').simulatedDays, 27);
close(D.lossGain(site).series.at(-2).v, -800 / (yday.rec + yday.dis));
assert.equal(D.hydrantDetail(D.term('JUA')).aprons.find(a => /Apron A/.test(a.name)).stands.length, 14);
for (const path of ['Transfers.dc.html', 'Scheduling.dc.html']) {
  const src = readFileSync(new URL('../' + path, import.meta.url), 'utf8').split('data-dc-script>')[1].split('</script>')[0];
  new Function(src);
}
console.log('Marine, weather, stock cover, movement ledger and resource checks passed.');
