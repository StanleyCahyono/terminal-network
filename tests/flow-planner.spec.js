// Each run uses its own fixed clock and isolated model, including versioned imports.
const { test } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

function check(body) {
  execFileSync(process.execPath,['--input-type=module','-e',`
    import assert from 'node:assert/strict';
    globalThis.localStorage = { getItem:()=>null, setItem:()=>{} };
    Date.now=()=>Date.UTC(2026,11,11,0,0);
    const D=await import('./data.js');
    const {dispatchOrders}=await import('./sim/dispatch.js?v=42');
    const {flowPlan}=await import('./flow-planner.js');
    D.tick();
    ${body}
  `],{cwd:path.resolve(__dirname,'..')});
}

test('loading schedules retain inventory, slot order and bay clearance, including a maintenance hold',()=>{
  check(`
    const t=D.term('SBY'), orders=dispatchOrders(t), byId=new Map(orders.map(o=>[o.order,o]));
    const before=JSON.stringify([orders,D.TRANSFERS,t.tanks]);
    const flow=flowPlan(D,t);
    assert.deepEqual(flow,flowPlan(D,t));
    assert.equal(JSON.stringify([dispatchOrders(t),D.TRANSFERS,t.tanks]),before);
    const {gantry,plans}=flow;
    assert.equal(plans.length,3);
    assert.ok(gantry.count>0 && gantry.waitMin>0 && gantry.p90Min>=gantry.waitMin);
    assert.ok(gantry.recommendations.length>0);
    assert.ok(gantry.recommendations.every(s=>s.from>=D.NOW+15&&s.to>=D.NOW+15&&
      Math.abs(s.to-s.from)<=30&&s.savedMin>=1&&s.plate===byId.get(s.id).plate));
    const best=plans.find(p=>p.name===gantry.best);
    assert.ok(best.costUsd<plans[0].costUsd&&best.reliability>=plans[0].reliability);
    assert.ok(plans.some(p=>p.steps.some((s,i)=>s.loadAt!==plans[0].steps[i].loadAt)));
    for(const plan of plans){
      const occupied=new Map();
      assert.ok(plan.costUsd>=0&&plan.reliability>=0&&plan.reliability<=1);
      assert.equal(plan.finishAt,Math.max(...plan.steps.map(s=>s.end)));
      for(const s of plan.steps){
        const o=byId.get(s.id);
        assert.deepEqual([s.transfer,s.kl,s.source,s.code,s.bay],[o.transfer,o.kl,o.source,o.code,o.bay]);
        assert.ok(s.start>=o.bayAt&&s.start>=(occupied.get(s.bay)||D.NOW));
        assert.ok(s.start<s.loadAt&&s.loadAt<s.loadedAt&&s.loadedAt<s.end);
        assert.ok(Math.abs((s.loadedAt-s.loadAt)*o.rate/60-o.kl)<1e-6);
        occupied.set(s.bay,s.end);
      }
    }
    const {resource,start}=plans[0].steps[0],end=start+55;
    D.MAINT.push({term:t.id,asset:resource,state:'Planned',start,end});
    for(const p of flowPlan(D,t).plans){
      const affected=p.steps.filter(s=>s.resource===resource);
      assert.ok(affected.length&&affected.every(s=>s.end<=start||s.start>=end));
    }
    const {source}=plans[0].steps[0];
    t.tanks.find(k=>k.id===source).q='On hold';
    const blocked=flowPlan(D,t);
    assert.ok(blocked.gantry.held>0&&blocked.plans.every(p=>p.steps.every(s=>s.source!==source)));
    const airport=flowPlan(D,D.term('JUA'));
    assert.equal(airport.gantry.waitMin,null);
    assert.deepEqual(airport.plans,[]);
    assert.deepEqual(airport.berths,[]);
  `);
});

test('demurrage uses call-level terms, counts remaining time only and respects settlement',()=>{
  check(`
    const t=D.term('SBY'), ship=D.TRANSFERS.find(x=>x.term===t.id&&x.vessel&&x.active);
    const before=JSON.stringify(D.TRANSFERS);
    const stress=flowPlan(D,t,{delayMin:1440});
    assert.ok(stress.expectedUsd>stress.baseUsd);
    assert.ok(stress.berths.every(b=>b.probability>=0&&b.probability<=1&&b.p90Usd>=0));
    assert.equal(JSON.stringify(D.TRANSFERS),before);
    // Charge USD 1/min after laytime, with overlapping exemptions. Duplicate a
    // completed parcel on this call without adding another hire charge.
    ship.charter={usdPerDay:1440,laytimeStart:D.NOW-360,laytimeHours:1,
      stopAt:D.NOW+180,excluded:[{from:D.NOW+5,to:D.NOW+25},{from:D.NOW+20,to:D.NOW+35}]};
    D.TRANSFERS.push({...ship,id:'test-parcel',state:'Completed',active:false,end:D.NOW-10});
    const f=flowPlan(D,t,{delayMin:0});
    const same=f.berths.filter(b=>b.ids.includes(ship.id)||b.ids.includes('test-parcel'));
    assert.equal(same.length,1);
    assert.equal(same[0].expectedUsd,150);
    assert.equal(same[0].probability,1);
    const expected=D.demurrage(t.id,{includeFuture:true}).reduce((a,b)=>a+b.projected-b.accrued,0);
    assert.ok(Math.abs(f.expectedUsd-expected)<1e-6);
    ship.charter.settledUSD=0;
    assert.equal(flowPlan(D,t).berths.find(b=>b.ids.includes(ship.id)).expectedUsd,0);
  `);
});
