// Realistic rendering shared by every 3D view (gantry, jetty, unloading, tank, superhub, network map).
//
// What it gives a view, on full graphics:
//   • a physical sky (Preetham scattering) with the sun where it really is over that terminal at the run's clock, the
//     image-based lighting baked from that same sky, a sun that casts soft shadows, and haze that matches the horizon;
//     after dusk a night sky, cool moonlight and the site's floodlights;
//   • surface detail in the shaders: every standard material gets world-space detail (paint orange-peel, mill scale and
//     brushing on steel, galvanised spangle, concrete pores, asphalt aggregate, rubber), roughness that varies across the
//     surface, grime that gathers low on walls and rain streaks down vertical faces. No texture coordinates needed;
//   • post-processing: ground-truth ambient occlusion (GTAO), a restrained bloom on lamps and hot highlights, ACES filmic
//     tone mapping and SMAA edge smoothing.
// On light graphics the view keeps its simple lighting and none of this runs.
import * as THREE from './vendor/three.module.min.js';
import { Sky } from './vendor/post/Sky.js';
import { EffectComposer } from './vendor/post/EffectComposer.js';
import { RenderPass } from './vendor/post/RenderPass.js';
import { GTAOPass } from './vendor/post/GTAOPass.js';
import { UnrealBloomPass } from './vendor/post/UnrealBloomPass.js';
import { OutputPass } from './vendor/post/OutputPass.js';
import { SMAAPass } from './vendor/post/SMAAPass.js';
import * as WX from './sim/world.js?v=2';

const D2R = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ── the sun over a place at the run's clock: elevation and azimuth (degrees, azimuth clockwise from north) ──
export function sunPos(lat, lon, t = WX.simMin()) {
  const S = WX.sunAt(t), p = [lat * D2R, lon * D2R], s = [S.lat * D2R, S.lon * D2R];
  const v = ([la, lo]) => [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], P = v(p), Q = v(s);
  const east = [-Math.sin(p[1]), Math.cos(p[1]), 0], north = [-Math.sin(p[0]) * Math.cos(p[1]), -Math.sin(p[0]) * Math.sin(p[1]), Math.cos(p[0])];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], E = dot(Q, east), N = dot(Q, north), U = dot(Q, P);
  return { el: Math.asin(clamp(U, -1, 1)) / D2R, az: ((Math.atan2(E, N) / D2R) + 360) % 360 };
}

// ── surface detail, injected into MeshStandardMaterial / MeshPhysicalMaterial ──
// kinds: paint, metal, galv, concrete, asphalt, rubber, ground, glass, liquid, plain (grime only)
const KIND = { plain: 0, paint: 1, metal: 2, galv: 3, concrete: 4, asphalt: 5, rubber: 6, ground: 7, glass: 8, liquid: 9 };
const NOISE = /* glsl */`
varying vec3 r3dWP; varying vec3 r3dWN;
uniform float r3dGrime; uniform float r3dScale; uniform float r3dWet; uniform float r3dSlab;
float r3dH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float r3dN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(r3dH(i), r3dH(i + vec3(1,0,0)), f.x), mix(r3dH(i + vec3(0,1,0)), r3dH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(r3dH(i + vec3(0,0,1)), r3dH(i + vec3(1,0,1)), f.x), mix(r3dH(i + vec3(0,1,1)), r3dH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float r3dF(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * r3dN(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
// bump from a height field, in view space (Mikkelsen's surface gradient)
vec3 r3dBump(vec3 pos, vec3 n, float h, float amp) { vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(h), dFdy(h)) * amp; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(abs(det) * n - g); }
`;
function inject(m, kind, o = {}) {
  if (!m || m.userData.r3d || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return m;
  m.userData.r3d = kind;
  const k = KIND[kind] ?? 0, grime = o.grime ?? (kind === 'glass' || kind === 'liquid' ? 0 : kind === 'ground' || kind === 'asphalt' ? 0.5 : 0.7), scale = o.scale ?? 1;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.r3dGrime = { value: grime }; sh.uniforms.r3dScale = { value: scale }; sh.uniforms.r3dWet = { value: o.wet ?? 0 }; sh.uniforms.r3dSlab = { value: o.slab ?? 0 };
    sh.vertexShader = 'varying vec3 r3dWP; varying vec3 r3dWN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 r3dP = vec4(transformed, 1.0); vec3 r3dNo = objectNormal;
      #ifdef USE_INSTANCING
        r3dP = instanceMatrix * r3dP; r3dNo = mat3(instanceMatrix) * r3dNo;
      #endif
        r3dWP = (modelMatrix * r3dP).xyz; r3dWN = normalize(mat3(modelMatrix) * r3dNo); }`);
    sh.fragmentShader = '#define R3D_KIND ' + k + '\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 r3dP = r3dWP * r3dScale; float r3dVert = 1.0 - abs(r3dWN.y);
      float r3dN1 = r3dF(r3dP * 0.9), r3dN2 = r3dF(r3dP * 7.0);
      // grime: gathers low on walls and in broad patches, with rain streaks running down vertical faces
      float r3dStreak = r3dF(vec3(r3dWP.x * 3.1, r3dWP.y * 0.22, r3dWP.z * 3.1)) * r3dVert;
      float r3dLow = exp(-max(r3dWP.y, 0.0) * 1.1) * r3dVert;
      float r3dG = clamp((smoothstep(0.45, 0.85, r3dN1) * 0.55 + smoothstep(0.55, 0.85, r3dStreak) * 0.7 + r3dLow * 0.6) * r3dGrime, 0.0, 1.0);
      #if R3D_KIND == 4
        diffuseColor.rgb *= 0.78 + 0.34 * r3dN1 + 0.12 * (r3dN2 - 0.5); diffuseColor.rgb *= 1.0 - 0.08 * step(0.9, r3dH(floor(r3dWP * 30.0)));
        if (r3dSlab > 0.0) { vec2 r3dJ = abs(fract(r3dWP.xz / r3dSlab + 0.5) - 0.5) * r3dSlab; float r3dE = min(r3dJ.x, r3dJ.y);
          diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.012, 0.05, r3dE)); diffuseColor.rgb *= 0.93 + 0.14 * r3dH(floor(r3dWP.xz / r3dSlab).xyy); }
      #elif R3D_KIND == 5
        diffuseColor.rgb *= 0.72 + 0.45 * r3dN1; diffuseColor.rgb += vec3(0.05) * step(0.9, r3dH(floor(r3dWP * 14.0))); diffuseColor.rgb *= mix(1.0, 0.6, smoothstep(0.62, 0.78, r3dF(r3dWP * 0.18)) * r3dWet);
      #elif R3D_KIND == 7
        diffuseColor.rgb *= 0.7 + 0.5 * r3dN1; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.88, 0.8), smoothstep(0.4, 0.7, r3dF(r3dWP * 0.05)));
      #elif R3D_KIND == 1
        diffuseColor.rgb *= 0.95 + 0.07 * r3dN1;
      #elif R3D_KIND == 2 || R3D_KIND == 3
        diffuseColor.rgb *= 0.88 + 0.2 * r3dN1;
      #endif
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.44), r3dG * 0.55);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #if R3D_KIND == 1
        roughnessFactor = clamp(roughnessFactor + (r3dN2 - 0.5) * 0.08 + r3dG * 0.35, 0.04, 1.0);
      #elif R3D_KIND == 2
        roughnessFactor = clamp(roughnessFactor + (r3dF(vec3(r3dP.x * 40.0, r3dP.y * 0.8, r3dP.z * 40.0)) - 0.5) * 0.22 + r3dG * 0.3, 0.05, 1.0);
      #elif R3D_KIND == 3
        roughnessFactor = clamp(roughnessFactor + (r3dH(floor(r3dP * 6.0)) - 0.5) * 0.3 + r3dG * 0.25, 0.08, 1.0);
      #elif R3D_KIND == 5
        roughnessFactor = clamp(mix(roughnessFactor, 0.12, smoothstep(0.62, 0.78, r3dF(r3dWP * 0.18)) * r3dWet), 0.05, 1.0);
      #elif R3D_KIND == 8 || R3D_KIND == 9
        roughnessFactor = roughnessFactor;
      #else
        roughnessFactor = clamp(roughnessFactor + (r3dN2 - 0.5) * 0.12 + r3dG * 0.15, 0.04, 1.0);
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if R3D_KIND == 1
        normal = r3dBump(-vViewPosition, normal, r3dF(r3dP * 26.0), 0.0045);
      #elif R3D_KIND == 2
        normal = r3dBump(-vViewPosition, normal, r3dF(vec3(r3dP.x * 30.0, r3dP.y * 1.5, r3dP.z * 30.0)), 0.004);
      #elif R3D_KIND == 3
        normal = r3dBump(-vViewPosition, normal, r3dH(floor(r3dP * 6.0)) + r3dN2 * 0.3, 0.003);
      #elif R3D_KIND == 4
        normal = r3dBump(-vViewPosition, normal, r3dN2 + 0.4 * r3dF(r3dP * 22.0), 0.012);
      #elif R3D_KIND == 5 || R3D_KIND == 7
        normal = r3dBump(-vViewPosition, normal, r3dF(r3dP * 18.0), 0.02);
      #elif R3D_KIND == 6
        normal = r3dBump(-vViewPosition, normal, r3dF(r3dP * 40.0), 0.004);
      #endif`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + '|r3d' + k;
  m.needsUpdate = true;
  return m;
}
// pick a kind from a material's own settings when the view did not say
function guess(m) {
  if (m.map || m.normalMap || m.roughnessMap || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null; // photographic or custom surfaces keep their own detail
  if (m.transparent && m.opacity < 0.95) return m.transmission ? 'glass' : null;
  if (m.emissiveIntensity > 0.5 && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.3) return null; // lamps stay clean
  if (m.metalness >= 0.7) return m.roughness < 0.2 ? 'galv' : 'metal';
  if (m.roughness >= 0.86 && m.metalness < 0.2) { const c = m.color, l = (c.r + c.g + c.b) / 3; return l < 0.03 ? 'rubber' : 'concrete'; }
  return 'paint';
}
export const detail = (m, kind, o) => inject(m, kind, o);
// walk a scene and give every standard material its detail (materials already given a kind keep it)
export function realize(root, o = {}) {
  const seen = new Set();
  root.traverse(obj => { if (!obj.isMesh) return; (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => {
    if (!m || seen.has(m)) return; seen.add(m); if (m.userData.r3d || m.userData.noDetail) return; const k = guess(m); if (k) inject(m, k, o); }); });
}

// ── physically based materials, for views that build their own ──
export const PBR = {
  paint: (color, o = {}) => inject(new THREE.MeshPhysicalMaterial({ color, roughness: o.r ?? 0.42, metalness: 0, clearcoat: o.cc ?? 0.35, clearcoatRoughness: 0.25 }), 'paint', o),
  steel: (color = 0x8a9099, o = {}) => inject(new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.42, metalness: 1 }), 'metal', o),
  galv: (o = {}) => inject(new THREE.MeshStandardMaterial({ color: 0xb4bbc2, roughness: o.r ?? 0.36, metalness: 1 }), 'galv', o),
  concrete: (color = 0x9b9890, o = {}) => inject(new THREE.MeshStandardMaterial({ color, roughness: 0.93, metalness: 0 }), 'concrete', o),
  asphalt: (color = 0x2c2d2f, o = {}) => inject(new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 }), 'asphalt', o),
  rubber: (o = {}) => inject(new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.88, metalness: 0 }), 'rubber', o),
  glass: (o = {}) => inject(new THREE.MeshPhysicalMaterial({ color: o.color ?? 0x0d1218, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }), 'glass', o),
};

// ── the stage: sky, sun, image-based light, night lighting and the post-processing chain ──
// opts: { lite, lat, lon, cam, size: scene radius in metres (shadow frustum), ground: true if the scene has its own ground,
//         exposure, shadowRes, onEnv(texture) }
export function createStage(rend, scene, opts) {
  const lite = !!opts.lite, cam = opts.cam, R = opts.size || 80;
  const S = { lite, scene, cam, rend, night: false, sunEl: 45, sunAz: 140, lamps: [] };
  rend.outputColorSpace = THREE.SRGBColorSpace;
  if (lite) return Object.assign(S, { render: () => rend.render(scene, cam), resize: () => {}, update: () => {}, dispose: () => {}, addLamp: () => null, removeLamp: () => {} });
  rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = opts.exposure ?? 1.0;
  rend.shadowMap.enabled = true; rend.shadowMap.type = THREE.PCFSoftShadowMap;
  // sky dome (drawn in the scene) and a copy in its own scene for baking the environment light
  const mkSky = scale => { const s = new Sky(); s.scale.setScalar(scale); s.userData.noAO = true; const u = s.material.uniforms; u.turbidity.value = 7; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.0045; u.mieDirectionalG.value = 0.82; return s; };
  const sky = S.sky = mkSky(cam.far * 0.92); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const envScene = new THREE.Scene(), envSky = mkSky(1000); envSky.material.uniforms.sunDisc.value = 0; envScene.add(envSky);
  // the night sky: a deep gradient and stars (the scattering model goes black below the horizon)
  const starG = new THREE.BufferGeometry(), sp = [], rng = mulberry(7);
  for (let i = 0; i < 1400; i++) { const u = rng(), v = rng() * 0.92 + 0.08, th = u * Math.PI * 2, ph = Math.acos(v); sp.push(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp.map(x => x * cam.far * 0.85), 3));
  const stars = S.stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  stars.renderOrder = -9; stars.frustumCulled = false; scene.add(stars);
  const sun = S.sunLight = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; const ss = opts.shadowRes || 2048; sun.shadow.mapSize.set(ss, ss);
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 5 }); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3; sun.shadow.blurSamples = 12;
  scene.add(sun, sun.target);
  const moon = S.moon = new THREE.DirectionalLight(0x8fa6d8, 0); moon.position.set(-R, R * 1.4, -R * 0.6); scene.add(moon);
  const fill = S.fill = new THREE.HemisphereLight(0xbfd4ff, 0x5a5346, 0.0); scene.add(fill);
  scene.fog = new THREE.FogExp2(0xb7c3cf, opts.fog ?? 0.0022);
  const pm = new THREE.PMREMGenerator(rend); let envRT = null;
  const bake = () => { const rt = pm.fromScene(envScene, 0, 0.1, 2000); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; opts.onEnv && opts.onEnv(rt.texture); };
  // set the sky for a sun position; rebake the environment only when the sun has moved noticeably
  let baked = null;
  S.setSun = (el, az) => {
    S.sunEl = el; S.sunAz = az; const night = S.night = el < -4, twi = clamp((el + 6) / 12, 0, 1), day = clamp(el / 20, 0, 1);
    const phi = (90 - Math.max(el, -2)) * D2R, th = az * D2R, dir = new THREE.Vector3(Math.sin(phi) * Math.sin(th), Math.cos(phi), -Math.sin(phi) * Math.cos(th));
    [sky, envSky].forEach(s => s.material.uniforms.sunPosition.value.copy(dir)); sky.visible = el > -7;
    sun.position.copy(dir).multiplyScalar(R * 2.2); sun.target.position.set(0, 0, 0);
    // warm low sun, white high sun; the light fades through twilight
    const warm = new THREE.Color().setHSL(lerp(0.07, 0.12, day), lerp(0.85, 0.25, day), lerp(0.62, 0.96, day));
    sun.color.copy(warm); sun.intensity = el > 0 ? lerp(0.8, 5.6, clamp(el / 35, 0, 1)) : 0; sun.castShadow = el > 1;
    moon.intensity = night ? 0.7 : 0; fill.intensity = night ? 0.06 : 0.05 + 0.15 * (1 - day);
    stars.material.opacity = clamp((-el - 3) / 6, 0, 1) * 0.85;
    const horizon = night ? new THREE.Color(0x0b1220) : new THREE.Color().setHSL(lerp(0.06, 0.58, day), lerp(0.35, 0.22, day), lerp(0.42, 0.78, twi * (0.4 + 0.6 * day)));
    scene.fog.color.copy(horizon); scene.background = night ? new THREE.Color(0x070b14) : null;
    scene.environmentIntensity = night ? 0.12 : lerp(0.3, 0.6, twi);
    rend.toneMappingExposure = (opts.exposure ?? 1) * (night ? 1.15 : lerp(0.7, 0.46, day)); // the scattered sky is bright: expose for it, as a camera would
    S.lamps.forEach(L => { L.light.intensity = night ? L.on : twi < 1 ? L.on * (1 - twi) * 0.6 : 0; if (L.glow) L.glow.emissiveIntensity = night ? L.glowOn : L.glowOn * 0.25; });
    const key = Math.round(el) + ':' + Math.round(az / 3);
    if (baked !== key) { baked = key; if (night) { scene.environment = null; envNight(); } else bake(); }
    if (rend.shadowMap) rend.shadowMap.needsUpdate = true;
  };
  // at night the image light is a dim blue room-like glow, so metal still reads
  let nightEnv = null; const envNight = () => { if (!nightEnv) { const s2 = new THREE.Scene(); s2.background = new THREE.Color(0x0d1626); const l = new THREE.Mesh(new THREE.SphereGeometry(30, 16, 8), new THREE.MeshBasicMaterial({ color: 0x223355, side: THREE.BackSide })); s2.add(l); nightEnv = pm.fromScene(s2, 0.04).texture; } scene.environment = nightEnv; };
  // floodlights for the night: a spot light and (optionally) the emissive fitting it hangs from
  S.addLamp = (pos, target, o = {}) => { const l = new THREE.SpotLight(o.color ?? 0xffe2b8, 0, o.dist ?? 60, o.angle ?? 0.9, 0.55, 1.6); l.position.copy(pos); l.target.position.copy(target); l.castShadow = !!o.shadow; if (l.castShadow) { l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.0005; }
    scene.add(l, l.target); const L = { light: l, on: o.intensity ?? 300, glow: o.glow || null, glowOn: o.glow ? o.glow.emissiveIntensity : 0 }; S.lamps.push(L); return L; };
  S.removeLamp = L => { if (!L) return; scene.remove(L.light, L.light.target); L.light.dispose(); S.lamps.splice(S.lamps.indexOf(L) >>> 0, 1); };
  // a view with its own camera pipeline (optics.js) renders the scene itself; otherwise the stage brings the post chain
  if (opts.post === false) Object.assign(S, { render: null, resize: () => {}, dispose: () => {} });
  else Object.assign(S, postChain(rend, scene, cam, opts, () => S.night));
  // follow the run's clock: call with the place, now and then (cheap; rebakes only on real sun movement)
  S.update = () => { const ov = globalThis.R3D_SUN; if (ov) return S.setSun(ov.el, ov.az); if (opts.lat == null) return S.setSun(48, 135); const p = sunPos(opts.lat, opts.lon); S.setSun(p.el, (p.az - (opts.north ?? 60) + 360) % 360); }; // the views are not map-aligned: turn north so the default camera sees the sun from the side
  const pd = S.dispose; S.dispose = () => { pd(); envRT && envRT.dispose(); pm.dispose(); };
  S.update();
  return S;
}
// post-processing: scene → GTAO → bloom → tone map and sRGB → SMAA. Used by the stage, and on its own by views that keep
// their own lighting (the network map). nightFn says whether lamps should bloom more.
function postChain(rend, scene, cam, opts, nightFn = () => false) {
  const size = rend.getSize(new THREE.Vector2()), pr = rend.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 0 });
  const comp = new EffectComposer(rend, rt);
  comp.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, size.x, size.y); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = opts.ao ?? 1;
  const r = opts.aoRadius ?? 2.2;
  ao.updateGtaoMaterial({ radius: r, distanceExponent: 1.4, thickness: r * 0.75, scale: 1.25, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
  comp.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.15, 0.4, 2.5); comp.addPass(bloom);
  comp.addPass(new OutputPass());
  const smaa = new SMAAPass(size.x * pr, size.y * pr); comp.addPass(smaa);
  const dbg = globalThis.R3D_DEBUG || {}; if (dbg.ao === 0) ao.enabled = false; if (dbg.aoOut) ao.output = GTAOPass.OUTPUT[dbg.aoOut]; if (dbg.smaa === 0) smaa.enabled = false;
  return {
    composer: comp, ao, bloom,
    render: () => { const n = nightFn(); bloom.strength = opts.bloom ?? (n ? 0.4 : 0.12); bloom.threshold = opts.bloomAt ?? (n ? 1.4 : 4.0); comp.render(); },
    resize: (w, h) => { comp.setPixelRatio(rend.getPixelRatio()); comp.setSize(w, h); },
    dispose: () => { comp.dispose && comp.dispose(); rt.dispose(); },
  };
}
// the post chain alone, for a view that lights itself; returns { render, resize, dispose, ao, bloom }
export function createPost(rend, scene, cam, opts = {}) { rend.outputColorSpace = THREE.SRGBColorSpace; return postChain(rend, scene, cam, opts, opts.night || (() => false)); }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
