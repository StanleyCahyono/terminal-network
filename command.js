// Executive view shared by the console and phone. No writes to the operating model.
import { commandData } from './command-data.js?v=2';

import { importDemand,clearDemand,demandInfo } from './demand-input.js?v=1';
import { FX } from './sim/fx.js?v=1';
import { THROUGHPUT } from './sim/commercial.js?v=47';
import { dayNo } from './sim/clock.js?v=42';

const {createElement:h,useState,useMemo,useRef,useEffect}=React;
const finite=Number.isFinite;
const num=(x,d=0)=>finite(x)?x.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const pct=(x,d=0)=>finite(x)?num(x*100,d)+'%':'—';
const chance=p=>!finite(p)?'—':p>0&&p<.01?'<1%':p>.99&&p<1?'>99%':pct(p);
const compact=x=>{
  if(!finite(x))return '—';
  const [n,unit]=[[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'k']].find(([v])=>Math.abs(x)>=v)||[1,''];
  return num(x/n,Math.abs(x/n)<10?2:1)+unit;
};
const rp=x=>finite(x)?'Rp '+compact(x):'—',usd=x=>finite(x)?'$'+num(x):'—';
const kl=x=>finite(x)?num(x,1)+' kL':'—';
const min=x=>finite(x)?num(x)+' min':'—';
const div=(className,...xs)=>h('div',{className},...xs);
const sub=(...xs)=>h('small',null,...xs);
const b=x=>h('strong',null,x);
const head=(name,meta,extra)=>div('cc-head',div('',h('h2',null,name),meta&&sub(meta)),extra);
const box=(...xs)=>h('section',{className:'cc-box'},...xs);
const btn=(label,onClick,className='',props={})=>h('button',{type:'button',className,onClick,...props},label);
const choose=(label,options,value,handle)=>h('select',{'aria-label':label,value,onChange:e=>handle(e.target.value)},
  ...options.map(([v,s])=>h('option',{value:v,key:v},s)));
const metric=(title,value,foot,extra={})=>div('cc-metric',sub(title),h('strong',extra,value),sub(foot));
const row=(label,value)=>div('cc-row',sub(label),b(value));
const tab=(name,on,fn)=>btn(name,fn,'cc-tab',{'aria-pressed':on});
const no=s=>div('cc-empty',s);
const risk=p=>h('span',{className:'cc-risk '+(p>=.4?'urgent':p>=.1?'watch':'')},chance(p));
const scenario={coverDays:7,delayMin:120,delayHours:0,demandMult:1};
function grid(name,cols,rows,empty){
  if(!rows.length)return no(empty||'No matching records.');
  return div('cc-scroll',h('table',{'aria-label':name},
    h('thead',null,h('tr',null,...cols.map(x=>h('th',{key:x,scope:'col'},x)))),
    h('tbody',null,...rows.map(([id,...r])=>h('tr',{key:id},...r.map((x,i)=>h('td',{key:i},x)))))));
}

// The ribbon and the median share a signed scale. Negative balances represent
// unserved demand. Hovering, tapping or using the range keys compares horizons.
function Band({g}){
  const [hour,pick]=useState(72);
  const pts=g.path||[],id=React.useId?.()||'ccband';
  if(pts.length<2||!pts.every(p=>[p.p10Kl,p.p50Kl,p.p90Kl,p.hour].every(finite)))return no('No distribution available for this product.');
  const W=620,H=211,X=63,Y=15,R=17,B=28;
  const top=Math.max(1,...pts.map(p=>p.p90Kl)),bottom=Math.min(0,...pts.map(p=>p.p10Kl));
  const gap=(top-bottom)/4;
  const x=t=>X+t/72*(W-R-X),y=q=>Y+(top-q)/(top-bottom)*(H-B-Y);
  const line=(a,key)=>a.map(p=>x(p.hour)+','+y(p[key])).join(' L');
  const p=pts.reduce((a,z)=>Math.abs(z.hour-hour)<Math.abs(a.hour-hour)?z:a);
  const label=p.hour?'+'+p.hour+' h':'Now';
  const point=e=>{
    const rect=e.currentTarget.getBoundingClientRect();
    pick(Math.max(0,Math.min(72,((e.clientX-rect.left)*W/rect.width-X)*72/(W-X-R))));
  };
  const levels=[top,top-gap,top-2*gap,top-3*gap,bottom].filter(q=>Math.abs(q)>gap*.55).concat(0);
  const paint=(tag,props,...xs)=>h(tag,props,...xs);
  return div('cc-plot',
    h('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Net stock in kL over 72 hours. Median and 10th to 90th percentiles.',onPointerMove:e=>{if(e.pointerType==='mouse')point(e)},onClick:point},
      paint('defs',null,paint('linearGradient',{id,x1:'0%',x2:'0%',y1:'0%',y2:'100%'},
        paint('stop',{offset:0,stopColor:'currentColor',stopOpacity:.34}),paint('stop',{offset:1,stopColor:'currentColor',stopOpacity:.1}))),
      bottom<0&&paint('rect',{x:X,width:W-X-R,y:y(0),height:y(bottom)-y(0),fill:'var(--cc-warm)',opacity:.09}),
      ...levels.map(q=>h('g',{key:q},h('path',{d:'M'+X+' '+y(q)+' H'+(W-R),stroke:q?'var(--cc-line)':'var(--cc-warm)',strokeDasharray:q?'':'4 4'}),
        h('text',{x:X-9,y:y(q)+4,textAnchor:'end'},compact(q)))),
      ...[0,12,24,36,48,60,72].map(t=>h('text',{key:'t'+t,x:x(t),y:H-6,textAnchor:'middle'},t?'+'+t+'h':'Now')),
      h('path',{d:'M'+line(pts,'p10Kl')+' L'+line([...pts].reverse(),'p90Kl')+' Z',fill:'url(#'+id+')'}),
      h('path',{d:'M'+line(pts,'p50Kl'),stroke:'currentColor',fill:'none',strokeWidth:3,strokeLinejoin:'round'}),
      h('line',{x1:x(p.hour),x2:x(p.hour),y1:Y,y2:H-B,stroke:'currentColor',opacity:.72}),
      h('circle',{cx:x(p.hour),cy:y(p.p50Kl),r:5,fill:'currentColor',stroke:'var(--cc-panel)',strokeWidth:2})),
    h('input',{type:'range','aria-label':'Forecast hour',min:0,max:72,step:6,value:p.hour,onChange:e=>pick(+e.target.value)}),
    div('cc-reading',b(label),div('',sub('Median'),b(kl(p.p50Kl))),div('',sub('P10 to P90 · kL'),b(num(p.p10Kl)+' to '+num(p.p90Kl))),div('',sub('Shortage by then'),risk(p.probability))));
}

function Outlook({D,grade:g,grades,setKey,open,options}){
  if(!g)return box(head('Stock outlook'),no('No eligible grades at this site.'));
  const d=g.diagnostics||{};
  const select=choose('Terminal and product',grades.map(x=>[x.key,x.term+' · '+D.prod(x.code).label]),g.key,setKey);
  return box(head('Stock outlook','Net balance · kL',select),
    div('cc-summary',div('',sub('Free now'),b(kl(g.freeKl))),div('',sub('Demand / day'),b(kl(g.demandDay))),
      div('',sub('72 h stockout'),risk(g.probability)),div('',sub('Mean peak gap'),b(kl(g.expectedShortKl)))),
    h(Band,{g}),
    div('cc-head',sub('Line shows the median. Shading spans the middle 80% of paths. Negative values show unmet demand.'),
      btn('3D risk map ↗',()=>open('terminal',g.term,{type:'risk',id:g.code,riskOptions:{demandMult:options.demandMult,delayHours:options.delayHours}}),'cc-link')),
    h('details',null,h('summary',null,(d.model||'Demand')+' forecast · '+num(g.trials)+' paths'),
      row('Dated observations',num(d.n)),row('Held-out days',num(d.holdoutN)),row('Ridge mean absolute error / day',kl(d.ridgeMae)),
      row('Baseline mean absolute error / day',kl(d.baselineMae)),row('Reserved now',kl(g.reservedKl)),sub(d.source)));
}

function Decisions({data,open}){
  return box(head('Priority decisions','Ranked by value to review · IDR'),
    ...data.decisions.slice(0,5).map((r,i)=>btn([
      h('span',{key:'rank',className:'cc-rank'},String(i+1).padStart(2,'0')),
      h('span',{key:'name'},b(r.title),sub(r.term+' · '+r.detail)),
      h('span',{key:'amount'},b(rp(r.amountIdr)),sub(r.basis||r.kind))],
      ()=>open(r.screen,r.term,r.focus),'cc-decision',{key:i,title:'Open '+r.term+' · '+r.title})),
    !data.decisions.length&&no('No decisions to review in this scope.'),
    sub('Review values can overlap. Compare each exposure separately.'));
}

function Logistics({D,sites,open,options,change}){
  const [id,pick]=useState(''),[plan,setPlan]=useState('');
  const s=sites.find(t=>t.id===id)||sites.find(t=>t.flow?.plans?.length)||sites[0];
  if(!s)return no('No terminal selected.');
  const f=s.flow,g=f.gantry,plans=f.plans||[],selected=plans.find(p=>p.name===plan)||plans[0];
  const stamp=(a,t=s)=>finite(a)?D.tm(a,D.term(t.id).tz,{date:true}):'—';
  const next=sites.flatMap(t=>t.flow.berths.map(v=>({...v,term:t.id}))).sort((a,b)=>b.expectedUsd-a.expectedUsd);
  const sorted=sites.filter(t=>t.flow.gantry.count||t.flow.gantry.queue).sort((a,b)=>b.flow.gantry.waitMin-a.flow.gantry.waitMin);
  return div('cc-stack',
    div('cc-columns',box(head('Gantry outlook','Select a site to compare schedules'),
      grid('Forecast gate queues',['Site','Waiting','Booked','Mean wait','P90 wait'],sorted.map(t=>{
        const q=t.flow.gantry;
        return [t.id,btn(t.short||t.id,()=>{pick(t.id);setPlan('')},'cc-link',{'aria-pressed':s.id===t.id}),num(q.queue),num(q.count),min(q.waitMin),min(q.p90Min)];
      }),'No upcoming loading appointments.')),
      box(head('Arrival adjustments',s.name,
          choose('Planning site',sites.map(t=>[t.id,t.short||t.name]),s.id,v=>{pick(v);setPlan('')})),
        grid('Appointment recommendations',['Vehicle','Bay','Booked gate','Proposed','Wait saved'],
          g.recommendations.map((r,i)=>[i,r.plate||r.id,r.bay,stamp(r.from),stamp(r.to),min(r.savedMin)]),'No gate changes improve this schedule.'),
        sub('Wait reductions assume the full '+(g.best||'selected')+' schedule. Confirm any gate changes with dispatch.'))),
    box(head('Transfer schedules',s.id+' · '+f.scope+(g.best?' · Preferred at current service level — '+g.best:''),btn('View transfers ↗',()=>open('transfers',s.id),'cc-link')),
      plans.length?div('cc-plans',...plans.map(p=>btn([
        h('strong',{key:0},p.name),h('span',{key:1},usd(p.costUsd)+' · '+pct(p.reliability,1)+' on-time starts'),
        h('small',{key:2},'Last finish '+stamp(p.finishAt))],()=>setPlan(p.name),'cc-plan',{key:p.name,'aria-pressed':selected===p}))):no('There are no eligible loading transfers in this window.'),
      selected&&grid('Transfer sequence',['Order','Resource','Planned gate','Bay start','Metering starts','Metering ends','Bay clear'],
        selected.steps.map((p,i)=>[i,p.transfer?btn(p.id,()=>open('transfers',s.id,{type:'transfer',id:p.transfer}),'cc-link'):p.id,p.resource,stamp(p.gateAt),stamp(p.start),stamp(p.loadAt),stamp(p.loadedAt),stamp(p.end)])),
      h('details',null,h('summary',null,'Schedule constraints and costs'),...(Array.isArray(f.notes)?f.notes:[f.notes]).map((note,i)=>h('p',{key:i},note)))),
    box(head('Berth delay exposure','Future demurrage · USD per open call',
       choose('Vessel delay in minutes',[0,60,120,240,480,720,1440].map(m=>[m,m?'Delay +'+m/60+' h':'No extra delay']),options.delayMin,v=>change({delayMin:+v}))),
      grid('Expected demurrage',['Site','Vessel','Berth','Baseline','Expected','P90','Chance of cost'],
        next.map((r,i)=>[i,btn(r.term,()=>open('schedule',r.term),'cc-link'),r.vessel||r.id,r.berth,usd(r.baseUsd),usd(r.expectedUsd),usd(r.p90Usd),risk(r.probability)]),
        'No open calls with a demurrage estimate.')));
}

const dollars=x=>finite(x)?'US$'+x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
function Gross({tot}){
  const rate=tot.grossUsdKl;
  return div('cc-gross',
    div('',sub('Gross throughput fees · today'),b(dollars(tot.throughputFees))),
    div('',sub('Billable fuel volume'),b(num(tot.billableKl,3)+' kL')),
    div('',sub('Weighted rate'),b(finite(rate)?dollars(rate)+'/kL':'—')),
    div('',sub('Planning range · '+dollars(THROUGHPUT.low)+'–'+THROUGHPUT.high.toFixed(2)+'/kL'),
      b(usd(tot.billableKl*THROUGHPUT.low)+' – '+usd(tot.billableKl*THROUGHPUT.high))));
}

function Exposure({data,open,D,grades,onGrade}){
  return div('cc-stack',
    box(head('Inventory exposure','Select a grade for the 72-hour distribution'),
      grid('Terminal grades',['Site','Product','Stockout','Free stock','Mean peak gap','Gap value','Above target','Stock value'],
        grades.map(r=>[r.key,r.term,btn(D.prod(r.code).short,()=>onGrade(r.key),'cc-link'),risk(r.probability),kl(r.freeKl),kl(r.expectedShortKl),rp(r.riskIdr),rp(r.excessIdr),rp(r.inventoryIdr)]))),
    box(head('At-risk deliveries','Next delivery by station and grade · local time'),
      grid('At-risk deliveries',['Site','Station','Grade','Load','Runout','Time to spare','Status'],
        data.deliveries.map((r,i)=>[i,r.term,r.priority?btn(r.name,()=>open('desk',r.term,{type:'dispatch',id:r.id}),'cc-link'):r.name,r.code,kl(r.kl),finite(r.runoutAt)?D.tm(r.runoutAt,D.term(r.term).tz,{date:true}):'—',min(r.slackMin),!finite(r.acceptAt)?'Held':r.confirmed?'Confirmed':'Provisional']),
        'No deliveries currently flagged.')),
    box(head('Inventory anomalies','Gauge less book · open a tank to see its evidence'),
      grid('Unusual tank balances',['Site','Tank','Grade','Variance','Score','History','Value','Basis'],
        data.anomalies.map((r,i)=>[i,r.term,btn(r.tank,()=>open('desk',r.term,{type:'books',id:r.tank,period:'day'}),'cc-link'),r.code,kl(r.varianceKl),num(r.score,2),num(r.n),rp(r.amountIdr),r.source]),
        'No inventory exceptions currently meet the review criteria.')),
    box(head('Fuel revenue','Day to date · gross throughput excludes minimums, storage and freight'),
      grid('Fuel revenue',['Terminal','Billable kL','Gross USD','USD/kL','Throughput','Minimum','Storage','Freight','Total IDR'],
        data.sites.map(r=>[r.id,r.short,num(r.billableKl,3),dollars(r.throughputFees),dollars(r.grossUsdKl),rp(r.throughputIdr),rp(r.minimumIdr),rp(r.storageIdr),rp(r.freightRevenueIdr),rp(r.revenueIdr)]))),
    box(head('Operating estimate','Day to date · includes full daily fixed costs · IDR'),
      grid('Operating results',['Terminal','Revenue','Direct cost','Contribution','Operating result','Operating margin'],
        data.sites.map(r=>[r.id,r.short,rp(r.revenueIdr),rp(r.costIdr),rp(r.contributionIdr),rp(r.operatingIdr),finite(r.operatingPct)?num(r.operatingPct,1)+'%':'—']))));
}

function DemandInput({D,changed}){
  const [error,fail]=useState(''),[busy,start]=useState(false),file=useRef(null);
  const info=demandInfo(D),alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[]);
  async function read(e){
    const input=e.target.files?.[0];e.target.value='';
    if(!input)return;
    start(true);fail('');
    try{
      if(input.size>5*1024*1024)throw Error('Choose a UTF-8 CSV up to 5 MiB.');
      const text=await input.text();
      if(!alive.current)return;
      importDemand(D,text);changed();
    }catch(err){if(alive.current)fail(err.message||'The file could not be read.');}
    finally{if(alive.current)start(false);}
  }
  function template(){
    // Only dates and valid codes. No quantities are invented.
    const dates=['date,terminal,grade,kl'];
    for(const t of D.TERMINALS.filter(t=>!t.superhub)){
      const today=dayNo(D.NOW,t.tz);
      for(const code of D.coverProducts(t))for(let d=today-84;d<today;d++){
        dates.push([new Date(d*86400000).toISOString().slice(0,10),t.id,code,''].join(','));
      }
    }
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([dates.join('\r\n')],{type:'text/csv'}));
    a.href=url;a.download='daily-demand.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  return box(head('Daily demand','Use measured kL by local date, terminal and grade.',btn('CSV template ↓',template,'cc-link')),
    sub('Fill the kl column and remove unused rows. Each site and grade needs at least 28 distinct completed dates in the last 84 days. Enter 0 for known zero demand.'),
    div('cc-head',btn(busy?'Reading…':info?'Replace CSV':'Import demand CSV',()=>file.current?.click(),'cc-upload',{disabled:busy}),
      h('input',{hidden:true,type:'file',accept:'.csv,text/csv',ref:file,'aria-label':'Demand CSV',onChange:read}),
      info&&btn('Clear imported demand',()=>{clearDemand(D);fail('');changed()},'cc-link',{disabled:busy})),
    error&&h('div',{role:'alert',className:'cc-risk urgent'},error),
    info&&h('div',{role:'status'},num(info.rows)+' rows · '+info.series+' series · '+info.first+' to '+info.last+(info.ignored?' · '+info.ignored+' older rows skipped':'')),
    sub('Records stay in this tab until cleared or reloaded. They replace demand history for the matched forecasts and 3D risk maps only. The operating ledger stays unchanged.'));
}
function Validation({grades}){
  const tested=grades.filter(g=>finite(g.diagnostics?.mae)&&finite(g.diagnostics?.baselineMae));
  const sum=k=>tested.reduce((n,r)=>n+r.diagnostics[k],0);
  const base=sum('baselineMae'),selected=sum('mae');
  return div('cc-summary',
    div('',sub('Series tested'),b(tested.length+' / '+grades.length)),
    div('',sub('Selected error'),b(kl(selected/tested.length))),
    div('',sub('Baseline error'),b(kl(base/tested.length))),
    div('',sub('Error change'),b(base?pct(selected/base-1,1):'—')));
}

function Methods({data,grades,D,changed}){
  return div('cc-stack',h(DemandInput,{D,changed}),box(head('Forecast evidence','Demand errors in kL per day · lower is better'),
    h(Validation,{grades}),
    sub('The model compares weekday ridge regression with a trailing average on earlier days. The final test uses later dates held out of model selection. A dash means the history could not support that estimate.'),
    grid('Holdout results',['Site','Grade','Forecast','Observations','Test days','Ridge error','Baseline error','Source'],grades.map(r=>{
      const d=r.diagnostics||{};
      return [r.key,r.term,r.code,d.model,num(d.n),num(d.holdoutN),num(d.ridgeMae,1),num(d.baselineMae,1),d.source];
    }))),
    box(head('Data and assumptions'),
      h('p',null,'The browser prioritises imported daily totals, then existing grade histories. Otherwise it uses full signed days where available and allocated site profiles for gaps. These checks measure demand error on those records. Stockout probabilities have not been calibrated against field outcomes.'),
      h('p',null,'Stockout means at least one shortfall over the next 72 hours. The mean peak gap averages the largest deficit in each path, including zero for paths without a deficit.'),
      h('p',null,'The 3D risk link carries the selected demand and inbound delay into the map. Scenario changes on this page leave terminal bookings, movements and dispatch instructions unchanged.'),
      ...Array.from(new Set(data.assumptions)).map((s,i)=>h('p',{key:i},s))));
}

export function Command({d:D,ctx,go,phone=false}){
  const [local,setLocal]=useState(''),[section,page]=useState('Overview'),[options,set]=useState(scenario),[key,setKey]=useState('');
  const scope=phone?local:ctx.scope==='terminal'&&!D.term(ctx.terminalId)?.superhub?ctx.terminalId:'';
  const change=x=>{if(!key&&g)setKey(g.key);set(prev=>({...prev,...x}))};
  const ref=useRef();
  const [revision,retrain]=useState(0),imported=demandInfo(D);
  const data=useMemo(()=>commandData(D,{...options,termId:scope||undefined}),[D,scope,options,Math.floor(D.NOW),ctx.rev,revision,FX.at]);
  const grades=data.sites.flatMap(t=>t.grades.map(r=>({...r,term:t.id,key:t.id+'/'+r.code})))
    .sort((a,b)=>b.probability-a.probability||b.riskIdr-a.riskIdr||a.key.localeCompare(b.key));
  const g=grades.find(x=>x.key===key)||grades[0],tot=data.totals;
  const open=(screen,id,focus)=>go(screen,{terminalId:id,scope:'terminal',focus:focus||null});
  const switchTo=x=>{
    page(x);
    const scroll=ref.current?.parentElement;
    if(!phone&&scroll)scroll.scrollTop=0;
    if(phone&&x==='Overview')ref.current?.querySelector('.cc-tabs')?.scrollIntoView({block:'center'});
  };
  const pick=k=>{setKey(k);switchTo('Overview')};
  const onScope=id=>{
    if(phone)setLocal(id);else go('command',{scope:id?'terminal':'network',terminalId:id||ctx.terminalId,focus:null});
    setKey('');
  };
  const value=tot.networkInventoryIdr??tot.inventoryIdr;
  return h('div',{ref,className:'cc'+(phone?' cc-phone':'')},
    h('style',null,css),
    div('cc-head cc-title',div('',!phone&&h('h1',null,'Command centre'),
      sub(scope?D.term(scope).name:data.sites.length+' fuel sites'+(data.hub?' · Bulk hub in stock value':''),' · ',D.tm(D.NOW,scope?D.term(scope).tz:'WIB'))),
      choose('Command scope',[['','Entire network'],...D.TERMINALS.filter(t=>!t.superhub).map(t=>[t.id,t.name])],scope,onScope)),
    div('cc-metrics',
      metric('Inventory value',rp(value),scope?kl(tot.inventoryKl):'All custody shares',{title:'IDR '+num(value)}),
      metric('Above cover target',rp(tot.excessIdr),kl(tot.excessKl)+' · '+options.coverDays+' days'),
      metric('Operating estimate',rp(tot.operatingIdr),finite(tot.operatingPct)?num(tot.operatingPct,1)+'% margin · today':'Today · fuel sites'),
      metric('At-risk deliveries',num(tot.deliveryCount),num(tot.customerCount)+' stations'),
      metric('Mean gap value',rp(tot.riskIdr),'72 h · peak shortfall'),
      metric('Future demurrage',rp(tot.demurrageIdr),usd(tot.demurrageUsd)+' expected')),
    h(Gross,{tot}),
    div('cc-settings',
      ...[['Demand','demandMult',[.8,.9,1,1.1,1.15,1.25,1.5],v=>v===1?'Base':(v>1?'+':'')+Math.round((v-1)*100)+'%'],
        ['Inbound delay','delayHours',[0,2,4,6,12,24],v=>v?'+'+v+' h':'Base'],
        ['Stock cover','coverDays',[2,3,5,7,10,14,21],v=>v+' days'],
        ['Vessel disruption','delayMin',[0,60,120,240,480,720,1440],v=>v?'+'+v/60+' h':'None']].map(([title,k,values,fmt])=>
          h('label',{key:k},title,choose(title,values.map(v=>[v,fmt(v)]),options[k],v=>change({[k]:+v})))),
      imported&&btn(num(imported.rows)+' imported rows',()=>switchTo('Methods'),'cc-link'),
      btn('Reset',()=>{setKey('');set(scenario)},'cc-link',{disabled:Object.keys(scenario).every(k=>options[k]===scenario[k])})),
    div('cc-tabs',...['Overview','Exposure','Logistics','Methods'].map(x=>tab(x,section===x,()=>switchTo(x)))),
    section==='Overview'&&div('cc-stack',
      div('cc-columns',h(Outlook,{D,grade:g,grades,setKey,open,options}),h(Decisions,{data,open})),
      box(head('Network risk','Stockout probability by terminal and grade · next 72 hours',btn('All exposures →',()=>switchTo('Exposure'),'cc-link')),
        h(Matrix,{sites:data.sites,grades,D,pick}))),
    section==='Exposure'&&h(Exposure,{data,open,D,grades,onGrade:pick}),
    section==='Logistics'&&h(Logistics,{D,sites:data.sites,open,options,change}),
    section==='Methods'&&h(Methods,{data,grades,D,changed:()=>retrain(v=>v+1)}));
}
function Matrix({sites,grades,D,pick}){
  const codes=[...new Set(grades.map(g=>g.code))].sort();
  return grid('Stockout risk matrix',['Site',...codes.map(c=>D.prod(c).short)],sites.map(t=>[t.id,t.short,...codes.map(c=>{
    const r=grades.find(g=>g.term===t.id&&g.code===c);
    return r?btn(risk(r.probability),()=>pick(r.key),'cc-cell',{'aria-label':t.id+' '+c+' '+chance(r.probability)}):'—';
  })]));
}

const css=`
.cc{--cc-panel:var(--surf);--cc-line:var(--line);--cc-sub:var(--ink3);--cc-plot:#265ac1;--cc-green:#08734c;--cc-warm:#a35404;--cc-red:#b82d32;color:var(--ink);font:14px/1.4 var(--fsans);font-variant-numeric:tabular-nums;margin:auto;max-width:1820px;padding:22px clamp(16px,2.5vw,42px) 50px;container-type:inline-size}
[data-theme=dark] .cc{--cc-plot:#81acff;--cc-green:#6ad8bc;--cc-warm:#ffbd72;--cc-red:#ff938a}
.cc *{box-sizing:border-box}
.cc h1,.cc h2,.cc p{margin:0;line-height:1.22}
.cc h1{font-size:27px;letter-spacing:-.04em;font-weight:610}
.cc h2{font-size:18px;font-weight:590;letter-spacing:-.024em}
.cc strong{font-weight:590;letter-spacing:-.01em}
.cc small{font-size:12.5px;display:block;color:var(--cc-sub);line-height:1.43}
.cc p{line-height:1.6;max-width:91ch}
.cc select,.cc button{background:none;border:none;font:inherit;color:inherit;cursor:pointer;padding:0;text-align:left}
.cc button:disabled{opacity:.46;cursor:default}
.cc button:focus-visible,.cc select:focus-visible,.cc summary:focus-visible{outline:2px solid var(--cc-plot);outline-offset:1px}
.cc select{background:var(--cc-panel);padding:7px 10px;border-radius:9px;border:1px solid var(--cc-line);font-size:13px;font-weight:520;max-width:100%;min-width:0}
.cc-head,.cc-row,.cc-reading,.cc-summary{display:flex;gap:12px;justify-content:space-between;align-items:center}
.cc-head{flex-wrap:wrap}
.cc-head>small{flex:1 1 220px}
.cc-title{margin-bottom:18px}
.cc-title select{max-width:min(100%,300px)}
.cc-metrics{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:0;background:var(--cc-panel);border:1px solid var(--cc-line);border-radius:16px;overflow:hidden}
.cc-gross{display:grid;grid-template-columns:1.15fr 1fr .95fr 1.4fr;gap:10px 18px;border:1px solid var(--cc-line);border-radius:14px;background:var(--cc-panel);margin-top:10px;padding:12px clamp(12px,1.5cqw,24px);font-variant-numeric:tabular-nums}
.cc-gross strong{display:block;font-size:clamp(16px,1.43cqw,22px);letter-spacing:-.025em;font-weight:580;margin-top:3px}
.cc-gross>div:first-child strong{color:var(--cc-plot)}
@container(max-width:810px){.cc-gross{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cc-gross strong{font-size:clamp(14px,3.75cqw,18px);overflow-wrap:anywhere}}
.cc-metric{padding:17px clamp(12px,1.5cqw,24px);min-width:0}
.cc-metric+.cc-metric{border-left:1px solid var(--cc-line)}
.cc-metric strong{display:block;font-size:clamp(20px,1.94cqw,32px);font-weight:550;letter-spacing:-.045em;margin:4px 0;white-space:nowrap}
.cc-settings,.cc-tabs{display:flex;align-items:center;flex-wrap:wrap;gap:9px 20px;padding:14px 0}
.cc-settings label{display:flex;gap:7px;align-items:center;color:var(--cc-sub);font-size:13px}
.cc-settings select{color:var(--ink);padding:5px 8px}
.cc .cc-link{color:var(--cc-plot);font-weight:550;font-size:13px}
.cc .cc-link:hover:not(:disabled){text-decoration:underline}
.cc-tabs{border-bottom:1px solid var(--cc-line);margin-bottom:16px;padding:0;gap:22px}
.cc .cc-tab{padding:9px 0 11px;color:var(--cc-sub);border-bottom:2px solid transparent;font-weight:550}
.cc .cc-tab[aria-pressed=true]{border-color:var(--cc-plot);color:var(--ink)}
.cc-stack,.cc-box,.cc-columns,.cc-plans{display:grid;min-width:0;gap:16px}
.cc-columns{grid-template-columns:minmax(0,1.19fr) minmax(0,1fr)}
.cc-box{align-content:start;background:var(--cc-panel);border:1px solid var(--cc-line);border-radius:16px;padding:clamp(14px,1.55cqw,26px);grid-template-columns:minmax(0,1fr);gap:14px}
.cc-summary,.cc-reading{display:grid;grid-template-columns:repeat(4,auto);gap:8px}
.cc-summary strong,.cc-summary .cc-risk{font-size:19px;letter-spacing:-.03em;font-weight:560}
.cc-reading{grid-template-columns:auto auto auto auto;border-radius:10px;padding:10px 14px;background:var(--surf2);gap:7px}
.cc .cc-plot svg{display:block;overflow:visible;width:100%;color:var(--cc-plot);cursor:crosshair}
.cc-plot svg text{fill:var(--cc-sub);font-size:12.5px}
.cc-plot input{width:100%;height:15px;accent-color:var(--cc-plot);margin:7px 0;cursor:ew-resize}
.cc details{border-top:1px solid var(--cc-line);padding-top:11px}
.cc summary{color:var(--cc-plot);font-size:13px;cursor:pointer;font-weight:540}
.cc details>*+*{margin-top:10px}
.cc .cc-decision{display:grid;grid-template-columns:26px 1fr auto;gap:10px;align-items:center;width:100%;border-top:1px solid var(--cc-line);padding:12px 4px 0}
.cc .cc-decision:hover strong{color:var(--cc-plot)}
.cc-decision span:last-child{text-align:right;max-width:145px}
.cc-decision small{padding-top:3px}
.cc-decision .cc-rank{color:var(--cc-sub);font-weight:500;font-size:13px}
.cc .cc-risk{color:var(--cc-green);font-weight:620}
.cc-risk.watch{color:var(--cc-warm)}
.cc-risk.urgent{color:var(--cc-red)}
.cc-scroll{overflow:auto;max-height:min(58vh,650px)}
.cc table{width:100%;font-size:13px;white-space:nowrap;border-collapse:separate;border-spacing:0}
.cc th,.cc td{text-align:right;padding:10px;border-bottom:1px solid var(--cc-line)}
.cc th{color:var(--cc-sub);font-weight:500;font-size:12.5px;background:var(--cc-panel);position:sticky;top:0;z-index:1}
.cc tr>:first-child{text-align:left;position:sticky;left:0;background:var(--cc-panel);padding-left:4px;z-index:1}
.cc tr>th:first-child{z-index:2}
.cc tr:hover td{background:var(--surf2)}
.cc td:has(.cc-cell){padding:4px}
.cc .cc-cell{background:var(--surf2);padding:6px 11px;border-radius:6px;text-align:center;width:100%}
.cc .cc-cell:has(.watch){background:color-mix(in srgb,var(--cc-warm) 12%,var(--cc-panel))}
.cc .cc-cell:has(.urgent){background:color-mix(in srgb,var(--cc-red) 14%,var(--cc-panel))}
.cc .cc-cell:hover{outline:1px solid var(--cc-plot)}
.cc-plans{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
.cc .cc-plan{display:grid;gap:5px;border:1px solid var(--cc-line);border-radius:12px;padding:16px}
.cc .cc-plan[aria-pressed=true]{background:var(--accSoft);border-color:var(--cc-plot)}
.cc .cc-plan strong{font-size:16px}
.cc-empty{padding:20px 0;color:var(--cc-sub)}
.cc-phone{padding:0 12px 30px}
.cc .cc-upload{background:var(--cc-plot);color:var(--bg);border-radius:9px;padding:10px 16px;font-weight:560}
.cc .cc-link[aria-pressed=true]{font-weight:700;text-decoration:underline}
.cc-phone .cc-settings{gap:5px 12px}
.cc-phone .cc-title{margin-bottom:10px}
.cc-phone .cc-metric{padding:7px 10px}
.cc-phone .cc-metric strong{margin:0}
@container(max-width:1080px){
.cc-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}
.cc-metric:nth-child(n+4){border-top:1px solid var(--cc-line)}
.cc-metric:nth-child(4){border-left:0}
.cc-settings{gap:8px 14px}
}
@container(max-width:935px){.cc-columns{grid-template-columns:minmax(0,1fr)}}
@container(max-width:590px){
.cc-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
.cc-metric{padding:10px}
.cc-metric:nth-child(3){border-top:1px solid var(--cc-line)}
.cc-metric:nth-child(odd){border-left:0}
.cc-metric:nth-child(4){border-left:1px solid var(--cc-line)}
.cc-metric strong{font-size:clamp(16px,5cqw,22px)}
.cc-summary{grid-template-columns:1fr 1fr}
.cc-summary strong,.cc-summary .cc-risk{font-size:16px}
.cc-reading{grid-template-columns:1fr auto;padding:10px}
.cc-reading>:nth-child(even){text-align:right}
.cc-reading,.cc-decision small{font-size:12px}
.cc-plot svg text{font-size:17px}
.cc-tabs{font-size:13px;gap:13px;justify-content:space-between}
.cc .cc-tab{font-size:13px}
.cc .cc-decision{grid-template-columns:1fr auto}
.cc-decision .cc-rank{display:none}
.cc-decision span:last-child{max-width:90px}
.cc-settings{display:grid;grid-template-columns:1fr 1fr}
.cc-settings label{display:grid;gap:3px}
.cc select,.cc-settings select{min-height:37px;width:100%;font-size:14px}
.cc th,.cc td{padding:10px 6px}
.cc tr>:first-child{max-width:34cqw;white-space:normal}
}
`;
