import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initialize, service } from './server.mjs';

const home = mkdtempSync(join(tmpdir(), 'tn-local-pilot-'));
const start = Date.parse('2026-12-11T03:00:00Z');
let now = start, app, url;
const tokens = {};
const startService = async () => { app = service(home, () => now); url = await app.listen(); };
// Some isolated hosts deny even loopback connects. In that case feed the exact server
// handler a request stream and a response recorder, and disclose which transport ran.
let transport = process.env.PILOT_TEST_MEMORY === '1' ? 'in-process' : 'loopback';
async function request(path, init) {
  if (transport === 'loopback') {
    try { return await fetch(url + path, init); }
    catch (e) {
      if (!['EACCES', 'EPERM'].includes(e.cause?.code)) throw e;
      transport = 'in-process';
    }
  }
  const headers = new Headers(init.headers);
  headers.set('host', new URL(url).host);
  const req = Object.assign(Readable.from(init.body ? [Buffer.from(init.body)] : []), {
    method: init.method, headers: Object.fromEntries(headers), url: path,
  });
  let response;
  await app.handle(req, {
    writeHead(status, values) { response = { status, headers: new Headers(values) }; },
    end(json) { response.json = async () => JSON.parse(json); },
  });
  return response;
}
async function call(id, site, route, body, key, headers = {}, method = body ? 'POST' : 'GET') {
  const response = await request('/v1/sites/' + site + '/' + route, {
    method, headers: {
      ...(tokens[id] ? { Authorization: 'Bearer ' + tokens[id] } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
      'Content-Type': 'application/json', ...headers,
    }, body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  return { status: response.status, data: await response.json() };
}
const operator = 'operator-a', reviewer = 'reviewer-a', A = 'DEMO-A', B = 'DEMO-B';
const get = (site = A, actor = operator) => call(actor, site, 'observations');
const decide = (body, key, actor = operator, site = A) => call(actor, site, 'decisions', body, key);
try {
  for (const a of initialize(home, start)) tokens[a.id] = a.token;
  const access = readFileSync(join(home, 'access.json'), 'utf8');
  assert.ok(!Object.values(tokens).some(t => access.includes(t)));
  assert.throws(() => initialize(home), /EEXIST/);
  await startService();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal((await get(A, 'missing')).status, 401);
  assert.equal((await get(B)).status, 403);
  assert.equal((await call(operator, A, 'observations', null, null, { Origin: 'http://example.invalid' })).status, 403);
  assert.equal((await call(operator, A, 'journal', null, null, {}, 'DELETE')).status, 405);
  const obs = (await get()).data;
  assert.equal(obs.ageSeconds, 0); assert.equal(obs.status, 'fresh');
  assert.equal(obs.cases[0].version, 0);
  const stale = (await get(B, 'reader-b')).data;
  assert.equal(stale.status, 'stale');
  const first = { caseId: obs.cases[0].id, expectedVersion: 0, observationId: obs.id, action: 'hold', reason: 'variance' };
  assert.equal((await decide(first, 'missing-test', 'reader-b', B)).status, 403);
  assert.equal((await decide(first, 'site-test', operator, B)).status, 403);
  assert.equal((await decide(first)).status, 400);
  assert.equal((await decide({ ...first, extra: true }, 'extra-fields')).status, 400);
  assert.equal((await decide({ ...first, observationId: 'old' }, 'wrong-snapshot')).status, 409);
  assert.equal((await decide({ ...first, caseId: 'MISSING' }, 'wrong-asset')).status, 404);
  const [p, q] = await Promise.all([decide(first, 'repeat-key'), decide(first, 'repeat-key')]);
  assert.deepEqual([p.status, q.status].sort(), [200, 201]);
  assert.deepEqual(p.data.event, q.data.event);
  assert.equal(p.data.event.version, 1);
  assert.equal((await decide({ ...first, reason: 'awaiting-records' }, 'repeat-key')).status, 409);
  assert.equal((await decide(first, 'different-key')).data.currentVersion, 1);
  const close = { ...first, expectedVersion: 1, action: 'close-review', reason: 'records-reviewed' };
  assert.equal((await decide(close, 'close-test')).status, 403);
  now = start + 900000;
  assert.equal((await get()).data.status, 'stale');
  assert.equal((await decide(close, 'close-test', reviewer)).status, 409);
  assert.equal((await decide(first, 'repeat-key')).status, 200);
  assert.equal((await call('reader-b', B, 'journal')).data.events.length, 0);
  assert.equal((await call(operator, B, 'weekly')).status, 403);
  const report = (await call(operator, A, 'weekly')).data;
  assert.equal(report.routes.length, 2); assert.equal(report.excluded.length, 1);
  assert.deepEqual(report.combined.change, {
    servicePoints: 0, outageRouteMinutes: -35, p90GateMinutes: -4, gainKL: -0.02,
    lossKL: -0.03, unnettedVarianceKL: -0.05, costPerAcceptedKLIDR: 456.47,
  });
  assert.equal(report.combined.baseline.servicePct, 85);
  assert.equal(report.combined.baseline.unnettedVarianceKL, 0.24);
  assert.equal(report.combined.baseline.p90GateMinutes, 102);
  assert.equal(report.combined.trial.costPerAcceptedKLIDR, 50955.41);
  assert.equal(report.routes[1].change.servicePoints, -10);
  await app.close(); app = null;
  await startService();
  assert.equal((await get()).data.status, 'stale');
  assert.equal((await get()).data.cases[0].version, 1);
  assert.equal((await decide(first, 'repeat-key')).status, 200);
  writeFileSync(join(home, 'sample.json'), JSON.stringify({ capturedMs: now + 10000 }));
  assert.equal((await get()).data.status, 'clock-error');
  writeFileSync(join(home, 'sample.json'), JSON.stringify({ capturedMs: now }));
  assert.equal((await decide(close, 'close-test', reviewer)).status, 409);
  close.observationId = (await get()).data.id;
  assert.equal((await decide(close, 'close-test', reviewer)).status, 201);
  assert.equal((await get()).data.cases[0].version, 2);
  const second = { ...first, observationId: close.observationId, caseId: obs.cases[1].id };
  const conflict = await Promise.all([decide(second, 'entry-one', reviewer), decide(second, 'entry-two', reviewer)]);
  assert.deepEqual(conflict.map(x => x.status).sort(), [201, 409]);
  assert.equal((await decide({ ...close, caseId: second.caseId }, 'same-reviewer', reviewer)).status, 403);
  const events = (await call(operator, A, 'journal')).data.events;
  assert.equal(events.length, 3); assert.ok(events.every(x => x.site === A && !x.requestKey && !x.fingerprint));
  const db = new DatabaseSync(join(home, 'decisions.sqlite'));
  try {
    assert.throws(() => db.exec('DELETE FROM events'), /append only/);
    assert.throws(() => db.exec("UPDATE events SET role='other'"), /append only/);
  } finally { db.close(); }
  console.log('Local pilot passed (' + transport + ') · scoped read/write, independent review, stale and future samples, concurrent retries, durable journal, matched-route measures');
} finally {
  if (app) await app.close();
  rmSync(home, { recursive: true, force: true });
}
