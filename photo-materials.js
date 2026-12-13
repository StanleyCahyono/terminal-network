// Physical finishes and metre-scaled photographic surfaces shared by every viewer.
import * as T from './vendor/three.module.min.js';
import { RGBELoader } from './vendor/RGBELoader.js';
const root = new URL('./assets/pbr/', import.meta.url);
const textures = new Map();
function texture(file) {
  if (!textures.has(file)) {
    const map = new T.TextureLoader().load(new URL(file, root).href);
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
