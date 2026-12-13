import * as T from './vendor/three.module.min.js';

// The shared offset keeps all sight glasses in a view synchronized with
// pauses, reverse transfers and reduced motion.
export function flowClock() {
  const t=new T.Texture();
  t.matrixAutoUpdate=false;
  return t;
}
export function liquid(color,clock,tube=true,cycles=4,opacity=0) {
  const m=new T.MeshPhysicalMaterial({color,roughness:.095,metalness:0,ior:1.44,clearcoat:1,clearcoatRoughness:.08,transparent:true,depthWrite:false,opacity});
  m.onBeforeCompile=shader=>{
    shader.uniforms.stream={value:clock.offset};
    shader.uniforms.repeats={value:cycles};
    shader.vertexShader='varying vec2 flowUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nflowUv='+ (tube?'uv':'uv.yx')+';');
    shader.fragmentShader='varying vec2 flowUv; uniform vec2 stream; uniform float repeats;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float theta=6.2831853*flowUv.y;
      float phase=flowUv.x*repeats+stream.y+stream.x;
      float swell=sin(6.283185*phase+sin(3.0*theta+3.1*phase)*1.3);
      float ripple=sin(17.1*phase-2.0*theta+1.65*swell);
      float streak=pow(clamp(.5+.5*cos(3.0*theta+.3*swell+.15*ripple),0.,1.),9.);
      float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
      diffuseColor.rgb*=.62+.2*swell+.13*ripple+.25*streak;
      diffuseColor.rgb+=vec3(.26,.28,.3)*(rim+.6*streak);
    `).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.045;');
  };
  m.customProgramCacheKey=()=>tube?'liquid-tube':'liquid-cylinder';
  return m;
}
const V=(...p)=>new T.Vector3(...p);
export function swept(points,r) {
  const path=new T.CurvePath(), ps=points.map(p=>V(...p)).filter((p,i,a)=>!i||p.distanceTo(a[i-1])>.001);
  let a=ps[0];
  const line=b=>{if(a.distanceTo(b)>.001)path.add(new T.LineCurve3(a,b));a=b;};
  for(let i=1;i<ps.length-1;i++){
    const b=ps[i],c=ps[i+1],bend=Math.min(3.4*r,.43*b.distanceTo(ps[i-1]),.43*b.distanceTo(c));
    const start=b.clone().lerp(a,bend/b.distanceTo(a)),end=b.clone().lerp(c,bend/b.distanceTo(c));
    line(start);
    path.add(new T.QuadraticBezierCurve3(start,b,end));
    a=end;
  }
  if(ps.length>1)line(ps.at(-1));
  return path;
}
export function coupling(A,at,dir,r,bolts=true){
  const d=dir.clone().normalize(),n=V(0,1,0);
  if(Math.abs(d.y)>.95)n.set(1,0,0);
  const u=n.cross(d).normalize(),v=d.clone().cross(u);
  const rod=(p,a,b,radius,c)=>A.pipe(p.clone().addScaledVector(d,a*r).toArray(),p.clone().addScaledVector(d,b*r).toArray(),radius*r,c);
  rod(at,-1.21,1.21,1.13,'#899ca5');
  rod(at,-.45,.45,1.59,'#243e49');
  for(const s of [-1,1])rod(at,s*.08,s*.42,1.68,'#becdd0');
  if(bolts)for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    rod(at.clone().addScaledVector(u,1.38*r*Math.sin(a)).addScaledVector(v,1.38*r*Math.cos(a)),-.61,.61,.134,'#425460');
  }
}
export function pipeline(A,points,r,color,moving,lite,traces){
  const path=swept(points,r);if(!path.curves.length)return;
  const length=path.getLength(),n=Math.min(500,Math.max(12,Math.ceil(length/(r*1.8))));
  const geo=new T.TubeGeometry(path,n,r,lite?8:16,false);
  const m=new T.MeshPhysicalMaterial({color:moving?0xd5e8ed:color,metalness:moving?0:.78,roughness:moving?.075:.29,clearcoat:moving?1:.25,ior:1.46,
    transparent:moving,opacity:moving?.21:1,depthWrite:!moving});
  const sleeve=new T.Mesh(geo,m);
  sleeve.userData.routePoints=points;
  sleeve.castShadow=true;sleeve.receiveShadow=true;sleeve.renderOrder=2;A.attach(sleeve);
  if(moving){
    const clock=flowClock();traces.push(clock);
    const body=new T.Mesh(new T.TubeGeometry(path,n,.91*r,lite?8:16,false),liquid(color,clock,true,length/(18*r),.98));
    body.renderOrder=1;A.attach(body);
  }
  const ends=length>9*r?[2*r/length,1-2*r/length]:[.5];
  for(const f of ends)coupling(A,path.getPointAt(f),path.getTangentAt(f),r,!lite);
  if(!lite)for(let s=48*r;s<length-12*r;s+=55*r)
    coupling(A,path.getPointAt(s/length),path.getTangentAt(s/length),r,moving);
  return sleeve;
}

// Derivative-filtered aggregate and expansion joints stay sharp at ground level.
export function pavement(material,pitch=5){
  material.onBeforeCompile=s=>{
    s.uniforms.jointPitch={value:pitch};
    s.vertexShader='varying vec3 grade;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`
      #include <worldpos_vertex>
      grade=(modelMatrix * vec4(transformed,1.)).xyz;`);
    s.fragmentShader='varying vec3 grade; uniform float jointPitch;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 metre=grade.xz/jointPitch;
      vec2 grain=floor(metre*180.);
      float noise2d=fract(52.982*fract(dot(grain,vec2(.06711056,.00583715))));
      vec2 seam=abs(fract(metre+.5)-.5);
      float dist=min(seam.x,seam.y);
      float footprint=max(length(fwidth(metre)),.0001);
      float joint=(1.-smoothstep(.001,.002+footprint,dist))*(1.-smoothstep(.002,.045,footprint));
      diffuseColor.rgb*=1.-.22*joint+.26*(noise2d-.5)*(1.-smoothstep(.004,.02,footprint));
    `);
  };
  return material;
}
