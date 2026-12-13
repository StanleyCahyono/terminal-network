// Approximate scenery outside the mapped footprint. Keep this layer separate
// from the operating model: nothing beyond the map is selectable or inventoried.
import * as T from './vendor/three.module.min.js';
import { W, H, hashS } from './sch-base.js?v=42';
import { yardMaterial } from './photo-materials.js';
import { roadPlan, blockedSpans } from './site-roads.js';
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

// Extend only the operating plan's main corridors across the ground seam.
// The map excerpts contain cul-de-sacs, clipped residential streets and
// industrial blocks unrelated to loading. Never join them to the yard.
function approaches(site,water){
  const roads=[],fade=[];
  for(const r of roadPlan(site).roads){
    for(const front of [true,false]){
      const [p,q]=front?r.pts:r.pts.slice(-2).reverse();
      const [x,z]=p,d=Math.hypot(x-q[0],z-q[1]);
      if(d<.01||inFrame(x,z,-2))continue;
      const c=(x-q[0])/d,s=(z-q[1])/d;
      const at=(k,o=0)=>[x+c*k-s*o,z+s*k+c*o];
      if(inFrame(...at(5)))continue;
      let length=2440;
      for(let j=0;j<length;j+=10){
        if(water.some(poly=>[-r.w*.51,0,r.w*.51].some(o=>inPoly(...at(j,o),poly)))){
          length=Math.max(0,j-10-r.w*.5);break;
        }
      }
      if(length<2)continue;
      const end=at(length);
      roads.push({kind:r.kind,w:r.w,pts:[at(-Math.min(400,(r.w/2+2)/Math.max(.01,x===0||x===W?Math.abs(c):Math.abs(s)))),end]});
      fade.push({a:at(length-Math.min(520,length*.55)),b:end,w:r.w+4});
    }
  }
  return {roads,fade};
}

const plans=new WeakMap();
export function districtPlan(site,water=coastalExtent(site)){
  if(plans.has(site))return plans.get(site);
  const {roads,fade}=approaches(site,water),trees=[],lights=[],rnd=randomFor(site.id+'district');
  const size=site.scale;
  const strips=[],reserved=[],wet=(x,z)=>water.some(poly=>inPoly(x,z,poly));
  const {exclusion,parcel}=roadPlan(site);
  // Reserve operating areas, road verges and shoreline before planting.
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
  // Vegetation respects the same clearances. Keep the same
  // positions across graphics modes and change only the distant detail.
  for(let i=0;i<780;i++){
    const u=cx+(rnd()-.5)*5350,v=cz+(rnd()-.5)*4630;
    for(let j=0;j<4;j++){
      const x=u+(rnd()-.5)*140,z=v+(rnd()-.5)*138,r=(3.8+5*rnd())*Math.min(2.2,size);
      if(inFrame(x,z,r)||!free(bounds(x,z,2.1*r,2.1*r,0)))continue;
      trees.push([x,z,r]);
    }
  }
  const plan={trees,roads,strips,lights,fade};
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
  for(const {w,pts} of plan.roads)line(g,pts,w+2.4,'#989c91');
  for(const {kind,w,pts} of plan.roads){
    const color={street:'#51575a',drive:'#585e5f',apron:'#828786',rail:'#948b7e'}[kind];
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
        else if(w>5.5&&to-from>8)lane(0,main?.57:.43,'#e3decc',[5,7]);
        for(const side of [-1,1]){
          lane(side*.872*w,air?1.25:.42,air?'#e7bb54':'#dedecd');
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
    for(const {a,b,w} of plan.fade){
      const grad=ctx.createLinearGradient(...a,...b);
      grad.addColorStop(0,color(1));grad.addColorStop(1,color(0));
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
