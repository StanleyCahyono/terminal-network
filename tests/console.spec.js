// Console tests: every screen opens without errors; the schematic's views, zoom and presentation behave.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const SCREENS = [['network', 'PLM', 'network'], ['insights', 'PLM', 'network'], ['terminal', 'PLM', 'terminal'], ['terminal', 'CGK', 'terminal'], ['terminal', 'BOY', 'terminal'], ['terminal', 'MLB', 'terminal'], ['transfers', 'PLM', 'network'], ['blending', 'PLM', 'terminal'], ['quality', 'PLM', 'terminal'], ['schedule', 'PLM', 'terminal'], ['inventory', 'PLM', 'terminal'], ['config', 'PLM', 'terminal']];
for (const [screen, terminalId, scope] of SCREENS) {
  test(`${screen} ${terminalId} opens without errors`, async ({ page, context }) => {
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
    expect(n).toBe(16);
    await page.getByRole('button', { name: 'Process', exact: true }).click();
    await expect(page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-"]')).toHaveCount(16);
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
  test('area buttons zoom to an area', async ({ page }) => {
    await page.locator('[aria-label="Areas"] button', { hasText: 'Gantry' }).click(); await page.waitForTimeout(800);
    expect(await page.getByTitle('Fit to view').textContent()).toMatch(/%/);
  });
});
