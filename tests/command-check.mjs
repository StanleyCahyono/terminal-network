// Standalone command-centre checks. Run with node tests/command-check.mjs.
import assert from 'node:assert/strict';
Date.now = () => Date.UTC(2026,11,11,0,0);
globalThis.localStorage = {getItem(k){ return this[k] ?? null; },setItem(k,v){ this[k]=v; }};
const D = await import('../data.js');
const {commandData,varianceCheck} = await import('../command-data.js');
const {archive} = await import('../sim/books.js?v=42');
const {commercial,freight} = await import('../sim/commercial.js?v=47');
const {stockValue,moneyHistory,today} = await import('../sim/perf.js?v=47');
const {stationNetwork} = await import('../sim/world.js?v=42');
const near = (x,y) => assert.ok(Math.abs(x-y) < 1e-6*Math.max(Math.abs(y),1), x+' vs '+y);
const sum = (xs,f) => xs.reduce((a,x)=>a+f(x),0);
D.tick();
const stocks = () => D.TERMINALS.flatMap(t=>t.tanks.map(k=>k.vol));
const before = stocks(), network = commandData(D), {totals,sites,hub,decisions,deliveries} = network;
assert.equal(sites.length,14);
assert.equal(hub.id,'MLB');
near(totals.networkInventoryIdr,sum(D.TERMINALS,t=>stockValue(t).idr));
near(totals.inventoryIdr+hub.inventoryIdr,totals.networkInventoryIdr);
near(totals.throughputFees,sum(sites,s=>s.throughputFees));
near(totals.billableKl,sum(sites,s=>s.billableKl));
assert.ok(totals.grossUsdKl>=1.50 && totals.grossUsdKl<=2);
assert.ok(new Set(sites.filter(s=>s.billableKl).map(s=>s.grossUsdKl.toFixed(2))).size>1);
near(totals.throughputFees,totals.billableKl*totals.grossUsdKl);
near(totals.revenueIdr,totals.throughputIdr+totals.minimumIdr+totals.storageIdr+totals.freightRevenueIdr);
near(totals.marginPct,totals.contributionIdr/totals.revenueIdr*100);
near(totals.operatingPct,totals.operatingIdr/totals.revenueIdr*100);
near(totals.riskIdr,sum(sites,s=>sum(s.grades,g=>g.unitIdr*g.expectedShortKl)));
near(totals.demurrageIdr,sum(sites,s=>s.flow.expectedUsd*s.fx));
assert.equal(totals.customerCount,stationNetwork().atRisk);
assert.equal(totals.deliveryCount,deliveries.length);
assert.equal(new Set(deliveries.map(a=>[a.term,a.id,a.code].join('/'))).size,deliveries.length);
assert.equal(decisions.length,5);
for (const [i,d] of decisions.entries()) {
  assert.ok(d.amountIdr>0 && (!i || decisions[i-1].amountIdr >= d.amountIdr));
  const t = D.term(d.term);
  assert.ok(t && d.screen && d.basis);
  if (d.focus?.type==='outlook') assert.ok(D.coverProducts(t).includes(d.focus.id));
  if (d.focus?.type==='tank') assert.ok(D.tank(t.id,d.focus.id));
}
for (const s of sites) {
  const t = D.term(s.id), contracts = commercial(t), road = sum(freight(t),r=>r.contribution);
  const perf = moneyHistory(t,1)[0];
  near(s.billableKl,contracts.quantity);
  near(s.throughputIdr,contracts.volumeFee);
  near(s.throughputFees,contracts.throughputFees);
  near(s.contributionIdr,contracts.fees-contracts.cost+road);
  near(s.operatingIdr,perf.margin*perf.fx+road);
  near(s.operatingIdr,s.contributionIdr-s.accruedIdr-s.fixedIdr-s.energyIdr);
  assert.ok(s.excessKl>=0 && s.excessKl<=s.inventoryKl);
  assert.ok(s.checks.every(c=>c.score===null && !c.n));
}
const sby = sites.find(s=>s.id==='SBY');
const stress = commandData(D,{termId:'SBY', demandMult:1.2, delayHours:6, delayMin:360});
assert.equal(stress.sites.length,1);
assert.equal(stress.hub,null);
near(stress.totals.inventoryIdr,sby.inventoryIdr);
near(stress.totals.contributionIdr,sby.contributionIdr);
assert.ok(stress.totals.riskIdr >= sby.riskIdr);
assert.ok(commandData(D,{coverDays:3}).totals.excessIdr >= totals.excessIdr);
assert.deepEqual(stocks(),before);

const check = (r,obs) => varianceCheck(r,obs,D.LG_TOL);
const row = {variance:.7,rec:500,dis:500};
assert.equal(check(row,[]).flagged,false);
assert.equal(check(row,Array(20).fill(0)).score,null);
assert.equal(check({...row,rec:0,dis:0},[]).flagged,true);
assert.equal(check({...row,variance:2},[]).flagged,true);
assert.equal(check({...row,variance:.001,rec:0,dis:0},[]).flagged,false);
const t = D.term('SBY'), k = t.tanks.find(k=>k.code==='R92'), day = today(t.tz);
for(let i=0;i<10;i++) {
  const snapshot = {day:day-i,period:'day',rows:[
    {id:k.id,code:i===9?'OTHER':k.code,variance:(i%4-1.5)*.02,rec:500,dis:500}]};
  assert.ok(archive({id:'day-'+i,ts:Date.now()-i*86400000,type:'close.sign',term:t.id,payload:{snapshot}}));
}
const scored = check(row,[.002,-.001,.001,.003,-.003,.002,-.001,.002]);
assert.ok(scored.unusual && scored.flagged && !scored.outside);
k.vol-=2;
const live = commandData(D,{termId:t.id}).sites[0];
const reading = live.checks.find(r=>r.tank===k.id);
assert.equal(reading.n,8); // same tank and grade, excludes today's cutoff
near(reading.varianceKl,-2);
assert.ok(reading.flagged);
console.log('Command checks passed · valuation, margins, exposure, actions, signed history and coverage');
