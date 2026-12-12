// Read-only estimates. Times are absolute scenario minutes, durations are minutes.
// Reuse the same ticket, berth, weather and charter rules as the live views.
import { CONNECT, DISCONNECT, dispatchOrders, metered } from './sim/dispatch.js?v=42';
import { alongside, berthPlan, callKey, shipCall, mergeWindows } from './sim/berth.js?v=42';
import { callTerms } from './sim/forecast.js?v=42';
import { berthClosures } from './sim/weather.js?v=42';
import { hashStr } from './sim/clock.js?v=42';

const sum=(rows,f)=>rows.reduce((acc,row)=>acc+f(row),0);
const percentile=(sorted,p)=>sorted.length?sorted[Math.ceil(p*sorted.length)-1]:null;
const finite=(v,defaultValue)=>Number.isFinite(v)&&v>=0?v:defaultValue;
const HORIZON=240, RUNS=32, LEAD=15;
const byNumber=(a,b)=>a-b;

// Charge the projected incremental hours over allowed laytime. Charter exemptions
// are merged by callTerms. Retain fixed stop times and never bill settled calls.
function remainingUsd(group,slots,now){
  const c=callTerms(group,slots);
  if(c.charter.settledUSD!=null)return 0;
  const end=c.charter.stopAt??Math.max(...group.map(tr=>slots.get(tr.id).end))+(c.charter.afterTransferMinutes??0);
  const start=Math.max(now,c.expiry);
  const exempt=sum(c.excluded,w=>Math.max(0,Math.min(end,w.to)-Math.max(start,w.from)));
  return Math.max(0,end-start-exempt)*c.rate/1440;
}

// One terminal-wide delay shock per scenario. Late vessels that have not arrived
// shift their arrival and floating notice clock. Ships already alongside keep
// their original start. Shared closures cannot count the same idle minute twice.
function marine(D,t,delay,maintenance){
  if(!t.marine?.length||t.superhub)return [];
  const now=D.NOW;
  const ships=D.TRANSFERS.filter(x=>x.term===t.id&&shipCall(x)&&
    ['Completed','Scheduled','Delayed','Paused','In progress'].includes(x.state));
  const open=new Set(ships.filter(x=>x.state!=='Completed').map(callKey));
  if(!open.size)return [];
  const weather=berthClosures(t.id);
  const closed=new Map(ships.map(tr=>[tr.id,weather.concat(maintenance
    .filter(w=>[tr.berth,tr.arm,tr.meter,tr.dst,tr.src,tr.pump].includes(w.asset))
    .map(w=>({from:w.start,to:w.end})))]));
  const results=new Map();
  // Five weighted scenarios (20 total weights). Same draw for every vessel
  // within a scenario allows congestion and clearance to propagate.
  for(const [fraction,weight] of [[0,7],[.25,5],[.5,4],[.75,3],[1,1]]){
    const shock=fraction*delay;
    const projected=ships.map(tr=>!alongside(tr)&&tr.state!=='Completed'&&(tr.arrive??tr.start)>now
      ?{...tr,arrive:(tr.arrive??tr.start)+shock}:tr);
    const slots=berthPlan(projected,now,tr=>alongside(tr)
      ?closed.get(tr.id).concat({from:now,to:now+shock}):closed.get(tr.id),
      tr=>(tr.arrive??tr.start)<=now?Math.max(0,now+shock-tr.start):0);
    const groups=new Map();
    for(const tr of projected){
      const key=callKey(tr);
      if(!open.has(key))continue;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(tr);
    }
    for(const [key,legs] of groups){
      const first=legs.find(alongside)||legs.find(x=>x.state!=='Completed');
      const usd=remainingUsd(legs,slots,now);
      if(!results.has(key))results.set(key,{id:first.id,vessel:first.vessel,berth:first.berth,
        ids:legs.map(x=>x.id),baseUsd:usd,values:[]});
      const row=results.get(key);
      row.values.push(...Array(weight).fill(usd));
    }
  }
  return [...results.values()].map(({values,...row})=>({...row,
    expectedUsd:sum(values,v=>v)/values.length,p90Usd:percentile(values.sort(byNumber),.9),
    probability:values.filter(v=>v>1e-6).length/values.length}))
    .sort((a,b)=>b.expectedUsd-a.expectedUsd||a.id.localeCompare(b.id));
}

// An unavailable lane, missing clearance or exhausted source stock removes
// the slot and its successors from the comparison. No reassignment of tank,
// grade, metered quantity, truck or bay. Reserve ongoing draws first.
function jobsFor(D,t,orders,maintenance){
  const now=D.NOW, free=new Map(), blocks=new Set(), jobs=[];
  const live=new Map(D.TRANSFERS.filter(tr=>tr.term===t.id&&tr.active).map(tr=>[tr.id,tr]));
  const tanks=new Map(t.tanks.map(k=>[k.id,k]));
  const left=new Map(t.tanks.map(k=>[k.id,D.stock(k).avail]));
  let held=0;
  for(const o of orders){
    if(o.bayAt>now||o.bayOut<=now)continue;
    free.set(o.bay,Math.max(free.get(o.bay)??now,o.bayOut));
    if(left.has(o.source))left.set(o.source,left.get(o.source)-Math.max(0,o.kl-metered(o,now)));
  }
  const pending=orders.filter(o=>o.confirmed&&o.bayAt>now&&
    (Number.isFinite(o.bayAt)?o.bayAt:o.slot)<=now+HORIZON).sort((a,b)=>a.slot-b.slot||a.order.localeCompare(b.order));
  for(const o of pending){
    const k=tanks.get(o.source),tr=live.get(o.transfer);
    if(blocks.has(o.bay)||!Number.isFinite(o.bayOut)||!Number.isFinite(free.get(o.bay)??now)||
        o.holds.some(([,end])=>!Number.isFinite(end))||
        !k||k.code!==o.code||left.get(o.source)+1e-6<o.kl||!tr||tr.node!=='gantry'||
        (tr.state==='Paused'&&!Number.isFinite(tr.resumeAt))){
      held++;
      blocks.add(o.bay);
      continue;
    }
    left.set(o.source,left.get(o.source)-o.kl);
    const resources=['Gantry','Gantry bay '+o.bay,'Bay '+o.bay,o.source,tr.pump,tr.meter];
    const closed=mergeWindows(maintenance.filter(w=>resources.includes(w.asset))
      .map(w=>({from:w.start,to:w.end})).concat(o.holds.map(([from,to])=>({from,to}))));
    const cycle=CONNECT+o.kl*60/o.rate+DISCONNECT;
    jobs.push({o,cycle,closed,seed:hashStr(o.order)%RUNS});
  }
  return {jobs,free,held};
}

// Slots are a lower bound. Move an entire load past any conflicting work order.
// The bay cycle includes connection and disconnection outside the metered draw.
function firstFit(start,duration,closed){
  for(const w of closed){
    if(w.from>=start+duration)break;
    if(w.to>start)start=w.to;
  }
  return start;
}

function compare(jobs,free,now,sample,rates){
  if(!jobs.length)return [];
  const plans=[];
  for(const [name,buffer] of [['Booked gates',null],['Buffered gates',percentile(sample,.9)+2],['Lean gates',percentile(sample,.25)]]){
    const steps=jobs.map(({o})=>{
      const fixed=buffer==null||o.gateIn<now+LEAD;
      const gateAt=fixed?o.gateIn:Math.max(Math.ceil(now+LEAD),o.bookedAt,
        Math.min(Math.floor(o.gateIn+30),Math.max(Math.ceil(o.gateIn-30),Math.floor(o.bayAt-buffer))));
      return {id:o.order,transfer:o.transfer,resource:'Bay '+o.bay,bay:o.bay,source:o.source,
        code:o.code,kl:o.kl,plate:o.plate,gateAt,start:0,end:0,loadAt:0,loadedAt:0,waitMin:0};
    });
    if(plans.some(p=>p.steps.every((s,i)=>s.gateAt===steps[i].gateAt)))continue;
    let charge=0,onTime=0,finishAt=0;
    const waits=[];
    for(let r=-1;r<RUNS;r++){
      const next=new Map(free);
      for(let i=0;i<jobs.length;i++){
        const {o,cycle,seed,closed}=jobs[i],step=steps[i];
        // Pair the same historical gate durations across alternative policies.
        const prep=r===-1?percentile(sample,.5):sample[Math.floor(((r*13+seed)%RUNS+.5)/RUNS*sample.length)];
        const ready=o.gateIn<=now?o.queuedAt:step.gateAt+prep;
        const available=Math.max(o.bayAt,next.get(o.bay)??now);
        const start=firstFit(Math.max(available,ready),cycle,closed);
        const end=start+cycle;
        next.set(o.bay,end);
        const wait=start-Math.max(now,ready);
        // Keep the displayed schedule a feasible median-input path. Averaging
        // start times across paths could place a load inside maintenance.
        if(r===-1){
          Object.assign(step,{start,end,loadAt:start+CONNECT,loadedAt:end-DISCONNECT});
          finishAt=Math.max(finishAt,end);
          continue;
        }
        const idle=Math.max(0,ready-available-sum(closed,w=>Math.max(0,Math.min(ready,w.to)-Math.max(available,w.from))));
        charge+=(wait*rates.truck+idle*rates.bay)/60;
        waits.push(wait);
        if(start<=o.bayAt+1e-6)onTime++;
        step.waitMin+=wait/RUNS;
      }
    }
    plans.push({name,steps,finishAt,costUsd:charge/RUNS,reliability:onTime/waits.length,
      waitMin:sum(waits,x=>x)/waits.length,p90Min:percentile(waits.sort(byNumber),.9)});
  }
  return plans;
}

export function flowPlan(D,t,options={}){
  const delay=finite(options.delayMin,120);
  const rates={truck:finite(options.truckUsdH,15),bay:finite(options.bayUsdH,60)};
  const maintenance=D.MAINT.filter(w=>w.term===t.id&&['Planned','In progress'].includes(w.state));
  const berths=marine(D,t,delay,maintenance);
  const orders=t.truck&&!t.superhub?dispatchOrders(t):[];
  const history=orders.filter(o=>o.queuedAt<=D.NOW&&o.queuedAt>D.NOW-720)
    .map(o=>o.queuedAt-o.gateIn).filter(x=>Number.isFinite(x)&&x>0).sort(byNumber);
  const sample=history.length>=5?history:[5,7,8,9,11];
  const {jobs,free,held}=jobsFor(D,t,orders,maintenance);
  const plans=compare(jobs,free,D.NOW,sample,rates);
  const base=plans[0];
  const best=plans.filter(p=>p.reliability+1e-6>=base.reliability)
    .sort((a,b)=>a.costUsd-b.costUsd||b.reliability-a.reliability)[0];
  const recommendations=[];
  if(best&&best!==base){
    best.steps.forEach((s,i)=>{
      const original=base.steps[i],savedMin=original.waitMin-s.waitMin;
      if(s.gateAt!==original.gateAt&&savedMin>=1)recommendations.push({id:s.id,transfer:s.transfer,
        plate:s.plate,bay:s.bay,from:original.gateAt,to:s.gateAt,savedMin,plan:best.name});
    });
    recommendations.sort((a,b)=>b.savedMin-a.savedMin||a.id.localeCompare(b.id));
  }
  const gantry={count:jobs.length,held,queue:orders.filter(o=>o.queuedAt<=D.NOW&&o.bayAt>D.NOW).length,
    waitMin:base?.waitMin??null,p90Min:base?.p90Min??null,recommendations,
    sample:history.length,best:best?.name??null};
  const notes=[];
  if(t.truck&&!t.superhub){
    notes.push('Remaining queue time for confirmed loads due to start within four hours. '+
      (history.length>=5?history.length+' gate and weighbridge durations from the last 12 hours.':'Fallback gate and weighbridge times of 5–11 min.')+
      (held?' '+held+' blocked or unconfirmed slots excluded.':''));
    notes.push('Bay order, product, source and quantity stay fixed. Appointments within 15 min are frozen. Changes are limited to 30 min. Savings assume the full policy. Confirm gate capacity with dispatch.');
    notes.push('Times use median gate duration. Across 32 matched trials, reliability is the share starting by the booked bay time. Waiting costs USD '+rates.truck+'/truck-hour and late arrivals cost USD '+rates.bay+'/idle bay-hour.');
  }
  if(berths.length)notes.push('Future demurrage per open call excludes accrued charges. Common delay of 0–'+delay+' min in quarter steps, weighted 35%, 25%, 20%, 15% and 5%. Charter terms may be estimated.');
  return {gantry,berths,plans,expectedUsd:sum(berths,x=>x.expectedUsd),baseUsd:sum(berths,x=>x.baseUsd),
    scope:'Truck loading · next 4 h',notes};
}
