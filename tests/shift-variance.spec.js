const { test,expect }=require('@playwright/test');
const H=require('./helpers');
const at=minutes=>new Date(Date.UTC(2026,11,11,0,minutes));
const tab=(page,name)=>page.locator('.sd-tabs').getByRole('button',{name,exact:true}).click();
const issue=page=>page.locator('.sd-event').filter({hasText:'T-09 ·'});
async function open(page,context){
  await page.clock.setFixedTime(at(0)); // 07:00 WIB
  await H.vendorReact(context);
  await H.signIn(page,'r.hakim');
  await H.shell(context,{screen:'desk',scope:'terminal',terminalId:'SBY',motion:'off'});
  await H.openConsole(page,'.sd-root');
  await tab(page,'Stock & close');
  await page.getByRole('table',{name:'Tank reconciliation'}).getByRole('button',{name:'T-09',exact:true}).click();
  await correction(page,2,'Test-1');
  await tab(page,'Decisions');
  await page.getByLabel('Find',{exact:true}).fill('VAR/SBY/T-09');
  await expect(issue(page)).toContainText('07:30 WIB');
}
async function correction(page,kl,ref){
  const details=page.locator('details').filter({hasText:'Post a documented book correction · T-09'});
  if(await details.getAttribute('open')===null)await details.locator('summary').click();
  await page.getByLabel('Book change (kL)').fill(String(kl));
  await page.getByLabel('Unique evidence reference').fill(ref);
  await page.getByLabel('Correction reason').fill('Test variance');
  await page.getByRole('button',{name:'Post correction'}).click();
  await expect(page.getByLabel('Book change (kL)')).toHaveValue('');
}
test('an unassigned tank gap ages across reload and handover, respects a new check and resets after correction',async({page,context})=>{
  const errors=H.errors(page);
  await open(page,context);
  await tab(page,'Stock & close');
  await page.getByLabel('Review note or revision reason').fill('Variance open at handover');
  await page.getByRole('button',{name:'Acknowledge handover'}).click();
  await expect(page.getByRole('button',{name:'Download handover'})).toBeVisible();
  await page.clock.setFixedTime(at(31));
  // Load the desk before the correction journal. An empty first paint must not resolve a case.
  let release;
  const ready=new Promise(resolve=>{release=resolve;});
  await page.route(/\/sync\.js(?:\?|$)/,async route=>{await ready;await route.fulfill({path:require.resolve('../sync.js')});},{times:1});
  await page.reload({waitUntil:'domcontentloaded'});
  try{await page.locator('.sd-root').waitFor();}finally{release();}
  await page.getByLabel('Find',{exact:true}).fill('VAR/SBY/T-09');
  await expect(issue(page)).toContainText('07:30 WIB');
  await expect(issue(page)).toContainText('Review now');
  await page.getByLabel('Next check').selectOption('15');
  await page.getByLabel('Handover note or evidence').fill('Investigate discrepancy');
  await page.getByRole('button',{name:'Assign and acknowledge'}).click();
  await expect(issue(page)).toContainText('07:46 WIB');
  await page.getByRole('button',{name:/Review T-09 in Stock/}).click();
  await correction(page,-2,'Test-2');
  await tab(page,'Decisions');
  await page.getByLabel('Find',{exact:true}).fill('VAR/SBY/T-09');
  await expect(issue(page)).toHaveCount(0);
  await tab(page,'Stock & close');
  await page.getByRole('table',{name:'Tank reconciliation'}).getByRole('button',{name:'T-09',exact:true}).click();
  await correction(page,2,'Test-3');
  await tab(page,'Decisions');
  await page.getByLabel('Find',{exact:true}).fill('VAR/SBY/T-09');
  await expect(issue(page)).toContainText('08:01 WIB');
  await expect(issue(page)).not.toContainText('Acknowledged');
  expect(errors).toEqual([]);
});

test('a network variance opens the exact tank and day in Stock & close and on the map',async({page,context})=>{
  const errors=H.errors(page);
  await open(page,context);
  await page.locator('.sd-root').getByLabel('Scope').selectOption('PLM');
  await page.locator('.sd-root').getByLabel('Scope').selectOption('');
  await page.getByRole('button',{name:/Review T-09 in Stock/}).click();
  await expect(page.locator('.sd-root').getByLabel('Scope')).toHaveValue('SBY');
  await expect(page.getByLabel('Local period')).toHaveValue('day');
  await expect(page.getByRole('table',{name:'Tank reconciliation'}).locator('tr.sd-sel')).toContainText('T-09');
  await expect(page.getByText('Movements · T-09')).toBeVisible();
  await page.getByRole('button',{name:/View T-09 on site map/}).click();
  await expect(page.locator('svg.at-plan g[aria-label^="T-09 "]')).toHaveAttribute('aria-pressed','true',{timeout:15000});
  await page.getByRole('button',{name:'Back to evidence'}).click();
  await expect(page.getByLabel('Local period')).toHaveValue('day');
  await expect(page.getByText('Movements · T-09')).toBeVisible();
  expect(errors).toEqual([]);
});
