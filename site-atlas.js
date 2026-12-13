// One rigid transformation per site. No folding, row snapping or diameter inflation.
import { SITES, inPoly } from './site-fit.js';
import { SITES as mapped } from './sites.js';
import { contexts } from './site-footprints.js?v=1';
import { makeLinks } from './atlas-links.js?v=1';
import { coastSources } from './site-sources-coast.js?v=1';
import { otherSources } from './site-sources-other.js?v=1';
import { settings, references } from './site-expansion.js';
export const evidence={...references,...coastSources,...otherSources};
// Approximate registration of map into trace coordinates. Translation is the
// best trimmed nearest-centre match after undoing each source north rotation.
// These align contextual outlines and sheds only. No tank centre is adjusted.
const offset={PLM:[-57,-20],SBY:[-2,23],UPG:[6,-20],BIK:[-1,-7],VPK:[-53,16]};
const cache=new Map();
function northUp(s,[x,y]) {
  const [a,b]=s.n,n=Math.hypot(a,b);
  return [(-b*x+a*y)/n,(-a*x-b*y)/n];
}
function bounds(p){
  const x=p.map(r=>r[0]),y=p.map(r=>r[1]);
  return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
}
function ring(tanks,margin){
  const p=tanks.flatMap(k=>Array.from({length:10},(_,j)=>[k.x+(k.r+margin)*Math.cos(j*Math.PI/5),k.y+(k.r+margin)*Math.sin(j*Math.PI/5)]));
  p.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const half=rows=>{const q=[];for(const z of rows){while(q.length>1){
    const a=q.at(-2),b=q.at(-1);if((b[0]-a[0])*(z[1]-a[1])>(b[1]-a[1])*(z[0]-a[0]))break;q.pop();
  }q.push(z);}q.pop();return q;};return [...half(p),...half(p.reverse())];
}
export function atlasFor(t){
  const id=t.id,C=contexts[id]||settings[id],S=SITES[id],B=mapped[id];
  if(!C||!S||!t.tanks.length)return null;
  const key=id+'|'+t.tanks.map(k=>k.id).join(',')+'|'+t.truck;
  if(cache.has(key))return cache.get(key);
  const local=p=>C.native?p.slice(0,2):northUp(S,p);
  const onMap=p=>{const [x,y]=C.native?p:northUp(B,p),[dx,dy]=offset[id]||[0,0];return [x+dx,y+dy];};
  const raw=t.tanks.map((k,i)=>{
    const c=t.fit?.assign[k.id]?.c;
    const p=c&&!c.est?[c.x,c.y,c.d]:S.t[i];
    if(!p)return {id:k.id,est:true,d:k.diam||20};
    const [x,y]=local(p);
    return {id:k.id,x,y,d:p[2],est:false};
  });
  const edge=C.photoEdge?S.o.map(local):B?.o?.length?B.o.map(onMap):S.o.map(local);
  const pts=raw.filter(k=>!k.est).flatMap(k=>[[k.x-k.d/2,k.y-k.d/2],[k.x+k.d/2,k.y+k.d/2]]);
  const [l,u,r,v]=bounds([...pts,...edge]),[x0,y0,x1,y1]=C.frame;
  const scale=Math.min((x1-x0)/(r-l),(y1-y0)/(v-u));
  const xy=([x,y])=>[(x0+x1)/2+(x-(l+r)/2)*scale,(y0+y1)/2+(y-(u+v)/2)*scale];
  const tanks=raw.filter(k=>!k.est).map(k=>{const [x,y]=xy([k.x,k.y]);return {id:k.id,x,y,r:k.d*scale/2,est:false};});
  const boundary=edge.length>=3?edge.map(xy):ring(tanks,31);
  // Unmatched assets occupy a separate, labeled margin, never a guessed
  // location on the source parcel.
  const extras=raw.filter(k=>k.est);
  const labels=(C.labels||[]).map(([x,y,text,angle])=>({x,y,text,angle}));
  if(extras.length){
    const x0=id==='CGK'?1170:125,z=id==='CGK'?178:396;
    labels.push({x:x0,y:z-66,text:'Model only',angle:0});
    extras.forEach((k,i)=>tanks.push({id:k.id,x:x0+(i-(extras.length-1)/2)*95,y:z,r:Math.min(40,k.d*scale/2),est:true}));
  }
  const water=C.sea||[],north=C.native?S.n:[0,-1];
  const roads=C.streets.filter(([,kind])=>kind==='apron'||(id==='MLG'&&kind==='rail'))
    .map(([w,kind,...p])=>({w,kind,pts:Array.from({length:p.length/2},(_,i)=>p.slice(i*2,i*2+2))}));
  // Only aprons describe functional surfaces. Omit decorative sheds and offices.
  const buildings=C.blocks.filter(b=>b[5]==='apron').map(([x,y,w,h,angle,kind])=>({x,y,w,h,angle,kind}));
  const berths=(t.marine||[]).map((name,i)=>{
    const [x,y,len,angle,lx,ly,remote=false]=C.docks[i];
    const modelOnly=id==='VPK'&&i===2;
    const label=modelOnly?name+' · Model only':id==='SBY'?name+(i?' · Timur':' · Barat'):name;
    return {name,label,x,y,len,angle,land:[lx,ly],remote,modelOnly,est:true};
  });
  const bays=[];
  function shed(x,y,w,h,angle,count,est){
    const a=angle*Math.PI/180;
    for(let i=0;i<count;i++){
      const d=(i+.5-count/2)*w;
      bays.push({no:bays.length+1,x:x+d*Math.cos(a),y:y+d*Math.sin(a),w,h,angle,est});
    }
  }
  if(t.truck){
    if(C.shed)shed(...C.shed,t.truck,true);
    else for(const [x,y,l,w,a,n,opt] of S.g||[]){
      const img=opt?.src==='photo',src=img?S:B;
      const [cx,cy]=xy(img?local([x,y]):onMap([x,y]));
      const turn=C.native?0:Math.atan2(src.n[0],-src.n[1])*180/Math.PI;
      shed(cx,cy,l*scale/n,Math.max(w*scale,2.3*l*scale/n),a-turn,n,false);
    }
  }
  const points=[];
  function add(name,title,pos){
    if(!pos)return;
    let [x,y]=pos;const valid=(u,v)=>!water.some(p=>inPoly(u,v,p))&&tanks.every(k=>Math.hypot(u-k.x,v-k.y)>k.r+24)&&bays.every(b=>Math.hypot(u-b.x,v-b.y)>b.h/2+20)&&points.every(p=>Math.hypot(u-p.x,v-p.y)>55);
    if(name!=='gantry'&&!valid(x,y)){
      outer:for(let d=6;d<300;d+=6)for(let j=0;j<20;j++){
        const u=x+d*Math.cos(j*.31416),v=y+d*Math.sin(j*.31416);
        if(u>35&&u<1500&&v>40&&v<845&&valid(u,v)){x=u;y=v;break outer;}
      }
    }
    points.push({key:name,kind:name,title,x,y});
  }
  if(bays.length)add('gantry','Loading gantry',[bays.reduce((s,b)=>s+b.x,0)/bays.length,bays.reduce((s,b)=>s+b.y,0)/bays.length]);
  add('pumps','Pumps',C.pump);add('inlet','Pipeline receipt',C.inlet);
  add('hydrant','Hydrant',C.hydrant);add('pipeout','Pipeline out',C.pipeout);
  if(t.blend)add('blend',t.refinery?'Refinery & blending':'Blending',C.blend);
  add('road',id==='SMB'?'Road receipt (model)':'Road receipt',C.road);
  const source=S.src==='scenario'?'scenario layout':S.src==='photo'?'imagery traces':S.conf==='estimate'?'OpenStreetMap (approximate site)':'OpenStreetMap';
  const A={id,shore:C.shore,title:C.title,setting:C.setting,source,scale,north,boundary,water,roads,buildings,tanks,berths,bays,points,labels,evidence:evidence[id]};
  A.origin=S.src==='scenario'?xy([0,0]):xy([(l+r)/2,(u+v)/2]);
  A.links=makeLinks(A);cache.set(key,A);return A;
}
export function attachAtlas(t,L){
  const A=atlasFor(t);if(!A)return L;
  L.atlas=A;
  for(const {id,x,y,r} of A.tanks) L.tanks[id]={...L.tanks[id],cx:x,cy:y,top:y-r,base:y+r,r};
  const areas=[],zone=(id,label,pts,pad=75)=>{
    if(!pts.length)return;
    const [l,u,r,v]=bounds(pts);areas.push({id,label,box:[l-pad,u-pad,r+pad,v+pad]});
  };
  A.berths.forEach((b,i)=>zone('berth'+i,b.label,[b.land,[b.x,b.y]],b.len*.63));
  const groups=t.bunds||[],half=Math.ceil(groups.length/2);
  for(let i=0;i<2;i++){
    const ids=new Set((i?groups.slice(half):groups.slice(0,half)).flatMap(g=>g.tanks));
    zone('farm'+i,'Tank group '+(i+1),A.tanks.filter(k=>ids.has(k.id)).map(k=>[k.x,k.y]),95);
  }
  for(const p of A.points)zone(p.key,p.title,p.key==='gantry'?A.bays.map(b=>[b.x,b.y]):[[p.x,p.y]],120);
  L.areas=areas;return L;
}


// The same provenance panel is available on both the console and the phone.
export function mapSources(h,t) {
  const a=atlasFor(t);
  if(!a?.evidence)return null;
  const unmapped=a.tanks.filter(k=>k.est).map(k=>k.id);
  const outside=a.tanks.filter(k=>!k.est&&!inPoly(k.x,k.y,a.boundary)).map(k=>k.id);
  const link=([title,url])=>h('a',{key:url,href:url,target:'_blank',rel:'noopener noreferrer',
    style:{color:'inherit',textDecoration:'underline',textUnderlineOffset:3}},title);
  const count=a.tanks.length-unmapped.length;
  return h('details',{key:a.id,'data-map-sources':a.id,
    style:{padding:'9px 14px',color:'var(--ink2)',background:'var(--surf)',fontSize:12,lineHeight:1.55,minWidth:0}},
    h('summary',{style:{cursor:'pointer'}},h('strong',null,a.title),
      ' · '+count+' tank positions from '+a.source+(unmapped.length?' · '+unmapped.length+' model only':'')+
      ' · Features approximate · Sources'),
    h('p',{style:{margin:'7px 0 4px'}},a.evidence.summary),
    h('div',null,'Tank IDs, products and transfers belong to the simulation. Roads, loading lanes and pipes are schematic. Remote berths have a separate port view. The scale applies to the tank group.'),
    unmapped.length?h('div',null,'Dashed violet rings mark tanks without a mapped position ('+unmapped.join(', ')+').'):null,
    outside.length?h('div',null,'The source outline excludes '+outside.join(', ')+'. Their source positions are preserved.'):null,
    h('div',{style:{display:'flex',gap:'4px 16px',flexWrap:'wrap',marginTop:6}},
      ...a.evidence.links.map(link),link(['OpenFreeMap','https://openfreemap.org/']),link(['OpenMapTiles','https://openmaptiles.org/']),link(['© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'])));
}

// A remote berth belongs to the operating roster, but its drawing occupies
// a separate coordinate space. Both yard views must agree on dry land, pipe
// corridors and scenery. Keep the original atlas intact for the port view.
const yards=new WeakMap();
export function yardAtlas(site){
  if(yards.has(site))return yards.get(site);
  const remote=site.berths.filter(b=>b.remote);
  if(!remote.length)return site;
  const ports=new Set(remote.map(b=>'ship:'+b.name));
  const inset=site.water.filter(p=>remote.some(b=>inPoly(b.x,b.y,p)));
  const yard={...site,
    berths:site.berths.filter(b=>!b.remote),
    water:site.water.filter(p=>!inset.includes(p)),
    labels:site.labels.filter(l=>!inset.some(p=>inPoly(l.x,l.y,p))),
    links:site.links.filter(l=>!ports.has(l.from)&&!ports.has(l.to))
  };
  yards.set(site,yard);
  return yard;
}
