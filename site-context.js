import { neighborhoods } from './site-neighborhoods.js';

// Keep the exact points at which each road crosses the detail boundary. A
// sampling interval can miss a short angled crossing or leave a gap at a seam.
function clipFrame([x,z],[u,v]){
  let lo=0,hi=1;
  for(const [p,d,max] of [[x,u-x,1540],[z,v-z,890]]){
    if(!d){if(p<0||p>max)return null;continue;}
    const a=-p/d,b=(max-p)/d;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    if(lo>=hi)return null;
  }
  return [lo,hi];
}

// Project east/south metres into the same basis as the site. Clip roads to
// the drawing frame and the edge of each parcel or equipment pad.
export function neighborhood(site, inside) {
  const data=neighborhoods[site.id], blocks=[], roads=[],outer=[];
  if(!data)return {blocks,roads,outer:[]};
  const {scale:s,north:[nx,ny]}=site;
  const [ox,oy]=site.origin;
  const project=(x,y)=>[ox+(-ny*x-nx*y)*s,oy+(nx*x-ny*y)*s];
  for(const [x,y,w,d,deg,h] of data.b){
    const [u,v]=project(x,y);
    blocks.push([u,v,w*s,d*s,deg*Math.PI/180+Math.atan2(nx,-ny),(h||Math.min(16,4+w*d*.004))*s]);
  }
  const blocked=(x,y,radius)=>site.water.some(p=>inside(x,y,p))||inside(x,y,site.boundary)||
    site.tanks.some(k=>Math.hypot(x-k.x,y-k.y)<k.r+14)||
    site.points.some(p=>Math.hypot(x-p.x,y-p.y)<65)||
    site.bays.some(b=>Math.hypot(x-b.x,y-b.y)<b.h)||
    site.buildings.some(b=>Math.hypot(x-b.x,y-b.y)<Math.hypot(b.w,b.h)/2+radius);
  for(const [width,...xy] of data.r){
    const kind=width<0?'rail':width>=21&&width!==22?'apron':Math.abs(width)>=8?'street':'drive';
    const w=Math.min(70,Math.max(4,Math.abs(width)*s));
    const full=Array.from({length:xy.length/2},(_,i)=>project(xy[i*2],xy[i*2+1]));
    outer.push([w,full,kind]);
    let path=[];
    const flush=()=>{
      if(path.length>1){
        const pts=path.filter(([x,y],i)=>{
          if(!i||i===path.length-1)return true;
          const [a,b]=path[i-1],[c,d]=path[i+1];
          return Math.abs((x-a)*(d-y)-(y-b)*(c-x))>.001;
        });
        roads.push({pts,w,kind,mapped:true});
      }
      path=[];
    };
    for(let i=1;i<full.length;i++){
      const [x,y]=full[i-1],dx=full[i][0]-x,dy=full[i][1]-y;
      const span=clipFrame(full[i-1],full[i]);
      if(!span){flush();continue;}
      const [lo,hi]=span,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)*(hi-lo)/14));
      if(lo>0)flush();
      for(let j=0;j<=n;j++){
        const f=lo+(hi-lo)*j/n;
        const u=Math.max(0,Math.min(1540,x+dx*f)),v=Math.max(0,Math.min(890,y+dy*f));
        if(blocked(u,v,w/2+2)){flush();continue;}
        const prev=path.at(-1);
        if(!prev||Math.hypot(prev[0]-u,prev[1]-v)>.01)path.push([u,v]);
      }
      if(hi<1)flush();
    }
    flush();
  }
  return {blocks,roads,outer};
}

// Individual inspection scenes use metre units.
export function district(k,id,clearance){
  const data=neighborhoods[id];
  if(!data)return false;
  let n=0;
  for(const [x,z,w,d,deg,h] of data.b){
    const r=Math.hypot(x,z);
    if(r<clearance+Math.hypot(w,d)*.5||r>580)continue;
    const y=h||Math.min(16,4+w*d*.004), a=-deg*Math.PI/180;
    k.box(0x99a5a1,x,y*.5-1,z,w,y+1,d,a);
    k.box(n++%3?0x697f8c:0x966c59,x,y-.36,z,w+.6,.7,d+.6,a);
  }
  for(const [w,...xy] of data.r)for(let i=2;i<xy.length;i+=2){
    const x=xy[i-2],z=xy[i-1],dx=xy[i]-x,dz=xy[i+1]-z,l=Math.hypot(dx,dz);
    const r=Math.hypot(x+dx/2,z+dz/2);
    if(r<clearance+l/2||r>580)continue;
    k.box(0x5c676b,x+dx/2,-.15,z+dz/2,l+.1,.1,Math.abs(w),-Math.atan2(dz,dx));
  }
  return n>3;
}
