const { test, expect } = require('@playwright/test');
const H = require('./helpers');
for(const [width,user] of [[1440,'r.hakim'],[390,'management']]) {
  test('Shift desk · station, cutoff and demand at '+width, async ({page,context})=>{
    await page.setViewportSize({width,height:980});
    await H.vendorReact(context);
    await H.shell(context,{screen:'desk',scope:'terminal',terminalId:'SBY',theme:width>400?'light':'dark'});
    await H.signIn(page,user);
    const errors=H.errors(page);
    await H.openConsole(page,'.sd-root');
    const tab=name=>page.locator('.sd-tabs').getByRole('button',{name,exact:true}).click();
    await tab('Dispatch');
    await expect(page.getByRole('table',{name:'Station risk'})).toBeVisible();
    await page.getByLabel('Delay stress').selectOption('4');
    await expect(page.getByText('Forecast gap',{exact:true})).toBeVisible();
    await tab('Stock & close');
    await expect(page.getByRole('table',{name:'Tank reconciliation'})).toBeVisible();
    if(user==='r.hakim'){
      await page.getByLabel('Review note or revision reason').fill('Test cutoff with source tickets');
      await page.getByRole('button',{name:'Sign shift cutoff'}).click();
      await expect(page.getByText('Download shift record')).toBeVisible();
      await page.reload();
      await page.locator('.sd-tabs').waitFor();
      await tab('Stock & close');
      await expect(page.getByText('Download shift record')).toBeVisible();
    }else await expect(page.getByRole('button',{name:'Sign shift cutoff'})).toHaveCount(0);
    await tab('Contracts');
    await expect(page.getByRole('table',{name:'Custody agreements'})).toBeVisible();
    await tab('Outlook');
    await expect(page.locator('.sd-root svg[aria-label^="Free stock projection"]')).toBeVisible();
    expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button',{name:/Open blend science/}).click();
    await expect(page.getByLabel('Research grade')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
