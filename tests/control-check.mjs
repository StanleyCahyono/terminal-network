// Independent inventory, fixed cutoffs and contract regression checks.
import assert from 'node:assert/strict';
Date.now=()=>Date.UTC(2026,11,11,0,0);
globalThis.localStorage={getItem(k){return this[k]??null},setItem(k,v){this[k]=v}};
const D=await import('../data.js');
const {statement,archiveRows,tickets}=await import('../sim/books.js?v=42');
const {replaySite}=await import('../site-replay.js?v=1');
const {bill,commercial}=await import('../sim/commercial.js?v=47');
const {liveDay}=await import('../sim/history.js?v=42');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const t=D.term('SBY'),k=t.tanks.find(k=>k.kind==='product');
D.tick();
// The original Kualanamu hydrant fixture inferred 1,680 kL by rate × time.
// Its 1,527 kL nomination is also the final, reconciled dispatch.
const hydrant=D.TRANSFERS.find(tr=>tr.id==='TRF-KNO-26-0483');
near(hydrant.recv,1527);
const origin=D.tank('KNO',hydrant.src);
const posted=tickets(origin,hydrant.start,hydrant.end).filter(r=>r.id===hydrant.id);
near(posted.reduce((q,r)=>q-r.q,0),hydrant.recv);
const frame=replaySite(D,D.term('KNO'),hydrant.end-5-D.NOW);
const prior=frame.D.TRANSFERS.find(tr=>tr.id===hydrant.id);
assert.ok(prior.recv>0&&prior.recv<=hydrant.planned);
assert.equal(frame.D.NOW,hydrant.end-5);
assert.equal(hydrant.state,'Completed');
assert.equal(replaySite(D,t,0).D,D);
for(const site of D.TERMINALS.filter(s=>!s.superhub)){
  for(const offset of [-1440,-360,-45]){
    const snapshot=replaySite(D,site,offset);
    assert.ok(snapshot.D.TRANSFERS.every(tr=>tr.active&&tr.term===site.id&&tr.start<=snapshot.at));
    for(const tank of snapshot.t.tanks){
      near(tank.vol,Math.max(0,D.volAt(D.tank(site.id,tank.id),snapshot.at)));
      assert.equal(snapshot.D.stock(tank).avail,null);
    }
  }
}
// Fixed reproduction of the short Juanda pipeline receipt from the operations review.
const juanda=D.TRANSFERS.find(row=>row.id==='TRF-JUA-26-0790');
assert.equal(juanda.planned,1452);
near(juanda.recv,1183);
near(juanda.remaining,269);
const residual={id:juanda.id,term:'JUA',outcome:'Rebooked',note:'Test allocation JUA-02'};
assert.equal(D.act('ex.resolve',{id:'BAL-'+juanda.id,term:'JUA'},'Test supervisor'),null);
assert.ok(D.act('short.decide',residual,'Test supervisor'));
assert.equal(D.act('short.decide',residual,'Test supervisor'),null);
near(juanda.shortQty,269);
assert.equal(D.EXCEPTIONS.find(e=>e.id==='BAL-'+juanda.id).status,'Resolved');
const base=statement(t),before=D.dailyHistory(t,2)[0];
k.vol-=100;
const after=statement(t);
near(after.open,base.open);
near(after.close,base.close-100);
near(after.variance,base.variance-100);
assert.deepEqual(D.dailyHistory(t,2)[0],before);
const post=(type,payload)=>D.act(type,{term:t.id,...payload},'Test supervisor',{term:t.id});
const delta={tank:k.id,code:k.code,kl:-100,note:'Test variance match',reference:'COR-1'};
assert.ok(post('book.adjust',delta));
assert.equal(post('book.adjust',delta),null);
near(statement(t).adj,-100);
near(statement(t).variance,base.variance);
near(statement(t).close,after.close);
assert.ok(post('book.adjust',{...delta,reference:'COR-2',note:'Reverse COR-1',kl:100}));
near(statement(t).variance,after.variance);
const signed={...statement(t),report:liveDay(t),period:'day'};
assert.ok(post('close.sign',{snapshot:signed,note:'Test close'}));
const locked=D.dailyHistory(t,1)[0];
k.vol+=100;
D.tick(D.NOW+3);
near(D.dailyHistory(t,1)[0].close,locked.close);
assert.equal(archiveRows().filter(r=>r.type==='close.sign').length,1);
// Dated Rp/L overrides still use the original units.
const contract={rate:16.8,storage:0,handling:8150,minimum:0};
near(bill({...contract,basis:'dispatch'},24,24,0).revenue,403200);
near(bill({...contract,basis:'both'},24,24,0).revenue,806400);
const ledger=commercial(t);
near(ledger.detail.reduce((s,x)=>s+x.fee,0),ledger.rows.reduce((s,x)=>s+x.volumeFee,0));
near(ledger.rows.reduce((s,r)=>s+r.stored,0),statement(t).close);
console.log('Control checks passed · gauge variance, unique correction and reversal, signed cutoff, custody and fee reconciliation.');
