const { test, expect } = require('@playwright/test');
const H = require('./helpers');

// A pre-release shell can keep a cached module while the screen templates
// revalidate. Recreate the two API differences without a second simulation.
async function mixedVersion(page, context, screen, staleLoads = 1) {
  await H.vendorReact(context);
  await H.signIn(page);
  await page.addInitScript(screen => {
    if (new URL(location.href).searchParams.has('tn-refresh')) return;
    localStorage.setItem('tnops:shell', JSON.stringify({v:3,theme:'dark',screen,terminalId:'PLM',scope:'terminal'}));
    localStorage.setItem('tnops:trf', JSON.stringify({view:'term',sel:{}}));
    localStorage.setItem('tnops:test-unrelated','keep');
  },screen);
  let entries=0;
  const errors=H.errors(page);
  page.on('request',r=>{if(r.isNavigationRequest() && r.frame()===page.mainFrame())entries++;});
  await page.route(/\/data\.js\?v=\d+$/,route=>{
    if(entries>staleLoads)return route.fallback();
    return route.fulfill({contentType:'text/javascript',body:`
      export * from './data.js?fixture';
      import * as current from './data.js?fixture';
      export const cargoReconciliation=undefined;
      export function projection(...args) {
        const { stats, ...legacy }=current.projection(...args);
        return legacy;
      }`});
  });
  await page.goto('/Terminal%20Network.dc.html?console&keep=1#review');
  return {errors, entries:()=>entries};
}

for (const screen of ['transfers','insights']) {
  test('recovers a stale shell in '+screen,async({page,context})=>{
    const session=await mixedVersion(page,context,screen);
    const target=screen==='transfers'?page.locator('section[aria-label="Reconciliation"]'):page.getByText(/90th percentile .*kL\/day/).first();
    await expect(target).toBeVisible({timeout:15000});
    expect(session.entries()).toBe(2);
    expect(new URL(page.url()).searchParams.get('keep')).toBe('1');
    expect(new URL(page.url()).hash).toBe('#review');
    expect(await page.evaluate(()=>localStorage.getItem('tnops:test-unrelated'))).toBe('keep');
    await expect(page.locator('body')).not.toContainText('.renderVals()');
    expect(session.errors).toEqual([]);
  });
}
test('persistently stale data stops after one refresh and offers a retry',async({page,context})=>{
  const session=await mixedVersion(page,context,'transfers',2);
  await expect(page.getByRole('button',{name:'Retry update'})).toBeVisible({timeout:12000});
  expect(session.entries()).toBe(2);
  await expect(page.locator('body')).not.toContainText('.renderVals()');
  await page.getByRole('button',{name:'Retry update'}).click();
  await expect(page.locator('section[aria-label="Reconciliation"]')).toBeVisible({timeout:15000});
  expect(session.entries()).toBe(3);
  expect(session.errors).toEqual([]);
});
