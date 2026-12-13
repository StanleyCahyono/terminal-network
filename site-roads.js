// Shared paving and obstacle geometry. The visible apron extends beyond the
// surveyed shed by the two slab extensions plus room to turn the vehicle.
import { inPoly } from './site-fit.js';
const rad=Math.PI/180, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const length=([x,z],[u,v])=>Math.hypot(x-u,z-v);
export function at(b,x,z){
  const a=(b.angle||0)*rad,c=Math.cos(a),s=Math.sin(a);
  return [b.x+c*x-s*z,b.y+s*x+c*z];
}
export function gap(b,x,z){
  const a=(b.angle||0)*rad,c=Math.cos(a),s=Math.sin(a);
  return Math.hypot(Math.max(0,Math.abs((x-b.x)*c+(z-b.y)*s)-b.w/2),
    Math.max(0,Math.abs((z-b.y)*c-(x-b.x)*s)-b.h/2));
}
export function projection(x,z,[ax,az],[bx,bz]){
  const dx=bx-ax,dz=bz-az;
  const f=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1);
  return [ax+f*dx,az+f*dz];
}
export function onRoad(p,r,pad=0){
  for(let i=1;i<r.pts.length;i++)
    if(length(p,projection(...p,r.pts[i-1],r.pts[i]))<=r.w/2+pad)return true;
  return false;
}
export const laneScale=(site,b)=>Math.min(b.w/6.3,b.h/15.3,site.scale*1.54);
function zone([x,z],[u,v],width,end=width/2){
  const d=Math.hypot(u-x,v-z),c=d?(u-x)/d:1,s=d?(v-z)/d:0;
  return {x,z,c,s,d,w:width/2,end};
}
const rectangle=b=>zone(at(b,-b.w/2,0),at(b,b.w/2,0),b.h,0);
export function insideZone({x,z,c,s,d,w,end},u,v,pad=0){
  const along=(u-x)*c+(v-z)*s;
  return along>=-end-pad && along<=d+end+pad && Math.abs((v-z)*c-(u-x)*s)<=w+pad;
}
// Slab intersection in each street's local frame catches angled and grazing
// crossings with no distance-sampling gaps. Return distances along the path.
export function blockedSpans(a,b,zones,pad=0,skip=null){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  const spans=[];
  for(const r of zones){
    if(skip&&r.road===skip)continue;
    const {x,z,c,s,d,w,end}=r;
    const u=(a[0]-x)*c+(a[1]-z)*s, v=(a[1]-z)*c-(a[0]-x)*s;
    const du=dx*c+dz*s, dv=dz*c-dx*s;
    let lo=0,hi=1;
    if(Math.abs(du)<1e-8){if(u< -end-pad||u>d+end+pad)continue;}
    else{
      const i=(-end-pad-u)/du,j=(d+end+pad-u)/du;
      lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));
      if(lo>hi)continue;
    }
    if(Math.abs(dv)<1e-8){if(Math.abs(v)>w+pad)continue;}
    else{
      const i=(-w-pad-v)/dv,j=(w+pad-v)/dv;
      lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));
    }
    if(lo<=hi)spans.push([lo*len,hi*len]);
  }
  return spans;
}
function turningAreas(site){
  const groups=[];
  for(const b of site.bays){
    const prev=groups.at(-1)?.at(-1);
    if(!prev||prev.angle!==b.angle||Math.hypot(b.x-prev.x,b.y-prev.y)>1.2*b.w)groups.push([]);
    groups.at(-1).push(b);
  }
  return groups.map(group=>{
    const first=group[0],last=group.at(-1);
    const scale=laneScale(site,first),turn=clamp(scale*10,13,30);
    const half=first.h/2+4.76*scale;
    const center={x:(first.x+last.x)/2,y:(first.y+last.y)/2,angle:first.angle};
    const w=group.length*first.w+4;
    const a=first.angle*rad,c=Math.cos(a),s=Math.sin(a);
    // Fit each apron edge independently. Tight racks share pavement along
    // their sides, and the slab must stop before an adjacent tank shell.
    const ends=[-1,1].map(side=>{
      let extent=half+turn;
      for(const t of site.tanks){
        const dx=t.x-center.x,dz=t.y-center.y;
        const lateral=Math.max(0,Math.abs(c*dx+s*dz)-w/2);
        const forward=side*(c*dz-s*dx),radius=t.r+2;
        if(forward>0&&lateral<radius)
          extent=Math.min(extent,forward-Math.sqrt(radius*radius-lateral*lateral));
      }
      return Math.max(first.h/2,extent);
    });
    const [x,y]=at(center,0,(ends[1]-ends[0])/2);
    return {x,y,angle:first.angle,w,h:ends[0]+ends[1],half,turn,group,center,ends};
  });
}

// A scenario's boundary only outlines the storage farm. Keep the actual
// neighborhood outside the whole reconstructed plant, avoiding isolated
// road and rail fragments around individual simulated structures.
function perimeterRoads(site){
  if(site.source!=='scenario layout')return {network:site.roads};
  const local=site.roads.filter(r=>!r.mapped).map(r=>({...r,pts:r.pts.map(p=>p.slice())}));
  const loop=local.find(r=>r.kind==='yard'&&r.pts.length===5);
  const front=local.find(r=>r.kind==='street');
  if(!loop||!front)return {network:site.roads};
  const [[left,top],[east],[,bottom]]=loop.pts;
  const [[,south],,,[right]]=front.pts;
  // Keep the receipt skid on the parcel side of the fire lane.
  const inlet=site.points.find(p=>p.kind==='inlet');
  const north=inlet?Math.min(top,inlet.y-47):top;
  loop.pts[0][1]=loop.pts[1][1]=loop.pts[4][1]=north;
  const perimeter={x:left,z:(north+south)/2,d:right-left,c:1,s:0,w:(south-north)/2,end:0};
  front.pts[0][0]=left;
  const service=local.find(r=>r.kind==='yard'&&r.w===20);
  if(service)front.pts.at(-1)[1]=service.pts.at(-1)[1];
  // Connect the distribution loop to the frontage and close the service
  // aisle on the inboard side of the loading shed.
  for(const x of [left,east])local.push({w:18,kind:'yard',pts:[[x,bottom],[x,south]]});
  const aisle=local.filter(r=>r.kind==='yard'&&r.w===29);
  if(aisle.length===2){
    const x=aisle[0].pts[0][0]+34;
    for(const r of aisle)r.pts[0][0]=x;
    local.push({w:17,kind:'yard',pts:aisle.map(r=>[x,r.pts[0][1]])});
  }
  const outside=[];
  for(const r of site.roads)if(r.mapped){
    let pts=[];
    const finish=()=>{
      if(pts.length>1){
        const atEdge=([x,z])=>Math.min(x,z,1540-x,890-z)<.1;
        const len=pts.slice(1).reduce((d,p,i)=>d+length(pts[i],p),0);
        if(r.kind!=='rail'&&r.kind!=='apron'){
          for(const i of [0,pts.length-1]){
            if(atEdge(pts[i]))continue;
            const [x,z]=pts[i];
            let best=66,q;
            for(const line of local)if(line.kind==='street'||line.kind==='yard'){
              for(let k=1;k<line.pts.length;k++){
                const p=projection(x,z,line.pts[k-1],line.pts[k]),d=length(p,pts[i]);
                if(d<best){best=d;q=p;}
              }
            }
            if(q&&!site.water.some(poly=>inPoly(...q,poly)))pts[i]=q;
          }
        }
        if(len>Math.max(16,r.w)&&
          (r.kind!=='rail'||len>120&&atEdge(pts[0])&&atEdge(pts.at(-1)))&&
          length(pts[0],pts.at(-1))>1)outside.push({...r,pts});
      }
      pts=[];
    };
    for(let i=1;i<r.pts.length;i++){
      const p=r.pts[i-1],q=r.pts[i],d=length(p,q);
      if(d<.001)continue;
      const span=blockedSpans(p,q,[perimeter],r.w/2+8)[0];
      if(!pts.length)pts.push(p);
      if(!span){pts.push(q);continue;}
      const atLength=t=>p.map((x,j)=>x+(q[j]-x)*t/d);
      if(span[0]>.01)pts.push(atLength(span[0]));
      finish();
      if(span[1]<d-.01)pts.push(atLength(span[1]),q);
    }
    finish();
  }
  // Where the clipped neighbourhood has no gate, face an access road
  // towards the closest exterior street, avoiding airfield pavement and water.
  const motor=r=>r.kind==='street'||r.kind==='drive'||r.kind==='yard';
  if(!outside.some(r=>motor(r)&&r.pts.some(p=>local.some(o=>motor(o)&&onRoad(p,o))))){
    const candidates=[];
    for(const f of [.78,.58,.39,.18,.9]){
      const x=left+(right-left)*f,z=top+(south-top)*f;
      for(const [p,q] of [[[x,south],[x,890]],[[right,z],[1540,z]],[[left,z],[0,z]],[[x,north],[x,0]]]){
        if(!local.some(o=>motor(o)&&onRoad(p,o))||
          site.water.some(poly=>inPoly(...q,poly)||inPoly(...p,poly)))continue;
        const strip={pts:[p,q],w:18};
        if([...outside,...local].some(r=>!motor(r)&&r.pts.slice(1).some((b,i)=>
          blockedSpans(p,q,[zone(r.pts[i],b,r.w)],strip.w/2).length)))continue;
        let score=Infinity;
        for(const [,pts,kind] of site.outside?.roads||[])if(motor({kind}))
          for(let i=1;i<pts.length;i++){
            const a=projection(...q,pts[i-1],pts[i]);
            if((a[0]-q[0])*(q[0]-p[0])+(a[1]-q[1])*(q[1]-p[1])<0)continue;
            score=Math.min(score,length(q,a)+length(p,q));
          }
        candidates.push({score,strip});
      }
    }
    const entry=candidates.sort((a,b)=>a.score-b.score)[0];
    if(entry)local.push({...entry.strip,kind:'yard',gate:true});
  }
  return {network:[...outside,...local],parcel:perimeter};
}

const plans=new WeakMap();
export function roadPlan(site){
  if(plans.has(site))return plans.get(site);
  const {water,buildings,tanks}=site;
  const pads=turningAreas(site),drives=[];
  const {network,parcel}=perimeterRoads(site);
  // A line clipped on both sides of a reconstructed block may be completely
  // detached. Do not build a driveway to that fragment, or paint it as a road.
  const bands=network.flatMap(r=>r.pts.slice(1).map((q,i)=>({...zone(r.pts[i],q,r.w),road:r})));
  const roads=network.filter(r=>{
    if(!r.mapped||r.kind==='apron')return true;
    const atEdge=r.pts.some(([x,z])=>Math.min(x,z,1540-x,890-z)<.1);
    if(atEdge)return true;
    if(r.kind==='rail')return false;
    if(r.pts.some(([x,z])=>buildings.some(b=>gap(b,x,z)<r.w/2+19)||
      pads.some(b=>gap(b,x,z)<r.w/2+5)))return true;
    return r.pts.slice(1).some((q,i)=>blockedSpans(r.pts[i],q,bands,r.w/2,r).length);
  }).map(r=>({...r,pts:r.pts.map(p=>p.slice())}));
  const obstacles=[...buildings,...site.points.filter(p=>p.key!=='gantry'&&p.key!=='road')
    .map(p=>({...p,w:43,h:33}))];
  const clear=(p,q,w,own)=>{
    const band={w,pts:[p,q]};
    if(tanks.some(t=>onRoad([t.x,t.y],band,t.r+2)))return false;
    const n=Math.ceil(length(p,q)/4)||1;
    for(let j=0;j<=n;j++){
      const x=p[0]+(q[0]-p[0])*j/n,z=p[1]+(q[1]-p[1])*j/n;
      if(x<0||x>1540||z<0||z>890||water.some(poly=>inPoly(x,z,poly)||
        onRoad([x,z],{pts:[...poly,poly[0]],w:0},w/2))||
        obstacles.some(b=>b!==own&&gap(b,x,z)<w/2)||pads.some(b=>b!==own&&gap(b,x,z)<w/2))return false;
    }
    return true;
  };
  // Connect access drives cut short by the street-to-site clipping.
  for(const r of roads)if(r.mapped&&r.kind==='drive'){
    for(const i of [0,r.pts.length-1]){
      const p=r.pts[i],a=r.pts[i?i-1:1],d=length(p,a);
      if(d<.01||pads.some(b=>gap(b,...p)<1))continue;
      const end=[p[0]+(p[0]-a[0])*42/d,p[1]+(p[1]-a[1])*42/d];
      for(const pad of pads){
        const span=blockedSpans(p,end,[rectangle(pad)])[0];
        if(!span)continue;
        const q=p.map((v,k)=>v+(end[k]-v)*(span[0]+2)/42);
        if(clear(p,q,r.w,pad)){r.pts[i]=q;break;}
      }
    }
  }
  const usable=roads.filter(r=>r.kind!=='rail'&&r.kind!=='apron');
  function access(starts,w,limit,own){
    const candidates=[];
    for(const p of starts)for(const r of usable){
      if(onRoad(p,r))return true;
      for(let i=1;i<r.pts.length;i++){
        const q=projection(...p,r.pts[i-1],r.pts[i]),d=length(p,q);
        if(d<limit)candidates.push({p,q,score:d+(r.w<w*.75?18:0)});
      }
    }
    for(const {p,q} of candidates.sort((a,b)=>a.score-b.score)){
      if(!clear(p,q,w,own))continue;
      drives.push({kind:'drive',w,pts:[p,q],access:true});
      return true;
    }
    return false;
  }
  for(const b of buildings){
    if(b.kind==='apron'){
      // Service traffic enters at the edge, away from parked aircraft.
      const starts=[];
      for(const side of [-1,1])for(const f of [-.42,.42,0])
        starts.push(at(b,f*b.w,side*(b.h/2-2)));
      access(starts,13,360,b);
    }else for(const side of [-1,1])access([at(b,0,side*(b.h/2+10))],10,135);
  }
  const service=site.points.find(p=>p.key==='road');
  if(service){
    if(parcel){
      const x=service.x,z=service.y;
      const right=parcel.x+parcel.d,south=parcel.z+parcel.w;
      // A pull-through receipt island has separate entry and exit drives.
      drives.push({kind:'drive',w:18,pts:[[x,z+30],[x,south]],access:true},
        {kind:'drive',w:15,pts:[[x,z-31],[x,z-43],[x+11,z-54],[right,z-54]],access:true});
    }else access([[service.x,service.y]],14,205);
  }
  for(const b of pads)for(const side of [-1,1]){
    if(b.ends[side>0?1:0]<b.half+6)continue;
    const starts=[0,-.4,.4,-.48,.48].map(f=>at(b,f*b.w,side*(b.h/2-3)));
    access(starts,clamp(b.group[0].w*.85,11,19),310,b);
  }
  // Adjacent sheds can have a common forecourt. Connect its lateral edge
  // back to the access road when an end is blocked by the next canopy.
  if(pads.length>1){
    for(const b of pads){
      const edge=[];
      for(const side of [-1,1])for(const f of [-.36,.36,-.22,.22]){
        const p=at(b,side*(b.w/2-2),f*b.h);
        if(!pads.some(o=>o!==b&&gap(o,...p)<7))edge.push(p);
      }
      if(edge.length)access(edge,12,170,b);
    }
  }
  roads.unshift(...drives);
  const zones=pads.map(rectangle);
  for(const r of roads)for(let i=1;i<r.pts.length;i++)
    zones.push({...zone(r.pts[i-1],r.pts[i],r.w),road:r});
  const exclusion=[...zones,...buildings.map(rectangle)];
  for(const p of site.points)if(p.key==='road'||p.key==='hydrant')
    exclusion.push(rectangle({...p,w:p.key==='road'?94:42,h:p.key==='road'?88:47}));
  const plan={roads,pads,zones,exclusion,parcel};
  plans.set(site,plan);return plan;
}

// Solve on arc length after attaching real equipment sockets. Continue the
// buried section around bends and across narrow medians.
export function trench(points,exclusion,r){
  const spans=[],knots=[0];
  for(let i=1;i<points.length;i++){
    const [x,,z]=points[i-1],[u,,v]=points[i],s=knots.at(-1);
    for(const [a,b] of blockedSpans([x,z],[u,v],exclusion,3+4*r))
      spans.push([a+s,b+s]);
    knots.push(s+Math.hypot(u-x,v-z));
  }
  if(!spans.length)return points;
  const runs=[],total=knots.at(-1);
  for(const [a,b] of spans.sort((p,q)=>p[0]-q[0])){
    if(runs.length&&a-runs.at(-1)[1]<13)runs.at(-1)[1]=Math.max(runs.at(-1)[1],b);
    else runs.push([a<6?0:a,b]);
  }
  if(total-runs.at(-1)[1]<6)runs.at(-1)[1]=total;
  const floor=-Math.max(3.2,r*5),out=[];
  for(let i=0;i<points.length;i++){
    const p=points[i],s=knots[i],e=knots[i+1],q=points[i+1];
    const down=runs.some(([a,b])=>a<=s&&s<=b);
    if(i===0)out.push(p);
    if(down)out.push([p[0],floor,p[2]]);
    else if(i)out.push(p);
    if(down&&i===points.length-1)out.push(p);
    if(!(e>s))continue;
    for(const [a,b] of runs)for(const t of [a,b]){
      if(t<=s||t>=e)continue;
      const f=(t-s)/(e-s),x=p[0]+(q[0]-p[0])*f,z=p[2]+(q[2]-p[2])*f;
      const up=[x,p[1]+(q[1]-p[1])*f,z],low=[x,floor,z];
      out.push(...(t===a?[up,low]:[low,up]));
    }
  }
  return out.filter((a,i)=>!i||a.some((v,k)=>Math.abs(v-out[i-1][k])>.0001));
}
