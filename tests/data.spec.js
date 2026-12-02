// Simulation tests: run the live model in Node (no browser) and check the invariants the screens rely on.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('url'), path = require('path');
const DATA = pathToFileURL(path.resolve(__dirname, '..', 'data.js')).href;
const stub = () => { globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} }; };
async function load(offsetMs = 0, tag = '') { stub(); const real = Date.now; Date.now = () => real() + offsetMs; try { const D = await import(DATA + '?run=' + offsetMs + tag); D.tick(); return D; } finally { Date.now = real; } }

test('no tank starts or runs above its capacity', async () => {
  const D = await load(0, 'cap');
  for (const t of D.TERMINALS) { if (t.superhub) continue; for (const k of t.tanks) expect(k.vol, `${t.id} ${k.id}`).toBeLessThanOrEqual(k.moc + 1); }
});
// each run is checked in its own Node process, so the module is evaluated afresh with that run's clock
const { execFileSync } = require('child_process');
const runSig = offsetMs => execFileSync(process.execPath, ['--input-type=module', '-e', `
  globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
  const real = Date.now; Date.now = () => real() + ${offsetMs};
  const D = await import(${JSON.stringify(DATA)}); D.tick(Math.ceil(D.NOW / 60) * 60 + 120);
  console.log(D.TRANSFERS.filter(x => x.term === 'PLM' && x.vessel).map(x => x.id + x.vessel + x.planned).join('|') + D.term('BOY').tanks.map(k => Math.round(k.vol)).join(','));`]).toString().trim();
test('every run is its own day; the same run is identical everywhere', async () => {
  const a = runSig(0), b = runSig(0), c = runSig(12 * 3600e3);
  expect(a).toBe(b);
  expect(a).not.toBe(c);
});
test('insights figures are well formed', async () => {
  const D = await load(0, 'ins');
  for (const t of D.TERMINALS.filter(t => !t.superhub)) for (const c of D.stockCover(t)) { expect(c.demand).toBeGreaterThan(0); expect(Number.isFinite(c.days)).toBe(true); }
  for (const d of D.demurrage()) { expect(d.accrued).toBeGreaterThanOrEqual(0); expect(d.allowed).toBeGreaterThan(0); }
  for (const t of D.TERMINALS) { const p = D.truckPerformance(t); if (p) expect(p.trucksH).toBeLessThanOrEqual(t.truck * 60 / 23 + 0.01); }
});
test('airports carry their real aprons and the hydrant serves only hydrant aprons', async () => {
  const D = await load(0, 'air');
  for (const id of ['CGK', 'JUA', 'DPS', 'KNO']) { const h = D.hydrantDetail(D.term(id)); expect(h.aprons.length).toBeGreaterThan(1); for (const s of h.stands) if (s.fuel) expect(s.hyd).toBe(true); expect(h.dispUsed).toBeLessThanOrEqual(h.airport.dispensers); }
  expect(D.hydrantDetail(D.term('JUA')).aprons.find(a => /Apron A/.test(a.name)).stands.length).toBe(14);
});
test('the product surfaces no alarms', async () => {
  const D = await load(0, 'al');
  for (const t of D.TERMINALS) expect(D.tsum(t, []).ex.length).toBe(0);
});
// the schematic's modules import each other with version queries, which Node's own loader understands: run it in a child process
test('true site layouts place every modelled tank on the plan without overlaps', async () => {
  const SCH = pathToFileURL(path.resolve(__dirname, '..', 'schematic.js')).href, SIT = pathToFileURL(path.resolve(__dirname, '..', 'sites.js')).href;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    const D = await import(${JSON.stringify(DATA)}), S = await import(${JSON.stringify(SCH)}), { SITES } = await import(${JSON.stringify(SIT)});
    const bad = [];
    for (const id of Object.keys(SITES)) { const t = D.term(id), L = S.layout(D, t, { plan: true }), A = Object.values(L.tanks);
      if (!L.real) bad.push(id + ' not real'); if (A.length !== t.tanks.length) bad.push(id + ' count');
      for (const a of A) { if (!(Number.isFinite(a.cx) && Number.isFinite(a.cy) && a.r > 0)) bad.push(id + a.k.id + ' nan'); if (!(a.cy + a.r <= 404 || a.cy - a.r >= 474)) bad.push(id + a.k.id + ' on rack'); }
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (Math.hypot(A[i].cx - A[j].cx, A[i].cy - A[j].cy) <= A[i].r + A[j].r) bad.push(id + A[i].k.id + '/' + A[j].k.id + ' overlap'); }
    console.log(JSON.stringify(bad));`]).toString().trim();
  expect(JSON.parse(out.split('\n').pop())).toEqual([]);
});
test('every mapped tank is modelled and sized from its real diameter; gantries have the real sheds\' bays', async () => {
  const D = await load(0, 'size');
  for (const id of ['PLM', 'SBY', 'UPG', 'SMB', 'BIK']) {
    const t = D.term(id), sized = t.tanks.filter(k => k.sized);
    expect(sized.length, id).toBeGreaterThan(t.tanks.length / 2);
    for (const k of sized) { expect(k.vol, `${id} ${k.id}`).toBeLessThanOrEqual(k.moc + 1); expect(k.nominal / (Math.PI / 4 * k.diam * k.diam * k.height), `${id} ${k.id} volume vs geometry`).toBeLessThan(1); }
  }
  // modelled tanks are a subset of the site, so they stay within the published capacity
  // every mapped tank is modelled, so the sites add up to their published capacity (within rounding)
  for (const [id, pub] of [['PLM', 324535], ['SBY', 144000], ['SMB', 320000]]) { const cap = D.term(id).tanks.reduce((a, k) => a + k.nominal, 0); expect(Math.abs(cap - pub) / pub, id).toBeLessThan(0.02); }
  expect([D.term('PLM').tanks.length, D.term('SBY').tanks.length, D.term('UPG').tanks.length, D.term('SMB').tanks.length, D.term('BIK').tanks.length]).toEqual([25, 24, 28, 36, 11]);
  expect([D.term('PLM').truck, D.term('SBY').truck, D.term('UPG').truck]).toEqual([30, 11, 14]);
});
