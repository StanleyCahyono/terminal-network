// One sea surface for the site, the detached harbour and the close-up jetty.
// The static mask tracks the actual quay and berth geometry in world space.
// R = shallows, G = hull / structure occlusion, B = illuminated fittings.
import * as T from './vendor/three.module.min.js';

export function harbourField(lite, width=1540, height=890, x0=0, z0=0, resolution=1) {
  const cv=document.createElement('canvas'), scale=resolution*(lite?.5:1);
  cv.width=width*scale; cv.height=height*scale;
  const ctx=cv.getContext('2d');
  ctx.scale(scale,scale);
  ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
  ctx.translate(-x0,-z0);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
  const texture=new T.CanvasTexture(cv);
  texture.flipY=false;
  function line(u,v,x,z,w,c){
    ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(x,z);
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
  }
  return {texture,ctx,line,bounds:new T.Vector4(x0,z0,width,height)};
}

// A periodic, directional spectrum. Bake height and its analytic slopes once
// for the whole app. An individual material owns only its GPU copy and mask.
// Mip filtering averages the short waves at altitude and grazing angles.
let spectrum;
function waveTexture() {
  const n=256;
  if(!spectrum){
    const surface=new Float32Array(n*n*3), sine=new Float32Array(n);
    for(let i=0;i<n;i++)sine[i]=Math.sin(2*Math.PI*i/n);
    let seed=419;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let k=0;k<46;k++){
      const frequency=3+k*.64,a=(random()-.5)*1.68;
      const x=Math.round(frequency*Math.sin(a)),z=Math.round(frequency*Math.cos(a));
      const phase=Math.floor(n*random()),amp=(.55+.45*random())/frequency;
      for(let j=0,p=0;j<n;j++)for(let i=0;i<n;i++){
        const t=(phase+x*i+z*j)&255, slope=sine[(t+64)&255]*amp;
        surface[p++]+=x*slope;
        surface[p++]+=z*slope;
        surface[p++]+=sine[t]*amp;
      }
    }
    const bytes=new Uint8ClampedArray(n*n*4);
    for(let i=0,p=0;i<bytes.length;i+=4){
      bytes[i]=128+surface[p++]*28;
      bytes[i+1]=128+surface[p++]*14;
      bytes[i+2]=128+surface[p++]*92;
      bytes[i+3]=random()*255;
    }
    spectrum=new Uint8Array(bytes.buffer);
  }
  const tile=new T.DataTexture(spectrum,n,n);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;tile.needsUpdate=true;
  return tile;
}

// Perturb the normal before Three's physical lighting so highlights follow
// the active sun, HDR sky and shadow map. The extra projected mask samples
// approximate local reflections without a second scene render.
export function harbourWater(mask,{lite=false,scale=1,light=true,id}={}) {
  const time={value:0},night={value:light?0:1},waves=waveTexture();
  const material=new T.MeshStandardMaterial({roughness:.23,metalness:0});
  material.name='Harbour water';
  const river=id==='PLJ', island=id==='SMB'||id==='BIK';
  const deep=new T.Color(river?0x284946:island?0x105766:0x104354);
  const shelf=new T.Color(river?0x607966:island?0x369b96:0x337a7d);
  material.customProgramCacheKey=()=>lite?'harbour-light-v1':'harbour-full-v1';
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      seaTime:time,seaNight:night,waves:{value:waves},coast:{value:mask.texture},
      coastBounds:{value:mask.bounds},seaScale:{value:scale},deep:{value:deep},shelf:{value:shelf}
    });
    shader.vertexShader='varying vec2 harbourXZ;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nharbourXZ=(modelMatrix*vec4(transformed,1.)).xz;');
    shader.fragmentShader=`
      ${lite?'#define PORT_LITE':''}
      varying vec2 harbourXZ;
      uniform float seaTime,seaNight,seaScale;
      uniform vec3 deep,shelf;
      uniform vec4 coastBounds;
      uniform sampler2D waves,coast;
      vec3 portMask(vec2 p){
        vec2 uv=(p-coastBounds.xy)/coastBounds.zw;
        vec2 edge=min(uv,1.-uv)*coastBounds.zw;
        return texture2D(coast,uv).rgb*smoothstep(0.,4.,min(edge.x,edge.y));
      }
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec2 metres=harbourXZ/seaScale;
      float t=seaTime;
      mat2 wind=mat2(.940,-.342,.342,.940);
      mat2 crossing=mat2(.819,.574,-.574,.819);
      vec2 p=wind*metres;
      // The swells transport the higher bands. Wave speeds diminish with length.
      vec4 swell=texture2D(waves,(p+vec2(.37,2.91)*t)/131.)-.5;
      vec2 advect=swell.rg*.52;
      vec4 chop=texture2D(waves,(crossing*p+advect+vec2(-.21,1.62)*t)/34.7)-.5;
      vec4 ripples=texture2D(waves,(p+chop.rg*.11+vec2(.27,.75)*t)/8.13)-.5;
      vec2 slope=swell.rg*.182+(chop.rg*crossing)*.255+ripples.rg*.194;
      #ifndef PORT_LITE
        vec4 capillary=texture2D(waves,(crossing*p+vec2(-.11,.29)*t)/1.77)-.5;
        slope+=(capillary.rg*crossing)*.129;
      #endif
      vec3 contact=portMask(harbourXZ+slope*seaScale*.72);
      slope=(slope*wind)*vec2(.79,1.)*(1.-contact.g*.26);
      vec3 seaNormal=normalize(vec3(slope.x,1.,slope.y));
      normal=mat3(viewMatrix)*seaNormal;
      float footprint=length(fwidth(metres));
      roughnessFactor=.166+.137*smoothstep(.11,2.9,footprint)+.065*contact.g;
      float depthMix=.14+.97*contact.r+.12*swell.b;
      #ifndef PORT_LITE
        depthMix+=.34*(texture2D(waves,metres/942.).b-.5);
      #endif
      diffuseColor.rgb=mix(deep,shelf,clamp(depthMix,0.,1.));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.23,.29,.42),seaNight)*(1.+.32*chop.b+.29*swell.b);
    `).replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      material.specularColor=vec3(.02037); // Fresnel at normal incidence, IOR 1.333
    `).replace('#include <opaque_fragment>',`
      vec3 Vsea=inverseTransformDirection(geometryViewDir,viewMatrix);
      vec3 Rsea=reflect(-Vsea,seaNormal);
      vec2 projected=Rsea.xz/max(.22,Rsea.y);
      vec3 nearImage=portMask(harbourXZ+projected*(4.9*seaScale));
      vec3 farImage=portMask(harbourXZ+projected*(14.5*seaScale));
      float shadow=clamp(.52*contact.g+.38*nearImage.g+.19*farImage.g,0.,.84);
      float grazing=pow(1.-clamp(dot(seaNormal,Vsea),0.,1.),5.);
      float fresnel=.02037+.97963*grazing;
      vec3 sky=mix(vec3(.81,.89,.96),vec3(.12,.37,.65),smoothstep(-.08,.68,Rsea.y));
      sky*=mix(vec3(1.),vec3(.052,.089,.134),seaNight);
      vec3 reflectedSky=sky*fresnel;
      #ifndef PORT_LITE
        reflectedSky=mix(reflectedSky,reflectedLight.indirectSpecular,.49-.31*seaNight);
      #endif
      outgoingLight=totalDiffuse*(1.-fresnel)+reflectedSky+min(reflectedLight.directSpecular,vec3(5.));
      outgoingLight*=1.-shadow;
      float lamps=contact.b*.16+nearImage.b*.39+farImage.b*.72;
      #ifndef PORT_LITE
        lamps+=portMask(harbourXZ+projected*(24.*seaScale)).b*.31;
        float froth=smoothstep(.24,.44,contact.r)*smoothstep(.21,.43,chop.b+capillary.a*.24);
        outgoingLight+=vec3(.31,.38,.37)*froth*(1.-.87*seaNight);
      #endif
      outgoingLight+=vec3(1.,.55,.19)*lamps*(.035+1.62*seaNight)*(.93+1.53*ripples.a);
      #include <opaque_fragment>
    `);
  };
  material.addEventListener('dispose',()=>{mask.texture.dispose();waves.dispose();});
  return {material,time,night};
}
