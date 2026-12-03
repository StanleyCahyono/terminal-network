// Wall mode (wall.html, wall.js): opens from the console's user menu and from its own address, cycles through its views,
// Space pauses, the arrows step, Esc goes back to the console.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const current = page => page.locator('.w-prog li[aria-current="step"]');

test('wall mode opens from the user menu', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await H.signIn(page); await H.openConsole(page);
  await page.locator('button[aria-haspopup="dialog"][aria-expanded]').last().click();
  await page.getByRole('button', { name: /^Wall mode/ }).click();
  await page.waitForURL(/\/wall\.html$/);
  await expect(current(page)).toHaveText('Network', { timeout: 20000 });
  await expect(page.locator('.w-ttl h1')).toHaveText('Network');
  await expect(page.locator('.w-slide.on .nm3d')).toHaveCount(1, { timeout: 15000 });
  const clock = page.locator('.w-clock'); for (const z of ['WIB', 'WITA', 'WIT']) await expect(clock).toContainText(z);
  await expect(page.locator('.w-top img[src="assets/logo.png"]')).toBeVisible();
  expect(errs).toEqual([]);
});

test('wall mode opens from its address, cycles, pauses on Space, steps with the arrows and exits on Esc', async ({ page, context }) => {
  test.setTimeout(90000);
  await H.vendorReact(context); await H.shell(context, { theme: 'dark' }); const errs = H.errors(page);
  await H.signIn(page);
  // the console's #wall address hands over to the wall page
  await page.goto('/Terminal%20Network.dc.html?console#wall'); await page.waitForURL(/\/wall\.html/);
  await page.goto('/wall.html?dwell=2');
  await expect(current(page)).toHaveText('Network', { timeout: 20000 });
  // it moves on by itself
  await expect(current(page)).toHaveText('Key figures', { timeout: 8000 });
  await expect(page.locator('.w-slide.on .w-figs')).toContainText('Stock in the network');
  await expect(current(page)).toHaveText('Ships', { timeout: 8000 });
  await expect(page.locator('.w-slide.on .w-bar').first()).toBeVisible();
  // Space pauses: the view holds, and says so
  await page.keyboard.press('Space');
  await expect(page.locator('.w-state')).toContainText('Paused');
  const held = await current(page).innerText();
  await page.waitForTimeout(3500);
  await expect(current(page)).toHaveText(held);
  // arrows step while paused: on to the busiest terminal's schematic and back
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.w-slide.on svg[aria-label^="Illustrative operational schematic"]')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.w-ttl p')).toContainText('Busiest terminal now');
  await page.keyboard.press('ArrowLeft'); await expect(current(page)).toHaveText('Ships');
  // a mouse move shows the controls; they work like the keys
  await page.mouse.move(400, 400); await page.mouse.move(420, 410);
  const resume = page.getByRole('button', { name: 'Resume' }); await expect(resume).toBeVisible(); await resume.click();
  await expect(page.locator('.w-state')).not.toContainText('Paused');
  await expect(current(page)).not.toHaveText('Ships', { timeout: 8000 });
  // Esc goes back to the console
  await page.keyboard.press('Escape');
  await page.waitForURL(/Terminal%20Network\.dc\.html/);
  await page.waitForSelector('nav[aria-label="Primary"]', { timeout: 20000 });
  expect(errs).toEqual([]);
});
