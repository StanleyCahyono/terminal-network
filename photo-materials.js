// Physical finishes and metre-scaled photographic surfaces shared by every viewer.
import * as T from './vendor/three.module.min.js';
import { RGBELoader } from './vendor/RGBELoader.js';
import { terrain } from './site-terrain.js';
const root = new URL('./assets/pbr/', import.meta.url);
const textures = new Map();
function texture(file) {
  if (!textures.has(file)) {
    let done;
    const ready = new Promise(resolve => { done = resolve; });
    const map = new T.TextureLoader().load(new URL(file, root).href,
      () => done(true), undefined, () => done(false));
    map.photoReady = ready;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 8;
    map.userData.sharedPhoto = true;
    textures.set(file, map);
  }
  return textures.get(file);
}
export function finish(kind = 'paint') {
  const settings = {
    paint: { roughness: .34, metalness: .12, clearcoat: .7, clearcoatRoughness: .23 },
    metal: { roughness: .28, metalness: .92 },
    rubber: { roughness: .96, metalness: 0 },
    masonry: { roughness: .91, metalness: 0 },
    glass: { roughness: .07, metalness: .15, clearcoat: 1, clearcoatRoughness: .04 }
  };
  return new T.MeshPhysicalMaterial(settings[kind] || settings.paint);
}
// Preserve the public colour-based kit API while batching different surface finishes.
export function finishFor(css) {
  const c = new T.Color(css), max = Math.max(c.r,c.g,c.b), min = Math.min(c.r,c.g,c.b);
  if (max < .027) return 'rubber';
  if (max - min > max * .3) return 'paint';
  if (max > .75) return 'paint';
  if (max > .27) return 'metal';
  return 'masonry';
}
export function photoPavement(material, pitch = 5, asphalt = false, albedo = false, lite = false) {
  const prefix = asphalt ? 'aerial_asphalt_01' : 'concrete_floor_worn_001';
  // Use dedicated samplers so yard UVs and rotated slab dimensions never stretch detail.
  material.normalMap = lite ? null : texture(prefix + '_normal.jpg');
  material.roughnessMap = lite ? null : texture(prefix + '_roughness.jpg');
  material.normalScale = new T.Vector2().setScalar(asphalt ? .72 : .62);
  material.roughness = lite ? .87 : 1;
  if (albedo) {
    material.map = texture(prefix + '_albedo.jpg');
    material.map.colorSpace = T.SRGBColorSpace;
    material.color.set(0xffffff);
  }
  const loaded=new T.Vector3();
  [material.map,material.normalMap,material.roughnessMap].forEach((m,i)=>{
    if(m?.image?.width)loaded.setComponent(i,1);
    else m?.photoReady?.then(ok=>loaded.setComponent(i,ok?1:0));
  });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    before?.(shader);
    shader.uniforms.photoPitch = { value: pitch };
    shader.uniforms.pavementNoise = { value: variation() };
    shader.uniforms.pavementReady = { value: loaded };
    shader.vertexShader = `
      varying vec2 photoPosition;
      #ifdef USE_INSTANCING
        attribute float instanceMetre;
      #endif
    ` + shader.vertexShader.replace('#include <worldpos_vertex>',`
      #include <worldpos_vertex>
      // Follow the bearing of the quay even when the plane was rotated in geometry.
      mat4 basis=modelMatrix;
      float units=1.;
      #ifdef USE_INSTANCING
        basis*=instanceMatrix;
        if(instanceMetre>0.)units=instanceMetre;
      #endif
      vec3 p=(basis*vec4(transformed,1.)).xyz/units;
      vec2 along=normalize(basis[0].xz);
      photoPosition=vec2(dot(p.xz,along),dot(p.xz,vec2(along.y,-along.x)));
      #ifdef USE_INSTANCING
        // Project the exposed edges vertically so their normal frame has two axes.
        if(abs(normal.y)<.5)photoPosition=vec2(abs(normal.x)>.5?photoPosition.y:photoPosition.x,p.y);
      #endif
    `);
    shader.fragmentShader = `
      varying vec2 photoPosition;
      uniform float photoPitch;
      uniform sampler2D pavementNoise;
      uniform vec3 pavementReady;
    ` + shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 panel=photoPosition/photoPitch;
      vec3 age=texture2D(pavementNoise,panel*.005).rgb-.5;
      vec2 surfaceUv=panel+age.xy*.28;
      float joint=0.;
      ${asphalt ? '' : `
        // Saw cuts and darkened shoulders. Integrate each narrow cut over
        // the pixel footprint so distant concrete never becomes a grid.
        vec2 seam=panel/vec2(.96,1.22)+.5;
        vec2 width=max(fwidth(seam),vec2(.0001));
        vec2 gap=abs(fract(seam)-.5);
        vec2 cut=(1.-smoothstep(.0018-.5*width,.0018+.5*width,gap))*min(vec2(1.),.005/width);
        vec2 dirt=(1.-smoothstep(vec2(0.),.045+width,gap))*min(vec2(1.),.045/width);
        joint=.60*max(cut.x,cut.y)+.17*max(dirt.x,dirt.y);
      `}
      ${albedo ? `
        #ifdef USE_MAP
          vec3 scan=texture2D(map,surfaceUv).rgb;
          #ifdef USE_COLOR
            // Batch tint already supplies the traffic wear and base tone.
            vec3 detail=clamp(1.+(scan-${asphalt ? '.13' : '.096'})*${asphalt ? '3.2' : '8.'},vec3(.52),vec3(1.58));
            diffuseColor.rgb*=mix(vec3(1.),detail,pavementReady.x);
          #else
            diffuseColor.rgb*=mix(vec3(.22),scan,pavementReady.x);
          #endif
          diffuseColor.rgb*=1.+.30*age.y+.22*age.z-joint;
        #endif
      ` : '#include <map_fragment>'}
    `).replace('#include <normal_fragment_maps>', `
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 sampled=texture2D(normalMap,surfaceUv).xyz*2.-1.;
        sampled.xy=(sampled.xy-${asphalt ? '.067' : '0.'})*normalScale;
        #ifndef USE_TANGENT
          tbn=getTangentFrame(-vViewPosition,normal,surfaceUv);
        #endif
        normal=normalize(mix(normal,tbn*sampled,pavementReady.y));
      #else
        #include <normal_fragment_maps>
      #endif
    `).replace('#include <roughnessmap_fragment>', `
      float roughnessFactor=roughness;
      #ifdef USE_ROUGHNESSMAP
        roughnessFactor*=mix(.85,clamp(texture2D(roughnessMap,surfaceUv).g+.16*age.z+.3*joint,.40,1.),pavementReady.z);
      #endif
    `);
  };
  material.customProgramCacheKey = () => 'photo-pavement-v3-'+pitch+'-'+asphalt+'-'+albedo;
  material.needsUpdate = true;
  return material;
}

// A small mipmapped noise tile gives grass and aggregate a fine grain that
// averages out in the distance. Share it between site rebuilds like the photos.
export function variation() {
  if (!textures.has('variation')) {
    const bytes = new Uint8Array(128 * 128 * 4);
    let seed = 4417;
    for (let i = 0; i < bytes.length; i++) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      bytes[i] = seed >>> 24;
    }
    const map = new T.DataTexture(bytes,128,128);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.magFilter = T.LinearFilter;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.userData.sharedPhoto = true;
    map.needsUpdate = true;
    textures.set('variation',map);
  }
  return textures.get('variation');
}

// Macro paint and material masks use the same site UVs. Each channel controls
// one finish (concrete, asphalt, gravel). Unpainted areas are soil or grass.
export function yardMaterial(tex, mask, pitch, lite, site) {
  const material = new T.MeshStandardMaterial({map:tex,roughness:.96,alphaTest:.46});
  material.yardMask = mask; // Site-owned, released with the macro map.
  const aerial = site ? terrain(site) : null;
  const grain = texture('yard-grain.png');
  grain.colorSpace = T.SRGBColorSpace;
  const maps = {};
  for (const [key,source] of [['road','aerial_asphalt_01'],['slab','concrete_floor_worn_001']]) {
    maps[key+'Color'] = texture(source+'_albedo.jpg');
    maps[key+'Color'].colorSpace = T.SRGBColorSpace;
    if (!lite) {
      maps[key+'Normal'] = texture(source+'_normal.jpg');
      maps[key+'Rough'] = texture(source+'_roughness.jpg');
    }
  }
  // Independent fallbacks keep one unavailable image from disabling other layers.
  const scans = Object.values(maps);
  const ready = {value:scans.every(m=>m.image?.width) ? 1 : 0};
  const grainReady = {value:grain.image?.width ? 1 : 0};
  const aerialReady = {value:aerial?.map?.image?.width ? 1 : 0};
  material.yardReady = Promise.all([
    Promise.all(scans.map(m=>m.photoReady)).then(results=>{ ready.value = results.every(Boolean) ? 1 : 0; }),
    grain.photoReady.then(ok=>{ grainReady.value = ok ? 1 : 0; }),
    Promise.resolve(aerial?.ready).catch(()=>false).then(ok=>{ aerialReady.value = ok ? 1 : 0; })
  ]);
  material.customProgramCacheKey = () => (lite ? 'yard-light-v2' : 'yard-full-v2') + (aerial ? '-aerial' : '');
  material.onBeforeCompile = shader => {
    for (const [name,value] of Object.entries(maps)) shader.uniforms[name] = {value};
    shader.uniforms.yardReady = ready;
    shader.uniforms.yardMask = {value:mask};
    shader.uniforms.yardNoise = {value:variation()};
    shader.uniforms.yardPitch = {value:pitch};
    shader.uniforms.yardGrain = {value:grain};
    shader.uniforms.grainReady = grainReady;
    if (aerial) {
      shader.uniforms.yardAerial = {value:aerial.map};
      shader.uniforms.aerialTransform = {value:aerial.transform};
      shader.uniforms.aerialReady = aerialReady;
    }
    shader.vertexShader = `
      varying vec2 yardUv;
      uniform float yardPitch;
      ${aerial ? 'varying vec2 aerialUv; uniform mat3 aerialTransform;' : ''}
    ` + shader.vertexShader.replace('#include <worldpos_vertex>',`
      #include <worldpos_vertex>
      vec2 yardXZ=(modelMatrix*vec4(transformed,1.)).xz;
      yardUv=yardXZ*vec2(1.,-1.)/yardPitch;
      ${aerial ? 'aerialUv=(aerialTransform*vec3(yardXZ,1.)).xy;' : ''}
    `);
    shader.fragmentShader = `
      varying vec2 yardUv;
      uniform sampler2D yardMask, yardNoise, roadColor, slabColor, yardGrain;
      uniform float yardReady, grainReady;
      ${aerial ? 'varying vec2 aerialUv; uniform sampler2D yardAerial; uniform float aerialReady;' : ''}
      ${lite ? '' : 'uniform sampler2D roadRough, slabRough, roadNormal, slabNormal;'}
    ` + shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 region=texture2D(yardMask,vMapUv).rgb;
      float grass=max(0.,1.-dot(region,vec3(1.)));
      // One coordinate system across the site and district. Bend and rotate
      // the sample axes at each scale to break up the texture's square lattice.
      mat2 turn=mat2(.8,.6,-.6,.8);
      vec2 fieldUv=turn*yardUv;
      vec3 basin=texture2D(yardNoise,fieldUv/1536.).rgb-.5;
      vec3 patchNoise=texture2D(yardNoise,turn*fieldUv/340.+.019*basin.rg).rgb-.5;
      vec3 tuft=texture2D(yardNoise,fieldUv/83.+.012*patchNoise.gb).rgb-.5;
      vec3 clumps=texture2D(yardNoise,turn*fieldUv*.047+.011*tuft.rg).rgb-.5;
      vec3 grain=texture2D(yardNoise,fieldUv*.58).rgb-.5;
      // Sample a five-metre footprint of pavement coverage, independently
      // of the two ground meshes' mask resolutions. Dust softens the verges.
      vec2 groundPixel=fwidth(yardUv);
      vec2 band=fwidth(vMapUv)/clamp(groundPixel,vec2(.00001),vec2(1.));
      vec3 nearby=textureGrad(yardMask,vMapUv,vec2(band.x,0.),vec2(0.,band.y)).rgb;
      float verge=smoothstep(.018,.39,dot(nearby,vec3(.8,1.,.55))+.11*clumps.r)*grass;
      float dryness=.71*basin.r+.52*patchNoise.g+.38*tuft.r+.22*clumps.b+.57*verge;
      float dry=smoothstep(-.18,.32,dryness);
      float soil=smoothstep(.27,.55,dryness+.16*grain.b);
      // Weather the scans around their linear mean. Reserve markings from
      // the stronger variations and keep the normal and roughness maps aligned.
      vec2 roadUv=yardUv*.62+patchNoise.rg*.29;
      vec2 slabUv=turn*yardUv+.32*patchNoise.bg;
      float asphalt=texture2D(roadColor,roadUv).g;
      float concrete=texture2D(slabColor,slabUv).g;
      float paint=smoothstep(.45,.68,max(diffuseColor.r,diffuseColor.g));
      float wear=clamp((asphalt-.13)*3.45+patchNoise.b*.31+.22*tuft.g,-.48,.52);
      float stain=clamp((concrete-.096)*9.+.21*tuft.b+.23*patchNoise.r,-.37,.38);
      float weather=dot(region.rg,vec2(stain,wear))*yardReady*(1.-.86*paint);
      diffuseColor.rgb*=1.+weather+region.b*(.82*grain.r+.38*clumps.r+.23*tuft.b+.18*patchNoise.g);
      ${aerial ? `
        vec2 edgeDistance=abs(aerialUv-.5);
        float coverage=1.-smoothstep(.41,.50,max(edgeDistance.x,edgeDistance.y));
        vec3 terrainColor=texture2D(yardAerial,clamp(aerialUv,0.,1.)).rgb;
        // Retain local tones while compressing bright roofs and sun glints.
        float luma=dot(terrainColor,vec3(.2126,.7152,.0722));
        terrainColor*=1./(1.+max(0.,luma-.15)*4.);
        diffuseColor.rgb=mix(diffuseColor.rgb,terrainColor,.43*grass*coverage*aerialReady);
      ` : ''}
      vec3 turf=mix(vec3(.54,.70,.49),vec3(.89,.78,.55),dry);
      turf=mix(turf,vec3(.97,.69,.54),soil);
      float earth=.33*patchNoise.r+.31*tuft.g+.44*clumps.g+.54*grain.r;
      diffuseColor.rgb*=mix(vec3(1.),turf*max(.43,1.+earth),grass);
      // Project the detail atlas in mirrored two-metre patches. Sampling
      // the inner 48% of each axis leaves the neighbouring material outside
      // the filter footprint. Gradients stay continuous at the mirror seams.
      vec2 patchCoord=fieldUv*2.5+.31*tuft.rg;
      vec2 folded=mod(patchCoord,2.)-1.;
      vec2 quadrant=.5*step(vec2(.5),vec2(region.r+region.b,region.r+region.g));
      vec2 grainUv=quadrant+.01+.48*(1.-abs(folded));
      vec2 slope=mix(vec2(.48),vec2(-.48),step(vec2(0.),folded));
      vec2 dx=dFdx(patchCoord)*slope,dy=dFdy(patchCoord)*slope;
      float footprint=max(length(dx),length(dy));
      float closeView=1.-smoothstep(.004,.026,footprint);
      if(closeView>0. && grainReady>0.){
        vec3 detail=textureGrad(yardGrain,grainUv,dx,dy).rgb;
        vec2 blurUv=quadrant+clamp(grainUv-quadrant,.03,.47);
        vec3 grainMean=textureLod(yardGrain,blurUv,5.).rgb;
        vec3 contrast=clamp((detail+.045)/(grainMean+.045),vec3(.45),vec3(1.78));
        diffuseColor.rgb*=mix(vec3(1.),contrast,.83*closeView*(1.-.92*paint));
      }
    `);
    if (lite) return;
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 finishRough=vec2(.09+texture2D(slabRough,slabUv).g,texture2D(roadRough,roadUv).g);
      finishRough+=.19*tuft.bg+.12*patchNoise.rb;
      float roughnessFactor=clamp(roughness+yardReady*dot(region.rg,finishRough-roughness)
        -.13*paint-.09*grass*(1.-dry)+.12*grain.g,.43,1.);
    `).replace('#include <normal_fragment_maps>',`
      // The horizontal plane's UV axes point east and north, respectively.
      vec2 ripple=(texture2D(slabNormal,slabUv).rg-.5)*turn*1.58*region.r;
      ripple+=(texture2D(roadNormal,roadUv).rg-.533)*1.84*region.g;
      ripple*=yardReady*(1.-.56*paint);
      ripple+=(grain.gb*.44+clumps.bg*.14)*(region.b+grass*.76)*turn;
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,-ripple.y));
    `);
  };
  return material;
}

// A measured outdoor HDR sky provides reflections. Local buildings remain the backdrop.
// Async completion is guarded so closing a view never resurrects GPU resources.
export function outdoorLight(renderer, scene, { ready, active = () => true, backdrop = false } = {}) {
  let alive = true, target, panorama;
  new RGBELoader().load(new URL('outdoor-sky.hdr',root).href, hdr => {
    if(!alive){hdr.dispose();return;}
    hdr.mapping = T.EquirectangularReflectionMapping;
    const generator = new T.PMREMGenerator(renderer);
    try { target = generator.fromEquirectangular(hdr); }
    finally { if(!backdrop)hdr.dispose();generator.dispose(); }
    if(backdrop)panorama=hdr;
    if(!alive){target.dispose();panorama?.dispose();return;}
    if(active()){scene.environment=target.texture;if(panorama){scene.background=panorama;scene.backgroundIntensity=.8;scene.backgroundBlurriness=.015;}}
    ready?.(target.texture);
  },undefined,()=>{});
  return {
    apply(){if(target && alive && active()){scene.environment=target.texture;if(panorama)scene.background=panorama;}},
    dispose(){alive=false;if(scene.environment===target?.texture)scene.environment=null;if(scene.background===panorama)scene.background=null;target?.dispose();panorama?.dispose();}
  };
}
export const ownedTexture = tex => tex?.isTexture && !tex.userData?.sharedPhoto;
