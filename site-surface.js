// Illustrative aerial context. Keep every facility point in the shared atlas
// frame. The water is cut away here and rendered by the waterfront module.
import * as T from './vendor/three.module.min.js';

const W=1540, H=890, TAU=Math.PI*2, deg=Math.PI/180;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const spin=(x,y,rad)=>[x*Math.cos(rad)-y*Math.sin(rad),x*Math.sin(rad)+y*Math.cos(rad)];
function at(b,u,w) {
  const [dx,dz]=spin(u,w,(b.angle||0)*deg);
  return [b.x+dx,b.y+dz];
}
function gap(b,x,z) {
  const [u,w]=spin(x-b.x,z-b.y,-(b.angle||0)*deg);
  return Math.hypot(Math.max(0,Math.abs(u)-b.w/2),Math.max(0,Math.abs(w)-b.h/2));
}
function projection(x,z,[ax,az],[bx,bz]) {
  const dx=bx-ax,dz=bz-az;
  const f=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);
  return [ax+f*dx,az+f*dz];
}
function onRoad([x,z],r,pad) {
  for(let j=1;j<r.pts.length;j++){
    const [u,w]=projection(x,z,r.pts[j-1],r.pts[j]);
    if((x-u)**2+(z-w)**2<(r.w*.5+pad)**2)return true;
  }
  return false;
}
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

// Build the static set once. The only canvas retained is the last open
// site's albedo. The live simulation may rebuild the equipment frequently.
let last;
import { photoPavement } from './photo-materials.js';
import { pavement } from './fluid3d.js';
export function ground(A,site,lite) {
  if(!last||last.site!==site||last.lite!==lite)last=prepare(site,lite);
  const tex=new T.CanvasTexture(last.albedo);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=lite?4:16;
  const mesh=new T.Mesh(new T.PlaneGeometry(W,H).rotateX(-Math.PI/2),
    photoPavement(pavement(new T.MeshStandardMaterial({map:tex,roughness:.96,metalness:0,alphaTest:.46}),5*site.scale),5*site.scale));
  mesh.name='Terminal ground';
  mesh.position.set(W/2,0,H/2);
  mesh.receiveShadow=true;
  A.group.add(mesh);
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
    A.cyl(x,8,z,.49,16,'#728080');
    const dx=3*Math.sin(a),dz=-3*Math.cos(a);
    A.pipe([x,15,z],[x+dx,16,z+dz],.4,'#acb9b7');
    A.box(x+dx,16,z+dz,1.6,.72,3,'#d7dedb',-a);
    A.lamp?.(x+dx,15.45,z+dz,1.25,'#ffd496');
  }
  for(const {x,z,len,a} of last.fence){
    A.box(x,.7,z,len,1.4,1.4,'#c2bfac',-a);
    if(lite)continue;
    A.box(x,3.2,z,len,.34,.4,'#738782',-a);
    A.box(x+len*.5*Math.cos(a),1.9,z+len*.5*Math.sin(a),.59,3.8,.59,'#70817b',-a);
  }
}

function prepare(site,lite) {
  const {boundary,water,buildings,bays,tanks,points}=site;
  const trees=[],lights=[],planes=[],cars=[],fence=[];
  const random=rng(site.id+'ground');
  const scale=lite?1:4, albedo=document.createElement('canvas');
  albedo.width=W*scale;albedo.height=H*scale;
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
  const roads=site.roads.map(r=>{
    const pts=r.pts.map(p=>[...p]);
    for(const i of [0,pts.length-1]){
      const [x,z]=pts[i],[p,q]=pts[i?i-1:1];
      const dx=x-p,dz=z-q;
      if(x<10||z<10||x>W-10||z>H-10){
        const s=(Math.max(12,r.w*.32))/Math.max(.001,Math.hypot(dx,dz));
        pts[i]=[x+dx*s,z+dz*s];
      }
    }
    return {...r,pts};
  });
  const paved=(x,z,pad)=>roads.some(r=>onRoad([x,z],r,pad));
  const connectors=[];
  function access([x,z],width,maxDistance){
    if(paved(x,z,1)||wet(x,z)||hard(x,z,5))return;
    // Project onto each road and keep the nearest approach with clear ground.
    const candidates=[];
    for(const r of roads){
      if(r.kind==='rail'||r.kind==='apron')continue;
      for(let i=1;i<r.pts.length;i++){
        const [u,w]=projection(x,z,r.pts[i-1],r.pts[i]);
        const distance=Math.hypot(x-u,z-w);
        if(distance<maxDistance)candidates.push([u,w,distance]);
      }
    }
    for(const [u,w,distance] of candidates.sort((a,b)=>a[2]-b[2])){
      let ok=true;
      for(let d=0;d<distance;d+=7){
        const f=d/distance,p=x+(u-x)*f,q=z+(w-z)*f;
        if(wet(p,q,width/2)||hard(p,q,width/2+2)||buildings.some(b=>gap(b,p,q)<width/2)){ok=false;break;}
      }
      if(ok){connectors.push({kind:'drive',w:width,pts:[[x,z],[u,w]]});return;}
    }
  }
  for(const b of buildings)if(b.kind!=='apron'){
    const a=at(b,0,b.h/2+10),c=at(b,0,-b.h/2-10);
    access(a,10,130);access(c,10,135);
  }
  const service=points.find(p=>p.key==='road');
  if(service)access([service.x,service.y],14,205);
  // One access per shed, rather than spurs for each bay.
  const groups=[];
  for(const b of bays){
    let curr=groups.at(-1),prev=curr?.at(-1);
    if(!prev||prev.angle!==b.angle||Math.hypot(prev.x-b.x,prev.y-b.y)>b.w*1.2)groups.push(curr=[]);
    curr.push(b);
  }
  for(const group of groups){
    const b=group[Math.floor(group.length/2)];
    const u=group.length%2?0:-b.w/2;
    for(const sign of [-1,1])access(at(b,u,sign*b.h*.6),clamp(b.w,11,17),230);
  }
  roads.unshift(...connectors);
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
    const r=w*.5+(pass===0?5:pass===1?3:0);
    rect(-r,-r,2*r,2*r,pass===0?'#7f8674':pass===1?'#d2cfbe':est?'#b0a69e':'#bcb8a4');
    if(pass===2){
      for(let j=-r+14;j<r-5;j+=14)rect(j,-r,.5,r*2,'#837e6945');
      for(let j=-r+14;j<r-5;j+=14)rect(-r,j,r*2,.5,'#837e6945');
    }
  });
  for(const b of buildings)local(b.x,b.y,deg*b.angle,()=>{
    const air=b.kind==='apron',w=b.w+(air?5:22),d=b.h+(air?5:39);
    concrete(w,d,air?'#a8aca7':'#a3a49d');
    if(air){
      rect(-w/2+1,-d/2+1,w-2,1.8,'#ebe6c7');
      rect(-w/2+1,d/2-3,w-2,1.8,'#ebe6c7');
    }
  });
  for(const p of points){
    if(p.key==='gantry')continue;
    const w=p.key==='road'?92:p.key==='hydrant'?42:58,d=p.key==='road'?73:47;
    local(p.x,p.y,0,()=>{concrete(w,d,'#b2b4a8',15);shadow(0,0,w*.7,d*.78,.54);});
  }
  // Gantry approaches and stripes share the physical lane transform.
  const surfaces=roads.filter(r=>r.kind!=='rail');
  for(const r of surfaces){
    line(r.pts,r.w+7,'#74776097');
    line(r.pts,r.w+4,r.kind==='apron'?'#adb0a2':'#c3c3af');
  }
  for(const r of surfaces){
    const base=r.kind==='street'?'#52585a':r.kind==='apron'?'#7f8481':'#686d68';
    line(r.pts,r.w,base);line(r.pts,r.w*.9,'#a2a8a412');
  }
  for(const r of roads){
    const {kind,w,pts}=r;
    if(kind==='rail'){
      line(pts,w+2,'#948b7e');line(pts,w,'#494741',[1.3,2.5]);line(pts,w*.65,'#b0b8b0');
      line(pts,w*.43,'#6d675d');continue;
    }
    const air=kind==='apron',main=kind==='street';
    if(air){
      line(pts,w*.98,'#b6b4ac73',[.72,15.6]);
      line(pts,3.4,'#464d4f');line(pts,1.85,'#e6b746');
    }else if(w>11&&kind!=='drive'){
      line(pts,main?.96:.78,'#e4dfc5',[6,6]);
    }
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[u,q]=pts[i],d=Math.hypot(x-u,z-q),a=Math.atan2(q-z,u-x);
      local(x,z,a,()=>{
        for(const s of [-1,1]){
          rect(0,s*w*.436,d,air?1.25:.68,air?'#e7bb54':'#e1e4d2');
          if(air){rect(0,s*w*.396,d,1,'#efc463');continue;}
          rect(0,s*w*.22-w*.09,d,w*.17,'#29303025');
          if(main&&w>30)line([[0,s*w*.225],[d,s*w*.225]],.74,'#e6e6d3',[4,6]);
          if(!main||d<124)continue;
          const dist=d*(s>0?.62:.29);
          local(dist,s*w*.28,s>0?Math.PI:0,()=>{
            area([[-6,-.68],[1,-.68],[1,-2.3],[7,0],[1,2.3],[1,.68],[-6,.68]],'#e6e5d8');
          });
        }
        if(main&&d>195){
          const along=d*.4;
          for(let j=-w*.4;j<w*.4;j+=2.6)rect(along,j,6,1.26,'#dadccb');
        }
      });
      if(!air&&kind!=='drive'&&d>54){
        const count=Math.ceil(d/(main?97:120));
        for(let j=0;j<count;j++){
          const f=(j+.5)/count,offset=(main?1:-1)*(w/2+3.2);
          const p=x+(u-x)*f-offset*Math.sin(a),y=z+(q-z)*f+offset*Math.cos(a);
          if(wet(p,y,5)||hard(p,y,6)||occupied(p,y,4))continue;
          lights.push([p,y,main?a:a+Math.PI]);
          shadow(p,y,3,3,.72);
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
        if(random()>.39||wet(p,q,6)||hard(p,q,6)||paved(p,q,4)||objects.some(o=>o!==b&&gap(o,p,q)<6))continue;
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
        if(hard(px,pz,8)||occupied(px,pz,8)||wet(px,pz,7)||px<7||px>W-7||pz<7||pz>H-7)continue;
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
  for(const l of site.links){
    if(tanks.find(t=>t.id===l.from)?.est||site.berths.find(b=>'ship:'+b.name===l.from)?.remote)continue;
    line(l.pts,3,'#30393836');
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
    !occupied(x,z,r+14)&&!paved(x,z,r+1)&&!site.links.some(l=>onRoad([x,z],{pts:l.pts,w:6},r));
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
  return {site,lite,albedo,trees,lights,planes,cars,fence};
}

function car(A,rnd,lite){
  const {box}=A;
  const colour=['#dbdeda','#334752','#c2c7cb','#f2e9d8','#556e77','#a55740'][Math.floor(rnd()*6)];
  box(0,.82,0,4.6,1.64,9.8,'#2b3639');
  box(0,1.69,0,4.8,1.36,10,colour);
  box(0,2.7,.43,4.25,1.4,6.3,'#304550');
  box(0,3.44,.6,4.2,.28,4.92,colour);
  if(lite)return;
  for(const s of [-1,1]){
    box(1.66*s,1.88,-5,.77,.5,.2,'#fff6c3');
    box(1.66*s,1.78,5,.84,.56,.2,'#ac3522');
  }
}

function tree(A,x,z,h,shrub,rnd,lite) {
  const angle=rnd()*TAU;
  const palette=['#4f6745','#3c614a','#71824b','#54764d','#72854e','#416443'];
  const colour=()=>palette[Math.floor(rnd()*palette.length)];
  const r=h*(shrub?.53:.34),main=colour();
  if(!shrub)A.cyl(x,h*.36,z,.73,h*.73,'#604d3a');
  A.put('crown',main,v(x,h*.63,z),r,h*.40,r,angle);
  if(lite)return;
  if(!shrub)for(let j=0;j<8;j++){
    const az=angle+j*TAU/8;
    A.pipe([x,h*.32,z],[x+r*.71*Math.cos(az),h*.62,z+r*.71*Math.sin(az)],.31,'#5d5040');
  }
  for(let i=0;i<5;i++){
    const a=angle+i*TAU/5,rr=r*(.54+rnd()*.21);
    A.put('crown',i===1?main:colour(),v(x+r*.56*Math.cos(a),h*(.44+rnd()*.26),z+r*.56*Math.sin(a)),rr,rr*1.18,rr,a);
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
