// 3D bay view: fly into the gantry, the road-tanker unloading bays or the jetty of a live transfer.
// Trucks are drawn with see-through tanks so each compartment can be watched filling (or draining) live;
// the HUD carries the same live numbers as text, so everything is readable without WebGL too.
// Everything shown comes from data.js (bayDetail, gantryBoard, unloadBoard, berthDetail).
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { makeTanker, makeWater, seededRng } from './ship3d.js?v=9';

let OPEN = null;
export function openBay3D(opts) { if (OPEN) OPEN.close(true); OPEN = new BayView(opts); return OPEN; }
export function closeBay3D() { if (OPEN) OPEN.close(); }
export function kindOf(tr) { if (!tr) return null; if (tr.node === 'gantry') return 'gantry'; if (tr.node === 'hydrant') return 'hydrant'; if (tr.type === 'Road receipt') return 'unload'; if (tr.type === 'Ship-to-shore') return 'jetty'; return null; }

// ── small helpers ──────────────────────────────────────────────────────────────
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, dp = 0) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let CVS;
function cssColor(c, fallback = '#888888') { // any CSS colour (oklch included) → THREE.Color
  try { if (!CVS) { CVS = document.createElement('canvas'); CVS.width = CVS.height = 1; } const x = CVS.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = fallback; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); } catch (e) { return new THREE.Color(fallback); }
}
// height of liquid (0..1 of the tank's diameter) for a volume fraction of a horizontal cylinder (circular segment)
function levelFor(volFrac) { const f = clamp(volFrac, 0, 1); if (f <= 0) return 0; if (f >= 1) return 1; let h = f; for (let i = 0; i < 24; i++) { const th = 2 * Math.acos(1 - 2 * h); const a = (th - Math.sin(th)) / (2 * Math.PI); const da = (1 - Math.cos(th)) / Math.PI * (2 / Math.sqrt(Math.max(1e-6, 1 - (1 - 2 * h) ** 2))); h = clamp(h - (a - f) / Math.max(1e-4, da), 0.0001, 0.9999); } return h; }
function textTexture(text, o = {}) {
  const c = document.createElement('canvas'), w = o.w || 512, hgt = o.h || 256; c.width = w; c.height = hgt; const x = c.getContext('2d');
  if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, hgt); }
  x.fillStyle = o.color || '#ffffff'; x.font = `${o.weight || 500} ${o.size || 150}px 'Hanken Grotesk', system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, hgt / 2 + (o.dy || 0));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function stripeTexture() { // moving pulses for product flowing through a pipe or drop tube
  const c = document.createElement('canvas'); c.width = 16; c.height = 128; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 16, 128); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ── palette per theme ─────────────────────────────────────────────────────────
function palette(theme) {
  const dark = theme !== 'light';
  return dark ? { bg: 0x060708, fog: 0x060708, floor: 0x0f1113, paint: 0xbfc3c8, island: 0x1a1d21, steel: 0x2b2f35, steelDark: 0x17191c, roofUnder: 0x15171a, cab: 0xe9eaec, glass: 0x05070a, shell: 0xc2c8cf, rubber: 0x111214, hub: 0x8d9299, water: 0x06101a, concrete: 0x1c1f23, hull: 0x23272d, deck: 0x2f3b33, superW: 0xd9dbde, envI: 0.38, hemi: 0.2, key: 2.4, light: false }
    : { bg: 0xe9eaec, fog: 0xe9eaec, floor: 0xcfd1d4, paint: 0xffffff, island: 0xb9bcc1, steel: 0x9ca1a8, steelDark: 0x7d828a, roofUnder: 0xd8dade, cab: 0xf4f5f6, glass: 0x1b1e23, shell: 0xd5dae0, rubber: 0x1a1b1d, hub: 0x9aa0a7, water: 0x8fa4b3, concrete: 0xb3b6bb, hull: 0x3a4048, deck: 0x52645a, superW: 0xffffff, envI: 0.85, hemi: 0.75, key: 2.6, light: true };
}

// ── the road tanker ───────────────────────────────────────────────────────────
// semi-trailer for 24/32 kL, rigid truck for smaller loads. Tank shell semi-transparent; one liquid body per compartment.
const HAZ = fam => /^Gasoline/.test(fam || '') ? ['33', '1203'] : /Diesel/.test(fam || '') ? ['30', '1202'] : /Aviation/.test(fam || '') ? ['30', '1863'] : null;
function adrTexture(h) { const c = document.createElement('canvas'); c.width = 512; c.height = 400; const x0 = c.getContext('2d'); x0.scale(2, 2); const x = x0; x.fillStyle = '#f28a1a'; x.fillRect(0, 0, 256, 200); x.strokeStyle = '#111'; x.lineWidth = 12; x.strokeRect(6, 6, 244, 188);
  if (h) { x.beginPath(); x.moveTo(6, 100); x.lineTo(250, 100); x.stroke(); x.fillStyle = '#111'; x.font = "700 70px 'Hanken Grotesk', Arial, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(h[0], 128, 56); x.fillText(h[1], 128, 148); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function makeTruck(P, size, nComp, prodColor, haz) {
  const g = new THREE.Group(); g.name = 'truck';
  const semi = size >= 24, tankLen = size >= 32 ? 11.2 : size >= 24 ? 9.2 : 6.6, a = 1.22, b = 0.98; // semi-axes of the elliptical barrel
  const cabLen = 2.4, gap = semi ? 0.9 : 0.35, total = cabLen + gap + tankLen + 0.6;
  const zCab = total / 2 - cabLen / 2, zTank0 = zCab - cabLen / 2 - gap, zTankC = zTank0 - tankLen / 2;
  const mat = {
    cab: new THREE.MeshStandardMaterial({ color: P.cab, metalness: 0.15, roughness: 0.32 }),
    glass: new THREE.MeshStandardMaterial({ color: P.light ? 0x2a3442 : 0x1d2632, metalness: 0.25, roughness: 0.04, envMapIntensity: 2.2 }),
    chassis: new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.6, roughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: P.rubber, roughness: 0.92 }),
    hub: new THREE.MeshStandardMaterial({ color: P.hub, metalness: 0.9, roughness: 0.3 }),
    shell: new THREE.MeshStandardMaterial({ color: P.shell, metalness: 0.95, roughness: 0.22, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
    rib: new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 0.9, roughness: 0.3, transparent: true, opacity: 0.55 }),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 1.4 }),
    rail: new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 0.85, roughness: 0.3 }),
  };
  // cab
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.85, cabLen, 4, 0.22), mat.cab); cab.position.set(0, 2.05, zCab); cab.castShadow = true; g.add(cab);
  const ws = new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.05, 0.08, 2, 0.04), mat.glass); ws.position.set(0, 2.75, zCab + cabLen / 2 + 0.01); ws.rotation.x = -0.12; g.add(ws);
  [-1, 1].forEach(s => { const sw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 1.1), mat.glass); sw.position.set(s * 1.26, 2.8, zCab + 0.35); g.add(sw);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.16), mat.chassis); mir.position.set(s * 1.48, 2.85, zCab + 1.0); g.add(mir);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.04), mat.light); hl.position.set(s * 0.82, 1.08, zCab + cabLen / 2 + 0.03); g.add(hl); });
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.04), mat.chassis); grille.position.set(0, 1.55, zCab + cabLen / 2 + 0.02); g.add(grille);
  const bump = new THREE.Mesh(new RoundedBoxGeometry(2.55, 0.32, 0.3, 2, 0.08), mat.chassis); bump.position.set(0, 0.78, zCab + cabLen / 2 + 0.05); g.add(bump);
  // chassis rails
  const ch = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, total - 0.6), mat.chassis); ch.position.set(0, 0.95, (zCab - cabLen / 2 + (zTank0 - tankLen)) / 2 + cabLen / 2 - 0.3); g.add(ch);
  // wheels
  const wheel = (z, dual) => { [-1, 1].forEach(s => { const w = new THREE.Group(); const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, dual ? 0.62 : 0.34, 16), mat.rubber); tire.rotation.z = Math.PI / 2; tire.castShadow = true; w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, (dual ? 0.62 : 0.34) + 0.02, 10), mat.hub); hub.rotation.z = Math.PI / 2; w.add(hub); w.position.set(s * (dual ? 1.02 : 1.08), 0.53, z); g.add(w); }); };
  wheel(zCab + 0.55, false); wheel(zCab - cabLen / 2 - (semi ? 0.15 : 0.6), true); if (semi) wheel(zCab - cabLen / 2 - 1.5, true);
  const rearAx = zTank0 - tankLen + (semi ? 1.3 : 1.0); for (let i = 0; i < (semi ? 3 : 1); i++) wheel(rearAx + i * 1.32, true);
  if (semi) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), mat.chassis); leg.position.set(0, 0.6, zTank0 - 1.2); g.add(leg); }
  // tank barrel (elliptical) along z
  const barrel = new THREE.Group(); barrel.position.set(0, 1.25 + b + 0.12, zTankC); g.add(barrel);
  const shellGeo = new THREE.CylinderGeometry(1, 1, tankLen, 32, 1, true); shellGeo.rotateX(Math.PI / 2);
  const shell = new THREE.Mesh(shellGeo, mat.shell); shell.scale.set(a, b, 1); shell.renderOrder = 3; barrel.add(shell);
  [-1, 1].forEach(s => { const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat.shell); cap.rotation.x = s * Math.PI / 2; cap.scale.set(a, 0.32, b); cap.position.z = s * tankLen / 2; cap.renderOrder = 3; barrel.add(cap); });
  // compartments: bulkheads, liquid bodies, manholes
  const segs = [], segLen = tankLen / nComp;
  for (let i = 0; i < nComp; i++) {
    const zc = tankLen / 2 - segLen * (i + 0.5); // compartment 1 at the front
    if (i > 0) { const bh = new THREE.Mesh(new THREE.CircleGeometry(1, 24), mat.rib); bh.scale.set(a * 0.995, b * 0.995, 1); bh.position.z = tankLen / 2 - segLen * i; bh.material = mat.rib; barrel.add(bh); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 4, 32), mat.rib); ring.scale.set(a, b, 1); ring.position.z = zc - segLen / 2 + 0.01; barrel.add(ring);
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const lm = new THREE.MeshStandardMaterial({ color: prodColor, emissive: prodColor, emissiveIntensity: 0.32, roughness: 0.18, metalness: 0.0, transparent: true, opacity: 0.92, clippingPlanes: [plane], side: THREE.DoubleSide });
    const lgeo = new THREE.CylinderGeometry(0.965, 0.965, segLen - 0.06, 28, 1, false); lgeo.rotateX(Math.PI / 2);
    const liq = new THREE.Mesh(lgeo, lm); liq.scale.set(a, b, 1); liq.position.z = zc; liq.renderOrder = 1; barrel.add(liq);
    const sm = new THREE.MeshStandardMaterial({ color: prodColor, emissive: prodColor, emissiveIntensity: 0.55, roughness: 0.1, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(1, segLen - 0.06), sm); surf.rotation.x = -Math.PI / 2; surf.position.z = zc; surf.renderOrder = 2; barrel.add(surf);
    const mh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 24), mat.rail); mh.position.set(0, b + 0.06, zc); barrel.add(mh);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24), mat.rail); lid.position.set(0, b + 0.15, zc); barrel.add(lid);
    segs.push({ liq, surf, plane, lid, zc, v: 0, target: 0, cap: 1 });
  }
  // top handrails (folded down) and rear ladder
  [-1, 1].forEach(s => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, tankLen - 0.4), mat.rail); r.position.set(s * 0.55, b + 0.32, 0); barrel.add(r); });
  for (let i = 0; i < 5; i++) { const rung = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.03), mat.rail); rung.position.set(0, -0.6 + i * 0.36, -tankLen / 2 - 0.42); barrel.add(rung); }
  [-1, 1].forEach(s => { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.6, 0.03), mat.rail); st.position.set(s * 0.25, 0.1, -tankLen / 2 - 0.42); barrel.add(st);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.04), mat.tail); tl.position.set(s * 1.0, 1.25, zTank0 - tankLen - 0.32); g.add(tl); });
  // bottom outlet valve (used by unloading)
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 14), mat.rail); valve.rotation.z = Math.PI / 2; valve.position.set(1.15, 1.18, zTankC - tankLen * 0.15); g.add(valve);
  // windscreen frame, sun visor, door seams
  const frame = new THREE.Mesh(new RoundedBoxGeometry(2.42, 1.17, 0.06, 2, 0.05), mat.chassis); frame.position.set(0, 2.75, zCab + cabLen / 2 - 0.02); frame.rotation.x = -0.12; g.add(frame);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.32), mat.chassis); visor.position.set(0, 3.36, zCab + cabLen / 2 + 0.1); g.add(visor);
  [-1, 1].forEach(sd => { const seam = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1.6, 0.02), mat.chassis); seam.position.set(sd * 1.255, 1.95, zCab - 0.35); g.add(seam); });
  // ADR orange plates: front bumper (plain), rear and both sides (hazard id over UN number)
  const adr = haz !== undefined ? haz : null; if (adr) { const pm = new THREE.MeshStandardMaterial({ map: adrTexture(adr), roughness: 0.5 }), plain = new THREE.MeshStandardMaterial({ map: adrTexture(null), roughness: 0.5 });
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), plain); fp.position.set(0, 0.78, zCab + cabLen / 2 + 0.21); g.add(fp);
    const rp = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.4), pm); rp.rotation.y = Math.PI; rp.position.set(0, 1.35, zTank0 - tankLen - 0.34); g.add(rp);
    [-1, 1].forEach(sd => { const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.4), pm); sp.rotation.y = sd * Math.PI / 2; sp.position.set(sd * (a + 0.02), 1.25 + b + 0.12 - 0.15, zTankC); g.add(sp); }); }
  g.traverse(o => { if (o.isMesh && o.material !== mat.shell) o.castShadow = true; });
  const api = {
    group: g, segs, barrel, a, b, total, valveLocal: valve.position.clone(),
    manholeWorld(i, out = new THREE.Vector3()) { const s = segs[clamp(i, 0, segs.length - 1)]; out.set(0, b + 0.2, s.zc); return barrel.localToWorld(out); },
    setColor(c) { segs.forEach(s => { s.liq.material.color.copy(c); s.liq.material.emissive.copy(c); s.surf.material.color.copy(c); s.surf.material.emissive.copy(c); }); },
    // v: 0..1 volume fraction per compartment; positions the clipping plane and the liquid surface in world space
    apply() {
      barrel.updateWorldMatrix(true, true); const wp = new THREE.Vector3(); barrel.getWorldPosition(wp);
      segs.forEach(s => { const h = levelFor(s.v), yLocal = -b + 2 * b * h; s.plane.constant = wp.y + yLocal; s.liq.visible = s.v > 0.004; s.surf.visible = s.v > 0.004 && s.v < 0.996;
        const ny = yLocal / b; s.surf.scale.x = 2 * a * 0.965 * Math.sqrt(Math.max(0, 1 - ny * ny)); s.surf.position.y = yLocal; s.lid.rotation.z = 0; });
    },
  };
  return api;
}

// ── top-loading arm on the gantry platform: riser, slewing boom, drop tube, fold-down gangway ───────
function makeArm(P, flowTex, color) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xc6ccd3, metalness: 0.9, roughness: 0.28 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2b233, metalness: 0.4, roughness: 0.45 });
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.4, 16), steel); riser.position.y = 0.7; g.add(riser);
  const swivel = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), yellow); swivel.position.y = 1.4; g.add(swivel);
  const boomPivot = new THREE.Group(); boomPivot.position.y = 1.4; g.add(boomPivot);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 14), steel); boom.rotation.z = Math.PI / 2; boom.position.x = 0.5; boomPivot.add(boom);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), yellow); boomPivot.add(elbow);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 14), steel); boomPivot.add(tube);
  const flowM = new THREE.MeshBasicMaterial({ color, map: flowTex, transparent: true, opacity: 0.0, depthWrite: false });
  const flow = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 10, 1, true), flowM); boomPivot.add(flow);
  const cw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.5, roughness: 0.6 })); cw.position.set(-0.45, 0, 0); boomPivot.add(cw);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: g, boomPivot, boom, elbow, tube, flow, flowM, len: 1, drop: 0.5, yaw: 0,
    // reach: horizontal vector from the pivot to the manhole (world-aligned), drop: vertical distance from boom to manhole top
    pose(dx, dz, drop, on) { const len = Math.max(0.6, Math.hypot(dx, dz)); this.yaw = Math.atan2(-dz, dx); boomPivot.rotation.y = this.yaw; boom.scale.y = len; boom.position.x = len / 2; elbow.position.x = len;
      tube.scale.y = drop; tube.position.set(len, -drop / 2, 0); flow.scale.y = Math.max(0.01, drop - 0.1); flow.position.set(len, -drop / 2 - 0.05, 0); flowM.opacity = on ? 0.95 : 0; } };
}

// ── the view ───────────────────────────────────────────────────────────────────
class BayView {
  constructor(o) {
    this.D = o.D; this.trId = o.trId; this.theme = o.theme || 'dark'; this.onClose = o.onClose;
    this.reduced = !!o.reduced || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const tr = this.D.TRANSFERS.find(x => x.id === this.trId); this.kind = kindOf(tr); this.t = this.D.term(tr.term);
    this.prodColor = cssColor(this.D.prod(tr.code).color || '#888');
    this.sel = o.bay != null ? o.bay : null; this.anims = []; this.labels = []; this.trucks = new Map(); this.clock = new THREE.Clock();
    this.buildDom(); this.refresh(true);
    this.timer = setInterval(() => this.refresh(false), 1000);
    requestAnimationFrame(() => this.root.classList.add('on'));
    this.root.classList.add('b3d-loading');
    // build after the overlay has painted, then compile shaders in the background before the first frame
    setTimeout(() => this.start(), 30);
  }
  async start() {
    if (this.closed) return;
    try { this.buildScene(); this.ok = true; } catch (e) { console.warn('3D view unavailable', e); this.ok = false; this.root.classList.remove('b3d-loading'); this.root.classList.add('b3d-nogl'); return; }
    this.refresh(true);
    if (this.introTo) { this.cam.position.copy(this.introTo.pos); this.ctl.target.copy(this.introTo.look); this.ctl.update(); }
    try { if (this.rend.compileAsync) await Promise.race([this.rend.compileAsync(this.scene, this.cam), new Promise(r => setTimeout(r, 8000))]); } catch (e) {}
    if (this.closed) return;
    this.root.classList.remove('b3d-loading'); if (this.introTo) this.intro(this.introTo); this.loop = this.loop.bind(this); this.clock.getDelta(); this.raf = requestAnimationFrame(this.loop);
  }

  // ── DOM: overlay, canvas, HUD ──
  buildDom() {
    const r = this.root = document.createElement('div'); r.className = 'b3d' + (this.theme === 'light' ? ' b3d-light' : '');
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', '3D view of the live transfer');
    r.innerHTML = `<style>${CSS}</style><div class="b3d-stage"></div><div class="b3d-vig" aria-hidden="true"></div><div class="b3d-labels" aria-hidden="true"></div><div class="b3d-scrim" aria-hidden="true"></div>
      <header class="b3d-top"><div class="b3d-title"><h2></h2><span class="b3d-k"></span></div><div class="b3d-live"><i></i><span></span></div><button class="b3d-x" aria-label="Close 3D view" title="Close (Esc)"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg></button></header>
      <aside class="b3d-left"></aside><aside class="b3d-right"></aside>
      <nav class="b3d-bays" aria-label="Choose a bay"></nav><div class="b3d-hint"></div>`;
    document.body.appendChild(r);
    r.querySelector('.b3d-hint').textContent = this.kind === 'jetty' || this.kind === 'hydrant' ? 'Drag to orbit · scroll to zoom' : 'Drag to orbit · scroll to zoom · click a truck';
    this.q = s => r.querySelector(s);
    this.q('.b3d-x').addEventListener('click', () => this.close());
    this.onKey = e => { if (e.key === 'Escape') { e.preventDefault(); this.close(); } };
    window.addEventListener('keydown', this.onKey);
    this.q('.b3d-bays').addEventListener('click', e => { const b = e.target.closest('button[data-bay]'); if (b) this.select(b.dataset.bay === 'all' ? null : +b.dataset.bay || b.dataset.bay, true); });
    this.prevFocus = document.activeElement; setTimeout(() => this.q('.b3d-x').focus({ preventScroll: true }), 30);
  }

  // ── scene ──
  buildScene() {
    const P = this.P = palette(this.theme), stage = this.q('.b3d-stage');
    const rend = this.rend = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1); rend.setPixelRatio(this.dpr); rend.setSize(stage.clientWidth || innerWidth, stage.clientHeight || innerHeight);
    rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = P.light ? 1.0 : 1.05; rend.shadowMap.enabled = true; rend.shadowMap.type = THREE.PCFShadowMap; rend.shadowMap.autoUpdate = false; rend.shadowMap.needsUpdate = true; rend.localClippingEnabled = true;
    stage.appendChild(rend.domElement);
    const sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color(P.bg); sc.fog = new THREE.Fog(P.fog, 70, 230);
    const pm = new THREE.PMREMGenerator(rend); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = P.envI; pm.dispose();
    sc.add(new THREE.HemisphereLight(0xffffff, P.light ? 0xb8bcc2 : 0x1a1c20, P.hemi * 1.6));
    const key = new THREE.DirectionalLight(0xffffff, P.key); key.position.set(-40, 70, 45); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 220 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; sc.add(key);
    const rim = new THREE.DirectionalLight(0x9fb6ff, P.light ? 0.4 : 0.9); rim.position.set(50, 25, -60); sc.add(rim);
    const cam = this.cam = new THREE.PerspectiveCamera(38, (stage.clientWidth || innerWidth) / (stage.clientHeight || innerHeight), 0.3, 600);
    const ctl = this.ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.maxPolarAngle = Math.PI * 0.47; ctl.minDistance = 6; ctl.maxDistance = 190; ctl.screenSpacePanning = false;
    this.flowTex = stripeTexture(); this.flowTex.repeat.set(1, 3);
    const floor = this.floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: P.floor, roughness: 0.94, metalness: 0.0 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    this.onClick = e => this.pick(e); rend.domElement.addEventListener('click', this.onClick);
    this.onResize = () => { const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight; rend.setSize(w, h); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 58 : 38; cam.updateProjectionMatrix(); };
    this.onResize();
    window.addEventListener('resize', this.onResize);
    if (this.kind === 'gantry') this.buildGantry(); else if (this.kind === 'unload') this.buildUnload(); else if (this.kind === 'hydrant') this.buildHydrant(); else this.buildJetty();
  }
  mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, metalness: o.m ?? 0.2, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.t ? { transparent: true, opacity: o.t } : {}) }); }
  box(w, h, d, m, x, y, z, parent = this.scene, shadow = true) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; parent.add(b); return b; }
  label(cls, html) { const el = document.createElement('div'); el.className = 'b3d-lab ' + (cls || ''); el.innerHTML = html; this.q('.b3d-labels').appendChild(el); const L = { el, pos: new THREE.Vector3(), on: true }; this.labels.push(L); return L; }
  paint(text, w, h, x, z, rot = 0, op = 0.75) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, { color: '#ffffff', size: 170 }), transparent: true, opacity: op, depthWrite: false, color: this.P.paint })); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, 0.02, z); this.scene.add(m); return m; }
  laneLine(x, z0, z1, dashed) { const P = this.P, m = new THREE.MeshBasicMaterial({ color: P.paint, transparent: true, opacity: 0.55 }); if (!dashed) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.14, z1 - z0), m); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.015, (z0 + z1) / 2); this.scene.add(l); return; } for (let z = z0; z < z1; z += 3) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.6), m); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.015, z + 0.8); this.scene.add(l); } }

  // Gantry: every bay of the terminal under one canopy; this transfer's bays highlighted
  buildGantry() {
    const P = this.P, sc = this.scene, n = this.t.truck || 4, W = 6.2, x0 = -(n - 1) / 2 * W, depth = 22; this.bayX = i => x0 + (i - 1) * W;
    this.layout = { n, W, depth };
    const steel = this.mat(P.steel, { m: 0.75, r: 0.35 }), dark = this.mat(P.steelDark, { m: 0.6, r: 0.5 }), conc = this.mat(P.island, { r: 0.85, m: 0 });
    // islands (between lanes) with raised platforms, stairs and handrails
    for (let i = 0; i <= n; i++) { const x = x0 - W / 2 + i * W; this.box(1.3, 0.28, depth - 2, conc, x, 0.14, 0);
      if (i < n || i === n) { this.box(1.1, 0.1, depth - 6, this.mat(P.light ? 0x9aa0a7 : 0x3a3f46, { m: 0.6, r: 0.45 }), x, 3.95, 0); [-1, 1].forEach(s => { [4.5, 5.05].forEach(y => this.box(0.04, 0.04, depth - 6, steel, x + s * 0.52, y, 0, sc, false)); for (let zp = -(depth - 6) / 2; zp <= (depth - 6) / 2 + 0.01; zp += 4) this.box(0.045, 1.05, 0.045, steel, x + s * 0.52, 4.52, zp, sc, false); });
        for (let k = 0; k < 2; k++) { const zc = k ? depth / 2 - 3.6 : -depth / 2 + 3.6; this.box(0.16, 3.9, 0.16, steel, x - 0.4, 1.95, zc); this.box(0.16, 3.9, 0.16, steel, x + 0.4, 1.95, zc); } } }
    // canopy: columns, deep roof, edge band, light strips over each lane
    for (let i = 0; i <= n; i++) { const x = x0 - W / 2 + i * W; [-1, 1].forEach(s => this.box(0.45, 7.4, 0.45, steel, x, 3.7, s * (depth / 2 - 0.4))); }
    const roofW = n * W + 2.4; this.roofMats = [this.mat(P.roofUnder, { m: 0.3, r: 0.6, t: 1 }), this.mat(P.light ? 0xffffff : 0x2a2e33, { m: 0.2, r: 0.4, t: 1 })];
    this.box(roofW, 0.9, depth + 2, this.roofMats[0], 0, 7.85, 0); this.box(roofW + 0.2, 0.32, depth + 2.2, this.roofMats[1], 0, 8.45, 0);
    for (let i = 1; i <= n; i++) { const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.28, depth - 4), this.mat(0xffffff, { e: 0xffffff, ei: P.light ? 0.5 : 0.9 })); strip.rotation.x = Math.PI / 2; strip.position.set(this.bayX(i), 7.38, 0); sc.add(strip); }
    // lane markings, bay numbers, stop lines, approach lane
    for (let i = 1; i <= n; i++) { this.paint(String(i), 3.2, 1.6, this.bayX(i), depth / 2 + 3.2, 0, 0.6); const stop = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.6, 0.3), new THREE.MeshBasicMaterial({ color: P.paint, transparent: true, opacity: 0.7 })); stop.rotation.x = -Math.PI / 2; stop.position.set(this.bayX(i), 0.016, depth / 2 + 0.8); sc.add(stop); }
    this.laneLine(x0 - W / 2 - 6, -90, 40, true); this.laneLine(x0 - W / 2 - 1.4, -90, -depth / 2 - 2, false);
    this.paint('QUEUE', 6, 1.6, x0 - W / 2 - 3.6, -depth / 2 - 8, 0, 0.45);
    // control room and pump house context
    this.box(9, 4.2, 6, this.mat(P.light ? 0xdfe1e4 : 0x1f2226, { r: 0.6 }), n * W / 2 + 9, 2.1, -4);
    const win = this.box(8.2, 1.1, 0.05, this.mat(0x9fc3ff, { e: 0x6f9cff, ei: P.light ? 0.2 : 0.7 }), n * W / 2 + 9, 2.9, -0.98, sc, false);
    this.label('b3d-tag', 'Gantry control room').pos.set(n * W / 2 + 9, 5.0, -4);
    // arms per bay (mounted on the island to the left of each lane)
    this.arms = {}; for (let i = 1; i <= n; i++) { const a = makeArm(P, this.flowTex, this.prodColor); a.group.position.set(this.bayX(i) - W / 2 + 0.25, 4.0, -1); sc.add(a.group); this.arms[i] = a; a.pose(2.2, 0, 1.0, false);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 18), this.mat(0x333333, { e: 0x000000 })); lamp.rotation.x = Math.PI / 2; lamp.position.set(this.bayX(i) - W / 2 + 0.25, 3.0, depth / 2 - 3.5); sc.add(lamp); a.lamp = lamp;
      const L = this.label('b3d-bay', ''); L.pos.set(this.bayX(i), i % 2 ? 9.4 : 11.6, 0); a.L = L; }
    this.queueTrucks = [];
    this.home = { pos: new THREE.Vector3(n * W * 0.3 + 12, 36, 54), look: new THREE.Vector3(-2, 1.5, -7) };
  }

  // Road-tanker unloading: bays with flexible hoses into a manifold, pump skid, filter and meter, pipe rack to the tank
  buildUnload() {
    const P = this.P, sc = this.scene, d = this.detail, n = Math.max(2, d.slots.length), W = 6.6, x0 = -(n - 1) / 2 * W, depth = 20; this.bayX = i => x0 + i * W; this.layout = { n, W, depth };
    const steel = this.mat(P.steel, { m: 0.75, r: 0.35 }), conc = this.mat(P.island, { r: 0.85, m: 0 }), pipeM = this.mat(0xb9bfc7, { m: 0.9, r: 0.25 });
    for (let i = 0; i <= n; i++) { const x = x0 - W / 2 + i * W; this.box(1.2, 0.25, depth - 2, conc, x, 0.12, 0); [-1, 1].forEach(s => this.box(0.4, 6.4, 0.4, steel, x, 3.2, s * (depth / 2 - 0.5))); }
    this.roofMats = [this.mat(P.roofUnder, { m: 0.3, r: 0.6, t: 1 }), this.mat(P.light ? 0xffffff : 0x2a2e33, { m: 0.2, r: 0.4, t: 1 })];
    this.box(n * W + 2, 0.7, depth + 2, this.roofMats[0], 0, 6.75, 0); this.box(n * W + 2.2, 0.28, depth + 2.2, this.roofMats[1], 0, 7.25, 0);
    for (let i = 0; i < n; i++) { const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.28, depth - 4), this.mat(0xffffff, { e: 0xffffff, ei: P.light ? 0.5 : 0.9 })); strip.rotation.x = Math.PI / 2; strip.position.set(this.bayX(i), 6.38, 0); sc.add(strip);
      this.paint('U' + (d.slots[i] ? d.slots[i].bay : i + 1), 3.2, 1.6, this.bayX(i), depth / 2 + 3, 0, 0.6); }
    // manifold along the islands, pump skid, filter, meter, pipe to tank
    const manZ = 2, skidX = n * W / 2 + 6;
    this.box(n * W + 4, 0.34, 0.34, pipeM, 0, 1.0, manZ + 2.6 - 3.2);
    const skid = new THREE.Group(); skid.position.set(skidX, 0, manZ - 0.6); sc.add(skid);
    this.box(5.2, 0.25, 3.2, this.mat(0x2a2d31, { m: 0.5 }), 0, 0.12, 0, skid);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.5, 24), this.mat(0x3f6fd8, { m: 0.4, r: 0.4 })); motor.rotation.z = Math.PI / 2; motor.position.set(-1.0, 0.85, 0); motor.castShadow = true; skid.add(motor);
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.7, 20), this.mat(0xc9ced4, { m: 0.85, r: 0.3 })); pump.rotation.z = Math.PI / 2; pump.position.set(0.3, 0.85, 0); skid.add(pump);
    const filt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.6, 20), this.mat(0xc9ced4, { m: 0.85, r: 0.3 })); filt.position.set(1.6, 1.0, -0.9); skid.add(filt);
    const meter = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.7, 0.7, 2, 0.08), this.mat(0x1f2226, { m: 0.4 })); meter.position.set(1.7, 1.0, 0.9); skid.add(meter);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), this.mat(0x000000, { e: 0x7fffb0, ei: 1.2 })); disp.position.set(1.7, 1.1, 1.26); skid.add(disp);
    this.label('b3d-tag', 'Unloading pump · strainer · meter').pos.set(skidX, 3.2, manZ - 0.6);
    // destination tank (big, see-through, live level)
    const k = this.t.tanks.find(x => x.id === d.dst) || { vol: 1, nominal: 2, id: d.dst };
    const tg = new THREE.Group(); tg.position.set(skidX + 26, 0, -14); sc.add(tg); this.tankG = tg;
    const R = 9, H = 13;
    const tshell = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), new THREE.MeshStandardMaterial({ color: P.shell, metalness: 0.9, roughness: 0.25, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); tshell.position.y = H / 2; tg.add(tshell);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(R + 0.2, 2.2, 64, 1, true), new THREE.MeshStandardMaterial({ color: P.shell, metalness: 0.9, roughness: 0.25, transparent: true, opacity: 0.35, side: THREE.DoubleSide })); roof.position.y = H + 1.1; tg.add(roof);
    const tl = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.15, R - 0.15, 1, 64), new THREE.MeshStandardMaterial({ color: this.prodColor, emissive: this.prodColor, emissiveIntensity: 0.3, roughness: 0.2, transparent: true, opacity: 0.9 })); tg.add(tl); this.tankLiq = tl; this.tankH = H;
    for (let y = 2; y < H; y += 2.2) { const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.04, 6, 80), this.mat(0xb5bbc3, { m: 0.9, r: 0.3, t: 0.5 })); ring.rotation.x = Math.PI / 2; ring.position.y = y; tg.add(ring); }
    const stair = this.box(1.0, 0.1, 0.1, steel, R + 0.5, 0, 0, tg, false); stair.visible = false;
    this.tankL = this.label('b3d-tank', ''); this.tankL.pos.set(skidX + 26, H + 4.5, -14); this.tankRec = k;
    // pipe from skid to tank with moving product
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(skidX + 2.6, 1.0, manZ - 0.6), new THREE.Vector3(skidX + 9, 1.0, manZ - 0.6), new THREE.Vector3(skidX + 12, 3.5, -4), new THREE.Vector3(skidX + 18, 3.5, -10), new THREE.Vector3(skidX + 26 - R - 0.3, 1.2, -14)]);
    sc.add(new THREE.Mesh(new THREE.TubeGeometry(path, 80, 0.26, 14), pipeM));
    const fm = new THREE.MeshBasicMaterial({ color: this.prodColor, map: this.flowTex, transparent: true, opacity: 0.0, depthWrite: false }); this.pipeFlow = fm;
    sc.add(new THREE.Mesh(new THREE.TubeGeometry(path, 80, 0.3, 14), fm));
    this.hoses = {}; this.queueTrucks = [];
    this.laneLine(x0 - W / 2 - 5.5, -90, 30, true); this.paint('QUEUE', 6, 1.6, x0 - W / 2 - 3.2, -depth / 2 - 8, 0, 0.45);
    for (let i = 0; i < n; i++) { const L = this.label('b3d-bay', ''); L.pos.set(this.bayX(i), 8.3, 0); this.hoses[i] = { L }; }
    this.home = { pos: new THREE.Vector3((skidX + 26) / 2 + 4, 40, 58), look: new THREE.Vector3((skidX + 26) / 2 - 3, 2, -7) };
  }

  // Jetty: tanker alongside, marine loading arm connected to the ship's manifold, trestle to shore
  buildJetty() {
    const P = this.P, sc = this.scene, d = this.detail, sh = d.ship;
    // each berth has its own arm bank: 3 to 6 arms, which one is assigned, tower side and fenders (seeded, so it is the same everywhere)
    const rb = seededRng('berth:' + this.t.id + ':' + d.berth), armNo = parseInt(String(d.arm || '').replace(/\D/g, ''), 10) || 1, nA = Math.max(armNo + 1, 3 + Math.floor(rb() * 4)), live = armNo - 1, sp = 3.0, armX = i => (i - (nA - 1) / 2) * sp, towerSide = rb() < 0.5 ? -1 : 1, nFend = 3 + Math.floor(rb() * 3);
    if (this.floor) this.floor.visible = false; sc.fog = new THREE.Fog(P.fog, 170, 560);
    const water = makeWater(P.light); sc.add(water.mesh); this.waterTick = water.tick;
    const conc = this.mat(P.light ? 0xb9bcc0 : 0x2a2d31, { r: 0.85, m: 0 }), concDark = this.mat(P.light ? 0x9ea2a7 : 0x1d1f23, { r: 0.9, m: 0 }), steel = this.mat(0xc9ced4, { m: 0.75, r: 0.35 }), dark = this.mat(0x1a1c20, { m: 0.4, r: 0.6 }), yellow = this.mat(0xe8a92a, { m: 0.3, r: 0.45 });
    // jetty head on piles, fendered face, edge beam
    const deckY = 3.4, faceZ = 1.4; this.box(56, 1.4, 14, conc, 0, deckY, faceZ + 7); this.box(56.4, 0.55, 0.7, concDark, 0, deckY + 0.42, faceZ + 0.2);
    const piles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, deckY + 3, 10), concDark, 40), m4 = new THREE.Matrix4(); let pi = 0;
    for (let x = -26; x <= 26.1; x += 6.5) for (const z of [faceZ + 1.6, faceZ + 7, faceZ + 12.4]) { if (pi < 40) { m4.makeTranslation(x, (deckY - 3) / 2, z); piles.setMatrixAt(pi++, m4); } } piles.count = pi; sc.add(piles);
    Array.from({ length: nFend }, (_, i) => -24 + i * 48 / (nFend - 1)).forEach(x => { this.box(3.2, 3.6, 0.35, dark, x, 2.3, faceZ - 0.55); const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.35, 1.2, 18), this.mat(0x0f1012, { r: 0.95 })); cone.rotation.x = Math.PI / 2; cone.position.set(x, 2.3, faceZ + 0.15); sc.add(cone); });
    // mooring dolphins with quick-release hooks, catwalks, breast hooks on the head
    const hook = (x, z) => { this.box(1.6, 0.7, 1.2, yellow, x, deckY + 1.05, z); this.box(0.5, 0.5, 0.5, dark, x, deckY + 1.6, z); };
    [-62, 62].forEach(x => { this.box(8, 4.8, 8, conc, x, 2.4, faceZ + 7.5); hook(x, faceZ + 5.5); this.box(34, 0.25, 1.4, this.mat(0x8f969e, { m: 0.5 }), x * 0.73, deckY + 0.95, faceZ + 7.5); [-0.7, 0.7].forEach(dz => this.box(34, 0.04, 0.04, steel, x * 0.73, deckY + 2.0, faceZ + 7.5 + dz, sc, false)); });
    [-20, 20].forEach(x => hook(x, faceZ + 2.6));
    // light poles, gangway tower and gangway
    [[-24, 12.5], [24, 12.5], [-8, 13.8], [10, 13.8]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 12, 8), steel); p.position.set(x, deckY + 6.7, faceZ + z); sc.add(p); this.box(1.2, 0.3, 0.6, this.mat(0x22252a, { e: 0xfff1d6, ei: P.light ? 0.2 : 1.4 }), x, deckY + 12.6, faceZ + z - 0.3, sc, false); });
    // the tanker, at real scale, alongside the fenders
    const ship = makeTanker({ loa: sh.loa, beam: sh.beam, draft: sh.draft, name: d.vessel || 'Vessel', light: P.light }); this.radars = ship.radars;
    const sg = ship.group; sg.position.set(armX(live) + 3, 0, faceZ - 1.25 - ship.B / 2); sc.add(sg); this.ship = sg; sg.updateWorldMatrix(true, true);
    this.manifoldW = sg.localToWorld(ship.manifold.clone());
    const tX = towerSide < 0 ? armX(0) - 9 : armX(nA - 1) + 9, tZ = faceZ + 3.4, tH = 16, tw = 2.6, red = this.mat(0x9e3b2a, { m: 0.4, r: 0.55 }), grate = this.mat(0x6f757c, { m: 0.5, r: 0.6 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => this.box(0.22, tH, 0.22, red, tX + a * tw / 2, deckY + 0.7 + tH / 2, tZ + b * tw / 2));
    for (let y = 2.4; y <= tH; y += 2.6) { [[tw, 0.16, 0.16, 0, -1], [tw, 0.16, 0.16, 0, 1], [0.16, 0.16, tw, -1, 0], [0.16, 0.16, tw, 1, 0]].forEach(([w, h2, d2, ox, oz]) => this.box(w, h2, d2, red, tX + ox * tw / 2, deckY + 0.7 + y, tZ + oz * tw / 2, sc, false)); this.box(tw - 0.2, 0.08, tw - 0.2, grate, tX, deckY + 0.7 + y - 0.6, tZ, sc, false); }
    { const gTop = new THREE.Vector3(tX, deckY + 0.7 + tH - 3.5, tZ - 1.3), gEnd = sg.localToWorld(new THREE.Vector3(tX - sg.position.x, ship.deckAt(tX - sg.position.x) + 1.2, ship.hbAt(tX - sg.position.x) - 0.8)), gw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 1), this.mat(0xb9bfc7, { m: 0.6 }));
      gw.position.copy(gTop).lerp(gEnd, 0.5); gw.scale.z = gTop.distanceTo(gEnd); gw.lookAt(gEnd); sc.add(gw); }
    // mooring lines from the ship's fairleads to the hooks
    const ropeM = this.mat(0xd8c9a3, { r: 0.9 });
    [['bow', 62, faceZ + 5.5], ['fwd', 20, faceZ + 2.6], ['aft', -20, faceZ + 2.6], ['stern', -62, faceZ + 5.5]].forEach(([k, hx, hz]) => { const a = sg.localToWorld(ship.fairleads[k].clone()), b = new THREE.Vector3(hx, deckY + 1.3, hz), mid = a.clone().lerp(b, 0.5); mid.y -= 0.8;
      sc.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 30, 0.08, 6), ropeM)); });
    // marine loading arms: the assigned one connected to the manifold, the other parked
    // bank of five marine loading arms: the assigned arm carries product, its neighbour is the vapour return, the rest are parked
    const bankX = 0, flW = ship.flanges.map(p => sg.localToWorld(p.clone()));
    this.mlas = []; for (let i = 0; i < nA; i++) { const b = new THREE.Vector3(armX(i), deckY + 0.7, faceZ + 4.6), a = this.makeArm(b, i === live, i + 1);
      a.role = i === live ? 'live' : i === live + 1 ? 'vapour' : 'park'; a.target = i === live ? flW[0] : i === live + 1 ? flW[1] : null; this.mlas.push(a); }
    const base = this.mlas[live].base; this.armBase = base; this.mla = this.mlas[live]; this.mlaTop = this.mla.top;
    this.mlas.forEach((a, i) => { a.L = this.label('b3d-tag', ''); a.L.el.innerHTML = a.role === 'live' ? `<b>MLA-${i + 1}</b> · ${esc(d.prod.short || d.code)}` : a.role === 'vapour' ? `MLA-${i + 1} · vapour return` : `MLA-${i + 1} · parked`; if (a.role === 'live') a.L.el.dataset.mine = 'true'; });
    // shore manifold behind the arms: headers, branch valves with handwheels, supports
    const pipeM = this.mat(0xb9bfc7, { m: 0.85, r: 0.3 }), valveM = this.mat(0xb3392b, { m: 0.4, r: 0.45 }), wheelM = this.mat(0xe8a92a, { m: 0.3, r: 0.45 }), hz = faceZ + 8.2, hy = deckY + 1.3, hl = nA * sp + 10;
    [0, 0.9, 1.8].forEach((dz, k) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(k ? 0.32 : 0.42, k ? 0.32 : 0.42, hl, 14), pipeM); p.rotation.z = Math.PI / 2; p.position.set(bankX - 3, hy, hz + dz); p.castShadow = true; sc.add(p); });
    this.mlas.forEach(a => { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, hz - a.base.z, 12), pipeM); br.rotation.x = Math.PI / 2; br.position.set(a.base.x, hy, (hz + a.base.z) / 2); sc.add(br);
      this.box(0.6, 0.6, 0.5, valveM, a.base.x, hy, a.base.z + 1.6); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), pipeM); st.position.set(a.base.x, hy + 0.7, a.base.z + 1.6); sc.add(st);
      const hw = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20), wheelM); hw.rotation.x = Math.PI / 2; hw.position.set(a.base.x, hy + 1.1, a.base.z + 1.6); sc.add(hw); });
    for (let x = bankX - 3 - hl / 2 + 2; x < bankX - 3 + hl / 2; x += 5) this.box(0.2, 1.0, 2.6, this.mat(0x6f757c, { m: 0.5 }), x, deckY + 0.95, hz + 0.9);
    // trestle to shore with walkway and pipe rack carrying the product
    this.box(9, 1.0, 170, conc, -10, deckY - 0.1, faceZ + 14 + 85);
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(base.x, base.y + 0.3, base.z + 0.6), new THREE.Vector3(base.x, base.y + 0.2, faceZ + 10), new THREE.Vector3(-8, base.y + 0.2, faceZ + 15), new THREE.Vector3(-8, base.y + 0.2, faceZ + 190)]);
    sc.add(new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.42, 14), this.mat(0xb9bfc7, { m: 0.9, r: 0.25 })));
    const pf = new THREE.MeshBasicMaterial({ color: this.prodColor, map: this.flowTex, transparent: true, opacity: 0, depthWrite: false }); this.pipeFlow = pf; sc.add(new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.48, 14), pf));
    [-11.6, -12.6].forEach(x => sc.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, base.y + 0.2, faceZ + 15), new THREE.Vector3(x, base.y + 0.2, faceZ + 190)), 4, 0.3, 10), this.mat(0x8f969e, { m: 0.6 }))));
    this.shipL = this.label('b3d-ship', ''); this.shipL.pos.copy(sg.localToWorld(new THREE.Vector3(-ship.L * 0.36, ship.deckAt(-ship.L * 0.36) + 24, 0)));
        this.label('b3d-tag', `Shore line → ${esc(d.dst)}`).pos.set(-8, base.y + 2.5, faceZ + 70);
    this.home = { pos: new THREE.Vector3(150, 72, 132), look: new THREE.Vector3(0, 6, -8) };
    const mid = this.manifoldW.clone().lerp(base, 0.5);
    this.selectView = { pos: new THREE.Vector3(mid.x + 46, 24, mid.z + 40), look: new THREE.Vector3(mid.x - 4, mid.y + 2.5, mid.z - 2) };
    const bc = new THREE.Vector3(bankX, deckY + 9, faceZ + 2);
    this.selectView = { pos: new THREE.Vector3(bc.x + 30, 17, bc.z + 30), look: new THREE.Vector3(bc.x - 2, bc.y + 1, bc.z - 4) };
    this.jettyViews = { arm: this.selectView };
  }
  makeArm(base, active, no) { // riser with caged ladder, trunnion, inboard arm with walkway, counterweight on its tail, sheaves, outboard arm, swivels, coupler and ERS
    const sc = this.scene, white = this.mat(0xe4e6e8, { m: 0.35, r: 0.4 }), grey = this.mat(0x8f969e, { m: 0.5, r: 0.45 }), yellow = this.mat(0xe8b021, { m: 0.3, r: 0.45 }), cwM = this.mat(0x4a5058, { m: 0.4, r: 0.5 }), dark = this.mat(0x23272d, { m: 0.4 });
    const H = 9.4, riser = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, H, 20), white); riser.position.set(base.x, base.y + H / 2, base.z); riser.castShadow = true; sc.add(riser);
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.5, 1.8, 2, 0.08), dark); plinth.position.set(base.x, base.y + 0.25, base.z); sc.add(plinth);
    // caged ladder on the shore side of the riser
    const lz = base.z + 0.75; [-0.28, 0.28].forEach(dx => this.box(0.05, H - 1, 0.05, yellow, base.x + dx, base.y + H / 2, lz, sc, false));
    for (let y = 2.4; y < H; y += 0.9) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 4, 16, Math.PI), yellow); ring.position.set(base.x, base.y + y, lz); sc.add(ring); }
    const top = new THREE.Vector3(base.x, base.y + H + 0.3, base.z);
    const trun = new THREE.Mesh(new RoundedBoxGeometry(1.1, 1.0, 1.4, 2, 0.12), grey); trun.position.copy(top); sc.add(trun);
    const mk = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; sc.add(o); return o; };
    const inb = mk(new THREE.BoxGeometry(0.62, 1, 0.62), white), tail = mk(new THREE.BoxGeometry(0.5, 1, 0.5), grey), outb = mk(new THREE.CylinderGeometry(0.27, 0.27, 1, 16), white);
    const cw = mk(new RoundedBoxGeometry(1.0, 2.6, 2.2, 2, 0.12), cwM), cw2 = mk(new RoundedBoxGeometry(0.7, 1.2, 1.2, 2, 0.1), cwM);
    const walk = mk(new THREE.BoxGeometry(0.7, 1, 0.06), grey), rail1 = mk(new THREE.BoxGeometry(0.04, 1, 0.04), yellow), rail2 = mk(new THREE.BoxGeometry(0.04, 1, 0.04), yellow);
    const sheaveG = new THREE.TorusGeometry(0.9, 0.08, 6, 28), sh1 = mk(sheaveG, grey), sh2 = mk(sheaveG, grey);
    const apex = mk(new THREE.SphereGeometry(0.45, 16, 12), yellow), sw1 = mk(new THREE.CylinderGeometry(0.36, 0.36, 0.6, 16), yellow), sw2 = mk(new THREE.CylinderGeometry(0.36, 0.36, 0.6, 16), yellow), cpl = mk(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 18), yellow), ers = mk(new RoundedBoxGeometry(0.7, 0.5, 0.7, 2, 0.08), yellow);
    let f1 = null, f2 = null; if (active) { const fm = new THREE.MeshBasicMaterial({ color: this.prodColor, map: this.flowTex, transparent: true, opacity: 0, depthWrite: false }); this.armFlowM = fm; f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1, 12, 1, true), fm); f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 1, 12, 1, true), fm); sc.add(f1); sc.add(f2); }
    return { no, base, top, inb, tail, outb, cw, cw2, walk, rail1, rail2, sh1, sh2, apex, sw1, sw2, cpl, ers, f1, f2, L1: 11.2, L2: 13.2 };
  }
  poseArm(m, target, on) {
    const top = m.top, tgt = target ? target.clone().add(new THREE.Vector3(0, 0.9, 0)) : new THREE.Vector3(top.x, top.y - (m.L2 - m.L1) - 0.6, top.z - 1.5); // parked: inboard arm up, outboard hanging beside the riser
    const dir = new THREE.Vector3().subVectors(tgt, top), dh = Math.hypot(dir.x, dir.z), dv = dir.y, dist = Math.min(m.L1 + m.L2 - 0.05, Math.hypot(dh, dv));
    const a = Math.atan2(dv, dh), c = Math.acos(clamp((m.L1 * m.L1 + dist * dist - m.L2 * m.L2) / (2 * m.L1 * dist), -1, 1)), th1 = a + c;
    const hd = new THREE.Vector3(dir.x, 0, dir.z).normalize(); if (!isFinite(hd.x)) hd.set(0, 0, -1);
    const apex = top.clone().add(hd.clone().multiplyScalar(Math.cos(th1) * m.L1)).add(new THREE.Vector3(0, Math.sin(th1) * m.L1, 0));
    const k = dist / Math.hypot(dh, dv), end = top.clone().add(hd.clone().multiplyScalar(dh * k)).add(new THREE.Vector3(0, dv * k, 0));
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(hd, up).normalize(), place = (mesh, p, q, extra = 0) => { const mid = p.clone().add(q).multiplyScalar(0.5), len = p.distanceTo(q) + extra; mesh.position.copy(mid); mesh.scale.set(1, len, 1); mesh.quaternion.setFromUnitVectors(up, q.clone().sub(p).normalize()); };
    const inDir = apex.clone().sub(top).normalize(), tailEnd = top.clone().sub(inDir.clone().multiplyScalar(3.6));
    place(m.inb, top, apex, 0.4); place(m.tail, top, tailEnd); place(m.outb, apex, end.clone().add(new THREE.Vector3(0, 1.2, 0)));
    const lift = new THREE.Vector3(0, 0.62, 0), off = side.clone().multiplyScalar(0.36), w0 = top.clone().lerp(apex, 0.12).add(lift), w1 = top.clone().lerp(apex, 0.86).add(lift), r = new THREE.Vector3(0, 0.9, 0); place(m.walk, w0, w1); place(m.rail1, w0.clone().add(off).add(r), w1.clone().add(off).add(r)); place(m.rail2, w0.clone().sub(off).add(r), w1.clone().sub(off).add(r));
    m.cw.position.copy(tailEnd); m.cw.quaternion.copy(m.inb.quaternion); m.cw2.position.copy(top.clone().sub(inDir.clone().multiplyScalar(1.6))).add(new THREE.Vector3(0, -0.9, 0)); m.cw2.quaternion.copy(m.inb.quaternion);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), side); m.sh1.position.copy(apex); m.sh1.quaternion.copy(q); m.sh2.position.copy(top); m.sh2.quaternion.copy(q);
    m.apex.position.copy(apex); m.sw1.position.copy(end).add(new THREE.Vector3(0, 1.4, 0)); m.sw2.position.copy(end).add(new THREE.Vector3(0, 0.75, 0)); m.sw2.rotation.set(Math.PI / 2, 0, 0); m.ers.position.copy(end).add(new THREE.Vector3(0, 0.25, 0)); m.cpl.position.copy(end).add(new THREE.Vector3(0, -0.2, 0)); m.cpl.rotation.set(Math.PI / 2, 0, 0);
    if (m.f1) { place(m.f1, top, apex); place(m.f2, apex, end); this.armFlowM.opacity = on ? 0.9 : 0; this.pipeFlow.opacity = on ? 0.85 : 0; }
    if (m.L) m.L.pos.copy(apex).add(new THREE.Vector3(0, 2.2, 0));
  }
  poseMLA(connected, on) { (this.mlas || [this.mla]).forEach(a => this.poseArm(a, connected && a.target ? a.target : null, a.role === 'live' && on)); }

  // Apron: three stands served by the hydrant, an aircraft on each, a hydrant dispenser on the fuelling stands
  buildHydrant() {
    const P = this.P, sc = this.scene, xs = [-46, 0, 46];
    this.standX = { A1: xs[0], A2: xs[1], A3: xs[2] }; this.stands = {};
    const paint = this.mat(P.light ? 0xc9a227 : 0xb8962a, { r: 0.8, m: 0 }), conc = this.mat(P.light ? 0xb9bcc1 : 0x24272b, { r: 0.92, m: 0 });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(170, 110), conc); apron.rotation.x = -Math.PI / 2; apron.position.set(0, 0.01, 4); apron.receiveShadow = true; sc.add(apron);
    // terminal building with its glazing band, and the service road behind the stands
    this.box(176, 9, 10, this.mat(P.light ? 0xdfe2e6 : 0x2b2f34, { r: 0.6, m: 0.2 }), 0, 4.5, -44); this.box(176, 2.2, 0.3, this.mat(0x9fc3e8, { e: 0x5f87f2, ei: P.light ? 0.15 : 0.35, r: 0.2, m: 0.6 }), 0, 6.2, -38.9, sc, false);
    xs.forEach((x, i) => { const lead = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 60), paint); lead.rotation.x = -Math.PI / 2; lead.position.set(x, 0.02, 0); sc.add(lead);
      this.paint(['A1', 'A2', 'A3'][i], 6, 3, x - 5, -30, 0, 0.7); });
    // hydrant main under the apron (dashed in the product colour) with a pit valve on every stand
    const hm = this.mat(this.prodColor, { e: this.prodColor, ei: 0.25, t: 0.55 }); for (let x = -84; x < 84; x += 4) this.box(2.2, 0.03, 0.4, hm, x, 0.03, 9, sc, false);
    xs.forEach(x => { this.box(1.4, 0.08, 1.4, this.mat(0x15171a, { m: 0.6, r: 0.4 }), x + 10, 0.05, 9, sc, false); });
    this.hydL = this.label('b3d-tag', 'Hydrant main'); this.hydL.pos.set(-70, 1.5, 9);
    this.home = { pos: new THREE.Vector3(0, 52, 96), look: new THREE.Vector3(0, 0, 0) };
  }
  makeAircraft(len, turbo) {
    const P = this.P, g = new THREE.Group(), r = turbo ? 1.35 : 1.9, body = this.mat(P.light ? 0xf6f7f8 : 0xe9ebee, { r: 0.35, m: 0.15 }), grey = this.mat(0x8c929a, { r: 0.4, m: 0.5 }), dark = this.mat(0x1a1c1f, { r: 0.3, m: 0.3 });
    const fl = len * 0.7, fus = new THREE.Mesh(new THREE.CylinderGeometry(r, r, fl, 28), body); fus.rotation.x = Math.PI / 2; fus.position.set(0, r + 1.6, 0); fus.castShadow = true; g.add(fus);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), body); nose.scale.set(1, 1, 1.9); nose.position.set(0, r + 1.6, -fl / 2); nose.castShadow = true; g.add(nose);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(r, len * 0.24, 24), body); tail.rotation.x = Math.PI / 2; tail.position.set(0, r + 1.9, fl / 2 + len * 0.12); tail.castShadow = true; g.add(tail);
    [-1, 1].forEach(sd => { const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, fl * 0.84), dark); win.position.set(sd * r * 0.905, r + 1.6 + r * 0.4, -0.6); win.rotation.z = -sd * 0.42; g.add(win); });
    const span = turbo ? len * 1.1 : len * 1.0, sweep = turbo ? 0 : 0.42, wy = turbo ? 2 * r + 1.5 : 1.9;
    const plan = (root, tip, half, back, th) => { const sh = new THREE.Shape(); sh.moveTo(0, -root / 2); sh.lineTo(half, -root / 2 + back); sh.lineTo(half, -root / 2 + back + tip); sh.lineTo(0, root / 2); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelSize: th * 0.35, bevelThickness: th * 0.35, bevelSegments: 2 }); geo.rotateX(Math.PI / 2); geo.translate(0, th / 2, 0); return geo; };
    [-1, 1].forEach(sd => { const half = span / 2 - r * 0.6, root = turbo ? 2.8 : 5.6, tip = turbo ? 1.6 : 1.5, back = turbo ? 0.2 : half * Math.tan(sweep) * 0.9;
      const w = new THREE.Mesh(plan(root, tip, half, back, 0.32), body); w.scale.x = sd; w.position.set(sd * r * 0.6, wy, turbo ? 0 : -0.6); w.castShadow = true; g.add(w);
      const wl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 0.9), body); wl.position.set(sd * (r * 0.6 + half), wy + 0.7, (turbo ? 0 : -0.6) - root / 2 + back + tip * 0.55); if (!turbo) g.add(wl);
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(turbo ? 0.6 : 1.0, turbo ? 0.5 : 0.85, turbo ? 3.2 : 3.6, 20), grey); eng.rotation.x = Math.PI / 2; eng.position.set(sd * span * 0.19, turbo ? wy : wy - 1.1, turbo ? -1.4 : -1.6); eng.castShadow = true; g.add(eng);
      const hs = new THREE.Mesh(plan(3.0, 1.1, span * 0.17, turbo ? 0.3 : 1.6, 0.2), body); hs.scale.x = sd; hs.position.set(sd * r * 0.3, r * 1.55 + 1.6, fl / 2 + len * 0.15); hs.castShadow = true; g.add(hs);
      const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 14), dark); gear.rotation.z = Math.PI / 2; gear.position.set(sd * 2.6, 0.5, 1.5); g.add(gear); });
    { const fs = new THREE.Shape(), hgt = len * 0.2, rc = len * 0.16; fs.moveTo(0, 0); fs.lineTo(rc, 0); fs.lineTo(rc * 1.05, hgt); fs.lineTo(rc * 0.62, hgt); fs.closePath();
      const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.26, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); fg.rotateY(-Math.PI / 2); fg.translate(0.13, 0, 0);
      const fin = new THREE.Mesh(fg, body); fin.position.set(0, r * 1.75 + 1.6, fl / 2 - rc * 0.15); fin.castShadow = true; g.add(fin); }
    const ng = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 12), dark); ng.rotation.z = Math.PI / 2; ng.position.set(0, 0.4, -fl / 2 + 2); g.add(ng);
    return { group: g, wingY: wy, span };
  }
  makeDispenser() {
    const P = this.P, g = new THREE.Group(), cab = this.mat(P.light ? 0xf2f3f4 : 0xdfe2e6, { r: 0.35, m: 0.2 }), steel = this.mat(P.steel, { m: 0.7, r: 0.35 }), dark = this.mat(0x1a1c1f, { r: 0.5, m: 0.3 });
    this.box(2.3, 1.1, 7.2, steel, 0, 0.95, 0, g); this.box(2.3, 1.9, 1.9, cab, 0, 2.0, -2.9, g); this.box(2.1, 0.08, 1.6, this.mat(0x9fc3e8, { r: 0.1, m: 0.6 }), 0, 2.7, -3.85, g, false);
    this.box(1.8, 1.3, 2.8, cab, 0, 2.15, 1.3, g); [-1.2, 2.4].forEach(z => [-1, 1].forEach(sd => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.4, 14), dark); w.rotation.z = Math.PI / 2; w.position.set(sd * 1.15, 0.48, z); g.add(w); }));
    const plat = new THREE.Group(); this.box(2.2, 0.12, 2.4, steel, 0, 0, 0, plat); [-1, 1].forEach(sd => this.box(0.05, 0.9, 2.4, steel, sd * 1.05, 0.45, 0, plat, false)); plat.position.set(0, 2.2, 2.4); g.add(plat);
    return { group: g, plat };
  }
  hose(points, radius, mat) { const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 40, radius, 10, false), mat); m.castShadow = true; this.scene.add(m); return m; }
  syncHydrant(first) {
    const d = this.detail, sc = this.scene, fm = () => new THREE.MeshStandardMaterial({ color: this.prodColor, emissive: this.prodColor, emissiveIntensity: 0.6, map: this.flowTex, transparent: true, opacity: 0.9 });
    d.stands.forEach(st => { const x = this.standX[st.id]; let S = this.stands[st.id];
      if (!S || S.reg !== st.reg) { if (S) { sc.remove(S.ac.group); if (S.disp) sc.remove(S.disp.group); [S.h1, S.h2, S.f1, S.f2].forEach(m => m && sc.remove(m)); }
        const ac = this.makeAircraft(st.len, st.cat !== 'Narrow-body'); ac.group.position.set(x, 0, 0); sc.add(ac.group);
        const disp = this.makeDispenser(); disp.group.position.set(x + 9.5, 0, 6.5); sc.add(disp.group);
        const rub = this.mat(0x15171a, { r: 0.7, m: 0.1 }), wx = x + Math.min(ac.span * 0.22, 8.5), wy = ac.wingY - 0.25;
        const h1 = this.hose([[x + 10, 0.1, 9], [x + 10.4, 0.25, 8.4], [x + 9.8, 0.9, 7.6]], 0.13, rub), h2 = this.hose([[x + 9.5, 2.5, 8.6], [x + 9.2, 3.2, 6.4], [wx, wy, 2.2]], 0.11, rub);
        const f1 = this.hose([[x + 10, 0.1, 9], [x + 10.4, 0.25, 8.4], [x + 9.8, 0.9, 7.6]], 0.16, fm()), f2 = this.hose([[x + 9.5, 2.5, 8.6], [x + 9.2, 3.2, 6.4], [wx, wy, 2.2]], 0.14, fm());
        const L = S && S.L ? S.L : this.label('b3d-tank', ''); L.pos.set(x, 12, 0);
        S = this.stands[st.id] = { reg: st.reg, ac, disp, h1, h2, f1, f2, L }; if (!first) this.rend.shadowMap.needsUpdate = true; }
      const on = st.fuel; S.f1.material.opacity = on ? 0.9 : 0; S.f2.material.opacity = on ? 0.9 : 0; S.disp.plat.position.y = on || /connecting/.test(st.state) ? 2.2 : 1.6;
      S.L.el.dataset.mine = String(st.id === this.sel); S.L.el.dataset.st = on ? 'run' : 'idle';
      S.L.el.innerHTML = `<b>${esc(st.id)} · ${esc(st.reg)}</b><span>${on ? `Fuelling · ${nf(st.rate)} L/min` : esc(st.state)}</span>`; });
    if (first) this.introTo = this.sel ? this.bayView(this.sel) : this.home;
  }
  renderHydrantHud(tr) {
    const d = this.detail, t = this.t, D = this.D, tz = t.tz, big = (v, u, l, sub) => `<div class="b3d-big"><span class="b3d-l">${l}</span><b>${v}<small>${u}</small></b>${sub ? `<span class="b3d-s">${sub}</span>` : ''}</div>`;
    const nOn = d.stands.filter(s => s.fuel).length;
    this.q('.b3d-title h2').textContent = `${d.prod.label} · hydrant`; this.q('.b3d-k').textContent = `Apron stands A1–A3 · ${t.name}`;
    this.q('.b3d-live span').textContent = `${tr.state} · ${D.tm(D.NOW, tz)}`; this.q('.b3d-live').dataset.state = tr.state === 'In progress' ? 'on' : 'off';
    this.q('.b3d-left').innerHTML = big(nf(d.flow), 'kL/h', 'Hydrant flow', `${nOn} of 3 stands fuelling`) + big(d.press != null ? nf(d.press, 1) : '—', 'bar', 'Hydrant loop pressure') +
      `<dl class="b3d-dl"><dt>Filter water separator 1</dt><dd>ΔP ${d.fws1 != null ? nf(d.fws1, 2) : '—'} bar</dd><dt>Filter water separator 2</dt><dd>ΔP ${d.fws2 != null ? nf(d.fws2, 2) : '—'} bar</dd><dt>Microfilter</dt><dd>ΔP ${d.mf != null ? nf(d.mf, 2) : '—'} bar</dd><dt>Change limit</dt><dd>1.0 bar</dd><dt>Runs</dt><dd>${d.trs.map(x => esc(x.id.replace(/^TRF-[A-Z]+-/, ''))).join(', ') || '—'}</dd></dl>`;
    const st = d.stands.find(s => s.id === this.sel) || d.stands[0], pct = st.uplift ? st.delivered / st.uplift : 0;
    this.q('.b3d-right').innerHTML = `<div class="b3d-card"><div class="b3d-ch"><h3>${esc(st.reg)}</h3><span class="b3d-ph" data-st="${st.fuel ? 'run' : 'busy'}">${st.fuel ? 'Fuelling' : esc(st.state.split(',')[0])}</span></div><span class="b3d-s">Stand ${esc(st.id)} · ${esc(st.cat)} · dispenser ${esc(st.dispenser)} · pit ${esc(st.pit)}</span>
      <div class="b3d-pct"><b>${Math.round(pct * 100)}<small>%</small></b><span>of the requested uplift</span><span>${nf(st.delivered)} of ${nf(st.uplift)} L</span></div><div class="b3d-prog"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
      <dl class="b3d-dl"><dt>Flow</dt><dd>${st.fuel ? nf(st.rate) + ' L/min' : '—'}</dd><dt>Density @ 15 °C</dt><dd>${nf(st.dens, 1)} kg/m³</dd><dt>Temperature</dt><dd>${nf(st.temp, 1)} °C</dd><dt>Sump check</dt><dd>Clear and bright, no free water</dd><dt>Deadman</dt><dd>${st.fuel ? 'Held' : 'Released'}</dd><dt>Status</dt><dd>${esc(st.state)}</dd></dl></div>`;
    this.q('.b3d-bays').innerHTML = `<button data-bay="all" aria-pressed="${this.sel == null}">Overview</button>` + d.stands.map(s => `<button data-bay="${s.id}" data-st="${s.fuel ? 'run' : 'idle'}" aria-pressed="${this.sel === s.id}"><i></i>${s.id}</button>`).join('');
  }

  // ── data → HUD + scene ──
  refresh(first) {
    const D = this.D, tr = D.TRANSFERS.find(x => x.id === this.trId);
    if (!tr) { this.q('.b3d-left').innerHTML = '<p class="b3d-empty">This transfer is no longer active.</p>'; return; }
    if (this.kind === 'jetty') this.detail = D.berthDetail(tr); else if (this.kind === 'hydrant') this.detail = D.hydrantDetail(this.t); else this.detail = D.bayDetail(tr);
    if (this.kind === 'hydrant') { if (first && this.sel == null) { const f = this.detail.stands.find(x => x.fuel) || this.detail.stands[0]; this.sel = f.id; } this.renderHydrantHud(tr); if (this.scene) this.syncHydrant(first); return; }
    this.board = this.kind === 'gantry' ? D.gantryBoard(this.t) : null;
    if (first && this.sel == null && this.kind === 'jetty') this.sel = 'arm';
    if (first && this.sel == null && this.kind !== 'jetty') this.sel = this.detail.slots[0] ? this.detail.slots[0].bay : null;
    this.renderHud(tr); if (this.scene) this.syncScene(first);
  }
  renderHud(tr) {
    const d = this.detail, t = this.t, D = this.D, tz = t.tz, kindName = { gantry: 'Truck loading gantry', unload: 'Road tanker unloading', jetty: 'Ship-to-shore' }[this.kind];
    this.q('.b3d-title h2').textContent = this.kind === 'jetty' ? d.vessel : `${d.prod.label} · ${tr.dst}`;
    this.q('.b3d-k').textContent = this.kind === 'jetty' ? `${d.berth} · ${d.prod.label} · ${t.name}` : `${kindName}${d.kind === 'gantry' ? ' · from ' + tr.src : ' · into ' + tr.dst} · ${t.name}`;
    this.q('.b3d-live span').textContent = `${tr.state} · ${D.tm(D.NOW, tz)}`; this.q('.b3d-live').dataset.state = tr.state === 'In progress' ? 'on' : 'off';
    const eta = d.eta ? D.tm(d.eta, tz) : '—', big = (v, u, l, sub) => `<div class="b3d-big"><span class="b3d-l">${l}</span><b>${v}<small>${u}</small></b>${sub ? `<span class="b3d-s">${sub}</span>` : ''}</div>`;
    let left = '';
    if (this.kind === 'jetty') {
      left = big(nf(d.flow), 'kL/h', 'Discharge rate', `${esc(d.arm || '—')} · meter ${esc(d.meter || '—')}`) + big(nf(d.done), 'kL', 'Received', `of ${nf(d.planned)} kL · ${Math.round(d.pct * 100)}%`) +
        `<div class="b3d-prog"><i style="width:${(d.pct * 100).toFixed(1)}%"></i></div>` + big(eta, '', 'Estimated completion') +
        `<dl class="b3d-dl"><dt>Line pressure</dt><dd>${d.press != null ? nf(d.press, 1) + ' bar' : '—'}</dd><dt>Ship manifold</dt><dd>${d.vesselPress != null ? nf(d.vesselPress, 1) + ' bar' : '—'}</dd><dt>Temperature</dt><dd>${d.temp != null ? nf(d.temp, 1) + ' °C' : '—'}</dd><dt>Density @ 15 °C</dt><dd>${d.dens != null ? nf(d.dens, 1) + ' kg/m³' : '—'}</dd><dt>Cargo tanks</dt><dd>${esc(d.comp || '—')}</dd><dt>Shore tank</dt><dd>${esc(d.dst)}</dd></dl>`;
    } else {
      const pct = d.planned ? d.done / d.planned : 0;
      left = big(nf(d.flow), 'kL/h', this.kind === 'gantry' ? `Loading rate · ${d.slots.length} bay${d.slots.length > 1 ? 's' : ''}` : `Unloading rate · ${d.slots.length} bays`, `≈ ${nf(d.trucksH, 1)} trucks per hour`) +
        big(`${nf(d.trucksDone)}<i>/</i>${nf(d.trucksTotal)}`, '', 'Trucks this run', `${nf(d.done)} of ${nf(d.planned)} kL · ${d.size} kL per truck`) + `<div class="b3d-prog"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>` +
        big(nf(d.queue.length), d.queue.length === 1 ? 'truck' : 'trucks', `Waiting for ${d.slots.length > 1 ? (this.kind === 'unload' ? 'these bays' : 'bays ' + d.slots[0].bay + '–' + d.slots[d.slots.length - 1].bay) : (this.kind === 'unload' ? 'U' : 'bay ') + d.slots[0].bay}`, d.queue.length ? `≈ ${d.avgWait} min average wait` : 'no one waiting') + big(eta, '', 'Run completes');
      if (this.board) left += `<div class="b3d-sum"><span><b>${this.board.loading}</b> of ${t.truck} bays loading</span><span><b>${nf(this.board.trucksH, 1)}</b> trucks/h gantry</span><span><b>${nf(this.board.today)}</b> trucks today</span><span><b>${nf(this.board.queue)}</b> waiting at the gantry</span></div>`;
      if (d.queue.length) left += `<div class="b3d-q"><span class="b3d-l">Next in line</span>${d.queue.slice(0, 5).map((q, i) => `<div><em>${i + 1}</em><span>${esc(q.plate)}</span><span>${q.size} kL</span><span>${q.wait} min</span></div>`).join('')}${d.queue.length > 5 ? `<p class="b3d-more">+${d.queue.length - 5} more</p>` : ''}</div>`;
    }
    this.q('.b3d-left').innerHTML = left;
    // right: the selected bay's truck (or ship particulars)
    let right = '';
    if (this.kind === 'jetty') { const s = d.ship; right = `<div class="b3d-card"><h3>${esc(d.vessel)}</h3><span class="b3d-s">${esc(d.voyage || '')} · ${esc(s.flag)} flag · built ${s.built}</span>
      <dl class="b3d-dl"><dt>Deadweight</dt><dd>${nf(s.dwt)} t</dd><dt>Length overall</dt><dd>${nf(s.loa)} m</dd><dt>Beam</dt><dd>${nf(s.beam, 1)} m</dd><dt>Draft</dt><dd>${nf(s.draft, 1)} m</dd><dt>Loading arm</dt><dd>${s.armConnected ? 'Connected' : 'Parked'}</dd><dt>Berth</dt><dd>${esc(d.berth)}</dd></dl></div>`; }
    else { const b = this.slotFor(this.sel) || d.slots[0]; if (b) right = this.truckCard(b, d); }
    this.q('.b3d-right').innerHTML = right;
    // bay pills
    if (this.kind === 'jetty') this.q('.b3d-bays').innerHTML = [['all', 'Overview'], ['arm', 'Loading arms']].map(([k, l]) => `<button data-bay="${k}" aria-pressed="${k === 'all' ? this.sel == null : this.sel === k}">${l}</button>`).join('');
    if (this.kind !== 'jetty') {
      const bays = this.kind === 'gantry' && this.board ? this.board.bays : d.slots.map(s => ({ ...s, idle: false, tr: tr.id }));
      this.q('.b3d-bays').innerHTML = `<button data-bay="all" aria-pressed="${this.sel == null}">Overview</button>` + bays.map(b => { const mine = b.tr === tr.id, st = b.idle ? 'idle' : b.phase === 'Isolated' ? 'fault' : /Loading|Unloading/.test(b.phase) ? 'run' : /Stopped/.test(b.phase || '') ? 'warn' : 'busy';
        return `<button data-bay="${b.bay}" data-st="${st}" data-mine="${mine}" aria-pressed="${this.sel === b.bay}" title="${esc(b.label)} · ${esc(b.idle ? 'Idle' : b.phase)}"><i></i>${esc(this.kind === 'unload' ? 'U' + b.bay : b.bay)}</button>`; }).join('');
    }
  }
  slotFor(bay) { if (bay == null) return null; const d = this.detail; return d.slots.find(s => s.bay === bay) || (this.board && this.board.bays.find(b => b.bay === bay && !b.idle && b.truck)) || null; }
  truckCard(b, d) {
    const k = b.truck, unload = this.kind === 'unload', pct = Math.round(b.frac * 100), prodL = (b.prod || d.prod).label, prodC = (b.prod || d.prod).color;
    const cells = k.comps.map((c, i) => `<div class="b3d-cell${i === k.active && /Loading|Unloading/.test(b.phase) ? ' on' : ''}"><i style="height:${(c.v / c.cap * 100).toFixed(1)}%;background:${esc(prodC)}"></i><span>${nf(c.v, 1)}</span><em>C${i + 1}</em></div>`).join('');
    const ph = `<span class="b3d-ph" data-st="${b.phase === 'Isolated' ? 'fault' : /Stopped/.test(b.phase) ? 'warn' : /Loading|Unloading/.test(b.phase) ? 'run' : 'busy'}">${esc(b.phase)}</span>`;
    return `<div class="b3d-card">${b.phase === 'Isolated' ? `<div class="b3d-ch"><h3>${esc(b.label)}</h3>${ph}</div><p class="b3d-fault">${esc(b.fault || 'Bay isolated')}</p>` : `<div class="b3d-ch"><h3>${esc(k.plate)}</h3>${ph}</div><span class="b3d-s">${esc(b.label)} · arm ${esc(b.arm)} · ${esc(k.haulier)}${k.origin ? ' · from ' + esc(k.origin) : ''}</span>
      <div class="b3d-cells" aria-label="Compartments">${cells}</div>
      <div class="b3d-pct"><b>${pct}<small>%</small></b><span>${unload ? 'discharged' : 'loaded'} · ${esc(prodL)}</span><span>${b.minsLeft != null ? `${b.minsLeft} min to ${unload ? 'empty' : 'depart'}` : ''}</span></div>
      <dl class="b3d-dl"><dt>${unload ? 'Purchase order' : 'Loading order'}</dt><dd>${esc(k.order)}</dd><dt>${unload ? 'Into' : 'Deliver to'}</dt><dd>${esc(k.dest)}</dd>${k.coa ? `<dt>Certificate</dt><dd>${esc(k.coa)}</dd>` : ''}
        <dt>Preset</dt><dd>${nf(b.preset, 2)} kL</dd><dt>Metered (GOV)</dt><dd>${nf(unload ? b.preset - b.gov : b.gov, 2)} kL</dd><dt>At 15 °C (GSV)</dt><dd>${nf(unload ? (b.preset - b.gov) * b.vcf : b.gsv, 2)} kL</dd>
        <dt>Temperature</dt><dd>${nf(b.temp, 1)} °C</dd><dt>Density @ 15 °C</dt><dd>${nf(b.dens, 1)} kg/m³</dd><dt>VCF</dt><dd>${nf(b.vcf, 4)}</dd><dt>Flow</dt><dd>${/Loading|Unloading/.test(b.phase) ? nf(b.rateLmin) + ' L/min' : '—'}</dd>
        <dt>Meter</dt><dd>${esc(b.meter)}${b.bcu ? ' · ' + esc(b.bcu) : ''}</dd><dt>ADR plate</dt><dd>${(() => { const z = HAZ((b.prod || d.prod).fam); return z ? `${z[0]} / UN ${z[1]}` : 'Not dangerous goods'; })()}</dd>${k.sample ? `<dt>Receipt sample</dt><dd>${nf(k.sample.dens, 1)} kg/m³ · ${esc(k.sample.visual)}</dd>` : ''}</dl>
      <div class="b3d-seals"><span class="b3d-l">Seals</span>${k.seals.map(s => `<code>${esc(s)}</code>`).join('')}</div>`}</div>`;
  }
  // scene state for the current data
  syncScene(first) {
    const d = this.detail;
    if (this.kind === 'jetty') { const live = d.state === 'In progress'; if (first) this.poseMLA(d.ship.armConnected, live); this.mlaTarget = { conn: d.ship.armConnected, on: live };
      this.shipL.el.innerHTML = `<b>${esc(d.vessel)}</b><span>${nf(d.done)} / ${nf(d.planned)} kL · ${nf(d.flow)} kL/h</span>`; if (first) this.introTo = this.selectView; return; }
    if (this.kind === 'gantry') this.syncGantry(first); else this.syncUnload(first);
    this.syncQueue();
    if (first) this.introTo = this.sel != null ? this.bayView(this.sel) : this.home;
  }
  ensureTruck(key, size, nComp, color, code) {
    let T = this.trucks.get(key);
    if (T && (T.size !== size || T.nComp !== nComp)) { this.scene.remove(T.api.group); this.trucks.delete(key); T = null; }
    if (!T) { const api = makeTruck(this.P, size, nComp, color, HAZ(this.D.prod(code || this.detail.code).fam)); this.scene.add(api.group); T = { api, size, nComp, seq: null }; this.trucks.set(key, T); api.group.userData.pick = key; }
    T.api.setColor(color); return T;
  }
  syncGantry(first) {
    const n = this.layout.n, b = this.board, W = this.layout.W;
    for (let i = 1; i <= n; i++) {
      const s = b.bays[i - 1], arm = this.arms[i], key = 'bay' + i, mine = s.tr === this.trId;
      const lampC = s.idle ? 0x222428 : s.phase === 'Isolated' ? 0xff3b30 : /Loading/.test(s.phase) ? 0x34c274 : /Stopped/.test(s.phase) ? 0xf2a43a : 0x6f9cff;
      arm.lamp.material.color.setHex(lampC); arm.lamp.material.emissive.setHex(lampC); arm.lamp.material.emissiveIntensity = s.idle ? 0 : 2.4;
      arm.L.el.innerHTML = s.idle ? `<b>Bay ${i}</b><span>Idle</span>` : `<b>Bay ${i}${s.code ? ' · ' + esc(s.code) : ''}</b><span>${esc(s.phase === 'Loading' ? Math.round(s.frac * 100) + '% · ' + s.minsLeft + ' min' : s.phase)}</span>`;
      arm.L.el.dataset.mine = mine; arm.L.el.dataset.st = s.idle ? 'idle' : s.phase === 'Isolated' ? 'fault' : /Loading/.test(s.phase) ? 'run' : 'busy';
      if (s.idle || s.phase === 'Isolated' || !s.truck) { const T = this.trucks.get(key); if (T) { this.driveOut(T, key); } arm.target = { dx: 1.6, dz: 0, drop: 0.6, on: false }; continue; }
      const color = cssColor(s.prod ? s.prod.color : '#888'), old = this.trucks.get(key); if (old && old.seq != null && old.seq !== s.seq) this.driveOut(old, key);
      const T = this.ensureTruck(key, s.truck.size, s.truck.comps.length, color, s.code);
      if (T.seq !== s.seq) { T.seq = s.seq; T.api.group.position.set(this.bayX(i), 0, 0); T.api.segs.forEach((sg, j) => { sg.v = s.truck.comps[j].v / s.truck.comps[j].cap; }); if (!first || s.phase === 'Pulling in') this.driveIn(T, this.bayX(i)); }
      T.api.segs.forEach((sg, j) => { sg.target = s.truck.comps[j].v / s.truck.comps[j].cap; });
      // arm over the active compartment while connected; parked otherwise
      const loading = /Loading/.test(s.phase), connected = loading || /Earthing/.test(s.phase), act = clamp(s.truck.active < 0 ? s.truck.comps.length - 1 : s.truck.active, 0, s.truck.comps.length - 1);
      T.api.group.updateWorldMatrix(true, true); const mh = T.api.manholeWorld(act); const base = arm.group.position;
      arm.target = connected ? { dx: mh.x - base.x, dz: mh.z - base.z, drop: Math.max(0.4, base.y + 1.4 - mh.y + (loading ? 0.3 : -0.55)), on: loading && s.stopped !== true } : { dx: 1.6, dz: 0, drop: 0.6, on: false };
      if (first) arm.pose(arm.target.dx, arm.target.dz, arm.target.drop, arm.target.on);
      T.mine = mine;
    }
  }
  syncUnload(first) {
    const d = this.detail;
    d.slots.forEach((s, i) => {
      const key = 'u' + s.bay, color = this.prodColor, x = this.bayX(i), old = this.trucks.get(key); if (old && old.seq != null && old.seq !== s.seq) this.driveOut(old, key);
      const T = this.ensureTruck(key, s.truck.size, s.truck.comps.length, color);
      if (T.seq !== s.seq) { T.seq = s.seq; T.api.group.position.set(x, 0, 0); T.api.segs.forEach((sg, j) => { sg.v = s.truck.comps[j].v / s.truck.comps[j].cap; }); this.makeHose(i, T); if (!first || s.phase === 'Pulling in') this.driveIn(T, x); }
      T.api.segs.forEach((sg, j) => { sg.target = s.truck.comps[j].v / s.truck.comps[j].cap; });
      const h = this.hoses[i]; if (!h.mesh) this.makeHose(i, T);
      const on = /Unloading/.test(s.phase) && !s.stopped; h.flow.material.opacity = on ? 0.9 : 0; h.mesh.visible = h.flow.visible = !/Pulling/.test(s.phase);
      h.L.el.innerHTML = `<b>U${s.bay} · ${esc(s.truck.plate)}</b><span>${esc(on ? Math.round(s.frac * 100) + '% discharged · ' + s.minsLeft + ' min' : s.phase)}</span>`; h.L.el.dataset.st = on ? 'run' : 'busy'; h.L.el.dataset.mine = 'true';
    });
    this.pipeFlow.opacity = d.flow > 0 ? 0.85 : 0;
    const k = this.t.tanks.find(x => x.id === d.dst) || this.tankRec, fill = k && k.nominal ? clamp(k.vol / k.nominal, 0, 1) : 0.4;
    this.tankFill = fill; if (first) this.applyTank(fill);
    this.tankL.el.innerHTML = `<b>${esc(d.dst)} · ${esc(d.prod.short || d.code)}</b><span>${nf(k.vol)} kL · ${Math.round(fill * 100)}% · +${nf(d.flow)} kL/h</span>`;
  }
  applyTank(f) { const h = Math.max(0.05, f * this.tankH * 0.96); this.tankLiq.scale.y = h; this.tankLiq.position.y = h / 2; }
  makeHose(i, T) {
    const h = this.hoses[i]; if (h.mesh) { this.scene.remove(h.mesh); this.scene.remove(h.flow); }
    T.api.group.updateWorldMatrix(true, true); const v = T.api.group.localToWorld(T.api.valveLocal.clone()); const x = this.bayX(i), end = new THREE.Vector3(x + this.layout.W / 2 - 0.4, 1.0, -0.6);
    const c = new THREE.CatmullRomCurve3([v.clone().add(new THREE.Vector3(0.3, 0, 0)), v.clone().add(new THREE.Vector3(0.9, -0.85, 0.3)), end.clone().add(new THREE.Vector3(-0.6, -0.6, 0.2)), end]);
    h.mesh = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.11, 10), this.mat(0x111214, { r: 0.8 })); h.mesh.castShadow = true; this.scene.add(h.mesh);
    h.flow = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.13, 10), new THREE.MeshBasicMaterial({ color: this.prodColor, map: this.flowTex, transparent: true, opacity: 0, depthWrite: false })); this.scene.add(h.flow);
  }
  syncQueue() { // trucks waiting in the approach lane, nose to tail
    const d = this.detail, n = Math.min(7, d.queue.length), P = this.P, x = (this.kind === 'gantry' ? this.bayX(1) - this.layout.W / 2 - 3.6 : this.bayX(0) - this.layout.W / 2 - 3.2);
    while (this.queueTrucks.length > n) { const q = this.queueTrucks.pop(); this.scene.remove(q.api.group); q.L.el.remove(); this.labels = this.labels.filter(l => l !== q.L); }
    for (let i = 0; i < n; i++) {
      let q = this.queueTrucks[i]; const qt = d.queue[i];
      if (!q) { const api = makeTruck(P, qt.size, qt.size >= 32 ? 4 : qt.size >= 24 ? 3 : 2, this.kind === 'unload' ? this.prodColor : cssColor('#8c929a'), HAZ(this.D.prod(d.code).fam)); api.segs.forEach(s => { s.v = this.kind === 'unload' ? 1 : 0; }); api.group.position.set(x, 0, -this.layout.depth / 2 - 14 - i * 15.5); this.scene.add(api.group); q = { api, L: this.label('b3d-qt', '') }; this.queueTrucks[i] = q; api.apply(); }
      q.L.pos.set(x, 5.6, -this.layout.depth / 2 - 14 - i * 15.5); q.L.el.innerHTML = `<b>${esc(qt.plate)}</b><span>${qt.wait} min</span>`;
    }
  }
  driveIn(T, x) { const g = T.api.group, from = -this.layout.depth / 2 - 22, t0 = performance.now(), dur = this.reduced ? 0 : 3200; g.position.set(x, 0, from); this.anims.push(now => { const k = dur ? clamp((now - t0) / dur, 0, 1) : 1; g.position.z = from + (0 - from) * ease(k); return k < 1; }); }
  driveOut(T, key) { if (T.leaving) return; T.leaving = true; this.trucks.delete(key); const g = T.api.group, z0 = g.position.z, t0 = performance.now(), dur = this.reduced ? 0 : 3000; this.anims.push(now => { const k = dur ? clamp((now - t0) / dur, 0, 1) : 1; g.position.z = z0 + 45 * ease(k); if (k >= 1) { this.scene.remove(g); return false; } return true; }); }
  bayView(bay) { if (this.kind === 'hydrant') { const st = this.standX ? this.standX[bay] : null; return st == null ? this.home : { pos: new THREE.Vector3(st + 36, 17, 40), look: new THREE.Vector3(st + 4, 2.4, 1) }; }
    if (this.kind === 'jetty') return (this.jettyViews && this.jettyViews[bay]) || this.selectView; const i = this.kind === 'gantry' ? bay : Math.max(0, this.detail.slots.findIndex(s => s.bay === bay)); const x = this.bayX(i); return this.kind === 'gantry' ? { pos: new THREE.Vector3(x + 17, 15.5, 21), look: new THREE.Vector3(x - 0.8, 2.0, -2.2) } : { pos: new THREE.Vector3(x + 15, 13, 20), look: new THREE.Vector3(x + 1, 1.6, -2) }; }
  fly(to, dur = 1500, from) {
    if (!this.cam) return; if (this.reduced) dur = 0;
    if (!dur) { this.cam.position.copy(to.pos); this.ctl.target.copy(to.look); this.ctl.update(); return; }
    const sp = from ? from.pos.clone() : this.cam.position.clone(), sl = from ? from.look.clone() : this.ctl.target.clone(), t0 = performance.now();
    if (this.flyAnim) this.anims = this.anims.filter(a => a !== this.flyAnim);
    this.flyAnim = now => { const k = clamp((now - t0) / dur, 0, 1), e = ease(k); this.cam.position.lerpVectors(sp, to.pos, e); this.ctl.target.lerpVectors(sl, to.look, e); return k < 1; }; this.anims.push(this.flyAnim);
  }
  intro(to) { const from = { pos: this.home.pos.clone().multiplyScalar(1.7).add(new THREE.Vector3(0, 30, 0)), look: this.home.look.clone() }; this.cam.position.copy(from.pos); this.ctl.target.copy(from.look); this.ctl.update(); this.fly(to, 2600, from); }
  select(bay, flyTo) { this.sel = bay; const tr0 = this.D.TRANSFERS.find(x => x.id === this.trId); if (this.kind === 'hydrant') { this.renderHydrantHud(tr0); if (this.scene) this.syncHydrant(false); } else this.renderHud(tr0); if (flyTo && this.cam) this.fly(bay == null ? this.home : this.bayView(bay), 1300); }
  pick(e) { if (!this.cam) return; const r = this.rend.domElement.getBoundingClientRect(); this.ptr.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.ray.setFromCamera(this.ptr, this.cam);
    const hits = this.ray.intersectObjects([...this.trucks.values()].map(T => T.api.group), true); if (!hits.length) return; let o = hits[0].object; while (o && !o.userData.pick) o = o.parent; if (!o) return; const key = o.userData.pick; const bay = +key.replace(/\D/g, ''); if (bay) this.select(bay, true); }
  // ── frame ──
  loop() {
    if (this.closed) return; this.raf = requestAnimationFrame(this.loop);
    const dt0 = this.clock.getDelta(), dt = Math.min(0.05, dt0), now = performance.now();
    // adaptive quality: sustained slow frames drop the resolution, then the shadows
    this.ft = (this.ft || 16) * 0.95 + dt0 * 1000 * 0.05; this.frame = (this.frame || 0) + 1;
    if (this.frame > 90 && this.frame % 60 === 0 && this.ft > 30 && this.dpr > 0.6) { this.dpr = this.dpr > 1 ? 1 : this.dpr > 0.8 ? 0.75 : 0.6; this.rend.setPixelRatio(this.dpr); this.onResize(); }
    if (this.frame % 12 === 1) this.rend.shadowMap.needsUpdate = true; // shadows refresh a few times a second, not every frame
    this.anims = this.anims.filter(a => a(now));
    if (!this.reduced) this.flowTex.offset.y -= dt * 1.6;
    if (this.waterTick && !this.reduced) this.waterTick(dt); if (this.radars && !this.reduced) { this.radars[0].rotation.y += dt * 2.1; this.radars[1].rotation.y -= dt * 1.4; }
    // compartments ease toward live values
    this.trucks.forEach(T => { T.api.segs.forEach(s => { s.v += (s.target - s.v) * Math.min(1, dt * 1.8); }); T.api.apply(); });
    if (this.arms) Object.values(this.arms).forEach(a => { const t = a.target; if (!t) return; a.cur = a.cur || { ...t }; ['dx', 'dz', 'drop'].forEach(k => { a.cur[k] += (t[k] - a.cur[k]) * Math.min(1, dt * 2.2); }); a.pose(a.cur.dx, a.cur.dz, a.cur.drop, t.on); });
    if (this.mlaTarget) this.poseMLA(this.mlaTarget.conn, this.mlaTarget.on);
    if (this.roofMats) { const want = this.cam.position.y > 7.2 ? 0.06 : 1; this.roofMats.forEach(m => { m.opacity += (want - m.opacity) * Math.min(1, dt * 4); m.depthWrite = m.opacity > 0.95; }); }
    if (this.tankLiq && this.tankFill != null) { this.tankCur = this.tankCur == null ? this.tankFill : this.tankCur + (this.tankFill - this.tankCur) * Math.min(1, dt * 1.5); this.applyTank(this.tankCur); }
    this.ctl.update(); this.rend.render(this.scene, this.cam); this.placeLabels();
  }
  placeLabels() {
    // project every label, then keep the important ones (this transfer's bays first, then nearest) and fade any label that would overlap one already placed
    const r = this.rend.domElement.getBoundingClientRect(), v = new THREE.Vector3(), items = [];
    this.labels.forEach(L => { v.copy(L.pos).project(this.cam); const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      if (!vis) { L.el.style.display = 'none'; return; } L.el.style.display = ''; const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height;
      L.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; if (L.w == null || (this.frame || 0) % 20 === 0) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; } const w = L.w, hgt = L.h;
      items.push({ L, z: v.z, pri: L.el.dataset.mine === 'true' ? 0 : L.el.classList.contains('b3d-tag') ? 2 : 1, box: [x - w / 2 - 3, y - hgt - 3, x + w / 2 + 3, y + 3] }); });
    items.sort((a, b) => a.pri - b.pri || a.z - b.z);
    const now = performance.now(); if (!this.hudBoxes || now - this.hudAt > 400) { this.hudAt = now; this.hudBoxes = [...this.root.querySelectorAll('.b3d-title, .b3d-live, .b3d-x, .b3d-left > *, .b3d-card, .b3d-bays')].map(el => { const q = el.getBoundingClientRect(); return [q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]; }).filter(b => b[2] > b[0] && b[3] > b[1]); }
    const placed = [...this.hudBoxes]; items.forEach(it => { const b = it.box, hit = placed.some(p => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]); it.L.el.style.opacity = hit ? '0' : '1'; if (!hit) placed.push(b); });
  }
  close(silent) {
    if (this.closed) return; this.closed = true; clearInterval(this.timer); cancelAnimationFrame(this.raf); window.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onResize);
    const done = () => { try { if (this.rend) { this.rend.domElement.removeEventListener('click', this.onClick); this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); this.rend.dispose(); } } catch (e) {} this.root.remove(); };
    if (silent || this.reduced) done(); else { this.root.classList.remove('on'); setTimeout(done, 260); }
    if (OPEN === this) OPEN = null; if (this.prevFocus && this.prevFocus.focus) try { this.prevFocus.focus({ preventScroll: true }); } catch (e) {}
    if (!silent && this.onClose) this.onClose();
  }
}

const CSS = `
.b3d{position:fixed;inset:0;z-index:300;background:#08090b;color:#f4f5f6;font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .26s cubic-bezier(.2,.7,.2,1);--panel:rgba(14,15,18,.78);--line:rgba(255,255,255,.09);--ink2:#c3c7cd;--ink3:#8c929a;--acc:#5f87f2;--run:#34c274;--warn:#f2a43a;--crit:#f0473d}
.b3d.on{opacity:1}
.b3d-light{background:#e9eaec;color:#171a20;--panel:rgba(255,255,255,.84);--line:rgba(23,26,32,.08);--ink2:#393c41;--ink3:#5c5e62;--acc:#3e6ae1;--run:#1f8f4e;--warn:#c27a00;--crit:#cf3b2e}
.b3d-stage{position:absolute;inset:0}.b3d-stage canvas{display:block;width:100%;height:100%;outline:none}
.b3d-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.b3d-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 45%,transparent 50%,rgba(0,0,0,.6) 100%)}.b3d-light .b3d-vig{background:radial-gradient(120% 90% at 50% 45%,transparent 55%,rgba(0,0,0,.07) 100%)}
.b3d-scrim{position:absolute;left:0;top:0;bottom:0;width:420px;pointer-events:none;background:linear-gradient(90deg,rgba(6,7,8,.88) 0,rgba(6,7,8,.6) 55%,rgba(6,7,8,0) 100%)}.b3d-light .b3d-scrim{background:linear-gradient(90deg,rgba(233,234,236,.92) 0,rgba(233,234,236,.6) 55%,rgba(233,234,236,0) 100%)}
.b3d-lab{position:absolute;left:0;top:0;white-space:nowrap;transition:opacity .25s;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 9px;border-radius:9px;background:var(--panel);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 0 0 1px var(--line);font-size:11.5px;line-height:1.2;will-change:transform}
.b3d-lab b{font-weight:500;font-size:12.5px}.b3d-lab span{color:var(--ink3)}
.b3d-lab[data-mine="true"]{box-shadow:0 0 0 1.5px var(--acc)}
.b3d-lab[data-st="run"] span{color:var(--run)}.b3d-lab[data-st="fault"] span{color:var(--crit)}.b3d-lab[data-st="idle"]{opacity:.6}
.b3d-tag{font-size:11px;color:var(--ink3);padding:3px 8px}
.b3d-tank b,.b3d-ship b{font-size:13.5px}
.b3d-qt{padding:3px 7px;font-size:11px}.b3d-qt b{font-size:11.5px}
.b3d-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:16px;padding:22px 26px;pointer-events:none}
.b3d-title{display:flex;flex-direction:column;gap:4px;min-width:0}
.b3d-k{font-size:13.5px;color:var(--ink3)}.b3d-more{margin:6px 0 0;color:var(--ink3);font-size:12px}
.b3d-title h2{margin:0;font-size:30px;font-weight:500;letter-spacing:-.025em;line-height:1.1}
.b3d-title h2 small{font-size:15px;font-weight:400;color:var(--ink3);letter-spacing:0;margin-left:10px}
.b3d-live{margin-left:auto;display:flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:13px;color:var(--ink2);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.b3d-live i{width:8px;height:8px;border-radius:50%;background:var(--ink3)}.b3d-live[data-state="on"] i{background:var(--run);box-shadow:0 0 0 4px color-mix(in srgb,var(--run) 25%,transparent);animation:b3dp 2s ease-in-out infinite}
@keyframes b3dp{50%{opacity:.45}}
.b3d-x{pointer-events:auto;width:38px;height:38px;border-radius:50%;border:0;background:var(--panel);box-shadow:0 0 0 1px var(--line);color:inherit;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:background-color .2s}
.b3d-x:hover{background:color-mix(in srgb,var(--panel) 60%,#888)}.b3d-x:focus-visible,.b3d-bays button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.b3d-left,.b3d-right{position:absolute;top:104px;bottom:96px;width:300px;display:flex;flex-direction:column;gap:14px;overflow:auto;scrollbar-width:none}
.b3d-left::-webkit-scrollbar,.b3d-right::-webkit-scrollbar{display:none}
.b3d-left{left:26px}.b3d-right{right:26px;width:340px}
.b3d-big{display:flex;flex-direction:column;gap:2px;padding:2px 0}
.b3d-l{font-size:12.5px;color:var(--ink3)}
.b3d-big b{font-size:40px;font-weight:300;letter-spacing:-.035em;line-height:1.02;text-shadow:0 2px 18px rgba(0,0,0,.35)}
.b3d-light .b3d-big b{text-shadow:none}
.b3d-big b small{font-size:15px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:6px}.b3d-big b i{font-style:normal;color:var(--ink3);margin:0 4px;font-weight:300}
.b3d-s{font-size:12.5px;color:var(--ink2)}
.b3d-prog{height:4px;border-radius:4px;background:var(--line);overflow:hidden;margin:-4px 0 4px}.b3d-prog i{display:block;height:100%;background:currentColor;border-radius:4px;transition:width .6s}
.b3d-sum{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:12.5px;color:var(--ink3);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.b3d-sum b{color:var(--ink2);font-weight:500;font-size:14px;margin-right:4px}
.b3d-q{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:12.5px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.b3d-q div{display:grid;grid-template-columns:18px 1fr auto auto;gap:10px;align-items:center;padding:4px 0;border-top:1px solid var(--line)}.b3d-q div:first-of-type{border-top:0;margin-top:4px}
.b3d-q em{font-style:normal;color:var(--ink3)}.b3d-q span:last-child{color:var(--ink3)}
.b3d-card{padding:18px;border-radius:18px;background:var(--panel);box-shadow:0 0 0 1px var(--line),0 20px 50px rgba(0,0,0,.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;flex-direction:column;gap:10px}
.b3d-light .b3d-card{box-shadow:0 0 0 1px var(--line),0 16px 40px rgba(0,0,0,.08)}
.b3d-ch{display:flex;justify-content:space-between;align-items:center;gap:10px}
.b3d-ph{font-size:12px;padding:3px 9px;border-radius:99px;background:var(--line);color:var(--ink2);white-space:nowrap;max-width:60%;overflow:hidden;text-overflow:ellipsis}
.b3d-ph[data-st="run"]{background:color-mix(in srgb,var(--run) 18%,transparent);color:var(--run)}.b3d-ph[data-st="warn"]{background:color-mix(in srgb,var(--warn) 18%,transparent);color:var(--warn)}.b3d-ph[data-st="fault"]{background:color-mix(in srgb,var(--crit) 18%,transparent);color:var(--crit)}
.b3d-card h3{margin:0;font-size:28px;font-weight:400;letter-spacing:-.02em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.b3d-fault{margin:0;color:var(--crit)}
.b3d-cells{display:flex;gap:6px;margin-top:4px}
.b3d-cell{flex:1;position:relative;height:86px;border-radius:10px;background:var(--line);overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;align-items:center;padding:6px 0}
.b3d-cell i{position:absolute;left:0;right:0;bottom:0;transition:height .8s cubic-bezier(.2,.7,.2,1);opacity:.85}
.b3d-cell span{position:relative;font-size:12.5px;font-weight:500;text-shadow:0 1px 6px rgba(0,0,0,.4)}.b3d-cell em{position:relative;font-style:normal;font-size:11px;color:var(--ink2)}
.b3d-light .b3d-cell span{text-shadow:none}
.b3d-cell.on{box-shadow:inset 0 0 0 1.5px var(--acc)}
.b3d-pct{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--ink3)}.b3d-pct b{font-size:30px;font-weight:300;letter-spacing:-.03em;color:inherit}.b3d-pct b small{font-size:14px;color:var(--ink3);margin-left:2px}
.b3d-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:2px 0 0;font-size:12.5px}.b3d-dl dt{color:var(--ink3)}.b3d-dl dd{margin:0;text-align:right;color:inherit;font-weight:500;overflow-wrap:anywhere}
.b3d-seals{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.b3d-seals .b3d-l{width:100%}.b3d-seals code{font-family:inherit;font-size:11.5px;padding:2px 7px;border-radius:6px;background:var(--line);color:var(--ink2)}
.b3d-bays{-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 18px,#000 calc(100% - 18px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 18px,#000 calc(100% - 18px),transparent 100%);position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:6px;padding:6px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);max-width:calc(100vw - 32px);overflow-x:auto;scrollbar-width:none}
.b3d-bays:empty{display:none}
.b3d-bays button{flex:none;height:36px;min-width:44px;padding:0 14px;border:0;border-radius:99px;background:transparent;color:var(--ink2);font:inherit;font-size:13.5px;font-weight:500;display:flex;align-items:center;gap:7px;cursor:pointer;transition:background-color .2s,color .2s}
.b3d-bays button:hover{background:var(--line)}
.b3d-bays button[aria-pressed="true"]{background:#f4f5f6;color:#0a0b0d}.b3d-light .b3d-bays button[aria-pressed="true"]{background:#171a20;color:#fff}
.b3d-bays button i{width:7px;height:7px;border-radius:50%;background:var(--ink3);opacity:.5}
.b3d-bays button[data-st="run"] i{background:var(--run);opacity:1}.b3d-bays button[data-st="warn"] i{background:var(--warn);opacity:1}.b3d-bays button[data-st="fault"] i{background:var(--crit);opacity:1}.b3d-bays button[data-st="busy"] i{background:var(--acc);opacity:1}
.b3d-bays button[data-mine="true"]:not([aria-pressed="true"]){box-shadow:inset 0 0 0 1px var(--acc)}
.b3d-hint{position:absolute;left:26px;bottom:32px;font-size:12px;color:var(--ink3);pointer-events:none}
.b3d-empty{color:var(--ink3)}
.b3d-loading .b3d-stage::after{content:'Building the 3D scene…';position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:var(--ink3);font-size:14px}.b3d-loading .b3d-bays,.b3d-loading .b3d-hint{opacity:.4;pointer-events:none}
.b3d-nogl .b3d-stage{display:grid;place-items:center}.b3d-nogl .b3d-stage::after{content:'3D needs WebGL, which this browser has turned off. The live figures are still shown.';color:var(--ink3);font-size:14px}
.b3d-nogl .b3d-hint{display:none}
@media (max-width:900px){.b3d-top{padding:12px 14px;gap:10px}.b3d-k{font-size:11.5px}.b3d-title h2{font-size:21px}.b3d-title h2 small{display:block;margin:2px 0 0;font-size:13px}
  .b3d-live{height:30px;padding:0 10px;font-size:11.5px;white-space:nowrap}.b3d-x{width:34px;height:34px}
  .b3d-left{top:96px;bottom:auto;left:12px;right:12px;width:auto;flex-direction:row;flex-wrap:wrap;gap:6px 18px;padding:10px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);overflow:visible}
  .b3d-left .b3d-big b{font-size:21px}.b3d-left .b3d-big b small{font-size:11.5px}.b3d-left .b3d-l{font-size:11px}.b3d-left .b3d-s,.b3d-left .b3d-sum,.b3d-left .b3d-q,.b3d-left .b3d-prog,.b3d-left .b3d-dl{display:none}
  .b3d-right{top:auto;bottom:76px;left:12px;right:12px;width:auto;max-height:30vh}.b3d-scrim{display:none}.b3d-card{padding:14px;gap:8px}.b3d-card h3{font-size:22px}.b3d-cell{height:58px}.b3d-pct b{font-size:24px}
  .b3d-hint{display:none}.b3d-bays{bottom:14px}.b3d-lab{font-size:11px;padding:3px 7px}.b3d-lab b{font-size:11.5px}}
@media (prefers-reduced-motion:reduce){.b3d,.b3d *{transition:none!important;animation:none!important}}
`;
