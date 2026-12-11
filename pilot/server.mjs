// Run on an operator's own workstation only. This process never serves the static console.
import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sites, observe, weekly } from './source.mjs';

const repo = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const digest = token => createHash('sha256').update(token).digest();
const inRepo = path => {
  const tail = relative(repo, path);
  return !isAbsolute(tail) && tail !== '..' && !tail.startsWith('..' + sep);
};
function privateDir(home, create = false) {
  if (inRepo(resolve(home))) throw Error('Use a private directory outside the project');
  if (create) mkdirSync(home, { recursive: true, mode: 0o700 });
  const dir = realpathSync(home);
  if (inRepo(dir)) throw Error('Use a private directory outside the project');
  return dir;
}
export function initialize(home, now = Date.now()) {
  const dir = privateDir(home, true);
  const identities = [
    ['operator-a', 'operator', ['DEMO-A']],
    ['reviewer-a', 'reviewer', ['DEMO-A']],
    ['reader-b', 'reader', ['DEMO-B']],
    ['reviewer-b', 'reviewer', ['DEMO-B']],
  ].map(([id, role, scope]) => ({ id, role, scope, token: randomBytes(32).toString('hex') }));
  const access = identities.map(({ token, ...details }) => ({ ...details, hash: digest(token).toString('hex') }));
  const opts = { mode: 0o600, flag: 'wx' };
  writeFileSync(join(dir, 'access.json'), JSON.stringify(access), opts);
  writeFileSync(join(dir, 'sample.json'), JSON.stringify({ capturedMs: now }), opts);
  return identities;
}
function identify(access, header) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(header || '');
  if (!m) return null;
  const hash = digest(m[1]);
  return access.find(a => timingSafeEqual(Buffer.from(a.hash, 'hex'), hash));
}
const rights = {
  operator: ['acknowledge', 'hold'],
  reviewer: ['acknowledge', 'hold', 'close-review'],
  reader: [],
};
const reasons = ['variance', 'delivery-delay', 'awaiting-records', 'records-reviewed'];
function problem(status, error, details = {}) {
  throw Object.assign(Error(error), { status, details });
}
const reply = (res, code, data) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(data));
};
async function parseDecision(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') problem(415, 'Expected JSON');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4096) problem(413, 'Payload too large');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { problem(400, 'Malformed JSON'); }
  if (!body || Object.keys(body).sort().join(',') !== 'action,caseId,expectedVersion,observationId,reason' ||
      !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0 ||
      typeof body.action !== 'string' || typeof body.caseId !== 'string' ||
      typeof body.observationId !== 'string' || !reasons.includes(body.reason)) problem(400, 'Invalid decision');
  return body;
}

function journal(dir) {
  const db = new DatabaseSync(join(dir, 'decisions.sqlite'));
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS events (
      sequence INTEGER PRIMARY KEY, site TEXT NOT NULL, caseId TEXT NOT NULL, version INTEGER NOT NULL,
      actor TEXT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
      observationId TEXT NOT NULL, observationStatus TEXT NOT NULL, recordedAt TEXT NOT NULL,
      requestKey TEXT NOT NULL, fingerprint TEXT NOT NULL,
      UNIQUE(site, caseId, version), UNIQUE(site, actor, requestKey)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS no_event_update BEFORE UPDATE ON events
      BEGIN SELECT RAISE(ABORT, 'append only'); END;
    CREATE TRIGGER IF NOT EXISTS no_event_delete BEFORE DELETE ON events
      BEGIN SELECT RAISE(ABORT, 'append only'); END;
  `);
  const fields = 'sequence,site,caseId,version,actor,role,action,reason,observationId,observationStatus,recordedAt';
  const list = db.prepare('SELECT ' + fields + ' FROM events WHERE site=? ORDER BY sequence');
  const last = db.prepare('SELECT version, action, actor FROM events WHERE site=? AND caseId=? ORDER BY version DESC LIMIT 1');
  const prior = db.prepare('SELECT ' + fields + ',fingerprint FROM events WHERE site=? AND actor=? AND requestKey=?');
  const insert = db.prepare(`INSERT INTO events
    (site,caseId,version,actor,role,action,reason,observationId,observationStatus,recordedAt,requestKey,fingerprint)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING ` + fields);
  function append(site, user, key, body, now) {
    const { caseId, expectedVersion, action, reason, observationId } = body;
    if (!rights[user.role]?.includes(action)) problem(403, 'Decision outside role');
    if (!key || !/^[a-zA-Z0-9_-]{8,96}$/.test(key)) problem(400, 'Provide an Idempotency-Key');
    const fingerprint = digest(JSON.stringify([caseId, expectedVersion, action, reason, observationId])).toString('hex');
    db.exec('BEGIN IMMEDIATE');
    try {
      const found = prior.get(site, user.id, key);
      if (found) {
        if (found.fingerprint !== fingerprint) problem(409, 'Idempotency key used for a different decision');
        delete found.fingerprint;
        db.exec('COMMIT');
        return { replayed: true, event: found };
      }
      const sample = observe(dir, site, now);
      if (!sample.cases.some(c => c.id === caseId)) problem(404, 'Unknown case');
      if (sample.id !== observationId) problem(409, 'Observation changed');
      const current = last.get(site, caseId), version = current?.version ?? 0;
      if (expectedVersion !== version) problem(409, 'Version conflict', { currentVersion: version });
      if (action === 'close-review') {
        if (sample.status !== 'fresh') problem(409, 'Fresh observation required');
        if (!current || current.action === 'close-review' || reason !== 'records-reviewed') problem(409, 'Open review and reviewed records required');
        if (current.actor === user.id) problem(403, 'Independent reviewer required');
      } else if (reason === 'records-reviewed') problem(400, 'Reason reserved for review closure');
      const event = insert.get(site, caseId, version + 1, user.id, user.role, action, reason, sample.id,
        sample.status, new Date(now).toISOString(), key, fingerprint);
      db.exec('COMMIT');
      return { replayed: false, event };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return { list: site => list.all(site), current: (site, id) => last.get(site, id), append, close: () => db.close() };
}

export function service(home, clock = Date.now) {
  const dir = privateDir(home);
  const access = JSON.parse(readFileSync(join(dir, 'access.json'), 'utf8'));
  const log = journal(dir);
  async function handle(req, res) {
    try {
      if (req.headers.host !== '127.0.0.1:' + server.address().port ||
          req.headers.origin || req.headers['sec-fetch-site']) problem(403, 'Local API clients only');
      const actor = identify(access, req.headers.authorization);
      if (!actor) problem(401, 'Access required');
      const match = /^\/v1\/sites\/(DEMO-[AB])\/(observations|weekly|journal|decisions)$/.exec(req.url);
      if (!match) problem(404, 'Unknown route');
      const [, site, route] = match;
      if (!sites.includes(site) || !actor.scope.includes(site)) problem(403, 'Outside site scope');
      if (req.method === 'GET') {
        if (route === 'weekly') return reply(res, 200, weekly(site));
        if (route === 'journal') return reply(res, 200, { site, events: log.list(site) });
        if (route === 'observations') {
          const sample = observe(dir, site, clock());
          for (const c of sample.cases) {
            const last = log.current(site, c.id);
            c.version = last?.version || 0; c.lastAction = last?.action || null;
          }
          return reply(res, 200, sample);
        }
      }
      if (req.method === 'POST' && route === 'decisions') {
        const body = await parseDecision(req);
        const result = log.append(site, actor, req.headers['idempotency-key'], body, clock());
        return reply(res, result.replayed ? 200 : 201, result);
      }
      problem(405, 'Method not allowed');
    } catch (e) {
      if (!res.headersSent) reply(res, e.status || 500, e.status ? { error: e.message, ...e.details } : { error: 'Pilot unavailable' });
    }
  }
  const server = createServer(handle);
  server.requestTimeout = 10000;
  server.headersTimeout = 8000;
  server.on('close', log.close);
  return {
    handle,
    listen: (port = 0) => new Promise((ok, fail) => {
      server.once('error', fail);
      server.listen(port, '127.0.0.1', () => ok('http://127.0.0.1:' + server.address().port));
    }),
    close: () => new Promise(ok => server.close(ok)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const home = process.env.PILOT_HOME || join(homedir(), '.terminal-network-pilot');
  if (process.argv[2] === 'init') {
    console.log('One-time local demo access. Keep these values private.');
    for (const a of initialize(home)) console.log(a.id, a.token);
  } else if (process.argv[2] === 'sample') {
    const dir = privateDir(home);
    writeFileSync(join(dir, 'sample.json'), JSON.stringify({ capturedMs: Date.now() }), { mode: 0o600 });
    console.log('New synthetic observation recorded.');
  } else {
    const app = service(home);
    console.log('Synthetic review pilot listening on', await app.listen(4786));
    process.once('SIGINT', async () => { await app.close(); process.exit(0); });
  }
}
