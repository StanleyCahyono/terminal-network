// Per-tank overlays and movement tracing, kept separate from picking geometry.
// The forecast is a site/grade quantity shared by every tank of that grade.
import * as T from './vendor/three.module.min.js';
import { tickets } from './sim/books.js?v=42';
import { stockRisk } from './stock-risk.js?v=1';

const mint='#57ebc0', blue='#59b5ff', amber='#ffc05d', red='#ff6b68', grey='#93a6b7';
const layers={
  normal:['Standard view'],
  available:['Available inventory','Available / nominal capacity',[[red,'<10%'],[amber,'10–29%'],[blue,'30–59%'],[mint,'60%+']]],
  quality:['Quality holds','Release status',[[mint,'Released'],[amber,'Pending'],[red,'Hold'],[grey,'Offline']]],
  turnover:['Turnover','24 h issued tickets / nominal capacity',[[grey,'None'],[blue,'<10%'],[mint,'10–49%'],[amber,'50%+']]],
  risk:['Stockout risk','72 h stockout chance by site and grade',[[mint,'<10%'],[amber,'10–39%'],[red,'40%+'],[grey,'N/A']]]
};
const pc=v=>Math.round(v*100)+'%';
const sources=tr=>tr.srcs?.length?tr.srcs:[[tr.src,1]];
function netRate(active,id) {
  let net=0;
  for(const tr of active){
    const factor=(tr.dst===id?1:0)-sources(tr).filter(([k])=>k===id).reduce((a,[,share])=>a+share,0);
    if(!factor||tr.state!=='In progress')continue;
    if(!Number.isFinite(tr.flow))return 'Unknown';
    net+=tr.flow*factor;
  }
  return (net>0?'+':'')+Math.round(net);
}

function layerValue(layer,k,D,risks) {
  if(layer==='available'){
    const avail=D.stock(k).avail, q=avail/k.nominal;
    return [q<.1?red:q<.3?amber:q<.6?blue:mint,D.fmt(avail)+' kL'];
  }
  if(layer==='quality'){
    if(k.status==='Out of service')return [grey,'Offline'];
    return k.q==='On hold'?[red,'Hold']:k.q==='Released'?[mint,'Released']:[amber,'Pending'];
  }
  if(layer==='turnover'){
    const q=tickets(k,D.NOW-1440,D.NOW).reduce((out,e)=>out+Math.max(0,-e.q),0)/k.nominal;
    return [!q?grey:q<.1?blue:q<.5?mint:amber,q>0&&q<.005?'<1%':pc(q)];
  }
  const risk=risks?.get(k.code);
  if(!Number.isFinite(risk))return [grey,'N/A'];
  const label=risk>0&&risk<.01?'<1%':risk>.99&&risk<1?'>99%':pc(risk);
  return [risk<.1?mint:risk<.4?amber:red,D.prod(k.code).short+' · '+label+' risk'];
}

// Put the metric on the tank's own shell and roof, retaining the real
// material detail. The rim is an overlay and never changes picking geometry.
function overlays(scene) {
  const rim=new T.InstancedMesh(new T.RingGeometry(.9,1,48).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide,toneMapped:false}),128);
  rim.frustumCulled=false;rim.count=0;scene.add(rim);
  const matrix=new T.Matrix4(),tint=new T.Color(),base=new T.Color();
  return {
    paint(model,metrics,pins) {
      for(const mesh of model.group?.children||[]){
        const {tankFinish,assets}=mesh.userData;
        if(!tankFinish)continue;
        assets.forEach((key,i)=>{
          const color=metrics.get(key)?.[0]||pins.get(key);
          base.fromArray(tankFinish,i*3);
          if(color)base.lerp(tint.set(color),metrics.has(key)?.9:.54);
          mesh.setColorAt(i,base);
        });
        mesh.instanceColor.needsUpdate=true;
      }
      rim.count=0;
      for(const a of model.assets.values()){
        const color=pins.get(a.key)||metrics.get(a.key)?.[0];
        if(!a.pos||!color||!!a.remote!==!!model.offsite)continue;
        const {x,y,z}=a.pos;
        const r=a.k?a.r*(pins.has(a.key)?1.13:1.025):a.no?10:a.type==='ship'?a.span*.105:26;
        rim.setMatrixAt(rim.count,matrix.makeScale(r,1,r).setPosition(x,a.rimY??y,z));
        rim.setColorAt(rim.count++,tint.set(color));
      }
      rim.instanceMatrix.needsUpdate=true;
      if(rim.instanceColor)rim.instanceColor.needsUpdate=true;
    },
    dispose(){rim.removeFromParent();rim.geometry.dispose();rim.material.dispose();rim.dispose();}
  };
}

// Use the transfer's own recorded endpoints. An off-site berth gets a label
// and a ring only. There is no inferred pipeline or guessed route to a tank.
function endpoints(tr,model,snap){
  const keys=new Map();
  const external=tr.berth?'ship:'+tr.berth:tr.node||({
    'Road receipt':'road','Pipeline receipt':'inlet','Hydrant dispatch':'hydrant','Rail loading':'rail','Pipeline dispatch':'pipeout','Truck dispatch':'gantry'
  })[tr.type];
  const pin=(id,color)=>{
    const key=model.assets.has('tank:'+id)?'tank:'+id:external;
    if(key&&model.assets.has(key))keys.set(key,color);
  };
  for(const [id] of sources(tr))pin(id,amber);
  pin(tr.dst,mint);
  for(const b of snap.board?.bays||[])if(b.tr===tr.id)keys.set('bay:'+b.bay,mint);
  return keys;
}
const route=tr=>(tr.srcs?.length?tr.srcs.map(([k])=>k).join(' + '):tr.src||tr.berth||tr.origin||tr.type)+' → '+(tr.dst||tr.berth||tr.node||tr.type);
function node(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;
}
function chip(color,text) {
  const el=node('span','op-chip',text);
  el.style.setProperty('--chip',color);return el;
}
function button(text,cls){
  const el=node('button',cls,text);el.type='button';return el;
}

export const layerStyle=`
dialog.tn-site3d:not([open]){display:none!important}
.tn-site3d .site-insights{position:absolute;z-index:3;left:max(16px,env(safe-area-inset-left));width:min(338px,calc(100vw - 32px));display:grid;gap:6px;pointer-events:none}
.tn-site3d .site-insights .panel{min-width:0;max-width:100%;background:var(--s3-panel);font-size:12px}
.tn-site3d .site-insights button{font-size:12px;padding:8px 9px;min-height:32px;display:flex;align-items:center;justify-content:center;gap:5px}
.tn-site3d .site-op-bar{width:max-content;padding:4px;gap:1px}
.tn-site3d .site-op-bar svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.tn-site3d .site-insights .op-detail{display:grid;padding:10px 12px;gap:8px;max-height:min(48vh,var(--op-height,48vh));overflow-y:auto;overscroll-behavior:contain}
.tn-site3d .site-insights .op-flex{display:flex;align-items:center;gap:5px;justify-content:space-between}
.tn-site3d .site-insights .op-key{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
.tn-site3d .site-insights .op-chip{display:inline-flex;align-items:center;gap:5px;font-size:11.5px}
.tn-site3d .op-chip::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--chip)}
.tn-site3d .site-insights b{font-weight:650;font-size:13px}
.tn-site3d .site-insights .op-detail small{font-size:11.5px}
.tn-site3d .site-insights .op-options{padding:4px;gap:1px}
.tn-site3d .op-options button,.tn-site3d .op-routes button{width:100%;justify-content:space-between;white-space:normal;text-align:left}
.tn-site3d .op-routes button{border-top:1px solid var(--s3-rule);border-radius:0;padding:8px 0}
.tn-site3d .op-routes button:hover{background:var(--s3-rule)}
.tn-site3d .op-routes button span:last-child{color:var(--s3-accent);font-variant-numeric:tabular-nums;flex:none}
.tn-site3d .op-routes button[data-related=true] span:first-child{color:var(--s3-accent)}
.tn-site3d .site-insights .op-text{padding:4px 6px;color:var(--s3-accent);min-height:26px}
.tn-site3d .site-insights button:disabled{cursor:default;opacity:.52}
.tn-site3d .site-insights .op-line{display:grid;grid-template-columns:1.1fr 1fr 1fr 1fr 27px;align-items:center;text-align:right;gap:3px}
.tn-site3d .site-insights .op-line>:first-child{text-align:left}
.tn-site3d .site-insights .compare-row{padding-top:5px;border-top:1px solid var(--s3-rule)}
.tn-site3d .site-insights .compare-row button{font-size:18px;min-height:26px}
.tn-site3d .site-insights .replay-slider{width:100%;height:25px;accent-color:var(--s3-accent);margin:0}
.tn-site3d .site-insights progress{accent-color:var(--s3-accent);width:100%;height:6px}
.tn-site3d .mark[data-color]{box-shadow:inset 0 -3px 0 var(--layer-color),0 1px 5px #0d1c2644}
@media(max-width:740px){.tn-site3d .site-insights{left:10px;width:calc(100vw - 20px)}.tn-site3d .site-insights .site-op-bar{width:100%;justify-content:space-evenly}
.tn-site3d .site-insights .op-detail{max-height:min(27vh,var(--op-height,27vh));padding:7px 10px;gap:5px}
.tn-site3d .site-op-bar button{padding:7px 5px}}
@media(max-width:370px){.tn-site3d .site-op-bar button svg{display:none}}
@media(max-height:540px) and (orientation:landscape){.tn-site3d .site-insights{left:10px;width:min(325px,43vw);gap:3px}.tn-site3d .site-op-bar button{padding:5px 6px}.tn-site3d .site-op-bar button svg{display:none}.tn-site3d .site-insights .op-detail{padding:6px 8px}}
`;

export function siteLayers(dialog,{scene,on,focus,refresh,scrub,risk,riskOptions,offset}){
  const overlay=overlays(scene),bar=node('div','site-op-bar panel'),wrap=node('div','site-insights');
  const options=node('div','op-options op-detail panel'),summary=node('div','op-detail panel op-summary');
  const compare=node('section','op-detail panel comparison'),follow=node('section','op-detail panel op-follow');
  const replay=node('section','op-detail panel op-replay');
  const tools=new Map(),selected=new Set();
  const header=dialog.querySelector('header'),footer=dialog.querySelector('footer');
  let tab=offset<0?'replay':null,layer=risk?'risk':'normal',trId=null,last,current,delay;
  let pins=new Map(),metrics=new Map(),fitted='';
  const redraw=()=>refresh();
  const btns=[
    ['layers','layer-menu','Layers','M2 6 10 2 18 6 10 10Z M2 10 10 14 18 10 M2 14 10 18 18 14'],
    ['compare','compare-toggle','Compare','M2 4H8V16H2Z M12 4H18V16H12Z'],
    ['follow','follow-toggle','Follow','M2 6H17L13 2 M18 14H3L7 18'],
    ['replay','replay-toggle','Replay','M3 9A7 7 0 1 1 5 15M3 3V9H9M10 6V10L13 12']
  ];
  for(const [id,cls,label,path] of btns){
    const el=button(label,cls);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('aria-hidden','true');
    const icon=document.createElementNS(svg.namespaceURI,'path');icon.setAttribute('d',path);
    svg.append(icon);el.prepend(svg);
    el.title=({layers:'Colour tanks by metric',follow:'Follow transfer',compare:'Compare up to three tanks',replay:'Replay 24 hours'})[id];
    bar.append(el);tools.set(id,el);
    on(el,'click',()=>{
      tab=tab===id?null:id;
      if(tab!=='follow')trId=null;
      if(tab==='compare'&&current?.k){
        if(!selected.size)selected.add(current.key);
        focus('tanks');
      }
      redraw();
    });
  }
  for(const [id,[title]] of Object.entries(layers)){
    const el=button(title);el.dataset.layer=id;
    on(el,'click',()=>{layer=id;tab=null;redraw();});
    options.append(el);
  }
  const when=node('b'),now=button('Now','now op-text'),head=node('div','op-flex');
  const range=node('input','replay-slider');
  Object.assign(range,{type:'range',min:-1440,max:0,step:5,value:offset||0});
  range.setAttribute('aria-label','3D replay time');
  head.append(when,now);replay.append(head,range,node('small',null,'Previous 24 hours · Recorded movements and estimated levels'));
  function seek(value){
    clearTimeout(delay);
    if(value<0){layer='normal';if(tab==='layers')tab='replay';}
    scrub(value<0?value:null);
  }
  on(range,'input',()=>{clearTimeout(delay);delay=setTimeout(()=>seek(+range.value),85);});
  on(range,'change',()=>seek(+range.value));
  on(now,'click',()=>{tab=null;seek(0);redraw();});
  wrap.append(bar,options,summary,compare,follow,replay);
  dialog.append(wrap);
  function position(){
    const top=header.getBoundingClientRect().bottom+7;
    wrap.style.top=top+'px';
    wrap.style.setProperty('--op-height',Math.max(55,footer.getBoundingClientRect().top-top-bar.offsetHeight-12)+'px');
    return wrap.getBoundingClientRect();
  }
  function showCompare({D,model,snap,offset}){
    const line=node('div','op-line');
    for(const s of ['Tank','Stock kL',offset<0?'Fill':'Free kL','Net kL/h',''])line.append(node('small',null,s));
    compare.replaceChildren(node('small',null,selected.size===3?'Remove one tank to compare a different one.':'Pick up to three tanks on the map or from the list.'),line);
    for(const key of selected){
      const k=model.assets.get(key)?.k;if(!k)continue;
      const row=node('div','op-line compare-row'),name=node('div'),remove=button('×','op-text');
      remove.dataset.remove=key;remove.setAttribute('aria-label','Remove '+k.id);
      name.append(node('b',null,k.id),node('small',null,D.prod(k.code).short));
      const free=offset<0?pc(D.stock(k).fill):D.fmt(D.stock(k).avail);
      row.append(name,node('span',null,D.fmt(k.vol)),node('span',null,free),node('span',null,netRate(snap.active,k.id)),remove);
      compare.append(row);
    }
  }
  on(compare,'click',e=>{
    const key=e.target.closest('[data-remove]')?.dataset.remove;
    if(key){selected.delete(key);redraw();}
  });
  on(follow,'click',e=>{
    const tr=e.target.closest('[data-transfer]');
    if(!tr)return;
    trId=tr.dataset.transfer||null;
    redraw();
    if(trId)focus('whole');
  });
  function showFollow({D,t,snap,model,offset},tr) {
    const top=node('div','op-flex');
    follow.replaceChildren(top);
    if(!tr) {
      const list=node('div','op-routes');
      top.append(node('b',null,'Follow transfer'),node('small',null,snap.active.length+' movements'));
      if(!snap.active.length)follow.append(node('small',null,'No active movements at this time.'));
      const related=a=>endpoints(a,model,snap).has(current?.key);
      for(const a of [...snap.active].sort((a,b)=>Number(related(b))-Number(related(a)))){
        const el=button();el.dataset.transfer=a.id;el.dataset.related=String(related(a));
        const title=node('span',null,route(a));
        title.append(node('small',null,D.prod(a.code).short+' · '+a.state));
        el.append(title,node('span',null,a.flow==null?'No reading':D.fmt(a.flow)+' kL/h'));
        list.append(el);
      }
      follow.append(list);return;
    }
    const change=button('Change','op-text');change.dataset.transfer='';
    top.append(node('b',null,route(tr)),change);
    const progress=node('progress'),qty=tr.recv??tr.qty,remaining=tr.planned-qty;
    progress.max=tr.planned||1;if(Number.isFinite(qty))progress.value=qty;
    progress.setAttribute('aria-label','Transfer progress');
    const rate=tr.flow==null?'No reading':D.fmt(tr.flow)+' kL/h';
    const finish=tr.state==='In progress'&&tr.flow>0&&remaining>0?
      D.tm(D.NOW+Math.ceil(60*remaining/tr.flow),t.tz,{date:true}):'pending';
    const legend=node('div','op-key'),flags=[...pins.keys()].map(k=>model.assets.get(k));
    legend.append(chip(amber,'Source'),chip(mint,'Destination'));
    if(flags.some(a=>a.remote))legend.append(node('small',null,'Off-site berth'));
    if(flags.some(a=>a.est||a.modelOnly))legend.append(node('small',null,'Estimated position'));
    follow.append(node('small',null,[tr.vessel||tr.type,D.prod(tr.code).short,tr.state,rate].join(' · ')),progress,
      node('small',null,(Number.isFinite(qty)?D.fmt(qty):'—')+' / '+D.fmt(tr.planned)+' kL'+(offset<0?'':' · ETA '+finish)),legend);
  }
  // Preserve keyboard focus and the list scroll position through data refreshes.
  function maintain(section,fn){
    // Avoid replacing a control between pointer down and pointer up on a clock tick.
    if(section.querySelector('button:active'))return;
    const pos=section.scrollTop,active=section.contains(document.activeElement)?document.activeElement:null;
    const index=active?[...section.querySelectorAll('button')].indexOf(active):-1;
    fn();
    if(index>=0)section.querySelectorAll('button')[index]?.focus({preventScroll:true});
    section.scrollTop=pos;
  }
  return {
    get follow(){return trId;},
    // Fit the chosen endpoints without inventing a surveyed path between them.
    // Only frame the endpoints that belong to the current scene.
    targets(model) {
      return [...pins.keys()].map(k=>model.assets.get(k)).filter(a=>a?.pos&&!!a.remote===!!model.offsite).map(a=>({
        x:a.pos.x,y:a.pos.z,r:a.r?a.r+60:a.type==='ship'?a.span*.42:a.type==='gantry'?a.span*.37:65
      }));
    },
    fit(camera,w,h,hasSelection){
      if(!w||!h)return;
      const open=!hasSelection&&(tab==='compare'||trId||!summary.hidden||tab==='replay');
      const desk=w>740||w>h,box=wrap.getBoundingClientRect();
      const dx=open&&desk?Math.round(box.right*.46):0;
      const dy=open&&!desk?Math.max(0,Math.round((box.bottom+footer.getBoundingClientRect().top-h)/2)):0;
      const signature=[dx,dy,w,h].join('/');
      if(signature===fitted)return;
      fitted=signature;
      camera.zoom=Math.max(.55,1-dx*2/w-dy*1.2/h);
      if(dx||dy)camera.setViewOffset(w,h,-dx,-dy,w,h);
      else camera.clearViewOffset();
    },
    toggle(key){
      if(tab!=='compare'||!key.startsWith('tank:'))return false;
      if(selected.has(key))selected.delete(key);else if(selected.size<3)selected.add(key);
      redraw();return true;
    },
    metric:key=>metrics.get(key),
    description(key){
      const entry=metrics.get(key);
      if(!entry)return '';
      if(layer==='risk')return '72 h grade risk '+entry[1].split(' · ').at(-1).replace(' risk','');
      return layer==='turnover'?'24 h turnover '+entry[1]:'';
    },
    pin:key=>pins.get(key),
    position,
    render(state) {
      const {D,t,model,snap,offset,key}=state;
      current=model.assets.get(key);
      if(offset<0)layer='normal';
      const tr=snap.active.find(a=>a.id===trId);
      if(!tr)trId=null;
      pins=tr?endpoints(tr,model,snap):new Map();
      if(tab==='compare')for(const key of selected)pins.set(key,amber);
      const active=tr?'normal':layer;
      metrics=new Map();
      if(active!=='normal'){
        const risks=active==='risk'?new Map(stockRisk(D,t,riskOptions).map(r=>[r.code,r.probability])):null;
        for(const k of t.tanks)metrics.set('tank:'+k.id,layerValue(active,k,D,risks));
      }
      overlay.paint(model,metrics,pins);
      for(const [id,el] of tools){
        el.setAttribute('aria-pressed',String(tab===id||id==='layers'&&active!=='normal'||id==='replay'&&offset<0));
      }
      tools.get('layers').disabled=offset<0;
      options.hidden=tab!=='layers';compare.hidden=tab!=='compare';follow.hidden=tab!=='follow';replay.hidden=tab!=='replay';
      summary.hidden=!!tab||active==='normal';
      if(!options.hidden)for(const el of options.children)el.setAttribute('aria-pressed',String(el.dataset.layer===layer));
      if(!summary.hidden&&last!==active){
        const [,name,colors]=layers[active],legend=node('div','op-key');
        for(const [color,text] of colors)legend.append(chip(color,text));
        summary.replaceChildren(node('b',null,name),legend);
        if(active==='risk'&&riskOptions){
          const {demandMult=1,delayHours=0}=riskOptions;
          if(demandMult!==1||delayHours!==0)summary.append(node('small',null,'Demand '+Math.round(100*demandMult)+'% of base · inbound +'+delayHours+' h'));
        }
        last=active;
      }
      if(!compare.hidden)maintain(compare,()=>showCompare(state));
      if(!follow.hidden)maintain(follow,()=>showFollow(state,tr));
      if(!replay.hidden){
        when.textContent=(offset<0?[Math.floor(-offset/60)+' h',-offset%60+' min ago'].join(' '):'Now')+' · '+D.tm(D.NOW,t.tz,{date:true});
        range.setAttribute('aria-valuetext',when.textContent);
        range.value=offset||0;
      }
      position();
    },
    dispose(){clearTimeout(delay);overlay.dispose();}
  };
}
