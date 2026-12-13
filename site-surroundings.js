// Approximate scenery outside the mapped footprint. Keep this layer separate
// from the operating model: nothing beyond the map is selectable or inventoried.
import * as T from './vendor/three.module.min.js';
import { W, H, hashS } from './sch-base.js?v=42';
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

export function surroundings(A,site,water,lite) {
  const {box,cyl,put,pipe,lamp}=A;
  const cw=6144, cx=W/2, cz=H/2, half=cw/2;
  const res=lite?1536:4096;
  const cv=document.createElement('canvas');cv.width=cv.height=res;
  const ctx=cv.getContext('2d'),scale=res/cw;
  ctx.scale(scale,scale);ctx.translate(half-cx,half-cz);
  let n=hashS(site.id+'sky')>>>0;
  function rnd(){n=(1664525*n+1013904223)>>>0;return n/4294967296;}
  const inside=(x,z,pad=0)=>x>-pad&&z>-pad&&x<W+pad&&z<H+pad;
  const wet=(x,z)=>water.some(poly=>inPoly(x,z,poly));
  const inland=['BOY','SMB','BIK','PLJ','KNO'].includes(site.id);
  const airport=!!site.points.find(p=>p.kind==='hydrant');
  const port=['SBY','VPK','UPG','PNJ'].includes(site.id);
  const grass='#838f6a',street='#52585a',pave='#999d91';
  ctx.fillStyle=grass;ctx.fillRect(cx-half,cz-half,cw,cw);
  const line=(path,w,c,dash=[])=>{
    ctx.beginPath();for(const [x,z] of path)ctx.lineTo(x,z);
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.setLineDash(dash);ctx.stroke();
  };
  // Irregular field boundaries and subtle relief in the background.
  for(let i=0;i<(lite?3200:7600);i++){
    const x=cx+cw*(rnd()-.5),z=cz+cw*(rnd()-.5);
    ctx.fillStyle=rnd()<.5?'#1736230e':'#f7efbd0b';
    ctx.fillRect(x,z,15+rnd()*126,16+rnd()*58);
  }
  const roadEnds=[];
  for(const {pts,w,kind} of site.roads.filter(r=>!r.mapped))for(const dir of [1,-1]){
    const [[x,z],[u,v]]=dir===1?pts:pts.slice().reverse();
    if(Math.min(x,z,W-x,H-z)>12)continue;
    const d=Math.hypot(x-u,z-v)||1;
    const dx=(x-u)/d,dz=(z-v)/d;
    const to=[x+dx*390,z+dz*390];
    const knots=[[x,z],[x+dx*115,z+dz*115],to];
    roadEnds.push({knots,w,kind});
  }
  const nearRoad=(x,z,pad)=>roadEnds.some(({knots:[[a,b],,[c,d]],w})=>{
    const u=c-a,v=d-b,f=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)));
    return Math.hypot(a+u*f-x,b+v*f-z)<pad+w*.6;
  });
  const flat=(x,z,w,h)=>!inside(x,z,Math.max(w,h)/2)&&!wet(x,z)&&!nearRoad(x,z,Math.hypot(w,h)/2)&&
    [-1,1].every(i=>[-1,1].every(j=>!wet(x+w*i*.53,z+h*j*.53)));
  const pitch=320, cellZ=235;
  const roofs=['#a7b6bc','#a5a597','#c4ccc8','#99aeb8','#beb8aa','#8e9da1'];
  const veneer=['#717f85','#9b9992','#718486','#818674'];
  const stacks=['#99503d','#b26942','#39706d','#486586','#b59c78','#5e7979'];
  for(let i=-8;i<9;i++)for(let j=-10;j<11;j++){
    const x=cx+i*pitch,z=cz+j*cellZ;
    if(inside(x,z,110)||site.outside&&Math.hypot(x-cx,z-cz)<Math.min(2850,site.scale*1450))continue;
    if(wet(x,z))continue;
    const far=Math.hypot(x-cx,z-cz)>1580;
    const built=rnd()>(airport?.64:inland?.65:.22);
    if(built){
      ctx.fillStyle=rnd()>.6?pave:'#888f85';
      ctx.fillRect(x-146,z-104,292,208);
      line([[x-159,z-117],[x+161,z-117]],13,street);
      line([[x-160,z-117],[x-160,z+118]],14,street);
      if(!far){
        line([[x-156,z-117],[x+150,z-117]],1.5,'#d0c399',[12,9]);
        lamp(x-156,14,z-117,1.3);
      }
    }
    if(!built)continue;
    if(port&&!far&&rnd()<.38&&flat(x,z,265,150)){
      for(let a=-2;a<=2;a++)for(let b=-3;b<=3;b++){
        if(rnd()<.17)continue;
        const u=x+44*a,v=z+17*b,y=8+8*Math.floor(3*rnd());
        box(u,y*.5-1.5,v,40,y,12,stacks[Math.floor(rnd()*stacks.length)]);
      }
      continue;
    }
    for(let k=0;k<(far?2:3);k++){
      const w=55+rnd()*73,d=27+rnd()*51,h=13+rnd()*(far?75:19);
      const u=x+(k===0?-71:66),v=z+(k===2?-53:42);
      if(!flat(u,v,w+12,d+10))continue;
      const color=veneer[Math.floor(rnd()*veneer.length)];
      box(u,h/2-1.6,v,w,h,d,color);
      box(u,h-1,v,w+3,2,d+3,roofs[Math.floor(rnd()*roofs.length)]);
      if(!far){
        for(let s=-1;s<=1;s++)box(u+s*w*.26,h+.4,v,9,1.7,d*.62,'#c6d0cd');
        box(u,h*.58,v+d/2,w*.92,4,1.1,'#374e5a');
        if(rnd()<.85)lamp(u,h*.53,v+d*.51,1.15);
      }
    }
  }
  for(const {knots,w,kind} of roadEnds){
    line(knots,w+4,'#b1b6a4');
    line(knots,w,kind==='yard'?'#686d68':street);
    if(kind!=='yard')line(knots,1.4,'#eee2ad',[9,8]);
  }
  if(site.outside){
    for(const [width,pts] of site.outside.roads){
      line(pts,width+2,'#979a90');
      line(pts,width,street);
      if(width>15)line(pts,1.1,'#ece5cc',[9,8]);
    }
    for(const [x,z,w,d,a,h] of site.outside.blocks){
      if(!flat(x,z,w,d)||Math.hypot(x-cx,z-cz)>3380)continue;
      box(x,h/2-1.6,z,w,h,d,'#acb1a8',-a);
      box(x,h-1.6,z,w+1,1.4,d+1,roofs[Math.floor(rnd()*roofs.length)],-a);
    }
  }
  const trees=lite?80:260;
  for(let i=0;i<trees;i++){
    const x=cx+(rnd()-.5)*3530,z=cz+(rnd()-.5)*2340;
    if(inside(x,z,16)||wet(x,z)||nearRoad(x,z,18))continue;
    const tone=['#355440','#557755','#688753','#435f42'][Math.floor(rnd()*4)];
    for(let k=0;k<(lite?3:7);k++){
      const u=x+rnd()*98-49,v=z+rnd()*67-34;
      if(inside(u,v,10)||wet(u,v)||nearRoad(u,v,13))continue;
      const r=7+rnd()*10;
      put('crown',tone,new T.Vector3(u,r*.69,v),r*.94,r,r*.86,rnd()*4);
    }
  }
  // Distant silhouettes fade into the air, away from the interactive yard.
  for(let i=0;i<(inland||airport?54:165);i++){
    const theta=rnd()*Math.PI*2,d=2470+rnd()*2350;
    const x=cx+Math.sin(theta)*d,z=cz+Math.cos(theta)*d;
    if(wet(x,z))continue;
    const height=(inland?60:184)*rnd()+38;
    box(x,height*.5-4,z,66+rnd()*112,height,71+rnd()*69,'#71838b');
    if(height>157)lamp(x,height,z,2.3,'#ff8160');
  }
  // Along a port, a few distant gantry silhouettes establish scale.
  if(port)for(const [x,z,yaw] of (site.id==='PNJ'?[[625,-560,1.57],[700,-840,1.57],[133,1280,1.57]]:site.id==='UPG'?[[1920,219,0],[2190,248,0]]:[[1920,298,0],[-415,457,0],[-695,458,0]])){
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
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  const plane=new T.Mesh(new T.PlaneGeometry(cw,cw).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:tex,roughness:1}));
  plane.position.set(cx,-1.6,cz);plane.receiveShadow=!lite;A.group.add(plane);
  const outer=new T.Mesh(new T.PlaneGeometry(31000,31000).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#697567'}));
  outer.position.set(cx,-4,cz);A.group.add(outer);
}
