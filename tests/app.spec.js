// Phone app tests: every tab and the insights screen open without errors; the alarm tab is gone.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
test('app screens open without errors', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  for (const r of ['#/overview', '#/overview/insights', '#/terminals', '#/transfers', '#/more']) { await page.goto('/app/' + r); await page.waitForTimeout(1200); }
  expect(errs).toEqual([]);
  await expect(page.getByRole('button', { name: /^Alarms/ })).toHaveCount(0);
});

test('terminal screen shows the site plan', async ({ page, context }) => {
  await H.vendorReact(context); await H.signIn(page); await page.goto('/app/#/terminals/terminal~PLM');
  await expect(page.locator('.siteplan svg')).toBeVisible({ timeout: 15000 });
});
test('the sign-in page turns away a wrong password and keeps people out of the console', async ({ page, context }) => {
  await H.vendorReact(context);
  await page.goto('/Terminal%20Network.dc.html?console'); await page.waitForURL(/login\.html/, { timeout: 15000 });
  await page.fill('#u', 'management'); await page.fill('#p', 'not-the-password'); await page.click('#go');
  await expect(page.getByText(/not right|Too many attempts/)).toBeVisible({ timeout: 15000 });
});
