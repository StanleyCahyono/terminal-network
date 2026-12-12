// Run in Node's native ESM loader so simulation imports with ?v=42 keep one clock.
const {test} = require('@playwright/test');
const {execFileSync} = require('node:child_process');
const {resolve} = require('node:path');

function check(body) {
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    Date.now = () => Date.UTC(2026,11,11,0,0);
    const D = await import('./data.js');
    const {dayNo} = await import('./sim/clock.js?v=42');
    const {stockRisk} = await import('./stock-risk.js?v=1');
    D.tick();
    const t = D.term('PLM'), today = dayNo(D.NOW,t.tz);
    const near = (x,y) => assert.ok(Math.abs(x-y)<1e-6, x+' vs '+y);
    const sample = (n,fn) => Array.from({length:n}, (_,i)=>({day:today-n+i,kl:fn(i)}));
    const grade = (o, site=t, api=D) => stockRisk(api,site,o).find(r=>r.code==='R92');
    ${body}
  `], {cwd:resolve(__dirname,'..')});
}

test('stock risk preserves the final holdout and ignores current or invalid demand', () => {
  check(`
    const records = sample(84, i=>i%7<2?0:3000);
    t.demandHistory = {R92:records};
    const first = grade();
    const {model,n,holdoutN,mae,baselineMae} = first.diagnostics;
    assert.equal(model,'Ridge');
    assert.equal(n,84);
    assert.equal(holdoutN,14);
    assert.ok(mae < baselineMae);
    records.push({day:today,kl:1e6},{day:today+1,kl:1e6},{day:today-2,kl:-50});
    assert.deepEqual(grade(), first);
    // Change only the final holdout. Model selection must stay independent.
    for (const r of records.slice(70,84)) r.kl = 3000*5/7;
    const shifted = grade().diagnostics;
    assert.equal(shifted.model,'Ridge');
    near(shifted.baselineMae,0);
    assert.ok(shifted.mae > shifted.baselineMae);
    // A revision replaces its predecessor. Missing dates are not zeros.
    t.demandHistory.R92 = [{day:today-1,kl:9},{day:today-1,kl:0},{day:today-3,kl:200}];
    const sparse = grade();
    assert.equal(sparse.diagnostics.model,'Baseline');
    assert.equal(sparse.diagnostics.n,2);
    assert.equal(sparse.diagnostics.mae,null);
    near(sparse.demandDay,100);
  `);
});

test('stock scenarios match reservations and commitments without double deductions', () => {
  check(`
    t.demandHistory = {R92:sample(84,()=>2300)};
    let hours, releases;
    const plan = D.projection(t,'R92',{captureSchedule(h,r){hours=h;releases=r;}});
    assert.ok(plan.reserved > 0 && hours.some(h=>h.known > h.committed));
    const exact = grade({delayHours:72});
    // No incoming release within 72 hours and constant demand.
    for (const pt of exact.path) {
      const incoming = releases.reduce((q,r)=>q+(r.hour<=pt.hour ? r.kl : 0),0);
      near(pt.p50Kl,plan.pts[pt.hour].v - incoming);
      near(pt.p10Kl,pt.p90Kl);
    }
    const noDemand = grade({delayHours:72,demandMult:0});
    near(noDemand.p50Kl,plan.start - hours.reduce((v,h)=>v+h.committed,0));
    // Compatibility with a cached projection module that predates the new callback.
    const oldApi = {...D,projection(site,c,{demandMult}={}){return D.projection(site,c,{demandMult});}};
    const old = grade({},t,oldApi);
    assert.ok(Math.abs(old.p50Kl-grade().p50Kl) < 3);
  `);
});

test('72 hour paths retain temporary shortages and are reproducible across all sites', () => {
  check(`
    const fake = {...D,coverProducts:()=>['R92'],projection(site,c,o) {
      o.captureSchedule(Array.from({length:72},(_,i)=>({known:i?0:5,committed:i?0:5})),
        [{id:'resupply',hour:10,kl:20,kind:'pipe'}]);
      return {start:3,reserved:0};
    }};
    t.demandHistory = {R92:sample(10,()=>0)};
    const trace = grade({},t,fake);
    assert.equal(trace.probability,1);
    near(trace.expectedShortKl,2);
    near(trace.p10Kl,18);
    delete t.demandHistory;
    for (const site of D.TERMINALS.filter(x=>!x.superhub)) {
      const rows = stockRisk(D,site);
      assert.deepEqual(rows,stockRisk(D,{...site}));
      const stress = stockRisk(D,site,{demandMult:1.25,delayHours:12});
      assert.equal(rows.length,D.coverProducts(site).length);
      rows.forEach((r,i)=>{
        assert.equal(r.path.length,13);
        assert.equal(r.path.at(-1).probability,r.probability);
        assert.ok(r.expectedShortKl >= 0 && stress[i].expectedShortKl+1e-6 >= r.expectedShortKl);
        assert.ok(stress[i].probability >= r.probability);
        r.path.forEach((p,j)=>{
          assert.equal(p.hour,6*j);
          assert.ok(p.p10Kl<=p.p50Kl && p.p50Kl<=p.p90Kl);
          assert.ok(p.probability >= (j?r.path[j-1].probability:0) && p.probability <= 1);
        });
      });
    }
  `);
});

test('a local CSV overrides only its own series, refreshes predictions and clears without persistence', () => {
  check(String.raw`
    const {importDemand,clearDemand,demandInfo} = await import('./demand-input.js?v=1');
    const date = day => new Date(day*86400000).toISOString().slice(0,10);
    const header = '\ufeff"date","terminal","grade","kl"\r\n';
    const rows = (site, code, kl, n=28) => Array.from({length:n},(_,i) =>
      date(today-i-1) + ',' + site + ',' + code + ',"' + kl + '"').join('\r\n');
    const before = JSON.stringify(t);
    const base = stockRisk(D,t), other = grade({},D.term('SBY')), plan = D.projection(t,'R92');
    assert.equal(demandInfo(D),null);
    const data = header + rows('PLM','R92',256.5,98) + '\n' + rows('SBY','R90',0);
    const summary = importDemand(D,data);
    assert.deepEqual(summary,{rows:112,series:2,ignored:14,first:date(today-84),last:date(today-1)});
    assert.deepEqual(demandInfo(D),summary);
    const result = grade();
    assert.equal(result.diagnostics.source,'Imported daily demand');
    assert.equal(result.diagnostics.n,84);
    near(result.demandDay,256.5);
    near(stockRisk(D,D.term('SBY')).find(r=>r.code==='R90').demandDay,0);
    assert.deepEqual(grade({},D.term('SBY')),other);
    assert.deepEqual(D.projection(t,'R92'),plan);
    importDemand(D,header + rows('PLM','R92',151));
    near(grade().demandDay,151);
    assert.notEqual(stockRisk(D,D.term('SBY')).find(r=>r.code==='R90').diagnostics.source,'Imported daily demand');
    assert.equal(clearDemand(D),null);
    assert.equal(demandInfo(D),null);
    assert.deepEqual(stockRisk(D,t),base);
    assert.equal(JSON.stringify(t),before);
  `);
});

test('demand CSV validates local cutoffs and rejects bad files atomically', () => {
  check(String.raw`
    const {importDemand,clearDemand,demandInfo,DEMAND_MAX_BYTES} = await import('./demand-input.js?v=1');
    const header = 'date,terminal,grade,kl\n';
    const row = d => new Date((today-d)*86400000).toISOString().slice(0,10) + ',PLM,R92,101\n';
    const data = header + Array.from({length:28},(_,i)=>row(i+1)).join('');
    const original = importDemand(D,data);
    const first = grade();
    const badRows = [row(1),row(0),row(-1),'2026-02-29,PLM,R92,1',row(30).replace('PLM','BAD'),
      row(30).replace('R92','J53'),row(30).replace('PLM','plm'),'extra,cols,1,2,3',
      ...['','-1','NaN','1e309','0x1','Infinity'].map(s=>row(30).replace(',101',','+s))];
    for (const bad of badRows) assert.throws(()=>importDemand(D,data+bad),/Line/);
    assert.throws(()=>importDemand(D,'bad header\n' + data),/Expected/);
    assert.throws(()=>importDemand(D,header),/No daily/);
    assert.throws(()=>importDemand(D,data + row(30).replace('PLM','SBY')),/needs 28/);
    assert.throws(()=>importDemand(D,'x'.repeat(DEMAND_MAX_BYTES+1)),/5 MiB/);
    assert.deepEqual(demandInfo(D),original);
    assert.deepEqual(grade(),first);
    // 23:00 WIB is already 01:00 WIT. An eastern site has one more completed date.
    const evening = {...D,NOW:D.NOW+16*60};
    assert.throws(()=>importDemand(evening,data + row(0)),/completed/);
    assert.equal(importDemand(evening,(data + row(0)).replaceAll('PLM','BIK')).rows,29);
    clearDemand(evening);
  `);
});
