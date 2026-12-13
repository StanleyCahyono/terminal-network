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
export function photoPavement(material, pitch = 5, asphalt = false, albedo = false) {
  const prefix = asphalt ? 'aerial_asphalt_01' : 'concrete_floor_worn_001';
  const normal = texture(prefix + '_normal.jpg'), rough = texture(prefix + '_roughness.jpg');
  // Use dedicated samplers so yard UVs and rotated slab dimensions never stretch detail.
  material.normalMap = normal;
  material.roughnessMap = rough;
  material.normalScale = new T.Vector2(asphalt ? .52 : .38,asphalt ? .52 : .38);
  material.roughness = 1;
  if (albedo) {
    material.map = texture(prefix + '_albedo.jpg');
    material.map.colorSpace = T.SRGBColorSpace;
    material.color.set(0xffffff);
  }
  const before = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    before?.(shader);
    shader.uniforms.photoPitch = { value: pitch };
    shader.vertexShader = 'varying vec3 photoPosition;\n' + shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nphotoPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 photoPosition; uniform float photoPitch;\n' + shader.fragmentShader;
    // The normal code's derivative frame uses the same projected coordinates as the samples.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 surfaceUv=photoPosition.xz/photoPitch;
        vec3 q0=dFdx(vViewPosition),q1=dFdy(vViewPosition);
        vec2 st0=dFdx(surfaceUv),st1=dFdy(surfaceUv);
        vec3 S=normalize(q0*st1.y-q1*st0.y),B=normalize(-q0*st1.x+q1*st0.x);
        vec3 sampled=texture2D(normalMap,surfaceUv).xyz*2.-1.;
        sampled.xy*=normalScale;
        normal=normalize(mat3(-S,-B,normal)*sampled);
      #else
        #include <normal_fragment_maps>
      #endif
    `).replace('#include <roughnessmap_fragment>', `
      float roughnessFactor=roughness;
      #ifdef USE_ROUGHNESSMAP
        roughnessFactor*=texture2D(roughnessMap,photoPosition.xz/photoPitch).g;
      #endif
    `);
    if(albedo)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        diffuseColor*=texture2D(map,photoPosition.xz/photoPitch);
      #endif
    `);
  };
  material.customProgramCacheKey = () => 'photo-pavement-v2-'+pitch+'-'+asphalt+'-'+albedo;
  material.needsUpdate = true;
  return material;
}

// A small mipmapped noise tile gives grass and aggregate a fine grain that
// averages out in the distance. Share it between site rebuilds like the photos.
function variation() {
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
  material.customProgramCacheKey = () => (lite ? 'yard-light' : 'yard-full') + (aerial ? '-aerial' : '');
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
      vec3 patchNoise=texture2D(yardNoise,yardUv/256.).rgb-.5;
      vec3 clumps=texture2D(yardNoise,yardUv*.037).rgb-.5;
      float grit=texture2D(yardNoise,yardUv*.58).r-.5;
      // Vary long cracks and scuffs over multiple tiles. Albedo modulation
      // is centred on each scan's mean linear luminance, retaining markings.
      vec2 roadUv=yardUv*.62+patchNoise.rg*.29;
      float asphalt=texture2D(roadColor,roadUv).g;
      float concrete=texture2D(slabColor,yardUv).g;
      float paint=smoothstep(.45,.68,max(diffuseColor.r,diffuseColor.g));
      float wear=clamp((asphalt-.13)*3.75+patchNoise.b*.18,-.55,.58);
      float stain=clamp((concrete-.096)*9.,-.36,.38);
      float weather=dot(region.rg,vec2(stain,wear))*yardReady*(1.-.86*paint);
      float earth=.48*patchNoise.r+.44*clumps.g+.57*grit;
      vec3 turf=mix(vec3(.55,.82,.46),vec3(1.03,.88,.63),
                    smoothstep(-.31,.38,patchNoise.g+.46*clumps.b));
      diffuseColor.rgb*=1.+weather+region.b*(.85*grit+.29*clumps.r);
      diffuseColor.rgb*=mix(vec3(1.),turf*max(.43,1.+earth),grass);
      ${aerial ? `
        vec2 edgeDistance=abs(aerialUv-.5);
        float coverage=1.-smoothstep(.41,.50,max(edgeDistance.x,edgeDistance.y));
        vec3 terrainColor=texture2D(yardAerial,clamp(aerialUv,0.,1.)).rgb;
        // Satellite roofs and sun glints must not appear as bright pools
        // underneath the rebuilt structures. Retain local soil and foliage.
        float luma=dot(terrainColor,vec3(.2126,.7152,.0722));
        terrainColor*=1./(1.+max(0.,luma-.15)*4.);
        terrainColor*=clamp(1.+.42*clumps.g+.36*grit,.7,1.32);
        diffuseColor.rgb=mix(diffuseColor.rgb,terrainColor,.62*grass*coverage*aerialReady);
      ` : ''}
      // Project the detail atlas in mirrored two-metre patches. Sampling
      // the inner 48% of each axis leaves the neighbouring material outside
      // the filter footprint. Gradients stay continuous at the mirror seams.
      vec2 patchCoord=yardUv*2.5;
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
      vec2 finishRough=vec2(.12+texture2D(slabRough,yardUv).g,texture2D(roadRough,roadUv).g);
      float roughnessFactor=clamp(roughness+yardReady*dot(region.rg,finishRough-roughness),.49,1.);
    `).replace('#include <normal_fragment_maps>',`
      // The horizontal plane's UV axes point east and north, respectively.
      vec2 ripple=(texture2D(slabNormal,yardUv).rg-.5)*1.34*region.r;
      ripple+=(texture2D(roadNormal,roadUv).rg-.533)*1.84*region.g;
      normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,-ripple.y)*yardReady);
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
