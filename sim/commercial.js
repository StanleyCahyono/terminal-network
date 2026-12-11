// Scenario tariff book. Money is IDR unless the display explicitly converts it.
// A ticket is charged only at the direction configured for its custody agreement.
import { dayNo, dayStart, NOW } from './clock.js?v=42';
import { archiveRows, tickets } from './books.js?v=42';
import { dispatchOrders } from './dispatch.js?v=42';

const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0);
export const CUSTOMERS=['Network inventory','Retail pool','Industrial storage'];
const defaults=[
  {basis:'dispatch',rate:16.8,storage:0,minimum:0,handling:8150},
  {basis:'dispatch',rate:19.5,storage:2600,minimum:400,handling:8300},
  {basis:'both',rate:12.4,storage:3200,minimum:180,handling:8700}
];
export const agreements=(t,day=dayNo(NOW,t.tz))=>{
  const history=archiveRows().filter(a=>a.type==='contract.set' && a.term===t.id && a.payload.start<=day);
  return CUSTOMERS.map((name,i)=>{
    const change=history.find(a=>a.payload.index===i);
    return {...defaults[i],...change?.payload,owner:name,id:t.id+'-C0'+(i+1),index:i,revision:change?.id||'original'};
  });
};
export function validateTerms(p) {
  return p && Number.isInteger(p.start) && CUSTOMERS[p.index] && Number.isInteger(p.index) && ['receipt','dispatch','both'].includes(p.basis)
    && ['rate','storage','minimum','handling'].every(k=>Number.isFinite(p[k]) && p[k]>=0 && p[k]<=1e8) && p.note?.trim().length>0;
}
// Explicit illustrative custody shares. Replace with dated ownership instructions on import.
export function shares(k) {
  if(k.custody?.length===CUSTOMERS.length && k.custody.every(v=>Number.isFinite(v)&&v>=0) && Math.abs(sum(k.custody,v=>v)-1)<1e-8) return k.custody;
  return /^B/.test(k.code)?[.35,.40,.25]:/^J/.test(k.code)?[.8,0,.2]:[.6,.3,.1];
}
export function bill(c,rec,dis,stored,portion=1) {
  const eligible=(c.basis==='dispatch'?0:rec)+(c.basis==='receipt'?0:dis);
  const shortfall=Math.max(0,c.minimum*portion-eligible);
  const volumeFee=eligible*1000*c.rate, floorFee=shortfall*1000*c.rate, storageFee=stored*c.storage*portion/30;
  const revenue=volumeFee+floorFee+storageFee,cost=(rec+dis)*c.handling;
  return {rec,dis,stored,eligible,shortfall,volumeFee,floorFee,storageFee,revenue,cost,contribution:revenue-cost};
}
export function commercial(t,day=dayNo(NOW,t.tz),historic=null) {
  const plans=agreements(t,day), a=dayStart(0,t.tz), product=t.tanks.filter(k=>k.kind==='product'), detail=[], totals=plans.map(()=>({rec:0,dis:0,stored:0}));
  const cap=sum(product,k=>k.nominal)||1;
  for(const k of product) {
    const split=shares(k);
    const flows=historic?[]:tickets(k,a,NOW);
    split.forEach((s,i)=>{
      const v=totals[i];v.stored+=s*(historic?historic.close*k.nominal/cap:k.vol);
      if(historic){const f=s*k.nominal/cap;v.rec+=f*historic.rec;v.dis+=f*historic.dis;return;}
      if (!s) return;
      for(const l of flows){
        const rec=l.q>0, qty=Math.abs(l.q)*s;
        v[rec?'rec':'dis']+=qty;
        const billable=plans[i].basis==='both'||plans[i].basis===(rec?'receipt':'dispatch');
        const id=[l.id,k.id,rec?'in':'out',i].join('|');
        let r=detail.at(-1);
        if(r?.key!==id){r={key:id,id:l.id,owner:plans[i].owner,contract:plans[i].id,code:l.code,direction:rec?'Receipt':'Dispatch',tank:k.id,qty:0,fee:0,billable,source:l.source};detail.push(r);}
        r.qty+=qty; if (billable) r.fee+=qty*1000*plans[i].rate;
      }
    });
  }
  const portion=historic?1:Math.min(1,(NOW-a)/1440);
  const rows=plans.map((c,i)=>({...c,...bill(c,totals[i].rec,totals[i].dis,totals[i].stored,portion)}));
  return {rows,detail,fees:sum(rows,r=>r.revenue),cost:sum(rows,r=>r.cost),quantity:sum(rows,r=>r.eligible)};
}
export function freight(t,by='route') {
  const groups=new Map();
  for(const o of dispatchOrders(t)) {
    if(o.dep>NOW||o.dep<dayStart(0,t.tz))continue;
    const key=({route:o.dest,truck:o.plate,customer:o.haulier,grade:o.code})[by]||'Other';
    const r=groups.get(key)||{key,loads:0,kl:0,minutes:0,revenue:0,cost:0};
    const wait=Math.max(0,o.bayAt-o.queuedAt);
    r.loads++;r.kl+=o.kl;r.minutes+=o.dep-o.gateIn;
    r.revenue+=o.kl*45000;
    r.cost+=220000+o.kl*12000+wait*1800;
    r.contribution=r.revenue-r.cost;
    groups.set(key,r);
  }
  return [...groups.values()].sort((a,b)=>a.contribution-b.contribution);
}
