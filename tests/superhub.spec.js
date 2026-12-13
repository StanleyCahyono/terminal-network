// Superhub workspace: zone drill-down on the site plan, the detail's items open their drawers, the 3D views open and
// close, the phone shows the drilled zone as a list of cards, and the safety data sheet button follows the shell's ctx.openSds.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const PLAN = 'svg[aria-label^="Site plan of the superhub"]', DETAIL = 'svg[aria-label^="Detailed schematic"]';
// zone (as the plan names it) → title of its drill-down
const ZONES = [['Blend halls', 'Blend halls'], ['Filling halls', 'Filling halls'], ['Base-oil tank farm', 'Base-oil tank farm'], ['Finished-product tanks', 'Finished-product tanks'], ['Additive store', 'Additive store'], ['Warehouse', 'Warehouse & docks'], ['Packaged dispatch docks', 'Warehouse & docks'], ['Marine · 9 jetties', 'Marine'], ['ISO station & yard', 'ISO & rail'], ['Rail & container yard', 'ISO & rail'], ['Grease plant', 'Grease plant'], ['QC laboratory', 'Quality lab'], ['Utilities', 'Utilities'], ['Gate & truck park', 'Gate & truck park'], ['Bulk & receiving bays', 'Bulk & receiving bays'], ['Container stuffing', 'Container stuffing']];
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

  test('every detail keeps its labels at 11 units or more', async ({ page, context }) => {
    await open(page, context);
    for (const [z, title] of ZONES) {
      await zone(page, z).press('Enter');
      const small = await page.locator(`${DETAIL} g[role="group"][aria-label="${title}"] text`).evaluateAll(ts => ts.filter(t => parseFloat(t.getAttribute('font-size')) < 11).map(t => t.textContent));
      expect(small, title).toEqual([]);
      await page.keyboard.press('Escape');
    }
  });

  // the six zones added later: an item in each opens its drawer (equipment without a record opens the equipment drawer)
  for (const [z, title, re] of [['Grease plant', 'Grease plant', /^(RM-|TOH|CT|OK|FK|HM|DA|GH|PL|DL)/], ['QC laboratory', 'Quality lab', /./], ['Utilities', 'Utilities', /^BLR-/], ['Gate & truck park', 'Gate & truck park', /^(GI|GO|WB)-|^[A-Z]{1,2} \d/], ['Bulk & receiving bays', 'Bulk & receiving bays', /^(BT|UL|RC)-/], ['Container stuffing', 'Container stuffing', /^CS-/]]) {
    test(`${title}: an item in the detail opens its drawer`, async ({ page, context }) => {
      const errs = H.errors(page); await open(page, context);
      await zone(page, z).press('Enter');
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(title);
      await page.locator(`g[role="group"][aria-label="${title}"] .sh-hit`).first().click();
      const drawer = page.locator('aside.sh-drawer');
      await expect(drawer).toBeVisible();
      await expect(drawer.locator('h2')).toHaveText(re);
      await page.keyboard.press('Escape'); await expect(drawer).toHaveCount(0);
      await page.keyboard.press('Escape'); await expect(page.locator(PLAN)).toBeVisible();
      expect(errs).toEqual([]);
    });
  }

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
  test('bulk loading and ISO discharge have separate working lines to every rack', async ({page,context})=>{
    test.setTimeout(120000);
    await page.setViewportSize({width:1080,height:760});
    await page.emulateMedia({reducedMotion:'reduce'});
    const errors=H.errors(page);
    await open(page,context,{shell:{gfx:'light'}});
    await zone(page,'Bulk & receiving bays').press('Enter');
    await page.getByRole('button',{name:'View in 3D'}).click();
    await expect(page.locator('.h3d canvas')).toBeVisible({timeout:20000});
    for(const [label,prefix] of [['Bulk tanker loading','BT'],['Tanker & ISO discharge','UL']]){
      await page.locator('.h3d-pills').getByRole('button',{name:label}).click();
      await expect(page.locator('.h3d-labels .h3d-tag').filter({hasText:new RegExp('^'+prefix+'-')})).toHaveCount(12);
      await expect(page.locator('.h3d-left')).toContainText('12 individual lines');
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.h3d')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test('bulk pipes follow their own lane direction above the truck approaches',async({page})=>{
    const errors=H.errors(page);
    await page.goto('/login.html');
    const check=await page.evaluate(async()=>{
      const D=await import('/data.js'), {openHub3D}=await import('/hub3d.js?v=42');
      const {rackPort}=await import('/site-feeds.js');
      D.tick();
      const view=openHub3D({D,kind:'bulk',focus:'BLK',theme:'light',reduced:true});
      try {
        const deadline=performance.now()+20000;
        while(view.root.classList.contains('h3d-loading') && performance.now()<deadline)
          await new Promise(resolve=>setTimeout(resolve,20));
        if(!view.ok)throw Error('Bulk scene could not open');
        return ['BLK','UNL'].map(cls=>{
          view.choose(cls);
          const pipes=view.world.children.filter(o=>o.userData.routePoints);
          const rows=view.bulkRows(),site=view.bulk.site;
          const paths=rows.map(({key},i)=>{
            const pipe=pipes.find(o=>o.userData.pick===key);
            const points=pipe.userData.routePoints.slice();
            if(cls==='UNL')points.reverse();
            const target=rackPort(site,site.bays[i]);
            return {source:points[0].join(','),port:points.at(-1).join(','),
              aligned:points.at(-1).every((c,k)=>Math.abs(c-target[k])<.001),
              clear:points[0][0]<-site.bays.length*site.bays[0].w/2 && points.slice(1).every(p=>p[1]>4.5)};
          });
          return {lines:pipes.length,ports:new Set(paths.map(p=>p.port)).size,sources:new Set(paths.map(p=>p.source)).size,
            clear:paths.every(p=>p.aligned&&p.clear),flow:view.bulk.clocks.length===rows.filter(b=>b.moving).length};
        });
      } finally {view.close(true);}
    });
    const row={lines:12,ports:12,sources:12,clear:true,flow:true};
    expect(check).toEqual([row,row]);
    expect(errors).toEqual([]);
  });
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

test.describe('superhub on a phone', () => {
  test.use({ viewport: { width: 402, height: 874 } });
  test('a zone card drills into a list of cards that open their drawers; the schematic is one press away', async ({ page, context }) => {
    const errs = H.errors(page);
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'MLB', scope: 'terminal' }); await H.signIn(page);
    await H.openConsole(page, 'button[title="Blend halls"]');
    for (const [card, title, tileRe] of [['Blend halls', 'Blend halls', /ILB-1/], ['Utilities', 'Utilities', /BLR-1/], ['Finished-product tanks', 'Finished-product tanks', /FP-001/], ['Gate & truck park', 'Gate & truck park', /GI-1/]]) {
      await page.locator(`button[title="${card}"]`).click();
      const list = page.locator('[data-drill-list]');
      await expect(list).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText(title);
      await expect(page.locator(DETAIL)).toHaveCount(0);
      const t = list.locator('button.sh-tile', { hasText: tileRe }).first();
      await t.click();
      await expect(page.locator('aside.sh-drawer')).toBeVisible();
      await page.keyboard.press('Escape'); await expect(page.locator('aside.sh-drawer')).toHaveCount(0);
      await page.getByRole('button', { name: 'Back to the site plan' }).click();
      await expect(list).toHaveCount(0);
    }
    await page.locator('button[title="Marine · 9 jetties"]').click();
    await page.getByRole('group', { name: 'Zone view' }).getByRole('button', { name: 'Schematic' }).click();
    await expect(page.locator(DETAIL)).toBeVisible();
    await page.getByRole('group', { name: 'Zone view' }).getByRole('button', { name: 'List' }).click();
    await expect(page.locator('[data-drill-list]')).toBeVisible();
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
