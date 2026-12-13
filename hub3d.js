import { ownedTexture } from './photo-materials.js';
import { cameraEffects } from './optics.js';
// 3D views of the superhub: blend hall, filling line, warehouse, fluid bays and jetty.
// Loaded lazily from superhub-ui.js. The house style follows bay3d.js: a full-screen overlay on a dark studio (light
// theme palette too), HTML labels and HUD, Esc to close. Every moving thing is driven by the live simulation (D.HUB.state):
// blender levels and agitators, line speed and stops, stacker-crane jobs, the ship's cargo and pump rate.
import { enhanceScene } from './industrial3d.js?v=2';
import { createStage, realize, detail } from './real3d.js?v=1';
import { parts } from './model-parts.js';
import { coupling, swept, pipeline, flowClock, liquid } from './fluid3d.js';
import { gantry } from './site-equipment.js?v=2';
import { vehicleStyle } from './sim/dispatch.js?v=42';
import { isoTank } from './hardware3d.js';
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { makeTanker, makeWater } from './ship3d.js?v=42';

let OPEN = null;
export function openHub3D(opts) { if (OPEN) OPEN.close(true); OPEN = new HubView(opts); return OPEN; }
export function closeHub3D() { if (OPEN) OPEN.close(); }
export const isOpen = () => !!OPEN;

// ── helpers ──
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, dp = 0) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), c01 = v => clamp(v || 0, 0, 1);
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const hash = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return (x >>> 0) / 4294967296; };
let CVS;
function cssColor(c, fallback = '#888888') { // any CSS colour (oklch included) → THREE.Color
  try { if (!CVS) { CVS = document.createElement('canvas'); CVS.width = CVS.height = 1; } const x = CVS.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = fallback; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); } catch (e) { return new THREE.Color(fallback); }
}
function palette(theme, real) {
  // full graphics: true-to-life plant colours under the real sky (the theme styles the panels only)
  if (real) return { ...palette('light'), bg: 0xb9c6d2, floor: 0x8f8d88, slab: 0x9d9a93, steel: 0x8e959d, frame: 0x6f767e, roof: 0xb9bec3, grate: 0x7d838a, belt: 0x2c2e32, rack: 0x3f6aa8, beam: 0xd9822b, box: 0xbfa47f, real: true };
  const dark = theme !== 'light';
  return dark ? { bg: 0x060708, floor: 0x0f1113, slab: 0x15171a, steel: 0x2b2f35, frame: 0x3a3f46, roof: 0x1c1f23, shell: 0xc2c8cf, stain: 0xb9c0c8, grate: 0x50565e, rail: 0xd9a530, pipe: 0x8f969e, belt: 0x1a1c1f, rack: 0x343b44, beam: 0x4b535d, load: 0x7d838b, pallet: 0x6d5a44, box: 0xa9927a, envI: 0.4, hemi: 0.22, key: 2.3, light: false }
    : { bg: 0xe9eaec, floor: 0xcfd1d4, slab: 0xb7bbc0, steel: 0x9ca1a8, frame: 0x8b9097, roof: 0xdadcdf, shell: 0xd5dae0, stain: 0xc7ccd2, grate: 0x8d939a, rail: 0xd29a1c, pipe: 0x9aa0a7, belt: 0x3a3d42, rack: 0x7d848c, beam: 0x9aa0a7, load: 0xb9bec5, pallet: 0x9c8466, box: 0xcbb293, envI: 0.85, hemi: 0.75, key: 2.5, light: true };
}
const STATE_C = { run: 0x34c274, warn: 0xf2a43a, crit: 0xf0473d, idle: 0x5c6168, acc: 0x5f87f2 };

// live state helpers (mirror superhub-ui.js)
const blenderTone = b => b.fault ? 'crit' : b.pm ? 'idle' : b.state === 'Waiting raw material' || b.step === 'Waiting heat' ? 'warn' : b.batch ? 'run' : 'idle';
const blenderState = b => b.fault ? 'Fault' : b.pm ? 'Planned maintenance' : b.state === 'Waiting raw material' ? 'Waiting raw material' : b.batch ? b.step : 'Idle';
const lineTone = l => l.state === 'Running' ? 'run' : l.state === 'Fault' || l.state === 'Stopped – power' ? 'crit' : /^Starved|^Blocked|^Jam/.test(l.state) ? 'warn' : 'idle';
const HALLS = [['North hall', ['ILB-1', 'ILB-2', 'ABB-01', 'ABB-02', 'ABB-03', 'ABB-04']], ['South hall', ['ILB-3', 'ABB-05', 'ABB-06', 'ABB-07', 'ABB-08', 'ABB-09', 'ABB-10']], ['Kettle hall', ['SBB-01', 'SBB-02', 'SBB-03', 'SBB-04', 'SBB-05', 'SBB-06', 'SBB-07', 'SBB-08', 'SBB-09', 'SBB-10']]];
const SHIP = { IMP: [176, 30, 11], CST: [112, 18, 7.2], BXP: [150, 24, 9], ADD: [104, 17, 6.8], FBC: [92, 15, 6], SPOB: [62, 11, 3.8], BXB: [58, 12, 3.4] };
const TITLES = { blend: 'Blend hall', fill: 'Filling line', wh: 'High-bay warehouse', marine: 'Jetty', bulk: 'Bulk & receiving bays' };

class HubView {
  constructor(o) {
    this.D = o.D; this.kind = o.kind; this.theme = o.theme || 'dark'; this.onClose = o.onClose;
    this.reduced = !!o.reduced || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.anims = []; this.labels = []; this.clock = new THREE.Clock(); this.disposers = [];
    this.sel = o.focus || this.defaultSel();
    this.buildDom(); this.renderHud();
    this.timer = setInterval(() => { this.update(); this.renderHud(); }, 1000);
    requestAnimationFrame(() => this.root.classList.add('on'));
    this.root.classList.add('h3d-loading');
    setTimeout(() => this.start(), 30);
  }
  get S() { return this.D.HUB.state; }
  colorOf(code, fb = '#8c929a') { const p = this.D.prod(code) || this.D.HUB.info.COMP[code]; return cssColor((p && p.color) || fb); }
  defaultSel() {
    const S = this.S;
    if (this.kind === 'bulk') return S.bays.find(b => b.truck && (b.cls==='BLK' || b.cls==='UNL'))?.cls || 'BLK';
    if (this.kind === 'blend') return 'North hall';
    if (this.kind === 'fill') { const l = S.lines.find(x => x.state === 'Running' && x.hall === 'P' && /S1|S4/.test(x.fmt)) || S.lines.find(x => x.state === 'Running') || S.lines[0]; return l.id; }
    if (this.kind === 'marine') { const j = S.jetties.find(x => x.vessel && SHIP[(S.vessels.find(v => v.id === x.vessel) || {}).cls]); return j ? j.id : 'J1'; }
    return null;
  }
  async start() {
    if (this.closed) return;
    try { this.buildScene(); this.ok = true; } catch (e) { console.warn('3D view unavailable', e); this.ok = false; this.root.classList.remove('h3d-loading'); this.root.classList.add('h3d-nogl'); return; }
    this.update(true);
    // Prewarm the shader variants, then yield for the loading scrim. The
    // bundled compileAsync keeps polling materials after a rack switch or
    // immediate close, when those programs may already have been released.
    this.rend.compile(this.scene,this.cam);
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if (this.closed) return;
    this.root.classList.remove('h3d-loading'); this.intro(); this.loop = this.loop.bind(this); this.clock.getDelta(); this.raf = requestAnimationFrame(this.loop);
  }

  // ── DOM ──
  buildDom() {
    const r = this.root = document.createElement('div'); r.className = 'h3d' + (this.theme === 'light' ? ' h3d-light' : '');
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', `3D view · ${TITLES[this.kind]}`);
    r.innerHTML = `<style>${CSS}</style><div class="h3d-stage"></div><div class="h3d-vig" aria-hidden="true"></div><div class="h3d-labels" aria-hidden="true"></div><div class="h3d-scrim" aria-hidden="true"></div>
      <header class="h3d-top"><div class="h3d-title"><h2></h2><span class="h3d-k"></span></div><div class="h3d-live"><i></i><span></span></div><button class="h3d-x" aria-label="Close 3D view" title="Close (Esc)"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg></button></header>
      <aside class="h3d-left"></aside><aside class="h3d-right"></aside><nav class="h3d-pills" aria-label="Choose what to view"></nav><div class="h3d-hint">Drag to orbit · scroll to zoom</div>`;
    document.body.appendChild(r);
    this.q = s => r.querySelector(s);
    this.q('.h3d-x').addEventListener('click', () => this.close());
    // capture phase, so the page under the overlay does not also act on this Esc
    this.onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } };
    window.addEventListener('keydown', this.onKey, true);
    this.q('.h3d-pills').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b) this.choose(b.dataset.k); });
    this.prevFocus = document.activeElement; setTimeout(() => { try { this.q('.h3d-x').focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  choose(k) {
    if (k === this.sel) return; this.sel = k;
    if (this.kind === 'bulk') { this.pick=null; this.rebuild(); }
    if (this.kind === 'blend' || this.kind === 'fill' || this.kind === 'marine') { this.rebuild(); }
    this.renderHud();
  }

  // ── scene ──
  buildScene() {
    const stage = this.q('.h3d-stage'), lite = this.lite = document.documentElement.dataset.gfx === 'light', P = this.P = palette(this.theme, !lite);
    const rend = this.rend = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: lite ? 'low-power' : 'high-performance' });
    this.dpr = Math.min(lite ? 1 : 1.5, window.devicePixelRatio || 1); rend.setPixelRatio(this.dpr); rend.setSize(stage.clientWidth || innerWidth, stage.clientHeight || innerHeight);
    rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = P.light ? 1.0 : 1.05; rend.shadowMap.enabled = !lite; rend.shadowMap.type = THREE.PCFShadowMap; rend.shadowMap.autoUpdate = false; rend.shadowMap.needsUpdate = true;
    stage.appendChild(rend.domElement);
    this.effects = cameraEffects(rend, lite);
    const sc = this.scene = new THREE.Scene();
    const cam = this.cam = new THREE.PerspectiveCamera(38, (stage.clientWidth || innerWidth) / (stage.clientHeight || innerHeight), 0.3, lite ? 900 : 2400);
    if (lite) {
      sc.background = new THREE.Color(P.bg); sc.fog = new THREE.Fog(P.bg, 90, 260);
      const pm = new THREE.PMREMGenerator(rend); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = P.envI * 1.25; pm.dispose();
      sc.add(new THREE.HemisphereLight(0xffffff, P.light ? 0xb8bcc2 : 0x1a1c20, P.hemi * 1.9));
      const key = new THREE.DirectionalLight(0xffffff, P.key); key.position.set(-40, 70, 45); sc.add(key); this.key = key;
      const rim = new THREE.DirectionalLight(0x9fb6ff, P.light ? 0.4 : 0.9); rim.position.set(50, 25, -60); sc.add(rim);
    } else {
      // full graphics: the sky over the superhub at the run's clock, its sun, haze and night lighting (real3d.js);
      // the camera pipeline (optics.js) still resolves the frame
      const t = this.D.term('MLB') || { lat: -6.92, lon: 110.25 };
      this.stage = createStage(rend, sc, { cam, lat: t.lat, lon: t.lon, size: 90, fog: 0.0018, post: false });
    }
    const ctl = this.ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.maxPolarAngle = Math.PI * 0.48; ctl.minDistance = 4; ctl.maxDistance = 260; ctl.screenSpacePanning = false;
    this.flowTex = flowClock(); this.flowTex.repeat.set(1, 4);
    this.onResize = () => { const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight; rend.setSize(w, h); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 58 : 38; cam.updateProjectionMatrix(); };
    this.onResize(); window.addEventListener('resize', this.onResize);
    this.rebuild(true);
  }
  // indoor halls keep their working lights on after dark: a grid of ceiling downlights over the hall (real3d.js lamps,
  // lit only at night); the same number every time, so switching halls never recompiles the shaders
  hallLights() {
    (this.hallLamps || []).forEach(L => this.stage.removeLamp(L)); this.hallLamps = [];
    if (!['blend', 'fill', 'wh'].includes(this.kind)) return;
    const box = new THREE.Box3(), sz = new THREE.Vector3(); this.world.updateMatrixWorld(true);
    this.world.children.forEach(o => { const b = new THREE.Box3().setFromObject(o); if (!b.isEmpty() && b.getSize(sz).length() < 400) box.union(b); });
    if (box.isEmpty()) return; box.getSize(sz); const c = box.getCenter(new THREE.Vector3()), y = clamp(box.max.y - 0.6, 6, 30);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = c.x + (i - 1) * sz.x / 3, z = c.z + (j - 0.5) * sz.z / 2;
      this.hallLamps.push(this.stage.addLamp(new THREE.Vector3(x, y, z), new THREE.Vector3(x, 0, z), { intensity: 260, dist: y * 3, angle: 1.2, color: 0xf2f4f7 })); }
  }
  // the world group holds everything for the current selection, so a new hall, line or jetty rebuilds cleanly
  rebuild(first) {
    this.disposers.splice(0).forEach(dispose=>dispose());
    if (this.world) { this.disposeTree(this.world); this.scene.remove(this.world); }
    this.labels.forEach(L => L.el.remove()); this.labels = []; this.anims = this.anims.filter(a => a.keep);
    this.world = new THREE.Group(); this.scene.add(this.world); this.live = {}; this.waterTick = null;
    if (!this.stage) { this.scene.fog.near = 90; this.scene.fog.far = 260; }
    const fn = { blend: this.buildBlend, fill: this.buildFill, wh: this.buildWarehouse, marine: this.buildMarine, bulk: this.buildBulk }[this.kind];
    fn.call(this);
    enhanceScene(this, this.kind, this.world);
    if (this.stage) { realize(this.world); this.hallLights(); this.stage.update(); }
    if (this.rend) this.rend.shadowMap.needsUpdate = true;
    if (!first && this.home) this.fly(this.home, 1300);
    this.update(true);
  }
  mat(color, o = {}) { const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, metalness: o.m ?? 0.2, ...(o.e != null ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.t ? { transparent: true, opacity: o.t, depthWrite: o.dw ?? false } : {}), ...(o.side ? { side: o.side } : {}) }); return m; }
  box(w, h, d, m, x, y, z, parent = this.world, shadow = true) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b; }
  cyl(r1, r2, h, m, x, y, z, parent = this.world, seg = 24) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); c.position.set(x, y, z); c.castShadow = true; c.receiveShadow = true; parent.add(c); return c; }
  pipe(points, r, m, parent = this.world) { const curve = points.length === 2 ? new THREE.LineCurve3(points[0], points[1]) : new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.02); const t = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(4, points.length * 12), r, 10), m); t.castShadow = true; parent.add(t); return t; }
  flowPipe(points, r, color, parent = this.world) { const m = liquid(color, this.flowTex); const t = this.pipe(points, r * 1.15, m, parent); t.castShadow = false; return m; }
  label(cls, html, pos) { const el = document.createElement('div'); el.className = 'h3d-lab ' + (cls || ''); el.innerHTML = html; this.q('.h3d-labels').appendChild(el); const L = { el, pos: pos ? pos.clone() : new THREE.Vector3() }; this.labels.push(L); return L; }
  floor(w, d, y = 0) { if (this.stage) w = d = 3000; const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mat(this.P.floor, { r: 0.94, m: 0 })); f.rotation.x = -Math.PI / 2; f.position.y = y; f.receiveShadow = true; this.world.add(f); return f; }
  disposeTree(root) { root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (ownedTexture(m.map) && m.map !== this.flowTex) m.map.dispose(); if(ownedTexture(m.normalMap))m.normalMap.dispose(); if(ownedTexture(m.emissiveMap))m.emissiveMap.dispose(); m.dispose(); }); }); }

  // ── blend hall: vessels through an operators' platform, headers overhead, agitators turning, levels live ──
  buildBlend() {
    const P = this.P, S = this.S, hall = HALLS.find(h => h[0] === this.sel) || HALLS[0], ids = hall[1], n = ids.length, pitch = 7.2, W = n * pitch + 8, X0 = -W / 2 + 6;
    this.floor(600, 600, -0.01);
    const slab = this.mat(P.slab, { r: 0.9, m: 0 }), steel = this.mat(P.steel, { m: 0.75, r: 0.35 }), frame = this.mat(P.frame, { m: 0.6, r: 0.4 }), grate = this.mat(P.grate, { m: 0.5, r: 0.6 }), rail = this.mat(P.rail, { m: 0.3, r: 0.45 });
    const stain = new THREE.MeshStandardMaterial({ color: P.stain, metalness: 0.95, roughness: 0.22, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const solid = this.mat(P.stain, { m: 0.9, r: 0.28 }), pipeM = this.mat(P.pipe, { m: 0.85, r: 0.3 }), addM = this.mat(0x8d7aa6, { m: 0.6, r: 0.35 }), motorM = this.mat(0x2f6fb0, { m: 0.4, r: 0.4 }), dark = this.mat(0x1d2024, { m: 0.4, r: 0.6 });
    this.box(W + 6, 0.3, 26, slab, 0, 0.15, 0);
    // building frame: columns, roof beams and a roof that fades to x-ray from above
    this.roofMat = this.mat(P.roof, { m: 0.3, r: 0.6, t: 1, dw: true }); this.frontMat = this.mat(P.frame, { m: 0.6, r: 0.4, t: 1, dw: true });
    for (let x = -W / 2 - 2; x <= W / 2 + 2.01; x += pitch) { this.box(0.5, 14, 0.5, frame, x, 7, -12); this.box(0.5, 14, 0.5, this.frontMat, x, 7, 12, this.world, false); }
    for (let x = -W / 2 - 2; x <= W / 2 + 2.01; x += pitch) this.box(0.4, 0.8, 24.5, this.roofMat, x, 14, 0, this.world, false);
    this.box(W + 5, 0.3, 25.5, this.roofMat, 0, 14.6, 0, this.world, false);
    // operators' platform at 5 m: grating deck behind and in front of the vessels, handrails, a stair at the end
    const PY = 5.2; this.box(W, 0.12, 3.2, grate, 0, PY, -3.6); this.box(W, 0.12, 2.4, grate, 0, PY, 3.4);
    for (let i = 0; i <= n; i++) this.box(1.2, 0.12, 4.4, grate, X0 - pitch / 2 + i * pitch, PY, -0.1);
    [[-5.2], [4.6]].forEach(([z]) => { this.box(W, 0.05, 0.05, rail, 0, PY + 1.1, z, this.world, false); this.box(W, 0.05, 0.05, rail, 0, PY + 0.55, z, this.world, false); for (let x = -W / 2; x <= W / 2 + 0.01; x += 2.4) this.box(0.05, 1.1, 0.05, rail, x, PY + 0.55, z, this.world, false); });
    for (let x = -W / 2 + 1; x <= W / 2; x += pitch) [-5.1, 4.5].forEach(z => this.box(0.25, PY, 0.25, steel, x, PY / 2, z));
    for (let i = 0; i < 14; i++) this.box(1.1, 0.08, 0.32, grate, W / 2 + 1.2, 0.35 + i * 0.36, 4.4 - i * 0.33);
    // headers overhead: base oil, additive; product header at floor level in front
    const HY = 10.2; this.pipe([new THREE.Vector3(-W / 2 - 3, HY, -2.8), new THREE.Vector3(W / 2 + 3, HY, -2.8)], 0.32, pipeM); this.pipe([new THREE.Vector3(-W / 2 - 3, HY + 0.9, -2.8), new THREE.Vector3(W / 2 + 3, HY + 0.9, -2.8)], 0.2, addM);
    this.pipe([new THREE.Vector3(-W / 2 - 3, 0.9, 7.6), new THREE.Vector3(W / 2 + 3, 0.9, 7.6)], 0.34, pipeM);
    this.label('h3d-tag', 'Base-oil header ← tank farm', new THREE.Vector3(-W / 2 - 1, HY + 2.2, -2.8)); this.label('h3d-tag', 'Product header → finished-product tanks', new THREE.Vector3(W / 2, 1.9, 7.6));
    this.vessels = {};
    ids.forEach((id, i) => {
      const b = S.blenders.find(x => x.id === id); if (!b) return;
      const x = X0 + i * pitch, ilb = b.type === 'ILB', g = new THREE.Group(); g.position.set(x, 0, 0); g.userData.pick = id; this.world.add(g);
      const V = { id, g, x };
      if (ilb) {
        const fittings=parts(g,false);
        for(const x of [-2,2])coupling(fittings,new THREE.Vector3(x,1.6,0),new THREE.Vector3(1,0,0),.38);
        fittings.finish();
        // in-line blender skid: static mixer, ratio-control cabinet, meters
        this.box(5.4, 0.3, 3.2, dark, 0, 0.45, 0, g); const mx = this.cyl(0.42, 0.42, 4.6, solid, 0, 1.6, 0, g); mx.rotation.z = Math.PI / 2;
        for (let k = 0; k < 6; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 6, 20), steel); ring.rotation.y = Math.PI / 2; ring.position.set(-2 + k * 0.8, 1.6, 0); g.add(ring); }
        this.box(1.0, 1.8, 0.8, this.mat(0xc9ced4, { m: 0.3, r: 0.5 }), -1.8, 1.5, -1.2, g); this.box(0.7, 0.4, 0.05, this.mat(0x2a3442, { e: 0x5f87f2, ei: 0.6 }), -1.8, 1.9, -0.79, g);
        V.mixer = mx; V.feedTop = new THREE.Vector3(x - 1.4, 2.1, 0); V.feedTop2 = new THREE.Vector3(x - 0.4, 2.1, 0); V.out = new THREE.Vector3(x + 2.3, 1.6, 0);
        V.Lpos = new THREE.Vector3(x, 4.2, 0);
      } else {
        const cap = b.size, r = clamp(Math.cbrt(cap) * 0.62, 1.15, 2.35), hgt = clamp(r * 2.3, 2.6, 5.4), base = 1.6;
        const fittings=parts(g,false);
        for(const y of [base+.18,base+hgt-.17]){
          fittings.put('hoop','#b4bec3',new THREE.Vector3(0,y,0),r+.052,2.1,r+.052);
          for(let i=0;i<30;i++)fittings.cyl((r+.058)*Math.cos(i*Math.PI/15),y,(r+.058)*Math.sin(i*Math.PI/15),.031,.19,'#52616a');
        }
        for(let i=0;i<18;i++)fittings.cyl(.415*Math.cos(i*Math.PI/9),base+hgt+r*.28+.58,.415*Math.sin(i*Math.PI/9),.035,.62,'#798994');
        fittings.finish();
        // legs, shell (see-through stainless), dished bottom and head, liquid inside
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, c]) => this.box(0.16, base + 0.4, 0.16, steel, a * r * 0.7, (base + 0.4) / 2, c * r * 0.7, g));
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hgt, 36, 1, true), stain); shell.position.y = base + hgt / 2; shell.renderOrder = 3; g.add(shell);
        const bot = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), stain); bot.scale.y = 0.35; bot.position.y = base; bot.renderOrder = 3; g.add(bot);
        const top = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), solid); top.scale.y = 0.28; top.position.y = base + hgt; top.castShadow = true; g.add(top);
        [base + 0.02, base + hgt].forEach(y => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 6, 40), steel); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); });
        if (b.heated) for (let k = 0; k < 4; k++) { const coil = new THREE.Mesh(new THREE.TorusGeometry(r + 0.06, 0.05, 6, 40), this.mat(0xb86a3a, { m: 0.6, r: 0.4 })); coil.rotation.x = Math.PI / 2; coil.position.y = base + 0.6 + k * hgt / 4.5; g.add(coil); }
        const lm = new THREE.MeshStandardMaterial({ color: 0x888888, emissive: 0x888888, emissiveIntensity: 0.28, roughness: 0.2, transparent: true, opacity: 0.88 });
        const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.96, 1, 32), lm); liq.renderOrder = 1; g.add(liq);
        const lb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.96, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lm); lb.scale.y = 0.33; lb.position.y = base; lb.renderOrder = 1; g.add(lb);
        // agitator: motor and gearbox on the head, shaft, impeller
        this.cyl(0.32, 0.32, 0.9, motorM, 0, base + hgt + 0.85, 0, g); this.box(0.7, 0.4, 0.7, dark, 0, base + hgt + 0.3, 0, g);
        const ag = new THREE.Group(); ag.position.y = base + 0.5; g.add(ag); const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, hgt, 8), steel); shaft.position.y = hgt / 2; ag.add(shaft);
        for (let k = 0; k < 3; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, 0.06, 0.28), steel); bl.position.set(Math.cos(k * 2.094) * r * 0.3, 0.25, Math.sin(k * 2.094) * r * 0.3); bl.rotation.y = -k * 2.094; bl.rotation.x = 0.4; ag.add(bl); }
        V.liq = liq; V.lb = lb; V.lm = lm; V.r = r; V.hgt = hgt; V.base = base; V.ag = ag; V.cap = cap;
        V.feedTop = new THREE.Vector3(x - r * 0.45, base + hgt + 0.3, -0.2); V.feedTop2 = new THREE.Vector3(x + r * 0.45, base + hgt + 0.3, -0.2); V.out = new THREE.Vector3(x, base - r * 0.32, 0);
        V.Lpos = new THREE.Vector3(x, base + hgt + 2.4, 0);
      }
      // feeds from the headers (with valves) and the outlet to the product header
      const vM = this.mat(0x2a4a7a, { m: 0.4, r: 0.45 });
      const fb = [new THREE.Vector3(V.feedTop.x, HY, -2.8), new THREE.Vector3(V.feedTop.x, HY - 0.6, -2.8), new THREE.Vector3(V.feedTop.x, V.feedTop.y + 0.6, V.feedTop.z - 0.3), V.feedTop];
      const fa = [new THREE.Vector3(V.feedTop2.x, HY + 0.9, -2.8), new THREE.Vector3(V.feedTop2.x, HY + 0.3, -2.8), new THREE.Vector3(V.feedTop2.x, V.feedTop2.y + 0.7, V.feedTop2.z - 0.3), V.feedTop2];
      this.pipe(fb, 0.11, pipeM); this.pipe(fa, 0.08, addM); V.fbM = this.flowPipe(fb, 0.11, 0xffffff); V.faM = this.flowPipe(fa, 0.08, 0xffffff);
      this.box(0.36, 0.36, 0.36, vM, V.feedTop.x, HY - 1.4, -2.8); this.box(0.3, 0.3, 0.3, vM, V.feedTop2.x, HY - 0.5, -2.8);
      const op = [V.out, new THREE.Vector3(V.out.x, 0.9, ilb ? 0 : 0.6), new THREE.Vector3(V.out.x + 0.1, 0.9, 6.4), new THREE.Vector3(V.out.x + 0.1, 0.9, 7.6)]; if (ilb) op[1] = new THREE.Vector3(V.out.x + 0.6, 1.2, 0);
      this.pipe(op, 0.12, pipeM); V.opM = this.flowPipe(op, 0.12, 0xffffff); this.box(0.4, 0.4, 0.4, vM, V.out.x + 0.1, 0.9, 5.2);
      V.L = this.label('h3d-bl', '', V.Lpos);
      this.vessels[id] = V;
    });
    this.home = { pos: new THREE.Vector3(W * 0.2, 27, 44 + n * 1.9), look: new THREE.Vector3(W * 0.03, 3.5, 0) };
    this.ctl.maxDistance = 140;
  }
  updateBlend() {
    const S = this.S, D = this.D;
    Object.values(this.vessels || {}).forEach(V => {
      const b = S.blenders.find(x => x.id === V.id); if (!b) return;
      const bt = b.batch, run = !!bt && b.state === 'Running', step = bt ? bt.step : '', ilb = b.type === 'ILB', col = bt ? this.colorOf(bt.code) : new THREE.Color(0x777777);
      const fB = run && (/^Charging/.test(step) || (ilb && step === 'Blending')), fA = run && (step === 'Dosing additives' || (ilb && step === 'Blending')), out = run && (step === 'Transfer to tank' || (ilb && step === 'Blending'));
      const base = bt && bt.comps ? bt.comps.find(c => (D.HUB.info.COMP[c.c] || {}).kind === 'base') : null;
      V.fbM.color.copy(base ? this.colorOf(base.c) : col); V.faM.color.copy(this.colorOf('DI-HDD', '#8d7aa6')); V.opM.color.copy(col);
      V.fbOn = fB; V.faOn = fA; V.opOn = out;
      if (!ilb) {
        const dens = ((D.HUB.info.GRADE[bt && bt.code] || {}).dens || 880) / 1000, lvl = bt ? c01((bt.charged - bt.done) / dens / b.size) : 0;
        V.lvl = lvl; V.lm.color.copy(col); V.lm.emissive.copy(col); V.agOn = run && !/Drain|Cleaning|Flushing|Transfer/.test(step);
      }
      const prog = bt ? (bt.type === 'ILB' && bt.step === 'Blending' ? c01(bt.done / bt.t) : bt.eta > bt.start ? c01((D.NOW - bt.start) / (bt.eta - bt.start)) : 0) : 0, tn = blenderTone(b);
      V.L.el.dataset.st = tn; V.L.el.dataset.mine = V.id === this.pick ? 'true' : 'false';
      V.L.el.innerHTML = `<b>${esc(b.id)}</b><span>${esc(blenderState(b))}${bt ? ' · ' + Math.round(prog * 100) + ' %' : ''}</span>`;
    });
  }

  // ── filling line: depalletiser to palletiser on a conveyor, packs moving at the live speed ──
  buildFill() {
    const P = this.P, S = this.S, l = S.lines.find(x => x.id === this.sel) || S.lines[0];
    this.floor(600, 600, -0.01);
    const slab = this.mat(P.slab, { r: 0.9, m: 0 }), steel = this.mat(P.steel, { m: 0.75, r: 0.35 }), white = this.mat(P.light ? 0xbfc4ca : 0xe4e6e8, { m: 0.25, r: 0.4 }), guard = this.mat(0xcfe3ff, { m: 0.1, r: 0.1, t: 0.16 }), belt = this.mat(P.belt, { r: 0.8, m: 0.1 }), dark = this.mat(0x1d2024, { m: 0.4, r: 0.6 }), yellow = this.mat(P.rail, { m: 0.3, r: 0.45 });
    this.box(64, 0.2, 16, slab, 0, 0.1, 0);
    [-7.2, 7.2].forEach(z => this.box(62, 0.02, 0.12, yellow, 0, 0.21, z, this.world, false));
    const BY = 0.95, X0 = -26, X1 = 26;
    this.box(X1 - X0, 0.12, 0.7, belt, 0, BY, 0); [-0.38, 0.38].forEach(z => this.box(X1 - X0, 0.18, 0.06, steel, 0, BY + 0.05, z));
    for (let x = X0 + 1; x < X1; x += 2.2) [-0.32, 0.32].forEach(z => this.box(0.06, BY, 0.06, steel, x, BY / 2, z));
    const fmt = l.fmt, big = /D209|GD/.test(fmt), ibc = fmt === 'IBC', pail = /P20|GP/.test(fmt);
    const st = [['Depal', -24], ['Filler', -15], ['Capper', -8.5], ['Labeller', -3], ['Checkweigher', 2.5], ['Case packer', 9], ['Palletiser', 18]];
    this.stations = {}; this.stackLights = [];
    const stack = (x, z, hy) => { const g = new THREE.Group(); g.position.set(x, hy, z); this.world.add(g); const cols = [0x34c274, 0xf2a43a, 0xf0473d].map((c, k) => { const m = this.mat(0x222222, { e: 0x000000, ei: 1.6 }); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 12), m); s.position.y = (2 - k) * 0.2; g.add(s); return { m, c }; }); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), steel); pole.position.y = -0.35; g.add(pole); this.stackLights.push(cols); return cols; };
    st.forEach(([name, x], i) => {
      const g = new THREE.Group(); g.position.x = x; this.world.add(g); g.userData.pick = name;
      if (name === 'Depal') { this.box(2.6, 0.2, 2.6, this.mat(P.pallet, { r: 0.8 }), 0, 0.3, -2.4, g); this.depalStack = this.box(2.4, 1, 2.4, this.mat(0xd8dadd, { r: 0.6, m: 0.1 }), 0, 0.9, -2.4, g); this.box(3.2, 3.4, 0.2, steel, 0, 1.7, -4, g); this.box(0.2, 3.4, 3.4, steel, -1.6, 1.7, -2.4, g); }
      if (name === 'Filler') { this.cyl(1.9, 2.1, 0.7, white, 0, BY - 0.1, 0, g); const tur = new THREE.Group(); tur.position.y = BY + 0.4; g.add(tur); const heads = Math.min(16, { S1: 16, S4: 12, P20: 6, D209: 2, IBC: 1, GC: 12, GT: 8, GP: 4, GD: 1 }[fmt] || 8); for (let k = 0; k < heads; k++) { const a = k / heads * Math.PI * 2, hd = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 1.1, 8), steel); hd.position.set(Math.cos(a) * 1.5, 1.1, Math.sin(a) * 1.5); tur.add(hd); } const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.7, 24), white); bowl.position.y = 2.2; tur.add(bowl); this.turret = tur; this.box(4.6, 3.6, 4.6, guard, 0, 1.9, 0, g, false); }
      if (name === 'Capper') { this.cyl(1.0, 1.1, 0.6, white, 0, BY, 0, g); const tur = new THREE.Group(); tur.position.y = BY + 0.4; g.add(tur); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, hd = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), steel); hd.position.set(Math.cos(a) * 0.75, 0.8, Math.sin(a) * 0.75); tur.add(hd); } this.capTurret = tur; this.box(1.4, 0.9, 1.4, white, 0, 2.6, -1.4, g); }
      if (name === 'Labeller') { this.box(1.6, 1.4, 1.2, white, 0, 1.6, -1.1, g); const roll = this.cyl(0.42, 0.42, 0.2, this.mat(0xf1f1ee, { r: 0.6 }), 0.3, 2.4, -1.1, g); roll.rotation.x = Math.PI / 2; this.roll = roll; }
      if (name === 'Checkweigher') { this.box(1.8, 0.2, 0.9, dark, 0, BY + 0.02, 0, g); this.box(0.5, 1.2, 0.5, white, 0, 1.6, -0.9, g); this.box(0.42, 0.3, 0.05, this.mat(0x2a3442, { e: 0x34c274, ei: 0.8 }), 0, 2.0, -0.64, g); }
      if (name === 'Case packer') { this.box(4.2, 2.6, 2.6, white, 0, 1.7, 0, g); this.box(4.25, 2.0, 2.65, guard, 0, 1.5, 0, g, false); }
      if (name === 'Palletiser') { this.box(2.8, 0.22, 2.8, this.mat(P.pallet, { r: 0.8 }), 0, 0.32, 2.6, g); this.palStack = this.box(2.6, 1, 2.6, this.mat(P.box, { r: 0.7 }), 0, 0.9, 2.6, g); [[-1.8, 1], [1.8, 1], [-1.8, 4.2], [1.8, 4.2]].forEach(([a, c]) => this.box(0.16, 4.2, 0.16, steel, a, 2.1, c, g)); this.box(3.8, 0.16, 3.4, steel, 0, 4.2, 2.6, g); this.palHead = this.box(1.2, 0.5, 1.2, yellow, 0, 3.4, 2.6, g); }
      this.stations[name] = { g, x, light: stack(x + (name === 'Filler' ? 2.4 : 1.2), -1.4, name === 'Case packer' || name === 'Filler' ? 3.8 : 2.6) };
      this.label('h3d-tag', esc(name), new THREE.Vector3(x, name === 'Case packer' || name === 'Filler' ? 4.6 : 3.4, 0));
    });
    // packs: one instanced mesh of containers in the product colour, another of cases after the case packer
    const geo = ibc ? new THREE.BoxGeometry(1.1, 1.15, 1.1) : big ? new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16) : pail ? new THREE.CylinderGeometry(0.17, 0.15, 0.36, 14) : fmt === 'S4' ? new THREE.BoxGeometry(0.16, 0.32, 0.26) : new THREE.CylinderGeometry(0.05, 0.055, 0.24, 10);
    const ph = ibc ? 1.15 : big ? 0.88 : pail ? 0.36 : fmt === 'S4' ? 0.32 : 0.24;
    this.packMat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.45, metalness: big ? 0.6 : 0.1 });
    const N = ibc ? 10 : big ? 24 : pail ? 50 : 110; this.packs = new THREE.InstancedMesh(geo, this.packMat, N); this.packs.castShadow = true; this.world.add(this.packs);
    this.packN = N; this.packY = BY + 0.08 + ph / 2; this.packSpan = [X0 + 2, 7.2]; this.packOff = 0;
    const caseGeo = new THREE.BoxGeometry(0.62, 0.36, 0.44); this.cases = new THREE.InstancedMesh(caseGeo, this.mat(P.box, { r: 0.7 }), 7); this.cases.castShadow = true; this.world.add(this.cases); this.caseSpan = [11.2, 16.4];
    this.noCase = /^(D209|IBC|GD|GP)$/.test(fmt); this.cases.visible = !this.noCase;
    this.lineL = this.label('h3d-line', '', new THREE.Vector3(-8, 6.4, 0));
    this.home = { pos: new THREE.Vector3(-1, 23, 44), look: new THREE.Vector3(-3, 0.5, 0) };
    this.ctl.maxDistance = 110;
    this.lineId = l.id;
  }
  updateFill() {
    const l = this.S.lines.find(x => x.id === this.lineId); if (!l) return;
    const wo = l.wo, tn = lineTone(l), run = tn === 'run';
    this.packMat.color.copy(wo ? this.colorOf(wo.code) : new THREE.Color(0x9aa0a7));
    this.lineRun = run; this.lineRate = run ? l.rate * c01((l.oee24 && l.oee24.p) || l.oee || 0.9) : 0;
    // stack lights: green running, amber waiting or changeover, red stopped; the station that stopped shows it
    const r = hash(l.id + '|' + l.since), stopI = l.state === 'Fault' ? 1 + Math.floor(r * 4) : l.state === 'Jam' ? 2 + Math.floor(r * 4) : /^Starved – resin/.test(l.state) ? 0 : /^Starved|^Waiting|Changeover/.test(l.state) ? 1 : /^Blocked/.test(l.state) ? 6 : -1;
    this.stackLights.forEach((cols, i) => { const on = run ? 0 : (i === stopI ? (tn === 'crit' ? 2 : 1) : (tn === 'crit' && stopI < 0 ? 2 : -1)); cols.forEach((c, k) => { c.m.emissive.setHex(k === on ? c.c : 0x000000); c.m.color.setHex(k === on ? c.c : 0x222222); }); });
    if (this.depalStack) { const f = 1 - c01(wo ? wo.done / Math.max(1, wo.units) : 0); this.depalStack.scale.y = Math.max(0.05, 1.6 * f); this.depalStack.position.y = 0.4 + this.depalStack.scale.y / 2; }
    if (this.palStack) { const f = wo ? (wo.done % 400) / 400 : 0; this.palStack.scale.y = Math.max(0.05, 1.7 * f); this.palStack.position.y = 0.43 + this.palStack.scale.y / 2; }
    const o = l.oee24 ? l.oee24.oee : 0;
    this.lineL.el.dataset.st = tn; this.lineL.el.innerHTML = `<b>${esc(l.id)} · ${esc(wo ? (this.D.prod(wo.code) || {}).short || wo.code : 'No order')}</b><span>${esc(l.state)}${run ? ' · ' + nf(this.lineRate, 0) + ' u/h' : ''} · OEE ${Math.round(o * 100)} %</span>`;
  }

  // ── automated high-bay warehouse: ten aisles of racks, a stacker crane in each running live jobs ──
  buildWarehouse() {
    const P = this.P, S = this.S, W = S.warehouse, fill = c01(S.kpi.wh.hbw), NA = W.cranes.length, BAYS = 26, LV = 9, BW = 1.4, LH = 1.25, AP = 4.2, L = BAYS * BW;
    this.floor(600, 600, -0.01);
    const slab = this.mat(P.slab, { r: 0.9, m: 0 }), up = this.mat(P.rack, { m: 0.5, r: 0.45 }), beam = this.mat(P.beam, { m: 0.5, r: 0.45 }), steel = this.mat(P.steel, { m: 0.75, r: 0.35 }), yellow = this.mat(P.rail, { m: 0.3, r: 0.5 });
    const yard=parts(this.world,false);
    for(let i=0;i<Math.min(6,S.iso?.occ||0);i++)yard.local(-L/2+3+3.1*i,NA*AP/2+9,0,1,()=>isoTank(yard));
    yard.finish();
    const Z0 = -(NA - 1) * AP / 2;
    this.box(L + 18, 0.2, NA * AP + 10, slab, 2, 0.1, 0);
    // racks both sides of every aisle: uprights, beams per level, pallets where the store is full
    const uprightG = new THREE.BoxGeometry(0.1, LV * LH + 0.4, 0.1), nU = NA * 2 * 2 * (BAYS + 1), ups = new THREE.InstancedMesh(uprightG, up, nU), m4 = new THREE.Matrix4(); let ui = 0;
    const beamG = new THREE.BoxGeometry(L, 0.1, 0.06), beams = new THREE.InstancedMesh(beamG, beam, NA * 2 * 2 * LV); let bi = 0;
    const palG = new THREE.BoxGeometry(1.15, 0.95, 1.0), loadM = this.mat(P.load, { r: 0.55, m: 0.05 }), pals = new THREE.InstancedMesh(palG, loadM, NA * 2 * BAYS * LV); let pi = 0;
    for (let a = 0; a < NA; a++) {
      const za = Z0 + a * AP;
      [-1, 1].forEach(sd => {
        const zc = za + sd * 1.45;
        for (let b = 0; b <= BAYS; b++) [-0.5, 0.5].forEach(dz => { m4.makeTranslation(-L / 2 + b * BW, (LV * LH + 0.4) / 2, zc + dz); ups.setMatrixAt(ui++, m4); });
        for (let lv = 0; lv < LV; lv++) [-0.5, 0.5].forEach(dz => { m4.makeTranslation(0, 0.35 + lv * LH, zc + dz); beams.setMatrixAt(bi++, m4); });
        for (let b = 0; b < BAYS; b++) for (let lv = 0; lv < LV; lv++) if (hash(`${a}|${sd}|${b}|${lv}`) < fill) { m4.makeTranslation(-L / 2 + (b + 0.5) * BW, 0.4 + lv * LH + 0.48, zc); pals.setMatrixAt(pi++, m4); }
      });
    }
    ups.count = ui; beams.count = bi; pals.count = pi; [ups, beams, pals].forEach(m => { m.castShadow = true; m.receiveShadow = true; this.world.add(m); });
    // front: pick-and-drop stations and the conveyor loop to the filling halls and the docks
    const CX = L / 2 + 3.2; this.box(1.0, 0.7, NA * AP + 4, this.mat(P.belt, { r: 0.8 }), CX + 2.2, 0.55, 0); this.box(1.0, 0.7, NA * AP + 4, this.mat(P.belt, { r: 0.8 }), CX + 4.2, 0.55, 0);
    this.conv = new THREE.InstancedMesh(palG, loadM, 24); this.conv.castShadow = true; this.world.add(this.conv); this.convX = [CX + 2.2, CX + 4.2]; this.convZ = [-(NA * AP + 4) / 2, (NA * AP + 4) / 2]; this.convOff = 0;
    this.label('h3d-tag', 'In from the filling halls', new THREE.Vector3(CX + 2.2, 2.2, -(NA * AP) / 2 - 1)); this.label('h3d-tag', 'Out to the dispatch docks', new THREE.Vector3(CX + 4.2, 2.2, (NA * AP) / 2 + 1));
    // stacker cranes: floor rail, mast, top guide, lifting carriage with its pallet
    this.cranes = W.cranes.map((c, a) => {
      const za = Z0 + a * AP, g = new THREE.Group(); g.position.set(0, 0, za); this.world.add(g); g.userData.pick = c.id;
      this.box(L + 4, 0.12, 0.2, steel, 2, 0.08, za); this.box(L + 4, 0.1, 0.12, steel, 2, LV * LH + 0.7, za);
      const col = this.mat(c.fault ? STATE_C.crit : P.rail, { m: 0.35, r: 0.45 });
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.42, LV * LH + 0.6, 0.42), col); mast.position.y = (LV * LH + 0.6) / 2; mast.castShadow = true; g.add(mast);
      const baseB = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.7), col); baseB.position.y = 0.4; g.add(baseB);
      const car = new THREE.Group(); g.add(car); const carB = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 1.1), this.mat(0x30343a, { m: 0.5 })); car.add(carB);
      const load = new THREE.Mesh(palG, loadM); load.position.y = 0.6; load.castShadow = true; car.add(load);
      const L2 = this.label('h3d-cr', '', new THREE.Vector3(0, LV * LH + 1.8, za));
      return { id: c.id, g, car, load, col, L: L2, x: -L / 2 + 2 + hash(c.id) * (L - 4), y: 0.6 + Math.floor(hash(c.id + 'y') * LV) * LH, tx: 0, ty: 0, wait: 0, job: 'Put-away', n: 0, za };
    });
    this.whL = L; this.whLV = LV; this.whLH = LH;
    // each crane starts part-way through a job: half are bringing a pallet out, half are going in to store one
    this.cranes.forEach((C, a) => { const out = hash(C.id + 'o') < 0.5; C.load.visible = !out || hash(C.id + 'l') < 0.5; if (out) { C.tx = L / 2 + 0.6; C.ty = 0.6; C.job = C.load.visible ? 'Retrieval' : 'Returning'; } else { C.tx = -L / 2 + 1 + hash(C.id + 't') * (L - 2); C.ty = 0.6 + Math.floor(hash(C.id + 'ty') * LV) * LH; C.job = C.load.visible ? 'Put-away' : 'Retrieval'; } this.placeCrane(C); });
    this.home = { pos: new THREE.Vector3(L * 1.0, 30, NA * AP * 1.32), look: new THREE.Vector3(2, 3, 0) };
    this.ctl.maxDistance = 150;
  }
  placeCrane(C) { C.g.position.x = C.x; C.car.position.y = C.y; }
  // a crane arriving somewhere finishes that step of its job and starts the next: at the pick-and-drop station it hands
  // over its pallet and takes the next job (put-away with a pallet, or retrieval without); in the rack it stores or picks
  arrive(C) {
    C.n++; const r = hash(C.id + '|' + C.n), r2 = hash(C.id + '|y|' + C.n);
    if (C.x > this.whL / 2 - 1) { C.load.visible = r < 0.55; C.tx = -this.whL / 2 + 1 + r2 * (this.whL - 2); C.ty = 0.6 + Math.floor(hash(C.id + '|l|' + C.n) * this.whLV) * this.whLH; C.job = C.load.visible ? 'Put-away' : 'Retrieval'; }
    else { C.load.visible = !C.load.visible; C.tx = this.whL / 2 + 0.6; C.ty = 0.6; C.job = C.load.visible ? 'Retrieval' : 'Returning'; }
    C.wait = 1.2 + r * 1.4;
  }
  updateWarehouse() {
    const S = this.S;
    (this.cranes || []).forEach(C => {
      const c = S.warehouse.cranes.find(x => x.id === C.id) || {}; C.fault = !!c.fault; C.col.color.setHex(C.fault ? STATE_C.crit : 0xe8b021);
      C.L.el.dataset.st = C.fault ? 'fault' : 'run'; C.L.el.innerHTML = `<b>${esc(C.id)}</b><span>${C.fault ? 'Fault · stopped' : esc(C.job || 'Put-away')}</span>`;
    });
  }
  tickWarehouse(dt) {
    (this.cranes || []).forEach(C => {
      if (C.fault) return;
      const dx = C.tx - C.x, dy = C.ty - C.y, vx = 4.2 * dt, vy = 1.4 * dt;
      if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) { C.wait -= dt; if (C.wait <= 0) this.arrive(C); return; }
      C.x += clamp(dx, -vx, vx); C.y += clamp(dy, -vy, vy); this.placeCrane(C);
    });
    if (this.conv) { this.convOff = (this.convOff + dt * 0.9) % 2.4; const m4 = new THREE.Matrix4(), span = this.convZ[1] - this.convZ[0]; let i = 0; for (let k = 0; k < 12; k++) for (let s = 0; s < 2; s++) { const z = this.convZ[0] + ((k * 2.4 + (s ? -this.convOff : this.convOff)) % span + span) % span; m4.makeTranslation(this.convX[s], 1.4, z); if (hash('cv' + k + s) < 0.7) this.conv.setMatrixAt(i++, m4); } this.conv.count = i; this.conv.instanceMatrix.needsUpdate = true; }
  }

  // Only the two fluid bay classes have pipework. Materials, package dispatch
  // and container stuffing are handled separately on the superhub plan.
  bulkRows() {
    const S=this.S, tanks=this.D.term('MLB').tanks;
    return S.bays.filter(b=>b.cls===this.sel).map((b,index)=>{
      const unload=b.cls==='UNL', tr=b.truck && S.trucks.find(t=>t.id===b.truck);
      const prod=tr && this.D.prod(tr.code);
      let tank=tr && tanks.find(k=>unload ? k.id===tr.dst :
        k.id===tr.job?.slop || (k.code===tr.code && k.duty===b.id && k.pOut>0));
      const moving=!!(tr && !b.fault && tr.state==='At bay' && (unload ? tank?.pIn>0 :
        (tr.lastFlow!=null && tr.lastFlow===S.slot) || (tr.job?.slop && tank?.pOut>0)));
      // A second bay or receipt can take over the tank's duty label in the
      // same slot. Resolve a shared source only when it is unambiguous.
      if (moving && !unload && !tank) {
        const sources=tanks.filter(k=>k.code===tr.code && k.pOut>0);
        if (sources.length===1) tank=sources[0];
      }
      const size=tr ? Math.round(tr.payload*1000/(prod?.dens||880)) : 0;
      return {b,tr,tank,prod,moving,key:'bay:'+(index+1),idle:!tr,stopped:!!b.fault,phase:b.state,
        truck:tr&&!tr.iso ? {plate:tr.plate,size,livery:vehicleStyle('MLB',tr.plate)} : null};
    });
  }
  bulkSignature(rows) {
    return rows.map(r=>[r.b.id,r.tr?.id,r.stopped,r.moving].join('/')).join('|');
  }
  buildBulk() {
    this.floor(600,600,-.01);
    const rows=this.bulkRows(), n=rows.length, unloading=this.sel==='UNL';
    const pitch=6.3, left=-n*pitch/2, width=pitch*n;
    const site={scale:1,bays:rows.map((_,i)=>({no:i+1,x:left+(i+.5)*pitch,y:0,w:pitch,h:18,angle:0,unloading}))};
    const A={...parts(this.world,this.lite),assets:new Map(),ports:new Map()};
    const clocks=[], labels=[];
    this.disposers.push(()=>clocks.forEach(clock=>clock.dispose()));
    gantry(A,site,{bays:rows},[],this.lite);
    // Through lanes open onto continuous aprons at both ends. Steel uprights
    // sit on the dividers and no low pipe crosses a wheel path.
    const edge=site.bays[0].h/2+4.76, span=3.4, rise=.258;
    const rampMat=this.mat(0x566369,{r:.9,m:0});
    for (const side of [-1,1]){
      // Join the raised lane surface to the apron without a step.
      const ramp=new THREE.Mesh(new THREE.PlaneGeometry(width,Math.hypot(span,rise)),rampMat);
      ramp.rotation.x=-Math.PI/2+side*Math.atan2(rise,span);
      ramp.position.set(0,.248-rise/2,side*(edge+span/2));
      ramp.receiveShadow=true;
      this.world.add(ramp);
      A.box(0,.012,side*25.2,width+.1,.022,.105,'#e2d8a4');
      for (let x=left+1.3;x<-left;x+=4.5) A.box(x,.013,side*19.8,2.2,.022,.109,'#dedcc7');
    }
    const front=-5.4, back=front-(n-1)*.46, rackX=left-4.1;
    A.box(rackX,.13,(front+back)/2,2.2,.27,front-back+1.4,'#a4aaab');
    for (const [i,row] of rows.entries()){
      const {x}=site.bays[i], [px,h,pz]=A.ports.get(row.key), z=front-.46*i;
      A.tag(row.key);
      labels.push(this.label('h3d-tag','',new THREE.Vector3(x,unloading?6.5:7.8,0)));
      if (row.tr?.iso){
        A.local(x,0,0,1,()=>{
          isoTank(A,this.lite);
          A.run([[-2.33,.83,-1],[-1.6,.58,-1],[-1.53,.42,3.34],[0,.45,3.34],[0,.45,3]],.078,'#303a40');
        },.29);
      }
      const steel='#617686';
      A.box(px,h-.214,(z+back)/2,.2,.204,z-back+.86,steel);
      for (const edge of [back-.31,z+.31]){
        A.box(px,h/2,edge,.16,h-.25,.16,steel);
        A.box(px,.66,edge,.38,1.05,.38,'#efb231');
        A.box(px,.91,edge,.4,.21,.4,'#242e35');
      }
      const line=[[rackX,.24,z],[rackX,h,z],[px,h,z],[px,h,pz]];
      A.cyl(rackX,.47,z,.18,.43,'#616f77');
      A.box(rackX,1.34,z,.43,.54,.34,steel);
      A.cyl(rackX,1.68,z,.14,.15,row.stopped?'#c73829':'#e7a324');
      pipeline(A,unloading ? line.reverse() : line,.112,row.moving ? this.colorOf(row.tr.code) :
        row.stopped ? 0xac3d2a : 0xb1c0c6,row.moving,this.lite,clocks);
    }
    A.finish();
    if (this.world.userData.lights) this.world.userData.lights.visible=!this.P.light;
    this.bulk={signature:this.bulkSignature(rows),clocks,labels,site};
    const d=(width+14)/(2*Math.tan(this.cam.fov*Math.PI/360)*Math.min(1.6,this.cam.aspect));
    this.home={pos:new THREE.Vector3(-.37,.58,-1).setLength(d),look:new THREE.Vector3(-2,2,-2)};
    this.ctl.maxDistance=Math.max(140,d*1.6);
  }
  updateBulk() {
    const rows=this.bulkRows();
    if (this.bulkSignature(rows)!==this.bulk.signature) { this.rebuild(true); return; }
    rows.forEach(({b,tr,key,moving},i)=>{
      const el=this.bulk.labels[i].el;
      el.dataset.st=b.fault?'fault':moving?'run':'idle';
      el.dataset.mine=String(this.pick===key);
      el.textContent=b.id+(tr?' · '+tr.plate:'');
    });
  }

  // Jetty and ship alongside, with one trestle line per arm or hose position.
  buildMarine() {
    const P = this.P, S = this.S, j = S.jetties.find(x => x.id === this.sel) || S.jetties[0], v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null;
    if (!this.stage) { this.scene.fog.near = 170; this.scene.fog.far = 560; }
    const conc = this.mat(P.light ? 0xb9bcc0 : 0x2a2d31, { r: 0.85, m: 0 }), concDark = this.mat(P.light ? 0x9ea2a7 : 0x1d1f23, { r: 0.9, m: 0 }), white = this.mat(0xe4e6e8, { m: 0.35, r: 0.4 }), dark = this.mat(0x1a1c20, { m: 0.4, r: 0.6 }), yellow = this.mat(0xe8a92a, { m: 0.3, r: 0.45 }), pipeM = this.mat(0xb9bfc7, { m: 0.85, r: 0.3 });
    const deckY = 3.4, faceZ = 1.4;
    this.box(44, 1.4, 14, conc, 0, deckY, faceZ + 7); this.box(44.4, 0.55, 0.7, concDark, 0, deckY + 0.42, faceZ + 0.2);
    for (let x = -20; x <= 20.1; x += 6.6) [faceZ + 1.6, faceZ + 7, faceZ + 12.4].forEach(z => this.cyl(0.5, 0.5, deckY + 3, concDark, x, (deckY - 3) / 2, z, this.world, 10));
    [-16, -5, 6, 17].forEach(x => { this.box(3.0, 3.4, 0.35, dark, x, 2.3, faceZ - 0.55); });
    [-50, 50].forEach(x => this.box(7, 4.8, 7, conc, x, 2.4, faceZ + 7));
    this.box(8, 1.0, 160, conc, -8, deckY - 0.1, faceZ + 14 + 80);
    // the ship (when one is alongside), its draft following what is aboard
    const spec = v ? SHIP[v.cls] || SHIP.CST : null; this.ship = null; this.arms = []; this.radars = null;
    if (v && spec) {
      const ship = makeTanker({ loa: spec[0], beam: spec[1], draft: spec[2], name: v.name, light: P.light }); this.radars = ship.radars;
      const sg = ship.group; sg.position.set(4, 0, faceZ - 1.25 - ship.B / 2); this.world.add(sg); this.ship = { sg, ship, v: v.id, z0: 0 }; sg.updateWorldMatrix(true, true);
      this.shipL = this.label('h3d-ship', '', sg.localToWorld(new THREE.Vector3(-ship.L * 0.3, ship.deckAt(-ship.L * 0.3) + 20, 0)));
      this.label('h3d-tag', 'Shore lines ↔ tank farm', new THREE.Vector3(-6, deckY + 3, faceZ + 60));
      this.home = { pos: new THREE.Vector3(spec[0] * 0.75, spec[0] * 0.38 + 18, spec[0] * 0.7 + 30), look: new THREE.Vector3(0, 5, -spec[1] * 0.4) };
    } else {
      this.label('h3d-ship', `<b>${esc(j.id)} · ${j.closed ? 'closed' : 'free'}</b><span>${esc(j.role)}</span>`, new THREE.Vector3(0, 14, -10));
      this.home = { pos: new THREE.Vector3(70, 40, 70), look: new THREE.Vector3(0, 3, 0) };
    }
    const water = makeWater(P.light, this.lite, true, this.ship?.ship); this.world.add(water.mesh); this.waterTick = water.tick;
    this.jetty = j; this.ctl.maxDistance = 360;
    // Each arm has its own line along the eastern side of the trestle. The
    // fixed pipework stays in place even when no tanker is alongside.
    // Mirror the model's berth equipment. A tanker has three visible flanges.
    // The other hose positions stay capped, as do unused coastal arms.
    const [rigid,count] = { J1:[3,3], J2:[3,3], J3:[2,4], J4:[2,4], J5:[0,4], J6:[0,6], J7:[0,6] }[j.id] || [0,0];
    const hoseDuty = !rigid || (rigid<count && v && this.D.HUB.info.VCLS[v.cls]?.dir==='out');
    const feet = parts(this.world,this.lite), V = THREE.Vector3, dir = new V(0,0,1);
    const y = deckY + 1.55, armZ = faceZ + 4.2, radius = count===6 ? .115 : count===4 ? .18 : .22;
    for (let i=0;i<count;i++){
      const hose = i>=rigid, port = hose ? i-rigid : i;
      const x = i<3 ? 1+3*i : 8.4+(i-3), lane = -7.36 + 2.16*i/(count-1), turn = armZ + 1.8 + 1.12*i;
      const top = new V(x,hose ? y+1.16 : deckY+9.3,armZ);
      const attached = this.ship && hose===hoseDuty && port<this.ship.ship.flanges.length;
      const fm = attached ? liquid(0xffffff,this.flowTex,true,23) : null;
      const shore = faceZ + 178;
      const path = swept([[lane,3.5,shore],[lane,y,shore],[lane,y,turn],[x,y,turn],[x,y,armZ],top.toArray()],radius);
      for (const mat of fm ? [pipeM,fm] : [pipeM]){
        const run = new THREE.Mesh(new THREE.TubeGeometry(path,386,mat===fm ? radius*1.04 : radius,12),mat);
        run.castShadow = mat!==fm; this.world.add(run);
      }
      for (let z=18;z<175;z+=10){
        feet.box(lane,(3.8+y-radius)/2,z,2.6*radius,y-radius-3.8,.5,'#647680');
        feet.box(lane,y-radius-.05,z,3.2*radius,.14,.72,'#465965');
        if (z%20===18) coupling(feet,new V(lane,y,z+2),dir,radius,!this.lite);
      }
      for (let u=lane+1.5;u<x-.8;u+=3.8) feet.box(u,(4.1+y-radius)/2,turn,.5,y-radius-4.1,.64,'#647680');
      this.box(hose ? .97 : 1.45,.38,1.44,dark,x,4.29,armZ);
      this.cyl(.33,.44,y-4.46,white,x,(y+4.46)/2,armZ);
      coupling(feet,new V(x,y+.61,armZ),new V(0,1,0),radius,!this.lite);
      if (!attached) { this.cyl(.33,.33,.14,yellow,x,top.y,armZ); continue; }
      const {sg,ship} = this.ship, flange = sg.localToWorld(ship.flanges[port].clone());
      const end = flange.clone(); end.z+=.7;
      const connector = new THREE.Group(); sg.add(connector); connector.position.copy(ship.flanges[port]);
      const joint = parts(connector,this.lite);
      joint.pipe([0,0,-.1],[0,0,.7],.2,'#c2c9cb');
      coupling(joint,new V(0,0,.07),dir,.2,!this.lite);
      joint.finish();
      if (hose){
        // Shift the flexible end with the draft while the shore end stays put.
        const flex = new THREE.Group(); this.world.add(flex); flex.matrixAutoUpdate=false;
        const middle = top.clone().lerp(end,.5); middle.y=5.12;
        this.pipe([top,middle,end],.16,dark,flex); this.pipe([top,middle,end],.17,fm,flex).castShadow=false;
        this.arms.push({fm,i,pose(rise){
          const k=rise/(end.z-top.z);
          flex.matrix.set(1,0,0,0, 0,1,k,-k*top.z, 0,0,1,0, 0,0,0,1);
          flex.matrixWorldNeedsUpdate=true;
        }});
      } else {
        // Solve the hinge in the YZ plane. Both sections retain their lengths
        // while following the individual ship flange through draft and heave.
        const link = len=>{
          const g=new THREE.Group(); this.world.add(g);
          const p=[new V(),new V(0,len,0)];
          this.pipe(p,.23,white,g); this.pipe(p,.24,fm,g).castShadow=false;
          this.cyl(.38,.38,.64,yellow,0,0,0,g).rotation.z=Math.PI/2;
          return g;
        };
        const a=4.3,b=9.7,first=link(a),second=link(b);
        first.position.copy(top);
        this.box(.82,1.45,.85,dark,0,-1.08,0,first);
        const pose=rise=>{
          const dy=end.y+rise-top.y,dz=end.z-top.z,d=Math.hypot(dy,dz);
          const theta=Math.atan2(dz,dy)+Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
          first.rotation.x=theta;
          second.position.set(x,top.y+a*Math.cos(theta),top.z+a*Math.sin(theta));
          second.rotation.x=Math.atan2(end.z-second.position.z,end.y+rise-second.position.y);
        };
        pose(0); this.arms.push({fm,i,pose});
      }
    }
    feet.finish();
  }
  updateMarine() {
    const berth = this.S.jetties.find(j=>j.id===this.jetty.id);
    const v = this.S.vessels.find(x=>x.id===berth?.vessel);
    if (v?.id!==this.ship?.v) { this.rebuild(); return; }
    if (!v) return;
    const live = /Discharging|Loading|Exchange/.test(v.state) && !v.pause, inb = (this.D.HUB.info.VCLS[v.cls] || {}).dir === 'in';
    const cur = v.parcels[v.pi] || v.parcels.find(p => p.state === 'Pumping') || v.parcels[0], col = cur ? this.colorOf(cur.code) : new THREE.Color(0x888888);
    this.arms.forEach((a,index) => { a.fm.color.copy(col); a.on = live && index === 0; });
    this.flowDir = inb ? -1 : 1;
    const tot = v.parcels.reduce((s, p) => s + p.t, 0), done = v.parcels.reduce((s, p) => s + p.done, 0), aboard = tot ? (inb ? 1 - done / tot : done / tot) : 0;
    this.shipRise = (1 - aboard) * 2.2; // a lighter ship floats higher
    this.shipL.el.dataset.st = v.pause ? 'warn' : live ? 'run' : 'idle';
    this.shipL.el.innerHTML = `<b>${esc(v.name)}</b><span>${esc(v.pause ? 'Paused · ' + v.pause.reason : v.state)}${cur ? ' · ' + esc((this.D.prod(cur.code) || this.D.HUB.info.COMP[cur.code] || {}).short || cur.code) : ''}</span>`;
  }

  // ── live update (each second) and HUD ──
  update(first) {
    if (!this.ok) return;
    try { if (this.kind === 'blend') this.updateBlend(); else if (this.kind === 'fill') this.updateFill(); else if (this.kind === 'wh') this.updateWarehouse(); else if (this.kind === 'bulk') this.updateBulk(); else this.updateMarine(); } catch (e) { console.warn(e); }
  }
  big(label, value, unit, sub) { return `<div class="h3d-big"><span class="h3d-l">${esc(label)}</span><b>${esc(value)}${unit ? `<small>${esc(unit)}</small>` : ''}</b>${sub ? `<span class="h3d-s">${esc(sub)}</span>` : ''}</div>`; }
  renderHud() {
    const S = this.S, D = this.D, K = S.kpi; let title = TITLES[this.kind], sub = 'Lubricant Superhub Maiza Lubrika', left = '', right = '', pills = [], live = false, liveText = '';
    if (this.kind === 'blend') {
      const hall = HALLS.find(h => h[0] === this.sel) || HALLS[0], bs = hall[1].map(id => S.blenders.find(b => b.id === id)).filter(Boolean), busy = bs.filter(b => b.batch).length;
      title = hall[0]; sub = 'Blend hall · operators’ platform at 5 m'; live = busy > 0; liveText = `${busy} of ${bs.length} blending`;
      left = this.big('Blenders busy', `${busy} / ${bs.length}`, '', `${K.blend.inProcess} of 23 across the halls`) + this.big('Blended today', nf(K.blend.t), 't', `${K.blend.batches} batches started`);
      const b = bs.find(x => x.id === this.pick) || bs.find(x => x.batch && x.state === 'Running') || bs[0], bt = b && b.batch;
      if (b) { const G = bt && D.HUB.info.GRADE[bt.code], tn = blenderTone(b), prog = bt ? (bt.type === 'ILB' && bt.step === 'Blending' ? c01(bt.done / bt.t) : bt.eta > bt.start ? c01((D.NOW - bt.start) / (bt.eta - bt.start)) : 0) : 0;
        right = `<div class="h3d-card"><div class="h3d-ch"><h3>${esc(b.id)}</h3><span class="h3d-ph" data-st="${tn === 'crit' ? 'fault' : tn}">${esc(blenderState(b))}</span></div>` + (bt ? `<div class="h3d-pct"><b>${Math.round(prog * 100)}<small>%</small></b>${esc(G ? G.label : bt.code)} · ${nf(bt.t, 1)} t → ${esc(bt.dst)}</div><div class="h3d-prog" style="color:var(--acc)"><i style="width:${(prog * 100).toFixed(1)}%"></i></div><div class="h3d-comps">${(bt.comps || []).slice().sort((p, q) => q.pct - p.pct).slice(0, 7).map(c => { const C = D.HUB.info.COMP[c.c] || {}, f = c.need ? c01((c.drawn || 0) / c.need) : 0; return `<div><i style="background:${esc(C.color || '#8c929a')}"></i><span>${esc(C.short || c.c)}</span><em>${nf(c.pct, c.pct < 1 ? 2 : 1)} %</em><span>${Math.round(f * 100)} %</span></div>`; }).join('')}</div>` : `<p class="h3d-empty">No batch on this blender.</p>`) + `</div>`; }
      pills = HALLS.map(h => ({ k: h[0], label: h[0], st: h[1].some(id => (S.blenders.find(b => b.id === id) || {}).batch) ? 'run' : '' }));
    } else if (this.kind === 'fill') {
      const l = S.lines.find(x => x.id === this.sel) || S.lines[0], wo = l.wo, tn = lineTone(l), sp = tn === 'run' ? l.rate * c01((l.oee24 && l.oee24.p) || l.oee || 0.9) : 0;
      title = l.id; sub = `${D.HUB.info.HALLS[l.hall]} · ${wo ? wo.packLabel : 'filling line'}`; live = tn === 'run'; liveText = l.state;
      left = this.big('Speed', nf(Math.round(sp / 10) * 10), 'u/h', `rated ${nf(l.rate)} u/h`) + this.big('OEE, 24 h', Math.round((l.oee24 ? l.oee24.oee : 0) * 100), '%', `this shift ${Math.round((l.oeeShift ? l.oeeShift.oee : 0) * 100)} %`) + this.big('Units today', nf(l.unitsToday), '', `changeovers ${nf((l.coToday || 0), 1)} h`);
      right = `<div class="h3d-card"><div class="h3d-ch"><h3>${wo ? esc((D.prod(wo.code) || {}).short || wo.code) : 'No order'}</h3><span class="h3d-ph" data-st="${tn === 'crit' ? 'fault' : tn}">${esc(l.state)}</span></div>` + (wo ? `<div class="h3d-pct"><b>${nf(wo.done)}<small> of ${nf(wo.units)}</small></b>${esc(wo.packLabel)}</div><div class="h3d-prog" style="color:var(--acc)"><i style="width:${(c01(wo.done / Math.max(1, wo.units)) * 100).toFixed(1)}%"></i></div><dl class="h3d-dl"><dt>Order</dt><dd>${esc(wo.id)}</dd><dt>Good units</dt><dd>${nf(wo.good)}</dd><dt>Started</dt><dd>${esc(D.tm(wo.start, 'WIB', { tz: false }))}</dd><dt>Expected done</dt><dd>${esc(D.tm(wo.eta, 'WIB', { tz: false }))}</dd></dl>` : `<p class="h3d-empty">The line has no work order.</p>`) + `</div>`;
      pills = S.lines.map(x => ({ k: x.id, label: x.id, st: lineTone(x) === 'run' ? 'run' : lineTone(x) === 'crit' ? 'fault' : lineTone(x) === 'warn' ? 'warn' : '' }));
    } else if (this.kind === 'wh') {
      const W = S.warehouse, up = W.cranes.filter(c => !c.fault).length;
      title = 'High-bay store'; sub = 'Automated warehouse · one stacker crane per aisle'; live = up > 0; liveText = `${up} of ${W.cranes.length} cranes in service`;
      left = this.big('Store fill', Math.round(K.wh.hbw * 100), '%', `${nf(W.hbw.occ)} of ${nf(W.hbw.cap)} pallets`) + this.big('Stored today', nf(S.today.palIn), 'pallets', `${nf(S.today.palOut)} picked for dispatch`) + this.big('Drum & IBC store', Math.round(K.wh.drm * 100), '%', `${nf(W.drm.occ)} pallets`);
      right = `<div class="h3d-q"><span class="h3d-l">Stacker cranes</span>${W.cranes.map(c => `<div><i style="background:${c.fault ? 'var(--crit)' : 'var(--run)'}"></i><span>${esc(c.id)}</span><em>${c.fault ? 'Fault' : esc(((this.cranes || []).find(C => C.id === c.id) || {}).job || 'In service')}</em><span></span></div>`).join('')}</div>`;
    } else if (this.kind==='bulk') {
      const rows=this.bulkRows(), active=rows.filter(r=>r.moving).length;
      const row=rows.find(r=>r.key===this.pick)||rows.find(r=>r.moving)||rows.find(r=>r.tr)||rows[0];
      const {b,tr,prod,tank}=row;
      sub=D.HUB.info.BAY_CLASSES[this.sel]+' · Kendal';
      live=active>0; liveText=active+' flowing';
      left=this.big('Bays occupied',rows.filter(r=>r.tr).length,'of '+rows.length,rows.length+' individual lines');
      const status=b.fault?'Blocked':row.moving?b.state:tr?'Waiting':b.state;
      right=`<div class="h3d-card"><div class="h3d-ch"><h3>${esc(b.id)}</h3><span class="h3d-ph" data-st="${b.fault?'fault':row.moving?'run':'idle'}">${esc(status)}</span></div>`+
        (tr ? `<div class="h3d-pct"><b>${Math.round(c01(b.pct)*100)}<small>%</small></b>${esc(prod?.short||tr.code)}</div><dl class="h3d-dl"><dt>Vehicle</dt><dd>${esc(tr.plate)}</dd><dt>${this.sel==='UNL'?'To tank':'From tank'}</dt><dd>${esc(tank?.id||(row.moving?'Shared transfer':'Unassigned'))}</dd><dt>Transferred</dt><dd>${nf(tr.done,1)} / ${nf(tr.payload,1)} t</dd></dl>` : '<p class="h3d-empty">No truck at this bay</p>')+'</div>';
      pills=['BLK','UNL'].map(k=>({k,label:D.HUB.info.BAY_CLASSES[k],st:S.bays.some(b=>b.cls===k&&b.truck)?'run':''}));
    } else {
      const j = S.jetties.find(x => x.id === this.sel) || S.jetties[0], v = j.vessel ? S.vessels.find(x => x.id === j.vessel) : null;
      title = j.id + (v ? ` · ${v.name}` : ''); sub = `${j.name} · ${j.role}`;
      if (v) {
        const inb = (D.HUB.info.VCLS[v.cls] || {}).dir === 'in', tot = v.parcels.reduce((s, p) => s + p.t, 0), done = v.parcels.reduce((s, p) => s + p.done, 0), lv = /Discharging|Loading|Exchange/.test(v.state) && !v.pause;
        live = lv; liveText = v.pause ? 'Paused' : v.state;
        left = this.big(inb ? 'Discharged' : 'Loaded', nf(done), 't', `of ${nf(tot)} t · ${tot ? Math.round(done / tot * 100) : 0} %`) + this.big('Pump rate', lv && v.rate ? nf(v.rate) : '0', 't/h', lv ? (inb ? 'ship to shore' : 'shore to ship') : 'not pumping');
        right = `<div class="h3d-card"><div class="h3d-ch"><h3>${esc(v.name)}</h3><span class="h3d-ph" data-st="${v.pause ? 'warn' : lv ? 'run' : 'idle'}">${esc(v.pause ? 'Paused' : v.state)}</span></div><p class="h3d-more">${esc(v.label)} · ${esc(v.step)}</p><div class="h3d-comps">${v.parcels.map(p => { const C = D.prod(p.code) || D.HUB.info.COMP[p.code] || {}; return `<div><i style="background:${esc(C.color || '#8c929a')}"></i><span>${esc(C.short || p.code)}</span><em>${nf(p.done)} / ${nf(p.t)} t</em><span>${esc(p.state)}</span></div>`; }).join('')}</div></div>`;
      } else { live = false; liveText = j.closed ? 'Closed' : 'Free'; left = this.big('Berth', j.closed ? 'Closed' : 'Free', '', `${j.loa} m LOA · ${j.draft} m draft`); }
      pills = S.jetties.filter(x => !/J8|J9/.test(x.id)).map(x => { const vv = x.vessel ? S.vessels.find(y => y.id === x.vessel) : null; return { k: x.id, label: x.id, st: vv ? (vv.pause ? 'warn' : 'run') : '' }; });
    }
    this.q('.h3d-title h2').textContent = title; this.q('.h3d-k').textContent = sub;
    const lv = this.q('.h3d-live'); lv.dataset.state = live ? 'on' : 'off'; lv.querySelector('span').textContent = liveText;
    this.q('.h3d-left').innerHTML = left; this.q('.h3d-right').innerHTML = right;
    const pk = pills.map(p => `<button data-k="${esc(p.k)}" data-st="${p.st}" aria-pressed="${p.k === this.sel ? 'true' : 'false'}"><i></i>${esc(p.label)}</button>`).join('');
    const nav = this.q('.h3d-pills'); if (nav.dataset.sig !== pk) { nav.innerHTML = pk; nav.dataset.sig = pk; const on = nav.querySelector('[aria-pressed="true"]'); if (on && on.scrollIntoView) try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }

  // ── camera ──
  fly(to, dur = 1500, from) {
    if (!this.cam) return; if (this.reduced) dur = 0;
    if (!dur) { this.cam.position.copy(to.pos); this.ctl.target.copy(to.look); this.ctl.update(); return; }
    const sp = from ? from.pos.clone() : this.cam.position.clone(), sl = from ? from.look.clone() : this.ctl.target.clone(), t0 = performance.now();
    if (this.flyAnim) this.anims = this.anims.filter(a => a !== this.flyAnim);
    this.flyAnim = now => { const k = clamp((now - t0) / dur, 0, 1), e = ease(k); this.cam.position.lerpVectors(sp, to.pos, e); this.ctl.target.lerpVectors(sl, to.look, e); return k < 1; }; this.flyAnim.keep = true; this.anims.push(this.flyAnim);
  }
  intro() { const to = this.home, from = { pos: to.pos.clone().multiplyScalar(1.6).add(new THREE.Vector3(0, 20, 0)), look: to.look.clone() }; this.cam.position.copy(from.pos); this.ctl.target.copy(from.look); this.ctl.update(); this.fly(to, 2200, from); }
  pickAt(e) {
    if (!this.cam) return; const r = this.rend.domElement.getBoundingClientRect(), ptr = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), ray = new THREE.Raycaster(); ray.setFromCamera(ptr, this.cam);
    const hits = ray.intersectObjects(this.world.children, true);
    for (const h of hits) {
      let o=h.object;
      const owner=o.userData.assets?.[h.instanceId];
      while (o && !o.userData.pick) o=o.parent;
      const key=owner||o?.userData.pick;
      if (!key) continue;
      this.pick=key; this.update(); this.renderHud();
      if (this.kind==='bulk') {
        const bay=this.bulk.site.bays.find(b=>'bay:'+b.no===key);
        if (bay) this.fly({pos:new THREE.Vector3(bay.x+4,5.7,-21),look:new THREE.Vector3(bay.x,2.5,-1)},700);
      }
      return;
    }
  }

  // ── frame ──
  loop() {
    if (this.closed) return; this.raf = requestAnimationFrame(this.loop);
    if (this.lite) { const t0 = performance.now(); if (t0 - (this.lastF || 0) < 31) return; this.lastF = t0; } // about 30 frames a second
    const dt0 = this.clock.getDelta(), dt = Math.min(this.lite ? 0.08 : 0.05, dt0), now = performance.now(), still = this.reduced;
    this.ft = (this.ft || 16) * 0.95 + dt0 * 1000 * 0.05; this.frame = (this.frame || 0) + 1;
    if (this.frame > 90 && this.frame % 60 === 0 && this.ft > (this.lite ? 45 : 30) && this.dpr > 0.6) { this.dpr = this.dpr > 1 ? 1 : this.dpr > 0.8 ? 0.75 : 0.6; this.rend.setPixelRatio(this.dpr); this.onResize(); }
    if (!this.lite && this.frame % 12 === 1) this.rend.shadowMap.needsUpdate = true;
    this.anims = this.anims.filter(a => a(now));
    if (!still) this.flowTex.offset.y -= dt * 1.6 * (this.flowDir || 1);
    if (!still && this.kind==='bulk') for (const t of this.bulk.clocks) t.offset.x-=dt*1.45;
    if (this.waterTick && !still) this.waterTick(dt);
    if (this.radars && !still) { this.radars[0].rotation.y += dt * 2.1; this.radars[1].rotation.y -= dt * 1.4; }
    const ez = k => Math.min(1, dt * k);
    if (this.kind === 'blend') Object.values(this.vessels || {}).forEach(V => {
      V.fbM.opacity += ((V.fbOn ? 0.95 : 0) - V.fbM.opacity) * ez(4); V.faM.opacity += ((V.faOn ? 0.95 : 0) - V.faM.opacity) * ez(4); V.opM.opacity += ((V.opOn ? 0.95 : 0) - V.opM.opacity) * ez(4);
      if (V.liq) { V.cur = V.cur == null ? V.lvl || 0 : V.cur + ((V.lvl || 0) - V.cur) * ez(1.5); const hh = Math.max(0.001, V.cur * V.hgt); V.liq.scale.y = hh; V.liq.position.y = V.base + hh / 2; V.liq.visible = V.cur > 0.01; V.lb.visible = V.cur > 0.003; if (V.agOn && !still) V.ag.rotation.y += dt * 5; }
    });
    if (this.kind === 'fill') {
      const run = this.lineRun && !still, v = run ? clamp(Math.log10(Math.max(10, this.lineRate)) * 0.5, 0.35, 2.2) : 0;
      if (this.turret && run) this.turret.rotation.y += dt * v * 0.9; if (this.capTurret && run) this.capTurret.rotation.y -= dt * v * 1.3; if (this.roll && run) this.roll.rotation.y += dt * v * 2;
      if (this.palHead && run) this.palHead.position.x = Math.sin(now / 600) * 0.6;
      this.packOff = (this.packOff + dt * v) % 1;
      const m4 = new THREE.Matrix4(), [a, b] = this.packSpan, n = this.packN; for (let i = 0; i < n; i++) { const f = ((i + this.packOff) / n) % 1; m4.makeTranslation(a + f * (b - a), this.packY, 0); this.packs.setMatrixAt(i, m4); } this.packs.instanceMatrix.needsUpdate = true;
      if (!this.noCase) { const [c0, c1] = this.caseSpan; for (let i = 0; i < 7; i++) { const f = ((i + this.packOff) / 7) % 1; m4.makeTranslation(c0 + f * (c1 - c0), 1.21, 0); this.cases.setMatrixAt(i, m4); } this.cases.instanceMatrix.needsUpdate = true; }
    }
    if (this.kind === 'wh' && !still) this.tickWarehouse(dt);
    if (this.kind === 'marine') {
      if (this.ship) {
        this.ship.z0 += ((this.shipRise || 0) - this.ship.z0) * ez(0.5);
        this.ship.sg.position.y = this.ship.z0 + (still ? 0 : Math.sin(now / 2400) * 0.08);
        this.arms.forEach(a => {
          a.fm.opacity += ((a.on ? 0.95 : 0) - a.fm.opacity) * ez(3);
          a.pose(this.ship.sg.position.y);
        });
      }
    }
    if (this.roofMat) { const want = this.cam.position.y > 13 ? 0.06 : 1; this.roofMat.opacity += (want - this.roofMat.opacity) * ez(4); this.roofMat.depthWrite = this.roofMat.opacity > 0.95; const wf = this.cam.position.z > 12 ? 0.12 : 1; this.frontMat.opacity += (wf - this.frontMat.opacity) * ez(4); this.frontMat.depthWrite = this.frontMat.opacity > 0.95; }
    if (this.stage && (this.frame || 0) % 600 === 599) this.stage.update(); // the sun moves with the run's clock
    this.ctl.update(); this.effects.render(this.scene, this.cam, this.stage ? this.stage.night : !this.P.light); this.placeLabels();
  }
  placeLabels() {
    const r = this.rend.domElement.getBoundingClientRect(), v = new THREE.Vector3(), items = [];
    this.labels.forEach(L => { v.copy(L.pos).project(this.cam); const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      if (!vis) { L.el.style.display = 'none'; return; } L.el.style.display = ''; const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height;
      L.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; if (L.w == null || (this.frame || 0) % 20 === 0) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
      items.push({ L, z: v.z, pri: L.el.dataset.mine === 'true' ? 0 : L.el.classList.contains('h3d-tag') ? 2 : 1, box: [x - L.w / 2 - 3, y - L.h - 3, x + L.w / 2 + 3, y + 3] }); });
    items.sort((a, b) => a.pri - b.pri || a.z - b.z);
    const now = performance.now(); if (!this.hudBoxes || now - this.hudAt > 400) { this.hudAt = now; this.hudBoxes = [...this.root.querySelectorAll('.tn-cam, .h3d-title, .h3d-live, .h3d-x, .h3d-left > *, .h3d-right > *, .h3d-pills')].map(el => { const q = el.getBoundingClientRect(); return [q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]; }).filter(b => b[2] > b[0] && b[3] > b[1]); }
    const placed = [...this.hudBoxes]; items.forEach(it => { const b = it.box, hit = placed.some(p => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]); it.L.el.style.opacity = hit ? '0' : '1'; if (!hit) placed.push(b); });
  }
  close(silent) {
    if (this.closed) return; this.closed = true; clearInterval(this.timer); cancelAnimationFrame(this.raf); window.removeEventListener('keydown', this.onKey, true); if (this.onResize) window.removeEventListener('resize', this.onResize);
    this.disposers.splice(0).forEach(dispose=>dispose());
    this.effects?.dispose();
    const done = () => { try { if (this.rend) { this.rend.domElement.removeEventListener('click', this.onClick); this.disposeTree(this.scene); if (this.flowTex) this.flowTex.dispose(); if (this.stage) this.stage.dispose(); else if (this.scene.environment) this.scene.environment.dispose(); this.ctl.dispose(); this.rend.dispose(); this.rend.forceContextLoss && this.rend.forceContextLoss(); } } catch (e) {} this.root.remove(); };
    if (silent || this.reduced) done(); else { this.root.classList.remove('on'); setTimeout(done, 260); }
    if (OPEN === this) OPEN = null; if (this.prevFocus && this.prevFocus.focus) try { this.prevFocus.focus({ preventScroll: true }); } catch (e) {}
    if (!silent && this.onClose) this.onClose();
  }
}
// picking: clicks on the canvas select a blender, station or crane (their card shows on the right)
const _build = HubView.prototype.buildScene;
HubView.prototype.buildScene = function () { _build.call(this); this.onClick = e => this.pickAt(e); this.rend.domElement.addEventListener('click', this.onClick); };

const CSS = `
.h3d{position:fixed;inset:0;z-index:300;background:#08090b;color:#f4f5f6;font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .26s cubic-bezier(.2,.7,.2,1);--panel:rgba(14,15,18,.78);--line:rgba(255,255,255,.09);--ink2:#c3c7cd;--ink3:#8c929a;--acc:#5f87f2;--run:#34c274;--warn:#f2a43a;--crit:#f0473d}
.h3d.on{opacity:1}
.h3d-light{background:#e9eaec;color:#171a20;--panel:rgba(255,255,255,.86);--line:rgba(23,26,32,.08);--ink2:#393c41;--ink3:#5c5e62;--acc:#3e6ae1;--run:#1f8f4e;--warn:#c27a00;--crit:#cf3b2e}
.h3d-stage{position:absolute;inset:0}.h3d-stage canvas{display:block;width:100%;height:100%;outline:none}
.h3d-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.h3d-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 45%,transparent 50%,rgba(0,0,0,.6) 100%)}.h3d-light .h3d-vig{background:radial-gradient(120% 90% at 50% 45%,transparent 55%,rgba(0,0,0,.07) 100%)}
.h3d-scrim{position:absolute;left:0;top:0;bottom:0;width:420px;pointer-events:none;background:linear-gradient(90deg,rgba(6,7,8,.88) 0,rgba(6,7,8,.6) 55%,rgba(6,7,8,0) 100%)}.h3d-light .h3d-scrim{background:linear-gradient(90deg,rgba(233,234,236,.92) 0,rgba(233,234,236,.6) 55%,rgba(233,234,236,0) 100%)}
.h3d-lab{position:absolute;left:0;top:0;white-space:nowrap;transition:opacity .25s;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 9px;border-radius:9px;background:var(--panel);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 0 0 1px var(--line);font-size:11.5px;line-height:1.2;will-change:transform}
.h3d-lab b{font-weight:500;font-size:12.5px}.h3d-lab span{color:var(--ink3)}
.h3d-lab[data-mine="true"]{box-shadow:0 0 0 1.5px var(--acc)}
.h3d-lab[data-st="run"] span{color:var(--run)}.h3d-lab[data-st="warn"] span{color:var(--warn)}.h3d-lab[data-st="crit"] span,.h3d-lab[data-st="fault"] span{color:var(--crit)}.h3d-lab[data-st="idle"]{opacity:.7}
.h3d-tag{font-size:11px;color:var(--ink3);padding:3px 8px}
.h3d-ship b,.h3d-line b{font-size:13.5px}
.h3d-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:16px;padding:22px 26px;pointer-events:none}
.h3d-title{display:flex;flex-direction:column;gap:4px;min-width:0}
.h3d-k{font-size:13.5px;color:var(--ink3)}.h3d-more{margin:0;color:var(--ink3);font-size:12.5px}
.h3d-title h2{margin:0;font-size:30px;font-weight:500;letter-spacing:-.025em;line-height:1.1}
.h3d-live{margin-left:auto;display:flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:13px;color:var(--ink2);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);white-space:nowrap}
.h3d-live i{width:8px;height:8px;border-radius:50%;background:var(--ink3)}.h3d-live[data-state="on"] i{background:var(--run);box-shadow:0 0 0 4px color-mix(in srgb,var(--run) 25%,transparent);animation:h3dp 2s ease-in-out infinite}
@keyframes h3dp{50%{opacity:.45}}
.h3d-x{pointer-events:auto;width:38px;height:38px;border-radius:50%;border:0;background:var(--panel);box-shadow:0 0 0 1px var(--line);color:inherit;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:background-color .2s}
.h3d-x:hover{background:color-mix(in srgb,var(--panel) 60%,#888)}.h3d-x:focus-visible,.h3d-pills button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.h3d-left,.h3d-right{position:absolute;top:104px;bottom:96px;width:300px;display:flex;flex-direction:column;gap:16px;overflow:auto;scrollbar-width:none}
.h3d-left::-webkit-scrollbar,.h3d-right::-webkit-scrollbar{display:none}
.h3d-left{left:26px}.h3d-right{right:26px;width:340px}
.h3d-big{display:flex;flex-direction:column;gap:2px}
.h3d-l{font-size:12.5px;color:var(--ink3)}
.h3d-big b{font-size:40px;font-weight:300;letter-spacing:-.035em;line-height:1.02;text-shadow:0 2px 18px rgba(0,0,0,.35)}
.h3d-light .h3d-big b{text-shadow:none}
.h3d-big b small{font-size:15px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:6px}
.h3d-s{font-size:12.5px;color:var(--ink2)}
.h3d-prog{height:4px;border-radius:4px;background:var(--line);overflow:hidden}.h3d-prog i{display:block;height:100%;background:currentColor;border-radius:4px;transition:width .6s}
.h3d-q{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:12.5px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.h3d-q div,.h3d-comps div{display:grid;grid-template-columns:10px 1fr auto auto;gap:10px;align-items:center;padding:4px 0;border-top:1px solid var(--line)}.h3d-q div:first-of-type,.h3d-comps div:first-child{border-top:0}
.h3d-q i,.h3d-comps i{width:8px;height:8px;border-radius:50%}.h3d-q em,.h3d-comps em{font-style:normal;color:var(--ink3)}.h3d-comps span:last-child{color:var(--ink2);min-width:38px;text-align:right}
.h3d-comps{display:flex;flex-direction:column;font-size:12.5px}
.h3d-card{padding:18px;border-radius:18px;background:var(--panel);box-shadow:0 0 0 1px var(--line),0 20px 50px rgba(0,0,0,.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;flex-direction:column;gap:10px}
.h3d-light .h3d-card{box-shadow:0 0 0 1px var(--line),0 16px 40px rgba(0,0,0,.08)}
.h3d-ch{display:flex;justify-content:space-between;align-items:center;gap:10px}
.h3d-ph{font-size:12px;padding:3px 9px;border-radius:99px;background:var(--line);color:var(--ink2);white-space:nowrap;max-width:60%;overflow:hidden;text-overflow:ellipsis}
.h3d-ph[data-st="run"]{background:color-mix(in srgb,var(--run) 18%,transparent);color:var(--run)}.h3d-ph[data-st="warn"]{background:color-mix(in srgb,var(--warn) 18%,transparent);color:var(--warn)}.h3d-ph[data-st="fault"]{background:color-mix(in srgb,var(--crit) 18%,transparent);color:var(--crit)}
.h3d-card h3{margin:0;font-size:26px;font-weight:400;letter-spacing:-.02em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.h3d-pct{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--ink3)}.h3d-pct b{font-size:30px;font-weight:300;letter-spacing:-.03em;color:inherit}.h3d-light .h3d-pct b{color:#171a20}.h3d-pct b{color:#f4f5f6}.h3d-pct b small{font-size:14px;color:var(--ink3);margin-left:2px}
.h3d-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:2px 0 0;font-size:12.5px}.h3d-dl dt{color:var(--ink3)}.h3d-dl dd{margin:0;text-align:right;font-weight:500}
.h3d-pills{-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 18px,#000 calc(100% - 18px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 18px,#000 calc(100% - 18px),transparent 100%);position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:6px;padding:6px 14px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);max-width:calc(100vw - 32px);overflow-x:auto;scrollbar-width:none}
.h3d-pills:empty{display:none}@media (min-width:900px){.h3d-pills{max-width:calc(100vw - 720px)}}
.h3d-pills button{flex:none;height:36px;min-width:44px;padding:0 14px;border:0;border-radius:99px;background:transparent;color:var(--ink2);font:inherit;font-size:13.5px;font-weight:500;display:flex;align-items:center;gap:7px;cursor:pointer;transition:background-color .2s,color .2s}
.h3d-pills button:hover{background:var(--line)}
.h3d-pills button[aria-pressed="true"]{background:#f4f5f6;color:#0a0b0d}.h3d-light .h3d-pills button[aria-pressed="true"]{background:#171a20;color:#fff}
.h3d-pills button i{width:7px;height:7px;border-radius:50%;background:var(--ink3);opacity:.5}
.h3d-pills button[data-st="run"] i{background:var(--run);opacity:1}.h3d-pills button[data-st="warn"] i{background:var(--warn);opacity:1}.h3d-pills button[data-st="fault"] i{background:var(--crit);opacity:1}
.h3d-hint{position:absolute;left:26px;bottom:32px;font-size:12px;color:var(--ink3);pointer-events:none}
.h3d-empty{margin:0;color:var(--ink3);font-size:12.5px}
.h3d-loading .h3d-stage::after{content:'Building the 3D scene…';position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:var(--ink3);font-size:14px}
.h3d-nogl .h3d-stage{display:grid;place-items:center}.h3d-nogl .h3d-stage::after{content:'3D needs WebGL, which this browser has turned off. The live figures are still shown.';color:var(--ink3);font-size:14px}
.h3d-nogl .h3d-hint{display:none}
[data-gfx="light"] .h3d *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
@media (max-width:900px){.h3d-top{padding:12px 14px;gap:10px}.h3d-k{font-size:11.5px}.h3d-title h2{font-size:21px}
  .h3d-live{height:30px;padding:0 10px;font-size:11.5px}.h3d-x{width:34px;height:34px}
  .h3d-left{top:92px;bottom:auto;left:12px;right:12px;width:auto;flex-direction:row;flex-wrap:wrap;gap:6px 18px;padding:10px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);overflow:visible}
  .h3d-left .h3d-big b{font-size:21px}.h3d-left .h3d-big b small{font-size:11.5px}.h3d-left .h3d-l{font-size:11px}.h3d-left .h3d-s{display:none}
  .h3d-right{top:auto;bottom:76px;left:12px;right:12px;width:auto;max-height:30vh}.h3d-scrim{display:none}.h3d-card{padding:14px;gap:8px}.h3d-card h3{font-size:21px}
  .h3d-hint{display:none}.h3d-pills{bottom:14px}.h3d-lab{font-size:11px;padding:3px 7px}.h3d-lab b{font-size:11.5px}}
@media (prefers-reduced-motion:reduce){.h3d,.h3d *{transition:none!important;animation:none!important}}
`;
