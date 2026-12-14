// The 3D plant model (plant.html, plant3d.js): a whole terminal for client presentations. It opens from the terminal
// workspace, builds every tank, moves between camera views and times of day, and says so plainly for a terminal it
// has no model for.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

test('the plant model of Integrated Terminal Jakarta builds and moves between views', async ({ page }) => {
  const errs = H.errors(page); await H.signIn(page);
  await page.goto('/plant.html?t=PLM');
  await expect(page.locator('#plant canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.pl-head h1')).toHaveText('Integrated Terminal Jakarta');
  await expect(page.locator('.pl-head p')).toContainText('26 tanks');
  expect(await page.evaluate(() => window.PLANT.P.tanks.length)).toBe(26);
  for (const name of ['Pump station', 'Filling shed', 'Overview']) {
    const b = page.locator('.pl-views').getByRole('button', { name }); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true');
  }
  const night = page.locator('.pl-seg').getByRole('button', { name: 'Night' }); await night.click(); await expect(night).toHaveAttribute('aria-pressed', 'true');
  const labels = page.getByRole('button', { name: 'Labels' }); await labels.click(); await expect(labels).toHaveAttribute('aria-pressed', 'false'); await expect(page.locator('.pl-labels')).toBeHidden();
  expect(errs).toEqual([]);
});

test('a terminal without a plant model says so', async ({ page }) => {
  await H.signIn(page); await page.goto('/plant.html?t=NOPE');
  await expect(page.locator('.pl-err')).toHaveText('This terminal has no plant model yet.');
});

test('the terminal workspace links Jakarta to its plant model', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await expect(page.getByRole('link', { name: '3D plant model' })).toHaveAttribute('href', 'plant.html?t=PLM');
  expect(errs).toEqual([]);
});
