// Shared paving and obstacle geometry. The visible apron extends beyond the
// surveyed shed by the two slab extensions plus room to turn the vehicle.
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
    // Extend the three parallel courts at Makassar to meet the same entry
    // and exit strips. The westernmost pad stops early beside the tank farm.
    const shoulder=site.id==='UPG'?(first.no===1?8:22):2;
    const w=group.length*first.w+2*shoulder;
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

// The lane plan is illustrative. Preserve the apron, rail and operational
// equipment, but give every terminal just one frontage and broad connections
// to its working slabs. In particular, never append the neighbourhood's cut
// streets or run a separate driveway to each bay.
function circulation(site,pads){
  const roads=site.roads.slice();
  const receipt=site.points.find(p=>p.key==='road');
  const [b]=pads;
  const mouth=(side,end=0,p=b)=>at(p,end*p.w/2,
    side*(p.h/2-(end&&p.turn>=24?p.turn/2:0)));
  const gate=side=>[receipt.x,receipt.y+side*34];
  // Round each turn with a short quadratic fillet. Clamp adjacent turns to
  // half their shared segment to keep even the tightest approach monotone.
  function soften(pts){
    const out=[pts[0]];
    for(let j=1;j<pts.length-1;j++){
      const p=pts[j],u=pts[j-1],v=pts[j+1];
      const a=length(p,u),b=length(p,v),r=Math.min(35,.45*a,.45*b);
      if(r<2||Math.abs((u[0]-p[0])*(v[1]-p[1])-(v[0]-p[0])*(u[1]-p[1]))<.001){
        out.push(p);continue;
      }
      for(let i=0;i<=6;i++){
        const t=i/6;
        out.push(p.map((x,k)=>x+(u[k]-x)*r/a*(1-t)**2+(v[k]-x)*r/b*t*t));
      }
    }
    return [...out,pts.at(-1)];
  }
  let frontage,parcel;
  function street(...pts){
    frontage=soften(pts);
    roads.push({kind:'street',w:28,pts:frontage});
  }
  function access(...pts){
    roads.push({kind:'drive',w:26,pts:soften(pts),access:true});
  }
  // Snap each apron approach to the same centreline used for rendering,
  // traffic, pipe crossings and supports.
  function connect(...pts){
    const p=pts.at(-1);
    const near=frontage.slice(1).map((q,i)=>projection(...p,frontage[i],q));
    near.sort((a,b)=>length(p,a)-length(p,b));
    access(...pts,near[0]);
  }
  if(site.source==='scenario layout'){
    // Reconstructed layouts share the same relative road receipt position.
    // On the west and east coasts turn inland at the end facing the water.
    const {x,y}=receipt,z=y+68;
    const left=Math.min(...site.boundary.map(p=>p[0]))-32;
    const top=Math.min(...site.boundary.map(p=>p[1]-28),...site.points.map(p=>p.y-38));
    const right=x+127,east=Math.max(...site.boundary.map(p=>p[0]))+30;
    parcel={x:left,z:(top+z)/2,d:right-left,c:1,s:0,w:(z-top)/2,end:0};
    if(site.shore==='W')street([east,890],[east,z],[1540,z]);
    else if(site.shore==='E')street([0,z],[right,z],[right,890]);
    else street([0,z],[1540,z]);
    connect(gate(1));
    if(b){
      // Enter from the outer end of the inbound strip, then drive straight
      // from the outbound strip back onto the frontage.
      const entry=mouth(-1,1);
      connect(entry,[x+91,entry[1]]);
      connect(mouth(1));
    }
    for(const air of site.buildings.filter(b=>b.kind==='apron')){
      // Dock at a southern corner of the actual rotated airside pavement,
      // leaving the aircraft stands and hydrant in its centre untouched.
      // Inset the approach by more than half its width on both axes. A
      // square-ended stroke meeting a rotated corner at a point leaves a gap.
      const corners=[-1,1].flatMap(i=>[-1,1].map(j=>at(air,i*(air.w/2-16),j*(air.h/2-16))));
      const p=corners.sort((a,b)=>b[1]-a[1])[0];
      if(Math.abs(p[0]-x)<62)access(gate(-1),p);
      else access(gate(-1),[x,p[1]+101],[p[0],p[1]+101],p);
    }
  }else switch(site.id){
    // At traced facilities use the individual shed bearing and its actual
    // turning strip. The remaining waypoints are in the atlas' local frame.
    case 'PLM':{
      const slope=Math.tan(b.angle*rad),z=709-520*slope;
      street([0,z],[(890-z)/slope,890]);
      connect(gate(1));
      connect(mouth(-1));
      connect(mouth(1,1),at(b,b.w/2+69,b.h/2-b.turn/2));
      break;
    }
    case 'SBY':
      street([0,844],[1540,844]);
      connect(gate(1));
      connect(mouth(-1,1),[1177,607],[1210,621]);
      connect(mouth(1,-1),[934,770]);
      break;
    case 'UPG':
      // Three tightly spaced, back-to-back rows share a single paved court.
      street([1540,723],[1230,723],[1230,244],[980,244],[880,244],[831,244]);
      connect(gate(1),[1124,492]);
      access([844,376],[880,376],[980,376],[1032,376],[1075,334],[1230,334]);
      break;
    case 'BIK':
      street([0,95],[1540,95]);
      connect(gate(-1));
      connect(mouth(-1),[1170,145]);
      connect(mouth(1,-1),[963,429]);
      break;
    case 'BOY':
      street([0,818],[1283,818],[1283,0]);
      connect(gate(1));
      connect(mouth(-1,1));connect(mouth(1,1));
      break;
    case 'SMB':
      street([0,442],[170,442],[347,294],[1107,163],[1376,163],[1376,0]);
      connect(gate(-1));
      break;
    case 'PLJ':
      street([0,858],[822,858],[1225,711],[1225,534],[1165,534]);
      connect(mouth(-1,-1),[578,742]);connect(mouth(1));
      break;
    case 'PNJ':
      street([1340,0],[1035,890]);
      connect(gate(-1));
      connect(mouth(-1,1),[973,389]);
      connect(mouth(1,-1),[984,658]);
      break;
    case 'JUA':
      street([0,821],[987,821],[1098,750]);
      connect(gate(1));
      connect([1081,452],[958,452],[958,773]);
      break;
    case 'CGK':
      street([0,320],[321,821],[974,821],[1150,654]);
      connect(gate(1));
      connect([376,197],[376,260]);
      break;
    case 'DPS':
      street([0,834],[989,834],[989,434],[1140,434]);
      connect(gate(1));connect([1132,621]);
      break;
    case 'KNO':
      street([0,815],[1540,815]);
      // The eastern stand is across the active taxiway. Use its own gate.
      access([1540,484],[1486,484]);
      connect(gate(1));connect([1154,573]);
      break;
    case 'BLG':
      street([0,831],[1310,831],[1310,0]);
      connect(gate(1),[1170,598]);
      connect(mouth(-1,1),[1210,408]);
      connect(mouth(1));
      break;
    case 'VPK':
      street([0,816],[1105,816],[1105,482],[1042,482],[1042,545]);
      connect(mouth(-1,-1),[449,611]);
      connect(mouth(1));
      break;
  }
  return {roads,parcel};
}

const plans=new WeakMap();
export function roadPlan(site){
  if(plans.has(site))return plans.get(site);
  const pads=turningAreas(site),{buildings}=site;
  const {roads,parcel}=circulation(site,pads);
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
