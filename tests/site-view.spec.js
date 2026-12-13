const {test,expect}=require('@playwright/test');
const H=require('./helpers');

// Test the canvas itself. Picking must work with labels hidden, after a
// camera move, and after the user selects the asset from the list.
test('3D site picks the physical tank and opens the same cutaway',async({page,context})=>{
  await page.clock.setFixedTime(new Date('2026-12-11T00:00:00Z'));
  await H.vendorReact(context);
  await H.shell(context,{theme:'light',screen:'terminal',scope:'terminal',terminalId:'SBY'});
  const errors=H.errors(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await H.signIn(page);
  await H.openConsole(page,'svg.at-plan');
  await page.getByRole('button',{name:'3D site',exact:true}).click();
  const site=page.locator('dialog.tn-site3d'), select=site.locator('select');
  await expect(site.locator('canvas')).toBeVisible({timeout:15000});
  const bar=site.locator('.site-op-bar');
  expect((await bar.boundingBox()).height).toBeGreaterThanOrEqual(32);
  await site.locator('.tanks').click();
  await site.locator('.port').click();
  await site.locator('.north').click();
  await site.locator('.reset').click();
  const marker=site.locator('.mark[data-asset^="tank:"]:visible').first();
  const id=(await marker.getAttribute('data-asset')).slice(5);
  await marker.click();
  await expect(select).toHaveValue('tank:'+id);
  await expect(site.locator('h3')).toContainText(id);
  await site.locator('.labels-toggle').click();
  await select.selectOption('tank:T-01');
  await expect(site.locator('h3')).toContainText('T-01');
  await site.locator('canvas').click();
  const cut=page.getByRole('dialog',{name:'3D view of the tank'});
  await expect(cut.locator('.t3d-title h2')).toContainText('T-01',{timeout:15000});
  await page.keyboard.press('Escape');
  await expect(cut).toHaveCount(0);
  await expect(site).toBeVisible({timeout:15000});
  await expect(select).toHaveValue('tank:T-01');
  await expect(site.locator('.labels-toggle')).toHaveAttribute('aria-pressed','false');
  await page.keyboard.press('Escape');
  await expect(site).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('two fast tank presses on a phone create a single viewer and Back returns to that tank',async({page,context})=>{
  await H.vendorReact(context);await H.signIn(page);
  const errors=H.errors(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/app/#/terminals/terminal~PLM/tank~PLM~T-09');
  await page.getByText('View in 3D',{exact:true}).evaluate(el=>{el.click();el.click();});
  const view=page.getByRole('dialog',{name:'3D view of the tank'});
  // Wait for the lazy-loaded renderer just as the single-tap test does.
  await expect(view.locator('canvas')).toBeVisible({timeout:15000});
  await expect(view).toHaveCount(1);
  await expect(view.locator('.t3d-title h2')).toContainText('T-09');
  await page.setViewportSize({width:844,height:390});
  await expect(view.locator('canvas')).toBeVisible({timeout:15000});
  await expect(view.locator('.t3d-title h2')).toContainText('T-09');
  await page.goBack();
  await expect(view).toHaveCount(0);
  await expect(page).toHaveURL(/tank~PLM~T-09/);
  expect(errors).toEqual([]);
});
