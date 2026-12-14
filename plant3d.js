// Presentation model of a whole terminal, at plant-design detail: every tank at its mapped position and diameter with
// its shell courses, wind girder, roof, spiral stair, roof handrail, foam chambers, cooling ring, nozzles and valves;
// the main pipe rack between the tank rows with its product lines, a branch rack to the pump station, the pump
// station, the filling shed with its loading bays and trucks, the vapour recovery unit, fire water, the pipeline pig
// traps, buildings, roads, fence and lighting masts. Built for Integrated Terminal Jakarta (Plumpang); works for any
// terminal with a mapped tank farm (t.fit).
// Thousands of small parts (rungs, rail posts, treads, bolts) are drawn as instanced meshes, a few dozen draw calls.
// Full graphics: the real sky and sun, ambient occlusion, bloom and SMAA (real3d.js). Light graphics: studio light.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { createStage, detail, PBR } from './real3d.js?v=2';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), Q0 = new THREE.Quaternion();
const qy = a => new THREE.Quaternion().setFromAxisAngle(UP, a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const qd = d => new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
const perp = d => { const u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : V(1, 0, 0)).normalize(); return [u, new THREE.Vector3().crossVectors(d, u).normalize()]; };
let CVS;
function cssColor(c, fb = '#888888') {
  try { if (!CVS) { CVS = document.createElement('canvas'); CVS.width = CVS.height = 1; } const x = CVS.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = fb; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); } catch (e) { return new THREE.Color(fb); }
}
function textTex(lines, o = {}) {
  const c = document.createElement('canvas'), w = c.width = o.w || 512, h = c.height = o.h || 160, g = c.getContext('2d');
  g.fillStyle = o.bg || 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h); g.fillStyle = o.color || '#1d2125'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((L, i) => { g.font = `${L.w || 700} ${L.s}px "Hanken Grotesk", Arial, sans-serif`; g.fillText(L.t, w / 2, L.y ?? h * (i + 0.5) / lines.length); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ── the kit: every small part is an instance of a unit primitive, grouped by geometry and material ──
function makeKit(lite) {
  const hoop = new THREE.TorusGeometry(0.36, 0.018, 4, 12, Math.PI); hoop.rotateX(-Math.PI / 2); // a ladder-cage hoop bulging to -z
  const wheel = new THREE.TorusGeometry(1, 0.075, 6, lite ? 14 : 24); wheel.rotateX(Math.PI / 2); // valve handwheel, axis y
  const strap = new THREE.TorusGeometry(1, 0.07, 4, lite ? 12 : 18); strap.rotateX(Math.PI / 2);   // pipe clamp, axis y
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, lite ? 8 : 12), pipe: new THREE.CylinderGeometry(1, 1, 1, lite ? 10 : 18),
    shell: new THREE.CylinderGeometry(1, 1, 1, lite ? 40 : 80, 1, true), disc: new THREE.CylinderGeometry(1, 1, 1, lite ? 18 : 32),
    cone: new THREE.ConeGeometry(1, 1, lite ? 40 : 80, 1, true), sph: new THREE.SphereGeometry(1, lite ? 10 : 18, lite ? 6 : 12),
    dome: new THREE.SphereGeometry(1, lite ? 16 : 28, lite ? 6 : 10, 0, Math.PI * 2, 0, Math.PI / 2), hoop, wheel, strap,
  };
  const lists = new Map(), m4 = new THREE.Matrix4(), dir = V(), mid = V();
  const kit = {
    frame: null, lite,
    put(g, mat, pos, quat, scale, color) {
      const key = g + '|' + mat.uuid; let L = lists.get(key); if (!L) lists.set(key, L = { g, mat, m: [], c: [], any: false });
      const m = new THREE.Matrix4().compose(pos, quat, scale); if (kit.frame) m.premultiply(kit.frame);
      L.m.push(m); L.c.push(color || null); if (color) L.any = true;
    },
    box(mat, x, y, z, w, h, d, ry = 0, color) { kit.put('box', mat, V(x, y, z), ry ? qy(ry) : Q0, V(w, h, d), color); },
    cyl(mat, x, y, z, r, h, color, g = 'cyl') { kit.put(g, mat, V(x, y, z), Q0, V(r, h, r), color); },
    // a cylinder (or a box section) from a to b
    seg(mat, a, b, r, color, g = 'pipe', r2) {
      dir.subVectors(b, a); const len = dir.length(); if (len < 1e-4) return; mid.addVectors(a, b).multiplyScalar(0.5);
      kit.put(g, mat, mid.clone(), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), V(r, len, r2 ?? r), color);
    },
    beam(mat, a, b, w, color) { kit.seg(mat, a, b, w, color, 'box'); },
    sph(mat, p, r, color, sy) { kit.put('sph', mat, p.clone(), Q0, V(r, sy ?? r, r), color); },
    finish(parent, shadows) {
      lists.forEach(L => {
        const im = new THREE.InstancedMesh(G[L.g], L.mat, L.m.length);
        L.m.forEach((m, i) => im.setMatrixAt(i, m));
        if (L.any) { const w = new THREE.Color(1, 1, 1); L.c.forEach((c, i) => im.setColorAt(i, c || w)); }
        im.computeBoundingSphere(); im.castShadow = shadows && !L.mat.userData.noCast; im.receiveShadow = shadows; parent.add(im);
      });
      lists.clear();
    },
  };
  return kit;
}

// ── materials: plant-drawing colours (grey steel, yellow access steel, coloured lines), physically based ──
function materials() {
  const paint = (c, r = 0.5) => PBR.paint(c, { r, cc: 0.15 });
  const M = {
    shell: paint(0xeeefeb, 0.55), course: paint(0xc5c8c4, 0.6), band: paint(0xffffff, 0.45), roof: paint(0xd9dcd8, 0.6),
    steel: paint(0x8c9298, 0.55), steelDark: paint(0x5f656c, 0.6), yellow: paint(0xe3b22b, 0.45), red: paint(0xc7342c, 0.42),
    pipe: paint(0xffffff, 0.38), vessel: PBR.steel(0xc3c8cd, { r: 0.32 }), galv: PBR.galv(), grate: PBR.steel(0x6d7379, { r: 0.6 }),
    motor: paint(0x3e6e92, 0.45), conc: PBR.concrete(0xaaa79f), concDark: PBR.concrete(0x8d8a84), asphalt: PBR.asphalt(0x313234),
    yard: detail(new THREE.MeshStandardMaterial({ color: 0x9d988d, roughness: 0.96 }), 'ground'), gravel: detail(new THREE.MeshStandardMaterial({ color: 0x8f8a7f, roughness: 0.97 }), 'ground'),
    grass: detail(new THREE.MeshStandardMaterial({ color: 0x6b7748, roughness: 0.98 }), 'ground'),
    wall: paint(0xe4e1d8, 0.7), wall2: paint(0xcfd5da, 0.6), roofDeck: PBR.steel(0xc9cdd1, { r: 0.45 }), glass: PBR.glass({ color: 0x1b2633 }),
    rubber: PBR.rubber(), cab: paint(0xf2f2ef, 0.35), white: paint(0xf4f4f2, 0.4), marking: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.8 }),
    tree: new THREE.MeshStandardMaterial({ color: 0x46622f, roughness: 0.95 }), trunk: new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xfff0d6, emissiveIntensity: 0.4, roughness: 0.4 }),
    mesh: new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.6, metalness: 0.6, transparent: true, opacity: 0.28, depthWrite: false }),
  };
  M.marking.userData.noCast = true; M.mesh.userData.noCast = true; M.yard.userData.noCast = true; M.gravel.userData.noCast = true; M.asphalt.userData.noCast = true;
  return M;
}

// ── access steel ──
function railRun(K, M, a, b, h = 1.1, step = 1.8, toe = true) { // handrail between two points on a walking surface
  const len = a.distanceTo(b), n = Math.max(1, Math.ceil(len / step));
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); K.box(M.yellow, p.x, p.y + h / 2, p.z, 0.05, h, 0.05); }
  K.seg(M.yellow, V(a.x, a.y + h, a.z), V(b.x, b.y + h, b.z), 0.03); K.seg(M.yellow, V(a.x, a.y + h / 2, a.z), V(b.x, b.y + h / 2, b.z), 0.022);
  if (toe) K.beam(M.yellow, V(a.x, a.y + 0.05, a.z), V(b.x, b.y + 0.05, b.z), 0.012);
}
function railRing(K, M, x, y, z, R, h = 1.1, a0 = 0, a1 = Math.PI * 2) {
  const n = Math.max(6, Math.ceil(R * (a1 - a0) / 2)); let prev = null;
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, p = V(x + R * Math.sin(a), y, z + R * Math.cos(a)); if (prev) railRun(K, M, prev, p, h, 9, false); prev = p; }
}
// caged ladder against a wall: base point on the wall line, outward direction n (unit, horizontal)
function ladder(K, M, base, y0, y1, n, cage = true) {
  const phi = Math.atan2(-n.x, -n.z), c = base.clone().addScaledVector(n, 0.22), t = V(Math.cos(phi), 0, -Math.sin(phi));
  [-1, 1].forEach(s => { const p = c.clone().addScaledVector(t, s * 0.22); K.box(M.yellow, p.x, (y0 + y1 + 1.1) / 2, p.z, 0.06, y1 - y0 + 1.1, 0.06, phi); });
  for (let y = y0 + 0.3; y < y1; y += 0.3) K.box(M.yellow, c.x, y, c.z, 0.44, 0.03, 0.03, phi);
  if (!cage || y1 - y0 < 3) return;
  for (let y = y0 + 2.3; y <= y1 + 1.0; y += 0.9) K.put('hoop', M.yellow, V(c.x, y, c.z), qy(phi), V(1, 1, 1));
  [0.35, 0.8, 1.35, 1.9, 2.35, 2.8].forEach(a => { const p = c.clone().addScaledVector(t, Math.cos(a) * 0.36).addScaledVector(n, Math.sin(a) * 0.36); K.box(M.yellow, p.x, (y0 + 2.3 + y1 + 1) / 2, p.z, 0.03, y1 + 1 - y0 - 2.3, 0.03); });
}
// a straight stair from a to b (b higher), width w, with rails on both sides
function stair(K, M, a, b, w = 0.9) {
  const rise = b.y - a.y, n = Math.max(2, Math.round(rise / 0.2)), d = V(b.x - a.x, 0, b.z - a.z), ry = Math.atan2(d.x, d.z) + Math.PI / 2, s = V(-d.z, 0, d.x).normalize();
  for (let i = 1; i <= n; i++) { const p = a.clone().lerp(b, i / n); K.box(M.grate, p.x, p.y, p.z, 0.28, 0.04, w, ry); }
  [-1, 1].forEach(k => { const o = s.clone().multiplyScalar(k * w / 2); K.beam(M.steel, a.clone().add(o), b.clone().add(o), 0.06); railRun(K, M, a.clone().add(o), b.clone().add(o), 1.0, 2.2, false); });
}
// bolted flange pair across a line along d: two rims and a ring of studs
function flange(K, M, p, d, r, color) {
  d = d.clone().normalize(); const t = Math.max(0.03, r * 0.2), R = r * 1.55 + 0.03;
  K.put('disc', M.pipe, p.clone(), qd(d), V(R, t * 2 + 0.012, R), color);
  if (K.lite || r < 0.07) return;
  const [u, w] = perp(d), n = r > 0.22 ? 12 : 8, br = R - Math.max(0.03, r * 0.2), bs = Math.max(0.014, r * 0.065), q = qd(d);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; K.put('cyl', M.steelDark, p.clone().addScaledVector(u, Math.cos(a) * br).addScaledVector(w, Math.sin(a) * br), q, V(bs, t * 2 + bs * 5, bs)); }
}
// black clamp strap round a pipe
function strap(K, M, p, d, r) { K.put('strap', M.rubber, p.clone(), qd(d), V(r * 1.05, 1, r * 1.05)); }
// concrete pedestal with a steel saddle under a low line, and its strap
function pedestal(K, M, p, d, r) { const h = p.y - r; if (h < 0.2) return; K.box(M.conc, p.x, (h - 0.06) / 2, p.z, 0.55, h - 0.06, 0.55); K.box(M.steel, p.x, h - 0.03, p.z, 0.45 + r, 0.06, 0.45 + r); strap(K, M, p, d, r); }
// gate valve on a line along dir: body, bolted end flanges, bonnet, yoke, stem and handwheel; mov adds an actuator
function valve(K, M, p, dir, r, mov, color, o = {}) {
  const d = dir.clone().normalize(), L = r * 1.45 + 0.08, a = p.clone().addScaledVector(d, -L), b = p.clone().addScaledVector(d, L);
  K.seg(M.pipe, a, b, r * 1.12, color); K.put('sph', M.pipe, p.clone(), qd(d), V(r * 1.5, r * 1.25, r * 1.5), color);
  flange(K, M, a, d, r, color); flange(K, M, b, d, r, color);
  const up = o.up || (Math.abs(d.y) > 0.9 ? perp(d)[0] : UP), [u, w] = perp(up);
  const bt = p.clone().addScaledVector(up, r * 2.3 + 0.12), yt = bt.clone().addScaledVector(up, Math.max(0.22, r * 1.6));
  K.seg(M.pipe, p, bt, r * 0.68, color); flange(K, M, p.clone().addScaledVector(up, r * 1.25 + 0.05), up, r * 0.55, color);
  if (!K.lite) [-1, 1].forEach(s => K.seg(M.steelDark, bt.clone().addScaledVector(u, s * r * 0.42), yt.clone().addScaledVector(u, s * r * 0.42), Math.max(0.025, r * 0.09), null, 'box'));
  K.seg(M.steelDark, bt, yt.clone().addScaledVector(up, 0.1 + r * 0.25), Math.max(0.016, r * 0.07), null, 'cyl');
  if (mov) { const c = yt.clone().addScaledVector(up, 0.24); K.put('box', M.motor, c, qd(up), V(0.46, 0.48, 0.42)); K.seg(M.motor, c, c.clone().addScaledVector(u, 0.42), 0.15, null, 'cyl'); K.put('wheel', M.red, c.clone().addScaledVector(w, 0.3), qd(w), V(0.2, 1, 0.2)); }
  else { const wr = Math.max(0.18, r * 1.8), c = yt.clone().addScaledVector(up, 0.05), wm = o.wheel || M.red; K.put('wheel', wm, c, qd(up), V(wr, 1, wr));
    if (!K.lite) for (let k = 0; k < 3; k++) { const ang = k * Math.PI / 3, v = u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(w, Math.sin(ang)); K.seg(wm, c.clone().addScaledVector(v, -wr), c.clone().addScaledVector(v, wr), 0.016, null, 'cyl'); } }
}
// a line through points, elbows at the turns, bolted flanges every so often; sup puts low runs on pedestals
function line(K, M, pts, r, color, flangeEvery = 0, sup = 0) {
  for (let i = 1; i < pts.length; i++) {
    K.seg(M.pipe, pts[i - 1], pts[i], r, color);
    const L = pts[i - 1].distanceTo(pts[i]), d = pts[i].clone().sub(pts[i - 1]).normalize();
    if (flangeEvery) for (let s = flangeEvery; s < L - 1; s += flangeEvery) flange(K, M, pts[i - 1].clone().addScaledVector(d, s), d, r, color);
    if (sup && Math.abs(d.y) < 0.1 && pts[i].y < 3) for (let s = sup / 2; s < L - 0.6; s += sup) pedestal(K, M, pts[i - 1].clone().addScaledVector(d, s), d, r);
  }
  for (let i = 1; i < pts.length - 1; i++) K.sph(M.pipe, pts[i], r * 1.04, color);
}
// pressure gauge on a short stem from p along dir
function gauge(K, M, p, dir) { const q = p.clone().addScaledVector(dir, 0.28); K.seg(M.steelDark, p, q, 0.018, null, 'cyl'); K.put('disc', M.white, q.clone().addScaledVector(dir, 0.05), qd(UP.clone().cross(dir).lengthSq() > 0.01 ? V(dir.z, 0, -dir.x).normalize() : V(1, 0, 0)), V(0.09, 0.05, 0.09)); }

// ── storage tank ──
function tank(K, M, T, extras) {
  const { x, z, r, H, face } = T, top = 0.5 + H, aFace = face > 0 ? 0 : Math.PI, P = (a, R, y) => V(x + R * Math.sin(a), y, z + R * Math.cos(a));
  K.cyl(M.conc, x, 0.25, z, r + 0.9, 0.5, null, 'disc');
  K.put('shell', M.shell, V(x, 0.5 + H / 2, z), Q0, V(r, H, r));
  for (let y = 0.5 + 2.4; y < top - 1.8; y += 2.4) K.put('shell', M.course, V(x, y, z), Q0, V(r + 0.012, 0.05, r + 0.012));
  K.put('shell', M.band, V(x, top - 1.9, z), Q0, V(r + 0.02, 1.1, r + 0.02), T.color);
  K.put('shell', M.steel, V(x, top - 0.45, z), Q0, V(r + 0.32, 0.22, r + 0.32)); // wind girder
  K.put('shell', M.red, V(x, top - 0.12, z), Q0, V(r + 0.5, 0.09, r + 0.5));     // cooling spray ring
  const rh = Math.max(0.7, r * 0.085); K.put('cone', M.roof, V(x, top + rh / 2, z), Q0, V(r + 0.12, rh, r + 0.12));
  // roof handrail all round, the gauge platform and roof fittings
  railRing(K, M, x, top + 0.08, z, r - 0.3);
  const aTop = aFace + 0.35, pg = P(aTop, r - 1.2, top + 0.15);
  K.box(M.grate, pg.x, pg.y, pg.z, 2.2, 0.06, 2.2, aTop); K.cyl(M.steelDark, pg.x, pg.y + 0.5, pg.z, 0.18, 1.0); K.box(M.motor, pg.x, pg.y + 1.1, pg.z, 0.35, 0.3, 0.35);
  K.cyl(M.steelDark, x, top + rh + 0.35, z, 0.35, 0.7); K.put('cone', M.steelDark, V(x, top + rh + 0.85, z), Q0, V(0.55, 0.3, 0.55));
  if (T.ifr) for (let a = 0, n = Math.max(4, Math.round(2 * Math.PI * r / 10)); a < n; a++) { const p = P(a / n * Math.PI * 2 + 0.2, r - 0.9, top + rh * 0.08 + 0.2); K.box(M.steelDark, p.x, p.y, p.z, 0.5, 0.4, 0.5); K.box(M.roof, p.x, p.y + 0.28, p.z, 0.75, 0.08, 0.75); }
  else { const p = P(aFace + Math.PI * 0.75, r * 0.5, top + rh * 0.5); K.cyl(M.steelDark, p.x, p.y + 0.35, p.z, 0.25, 0.7); K.cyl(M.steelDark, p.x, p.y + 0.75, p.z, 0.4, 0.12, null, 'disc'); }
  // spiral stair up the shell, ending at the gauge platform
  const n = Math.ceil(H / 0.21), rise = H / n, arc = Math.min(Math.PI * 1.2, H * 1.15 / (r + 0.6));
  let prevO = null;
  for (let i = 0; i <= n; i++) {
    const a = aTop - arc + arc * i / n, y = 0.5 + i * rise;
    if (i > 0) { const pt = P(a, r + 0.58, y); K.box(M.grate, pt.x, pt.y, pt.z, 0.95, 0.04, 0.3, a - Math.PI / 2); }
    const po = P(a, r + 1.08, y), pi = P(a, r + 0.1, y);
    if (prevO) { K.beam(M.steel, prevO.o, po, 0.07); K.beam(M.steel, prevO.i, pi, 0.05); }
    if (i % 5 === 0 || i === n) { K.box(M.yellow, po.x, y + 0.5, po.z, 0.05, 1.0, 0.05); if (prevO && prevO.post) { K.seg(M.yellow, V(prevO.post.x, prevO.post.y + 1.0, prevO.post.z), V(po.x, y + 1.0, po.z), 0.028); K.seg(M.yellow, V(prevO.post.x, prevO.post.y + 0.5, prevO.post.z), V(po.x, y + 0.5, po.z), 0.02); } }
    prevO = { o: po, i: pi, post: i % 5 === 0 || i === n ? po : prevO && prevO.post };
  }
  // foam chambers on the top course, each with its riser to a hose inlet outside the shell
  const nf = Math.max(2, Math.round(2 * Math.PI * r / 26));
  for (let j = 0; j < nf; j++) { const a = aFace + Math.PI / nf + j * 2 * Math.PI / nf, c = P(a, r + 0.32, top - 0.75); K.box(M.red, c.x, c.y, c.z, 0.5, 0.65, 0.5, a);
    const r1 = P(a, r + 0.36, top - 1.1), r2 = P(a, r + 0.36, 1.0), r3 = P(a, r + 2.4, 1.0); line(K, M, [r1, r2, r3], 0.06, M.red.color); }
  // vertical lines up the shell beside the stair: the gauge stilling well and the temperature and sample lines, on brackets
  [[aTop + 0.05, 0.13, M.steel], [aTop + 0.085, 0.06, M.steelDark], [aTop - arc - 0.06, 0.06, M.steel]].forEach(([a, rr, m], k) => {
    const b = P(a, r + 0.32, 0.9), t2 = P(a, r + 0.32, top + (k ? -0.3 : 0.4)); K.seg(m, b, t2, rr, null, 'pipe');
    for (let y = 2.2; y < top; y += 2.6) { const q = P(a, r + 0.02, y); K.beam(M.steel, q, P(a, r + 0.32, y), 0.06); }
    if (!k) { const h = P(a, r + 0.32, top + 0.4), h2 = P(a, r - 0.6, top + 0.4); K.seg(m, h, h2, rr); K.cyl(M.steelDark, h2.x, h2.y + 0.2, h2.z, 0.2, 0.4); }
    else { K.box(M.steelDark, b.x, b.y + 0.4, b.z, 0.25, 0.35, 0.2, a); } });
  // earthing bosses round the bottom course
  for (let k = 0; k < 4; k++) { const e = P(aFace + Math.PI / 4 + k * Math.PI / 2, r + 0.08, 0.75); K.box(M.galv, e.x, e.y, e.z, 0.12, 0.12, 0.12); K.seg(M.galv, e, V(e.x, 0.05, e.z).addScaledVector(V(Math.sin(aFace + Math.PI / 4 + k * Math.PI / 2), 0, Math.cos(aFace + Math.PI / 4 + k * Math.PI / 2)), 0.6), 0.012, null, 'cyl'); }
  // water draw-off: a small nozzle, its valve and a drain line to a covered sump pit
  { const a = aFace + Math.PI * 0.28, n0 = P(a, r, 0.75), n1 = P(a, r + 0.9, 0.75), n2 = P(a, r + 2.6, 0.75), pit = P(a, r + 3.4, 0);
    line(K, M, [n0, n1, n2, V(n2.x, 0.35, n2.z)], 0.07, null); valve(K, M, P(a, r + 1.6, 0.75), n1.clone().sub(n0), 0.07, false);
    K.box(M.concDark, pit.x, 0.12, pit.z, 1.4, 0.24, 1.4, a); K.box(M.grate, pit.x, 0.25, pit.z, 1.2, 0.03, 1.2, a); }
  // sample point: a small cabinet on the shell foot
  { const c = P(aTop - arc - 0.16, r + 0.55, 1.0); K.box(M.steelDark, c.x, c.y, c.z, 0.5, 0.7, 0.35, aTop - arc - 0.16); }
  // side-entry mixer on the gasoline tanks
  if (T.ifr) { const a = aFace - Math.PI * 0.36, n0 = P(a, r, 1.4), n1 = P(a, r + 0.5, 1.4), m1 = P(a, r + 1.6, 1.4), dn = n1.clone().sub(n0).normalize();
    K.seg(M.shell, n0, n1, 0.42, null, 'pipe'); flange(K, M, n1, dn, 0.38); K.seg(M.motor, n1, m1, 0.32, null, 'pipe'); K.seg(M.steelDark, m1, P(a, r + 1.75, 1.4), 0.34, null, 'disc');
    K.box(M.steelDark, n1.x, 0.7, n1.z, 0.5, 1.0, 0.5, a); K.box(M.steelDark, P(a, r + 1.0, 1.85).x, 1.85, P(a, r + 1.0, 1.85).z, 0.3, 0.25, 0.25, a); }
  // second manway, the flush clean-out door, and roof hatches
  { const m2 = P(aFace - Math.PI / 2, r + 0.1, 1.2); K.seg(M.shell, m2, P(aFace - Math.PI / 2, r + 0.45, 1.2), 0.38, null, 'disc'); flange(K, M, P(aFace - Math.PI / 2, r + 0.45, 1.2), m2.clone().sub(V(x, 1.2, z)), 0.3);
    const cd = P(aFace + Math.PI, r + 0.12, 1.0); K.box(M.course, cd.x, cd.y, cd.z, 1.6, 1.3, 0.2, aFace + Math.PI); K.box(M.conc, P(aFace + Math.PI, r + 1.2, 0.15).x, 0.15, P(aFace + Math.PI, r + 1.2, 0.15).z, 2.2, 0.3, 1.8, aFace + Math.PI);
    [0.5, 0.75].forEach((f, k) => { const h = P(aFace + Math.PI * (0.6 + k * 0.7), r * f, top + rh * (1 - f) + 0.05); K.cyl(M.roof, h.x, h.y + 0.2, h.z, 0.35, 0.4); K.cyl(M.steelDark, h.x, h.y + 0.42, h.z, 0.42, 0.06, null, 'disc'); }); }
  // manway and the two product nozzles with their motor-operated valves
  const mw = P(aFace + Math.PI / 2, r + 0.1, 1.2); K.seg(M.shell, mw, P(aFace + Math.PI / 2, r + 0.45, 1.2), 0.38, null, 'disc');
  extras.nozzles = [-1, 1].map(s => { const a = aFace + s * Math.asin(Math.min(0.9, 1.1 / r)), p0 = P(a, r, 0.95), d = V(0, 0, face), p1 = V(p0.x, 0.95, p0.z + face * 1.6);
    K.seg(M.pipe, p0, p1, T.pr, T.color); valve(K, M, V(p1.x, 0.95, p1.z + face * 0.6), d, T.pr, true, T.color); K.box(M.conc, p1.x, 0.3, p1.z + face * 0.6, 0.8, 0.6, 0.6); return V(p1.x, 0.95, p1.z + face * 1.3); });
}

// ── steel rack: bents every pitch along x (or z), two tiers, bracing, a walkway on top ──
function rack(K, M, o) {
  const { a, b, c, w, y1, y2, along } = o, pitch = o.pitch || 6, tiers = [y1, y2, o.y3].filter(Boolean), H = tiers[tiers.length - 1] + 0.15, at = (u, v) => along === 'z' ? [c + v, u] : [u, c + v];
  const us = []; for (let u = a; u <= b + 0.01; u += pitch) { if (o.skip && o.skip(u)) continue; us.push(u); }
  us.forEach((u, i) => {
    [-1, 1].forEach(s => { const [x, z] = at(u, s * w / 2); K.box(M.steel, x, H / 2, z, 0.3, H, 0.3); K.box(M.conc, x, 0.3, z, 0.75, 0.6, 0.75); });
    tiers.forEach(y => { const [x0, z0] = at(u, -w / 2 - 0.2), [x1, z1] = at(u, w / 2 + 0.2); K.beam(M.steel, V(x0, y - 0.15, z0), V(x1, y - 0.15, z1), 0.28);
      [-1, 1].forEach(s => { const [xp, zp] = at(u, s * w / 2), [xq, zq] = at(u, s * (w / 2 - 0.9)); K.beam(M.steel, V(xp, y - 1.0, zp), V(xq, y - 0.25, zq), 0.1); }); });
    if (i && us[i] - us[i - 1] < pitch * 1.5) {
      [-1, 1].forEach(s => { const [xa, za] = at(us[i - 1], s * w / 2), [xb, zb] = at(u, s * w / 2); tiers.forEach(y => K.beam(M.steel, V(xa, y - 0.12, za), V(xb, y - 0.12, zb), y === tiers[tiers.length - 1] ? 0.22 : 0.16));
        if (i % 6 === 3) { K.beam(M.steel, V(xa, 0.6, za), V(xb, y1 - 0.3, zb), 0.14); K.beam(M.steel, V(xb, 0.6, zb), V(xa, y1 - 0.3, za), 0.14); } });
      if (o.walk) { const [xa, za] = at(us[i - 1], w / 2 - 0.5), [xb, zb] = at(u, w / 2 - 0.5); K.beam(M.grate, V(xa, H + 0.05, za), V(xb, H + 0.05, zb), 0.9); const [xr, zr] = at(us[i - 1], w / 2 + 0.02), [xs, zs] = at(u, w / 2 + 0.02); railRun(K, M, V(xr, H + 0.08, zr), V(xs, H + 0.08, zs), 1.1, 3, false); }
    }
  });
}

// ── vessels ──
function vVessel(K, M, extra, x, z, D, H, o = {}) { // vertical vessel on a skirt, with platforms and a caged ladder
  const r = D / 2, y0 = o.skirt ?? 2.2, g = extra;
  K.cyl(M.conc, x, 0.25, z, r + 0.6, 0.5, null, 'disc'); K.cyl(M.steelDark, x, 0.5 + (y0 - 0.5) / 2, z, r, y0 - 0.5, null, 'pipe');
  K.cyl(M.vessel, x, y0 + H / 2, z, r, H, null, 'pipe'); K.put('dome', M.vessel, V(x, y0 + H, z), Q0, V(r, r * 0.5, r));
  const n = V(Math.sin(o.ang || 0), 0, Math.cos(o.ang || 0)), lb = V(x, 0, z).addScaledVector(n, r + 1.05);
  const plats = o.plats || [y0 + H]; let last = 0.5;
  plats.forEach(h => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r + 0.05, r + 1.25, 40, 1), M.grate); ring.rotation.x = -Math.PI / 2; ring.position.set(x, h, z); ring.castShadow = ring.receiveShadow = true; g.add(ring);
    railRing(K, M, x, h, z, r + 1.2, 1.1, (o.ang || 0) + 0.25, (o.ang || 0) + Math.PI * 2 - 0.25);
    for (let a = 0; a < 6; a++) { const p = V(x + Math.sin(a * 1.047) * (r + 1.1), h - 0.35, z + Math.cos(a * 1.047) * (r + 1.1)), q = V(x + Math.sin(a * 1.047) * r, h - 1.1, z + Math.cos(a * 1.047) * r); K.beam(M.steel, q, p, 0.08); }
    ladder(K, M, lb, last, h, n); last = h;
  });
  if (o.top) railRing(K, M, x, y0 + H + r * 0.5, z, r * 0.8);
  (o.nozzles || [0.3, 0.7]).forEach((f, i) => { const a = (o.ang || 0) + Math.PI * (0.6 + i * 0.5), p = V(x + Math.sin(a) * r, y0 + H * f, z + Math.cos(a) * r), q = V(x + Math.sin(a) * (r + 0.7), y0 + H * f, z + Math.cos(a) * (r + 0.7)); K.seg(M.vessel, p, q, 0.16); K.seg(M.steelDark, q, q.clone().add(V(Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08)), 0.26, null, 'disc'); });
}
function hVessel(K, M, x, y, z, D, L, ry = 0, mat) { // horizontal vessel on two saddles
  const r = D / 2, d = V(Math.cos(ry), 0, -Math.sin(ry)), a = V(x, y, z).addScaledVector(d, -L / 2), b = V(x, y, z).addScaledVector(d, L / 2);
  K.seg(mat || M.vessel, a, b, r, null, 'pipe'); [a, b].forEach((p, i) => K.put('sph', mat || M.vessel, p, new THREE.Quaternion().setFromUnitVectors(UP, d), V(r, r * 0.5, r)));
  [-0.3, 0.3].forEach(f => { const p = V(x, 0, z).addScaledVector(d, f * L); K.box(M.conc, p.x, (y - r * 0.6) / 2, p.z, 0.5, y - r * 0.6, D * 0.9, ry); });
}
function building(K, M, g, x, z, w, d, h, o = {}) {
  K.box(o.mat || M.wall, x, h / 2, z, w, h, d); K.box(M.wall2, x, h + 0.25, z, w + 0.3, 0.5, d + 0.3);
  const floors = Math.max(1, Math.round(h / 3.8));
  for (let f = 0; f < floors; f++) { const y = 1.7 + f * (h / floors); if (o.windows !== false) [-1, 1].forEach(s => { K.box(M.glass, x, y, z + s * (d / 2 + 0.02), w * 0.86, 1.3, 0.06); }); }
  K.box(M.steelDark, x - w * 0.3, 1.2, z + d / 2 + 0.03, 1.8, 2.4, 0.08);
  for (let i = 0; i < Math.max(1, Math.round(w / 12)); i++) K.box(M.wall2, x - w / 2 + 4 + i * 10, h + 1.0, z, 2.2, 1.0, 1.6);
  if (o.sign) { const t = textTex([{ t: o.sign, s: 64 }], { w: 1024, h: 128, color: '#1f2428' }), m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, o.sign.length * 1.1), 1.3), new THREE.MeshBasicMaterial({ map: t, transparent: true })); m.position.set(x, h - 0.9, z + d / 2 + 0.08); g.add(m); }
}
function truck(K, M, x, z, ang, color) { // road tanker: tractor, three-axle semi-trailer, elliptical barrel
  const prev = K.frame; K.frame = new THREE.Matrix4().compose(V(x, 0, z), qy(ang), V(1, 1, 1)); if (prev) K.frame.premultiply(prev);
  K.box(M.cab, 0, 1.95, 6.3, 2.45, 2.5, 2.3); K.box(M.glass, 0, 2.55, 7.46, 2.2, 0.95, 0.05); K.box(M.steelDark, 0, 0.95, 3.2, 1.1, 0.3, 9.6);
  K.put('pipe', M.white, V(0, 2.25, -1.3), new THREE.Quaternion().setFromUnitVectors(UP, V(0, 0, 1)), V(1.22, 10.4, 1.0), color);
  K.put('sph', M.white, V(0, 2.25, 3.9), Q0, V(1.22, 1.0, 0.35), color); K.put('sph', M.white, V(0, 2.25, -6.5), Q0, V(1.22, 1.0, 0.35), color);
  K.box(M.grate, 0, 3.32, -1.3, 0.7, 0.06, 9.8); [-1, 1].forEach(s => K.box(M.yellow, s * 0.38, 3.75, -1.3, 0.04, 0.8, 9.6));
  [6.9, 4.6, 3.3, -4.3, -5.6, -6.9].forEach(zz => [-1, 1].forEach(s => K.put('disc', M.rubber, V(s * 1.05, 0.52, zz), new THREE.Quaternion().setFromUnitVectors(UP, V(1, 0, 0)), V(0.52, 0.5, 0.52))));
  K.frame = prev;
}

// ── the whole terminal ──
export function buildPlant(D, t, o = {}) {
  const lite = !!o.lite, K = makeKit(lite), M = materials(), root = new THREE.Group(), extra = new THREE.Group(); root.add(extra);
  const F = t.fit, A = F.assign, colorOf = code => cssColor(D.prod(code).color || '#888');
  const tanks = t.tanks.map(k => { const a = A[k.id], c = a.c, d = c.est ? k.diam : c.d, r = d / 2; return { k, id: k.id, code: k.code, x: c.x, z: c.y, r, H: k.height || 12, row: a.ri, face: a.ri === 0 ? 1 : -1, ifr: /floating/i.test(String(k.roof || '')), color: colorOf(k.code), pr: clamp(r * 0.012, 0.15, 0.3) }; });
  const row0 = tanks.filter(T => T.row === 0), row1 = tanks.filter(T => T.row === 1);
  const zN = Math.max(...row0.map(T => T.z + T.r)), zS = Math.min(...row1.map(T => T.z - T.r)), wall0 = zN + 3, wall1 = zS - 3;
  const rz = wall0 + 4, X0 = Math.min(...tanks.map(T => T.x - T.r)) - 12, X1 = Math.max(...tanks.map(T => T.x + T.r)) + 18;
  const roadZ0 = wall0 + 8.4, roadZ1 = wall1 - 0.8, fenceS = Math.max(...F.S.o.map(p => p[1]), wall1 + 60);
  const L = { tanks, labels: [], views: {}, lamps: [] };

  // ground: country around, the yard, bund floors, roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), M.grass); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; extra.add(ground);
  const sx0 = X0 - 40, sx1 = X1 + 50, sz0 = Math.min(...F.S.o.map(p => p[1])) - 30, sz1 = fenceS + 200;
  K.box(M.yard, (sx0 + sx1) / 2, 0.03, (sz0 + sz1) / 2, sx1 - sx0, 0.06, sz1 - sz0);
  // bunds: a wall round each bund's tanks, kept off the rack road; low walls between neighbouring tanks
  t.bunds.forEach(b => {
    const ts = tanks.filter(T => b.tanks.includes(T.id)); if (!ts.length) return; const r0 = ts[0].row;
    const x0 = Math.min(...ts.map(T => T.x - T.r)) - 5, x1 = Math.max(...ts.map(T => T.x + T.r)) + 5;
    const z0 = r0 === 0 ? Math.min(...ts.map(T => T.z - T.r)) - 5 : wall1, z1 = r0 === 0 ? wall0 : Math.max(...ts.map(T => T.z + T.r)) + 5;
    K.box(M.gravel, (x0 + x1) / 2, 0.09, (z0 + z1) / 2, x1 - x0, 0.06, z1 - z0);
    [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]].forEach(([a, c, e, f]) => { const L2 = Math.hypot(e - a, f - c); K.box(M.conc, (a + e) / 2, 0.75, (c + f) / 2, a === e ? 0.35 : L2 + 0.35, 1.5, a === e ? L2 + 0.35 : 0.35); });
    const sorted = ts.slice().sort((p, q) => p.x - q.x); for (let i = 1; i < sorted.length; i++) { const xm = (sorted[i - 1].x + sorted[i - 1].r + sorted[i].x - sorted[i].r) / 2; if (sorted[i].x - sorted[i - 1].x > (sorted[i].r + sorted[i - 1].r) * 0.8) K.box(M.conc, xm, 0.35, (z0 + z1) / 2, 0.25, 0.7, z1 - z0 - 1); }
    const zc = r0 === 0 ? z1 : z0, xm = (x0 + x1) / 2, dz = r0 === 0 ? 1 : -1; stair(K, M, V(xm, 0.1, zc + dz * 2.2), V(xm, 1.5, zc + dz * 0.2)); stair(K, M, V(xm, 0.1, zc - dz * 2.2), V(xm, 1.5, zc - dz * 0.2));
    [x0 - 2.5, x1 + 2.5].forEach(xx => { const zz = r0 === 0 ? z0 - 2.5 : z1 + 2.5; K.cyl(M.red, xx, 0.9, zz, 0.11, 1.8); K.box(M.red, xx, 1.2, zz, 0.28, 0.28, 0.28); K.sph(M.red, V(xx, 1.85, zz), 0.17); K.seg(M.red, V(xx, 1.9, zz), V(xx + 0.45, 2.3, zz + (r0 === 0 ? 0.35 : -0.35)), 0.075); valve(K, M, V(xx, 0.55, zz + 0.6), V(0, 0, 1), 0.1, false, M.red.color); });
    L.labels.push({ t: `Bund ${b.id}`, p: V(x0 + 6, 2.4, r0 === 0 ? z0 + 3 : z1 - 3), cls: 'pl-bund' });
  });
  K.box(M.asphalt, (X0 + X1) / 2, 0.08, (roadZ0 + roadZ1) / 2, X1 - X0 + 30, 0.05, roadZ1 - roadZ0);
  for (let x = X0; x < X1; x += 9) K.box(M.marking, x, 0.115, (roadZ0 + roadZ1) / 2, 4.5, 0.01, 0.15);
  K.box(M.asphalt, (sx0 + sx1) / 2 + 40, 0.08, fenceS + 10, sx1 - sx0 + 60, 0.05, 9);

  // tanks
  tanks.forEach(T => { const ex = {}; tank(K, M, T, ex); T.nozzles = ex.nozzles; });

  // main pipe rack between the rows: product lines below, fire water, foam, vapour and utilities above
  const W = 6, y1 = 5.2, y2 = 7.8, y3 = 10.2;
  rack(K, M, { a: X0, b: X1, c: rz, w: W, y1, y2, y3, walk: true });
  const codes = [...new Set(tanks.map(T => T.code))];
  const lanes = []; codes.forEach(c => { lanes.push(c); if (tanks.filter(T => T.code === c).length > 5) lanes.push(c); });
  const laneZ = i => rz - W / 2 + 0.6 + i * (W - 1.2) / Math.max(1, lanes.length - 1), laneR = c => c === 'FAME' ? 0.16 : 0.24;
  // expansion loops: every product line rises over the rack in a U at each loop bent
  const loops = []; for (let xl = X0 + 150; xl < X1 - 80; xl += 160) loops.push(xl); const hw = 5, yL = y3 + 1.6;
  lanes.forEach((c, i) => { const y = y1 + laneR(c), z = laneZ(i), pts = [V(X0, y, z)]; loops.forEach(xl => pts.push(V(xl - hw, y, z), V(xl - hw, yL + i * 0.02, z), V(xl + hw, yL + i * 0.02, z), V(xl + hw, y, z))); pts.push(V(X1, y, z)); line(K, M, pts, laneR(c), colorOf(c), 12); });
  loops.forEach(xl => [-hw, hw].forEach(dx => { [-1, 1].forEach(s => K.box(M.steel, xl + dx + 0.6, (yL + 0.3) / 2, rz + s * W / 2, 0.3, yL + 0.3, 0.3)); K.beam(M.steel, V(xl + dx + 0.6, yL - 0.45, rz - W / 2 - 0.2), V(xl + dx + 0.6, yL - 0.45, rz + W / 2 + 0.2), 0.26);
    [-1, 1].forEach(s => K.beam(M.steel, V(xl + dx + 0.6, yL - 1.4, rz + s * W / 2), V(xl + dx + 0.6, yL - 0.5, rz + s * (W / 2 - 1)), 0.1)); }));
  // third tier: a stripping line per product and two spare lines
  const t3 = [...codes.map(c => [c, 0.12, colorOf(c)]), ['s1', 0.2, new THREE.Color(0xb9bec4)], ['s2', 0.2, new THREE.Color(0xb9bec4)]], t3z = i => rz - W / 2 + 0.6 + i * (W - 1.2) / Math.max(1, t3.length - 1);
  t3.forEach(([, r, col], i) => line(K, M, [V(X0, y3 + r, t3z(i)), V(X1, y3 + r, t3z(i))], r, col, 12));
  // shoes under every line at every bent, a strap at every other one
  for (let u = X0, k = 0; u <= X1; u += 6, k++) { if (loops.some(xl => Math.abs(u - xl) < hw + 1)) continue;
    lanes.forEach((c, i) => { const r = laneR(c), z = laneZ(i); K.box(M.steel, u, y1 + 0.05, z, 0.32, 0.1, r * 1.5); if (k % 2 === 0) strap(K, M, V(u + 0.25, y1 + r, z), V(1, 0, 0), r); });
    t3.forEach(([, r], i) => { K.box(M.steel, u, y3 + 0.04, t3z(i), 0.26, 0.08, r * 1.5); if (k % 2 === 1) strap(K, M, V(u + 0.25, y3 + r, t3z(i)), V(1, 0, 0), r); }); }
  const util = [['fw', 0.3, M.red.color], ['foam', 0.13, M.red.color], ['vap', 0.28, new THREE.Color(0x7fb2d8)], ['air', 0.08, new THREE.Color(0x3f7cc4)], ['n2', 0.07, new THREE.Color(0x9a9a52)]];
  util.forEach(([, r], i) => line(K, M, [V(X0, y2 + r, rz - W / 2 + 0.9 + i * 0.75), V(X1, y2 + r, rz - W / 2 + 0.9 + i * 0.75)], r, util[i][2], 12));
  K.box(M.galv, (X0 + X1) / 2, y2 + 0.08, rz + W / 2 - 1.3, X1 - X0, 0.12, 0.6); K.box(M.galv, (X0 + X1) / 2, y1 + 1.5, rz + W / 2 - 0.5, X1 - X0, 0.1, 0.5);
  // tank lines: along the bund floor to the rack, up, across over the tier and down into their product's header
  tanks.forEach(T => {
    const lane = Math.max(0, lanes.indexOf(T.code)) + (lanes.lastIndexOf(T.code) !== lanes.indexOf(T.code) && T.x > 0 ? 1 : 0), lz = laneZ(lane), ly = y1 + laneR(T.code) * 2;
    T.nozzles.forEach((n0, j) => {
      const x = n0.x, hop = y1 + 1.0 + j * 0.45;
      if (T.row === 0) line(K, M, [n0, V(x, 0.95, rz - W / 2 - 0.6), V(x, hop, rz - W / 2 - 0.6), V(x, hop, lz), V(x, ly, lz)], T.pr * 0.85, T.color);
      else { line(K, M, [n0, V(x, 0.95, roadZ1 + 0.6), V(x, -0.4, roadZ1 + 0.6)], T.pr * 0.85, T.color); line(K, M, [V(x, -0.4, rz + W / 2 + 0.6), V(x, hop, rz + W / 2 + 0.6), V(x, hop, lz), V(x, ly, lz)], T.pr * 0.85, T.color); }
      for (let zz = Math.min(n0.z, T.row === 0 ? rz - W / 2 : roadZ1) + 4; zz < Math.max(n0.z, T.row === 0 ? rz - W / 2 : roadZ1) - 2; zz += 6) K.box(M.conc, x, 0.35, zz, 0.9, 0.7, 0.4);
    });
    L.labels.push({ t: T.id, s: D.prod(T.code).short || T.code, p: V(T.x, 0.5 + T.H + Math.max(0.7, T.r * 0.085) + 2.5, T.z), cls: 'pl-tank', id: T.id });
  });

  // branch rack south through the widest gap in the south row, to the pump station
  const r1b = t.bunds.map(b => tanks.filter(T => b.tanks.includes(T.id))).filter(ts => ts.length && ts[0].row === 1).map(ts => [Math.min(...ts.map(T => T.x - T.r)) - 5, Math.max(...ts.map(T => T.x + T.r)) + 5]).sort((a, b) => a[0] - b[0]);
  let gap = [X1 - 30, X1]; r1b.forEach((b, i) => { const nx = r1b[i + 1]; if (nx && nx[0] - b[1] > gap[1] - gap[0]) gap = [b[1], nx[0]]; });
  const xb = (gap[0] + gap[1]) / 2, zP0 = fenceS + 20, by = 3.8, prods = codes.slice(0, 7), bLaneX = i => xb - 1.8 + i * 3.6 / Math.max(1, prods.length - 1);
  rack(K, M, { a: rz + W / 2 + 6, b: zP0 - 2, c: xb, w: 4.4, y1: by, along: 'z', skip: u => u > roadZ0 - 1 && u < roadZ1 + 1 });
  prods.forEach((c, i) => { const x = bLaneX(i), li = lanes.indexOf(c), r = laneR(c) * 0.9; line(K, M, [V(x, y1 + laneR(c), laneZ(li)), V(x, by + r, laneZ(li)), V(x, by + r, zP0 + 3)], r, colorOf(c), 12); });
  // pump station: shelter, suction headers, a pump pair per product, discharge risers and headers to the gantry
  const pw = Math.max(48, prods.length * 2 * 5 + 10), px0 = xb - pw / 2, pz0 = zP0, pd = 30, pumpZ0 = pz0 + 12;
  K.box(M.gravel, xb, 0.14, pz0 + pd / 2, pw, 0.28, pd); K.box(M.concDark, xb, 0.3, pumpZ0 - 2.6, pw - 2, 0.04, 0.5);
  [[xb, pz0 + 0.1, pw, 0.2], [xb, pz0 + pd - 0.1, pw, 0.2], [px0 + 0.1, pz0 + pd / 2, 0.2, pd], [px0 + pw - 0.1, pz0 + pd / 2, 0.2, pd]].forEach(([x, z, w, d]) => K.box(M.yellow, x, 0.4, z, w, 0.2, d));
  const hz = pz0 + 3, pumpZ = pz0 + 12, dz0 = pz0 + 18;
  prods.forEach((c, i) => {
    const col = colorOf(c), r = laneR(c) * 0.8, yH = 0.9 + i * 0.55;
    line(K, M, [V(bLaneX(i), by + laneR(c) * 0.9, hz), V(bLaneX(i), yH, hz)], r, col); line(K, M, [V(px0 + 2, yH, hz), V(px0 + pw - 2, yH, hz)], r, col);
    [0, 1].forEach(j => {
      const x = px0 + 5 + (i * 2 + j) * 5;
      K.box(M.conc, x, 0.5, pumpZ, 1.6, 0.4, 3.6); K.box(M.steelDark, x, 0.8, pumpZ, 1.2, 0.2, 3.2);
      K.seg(M.motor, V(x, 1.45, pumpZ + 0.4), V(x, 1.45, pumpZ + 1.9), 0.48, null, 'pipe'); for (let f = 0; f < 6; f++) K.box(M.motor, x, 1.45, pumpZ + 0.6 + f * 0.25, 1.08, 1.08, 0.05);
      K.seg(M.steelDark, V(x, 1.45, pumpZ + 1.9), V(x, 1.45, pumpZ + 2.25), 0.44, null, 'pipe'); K.seg(M.steelDark, V(x, 1.45, pumpZ + 2.25), V(x, 1.45, pumpZ + 2.3), 0.44, null, 'disc');
      K.box(M.motor, x + 0.55, 1.75, pumpZ + 1.0, 0.25, 0.4, 0.45); [-1, 1].forEach(s => K.box(M.motor, x + s * 0.38, 0.98, pumpZ + 1.15, 0.12, 0.22, 1.2));
      K.box(M.yellow, x, 1.45, pumpZ - 0.05, 0.6, 0.6, 0.6); K.seg(M.pipe, V(x, 1.45, pumpZ - 0.7), V(x, 1.45, pumpZ - 0.35), 0.2, col, 'pipe'); K.box(M.pipe, x, 1.05, pumpZ - 0.55, 0.5, 0.25, 0.4, 0, col);
      K.put('sph', M.pipe, V(x, 1.45, pumpZ - 0.95), Q0, V(0.62, 0.62, 0.42), col); K.box(M.pipe, x, 1.0, pumpZ - 0.95, 0.7, 0.3, 0.5, 0, col);
      K.put('cone', M.pipe, V(x, 1.45, pumpZ - 1.55), qd(V(0, 0, 1)), V(r * 1.3, 0.5, r * 1.3), col); flange(K, M, V(x, 1.45, pumpZ - 1.33), V(0, 0, 1), r * 0.9, col);
      line(K, M, [V(x, yH, hz), V(x, yH, hz + 1.4 + j * 0.3), V(x, 1.45, hz + 1.4 + j * 0.3), V(x, 1.45, pumpZ - 1.8)], r, col, 0, 2.6);
      valve(K, M, V(x, 1.45, pumpZ - 2.6), V(0, 0, 1), r, false, col);
      const sz = pumpZ - 4.6; K.seg(M.pipe, V(x, 1.45, sz), V(x, 0.55, sz), r * 1.9, col, 'pipe'); K.put('dome', M.pipe, V(x, 0.55, sz), qd(V(0, -1, 0)), V(r * 1.9, r * 1.2, r * 1.9), col); flange(K, M, V(x, 1.45 + r * 0.4, sz), UP, r * 1.7, col); K.cyl(M.steelDark, x, 1.45 + r * 0.95, sz, 0.05, 0.4);
      const dzz = dz0 + i * 0.7; flange(K, M, V(x, 2.05, pumpZ - 0.95), UP, r * 0.9, col); line(K, M, [V(x, 2.0, pumpZ - 0.95), V(x, 4.6, pumpZ - 0.95), V(x, 4.6, dzz), V(x, 5.4 + r, dzz)], r, col);
      K.seg(M.pipe, V(x, 2.45, pumpZ - 0.95), V(x, 2.85, pumpZ - 0.95), r * 1.3, col); flange(K, M, V(x, 2.45, pumpZ - 0.95), UP, r, col); flange(K, M, V(x, 2.85, pumpZ - 0.95), UP, r, col); K.box(M.pipe, x + r * 1.2, 2.65, pumpZ - 0.95, r * 0.6, r * 1.6, r * 1.6, 0, col);
      gauge(K, M, V(x, 2.25, pumpZ - 0.95 + r), V(0, 0, 1)); gauge(K, M, V(x, 1.45 + r, pumpZ - 2.0), UP);
      valve(K, M, V(x, 3.5, pumpZ - 0.95), V(0, 1, 0), r, true, col, { up: V(0, 0, -1) });
      K.box(M.steel, x + 1.5, 0.75, pumpZ - 2.6, 0.1, 1.5, 0.1); K.box(M.yellow, x + 1.5, 1.45, pumpZ - 2.6, 0.32, 0.42, 0.18); K.box(M.red, x + 1.5, 1.38, pumpZ - 2.68, 0.1, 0.1, 0.04);
    });
    line(K, M, [V(px0 + 2, 5.4 + laneR(c) * 0.8, dz0 + i * 0.7), V(px0 + pw - 2, 5.4 + laneR(c) * 0.8, dz0 + i * 0.7)], laneR(c) * 0.8, col);
  });
  for (let x = px0 + 2; x < px0 + pw; x += 6) { K.beam(M.steel, V(x, 5.25, dz0 - 0.6), V(x, 5.25, dz0 + prods.length * 0.7), 0.25); [dz0 - 0.6, dz0 + prods.length * 0.7].forEach(z => K.box(M.steel, x, 2.6, z, 0.25, 5.2, 0.25)); }
  building(K, M, extra, px0 + pw + 9, pz0 + 8, 12, 10, 5, { sign: 'MCC', windows: false });
  L.labels.push({ t: 'Pump station', s: `${prods.length * 2} pumps`, p: V(xb, 11, pz0 + pd / 2), cls: 'pl-area' });

  // filling shed (mapped canopy): a product rack along its back, bays across it, loading arms, trucks
  const sh = (t.shedGeo && t.shedGeo[0]) || [xb - 140, fenceS + 140, 150, 24, 0, t.truck || 10], [gx, gz, gl, gw, gang, nb] = sh;
  const g = new THREE.Matrix4().compose(V(gx, 0, gz), qy(-gang * Math.PI / 180), V(1, 1, 1)); K.frame = g;
  const pitch = gl / nb, hc = 8.5;
  K.box(M.conc, 0, 0.1, 0, gl + 8, 0.2, gw + 12);
  for (let i = 0; i <= nb; i++) { const x = -gl / 2 + i * pitch; [-1, 1].forEach(s => K.box(M.steel, x, hc / 2, s * (gw / 2 - 0.5), 0.45, hc, 0.45));
    K.beam(M.steel, V(x, hc, -gw / 2), V(x, hc, gw / 2), 0.4); for (let k = 0; k < 6; k++) { const z0 = -gw / 2 + k * gw / 6, z1 = z0 + gw / 6; K.beam(M.steel, V(x, hc + 1.4, z0), V(x, hc + 1.4, z1), 0.18); K.beam(M.steel, V(x, hc, z0), V(x, hc + 1.4, (z0 + z1) / 2), 0.1); K.beam(M.steel, V(x, hc + 1.4, (z0 + z1) / 2), V(x, hc, z1), 0.1); } }
  for (let z = -gw / 2; z <= gw / 2 + 0.01; z += 2.4) K.box(M.steel, 0, hc + 1.5, z, gl, 0.15, 0.12);
  K.box(M.roofDeck, 0, hc + 1.65, 0, gl + 2, 0.12, gw + 3); K.box(M.red, 0, hc + 1.1, gw / 2 + 1.5, gl + 2, 1.1, 0.12); K.box(M.red, 0, hc + 1.1, -gw / 2 - 1.5, gl + 2, 1.1, 0.12);
  // product rack along the back of the canopy, one drop per bay
  for (let x = -gl / 2; x <= gl / 2; x += 6) { K.box(M.steel, x, 3.4, -gw / 2 - 3.5, 0.3, 6.8, 0.3); K.beam(M.steel, V(x, 6.0, -gw / 2 - 4.6), V(x, 6.0, -gw / 2 - 2.4), 0.25); }
  prods.forEach((c, i) => line(K, M, [V(-gl / 2 - 4, 6.2 + laneR(c) * 0.7, -gw / 2 - 4.4 + i * 0.32), V(gl / 2, 6.2 + laneR(c) * 0.7, -gw / 2 - 4.4 + i * 0.32)], laneR(c) * 0.7, colorOf(c)));
  line(K, M, [V(-gl / 2 - 4, 7.3, -gw / 2 - 3.2), V(gl / 2, 7.3, -gw / 2 - 3.2)], 0.28, util[2][2]);
  K.frame = null;
  const feedX = (i, y) => new THREE.Vector3(gl / 2, y, -gw / 2 - 4.4 + i * 0.32).applyMatrix4(g), e0 = feedX(0, 0), fxc = e0.x + 10, nP = prods.length;
  prods.forEach((c, i) => { const r = laneR(c) * 0.7, y = 5.4 + laneR(c) * 0.8, E = feedX(i, 6.2 + r), xc = fxc + i * 0.7;
    line(K, M, [V(px0 + 2, y, dz0 + i * 0.7), V(xc, y, dz0 + i * 0.7), V(xc, y, E.z), V(E.x + 2, y, E.z), V(E.x, E.y, E.z)], r, colorOf(c)); });
  rack(K, M, { a: fxc - 2, b: px0, c: dz0 + nP * 0.35, w: 5, y1: 5.4, along: 'x' });
  rack(K, M, { a: dz0 + nP * 0.7 + 3, b: e0.z, c: fxc + nP * 0.35, w: 5, y1: 5.4, along: 'z' });
  K.frame = g;
  const tCols = [0xf4f4f1, 0xe9edf0, 0xf4f4f1, 0xd9dee2];
  for (let i = 0; i < nb; i++) {
    const x = -gl / 2 + (i + 0.5) * pitch, ix = x - pitch / 2 + 0.9, c = prods[i % prods.length], col = colorOf(c);
    K.box(M.conc, ix, 0.3, 0, 1.4, 0.6, gw - 3); [-1, 1].forEach(s => K.box(M.yellow, ix, 0.75, s * (gw / 2 - 2), 0.35, 0.9, 0.35));
    K.box(M.grate, ix, 4.0, 0, 1.3, 0.08, gw - 6); railRun(K, M, V(ix + 0.65, 4.05, -gw / 2 + 3), V(ix + 0.65, 4.05, gw / 2 - 3), 1.1, 2, false); railRun(K, M, V(ix - 0.65, 4.05, -gw / 2 + 3), V(ix - 0.65, 4.05, gw / 2 - 3), 1.1, 2, false);
    for (let k = 0; k < 5; k++) K.box(M.steel, ix, 2.0, -gw / 2 + 4 + k * (gw - 8) / 4, 0.18, 4.0, 0.18);
    stair(K, M, V(ix, 0.6, gw / 2 - 0.6), V(ix, 4.0, gw / 2 - 4.6), 0.8);
    K.box(M.steelDark, ix, 1.4, -gw / 2 + 2.2, 1.0, 1.6, 0.8); K.box(M.glass, ix, 1.6, -gw / 2 + 2.62, 0.6, 0.4, 0.02);
    for (let a = 0; a < 3; a++) { // per arm: drop from the header, meter run on the island, riser back up to the arm; white lines with product bands
      const az = -4.6 + a * 4, zu = az + 1.5, xd = ix - 0.38, xu = ix + 0.2, hz2 = -gw / 2 - 4.4 + (i % prods.length) * 0.32, top = V(xu, 5.3, zu), rr = 0.09;
      line(K, M, [V(xu, 6.2, hz2), V(xu, 6.2, az), V(xd, 6.2, az), V(xd, 1.05, az), V(xd, 1.05, zu), V(xd, 5.3, zu), top], rr, null, 0);
      [az, zu].forEach(zz => { K.seg(M.pipe, V(xd, 2.1, zz), V(xd, 2.7, zz), rr * 1.12, col); K.seg(M.rubber, V(xd, 2.75, zz), V(xd, 2.95, zz), rr * 1.12); K.seg(M.yellow, V(xd, 3.0, zz), V(xd, 3.3, zz), rr * 1.12); flange(K, M, V(xd, 1.6, zz), UP, rr); });
      K.seg(M.steelDark, V(xd, 1.05, az + 0.35), V(xd, 1.05, az + 0.85), 0.15); K.box(M.steelDark, xd, 1.3, az + 0.6, 0.24, 0.22, 0.24); flange(K, M, V(xd, 1.05, az + 0.33), V(0, 0, 1), rr); flange(K, M, V(xd, 1.05, az + 0.87), V(0, 0, 1), rr);
      K.cyl(M.pipe, xd, 1.45, az + 1.1, 0.11, 0.5); K.cyl(M.steelDark, xd, 1.72, az + 1.1, 0.14, 0.05, null, 'disc');
      valve(K, M, V(xd, 2.0 - 0.3, zu), UP, rr, true, null, { up: V(1, 0, 0) }); valve(K, M, V(xd, 4.65, zu), UP, rr, false, null, { up: V(1, 0, 0) });
      K.seg(M.steel, top, V(ix + 2.2, 5.0, zu), 0.07); K.seg(M.steel, V(ix + 2.2, 5.0, zu), V(ix + 2.6, 3.6, zu), 0.06); K.put('sph', M.steelDark, top.clone(), Q0, V(0.14, 0.14, 0.14)); K.box(M.steelDark, xu - 0.55, 5.6, zu, 0.38, 0.42, 0.38); K.seg(M.steel, top, V(xu - 0.55, 5.6, zu), 0.04); }
    K.box(M.lamp, x, hc - 0.15, 0, 0.35, 0.08, gw - 4);
    if (i % 4 !== 3) truck(K, M, ix + 3.4, 0.2, 0, new THREE.Color(tCols[i % 4]));
  }
  K.frame = null;
  const shedC = V(gx, 0, gz); L.shedLamps = [0, 1, 2, 3].map(k => V(-gl / 2 + (k + 0.5) * gl / 4, hc - 0.6, 0).applyMatrix4(g));
  L.labels.push({ t: 'Filling shed', s: `${nb} loading bays`, p: V(gx, hc + 5, gz), cls: 'pl-area' });
  // the truck yard and parking beside the shed
  const yx0 = gx - gl / 2 - 120, yz = gz;
  K.box(M.asphalt, (gx + yx0) / 2, 0.1, yz, gl / 2 + 120 + gl / 2 + 30, 0.05, gw + 46);
  for (let i = 0; i < 12; i++) { const x = yx0 + 8 + i * 6.5; K.box(M.marking, x, 0.135, yz - gw / 2 - 12, 0.15, 0.01, 18); if (i % 3 !== 1 && i < 11) truck(K, M, x + 3.25, yz - gw / 2 - 12, i % 2 ? 0 : Math.PI, new THREE.Color(tCols[i % 4])); }
  K.box(M.asphalt, xb - 26, 0.1, (fenceS + 14 + gz) / 2, 9, 0.05, gz - fenceS - 14);

  // vapour recovery unit beside the shed: two carbon beds, an absorber column, separator and vacuum pumps
  const vx = gx + gl / 2 + 26, vz = gz - 4;
  K.box(M.gravel, vx, 0.12, vz, 30, 0.25, 24); [[vx, vz - 12, 30, 0.25], [vx, vz + 12, 30, 0.25], [vx - 15, vz, 0.25, 24], [vx + 15, vz, 0.25, 24]].forEach(([x, z, w, d]) => K.box(M.conc, x, 0.3, z, w, 0.36, d));
  vVessel(K, M, extra, vx - 8, vz - 5, 3.4, 9, { plats: [11.4], ang: Math.PI, top: true });
  vVessel(K, M, extra, vx + 0, vz - 5, 3.4, 9, { plats: [11.4], ang: Math.PI, top: true });
  vVessel(K, M, extra, vx + 9, vz - 3, 1.8, 15, { skirt: 2.5, plats: [7.5, 13.5, 17.5], ang: Math.PI * 0.75 });
  hVessel(K, M, vx - 4, 1.6, vz + 6, 1.8, 6, 0); hVessel(K, M, vx + 7, 1.4, vz + 7, 1.4, 4, 0, M.vessel);
  [-9, -6].forEach(x => { K.box(M.steelDark, vx + x, 0.6, vz + 7.5, 2.2, 0.6, 1.4); K.seg(M.motor, V(vx + x - 0.9, 1.4, vz + 7.5), V(vx + x + 0.7, 1.4, vz + 7.5), 0.45, null, 'pipe'); });
  line(K, M, [V(gx + gl / 2, 7.3, gz - gw / 2 - 3.2), V(vx - 8, 7.3, vz - 9), V(vx - 8, 11.4 + 0.9, vz - 9)], 0.28, util[2][2]);
  line(K, M, [V(vx - 8, 4, vz - 3.1), V(vx - 8, 4, vz + 1), V(vx + 0, 4, vz + 1), V(vx + 0, 4, vz - 3.1)], 0.2, util[2][2]);
  [vx - 8, vx].forEach((x, k) => { valve(K, M, V(x, 4, vz - 1.2), V(0, 0, 1), 0.2, true, util[2][2], { up: V(k ? 1 : -1, 0, 0) });
    line(K, M, [V(x, 2.6, vz - 3.3), V(x, 2.6, vz + 2.4), V(x, 1.4, vz + 2.4), V(vx - 9 + k * 3, 1.4, vz + 2.4), V(vx - 9 + k * 3, 1.4, vz + 6.6)], 0.16, new THREE.Color(0x9aa3ab), 0, 2.4);
    valve(K, M, V(x, 2.6, vz + 0.4), V(0, 0, 1), 0.16, true, new THREE.Color(0x9aa3ab), { up: V(k ? 1 : -1, 0, 0) }); });
  line(K, M, [V(vx - 6, 1.4, vz + 7.5), V(vx - 6, 1.4, vz + 9.5), V(vx + 9, 1.4, vz + 9.5), V(vx + 9, 6, vz + 9.5), V(vx + 9, 6, vz - 2.1)], 0.16, util[2][2], 0, 3);
  [[vx - 9, vz + 6.3], [vx - 6, vz + 6.3]].forEach(([x, z]) => { flange(K, M, V(x, 1.4, z), V(0, 0, 1), 0.16); gauge(K, M, V(x, 1.56, z - 0.6), UP); });
  building(K, M, extra, vx + 10, vz - 8.4, 6, 4, 3, { sign: 'VRU', windows: false }); K.box(M.steelDark, vx + 6.6, 0.9, vz + 4, 0.8, 1.6, 0.4); K.box(M.red, vx + 6.6, 1.3, vz + 3.78, 0.12, 0.12, 0.04);
  line(K, M, [V(vx + 9, 16, vz - 2.1), V(vx + 9, 16, vz + 2), V(vx + 9, 2, vz + 2), V(vx + 7, 2, vz + 7)], 0.12, new THREE.Color(0xd9b24a));
  L.labels.push({ t: 'Vapour recovery', s: 'carbon beds · absorber', p: V(vx, 22, vz), cls: 'pl-area' });

  // fire water: two tanks, the fire pump house, foam concentrate, and the ring main along the road
  const fx = px0 + pw + 52, fz = fenceS + 46;
  if (fx + 45 > sx1) K.box(M.yard, (sx1 - 2 + fx + 45) / 2, 0.03, (sz0 + sz1) / 2, fx + 45 - sx1 + 2, 0.06, sz1 - sz0);
  [[fx - 16, fz], [fx + 12, fz]].forEach(([x, z], i) => { const T = { x, z, r: 10, H: 12, face: -1, ifr: false, color: M.red.color, pr: 0.25 }; tank(K, M, T, {}); L.labels.push({ t: `Fire water ${i + 1}`, p: V(x, 17, z), cls: 'pl-eq' }); });
  building(K, M, extra, fx - 2, fz + 22, 22, 10, 6, { sign: 'FIRE PUMP HOUSE', mat: M.wall2 });
  hVessel(K, M, fx + 18, 1.8, fz + 22, 2.4, 7, 0, M.red);
  const fmZ = roadZ1 + 0.4, fmX = X1 + 12;
  line(K, M, [V(fx - 2, 0.45, fz + 16.5), V(fx - 2, 0.45, fenceS + 5), V(fmX, 0.45, fenceS + 5), V(fmX, 0.45, fmZ), V(X0, 0.45, fmZ)], 0.22, M.red.color);
  for (let x = X0 + 10; x < X1; x += 42) { K.cyl(M.red, x, 0.6, fmZ - 0.7, 0.16, 1.2); K.sph(M.red, V(x, 1.25, fmZ - 0.7), 0.2); K.seg(M.red, V(x, 0.45, fmZ - 0.7), V(x, 0.45, fmZ), 0.08);
    K.cyl(M.red, x + 21, 1.0, fmZ - 0.7, 0.12, 2.0); K.seg(M.red, V(x + 21, 2.0, fmZ - 0.7), V(x + 21.6, 2.5, fmZ - 1.6), 0.09); }
  L.labels.push({ t: 'Fire protection', s: 'water tanks · pumps · foam', p: V(fx, 24, fz + 10), cls: 'pl-area' });

  // pipeline receipt at the east end of the rack: pig traps, kicker lines and their valves
  const ex = X1 - 4, ez = rz;
  K.box(M.conc, ex, 0.12, ez + 18, 16, 0.25, 22);
  [0, 1].forEach(i => { const z = ez + 12 + i * 8, col = colorOf(i ? 'B0' : 'R92'); hVessel(K, M, ex, 1.6, z, 1.1, 7, 0, M.vessel);
    K.seg(M.yellow, V(ex - 3.95, 1.6, z), V(ex - 4.1, 1.6, z), 0.62, null, 'disc'); line(K, M, [V(ex + 3.8, 1.6, z), V(ex + 9, 1.6, z), V(ex + 9, 1.1, z), V(ex + 38, 1.1, z), V(ex + 38, -0.5, z)], 0.3, col, 0, 3.5);
    flange(K, M, V(ex + 3.9, 1.6, z), V(1, 0, 0), 0.3, col); [12.5, 25.5, 35].forEach(dx => flange(K, M, V(ex + dx, 1.1, z), V(1, 0, 0), 0.3, col));
    valve(K, M, V(ex + 15.5, 1.1, z), V(1, 0, 0), 0.3, false, col, { wheel: M.steelDark }); valve(K, M, V(ex + 31, 1.1, z), V(1, 0, 0), 0.3, false, col, { wheel: M.steelDark });
    gauge(K, M, V(ex + 12, 1.1 + 0.3, z), UP); gauge(K, M, V(ex + 34, 1.1 + 0.3, z), UP); K.seg(M.steel, V(ex + 20, 1.1, z - 0.3), V(ex + 20, 0.3, z - 0.9), 0.02, null, 'cyl'); K.box(M.steelDark, ex + 20, 0.45, z - 1.0, 0.35, 0.5, 0.25);
    line(K, M, [V(ex + 6.5, 1.6, z), V(ex + 6.5, 3.2, z), V(ex - 1, 3.2, z), V(ex - 1, 3.2, rz + W / 2 + 0.6), V(ex - 1, y1 + 1.0, rz + W / 2 + 0.6), V(ex - 1, y1 + 1.0, laneZ(i ? lanes.indexOf('B0') : 0)), V(ex - 1, y1 + 0.5, laneZ(i ? lanes.indexOf('B0') : 0))], 0.22, col);
    valve(K, M, V(ex + 7.8, 1.6, z), V(1, 0, 0), 0.3, true, col); valve(K, M, V(ex - 1, 3.2, z - 3), V(0, 0, 1), 0.22, false, col); });
  { const z0 = ez + 12, z1 = ez + 20, c = colorOf('R92'); line(K, M, [V(ex + 23, 1.1, z0), V(ex + 23, 2.2, z0), V(ex + 23, 2.2, z1), V(ex + 23, 1.1, z1)], 0.22, c); valve(K, M, V(ex + 23, 2.2, (z0 + z1) / 2), V(0, 0, 1), 0.22, false, c, { wheel: M.steelDark });
    K.box(M.gravel, ex + 22, 0.1, ez + 16, 36, 0.2, 18); K.box(M.wall2, ex + 30, 1.3, ez + 8.6, 3, 2.6, 2.4); K.box(M.wall2, ex + 30, 2.7, ez + 8.6, 3.4, 0.15, 2.8); K.box(M.steelDark, ex + 29.4, 1.1, ez + 9.82, 0.9, 1.9, 0.05); for (let k = 0; k < 4; k++) K.box(M.steelDark, ex + 30.7, 1.5 + k * 0.18, ez + 9.82, 0.8, 0.06, 0.05); }
  L.labels.push({ t: 'Pipeline receipt', s: 'pig traps · valve manifold', p: V(ex + 10, 9, ez + 16), cls: 'pl-area' });

  // buildings: control and office block, laboratory, substation with transformers, generators, workshop
  const bx = X0 + 40, bz = fenceS + 40;
  building(K, M, extra, bx, bz, 42, 16, 8.2, { sign: 'CONTROL ROOM · OFFICE' });
  building(K, M, extra, bx + 36, bz + 2, 18, 12, 4.6, { sign: 'LABORATORY', mat: M.wall2 });
  building(K, M, extra, bx - 4, bz + 30, 22, 10, 5.5, { sign: 'SUBSTATION', windows: false });
  [0, 1, 2].forEach(i => { const x = bx - 12 + i * 8, z = bz + 42; K.box(M.conc, x, 0.2, z, 5, 0.4, 4); K.box(M.motor, x, 1.6, z, 2.4, 2.4, 1.8); for (let f = 0; f < 7; f++) K.box(M.motor, x - 1.2 + f * 0.4, 1.5, z + 1.15, 0.06, 1.9, 0.5); K.box(M.steelDark, x, 3.1, z, 0.4, 0.6, 0.4); });
  [0, 1].forEach(i => { K.box(M.wall2, bx + 22 + i * 4, 1.5, bz + 32, 2.6, 3, 12); K.cyl(M.steelDark, bx + 22 + i * 4, 3.8, bz + 28, 0.25, 1.8); });
  building(K, M, extra, bx + 42, bz + 32, 28, 18, 7, { sign: 'WORKSHOP · STORE', mat: M.wall2 });
  K.box(M.asphalt, bx + 15, 0.1, bz + 16, 90, 0.05, 8);
  L.labels.push({ t: 'Control room', s: 'office · laboratory', p: V(bx, 14, bz), cls: 'pl-area' });

  // fence on the tank farm boundary, lighting masts along the roads
  const O = F.S.o; for (let i = 0; i < O.length; i++) { const [ax, az] = O[i], [bx2, bz2] = O[(i + 1) % O.length], len = Math.hypot(bx2 - ax, bz2 - az), n = Math.ceil(len / 3);
    for (let j = 0; j < n; j++) { const f = j / n; K.cyl(M.galv, ax + (bx2 - ax) * f, 1.25, az + (bz2 - az) * f, 0.045, 2.5); }
    [0.15, 2.4].forEach(y => K.seg(M.galv, V(ax, y, az), V(bx2, y, bz2), 0.025)); K.box(M.mesh, (ax + bx2) / 2, 1.25, (az + bz2) / 2, len, 2.3, 0.02, -Math.atan2(bz2 - az, bx2 - ax)); }
  const mastAt = []; for (let x = X0 + 20; x < X1; x += 64) mastAt.push([x, roadZ1 + 2]);
  [[gx - gl / 2 - 30, gz - gw / 2 - 20], [gx + gl / 2 + 10, gz + gw / 2 + 12], [xb + 30, zP0 - 4], [fx - 30, fz - 4], [bx + 25, bz - 14]].forEach(p => mastAt.push(p));
  mastAt.forEach(([x, z], i) => { const h = 20; K.cyl(M.galv, x, h / 2, z, 0.22, h); K.box(M.galv, x, h, z, 2.6, 0.2, 0.3); [-0.9, 0, 0.9].forEach(dx => K.box(M.lamp, x + dx, h - 0.25, z, 0.7, 0.3, 0.5)); L.lamps.push(V(x, h - 0.4, z)); });

  // a tree belt round the site, a gatehouse with its barrier, kerbs and a drain along the main road
  { let sd = 11; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, ax0 = sx0 - 22, ax1 = Math.max(sx1, fx + 45) + 22, az0 = sz0 - 22, az1 = sz1 + 22;
    const tree = (x, z) => { const s2 = 0.75 + rnd() * 0.6; K.cyl(M.trunk, x, 1.6 * s2, z, 0.2 * s2, 3.2 * s2); K.sph(M.tree, V(x, 4.6 * s2, z), 2.6 * s2, null, 3.0 * s2); K.sph(M.tree, V(x + 0.9 * s2, 5.8 * s2, z - 0.5 * s2), 1.8 * s2); };
    for (let x = ax0; x <= ax1; x += 9) [az0, az0 - 8, az1, az1 + 8].forEach(z => tree(x + rnd() * 5, z + rnd() * 4));
    for (let z = az0; z <= az1; z += 9) [ax0, ax0 - 8, ax1, ax1 + 8].forEach(x => tree(x + rnd() * 4, z + rnd() * 5)); }
  building(K, M, extra, sx0 + 16, fenceS + 2.5, 6, 4, 3.2, { sign: 'GATE' }); for (let k = 0; k < 8; k++) K.box(k % 2 ? M.white : M.red, sx0 + 21 + k * 0.7, 1.05, fenceS + 6.5, 0.7, 0.12, 0.12); K.box(M.steelDark, sx0 + 20.6, 0.55, fenceS + 6.5, 0.35, 1.1, 0.35);
  [fenceS + 5.3, fenceS + 14.7].forEach(z => { K.box(M.conc, (sx0 + sx1) / 2 + 40, 0.12, z, sx1 - sx0 + 60, 0.2, 0.25); }); K.box(M.concDark, (sx0 + sx1) / 2 + 40, 0.07, fenceS + 4.6, sx1 - sx0 + 60, 0.05, 0.6);
  K.finish(root, !lite);
  // tank numbers painted on the shell, facing the rack road
  tanks.forEach(T => { const th = Math.min(1.1, 14 / T.r), tex = textTex([{ t: T.id, s: 96 }, { t: D.prod(T.code).short || T.code, s: 46, w: 500 }], { w: 512, h: 200 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(T.r + 0.04, T.r + 0.04, Math.min(4, T.H * 0.3), 24, 1, true, (T.face > 0 ? 0 : Math.PI) - th / 2, th), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(T.x, 0.5 + T.H * 0.55, T.z); extra.add(m); });
  // camera stops
  const cx = (X0 + X1) / 2, span = X1 - X0;
  const FT = row0.slice().sort((p, q) => Math.abs(p.x - cx + 120) - Math.abs(q.x - cx + 120))[0];
  Object.assign(L.views, {
    overview: { pos: V(cx - span * 0.32, span * 0.5, gz + span * 0.62), look: V(cx + 30, 0, (rz + gz) / 2 + 10) },
    farm: { pos: V(FT.x + FT.r * 1.5, FT.H + 9, rz + 13), look: V(FT.x - 6, FT.H * 0.4, FT.z + FT.r * 0.25) },
    rack: { pos: V(X0 + 14, 24, roadZ1 - 4), look: V(X0 + 120, 5, rz - 2) },
    pumps: { pos: V(xb + 16, 9, pz0 - 5), look: V(xb - 8, 1.0, pz0 + 12) },
    shed: { pos: V(gx + 34, 7.5, gz + gw / 2 + 17), look: V(gx - 6, 3.2, gz - 3) },
    vru: { pos: V(vx + 34, 22, vz + 32), look: V(vx, 7, vz) },
    fire: { pos: V(fx + 50, 34, fz + 60), look: V(fx, 5, fz + 8) },
    receipt: { pos: V(ex + 46, 13, ez + 38), look: V(ex + 12, 1, ez + 15) },
  });
  L.geo = { X0, X1, rz, W, y1, y2, wall0, wall1, roadZ0, roadZ1, fenceS, sx0, sx1, sz0, sz1, xb, pz0, pw, px0, pd, fx, fz, vx, vz, gx, gz, gl, gw, gang, bx, bz, ex, ez, zN, zS };
  Object.assign(L, { root, M, X0, X1, rz, fenceS, shedC, span, center: V(cx, 0, (sz0 + sz1) / 2), extent: Math.max(span, sz1 - sz0) });
  return L;
}

// ── the viewer ──
const VIEWS = [['overview', 'Overview'], ['farm', 'Tank farm'], ['rack', 'Pipe rack'], ['pumps', 'Pump station'], ['shed', 'Filling shed'], ['vru', 'Vapour recovery'], ['fire', 'Fire protection'], ['receipt', 'Pipeline receipt']];
const TIMES = [['morning', 'Morning', 28, 250], ['midday', 'Midday', 68, 205], ['evening', 'Evening', 6, 285], ['night', 'Night', -24, 285]];
export function openPlant(host, { D, termId, reduced }) {
  const t = D.term(termId); if (!t || !t.fit) throw new Error('No mapped site for ' + termId);
  const lite = document.documentElement.dataset.gfx === 'light';
  const cap = t.tanks.reduce((a, k) => a + k.nominal, 0), nf = new Intl.NumberFormat('en-US');
  host.innerHTML = `<div class="pl-stage"></div><div class="pl-labels" aria-hidden="true"></div>
    <header class="pl-head"><img src="assets/logo.png" alt=""><div><h1>${t.name}</h1><p>${t.area ? t.area + ' · ' : ''}${t.tanks.length} tanks · ${nf.format(cap)} kL · ${t.truck} loading bays</p></div></header>
    <nav class="pl-views" aria-label="Camera">${VIEWS.map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="false">${n}</button>`).join('')}</nav>
    <div class="pl-tools"><div class="pl-seg" role="group" aria-label="Time of day">${TIMES.map(([k, n]) => `<button type="button" data-t="${k}" aria-pressed="false">${n}</button>`).join('')}</div>
      <button type="button" class="pl-tog" data-tog="labels" aria-pressed="true">Labels</button><button type="button" class="pl-tog" data-tog="tour" aria-pressed="false">Tour</button></div>
    <p class="pl-hint">Drag to orbit · scroll to zoom · right-drag to pan</p>`;
  const stageEl = host.querySelector('.pl-stage'), labEl = host.querySelector('.pl-labels');
  const rend = new THREE.WebGLRenderer({ antialias: lite, powerPreference: lite ? 'low-power' : 'high-performance' });
  const dpr = Math.min(lite ? 1 : 1.5, devicePixelRatio || 1); rend.setPixelRatio(dpr); rend.setSize(stageEl.clientWidth || innerWidth, stageEl.clientHeight || innerHeight); stageEl.appendChild(rend.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, (stageEl.clientWidth || innerWidth) / (stageEl.clientHeight || innerHeight), 1, 7000);
  const P = buildPlant(D, t, { lite }); scene.add(P.root);
  const stage = createStage(rend, scene, { cam, lite, lat: t.lat, lon: t.lon, size: P.extent * 0.62, fog: 0.00042, shadowRes: 4096, aoRadius: 2.6 });
  if (lite) { scene.background = new THREE.Color(0x9fb3c6); scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x6b6150, 1.6)); const k = new THREE.DirectionalLight(0xffffff, 2.2); k.position.set(-300, 500, 300); scene.add(k); rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = 0.9; }
  else { P.lamps.forEach((p, i) => { if (i % 2 === 0 || i >= P.lamps.length - 5) stage.addLamp(p, V(p.x, 0, p.z + 8), { intensity: 900, dist: 140, angle: 0.95, glow: P.M.lamp, color: 0xffe9c8 }); }); P.shedLamps.forEach(p => stage.addLamp(p, V(p.x, 0, p.z), { intensity: 520, dist: 46, angle: 1.25, color: 0xfff1dc })); rend.shadowMap.autoUpdate = false; }
  const ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.maxPolarAngle = Math.PI * 0.48; ctl.minDistance = 8; ctl.maxDistance = P.extent * 1.6; ctl.screenSpacePanning = false;
  // labels
  const labs = P.labels.map(Lb => { const el = document.createElement('div'); el.className = 'pl-lab ' + (Lb.cls || ''); el.innerHTML = `<b>${Lb.t}</b>${Lb.s ? `<span>${Lb.s}</span>` : ''}`; labEl.appendChild(el); return { ...Lb, el }; });
  let showLabels = true, fly = null, tour = null, cur = 'overview', timeK = 'morning', raf = 0, frame = 0, dirty = 2; // the scene is still: draw only when the view or the light changes
  const setTime = k => { timeK = k; dirty = 2; const T = TIMES.find(x => x[0] === k); if (!lite) { stage.setSun(T[2], T[3]); rend.shadowMap.needsUpdate = true; } host.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === k))); host.dataset.time = k; };
  const go = (k, ms = 1600) => { const v = P.views[k]; if (!v) return; cur = k; dirty = 2; host.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === k)));
    if (reduced || ms === 0) { cam.position.copy(v.pos); ctl.target.copy(v.look); fly = null; return; }
    fly = { p0: cam.position.clone(), t0: ctl.target.clone(), p1: v.pos, t1: v.look, s: performance.now(), ms }; };
  const stopTour = () => { if (tour) { clearInterval(tour); tour = null; host.querySelector('[data-tog="tour"]').setAttribute('aria-pressed', 'false'); } };
  host.querySelector('.pl-views').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { stopTour(); go(b.dataset.v); } });
  host.querySelector('.pl-seg').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) setTime(b.dataset.t); });
  host.querySelectorAll('.pl-tog').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.tog === 'labels') { dirty = 1; showLabels = !showLabels; b.setAttribute('aria-pressed', String(showLabels)); labEl.style.display = showLabels ? '' : 'none'; }
    else if (tour) stopTour(); else { b.setAttribute('aria-pressed', 'true'); const ks = VIEWS.map(v => v[0]); let i = ks.indexOf(cur); tour = setInterval(() => { i = (i + 1) % ks.length; go(ks[i], 3200); }, 7000); go(ks[(i = (i + 1) % ks.length)], 3200); }
  }));
  ctl.addEventListener('start', () => { fly = null; stopTour(); });
  const onKey = e => { if (e.target.closest && e.target.closest('input,textarea')) return; const ks = VIEWS.map(v => v[0]), i = ks.indexOf(cur); if (e.key === 'ArrowRight') { stopTour(); go(ks[(i + 1) % ks.length]); } if (e.key === 'ArrowLeft') { stopTour(); go(ks[(i - 1 + ks.length) % ks.length]); } };
  addEventListener('keydown', onKey);
  const onResize = () => { dirty = 2; const w = stageEl.clientWidth || innerWidth, h = stageEl.clientHeight || innerHeight; rend.setSize(w, h); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 55 : 38; cam.updateProjectionMatrix(); stage.resize(w, h); };
  addEventListener('resize', onResize); onResize();
  const v = new THREE.Vector3(), ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const loop = () => {
    raf = requestAnimationFrame(loop); frame++;
    if (fly) { const f = Math.min(1, (performance.now() - fly.s) / fly.ms), e = ease(f); cam.position.lerpVectors(fly.p0, fly.p1, e); ctl.target.lerpVectors(fly.t0, fly.t1, e); if (f >= 1) fly = null; }
    const moved = ctl.update(); if (!moved && !fly && !dirty) return; if (dirty) dirty--; stage.render();
    if (showLabels) { const r = rend.domElement.getBoundingClientRect(), d0 = cam.position.distanceTo(ctl.target), placed = [];
      labs.forEach(L => { L.d = cam.position.distanceToSquared(L.p) * (L.cls === 'pl-area' ? 0.05 : 1); }); labs.sort((a, b) => a.d - b.d);
      labs.forEach(L => { v.copy(L.p).project(cam); const dist = cam.position.distanceTo(L.p), far = L.cls === 'pl-tank' ? d0 > 520 || dist > 380 : L.cls === 'pl-bund' ? dist > 160 : L.cls === 'pl-eq' ? dist > 400 : dist > 1800;
        const sy = (1 - v.y) / 2 * r.height; if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.97 || sy < 110 || sy > r.height - (r.width < 900 ? 130 : 80) || far) { L.el.style.display = 'none'; return; }
        const sx = (v.x + 1) / 2 * r.width; if (!L.w) { L.el.style.display = ''; L.w = L.el.offsetWidth || 60; L.h = L.el.offsetHeight || 30; }
        const box = [sx - L.w / 2 - 3, sy - L.h - 3, sx + L.w / 2 + 3, sy + 3]; if (placed.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) { L.el.style.display = 'none'; return; } placed.push(box);
        L.el.style.display = ''; L.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`; }); }
  };
  setTime('morning'); go('overview', 0); loop();
  host.classList.add('pl-ready');
  return { go, setTime, close() { cancelAnimationFrame(raf); stopTour(); removeEventListener('keydown', onKey); removeEventListener('resize', onResize); ctl.dispose(); stage.dispose(); rend.dispose(); host.innerHTML = ''; }, scene, cam, stage, P };
}
