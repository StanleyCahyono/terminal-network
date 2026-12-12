// Scenario tariff book. Money is IDR unless the display explicitly converts it.
// A ticket is charged only at the direction configured for its custody agreement.
import { dayNo, dayStart, NOW, seeded } from './clock.js?v=42';
import { archiveRows, tickets } from './books.js?v=42';
import { dispatchOrders } from './dispatch.js?v=42';

import { fxRate } from './fx.js?v=1';

const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0);
export const CUSTOMERS=['Network inventory','Retail pool','Industrial storage'];
// A planning range in USD per external billable kL. Actual dated tariffs win.
export const THROUGHPUT=Object.freeze({low:1.50,high:2.00});
// Draw once per site and agreement, in whole cents. Keeping date and FX out
// of the seed prevents reloads or currency swings from repricing a contract.
function defaultUsdKl(site,index) {
  const draw=seeded('throughput:'+site+':'+index)();
  const low=Math.round(100*THROUGHPUT.low),high=Math.round(100*THROUGHPUT.high);
  return (low+Math.floor(draw*(high-low+1)))/100;
}
const defaults=[
  {storage:0,minimum:0,handling:8150},
  {storage:2600,minimum:400,handling:8300},
  {storage:3200,minimum:180,handling:8700}
];
export const agreements=(t,day=dayNo(NOW,t.tz))=>{
  const history=archiveRows().filter(a=>a.type==='contract.set' && a.term===t.id && a.payload.start<=day);
  const fx=fxRate(day);
  return CUSTOMERS.map((name,i)=>{
    const change=history.find(a=>a.payload.index===i), p=change?.payload;
    // Old revisions were priced in rupiah per litre. Never reinterpret those
    // stored numbers as dollars. New dollar tariffs follow the daily FX quote.
    const usdKl=p ? (p.usdKl ?? p.rate*1000/fx) : defaultUsdKl(t.id,i);
    const currency=p && p.usdKl==null ? 'IDR' : 'USD';
    const rate=currency==='IDR'?p.rate:usdKl*fx/1000;
    return {...defaults[i],basis:'dispatch',...p,fx,usdKl,currency,rate,owner:name,id:t.id+'-C0'+(i+1),index:i,revision:change?.id||'original'};
  });
};
export function validateTerms(p) {
  const valid=v=>Number.isFinite(v)&&v>=0&&v<=1e8;
  return p && Number.isInteger(p.start) && CUSTOMERS[p.index] && Number.isInteger(p.index) && ['receipt','dispatch','both'].includes(p.basis)
    && (p.usdKl==null?valid(p.rate):valid(p.usdKl)) && ['storage','minimum','handling'].every(k=>valid(p[k])) && p.note?.trim().length>0;
}
// Explicit illustrative custody shares. Replace with dated ownership instructions on import.
export function shares(k) {
  if(k.custody?.length===CUSTOMERS.length && k.custody.every(v=>Number.isFinite(v)&&v>=0) && Math.abs(sum(k.custody,v=>v)-1)<1e-8) return k.custody;
  return /^B/.test(k.code)?[.35,.40,.25]:/^J/.test(k.code)?[.8,0,.2]:[.6,.3,.1];
}
// Only boundary movements can earn a throughput charge. Blend inputs and
// outputs remain physical movements for handling expenses, never fee events.
const incoming=new Set(['Ship-to-shore','Pipeline receipt','Road receipt']);
const outgoing=new Set(['Truck dispatch','Hydrant dispatch','Pipeline dispatch','Ship loading']);
const unitIdr=c=>c.currency==='USD'?c.usdKl*c.fx:1000*c.rate;
export function bill(c,rec,dis,stored,portion=1,externalRec=rec,externalDis=dis) {
  const eligible=(c.basis==='dispatch'?0:externalRec)+(c.basis==='receipt'?0:externalDis);
  const shortfall=Math.max(0,c.minimum*portion-eligible);
  const volumeFee=eligible*unitIdr(c), floorFee=shortfall*unitIdr(c), storageFee=stored*c.storage*portion/30;
  const revenue=volumeFee+floorFee+storageFee,cost=(rec+dis)*c.handling;
  return {rec,dis,externalRec,externalDis,stored,eligible,shortfall,volumeFee,floorFee,storageFee,revenue,cost,contribution:revenue-cost};
}
// Works with frozen IDR books signed before the USD planning range was added.
export function feeParts(book,fx=book.fx) {
  const billableKl=book.quantity, throughputFees=sum(book.rows,r=>r.volumeFee)/fx;
  return {billableKl,throughputFees,grossUsdKl:billableKl>0?throughputFees/billableKl:null,
    floorFees:sum(book.rows,r=>r.floorFee)/fx,storageFees:sum(book.rows,r=>r.storageFee)/fx};
}
export function commercial(t,day=dayNo(NOW,t.tz),historic=null) {
  const plans=agreements(t,day), fx=plans[0].fx, a=dayStart(0,t.tz), product=t.tanks.filter(k=>k.kind==='product'), detail=[];
  const totals=plans.map(()=>({rec:0,dis:0,stored:0,externalRec:0,externalDis:0}));
  const cap=sum(product,k=>k.nominal)||1;
  for(const k of product) {
    const split=shares(k);
    const flows=historic?[]:tickets(k,a,NOW);
    split.forEach((s,i)=>{
      const v=totals[i];v.stored+=s*(historic?historic.close*k.nominal/cap:k.vol);
      if(historic){
        // Generated daily profiles contain boundary totals only. A signed
        // cutoff with its own fee book bypasses this approximation.
        const f=s*k.nominal/cap;
        v.rec+=f*historic.rec;v.dis+=f*historic.dis;
        v.externalRec+=f*(historic.externalRec??Math.max(0,historic.rec-(historic.blendIn||0)));
        v.externalDis+=f*(historic.externalDis??Math.max(0,historic.dis-(historic.blendOut||0)));
        return;
      }
      if (!s) return;
      for(const l of flows){
        const rec=l.q>0, qty=Math.abs(l.q)*s;
        const external=(rec?incoming:outgoing).has(l.type);
        v[rec?'rec':'dis']+=qty;
        if(external)v[rec?'externalRec':'externalDis']+=qty;
        const billable=external&&(plans[i].basis==='both'||plans[i].basis===(rec?'receipt':'dispatch'));
        const id=[l.id,k.id,rec?'in':'out',i].join('|');
        let r=detail.at(-1);
        if(r?.key!==id){r={key:id,id:l.id,owner:plans[i].owner,contract:plans[i].id,code:l.code,direction:rec?'Receipt':'Dispatch',type:l.type,external,tank:k.id,qty:0,fee:0,billable,source:l.source};detail.push(r);}
        r.qty+=qty; if (billable) r.fee+=qty*unitIdr(plans[i]);
      }
    });
  }
  const portion=historic?1:Math.min(1,(NOW-a)/1440);
  const rows=plans.map((c,i)=>{
    const v=totals[i];
    return {...c,...bill(c,v.rec,v.dis,v.stored,portion,v.externalRec,v.externalDis)};
  });
  const book={rows,detail,fx,fees:sum(rows,r=>r.revenue),cost:sum(rows,r=>r.cost),quantity:sum(rows,r=>r.eligible),
    volumeFee:sum(rows,r=>r.volumeFee),floorFee:sum(rows,r=>r.floorFee),storageFee:sum(rows,r=>r.storageFee)};
  return {...book,...feeParts(book)};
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
