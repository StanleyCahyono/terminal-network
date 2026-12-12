// Quantities in standard kL. Readings and tickets are independent after the run opens.
// The historical fixture is captured once. A later gauge change never rewrites an opening.
import { REF, NOW, LATE, ANCHOR, seeded, dayNo, dayStart, shiftSpan, tm } from './clock.js?v=42';
const openings = new Map(), postings = new Map();
const key = k => k.term + '/' + k.id;
const sum = (rows,f) => rows.reduce((s,x)=>s+f(x),0);
const zero = {rec:0,dis:0};
export function openBooks(terms, moves, sources) {
  for (const t of terms) for (const k of t.tanks) {
    openings.set(key(k),k.vol); postings.set(key(k),[]);
  }
  for (const tr of moves) {
    if (tr.type === 'Pipeline receipt') tr.origin ||= 'External · source ticket unverified';
    if (tr.ext || !(tr.start < REF) || !(tr.qty > 0)) continue;
    const end = Math.min(REF, tr.end ?? REF);
    // Original fixture predates the ticket stream. Allocate only over active intervals.
    let a=tr.start, spans=[];
    for (const [s,e] of tr.pauses || []) {
      if (s>a) spans.push([a,Math.min(s,end)]);
      a=Math.max(a,e ?? end);
    }
    if (a<end) spans.push([a,end]);
    const mins=sum(spans, ([a,b])=>Math.max(0,b-a));
    // Pre-run quantities can come from rate × elapsed time before settle()
    // caps the receipt. Use that same ceiling for the fixture tickets only.
    const qty=Number.isFinite(tr.planned)?Math.min(tr.qty,tr.planned):tr.qty;
    if (mins>0) for (const [x,y] of spans) postMovement(tr,x,y,qty*(y-x)/mins,sources(tr),true);
  }
}
export function postMovement(tr,a,b,q,sources,fixture=false) {
  if (!(q>0 && b>a)) return;
  const book=(tank,amount)=>{
    const list=postings.get(tr.term+'/'+tank); if (!list) return;
    const last=list.at(-1);
    if (last?.id===tr.id && Math.abs(last.b-a)<1e-7 && Math.floor(last.a/5)===Math.floor(a/5) && last.fixture===fixture) {
      last.b=b; last.q+=amount; return;
    }
    list.push({id:tr.id,term:tr.term,code:tr.code,tank,a,b,q:amount,fixture,type:tr.type,source:tr.origin||tr.vessel||tr.src||tr.id});
  };
  book(tr.dst,q);
  for (const [id,share] of sources) book(id,-q*share);
}
export function tickets(k,a,b) {
  return (postings.get(key(k))||[]).filter(x=>x.a<b&&x.b>a).map(x=>({...x,q:x.q*(Math.min(x.b,b)-Math.max(x.a,a))/(x.b-x.a)}));
}
function flows(k,a,b) {
  if (!(b>a)) return zero;
  if (k.term===LATE.HUB?.id) return LATE.HUB.flow(k.id,a,b);
  let rec=0,dis=0;
  for (const row of postings.get(key(k))||[]) {
    if (row.a>=b || row.b<=a) continue;
    const v=row.q*(Math.min(row.b,b)-Math.max(row.a,a))/(row.b-row.a);
    if (v>0) rec+=v; else dis-=v;
  }
  return {rec,dis};
}
// An adjustment changes the book only. Its reference and original delta remain auditable.
const corrections=new Map(),adjustmentIds=new Set();
export function approveAdjustment(k,p,a){
  if(!k||a.term!==k.term||k.code!==p.code||!Number.isFinite(a.at)||!Number.isFinite(p.kl)||!p.kl||Math.abs(p.kl)>k.nominal||!p.note?.trim()||!p.reference?.trim())throw Error('Invalid posting');
  const ref=[a.term,k.id,p.reference.trim().toLowerCase()].join('/');
  if(adjustmentIds.has(ref))throw Error('Reference already posted');
  const rows=corrections.get(key(k))||[];
  rows.push({at:a.at,kl:p.kl,reference:p.reference,who:a.who,note:p.note,id:a.id});
  adjustmentIds.add(ref);corrections.set(key(k),rows);
}
export const adjustments=(k,a,b)=>(corrections.get(key(k))||[]).filter(row=>row.at>=a&&row.at<=b);
export function bookAt(k,at) {
  const base=openings.get(key(k));
  if (base==null) return k.vol;
  const f=flows(k,Math.min(REF,at),Math.max(REF,at));
  return base+Math.sign(at-REF)*(f.rec-f.dis)+sum(adjustments(k,REF,at).filter(x=>x.at<at),r=>r.kl);
}
export function reconcile(k,a,b) {
  b=Math.min(b,NOW);
  const open=bookAt(k,a),{rec,dis}=flows(k,a,b);
  const entries=adjustments(k,a,b),adj=sum(entries,x=>x.kl),expected=open+rec-dis+adj, close=b>=NOW-1e-6 ? k.vol : expected;
  return {open,rec,dis,adj,entries,close,expected,variance:close-expected,measured:b>=NOW-1e-6,fixture:a<REF};
}
export function statement(t,a=dayStart(0,t.tz),b=NOW) {
  const rows=t.tanks.map(k=>({id:k.id,code:k.code,kind:k.kind,...reconcile(k,a,b)}));
  const items=rows.filter(x=>x.kind==='product');
  const total=Object.fromEntries(['open','rec','dis','adj','close','expected','variance'].map(n=>[n,sum(items,r=>r[n])]));
  return {run:ANCHOR,term:t.id,day:dayNo(b,t.tz),from:a,to:b,tz:t.tz,label:tm(b,t.tz,{date:true}),rows,...total,absolute:sum(rows,r=>Math.abs(r.variance))};
}
// Final snapshots have unique IDs and cannot be overwritten by subsequent shift actions.
// Keeps the source journal usable offline. Private deployments can archive the same events.
const prefix='tnops:v1:archive:';
const cache=new Map();
export function archive(entry) {
  if (!entry?.id || typeof entry.id!=='string') return false;
  const k=prefix+entry.id;
  if(cache.has(k))return true;
  try {
    const existing=localStorage.getItem(k);
    if(!existing) localStorage.setItem(k,JSON.stringify(entry));
    cache.set(k,JSON.parse(existing||JSON.stringify(entry)));
    return true;
  } catch {return false;}
}
export function archiveRows() {
  try {for(const k of Object.keys(localStorage))if(k.startsWith(prefix)&&!cache.has(k)) {
    const row=JSON.parse(localStorage.getItem(k)); if(row?.id)cache.set(k,row);
  }} catch {}
  return [...cache.values()].sort((a,b)=>b.ts-a.ts||b.id.localeCompare(a.id));
}
export function signedDay(tid,d) {
  return archiveRows().find(a=>a.type==='close.sign'&&a.term===tid&&a.payload?.snapshot?.day===d&&a.payload?.snapshot?.period==='day')?.payload.snapshot;
}

// A single site profile and dated series back both reports and demand estimates.
const profiles=new Map();
export function profile(t){
  if (!profiles.has(t.id)) profiles.set(t.id,t.tanks.filter(k=>k.kind==='product').reduce((s,k)=>s+k.moc,0)||1);
  return profiles.get(t.id);
}
export function prior(t,d,cap){
  const random=seeded('archive|'+t.id+'|'+d);
  const level=day=>Math.round(cap*(.37+.065*Math.sin(day*.4+t.id.charCodeAt(0))+.033*seeded('book|'+t.id+day)()));
  const open=level(d-1),close=level(d),dis=Math.round(cap*(.072+.045*random())*([5,6].includes((d+3)%7)?.85:1));
  const lgKl=Math.round(dis*(random()-.5)*.003), rec=close-open+dis-lgKl;
  const shipIn=t.marine?Math.round(rec*(.7+.28*random())):0,pipeIn=t.pipeIn&&!/^Road/.test(t.pipeIn)?rec-shipIn:0;
  return {open,close,rec,dis,lgKl,shipIn,pipeIn,roadIn:rec-shipIn-pipeIn,ships:shipIn?Math.ceil(shipIn/15000):0,
    trucks:t.truck?Math.round(Math.min(dis*.8/24,t.truck*44)):0,tat:t.truck?Math.round(45+60*random()):null,
    demurrage:t.marine&&random()<.18?Math.round(4000+22000*random()):0,source:'Historical simulation'};
}

// Build a single index for the whole network. A new local cutoff or a storage
// event from a different tab invalidates it without scanning storage per grade.
const signedIndex = new Map();
let indexedSize = -1;
if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('storage', e => {
  if (e.key?.startsWith(prefix)) indexedSize = -1;
});
export function signedDays(tid) {
  if (indexedSize !== cache.size) {
    signedIndex.clear();
    for (const row of archiveRows()) {
      const s = row.payload?.snapshot;
      if (row.type !== 'close.sign' || s?.period !== 'day' || !Number.isInteger(s.day)) continue;
      if (!signedIndex.has(row.term)) signedIndex.set(row.term, new Map());
      const days = signedIndex.get(row.term);
      if (!days.has(s.day)) days.set(s.day, s);
    }
    indexedSize = cache.size;
  }
  return signedIndex.get(tid) || emptyDays;
}
const emptyDays = new Map();
