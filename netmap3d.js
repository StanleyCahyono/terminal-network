// 3D network map of the Network page: the archipelago as low extruded land on a dark sea, every terminal as a small
// cluster of tanks (fill in the accent blue), the ships alongside and at anchor, pipelines and coastal tanker lanes.
// Coastlines: geo/indonesia.json (Natural Earth via world-atlas, built by tools/build-geo.cjs).
// Everything shown comes from data.js (TERMINALS, TRANSFERS, tsum, networkFlow); labels are HTML so they stay crisp.
// Light graphics (data-gfx="light"): no antialiasing or shadows, 1x resolution, ~30 fps, no animated wakes.
// Reduced motion (data-motion="off" or the OS setting): nothing animates; frames are drawn only when something changes.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

// ── projection: equirectangular around the middle of the archipelago, one unit per degree of latitude ──
const LON0 = 117.5, LAT0 = -2.5, COS0 = Math.cos(LAT0 * Math.PI / 180);
const px = lon => (lon - LON0) * COS0, pz = lat => -(lat - LAT0);
const V = (lon, lat, y = 0) => new THREE.Vector3(px(lon), y, pz(lat));
const FIT = { lon0: 94.9, lon1: 138.6, lat0: -10.4, lat1: 5.8 }; // the box the camera fits on open and on Reset view
const LAND_H = 0.05; // extrusion of the land
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const nf = v => v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let CVS;
function cssColor(c, fallback = '#888888') { // any CSS colour (oklch included) → THREE.Color
  try { if (!CVS) { CVS = document.createElement('canvas'); CVS.width = CVS.height = 1; } const x = CVS.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = fallback; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); } catch (e) { return new THREE.Color(fallback); }
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

// ── places that are not terminals but anchor a pipeline (from the terminals' own pipeIn text) ──
const PLACES = { BENOA: [115.214, -8.745, 'Benoa port'], PLABU: [98.94, 3.74, 'Pantai Labu mooring'], SMG: [110.42, -6.95, 'Semarang'] };
// pipelines named in data.js: BLG.pipeOut 'Pipeline to AFT Soekarno-Hatta' (= CGK 'from the coastal receiving terminal'),
// JUA 'Pipeline from IT Surabaya', DPS 'from Benoa port', KNO 'from the Pantai Labu tanker mooring', BOY 'Pipeline receipt'
// (fed from Semarang). [from, to, the terminal whose live transfers light it]
const PIPES = [['BLG', 'CGK', 'CGK'], ['SBY', 'JUA', 'JUA'], ['BENOA', 'DPS', 'DPS'], ['PLABU', 'KNO', 'KNO'], ['SMG', 'BOY', 'BOY']];
// coastal tanker lanes (indicative): strategic storage at Pulau Sambu feeds Sumatra and Jakarta; Java feeds the east
const LANES = [['SMB', 'PLM'], ['SMB', 'PLJ'], ['SMB', 'PNJ'], ['SMB', 'PLABU'], ['PLM', 'SBY'], ['SBY', 'BENOA'], ['SBY', 'UPG'], ['UPG', 'BIK'], ['BLG', 'SBY']];

// ── palette per theme ──
function palette(theme, host) {
  const cs = getComputedStyle(host), tok = (n, f) => (cs.getPropertyValue(n) || '').trim() || f;
  const dark = theme !== 'light';
  return dark
    ? { dark, bg: cssColor(tok('--surf', '#141619')), sea: new THREE.Color(0x0b0e12), seaEdge: cssColor(tok('--surf', '#141619')), grid: 0x161a1f, land: 0x2e333a, landSide: 0x15171b, near: 0x1c1f24, nearSide: 0x111316, coast: 0x4b525b, nearCoast: 0x2c3036, pad: 0x3a3f47, shell: 0x8f96a0, roof: 0x5d636c, leader: 0x5b6169, struct: 0x6b727c, lane: 0x7b828c, hull: 0x6b727c, deck: 0xe6e8eb, acc: cssColor(tok('--acc', '#5f87f2')), warn: cssColor(tok('--warn', '#f2a43a')), envI: 0.32, hemi: 0.9, key: 1.9, exp: 1.05 }
    : { dark, bg: cssColor(tok('--surf', '#ffffff')), sea: new THREE.Color(0xd2d9e1), seaEdge: cssColor(tok('--surf', '#ffffff')), grid: 0xb7c0ca, land: 0xffffff, landSide: 0xa3a9b1, near: 0xe4e7eb, nearSide: 0xb4bac2, coast: 0x8c949e, nearCoast: 0xa9b0b8, pad: 0xc4c8ce, shell: 0x9ba1a9, roof: 0x7d838b, leader: 0x8c929a, struct: 0x8c929a, lane: 0x6d737b, hull: 0x3a4048, deck: 0xffffff, acc: cssColor(tok('--acc', '#3e6ae1')), warn: cssColor(tok('--warn', '#e38b00')), envI: 0.7, hemi: 1.35, key: 2.1, exp: 1.12 };
}

// ── coastline file: fetched once per page, decoded to lon/lat rings ──
let GEO = null;
function loadGeo() {
  if (!GEO) GEO = fetch(new URL('./geo/indonesia.json', import.meta.url).href).then(r => { if (!r.ok) throw new Error('geo ' + r.status); return r.json(); }).then(doc => {
    const u = doc.unit || 0.01;
    const countries = doc.countries.map(c => ({ ...c, polys: c.polys.map(p => p.map(f => { const pts = []; let x = 0, y = 0; for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; pts.push([x * u, y * u]); } return pts; })) }));
    // polygon index with bounding boxes for the point-in-land test that places ships at sea
    const idx = []; countries.forEach(c => c.polys.forEach(p => { let a = 1e9, b = 1e9, cc = -1e9, d = -1e9; p[0].forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); cc = Math.max(cc, x); d = Math.max(d, y); }); idx.push({ p, box: [a, b, cc, d] }); }));
    return { countries, idx };
  });
  return GEO;
}
function inRing(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function onLand(G, lon, lat) { for (const { p, box } of G.idx) { if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue; if (inRing(p[0], lon, lat) && !p.slice(1).some(h => inRing(h, lon, lat))) return true; } return false; }

// moving pulses for product flowing through a pipe or a hose
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 8; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.4, 'rgba(255,255,255,.95)'); g.addColorStop(0.6, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 8); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function seaTexture(P) { // radial: open sea in the middle, fading into the panel colour at the edges
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  const g = x.createRadialGradient(256, 256, 40, 256, 256, 256); g.addColorStop(0, '#' + P.sea.getHexString()); g.addColorStop(0.55, '#' + P.sea.getHexString()); g.addColorStop(1, '#' + P.seaEdge.getHexString());
  x.fillStyle = g; x.fillRect(0, 0, 512, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const CSS = `
.nm3d{position:absolute;inset:0;overflow:hidden;touch-action:none}
.nm3d canvas{display:block;width:100%!important;height:100%!important;outline:none}
.nm3d-labs{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.nm3d-lab{position:absolute;left:0;top:0;display:flex;align-items:baseline;gap:6px;padding:3px 8px 3px 7px;border-radius:7px;background:var(--nm-chip);color:var(--ink);font-size:11.5px;line-height:1.25;white-space:nowrap;pointer-events:auto;cursor:pointer;box-shadow:0 0 0 1px var(--nm-chipLine);transition:opacity .25s ease;will-change:transform}
.nm3d-lab b{font-weight:500}
.nm3d-lab span{color:var(--ink3);font-variant-numeric:tabular-nums}
.nm3d-lab[data-on="true"]{box-shadow:0 0 0 1.5px var(--acc);z-index:2}
.nm3d-lab[data-on="true"] span{color:var(--ink)}
.nm3d-lab i{display:none;font-style:normal;color:var(--ink3);font-variant-numeric:tabular-nums}
.nm3d-lab[data-on="true"] i{display:inline}
.nm3d-lab[data-hide="true"]{opacity:0;pointer-events:none}
.nm3d-big .nm3d-lab{font-size:13px;padding:4px 10px 4px 9px;border-radius:9px}
.nm3d-msg{position:absolute;inset:0;display:grid;place-items:center;color:var(--ink3);font-size:13px;text-align:center;padding:20px}
.nm3d[data-theme="dark"]{--nm-chip:rgba(14,16,19,.78);--nm-chipLine:rgba(255,255,255,.08)}
.nm3d[data-theme="light"]{--nm-chip:rgba(255,255,255,.88);--nm-chipLine:rgba(23,26,32,.10)}
[data-gfx="light"] .nm3d-lab{transition:none}
`;

export function createNetMap(host, opts) { return new NetMap(host, opts); }

class NetMap {
  constructor(host, o) {
    this.host = host; this.D = o.D; this.theme = o.theme || 'dark'; this.onSelect = o.onSelect || (() => {});
    this.lite = (o.gfx || document.documentElement.dataset.gfx) === 'light';
    this.sel = o.selected || null; this.present = false; this.dirty = true; this.anims = []; this.disposables = [];
    if (!document.getElementById('nm3d-css')) { const st = document.createElement('style'); st.id = 'nm3d-css'; st.textContent = CSS; document.head.appendChild(st); }
    const root = this.root = document.createElement('div'); root.className = 'nm3d'; root.dataset.theme = this.theme;
    root.innerHTML = '<div class="nm3d-stage" style="position:absolute;inset:0"></div><div class="nm3d-labs" aria-hidden="true"></div>';
    host.appendChild(root);
    this.ready = loadGeo().then(G => { if (this.closed) return; this.G = G; this.build(); }).catch(e => { console.warn('network map unavailable', e); this.fail(); });
  }
  fail() { if (this.closed) return; this.root.innerHTML = '<div class="nm3d-msg">The 3D map needs WebGL, which this browser has turned off. Every figure is in the registry below.</div>'; }
  reducedMotion() { const r = this.host.closest('[data-motion]'); return (r && r.dataset.motion === 'off') || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // ── scene ──
  build() {
    const stage = this.root.querySelector('.nm3d-stage'), lite = this.lite, P = this.P = palette(this.theme, this.host);
    let rend;
    try { rend = this.rend = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: lite ? 'low-power' : 'high-performance' }); } catch (e) { console.warn('network map: no WebGL', e); return this.fail(); }
    this.dpr = Math.min(lite ? 1 : 1.5, window.devicePixelRatio || 1); rend.setPixelRatio(this.dpr);
    rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = P.exp;
    rend.shadowMap.enabled = !lite; rend.shadowMap.type = THREE.PCFSoftShadowMap; rend.shadowMap.autoUpdate = false;
    stage.appendChild(rend.domElement); rend.domElement.setAttribute('aria-label', 'Map of the terminal network'); rend.domElement.setAttribute('role', 'img');
    const sc = this.scene = new THREE.Scene(); sc.background = P.bg.clone();
    if (!lite) { const pm = new THREE.PMREMGenerator(rend); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = P.envI; pm.dispose(); }
    this.hemi = new THREE.HemisphereLight(0xffffff, P.dark ? 0x101215 : 0xb8bcc2, P.hemi * (lite ? 1.5 : 1)); sc.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xffffff, P.key); key.position.set(-12, 30, 18); key.castShadow = !lite; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -32, right: 32, top: 18, bottom: -18, near: 1, far: 80 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.01; sc.add(key);
    const rim = this.rim = new THREE.DirectionalLight(0x9fb6ff, P.dark ? 0.55 : 0.25); rim.position.set(20, 10, -30); sc.add(rim);
    const cam = this.cam = new THREE.PerspectiveCamera(30, 2, 0.5, 400);
    const ctl = this.ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.09; ctl.screenSpacePanning = false; ctl.zoomSpeed = 0.8; ctl.rotateSpeed = 0.55;
    ctl.minDistance = 3.5; ctl.minPolarAngle = 0.05; ctl.maxPolarAngle = 1.12; ctl.minAzimuthAngle = -0.95; ctl.maxAzimuthAngle = 0.95; ctl.autoRotate = false;
    ctl.addEventListener('change', () => { const t = ctl.target; t.x = clamp(t.x, px(FIT.lon0), px(FIT.lon1)); t.z = clamp(t.z, pz(FIT.lat1), pz(FIT.lat0)); t.y = 0; this.dirty = true; });
    ctl.addEventListener('start', () => { this.fly = null; });
    this.flowTex = stripeTexture(); this.disposables.push(this.flowTex);
    this.buildSea(); this.buildLand(); this.buildGrid();
    this.markers = new Map(); this.buildMarkers(); this.buildPipes(); this.buildLanes();
    this.shipGroup = new THREE.Group(); sc.add(this.shipGroup); this.shipKey = '';
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2(); this.hoverId = null;
    this.bindEvents(stage);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.host);
    this.io = new IntersectionObserver(es => { this.visible = es.some(e => e.isIntersecting); if (this.visible) this.start(); else this.stop(); }, { threshold: 0.01 }); this.io.observe(this.host);
    this.loop = this.loop.bind(this); this.ok = true;
    this.resize(); this.applyView(this.fitView()); this.update({}); rend.shadowMap.needsUpdate = true; this.dirty = true;
    if (this.visible !== false) this.start();
  }
  buildSea() {
    const P = this.P, tex = this.seaTex = seaTexture(P); this.disposables.push(tex);
    // the sea is drawn flat in its exact colour (no lighting), with a shadow-only layer over it in full graphics
    const sea = this.sea = new THREE.Mesh(new THREE.PlaneGeometry(150, 96), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(px(118), -0.003, pz(-2.5)); this.scene.add(sea);
    if (!this.lite) { const sh = this.seaShadow = new THREE.Mesh(new THREE.PlaneGeometry(150, 96), new THREE.ShadowMaterial({ opacity: P.dark ? 0.45 : 0.14 })); sh.rotation.x = -Math.PI / 2; sh.position.set(px(118), -0.001, pz(-2.5)); sh.receiveShadow = true; this.scene.add(sh); }
  }
  buildLand() {
    const P = this.P, main = [], near = [], lines = { main: [], near: [] };
    for (const c of this.G.countries) for (const poly of c.polys) {
      const sh = new THREE.Shape(poly[0].map(([lo, la]) => new THREE.Vector2(px(lo), la - LAT0)));
      poly.slice(1).forEach(h => sh.holes.push(new THREE.Path(h.map(([lo, la]) => new THREE.Vector2(px(lo), la - LAT0)))));
      (c.main ? main : near).push(sh);
      const L = c.main ? lines.main : lines.near;
      poly.forEach(r => { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; L.push(px(a[0]), LAND_H + 0.002, pz(a[1]), px(b[0]), LAND_H + 0.002, pz(b[1])); } });
    }
    const mk = (shapes, top, side, h) => { const g = new THREE.ExtrudeGeometry(shapes, { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ color: top, roughness: 0.9, metalness: 0.02 }), new THREE.MeshStandardMaterial({ color: side, roughness: 0.95, metalness: 0 })]); m.receiveShadow = !this.lite; this.scene.add(m); return m; };
    this.landMain = mk(main, P.land, P.landSide, LAND_H); this.landNear = mk(near, P.near, P.nearSide, LAND_H * 0.8);
    const ln = (arr, color, op) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op })); this.scene.add(l); return l; };
    this.coastMain = ln(lines.main, P.coast, 0.9); this.coastNear = ln(lines.near, P.nearCoast, 0.7);
  }
  buildGrid() { // faint graticule every 5 degrees
    const a = [];
    for (let lo = 90; lo <= 145; lo += 5) a.push(px(lo), 0.001, pz(-16), px(lo), 0.001, pz(12));
    for (let la = -15; la <= 10; la += 5) a.push(px(88), 0.001, pz(la), px(148), 0.001, pz(la));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.P.grid, transparent: true, opacity: 0.8 })); this.scene.add(this.grid);
  }

  // ── terminals: a pad with a cluster of short tanks; tank fill in the accent; positions spread apart where sites crowd ──
  buildMarkers() {
    const D = this.D, P = this.P, maxS = Math.max(...D.TERMINALS.map(t => t.tanks.reduce((a, k) => a + k.nominal, 0)));
    const items = D.TERMINALS.map(t => { const S = t.tanks.reduce((a, k) => a + k.nominal, 0), s = Math.sqrt(S / maxS); return { t, S, s, R: 0.26 + 0.42 * s, ax: px(t.lon), az: pz(t.lat), x: px(t.lon), z: pz(t.lat) }; });
    this.mat = { pad: new THREE.MeshStandardMaterial({ color: P.pad, roughness: 0.8, metalness: 0.1 }), shell: new THREE.MeshStandardMaterial({ color: P.shell, roughness: 0.42, metalness: 0.55 }), roof: new THREE.MeshStandardMaterial({ color: P.roof, roughness: 0.5, metalness: 0.5 }),
      fill: new THREE.MeshStandardMaterial({ color: P.acc, roughness: 0.38, metalness: 0.2, emissive: P.acc, emissiveIntensity: P.dark ? 0.16 : 0.04 }), ring: new THREE.MeshBasicMaterial({ color: P.acc, transparent: true, opacity: 0.95, depthWrite: false }), warn: new THREE.MeshBasicMaterial({ color: P.warn, transparent: true, opacity: 0.9, depthWrite: false }),
      leader: new THREE.LineBasicMaterial({ color: P.leader, transparent: true, opacity: 0.8 }), dot: new THREE.MeshBasicMaterial({ color: P.leader }), hit: new THREE.MeshBasicMaterial({ visible: false }) };
    const cyl = new THREE.CylinderGeometry(1, 1, 1, this.lite ? 18 : 28), disc = new THREE.CylinderGeometry(1, 1, 1, 40); this.disposables.push(cyl, disc);
    this.cyl = cyl;
    const labs = this.root.querySelector('.nm3d-labs');
    for (const m of items) {
      const g = new THREE.Group(); g.position.set(m.x, LAND_H, m.z); this.scene.add(g);
      const pad = new THREE.Mesh(disc, this.mat.pad); pad.scale.set(m.R * 1.12, 0.022, m.R * 1.12); pad.position.y = 0.011; pad.receiveShadow = true; g.add(pad);
      // mini tanks: the largest real tanks, sized so the cluster's area follows the terminal's storage
      const real = m.t.tanks.slice().sort((a, b) => b.nominal - a.nominal);
      const N = clamp(Math.round(2 + 5 * m.s), 2, 7), rt = m.R / (Math.sqrt(N) * 1.22), h = 0.16 + 0.3 * m.s, tanks = [];
      for (let i = 0; i < N; i++) {
        const a = i * 2.39996 + 0.6, rr = N === 1 ? 0 : m.R * 0.66 * Math.sqrt((i + 0.5) / N), tx = Math.cos(a) * rr, tz = Math.sin(a) * rr;
        const lower = new THREE.Mesh(cyl, this.mat.fill), upper = new THREE.Mesh(cyl, this.mat.shell), roof = new THREE.Mesh(cyl, this.mat.roof);
        [lower, upper, roof].forEach(o => { o.castShadow = true; o.position.set(tx, 0, tz); g.add(o); });
        tanks.push({ lower, upper, roof, r: rt * (0.86 + 0.14 * ((i * 7) % 3) / 2), h, k: real[i % Math.max(1, real.length)] });
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(m.R * 1.24, m.R * 1.24 + 0.035, 64), this.mat.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; g.add(ring);
      const warn = new THREE.Mesh(new THREE.RingGeometry(m.R * 1.16, m.R * 1.16 + 0.035, 64), this.mat.warn); warn.rotation.x = -Math.PI / 2; warn.position.y = 0.028; warn.visible = m.t.status === 'Restricted'; g.add(warn);
      const hit = new THREE.Mesh(cyl, this.mat.hit); hit.scale.set(m.R * 1.3, h + 0.3, m.R * 1.3); hit.position.y = (h + 0.3) / 2; hit.userData.id = m.t.id; g.add(hit);
      // where a pad is moved off its site (see layout), a dot marks the true place and a fine line leads to the pad
      const dot = new THREE.Mesh(disc, this.mat.dot); dot.scale.set(0.045, 0.01, 0.045); dot.position.set(m.ax, LAND_H + 0.006, m.az); dot.visible = false; this.scene.add(dot);
      const leader = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(m.ax, LAND_H + 0.008, m.az), new THREE.Vector3(m.x, LAND_H + 0.008, m.z)]), this.mat.leader); leader.visible = false; this.scene.add(leader);
      const el = document.createElement('div'); el.className = 'nm3d-lab'; el.dataset.id = m.t.id; el.innerHTML = `<b>${esc(m.t.short || m.t.name)}</b><span></span><i></i>`; labs.appendChild(el);
      el.addEventListener('click', e => { e.stopPropagation(); this.pick(m.t.id); });
      el.addEventListener('mouseenter', () => { clearTimeout(this.hT); this.hT = setTimeout(() => this.pick(m.t.id), 110); });
      el.addEventListener('mouseleave', () => clearTimeout(this.hT));
      this.markers.set(m.t.id, { ...m, g, tanks, ring, warn, hit, el, dot, leader, sc: 1, top: h + 0.06, pos: new THREE.Vector3(m.x, LAND_H, m.z) });
    }
    this.hits = [...this.markers.values()].map(m => m.hit);
    this.layout(1);
  }
  // Markers keep a readable size: full size over the whole network, smaller as the camera comes closer. Where sites
  // crowd (Jakarta, Surabaya, Semarang) the pads are pushed apart just enough for the current size.
  layout(sc) {
    if (this.layScale === sc) return; this.layScale = sc;
    const items = [...this.markers.values()]; items.forEach(m => { m.x = m.ax; m.z = m.az; });
    for (let it = 0; it < 240; it++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, need = (a.R + b.R + 0.3) * sc; if (d < need) { const k = (need - d) / 2 + 0.002, ux = d > 1e-3 ? dx / d : Math.cos(i + j), uz = d > 1e-3 ? dz / d : Math.sin(i + j); a.x -= ux * k; a.z -= uz * k; b.x += ux * k; b.z += uz * k; moved = true; } }
      if (!moved) break;
    }
    for (const m of items) {
      m.sc = sc; m.g.position.set(m.x, LAND_H, m.z); m.g.scale.setScalar(sc); m.pos.set(m.x, LAND_H, m.z);
      const off = Math.hypot(m.x - m.ax, m.z - m.az) > 0.1 * sc; m.dot.visible = m.leader.visible = off;
      if (off) { const a = m.leader.geometry.attributes.position; a.setXYZ(1, m.x, LAND_H + 0.008, m.z); a.needsUpdate = true; m.leader.geometry.computeBoundingSphere(); }
    }
    if (this.shipList) this.buildShips(this.shipList);
    if (this.rend) this.rend.shadowMap.needsUpdate = true; this.dirty = true;
  }
  anchorOf(id) { const m = this.markers.get(id); if (m) return new THREE.Vector3(m.ax, LAND_H, m.az); const p = PLACES[id]; return p ? V(p[0], p[1], LAND_H) : null; }
  arc(a, b, lift, n = 48) { // great-circle path between two map points, lifted into an arc
    const toLL = v => [v.x / COS0 + LON0, LAT0 - v.z], [lo1, la1] = toLL(a), [lo2, la2] = toLL(b), r = Math.PI / 180;
    const A = new THREE.Vector3().setFromSphericalCoords(1, (90 - la1) * r, lo1 * r), B = new THREE.Vector3().setFromSphericalCoords(1, (90 - la2) * r, lo2 * r), om = A.angleTo(B), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(om) || 1, w1 = Math.sin((1 - t) * om) / s, w2 = Math.sin(t * om) / s, p = A.clone().multiplyScalar(om ? w1 : 1 - t).add(B.clone().multiplyScalar(om ? w2 : t)).normalize(); const la = 90 - Math.acos(clamp(p.y, -1, 1)) / r, lo = Math.atan2(p.x, p.z) / r; pts.push(V(lo, la, a.y + (b.y - a.y) * t + Math.sin(Math.PI * t) * lift)); }
    return pts;
  }
  buildPipes() {
    const P = this.P; this.pipes = [];
    this.mat.pipe = new THREE.MeshStandardMaterial({ color: P.struct, roughness: 0.5, metalness: 0.4 });
    for (const [f, t, owner] of PIPES) {
      const a = this.anchorOf(f), b = this.anchorOf(t); if (!a || !b) continue;
      const len = a.distanceTo(b), pts = this.arc(a.clone().setY(LAND_H + 0.03), b.clone().setY(LAND_H + 0.03), 0.06 + len * 0.1, 40), curve = new THREE.CatmullRomCurve3(pts);
      const base = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.022, 8), this.mat.pipe); base.castShadow = true; this.scene.add(base);
      const fm = new THREE.MeshBasicMaterial({ map: this.flowTex.clone(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }); fm.map.needsUpdate = true; fm.map.repeat.set(Math.max(1, len * 3), 1); this.disposables.push(fm.map);
      const flow = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.034, 8), fm); flow.visible = false; this.scene.add(flow);
      if (PLACES[f]) { const dot = new THREE.Mesh(this.cyl, this.mat.pipe); dot.scale.set(0.06, 0.06, 0.06); dot.position.copy(a).setY(LAND_H + 0.03); this.scene.add(dot); }
      this.pipes.push({ f, t, owner, base, flow, fm, len });
    }
  }
  buildLanes() {
    const P = this.P; this.mat.lane = new THREE.LineDashedMaterial({ color: P.lane, dashSize: 0.22, gapSize: 0.18, transparent: true, opacity: P.dark ? 0.5 : 0.55, depthWrite: false });
    for (const [f, t] of LANES) {
      const a = this.anchorOf(f), b = this.anchorOf(t); if (!a || !b) continue;
      const len = a.distanceTo(b), l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.arc(a.clone().setY(LAND_H + 0.04), b.clone().setY(LAND_H + 0.04), 0.25 + len * 0.06, 64)), this.mat.lane);
      l.computeLineDistances(); this.scene.add(l);
    }
  }

  // ── ships: one per vessel at a terminal; alongside by the terminal, waiting and due ships at anchor offshore ──
  seaDir(id) { // the direction from a terminal towards open water, found by sampling the coastline
    this._seaDir = this._seaDir || {}; if (this._seaDir[id]) return this._seaDir[id];
    const t = this.D.term(id); let best = { a: -Math.PI / 2, score: -1, near: 0.3 };
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; let score = 0, near = null; [0.12, 0.22, 0.35, 0.5, 0.75, 1.0, 1.3].forEach((r, i) => { const sea = !onLand(this.G, t.lon + Math.cos(a) * r / COS0, t.lat + Math.sin(a) * r); if (sea) { score += 7 - i * 0.5; if (near == null) near = r; } }); if (score > best.score) best = { a, score, near: near ?? 0.3 }; }
    return (this._seaDir[id] = best);
  }
  shipMesh(P, sc = 1) {
    if (!this.hullGeo) {
      const s = new THREE.Shape(); s.moveTo(-0.2, -0.045); s.lineTo(0.12, -0.045); s.quadraticCurveTo(0.2, -0.04, 0.24, 0); s.quadraticCurveTo(0.2, 0.04, 0.12, 0.045); s.lineTo(-0.2, 0.045); s.lineTo(-0.2, -0.045);
      this.hullGeo = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 6 }); this.hullGeo.rotateX(-Math.PI / 2);
      this.bridgeGeo = new THREE.BoxGeometry(0.07, 0.06, 0.07); this.ringGeo = new THREE.RingGeometry(0.9, 1, 48);
      this.mat.hull = new THREE.MeshStandardMaterial({ color: P.hull, roughness: 0.6, metalness: 0.3 }); this.mat.deck = new THREE.MeshStandardMaterial({ color: P.deck, roughness: 0.5, metalness: 0.1 });
      this.disposables.push(this.hullGeo, this.bridgeGeo, this.ringGeo);
    }
    const g = new THREE.Group(), hull = new THREE.Mesh(this.hullGeo, this.mat.hull), br = new THREE.Mesh(this.bridgeGeo, this.mat.deck);
    br.position.set(-0.15, 0.08, 0); hull.castShadow = br.castShadow = true; g.add(hull, br); g.scale.setScalar(1.4 * (0.45 + 0.55 * sc)); return g;
  }
  buildShips(list) {
    const P = this.P;
    this.shipGroup.children.slice().forEach(o => { this.shipGroup.remove(o); o.traverse(c => { if (c.material && c.material.userData.own) { if (c.material.map) c.material.map.dispose(); c.material.dispose(); } if (c.geometry && c.geometry.userData.own) c.geometry.dispose(); }); });
    this.wakes = []; this.hoses = [];
    const byTerm = {}; list.forEach(s => (byTerm[s.term] = byTerm[s.term] || []).push(s));
    for (const [id, ships] of Object.entries(byTerm)) {
      const m = this.markers.get(id); if (!m) continue;
      const t = this.D.term(id), sd = this.seaDir(id), ux = Math.cos(sd.a), uz = -Math.sin(sd.a); // map space: north is -z
      const along = ships.filter(s => s.along), wait = ships.filter(s => !s.along).slice(0, 4);
      along.forEach((s, i) => {
        const r = (m.R * 1.3 + 0.22) * m.sc, side = (i - (along.length - 1) / 2) * 0.24 * (0.4 + 0.6 * m.sc);
        const x = m.x + ux * r - uz * side, z = m.z + uz * r + ux * side;
        const g = this.shipMesh(P, m.sc); g.position.set(x, 0, z); g.rotation.y = Math.atan2(uz, ux) + Math.PI / 2; this.shipGroup.add(g);
        if (s.flowing) {
          if (!this.lite) for (let k = 0; k < 2; k++) { const w = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: P.dark ? 0xc9d6ff : 0x3e6ae1, transparent: true, opacity: 0, depthWrite: false })); w.material.userData.own = true; w.rotation.x = -Math.PI / 2; w.position.set(x, 0.004, z); this.shipGroup.add(w); this.wakes.push({ w, ph: k / 2 }); }
          const a = new THREE.Vector3(x, 0.06, z), b = m.pos.clone().setY(LAND_H + 0.05), mid = a.clone().lerp(b, 0.5).setY(Math.max(a.y, b.y) + 0.12 + a.distanceTo(b) * 0.12);
          const curve = new THREE.QuadraticBezierCurve3(a, mid, b), len = curve.getLength(), tex = this.flowTex.clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, len * 4), 1);
          const hm = new THREE.MeshBasicMaterial({ map: tex, color: cssColor(s.color), transparent: true, opacity: 0.95, depthWrite: false }); hm.userData.own = true;
          const tg = new THREE.TubeGeometry(curve, 32, 0.016, 6); tg.userData.own = true;
          const hose = new THREE.Mesh(tg, hm); this.shipGroup.add(hose); this.hoses.push({ tex, dir: s.loading ? 1 : -1 });
        }
      });
      wait.forEach((s, i) => {
        const r = (m.R * 1.3 + 0.75 + i * 0.22 + (s.due ? 0.35 : 0)) * (0.35 + 0.65 * m.sc), a = sd.a + (i % 2 ? 1 : -1) * (0.3 + 0.14 * Math.floor(i / 2)) + (hash(s.vessel) - 0.5) * 0.15;
        const g = this.shipMesh(P, m.sc); g.position.set(m.x + Math.cos(a) * r, 0, m.z - Math.sin(a) * r); g.rotation.y = hash(s.vessel + 'h') * Math.PI * 2;
        if (s.due) g.traverse(c => { if (c.isMesh) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = 0.55; c.material.userData.own = true; } });
        this.shipGroup.add(g);
      });
    }
    if (this.rend) this.rend.shadowMap.needsUpdate = true;
  }

  // ── live state from data.js ──
  update(o = {}) {
    if (o.theme && o.theme !== this.theme) this.setTheme(o.theme);
    if ('selected' in o) this.sel = o.selected;
    if ('present' in o && o.present !== this.present) { this.present = o.present; this.root.classList.toggle('nm3d-big', !!o.present); }
    if (!this.ok) return;
    this.reduced = this.reducedMotion();
    const D = this.D, prods = o.prods || [];
    for (const [id, m] of this.markers) {
      const t = D.term(id), sm = D.tsum(t, []), pct = sm.cap ? Math.round(sm.inv / sm.cap * 100) : 0;
      m.tanks.forEach(k => { const f = k.k && k.k.moc ? clamp(k.k.vol / k.k.moc, 0, 1) : pct / 100, hl = Math.max(0.004, k.h * f), hu = Math.max(0.004, k.h - hl);
        k.lower.scale.set(k.r, hl, k.r); k.lower.position.y = 0.022 + hl / 2; k.upper.scale.set(k.r, hu, k.r); k.upper.position.y = 0.022 + hl + hu / 2; k.roof.scale.set(k.r * 1.02, 0.012, k.r * 1.02); k.roof.position.y = 0.022 + k.h + 0.006; });
      m.ring.visible = id === this.sel; m.el.dataset.on = String(id === this.sel);
      m.el.querySelector('span').textContent = pct + '%'; m.el.querySelector('i').textContent = nf(sm.inv) + ' kL';
      m.el.title = `${t.name}: ${nf(sm.inv)} kL stored, ${pct}% of operating capacity`;
      m.dim = prods.length > 0 && !sm.products.some(c => prods.includes(c)); m.el.style.opacity = m.dim ? '0.45' : '';
    }
    // ships
    const NOW = D.NOW, seen = new Map();
    D.TRANSFERS.filter(x => (x.marine || x.type === 'Ship loading') && ['In progress', 'Paused', 'Scheduled', 'Delayed'].includes(x.state)).forEach(x => {
      const vessel = x.vessel || (String(x.dst || '').split(' · ')[1]) || x.id, key = x.term + '|' + vessel, along = x.state === 'In progress' || x.state === 'Paused';
      const due = !along && x.arrive != null && x.arrive > NOW; if (due && x.arrive - NOW > 18 * 60) return; // only ships due within 18 hours
      const prev = seen.get(key), s = { term: x.term, vessel, along, flowing: x.state === 'In progress' && (x.flow ?? 1) > 0, loading: x.type === 'Ship loading', due, color: D.prod(x.code).color || '#888' };
      if (!prev || (s.along && !prev.along) || (s.flowing && !prev.flowing)) seen.set(key, s);
    });
    const ships = [...seen.values()].sort((a, b) => (a.term + a.vessel).localeCompare(b.term + b.vessel)), key = ships.map(s => [s.term, s.vessel, s.along, s.flowing, s.due].join(':')).join('|');
    if (key !== this.shipKey) { this.shipKey = key; this.shipList = ships; this.buildShips(ships); }
    // pipelines light up in the product colour while their receiving terminal takes product through them
    for (const p of this.pipes) {
      const tr = D.TRANSFERS.find(x => x.term === p.owner && x.type === 'Pipeline receipt' && x.state === 'In progress' && !['FAME', 'HEFA'].includes(x.code)) || (p.f === 'BLG' && D.TRANSFERS.find(x => x.term === 'BLG' && x.type === 'Pipeline dispatch' && x.state === 'In progress'));
      p.flow.visible = !!tr; p.fm.opacity = tr ? 0.95 : 0; if (tr) p.fm.color.copy(cssColor(D.prod(tr.code).color || '#888'));
    }
    this.dirty = true;
  }
  setTheme(theme) {
    this.theme = theme; this.root.dataset.theme = theme; if (!this.ok) return;
    const P = this.P = palette(theme, this.host), M = this.mat;
    this.scene.background = P.bg.clone(); this.rend.toneMappingExposure = P.exp; this.hemi.intensity = P.hemi * (this.lite ? 1.5 : 1); this.hemi.groundColor.set(P.dark ? 0x101215 : 0xb8bcc2); this.key.intensity = P.key; this.rim.intensity = P.dark ? 0.55 : 0.25; if (this.scene.environment) this.scene.environmentIntensity = P.envI;
    if (this.seaShadow) this.seaShadow.material.opacity = P.dark ? 0.45 : 0.14; const old = this.seaTex; this.seaTex = seaTexture(P); this.sea.material.map = this.seaTex; this.sea.material.needsUpdate = true; old.dispose();
    this.landMain.material[0].color.set(P.land); this.landMain.material[1].color.set(P.landSide); this.landNear.material[0].color.set(P.near); this.landNear.material[1].color.set(P.nearSide);
    this.coastMain.material.color.set(P.coast); this.coastNear.material.color.set(P.nearCoast); this.grid.material.color.set(P.grid);
    M.pad.color.set(P.pad); M.shell.color.set(P.shell); M.roof.color.set(P.roof); M.fill.color.copy(P.acc); M.fill.emissive.copy(P.acc); M.fill.emissiveIntensity = P.dark ? 0.16 : 0.04; M.ring.color.copy(P.acc); M.warn.color.copy(P.warn);
    M.leader.color.set(P.leader); M.dot.color.set(P.leader); M.pipe.color.set(P.struct); M.lane.color.set(P.lane); M.lane.opacity = P.dark ? 0.5 : 0.55;
    if (M.hull) { M.hull.color.set(P.hull); M.deck.color.set(P.deck); }
    this.shipKey = ''; this.dirty = true;
  }

  // ── camera ──
  sph(target, pos) { const s = new THREE.Spherical().setFromVector3(pos.clone().sub(target)); return s; }
  fitView() { // the distance at which the archipelago's box fits the panel, at a gentle tilt
    const target = V((FIT.lon0 + FIT.lon1) / 2, (FIT.lat0 + FIT.lat1) / 2 - 0.4, 0), phi = 0.72, theta = 0, cam = this.cam.clone();
    const corners = [[FIT.lon0, FIT.lat0], [FIT.lon1, FIT.lat0], [FIT.lon0, FIT.lat1], [FIT.lon1, FIT.lat1]].map(([a, b]) => V(a, b, 0));
    let lo = 5, hi = 200;
    for (let i = 0; i < 30; i++) { const d = (lo + hi) / 2; cam.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(d, phi, theta)); cam.lookAt(target); cam.updateMatrixWorld(); const ok = corners.every(c => { const p = c.clone().project(cam); return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.93 && p.z < 1; }); if (ok) hi = d; else lo = d; }
    return { target, r: hi, phi, theta };
  }
  terminalView(id) { const m = this.markers.get(id); if (!m) return this.fitView(); return { target: new THREE.Vector3(m.ax, 0, m.az + 0.2), r: this.present ? 15 : 13, phi: 0.86, theta: clamp((m.t.lon - 118) * 0.006, -0.25, 0.25) }; }
  applyView(v) { this.ctl.target.copy(v.target); this.cam.position.copy(v.target).add(new THREE.Vector3().setFromSphericalCoords(v.r, v.phi, v.theta)); this.cam.lookAt(v.target); this.ctl.maxDistance = Math.max(this.fitR || 0, v.r) * 1.35; this.ctl.update(); this.dirty = true; }
  flyTo(id, dur = 1700) {
    if (!this.ok) { this.ready.then(() => this.ok && this.flyTo(id, dur)); return; }
    this.focusId = id || null; if (!id) this.userMoved = false;
    const to = id ? this.terminalView(id) : this.fitView(), s = this.sph(this.ctl.target, this.cam.position);
    if (this.reduced || dur <= 0) { this.fly = null; this.applyView(to); return; }
    let dth = to.theta - s.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    this.fly = { t0: performance.now(), dur, fit: !id, from: { target: this.ctl.target.clone(), r: s.radius, phi: s.phi, theta: s.theta }, to: { ...to, theta: s.theta + dth } }; this.dirty = true;
  }
  reset() { this.flyTo(null, 1200); }
  stepFly(now) {
    const f = this.fly; if (!f) return false; const k = clamp((now - f.t0) / f.dur, 0, 1), e = ease(k);
    if (f.fit) { const v = this.fitView(); f.to.target = v.target; f.to.r = v.r; } // the panel may be resizing (entering or leaving full screen)
    const lift = Math.sin(Math.PI * k) * Math.min(6, f.from.target.distanceTo(f.to.target) * 0.25); // rise a little between far-apart places
    this.applyView({ target: f.from.target.clone().lerp(f.to.target, e), r: f.from.r + (f.to.r - f.from.r) * e + lift, phi: f.from.phi + (f.to.phi - f.from.phi) * e, theta: f.from.theta + (f.to.theta - f.from.theta) * e });
    if (k >= 1) this.fly = null; return true;
  }
  resize() {
    if (!this.rend) return; const w = this.host.clientWidth || 800, h = this.host.clientHeight || 480; if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.rend.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const f = this.fitView(); this.fitR = f.r; this.ctl.maxDistance = f.r * 1.35;
    if (!this.userMoved && !this.fly && !this.focusId) this.applyView(f);
    this.dirty = true;
  }

  // ── pointer: hover or click picks a terminal (the page shows it in the Terminal preview) ──
  bindEvents(stage) {
    const el = this.rend.domElement; let down = null;
    this.onPM = e => { const r = el.getBoundingClientRect(); this.ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); this.needPick = true; };
    this.onPD = e => { down = [e.clientX, e.clientY]; this.userMoved = true; };
    this.onPU = e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { this.onPM(e); const id = this.hitTest(); if (id) this.pick(id); } down = null; };
    this.onPL = () => { clearTimeout(this.hT); this.hoverId = null; el.style.cursor = ''; };
    el.addEventListener('pointermove', this.onPM); el.addEventListener('pointerdown', this.onPD); el.addEventListener('pointerup', this.onPU); el.addEventListener('pointerleave', this.onPL);
    this.onVis = () => { if (document.hidden) this.stop(); else if (this.visible !== false) this.start(); }; document.addEventListener('visibilitychange', this.onVis);
  }
  hitTest() { this.ray.setFromCamera(this.ptr, this.cam); const h = this.ray.intersectObjects(this.hits, false)[0]; return h ? h.object.userData.id : null; }
  pick(id) { clearTimeout(this.hT); if (!id) return; this.sel = id; this.update({}); this.onSelect(id); }

  // ── frame loop: ~30 fps in light graphics; when nothing animates (reduced motion) a frame is drawn only on change ──
  start() { if (!this.ok || this.raf || this.closed || document.hidden) return; this.last = 0; this.raf = requestAnimationFrame(this.loop); }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  loop(now) {
    this.raf = requestAnimationFrame(this.loop);
    if (this.lite && now - this.last < 31) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016; this.last = now; this.time = (this.time || 0) + dt;
    const flying = this.stepFly(now), moved = this.ctl.update();
    if ((flying || moved) && this.fitR) { const d = this.cam.position.distanceTo(this.ctl.target), q = Math.round(clamp(Math.pow(d / this.fitR, 0.85), 0.5, 1) / 0.06) * 0.06; this.layout(Math.min(1, +q.toFixed(2))); }
    if (this.needPick && !flying) { this.needPick = false; const id = this.hitTest(); if (id !== this.hoverId) { this.hoverId = id; this.rend.domElement.style.cursor = id ? 'pointer' : ''; clearTimeout(this.hT); if (id && id !== this.sel) this.hT = setTimeout(() => this.pick(id), 120); } }
    const anim = !this.reduced;
    if (anim) {
      const T = this.time;
      for (const p of this.pipes) if (p.flow.visible) p.fm.map.offset.x = -T * 0.45;
      for (const h of this.hoses) h.tex.offset.x = h.dir * T * 0.6;
      if (!this.lite) for (const w of this.wakes) { const k = (T * 0.35 + w.ph) % 1, s = (0.12 + k * 0.42) * (0.45 + 0.55 * this.layScale); w.w.scale.set(s, s, s); w.w.material.opacity = (1 - k) * 0.35; }
    }
    if (!(anim || this.dirty || moved || flying)) return;
    this.dirty = false;
    this.rend.render(this.scene, this.cam);
    this.placeLabels();
  }
  placeLabels() { // above the pad if there is room, else below, right or left; a label that fits nowhere waits (the selected one always shows)
    const w = this.w, h = this.h, placed = [], v = new THREE.Vector3(), b = new THREE.Vector3();
    const list = [...this.markers.values()].sort((a, c) => (c.t.id === this.sel) - (a.t.id === this.sel) || c.S - a.S);
    for (const m of list) {
      v.copy(m.pos).setY(LAND_H + m.top * m.sc + 0.05).project(this.cam); b.copy(m.pos).setZ(m.pos.z + m.R * 1.2 * m.sc).project(this.cam);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h, yb = (1 - b.y) / 2 * h, el = m.el;
      if (v.z > 1 || x < -40 || x > w + 40 || y < -20 || y > h + 20) { el.dataset.hide = 'true'; continue; }
      const bw = el.offsetWidth || 90, bh = el.offsetHeight || 20, rad = Math.max(10, Math.abs(yb - y) * 0.6);
      const cands = [[x - bw / 2, y - bh - 6], [x - bw / 2, yb + 6], [x + rad + 6, (y + yb) / 2 - bh / 2], [x - rad - 6 - bw, (y + yb) / 2 - bh / 2]];
      const on = m.t.id === this.sel, fits = r => !placed.some(q => r[0] < q[2] + 3 && r[2] > q[0] - 3 && r[1] < q[3] + 2 && r[3] > q[1] - 2);
      let r = null; for (const [cx, cy] of cands) { const t = [cx, cy, cx + bw, cy + bh]; if (fits(t)) { r = t; break; } }
      if (!r && on) r = [cands[0][0], cands[0][1], cands[0][0] + bw, cands[0][1] + bh];
      el.dataset.hide = String(!r); if (!r) continue;
      placed.push(r); el.style.transform = `translate(${Math.round(r[0])}px,${Math.round(r[1])}px)`;
    }
  }
  dispose() {
    this.closed = true; this.stop(); clearTimeout(this.hT);
    try { this.ro && this.ro.disconnect(); this.io && this.io.disconnect(); document.removeEventListener('visibilitychange', this.onVis); } catch (e) {}
    try {
      if (this.rend) {
        const el = this.rend.domElement; el.removeEventListener('pointermove', this.onPM); el.removeEventListener('pointerdown', this.onPD); el.removeEventListener('pointerup', this.onPU); el.removeEventListener('pointerleave', this.onPL);
        this.ctl.dispose();
        this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); });
        this.disposables.forEach(d => d.dispose && d.dispose()); if (this.scene.environment) this.scene.environment.dispose();
        this.rend.dispose(); this.rend.forceContextLoss();
      }
    } catch (e) {}
    this.root.remove();
  }
}
