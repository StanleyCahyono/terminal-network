// Phone app tests: every tab and the insights screen open without errors; the alarm tab is gone; the network map, site
// plan replay, what-if planner and activity log work; and a sweep taps every control on the main screens.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const SW = require('./sweep');
test.use({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
test('app screens open without errors', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  for (const r of ['#/overview', '#/overview/insights', '#/terminals', '#/transfers', '#/more', '#/more/map', '#/more/whatif', '#/more/activity']) { await page.goto('/app/' + r); await page.waitForTimeout(1200); }
  expect(errs).toEqual([]);
  await expect(page.getByRole('button', { name: /^Alarms/ })).toHaveCount(0);
});

test('terminal screen shows the site plan', async ({ page, context }) => {
  await H.vendorReact(context); await H.signIn(page); await page.goto('/app/#/terminals/terminal~PLM');
  await expect(page.locator('.siteplan svg')).toBeVisible({ timeout: 15000 });
});

test('network map: tapping a terminal opens it', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page); await page.goto('/app/#/home');
  const dot = page.locator('.nm-hit[data-term="UPG"]');
  await expect(dot).toBeAttached({ timeout: 15000 });
  await dot.click();
  await expect(page).toHaveURL(/terminal~UPG/);
  await expect(page.getByRole('heading', { name: 'Integrated Terminal Makassar' })).toBeVisible();
  // the full map: Java preset, and a terminal there opens too
  await page.goto('/app/#/home/map~java');
  await expect(page.locator('.nm-hit[data-term="SBY"]')).toBeAttached({ timeout: 15000 });
  await page.locator('.nm-hit[data-term="SBY"]').dispatchEvent('click');
  await expect(page).toHaveURL(/terminal~SBY/);
  expect(errs).toEqual([]);
});

test('site plan replay: the slider moves the time', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page); await page.goto('/app/#/terminals/terminal~PLM');
  await expect(page.locator('.siteplan svg')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Replay 24 h' }).click();
  const time = page.locator('.rp-time'), ago = page.locator('.rp-ago');
  await expect(ago).toHaveText('6 h ago');
  const t0 = await time.innerText();
  await page.getByRole('slider', { name: 'Time' }).fill('-1200');
  await expect(ago).toHaveText('20 h ago');
  expect(await time.innerText()).not.toBe(t0);
  await expect(page.locator('.rp-badge')).toContainText('Replay');
  await page.getByRole('button', { name: 'Back to live' }).click();
  await expect(page.getByRole('button', { name: 'Replay 24 h' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('what if: a ready-made scenario shows results and is kept', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  await page.goto('/app/#/more/whatif'); await page.evaluate(() => localStorage.removeItem('tnops:wif-app')); await page.reload();
  await expect(page.getByText('No scenario yet')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: /Network demand \+30/ }).click();
  await expect(page.getByText('Worse off')).toBeVisible();
  await expect(page.getByText(/^Effect · \d+ products?$/i)).toBeVisible();
  await expect(page.locator('.chart svg')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Network demand \+30/ })).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
  await expect(page.getByText('Worse off')).toBeVisible();
  expect(errs).toEqual([]);
});

test('activity log lists an action as it happens', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  await page.goto('/app/#/more/activity');
  await expect(page.locator('h1', { hasText: 'Activity' })).toBeVisible({ timeout: 15000 });
  // the app's own data module (same URL, same instance): add a note to a live transfer as another person would
  const id = await page.evaluate(async () => { const D = await import('/data.js?v=42'); const tr = D.TRANSFERS.find(x => x.state === 'In progress'); D.act('transfer.note', { id: tr.id, text: 'Hose pressure checked' }, 'R. Hakim · Shift supervisor', { term: tr.term }); return tr.id; });
  const row = page.getByRole('button', { name: new RegExp(`Note on ${id}`) });
  await expect(row).toBeVisible();
  await expect(row).toContainText('R. Hakim');
  await row.click();
  await expect(page).toHaveURL(new RegExp(`transfer~${id}`));
  expect(errs).toEqual([]);
});

test('every control on the main screens works', async ({ page, context }) => {
  test.setTimeout(480000);
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  await context.addInitScript(() => { const v = JSON.parse(localStorage.getItem('tnops:app') || '{}'); v.installSeen = true; localStorage.setItem('tnops:app', JSON.stringify(v)); });
  const base = new URL(page.url() === 'about:blank' ? (test.info().project.use.baseURL || 'http://localhost:4173') : page.url()).origin;
  const routes = ['#/home', '#/home/map~all', '#/terminals/terminal~PLM', '#/terminals/terminal~PLM/tank~PLM~T-15', '#/transfers', '#/more', '#/more/settings', '#/more/whatif', '#/more/activity'];
  const problems = [];
  for (const r of routes) { const o = { errs, swipe: r === routes[2], cap: 45, budget: 30000 }; const { found } = await SW.sweepRoute(page, base, r, o); problems.push(...found.filter(f => !f.note && !/nothing happened/.test(f.what))); }
  expect(errs).toEqual([]);
  expect(problems).toEqual([]);
});

test('the sign-in page turns away a wrong password and keeps people out of the console', async ({ page, context }) => {
  await H.vendorReact(context);
  await page.goto('/Terminal%20Network.dc.html?console'); await page.waitForURL(/login\.html/, { timeout: 15000 });
  await page.fill('#u', 'management'); await page.fill('#p', 'not-the-password'); await page.click('#go');
  await expect(page.getByText(/not right|Too many attempts/)).toBeVisible({ timeout: 15000 });
});
test('the app opens a tank\'s safety data sheet', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page); await H.signIn(page);
  await page.goto('/app/#/terminals/terminal~PLM/tank~PLM~T-09');
  await page.getByText('Safety data sheet', { exact: true }).click();
  await expect(page.getByText('UN 1202 · Class 3 · PG III')).toBeVisible({ timeout: 10000 });
  await expect(page.getByText('H226', { exact: true })).toBeVisible();
  const href = await page.getByRole('link', { name: 'Download PDF' }).getAttribute('href');
  expect(href).toMatch(/^\.\.\/sds\/.+\.pdf$/);
  const res = await page.request.get(new URL(href, page.url()).href);
  expect(res.status()).toBe(200); expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
  expect(errs).toEqual([]);
});

test('phone site atlas changes layers, opens a tank and returns to the plan', async ({page,context})=>{
  await H.vendorReact(context);const errors=H.errors(page);await H.signIn(page);
  await page.setViewportSize({width:390,height:895});
  await page.goto('/app/#/terminals/terminal~PLM');
  const layer=page.getByRole('tablist',{name:'Plan layer'}).getByRole('tab',{name:'Available'});
  await layer.click();
  await expect(layer).toHaveAttribute('aria-selected','true');
  await expect(page.locator('[data-map-sources=PLM] summary')).toContainText('26 tank positions');
  const entry=page.getByRole('button',{name:'Explore 3D site'});
  await entry.click();
  const site=page.locator('dialog.tn-site3d');
  await expect(site).toBeVisible();
  const select=site.locator('select');
  await expect(select.locator('option').nth(4)).toBeAttached();
  const tank=await select.locator('option').evaluateAll(os=>os.find(o=>o.label.includes('T-01'))?.value);
  expect(tank).toBeTruthy();
  await select.selectOption(tank);
  await site.getByRole('button',{name:'Cutaway'}).click();
  await expect(page.getByRole('button',{name:'Whole tank'})).toBeVisible({timeout:15000});
  await expect(site).toBeHidden();
  await page.goBack();
  await expect(page.getByRole('button',{name:'Whole tank'})).toHaveCount(0);
  await expect(site).toBeVisible({timeout:15000});
  await expect(select).toHaveValue(tank);
  await page.goBack();
  await expect(site).toHaveCount(0);
  await expect(page.locator('.siteplan svg')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the phone tank selector opens a small tank and Back returns to the same terminal',async({page,context})=>{
  const errors=H.errors(page);
  await H.vendorReact(context);await H.signIn(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/app/#/terminals/terminal~VPK');
  const select=page.getByRole('combobox',{name:'Open a tank by ID'});
  await select.selectOption('T-35');
  await expect(page).toHaveURL(/tank~VPK~T-35$/);
  await expect(page.getByText('View in 3D',{exact:true})).toBeVisible();
  await page.goBack();
  await expect(select).toHaveValue('');
  await expect(page.locator('.siteplan svg.at-plan')).toBeVisible();
  expect(errors).toEqual([]);
});
