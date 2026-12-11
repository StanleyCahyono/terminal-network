// Local what-if decisions only. No actions, transfers, appointments or tank balances are mutated.
import { NOW, ANCHOR, tm, clockMin, dayNo, dayStart } from './sim/clock.js?v=42';
import { archive, archiveRows } from './sim/books.js?v=42';
import { stationGrades, demandBetween, CONNECT, DISCONNECT, UNLOAD } from './sim/dispatch.js?v=42';
import { term } from './sim/catalog.js?v=42';
import { stock, TRANSFERS } from './sim/state.js?v=42';
import { EXCEPTIONS } from './sim/records.js?v=42';

const kind='dispatch.proposal';
const sum=(rows,key)=>rows.reduce((n,r)=>n+key(r),0);
const stamp=(v,tz)=>Number.isFinite(v)?tm(v,tz,{date:true}):'Unknown';
const pad=n=>String(n).padStart(2,'0');
const localTime=(m,z)=>pad(Math.floor(clockMin(m,z)/60))+':'+pad(Math.floor(clockMin(m,z)%60));
const history=(x,rows)=>rows.filter(a=>a.type===kind && a.run===ANCHOR && a.term===x.term && a.payload?.order===x.next.order);

export function checkProposal(x,network,plan,rows=archiveRows()){
  const t=term(x.term), target=x.next, local=network.terms.find(v=>v.term===x.term);
  const {slot,kl,bay,credit}=plan, issues=[];
  const grade=stationGrades(t).find(g=>g.id===x.id && g.code===x.code);
  if(!grade || x.code!==target.code || target.st!==x.id || target.term!==x.term) issues.push('Station, order and grade must agree.');
  const rate=Math.max(20,Math.round(60*(t.truckRate??1)));
  const end=slot+CONNECT+kl/rate*60+DISCONNECT;
  const usable=end+5+(target.arr-target.dep)+UNLOAD;
  if(!Number.isFinite(slot)||slot<NOW+20||!Number.isFinite(usable)||usable>NOW+4320)
    issues.push('Allow 20 minutes to prepare and finish delivery within 72 hours.');
  if(!Number.isFinite(kl)||kl<=0||kl>target.kl) issues.push('Choose a positive load up to '+target.kl+' kL for this truck.');
  if(!Number.isInteger(bay)||bay<1||bay>t.truck||EXCEPTIONS.some(e=>e.term===x.term && e.asset==='Gantry bay '+bay && e.status!=='Resolved'))
    issues.push('Choose an available loading bay.');
  if(target.confirmed) issues.push('A confirmed order already covers this station and grade.');
  if(!local?.appointments) issues.push('Local schedule unavailable. Displacement is unknown.');
  const others=(local?.appointments||[]).filter(a=>a.order!==target.order && a.acceptAt>NOW && (a.confirmed||a.feasible));
  // An endorsed replacement supersedes only its simulated proposal for conflict screening.
  const seen=new Set();
  for(const r of rows){
    if(r.type!==kind||r.run!==ANCHOR||r.term!==x.term||r.payload?.decision==='Draft') continue;
    const p=r.payload;
    if(seen.has(p.order))continue;
    seen.add(p.order);
    if(p.decision!=='Endorsed'||p.acceptAt<=NOW)continue;
    if(p.order===target.order){issues.push('An endorsed plan already exists. Withdraw it before revising.');continue;}
    const index=others.findIndex(a=>a.order===p.order&&!a.confirmed);
    if(index>=0)others.splice(index,1);
    others.push(p);
  }
  if(others.some(o=>o.st===x.id&&o.code===x.code))issues.push('Another delivery is already scheduled for this station and grade.');
  const displaced=others.filter(o=>o.bay===bay && (o.bayAt??o.slot)<end && (o.bayOut??o.dep-5)>slot)
    .map(o=>({order:o.order,dest:o.dest,slot:o.slot}));
  if(displaced.length)issues.push('The bay is occupied. Choose a clear slot.');
  const free=grade&&Number.isFinite(usable)?grade.cap-Math.max(0,x.stock-demandBetween(grade,NOW,usable)):NaN;
  if(!Number.isFinite(free)||kl>free+1e-6)issues.push('Insufficient receiving space or missing capacity.');
  const supply=sum(t.tanks.filter(k=>k.code===x.code&&k.kind==='product'&&k.q==='Released'&&['Dispatching','Idle'].includes(k.status)),k=>{
    const held=sum(TRANSFERS.filter(a=>a.term===x.term&&a.active&&a.src===k.id),a=>Math.max(0,a.planned-(a.qty??a.recv??0)));
    return Math.max(0,stock(k).avail-held);
  })-sum(others.filter(a=>!a.confirmed&&a.code===x.code),a=>a.kl);
  if(!Number.isFinite(supply)||supply<kl)issues.push('Released stock cannot cover this slot after reservations.');
  if(x.creditHold||target.creditHold||credit==='Hold')issues.push('Customer credit hold.');
  else if(credit!=='Verified')issues.push('Credit is unknown. Record an external check before endorsement.');
  return {issues,free,supply,displaced,usable,end};
}

export function DispatchPlan(props){
  return React.createElement(PlanForm,{...props,key:props.x.term+'/'+props.x.next.order});
}
function PlanForm({x,ctx,network}){
  const {createElement:h,useState}=React;
  const rows=archiveRows(),log=history(x,rows),first=log[0]?.payload,n=x.next,t=term(x.term),tz=t.tz;
  const [qty,q]=useState(String(first?.kl??n.kl)),[bay,b]=useState(first?.bay||n.bay||1);
  const initial=first?.slot??Math.max(Math.ceil(NOW+20),Math.ceil(n.slot));
  const [day,d]=useState(Math.max(0,Math.min(3,dayNo(initial,tz)-dayNo(NOW,tz))));
  const [time,setTime]=useState(localTime(initial,tz)),[reason,write]=useState(first?.note||'');
  const [credit,check]=useState('Unknown'),[status,message]=useState('');
  const nums=time.split(':').map(Number),slot=dayStart(day,tz)+nums[0]*60+nums[1];
  const p={slot,kl:Number(qty),bay:Number(bay),credit};
  const v=checkProposal(x,network,p,rows);
  const enabled=['supervisor','dispatcher','operator'].includes(ctx.role)&&ctx.perm?.act&&!ctx.stale;
  const endorsed=log.find(a=>a.payload.decision!=='Draft')?.payload.decision==='Endorsed';
  const valid=enabled&&!!reason.trim();
  function save(decision){
    if(!valid)return;
    const current=checkProposal(x,network,p);
    if(decision==='Endorsed'&&current.issues.length){message(current.issues[0]);return;}
    const payload={...p,order:n.order,st:x.id,dest:x.name,code:x.code,decision,note:reason.trim().slice(0,360),
      acceptAt:current.usable,bayOut:current.end,displaced:current.displaced,issues:current.issues,free:current.free,supply:current.supply};
    const ts=Date.now(),id='proposal-'+ts+'-'+Math.random().toString(36).slice(2);
    const ok=archive({id,ts,type:kind,run:ANCHOR,term:x.term,at:NOW,who:ctx.user,role:ctx.role,payload});
    message(ok?decision+' saved in this browser.':'Archive unavailable. Nothing saved.');
    if(ok)ctx.bump?.();
  }
  const el=(name,cls,...children)=>h(name,{className:cls},...children);
  const field=(label,type,value,set,opts)=>h('label',null,label,h('input',{type,value,onChange:e=>set(e.target.value),...opts}));
  const choose=(label,value,set,opts)=>h('label',null,label,h('select',{value,onChange:e=>set(e.target.value)},
    ...opts.map(([v,label])=>h('option',{key:v,value:v},label))));
  const button=(label,decision,disabled)=>h('button',{className:'sd-btn',type:'button',disabled:!valid||disabled,onClick:()=>save(decision)},label);
  const kl=n=>Number.isFinite(n)?n.toFixed(1)+' kL':'Unknown';
  return el('div','sd-fields',
    el('h3','',x.code+' slot proposal'),
    el('span','sd-muted','Local review only. No truck, stock or appointment changes.'),
    el('div','sd-spread',field('Load · kL','number',qty,q,{min:0,max:n.kl,step:'any'}),
      choose('Bay',bay,b,Array.from({length:t.truck},(_,i)=>[i+1,'Bay '+(i+1)]))),
    el('div','sd-spread',choose('Local day',day,a=>d(+a),['Today','Tomorrow','+2 days','+3 days'].map((a,i)=>[i,a])),
      field('Start · '+tz,'time',time,setTime)),
    el('span','sd-muted','Usable '+stamp(v.usable,tz)+' · space at receipt '+kl(v.free)+' · unreserved supply '+kl(v.supply)),
    el('span',v.usable>x.runoutAt?'sd-amber':'sd-muted',Number.isFinite(v.usable)?Math.round(Math.abs(v.usable-x.runoutAt))+' min '+(v.usable>x.runoutAt?'after':'before')+' projected runout':'Arrival unknown'),
    el('span','sd-muted',v.displaced.length?'Would displace '+v.displaced.map(a=>a.dest+' · '+a.order+' · '+stamp(a.slot,tz)).join(', '):'No known bay conflict. Unlisted customers and slots are unknown.'),
    choose('Manual credit review',credit,check,['Unknown','Verified','Hold'].map(k=>[k,k])),
    ...v.issues.map(s=>el('span','sd-amber',s)),
    field('Rationale or verification reference','text',reason,write,{maxLength:360,required:true}),
    enabled?el('div','sd-spread',button('Save draft','Draft',!time||!qty),button('Endorse','Endorsed',!!v.issues.length),button(endorsed?'Withdraw':'Decline',endorsed?'Withdrawn':'Declined',false)):
      el('span','sd-muted','A current supervisor or dispatch operator session is required.'),
    h('span',{role:'status'},status),
    ...log.slice(0,4).map(a=>h('div',{key:a.id,className:'sd-record'},a.payload.decision+' · '+a.who+' · '+stamp(a.payload.slot,tz)+' · '+kl(a.payload.kl)+' · Bay '+a.payload.bay,el('span','sd-muted',a.payload.note))));
}
