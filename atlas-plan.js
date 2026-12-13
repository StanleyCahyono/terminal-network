// Shared plan geometry comes from the site atlas. Every symbol uses plan coordinates.
// Flow bands describe simulated connections, never a surveyed pipeline alignment.
import { PAL, W, H, SANS, textW } from './sch-base.js?v=42';
import { at, laneScale, roadPlan } from './site-roads.js';
import { bayRoutes, feedState } from './site-feeds.js';
import { yardAtlas } from './site-atlas.js?v=1';

const rad = Math.PI / 180;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const path = pts => 'M' + pts.map(p=>p.join(' ')).join('L');
const xy = (x,y,deg=0) => 'translate('+x+' '+y+') rotate('+deg+')';
const keyAction = fn => ({
  role:'button',tabIndex:0,style:{cursor:'pointer'},
  onClick:e=>{ e.stopPropagation();fn(); },
  onKeyDown:e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();fn();} }
});
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const inside = (x,y,p) => {
  let yes=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++) {
    const [u,v]=p[i],[a,b]=p[j];
    if((v>y)!==(b>y)&&x<(a-u)*(y-v)/(b-v)+u)yes=!yes;
  }
  return yes;
};
const lengthTo=(x,y,[a,b],[c,d])=>{
  const s=clamp(((x-a)*(c-a)+(y-b)*(d-b))/((a-c)**2+(b-d)**2||1),0,1);
  return Math.hypot(x-a-(c-a)*s,y-b-(d-b)*s);
};
const hits=(x,y,r,b)=>{
  const a=(b.angle||0)*rad,dx=x-b.x,dy=y-b.y;
  return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<b.w/2+r &&
    Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<b.h/2+r;
};
const scenery = new Map();
function mapGround(h,A,C,dark,lite){
  const K=[], bg=dark?'#12242b':'#e3ebe3', lawn=dark?'#1b3539':'#d3e3d6',
    asphalt=dark?'#354953':'#b7c6ca',edge=dark?'#4c6973':'#94abb1',cyan=dark?'#0d4258':'#a1d5e1';
  const polygon=(id,pts,fill,extra={})=>h('path',{key:id,d:path(pts)+'Z',fill,...extra});
  const stroke=(id,d,col,w,extra={})=>h('path',{key:id,d,fill:'none',stroke:col,strokeWidth:w,strokeLinejoin:'round',...extra});
  const defs=h('defs',{key:'def'},
    h('linearGradient',{id:'at-water-'+A.id,x1:0,y1:0,x2:.75,y2:1},
      h('stop',{offset:'0%',stopColor:dark?'#0c293b':'#7dbbce'}),h('stop',{offset:'100%',stopColor:cyan})),
    h('radialGradient',{id:'at-steel-'+A.id,cx:'.34',cy:'.23',r:'.83'},
      h('stop',{offset:'0%',stopColor:dark?'#586977':'#ffffff'}),h('stop',{offset:'80%',stopColor:dark?'#344550':'#eff2ef'}),h('stop',{offset:'100%',stopColor:dark?'#263641':'#c3cfd3'})),
    h('pattern',{id:'at-point-'+A.id,patternUnits:'userSpaceOnUse',width:25,height:25},
      h('circle',{cx:1.5,cy:1.5,r:.9,fill:C.mute,opacity:.17})),
    h('pattern',{id:'at-wave-'+A.id,patternUnits:'userSpaceOnUse',width:78,height:46,patternTransform:'rotate(-12)'},
      stroke('foam','M6 12h11m5 0h16m-8 21h22m4 0h9',dark?'#98dfef':'#ffffff',1.4,{opacity:dark?.14:.37})),
    h('pattern',{id:'at-hatch-'+A.id,patternUnits:'userSpaceOnUse',width:7,height:7,patternTransform:'rotate(35)'},
      stroke('hatch','M1 0v7',C.warn,2,{opacity:.58})));
  K.push(defs,h('rect',{key:'base',width:W,height:H,fill:bg}),h('rect',{key:'grid',width:W,height:H,fill:'url(#at-point-'+A.id+')'}));
  if(A.boundary.length>2)K.push(polygon('yard',A.boundary,lawn,{stroke:dark?'#335057':'#afc3b5',strokeWidth:8,strokeLinejoin:'round'}));
  A.water.forEach((pts,i)=>{
    K.push(polygon('water'+i,pts,'url(#at-water-'+A.id+')',{stroke:C.waterBd,strokeWidth:5,strokeLinejoin:'round'}));
    if(!lite)K.push(polygon('foam'+i,pts,'url(#at-wave-'+A.id+')'));
    K.push(polygon('bank'+i,pts,'none',{stroke:dark?'#6095a0':'#d7f1f2',strokeWidth:1.7}));
  });
  if(A.boundary.length>2)K.push(polygon('edge',A.boundary,'none',{stroke:C.fence,strokeWidth:1.7,strokeDasharray:'10 4'}));
  // Use the same entrances and turning space as the 3D shed. Outline every
  // road first so the fence and shoulders leave the junctions open.
  const {roads,pads}=roadPlan(A);
  // The approach stops at the unloading slab. Continue the two lane guides
  // across it so the receipt symbol doesn't appear detached from its road.
  const receipt=A.points.find(p=>p.key==='road');
  for(const pass of [0,1,2]){
    if(receipt&&pass<2)K.push(h('rect',{key:'receipt'+pass,transform:xy(receipt.x,receipt.y),
      x:-46,y:-36.5,width:92,height:73,rx:6,fill:pass?C.road:'none',stroke:pass?'none':edge,strokeWidth:2}));
    if(pass<2)pads.forEach(({x,y,angle,w,h:depth},i)=>{
      K.push(h('rect',{key:'apron'+i+':'+pass,transform:xy(x,y,angle),x:-w/2,y:-depth/2,
        width:w,height:depth,rx:3,fill:pass?C.road:'none',stroke:pass?'none':edge,strokeWidth:2}));
    });
    for(const kind of ['drive','apron','street','rail'])roads.forEach((r,i)=>{
      if(r.kind!==kind||!r.pts?.length)return;
      const d=path(r.pts),k='road'+i+':'+pass,w=r.w||16;
      if(kind==='rail'){
        if(!pass)K.push(stroke(k,d,C.pipe,w+2,{strokeDasharray:'2 6'}));
        else K.push(stroke(k,d,pass===1?C.faint:bg,w*(pass===1?.62:.34)));
      }else if(!pass)K.push(stroke(k,d,edge,w+3));
      else if(pass===1)K.push(stroke(k,d,kind==='drive'?C.road:asphalt,w));
      else if(kind==='apron'||(kind!=='drive'&&w>13))K.push(stroke(k,d,kind==='apron'?'#f3c65d':dark?'#d5dfe3':'#ffffff',kind==='apron'?2.4:1.5,{strokeDasharray:kind==='apron'?null:'12 10',opacity:kind==='street'?.85:.59}));
    });
  }
  if(receipt)K.push(stroke('unload','M-16 -29v58M16 -29v58','#ddad61',1,
    {transform:xy(receipt.x,receipt.y),opacity:.7}));
  for(const {group,half} of pads)for(const {no,x,y,w,h:depth,angle} of group){
    const lane=w*.315;
    K.push(h('g',{key:'lane'+no,transform:xy(x,y,angle)},
      h('rect',{x:-w/2,y:-depth/2,width:w,height:depth,fill:C.road,stroke:C.fence,strokeWidth:.8}),
      stroke('tracks','M'+(-lane)+' '+(-half)+'V'+half+'M'+lane+' '+(-half)+'V'+half,'#ddad61',.8,{opacity:.63})));
  }
  for(const [i,b] of A.buildings.entries()) {
    if(b.kind!=='apron')continue;
    const {x,y,w,h:ht,angle}=b;
    K.push(h('g',{key:'b'+i,transform:xy(x,y,angle)},
      h('rect',{x:-w/2,y:-ht/2,width:w,height:ht,fill:asphalt,stroke:edge,strokeWidth:1.2}),
      stroke('taxi','M'+(-w*.4)+' 0h'+(w*.7)+'v'+(ht*.24),'#fce090',1.5,{opacity:.95})));
  }
  // Small groups of foliage soften the off-site background; no invented streets.
  if(!lite) {
    let seed=Array.from(A.id).reduce((a,x)=>a*31+x.charCodeAt(0),0);
    const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
    for(let i=0;i<24;i++){
      const u=rnd()*W,v=rnd()*H;
      for(let j=0;j<5;j++){
        const x=u+(rnd()-.5)*70,y=v+(rnd()-.5)*30,r=rnd()*5+4;
        if(x<r||x>W-r||y<r||y>H-r||inside(x,y,A.boundary)||A.water.some(p=>inside(x,y,p))||
          A.tanks.some(a=>Math.hypot(a.x-x,a.y-y)<a.r+14)||A.buildings.some(a=>hits(x,y,r+10,a))||pads.some(a=>hits(x,y,r+3,a))||
          roads.some(a=>a.pts.some((p,k)=>k&&lengthTo(x,y,p,a.pts[k-1])<r+5+a.w/2)))continue;
        K.push(h('circle',{key:'t'+i+'-'+j,cx:x,cy:y,r,fill:dark?'#285552':'#94ba9e',opacity:.42,stroke:dark?'#173c3e':'#85aa93',strokeWidth:1}));
      }
    }
  }
  return h('g',{key:'surface',pointerEvents:'none'},...K);
}


function flowsAndBerths(h,D,A,C,o,K,port,labels,live,blocked,berths){
  const tankIDs=new Set(A.tanks.map(a=>a.id)),lanes=new Map();
  for(const tr of o.active) {
    const end=tr.berth?'ship:'+tr.berth:tr.node||({'Road receipt':'road','Pipeline receipt':'inlet','Pipeline dispatch':'pipeout','Ship loading':'ship:'+tr.dst,'Rail loading':'rail','Hydrant dispatch':'hydrant','Truck dispatch':'gantry'})[tr.type];
    const src=tankIDs.has(tr.src)?tr.src:end,dst=tankIDs.has(tr.dst)?tr.dst:end;
    for(const id of new Set([src,dst,...(tr.srcs||[]).map(([id])=>id)])){
      if(!id)continue;
      const stop=tr.state==='Paused'||!tr.flow;
      const lane={tr,color:stop?C.pause:D.prod(tr.code).color,stop,reverse:id===dst,selected:o.selIds.includes(tr.id)};
      const last=lanes.get(id);
      if(!last||lane.selected||(!last.selected&&last.stop))lanes.set(id,lane);
      if(tankIDs.has(id))live.set(id,lane);
    }
  }
  // Shared headers can occupy the same pixels. Paint inactive links first
  // so an idle branch cannot cover the active flow selected by the operator.
  const ordered=A.links.map((l,i)=>{
    const name=l.from==='pumps'?l.to:l.from,item=lanes.get(name);
    const order=!item?0:item.stop?1:item.selected?3:2;
    return {i,l,name,item,order};
  }).sort((a,b)=>a.order-b.order);
  for(const {i,l,name,item} of ordered){
    if(name==='gantry'&&A.bays.length)continue; // Individual feeds use the board below.
    if(l.pts.length<2)continue;
    const d=path(l.pts);
    const remote=A.berths.some(b=>b.modelOnly&&name==='ship:'+b.name)||A.tanks.some(k=>k.est&&name===k.id);
    K.push(h('path',{key:'link'+i,d,stroke:C.pipe,strokeWidth:item?6:2.5,opacity:item?.75:.48,strokeDasharray:remote?'5 8':null,strokeLinejoin:'round',fill:'none',pointerEvents:'none'}));
    if(!item)continue;
    const dir=item.reverse===(l.from==='pumps')?1:-1;
    const base={d,strokeLinecap:'round',strokeLinejoin:'round',fill:'none',pointerEvents:'none'};
    K.push(h('path',{...base,key:'move'+i,stroke:item.color,strokeWidth:item.selected?6:4,strokeDasharray:remote?'10 7':null}));
    if(!item.stop&&!o.replay)K.push(h('path',{...base,key:'dash'+i,stroke:'white',strokeWidth:1.9,opacity:.78,strokeDasharray:'6 20',className:dir>0?'at-flow':'at-flow at-reverse'}));
    if(!remote){
      const pairs=l.pts.slice(1).map((p,j)=>[l.pts[j],p]).sort((u,v)=>dist(...v)-dist(...u));
      const [a,b]=pairs[0];
      if(dist(a,b)>45)K.push(h('path',{key:'arrow'+i,d:'M-6 -5L6 0L-6 5Z',fill:item.color,stroke:C.shell,strokeWidth:.85,transform:xy((a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(b[1]-a[1],b[0]-a[0])/rad+(dir<0?180:0)),pointerEvents:'none'}));
    }
  }
  for(const [i,b] of berths.entries()){
    const {x,y,len,angle,name,land,remote}=b;
    const tr=o.active.find(m=>m.berth===name&&m.vessel),vessel=tr?.vessel,col=tr?D.prod(tr.code).color:C.faint;
    const caption=(b.label||name)+(vessel?' · '+vessel:' · Vacant');
    const launch=()=>{
      if(remote&&!o.replay&&o.onSite)o.onSite('ship:'+name);
      else if(!o.replay&&tr?.type==='Ship-to-shore'&&o.on3d)o.on3d(tr.id);
      else if(o.onSite&&!o.replay)o.onSite('ship:'+name);
      else o.onEq?.('MLA-'+(i+1));
    };
    if(remote){
      // A shortcut in the berth's zoom area keeps keyboard and drill-down
      // access without drawing a pier or a fictitious route across the yard.
      port.push(h('g',{key:'berth'+i,...keyAction(launch),'aria-label':'Off-site '+caption,transform:xy(x,y)},
        h('title',null,caption+' · Off-site port'),
        h('rect',{x:-86,y:-18,width:172,height:36,rx:18,fill:C.shell,stroke:C.fence,strokeWidth:1.5}),
        h('circle',{cx:-70,cy:0,r:4,fill:col}),
        h('text',{x:6,y:1,textAnchor:'middle',dominantBaseline:'central',fontSize:15,fontWeight:600,fill:C.txt},name+' · Off-site ↗')));
      blocked.push({x,y,r:85});
      continue;
    }
    // Vessel centre and length come from the same plan geometry as the WebGL view.
    const w=len*.18,side=Math.sign((land[1]-y)*Math.cos(angle*rad)-(land[0]-x)*Math.sin(angle*rad))||1;
    const anchor=[x-Math.sin(angle*rad)*side*w*.92,y+Math.cos(angle*rad)*side*w*.92];
    const pier=path([land,anchor]),hull='M-48 -7 Q-46 -9 -40 -9 H31 Q44 -8 50 0 Q44 8 31 9 H-40 Q-48 8 -48 6Z';
    port.push(h('g',{key:'berth'+i,...keyAction(launch),'aria-label':caption},
      h('title',null,caption+(tr?' · '+D.fmt(tr.flow)+' kL/h':'')),
      h('path',{d:pier,fill:'none',stroke:C.waterBd,strokeWidth:14}),
      h('path',{d:pier,fill:'none',stroke:C.quay,strokeWidth:10}),
      h('path',{d:pier,fill:'none',stroke:col,strokeWidth:2.3}),
      h('g',{transform:xy(x,y,angle)+' scale('+len/100+')'},
        h('rect',{x:-25,y:side*16-3,width:50,height:6,fill:C.quay,stroke:C.waterBd,strokeWidth:1}),
        ...[-33,-15,5,25,35].map(n=>h('circle',{key:n,cx:n,cy:side*16,r:1.75,fill:'#efb759',stroke:C.txt,strokeWidth:.4})),
        h('path',{d:hull,stroke:tr?C.txt:C.waterBd,fill:tr?C.hullFill:'transparent',strokeWidth:tr?.8:1,strokeDasharray:tr?null:'3 3'}),
        vessel&&h('g',null,
          h('rect',{x:-42,y:-7,width:9,height:14,rx:1,fill:'#edf2f6',stroke:'#5b7382',strokeWidth:.75}),
          h('rect',{x:-39,y:-5,width:4,height:10,fill:'#456170'}),
          h('path',{d:'M-30 0H39M2 0V'+(side*15),stroke:col,strokeWidth:2,fill:'none'}),
          ...Array.from({length:7},(_,k)=>h('rect',{key:k,x:-29+k*9,y:-6.5,width:7,height:13,rx:.6,fill:col,opacity:.4,stroke:C.txt,strokeWidth:.3})),
          h('path',{d:'M-29 0H39',stroke:C.shell,strokeWidth:.6})))));
    const ca=Math.cos(angle*rad),sa=Math.sin(angle*rad);
    for(let j=-4;j<=4;j++)blocked.push({x:x+j*len*ca/10,y:y+j*len*sa/10,r:w*.6});
    labels.push({x,y,text:caption,dir:[sa*side,-ca*side],r:w*.6,accent:col,role:'ship',click:launch});
  }
}

function loading(h,D,t,A,C,o,K,blocked,z) {
  if(!A.bays.length)return;
  // replaySite supplies an archived board. Never consult a live board for
  // replay if the caller has no historical snapshot.
  const board=!o.replay||t.tanks.some(k=>k.replay)?D.gantryBoard?.(t):null;
  const slots=new Map(board?.bays.map(b=>[b.bay,b]));
  const feeds=bayRoutes(A).map(({no,pts,pitch})=>{
    const status=feedState(slots.get(no),o.active,o.follow);
    const selected=status.tr&&o.selIds.includes(status.tr.id);
    const order=status.moving?(selected?3:2):status.state==='paused'?1:0;
    return {no,pts,pitch,...status,selected,order};
  });
  // The discharge header is offset from the centre of the pump symbol.
  // Draw its neck and the crossbar even when the icon shrinks on zoom.
  if(feeds.length){
    const pump=A.points.find(p=>p.key==='pumps');
    const ports=feeds.map(f=>f.pts[0]).sort((a,b)=>a[1]-b[1]);
    const neck=path([[pump.x,pump.y],[ports[0][0],pump.y]]);
    K.push(h('path',{key:'outlet',d:neck+path(ports),stroke:C.head,strokeWidth:Math.max(1,2.8*z),
      strokeLinecap:'round',strokeLinejoin:'round',fill:'none',pointerEvents:'none'}));
  }
  // Paint operating branches last. At close range narrow the strokes in
  // plan units so adjacent outlets remain distinguishable around the pump.
  const lines=feeds.sort((a,b)=>a.order-b.order).map(({no,pts,pitch,tr,state,moving,selected})=>{
    const accent=moving?D.prod(tr.code).color:state==='paused'?C.pause:state==='isolated'?C.crit:C.head;
    const width=moving ? Math.min(z*(selected?3.6:3),pitch*(selected ? .96 : .84)) : Math.min(1.7*z,.66*pitch);
    const opacity=moving ? (o.selIds.length&&!selected ? .62 : 1) : (state==='paused' ? .74 : .56);
    const [x,y]=pts.at(-1);
    const line={d:path(pts),fill:'none',strokeLinejoin:'round',strokeLinecap:'round'};
    return h('g',{key:'feed'+no,'data-bay-feed':no,'data-flow':state,pointerEvents:'none'},
      h('path',{...line,stroke:state==='isolated'?C.head:accent,strokeWidth:width,opacity}),
      moving&&!o.replay&&h('path',{...line,className:'at-flow',stroke:'white',opacity:.78,
        strokeWidth:width*.46,strokeDasharray:'4 9'}),
      h('circle',{cx:x,cy:y,r:Math.min(2.4,3*z),stroke:accent,strokeWidth:1.3*z,fill:moving?accent:C.shell}));
  });
  K.push(h('g',{key:'feeds',pointerEvents:'none'},...lines));
  const active=o.active.find(tr=>tr.node==='gantry'&&tr.state!=='Completed')?.id;
  const rows=A.bays.map(a=>{
    const {no,x,y,angle,w,h:len}=a,b=slots.get(no),car=!b?.idle&&!b?.fault&&b?.truck;
    const phase=!b||b.idle?'Idle':b.phase;
    const label='Bay '+no+' · '+(o.replay?'Replay · ':'')+phase+(car?' · '+car.plate:'');
    const click=()=>{if(!o.replay&&(b?.tr||active)&&o.on3d)o.on3d(b?.tr||active,no);else if(!o.replay&&o.onSite)o.onSite('bay:'+no);else o.onEq?.('GTY');};
    const color=b?.fault?C.crit:b?.stopped?C.pause:b?.prod?.color||C.mute;
    const tw=Math.min(w*.7,len*.34),tl=Math.min(len*.9,tw*3.4);
    blocked.push({x,y,r:Math.max(w*.55,len*.44)});
    const numbered=z<.8&&w>=22*z;
    const mark=len/2+Math.max(7*z,2.38*laneScale(A,a));
    if(numbered){
      const [u,v]=at(a,0,mark);
      blocked.push({x:u,y:v,r:8*z});
    }
    return h('g',{key:no,transform:xy(x,y,angle)},
      h('rect',{x:-w*.41,y:-len*.26,width:w*.82,height:len*.53,fill:b?.fault?C.crit:C.shell,opacity:.43}),
      h('path',{d:'M'+(-w*.34)+' '+(-len*.44)+' h'+w*.68+' M'+(-w*.34)+' '+(len*.44)+' h'+w*.68,stroke:'#ddad61',strokeWidth:1.3}),
      car&&h('g',null,
        h('rect',{x:-tw*.5,y:-tl*.49,width:tw,height:tl*.98,rx:tw*.17,fill:'#152a39'}),
        h('rect',{x:-tw*.41,y:-tl*.45,width:tw*.82,height:tl*.66,rx:tw*.3,fill:color,stroke:'#fcffff',strokeWidth:.7}),
        h('rect',{x:-tw*.39,y:tl*.24,width:tw*.78,height:tl*.2,rx:tw*.1,fill:'#f2f6f5'})),
      h('rect',{x:-w*.4,y:-len*.5,width:w*.8,height:2.7,fill:color}),
      numbered&&h('text',{transform:xy(0,mark,-angle),fontWeight:650,fontSize:12*z,textAnchor:'middle',dominantBaseline:'central',
        stroke:C.road,strokeWidth:2*z,paintOrder:'stroke',fill:C.txt,pointerEvents:'none'},String(no)),
      h('rect',{...keyAction(click),x:-w/2,y:-len/2,width:w,height:len,fill:'transparent',
        'aria-label':o.replay?label:label+' · open bay '+no+' in 3D'},h('title',null,label)));
  });
  K.push(h('g',{key:'loading','aria-label':'Truck loading gantry'},...rows));
}

function markers(h,D,t,A,C,o,K,labels,live,blocked,z){
  for(const p of A.points){
    const {key,x,y,title}=p;
    const eq=({pumps:'P-01',gantry:'GTY',blend:'BS-1',inlet:'M-01',pipeout:'PL-OUT',road:'M-01'})[key];
    const open=()=>{if(!o.replay&&o.onSite)o.onSite(key);else if(eq)o.onEq?.(eq);};
    const r=key==='gantry'?3:12*z;
    if(key!=='gantry'){
      const icon=({pumps:'M-6 0A6 6 0 1 1 6 0A6 6 0 1 1 -6 0M-3 -4L4 0L-3 4Z',inlet:'M-8 0H7M2 -5L7 0L2 5',hydrant:'M-7 6V-6M7 6V-6M-7 0H7',road:'M-8 -5H2V4H-8ZM2 -2H6L8 1V4H2M-5 4V6M5 4V6',rail:'M-5 -6V6M5 -6V6M-7 0H7M-7 -5H7M-7 5H7',blend:'M-7 -5L7 5M-7 5L7 -5'})[key]||'M-7 0H7';
      const motor=key==='pumps'&&o.active.some(tr=>tr.flow>0);
      K.push(h('g',{...keyAction(open),key:'pt'+key,'aria-label':title,transform:xy(x,y)+' scale('+z+')'},
        h('title',null,title),h('circle',{r:12,fill:C.shell,stroke:motor?C.ok:C.faint,strokeWidth:1.6}),h('path',{d:icon,fill:'none',stroke:motor?C.ok:C.txt,strokeWidth:1.6,strokeLinejoin:'round'})));
      blocked.push({x,y,r});
    }
    labels.push({x,y,text:title,r,role:'point',click:open});
  }
  const byId=new Map(t.tanks.map(k=>[k.id,k]));
  for(const {id,x,y,r,est} of A.tanks){
    const k=byId.get(id);if(!k)continue;
    const state=D.stock(k),prod=D.prod(k.code),fill=clamp(state.fill,0,1);
    const sel=id===o.selTank,hov=id===o.hover,related=o.related.has(id),running=live.get(id);
    const faded=(o.focus.size>0&&!o.focus.has(id))||(!o.has(k.code)&&k.kind!=='component');
    const val=o.mode==='available'?D.fmt(state.avail):o.mode==='temp'?(k.tempSrc==='unavailable'?'N/A':D.fmt(k.temp,1)+'°'):o.mode==='status'?(k.q==='Released'?'Rel.':k.q==='On hold'?'Hold':'Await.'):Math.round(fill*100)+'%';
    const info=id+' '+prod.label+' · '+D.fmt(k.vol)+' kL · '+Math.round(fill*100)+'% · '+k.q+' · '+D.fmt(state.avail)+' kL available'+(est?' · Estimated position':'');
    const click=()=>o.onTank?.(id),a=keyAction(click),col=prod.color;
    const centre=r>Math.max(12,5+textW(val,14,600)/2)*z,duo=centre&&r>=29*z;
    const fs=Math.min(17*z,2*(r-4*z)/Math.max(1,textW(val,15,600))*15);
    const plainText=(s,dy,size,w)=>h('text',{x:0,y:dy,fontSize:size,fontWeight:w,fill:C.txt,textAnchor:'middle',dominantBaseline:'central',stroke:C.shell,strokeOpacity:.7,strokeWidth:2*z,paintOrder:'stroke'},s);
    const width=Math.max(.75,Math.min(4*z,r*.15)),ring=r+width*.36;
    const children=[
      h('circle',{r:ring+7*z,fill:C.selSoft,stroke:C.sel,strokeWidth:2*z,strokeDasharray:sel?null:'5 3',opacity:sel||related||hov?1:0,pointerEvents:'none'}),
      h('circle',{cx:2*z,cy:3*z,r:ring+1.2,fill:'#071825',opacity:.25}),
      h('circle',{r,fill:'url(#at-steel-'+A.id+')',stroke:C.shellBd,strokeWidth:1.2*z}),
      h('circle',{r:r*.925,fill:col,fillOpacity:.11,stroke:C.shellBd,strokeWidth:.82*z}),
      h('circle',{r:r*.77,fill:'none',stroke:C.mute,strokeDasharray:'1 3',strokeWidth:.7*z}),
      h('circle',{r:r*.66,fill:k.q!=='Released'?'url(#at-hatch-'+A.id+')':C.shell,fillOpacity:k.q!=='Released'?.65:.32}),
      h('path',{d:'M'+(-r*.68)+' '+(-r*.35)+'Q'+(-r*.4)+' '+(-r*.87)+' '+(r*.22)+' '+(-r*.74),fill:'none',stroke:'#fff',strokeOpacity:.35,strokeWidth:1.6*z}),
      est&&h('circle',{r:ring+5*z,fill:'none',stroke:o.theme==='light'?'#7141a8':'#d1adff',strokeWidth:2*z,strokeDasharray:'4 3'}),
      fill>.0001&&h('circle',{r:ring,fill:'none',stroke:col,strokeWidth:width,transform:'rotate(-90)',strokeLinecap:'round',strokeDasharray:(2*Math.PI*ring*fill)+' '+(2*Math.PI*ring),opacity:faded?.45:1}),
      k.q!=='Released'&&h('circle',{r:ring*.88,stroke:C.warn,fill:'none',strokeWidth:1.8*z,strokeDasharray:'3 3'}),
      Number.isFinite(k.hla)&&k.nominal>0&&r>13*z&&h('g',{transform:'rotate('+(k.hla/k.nominal*360-90)+')'},
        h('path',{d:'M'+(ring+1*z)+' 0l'+(5*z)+' '+(-3*z)+'v'+(6*z)+'Z',fill:C.txt}),
        h('path',{d:'M'+(ring-2*z)+' 0h'+(6*z),transform:'rotate(12.6)',stroke:C.crit,strokeWidth:1.8*z})),
      running&&h('circle',{cx:ring*.72,cy:-ring*.72,r:4.8*z,stroke:C.shell,strokeWidth:1.5*z,fill:running.color}),
      duo&&plainText(id,-8*z,Math.min(14.5*z,r*.47),550),
      centre&&plainText(val,duo?8*z:0,fs,660),
      // One stable surface catches taps even if the gauge text changes mid-click.
      h('circle',{r:ring,fill:'transparent',pointerEvents:'all'}),
      h('title',null,info)
    ];
    K.push(h('g',{...a,key:'tank'+id,transform:xy(x,y),'aria-label':info,'aria-pressed':sel,
      onMouseEnter:()=>o.onHover?.(id),onMouseLeave:()=>o.onHover?.(null),style:{cursor:'pointer',opacity:faded?.38:1}},...children));
    blocked.push({x,y,r:r+3*z});
    // Keep label order independent of hover. Repacking while the pointer
    // moves from a shell to its label could activate the adjacent tank.
    if(!duo)labels.push({role:'tank',id,r:r+2*z,x,y,text:(centre?id:id+'  '+val)+(est?' *':''),click,priority:3,accent:sel||hov?C.sel:null,opacity:faded?.37:1});
  }
}

// Place labels in their own screen-space layer. Never move a tank to make room.
function placeLabels(h,A,C,o,items,blocked,K,z){
  const boxes=[],pad=4*z,view=o.view||{x:0,y:0,w:W},vh=view.w*H/W;
  const x0=Math.max(0,view.x),y0=Math.max(0,view.y),x1=Math.min(W,view.x+view.w),y1=Math.min(H,view.y+vh);
  boxes.push([view.x,view.y+vh-97*z,view.x+282*z,view.y+vh]);
  const test=([l,t,r,b])=>l<x0+pad||r>x1-pad||t<y0+pad||b>y1-pad||
    boxes.some(w=>l<w[2]+pad&&r>w[0]-pad&&t<w[3]+pad&&b>w[1]-pad)||
    blocked.some(c=>Math.hypot(c.x-clamp(c.x,l,r),c.y-clamp(c.y,t,b))<c.r+2*z);
  for(const p of A.labels)items.push({...p,role:'context',priority:4,r:0});
  const labels=items.sort((a,b)=>(a.priority??2)-(b.priority??2));
  for(const [i,p] of labels.entries()){
    if(!p.text)continue;
    const {x,y,text,r,role,accent}=p,context=role==='context',tank=role==='tank',ship=role==='ship';
    const size=(context?16.5:tank?14.2:15)*z,w=(textW(text,size,600)+(tank?12:23)*z),ht=size+(tank?6:11)*z;
    const dirs=[...(context?[[0,0]]:[]),...(p.dir?[p.dir]:[]),[0,-1],[0,1],[1,0],[-1,0],[.71,-.71],[-.71,-.71],[.71,.71],[-.71,.71]];
    let found=null;
    for(const gap of [5,18,37,59,83]){
      for(const [dx,dy] of dirs){
        if(dx===0&&dy===0&&gap>5)continue;
        const cx=x+dx*(r+gap*z+w/2),cy=y+dy*(r+gap*z+ht/2);
        const angle=context&&p.angle?p.angle:0,co=Math.abs(Math.cos(angle*rad)),si=Math.abs(Math.sin(angle*rad));
        const u=(w*co+ht*si)/2,v=(ht*co+w*si)/2;
        const box=[cx-u,cy-v,cx+u,cy+v];
        if(test(box))continue;
        boxes.push(box);found={cx,cy,angle,gap};break;
      }
      if(found)break;
    }
    if(!found)continue;
    const {cx,cy,angle,gap}=found;
    const ratio=(r+1)/Math.max(1,Math.hypot(cx-x,cy-y));
    K.push(h('g',{key:tank?'tank-label-'+p.id:'tag'+i,pointerEvents:'none',opacity:p.opacity??1},
      !context&&(gap>5||ship)&&h('line',{x1:x+(cx-x)*ratio,y1:y+(cy-y)*ratio,x2:cx,y2:cy,stroke:accent||C.faint,strokeWidth:1.2*z}),
      h('g',{transform:xy(cx,cy,angle),...(tank?{'data-tank-label':p.id,onMouseEnter:()=>o.onHover?.(p.id),onMouseLeave:()=>o.onHover?.(null)}:{}),...(p.click?{pointerEvents:'visiblePainted',style:{cursor:'pointer'},onClick:e=>{e.stopPropagation();p.click();}}:{})},
      !context&&h('rect',{x:-w/2,y:-ht/2,width:w,height:ht,rx:(tank?4:6)*z,fill:C.shell,fillOpacity:tank?.91:.97,stroke:accent||C.fence,strokeWidth:accent?1.5*z:.65*z}),
      h('text',{y:0,textAnchor:'middle',dominantBaseline:'central',fontWeight:tank?600:550,fontSize:size,fill:context?C.mute:C.txt,stroke:context?C.bg:'none',paintOrder:'stroke',strokeWidth:context?3*z:0},text))));
  }
}

function compass(h,A,C,view,z) {
  const angle=Math.atan2(A.north[0],-A.north[1])/rad;
  const distance=[1,2,5,10,20,25,50,100,200,500,1000].filter(d=>d*A.scale<=148*z).pop()||1;
  const length=distance*A.scale/z;
  return h('g',{key:'scale',transform:xy(view.x+18*z,view.y+view.w*H/W-78*z)+' scale('+z+')',pointerEvents:'none'},
    h('rect',{width:92+length,height:60,rx:10,fill:C.shell,fillOpacity:.94,stroke:C.fence,strokeWidth:.7}),
    h('g',{transform:xy(32,31,angle)},
      h('path',{d:'M0 -18L8 13L0 8L-8 13Z',fill:C.txt}),
      h('path',{d:'M0 -13L5 10L0 6Z',fill:C.shell})),
    h('text',{x:32+23*Math.sin(angle*rad),y:31-23*Math.cos(angle*rad),fill:C.mute,fontSize:11,fontWeight:600,textAnchor:'middle',dominantBaseline:'central'},'N'),
    h('text',{x:70,y:24,fill:C.txt,fontSize:14,fontWeight:600},distance+' m'),
    h('path',{d:'M70 34v7h'+length+'v-7M'+(70+length/2)+' 41v-5',fill:'none',stroke:C.txt,strokeWidth:2.4}));
}

export function renderAtlas(h,D,t,L,o){
  const A=yardAtlas(L.atlas), dark=o.theme!=='light',lite=o.gfx==='light';
  const C={...PAL[dark?'dark':'light'],...(o.contrast==='high'?PAL[dark?'darkHC':'lightHC']:{})};
  const view=o.view||{x:0,y:0,w:W},z=clamp(view.w/W,.25,1.35);
  const K=[],labels=[],port=[],live=new Map(),blocked=[];
  const id=[A.id,dark,lite,o.contrast].join('/');
  if(!scenery.has(id)){
    if(scenery.size>48)scenery.clear();
    scenery.set(id,{h,surface:mapGround(h,A,C,dark,lite)});
  }
  const stored=scenery.get(id);
  K.push(stored.h===h?stored.surface:mapGround(h,A,C,dark,lite));
  K.push(h('style',{key:'css'},'@keyframes atMove{to{stroke-dashoffset:-26}}.at-flow{animation:atMove 1.45s linear infinite}.at-reverse{animation-direction:reverse}[data-motion="off"] .at-flow{animation:none}@media(prefers-reduced-motion:reduce){.at-flow{animation:none}}.at-plan [role=button]:focus-visible{outline:2px solid '+C.sel+';outline-offset:3px}'));
  flowsAndBerths(h,D,A,C,o,K,port,labels,live,blocked,L.atlas.berths);
  K.push(...port);
  loading(h,D,t,A,C,o,K,blocked,z);
  markers(h,D,t,A,C,o,K,labels,live,blocked,z);
  placeLabels(h,A,C,o,labels,blocked,K,z);
  K.push(compass(h,A,C,view,z));
  const style={display:'block',fontFamily:SANS,fontVariantNumeric:'tabular-nums',background:C.bg,...(o.present?{width:'100%',height:'100%'}:{aspectRatio:W+' / '+H})};
  return h('svg',{ref:o.svgRef,className:'at-plan',role:'group','aria-label':'Illustrative operational schematic · Site plan of '+t.name,viewBox:[view.x,view.y,view.w,view.w*H/W].join(' '),width:'100%',style},...K);
}
