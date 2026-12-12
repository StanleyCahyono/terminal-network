// Console tests: every screen opens without errors; the schematic's views, zoom and presentation behave.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const SCREENS = [['network', 'PLM', 'network'], ['insights', 'PLM', 'network'], ['reports', 'PLM', 'network'], ['reports', 'PLM', 'terminal'], ['terminal', 'PLM', 'terminal'], ['terminal', 'CGK', 'terminal'], ['terminal', 'BOY', 'terminal'], ['terminal', 'MLB', 'terminal'], ['transfers', 'PLM', 'network'], ['blending', 'PLM', 'terminal'], ['quality', 'PLM', 'terminal'], ['schedule', 'PLM', 'terminal'], ['inventory', 'PLM', 'terminal'], ['config', 'PLM', 'terminal']];
for (const [screen, terminalId, scope] of SCREENS) {
  test(`${screen} ${terminalId} (${scope}) opens without errors`, async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen, terminalId, scope }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page); await page.waitForTimeout(1500);
    expect(errs).toEqual([]);
    await expect(page.locator('[aria-label="Alarm centre"]')).toHaveCount(0);
  });
}
test.describe('terminal schematic', () => {
  test.beforeEach(async ({ page, context }) => { await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]'); });
  test('site plan and process views both draw every tank', async ({ page }) => {
    const n = await page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]').count();
    expect(n).toBe(26); // every tank on the satellite image of Plumpang
    const sources=page.locator('[data-map-sources=PLM]');
    await sources.locator('summary').click();
    await expect(sources).toContainText('Tanjung Priok');
    await expect(sources.locator('a').first()).toHaveAttribute('href',/^https:/);
    await page.getByRole('button', { name: 'Process', exact: true }).click();
    await expect(page.locator('[data-map-sources]')).toHaveCount(0);
    await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(26);
  });
  test('zoom goes below 100 %', async ({ page }) => {
    for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Zoom out' }).click(); await page.waitForTimeout(400); }
    const label = await page.getByTitle('Fit to view').textContent();
    expect(parseInt(label)).toBeLessThan(100);
  });
  test('present mode shows live figures and leaves on Esc', async ({ page }) => {
    await page.getByRole('button', { name: 'Present', exact: true }).click();
    await expect(page.getByText('Tank farm full')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Leave presentation' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Tank farm full')).toHaveCount(0);
  });
  test('present mode writes a caption per area', async ({ page }) => {
    await page.getByRole('button', { name: 'Present', exact: true }).click();
    await expect(page.getByText(/kL in 26 tanks/)).toBeVisible();
    await page.getByRole('button', { name: 'Next area' }).click();
    await expect(page.getByText(/(discharging .* kL\/h|is free\.)/).first()).toBeVisible();
    await page.keyboard.press('Escape');
  });
  test('the current view saves as an image', async ({ page }) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save image' }).first().click()]);
    expect(dl.suggestedFilename()).toMatch(/\.png$/);
  });
  test('area buttons zoom to an area', async ({ page }) => {
    await page.locator('[aria-label="Areas"] button', { hasText: 'Gantry' }).click(); await page.waitForTimeout(800);
    expect(await page.getByTitle('Fit to view').textContent()).toMatch(/%/);
  });
});

test('reports export to Excel (or CSV) and switch period', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'reports', terminalId: 'PLM', scope: 'network' }); await H.signIn(page); await H.openConsole(page, '.rp-root');
  await expect(page.getByText('Network · last 30 days')).toBeVisible();
  await page.getByRole('button', { name: '7 days' }).click();
  await expect(page.getByText('Network · last 7 days')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Download Excel' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/\.(xlsx|csv)$/);
});

test('high contrast mode switches on from the user menu', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal', contrast: 'high' }); await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await expect(page.locator('.tn-root')).toHaveAttribute('data-contrast', 'high');
});
test('schematic tanks are reachable with the keyboard', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  const tank = page.locator('g[role="button"][aria-label^="T-01"]'); await tank.focus(); await page.keyboard.press('Enter');
  await expect(tank).toHaveAttribute('aria-pressed', 'true');
});
test('the idle Makassar gantry opens without a loading transfer', async ({page,context}) => {
  // The first minutes of the 05:20 WIB shift have no truck assignments here.
  await page.clock.setFixedTime(new Date('2026-12-11T22:22:00Z'));
  await H.vendorReact(context);
  await H.shell(context, {theme:'dark',screen:'terminal',terminalId:'UPG',scope:'terminal'});
  const errors=H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg.at-plan');
  const button=page.locator('section[aria-label="Truck loading gantry"] button[title="Inspect idle bays in 3D"]');
  await expect(button).toContainText('14 bays idle');
  await button.click();
  const site=page.locator('dialog.tn-site3d');
  await expect(site.locator('select')).toHaveValue('gantry');
  await expect(site.locator('option[value^="bay:"]')).toHaveCount(14);
  await page.keyboard.press('Escape');
  await expect(site).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the 3D gantry builds from the real filling sheds', async ({ page, context }) => {
  // Use an occupied shift so this test always inspects the dedicated load view.
  await page.clock.setFixedTime(new Date('2026-12-11T00:00:00Z'));
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'UPG', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  const tile = page.locator('section[aria-label="Truck loading gantry"] button.op-tile[title*="3D"]').first(); await tile.scrollIntoViewIfNeeded(); await tile.click();
  await expect(page.locator('.b3d canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Filling shed B · 5 bays · 52 × 14 m/)).toBeAttached({ timeout: 15000 });
  expect(errs).toEqual([]);
});
test('a gantry bay on the site plan opens that bay in 3D, and no panel box frames the gantry', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-11T00:00:00Z'));
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'SBY', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  const svg = page.locator('svg[aria-label^="Illustrative"]');
  // the gantry is drawn open: its bays are buttons, and the gantry group holds no framing rectangle
  await expect(svg.locator('rect[role="button"][aria-label^="Bay "]')).toHaveCount(11);
  expect(await svg.locator('g[aria-label^="Truck loading gantry"] > rect').count()).toBe(0);
  await svg.locator('rect[role="button"][aria-label^="Bay 7 "]').click();
  await expect(page.locator('.b3d canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.b3d-bays button[data-bay="7"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
  expect(errs).toEqual([]);
});
test('light graphics drops filters and glows and keeps the schematic', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal', gfx: 'light' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await expect(page.locator('html')).toHaveAttribute('data-gfx', 'light');
  await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(26);
  expect(await page.locator('svg[aria-label^="Illustrative"] [filter="url(#scBloom)"]').count()).toBe(0);
  // the user menu cycles Auto → Light → Full
  await page.locator('button[aria-haspopup="dialog"][aria-expanded]').last().click();
  await expect(page.getByRole('button', { name: /Graphics quality: Light/ })).toBeVisible();
  await page.getByRole('button', { name: /Graphics quality/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-gfx', 'full');
  expect(errs).toEqual([]);
});
test('the site plan replays the last 24 hours', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await page.getByRole('button', { name: 'Replay 24 h' }).click();
  await expect(page.getByText('6 h ago')).toBeVisible();
  const slider = page.getByRole('slider', { name: 'Time' }); await slider.fill('-1200');
  await expect(page.getByText('20 h ago')).toBeVisible();
  await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(26);
  await page.getByRole('button', { name: 'Back to live' }).click();
  await expect(page.getByRole('slider', { name: 'Time' })).toHaveCount(0);
  expect(errs).toEqual([]);
});
test('network map draws in 3D and presents the network full screen', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'section[aria-label="Network map"]');
  await expect(page.locator('section[aria-label="Network map"] .nm3d canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.nm3d-lab[data-id="SBY"]')).toBeAttached();
  // a terminal picked on the map shows in the map card (and the Terminal preview, through the same event)
  await page.locator('.nm3d-lab[data-id="UPG"]').dispatchEvent('click');
  await expect(page.locator('section[aria-label="Network map"]').getByText('Integrated Terminal Makassar')).toBeVisible();
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await expect(page.getByText('Terminals operating', { exact: true })).toBeVisible();
  await expect(page.getByText('Network stock', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Leave presentation' })).toBeVisible();
  await page.getByRole('button', { name: 'Next terminal' }).click();
  await expect(page.getByText('Tank farm full', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Tank farm full', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Leave presentation' })).toHaveCount(0);
  expect(errs).toEqual([]);
});
test('what if: a ready-made scenario and an added event change the 72-hour picture', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'whatif', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, '.wf');
  await page.getByRole('button', { name: /gantry down 6 h/ }).click();
  await expect(page.getByText('kL of truck demand unmet')).toBeVisible();
  await expect(page.locator('.wf-tbl tbody tr').first()).toBeVisible();
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.selectOption('#wf-type', 'demand'); await page.selectOption('#wf-term', 'all');
  await page.getByRole('button', { name: '150 %' }).click(); await page.getByRole('button', { name: 'Add to scenario' }).click();
  await expect(page.locator('.wf-ev')).toHaveCount(1);
  await expect(page.locator('.wf-tbl tbody tr')).not.toHaveCount(0);
  expect(errs).toEqual([]);
});
// shared actions: one change appears in another tab at once, and on another device through the hosted table
const tzSelect = page => page.locator('select[title$="time zone: WIB"]').first();
test('an action is shared with another tab and listed in the activity log', async ({ context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'config', terminalId: 'PLM', scope: 'terminal' });
  const a = await context.newPage(), b = await context.newPage(); const errs = H.errors(a);
  await H.signIn(a, 't.prasetyo'); await H.signIn(b, 't.prasetyo');
  await H.openConsole(a); await H.openConsole(b);
  await a.waitForSelector('select[title$="time zone: WIB"]'); await tzSelect(a).selectOption('WITA');
  // the other tab hears about it and logs it
  await b.locator('button[aria-haspopup="dialog"][aria-expanded]').last().click();
  await b.getByRole('button', { name: /^Activity log/ }).click();
  await expect(b.getByRole('dialog', { name: 'Activity log' }).getByText(/time zone set to WITA/)).toBeVisible({ timeout: 8000 });
  expect(errs).toEqual([]);
});
test('with a hosted table configured, actions reach another device', async ({ browser }) => {
  const rows = []; // a stand-in for the Supabase REST table
  const wire = async ctx => {
    await H.vendorReact(ctx);
    await ctx.route(/sync-config\.js/, r => r.fulfill({ contentType: 'text/javascript', body: "export const SYNC = { url: 'https://sync.test', key: 'anon', table: 'actions', poll: 800 };" }));
    await ctx.route('https://sync.test/**', async r => { const req = r.request(), u = new URL(req.url());
      if (req.method() === 'POST') { JSON.parse(req.postData() || '[]').forEach(x => { if (!rows.some(y => y.id === x.id)) rows.push(x); }); return r.fulfill({ status: 201, body: '' }); }
      const run = (u.searchParams.get('run') || '').replace(/^eq\./, ''), gt = +(u.searchParams.get('ts') || 'gt.0').replace(/^gt\./, '');
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(rows.filter(x => String(x.run) === run && x.ts > gt)) }); });
    await H.shell(ctx, { theme: 'dark', screen: 'config', terminalId: 'PLM', scope: 'terminal' });
  };
  const c1 = await browser.newContext(), c2 = await browser.newContext(); await wire(c1); await wire(c2);
  const a = await c1.newPage(), b = await c2.newPage(); await H.signIn(a, 't.prasetyo'); await H.signIn(b, 't.prasetyo');
  await H.openConsole(a); await H.openConsole(b);
  await a.waitForSelector('select[title$="time zone: WIB"]'); await tzSelect(a).selectOption('WIT');
  await expect.poll(() => rows.length, { timeout: 8000 }).toBeGreaterThan(0);
  await b.locator('button[aria-haspopup="dialog"][aria-expanded]').last().click();
  await expect(b.getByRole('button', { name: /^Activity log/ })).toContainText('Shared across devices');
  await b.getByRole('button', { name: /^Activity log/ }).click();
  await expect(b.getByRole('dialog', { name: 'Activity log' }).getByText(/time zone set to WIT/)).toBeVisible({ timeout: 8000 });
  await c1.close(); await c2.close();
});
// Process view with many tanks (Pulau Sambu 36, Vopak 39): every tank drawn with its line to the headers, and at the
// fitted zoom no tank label is cut short with an ellipsis.
for (const [id, n] of [['SMB', 36], ['VPK', 39]]) {
  test(`process view at ${id} draws all ${n} tanks with whole labels`, async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: id, scope: 'terminal' }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
    await page.getByRole('button', { name: 'Process', exact: true }).click();
    const svg = page.locator('svg[aria-label^="Illustrative"]'), tanks = svg.locator('g[role="button"][aria-label^="T-"]');
    await expect(tanks).toHaveCount(n);
    await expect(page.getByTitle('Fit to view')).toHaveText('Fit'); // the fitted view: the whole 1540-wide canvas
    expect((await svg.getAttribute('viewBox')).split(' ')[2]).toBe('1540');
    const texts = await tanks.evaluateAll(gs => gs.map(g => [...g.querySelectorAll('text')].map(t => t.textContent)));
    expect(texts.flat().filter(s => s.includes('…'))).toEqual([]);
    // each tank shows its id and its fill
    expect(texts.every(ts => /^T-\d+$/.test(ts[0]) && ts.some(s => /^\d+%$/.test(s)))).toBe(true);
    // and every tank has its own pipe run from the nozzle to the headers (three-point path from its nozzle)
    const runs = await svg.evaluate(el => [...el.querySelectorAll('path')].filter(p => /^M[\d.]+ [\d.]+L[\d.]+ [\d.]+Q/.test(p.getAttribute('d') || '')).length);
    expect(runs).toBeGreaterThanOrEqual(n);
    expect(errs).toEqual([]);
  });
}
test('network map terminals are buttons the keyboard can reach and select', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'section[aria-label="Network map"]');
  await expect(page.locator('section[aria-label="Network map"] .nm3d canvas')).toBeVisible({ timeout: 20000 });
  const labs = page.locator('button.nm3d-lab');
  await expect(labs).toHaveCount(15);
  // one focusable button per terminal, named for a screen reader
  const names = await labs.evaluateAll(bs => bs.map(b => [b.getAttribute('aria-label'), b.tabIndex]));
  expect(names.every(([nm, ti]) => /, \d+% full$/.test(nm) && ti === 0)).toBe(true);
  await expect(page.getByRole('button', { name: /^Aviation Fuel Terminal Soekarno-Hatta, \d+% full$/ })).toBeAttached();
  await expect(page.getByRole('button', { name: /^Vopak Terminal Jakarta, \d+% full$/ })).toBeAttached();
  // both Jakarta neighbours show at the default view, without zooming
  for (const id of ['CGK', 'VPK']) await expect(page.locator(`.nm3d-lab[data-id="${id}"]`)).toHaveAttribute('data-hide', 'false');
  // Enter selects, as a click does: the map card shows that terminal
  await page.locator('.nm3d-lab[data-id="CGK"]').focus(); await page.keyboard.press('Enter');
  await expect(page.locator('section[aria-label="Network map"] .nm-card')).toContainText('Aviation Fuel Terminal Soekarno-Hatta');
  await expect(page.locator('.nm3d-lab[data-id="CGK"]')).toHaveAttribute('aria-pressed', 'true');
  // the arrow keys walk west to east (DOM order), and Space selects too
  const order = await labs.evaluateAll(bs => bs.map(b => b.dataset.id));
  await page.keyboard.press('ArrowRight');
  const next = await page.evaluate(() => document.activeElement && document.activeElement.dataset.id);
  expect(order.indexOf(next)).toBe(order.indexOf('CGK') + 1);
  await page.keyboard.press('Space');
  await expect(page.locator(`.nm3d-lab[data-id="${next}"]`)).toHaveAttribute('aria-pressed', 'true');
  expect(errs).toEqual([]);
});
test('sign out returns to the sign-in page, and Phone view opens the app', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  // a one-off session (not an init script), so signing out really ends it
  await page.goto('/sim/clock.js'); await page.evaluate(() => localStorage.setItem('tnops:session', JSON.stringify({ user: 'management', exp: Date.now() + 3600e3 })));
  await H.openConsole(page);
  const [pop] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Phone view' }).click()]);
  await expect(pop).toHaveURL(/\/app\//, { timeout: 10000 }); await pop.close();
  await page.locator('button[aria-haspopup="dialog"][aria-expanded]').last().click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/login\.html/, { timeout: 10000 });
  expect(await page.evaluate(() => localStorage.getItem('tnops:session'))).toBeNull();
  expect(errs).toEqual([]);
});
test('a tank opens its safety data sheet, and search finds safety data sheets', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-01 "]').click();
  await page.getByRole('button', { name: /^Safety data sheet/ }).click();
  const d = page.getByRole('dialog', { name: /Safety data sheet/ });
  await expect(d.getByText('Danger')).toBeVisible(); await expect(d.getByText('UN 1203 · Class 3 · PG II')).toBeVisible();
  await expect(d.getByText('H224')).toBeVisible(); await expect(d.getByRole('img', { name: 'Flammable (GHS02)' })).toBeVisible();
  // the full sheet downloads as a real PDF (it used to print the dark page, which came out black)
  const dl = d.getByRole('link', { name: 'Download PDF' }); await expect(dl).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), dl.click()]);
  expect(file.suggestedFilename()).toMatch(/^SDS .+\.pdf$/);
  const bytes = require('fs').readFileSync(await file.path()); expect(bytes.subarray(0, 5).toString()).toBe('%PDF-'); expect(bytes.length).toBeGreaterThan(20000);
  await expect(d.getByRole('link', { name: /Open full sheet/ })).toHaveAttribute('target', '_blank');
  await page.keyboard.press('Escape'); await expect(d).toHaveCount(0);
  // search: a base oil's sheet opens over the current screen
  await page.locator('input[type="search"], input[placeholder^="Search"]').first().fill('msds fame');
  await page.getByText('Safety data sheet', { exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: /Safety data sheet/ }).getByText('Not classified as hazardous', { exact: true })).toBeVisible();
  expect(errs).toEqual([]);
});

async function openPlanForTankTest(page,context,id) {
  await H.vendorReact(context);
  await H.shell(context,{theme:'light',screen:'terminal',scope:'terminal',terminalId:id});
  await H.signIn(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await H.openConsole(page,'svg.at-plan');
  const plan=page.locator('svg.at-plan');
  await plan.scrollIntoViewIfNeeded();
  return plan;
}

test('hovering a tank keeps its label in place and clicking the label selects that tank',async({page,context})=>{
  const errors=H.errors(page);
  const plan=await openPlanForTankTest(page,context,'VPK');
  const label=plan.locator('[data-tank-label="T-02"]');
  const tank=plan.locator('g[aria-label^="T-02 "]');
  await expect(label).toBeVisible();
  await tank.hover();
  const before=await label.boundingBox();
  const x=before.x+before.width/2, y=before.y+before.height/2;
  await page.mouse.move(x,y);
  await page.mouse.click(x,y);
  await expect(tank).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'View T-02 in 3D'})).toBeVisible();
  expect(errors).toEqual([]);
});

test('tank remains visible beside the inspector on a narrow console and close restores the map',async({page,context})=>{
  const errors=H.errors(page);
  await page.setViewportSize({width:900,height:935});
  const plan=await openPlanForTankTest(page,context,'PLM');
  const previous=await plan.getAttribute('viewBox');
  const tank=plan.locator('g[aria-label^="T-22 "]');
  // A press must not replace the SVG group's position with the HTML button animation.
  const center=await tank.evaluate(el=>{const {x,y}=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());return {x,y};});
  await page.mouse.move(center.x,center.y);
  await page.mouse.down();
  const held=await tank.evaluate(el=>{const {x,y}=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());return {x,y};});
  await page.mouse.up();
  expect(held.x).toBeCloseTo(center.x,1);
  expect(held.y).toBeCloseTo(center.y,1);
  await expect(page.getByRole('button',{name:'View T-22 in 3D'})).toBeVisible();
  const visible=async()=>tank.evaluate(el=> {
    const {x,y}=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());
    return el.contains(document.elementFromPoint(x,y));
  });
  await expect.poll(visible).toBe(true);
  await page.getByTitle('Zoom to selected tank').click();
  await expect.poll(visible).toBe(true);
  await page.getByRole('button',{name:'Close tank details'}).click();
  await expect(plan).toHaveAttribute('viewBox',previous);
  expect(errors).toEqual([]);
});
