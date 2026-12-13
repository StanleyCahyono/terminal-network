// Approximate scenery outside the mapped footprint. Keep this layer separate
// from the operating model: nothing beyond the map is selectable or inventoried.
import * as T from './vendor/three.module.min.js';
import { W, H, hashS } from './sch-base.js?v=42';
import { yardMaterial } from './photo-materials.js';
import { roadPlan, blockedSpans, projection, onRoad } from './site-roads.js';
import { inPoly } from './site-fit.js';

export function coastalExtent(site) {
  // Continue the actual silhouette at the map seam, never extrude a water
  // inset (remote port). Bracket the Musi and Komering with a far bank.
  const a=site.water, F=14200;
  if(!a.length)return a;
  const [p,q]=a;
  if(site.shore)return [p.map(([x,z])=>[
    x===0?(site.id==='BJM'?-380:-F):x===W?F:x,
    z===0?-F:z===H?F:z
  ])];
  switch(site.id){
    case 'SBY':return [[[-F,-F],[F,-F],[F,188],[2640,155],...p.slice(2),[-1100,352],[-F,260]]];
    case 'UPG':return [[[-F,-F],[F,-F],[F,50],...p.slice(2),[-105,F],[-F,F]]];
    case 'BIK':return [[[-F,410],[-1400,390],...p.slice(0,-2),[3800,610],[F,812],[F,F],[-F,F]]];
    case 'SMB':return [
      [[-F,-F],[290,-F],[230,-920],...p.slice(1),[-720,332],[-F,419]],
      [[-F,439],[-720,462],...q.slice(0,-2),[1900,-94],[2870,-1200],[4400,-F],[F,-F],[F,F],[-F,F]]
    ];
    case 'PLJ':return [[[-F,-505],[-2100,-384],[-710,-497],[430,-421],[1630,-399],[2740,-512],[F,-1000],[F,24],[2817,101],[1920,218],[1811,422],[1735,762],[1865,1418],[1790,2220],[1450,F],[990,F],[1352,2220],[1490,1500],...p.slice(3),[-720,187],[-2400,141],[-F,-72]]];
    case 'PNJ':return [[[-F,-F],[694,-F],[628,-1342],...p.slice(1,-1),[40,1710],[-1150,F],[-F,F]]];
    case 'VPK':return [[[-F,-F],[F,-F],[F,3650],[2140,1998],[1990,1280],[1550,1284],[1514,1128],[1210,1100],...p.slice(3),[-1250,180],[-F,290]]];
    default:return a;
  }
}

const cx=W/2,cz=H/2,half=3072;
const inFrame=(x,z,r=0)=>x>-r&&x<W+r&&z>-r&&z<H+r;
function randomFor(seed){
  let n=hashS(seed)>>>0;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
function bounds(x,z,w,d,a){
  const c=Math.cos(a),s=Math.sin(a);
  return {x,z,c,s,u:w/2,v:d/2,dx:(w*Math.abs(c)+d*Math.abs(s))/2,dz:(w*Math.abs(s)+d*Math.abs(c))/2};
}
function overlaps(a,b){
  const x=a.x-b.x,z=a.z-b.z;
  if(Math.abs(x)>a.dx+b.dx||Math.abs(z)>a.dz+b.dz)return false;
  const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.s*b.c-a.c*b.s);
  return Math.abs(x*a.c+z*a.s)<a.u+b.u*c+b.v*s&&Math.abs(z*a.c-x*a.s)<a.v+b.v*c+b.u*s&&
    Math.abs(x*b.c+z*b.s)<b.u+a.u*c+a.v*s&&Math.abs(z*b.c-x*b.s)<b.v+a.v*c+a.u*s;
}
function band([x,z],[u,v],w){
  return bounds((x+u)/2,(z+v)/2,Math.hypot(u-x,v-z)+w,w,Math.atan2(v-z,u-x));
}

// Split mapped centre lines at the same rectangle as the yard. Never let
// an original line reappear just outside the frame after an interior reroute.
const frame=[{x:0,z:H/2,c:1,s:0,d:W,w:H/2,end:0}];
const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function outsidePaths(site){
  const paths=[];
  for(const [w,points,kind] of site.outside?.roads||[]){
    let pts=[];
    const append=p=>{if(!pts.length||dist(pts.at(-1),p)>.01)pts.push(p);};
    const flush=()=>{if(pts.length>1)paths.push({w,pts,kind});pts=[];};
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i],d=dist(p,q);
      if(d<.01)continue;
      const cut=blockedSpans(p,q,frame)[0];
      if(!cut){append(p);append(q);continue;}
      const at=t=>[p[0]+(q[0]-p[0])*t/d,p[1]+(q[1]-p[1])*t/d];
      if(cut[0]>.01){append(p);append(at(cut[0]));}
      flush();
      if(cut[1]<d-.01){append(at(cut[1]));append(q);}
    }
    flush();
  }
  return paths;
}
function compatible(a,b){
  return a===b||(!['rail','apron'].includes(a)&&!['rail','apron'].includes(b));
}

// Only close short gaps facing an existing road. Keep inferred links off
// the parcel and off water, and stop at the first road met along the ray.
function mend(roads,site,water){
  const segments=[];
  for(const r of roads)for(let i=1;i<r.pts.length;i++)
    segments.push({r,p:r.pts[i-1],q:r.pts[i]});
  const interior=roadPlan(site).roads,fade=[];
  const footprints=(site.outside?.blocks||[]).map(([x,z,w,d,a])=>bounds(x,z,w,d,a));
  for(const r of roads)for(const front of [true,false]){
    const [x,z]=front?r.pts[0]:r.pts.at(-1),p=[x,z],q=front?r.pts[1]:r.pts.at(-2);
    const span=dist(p,q);
    if(span<.01)continue;
    const c=(x-q[0])/span,s=(z-q[1])/span;
    const seam=inFrame(x,z,.05);
    if(seam&&interior.some(o=>compatible(r.kind,o.kind)&&onRoad(p,o,1)))continue;
    let best=Infinity,join;
    const rail=r.kind==='rail',limit=rail?168:r.kind==='street'?148:72;
    for(const {r:o,p:u,q:v} of segments){
      if(o===r||!compatible(o.kind,r.kind))continue;
      if(x<Math.min(u[0],v[0])-limit||x>Math.max(u[0],v[0])+limit||
         z<Math.min(u[1],v[1])-limit||z>Math.max(u[1],v[1])+limit)continue;
      const end=projection(x,z,u,v),d=dist(p,end);
      if(d<o.w/2+.7){best=0;break;}
      if(seam||d>limit||r.kind==='apron')continue;
      const dx=v[0]-u[0],dz=v[1]-u[1],det=c*dz-s*dx;
      if(Math.abs(det)>.001){
        const t=((u[0]-x)*dz-(u[1]-z)*dx)/det,f=((u[0]-x)*s-(u[1]-z)*c)/det;
        if(t>0&&t<Math.min(best,limit)&&f>=0&&f<=1&&(!rail||Math.abs(det)<dist(u,v)*.33)){
          best=t;join=[x+t*c,z+t*s];
        }
      }
      const forward=(end[0]-x)*c+(end[1]-z)*s;
      if(forward<d*(rail?.94:.53))continue;
      const score=d+2*(d-forward)+Math.abs(o.w-r.w);
      if(score<best){best=score;join=end;}
    }
    if(best===0)continue;
    const link=join&&band(p,join,r.w);
    const dry=join&&!blockedSpans(p,join,frame).length&&!footprints.some(b=>overlaps(b,link))&&[.25,.5,.75,1].every(t=>
      !water.some(poly=>inPoly(x+t*(join[0]-x),z+t*(join[1]-z),poly)));
    if(dry){
      const pts=[join];
      if(dist(p,join)>34)pts.unshift([x+c*10,z+s*10]);
      if(front)r.pts.unshift(...pts.reverse());else r.pts.push(...pts);
      segments.push({r,p,q:join});
    }else{
      // A truncated trace should dissolve into the neighbourhood texture
      // without a hard painted cap at the source boundary.
      const far=!inFrame(x,z,760);
      const points=front?r.pts:r.pts.slice().reverse();
      const length=points.reduce((d,p,j)=>j?d+dist(p,points[j-1]):0,0);
      const max=Math.min(length*.54,far?190:seam?120:72);
      let len=0;
      for(let j=1;j<points.length&&len<max;j++){
        const a=points[j-1],b=points[j],d=dist(a,b);
        if(d<.01)continue;
        const k=Math.min(d,max-len);
        fade.push({a,b:[a[0]+(b[0]-a[0])*k/d,a[1]+(b[1]-a[1])*k/d],w:r.w+4,
          from:len/max,to:(len+k)/max});
        len+=k;
      }
    }
  }
  return fade;
}

// Continue the hand-traced approaches only as far as a mapped junction.
// Reuse each original path across the entire extent, including its bends.
function streets(site){
  const roads=outsidePaths(site);
  for(const r of roadPlan(site).roads)if(!r.mapped&&!r.access)for(const sign of [1,-1]){
    const [p,q]=sign===1?r.pts:r.pts.slice(-2).reverse(),[x,z]=p;
    if(inFrame(x,z,-3))continue;
    const a=Math.atan2(z-q[1],x-q[0]),c=Math.cos(a),s=Math.sin(a);
    const start=[x-c*20,z-s*20],first=[x+c*15,z+s*15];
    let best=Infinity,join;
    for(const {w,kind,pts} of roads){
      if(!compatible(kind,r.kind))continue;
      for(let i=1;i<pts.length;i++){
        // Stop at the first centreline crossed, avoiding parallel duplicates.
        const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az;
        const det=c*dz-s*dx;
        if(Math.abs(det)>1e-6){
          const t=((ax-x)*dz-(az-z)*dx)/det,f=((ax-x)*s-(az-z)*c)/det;
          if(t>=0&&t<Math.min(best,290)&&f>=0&&f<=1){
            join=[x+t*c,z+t*s];best=t;
          }
        }
        const [px,pz]=projection(...first,pts[i-1],pts[i]);
        if(Math.hypot(first[0]-px,first[1]-pz)<w*.28&&Math.abs(det)<Math.hypot(dx,dz)*.18)best=0;
        const end=projection(x+c*65,z+s*65,pts[i-1],pts[i]);
        const u=end[0]-x,v=end[1]-z,forward=u*c+v*s,lateral=Math.abs(u*s-v*c);
        if(inFrame(...end)||forward<0||forward>290||lateral>forward*.85+w*.5)continue;
        const score=forward+lateral*1.7+Math.abs(r.w-w)*1.5;
        if(score<best){join=end;best=score;}
      }
    }
    if(best<1)continue;
    const pts=join?(best>55?[start,first,join]:[start,join]):[start,[x+c*36,z+s*36]];
    roads.push({kind:r.kind,w:r.w,pts});
  }
  return roads;
}

const plans=new WeakMap();
export function districtPlan(site,water=coastalExtent(site)){
  if(plans.has(site))return plans.get(site);
  const roads=streets(site),fade=mend(roads,site,water),lots=[],trees=[],lights=[],rnd=randomFor(site.id+'district');
  const airport=site.points.some(p=>p.kind==='hydrant'),size=site.scale;
  const strips=[],reserved=[],wet=(x,z)=>water.some(poly=>inPoly(x,z,poly));
  const {exclusion,parcel}=roadPlan(site);
  // The farm polygon covers the tanks only. Reserve the rest of each
  // reconstructed yard too, so a house cannot appear beside a loading lane.
  if(parcel)reserved.push(bounds(parcel.x+parcel.d/2,parcel.z,parcel.d,parcel.w*2,0));
  for(const {x,z,d,c,s,w,end} of exclusion)
    reserved.push(bounds(x+c*d/2,z+s*d/2,d+end*2,2*w,Math.atan2(s,c)));
  for(const t of site.tanks)reserved.push(bounds(t.x,t.y,2*t.r+16,2*t.r+16,0));
  for(const p of site.points)reserved.push(bounds(p.x,p.y,68,55,0));
  for(const [x,z,yaw] of cranes(site.id))reserved.push(bounds(x,z,90,263,yaw));
  for(const path of [site.boundary,...water,...site.links.map(l=>l.pts)]){
    for(let i=1;i<path.length;i++)reserved.push(band(path[i-1],path[i],5));
    if(path===site.boundary)reserved.push(band(path.at(-1),path[0],5));
  }
  for(const road of roads)for(let j=1;j<road.pts.length;j++){
    const p=road.pts[j-1],q=road.pts[j],w=road.w,d=Math.hypot(q[0]-p[0],q[1]-p[1]);
    if(d<.01)continue;
    const c=(q[0]-p[0])/d,s=(q[1]-p[1])/d;
    strips.push({road,p,q,x:p[0],z:p[1],w:w*.5,d,c,s,end:w*.5});
    reserved.push(band(p,q,w+2.4));
  }
  function free(b){
    return Math.abs(b.x-cx)+b.dx<half&&Math.abs(b.z-cz)+b.dz<half&&!wet(b.x,b.z)&&
      !inPoly(b.x,b.z,site.boundary)&&!reserved.some(o=>overlaps(o,b));
  }
  function build(x,z,w,d,a,h,measured){
    if(w<4||d<4||h<1)return;
    if(d>w){[w,d]=[d,w];a+=Math.PI/2;}
    const b=bounds(x,z,w+3,d+3,a);
    if(!free(b))return;
    reserved.push(b);
    const section=w>size*24||d>size*16?'shed':h>size*8?'office':'house';
    lots.push({x,z,w,d,a,h,section,measured});
  }
  for(const b of site.outside?.blocks||[])build(...b,true);
  // Fill gaps in the truncated building sample along real streets. Inferred
  // houses stay outside the frame, never displacing a mapped footprint.
  for(const {x,z,road,d,c,s,w} of strips){
    if(road.kind==='apron'||road.kind==='rail'||d<15*size)continue;
    for(const side of [-1,1])for(let k=10*size;k<d-5*size;k+=size*(14+rnd()*13)){
      if(lots.length>=780||rnd()<(airport?.59:.26))continue;
      const length=size*(8+12*rnd()),depth=size*(6+6*rnd()),off=side*(w+depth*.5+size*(3+3*rnd()));
      const u=x+c*k-s*off,v=z+s*k+c*off;
      if(inFrame(u,v,Math.hypot(length,depth)*.5+3))continue;
      build(u,v,length,depth,Math.atan2(s,c),size*(3.1+3.1*Math.floor(rnd()*1.6)),false);
    }
  }
  for(const {x,z,road,d,c,s,w} of strips){
    if(road.kind!=='street'||d<54)continue;
    const n=Math.ceil(d/97);
    for(let j=0;j<n;j++){
      const t=(j+.5)*d/n,u=x+c*t-s*(w+3.2),v=z+s*t+c*(w+3.2);
      if(inFrame(u,v,16)||Math.hypot(u-cx,v-cz)>1740||!free(bounds(u,v,2,2,0))||
         lights.some(([x,z])=>Math.hypot(u-x,v-z)<32))continue;
      lights.push([u,v,c,s]);reserved.push(bounds(u,v,4,4,0));
    }
  }
  // Vegetation shares the building and road reservations. Keep the same
  // positions across graphics modes and change only the distant detail.
  for(let i=0;i<780;i++){
    const u=cx+(rnd()-.5)*5350,v=cz+(rnd()-.5)*4630;
    for(let j=0;j<4;j++){
      const x=u+(rnd()-.5)*140,z=v+(rnd()-.5)*138,r=(3.8+5*rnd())*Math.min(2.2,size);
      if(inFrame(x,z,r)||!free(bounds(x,z,2.1*r,2.1*r,0)))continue;
      trees.push([x,z,r]);
    }
  }
  const plan={lots,trees,roads,strips,lights,fade};
  plans.set(site,plan);return plan;
}

function groundRing(){
  // An exact opening for the inner canvas keeps both surfaces at grade
  // without an overlap, depth bias or a visible step when looking sideways.
  const positions=[],uv=[],idx=[];
  for(const z of [cz-half,0,H,cz+half])for(const x of [cx-half,0,W,cx+half]){
    positions.push(x,0,z);uv.push(.5+(x-cx)/(2*half),.5-(z-cz)/(2*half));
  }
  for(let i=0;i<11;i++){
    if(i%4===3||i===5)continue;
    idx.push(i,i+4,i+5,i,i+5,i+1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}

function groundMaps(site,water,plan,lite){
  const res=lite?1536:4096,noise=randomFor(site.id+'earth');
  function layer(n,color){
    const cv=document.createElement('canvas');cv.width=cv.height=n;
    const g=cv.getContext('2d');g.fillStyle=color;g.fillRect(0,0,n,n);
    g.scale(n/(half*2),n/(half*2));g.translate(half-cx,half-cz);
    g.lineCap='round';g.lineJoin='round';return g;
  }
  const g=layer(res,'#838f6a'),mask=layer(res/2,'#000');
  const path=(ctx,pts)=>{ctx.beginPath();for(const [x,z] of pts)ctx.lineTo(x,z);};
  function line(ctx,pts,w,color,dash=[]){
    path(ctx,pts);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();
  }
  // World-space noise in yardMaterial continues right across the join.
  for(let i=0;i<440;i++){
    const x=cx+(noise()-.5)*half*2,z=cz+(noise()-.5)*half*2,r=35+noise()*315;
    if(inFrame(x,z,r))continue;
    const grad=g.createRadialGradient(x,z,0,x,z,r);
    grad.addColorStop(0,i%2?'#aa935d54':'#38644e6d');grad.addColorStop(1,'#838f6a00');
    g.fillStyle=grad;g.fillRect(x-r,z-r,r*2,r*2);
  }
  for(const {x,z,w,d,a} of plan.lots){
    g.save();g.translate(x,z);g.rotate(a);g.fillStyle='#776f5559';
    g.fillRect(-w/2-4,-d/2-4,w+8,d+8);g.restore();
  }
  for(const {w,pts} of plan.roads)line(g,pts,w+2.4,'#989c91');
  for(const {kind,w,pts} of plan.roads){
    const color={street:'#51575a',yard:'#686d68',drive:'#606363',apron:'#828786',rail:'#948b7e'}[kind];
    line(g,pts,w,color);line(mask,pts,w,kind==='apron'?'#f00':kind==='rail'?'#00f':'#0f0');
    if(kind==='rail'){
      line(g,pts,w,'#494741',[1.3,2.5]);line(g,pts,.65*w,'#b0b8b0');line(g,pts,.43*w,'#6d675d');
    }
  }
  g.lineCap='butt';
  for(const {road,p,q,d,c,s,w} of plan.strips){
    if(road.kind==='rail'||inFrame(...p,-w)&&inFrame(...q,-w))continue;
    const spans=blockedSpans(p,q,plan.strips,1.3,road).sort((a,b)=>a[0]-b[0]);
    let from=0;
    for(const [to,next] of [...spans,[d,d]]){
      if(to-from>2){
        const lane=(o,width,color,dash)=>line(g,[[p[0]+c*from-s*o,p[1]+s*from+c*o],
          [p[0]+c*to-s*o,p[1]+s*to+c*o]],width,color,dash);
        const air=road.kind==='apron',main=road.kind==='street';
        if(air){lane(0,3.4,'#464d4f');lane(0,1.65,'#e6b746');}
        else if(w>5.5&&road.kind!=='drive'&&to-from>8)lane(0,main?.57:.43,'#e3decc',[5,7]);
        for(const side of [-1,1]){
          if(road.kind!=='drive')lane(side*.872*w,air?1.25:.42,air?'#e7bb54':'#dedecd');
          if(air)continue;
          for(const track of [-1,1])lane(side*.48*w+track*.158*w,w*.14,'#29303021');
          if(main&&w>15)lane(side*.45*w,.48,'#e6e6d3',[4,6]);
        }
      }
      from=Math.max(next,from);
    }
  }
  // Fade both the visible paint and its surface classification. Long roads
  // extending beyond the texture also taper at the district's outer margin.
  for(const [ctx,tone] of [[g,'131,143,106'],[mask,'0,0,0']]){
    ctx.lineCap='round';
    const color=f=>'rgba('+tone+','+(1-f)+')';
    for(const {a,b,w,from,to} of plan.fade){
      const grad=ctx.createLinearGradient(...a,...b);
      grad.addColorStop(0,color(from));grad.addColorStop(1,color(to));
      line(ctx,[a,b],w,grad);
    }
    for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const grad=ctx.createLinearGradient(cx+x*half,cz+z*half,cx+x*(half-300),cz+z*(half-300));
      grad.addColorStop(0,color(0));grad.addColorStop(1,color(1));
      ctx.fillStyle=grad;
      ctx.fillRect(cx-half+(x>0?2*half-300:0),cz-half+(z>0?2*half-300:0),x?300:half*2,z?300:half*2);
    }
  }
  g.fillStyle='#1628193d';
  for(const [x,z,r] of plan.trees){
    g.beginPath();g.ellipse(x,z,r*1.08,r*.88,0,0,2*Math.PI);g.fill();
  }
  g.globalCompositeOperation='destination-out';g.fillStyle='#000';
  for(const poly of water){path(g,poly);g.closePath();g.fill();}
  return {base:g.canvas,mask:mask.canvas};
}

// Four repeating facade strips and a separate ribbed roofing pattern share
// two draw calls for the entire district, independent of the building count.
function cladding(roof){
  const cv=document.createElement('canvas');cv.width=cv.height=roof?256:768;
  const g=cv.getContext('2d'),rnd=randomFor('cladding');
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  if(roof){
    rect(0,0,256,256,'#eeeeee');
    for(let x=0;x<256;x+=8){
      rect(x,0,1.6,256,'#bbbbbb');rect(x+2,0,1,256,'#fff');
    }
    for(let y=0;y<256;y+=64)rect(0,y,256,2,'#b4b4b4');
    for(let i=0;i<430;i++)rect(rnd()*256,rnd()*256,1+rnd()*3,rnd()*16,i%2?'#55555526':'#ffefc92b');
  }else for(let k=0;k<4;k++){
    const y=k*192;
    rect(0,y,768,192,'#efefea');rect(0,y,768,19,'#9c9c98');rect(0,y+19,768,5,'#c9c9c7');
    if(k===0)for(let i=0;i<768;i+=8)rect(i,y,1.5,192,'#66697042');
    rect(0,y+164,768,28,'#a6a6a3');rect(0,y+184,768,8,'#737471');
    for(let j=0;j<4;j++){
      const x=j*192;
      if(k===0&&j%2===1){
        rect(x+12,y+45,168,138,'#5b5c5e');rect(x+19,y+52,154,131,'#acb2b5');
        for(let b=54;b<180;b+=6)rect(x+19,y+b,154,1.4,'#7b8588');
        rect(x+6,y+39,180,9,'#f4f4f0');continue;
      }
      if(k===1&&j===1){
        rect(x+47,y+46,91,140,'#fdfdf7');rect(x+54,y+53,77,133,'#524943');
        rect(x+59,y+60,68,54,'#475e66');rect(x+116,y+127,8,5,'#d3d2b1');continue;
      }
      const h=k===0?39:k===1?72:92,w=k<2?126:175,l=x+(192-w)/2;
      rect(l-4,y+45,w+8,h+10,'#fcfcf4');
      rect(l,y+48,w,h,rnd()>.39?'#475965':'#677985');
      rect(l,y+48,w,h*.28,'#2f3d4999');rect(l+w*.5,y+48,4,h,'#c0c2bc');
      rect(l-5,y+50+h,w+10,7,'#999c99');
    }
  }
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;return map;
}
function buildings(A,site,lots,lite){
  const size=site.scale,random=randomFor(site.id+'facade');
  const batch=()=>({p:[],c:[],uv:[],idx:[]}),walls=batch(),roofs=batch();
  function quad(batch,pts,color,u=1,v0=0,v1=1){
    const i=batch.p.length/3;
    for(const pt of pts){batch.p.push(...pt);batch.c.push(color.r,color.g,color.b);}
    if(pts.length===3){
      batch.uv.push(0,v0,u/2,v1,u,v0);batch.idx.push(i,i+1,i+2);
    }else{
      batch.uv.push(0,v0,u,v0,u,v1,0,v1);batch.idx.push(i,i+1,i+2,i,i+2,i+3);
    }
  }
  const paint=['#ddd6c6','#d1d5cd','#bec8cb','#e2ddcf','#c6c6be','#cebaa7'];
  const tiles=['#995b43','#b37654','#965340','#85716a','#ac6848'];
  const zinc=['#b1b7ba','#8497a0','#b9bab0','#acb5ba','#949a9c'];
  const pick=palette=>new T.Color(palette[Math.floor(random()*palette.length)]);
  for(const {x,z,w,d,a,h,section} of lots){
    const house=section==='house',shed=section==='shed',c=Math.cos(a),s=Math.sin(a);
    const pt=(u,y,v)=>[x+u*c-v*s,y,z+u*s+v*c];
    const wall=pick(paint),roof=pick(house?tiles:zinc),near=Math.hypot(x-cx,z-cz)<1420;
    const levels=shed?1:Math.max(1,Math.min(12,Math.round(h/(3.7*size))));
    const corners=(u,v,y)=>[pt(-u,y,-v),pt(u,y,-v),pt(u,y,v),pt(-u,y,v)];
    for(let level=0;level<levels;level++){
      const bottom=corners(w/2,d/2,level*h/levels),top=corners(w/2,d/2,(level+1)*h/levels);
      for(let i=0;i<4;i++){
        const j=(i+1)%4,len=i%2?d:w;
        const row=shed?0:level?3:house||i%2===0?1:2;
        const repeat=Math.max(.5,Math.round(len/(size*(shed?24:15))*2)*.5);
        quad(walls,[bottom[j],bottom[i],top[i],top[j]],wall,repeat,1-(row+.985)/4,1-(row+.015)/4);
      }
    }
    const eave=Math.min(.46*size,1.1),rise=Math.min(d*(house?.25:.092),size*(house?3.1:4.4));
    const [b0,b1,b2,b3]=corners(w/2+eave,d/2+eave,h);
    const inset=house?d*.33:0;
    const left=pt(-w*.5+inset,h+rise,0),right=pt(w*.5-inset,h+rise,0);
    const repeat=w/(size*6),v=d/(size*12);
    quad(roofs,[b1,b0,left,right],roof,repeat,0,v);
    quad(roofs,[b3,b2,right,left],roof,repeat,0,v);
    quad(roofs,[b1,right,b2],roof,v,0,v);
    quad(roofs,[b3,left,b0],roof,v,0,v);
    if(!near&&lite)continue;
    A.local(x,z,-a,1,()=>{
      A.box(0,.1,0,w+2,.2,d+2,'#a7a79c');
      A.box(0,h+rise,0,w-inset*2+.2,.42,.7,roof);
      if(shed&&near){
        A.box(0,h*.81,d/2+size*.75,w*.94,.34,size*1.6,'#959c9c');
        if(!lite)for(const side of [-1,1])A.box(w*.46*side,h*.42,d/2+.16,.43,h*.84,.43,'#a3a7a5');
        A.lamp(0,h*.76,d/2+.5,1.1,'#ffe8c9');
      }
    });
  }
  for(const [isRoof,b] of [[false,walls],[true,roofs]]){
    if(!b.p.length)continue;
    const geo=new T.BufferGeometry();
    for(const [attr,list,d] of [['position',b.p,3],['color',b.c,3],['uv',b.uv,2]])
      geo.setAttribute(attr,new T.Float32BufferAttribute(list,d));
    geo.setIndex(b.idx);geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({
      map:cladding(isRoof),roughness:isRoof?.74:.96,metalness:isRoof?.08:0,vertexColors:true,side:T.DoubleSide
    }));
    mesh.name=isRoof?'District roofs':'District facades';
    mesh.castShadow=true;mesh.receiveShadow=!lite;mesh.raycast=()=>{};A.group.add(mesh);
  }
}

function cranes(id){
  if(id==='PNJ')return [[625,-560,1.57],[700,-840,1.57],[133,1280,1.57]];
  if(id==='UPG')return [[1920,219,0],[2190,248,0]];
  if(id==='SBY'||id==='VPK')return [[1920,298,0],[-415,457,0],[-695,458,0]];
  return [];
}
export function surroundings(A,site,water,lite){
  const {box,put,pipe,lamp}=A;
  const wet=(x,z)=>water.some(poly=>inPoly(x,z,poly));
  const plan=districtPlan(site,water);
  if(A.cache?.district)A.group.add(A.cache.district);
  else{
    const maps=groundMaps(site,water,plan,lite);
    const tex=new T.CanvasTexture(maps.base),mask=new T.CanvasTexture(maps.mask);
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=lite?4:16;
    const plane=new T.Mesh(groundRing(),yardMaterial(tex,mask,5*site.scale,lite,site));
    plane.name='District ground';plane.receiveShadow=!lite;plane.raycast=()=>{};A.group.add(plane);
    if(A.cache)A.cache.district=plane;
  }
  const outer=new T.Mesh(new T.PlaneGeometry(31000,31000).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#697567'}));
  outer.position.set(cx,-4,cz);outer.raycast=()=>{};A.group.add(outer);
  buildings(A,site,plan.lots,lite);
  for(const [x,z,c,s] of plan.lights){
    A.cyl(x,8,z,.44,16,'#728080');
    pipe([x,15,z],[x+s*3,16,z-c*3],.39,'#acb9b7');
    box(x+s*3,16,z-c*3,1.6,.72,3,'#d7dedb',-Math.atan2(s,c));
    lamp(x+s*3,15.45,z-c*3,1.25,'#ffd496');
  }
  const rnd=randomFor(site.id+'canopy');
  const greens=['#476641','#769249','#63814f','#4d7147','#64845a'];
  let count=0;
  for(const [x,z,r] of plan.trees){
    const near=Math.hypot(x-cx,z-cz)<1450,a=rnd()*6.28;
    const color=new T.Color(greens[Math.floor(rnd()*greens.length)]);
    if(lite&&!near&&count++%3)continue;
    const p=new T.Vector3(x,r*1.26,z);
    put('branch','#705c47',new T.Vector3(x,r*.51,z),r*.055,r*1.02,r*.055,a);
    put('crown',color.clone().multiplyScalar(.67),p,r*.84,r*.89,r*.76,a);
    if(near||!lite)put('leaves',color,p,r,r,r*.88,a);
  }
  // Along a port, a few distant gantry silhouettes establish scale.
  for(const [x,z,yaw] of cranes(site.id)){
    if(wet(x,z))continue;
    A.local(x,z,yaw,1,()=>{
      for(const i of [-1,1])for(const j of [-1,1]){
        pipe([i*32,-2,j*34],[i*23,86,j*18],3.6,'#aa6e3a');
        pipe([i*23,86,j*18],[i*14,160,0],2.3,'#b57c43');
        pipe([i*14,158,0],[i*23,88,j<0?-134:69],.94,'#45545a');
      }
      box(0,83,-33,53,8,218,'#b27b47');box(0,91,52,41,18,35,'#657882');
      lamp(0,164,0,2.4,'#ff7248');
    });
  }
}
