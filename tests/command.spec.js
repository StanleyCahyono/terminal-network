const {test,expect}=require('@playwright/test');
const H=require('./helpers');
async function start(page,context,phone=false){
  await page.clock.setFixedTime(new Date('2026-12-11T00:00:00Z'));
  await H.vendorReact(context);
  await H.shell(context,{theme:'dark',screen:'command',scope:'network',terminalId:'SBY'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await H.signIn(page);
  if(phone){
    await page.setViewportSize({width:390,height:845});
    await page.goto('/app/#/more');
    await page.getByText('Command centre',{exact:true}).first().click();
  }else await H.openConsole(page,'.cc');
  await expect(page.locator('.cc .cc-plot svg')).toBeVisible({timeout:15000});
  return page.locator('.cc');
}
test('Command centre compares demand, imports dated grades locally and inspects loading schedules',async({page,context})=>{
  const errors=H.errors(page),app=await start(page,context);
  const tab=name=>app.locator('.cc-tabs').getByText(name,{exact:true}).click();
  await expect(app.locator('.cc-decision')).toHaveCount(5);
  await expect(app.locator('.cc-metric')).toHaveCount(6);
  await expect(app.locator('.cc-gross')).toContainText(/US\$(1\.[5-9]\d|2\.00)\/kL/);
  const initial=await app.locator('.cc-summary').innerText();
  await app.getByLabel('Demand',{exact:true}).selectOption('1.25');
  await expect(app.locator('.cc-summary')).not.toHaveText(initial,{useInnerText:true});
  await app.getByLabel('Inbound delay').selectOption('6');
  await app.getByRole('button',{name:'Reset'}).click();
  await expect(app.locator('.cc-summary')).toHaveText(initial,{useInnerText:true});
  await app.getByLabel('Command scope').selectOption('SBY');
  await tab('Logistics');
  await expect(app.locator('.cc-plan')).toHaveCount(3);
  await app.locator('.cc-plan').last().click();
  await expect(app.locator('.cc-plan').last()).toHaveAttribute('aria-pressed','true');
  await expect(app.getByRole('table',{name:'Transfer sequence'})).toBeVisible();
  await tab('Exposure');
  await expect(app.getByRole('table',{name:'Fuel revenue'})).toContainText(/US\$(1\.[5-9]\d|2\.00)/);
  await expect(app.getByRole('table',{name:'Terminal grades'})).toContainText('SBY');
  await tab('Methods');
  const file=app.locator('input[type=file]');
  const send=csv=>file.setInputFiles({name:'demand.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await send('date,terminal,grade,kl\n2026-12-11,SBY,R92,-1');
  await expect(app.getByRole('alert')).toBeVisible();
  const date=i=>new Date(Date.UTC(2026,11,10-i)).toISOString().slice(0,10);
  await send('date,terminal,grade,kl\n'+Array.from({length:35},(_,i)=>date(i)+',SBY,R92,'+(420+i)).join('\n'));
  await expect(app.getByRole('status')).toContainText('35 rows');
  await expect(app.getByRole('table',{name:'Holdout results'})).toContainText('Imported daily demand');
  await app.getByRole('button',{name:'Clear imported demand'}).click();
  await expect(app.getByRole('table',{name:'Holdout results'})).not.toContainText('Imported daily demand');
  await expect(app).not.toContainText(/NaN|undefined|Infinity/);
  expect(errors).toEqual([]);
});

test('Phone command centre fits the screen and isolates the selected terminal',async({page,context})=>{
  const errors=H.errors(page),app=await start(page,context,true);
  await app.getByLabel('Command scope').selectOption('JUA');
  await expect(app.getByLabel('Terminal and product')).toHaveValue(/^JUA\//);
  for(const title of ['Overview','Logistics','Exposure','Methods']){
    await app.locator('.cc-tabs').getByText(title,{exact:true}).click();
    expect(await app.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('Forecast opens site risk, compares tanks, follows a movement and replays without changing the clock',async({page,context})=>{
  test.setTimeout(120000);
  const errors=H.errors(page),app=await start(page,context);
  await app.getByLabel('Command scope').selectOption('SBY');
  await app.getByLabel('Inbound delay').selectOption('6');
  await app.getByText('3D risk map',{exact:false}).click();
  const site=page.locator('dialog.tn-site3d');
  await expect(site.locator('.op-summary')).toContainText('inbound +6 h',{timeout:20000});
  await site.locator('.layer-menu').click();
  await site.locator('[data-layer=quality]').click();
  await expect(site.locator('.op-summary')).toContainText('Release status');
  await site.locator('.compare-toggle').click();
  const menu=site.locator('select');
  await menu.selectOption('tank:T-01');
  await menu.selectOption('tank:T-02');
  await expect(site.locator('.compare-row')).toHaveCount(2);
  await site.locator('.follow-toggle').click();
  await site.locator('[data-transfer]').first().click();
  await expect(site.locator('progress[aria-label="Transfer progress"]')).toBeVisible();
  await site.locator('.replay-toggle').click();
  const slider=site.locator('.replay-slider');
  await slider.fill('-360');
  await expect(slider).toHaveAttribute('aria-valuetext',/6 h (0 min )?ago/);
  await site.locator('.now').click();
  await expect(site.locator('.stamp')).toContainText('07:00');
  await site.locator('.close').click();
  await expect(site).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Command metrics reconcile with pricing, fees, dispatch and recorded balances',()=>{
  const {execFileSync}=require('node:child_process');
  execFileSync(process.execPath,[require('node:path').join(__dirname,'command-check.mjs')]);
});
