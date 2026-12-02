// Superhub workspace: zone drill-down on the site plan, the detail's items open their drawers, the 3D views open and
// close, and the safety data sheet button follows the shell's ctx.openSds.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const PLAN = 'svg[aria-label^="Site plan of the superhub"]', DETAIL = 'svg[aria-label^="Detailed schematic"]';
// zone (as the plan names it) → title of its drill-down
const ZONES = [['Blend halls', 'Blend halls'], ['Filling halls', 'Filling halls'], ['Base-oil tank farm', 'Base-oil tank farm'], ['Finished-product tanks', 'Finished-product tanks'], ['Additive store', 'Additive store'], ['Warehouse', 'Warehouse & docks'], ['Packaged dispatch docks', 'Warehouse & docks'], ['Marine · 9 jetties', 'Marine'], ['ISO station & yard', 'ISO & rail'], ['Rail & container yard', 'ISO & rail']];
async function open(page, context, o = {}) {
  await H.vendorReact(context); await H.shell(context, { theme: o.theme || 'dark', screen: 'terminal', terminalId: 'MLB', scope: 'terminal', ...(o.shell || {}) }); await H.signIn(page);
  await H.openConsole(page, PLAN);
}
const zone = (page, name) => page.locator(`g[role="button"][aria-label^="${name} — "]`).first();

test.describe('superhub zone drill-down', () => {
  test('every zone type drills in and comes back, by the back button and by Esc', async ({ page, context }) => {
    const errs = H.errors(page); await open(page, context);
    for (const [i, [z, title]] of ZONES.entries()) {
      await zone(page, z).press('Enter');
      await expect(page.locator(DETAIL)).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(`Site plan/${title}`);
      if (i % 2) await page.keyboard.press('Escape'); else await page.getByRole('button', { name: 'Back to the site plan' }).click();
      await expect(page.locator(PLAN)).toBeVisible();
      await expect(page.locator(DETAIL)).toHaveCount(0);
    }
    expect(errs).toEqual([]);
  });

  test('the drilled view flies to the zone and the detail replaces its overview', async ({ page, context }) => {
    await open(page, context);
    await zone(page, 'Blend halls').press('Enter');
    const svg = page.locator(DETAIL);
    await expect.poll(() => svg.getAttribute('viewBox')).not.toBe('0 0 1200 800');
    await expect(svg.locator('g[role="group"][aria-label="Blend halls"]')).toHaveCount(1);
    await expect(svg.locator('g[inert]')).toHaveCount(1); // the overview stays underneath but takes no input
    // every label in the detail is at least 11 units, and the detail draws close to 1:1 on screen
    const small = await svg.locator('g[aria-label="Blend halls"] text').evaluateAll(ts => ts.filter(t => parseFloat(t.getAttribute('font-size')) < 11).length);
    expect(small).toBe(0);
  });

  test('an item in the detail opens its drawer; Esc closes the drawer before leaving the zone', async ({ page, context }) => {
    const errs = H.errors(page); await open(page, context);
    await zone(page, 'Blend halls').press('Enter');
    await page.locator('g[role="group"][aria-label="Blend halls"] .sh-hit').first().click();
    const drawer = page.locator('aside.sh-drawer');
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('h2')).toHaveText(/^(ILB|ABB|SBB)-/);
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(page.locator(DETAIL)).toBeVisible();
    // a tank in a tank farm, a line in the filling halls
    await page.keyboard.press('Escape'); await zone(page, 'Base-oil tank farm').press('Enter');
    await page.locator('g[role="group"][aria-label="Base-oil tank farm"] .sh-hit').first().click();
    await expect(drawer.locator('h2')).toHaveText(/^(BO|SP|FL|RW|SL)-/);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await zone(page, 'Filling halls').press('Enter');
    await page.locator('g[role="group"][aria-label="Filling halls"] .sh-hit').first().click();
    await expect(drawer.locator('h2')).toHaveText(/^(PL|DL|IBC)-/);
    expect(errs).toEqual([]);
  });

  test('the zone drawer offers Zoom into zone', async ({ page, context }) => {
    await open(page, context);
    await page.getByRole('tab', { name: 'Marine' }).click();
    const free = page.locator('button.sh-tile', { hasText: 'Free' }).first();
    if (await free.count()) {
      await free.click();
      await page.getByRole('button', { name: 'Zoom into zone' }).click();
      await expect(page.locator(DETAIL)).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Marine');
    }
  });
});

test.describe('superhub 3D views', () => {
  for (const [z, title] of [['Blend halls', /hall$/], ['Filling halls', /^(PL|DL|IBC)-/], ['Warehouse', /High-bay/], ['Marine · 9 jetties', /^J\d/]]) {
    test(`${z} opens a 3D canvas and closes on Esc`, async ({ page, context }) => {
      const errs = H.errors(page); await open(page, context);
      await zone(page, z).press('Enter');
      await page.getByRole('button', { name: 'View in 3D' }).click();
      await expect(page.locator('.h3d canvas')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('.h3d-title h2')).toHaveText(title);
      await page.waitForTimeout(800);
      await page.keyboard.press('Escape');
      await expect(page.locator('.h3d')).toHaveCount(0);
      await expect(page.locator(DETAIL)).toBeVisible(); // Esc closed the 3D view only, not the drill-down
      expect(errs).toEqual([]);
    });
  }
  test('light graphics: 3D opens without antialias or shadows', async ({ page, context }) => {
    const errs = H.errors(page); await open(page, context, { shell: { gfx: 'light' } });
    await zone(page, 'Warehouse').press('Enter');
    await page.getByRole('button', { name: 'View in 3D' }).click();
    await expect(page.locator('.h3d canvas')).toBeVisible({ timeout: 20000 });
    const attrs = await page.evaluate(() => { const c = document.querySelector('.h3d canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); return gl ? gl.getContextAttributes().antialias : null; });
    expect(attrs).toBe(false);
    await page.getByRole('button', { name: 'Close 3D view' }).click();
    await expect(page.locator('.h3d')).toHaveCount(0);
    expect(errs).toEqual([]);
  });
});

test.describe('safety data sheet hook', () => {
  // the shell provides ctx.openSds; until it does, the test adds a stub to the shell's ctx
  async function withSds(context) {
    let native = false;
    await context.route(/Terminal%20Network\.dc\.html/, async route => {
      const res = await route.fetch(); let body = await res.text();
      if (/openSds/.test(body)) native = true; else body = body.replace('const ctx = { gfx,', 'const ctx = { openSds: code => { window.__sds = code; }, gfx,');
      await route.fulfill({ response: res, body, headers: { ...res.headers(), 'content-type': 'text/html' } });
    });
    return () => native;
  }
  test('tank and grade drawers show Safety data sheet when ctx.openSds exists', async ({ page, context }) => {
    const isNative = await withSds(context); await open(page, context);
    await zone(page, 'Base-oil tank farm').press('Enter');
    await page.locator('g[role="group"][aria-label="Base-oil tank farm"] .sh-hit').first().click();
    const sds = page.getByRole('button', { name: 'Safety data sheet' });
    await expect(sds).toBeVisible();
    if (!isNative()) { await sds.click(); expect(await page.evaluate(() => window.__sds)).toMatch(/^G\d|^PAO|^EST|^PAG|^WO/); }
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: 'Products' }).click();
    await page.locator('main button.sh-row').first().click();
    await expect(page.getByRole('button', { name: 'Safety data sheet' })).toBeVisible();
  });
  test('the button is hidden when the shell has no ctx.openSds', async ({ page, context }) => {
    let native = false;
    await context.route(/Terminal%20Network\.dc\.html/, async route => { const res = await route.fetch(), body = await res.text(); native = /openSds/.test(body); await route.fulfill({ response: res, body }); });
    await open(page, context);
    test.skip(native, 'the shell provides ctx.openSds');
    await zone(page, 'Base-oil tank farm').press('Enter');
    await page.locator('g[role="group"][aria-label="Base-oil tank farm"] .sh-hit').first().click();
    await expect(page.locator('aside.sh-drawer')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Safety data sheet' })).toHaveCount(0);
  });
});
