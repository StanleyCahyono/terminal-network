// Each reconciliation uses a fresh clock, tariff archive and local FX series.
const {test}=require('@playwright/test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {resolve}=require('node:path');

function check(body){
  return execFileSync(process.execPath,['--input-type=module','-e',`
    import assert from 'node:assert/strict';
    Date.now=()=>Date.UTC(2026,11,11,0,0);
    globalThis.localStorage={getItem(k){return this[k]??null},setItem(k,v){this[k]=v}};
    localStorage.setItem('tnops:fx',JSON.stringify({latest:16394,days:{'2026-12-09':15000,'2026-12-10':16000}}));
    const D=await import('./data.js');
    const {commercial,agreements,shares,THROUGHPUT,validateTerms}=await import('./sim/commercial.js?v=47');
    const {moneyHistory,moneyModel}=await import('./sim/perf.js?v=47');
    const {dayStart,dayNo}=await import('./sim/clock.js?v=42');
    const {tickets,postMovement,archive}=await import('./sim/books.js?v=42');
    D.tick();
    const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0);
    const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-7+Math.abs(y)*1e-11,x+' vs '+y);
    const t=D.term('SBY'),today=dayNo(D.NOW,t.tz);
    const sites=D.TERMINALS.filter(x=>!x.superhub);
    const tankRate=(tank,plans)=>sum(plans,c=>shares(tank)[c.index]*c.usdKl);
    ${body}
  `],{cwd:resolve(__dirname,'..'),encoding:'utf8'});
}

test('default rates vary by site and agreement but remain stable across dates and reloads',()=>{
  const sample=`
    assert.deepEqual(THROUGHPUT,{low:1.50,high:2.00});
    const rates=sites.map(site=>{
      const plans=agreements(site,today);
      const values=plans.map(c=>c.usdKl);
      assert.deepEqual(agreements(site,today-2).map(c=>c.usdKl),values);
      for(const c of plans){
        assert.equal(c.basis,'dispatch');
        assert.ok(c.usdKl>=1.50&&c.usdKl<=2.00);
        near(c.usdKl*100,Math.round(c.usdKl*100));
      }
      return values;
    });
    assert.ok(rates.some(row=>new Set(row).size>1));
    assert.ok(new Set(rates.map(row=>row.join(','))).size>1);
    console.log(JSON.stringify(rates));
  `;
  assert.equal(check(sample),check(sample));
});

test('gross throughput prices external deliveries once across the network and separates storage and hub tolls',()=>{
  check(`
    const dispatch=new Set(['Truck dispatch','Hydrant dispatch','Pipeline dispatch','Ship loading']);
    let qty=0,usd=0,internal=0,received=0;
    for(const site of sites){
      const start=dayStart(0,site.tz);
      const plans=agreements(site);
      let shipped=0,fees=0;
      for(const tank of site.tanks.filter(k=>k.kind==='product')){
        const legs=tickets(tank,start,D.NOW);
        const kl=sum(legs,l=>l.q<0&&dispatch.has(l.type)?-l.q:0);
        shipped+=kl;
        fees+=kl*tankRate(tank,plans);
        internal+=sum(legs,l=>l.q<0&&/blend/i.test(l.type)?-l.q:0);
        received+=sum(legs,l=>Math.max(0,l.q));
      }
      const book=commercial(site),row=moneyHistory(site,1)[0];
      near(book.quantity,shipped);
      near(book.throughputFees,fees);
      near(book.fx,16394);
      near(book.volumeFee,fees*book.fx);
      near(sum(book.detail,l=>l.fee),book.volumeFee);
      near(sum(book.rows,c=>c.volumeFee),book.volumeFee);
      near(row.billableKl,shipped);
      near(row.throughputFees,book.throughputFees);
      near(row.fees,book.fees/book.fx);
      if(shipped>0)near(book.grossUsdKl,fees/shipped);
      else assert.equal(book.grossUsdKl,null);
      qty+=shipped;
      usd+=fees;
    }
    assert.ok(qty>0&&internal>0&&received>0);
    const network=moneyModel(1),hub=network.terms.find(r=>r.t.superhub);
    assert.ok(hub.hubFees>0&&network.tot.storageFees>0);
    near(hub.billableKl,0);
    near(hub.throughputFees,0);
    assert.equal(hub.grossUsdKl,null);
    near(network.tot.billableKl,qty);
    near(network.tot.throughputFees,usd);
    near(network.tot.grossUsdKl,usd/qty);
    for(const r of [...network.terms,...network.net,network.tot]){
      near(r.fees,r.throughputFees+r.floorFees+r.storageFees+r.hubFees);
      near(r.margin,r.fees-r.opex-r.energy-r.dem);
    }
  `);
});

test('an inbound parcel, internal movements and outward shipment generate just one default charge',()=>{
  check(`
    const [src,dst]=t.tanks.filter(k=>k.kind==='product');
    const post=(type,source,target)=>postMovement(
      {id:'test '+type,term:t.id,code:src.code,type,src:source?.id,dst:target?.id},
      D.NOW-1,D.NOW,24,source?[[source.id,1]]:[]);
    const before=commercial(t);
    post('Ship-to-shore',null,src);
    post('Inline blend',src,dst);
    post('Batch blend',dst,src);
    post('Tank transfer',src,dst);
    near(commercial(t).quantity,before.quantity);
    post('Ship loading',dst,null);
    const after=commercial(t);
    near(after.quantity-before.quantity,24);
    const fee=24*tankRate(dst,agreements(t));
    near(after.throughputFees-before.throughputFees,fee);
    near(after.volumeFee-before.volumeFee,fee*16394);
  `);
});

test('dated exchange rates preserve the USD tariff and an explicit IDR per litre contract stays fixed',()=>{
  check(`
    const fixture={rec:200,dis:24,close:6000};
    const a=commercial(t,today-2,fixture),b=commercial(t,today-1,fixture);
    const plans=agreements(t,today-2);
    const expected=sum(a.rows,c=>c.eligible*plans[c.index].usdKl);
    near(a.fx,15000);near(b.fx,16000);
    for(const r of [a,b]){
      near(r.quantity,24);
      near(r.throughputFees,expected);
      near(r.volumeFee,expected*r.fx);
      near(r.grossUsdKl,expected/24);
      assert.ok(r.fees>r.volumeFee);
      near(r.fees-r.volumeFee,sum(r.rows,c=>c.floorFee+c.storageFee));
      assert.ok(sum(r.rows,c=>c.floorFee)>0);
      for(const c of r.rows){
        near(c.usdKl,plans[c.index].usdKl);
        near(c.rate,c.usdKl*r.fx/1000);
      }
    }
    const zero=commercial(t,today-1,{...fixture,dis:0});
    near(zero.throughputFees,0);
    assert.equal(zero.grossUsdKl,null);
    assert.ok(zero.fees>0);
    // Custody holder zero has an individually agreed IDR rate in the old format.
    assert.ok(archive({id:'legacy',ts:Date.now(),type:'contract.set',term:t.id,
      payload:{index:0,start:today-1,basis:'both',rate:16.8,storage:0,minimum:0,handling:8150,note:'Custom'}}));
    near(agreements(t,today-2)[0].rate,plans[0].usdKl*15000/1000);
    for(const day of [today-1,today]){
      const r=commercial(t,day,fixture),custom=r.rows[0];
      near(custom.rate,16.8);
      near(custom.eligible,custom.rec+custom.dis);
      near(custom.volumeFee,custom.eligible*16800);
      const usd=custom.volumeFee/r.fx+sum(r.rows.slice(1),c=>c.eligible*plans[c.index].usdKl);
      near(r.throughputFees,usd);
      near(r.grossUsdKl,usd/r.quantity);
    }
    const m=moneyModel(3,[t.id]);
    near(m.tot.grossUsdKl,sum(m.net,r=>r.throughputFees)/sum(m.net,r=>r.billableKl));
  `);
});

test('receipt tariffs use external kL and ignore internal flows in archived daily totals',()=>{
  check(`
    const day=today-1;
    const movement={rec:120,dis:100,blendIn:20,blendOut:20,close:6000};
    near(commercial(t,day,movement).quantity,80);
    for(const index of [0,1,2]){
      const payload={index,start:day,basis:'receipt',usdKl:index===0?1.50:2.00,
        storage:0,minimum:0,handling:8150,note:'Receipt rate'};
      assert.ok(validateTerms(payload));
      assert.ok(archive({id:'receipt-'+index,type:'contract.set',ts:Date.now(),term:t.id,payload}));
    }
    const r=commercial(t,day,movement);
    near(r.quantity,100);
    const first=r.rows[0].eligible;
    assert.ok(first>0&&first<100);
    near(r.throughputFees,first*1.50+(100-first)*2.00);
    near(r.grossUsdKl,r.throughputFees/100);
    near(r.cost,(120+100)*8150);
    near(commercial(t,day,{...movement,externalRec:75}).quantity,75);
  `);
});

test('signed day fees keep the booked volume, charge components and saved FX quote',()=>{
  check(`
    const report=D.dailyHistory(t,1)[0];
    const snapshot={period:'day',day:today,report,contracts:{
      fx:15000,fees:480000,cost:20000,quantity:24,
      rows:[{eligible:24,volumeFee:420000,floorFee:45000,storageFee:15000}]
    }};
    assert.ok(archive({id:'signed',type:'close.sign',ts:Date.now(),term:t.id,payload:{snapshot}}));
    const row=moneyHistory(t,1)[0];
    near(row.billableKl,24);
    near(row.fx,15000);
    near(row.throughputFees,28);
    near(row.grossUsdKl,28/24);
    near(row.floorFees,3);
    near(row.storageFees,1);
    near(row.fees,32);
  `);
});
