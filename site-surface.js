// Illustrative aerial context. Keep every facility point in the shared atlas
// frame. The water is cut away here and rendered by the waterfront module.
import * as T from './vendor/three.module.min.js';

const W=1540, H=890, TAU=Math.PI*2, deg=Math.PI/180;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
import { at, gap, onRoad, projection, roadPlan, blockedSpans, insideZone } from './site-roads.js';
function contains(poly,x,z) {
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [u,w]=poly[i],[p,q]=poly[j];
    if((w>z)!==(q>z)&&x<(p-u)*(z-w)/(q-w)+u)inside=!inside;
  }
  return inside;
}
function rng(id) {
  let i=17771;
  for(const s of id)i=(Math.imul(i,31)+s.charCodeAt())>>>0;
  return ()=>((i=(Math.imul(i,1664525)+1013904223)>>>0)/4294967296);
}

import { yardMaterial } from './photo-materials.js';
// Reparent the static mesh on a roster refresh rather than uploading
// its large canvas textures once per loading phase. Cache is viewer-local.
export function ground(A,site,lite) {
  const last=A.cache?.ground||prepare(site,lite);
  if(A.cache)A.cache.ground=last;
  if(!last.mesh){
    const tex=new T.CanvasTexture(last.albedo);
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=lite?4:16;
    const mesh=new T.Mesh(new T.PlaneGeometry(W,H).rotateX(-Math.PI/2),
      yardMaterial(tex,new T.CanvasTexture(last.mask),5*site.scale,lite,site));
    mesh.name='Terminal ground';
    mesh.position.set(W/2,0,H/2);mesh.receiveShadow=true;
    last.mesh=mesh;
  }
  A.group.add(last.mesh);
  A.tag(null);
  const random=rng(site.id+'structures');
  for(const [x,z,h,shrub] of last.trees)tree(A,x,z,h,shrub,random,lite);
  for(const b of site.buildings){
    if(b.kind==='apron')continue;
    A.local(b.x,b.y,-deg*b.angle,1,()=>hall(A,b,random,lite));
  }
  for(const [x,z,a,size] of last.planes)A.local(x,z,-a,size,()=>airliner(A,lite));
  for(const [x,z,a,size] of last.cars)A.local(x,z,-a,size,()=>car(A,random,lite));
  for(const [x,z,a] of last.lights){
    A.cyl(x,8,z,.28,16,'#7f898b');
    A.cyl(x,1.17,z,.42,2.34,'#545f61');
    A.box(x,.31,z,1.46,.62,1.46,'#acaba0',-a);
    A.cyl(x,1.8,z,.43,.27,'#e0bc49');
    const dx=3*Math.sin(a),dz=-3*Math.cos(a);
    A.pipe([x,15,z],[x+dx,16,z+dz],.21,'#acb9b7');
    A.box(x+dx,16,z+dz,1.36,.44,2.85,'#d7dedb',-a);
    A.lamp?.(x+dx,15.45,z+dz,1.25,'#ffd496');
  }
  for(const {x,z,len,a} of last.fence){
    A.box(x,.7,z,len,1.4,1.4,'#c2bfac',-a);
    if(lite)continue;
    A.box(x,3.2,z,len,.34,.4,'#738782',-a);
    A.box(x+len*.5*Math.cos(a),1.9,z+len*.5*Math.sin(a),.59,3.8,.59,'#70817b',-a);
  }
  return last;
}

function prepare(site,lite) {
  const {boundary,water,buildings,bays,tanks,points}=site;
  const trees=[],lights=[],planes=[],cars=[],fence=[];
  const random=rng(site.id+'ground');
  const scale=lite?1:4, albedo=document.createElement('canvas');
  albedo.width=W*scale;albedo.height=H*scale;
  const mask=document.createElement('canvas');mask.width=W;mask.height=H;
  const mc=mask.getContext('2d');mc.fillRect(0,0,W,H);
  function mark(x,z,w,h,a=0,tone='#f00'){
    mc.save();mc.translate(x,z);mc.rotate(a);mc.fillStyle=tone;mc.fillRect(-w/2,-h/2,w,h);mc.restore();
  }
  const ctx=albedo.getContext('2d');
  ctx.scale(scale,scale);
  ctx.lineCap='butt';ctx.lineJoin='round';
  function path(pts) {
    ctx.beginPath();
    for(const [x,z] of pts)ctx.lineTo(x,z);
  }
  function area(pts,fill) {
    path(pts);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  function line(pts,width,color,dash=[]) {
    path(pts);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();
  }
  function local(x,z,a,fn) {
    ctx.save();ctx.translate(x,z);ctx.rotate(a);fn();ctx.restore();
  }
  function rect(x,z,w,h,fill) {
    ctx.fillStyle=fill;ctx.fillRect(x,z,w,h);
  }
  function circle(x,z,r,fill) {
    ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.fillStyle=fill;ctx.fill();
  }
  function shadow(x,z,w,d,alpha) {
    ctx.save();ctx.translate(x,z);ctx.scale(w,d);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(23,29,26,'+alpha+')');
    g.addColorStop(.52,'rgba(25,31,27,'+alpha*.62+')');
    g.addColorStop(1,'rgba(36,43,40,0)');
    circle(0,0,1,g);ctx.restore();
  }
  function concrete(w,d,tone,step=17) {
    rect(-w/2,-d/2,w,d,tone);
    for(let j=-w/2;j<w/2;j+=step){
      const width=Math.min(step,w/2-j);
      for(let k=-d/2;k<d/2;k+=step) {
        const ht=Math.min(step,d/2-k);
        const hue=random()<.5?'#3c3933':'#f6f5e3';
        rect(j,k,width,ht,hue+(random()<.6?'09':'13'));
      }
      rect(j,-d/2,.48,d,'#474f4d61');
    }
    for(let j=-d/2;j<d/2;j+=step)rect(-w/2,j,w,.48,'#474f4d61');
  }
  const wet=(x,z,pad=0)=>water.some(poly=>contains(poly,x,z)||
    (pad>0&&onRoad([x,z],{pts:poly.concat([poly[0]]),w:0},pad)));
  const hard=(x,z,pad=0)=>tanks.some(t=>(x-t.x)**2+(z-t.y)**2<(t.r+pad)**2);
  const objects=[...buildings,...bays,...points.filter(p=>p.key!=='gantry').map(p=>({...p,
    w:p.key==='road'?88:p.key==='hydrant'?31:48,h:p.key==='road'?60:38
  }))];
  const occupied=(x,z,pad)=>objects.some(b=>gap(b,x,z)<pad);
  const plan=roadPlan(site),{roads,zones,pads:turns}=plan;
  const paved=(x,z,pad)=>zones.some(r=>insideZone(r,x,z,pad));
  const mapped=(site.outside?.blocks||[]).filter(([x,z,w,h])=>x>-w&&x<W+w&&z>-h&&z<H+h)
    .map(([x,y,w,h,a])=>({x,y,w,h,angle:a/deg}));
  const nearBuilding=(x,z,r)=>mapped.some(b=>gap(b,x,z)<r);
  const junction=(r,x,z,pad)=>zones.some(other=>other.road!==r&&insideZone(other,x,z,pad));
  // Large-scale soil variation and a finer, continuous aggregate texture give
  // the same footprints relief both at runway scale and at tank inspection.
  const noise=document.createElement('canvas');noise.width=noise.height=256;
  const nc=noise.getContext('2d'),ng=nc.createImageData(256,256);
  for(let i=0;i<ng.data.length;i+=4){
    const n=clamp((random()+random()+random()-1.5)*100+127,0,255);
    ng.data[i]=ng.data[i+1]=ng.data[i+2]=n;ng.data[i+3]=255;
  }
  nc.putImageData(ng,0,0);
  function grain(pixels,opacity) {
    ctx.save();ctx.globalAlpha=opacity;
    const step=256*pixels;
    for(let x=0;x<W;x+=step)for(let z=0;z<H;z+=step)ctx.drawImage(noise,x,z,step,step);
    ctx.restore();
  }
  rect(0,0,W,H,'#838f6a');
  for(let j=0;j<70;j++){
    const x=random()*W,z=random()*H,w=20+random()*180;
    const g=ctx.createRadialGradient(x,z,0,x,z,w);
    g.addColorStop(0,j%2?'#ac9a6e75':'#2e563f68');g.addColorStop(1,'#85876000');
    circle(x,z,w,g);
  }
  grain(21,.105);grain(4,.09);
  // Taper the grass surface into the surrounding scenery before adding roads
  // and paving. Keeping this paint in the margins avoids four full-frame blends.
  for(const [x,z,u,q] of [[0,0,119,0],[W,0,W-119,0],[0,0,0,119],[0,H,0,H-119]]){
    const g=ctx.createLinearGradient(x,z,u,q);
    g.addColorStop(0,'#838f6af8');g.addColorStop(1,'#838f6a00');
    rect(Math.min(x,u),Math.min(z,q),Math.abs(x-u)||W,Math.abs(z-q)||H,g);
  }
  area(boundary,'#a4a88d');
  const edge=boundary.concat([boundary[0]]);
  line(edge,13,'#8a927c');line(edge,7,'#ccc9b8');line(edge,.9,'#81887c');

  // Use the dominant local tank axis for the gravel and concrete yard pads.
  let sx=0,sy=0;
  for(const t of tanks){
    let nearest,dist=Infinity;
    for(const b of tanks)if(t!==b&&!b.est){
      const d=Math.hypot(t.x-b.x,t.y-b.y);
      if(d<dist){dist=d;nearest=b;}
    }
    if(nearest){const a=Math.atan2(nearest.y-t.y,nearest.x-t.x)*4;sx+=Math.cos(a);sy+=Math.sin(a);}
  }
  const axis=Math.atan2(sy,sx)*.25;
  const pads=tanks.map(t=>({...t,w:2*t.r+clamp(.9*t.r,11,35)}));
  for(const pass of [0,1,2])for(const {x,y:z,w,est} of pads)local(x,z,axis,()=>{
    if(pass===0)mark(x,z,w+10,w+10,axis,'#00f');
    const r=w*.5+(pass===0?5:pass===1?3:0);
    rect(-r,-r,2*r,2*r,pass===0?'#7f8674':pass===1?'#d2cfbe':est?'#b0a69e':'#bcb8a4');
    if(pass===2){
      for(let j=-r+14;j<r-5;j+=14)rect(j,-r,.5,r*2,'#837e6945');
      for(let j=-r+14;j<r-5;j+=14)rect(-r,j,r*2,.5,'#837e6945');
    }
  });
  for(const b of buildings)local(b.x,b.y,deg*b.angle,()=>{
    const air=b.kind==='apron',w=b.w+(air?5:22),d=b.h+(air?5:39);
    mark(b.x,b.y,w,d,deg*b.angle);
    concrete(w,d,air?'#a8aca7':'#a3a49d');
    if(air){
      rect(-w/2+1,-d/2+1,w-2,1.8,'#ebe6c7');
      rect(-w/2+1,d/2-3,w-2,1.8,'#ebe6c7');
    }
  });
  for(const p of points){
    if(p.key==='gantry')continue;
    const w=p.key==='road'?92:p.key==='hydrant'?42:58,d=p.key==='road'?73:47;
    mark(p.x,p.y,w,d);
    local(p.x,p.y,0,()=>{concrete(w,d,'#b2b4a8',15);shadow(0,0,w*.7,d*.78,.54);});
  }
  // Pave the manoeuvring strips along both sides of each complete shed.
  for(const b of turns)local(b.x,b.y,b.angle*deg,()=>{
    mark(b.x,b.y,b.w,b.h,b.angle*deg);
    concrete(b.w,b.h,'#999d99',Math.max(7,b.group[0].w*.5));
    for(const side of [-1,1]){
      if(b.ends[side>0?1:0]<b.half+b.turn-.01)continue;
      const z=side*(b.h/2-b.turn/2);
      rect(-b.w/2,z-b.turn/2,b.w,b.turn,'#4c565440');
      for(const bay of b.group){
        const u=(bay.no-b.group[0].no+.5)*bay.w-(b.w-4)*.5;
        for(const tire of [-1,1])rect(u+tire*bay.w*.147-1,z-b.turn/2,2,b.turn,'#242e2e25');
        local(u,z,0,()=>area([[-.37,-3.4],[.37,-3.4],[.37,.7],[1.6,.7],[0,3.3],[-1.6,.7],[-.37,.7]],'#efeada'));
      }
    }
  });
  const surfaces=roads.filter(r=>r.kind!=='rail');
  ctx.lineCap='round';mc.lineCap=mc.lineJoin='round';
  for(const r of surfaces)line(r.pts,r.w+2.4,'#989c91');
  for(const r of surfaces){
    const base={street:'#51575a',apron:'#828786',drive:'#606363',yard:'#686d68'}[r.kind];
    line(r.pts,r.w,base||'#606363');
    mc.beginPath();for(const p of r.pts)mc.lineTo(...p);
    mc.lineWidth=r.w;mc.strokeStyle=r.kind==='apron'?'#f00':'#0f0';mc.stroke();
  }
  ctx.lineCap='butt';
  for(const r of roads){
    const {kind,w,pts}=r;
    if(kind==='rail'){
      line(pts,w+2,'#948b7e');line(pts,w,'#494741',[1.3,2.5]);line(pts,w*.65,'#b0b8b0');
      line(pts,w*.43,'#6d675d');continue;
    }
    const air=kind==='apron',main=kind==='street';
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,q]=pts[i],d=Math.hypot(x-u,z-q),a=Math.atan2(q-z,u-x);
      // Break markings at intersecting carriageways and apron entrances.
      const intervals=blockedSpans(pts[i-1],pts[i],zones,1.3,r).sort((a,b)=>a[0]-b[0]);
      let start=0;
      for(const [stop,next] of [...intervals,[d,d]]){
        const len=stop-start;
        if(len>1)local(x+start*Math.cos(a),z+start*Math.sin(a),a,()=>{
          if(air){
            line([[0,0],[len,0]],3.4,'#464d4f');line([[0,0],[len,0]],1.65,'#e6b746');
          }else if(w>11&&kind!=='drive'&&len>8){
            line([[0,0],[len,0]],main?.57:.43,'#e3decc',[5,7]);
          }
          for(const s of [-1,1]){
            if(kind!=='drive')rect(0,s*w*.436,len,air?1.25:.42,air?'#e7bb54':'#dedecd');
            if(air)continue;
            for(const track of [-1,1])rect(0,s*w*.24+track*w*.079-w*.035,len,w*.07,'#29303021');
            if(main&&w>30)line([[0,s*w*.225],[len,s*w*.225]],.48,'#e6e6d3',[4,6]);
            if(main&&len>103)local(len*(s>0?.65:.35),s*w*.27,s>0?Math.PI:0,()=>{
              area([[-5,-.49],[.8,-.49],[.8,-1.9],[5,0],[.8,1.9],[.8,.49],[-5,.49]],'#e6e5d8');
            });
          }
        });
        start=Math.max(start,next);
      }
      if(!air&&kind!=='drive'&&d>54){
        const count=Math.ceil(d/(main?97:120));
        for(let j=0;j<count;j++){
          const offset=(main?1:-1)*(w/2+3.2);
          for(const shift of [0,-.18,.18,-.32,.32]){
            const f=(j+.5+shift)/count;
            const p=x+(u-x)*f-offset*Math.sin(a),y=z+(q-z)*f+offset*Math.cos(a);
            if(wet(p,y,5)||hard(p,y,6)||occupied(p,y,4)||nearBuilding(p,y,3)||paved(p,y,2.5)||
               lights.some(([a,b])=>Math.hypot(a-p,b-y)<26)||site.links.some(l=>onRoad([p,y],{pts:l.pts,w:4},2)))continue;
            lights.push([p,y,main?a:a+Math.PI]);shadow(p,y,3,3,.72);break;
          }
        }
      }
    }
  }
  // Fit the apron markings to its bearing and to the nearest taxiway.
  for(const b of buildings){
    const {x,y:z,w,h:d}=b,a=b.angle*deg;
    if(b.kind==='apron'){
      const count=Math.max(1,Math.min(3,Math.floor(w/(d*.92))));
      const size=Math.min(w/(count*145),d/155,1.2);
      const near=sign=>{
        const [px,pz]=at(b,0,sign*d*.5);
        let dist=Infinity;
        for(const r of roads)if(r.kind==='apron')for(let j=1;j<r.pts.length;j++){
          const [u,v]=projection(px,pz,r.pts[j-1],r.pts[j]);dist=Math.min(dist,Math.hypot(px-u,pz-v));
        }
        return dist;
      };
      const dir=a+(near(1)<near(-1)?0:Math.PI);
      for(let j=0;j<count;j++){
        const [px,pz]=at(b,(j+.5)*w/count-w*.5,0);
        local(px,pz,dir,()=>{
          rect(-w/count*.45,-d*.42,w/count*.9,1.2,'#ad4a34');
          rect(-w/count*.45,-d*.42,1.2,d*.75,'#ad4a34');
          rect(w/count*.45,-d*.42,1.2,d*.75,'#ad4a34');
          rect(-1,-d*.28,2,d*.78,'#4f504c');
          rect(-.58,-d*.28,1.16,d*.78,'#f3c34b');
          for(let k=0;k<3;k++)rect(-6,-d*(.32-.05*k),12,1,'#f4c859');
          shadow(0,3,55*size,77*size,.32);
        });
        if(!points.some(p=>Math.hypot(p.x-px,p.y-pz)<66*size+25))planes.push([px,pz,dir,size]);
      }
      continue;
    }
    local(x,z,a,()=>{
      shadow(0,0,w*.79,d*1.28,.65);
      for(const s of [-1,1]){
        rect(-w/2-3,s*d/2-2,w+6,4,'#343e3c55');
        for(let u=-w*.45;u<w*.44;u+=12)rect(u,s*d/2-12*(s<0?1:0),.64,12,'#eaebd9');
      }
    });
    for(let j=0;j<Math.floor(w/11)-1;j++){
      for(const s of [-1,1]){
        const [p,q]=at(b,-w*.45+6+12*j,s*(d/2+7));
        if(random()>.39||wet(p,q,6)||hard(p,q,6)||paved(p,q,6)||nearBuilding(p,q,6)||objects.some(o=>o!==b&&gap(o,p,q)<6))continue;
        cars.push([p,q,a,.84]);shadow(p,q,5.8,7,.72);
      }
    }
  }
  for(const r of roads){
    if(r.kind!=='street')continue;
    for(let j=1;j<r.pts.length;j++){
      const [x,z]=r.pts[j-1],[u,q]=r.pts[j],d=Math.hypot(x-u,z-q),a=Math.atan2(q-z,u-x);
      if(d<115)continue;
      const n=Math.floor(d/126);
      for(let i=0;i<n;i++){
        const f=(i+random()*.7+.15)/n,side=random()<.5?1:-1;
        const px=x+(u-x)*f-Math.sin(a)*r.w*.29*side,pz=z+(q-z)*f+Math.cos(a)*r.w*.29*side;
        if(junction(r,px,pz,7)||nearBuilding(px,pz,6)||cars.some(([x,y])=>Math.hypot(px-x,pz-y)<13)||hard(px,pz,8)||occupied(px,pz,8)||wet(px,pz,7)||px<7||px>W-7||pz<7||pz>H-7)continue;
        cars.push([px,pz,a-side*Math.PI/2,Math.min(1.15,r.w/19)]);shadow(px,pz,7.8,7.8,.74);
      }
    }
  }
  // Contact shading remains legible on mobile without shadow maps.
  for(const t of tanks){
    const {x,y:z,r}=t;
    circle(x,z,r+4,'#9d9a8a');circle(x,z,r+3.1,t.est?'#bcabc7':'#d4d2bf');
    const g=ctx.createRadialGradient(x,z,r*.85,x,z,r+10);
    g.addColorStop(0,'#172220cc');g.addColorStop(.44,'#2e35315e');g.addColorStop(1,'#30363300');
    circle(x,z,r+10,g);
    if(t.est){
      ctx.beginPath();ctx.arc(x,z,r+6,0,TAU);ctx.lineWidth=1.75;ctx.setLineDash([4,4]);ctx.strokeStyle='#795595';ctx.stroke();
    }
  }
  for(let j=1;j<edge.length;j++){
    const [x,z]=edge[j-1],[u,q]=edge[j],d=Math.hypot(u-x,q-z);
    const count=Math.max(1,Math.ceil(d/11)),a=Math.atan2(q-z,u-x);
    for(let k=0;k<count;k++){
      const f=(k+.5)/count,px=x+f*(u-x),pz=z+f*(q-z);
      if(wet(px,pz,6)||occupied(px,pz,6)||hard(px,pz,9)||paved(px,pz,6))continue;
      fence.push({x:px,z:pz,len:d/count,a});
    }
  }
  const clear=(x,z,r)=>x>r&&z>r&&x<W-r&&z<H-r&&!contains(boundary,x,z)&&
    !onRoad([x,z],{pts:edge,w:12},r)&&!wet(x,z,r+6)&&!hard(x,z,r+9)&&
    !nearBuilding(x,z,r)&&!occupied(x,z,r+14)&&!paved(x,z,r+1)&&!site.links.some(l=>onRoad([x,z],{pts:l.pts,w:6},r));
  const airport=buildings.some(b=>b.kind==='apron');
  for(let i=0;i<(airport?115:180);i++){
    const x0=random()*W,z0=random()*H;
    if(!clear(x0,z0,3))continue;
    const shrub=i%3===0;
    for(let j=0;j<7;j++){
      const x=x0+(random()-.5)*105,z=z0+(random()-.5)*96;
      const h=shrub?5+random()*8:13+random()*12;
      if(!clear(x,z,h*.51))continue;
      trees.push([x,z,h,shrub]);
      shadow(x,z,h*.84,h*.72,.63);
    }
  }
  grain(1,.105);
  ctx.globalCompositeOperation='destination-out';
  for(const poly of water)area(poly,'#000');
  return {site,lite,albedo,mask,plan,trees,lights,planes,cars,fence};
}

function car(A,rnd,lite){
  const {box,put,pipe}=A;
  const colour=['#edece1','#2c3d47','#bec4c6','#e2dbce','#446377','#842d2c'][Math.floor(rnd()*6)];
  const trim='#172026',steel='#b6bec1',axle=new T.Quaternion().setFromAxisAngle(v(0,0,1),Math.PI/2);
  // Facing -Z. The shell clears the road, with the four tyres touching y=0.
  put('body',colour,v(0,0,0),1,1,1);
  put('glass','#253b48',v(0,0,0),1,1,1);
  put('roof',colour,v(0,0,0),1,1,1);
  box(0,.81,0,3.55,.46,8.86,trim);
  for(const z of [-3.05,3.05])box(0,1.13,z,3.71,1.26,1.7,trim);
  box(0,1.17,-4.97,2.37,.53,.13,trim);
  box(0,1.58,-4.99,2.05,.24,.09,trim);
  for(const s of [-1,1]){
    for(const z of [-3.05,3.05]){
      put('tyre','#14191c',v(s*1.95,.8,z),.8,.55,.8,axle);
      put('post',steel,v(s*2.22,.8,z),.495,.065,.495,axle);
      put('post','#394449',v(s*2.26,.8,z),.39,.04,.39,axle);
      put('post','#78838a',v(s*2.32,.8,z),.14,.045,.14,axle);
      if(!lite){
        for(let j=0;j<4;j++)box(s*2.29,.8,z,.05,.83,.085,steel,new T.Quaternion().setFromAxisAngle(v(1,0,0),j*Math.PI/4));
      }
    }
    box(s*1.52,1.62,-4.938,1.04,.34,.147,trim,-.21*s);
    box(s*1.52,1.62,-5.014,.91,.19,.042,'#f9f7ec',-.21*s);
    box(s*1.62,1.63,4.922,.87,.34,.14,'#a42119',.25*s);
    box(s*2.16,.78,0,.1,.27,4.31,trim);
    pipe([s*1.97,2.15,-2.88],[s*1.59,3.38,-1.29],.098,colour);
    pipe([s*1.99,2.12,.38],[s*1.65,3.46,.38],.13,trim);
    pipe([s*1.94,2.14,3.71],[s*1.58,3.35,2.44],.16,colour);
    box(s*2.18,2.29,-2.14,.58,.23,.36,trim);
    if(lite)continue;
    box(s*2.2,2.36,-2.17,.52,.14,.31,colour);
    box(s*1.62,1.64,4.99,.67,.071,.04,'#e6c8b2',.25*s);
    box(s*2.058,1.62,4.558,.116,.26,.64,'#a42119',-.28*s);
    box(s*2.054,1.62,-4.615,.092,.255,.56,'#dfaa5f',.29*s);
    box(s*1.005,2.28,-2.91,1.41,.044,.052,trim,-.064);
    box(s*2.23,2.28,-1.961,.42,.16,.045,trim);
    box(s*2.02,2.14,.44,.065,.087,6.36,trim);
    for(const z of [-.08,1.97])box(s*2.165,1.83,z,.09,.093,.46,steel);
    box(s*2.183,1.36,.41,.035,1.04,.026,trim);
    box(s*1.75,1.15,-4.849,.38,.19,.14,trim,-.33*s);
  }
  for(const s of [-1,1])box(0,1.29,s*5.013,1.02,.33,.087,'#e0e4dd');
  if(!lite)for(const y of [1.01,1.13,1.6])box(0,y,-5.045,2,.034,.04,steel);
}

function tree(A,x,z,h,shrub,rnd,lite) {
  const angle=rnd()*TAU,wood='#695949';
  function branch(from,to,r){
    const axis=to.clone().sub(from),rot=new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.clone().normalize());
    A.put('branch',wood,from.lerp(to,.5),r,axis.length(),r,rot);
  }
  const palette=['#67854b','#507647','#7b904b','#517345','#779552','#587949'];
  const base=new T.Color(palette[Math.floor(rnd()*palette.length)]);
  const r=h*(shrub?.41:.32),fork=h*(shrub?.08:.3);
  const u=x+Math.cos(angle)*h*.038,q=z+Math.sin(angle)*h*.038;
  if(!shrub){
    branch(v(x,0,z),v(u,fork,q),h*.021);
    branch(v(u,fork-.02*h,q),v(x,h*.69,z),h*.013);
  }
  const count=lite?4:7;
  for(let i=0;i<count;i++){
    const a=angle+i*2.4,top=i===0;
    const offset=top?0:r*(.47+rnd()*.32);
    const px=x+offset*Math.cos(a),pz=z+offset*Math.sin(a);
    const py=h*(top?(shrub?.48:.77):(shrub?.2:.48)+rnd()*.21);
    const w=r*(top?.69:.4+rnd()*.24),d=w*(.76+rnd()*.36);
    const height=shrub?py*1.15:w*(.72+rnd()*.34);
    if(!top&&!shrub){
      const base=v(u,fork,q).lerp(v(x,h*.69,z),.08*(i%4));
      branch(base,v(px,py,pz),h*.009);
    }
    const tint=base.clone().multiplyScalar(top?1.32:.69+rnd()*.49);
    A.put('crown',tint.clone().multiplyScalar(.52),v(px,py,pz),w*.68,height*.7,d*.68,a);
    A.put('leaves',tint,v(px,py,pz),w,height,d,a);
  }
}

function hall(A,b,rnd,lite) {
  const {w,h:d}=b,{box}=A;
  const office=w<102||b.kind==='office';
  const h=clamp(Math.min(w,d)*.39,8,25);
  const walls=office?'#dedacd':'#bac4c2';
  const roof=['#8d999a','#8d9289','#6d8b96','#a2a6a0'][Math.floor(rnd()*4)];
  box(0,h*.5,0,w,h,d,walls);
  box(0,1,0,w+1.2,2,d+1.2,'#6b7776');
  box(0,h,0,w+2.1,1.55,d+2.1,roof);
  box(0,h-.93,0,w+1.93,.91,d+2,'#3d5963');
  if(office){
    for(const s of [-1,1]){
      for(const y of [.31,.74]){
        box(0,h*y,s*d*.5,w*.94,h*.23,.85,'#425f68');
        if(!lite)for(let j=6;j<w;j+=8)box(j-w/2,h*y,s*(d*.5+.5),.7,h*.23,.48,walls);
      }
    }
  }else{
    for(const s of [-1,1]){
      const n=Math.max(1,Math.floor(w/20));
      for(let j=0;j<n;j++){
        const x=(j+.5)*w/n-w/2;
        box(x,h*.37,s*d/2,13,h*.68,1.55,'#34505e');
        box(x,h*.34,s*(d/2+.76),11,h*.6,.4,'#8b9491');
        if(!lite){
          box(x,h*.81,s*(d/2+.45),14,.5,3,'#64747a');
          for(const f of [-1,1])box(x+f*6.5,1.71,s*(d/2+1.4),.65,3.4,.75,'#eab354');
        }
      }
    }
    for(let u=3;u<w;u+=lite?12:6)box(u-w*.5,h+.86,0,.52,.44,d+1.34,'#b7bfbc');
    box(0,h+1.1,0,w+2.1,1,1.4,'#c7d0cf');
    for(const s of [-1,1]){
      box(s*w/2,h*.71,0,.75,h*.19,d*.76,'#50656e');
      box(0,h+1.05,s*d*.26,w*.78,.6,2.15,'#d7e0dc');
    }
  }
  const units=Math.max(1,Math.floor(w/42));
  for(let i=0;i<units;i++){
    const u=(i+.5)*w/units-w/2;
    box(u,h+1.95,-d*.13,9,2.7,5.2,'#c1c8c6');
    if(!lite)for(const dx of [-2,2])A.cyl(u+dx,h+3.36,-d*.13,1.62,.23,'#627579');
  }
  A.lamp?.(0,h*.8,d/2+1,1,'#ffe4b2');
}

function airliner(A,lite){
  const {box,put}=A;
  const ice='#e6edea', wing='#c6d1d4',navy='#185574';
  put('dome',ice,v(0,12,0),7,7.05,61);
  put('dome','#274454',v(0,14.4,-51),4.06,2,4.81);
  const horizontal=new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI*.5);
  for(const s of [-1,1]){
    box(s*23,10,3,42,2.4,14,wing,-s*.41);
    box(s*47,10.6,13,29,1.8,8,wing,-s*.39);
    box(s*60,12.7,18,1.1,5.4,6.7,navy,-s*.18);
    box(s*12,13,47,25,1.54,6.2,wing,-s*.45);
    put('drum',navy,v(s*20,7,-6),4.6,16,4.6,horizontal);
    put('drum','#8a9aa0',v(s*20,7,-14),4.67,.92,4.67,horizontal);
    put('drum','#25343f',v(s*20,7,-14.57),3.8,.56,3.8,horizontal);
    box(s*7,3.62,5,3.5,7.4,5.2,'#23343b');
    if(!lite)for(let i=-39;i<37;i+=4){
      box(s*Math.sqrt(1-(i/61)**2)*6.8,13.6,i,.67,1.2,1.46,'#395361');
    }
  }
  box(0,21,45,2.6,13,12,navy);box(0,29,49,2.3,7,8,navy);
  box(0,3,-37,2,6,4,'#222c32');
  A.lamp?.(0,17.5,8,.85,'#f55434');
}
