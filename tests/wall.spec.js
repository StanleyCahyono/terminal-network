// Wall mode (wall.html, wall.js): opens from the console's user menu and from its own address, cycles through its views,
// Space pauses, the arrows step, Esc goes back to the console. Every terminal has a schematic view; the four aviation fuel
// terminals share one, two by two.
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
  // arrows step while paused: on to the busiest terminal's schematic (or the aviation grid, when an airport leads) and back
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.w-slide.on svg[aria-label^="Illustrative operational schematic"]').first()).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.w-ttl p')).toContainText('kL/h moving');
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

test('wall mode shows every terminal: one view each, up to four aviation fuel terminals per grid, two views mounted at a time', async ({ page, context }) => {
  test.setTimeout(120000);
  await H.vendorReact(context); await H.shell(context, { theme: 'dark' }); const errs = H.errors(page);
  await H.signIn(page);
  await page.goto('/wall.html?dwell=600');
  await expect(current(page)).toHaveText('Network', { timeout: 20000 });
  const T = await page.evaluate(async () => { const D = await import('./data.js?v=42'); return D.TERMINALS.map(t => ({ id: t.id, name: t.name, short: t.short, kind: t.kind })); });
  const aft = T.filter(t => /^Aviation fuel/.test(t.kind)), others = T.filter(t => !/^Aviation fuel/.test(t.kind));
  expect(aft).toHaveLength(19);
  const shownAirports = [];
  expect(others.map(t => t.id)).toContain('BLG'); // strategic aviation storage is a terminal of its own
  // map, key figures, ships, one view per other terminal (the superhub included), one aviation grid per four airports
  const n = 3 + others.length + Math.ceil(aft.length / 4);
  await expect(page.locator('.w-prog li:not(.w-grp)')).toHaveCount(n);
  const seen = [await page.locator('.w-ttl h1').innerText()];
  for (let i = 1; i < n; i++) {
    const before = await current(page).textContent();
    await page.keyboard.press('ArrowRight');
    await expect(current(page)).not.toHaveText(before);
    const on = page.locator('.w-slide.on');
    const k = await on.getAttribute('data-k');
    if (k === 'aft') {
      const ids=await on.locator('.w-q').evaluateAll(rows=>rows.map(q=>q.dataset.id));
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.length).toBeLessThanOrEqual(4);
      shownAirports.push(...ids);
      await expect(on.locator('svg[aria-label^="Illustrative operational schematic"]')).toHaveCount(ids.length, { timeout: 15000 });
      for(const id of ids)await expect(on.locator('.w-q[data-id="'+id+'"] h2')).toBeVisible();
      await expect(on.locator('.w-q li')).toHaveCount(ids.length*4);
    } else if (k === 'term') {
      await expect(on.locator('svg[aria-label^="Illustrative operational schematic"]')).toHaveCount(1, { timeout: 15000 });
      await expect(on.locator('.w-tfigs')).toContainText('Tank farm');
    } else if (k === 'hub') {
      await expect(on.locator('svg[aria-label^="Site plan of the superhub"]')).toBeVisible({ timeout: 15000 });
      await expect(on.locator('.w-tfigs')).toContainText('Output today');
    }
    seen.push(await page.locator('.w-ttl h1').innerText());
  }
  // every view was reached once, and one more step comes back round to the map
  expect(new Set(seen).size).toBe(n);
  expect(seen.slice(0, 3)).toEqual(['Network', 'Key figures', 'Ships']);
  for (const t of others) expect(seen).toContain(t.name);
  expect(shownAirports.sort()).toEqual(aft.map(t=>t.id).sort());
  for (const t of aft) expect(seen).not.toContain(t.name);
  // only the view on screen and the next one are kept, beside the map, key figures and ships
  await page.waitForTimeout(1500);
  expect(await page.locator('.w-slide').count()).toBeLessThanOrEqual(5);
  await page.keyboard.press('ArrowRight'); await expect(current(page)).toHaveText('Network');
  await expect(page.locator('.w-prog li.w-grp > span')).toHaveText('Terminals');
  expect(errs).toEqual([]);
});
