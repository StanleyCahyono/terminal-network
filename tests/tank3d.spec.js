// 3D tank view (tank3d.js): opens from the console's tank inspector, from the superhub's tank drawer and from the phone's
// tank screen; the HUD names the tank and shows its level, and it closes again without console errors.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

test('the tank inspector opens the tank in 3D', async ({ page, context }) => {
  // Keep both whole-tank and cutaway draws within software WebGL budgets.
  test.setTimeout(120000);
  await page.setViewportSize({width:1080,height:760});
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Illustrative"]');
  await page.locator('svg[aria-label^="Illustrative"] g[role="button"][aria-label^="T-04 "]').click();
  await page.getByRole('button', { name: 'View T-04 in 3D' }).click();
  const v = page.getByRole('dialog', { name: '3D view of the tank' });
  await expect(v.locator('canvas')).toBeVisible({ timeout: 15000 });
  await expect(v.locator('.t3d-title h2')).toContainText('T-04');
  await expect(v.locator('.t3d-left')).toContainText('Level');
  await expect(v.locator('.t3d-left .t3d-big').first()).toContainText('%');
  await expect(v.locator('.t3d-right')).toContainText('Internal floating roof');
  // the cutaway and the whole tank
  await v.getByRole('button', { name: 'Whole tank' }).click(); await expect(v.getByRole('button', { name: 'Whole tank' })).toHaveAttribute('aria-pressed', 'true');
  await v.getByRole('button', { name: 'Cutaway' }).click();
  await page.keyboard.press('Escape'); await expect(v).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('the superhub tank drawer opens a heated tank in 3D with its temperature layers', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'MLB', scope: 'terminal' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page, 'svg[aria-label^="Site plan of the superhub"]');
  await page.locator('g[role="button"][aria-label^="Base-oil tank farm — "]').first().press('Enter');
  await page.locator('g[role="group"][aria-label="Base-oil tank farm"] .sh-hit').first().click();
  await page.locator('aside.sh-drawer').getByRole('button', { name: 'View in 3D' }).click();
  const v = page.getByRole('dialog', { name: '3D view of the tank' });
  await expect(v.locator('canvas')).toBeVisible({ timeout: 15000 });
  await expect(v.locator('.t3d-title h2')).toContainText(/^BO-/);
  await expect(v.locator('.t3d-right')).toContainText('Temperature layers');
  await v.getByRole('button', { name: 'Close 3D view' }).click(); await expect(v).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('the phone tank screen opens the tank in 3D, and back closes it', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/#/terminals/terminal~PLM/tank~PLM~T-09');
  await page.getByText('View in 3D', { exact: true }).click();
  const v = page.getByRole('dialog', { name: '3D view of the tank' });
  await expect(v.locator('canvas')).toBeVisible({ timeout: 15000 });
  await expect(v.locator('.t3d-title h2')).toContainText('T-09');
  await expect(v.locator('.t3d-left')).toContainText('Level');
  await page.goBack(); await expect(v).toHaveCount(0);
  await expect(page).toHaveURL(/tank~PLM~T-09/);
  await expect(page.getByText('View in 3D', { exact: true })).toBeVisible();
  expect(errs).toEqual([]);
});
