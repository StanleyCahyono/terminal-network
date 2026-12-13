// Each bay is fed independently from a socket on the discharge header.
// Upstream tank-to-pump routes are shared by dispatches of the same product.
import { at, laneScale, roadPlan } from './site-roads.js';
import { makeLinks } from './atlas-links.js?v=1';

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
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const cache=new WeakMap();
export function bayRoutes(site){
  if(!site.bays.length)return [];
  if(cache.has(site))return cache.get(site);
  const pump=site.points.find(p=>p.key==='pumps');
  const path=site.links.find(l=>l.from==='gantry')?.pts;
  if(!pump||!path)return [];
  const s=equipmentScale(site,pump),n=site.bays.length;
  const pitch=Math.min(1.42,s*7.7/Math.max(1,n-1));
  const center=[pump.x+5.93*s,pump.y],routes=[];
  const areas=roadPlan(site).pads;
  const height=Math.max(21,site.scale*8.6,...site.bays.map(b=>laneScale(site,b)*8.8));
  for(const area of areas){
    // Asymmetric turning aprons never move a surveyed gantry.
    const pad={...area,...area.center};
    const a=pad.angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
    const local=([x,z])=>[(x-pad.x)*c+(z-pad.y)*sn,(z-pad.y)*c-(x-pad.x)*sn];
    const scale=laneScale(site,pad.group[0]),width=pad.group[0].w;
    const edge=Math.min(pad.group[0].h*.215,4.24*scale)+2*scale;
    const margin=pitch*n/2+3;
    const approach=path.slice(1).find(p=>Math.abs(local(p)[1])>pad.h*.5)||center;
    const [dx,dz]=local(approach),sign=site.id==='UPG'?1:dz<0?-1:1;
    const pivot=Math.round(dx/width+pad.group.length/2);
    const split=Math.max(-1,Math.min(pad.group.length,pivot));
    const x0=(split-pad.group.length/2)*width-width*.42;
    const destination=at(pad,x0,sign*(edge+pitch*(n+1)+15));
    // Reserve space for all parallel rails, then solve to the actual
    // distribution point, not the geometric centre of the shed.
    const survey={...site,tanks:site.tanks.map(k=>({...k,r:k.r+margin})),berths:[],
      points:[{key:'pumps',x:center[0],y:center[1]},{key:'gantry',x:destination[0],y:destination[1]}]};
    const corridor=makeLinks(survey).find(l=>l.from==='gantry');
    const bends=(corridor?.pts||path).slice(1,-1).reverse().filter(p=>dist(p,center)>10&&dist(p,destination)>10);
    // Turn outside the discharge header and enter the rack at right angles.
    const signX=(bends[0]||destination)[0]<center[0]?-1:1;
    const lead=[center[0]+signX*14,center[1]];
    const tail=at(pad,x0,sign*(edge+pitch*(n+1)));
    const spine=[center,lead,...bends,destination,tail];
    const normals=spine.slice(1).map(([u,v],i)=>{
      const [x,z]=spine[i],l=Math.hypot(u-x,v-z)||1;
      return [(z-v)/l,(u-x)/l];
    });
    for(const [i,b] of pad.group.entries()){
      const off=(b.no-(n+1)/2)*pitch,delta=off*sign;
      const port=rackPort(site,b),u=local([port[0],port[2]])[0];
      const rank=i<split?split-i:i-split+1;
      const turn=sign*(edge+pitch*rank);
      const pts=[[center[0],center[1]+(areas.length>1?off:normals[0][1]<0?-delta:delta)]];
      for(let j=1;j<spine.length-1;j++){
        const [ax,az]=normals[j-1],[bx,bz]=normals[j];
        const m=delta/Math.max(.6,1+ax*bx+az*bz);
        pts.push([spine[j][0]+m*(ax+bx),spine[j][1]+m*(az+bz)]);
      }
      const inlet=x0+(i-split+.5)*pitch;
      pts.push(at(pad,inlet,sign*(edge+pitch*(n+1))),at(pad,inlet,turn),at(pad,u,turn));
      const stand=at(pad,u,sign*(edge-.55*scale));
      // Makassar's three sheds share a corridor. Keep pump socket order
      // through each bend and peel off the nearest shed first.
      if(site.id==='UPG'){
        const trunk=path.at(-2)[0]+off;
        const rail=at(pad,u,edge+pitch*(pad.group.length-i));
        const z0=Math.max(...site.bays.map(k=>k.y))+50+off;
        const corner=pad.group[0].no===1?[]:[[rail[0],z0]];
        pts.splice(1,pts.length-1,[center[0]+25,center[1]+off-10],[trunk,center[1]+off-10],
          [trunk,z0],...corner,rail);
      }
      pts.push(stand,[port[0],port[2]]);
      const points=[[pts[0][0],2.11*s,pts[0][1]],...pts.slice(0,-1).map(([x,z])=>[x,height,z]),
        [stand[0],port[1],stand[1]],port];
      routes.push({no:b.no,pts,points,port,height,pitch,r:Math.min(pitch*.282,.18*scale)});
    }
  }
  cache.set(site,routes);
  return routes;
}
