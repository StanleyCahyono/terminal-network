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
  const materials=new Map();
  const material=kind=>{if(!materials.has(kind))materials.set(kind,surfaceFinish(kind));return materials.get(kind);};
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
    const key=name+'|'+(lite?'paint':finishFor(color(clr)));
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
