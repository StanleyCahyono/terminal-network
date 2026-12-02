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
// Process view with many tanks (Pulau Sambu 36, Vopak 31): every tank drawn with its line to the headers, and at the
// fitted zoom no tank label is cut short with an ellipsis.
for (const [id, n] of [['SMB', 36], ['VPK', 31]]) {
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
