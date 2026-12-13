import * as T from './vendor/three.module.min.js';
import { finish as surfaceFinish, finishFor } from './photo-materials.js';
const V=(...p)=>new T.Vector3(...p),steel='#497489';
const tint = new Map();
export function color(css) {
  if(css?.isColor)return css;
  if (tint.has(css)) return tint.get(css);
  // Product swatches use oklch. Resolve through the browser's colour space.
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = steel; ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const [r,g,b] = ctx.getImageData(0,0,1,1).data;
  const c = new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace);
  tint.set(css,c); return c;
}

// Loft the car body over its wheel arches, then taper the glazing into a
// rounded roof. All cars in a scene share these three indexed meshes.
function coachwork(part) {
  const sections=[];
  if(part==='body'){
    for(const side of [-1,1]){
      const half=[[0,2.17,.68,2.14],[2.1,2.19,.68,2.14]];
      for(let i=0;i<=10;i++){
        const a=i*Math.PI/10;
        half.push([3.05-.86*Math.cos(a),2.2,.8+.86*Math.sin(a),2.11-.075*i/10]);
      }
      half.push([4.05,2.19,.68,2.02],[4.63,2.08,.71,1.94],[4.9,1.83,.8,1.88],[4.98,1.46,.87,1.81]);
      for(const [z,w,lo,hi] of half)if(z||side===1)sections.push([z*side,w,lo,hi,w-.14]);
    }
    sections.sort((a,b)=>a[0]-b[0]);
  } else if(part==='glass'){
    for(const [z,h] of [[-2.96,2.22],[-2.67,2.5],[-1.36,3.37],[-.98,3.49],[.3,3.54],
      [2.08,3.5],[2.48,3.39],[3.48,2.64],[3.88,2.22]]){
      sections.push([z,1.99,1.99,h,1.99-(h-2.1)*.265]);
    }
  } else {
    sections.push([-1.49,1.55,3.26,3.43,1.49],[-1.12,1.68,3.31,3.56,1.52],
      [.3,1.69,3.36,3.62,1.53],[2.17,1.68,3.31,3.56,1.51],[2.58,1.57,3.24,3.43,1.46]);
  }
  const pos=[],idx=[];
  for(const [z,w,lo,hi,t] of sections){
    const d=Math.min(.14,(hi-lo)*.25),k=pos.length/3;
    for(const [x,y] of [[-w+.12,lo],[w-.12,lo],[w,lo+d],[t+.03,hi-d],[t-.07,hi],[0,hi+.055],
      [-t+.07,hi],[-t-.03,hi-d],[-w,lo+d]])pos.push(x,y,z);
    if(k)for(let i=0;i<9;i++){
      const a=k+i,b=k+(i+1)%9;
      idx.push(a-9,b-9,b,a-9,b,a);
    }
  }
  const end=pos.length/3-9;
  for(let i=1;i<8;i++)idx.push(0,i+1,i,end,end+i,end+i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}

// A small, repeatable cutout of leaf clusters. Crossed sprays break up the
// silhouette while a shaded core keeps the canopy dense at atlas distance.
function leafMaterial(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  let n=9403;
  const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<45;i++){
    const a=i*2.4,r=Math.sqrt(random())*95,x=128+Math.cos(a)*r,y=128+Math.sin(a)*r;
    for(let j=0;j<15;j++){
      const b=random()*6.28,d=random()*23,l=4+random()*6,c=Math.round(157+r*.47+random()*52);
      ctx.fillStyle='rgb('+c+','+c+','+c+')';
      ctx.beginPath();ctx.ellipse(x+Math.cos(b)*d,y+Math.sin(b)*d,l,l*.46,b,0,2*Math.PI);ctx.fill();
    }
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,alphaTest:.24,side:T.DoubleSide,roughness:1,metalness:0});
}
function leafSprays(lite){
  const pos=[],uv=[],normals=[],idx=[],count=lite?8:20;
  for(let i=0;i<count;i++){
    const n=V().setFromSphericalCoords(1,Math.acos(1-2*(i+.5)/count),i*2.4);
    const u=V(n.z,0,-n.x).normalize(),w=V().crossVectors(n,u),k=i*4;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const p=n.clone().multiplyScalar(.78+.18*Math.sin(i*6.9)).addScaledVector(u,x*.89).addScaledVector(w,y*.81);
      pos.push(...p.toArray());normals.push(...p.normalize().toArray());uv.push((x+1)/2,(y+1)/2);
    }
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);return geo;
}

// Instance the pipe bundles, vessels and buildings by shape. Preserve per-part
// selection without thousands of scene objects and separate draw calls.
export function parts(group, lite) {
  const forms = {
    box: new T.BoxGeometry(),
    drum: new T.CylinderGeometry(1,1,1,lite ? 24 : 52),
    post: new T.CylinderGeometry(1,1,1,lite?8:24),
    cone: new T.CylinderGeometry(.14,1,1,lite ? 24 : 44),
    dome: new T.SphereGeometry(1,20,10),
    hoop: new T.TorusGeometry(1,.022,5,lite ? 26 : 48).rotateX(Math.PI/2),
    crown: new T.IcosahedronGeometry(1,lite?0:1)
  };
  const finishes={crown:'masonry',branch:'masonry',leaves:'foliage',body:'paint',glass:'glass',roof:'paint',tyre:'rubber'};
  const materials=new Map();
  const material=kind=>{
    if(!materials.has(kind))materials.set(kind,kind==='foliage'?leafMaterial():surfaceFinish(kind));
    return materials.get(kind);
  };
  const pieces = new Map(), yAxis=V(0,1,0), q=new T.Quaternion(), scale=new T.Vector3();
  let owner, frame;
  // Reuse ship, vehicle and pier geometry at each berth's own scale and angle.
  function local(x,z,yaw,size,draw,y=0) {
    const saved=frame;
    frame=new T.Matrix4().makeRotationY(yaw).scale(V(size,size,size)).setPosition(x,y,z);
    if(saved)frame.premultiply(saved);
    try{draw();}finally{frame=saved;}
  }
  function put(name, clr, p, x,y,z,rot=0) {
    if(!forms[name]){
      if(name==='leaves')forms[name]=leafSprays(lite);
      else if(name==='branch')forms[name]=new T.CylinderGeometry(.54,1,1,lite?6:9);
      else if(name==='tyre'){
        // A closed tread and rolled sidewalls about local Y, before the axle rotation.
        const rim=[[0,-.5],[.77,-.5],[.94,-.44],[1,-.3],[1,.3],[.94,.44],[.77,.5],[0,.5]];
        forms[name]=new T.LatheGeometry(rim.map(p=>new T.Vector2(...p)),lite?12:28);
      }else if(finishes[name])forms[name]=coachwork(name);
    }
    const key=name+'|'+(finishes[name]||(lite?'paint':finishFor(color(clr))));
    if (!pieces.has(key)) pieces.set(key,[]);
    const a = rot.isQuaternion ? rot : q.setFromAxisAngle(yAxis,rot);
    const m=new T.Matrix4().compose(p,a,scale.set(x,y,z));
    pieces.get(key).push([frame?m.premultiply(frame):m,clr,owner]);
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
  const bulbs=[];
  function lamp(x,y,z,r=1,c='#ffbc6e'){
    const p=V(x,y,z);if(frame)p.applyMatrix4(frame);
    bulbs.push({p,r,c});
  }
  function finishLights(){
    if(!bulbs.length)return;
    const geo=new T.BufferGeometry().setFromPoints(bulbs.map(v=>v.p));
    geo.setAttribute('tint',new T.Float32BufferAttribute(bulbs.flatMap(v=>color(v.c).toArray()),3));
    geo.setAttribute('radius',new T.Float32BufferAttribute(bulbs.map(v=>v.r),1));
    const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute vec3 tint; attribute float radius; varying vec3 col;
        void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(7.0+radius*16000.0/max(-mv.z,1.0),4.0,56.0);
          col=tint*(1.0-smoothstep(1900.0,4800.0,-mv.z));}`,
      fragmentShader:`varying vec3 col;void main(){float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(sqrt(col),.65*exp(-d*4.)+1.0-smoothstep(.05,.20,d));}`});
    const lights=new T.Points(geo,m);lights.visible=false;
    lights.raycast=()=>{};group.add(lights);
    group.userData.lights=lights;
  }
  function finish() {
    finishLights();
    for(const [key,all] of pieces){
      const [name,kind]=key.split('|'),geo=forms[name];
      const mesh=new T.InstancedMesh(geo,material(kind),all.length);
      mesh.name=name+' '+kind;
      const owners=[];
      all.forEach(([m,c,who],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color(c));owners.push(who);});
      mesh.castShadow=true;mesh.receiveShadow=true;
      if(owners.some(Boolean))mesh.userData.assets=owners;
      group.add(mesh);
    }
    for(const [name,geo] of Object.entries(forms))if(![...pieces.keys()].some(key=>key.startsWith(name+'|')))geo.dispose();
    pieces.clear();
  }
  return { put, box, cyl, pipe, run, lamp, finish, local, attach:mesh=>{
    if(owner)mesh.traverse(o=>{if(o.isMesh)o.userData.pick=owner;});
    if(frame)mesh.applyMatrix4(frame);group.add(mesh);
  }, tag:key=>{owner=key;} };
}
