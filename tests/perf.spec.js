// Performance (money, equipment and safety, energy and emissions) and quality trends: model invariants in Node,
// then the console page, the Trends view of the Quality page and the phone screens in the browser.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('url'), path = require('path'), { execFileSync } = require('child_process');
const H = require('./helpers');
const url = f => JSON.stringify(pathToFileURL(path.resolve(__dirname, '..', f)).href);
function inNode(body) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    const D = await import(${url('data.js')}); const P = await import(${url('sim/perf.js')} + '?v=1');
    const res = await (async () => { ${body} })();
    console.log('\\n@@' + JSON.stringify(res));`], { maxBuffer: 64 << 20 }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('@@') + 2));
}

test('performance model: every figure is finite', () => {
  const bad = inNode(`D.tick(); const bad = [];
    const fin = (v, w) => { if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(w); };
    const walk = (o, w, depth = 0) => { if (depth > 4 || o == null) return; if (typeof o === 'number') return fin(o, w); if (Array.isArray(o)) return o.forEach((x, i) => walk(x, w + '[' + i + ']', depth + 1));
      if (typeof o === 'object') for (const k in o) if (k !== 't' && k !== 'wo' && k !== 'due' && k !== 'now' && k !== 'ltiMin') walk(o[k], w + '.' + k, depth + 1); };
    for (const days of [30, 90]) { const M = P.moneyModel(days); walk(M.tot, 'money.tot'); walk(M.net, 'money.net'); walk(M.value, 'money.value'); M.terms.forEach(x => walk({ margin: x.margin, fees: x.fees, perKl: x.perKl, value: x.value.usd }, 'money.' + x.t.id));
      const E = P.energyModel(days); walk(E.tot, 'energy.tot'); walk(E.net, 'energy.net'); E.terms.forEach(x => walk({ perKl: x.perKl, co2: x.co2, kwh: x.kwh, vru: x.vru }, 'energy.' + x.t.id)); }
    const Q = P.equipmentModel(); Q.pumps.forEach(p => walk({ week: p.week, hours: p.hours, hist: p.hist.map(x => x.v) }, 'pump.' + p.term + p.id));
    Q.meters.forEach(m => walk({ factor: m.factor, drift: m.drift, pts: m.pts.map(x => x.f) }, 'meter.' + m.term + m.id));
    Q.tanks.forEach(k => walk({ e: k.extDue, i: k.intDue }, 'tank.' + k.term + k.id)); Q.near.forEach(n => fin(n.ltiDays, 'lti.' + n.t.id));
    for (const code of D.PRODUCTS.map(p => p.code)) P.priceHistory(code, 90).forEach(r => walk(r, 'price.' + code));
    return bad.slice(0, 10);`);
  expect(bad).toEqual([]);
});

test('stock value is the sum of volume times price, and the network is the sum of its terminals', () => {
  const r = inNode(`D.tick(); const out = [];
    for (const t of D.TERMINALS) { const v = P.stockValue(t); let s = 0;
      for (const k of t.tanks) { const vol = Math.max(0, k.vol || 0); if (vol) s += vol * P.priceUsdKl(k.code, P.today(t.tz)); }
      if (Math.abs(s - v.usd) > 1e-6 * Math.max(1, s)) out.push(t.id + ' ' + s + ' vs ' + v.usd);
      if (Math.abs(v.idr - v.usd * v.fx) > 1) out.push(t.id + ' idr'); }
    const M = P.moneyModel(30), net = D.TERMINALS.reduce((a, t) => a + P.stockValue(t).usd, 0);
    if (Math.abs(M.value.usd - net) > 1) out.push('network ' + M.value.usd + ' vs ' + net);
    const one = P.moneyModel(30, ['PLM']); if (one.terms.length !== 1 || one.terms[0].t.id !== 'PLM') out.push('scope');
    return { out, usd: M.value.usd };`);
  expect(r.out).toEqual([]);
  expect(r.usd).toBeGreaterThan(1e8);
});

test('quality trends: control limits are ordered, flags point at real batches, and something drifts', () => {
  const r = inNode(`D.tick(); const Q = P.qualityModel(), bad = []; let props = 0;
    for (const s of Q.series) for (const p of s.props) { props++;
      if (p.pts.length < 2) continue;
      if (!(p.lcl < p.mean && p.mean < p.ucl)) bad.push(s.id + ' ' + p.k + ' limits');
      if (!(p.sigma > 0) || !Number.isFinite(p.sigma)) bad.push(s.id + ' ' + p.k + ' sigma');
      if (p.spec.lo != null && p.spec.hi != null && !(p.spec.lo < p.spec.hi)) bad.push(s.id + ' spec');
      for (const f of p.flags) { const v = p.pts[f.i] && p.pts[f.i].v; if (v == null) bad.push(s.id + ' flag index'); else if (f.rule === 'beyond' && !(v > p.ucl || v < p.lcl)) bad.push(s.id + ' ' + p.k + ' beyond'); }
      for (const i of p.outSpec) { const v = p.pts[i].v; if (!((p.spec.lo != null && v < p.spec.lo) || (p.spec.hi != null && v > p.spec.hi))) bad.push(s.id + ' outspec'); }
      for (let i = 1; i < p.pts.length; i++) if (p.pts[i].at < p.pts[i - 1].at) bad.push(s.id + ' order'); }
    const terms = new Set(Q.series.map(s => s.term));
    return { bad: bad.slice(0, 10), props, drifting: Q.drifting.length, series: Q.series.length, terms: terms.size, sites: D.TERMINALS.length, live: Q.series.some(s => s.props.some(p => p.pts.some(x => x.live))) };`);
  expect(r.bad).toEqual([]);
  expect(r.drifting).toBeGreaterThan(0);
  expect(r.drifting).toBeLessThan(r.series / 2);
  expect(r.terms).toBe(r.sites); // every terminal and the superhub
  expect(r.live).toBe(true);
});

async function expectFuelRate(page) {
  await expect(page.getByText('Gross fuel fee', { exact: true })).toBeVisible();
  await expect(page.getByText(/^\$(1\.[5-9]\d|2\.00)\/kL$/)).toBeVisible();
  await expect(page.getByText('$1.50–$2.00/kL by agreement · weighted by volume')).toBeVisible();
}

async function expectNetworkFees(page) {
  await expectFuelRate(page);
  for (const label of ['Fuel throughput', 'Minimum charges', 'Storage', 'Hub tolls', 'Total service fees']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
}

test.describe('console', () => {
  test.beforeEach(async ({ context, page }) => { await H.vendorReact(context); await H.signIn(page); });

  test('Performance and CSV separate gross fuel fees from other service charges', async ({ page, context }) => {
    const errs = H.errors(page);
    await H.shell(context, { screen: 'performance', scope: 'network' });
    await H.openConsole(page, '.pf-fee-mix');
    await expectNetworkFees(page);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).first().click()]);
    const [header, ...rows] = require('fs').readFileSync(await dl.path(), 'utf8').trim().split(/\r?\n/);
    const columns = header.split(',').slice(1);
    const terminals = rows.map(row => {
      // Only the leading terminal name can contain a quoted comma.
      const fields = row.split(','), values = fields.splice(-columns.length);
      const amounts = Object.fromEntries(columns.map((key, i) => [key, values[i] === '' ? '' : Number(values[i])]));
      return { name: fields.join(','), ...amounts };
    });
    const billed = terminals.filter(r => r['Billable fuel kL'] > 0);
    expect(new Set(billed.map(r => r['Gross fuel rate US$/kL'])).size).toBeGreaterThan(1);
    let fees = 0, volume = 0;
    for (const site of billed) {
      const rate = site['Gross fuel rate US$/kL'];
      expect(rate).toBeGreaterThanOrEqual(1.50);
      expect(rate).toBeLessThanOrEqual(2.00);
      // CSV values have three decimal places. Divide before comparing to avoid amplifying rounding errors.
      expect(rate).toBeCloseTo(site['Fuel throughput US$'] / site['Billable fuel kL'], 3);
      expect(site['Service fees US$']).toBeCloseTo(site['Fuel throughput US$'] + site['Minimum charges US$'] + site['Storage US$'], 2);
      fees += site['Fuel throughput US$'];
      volume += site['Billable fuel kL'];
    }
    await expect(page.getByText('$' + (fees / volume).toFixed(2) + '/kL', { exact: true })).toBeVisible();
    const hub = terminals.find(r => r.name.includes('Maiza Lubrika'));
    expect(hub['Gross fuel rate US$/kL']).toBe('');
    expect(hub['Billable fuel kL']).toBe(0);
    expect(hub['Fuel throughput US$']).toBe(0);
    expect(hub['Hub tolls US$']).toBeGreaterThan(0);
    expect(hub['Service fees US$']).toBe(hub['Hub tolls US$']);
    expect(errs).toEqual([]);
  });

  test('Performance renders each section without errors', async ({ page, context }) => {
    const errs = H.errors(page);
    await H.shell(context, { screen: 'performance', scope: 'network' });
    await H.openConsole(page);
    await expect(page.getByRole('heading', { name: 'Performance', exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole('button', { name: 'Performance metrics' }).first()).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('svg[aria-label^="Margin per day"]')).toBeVisible();
    await expect(page.getByText('Stock value at market prices')).toBeVisible();
    const rank = page.getByRole('table', { name: 'Terminals ranked by margin' });
    await expect(rank.getByRole('row', { name: /Maiza Lubrika/ })).toBeVisible();
    expect(await rank.getByRole('row').count()).toBeGreaterThan(12); // header, every site, network total
    await page.getByRole('button', { name: 'Equipment and safety' }).click();
    await expect(page.getByRole('heading', { name: 'Pump health' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tank inspections' })).toBeVisible();
    await page.getByRole('table', { name: 'Pump health' }).getByRole('row').nth(1).click();
    await expect(page.locator('svg[aria-label^="Vibration of"]')).toBeVisible();
    await page.getByRole('table', { name: 'Meter proving' }).getByRole('row').nth(1).click();
    await expect(page.locator('svg[aria-label^="Meter factor of"]')).toBeVisible();
    await page.getByRole('button', { name: 'Energy and emissions' }).click();
    await expect(page.locator('svg[aria-label^="Energy per day by use"]')).toBeVisible();
    await expect(page.locator('svg[aria-label^="Vapour recovered per day"]')).toBeVisible();
    await page.getByRole('button', { name: '90 days', exact: true }).click();
    await expect(page.getByText('Energy used, 90 days')).toBeVisible();
    expect(errs).toEqual([]);
  });

  test('the rupiah rate is fetched live and shown with its source', async ({ page, context }) => {
    const errs = H.errors(page);
    await context.route(/api\.frankfurter\.dev/, r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ base: 'USD', rates: { '2026-11-20': { IDR: 16611 }, '2026-11-27': { IDR: 16642 } } }) }));
    await context.route(/open\.er-api\.com/, r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ result: 'success', time_last_update_unix: 1796342400, rates: { IDR: 16789.5 } }) }));
    await H.shell(context, { screen: 'performance', scope: 'network' });
    await H.openConsole(page);
    await expect(page.getByText(/16,790 rupiah per US\$ \(ExchangeRate-API/)).toBeVisible({ timeout: 20000 });
    expect(errs).toEqual([]);
  });

  test('the shell scope filters Performance to one terminal', async ({ page, context }) => {
    const errs = H.errors(page);
    await H.shell(context, { screen: 'performance', scope: 'network' });
    await page.addInitScript(() => localStorage.setItem('tnops:perf', JSON.stringify({ tab: 'money', days: 30, prod: 'R92' })));
    await H.openConsole(page);
    await page.getByRole('table', { name: 'Terminals ranked by margin' }).getByRole('row', { name: /IT Jakarta/ }).click();
    await expect(page.getByRole('heading', { name: 'Performance · Integrated Terminal Jakarta' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Stock value by product at Integrated Terminal Jakarta' })).toBeVisible();
    await expectFuelRate(page);
    await expect(page.getByText('Hub tolls', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Terminals ranked by margin' })).toHaveCount(0);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).first().click()]);
    expect(dl.suggestedFilename()).toMatch(/^Stock value IT Jakarta\.csv$/);
    await page.getByRole('button', { name: 'Equipment and safety' }).click();
    const rows = page.getByRole('table', { name: 'Pump health' }).getByRole('row');
    await expect(rows.nth(1)).toContainText('IT Jakarta');
    expect(await rows.filter({ hasNotText: 'IT Jakarta' }).count()).toBe(1); // only the header
    expect(errs).toEqual([]);
  });

  test('Quality trends shows a control chart and flags a drifting batch; samples stay intact', async ({ page, context }) => {
    const errs = H.errors(page);
    await H.shell(context, { screen: 'quality', scope: 'network' });
    await page.addInitScript(() => localStorage.removeItem('tnops:qa'));
    await H.openConsole(page);
    await expect(page.getByRole('heading', { name: 'Quality and traceability' })).toBeVisible({ timeout: 20000 });
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Trends' }).click();
    const chart = page.locator('section[aria-label="Quality trends"] svg[aria-label*="batches. Average"]');
    await expect(chart).toBeVisible();
    expect(await chart.locator('circle.pf-pt.warn, circle.pf-pt.crit').count()).toBeGreaterThan(0);
    await expect(page.locator('.pf-qfr').first()).toBeVisible();
    // another product from the list
    await page.locator('.pf-qr').nth(2).click();
    await expect(chart).toBeVisible();
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Samples' }).click();
    await expect(page.getByRole('region', { name: 'Samples' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Traceability' })).toBeVisible();
    expect(errs).toEqual([]);
  });
});

test('phone: performance and quality trends screens render', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await H.vendorReact(context); await H.signIn(page); const errs = H.errors(page);
  await page.goto('/app/#/more');
  await page.getByText('Performance', { exact: true }).click();
  await expect(page.getByText('Margin per day')).toBeVisible();
  await expectNetworkFees(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('tab', { name: 'Equipment' }).click();
  await expect(page.getByText('Pump health')).toBeVisible();
  await page.getByRole('tab', { name: 'Energy' }).click();
  await expect(page.locator('svg[aria-label="Energy per day by use"]')).toBeVisible();
  for (const r of ['#/more/perf~PLM', '#/more/perfItem~pump~PLM~P-03', '#/more/perfItem~meter~PLM~FM-01', '#/more/qtrends', '#/more/qtrends/qseries~PLM%3AR90']) {
    await page.goto('/app/' + r); await page.waitForTimeout(400);
    await expect(page.locator('.empty b', { hasText: 'Not found' })).toHaveCount(0);
  }
  await expect(page.locator('svg[aria-label*="batches. Average"]')).toBeVisible();
  await page.goto('/app/#/more/quality');
  await page.getByText('Quality trends', { exact: true }).click();
  await expect(page.getByText('Off specification')).toBeVisible();
  expect(errs).toEqual([]);
  await context.close();
});
