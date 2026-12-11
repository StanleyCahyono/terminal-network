// On-demand 3D site explorer. WebGL is optional. Keyboard-accessible text
// navigation remains available if the browser cannot render the canvas.
import * as T from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { layout } from './schematic.js?v=44';
import { makeSite, siteSnapshot } from './site-scene.js?v=44';

const style = `
.tn-site3d{--s3-panel:#f8fbfaed;--s3-rule:#203c4929;--s3-sub:#4b6369;--s3-fg:#162d36;--s3-accent:#006f70;--s3-inv:#f5ffff;
  color:var(--s3-fg);background:#d3e0e4;box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;
  padding:0;margin:0;border:0;overflow:hidden;font:14px/1.35 'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;overscroll-behavior:contain}
.tn-site3d::backdrop{background:#0a1820}
.tn-site3d[data-night=true]{--s3-panel:#0c2029ee;--s3-rule:#a1cddd38;--s3-fg:#effcfc;--s3-sub:#afc6ce;--s3-accent:#79ddcf;--s3-inv:#092c2c;background:#0d2633}
.tn-site3d *{box-sizing:border-box}.tn-site3d [hidden]{display:none!important}
.tn-site3d canvas,.tn-site3d .labels,.tn-site3d .fallback{position:absolute;inset:0;width:100%;height:100%}
.tn-site3d canvas{touch-action:none;outline-offset:-4px}
.tn-site3d .fallback{display:grid;place-content:center;text-align:center;line-height:1.65;padding:16px;color:var(--s3-sub)}
.tn-site3d .labels{pointer-events:none;overflow:hidden}
.tn-site3d button,.tn-site3d select{font:inherit;line-height:1.25;background:transparent;color:inherit;border-radius:7px;padding:9px 12px;
  border:1px solid transparent;cursor:pointer;white-space:nowrap;touch-action:manipulation}
.tn-site3d button:hover,.tn-site3d select:hover{background:var(--s3-rule)}
.tn-site3d button[aria-pressed=true],.tn-site3d button.action{background:var(--s3-accent);color:var(--s3-inv)}
.tn-site3d button:focus-visible,.tn-site3d select:focus-visible{outline:2px solid var(--s3-accent);outline-offset:2px}
.tn-site3d select{border-color:var(--s3-rule);text-overflow:ellipsis;max-width:265px;min-width:144px}
.tn-site3d option,.tn-site3d optgroup{background:var(--s3-panel);color:var(--s3-fg)}
.tn-site3d .panel{background:var(--s3-panel);border:1px solid var(--s3-rule);border-radius:14px;box-shadow:0 5px 20px #00223514;
  backdrop-filter:blur(10px);display:flex;align-items:center;gap:7px}
.tn-site3d header,.tn-site3d footer{position:absolute;z-index:2;left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right));display:flex;justify-content:space-between;gap:12px;pointer-events:none}
.tn-site3d header{top:max(16px,env(safe-area-inset-top));align-items:start}
.tn-site3d footer{bottom:max(16px,env(safe-area-inset-bottom));align-items:end}
.tn-site3d .panel{pointer-events:auto}.tn-site3d .title{padding:12px 18px;min-width:0;display:block}
.tn-site3d h2,.tn-site3d h3{font-weight:600;font-size:18px;line-height:1.15;letter-spacing:-.03em;margin:0 0 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tn-site3d h3{font-size:16px}.tn-site3d small{display:block;font-size:12px;color:var(--s3-sub)}
.tn-site3d .tools{padding:6px;gap:3px}.tn-site3d .close{font-size:22px;line-height:1;padding:6px 11px;border-left:1px solid var(--s3-rule)}
.tn-site3d .info{padding:14px 17px;min-width:260px;max-width:510px;gap:16px}
.tn-site3d .info>div{min-width:0}
.tn-site3d .mark{display:block;width:fit-content;position:absolute;left:0;top:0;pointer-events:auto;padding:3px 7px;box-shadow:0 2px 6px #192e4329;
  font-size:11px;font-weight:600;line-height:15px;color:#effffe;background:#13313de6;border:1px solid #b2d4db80;border-radius:5px;white-space:nowrap}
.tn-site3d .mark:hover,.tn-site3d .mark[aria-pressed=true]{background:#005f63;color:white;border-color:white}
.tn-site3d .mark::after{content:'';position:absolute;left:50%;top:100%;height:9px;border-left:1px solid #436872}
.tn-site3d .mark[data-emphasis=true]{background:#fffdf5;color:#183743;border-color:#44636a}
.tn-site3d .note{display:block;padding:8px 12px;max-width:360px}
.tn-site3d .note small+small{margin-top:3px}
.tn-site3d .tools .north{display:inline-flex;align-items:center;gap:3px;padding:7px 8px;font-size:11px;font-weight:700}
.tn-site3d .north svg{display:block;width:14px;height:21px;overflow:visible}
@media(max-width:910px){.tn-site3d .note{display:none}.tn-site3d .tools{flex-wrap:wrap;justify-content:flex-end}.tn-site3d .title{flex-shrink:1}.tn-site3d .tools select{max-width:185px}}
@media(max-width:720px){.tn-site3d header{display:grid;gap:5px}.tn-site3d .title{padding:9px 12px 10px;max-width:calc(100vw - 30px)}
.tn-site3d h2{font-size:16px;margin-right:34px}.tn-site3d .tools{flex-wrap:nowrap;justify-content:flex-start;width:calc(100vw - 32px);overflow-x:auto;gap:2px;padding:4px;font-size:12px;backdrop-filter:none}
.tn-site3d .tools button{padding:7px 9px}.tn-site3d select{min-width:105px;padding:7px;flex:1}
.tn-site3d .close{position:fixed;top:max(22px,calc(env(safe-area-inset-top) + 6px));right:24px}
.tn-site3d .info{width:100%;min-width:0;padding:10px;gap:7px}.tn-site3d .info small{font-size:11px}.tn-site3d .info button{font-size:12px;padding:7px 9px}
.tn-site3d .mark{font-size:10px;padding:2px 5px}}
@media(max-height:520px){.tn-site3d .title{padding:6px 10px}.tn-site3d .note{display:none}.tn-site3d .info{padding:8px 10px}.tn-site3d .title small{display:none}}
`;

let opened;
export function openSite3D(o) {
  opened?.close();
  const {D,termId,theme,onTank,onBay}=o, t=D.term(termId);
  if(!t || t.superhub) return;
  const layout2=layout(D,t,{plan:true}), reduced=!!o.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let night=theme==='dark', key='whole', showLabels=true, run=true, selected=null;
  const dialog=document.createElement('dialog');
  dialog.className='tn-site3d';dialog.dataset.night=String(night);
  dialog.setAttribute('aria-label','3D site plan of '+t.name);
  dialog.innerHTML=`<style>${style}</style>
    <canvas tabindex="0" aria-label="Site model. Drag to orbit, right-drag to pan, scroll to zoom. Use the list to focus an asset."></canvas>
    <div class="labels" aria-hidden="true"></div>
    <div class="fallback" hidden>3D display is unavailable on this device.<br>Pick an asset above to inspect its current state, or close to return to the site plan.</div>
    <header><div class="panel title"><h2></h2><small class="stamp"></small></div>
    <div class="panel tools">
      <select aria-label="Focus a site area or asset"></select>
      <button type="button" class="north" aria-label="View from above with north up" title="North up">
        <svg viewBox="-7 -11 14 22" aria-hidden="true"><path fill="#dc6847" d="M0-10 5 0H-5Z"/><path fill="currentColor" d="M0 10 5 0H-5Z"/></svg>N
      </button>
      <button type="button" class="reset" title="Reset camera and selection (Home)">Fit site</button>
      <button type="button" class="labels-toggle" aria-pressed="true">Labels</button>
      <button type="button" class="light" aria-label="Night lighting">Night</button>
      <button type="button" class="close" aria-label="Close 3D site plan" title="Close (Esc)">×</button>
    </div></header>
    <footer><div class="panel info"><div><h3></h3><small class="reading"></small><small class="details"></small></div>
      <button type="button" class="action" hidden></button></div>
      <div class="panel note"><small>Drag to orbit · Right-drag to pan · Scroll to zoom</small><small class="source"></small></div>
    </footer>`;
  const $=s=>dialog.querySelector(s), cv=$('canvas'), list=$('select'), labels=$('.labels');
  $('h2').textContent=t.name;
  const atlas=layout2.atlas;
  const [nx,nz]=atlas?.north||[0,-1];
  $('.source').textContent=atlas
    ? (atlas.source||'Modelled positions')+' · Surroundings and connections estimated'
    : (layout2.real?.note||'Modelled tank positions')+' · Illustrative site';
  $('.north').hidden=!atlas;
  document.body.append(dialog);dialog.showModal();
  const events=new AbortController(), on=(el,evt,fn)=>el.addEventListener(evt,fn,{signal:events.signal});
  const lite=o.gfx==='light'||window.innerWidth<650;
  let frame,refresh,observer,renderer,controls,model,snap,transition,marking,zoomHome=1,dirty=true,latest=0,marks=[];
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-900,900,600,-600,1,5900);
  const vec=(x,y,z)=>new T.Vector3(x,y,z), hemi=new T.HemisphereLight(), sun=new T.DirectionalLight(), side=new T.DirectionalLight(0xd5edff);
  const origin=vec(770,12,445), sunCenter=new T.Object3D();
  sunCenter.position.copy(origin);sun.target=sunCenter;
  sun.position.set(140,1170,-185);side.position.set(600,330,770);
  scene.add(sunCenter,hemi,sun,side);
  function illuminate(){
    dialog.dataset.night=String(night);
    $('.light').setAttribute('aria-pressed',String(night));
    scene.background=new T.Color(night?'#0c202a':'#d6e4e8');
    hemi.color.set(night?'#adcdf8':'#f0f9ff');hemi.groundColor.set(night?'#254965':'#8baca9');
    hemi.intensity=night ? .78:1.95;sun.color.set(night?'#90bbff':'#fff0d9');sun.intensity=night?1.66:2.4;
    side.intensity=night ? .36:.68;
    dirty=true;
  }
  function fallback(){
    $('.north').hidden=true;
    cv.hidden=true;$('.fallback').hidden=false;labels.hidden=true;$('.labels-toggle').hidden=true;$('.reset').hidden=true;
    if(frame)cancelAnimationFrame(frame);
    controls?.dispose();controls=null;
    model?.dispose();model=null;
    renderer?.dispose();renderer=null;
    const assets=new Map(),add=(key,title,type,extra={})=>assets.set(key,{key,title,type,...extra});
    t.tanks.forEach(k=>add('tank:'+k.id,k.id,'tank',{k,est:atlas?.tanks.find(a=>a.id===k.id)?.est}));
    (atlas?.berths||layout2.berths).forEach(b=>add('ship:'+b.name,b.label||b.name,'ship',{berth:b.name,remote:b.remote,tr:snap.active.find(a=>a.berth===b.name)}));
    snap.board?.bays.forEach(b=>add('bay:'+b.bay,'Bay '+b.bay,'bay',{no:b.bay,tr:snap.active.find(a=>a.id===b.tr)}));
    model={assets,dispose(){}};
  }
  function close(){
    if(!run)return;run=false;events.abort();clearInterval(refresh);cancelAnimationFrame(frame);observer?.disconnect();
    controls?.dispose();model?.dispose();marking?.geometry.dispose();marking?.material.dispose();sun.shadow.dispose();
    renderer?.dispose();renderer?.forceContextLoss();dialog.close();dialog.remove();opened=null;o.onClose?.();
  }
  function choices(){
    const prior=list.value;
    const entries=[...model.assets.values()];
    const items=[new Option('Whole site','whole')];
    for(const [name,itemsHere] of [['Operating areas',entries.filter(a=>!['tank','bay'].includes(a.type))],
      ['Tanks',entries.filter(a=>a.type==='tank')],['Gantry bays',entries.filter(a=>a.type==='bay')]]){
      if(!itemsHere.length)continue;
      const opt=document.createElement('optgroup');opt.label=name;
      for(const a of itemsHere)opt.append(new Option(a.title+(a.k?' · '+D.prod(a.k.code).short:'')+(a.remote?' · Off-site':a.est?' · Estimated':''),a.key));
      items.push(opt);
    }
    list.replaceChildren(...items);
    list.value=model.assets.has(prior)?prior:'whole';
  }
  function makeMarks(){
    labels.replaceChildren();marks=[];
    if(!renderer)return;
    for(const a of model.assets.values()){
      const el=document.createElement('button');el.type='button';el.tabIndex=-1;el.className='mark';
      el.onclick=()=>focus(a.key);el.hidden=true;labels.append(el);
      marks.push({a,el});
    }
  }
  function read(){
    const fmt=v=>D.fmt(v), p=selected, k=p?.k, tr=p?.tr, b=p?.no?snap.board?.bays[p.no-1]:null;
    $('.stamp').textContent='Simulated · '+D.tm(D.NOW,t.tz)+' · '+t.tanks.length+' tanks';
    let title=p?.title||'Whole site', row='', details='', open=null, btn='';
    if(k){
      const st=D.stock(k);
      title=k.id+' · '+D.prod(k.code).label+(p.est?' · Estimated position':'');
      row=fmt(k.vol)+' kL of '+fmt(k.nominal)+' kL · '+Math.round(st.fill*100)+'% full';
      details=k.status+' · '+k.q+' · '+fmt(st.avail)+' kL available';
      if(onTank){open=()=>onTank(k.id);btn='Cutaway';}
    } else if(b||p?.type==='ship'||p?.type==='road'){
      row=b?[b.truck?.plate,b.phase||'Idle',b.phase==='Loading'?Math.round(b.frac*100)+'%':null].filter(Boolean).join(' · '):
        tr?[tr.vessel||tr.type,tr.state].join(' · '):'Unoccupied';
      details=tr?[D.prod(tr.code).short,fmt(tr.recv)+' / '+fmt(tr.planned)+' kL',tr.flow==null?'No flow reading':fmt(tr.flow)+' kL/h'].join(' · '):'No active movement';
      if(tr&&onBay&&(tr.marine||tr.type==='Road receipt'||tr.node==='gantry')){
        open=()=>onBay(tr.id,p.no);btn=p.type==='ship'?'Open jetty':'Open bay';
      }
      if(p.modelOnly)details+=' · Simulated slot only';
      if(p.remote)details+=' · Off-site, shown separately';
    } else if(p?.type==='gantry' && snap.board){
      const g=snap.board;row=g.loading+' loading · '+g.queue+' queued · '+g.bays.length+' bays';
      details=fmt(g.kLh)+' kL/h · Select a bay for its load';
    } else if(p){
      const routes=p.routes||snap.active.filter(a=>p.type==='pumps'?a.pump:p.type==='apron'?a.type==='Hydrant dispatch':a.type==='Pipeline receipt');
      row=p.name||routes.length+' active movements';
      details=fmt(routes.reduce((v,a)=>v+(a.flow||0),0))+' kL/h combined';
    } else {
      title=atlas?.title||title;
      const inv=t.tanks.reduce((v,k)=>v+k.vol,0),held=t.tanks.reduce((v,k)=>v+D.stock(k).held,0);
      row=fmt(inv)+' kL on site · '+fmt(held)+' kL held for quality';
      details=snap.active.length+' active movements · Select an asset to inspect';
    }
    if(p?.est&&!k)title+=' · Estimated position';
    $('h3').textContent=title;$('.reading').textContent=row;$('.details').textContent=details;
    const button=$('.action');button.hidden=!open;button.textContent=btn;button.onclick=open?()=>{close();open();}:null;
    for(const m of marks){
      const a=m.a, k=a.k, b=a.no&&snap.board?.bays[a.no-1];
      m.priority=a.key===key?5:a.type==='ship'||a.type==='gantry'?4:k?.q==='On hold'?3:k?.activity||b?.truck?2:1;
      m.el.dataset.emphasis=String(m.priority===4||m.priority===3);
      m.el.setAttribute('aria-pressed',String(a.key===key));
      const text=k?[a.title,k.q==='On hold'?'Hold':Math.round(D.stock(k).fill*100)+'%',a.est?'Estimated':''].filter(Boolean).join(' · '):
        a.title+(a.remote?' · Off-site':'')+(a.tr?.vessel?' · '+a.tr.vessel:b?.truck?' · '+b.truck.plate:'');
      if(m.el.textContent!==text){m.el.textContent=text;m.w=0;}
    }
    marks.sort((a,b)=>b.priority-a.priority);
    dirty=true;
  }
  function placeMarks(){
    if(!showLabels||!renderer)return;
    const w=cv.clientWidth,h=cv.clientHeight,pt=vec(0,0,0),taken=[];
    const head=$('header').getBoundingClientRect(),foot=$('footer').getBoundingClientRect();
    for(const m of marks){
      const {el,a}=m;
      pt.copy(a.pos).project(camera);
      const x=(pt.x+1)*.5*w, y=(1-pt.y)*.5*h;
      const far=a.type==='bay'&&camera.zoom<2.8*zoomHome;
      const crowded=a.type==='tank'&&m.priority===1&&camera.zoom<1.56*zoomHome;
      if((far||crowded)&&a.key!==key||pt.z>1||pt.z< -1||x<0||x>w||y<head.bottom+27||y>foot.top){el.hidden=true;continue;}
      if(!m.w){el.hidden=false;m.w=el.offsetWidth;}
      const x0=Math.round(x-m.w/2),y0=Math.round(y-28),x1=x0+m.w;
      if(x0<4||x1>w-4||taken.some(r=>x0<r.x1+4&&x1+4>r.x0&&Math.abs(y0-r.y0)<31)){el.hidden=true;continue;}
      taken.push({x0,x1,y0});el.hidden=false;el.style.transform='translate('+x0+'px,'+y0+'px)';
    }
  }
  function applyCamera(target,offset,zoom){
    controls.target.copy(target);camera.position.copy(target).add(offset);camera.zoom=zoom;
    camera.updateProjectionMatrix();controls.update();dirty=true;
  }
  function focus(next,immediate=false,north=false) {
    key=model.assets.has(next)?next:'whole';selected=model.assets.get(key)||null;
    list.value=key;read();
    if(!renderer)return;
    marking.visible=!!selected;
    if(selected){
      const ring=selected.r?selected.r+5:selected.type==='bay'?13:selected.type==='ship'?65:55;
      marking.position.set(selected.pos.x,selected.type==='tank'?selected.pos.y-1:5,selected.pos.z);
      marking.scale.set(ring,ring,ring);
    }
    const small=cv.clientWidth<610;
    const to=selected?selected.pos.clone():origin.clone();
    if(selected)to.y*=.46;
    const v=north?vec(-nx*.022,1,-nz*.022):selected?vec(-.37,.88,1):small?vec(-1,.78,.27):vec(-.34,1,.92);
    const fit=north?Math.min(camera.right*1.9/(1540*Math.abs(nz)+890*Math.abs(nx)),camera.top*1.53/(890*Math.abs(nz)+1540*Math.abs(nx))):zoomHome;
    const dest={target:to,offset:v.normalize().multiplyScalar(2020),zoom:selected?Math.min(controls.maxZoom,Math.max(zoomHome,Math.min(camera.right*2/selected.span,camera.top*2/(selected.span*.68)))):fit};
    if(immediate||reduced){transition=null;applyCamera(dest.target,dest.offset,dest.zoom);}
    else transition={start:performance.now(),from:controls.target.clone(),eye:camera.position.clone().sub(controls.target),zoom:camera.zoom,dest};
  }
  function resize(){
    if(!renderer)return;
    const w=cv.clientWidth,h=cv.clientHeight,aspect=w/Math.max(1,h);
    if(!w||!h)return;
    renderer.setSize(w,h,false);
    camera.left=-aspect*500;camera.right=aspect*500;camera.top=500;camera.bottom=-500;
    zoomHome=w<610?Math.min(1000*aspect/1440,1000/1800):Math.min(1000*aspect/1980,1000/1350);
    controls.minZoom=zoomHome*.4;controls.maxZoom=15;
    marks.forEach(m=>m.w=0);focus(key,true);
  }
  function rebuild(){
    const prev=model;
    if(renderer)model=makeSite(D,t,layout2,snap,lite);
    else fallback();
    prev?.dispose();
    if(renderer){scene.add(model.group);renderer.shadowMap.needsUpdate=true;}
    choices();makeMarks();
    if(!model.assets.has(key)){key='whole';if(marking)marking.visible=false;}
    selected=model.assets.get(key)||null;list.value=key;
  }
  function update(){
    if(!run)return;
    const old=snap;snap=siteSnapshot(D,t);
    if(!old||old.signature!==snap.signature)rebuild();
    read();
  }
  function draw(now){
    if(!renderer||!run)return;
    frame=requestAnimationFrame(draw);
    if(document.hidden||(!transition&&!dirty&&(reduced||now-latest<(lite?80:40))))return;
    const t0=transition;
    if(t0){
      const x=Math.min(1,Math.max(0,(now-t0.start)/640)),f=x*x*(3-2*x);
      const {from,eye,zoom,dest}=t0;
      applyCamera(from.clone().lerp(dest.target,f),eye.clone().lerp(dest.offset,f),zoom+(dest.zoom-zoom)*f);
      if(x>=1)transition=null;
    }
    controls.update();
    if(dirty&&atlas){
      camera.updateMatrixWorld();
      const heading=vec(nx,0,nz).transformDirection(camera.matrixWorldInverse);
      $('.north svg').style.transform='rotate('+Math.atan2(heading.x,heading.y)+'rad)';
    }
    model.animate(reduced?1:now/1000,night);
    renderer.render(scene,camera);
    if(dirty)placeMarks();
    latest=now;dirty=false;
  }
  function setup(){
    renderer=new T.WebGLRenderer({canvas:cv,antialias:!lite,alpha:false,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(lite?1:1.75,window.devicePixelRatio||1));
    renderer.shadowMap.enabled=!lite;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    sun.castShadow=!lite;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0002;sun.shadow.normalBias=.8;
    Object.assign(sun.shadow.camera,{left:-1030,right:1030,bottom:-920,top:920,near:10,far:2600});
    sun.shadow.camera.updateProjectionMatrix();
    controls=new OrbitControls(camera,cv);
    controls.enableDamping=!reduced;controls.dampingFactor=.14;controls.maxPolarAngle=Math.PI*.465;controls.minPolarAngle=.02;
    controls.screenSpacePanning=false;controls.zoomToCursor=true;controls.autoRotate=false;
    controls.addEventListener('start',()=>transition=null);
    controls.addEventListener('change',()=>dirty=true);
    marking=new T.Mesh(new T.RingGeometry(.94,1,64).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#ffc250',side:T.DoubleSide}));
    marking.visible=false;scene.add(marking);
    const ray=new T.Raycaster(),pt=new T.Vector2();
    let down=null;
    on(cv,'pointerdown',e=>{down=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY}:null;});
    on(cv,'pointercancel',()=>down=null);
    on(cv,'pointerup',e=>{
      const press=down;down=null;
      if(!press||Math.hypot(e.clientX-press.x,e.clientY-press.y)>5)return;
      const rect=cv.getBoundingClientRect();
      pt.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
      ray.setFromCamera(pt,camera);
      const hit=ray.intersectObjects(model.group.children,false).find(h=>h.object.userData.pick||h.object.userData.assets?.[h.instanceId]);
      const asset=hit&&(hit.object.userData.pick||hit.object.userData.assets[hit.instanceId]);
      if(asset&&asset===key&&!$('.action').hidden)$('.action').click();
      else if(asset||key!=='whole')focus(asset);
    });
    on(cv,'webglcontextlost',()=>{if(!run)return;fallback();choices();focus(key,true);});
    observer=new ResizeObserver(resize);observer.observe(cv);
  }
  opened={close};on(dialog,'cancel',e=>{e.preventDefault();close();});
  on($('.close'),'click',close);on(list,'change',()=>focus(list.value));
  on($('.reset'),'click',()=>focus('whole'));on($('.light'),'click',()=>{night=!night;illuminate();});
  on($('.north'),'click',()=>focus('whole',false,true));
  on($('.labels-toggle'),'click',()=>{showLabels=!showLabels;labels.hidden=!showLabels;$('.labels-toggle').setAttribute('aria-pressed',String(showLabels));dirty=true;});
  on(dialog,'keydown',e=>{if(e.key==='Home'&&e.target!==list){e.preventDefault();focus('whole');}});
  try{
    illuminate();
    // Avoid creating a renderer when the graphics API is unavailable.
    if(cv.getContext('webgl2',{antialias:!lite,powerPreference:'low-power'}))setup();
    update();
    if(renderer)resize();
    if(o.asset)focus(o.asset,true);
    if(renderer)draw(performance.now());
    refresh=setInterval(update,3000);
  }catch(error){close();throw error;}
  return opened;
}
