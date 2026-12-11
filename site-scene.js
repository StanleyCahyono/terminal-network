// Shared site-plan coordinates.  The farm, routes and shed axes are the same as
// the 2D plan.  Structures around the farm are illustrative, not a survey.
import * as T from './vendor/three.module.min.js';
import { route, siteSheds, siteMargins } from './schematic.js?v=44';
import { W, H, PCX, RY, DY, UY, WATER, OX, hashS } from './sch-base.js?v=42';

const V = (x, y, z) => new T.Vector3(x, y, z);
const tau = Math.PI * 2, clay='#ad4a37', gold='#ebaa37', steel='#497489', white='#eaf1ef', dark='#1f3846', chrome='#acc3ca';
const tint = new Map();
function color(css) {
  if (tint.has(css)) return tint.get(css);
  // Product swatches use oklch. Resolve through the browser's colour space.
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = steel; ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r,g,b] = ctx.getImageData(0,0,1,1).data;
  const c = new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace);
  tint.set(css,c); return c;
}

// Instance the pipe bundles, vessels and buildings by shape. Preserve per-part
// selection without thousands of scene objects and separate draw calls.
function parts(group, lite) {
  const forms = {
    box: new T.BoxGeometry(),
    drum: new T.CylinderGeometry(1,1,1,lite ? 24 : 52),
    post: new T.CylinderGeometry(1,1,1,8),
    cone: new T.CylinderGeometry(.14,1,1,lite ? 24 : 44),
    dome: new T.SphereGeometry(1,20,10),
    hoop: new T.TorusGeometry(1,.022,5,lite ? 26 : 48).rotateX(Math.PI/2),
    crown: new T.IcosahedronGeometry(1,0)
  };
  const mat = new T.MeshStandardMaterial({ roughness:.7, metalness:.12 });
  const pieces = new Map(), yAxis=V(0,1,0), q=new T.Quaternion(), scale=new T.Vector3();
  let owner, frame;
  // Reuse ship, vehicle and pier geometry at each berth's own scale and angle.
  function local(x,z,yaw,size,draw) {
    const saved=frame;
    frame=new T.Matrix4().makeRotationY(yaw).scale(V(size,size,size)).setPosition(x,0,z);
    if(saved)frame.premultiply(saved);
    try{draw();}finally{frame=saved;}
  }
  function put(name, clr, p, x,y,z,rot=0) {
    if (!pieces.has(name)) pieces.set(name,[]);
    const a = rot.isQuaternion ? rot : q.setFromAxisAngle(yAxis,rot);
    const m=new T.Matrix4().compose(p,a,scale.set(x,y,z));
    pieces.get(name).push([frame?m.premultiply(frame):m,clr,owner]);
  }
  const box = (x,y,z,w,h,d,c,r=0) => put('box',c,V(x,y,z),w,h,d,r);
  const cyl = (x,y,z,r,h,c,form='post') => put(form,c,V(x,y,z),r,h,r);
  function pipe(a,b,r,c) {
    const u=V(...a),v=V(...b),delta=v.clone().sub(u),len=delta.length();
    if(len<.01) return;
    put('post',c,u.lerp(v,.5),r,len,r,q.setFromUnitVectors(yAxis,delta.normalize()));
  }
  function run(points,r,c) {
    for(let i=1;i<points.length;i++) pipe(points[i-1],points[i],r,c);
  }
  function finish() {
    for(const [name,geo] of Object.entries(forms)){
      const all=pieces.get(name);
      if(!all){ geo.dispose(); continue; }
      const mesh=new T.InstancedMesh(geo,mat,all.length);
      const owners=[];
      all.forEach(([m,c,who],i)=>{mesh.setMatrixAt(i,m); mesh.setColorAt(i,color(c)); owners.push(who);});
      mesh.castShadow=true; mesh.receiveShadow=true;
      if (owners.some(Boolean)) mesh.userData.assets=owners;
      group.add(mesh);
    }
    pieces.clear();
  }
  return { put, box, cyl, pipe, run, finish, local, attach:mesh=>{
    if(frame)mesh.applyMatrix4(frame);group.add(mesh);
  }, tag:key=>{owner=key;} };
}

function yardTexture(L, gx, lite) {
  const cv=document.createElement('canvas'), scale=lite ? 1 : 2;
  cv.width=W*scale; cv.height=H*scale;
  const g=cv.getContext('2d');
  g.scale(scale,scale); g.fillStyle='#839e8f'; g.fillRect(0,0,W,H);
  let seed=45;
  for(let j=0;j<12000;j++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    g.fillStyle=(seed&128)?'#4f745c17':'#bfd4aa1c';
    g.fillRect((seed>>>15)%W,(seed>>>3)%H,2+seed%7,3);
  }
  g.lineJoin=g.lineCap='round';
  function stroke(pts,w,c,dash=[]){
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.setLineDash(dash);
    pts.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z));g.stroke();
  }
  function road(pts,w=26){
    stroke(pts,w+4,'#b8bfb9');stroke(pts,w,'#53626a');stroke(pts,1,'#f3df9b',[9,8]);
  }
  const a=L.marine ? WATER+35 : 44;
  road([[a,53],[1498,53],[1498,832],[a,832],[a,53]]);
  road([[a,438],[1498,438]],47);
  road([[326,53],[326,832]],22);road([[1174,53],[1174,832]],22);
  const {north,south}=siteMargins(L);
  for(const y of [north,south])if(y)road([[326,y],[1174,y]],20);
  if(north>215){
    g.fillStyle='#788c8d';g.fillRect(370,80,758,82);
    for(let j=0;j<6;j++)stroke([[1052+j*13,112],[1052+j*13,156]],1.25,'#f5efc6');
    road([[326,171],[1174,171]],16);
  }
  if(south && south<655){
    // Contour lines and a planted drainage strip outside the service ring.
    g.fillStyle='#678f7b';g.beginPath();g.roundRect(377,south+63,738,732-south,30);g.fill();
    g.fillStyle='#79a7aa';g.beginPath();g.roundRect(390,south+73,712,712-south,24);g.fill();
    stroke([[421,south+92],[649,south+92],[732,south+92]],1.2,'#a6cdcd',[12,10]);
  }
  for(const b of L.planBunds) {
    const poly=b.hull||[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]];
    g.fillStyle='#b3b9ae';g.beginPath();poly.forEach(([x,z])=>g.lineTo(x,z));g.closePath();g.fill();
  }
  if(gx){
    g.fillStyle='#6a787b';g.fillRect(OX-3,68,238,544);
    for(let i=0;i<6;i++) stroke([[OX+6+44*i,466],[OX+6+44*i,564]],1.4,'#fff2cc');
    stroke([[OX+6,516],[OX+226,516]],1,'#fff2cc');
    road([[OX+135,398],[OX+135,426],[1498,426]]);
    for(const s of gx.sh) {
      g.save();g.translate(s.cx,s.cy);g.rotate(s.ang*Math.PI/180);
      g.fillStyle='#46545c';g.fillRect(-s.lp/2,-s.wp/2-7,s.lp,s.wp+14);
      for(let i=0;i<=s.slots;i++) {
        const x=-s.lp/2+i*s.pA;
        stroke([[x,-s.wp/2-6],[x,s.wp/2+6]],1,'#f5ce62');
      }
      g.restore();
    }
  }
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// Three local wave bands, broken highlights and quay foam. Simulation time only
// affects the artwork. No claim is made about actual water or weather.
function basin(group,polygons=null) {
  const shader=new T.ShaderMaterial({
    uniforms:{time:{value:0},night:{value:0}},
    vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 p;uniform float time, night;
    void main(){
      float t=time*.65;
      vec2 s=p*vec2(41.,122.);
      float f=sin(s.y + sin(s.x*2.3+t)+t)+.6*cos(1.8*s.y-.6*s.x-t)+.42*sin(3.8*s.y+1.8*s.x+t);
      float sparkle=smoothstep(1.42,2.,f);
      vec3 c=mix(vec3(.011,.082,.155),vec3(.033,.265,.296),p.x);
      c+=sparkle*vec3(.16,.22,.24)+.011*f;
      c+=vec3(.09,.15,.17)*smoothstep(.945,1.,p.x+.006*f);
      gl_FragColor=vec4(c*mix(1.,.25,night),1.);
      #include <colorspace_fragment>
    }`
  });
  if(polygons) {
    for(const poly of polygons){
      const geo=surface(poly);
      const uv=geo.getAttribute('uv');
      // The shimmer is world aligned across all portions of the water.
      for(let i=0;i<uv.count;i++)uv.setX(i,.12+uv.getX(i)*.77);
      const sea=new T.Mesh(geo,shader);sea.position.y=-1.5;group.add(sea);
    }
    return shader.uniforms;
  }
  const sea=new T.Mesh(new T.PlaneGeometry(WATER+112,H),shader);
  sea.rotation.x=-Math.PI/2;sea.position.set((WATER-112)/2,-5,H/2);group.add(sea);
  return shader.uniforms;
}

function tanker(A,x,z,len,tr,accent,mooringX=118) {
  const {box,cyl,pipe,put}=A;
  const r=23, stern=z+len*.5, bow=z-len*.5;
  // Hull profile tapers at the bow and ends in a squared transom.
  const h=new T.Shape();
  h.moveTo(0,len/2);h.bezierCurveTo(19,len/2-22,r,len/2-39,r,len/2-64);
  h.lineTo(r,-len/2+12);h.quadraticCurveTo(r,-len/2,r-10,-len/2);
  h.lineTo(10-r,-len/2);h.quadraticCurveTo(-r,-len/2,-r,-len/2+12);
  h.lineTo(-r,len/2-64);h.bezierCurveTo(-r,len/2-39,-19,len/2-22,0,len/2);
  const hull=new T.Mesh(new T.ExtrudeGeometry(h,{depth:17,bevelThickness:1,bevelSize:1,bevelSegments:2}).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:'#253f50',roughness:.55}));
  hull.position.set(x,-6,z);hull.castShadow=hull.receiveShadow=true;hull.userData.pick='ship:'+tr.berth;
  A.attach(hull);
  box(x,12.4,z+11,43,1.2,len-44,clay);
  box(x,13,z+3,39,.8,len-84,'#688b8e');
  for(let i=0;i<6;i++){
    const zp=bow+51+(len-108)*(i+.5)/6;
    for(const d of [-1,1]){
      box(x+d*12,14,zp,14,1,(len-108)/6-2,'#b45135');
      cyl(x+d*13,15.4,zp,3.4,1.8,chrome);
      cyl(x+d*13,16.7,zp,2.8,.8,white);
      pipe([x+2*d,17,zp],[x+12*d,17,zp],.65,gold);
    }
  }
  for(let i=-2;i<=2;i++) box(x+i*1.65,16.1,z-3,1.2,1.5,len-88,i===0?accent:chrome);
  for(let i=0;i<4;i++) box(x,16+i*5.6,stern-33,34-i,5.8,24-i,white);
  box(x,38,stern-37,41,5,16,dark);box(x,41,stern-37,42,1.7,17,white);
  cyl(x-4,49,stern-37,.8,16,white);box(x-4,54,stern-37,12,1.3,1.8,white);
  cyl(x+7,29,stern-15,4.7,26,clay);cyl(x+7,43,stern-15,4.7,4,dark);
  for(const sign of [-1,1]){
    box(x+19*sign,25,stern-34,4.7,5,13,'#ed6b2c');
    pipe([x+20*sign,15,bow+47],[x+20*sign,15,stern-50],.7,white);
  }
  cyl(x,23,bow+26,.9,23,white);box(x,31,bow+26,11,1,1,white);
  for(const s of [-1,1]) pipe([x+11,13,z+s*(len/2-20)],[mooringX,8,z+s*(len/2+8)],.66,'#d4b67d');
}

function terminalTruck(A,x,z,yaw,size,col) {
  const {box,put}=A,cs=Math.cos(yaw),sn=Math.sin(yaw),p=(u,h,v)=>V(x+size*(u*cs+v*sn),size*h,z+size*(v*cs-u*sn));
  const b=(a,h,d,w,sy,l,c)=>put('box',c,p(a,h,d),w*size,sy*size,l*size,yaw);
  b(0,2.6,0,6.2,2.3,33,dark);b(0,6,-13,7.6,7.7,7.7,clay);b(0,8,-14,7.75,2.4,6,dark);b(0,10,-13,7.8,1.4,8,white);
  const orient=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,yaw,0,'YXZ'));
  put('drum',white,p(0,7,4),4.2*size,23*size,4.2*size,orient);
  for(const v of [-6.5,12])put('post',col,p(0,7,v),4.4*size,2.2*size,4.4*size,orient);
  b(0,11.25,4,2,.8,19,chrome);
  for(const d of [-14,-7,9,14])b(0,2,d,8.4,3.5,3.4,'#19282d');
}

function tankFarm(A,L,D,t) {
  const {box,cyl,pipe,put,tag,run}=A;
  for(const b of L.planBunds){
    const {x,y,w,h}=b, pts=b.hull||[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
    // Low, continuous perimeter curbs use the same hull as the plan.
    pts.forEach(([x,z],i)=>{
      const [u,v]=pts[(i+1)%pts.length],dx=u-x,dz=v-z;
      box((u+x)/2,2,(v+z)/2,Math.hypot(dx,dz)+1,4,2.2,'#d3d5ca',-Math.atan2(dz,dx));
    });
  }
  for(const a of Object.values(L.tanks)){
    const {cx:x,cy:z,r,k}=a, h=Math.min(87,Math.max(10,k.height*L.scale)), col=D.prod(k.code).color;
    const efr=/External/.test(k.roof), oos=k.status==='Out of service';
    tag('tank:'+k.id);
    cyl(x,1,z,r+2,2.2,'#657880','drum');
    cyl(x,h*.5+2,z,r,h,oos?'#849497':white,'drum');
    cyl(x,3.6,z,r*1.02,2.7,'#406878','drum');
    cyl(x,h-1.2,z,r*1.02,Math.min(4,h*.125),oos?dark:col,'drum');
    for(const a of [.35,.68])cyl(x,2+h*a,z,r,.7,'#c2cacf','hoop');
    const roof=2+h;
    if(efr){
      cyl(x,roof+.5,z,.94*r,1,chrome,'drum');
      cyl(x,roof+1.3,z,.78*r,1,'#8199a1','drum');
      pipe([x,roof+2,z],[x+r,roof+5,z],1.1,white);
    }else{
      cyl(x,roof+r*.065,z,r*1.02,r*.13,'#d7dfde','cone');
      cyl(x,roof+r*.13+1,z,r*.16,2,'#678592','drum');
    }
    cyl(x,roof+2.7,z,r*.985,1,gold,'hoop');
    const n=r>19 ? 14 : 8;
    for(let j=0;j<n;j++) {
      const dx=Math.cos(tau*j/n)*r*.985,dz=Math.sin(tau*j/n)*r*.985;
      cyl(x+dx,roof+1.5,z+dz,.48,3,gold);
    }
    // Service stair with a rising handrail along the front quadrant.
    const spiral=(f,raise)=>[x+(r+1.8)*Math.cos(2.3-1.75*f),2+f*h+raise,z+(r+1.8)*Math.sin(2.3-1.75*f)];
    for(let j=0;j<9;j++) {
      pipe(spiral(j/9,0),spiral((j+1)/9,0),1.35,steel);
      pipe(spiral(j/9,3),spiral((j+1)/9,3),.44,gold);
      pipe(spiral(j/9,0),spiral(j/9,3),.38,gold);
    }
    box(x+r*.83,roof,z+r*.5,7,1.5,6,steel);
    if(!L.atlas) {
      const path=a.path||[[a.nozX,a.nozY],[a.gapX,a.nozY],[a.gapX,a.row?DY:RY]];
      run(path.concat([[a.gapX,a.row?DY:RY]]).map(([x,z])=>[x,6.3,z]),1.65,chrome);
    } else if(a.est) {
      cyl(x,roof+3,z,r*1.02,1,gold,'hoop');
    }
    const led=A.assets.get('tank:'+k.id);
    led.pos=V(x,roof+7+r*.1,z);led.r=r;led.h=h;
  }
  tag(null);
}

// Live board values are read only from the same transfer list and bay board as
// the site plan. A signature changes when structural details need refreshing.
export function siteSnapshot(D,t) {
  const board=t.truck ? D.gantryBoard(t) : null;
  const roadBoard=D.unloadBoard?.(t);
  const active=D.TRANSFERS.filter(tr=>tr.term===t.id && tr.active);
  const signature=JSON.stringify([
    t.tanks.map(k=>[k.code,k.status==='Out of service',k.roof,k.height]),
    active.map(tr=>[tr.id,tr.state,tr.code,tr.src,tr.srcs,tr.dst,tr.berth,tr.node,!!tr.flow]),
    board && [Math.min(10,board.queue),board.bays.map(b=>[b.tr,b.phase==='Isolated',!!b.truck])],
    roadBoard?.bays.map(b=>[b.tr,b.bay,b.idle,!!b.truck])
  ]);
  return {board,roadBoard,active,signature};
}

export function makeSite(D,t,L,snap,lite=false) {
  if(L.atlas)return atlasScene(D,t,L.atlas,snap,lite);
  const group=new T.Group(),assets=new Map(),traces=[], {active,board}=snap;
  const A={...parts(group,lite),group,assets}, {tag,box,pipe,cyl,put,run}=A;
  const gx=siteSheds(L,t),start=L.marine?WATER:0;
  const add=(key,title,x,h,z,span,extra={})=>{
    const item={key,title,pos:V(x,h,z),span,...extra};assets.set(key,item); return item;
  };
  const concrete='#b6bebc';
  box((W+start)/2,-14,H/2,W-start,27,H,'#526e70');
  const terrain=new T.PlaneGeometry(W-start,H), uv=terrain.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setX(i,start/W+uv.getX(i)*(1-start/W));
  const ground=new T.Mesh(terrain,new T.MeshStandardMaterial({map:yardTexture(L,gx,lite),roughness:.96}));
  ground.receiveShadow=true; ground.position.set((W+start)/2,0,H/2);ground.rotation.x=-Math.PI/2;group.add(ground);
  const sea=L.marine?basin(group):null;
  if(sea) {
    box((WATER-112)/2,-16,H/2,WATER+112,20,H,'#1b5162');
    box(WATER+4,1,H/2,9,6,H,concrete);
    for(let j=15;j<H;j+=22)box(WATER+2,4,j,5,.8,10,'#e6b759');
    for(const b of L.berths) {
      const tr=active.find(a=>a.berth===b.name&&a.vessel), z=b.y;
      const key='ship:'+b.name;
      add(key,b.name,100,55,z,Math.max(370,b.len*1.6),{type:'ship',tr,berth:b.name});
      tag(key);
      box(128,6,z,46,6,87,concrete); box(169,6,z,54,5,17,chrome);
      for(const dx of [112,143,166,182])for(const s of [-1,1])cyl(dx,0,z+s*(dx<150?36:6),2.4,14,dark);
      for(const s of [-1,1]) {
        for(const [x,y] of [[91,z+s*b.len*.3],[118,z+s*(b.len*.5+8)]]) {
          box(x,5,y,16,5,17,concrete);
          cyl(x,0,y,5,11,dark);cyl(x,9,y,3,4,gold);
          pipe([x,6,y],[126,6,z+s*34],1.5,chrome);
        }
      }
      for(let j=0;j<b.nArms;j++){
        const zz=z-27+j*54/(b.nArms-1);
        const linked=tr && j===Math.floor(b.nArms/2);
        const path=[[121,10,zz],[121,38,zz],[104,55,zz],[linked?79:110,linked?18:29,linked?z:zz]];
        run(path,2.4,linked?D.prod(tr.code).color:gold);
        put('dome',chrome,V(...path[2]),3,3,3);box(122,13,zz,9,9,7,steel);
      }
      for(const off of [-4,0,4])run([[134,11,z+off],[312+off,11,z+off],[312+off,11,RY+off],[358,11,RY+off]],1.55,chrome);
      if(tr)tanker(A,54,z,b.len,tr,D.prod(tr.code).color);
      tag(null);
    }
  } else {
    const name=t.pipeIn||'Pipeline';
    const road=/Road/.test(name);
    tag('inlet');add('inlet',road?'Road receipt':'Pipeline',140,32,RY,420,{type:'inlet',name});
    box(135,1,RY,245,2,101,concrete);
    for(let i=0;i<3;i++){
      const z=RY-13+i*13;
      box(180,8,z,360,4,5,chrome);
      box(98,10,z,30,9,11,steel);
      cyl(98,18,z,5,9,clay);
      if(!road)box(35,12,z,64,10,10,steel);
    }
    tag(null);
  }
  const road=active.find(tr=>tr.type==='Road receipt');
  if(road||t.tanks.some(k=>/HEFA|FAME/.test(k.code))||/Road/.test(t.pipeIn||'')) {
    const x=sea?264:126,z=sea?760:555;
    add('road','Road receipt',x,31,z,262,{type:'road',tr:road});
    tag('road');box(x,1,z,109,2,72,concrete);
    const slots=snap.roadBoard?.bays||[], count=Math.max(2,slots.length);
    for(let j=0;j<count;j++) {
      const xx=x+(j-(count-1)/2)*Math.min(34,100/count), slot=slots[j];
      box(xx-12,11,z,3,22,3,steel);box(xx-4,22,z,20,2,6,gold);
      if(slot?.truck&&!slot.idle)terminalTruck(A,xx,z,0,1.32,slot.prod.color);
    }
    run([[x,6,z-30],[x+52,6,z-30],[x+52,6,RY],[358,6,RY]],2.3,chrome);
    tag(null);
  }
  for(const k of t.tanks)add('tank:'+k.id,k.id,0,0,0,245,{type:'tank',k});
  tankFarm(A,L,D,t);
  for(let j=338;j<1180;j+=26) {
    box(j,3,438,4,6,46,'#71838a');box(j,6,438,6,2,46,chrome);
  }
  for(const z of [RY-5,RY,RY+5,DY-5,DY,DY+5])box(770,8.4,z,920,3.8,3.8,z===RY||z===DY?white:steel);
  tag('pumps');add('pumps','Pump house',PCX,38,438,340,{type:'pumps'});
  for(const z of L.pys){
    box(PCX,2,z,65,4,42,concrete);box(PCX,7,z,36,7,16,steel);
    put('drum','#388094',V(PCX+5,16,z),10,23,10,new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2));
    box(PCX-15,17,z,12,16,15,chrome);
    run([[1187,8,DY],[1187,8,z],[PCX-13,8,z],[PCX-13,18,z]],2.8,chrome);
    run([[PCX+14,15,z],[1271,15,z],[1271,15,185]],2.4,steel);
  }
  if(L.blendBox){
    const b=L.blendBox;
    box(b.x+48,2,b.y+37,96,4,74,concrete);
    for(let j=0;j<4;j++){
      const x=b.x+15+22*j;
      cyl(x,18,b.y+37,8,33,j===0?gold:chrome,'drum');cyl(x,36,b.y+37,8,2,steel,'drum');
      run([[x,34,b.y+37],[x,34,b.y+12],[x,7,b.y+12],[1187,7,b.y+12]],1.4,steel);
    }
  }
  tag(null);
  if(gx&&board){
    add('gantry','Loading gantry',OX+118,61,L.top.y+L.top.h/2,460,{type:'gantry'});
    for(const shed of gx.sh){
      const {ang,lp,wp,pA,lw,along,nb,no0,hv,cx,cy,side}=shed,yaw=-ang*Math.PI/180;
      const at=(u,h,v)=>V(cx+u*Math.cos(yaw)+v*Math.sin(yaw),h,cy+v*Math.cos(yaw)-u*Math.sin(yaw));
      const beam=(x,y,z,w,h,d,c)=>put('box',c,at(x,y,z),w,h,d,yaw);
      const lift=Math.min(wp*.5,pA*.96,32);
      tag('gantry');
      beam(0,lift+1,hv,lp,3,3,steel);
      beam(0,lift+4,-wp*.42,lp+2,2.8,3,clay);
      beam(0,lift+4,wp*.42,lp+2,2.8,3,clay);
      const feed=shed.feed;
      run([[1271,15,185],[1271,15,feed[1]],[feed[0],15,feed[1]],[feed[0],lift+1,feed[1]]],1.6,steel);
      for(let j=0;j<=shed.slots;j++){
        const x=-lp/2+j*pA;
        for(const s of [-1,1])beam(x,lift/2,.42*wp*s,1.7,lift,1.7,steel);
        beam(x,lift+2,0,2.3,2.6,wp*.96,white);
      }
      for(let j=0;j<nb;j++) {
        const no=no0+j+1, b=board.bays[no-1], {lx,ly,av}=gx.bay[no];
        if(!b) continue;
        const p=at(lx,lift+5,ly), key='bay:'+no;
        tag(key);add(key,'Bay '+no,p.x,p.y,p.z,152,{type:'bay',no,tr:active.find(a=>a.id===b.tr)});
        const c=b.phase==='Isolated'?clay:b.prod?.color||steel;
        beam(lx,lift-1,av,3,3,3,c);beam(lx,lift+1,(hv+av)*.5,1.4,1.5,Math.abs(hv-av)+.6,chrome);
        beam(lx,lift+4,-side*wp*.41,pA*.74,3.7,4,c);
        if(b.truck&&b.phase!=='Isolated')terminalTruck(A,p.x,p.z,yaw+(along?Math.PI/2:side<0?0:Math.PI),
          Math.min(along?pA/42:wp/44,along?lw/13:pA/14,lift/13),c);
      }
    }
    tag('gantry');
    for(let j=0;j<Math.min(10,board.queue);j++)terminalTruck(A,OX+28+(j%5)*44,491+50*Math.floor(j/5),-Math.PI/2,1,steel);
    tag(null);
  } else if(t.hydrant){
    tag('apron');add('apron','Hydrant loop',1405,48,230,412,{type:'apron'});
    box(1401,1,232,222,2,290,concrete);
    for(const z of [130,230,330]){
      box(1406,2.2,z,205,.6,1.8,gold);
      put('dome',white,V(1425,16,z),66,9,9);
      for(const s of [-1,1]){
        box(1438,15,z+25*s,12,2.8,54,white,-.4*s);
        box(1474,17,z+10*s,8,2,26,white,-.3*s);
        box(1418,9,z+17*s,18,8.2,8.6,steel);
        box(1422,4.5,z+5*s,5,6,3,dark);
      }
      box(1476,23,z,13,18,2,steel);box(1374,20,z,7,4,11,dark);
    }
    tag(null);
  }
  // Workshop, weighbridge and operations block align with the dispatch road.
  const {north,south}=siteMargins(L);
  const buildings=[[1351,693,98,62,29],[1450,702,72,92,19],[1383,776,156,41,16],[1458,603,47,30,16]];
  if(north>215){
    buildings.push([425,118,102,50,26],[545,118,88,48,18],[646,118,61,61,22],[801,118,94,52,20],[908,118,76,44,16],[1000,118,76,55,27]);
    for(const x of [698,732]){
      cyl(x,12,122,15,24,'#dbe4e4','drum');
      cyl(x,25,122,15,2,clay,'drum');
      cyl(x,26,122,14,2,white,'drum');
    }
    for(const j of [0,1,3,4,5]){
      box(1058+13*j,3,140,8,6,19,j===3?clay:white);
      box(1058+13*j,6,140,7,2,11,steel);
    }
  }
  for(const [x,z,w,d,h] of buildings){
    box(x,h/2,z,w,h,d,'#ced7cf');box(x,h,z,w+4,2,d+4,steel);
    for(const s of [-1,1])box(x,h*.67,z+s*d/2,w-6,6,1,'#3f606e');
    for(let j=-1;j<=1;j++)box(x+j*17,h+3,z,12,5,11,chrome);
  }
  box(1350,1,599,107,2,22,steel);
  for(let j=0;j<11;j++)box(1302+j*9.5,2.3,599,2,1,19,chrome);
  const tree=(x,z,j)=>{
    const v=9+(j*17)%9;
    cyl(x,7,z,1.6,14,'#6e6252');put('crown',j%2?'#417566':'#4f8059',V(x,12,z),v,v*1.2,v,hashS(String(j))%6);
  };
  for(let j=0;j<44;j++){
    const x=start+26+j*(W-start-50)/43;
    tree(x,20+j%4,j);if(j%4)tree(x,864-j%6,j+7);
  }
  for(let j=0;j<22;j++)tree(W-13,94+j*34,j);
  for(const z of [north,south])if(z) {
    for(let i=0;i<38;i++)if(i%8!==2)tree(361+i*21,z+(z===north?-1:1)*(30+i%3),i+4);
    for(let i=0;i<7;i++) {
      const x=371+125*i;
      cyl(x,14,z+15,1,28,steel);box(x,28,z+12,4,2,10,white);
    }
  }
  for(const tr of active){
    const paused=tr.state!=='In progress', col=paused?gold:D.prod(tr.code).color;
    for(const path of route(L,tr)){
      if(path.length<2)continue;
      const pts=path.map(([x,z])=>[x,13.9,z]);
      run(pts,2.4,col);
      if(!paused)traces.push(new T.CurvePath());
      if(!paused) {
        const curve=traces.at(-1);
        for(let i=1;i<pts.length;i++){
          const a=V(...pts[i-1]),b=V(...pts[i]);if(a.distanceToSquared(b)>.01)curve.add(new T.LineCurve3(a,b));
        }
        if(!curve.curves.length)traces.pop();
      }
    }
  }
  return completeSite(A,traces,sea,lite);
}


// Surface vertices share the plan axes exactly. Texture UVs are geographic,
// independent of the polygon's orientation or concavity.
const radians = d => (d||0)*Math.PI/180;
function surface(poly){
  const shape=new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));
  const geo=new T.ShapeGeometry(shape).rotateX(-Math.PI/2);
  const coords=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  for(let i=0;i<uv.count;i++)uv.setXY(i,coords.getX(i)/W,1-coords.getZ(i)/H);
  return geo;
}
function outline(points) {
  // The cut edge of the study area runs around the drawing extents. The
  // separate inner perimeter follows the source polygon without convexifying.
  const pad=44, pts=[];
  for(const [x,z] of points)for(let j=0;j<8;j++){
    const u=x+pad*Math.cos(j*tau/8),v=z+pad*Math.sin(j*tau/8);
    pts.push([Math.min(W,Math.max(0,u)),Math.min(H,Math.max(0,v))]);
  }
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const edge=data=>{
    const run=[];
    for(const p of data) {
      while(run.length>1) {
        const a=run.at(-2),b=run.at(-1);
        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
        run.pop();
      }
      run.push(p);
    }
    return run.slice(0,-1);
  };
  return [...edge(pts),...edge(pts.reverse())];
}
function terrain(A,site,lite) {
  const {group,box,cyl,put}=A, {boundary,water,roads,buildings,bays,tanks}=site;
  const cv=document.createElement('canvas'), scale=lite?1:2;
  cv.width=W*scale;cv.height=H*scale;
  const ctx=cv.getContext('2d');
  ctx.scale(scale,scale);
  const path=pts=>{
    ctx.beginPath();for(const [x,z] of pts)ctx.lineTo(x,z);
  };
  const area=(pts,c)=>{path(pts);ctx.closePath();ctx.fillStyle=c;ctx.fill();};
  const line=(pts,w,c,dash=[])=>{
    path(pts);ctx.setLineDash(dash);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();
  };
  const local=(o,draw)=>{
    ctx.save();ctx.translate(o.x,o.y);ctx.rotate(radians(o.angle));draw();ctx.restore();
  };
  const ext=[...boundary,...water.flat(),...roads.flatMap(r=>r.pts)];
  for(const o of [...buildings,...bays]) {
    const a=radians(o.angle);
    for(const u of [-o.w/2,o.w/2])for(const v of [-o.h/2,o.h/2])
      ext.push([o.x+u*Math.cos(a)-v*Math.sin(a),o.y+u*Math.sin(a)+v*Math.cos(a)]);
  }
  for(const o of tanks)for(const u of [-1,1])for(const v of [-1,1])
    ext.push([o.x+u*(o.r+10),o.y+v*(o.r+10)]);
  const cut=outline(ext);
  let seed=hashS(site.id)>>>0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  ctx.lineJoin='round';ctx.lineCap='round';
  area(cut,'#819e86');
  area(boundary,'#a9ae9d');
  for(let i=0;i<24000;i++){
    ctx.fillStyle=random()<.5?'#6b7a6b26':'#c8d5ae30';
    ctx.fillRect(random()*W,random()*H,1+random()*9,1+random()*5);
  }
  for(const a of tanks){
    const r=a.r+Math.min(6,a.r*.15);
    ctx.beginPath();ctx.arc(a.x,a.y,r,0,tau);ctx.fillStyle=a.est?'#b09e79':'#c3c7b9';ctx.fill();
    ctx.lineWidth=1;ctx.strokeStyle='#697d75';ctx.stroke();
  }
  for(const b of buildings)local(b,()=>{
    ctx.fillStyle=b.kind==='apron'?'#9daaa8':'#889897';
    ctx.fillRect(-b.w/2-3,-b.h/2-3,b.w+6,b.h+6);
    if(b.kind==='apron'){
      for(let u=-b.w/2;u<b.w/2;u+=16)line([[u,-b.h/2],[u,b.h/2]],.62,'#60768155');
      for(let v=-b.h/2;v<b.h/2;v+=16)line([[-b.w/2,v],[b.w/2,v]],.62,'#60768155');
    }
  });
  for(const r of roads) {
    const w=Math.max(2,r.w);
    if(r.kind==='rail'){
      line(r.pts,w+3,'#938778');line(r.pts,w,'#514c46',[1.5,3.5]);
      line(r.pts,w*.64,'#c5ccce');line(r.pts,w*.39,'#68676b');continue;
    }
    const apron=r.kind==='apron',yard=r.kind==='yard';
    line(r.pts,w+3,apron?'#bccac4':'#c9cabe');
    line(r.pts,w,apron?'#77868a':yard?'#747e7f':'#536169');
    if(!yard||w>=7)line(r.pts,Math.min(w*.1,1.65),apron?'#f8c959':'#ece2ad',apron?[]:[7,6]);
  }
  for(const b of bays)local(b,()=>{
    ctx.fillStyle='#536168';ctx.fillRect(-b.w/2,-b.h*.6,b.w,b.h*1.2);
    for(const sign of [-1,1])line([[sign*b.w*.47,-b.h*.6],[sign*b.w*.47,b.h*.6]],1,'#f9da76');
  });
  const sides=(p,h,top,tint,width)=>{
    p.forEach(([x,z],i)=>{
      const [u,v]=p[(i+1)%p.length],len=Math.hypot(u-x,v-z);
      if(len>.05)box((x+u)*.5,top-h*.5,(z+v)*.5,len+.25,h,width,tint,-Math.atan2(v-z,u-x));
    });
  };
  sides(cut,15,-2.2,'#4e6568',1);
  sides(boundary,3.25,.8,'#dde0d3',2.6);
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map:tex,roughness:.9});
  for(const [poly,y] of [[cut,-2.2],[boundary,0]]){
    const mesh=new T.Mesh(surface(poly),mat);mesh.position.y=y;mesh.receiveShadow=true;group.add(mesh);
  }
  // Vegetation is allocated only on free green verge. Its seeded clusters are
  // contextual detail, never part of the source footprint.
  const polygon=pts=>{
    const p=new Path2D();for(const [x,z] of pts)p.lineTo(x,z);p.closePath();return p;
  };
  const ground=polygon(cut),inside=polygon(boundary),sea=water.map(polygon);
  ctx.setTransform(1,0,0,1,0,0);ctx.setLineDash([]);
  const roadShapes=roads.map(r=>{const p=new Path2D();r.pts.forEach(([x,z])=>p.lineTo(x,z));return [p,r.w+18];});
  const clear=(x,z)=>{
    if(!ctx.isPointInPath(ground,x,z)||ctx.isPointInPath(inside,x,z)||sea.some(p=>ctx.isPointInPath(p,x,z)))return false;
    if([...buildings,...bays].some(b=>Math.hypot(b.x-x,b.y-z)<Math.hypot(b.w,b.h)/2+7))return false;
    if(tanks.some(b=>Math.hypot(b.x-x,b.y-z)<b.r+8)||site.points.some(p=>Math.hypot(p.x-x,p.y-z)<35))return false;
    if(roadShapes.some(([p,w])=>{ctx.lineWidth=w;return ctx.isPointInStroke(p,x,z)}))return false;
    return true;
  };
  for(let i=0;i<90;i++){
    const x0=random()*W,z0=random()*H;
    if(!clear(x0,z0))continue;
    for(let j=0;j<7;j++){
      const x=x0+(random()-.5)*52,z=z0+(random()-.5)*54,v=5+random()*6;
      if(!clear(x,z))continue;
      cyl(x,v*.34,z,1,v+4,'#7c6551');
      put('crown',j%2?'#588567':'#406f5d',V(x,v*1.3,z),v,v*1.3,v,random()*tau);
    }
  }
}

function apronJet(A,w,d){
  const {box,put}=A;
  // An illustrative aircraft for apron context, scaled to the paved area.
  const count=Math.max(1,Math.min(3,Math.floor(w/d)));
  const size=Math.min(w/(count*145),d/147,1.4);
  for(let i=0;i<count;i++)A.local(-w/2+(i+.5)*w/count,0,0,size,()=>{
    box(0,.45,2,1.5,.6,123,gold);
    put('dome',white,V(0,12,0),7,7,60);
    put('dome',dark,V(0,15,-49),5,3,5);
    for(const s of [-1,1]){
      box(s*27,10,6,59,2.8,12,white,-s*.38);
      box(s*10,12,45,24,1.5,7,white,-s*.35);
      put('drum',steel,V(s*18,7,-5),4.6,17,4.6,new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2));
      box(s*7,4,6,3,8,5,dark);
    }
    box(0,22,48,2.2,17,10,steel);
    box(0,3,-36,2,6,4,dark);
  });
}
function warehouse(A,b){
  A.local(b.x,b.y,-radians(b.angle),1,()=>{
    const {w,h:d,kind}=b,{box}=A;
    if(kind==='apron'){apronJet(A,w,d);return;}
    const height=Math.min(33,Math.max(7,Math.min(w,d)*.46)), office=kind==='office';
    box(0,height/2,0,w,height,d,office?'#e2dfcc':'#c9d2cc');
    const roof=office?'#457488':kind==='industrial'?'#8c989b':'#698797';
    box(0,height+.5,0,w+1.6,1.7,d+1.6,roof);
    for(const s of [-1,1]){
      if(office)box(0,height*.68,s*d/2,w*.90,height*.21,.7,'#344f5d');
      else for(let x=7;x<w-3;x+=13)box(x-w/2,height*.35,s*d/2,Math.min(9,w*.26),height*.69,1,steel);
    }
    if(office&&d>16&&w>24){
      for(let x=9;x<w-6;x+=18)box(x-w/2,height+2.3,-d*.19,9,2.4,6,chrome);
    }else if(!office){
      for(let x=4;x<w;x+=7)box(x-w/2,height+1.4,0,.6,.5,d,chrome);
    }
  });
}
function drawBerth(A,b,tr,D) {
  const {tag,box,pipe,run,cyl,put}=A;
  const [lx,lz]=b.land,dx=lx-b.x,dz=lz-b.y;
  let yaw=Math.PI/2-radians(b.angle);
  if(Math.cos(yaw)*dx-Math.sin(yaw)*dz<0)yaw+=Math.PI;
  const size=b.len/240;
  const key='ship:'+b.name;
  tag(key);
  A.local(b.x,b.y,yaw,size,()=>{
    if(tr)tanker(A,0,0,240,tr,D.prod(tr.code).color,64);
    // T-head and loading arms. The local +X axis always faces the shore.
    box(74,5,0,39,7,79,'#bdc9c6');
    for(const s of [-1,1]){
      for(const x of [58,87])cyl(x,0,s*34,2.2,14,dark);
      for(const [x,z] of [[42,s*84],[64,s*128]]){
        box(x,5,z,16,5,17,'#acb7ba');cyl(x,0,z,5,11,dark);cyl(x,9,z,3,4,gold);
        pipe([x,6,z],[72,6,s*34],1.5,chrome);
      }
    }
    for(let j=-1;j<=1;j++){
      const z=j*22,linked=tr&&j===0;
      run([[67,10,z],[67,36,z],[49,52,z],[linked?19:52,linked?18:29,z]],2.2,linked?D.prod(tr.code).color:gold);
      put('dome',chrome,V(49,52,z),3,3,3);box(68,14,z,9,9,7,steel);
    }
    box(77,9.5,0,4,1,78,gold);
  });
  if(!b.remote){
    const x=b.x+Math.cos(yaw)*74*size,z=b.y-Math.sin(yaw)*74*size;
    const len=Math.hypot(lx-x,lz-z);
    if(len>.5)A.local((lx+x)/2,(lz+z)/2,-Math.atan2(lz-z,lx-x),1,()=>{
      box(0,5*size,0,len+3,6*size,21*size,'#b3c4c6');
      for(let j=-1;j<=1;j++)box(0,10*size,j*5*size,len,3*size,3*size,j===0?steel:chrome);
      for(let i=12;i<len;i+=Math.max(16,32*size))for(const s of [-1,1])cyl(i-len/2,0,s*8*size,1.7*size,10*size,dark);
    });
  }
  tag(null);
}
function bayFrame(A,b,row) {
  const {w,h:d}=b;
  const size=Math.min(w/14,d/45,2.2),lift=15*size;
  A.local(b.x,b.y,-radians(b.angle),1,()=>{
    const {box}=A, col=row?.phase==='Isolated'?clay:row?.prod?.color||steel;
    box(0,.13,0,w,.48,d,'#60727b');
    box(0,lift+2,0,w,1.6,d*.09,steel);
    for(const s of [-1,1]){
      box(0,lift+1,s*d*.39,w,2,1.8,clay);
      box(s*w*.48,.52,0,.87,.45,d,'#efe5b4');
      box(s*w*.44,lift,0,1.4,1.4,d*.87,white);
      for(const v of [-1,1])box(s*w*.44,lift*.5,v*d*.39,1.3,lift,1.3,steel);
    }
    box(0,lift+3,d*.4,w*.77,3,3,col);
    if(row?.truck&&row.phase!=='Isolated')terminalTruck(A,0,0,0,size,col);
  });
}

function atlasScene(D,t,site,snap,lite){
  const group=new T.Group(),assets=new Map(),traces=[];
  const A={...parts(group,lite),group,assets};
  const {tag,box,cyl,pipe}=A;
  const add=(key,title,x,h,z,span,extra)=>assets.set(key,{key,title,pos:V(x,h,z),span,...extra});
  const {board,active}=snap;
  const sea=site.water.length?basin(group,site.water):null;
  terrain(A,site,lite);
  const tanks={};
  for(const a of site.tanks){
    const k=t.tanks.find(k=>k.id===a.id);
    if(!k)continue;
    tanks[k.id]={...a,k,cx:a.x,cy:a.y};
    add('tank:'+k.id,k.id,a.x,24,a.y,Math.max(160,a.r*5),{type:'tank',k,est:a.est});
  }
  tankFarm(A,{atlas:site,tanks,scale:site.scale,planBunds:[]},D,t);
  for(const b of site.berths){
    const tr=active.find(tr=>tr.berth===b.name&&tr.vessel);
    add('ship:'+b.name,b.label||b.name,b.x,Math.max(21,b.len*.22),b.y,Math.max(190,b.len*1.64),{type:'ship',tr,berth:b.name,remote:b.remote,modelOnly:b.modelOnly});
    drawBerth(A,b,tr,D);
  }
  for(const b of site.buildings)warehouse(A,b);
  for(const b of site.bays){
    const data=board?.bays[b.no-1],key='bay:'+b.no;
    tag(key);add(key,'Bay '+b.no,b.x,Math.min(40,b.h*.5),b.y,Math.max(126,b.h*1.8),{type:'bay',no:b.no,est:b.est,tr:active.find(a=>a.id===data?.tr)});
    bayFrame(A,b,data);
  }
  tag(null);
  const end=tr=>tr.berth?'ship:'+tr.berth:tr.node||({
    'Road receipt':'road','Hydrant dispatch':'hydrant','Pipeline receipt':'inlet',
    'Rail loading':'rail','Pipeline dispatch':'pipeout','Truck dispatch':'gantry','Ship loading':'ship:'+tr.dst
  })[tr.type];
  for(const p of site.points){
    const {x,y:z,key,title}=p, type=p.kind==='hydrant'?'apron':p.kind;
    const routes=active.filter(a=>type==='pumps'?a.pump:type==='blend'?a.srcs?.length>1:end(a)===key);
    const span=type==='gantry'?Math.max(260,...site.bays.map(b=>Math.hypot(b.x-x,b.y-z)*2.9)):205;
    add(key,title,x,33,z,span,{type,tr:routes[0],routes,est:type==='gantry'&&site.bays.some(b=>b.est)});
    if(type==='gantry'||type==='apron'||type==='rail')continue;
    tag(key);
    const near=Math.min(...site.tanks.map(a=>Math.hypot(a.x-x,a.y-z)-a.r));
    const size=Math.max(.18,Math.min(1.25,site.scale*.63,near/37));
    A.local(x,z,0,size,()=>{
      box(0,.92,0,58,1.84,38,'#b1c1bc');
      if(type==='road'){
        const slots=snap.roadBoard?.bays||[];
        for(let i=0;i<2;i++) {
          const dx=i*24-12;
          box(dx-9,10,0,2,21,2,steel);box(dx,20,0,20,2,5,gold);
          if(slots[i]?.truck&&!slots[i].idle)terminalTruck(A,dx,0,0,.95,slots[i].prod?.color||steel);
        }
      }else if(type==='blend'){
        for(let j=0;j<3;j++){
          cyl((j-1)*18,14,0,7,27,chrome,'drum');
          cyl((j-1)*18,27,0,7,2,steel,'drum');
        }
      }else if(type==='pumps'){
        for(const sign of [-1,1]){
          box(0,3,9*sign,44,5,14,steel);
          A.put('drum','#267087',V(-6,11,9*sign),6,24,6,new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2));
          box(11,11,sign*9,11,13,11,chrome);
          pipe([-24,11,sign*9],[-18,11,sign*9],2,gold);
        }
      }else{
        for(const dz of [-10,0,10]){
          box(0,7,dz,52,4,4,chrome);box(0,8,dz,19,8,8,steel);cyl(0,15,dz,3,6,clay);
        }
      }
    });
    tag(null);
  }
  // Routing is indicative. Highlight only the endpoint links used by the
  // simulated transfer, without placing a fictitious main across every farm.
  const motion=new Map();
  for(const tr of active){
    const src=tanks[tr.src]?tr.src:end(tr),dst=tanks[tr.dst]?tr.dst:end(tr);
    for(const key of [src,dst,...(tr.srcs||[]).map(([id])=>id)]){
      if(key&&!motion.get(key)?.moving)motion.set(key,{tr,reverse:key===dst,moving:tr.state==='In progress'&&!!tr.flow});
    }
  }
  const remote=new Set(site.berths.filter(b=>b.remote||b.modelOnly).map(b=>'ship:'+b.name));
  for(const k of site.tanks)if(k.est)remote.add(k.id);
  for(const l of site.links) {
    if(remote.has(l.from)||remote.has(l.to))continue;
    const {tr,moving,reverse}=motion.get(l.from)||{};
    const pts=l.pts.map(([x,z])=>[x,tr?5:3.5,z]);
    const tint=tr?(moving?D.prod(tr.code).color:gold):'#80939a';
    if(pts.length<2)continue;
    A.run(pts,tr?1.86:1.02,tint);
    if(moving) {
      if(reverse)pts.reverse();
      const path=new T.CurvePath();
      for(let j=1;j<pts.length;j++){
        const u=V(...pts[j-1]),v=V(...pts[j]);
        if(u.distanceToSquared(v)>.01)path.add(new T.LineCurve3(u,v));
      }
      if(path.curves.length)traces.push(path);
    }
  }
  return completeSite(A,traces,sea,lite);
}

function completeSite(A,traces,sea,lite){
  const {group,assets}=A;
  A.finish();
  let dots;
  if(traces.length){
    const per=lite?2:4;
    dots=new T.InstancedMesh(new T.SphereGeometry(3,7,5),new T.MeshBasicMaterial({color:'#fbfff7'}),traces.length*per);
    dots.frustumCulled=false;group.add(dots);
  }
  const matrix=new T.Matrix4(),pos=V(0,0,0);
  function animate(s,night) {
    if(sea){sea.time.value=s;sea.night.value=night?1:0;}
    if(!dots)return;
    const n=dots.count/traces.length;
    traces.forEach((path,i)=>{
      for(let j=0;j<n;j++){
        path.getPoint((s*104/path.getLength()+j/n)%1,pos);
        dots.setMatrixAt(i*n+j,matrix.makeTranslation(pos.x,pos.y+1,pos.z));
      }
    });
    dots.instanceMatrix.needsUpdate=true;
  }
  function dispose(){
    const resources=new Set();
    group.traverse(obj=>{
      if(obj.geometry)resources.add(obj.geometry);
      if(obj.material){resources.add(obj.material);if(obj.material.map)resources.add(obj.material.map);}
      if(obj.isInstancedMesh)obj.dispose();
    });
    resources.forEach(r=>r.dispose());group.removeFromParent();
  }
  return {group,assets,animate,dispose};
}
