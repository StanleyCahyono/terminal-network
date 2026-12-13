import * as T from './vendor/three.module.min.js';

// The street lamps and canopy strips share two draw calls. Depth testing lets
// wheels, kerbs and equipment mask the spill without a shadow map per fixture.
export function addSiteLights(group,site,lights) {
  const night=new T.Group();
  night.name='Yard lighting';
  night.visible=false;
  group.add(night);
  const count=lights.length+site.bays.length*2;
  if(!count)return night;
  const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
  const spill=new T.InstancedMesh(plane,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthTest:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false,
    vertexShader:`
      varying vec2 footprint;
      varying vec3 tint;
      void main(){
        footprint=uv*2.-1.;
        tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 footprint;
      varying vec3 tint;
      void main(){
        float r2=dot(footprint,footprint);
        float falloff=(1.-smoothstep(.35,1.,r2))*pow(1.+5.*r2,-1.5);
        gl_FragColor=vec4(tint,falloff);
      }`
  }),count);
  spill.name='Pavement illumination';
  spill.raycast=()=>{};
  night.add(spill);
  const matrix=new T.Matrix4(),size=new T.Vector3();
  let n=0;
  function pool(x,y,z,a,w,d,tint) {
    spill.setMatrixAt(n,matrix.makeRotationY(-a).scale(size.set(w,1,d)).setPosition(x,y,z));
    spill.setColorAt(n++,tint);
  }
  // The pole arms point at the carriageway. Aim the oval past the lamp head
  // and into the near lane. Intensities here are additive display values.
  const sodium=new T.Color(.175,.121,.063),led=new T.Color(.177,.165,.139);
  for(const [x,z,a] of lights)pool(x+8*Math.sin(a),.015,z-8*Math.cos(a),a,81,55,sodium);
  if(!site.bays.length)return night;

  const strips=new T.InstancedMesh(new T.BoxGeometry(),
    new T.MeshBasicMaterial({color:0xfff4d7,toneMapped:false}),site.bays.length*2);
  strips.name='Canopy luminaires';
  strips.raycast=()=>{};
  night.add(strips);
  let j=0;
  for(const b of site.bays){
    const a=b.angle*Math.PI/180,s=Math.min(b.w/6.3,b.h/15.3,site.scale*1.54);
    const girder=Math.min(b.h*.215,4.24*s)-.37*s;
    for(const side of [-1,1]){
      const x=b.x-side*girder*Math.sin(a),z=b.y+side*girder*Math.cos(a);
      strips.setMatrixAt(j++,matrix.makeRotationY(-a).scale(size.set(1.82*s,.085*s,.2*s)).setPosition(x,6.25*s,z));
      // Keep the spill on the raised slab, just over the wheel tracks.
      pool(x,.298*s,z,a,b.w*1.68,Math.min(17*s,b.h+8*s-2*girder),led);
    }
  }
  return night;
}
