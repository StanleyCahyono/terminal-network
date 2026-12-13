// The living network map (sim/world.js): ships on the sea lanes, fuel stations and road tankers, day and night, and the
// weather. Model invariants run in Node (one process per check, as in data.spec.js); the screens are checked in the
// browser: ships under way on the console map and their voyage card, the Fuel stations panel, the weather preset in the
// what-if planner, and ships and stations on the phone.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('url'), path = require('path'), { execFileSync } = require('child_process');
const H = require('./helpers');
const { onLand } = require('../tools/land.cjs');
const href = (f, q = '') => JSON.stringify(pathToFileURL(path.resolve(__dirname, '..', f)).href + q);
const T0 = Date.now();
// runs `body` with D (data.js), W (sim/world.js, the same module instances) and G (sim/world-geo.js) in scope
function inNode(body, { offsetMs = 0, fixed = true } = {}) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    const real = Date.now; Date.now = ${fixed ? `() => ${T0} + ${offsetMs}` : `() => real() + ${offsetMs}`};
    const D = await import(${href('data.js')}); D.tick();
    const W = await import(${href('sim/world.js', '?v=42')}), G = await import(${href('sim/world-geo.js', '?v=42')});
    const res = await (async () => { ${body} })();
    console.log('\\n@@' + JSON.stringify(res));`], { maxBuffer: 64 << 20 }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('@@') + 2));
}
const pairs = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
// points every `step` degrees along a polyline
const sample = (pts, step) => { const o = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } o.push(pts[pts.length - 1]); return o; };

test('sea lanes keep to the sea; roads and fuel stations are on land', () => {
  const { SEA, ROADS, T } = inNode(`return { SEA: G.SEA, ROADS: G.ROADS, T: Object.fromEntries(D.TERMINALS.map(t => [t.id, [t.lon, t.lat, t.truck]])) };`);
  const wet = Object.entries(SEA.routes).flatMap(([k, f]) => sample(pairs(f), 0.03).filter(([lo, la]) => onLand(lo, la)).map(p => k + ' ' + p.map(x => x.toFixed(2)).join(',')));
  expect(wet).toEqual([]);
  expect(Object.keys(SEA.routes).length).toBeGreaterThan(20);
  const dry = [], counts = {};
  for (const [id, g] of Object.entries(ROADS)) {
    counts[id] = g.stations.length;
    g.stations.forEach(s => { if (!onLand(s[0], s[1])) dry.push(id + ' station ' + s[4]); });
    // a road starts at its (waterside) terminal; away from the terminal every point is on land
    g.roads.forEach(([from, at, town, f]) => sample(pairs(f), 0.02).forEach(([lo, la]) => { if (Math.hypot(lo - T[id][0], la - T[id][1]) > 0.12 && !onLand(lo, la)) dry.push(id + ' road to ' + town); }));
  }
  expect([...new Set(dry)]).toEqual([]);
  // 12 to 40 stations per fuel terminal, more where the gantry has more bays; none at the superhub or the airports
  for (const [id, n] of Object.entries(counts)) { expect(n).toBeGreaterThanOrEqual(12); expect(n).toBeLessThanOrEqual(40); }
  expect(Object.keys(counts).sort()).toEqual(["BIK","BJM","BOY","DUM","LHW","MDN","MEU","MLG","NBX","PLJ","PLM","PNJ","SBY","SMG","TGR","TJW","UJB","UPG","VPK"]);
  expect(counts.PLM).toBeGreaterThan(counts.BIK);
});

const sig = offsetMs => inNode(`const V = W.voyages(D.NOW), N = W.stationNetwork(D.NOW);
  return V.map(v => v.id + v.vessel + (v.pos ? v.pos.map(x => x.toFixed(3)).join(',') : '-')).join('|') + '#' + N.lowest.slice(0, 5).map(s => s.id + s.stock).join(',') + '#' + W.weather('UPG', D.NOW).text + W.berthClosures('UPG').length;`, { offsetMs });
test('the living map is the same everywhere for a run and new for the next run', () => {
  const a = sig(0), b = sig(0), c = sig(12 * 3600e3);
  expect(a).toBe(b);
  expect(a).not.toBe(c);
});

test('ships: tied to the transfers, at sea, heading somewhere, due within two days', () => {
  const r = inNode(`const V = W.voyages(D.NOW);
    return { NOW: D.NOW, V: V.map(v => ({ id: v.id, tr: v.tr, kind: v.kind, atSea: v.atSea, pos: v.pos, hdg: v.hdg, speed: v.speedNow, progress: v.progress, eta: v.eta, etaAt: v.etaAt, term: v.term, vessel: v.vessel, closure: !!v.closure, closureText: v.closureText,
      trOk: !v.tr || D.TRANSFERS.some(x => x.id === v.tr && x.vessel === v.vessel && x.term === v.term) })),
      card: (() => { const v = V.find(x => x.atSea && x.tr); return v ? W.voyage(v.id, D.NOW) && W.voyageFor(v.tr, D.NOW).id === v.id : false; })() };`);
  const sea = r.V.filter(v => v.atSea);
  expect(sea.length).toBeGreaterThan(10);
  expect(r.V.filter(v => !v.trOk)).toEqual([]);
  expect(r.card).toBe(true);
  for (const v of sea) {
    // river berths (IT Palembang sits 75 km up the Musi) are reached through an estuary the coastline data counts as land
    const river = v.term === 'PLJ' && Math.hypot(v.pos[0] - 104.83, v.pos[1] + 3.0) < 0.85;
    if (!river) expect(onLand(v.pos[0], v.pos[1]), v.vessel + ' at ' + v.pos).toBe(false);
    expect(v.hdg).toBeGreaterThanOrEqual(0); expect(v.hdg).toBeLessThan(360);
    expect(v.speed).toBeGreaterThanOrEqual(10); expect(v.speed).toBeLessThanOrEqual(14);
    expect(v.progress).toBeGreaterThanOrEqual(0); expect(v.progress).toBeLessThanOrEqual(1);
    expect(v.etaAt).toBeGreaterThan(r.NOW - 1);
    if (v.closure) expect(v.closureText).toMatch(/closed for weather/);
  }
  // inbound ships tied to a transfer are due within 48 hours
  expect(r.V.filter(v => v.kind === 'inbound' && v.tr && v.eta - r.NOW > 2880)).toEqual([]);
  // every kind of ship shows up: alongside, inbound and sailing away
  for (const k of ['alongside', 'inbound', 'departing']) expect(r.V.some(v => v.kind === k), k).toBe(true);
});

test('station stock follows sales and completed unloads; planned loads have no physical effect', () => {
  const r = inNode(`const out = [];
    for (const id of W.STATION_TERMS) {
      const S = W.stationState(id, D.NOW);
      for (const s of S.stations) {
        if (!s.last) continue;
        const at = t => W.stationState(id,t).stations.find(x => x.id === s.id).grades.find(x=>x.code === s.last.code).stock;
        const {gateAt,acceptAt,acceptedKL} = s.last;
        out.push({ id: s.id, kl: acceptedKL, gate: at(gateAt), before: at(acceptAt - 0.01), after: at(acceptAt + 0.01), lag: acceptAt-gateAt });
      }
    }
    const S0 = W.stationState('PLM', D.NOW), S1 = W.stationState('PLM', D.NOW + 30);
    const quiet = S0.stations.filter(s => !s.next || s.next.acceptAt > D.NOW + 30), net = W.stationNetwork();
    const planned = net.terms.flatMap(x => x.appointments.filter(a=>!a.confirmed));
    return { out, falls: quiet.every(s => S1.stations.find(x => x.id === s.id).stock <= s.stock + 0.05),
      quiet: quiet.length, trucks: W.trucks('PLM', D.NOW).length, n: net.n, provisional: planned.length,
      clean: planned.every(x => x.acceptedKL === 0 && !x.ticket && !x.onRoad) };`);
  expect(r.out.length).toBeGreaterThan(20);
  const bad = r.out.filter(x => x.lag < 34.99 || x.before > x.gate + 1e-5 || Math.abs(x.after - x.before - x.kl) > 0.01);
  expect(bad).toEqual([]);
  expect(r.quiet).toBeGreaterThan(5); expect(r.falls).toBe(true);
  expect(r.trucks).toBeGreaterThan(5);
  expect(r.n).toBeGreaterThan(150); expect(r.provisional).toBeGreaterThan(0); expect(r.clean).toBe(true);
});

test('weather closes berths above the limits, and the what-if planner can apply it', () => {
  const r = inNode(`const ids = D.TERMINALS.filter(t => t.marine && t.marine.length).map(t => t.id), win = [];
    ids.forEach(id => W.berthClosures(id).forEach(c => { const m = W.weather(id, (c.from + c.to) / 2), before = W.weather(id, c.from - 30); win.push({ id, closed: !!m.closed, wind: m.wind, wave: m.wave, beforeClosed: !!before.closed }); }));
    const front = D.scenarioPresets().find(p => p.id === 'front'), res = D.runScenario(front.events);
    const ev = { type: 'weather', term: 'SBY', hours: 24 };
    return { win, limits: W.WX_LIMITS, keys: Object.keys(D).length, types: D.SCENARIO_TYPES.map(t => t.type), front: front.events.length, worse: res.summary.worse, text: D.describeEvent(ev), one: D.runScenario([ev]).summary.worse, nowx: D.runScenario([{ ...ev, hours: 0 }]).summary.worse,
      dl: ['PLM', 'BIK'].map(id => W.daylight(id, D.NOW).phase), sun: W.sunAt(D.NOW) };`);
  expect(r.win.length).toBeGreaterThan(0); // every run's storm passes one marine terminal
  for (const w of r.win) { expect(w.closed).toBe(true); expect(w.wind >= r.limits.wind - 1 || w.wave >= r.limits.wave - 0.05).toBe(true); expect(w.beforeClosed).toBe(false); }
  expect(r.types).toContain('weather');
  expect(r.front).toBeGreaterThan(2);
  expect(r.worse).toBeGreaterThan(0);
  expect(r.one).toBeGreaterThan(0); expect(r.nowx).toBe(0);
  expect(r.text).toBe('Wind and waves close IT Surabaya berths for 24 h');
  expect(r.keys).toBe(99); // data.js includes cargo reconciliation. The map API remains a direct import.
  for (const p of r.dl) expect(['Day', 'Dawn', 'Dusk', 'Night']).toContain(p);
  expect(Math.abs(r.sun.lat)).toBeLessThan(23.5);
});

// ── screens ──
test('console map: ships under way, the weather in the map card, and the voyage card', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'section[aria-label="Network map"]');
  await expect(page.locator('section[aria-label="Network map"] .nm3d canvas')).toBeVisible({ timeout: 20000 });
  await expect.poll(async () => +(await page.locator('.nm3d').getAttribute('data-ships') || 0), { timeout: 15000 }).toBeGreaterThan(5);
  // the map card shows the weather at the terminal
  await expect(page.locator('.nm-card .nm-wx')).toContainText(/Weather · [NESW]+ \d+ kn · waves/);
  // a ship picked on the map (the map fires the same event for a click on a ship) opens its voyage card
  const v = await page.evaluate(async () => { const W = await import('/sim/world.js?v=42'), D = await import('/data.js?v=42'); const x = W.voyages(D.NOW).find(y => y.atSea && y.tr && y.code); return { id: x.id, vessel: x.vessel }; });
  await page.locator('section[aria-label="Network map"] .nm3d').evaluate((el, id) => el.parentElement.dispatchEvent(new CustomEvent('terminalselect', { detail: 'ship:' + id })), v.id);
  const card = page.locator('.nm-voyage');
  await expect(card).toContainText(v.vessel);
  await expect(card).toContainText(/ETA/); await expect(card).toContainText(/nm to go/); await expect(card).toContainText('Cargo');
  await expect(card.getByRole('progressbar')).toBeAttached();
  await card.getByRole('button', { name: 'Open transfer' }).click();
  await expect(page.locator('section[aria-label="Network map"]')).toHaveCount(0); // went to the transfers screen
  expect(errs).toEqual([]);
});
test('Fuel stations panel: per terminal, lowest stock, and a station focused on the map', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'light', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'section[aria-label="Fuel stations"]');
  const panel = page.locator('section[aria-label="Fuel stations"]');
  await expect(panel.locator('button[role="row"]')).toHaveCount(19, { timeout: 15000 });
  await expect(panel).toContainText(/\d+ stations supplied by road from 19 fuel terminals/);
  await expect(panel.locator('.nm-st-row')).toHaveCount(6);
  const first = await panel.locator('.nm-st-row').first().locator('span').first().innerText();
  await expect(page.locator('section[aria-label="Network map"] .nm3d canvas')).toBeVisible({ timeout: 20000 });
  await panel.locator('.nm-st-row').first().click();
  const card = page.locator('.nm-station');
  await expect(card).toContainText(first); await expect(card).toContainText('days'); await expect(card).toContainText('Next delivery');
  await card.getByRole('button', { name: 'Close and show the terminal again' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('section[aria-label="Network map"] .nm-card')).toContainText('Integrated Terminal Jakarta');
  expect(errs).toEqual([]);
});
test('what if: the storm front closes the Java Sea berths and changes the picture', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'whatif', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, '.wf');
  await page.getByRole('button', { name: /Storm front over the Java Sea/ }).click();
  await expect(page.locator('.wf-tbl tbody tr').first()).toBeVisible();
  await expect(page.getByText(/Wind and waves close/).first()).toBeVisible();
  // the weather type is in the event form too
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.selectOption('#wf-type', 'weather');
  await page.getByRole('button', { name: '18 h' }).click(); await page.getByRole('button', { name: 'Add to scenario' }).click();
  await expect(page.locator('.wf-ev')).toHaveCount(1);
  await expect(page.locator('.wf-ev')).toContainText(/Wind and waves close .* berths for 18 h/);
  expect(errs).toEqual([]);
});
test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('the phone map shows ships under way and opens a voyage; the stations screen lists the lowest', async ({ page, context }) => {
    await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
    await page.goto('/app/#/home/map~all');
    await expect(page.locator('.nm-ship.sea').first()).toBeAttached({ timeout: 15000 });
    expect(await page.locator('.nm-ship.sea').count()).toBeGreaterThan(5);
    await page.locator('.nm-hit[data-voyage]').first().dispatchEvent('click');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toContainText(/planned times|nominated/); await expect(sheet).toContainText('Due');
    await page.goto('/app/#/home/stations');
    await expect(page.getByRole('heading', { name: 'Fuel stations' })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Lowest stock', { exact: true })).toBeVisible();
    // a station opens the map focused on it, with the stations drawn around it
    await page.locator('.row.press', { hasText: /^SPBU/ }).first().click();
    await expect(page).toHaveURL(/map~stn/);
    await expect(page.locator('.nm-st-on')).toBeAttached({ timeout: 15000 });
    expect(await page.locator('.nm-st').count()).toBeGreaterThan(3);
    expect(errs).toEqual([]);
  });
});
