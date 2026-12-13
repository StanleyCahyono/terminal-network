// Each bay is fed independently from a socket on the discharge header.
// Upstream tank-to-pump routes are shared by dispatches of the same product.
import { at, laneScale, roadPlan } from './site-roads.js';

export function feedState(row,active,follow=null){
  const tr=row?.tr&&active.find(t=>t.id===row.tr);
  const isolated=!!row?.fault||row?.phase==='Isolated';
  const paused=row?.stopped||tr?.state==='Paused';
  const moving=!!(row&&!row.idle&&!isolated&&!paused&&row.phase==='Loading'&&
    tr?.state==='In progress'&&tr.flow>0&&(!follow||tr.id===follow));
  return {tr,moving,state:isolated?'isolated':paused?'paused':moving?'loading':'idle'};
}
export function equipmentScale(site,p,count){
  const kind=p.kind;
  const radius=kind==='road'?Math.hypot(count*3.73,10.55):kind==='hydrant'?7.7:9.35;
  const clear=Math.min(...site.tanks.map(k=>Math.hypot(k.x-p.x,k.y-p.y)-k.r),
    ...site.points.filter(k=>k!==p&&k.key!=='gantry').map(k=>Math.hypot(k.x-p.x,k.y-p.y)/2));
  return Math.min((clear-1)/radius,kind==='road'?2.8:kind==='hydrant'?2.41:3.24,site.scale*1.43);
}
export function rackPort(site,b){
  const s=laneScale(site,b),[x,z]=at(b,-b.w/2+.44*s,-2.38*s);
  return [x,(b.unloading?4.74:5.83)*s,z];
}

// Compare stubs from the pump outwards, after attaching the actual sockets
// and trenching. Only a coincident 3D suffix can be replaced by a tee.
// A mere crossing, different height or later divergence must remain intact.
export function idleBranch(points,headers){
  const distance=([x,y,z],[u,h,v])=>Math.hypot(x-u,y-h,z-v);
  let branch=points,best=3;
  for(const other of headers){
    let common=0;
    for(let i=points.length-1,j=other.length-1;i>0&&j>0;i--,j--){
      const end=points[i],p=points[i-1],q=other[j-1];
      if(distance(end,other[j])>1e-6)break;
      const a=distance(p,end),b=distance(q,end),gap=distance(p,q);
      if(Math.abs(a-b)+1e-7<gap)break;
      common+=Math.min(a,b);
      // A tee can meet the middle of a longer run in either direction.
      const count=b<a-1e-6?i:i-1,join=count===i?q:p;
      if(common>best&&count>0&&distance(points[count-1],join)>.1){
        branch=[...points.slice(0,count),join];
        best=common;
      }
      if(gap>1e-6)break;
    }
  }
  headers.push(points);
  return branch;
}
const cache=new WeakMap();

// Lay out the spine and all the elbows in the shed's own frame. A branch
// leaves the bundle on its own side, outer lanes first. The runs stay
// parallel even when the surveyed canopy is oblique to the pump manifold.
export function bayRoutes(site){
  if(!site.bays.length)return [];
  if(cache.has(site))return cache.get(site);
  const pump=site.points.find(p=>p.key==='pumps');
  if(!pump)return [];
  const s=equipmentScale(site,pump),n=site.bays.length;
  const center=[pump.x+5.93*s,pump.y],routes=[];
  const areas=roadPlan(site).pads;
  const height=Math.max(21,site.scale*8.6,...site.bays.map(b=>laneScale(site,b)*8.8));
  for(const area of areas){
    const pad=area.center,group=area.group;
    const a=pad.angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
    const local=([x,z])=>[(x-pad.x)*c+(z-pad.y)*sn,(z-pad.y)*c-(x-pad.x)*sn];
    const scale=laneScale(site,group[0]),width=group[0].w;
    const edge=Math.min(group[0].h*.215,4.24*scale)+2*scale;
    const [dx,dz]=local(center),sign=dz<0?-1:1;
    // Panjang's pump is already in line with the slot between its tanks.
    // The header is perpendicular to world X, so account for the projected
    // spacing of the sockets when feeding a rotated bank.
    const straight=site.id==='PNJ',multi=site.id==='UPG';
    const projection=straight?Math.abs(sn):multi?1:Math.abs(c);
    const pitch=Math.min(multi ? .91 : 1.42,projection*s*7.7/Math.max(1,n-1));
    // Approach Boyolali from its west edge to clear the unloading canopy.
    const split=site.id==='BOY'?0:Math.ceil(n/2)+(straight?1:0);
    const aim=straight?dx:(split-.5-n/2)*width+.44*scale;
    for(const [i,b] of group.entries()){
      const off=(b.no-(n+1)/2)*pitch;
      const port=rackPort(site,b),u=local([port[0],port[2]])[0];
      const rank=i<split?split-i:i-split+1;
      const turn=sign*(edge+pitch*rank);
      const inlet=aim+off,pts=[];
      if(multi){
        // Makassar has three nearly north-south canopies. Peel the nearest
        // group off first, then meet each shed rail square to its risers.
        const trunk=840+off,cross=398+off;
        const rail=group[0].no===1?local([trunk,cross])[1]:edge+pitch*(group.length-i);
        pts.push([center[0],center[1]+off],[trunk,center[1]+off],[trunk,cross]);
        if(group[0].no!==1)pts.push([pad.x+((cross-pad.y)*c-rail)/sn,cross]);
        pts.push(at(pad,u,rail));
      }else{
        const lateral=sign*Math.sign(aim-dx)*off;
        pts.push([center[0],center[1]+(straight?off/sn:lateral/c)]);
        if(site.id==='PLM'){
          // Continue down the open aisle between the two Jakarta tank
          // groups, turn along the verge, then cross the frontage once.
          const aisle=dx-20+off,verge=-154+off;
          pts.push(at(pad,aisle,dz+lateral),at(pad,aisle,verge),at(pad,inlet,verge));
        }else if(!straight)pts.push(at(pad,inlet,dz+lateral));
        pts.push(at(pad,inlet,turn),at(pad,u,turn));
      }
      const stand=at(pad,u,sign*(edge-.55*scale));
      pts.push(stand,[port[0],port[2]]);
      const points=[[pts[0][0],2.11*s,pts[0][1]],...pts.slice(0,-1).map(([x,z])=>[x,height,z]),
        [stand[0],port[1],stand[1]],port];
      routes.push({no:b.no,pts,points,port,height,pitch,r:Math.min(pitch*.282,.18*scale)});
    }
  }
  cache.set(site,routes);
  return routes;
}
