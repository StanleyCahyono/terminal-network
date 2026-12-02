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
    expect(n).toBe(25); // every tank OpenStreetMap has at Plumpang
    await page.getByRole('button', { name: 'Process', exact: true }).click();
    await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(25);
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
    await expect(page.getByText(/kL in 25 tanks/)).toBeVisible();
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
test('the 3D gantry builds from the real filling sheds', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'UPG', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  const tile = page.locator('section[aria-label="Truck loading gantry"] button.op-tile').first(); await tile.scrollIntoViewIfNeeded(); await tile.click();
  await expect(page.locator('.b3d canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Filling shed B · 5 bays · 52 × 14 m/)).toBeAttached({ timeout: 15000 });
  expect(errs).toEqual([]);
});
test('light graphics drops filters and glows and keeps the schematic', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal', gfx: 'light' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await expect(page.locator('html')).toHaveAttribute('data-gfx', 'light');
  await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(25);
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
  await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(25);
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
