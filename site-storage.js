// Shell dimensions and product state come from the simulation. The steelwork,
// access fittings and paint are illustrative. Distances are in atlas units.
import * as T from './vendor/three.module.min.js';

const TAU=2*Math.PI, steel='#607583', zinc='#a2b3bc', yellow='#e59b22',
      charcoal='#374956', ivory='#e1e6e5';

function texture(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  const g=c.getContext('2d');
  draw(g,w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// The same mipmapped surfaces are shared across the entire yard. Model welds
// and roof panels as paint so they naturally disappear on the overview.
function shellMap(lite) {
  return texture(lite?512:1024,lite?256:512,(g,w,h)=>{
    const bg=g.createLinearGradient(0,0,0,h);
    for(const [y,c] of [[0,'#a4b2bf'],[.045,'#e0e5e7'],[.22,'#f6f6f0'],
      [.8,'#edf0ed'],[.95,'#ced6d6'],[1,'#889899']])bg.addColorStop(y,c);
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    let seed=359;
    const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
    for(let j=0;j<7;j++){
      const y=j*h/7;
      for(let i=-1;i<14;i++){
        const x=(i+(j%2)*.5)*w/14;
        g.fillStyle='rgba(77,91,99,'+rand()*.044+')';
        g.fillRect(x,y,w/14,h/7);
        g.fillStyle='#465e671c';g.fillRect(x,y,.95,h/7);
      }
      g.fillStyle='#56667654';g.fillRect(0,y,w,1.65);
      g.fillStyle='#ffffffbc';g.fillRect(0,y+1.65,w,1.2);
    }
    for(let i=0;i<280;i++) {
      const y=rand()>.72?.82:0;
      g.fillStyle='rgba(85,89,79,'+rand()*.048+')';
      g.fillRect(rand()*w,y*h,rand()*2+1,h*rand()*.19);
    }
  });
}

function roofMap(lite) {
  const n=lite?256:512;
  return texture(n,n,(g,w)=>{
    g.translate(w/2,w/2);g.scale(w/2,w/2);
    const col=g.createRadialGradient(0,0,0,0,0,1);
    for(const [r,c] of [[0,'#b2c2c8'],[.2,'#eaece7'],[.87,'#dce3e4'],[.98,'#bbcbd1'],[1,'#e5ebe8']])col.addColorStop(r,c);
    g.fillStyle=col;g.fillRect(-1,-1,2,2);
    for(let j=0;j<24;j++){
      g.rotate(TAU/24);g.beginPath();g.moveTo(0,0);g.arc(0,0,1,0,TAU/24);g.closePath();
      g.fillStyle=['#19374d09','#ffffff13','#19374d0e','#ffffff24'][j%4];g.fill();
      g.fillStyle='#596e8261';g.fillRect(.12,-.003,.88,.006);
      g.fillStyle='#ffffffa6';g.fillRect(.12,.003,.88,.006);
    }
    for(const r of [.33,.63,.89,.97]){
      g.beginPath();g.arc(0,0,r,0,TAU);g.strokeStyle='#44526455';g.lineWidth=.005;g.stroke();
    }
  });
}

function batch(A,geometry,material,rows,shadow=true) {
  if(!rows.length){geometry.dispose();material.map?.dispose();material.dispose();return;}
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  mesh.userData.assets=[];
  const m=new T.Matrix4();
  rows.forEach(([key,x,y,z,r,h,tint],i)=>{
    mesh.setMatrixAt(i,m.makeScale(r,h,r).setPosition(x,y,z));
    if(tint)mesh.setColorAt(i,new T.Color(tint));
    mesh.userData.assets.push(key);
  });
  // Retain the base finish so a stock layer can be removed without remeshing.
  if(shadow&&mesh.instanceColor)mesh.userData.tankFinish=mesh.instanceColor.array.slice();
  mesh.castShadow=mesh.receiveShadow=shadow;
  if(!shadow)mesh.raycast=()=>{};
  A.attach(mesh);
}

// A curved stencil on each side of the shell. One draw call and one atlas of
// actual tank IDs. Hits pass through the lettering to the tagged shell.
function stencils(A,tanks,lite) {
  const columns=5,rows=Math.ceil(tanks.length/columns),size=lite?112:200;
  const map=texture(size*columns,size*.5*rows,g=>{
    g.textAlign='center';g.textBaseline='middle';
    g.font='bold '+Math.round(size*.34)+'px Arial, sans-serif';g.fillStyle='#183544';
    tanks.forEach(({k},i)=>g.fillText(k.id,size*(i%columns+.5),size*.5*(Math.floor(i/columns)+.52),size*.89));
  });
  const pos=[],uv=[],idx=[];
  tanks.forEach(({cx:x,cy:z,r,markY,width},i)=>{
    const n=lite?6:10;
    for(const side of [-.34,Math.PI-.34]){
      for(let j=0;j<=n;j++){
        const a=side+width/r*(j/n-.5),rad=r*1.008;
        const v=pos.length/3;
        for(const b of [0,1]) {
          pos.push(x+rad*Math.sin(a),markY+(b-.5)*width*.5,z+rad*Math.cos(a));
          uv.push((i%columns+j/n)/columns,1-(Math.floor(i/columns)+1-b)/rows);
        }
        if(j<n)idx.push(v,v+2,v+1,v+2,v+3,v+1);
      }
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,alphaTest:.36,roughness:.76}));
  mesh.raycast=()=>{};mesh.receiveShadow=true;A.attach(mesh);
}

function access(A,r,h,u,base,angle,point,lite) {
  const {box,pipe,cyl}=A, top=base+h;
  const stairR=r+u*.63, sweep=h*1.26/stairR;
  const stepCount=lite?12:Math.min(90,Math.ceil(h/(u*.24)));
  const guard=1.17*u;
  const at=(f,rad,raise=0)=>point(angle+sweep*(1-f),rad,base+f*h+raise);
  for(let i=0;i<stepCount;i++) {
    const f=(i+.5)/stepCount;
    const tread=stairR*sweep/stepCount;
    box(...at(f,stairR),tread*1.1,lite?h/stepCount:u*.115,u*1.12,steel,angle+sweep*(1-f));
  }
  const sections=Math.max(7,Math.ceil(sweep*stairR/(u*(lite?3:1.8))));
  for(let j=0;j<sections;j++){
    const f=j/sections,next=(j+1)/sections;
    for(const height of lite?[0,guard]:[0,guard*.53,guard]){
      pipe(at(f,r+u*1.18,height),at(next,r+u*1.18,height),u*(height?.063:.104),height?yellow:charcoal);
    }
    pipe(at(f,r+u*1.18),at(f,r+u*1.18,guard),u*.058,yellow);
    if(!lite)pipe(at(f,r-u*.01,-u*.45),at(f,r+u*1.14),u*.084,steel);
  }
  box(...point(angle,r,top),u*2,u*.22,u*2.7,steel,angle);
  const outer=point(angle,r+1.23*u,top);
  const edge=(d,y)=>[outer[0]+Math.cos(angle)*u*d,top+u*y,outer[2]-Math.sin(angle)*u*d];
  for(const side of [-.9,.9])pipe(edge(side,0),edge(side,1.2),u*.068,yellow);
  for(const y of [.62,1.17])pipe(edge(-.9,y),edge(.9,y),u*.07,yellow);
  A.lamp?.(...edge(-.9,1.32),.38*u,'#ffbb79');
  // Perimeter guard and its supporting stanchions.
  const postCount=Math.max(12,Math.min(lite?20:48,Math.round(TAU*r/(u*2.55))));
  const railR=r-u*.23;
  for(let i=0;i<postCount;i++) {
    const a=angle+TAU*i/postCount,b=angle+TAU*(i+1)/postCount;
    cyl(...point(a,railR,top+guard*.52),u*.065,guard,yellow);
    // Leave a gap in the perimeter at the stair landing.
    if(i===0)continue;
    for(const f of lite?[1]:[.55,1])pipe(point(a,railR,top+guard*f),point(b,railR,top+guard*f),u*.065,yellow);
  }
}

export function storage(A,L,D,t,lite=false) {
  const {tag,box,cyl,pipe}=A, u=L.scale, tanks=Object.values(L.tanks);
  if(!tanks.length)return;
  const shells=[],roofs=[],shadows=[],ids=[];
  for(const [i,a] of tanks.entries()) {
    const {cx:x,cy:z,r,k}=a;
    const h=k.height*u,foot=.55*u,roof=h+foot, key='tank:'+k.id;
    const external=/External/.test(k.roof),internal=/Internal/.test(k.roof);
    const dark=k.status==='Out of service', product=dark?charcoal:D.prod(k.code).color;
    const point=(angle,rad,y)=>[x+rad*Math.sin(angle),y,z+rad*Math.cos(angle)];
    // A mounted access stair can start at any bearing. Pick a clear side of
    // the shell without moving the tank or its connection to the pipe run.
    const run=1.26*h/(r+.63*u);
    const width=Math.min(1.17*r,h*.74);
    let angle=[.41,-1.24,.83,1.58,-1.56,.66,-1.13][i%7]-.47*run;
    for(let n=0;n<12;n++){
      const start=angle+n*TAU/12;
      // Keep the stair out of the number panels on both faces.
      if(Math.abs(Math.sin(start+.47*run+.34))<Math.sin(.53*width/r+.15*run))continue;
      if(tanks.every(b=>{
        if(b===a||Math.hypot(b.cx-x,b.cy-z)>b.r+r+1.45*u)return true;
        for(let j=0;j<=8;j++){
          const [px,,pz]=point(start+run*j/8,r+u*.65,0);
          if(Math.hypot(b.cx-px,b.cy-pz)<b.r+u*.7)return false;
        }
        return true;
      })){angle=start;break;}
    }
    tag(key);
    const entry=A.assets.get(key);
    const rise=external?0:r*(internal?.16:.11);
    entry.pos.set(x,roof+rise+u*2.4,z);entry.r=r;entry.h=h;entry.rimY=roof+rise*.25+u*.22;
    entry.span=Math.max(5.3*r,3*h,46);
    shadows.push([null,x,.09,z,r*1.44+u,1]);
    // A few mapped centres fall outside the available parcel. Extend the
    // footing down to the lower terrain at those sites.
    cyl(x,(foot-2.25)/2,z,r+.45*u,foot+2.25,'#7f8d8d','drum');
    cyl(x,foot*.87,z,r+.38*u,foot*.26,'#b7bcb4','drum');
    shells.push([key,x,foot+h/2,z,r,h,dark?'#93a4ad':ivory]);
    ids.push({...a,markY:foot+.53*h,width});
    const band=(y,w,color)=>cyl(x,foot+y,z,r*1.008,w,color,'drum');
    // Horizontal trim rings are open sleeves, avoiding caps across the
    // visible interior of external floating-roof tanks.
    const trim=(y,w,color)=>{
      if(!external){band(y,w,color);return;}
      const n=lite?28:52;
      for(let j=0;j<n;j++)box(...point(TAU*j/n,r,foot+y),TAU*r/n*1.04,w,u*.13,color,TAU*j/n);
    };
    trim(u*.28,u*.53,steel);
    trim(.83*h,.086*h,product);
    if(a.est||(!k.replay&&k.q!=='Released'))trim(h*.76,u*.2,a.est?'#a866e2':k.q==='On hold'?'#ce4936':yellow);
    trim(h-.08*u,.2*u,charcoal);
    access(A,r,h,u,foot,angle,point,lite);
    if(external) {
      const deck=foot+Math.max(.42*u,Math.min(h-.37*u,D.stock(k).level*u/1000));
      cyl(x,deck-u*.12,z,r*.99,u*.24,charcoal,'drum');
      cyl(x,deck,z,r*.95,u*.2,zinc,'drum');
      cyl(x,deck+.11*u,z,r*.78,.15*u,'#8298a2','drum');
      for(const side of [-.5,.5]){
        const a=angle+u*side/r;
        pipe(point(a,r,roof),point(a,.24*r,deck+.25*u),u*.13,steel);
        pipe(point(a,r,roof+u),point(a,.24*r,deck+1.25*u),u*.06,yellow);
      }
    } else {
      roofs.push([key,x,roof+.5*rise,z,r*1.012,rise,internal?'#dbe3e7':'#f0f1ed']);
      // Narrow walkway and hatch at the apex. Cone radius at the crown is
      // 10% of the shell radius, so both ends follow the roof slope.
      const radius=Math.min(u*.76,r*.12);
      cyl(x,roof+rise,z,radius,u*.7,steel,'drum');
      cyl(x,roof+rise+.38*u,z,radius*1.14,u*.12,ivory,'drum');
      const walkWidth=Math.min(r*.18,.94*u);
      for(let j=0;j<3;j++){
        const side=(j-1)*walkWidth*.34,dx=side*Math.cos(angle),dz=-side*Math.sin(angle);
        const start=point(angle,r*.107,roof+rise+.15*u),end=point(angle,r*.98,roof+.17*u);
        pipe([start[0]+dx,start[1],start[2]+dz],[end[0]+dx,end[1],end[2]+dz],walkWidth*.184,steel);
        if(!lite&&j===2&&r>6*u){
          const onWalk=f=>[start[0]*(1-f)+end[0]*f+dx,start[1]*(1-f)+end[1]*f,start[2]*(1-f)+end[2]*f+dz];
          const a=onWalk(0),b=onWalk(1);
          pipe([a[0],a[1]+u,a[2]],[b[0],b[1]+u,b[2]],.051*u,zinc);
          const posts=Math.ceil(.87*r/(2.2*u));
          for(let p=0;p<=posts;p++){
            const [x,y,z]=onWalk(p/posts);
            cyl(x,y+u*.5,z,u*.058,u,zinc);
          }
        }
      }
      const q=angle+.72;
      cyl(...point(q,r*.74,roof+rise*.31+.26*u),.51*u,.53*u,steel,'drum');
      cyl(...point(q,r*.74,roof+rise*.31+.57*u),.6*u,.12*u,ivory,'drum');
      if(!lite&&internal)for(let j=0;j<6;j++){
        const a=angle+.45+TAU*j/6;
        cyl(...point(a,r*.88,roof+rise*.15+.18*u),u*.25,u*.41,zinc);
        cyl(...point(a,r*.88,roof+rise*.15+.42*u),u*.34,u*.13,steel);
      }
    }
  }
  tag(null);
  const n=lite?28:52;
  batch(A,new T.CylinderGeometry(1,1,1,n,1,true),new T.MeshStandardMaterial({
    map:shellMap(lite),side:T.DoubleSide,roughness:.62,metalness:.09
  }),shells);
  const cone=new T.CylinderGeometry(.1,1,1,n);
  const {position:p,uv}=cone.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+1)*.5,(p.getZ(i)+1)*.5);
  batch(A,cone,new T.MeshStandardMaterial({map:roofMap(lite),roughness:.65,metalness:.13}),roofs);
  const shade=texture(128,128,g=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    for(const [r,opacity] of [[0,.6],[.69,.57],[.76,.26],[.9,.069],[1,0]])
      grad.addColorStop(r,'rgba(15,29,38,'+opacity+')');
    g.fillStyle=grad;g.fillRect(0,0,128,128);
  });
  batch(A,new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    map:shade,transparent:true,depthWrite:false,toneMapped:false
  }),shadows,false);
  stencils(A,ids,lite);
}
