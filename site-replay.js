// One point-in-time view for the phone, console plan and 3D renderer.
// Read the inventory books and appointments without changing the shared clock.
import { tickets } from './sim/books.js?v=42';
import { dispatchOrders, loadingNow, metered, orderStage } from './sim/dispatch.js?v=42';

function replayGantry(D,t,active,at){
  if(!t.truck)return null;
  const bays=Array.from({length:t.truck},(_,i)=>({bay:i+1,idle:true}));
  const dispatch=new Map(active.filter(a=>a.node==='gantry').map(a=>[a.id,a]));
  let queue=0,trucksH=0;
  for(const o of dispatchOrders(t)){
    if(o.loadedAt<=at&&o.loadedAt>at-60)trucksH++;
    const tr=dispatch.get(o.transfer);
    if(!tr)continue;
    const stage=orderStage(o,at);
    if(stage==='queue')queue++;
    if(stage!=='bay')continue;
    const b=bays[o.bay-1];
    if(!b)continue;
    const stopped=tr.state==='Paused'||o.holds.some(([a,b])=>a<=at&&at<b);
    const phase=stopped?'Stopped':at<o.loadAt?'Connecting':loadingNow(o,at)?'Loading':'Sealing';
    let left=metered(o,at);
    const frac=left/o.kl;
    const comps=o.comps.map(cap=>{
      const v=Math.min(cap,Math.max(0,left));
      left-=v;
      return {cap,v};
    });
    Object.assign(b,{tr:tr.id,code:o.code,prod:D.prod(o.code),src:o.source,idle:false,phase,stopped,frac,
      truck:{plate:o.plate,size:o.kl,comps,active:comps.findIndex(c=>c.v<c.cap)}});
  }
  const kLh=Array.from(dispatch.values()).reduce((s,tr)=>s+(tr.flow||0),0);
  return {bays,queue,kLh,trucksH,loading:bays.filter(b=>b.phase==='Loading').length,busy:bays.filter(b=>!b.idle).length};
}

// Use only one side of a movement so a blend's components and its receipt
// are never counted twice. The rate is the last minute's ticketed quantity.
function movementAt(src,byId,at){
  const paused=src.pauses?.some(([a,b])=>a<=at&&at<(b??Infinity));
  const ends=byId.has(src.dst)?[src.dst]:src.srcs?.map(([id])=>id)||[src.src];
  let qty=0,last=0;
  const from=Math.max(src.start,at-1);
  for(const id of ends){
    const k=byId.get(id);
    if(!k)continue;
    for(const row of tickets(k,src.start,at)){
      if(row.id!==src.id)continue;
      qty+=Math.abs(row.q);
      const end=Math.min(at,row.b),start=Math.max(row.a,src.start);
      if(end>start)last+=Math.abs(row.q)*Math.max(0,end-Math.max(start,from))/(end-start);
    }
  }
  const flow=paused||at<=from?0:last*60/(at-from);
  const tr={...src,active:true,state:paused?'Paused':'In progress',flow,recv:qty,qty,
    remaining:Math.max(0,src.planned-qty),etaMin:null,end:null,
    pauses:(src.pauses||[]).filter(([a])=>a<=at).map(([a,b,reason])=>[a,b<=at?b:null,reason])};
  if(byId.has(tr.dst)){
    const k=byId.get(tr.dst);
    k.activity={ref:tr.id,kind:'receipt'};
    k.status=/blend/i.test(tr.type)?'Blending':paused?'Receiving · paused':'Receiving';
  }
  for(const [id] of tr.srcs||[[tr.src]]){
    const k=byId.get(id);
    if(k){k.activity={ref:tr.id,kind:'dispatch'};k.status=paused?'Dispatching · paused':'Dispatching';}
  }
  return tr;
}

export function replaySite(D,t,offset){
  if(!Number.isFinite(offset)||offset>=0)return {D,t,at:null};
  const at=D.NOW+Math.max(-1440,offset);
  const tanks=t.tanks.map(k=>({...k,vol:Math.max(0,D.volAt(k,at)),replay:true,
    q:'Quality not archived',activity:null,status:'Storage',reserved:null,temp:null,tempSrc:'unavailable'}));
  const byId=new Map(tanks.map(k=>[k.id,k]));
  const active=D.TRANSFERS.filter(a=>a.term===t.id&&a.start<=at&&(a.end==null||a.end>at)&&
    a.state!=='Scheduled'&&a.state!=='Delayed').map(a=>movementAt(a,byId,at));
  const site={...t,tanks};
  const board=replayGantry(D,t,active,at);
  const data={...D,NOW:at,TRANSFERS:active,TERMINALS:[site],
    term:id=>id===t.id?site:undefined,tank:(term,id)=>term===t.id?byId.get(id):undefined,
    stock:k=>({...D.stock(k),avail:null,reserved:null,held:null,rx:null}),
    fmt:(n,dp)=>D.fmt(n,dp)??'—',
    gantryBoard:()=>board,unloadBoard:()=>null};
  return {D:data,t:site,at};
}
