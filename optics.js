// Scene-linear HDR resolve for the perspective site and equipment cameras.
// Keep HTML controls and labels out of the optical path. No history buffer,
// so a port cut, fast orbit or paused replay never leaves a ghost image.
import * as T from './vendor/three.module.min.js';

const vertexShader = `
  varying vec2 screen;
  void main(){
    screen=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;

const common = `
  varying vec2 screen;
  uniform sampler2D radiance, zBuffer;
  uniform vec2 texel, clipPlanes;
  float distanceAt(vec2 uv){
    float d=texture2D(zBuffer,uv).x;
    return clipPlanes.x*clipPlanes.y / mix(clipPlanes.y,clipPlanes.x,d);
  }
`;

// Reconstruct camera-space positions at actual depth texel centres. Use
// the nearer neighbour on each axis so silhouettes don't darken the sky.
// A bounded spiral covers both wheel contact and distant foundation edges.
const gather = common + `
  uniform vec2 invFocal;
  uniform float metres;
  vec3 pointAt(vec2 uv){
    return vec3((uv*2.-1.)*invFocal,-1.)*distanceAt(uv);
  }
  vec3 tangentAt(vec2 uv,vec2 stepUv,vec3 p){
    vec3 a=pointAt(uv+stepUv)-p, b=p-pointAt(uv-stepUv);
    return abs(a.z)<abs(b.z)?a:b;
  }
  float contact(vec2 uv){
    vec3 p=pointAt(uv);
    if(-p.z>clipPlanes.y*.996)return 0.;
    vec3 normal=cross(tangentAt(uv,vec2(texel.x,0.),p),tangentAt(uv,vec2(0.,texel.y),p));
    normal*=inversesqrt(max(1e-25,dot(normal,normal)));
    float pixelWidth=-2.*p.z*invFocal.y*texel.y;
    float radius=clamp(1.65*metres/pixelWidth,7.,34.);
    float range=radius*pixelWidth*1.6;
    float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec2 dir=vec2(cos(angle),sin(angle));
    float ao=0.;
    for(int i=0;i<14;i++){
      float t=(float(i)+.5)/14.;
      vec2 tap=uv+floor(dir*(1.5+radius*t*t)+.5)*texel;
      vec3 delta=pointAt(tap)-p;
      float d2=max(dot(delta,delta),1e-10);
      float elevation=(dot(normal,delta)-.19*pixelWidth)*inversesqrt(d2);
      ao+=max(0.,elevation-.055)*max(0.,1.-d2/(range*range));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return min(.57,ao*(2.18/14.));
  }
  vec3 bright(vec2 p){
    vec3 c=texture2D(radiance,p).rgb;
    float peak=max(max(c.r,c.g),c.b);
    return c*(clamp(peak-.92,0.,5.)/max(.001,peak));
  }
  void main(){
    vec2 uv=(floor(screen/texel)+.5)*texel;
    vec2 d=texel*.68;
    vec3 glow=bright(screen+d)+bright(screen-d)+bright(screen+vec2(-d.x,d.y))+bright(screen+vec2(d.x,-d.y));
    gl_FragColor=vec4(glow*.25,contact(uv));
  }
`;

// Edge-aware reconstruction prevents occlusion from bleeding out across
// rooflines. Only the bright portion of the original radiance is scattered.
const resolve = common + `
  uniform sampler2D gathered;
  uniform vec2 halfStep;
  uniform float scatter;
  void main(){
    vec3 color=texture2D(radiance,screen).rgb;
    float z=distanceAt(screen);
    vec2 centre=(floor(screen/halfStep)+.5)*halfStep;
    float ao=0.,weight=0.;
    vec3 bloom=vec3(0.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 offset=vec2(float(i),float(j));
      vec2 uv=centre+offset*halfStep;
      vec4 s=texture2D(gathered,uv);
      float dz=(distanceAt((floor(uv/texel)+.5)*texel)-z)/max(.0001,z);
      vec2 q=(uv-screen)/halfStep;
      float w=1./(1.+dot(q,q)*1.8+dz*dz*36000.);
      ao+=s.a*w;weight+=w;
      bloom+=s.rgb+texture2D(gathered,screen+offset*halfStep*2.65).rgb;
    }
    color*=1.-ao/max(weight,.08);
    color+=bloom*(scatter/18.);
    gl_FragColor=vec4(max(color,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Stationary sub-code-value dither to prevent low-light sky banding.
    gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.;
  }
`;

export function cameraEffects(renderer, lite, unitsPerMetre=1) {
  const direct = {enabled:false,render:(scene,camera)=>renderer.render(scene,camera),dispose(){}};
  if (lite || !renderer.extensions.has('EXT_color_buffer_float')) return direct;
  const gl=renderer.getContext();
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
  const size=new T.Vector2(), step=new T.Vector2(), halfStep=new T.Vector2();
  const hdr=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  });
  hdr.texture.name='Terminal radiance';
  const half=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  half.texture.name='Terminal contact shading and highlights';
  const uniforms={
    radiance:{value:hdr.texture},zBuffer:{value:hdr.depthTexture},gathered:{value:half.texture},
    texel:{value:step},halfStep:{value:halfStep},clipPlanes:{value:new T.Vector2()},
    invFocal:{value:new T.Vector2()},metres:{value:unitsPerMetre},scatter:{value:.07}
  };
  const material=(fragmentShader,toneMapped)=>new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,toneMapped,depthTest:false,depthWrite:false
  });
  const first=material(gather,false),last=material(resolve,true);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const triangle=new T.Mesh(geometry,first),screenCamera=new T.OrthographicCamera();
  triangle.frustumCulled=false;
  return {
    enabled:true,
    render(scene,camera,night=false){
      renderer.getDrawingBufferSize(size);
      const {x:w,y:h}=size;
      if(!w||!h)return;
      if(w!==hdr.width||h!==hdr.height||!step.x){
        // Allow multisampling where the GPU can resolve floating-point
        // colour and depth without a large second set of high-DPI buffers.
        hdr.samples=w*h<=2200000 && samples.includes(4)?4:0;
        hdr.setSize(w,h); half.setSize(Math.ceil(w/2),Math.ceil(h/2));
        step.set(1/w,1/h);halfStep.set(1/half.width,1/half.height);
      }
      const proj=camera.projectionMatrix.elements;
      uniforms.invFocal.value.set(1/proj[0],1/proj[5]);
      uniforms.clipPlanes.value.set(camera.near,camera.far);
      uniforms.scatter.value=night?.17:.065;
      const previous=renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(hdr);
        renderer.render(scene,camera);
        triangle.material=first;
        renderer.setRenderTarget(half);
        renderer.render(triangle,screenCamera);
      } finally {
        renderer.setRenderTarget(previous);
      }
      triangle.material=last;
      renderer.render(triangle,screenCamera);
    },
    dispose(){
      hdr.dispose();half.dispose();first.dispose();last.dispose();geometry.dispose();
    }
  };
}
