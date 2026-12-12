// Shift desk · local decision support. No command path to plant equipment.
import { ANCHOR,NOW,dayNo,dayStart,shiftNow,shiftSpan,tm,fmt,sgn } from './sim/clock.js?v=42';
import { stationNetwork,stationState } from './sim/world.js?v=42';
import { statement, archiveRows, tickets } from './sim/books.js?v=42';
import { DispatchPlan } from './dispatch-plan.js?v=1';
import { commercial, freight, shares, CUSTOMERS } from './sim/commercial.js?v=47';
import { loadLiveFx } from './sim/fx.js?v=1';
import { liveDay } from './sim/history.js?v=42';
import { demandStats } from './sim/forecast.js?v=42';
const {createElement:h,useState}=React;
const tag=(name,cls,...xs)=>h(name,{className:cls},...xs);
const div=(cls,...xs)=>tag('div',cls,...xs);
const txt=(v,cls='sd-muted')=>tag('span',cls,v);
const heading=(v,sub)=>div('sd-head',tag('h2','',v),sub&&txt(sub));
const card=(...x)=>tag('section','sd-card',...x);
const btn=(name,click,cls='',disabled=false)=>h('button',{className:'sd-btn '+cls,onClick:click,disabled,type:'button'},name);
const input=(name,opts={})=>h('label',{},name,h('input',{...opts,'aria-label':name}));
const choose=(name,options,value,fn)=>h('label',{},name,h('select',{value,onChange:e=>fn(e.target.value)},...options.map(([id,t])=>h('option',{key:id,value:id},t))));
const num=(x,d=0)=>Number.isFinite(x)?fmt(x,d):'—';
const hrs=x=>Number.isFinite(x)?(x<0?'−':'')+num(Math.abs(x)/60,1)+' h':'—';
const row=(label,value)=>div('sd-row',txt(label),tag('b','',value));
const metric=(name,value,desc,status='')=>div('sd-metric',txt(name),tag('strong',status,value),txt(desc));
const stats=(...items)=>div('sd-stats',...items);
const no=msg=>div('sd-empty',msg);
const stamp=(x,tz)=>Number.isFinite(x)?tm(x,tz):'Unconfirmed';
const len=(s,n)=>String(s||'').trim().slice(0,n);
const tabs=[['queue','Decisions'],['dispatch','Dispatch'],['books','Stock & close'],['contracts','Contracts'],['outlook','Outlook']];
function table(name,labels,rows,click,sel) {
  if(!rows.length) return no('No records for this selection.');
  return div('sd-table',h('table',{'aria-label':name},h('thead',{},h('tr',{},...labels.map(x=>h('th',{key:x},x)))),
    h('tbody',{},...rows.map(([id,...cells])=>h('tr',{key:id,className:id===sel?'sd-sel':''},...cells.map((v,i)=>h('td',{key:i},i===0&&click?btn(v,()=>click(id),'sd-link'):v)))))));
}
function download(name,records) {
  const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
// Capture first observation per terminal and tank. The shift clock advances between
// renders, so a deadline must never be constructed from the latest refresh.
// A new occurrence needs its own number even if a correction and its reversal
// are posted in the same minute. The simulation clock restarts at each run.
const clocks=new Map(), prefix='tnops:v1:variance:';
globalThis.addEventListener?.('storage',e=>{
  if(!e.key)clocks.clear();
  else if(e.key.startsWith(prefix))clocks.delete(e.key);
});
function observed(t,log,writes){
  const key=prefix+t.id;
  let previous=clocks.get(key);
  if(!previous){
    try{previous=JSON.parse(localStorage.getItem(key));}catch{}
    if(previous?.run!==ANCHOR||!previous.tanks)previous={run:ANCHOR,tanks:{}};
    clocks.set(key,previous);
  }
  const tanks={...previous.tanks},items=[];
  let changed=false;
  for(const k of statement(t).rows){
    const id='VAR/'+t.id+'/'+k.id, prior=tanks[k.id];
    if(!(Math.abs(k.variance)>.01)){
      if(prior?.at!=null){tanks[k.id]={cycle:prior.cycle};changed=true;}
      continue;
    }
    if(prior?.at==null){
      // An assignment can arrive through the journal before this device ever opens the desk.
      const initial=!prior&&log.find(a=>a.run===ANCHOR&&a.type==='case.update'&&a.payload.id===id);
      tanks[k.id]={at:initial ? (initial.payload.firstSeen??initial.at) : NOW,
        cycle:initial?.payload?.cycle||((prior?.cycle||0)+1)};
      changed=true;
    }
    const {at,cycle}=tanks[k.id];
    items.push({id,term:t.id,tank:k.id,period:'day',cycle,at,due:at+30,
      title:k.id+' · '+sgn(k.variance,2)+' kL vs book',asset:k.code,owner:'Inventory lead',
      sev:'attention',action:'Compare gauge and movement tickets',status:'Variance',screen:'books'});
  }
  if(changed)writes.push([key,{run:ANCHOR,tanks}]);
  return items;
}
// The console can paint before sync.js replays the journal. A temporary
// balance of zero during that interval is not a resolved investigation.
let pendingCorrections;
function saveObservations(writes,D){
  if(!writes.length)return;
  if(!pendingCorrections){
    pendingCorrections=new Map();
    try{
      for(const a of JSON.parse(localStorage.getItem('tnops:journal:'+ANCHOR)||'[]'))
        if(a.type==='book.adjust'&&a.run===ANCHOR)pendingCorrections.set(a.id,prefix+a.term);
    }catch{}
  }
  if(pendingCorrections.size)for(const a of D.JOURNAL)pendingCorrections.delete(a.id);
  const waiting=new Set(pendingCorrections.values());
  for(const [key,state] of writes){
    if(waiting.has(key))continue;
    clocks.set(key,state);
    try{localStorage.setItem(key,JSON.stringify(state));}catch{} // Session-only if storage is disabled.
  }
}
function queue(D,scope,n,log,writes){
  const inScope=t=>!scope||scope===t;
  const items=D.EXCEPTIONS.filter(e=>e.status!=='Resolved'&&inScope(e.term)).map(e=>{
    const short=e.id.startsWith('BAL-'),tr=short?D.TRANSFERS.find(t=>t.id===e.op):null;
    return {id:e.id,title:e.what,asset:e.asset,term:e.term,owner:e.owner,sev:e.sev,at:e.since,
      due:e.nextCheck??(e.since+(e.sev==='critical'?15:60)),action:short?'Document the remaining cargo':e.op,status:e.status,tr,
      screen:tr?'transfers':e.term==='MLB'?'terminal':/berth|jetty/i.test(e.asset)?'schedule':'terminal'};
  });
  for(const x of n.priority.filter(s=>s.atRisk&&inScope(s.term)))items.push({id:'DO/'+x.id+'/'+x.code,term:x.term,title:x.name+' · '+x.code+' · '+num(x.next.kl,1)+' kL',asset:x.town,owner:'Dispatcher',due:x.runoutAt,
    sev:x.stock<=0?'critical':'attention',at:NOW,action:x.action||'Review the delivery window',status:'At risk',station:x.id,screen:'dispatch'});
  for(const t of D.TERMINALS.filter(x=>!x.superhub&&inScope(x.id))){
    items.push(...observed(t,log,writes));
  }
  const byId=new Map(items.map(i=>[i.id,i])),seen=new Set();
  for(const e of log)if(e.type==='short.decide'){seen.add('BAL-'+e.payload.id);}else if(e.type==='case.update'&&inScope(e.term)){
    const p=e.payload;if(seen.has(p.id))continue;seen.add(p.id);
    let r=byId.get(p.id);
    // A previous investigation must not assign the same tank's next discrepancy.
    if(r?.tank&&(e.run!==ANCHOR||(p.cycle??1)!==r.cycle))continue;
    if(!r&&e.run!==ANCHOR&&p.status!=='Closed'){
      r={id:p.id,title:p.title,term:e.term,sev:'attention',due:NOW,carry:true,screen:'books',asset:'Prior run',action:'Verify outstanding work with the previous shift'}; items.push(r);
    }
    if(r){r.note=p.note;r.owner=p.owner;r.status=p.status;r.due=p.due+(e.run-ANCHOR)/60000;}
  }
  return items.sort((a,b)=>Number(b.sev==='critical')-Number(a.sev==='critical')||a.due-b.due||a.id.localeCompare(b.id));
}
function Queue({D,ctx,t,items,post,go,setTab,selectStation,log,openBooks}){
  const [sel,pick]=useState(null),[filter,setFilter]=useState(''),[limit,more]=useState(16);
  const list=items.filter(x=>[x.term,x.title,x.owner,x.asset,x.id].join(' ').toLowerCase().includes(filter.toLowerCase()));
  const x=list.find(r=>r.id===sel)||list[0];
  function open(r) {
    if(r.station){selectStation(r.station);setTab('dispatch');return;}
    if(r.screen==='books'){openBooks(r);return;}
    go(r.screen,{terminalId:r.term,scope:'terminal',focus:r.tr?{type:'transfer',id:r.tr.id}:null});
  }
  return div('sd-columns',card(div('sd-spread',heading('Needs a decision',list.length+' items'),input('Find',{type:'search',value:filter,placeholder:'Terminal, asset or owner',onChange:e=>setFilter(e.target.value)})),
    ...list.slice(0,limit).map(r=>h('button',{key:r.id,type:'button',className:'sd-event '+(x===r?'sd-chosen':''),onClick:()=>pick(r.id)},
      div('sd-event-site',txt(r.term,''),txt(r.carry?'Handover':r.asset)),div('',tag('b','',r.title),txt(r.owner+' · '+r.status)),div('sd-right',txt(r.due<=NOW?'Review now':hrs(r.due-NOW),r.sev==='critical'?'sd-red':'sd-amber'),txt(stamp(r.due,D.term(r.term).tz))))),
    !list.length&&no('No matching work.'),limit<list.length&&btn('Show more',()=>more(limit+20))),
    x&&h(CaseDetail,{key:x.id+'-'+(x.cycle||0),x,D,ctx,post,open,log}));
}
function CaseDetail({x,D,ctx,post,open,log}){
  const [owner,own]=useState(x.owner||''),[note,write]=useState(''),[mins,delay]=useState('30'),[outcome,decide]=useState('Short close');
  const save=()=>post('case.update',{id:x.id,term:x.term,title:x.title,...(x.tank?{firstSeen:x.at,cycle:x.cycle}:{}),owner:len(owner,100),note:len(note,360),due:NOW+Number(mins),status:x.carry?'Closed':'Acknowledged'});
  return card(heading(D.term(x.term).short||x.term,x.id),tag('h3','',x.title),txt(x.action),
    x.tank&&div('sd-fields',row('Day to date · first seen',stamp(x.at,D.term(x.term).tz)),row('Review due',stamp(x.due,D.term(x.term).tz))),
    x.tr&&div('sd-fields',row('Nominated',num(x.tr.planned,2)+' kL'),row('Received',num(x.tr.recv,2)+' kL'),row('Outstanding',num(x.tr.shortQty,2)+' kL')),
    btn(x.tank?'Review '+x.tank+' in Stock & close →':'Open '+(x.station?'dispatch':x.tr?'transfer':'workspace')+' →',()=>open(x),'sd-link'),
    x.note&&div('sd-callout',x.note),
    ctx.perm.ack?div('sd-fields',input('Responsible person',{value:owner,maxLength:100,onChange:e=>own(e.target.value)}),
      choose('Next check',[[15,'15 minutes'],[30,'30 minutes'],[60,'One hour'],[120,'Two hours']],mins,delay),
      input('Handover note or evidence',{value:note,maxLength:360,onChange:e=>write(e.target.value)}),
      btn(x.carry?'Close carried item':'Assign and acknowledge',save,'sd-primary',!len(owner,100)||!len(note,360)),
      x.tr&&ctx.perm.resolve&&div('sd-fields',choose('Disposition',[['Short close','Approve short close'],['Rebooked','Record rebooking reference']],outcome,decide),
        btn('Record disposition',()=>post('short.decide',{term:x.term,id:x.tr.id,outcome,note:len(note,360)}),'',!len(note,360))),
      txt('Acknowledge to pass work to the next shift. Equipment status is independent.')):no('View only · assignments require an operating role.'),
    ...log.filter(a=>a.payload?.id===x.id&&a.term===x.term&&(!x.tank||(a.run===ANCHOR&&(a.payload.cycle??1)===x.cycle))).slice(0,4).map(a=>div('sd-record',txt(a.who+' · '+new Date(a.ts).toISOString().slice(0,16)+' UTC'),a.payload.note)));
}
// Bars share one time axis. A red segment is the uncovered interval, not a predicted measurement.
function Horizon({s,delay}){
  if(!Number.isFinite(s.next.acceptAt)||!Number.isFinite(s.runoutAt))return no('Timing is unconfirmed. Review the held load before promising a slot.');
  const n=s.next,empty=Math.max(0,(s.runoutAt-NOW)/60),ready=(n.acceptAt-NOW)/60+delay,limit=Math.max(12,Math.ceil(Math.max(empty,ready)/6)*6);
  const at=x=>12+Math.max(0,x)/limit*282;
  return div('sd-timeline',h('svg',{viewBox:'0 0 306 72',role:'img','aria-label':'Runout in '+num(empty,1)+' hours. Delivery usable in '+num(ready,1)+' hours.'},
    ...[0,.25,.5,.75,1].map(k=>h('g',{key:k},h('path',{d:'M'+at(k*limit)+' 8v43',stroke:'var(--line)'}),h('text',{x:at(k*limit),y:65,textAnchor:'middle',fill:'var(--ink3)',fontSize:9},num(k*limit,1)+'h'))),
    h('rect',{x:12,y:12,width:at(empty)-12,height:10,rx:3,fill:'var(--acc)'}),
    h('rect',{x:12,y:32,width:at(ready)-12,height:10,rx:3,fill:'var(--ink3)'}),
    ready>empty&&h('rect',{x:at(empty),y:12,width:at(ready)-at(empty),height:10,rx:2,fill:'var(--crit)'})),
    txt('Fuel cover in blue · time to usable delivery in grey'));
}
function Service({D,network,scope}){
  const totals=scope?network.terms.find(a=>a.term===scope):network;
  if(!totals)return null;
  const sites=scope?[totals]:network.terms, trips=sites.flatMap(a=>a.appointments).filter(o=>o.confirmed);
  const seen=new Set(),times=[];
  for(const o of trips){
    if(!Number.isFinite(o.dep-o.gateIn)||o.dep>NOW||o.dep<dayStart(0,D.term(o.term).tz)||seen.has(o.order))continue;
    times.push(o.dep-o.gateIn);seen.add(o.order);
  }
  times.sort((a,b)=>a-b);
  return stats(metric('On time and in full',totals.due?num(totals.otif*100,1)+'%':'—',totals.onTime+' of '+totals.due+' due today · provisional'),
    metric('Stockout time',num(totals.dryMin)+' min','Station-grade minutes in model'),
    metric('P90 gate time',times.length?num(times[Math.ceil(times.length*.9)-1])+' min':'—',times.length+' station trips today'),
    metric('Unmet demand',num(totals.unmet72KL,1)+' kL','72 h · confirmed loads only'));
}
function Dispatch({D,ctx,network,t,scope,selected,selectStation,post}){
  const [delay,change]=useState(0),[filter,search]=useState(''),[order,setOrder]=useState(null);
  const list=network.priority.filter(x=>(!scope||x.term===scope)&&(x.id+' '+x.name+' '+x.town+' '+x.code).toLowerCase().includes(filter.toLowerCase()));
  const x=list.find(r=>r.id===selected)||list[0];
  if(!x)return card(heading('Station dispatch'),input('Find station',{value:filter,onChange:e=>search(e.target.value)}),no('No station orders in this selection. Clear the filter or choose another terminal.'));
  const n=x.next,local=stationState(x.term),all=local.appointments.filter(o=>o.st===x.id||o.dest===x.name);
  const delays=Number(delay)*60;
  const orders=all.length?all:[n];
  const choice=orders.find(o=>o.order===order)||orders.find(o=>o.code===x.code&&o.confirmed&&o.acceptAt<=NOW&&!o.signedBy)||orders.find(o=>o.code===x.code)||orders[0];
  return div('sd-columns',card(div('sd-spread',heading('Delivery priority','Most urgent grade per station'),input('Find station',{value:filter,placeholder:'Location or grade',onChange:e=>search(e.target.value)})),
    div('sd-spread',choose('Delay stress',[[0,'As planned'],[2,'+2 hours'],[4,'+4 hours'],[8,'+8 hours']],delay,change),
      txt(list.filter(r=>r.slackMin<delays).length+' with a coverage gap')),
    table('Station risk',['Station','Product','Stock','Delivery','Time to spare'],list.map(r=>[r.id,r.name,r.code,num(r.stock,1)+' kL',r.next.confirmed?stamp(r.next.acceptAt,r.tz):'Proposed',txt(Number.isFinite(r.next.acceptAt)?hrs(r.slackMin-delays):'Held',r.slackMin<delays?'sd-red':'')]),id=>{selectStation(id);setOrder(null)},x.id)),
    div('sd-stack',card(heading(x.name,x.town+' · '+x.code),row('Projected runout',stamp(x.runoutAt,x.tz)),row(n.confirmed?'Usable after unload':'Proposed availability',stamp(n.acceptAt+delays,x.tz)),
      h(Horizon,{s:x,delay:Number(delay)}),row('Forecast gap',Number.isFinite(n.acceptAt)?hrs(Math.max(0,delays-x.slackMin)):'Unknown'),row('Average daily sales',num(x.sales,1)+' kL'),div('sd-callout',x.action),
      txt('Delay stress applies to the next load. Proposals carry no confirmed stock.')),
      h(DispatchPlan,{key:x.id+x.code,x,ctx,network}),
      card(heading('Delivery record'),choose('Order',orders.map(o=>[o.order,o.order+' · '+o.code]),choice.order,setOrder),h(Receipt,{key:choice.order,x:choice,ctx,post,term:x.term,tz:x.tz}))));
}
function Receipt({x,ctx,post,term,tz}){
  const [q,volume]=useState(String(x.acceptedKL??x.kl)),[note,write]=useState('');
  return div('sd-fields',row('Status',x.stage||'Proposed'),row('Planned',num(x.kl,1)+' kL'),x.confirmed?div('sd-fields',row('Truck / bay',x.plate+' / '+x.bay),row('Ticket',x.ticket),row('Batch',x.batch||'Pending'),
    row('Compartments',(x.comps||[]).join(' + ')+' kL'),row('Seals',(x.seals||[]).join(' · ')),row('Gate out',stamp(x.dep,tz)),row('Arrival',stamp(x.arr,tz)),row('Acceptance',stamp(x.acceptAt,tz)),
    x.signedBy?row('Verified',x.signedBy+' · '+num(x.acceptedKL,2)+' kL'):x.acceptAt<=NOW&&ctx.perm.act&&div('sd-fields',
      input('Quantity accepted (kL)',{type:'number',min:0,max:x.acceptedKL,step:'0.001',value:q,onChange:e=>volume(e.target.value)}),
      input('Evidence or shortage reason',{value:note,maxLength:260,onChange:e=>write(e.target.value)}),
      btn('Sign receipt',()=>post('order.accept',{term,id:x.order,accepted:Number(q),note}),'sd-primary',!q||Number(q)<0||Number(q)>x.acceptedKL||Number(q)<x.kl&&!note.trim()))):txt('Waiting for an eligible load and bay.'),
    btn('Export record',()=>download(x.order,x)));
}


function Correction({pick,t,post}){
  const [qty,change]=useState(''),[reference,ref]=useState(''),[note,write]=useState('');
  function save(){
    if(post('book.adjust',{term:t.id,tank:pick.id,code:pick.code,kl:Number(qty),reference:reference.trim(),note:note.trim()})){
      change('');ref('');write('');
    }
  }
  return h('details',{},tag('summary','','Post a documented book correction · '+pick.id),
    div('sd-fields',txt('Use a signed amount in standard kL. To reverse, enter an offset with a new reference and cite the original in the note. Gauges and movement tickets stay unchanged.'),
      input('Book change (kL)',{type:'number',step:'any',value:qty,onChange:e=>change(e.target.value)}),
      input('Unique evidence reference',{value:reference,maxLength:90,onChange:e=>ref(e.target.value)}),
      input('Correction reason',{value:note,maxLength:240,onChange:e=>write(e.target.value)}),
      btn('Post correction',save,'',!reference.trim()||!note.trim()||!Number(qty)||Math.abs(Number(qty))>pick.nominal)));
}
function Watch({D,t,scope,network,setTab,selectStation}){
  const list=network.priority.filter(x=>!scope||x.term===scope).slice(0,6);
  const site=t;
  const risk=list.filter(x=>x.slackMin<240).length;
  return div('sd-columns',card(heading('Next deliveries to review',list.length?'Least time to spare':'No road orders'),
    list.length?table('Next deliveries',['Station','Grade','Next load','Runout','Buffer'],list.map(x=>[x.id,x.name,x.code,num(x.next.kl,1)+' kL',stamp(x.runoutAt,x.tz),hrs(x.slackMin)]),id=>{selectStation(id);setTab('dispatch')}):txt('Review tank movements and the latest shift record.'),
    list.length>0&&txt('A four-hour delay would leave '+risk+' of these '+list.length+' deliveries with a coverage gap.')),
    card(heading('Shift '+shiftNow(site.tz)+' · '+site.short,stamp(NOW,site.tz)),txt('No exceptions currently need a decision in this scope. Review expected releases and outstanding receipts before handover.'),btn('Review stock and close',()=>setTab('books'))));
}
function Books({D,ctx,t,post,log,items,go,bookFocus}){
  const target=bookFocus?.term===t.id?bookFocus:null;
  const [period,setPeriod]=useState(target?.period==='day'?'day':'shift'),[note,write]=useState(''),[tank,setTank]=useState(target?.id||'');
  const grid=React.useRef(null);
  React.useLayoutEffect(()=>{
    if(!target?.id)return;
    const box=grid.current?.querySelector('.sd-table'),selected=box?.querySelector('tr.sd-sel');
    if(box&&selected)box.scrollTop+=selected.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight/2;
  },[]);
  const shift=shiftNow(t.tz),from=period==='day'?dayStart(0,t.tz):shiftSpan(shift,t.tz)[0],s=statement(t,from);
  const prev=log.filter(e=>e.type==='close.sign'&&e.term===t.id),latest=prev.find(e=>e.payload.snapshot.from===from+(ANCHOR-e.run)/60000&&e.payload.snapshot.period===period);
  const pick=tank?t.tanks.find(k=>k.id===tank):t.tanks[0];
  if(!pick)return card(heading('Tank unavailable'),txt('The selected tank is missing from this terminal.'),btn('Show all tanks',()=>setTank('')));
  const lines=tickets(pick,from,NOW);
  const viewOnMap=()=>go('terminal',{terminalId:t.id,scope:'terminal',focus:{type:'tank',id:pick.id,
    returnBooks:{type:'books',term:t.id,id:pick.id,period}}});
  const pending=items.filter(x=>x.term===t.id).map(x=>({id:x.id,title:x.title,owner:x.owner,due:x.due,note:x.note,...(x.tank?{tank:x.tank,firstSeen:x.at,cycle:x.cycle,period:x.period}:{})}));
  const snapshot=()=>({...s,period,shift,previous:latest?.id,report:period==='day'?liveDay(t):undefined,
    contracts:period==='day'&&!t.superhub?(( {rows,fees,cost,quantity,fx} )=>({rows,fees,cost,quantity,fx}))(commercial(t)):undefined,pending});
  function sign(handover){
    const detail=handover?{shift,pending}:{snapshot:snapshot()};
    if(post(handover?'handover.sign':'close.sign',{term:t.id,...detail,note:len(note,360)}))write('');
  }
  return div('sd-stack',stats(metric('Opening',num(s.open,1),'Finished product · kL'),metric('Expected',num(s.expected,1),'Opening + in − out ± adjustments'),metric('Gauge',num(s.close,1),'Simulated reading · kL'),metric('Absolute gap',num(s.absolute,2),'All tanks · before netting',s.absolute>.01?'sd-red':'')),
    div('sd-columns',card(div('sd-spread',heading('Tank reconciliation','All quantities in kL'),choose('Local period',[['shift','Shift '+shift],['day','Day to date']],period,setPeriod)),
      txt(stamp(from,t.tz)+' – '+s.label+' · Includes modelled opening balances. Select a tank to inspect its movements.'),
      !t.superhub&&div('sd-spread',row(pick.id+' · gap',sgn(s.rows.find(r=>r.id===pick.id).variance,2)+' kL'),
        btn('View '+pick.id+' on site map →',viewOnMap,'sd-link')),
      h('div',{ref:grid},table('Tank reconciliation',['Tank','Grade','Open','In','Out','Adj.','Book','Gauge','Gap'],s.rows.map(r=>[r.id,r.id,r.code,...[r.open,r.rec,r.dis,r.adj,r.expected,r.close].map(v=>num(v,1)),txt(sgn(r.variance,2),Math.abs(r.variance)>.01?'sd-red':'')]),setTank,pick.id)),
      !t.superhub&&div('sd-fields',heading('Ownership · '+pick.id,'Modelled shares'),table('Custody by owner',['Owner','Share','Gauge kL','Gap kL'],shares(pick).map((frac,i)=>[i,CUSTOMERS[i],num(frac*100,1)+'%',num(frac*pick.vol,2),sgn(frac*s.rows.find(r=>r.id===pick.id).variance,2)]))),
      ...s.rows.find(r=>r.id===pick.id).entries.map(a=>div('sd-callout',a.reference+' · '+sgn(a.kl,3)+' kL · '+a.who+' · '+a.note)),
      ctx.perm.resolve&&h(Correction,{key:pick.id,pick,t,post}),
      heading('Movements · '+pick.id),t.superhub?txt('Superhub totals use the production flow record. Order and lot exports are in Superhub.'):
        table('Movement tickets',['Source ID','From','Until','Booked kL'],lines.slice(-40).reverse().map((l,i)=>[i,l.id,stamp(Math.max(l.a,from),t.tz),stamp(Math.min(l.b,NOW),t.tz),sgn(l.q,3)])),
      btn('Export all tanks and movements',()=>download(t.id+'-control',{...snapshot(),movements:t.tanks.map(k=>({tank:k.id,tickets:tickets(k,from,NOW)}))}))),
      div('sd-stack',card(heading('Supervisor sign-off',pending.length+' open items'),
        txt('A signed day fixes the report at this cutoff. Later revisions keep the original. Signing does not clear a discrepancy.'),
        latest&&div('sd-callout','Last signed by '+latest.who+' · '+latest.payload.snapshot.label+' · '+latest.payload.note),
        ctx.perm.resolve?div('sd-fields',input('Review note or revision reason',{maxLength:360,value:note,onChange:e=>write(e.target.value)}),
          btn(latest?'Sign revised cutoff':'Sign '+period+' cutoff',()=>sign(false),'sd-primary',!note.trim()),
          btn('Acknowledge handover',()=>sign(true),'',!note.trim())):txt('A shift supervisor can sign this record.'),
        txt('Saved on this device in the simulation. Export records before clearing browser data.')),
        card(heading('Signed records','Most recent first'),...log.filter(a=>a.term===t.id&&['close.sign','handover.sign'].includes(a.type)).slice(0,10).map(a=>
          div('sd-record',txt(a.who+' · '+new Date(a.ts).toISOString().slice(0,16)+' UTC'),a.payload.note,
            btn(a.type==='close.sign'?'Download '+a.payload.snapshot.period+' record':'Download handover',()=>download(a.id,a),'sd-link'))),
          !prev.length&&txt('No signed stock cutoffs yet.')))));
}
const dollars=x=>Number.isFinite(x)?'US$'+x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
function Contracts({ctx,t,post}){
  React.useEffect(()=>{void loadLiveFx();},[]);
  const [id,select]=useState(0),[by,group]=useState('route');
  const result=commercial(t),r=result.rows[id],detail=result.detail.filter(x=>x.contract===r.id),routes=freight(t,by);
  return div('sd-stack',stats(
    metric('Billable fuel',num(result.quantity,3)+' kL','External movements by contract'),
    metric('Gross throughput',dollars(result.throughputFees),result.quantity?dollars(result.grossUsdKl)+'/kL · Rp '+num(result.volumeFee):'No billable volume'),
    metric('Service fees',num(result.fees/1e6,2)+'m','IDR · includes minimums and storage'),
    metric('Contribution',num((result.fees-result.cost)/1e6,2)+'m','IDR · after Rp '+num(result.cost)+' handling')),
    div('sd-columns',card(heading('Custody agreements','Today · US$1 = Rp '+num(result.fx)),
      table('Custody agreements',['Owner','Basis','USD/kL','Stored kL','Billed kL¹','Fees (Rp)','Contribution'],result.rows.map(x=>[x.index,x.owner,x.basis,dollars(x.usdKl),num(x.stored),num(x.eligible,1),num(x.revenue),num(x.contribution)]),select,id),
      txt('¹ Default billing counts each external dispatch once. Blending and internal moves earn no throughput fee. Service fees add minimum shortfalls and storage on a 30-day basis.'),
      heading('Movement fees · '+r.id,detail.length+' ticket lines'),
      table('Billable events',['Ticket','Tank','Grade','Movement','kL','Fee (Rp)'],detail.slice(-60).reverse().map((x,i)=>[i,x.id,x.tank,x.code,x.type||x.direction,num(x.qty,2),x.billable?num(x.fee):'Excluded'])),
      btn('Export contract detail',()=>download(t.id+'-service',result))),
      card(heading(r.owner,r.id),row('Gross throughput',dollars(r.volumeFee/r.fx)+' · Rp '+num(r.volumeFee)),row('Minimum shortfall','Rp '+num(r.floorFee)),row('Storage','Rp '+num(r.storageFee)),row('Handling cost','Rp '+num(r.cost)),
        h(Tariff,{key:r.id+r.revision,r,t,ctx,post}))),
    card(div('sd-spread',heading('Departed loads','Separate freight scenario · IDR'),choose('Group by',[['route','Destination'],['truck','Truck'],['customer','Carrier'],['grade','Product']],by,group)),
      table('Freight',['Group','Loads','kL','Avg gate min','Revenue','Cost','Contribution'],routes.map(x=>[x.key,x.key,x.loads,num(x.kl),num(x.minutes/x.loads),num(x.revenue),num(x.cost),num(x.contribution)])),
      txt('Illustrative freight is Rp 45,000/kL. Trip cost includes Rp 220,000 per load, Rp 12,000/kL and Rp 1,800 per minute of bay wait.')));
}
function Tariff({r,t,ctx,post}){
  const [v,edit]=useState({...r,note:''});
  const change=(k,x)=>edit({...v,[k]:x});
  const rateField=v.currency==='USD'?['usdKl','Rate (USD/kL)']:['rate','Rate (Rp/L)'];
  const fields=[rateField,['minimum','Daily minimum (kL)'],['storage','Storage (Rp/kL/month)'],['handling','Handling cost (Rp/kL)']];
  function convert(currency){
    const prev=v[rateField[0]],usd=currency==='USD';
    const price=prev===''?'':Number((usd?prev*1000/r.fx:prev*r.fx/1000).toPrecision(12));
    edit({...v,currency,[usd?'usdKl':'rate']:price});
  }
  if(!ctx.perm.config)return div('sd-fields',...fields.map(([key,label])=>row(label,num(r[key],3))),txt('Configuration admins can revise these terms.'));
  return div('sd-fields',choose('Charge on',[['dispatch','Dispatch'],['receipt','Receipt'],['both','Both events']],v.basis,x=>change('basis',x)),
    choose('Rate unit',[['USD','USD per kL'],['IDR','Rp per litre']],v.currency,convert),
    ...fields.map(([k,label])=>input(label,{value:v[k],type:'number',min:0,step:'any',onChange:e=>change(k,e.target.value)})),
    input('Reason for revision',{value:v.note,onChange:e=>change('note',e.target.value),maxLength:200}),
    btn('Apply from today',()=>post('contract.set',{term:t.id,index:r.index,basis:v.basis,start:dayNo(NOW,t.tz),note:v.note,...Object.fromEntries(fields.map(([k])=>[k,Number(v[k])]))}),'sd-primary',!v.note.trim()||fields.some(([k])=>v[k]===''||!Number.isFinite(Number(v[k]))||Number(v[k])<0||Number(v[k])>1e8)));
}


function Outlook({D,t,go,ctx}){
  const codes=D.coverProducts(t),[selected,select]=useState(ctx.focus?.type==='outlook'?ctx.focus.id:''),code=codes.includes(selected)?selected:codes[0];
  if(!code)return no('No eligible grades.');
  const hist=demandStats(t,code),base=D.projection(t,code),stress=D.projection(t,code,{demandMult:hist.mean?hist.p90/hist.mean:1});
  const max=Math.max(1,...base.pts.map(r=>r.v),...stress.pts.map(r=>r.v)),sx=x=>62+x*710/72,sy=y=>205-y*175/max;
  const trace=(series,color,dash)=>h('path',{d:series.map((p,i)=>(i?'L':'M')+sx(p.h)+' '+sy(p.v)).join(' '),fill:'none',stroke:color,strokeWidth:2.8,strokeDasharray:dash});
  const horizon=x=>x.stockoutH==null?'Beyond 72 h':num(x.stockoutH,1)+' h';
  return div('sd-stack',stats(metric('Free now',num(base.start)+' kL',num(base.reserved)+' kL reserved'),metric('Daily demand',num(hist.mean)+' kL',hist.n+' complete days'),metric('P90 demand',num(hist.p90)+' kL','90th percentile day'),metric('First gap',horizon(stress),'P90 demand stress',stress.stockoutH!=null?'sd-red':'')),
    card(div('sd-spread',heading('Free stock over 72 hours','kL · site local time'),choose('Grade',codes.map(c=>[c,D.prod(c).label]),code,select)),
      h('svg',{viewBox:'0 0 800 246',role:'img','aria-label':'Free stock projection. First base shortage '+horizon(base)+'. First stressed shortage '+horizon(stress)},
        ...[0,.25,.5,.75,1].map(y=>h('g',{key:y},h('path',{d:'M62 '+sy(y*max)+'h710',stroke:'var(--line)'}),h('text',{x:54,y:sy(y*max)+4,textAnchor:'end',fill:'var(--ink2)',fontSize:12},num(y*max)))),
        ...[0,12,24,36,48,60,72].map(x=>h('text',{key:'h'+x,x:sx(x),y:230,textAnchor:'middle',fill:'var(--ink2)',fontSize:12},x?'+'+x+'h':'Now')),
        trace(base.pts,'var(--acc)'),trace(stress.pts,'var(--warnInk)','6 4')),
      div('sd-spread',txt('Solid · average demand · first gap '+horizon(base)),txt('Dashed · P90 demand · first gap '+horizon(stress),'sd-amber')),
      txt((hist.demo?'Simulated or signed site history, allocated by grade capacity when needed.':'Dated grade demand.')+' The stress case repeats a high-demand day. It is a scenario, not a confidence interval. Expected releases remain provisional.'),
      table('Projected movements',['Reference','Signed kL','Movement or release'],base.events.map((e,i)=>[i,e.label||e.id||e.name||e.type||code,num(e.kl),stamp(e.draw?e.from:e.relAt,t.tz)])),
      div('sd-spread',btn('Test a disruption →',()=>go('whatif',{terminalId:t.id,scope:'terminal'})),btn('Open blend science →',()=>go('quality',{terminalId:t.id,scope:'terminal',focus:{type:'science',id:code}})))));
}
export function Desk({d:D,ctx,go,toast,setCtx}){
  const initial=ctx.focus?.type==='books'&&(!ctx.focus.term||ctx.focus.term===ctx.terminalId)?{...ctx.focus,term:ctx.terminalId}:null;
  const dispatch=ctx.focus?.type==='dispatch',outlook=ctx.focus?.type==='outlook';
  const [tab,setTab]=useState(initial?'books':dispatch?'dispatch':outlook?'outlook':'queue'),[selected,selectStation]=useState(dispatch?ctx.focus.id:null),[,redraw]=useState(0);
  const [bookFocus,setBookFocus]=useState(initial),writes=[];
  React.useEffect(()=>{if(initial||dispatch||outlook)setCtx({focus:null});},[]);
  const t=D.term(ctx.terminalId)||D.term('SBY')||D.TERMINALS[0],scope=ctx.scope==='network'?null:t.id,network=stationNetwork(),log=archiveRows(),items=queue(D,scope,network,log,writes);
  React.useLayoutEffect(()=>saveObservations(writes,D),[writes,D]);
  const specific=!['queue','dispatch'].includes(tab);
  function post(type,payload){
    const need=({'contract.set':'config','order.accept':'act','case.update':'ack'})[type]||'resolve';
    if(!ctx.perm[need]||ctx.stale){toast('Check your role and refresh the simulation first.');return false;}
    const a=D.act(type,payload,ctx.user,{term:payload.term});
    if(!a){toast('The record could not be applied. Check the quantity and status.');return false;}
    toast(a.localOnly?'Applied for this session. Local archive unavailable.':a.label);
    redraw(r=>r+1);ctx.bump?.();return true;
  }
  function chooseSite(id){setBookFocus(null);setCtx(id?{terminalId:id,scope:'terminal'}:{scope:'network'});}
  function openBooks(r){
    setBookFocus({term:r.term,id:r.tank,period:r.period});
    setCtx({terminalId:r.term,scope:'terminal'});setTab('books');
  }
  const props={D,ctx,go,setCtx,t,network,scope,items,post,log,setTab,selected,selectStation,bookFocus,openBooks};
  const stations=network.priority.filter(r=>(!scope||r.term===scope)&&r.atRisk);
  return div('sd-root',div('sd-spread',div('',txt('OPERATIONS   /   SIMULATION','sd-kicker'),tag('h1','','Shift desk')),
      choose('Scope',[...(!specific?[['','Entire network']]:[]),...D.TERMINALS.map(t=>[t.id,t.name])],specific?t.id:scope||'',chooseSite)),
    div('sd-tabs',...tabs.map(([id,name])=>btn(name,()=>{setBookFocus(null);setTab(id);},id===tab?'sd-active':''))),
    tab==='dispatch'&&h(Service,{D,network,scope}),
    tab==='queue'&&stats(metric('Work queue',items.length,'Open decisions'),metric('Review now',items.filter(e=>e.due<=NOW).length,'At or past deadline','sd-amber'),
      metric('At-risk stations',stations.length,'First grade at risk'),metric('Cargo outstanding',num(items.reduce((n,e)=>n+(e.tr?.shortQty||0),0),1)+' kL','Undecided shortfalls')),
    tab==='queue'&&!items.length?h(Watch,props):specific&&t.superhub&&tab!=='books'?card(heading('Lubricant superhub','Batch, packaging and contract records'),btn('Open production board →',()=>go('terminal',{terminalId:t.id,scope:'terminal'}))):
      h(({queue:Queue,dispatch:Dispatch,books:Books,contracts:Contracts,outlook:Outlook})[tab],{...props,key:tab+(specific?t.id:'')}),
    div('sd-spread',txt('Model time · '+tm(NOW,t.tz,{date:true})+' · '+t.id),txt('Simulated records · '+ctx.roleLabel)));
}

export const css=`
.sd-root{padding:clamp(12px,2vw,32px);max-width:1740px;margin:auto;color:var(--ink);display:grid;gap:18px;font-size:13px;line-height:1.48;font-variant-numeric:tabular-nums}
.sd-root *{box-sizing:border-box;min-width:0}
.sd-root h1,.sd-root h2,.sd-root h3{margin:0;line-height:1.23;letter-spacing:-.022em}
.sd-root h1{font-size:28px;font-weight:560}.sd-root h2{font-size:17px;font-weight:600}.sd-root h3{font-size:21px;font-weight:540}
.sd-kicker{font-size:10px;font-weight:650;letter-spacing:.13em;color:var(--barAcc)}
.sd-spread,.sd-row,.sd-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sd-muted{color:var(--ink2);font-size:12px;overflow-wrap:anywhere}
.sd-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.sd-card,.sd-metric{border:1px solid var(--line);background:var(--surf);border-radius:13px;padding:clamp(12px,1.6vw,22px);display:flex;flex-direction:column;gap:15px}
.sd-metric{gap:3px;min-width:0;overflow-wrap:anywhere}.sd-metric strong{font-size:clamp(20px,2.2vw,34px);letter-spacing:-.04em;font-weight:500}
.sd-columns{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(295px,1fr);align-items:start;gap:16px}
.sd-stack,.sd-fields,.sd-record{display:grid;gap:14px;grid-template-columns:100%}
.sd-record{gap:4px;overflow-wrap:anywhere}.sd-record,.sd-fields{border-top:1px solid var(--line);padding-top:12px}
.sd-btn,.sd-event,.sd-root input,.sd-root select{font:inherit;font-weight:500;color:var(--ink);cursor:pointer;background:var(--surf);border:1px solid var(--line2,var(--line));border-radius:8px;padding:9px 12px;text-align:left;line-height:1.45;max-width:100%}
.sd-root input,.sd-root select{width:100%;cursor:auto;font-size:13px;background:var(--surf2);min-height:38px}
.sd-root select{cursor:pointer}.sd-root label{display:grid;gap:4px;color:var(--ink2);font-size:12px}
.sd-btn{text-align:center}.sd-btn:disabled{opacity:.48;cursor:default}
.sd-btn:enabled:hover,.sd-event:hover,.sd-sel,.sd-chosen{background:var(--accSoft);color:var(--barAcc)}
.sd-primary,.sd-active{background:var(--acc);color:var(--accInk);border-color:transparent}
.sd-tabs{display:flex;gap:5px;padding-bottom:7px;overflow:auto;border-bottom:1px solid var(--line)}
.sd-tabs .sd-btn{white-space:nowrap;flex-shrink:0;font-weight:600;border-color:transparent}
.sd-link{background:transparent;border:none;color:var(--barAcc);font-weight:600;text-align:left;padding:3px 0}
.sd-event{display:grid;align-items:center;gap:12px;grid-template-columns:minmax(80px,.6fr) minmax(110px,2.2fr) minmax(80px,.7fr);margin:-5px 0;padding:12px}
.sd-event b,.sd-event span{display:block;overflow-wrap:anywhere}.sd-event-site{font-weight:600}.sd-right{text-align:right}
.sd-amber{color:var(--warnInk)}.sd-red{color:var(--critInk)}.sd-callout,.sd-empty{background:var(--surf2);padding:13px;color:var(--ink2);border-radius:8px;overflow-wrap:anywhere}
.sd-table{overflow:auto;max-height:55vh;scrollbar-width:thin}
.sd-table table{width:100%;font-size:12px;border-collapse:separate;border-spacing:0;text-align:right;white-space:nowrap}
.sd-table td,.sd-table th{padding:10px 8px;border-bottom:1px solid var(--line);text-align:right}
.sd-table th{position:sticky;background:var(--surf2);top:0;font-weight:550;color:var(--ink2)}
.sd-table td:first-child,.sd-table th:first-child{text-align:left}
.sd-root summary{cursor:pointer;color:var(--barAcc);font-weight:600}.sd-root svg{width:100%;height:auto;display:block;max-height:365px}
@media(max-width:1000px){.sd-columns{grid-template-columns:minmax(0,1fr)}.sd-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.sd-columns>.sd-card:first-child{max-height:68vh;overflow:auto}}
@media(max-width:600px){.sd-event{grid-template-columns:58px 1fr 74px;padding:9px;gap:6px;font-size:12px}.sd-stats{gap:7px}.sd-stats .sd-metric strong{font-size:clamp(14px,4.2vw,20px)}.sd-muted{font-size:11px}.sd-root,.sd-card{gap:12px}.sd-root select,.sd-root input{font-size:16px}.sd-root label{width:100%}}
`;
