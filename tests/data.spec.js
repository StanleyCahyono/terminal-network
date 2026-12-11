// Simulation tests: run the live model in Node (no browser) and check the invariants the screens rely on.
// Each check runs in its own Node process: the simulation's modules import each other with version queries, which
// Node's own module loader understands, and every process evaluates the model afresh with its own clock.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('url'), path = require('path'), { execFileSync } = require('child_process');
const url = f => JSON.stringify(pathToFileURL(path.resolve(__dirname, '..', f)).href);
// runs `body` (an async function body with D, the data module, in scope) and returns what it returns
const T0 = Date.now(); // one fixed moment for every process in this file, so runs compare exactly
function inNode(body, { offsetMs = 0, mods = '', fixed = false } = {}) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    const real = Date.now; Date.now = ${fixed ? `() => ${T0} + ${offsetMs}` : `() => real() + ${offsetMs}`};
    const D = await import(${url('data.js')}); ${mods}
    const res = await (async () => { ${body} })();
    console.log('\\n@@' + JSON.stringify(res));`], { maxBuffer: 64 << 20 }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('@@') + 2));
}

test('no tank starts or runs above its capacity', () => {
  const over = inNode(`D.tick(); return D.TERMINALS.filter(t => !t.superhub).flatMap(t => t.tanks.filter(k => k.vol > k.moc + 1).map(k => t.id + ' ' + k.id));`);
  expect(over).toEqual([]);
});
const runSig = offsetMs => inNode(`D.tick(Math.ceil(D.NOW / 60) * 60 + 120);
  return D.TRANSFERS.filter(x => x.term === 'PLM' && x.vessel).map(x => x.id + x.vessel + x.planned).join('|') + D.term('BOY').tanks.map(k => Math.round(k.vol)).join(',');`, { offsetMs, fixed: true });
test('every run is its own day; the same run is identical everywhere', () => {
  const a = runSig(0), b = runSig(0), c = runSig(12 * 3600e3);
  expect(a).toBe(b);
  expect(a).not.toBe(c);
});
test('insights figures are well formed', () => {
  const bad = inNode(`D.tick(); const bad = [];
    for (const t of D.TERMINALS.filter(t => !t.superhub)) for (const c of D.stockCover(t)) { if (!(c.demand > 0)) bad.push(t.id + ' demand ' + c.code); if (!Number.isFinite(c.days)) bad.push(t.id + ' days ' + c.code); }
    for (const d of D.demurrage()) { if (!(d.accrued >= 0)) bad.push('accrued'); if (!(d.allowed > 0)) bad.push('allowed'); }
    for (const t of D.TERMINALS) { const p = D.truckPerformance(t); if (p && p.trucksH > t.truck * 60 / 23 + 0.01) bad.push(t.id + ' trucks/h'); }
    return bad;`);
  expect(bad).toEqual([]);
});
test('airports carry their real aprons and the hydrant serves only hydrant aprons', () => {
  const r = inNode(`D.tick(); return { per: ['CGK', 'JUA', 'DPS', 'KNO'].map(id => { const h = D.hydrantDetail(D.term(id)); return { id, aprons: h.aprons.length, offHyd: h.stands.filter(s => s.fuel && !s.hyd).length, over: h.dispUsed > h.airport.dispensers }; }),
    juaA: D.hydrantDetail(D.term('JUA')).aprons.find(a => /Apron A/.test(a.name)).stands.length };`);
  for (const p of r.per) { expect(p.aprons, p.id).toBeGreaterThan(1); expect(p.offHyd, p.id).toBe(0); expect(p.over, p.id).toBe(false); }
  expect(r.juaA).toBe(14);
});
test('shift summaries include every unresolved event exactly once', () => {
  const [actual, expected] = inNode(`return [D.TERMINALS.flatMap(t=>D.tsum(t,[]).ex.map(e=>e.id)).sort(), D.EXCEPTIONS.filter(e=>e.status!=='Resolved').map(e=>e.id).sort()];`);
  expect(actual).toEqual(expected);
});
test('true site layouts place every modelled tank on the plan without overlaps', () => {
  const bad = inNode(`const bad = [];
    for (const id of Object.keys(SITES)) { const t = D.term(id), L = S.layout(D, t, { plan: true }), A = Object.values(L.tanks);
      if (!L.atlas) { bad.push(id + ' missing plan'); continue; }
      if (A.length !== t.tanks.length) bad.push(id + ' count');
      for (const a of A) {
        if (!(Number.isFinite(a.cx) && Number.isFinite(a.cy) && a.r > 0)) bad.push(id + a.k.id + ' nan');
        // Check the rendered paths. Each site now has a different pipe layout.
        for (const {pts} of L.atlas.links) for (let j=1; j<pts.length; j++) {
          const [x,y] = pts[j-1], dx = pts[j][0]-x, dy = pts[j][1]-y;
          const u = Math.max(0, Math.min(1, ((a.cx-x)*dx + (a.cy-y)*dy)/(dx*dx+dy*dy || 1)));
          if (Math.hypot(a.cx-x-u*dx, a.cy-y-u*dy) < a.r - 1e-6) bad.push(id + a.k.id + ' crosses pipe');
        }
      }
      for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (Math.hypot(A[i].cx - A[j].cx, A[i].cy - A[j].cy) <= A[i].r + A[j].r) bad.push(id + A[i].k.id + '/' + A[j].k.id + ' overlap'); }
    return bad;`, { mods: `const S = await import(${url('schematic.js')}), { SITES } = await import(${url('site-fit.js')});` });
  expect(bad).toEqual([]);
});
test('every mapped tank is modelled and sized from its real diameter; gantries have the real sheds\' bays', () => {
  const r = inNode(`D.tick(); const bad = [];
    for (const id of ['PLM', 'SBY', 'UPG', 'SMB', 'BIK']) { const t = D.term(id), sized = t.tanks.filter(k => k.sized);
      if (!(sized.length > t.tanks.length / 2)) bad.push(id + ' few sized');
      for (const k of sized) { if (k.vol > k.moc + 1) bad.push(id + k.id + ' over'); if (!(k.nominal / (Math.PI / 4 * k.diam * k.diam * k.height) < 1)) bad.push(id + k.id + ' volume vs geometry'); } }
    const cap = id => D.term(id).tanks.reduce((a, k) => a + k.nominal, 0);
    return { bad, caps: [cap('PLM'), cap('SBY'), cap('SMB')], counts: ['PLM', 'SBY', 'UPG', 'SMB', 'BIK'].map(id => D.term(id).tanks.length), bays: ['PLM', 'SBY', 'UPG'].map(id => D.term(id).truck) };`);
  expect(r.bad).toEqual([]);
  // every mapped tank is modelled, so the sites add up to their published capacity (within rounding)
  [324535, 144000, 320000].forEach((pub, i) => expect(Math.abs(r.caps[i] - pub) / pub).toBeLessThan(0.02));
  expect(r.counts).toEqual([26, 28, 24, 36, 12]); // Plumpang, Surabaya, Makassar and Biak traced from satellite imagery
  expect(r.bays).toEqual([12, 11, 14]); // Plumpang's published 12 filling points; Surabaya and Makassar as mapped
});
// published truck-loading figures (README, Gantry bays): road-tanker bays and sheds, and the airports' fleets
const PUBLISHED = { PLM: { bays: 12, sheds: 1 }, PNJ: { bays: 6 }, JUA: { dispensers: 7, refuellers: 9 }, DPS: { dispensers: 14, refuellers: 9 } };
test('every gantry matches the published bay and shed counts, and every view draws that many bays', () => {
  const r = inNode(`D.tick(); const out = {};
    for (const t of D.TERMINALS.filter(t => !t.superhub)) { const g = t.truck ? D.gantryBoard(t) : null, A = D.AIRPORTS[t.id];
      out[t.id] = { bays: t.truck, sheds: t.sheds ?? (t.truck ? 1 : 0), geo: t.shedGeo ? t.shedGeo.reduce((a, s) => a + s[5], 0) : null, board: g ? g.bays.length : 0,
        busy: t.busy ?? t.truck, dispensers: A ? A.dispensers : null, refuellers: A ? A.refuellers : null, aviation: /Aviation fuel/.test(t.kind) }; }
    return { out, table: D.GANTRY };`);
  for (const [id, p] of Object.entries(PUBLISHED)) {
    const m = r.out[id];
    for (const k of Object.keys(p)) expect(m[k], `${id} ${k}`).toBe(p[k]);
    for (const k of Object.keys(p)) expect(r.table[id][k], `GANTRY ${id} ${k}`).toBe(p[k]);
    expect(r.table[id].src, `${id} source`).toMatch(/^https:\/\//);
  }
  expect(Object.keys(r.table).sort()).toEqual(Object.keys(PUBLISHED).sort());
  for (const [id, m] of Object.entries(r.out)) {
    if (m.geo != null) expect(m.geo, `${id} sheds add up`).toBe(m.bays);
    expect(m.board, `${id} gantry board`).toBe(m.bays);
    if (m.bays) expect(m.busy, `${id} busy bays`).toBeLessThanOrEqual(m.bays);
    if (m.aviation) expect(m.bays, `${id} loads refuellers and dispensers, not road tankers`).toBe(0);
  }
});
test('the split simulation keeps its public API', () => {
  const keys = inNode(`return Object.keys(D).length;`);
  expect(keys).toBe(99); // + independent cargo reconciliation
   // 82 from the split, the what-if API (4), the action journal (7), the operations models (4) and the published gantry figures (1)
});
test('every product in the catalogue has a full 16-section safety data sheet PDF', () => {
  const r = inNode(`return { codes: sdsDocCodes(D, ALL), all: Object.keys(ALL).length, files: sdsDocCodes(D, ALL).map(c => S.sdsPdf(c)),
    chrome: sdsDocChrome('R92', D, { logo: 'data:image/png;base64,AA' }).header,
    html: ['R92', 'B40', 'MSX-15W40', 'GLC-N2', 'LIOH', 'DI-HDD', 'PAO-6', 'SLOP'].map(c => sdsDocHtml(c, D, { date: '2026-01-01' })) };`,
    { mods: `const { sdsDocHtml, sdsDocCodes, sdsDocChrome } = await import(${url('sds-doc.js')}), S = await import(${url('sds.js')}), { ALL } = await import(${url('sim/catalog.js')} + '?v=42');` });
  expect(r.codes.length).toBe(r.all);
  const fs = require('fs'), missing = r.files.filter(f => { try { return fs.readFileSync(path.resolve(__dirname, '..', decodeURIComponent(f))).subarray(0, 5).toString() !== '%PDF-'; } catch (e) { return true; } });
  expect(missing, 'run node tools/build-sds.mjs').toEqual([]);
  for (const h of r.html) {
    for (let n = 1; n <= 16; n++) expect(h).toContain(`Section ${n}:`);
    expect(h).not.toMatch(/undefined|\[object|>null</); expect(h).not.toMatch(/<img/i); // the body has only drawn pictograms
    expect(h).toContain('Issued for internal reference use only'); expect(h).toMatch(/not issued by the manufacturer/i);
  }
  // every page header carries the red flame logo and the internal-use line
  expect(r.chrome).toContain('<img src="data:image/png;base64,AA"'); expect(r.chrome).toContain('Issued for internal reference use only');
});
