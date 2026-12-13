// The living layers of the 3D network map (netmap3d.js): ships under way on the sea lanes with short trails, road
// tankers and fuel stations around the fuel terminals, day and night by the sun's real position, lights at night, and
// the weather (drifting rain cells, wind streaks). Everything comes from sim/world.js, which simulates it per run.
// Visual rules (DESIGN.md, "Living map"): grey shapes for normal things, colour only for what needs attention
// (a ship whose berths are closed for weather, a station running low); weather and night stay quiet underlays.
// Light graphics: no wind streaks, still rain cells, fewer refreshes. Reduced motion: nothing drifts; positions move
// only when the data does.
import { deckGeometry, cargoScale, tankerTruckGeometry } from './network-models.js';
import * as THREE from './vendor/three.module.min.js';
import * as W from './sim/world.js?v=42';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fleetBlue=new THREE.Color(0x0669e5);
const SHIPS = 120, TRUCKS = 420, LIGHTS = 640, CELLS = 40, WIND = 650;
const Y_TOP = 0.058; // trails, rings and routes sit just above the land and the night shading

const CSS = `
.nmw-tip{position:absolute;left:0;top:0;padding:4px 9px;border-radius:7px;background:var(--nm-chip);color:var(--ink);box-shadow:0 0 0 1px var(--nm-chipLine);font-size:11.5px;line-height:1.3;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .15s ease;will-change:transform}
.nmw-tip[data-on="true"]{opacity:1}
.nmw-tip span{color:var(--ink3);font-variant-numeric:tabular-nums}
[data-gfx="light"] .nmw-tip,[data-motion="off"] .nmw-tip{transition:none}
`;

function rainTex() { // a rain cell: a soft irregular patch with slanted streaks inside it, so it reads as rain and not as a glow
  const S = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const blobs = (x, k) => [[128, 128, 124, 0.9], [96, 112, 70, 0.5], [160, 144, 62, 0.45], [132, 88, 48, 0.4]].forEach(([cx, cy, r, a]) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a * k})`); g.addColorStop(0.6, `rgba(255,255,255,${a * k * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); });
  const st = mk(), a = st.getContext('2d'); a.strokeStyle = '#fff'; a.lineWidth = 3; a.lineCap = 'round';
  for (let i = -S; i < S * 2; i += 11) for (let j = 0; j < S; j += 26) { const o = (i * 7 + j * 3) % 9; a.beginPath(); a.moveTo(i + j * 0.35 + o, j + o); a.lineTo(i + j * 0.35 + o + 5, j + o + 14); a.stroke(); }
  a.globalCompositeOperation = 'destination-in'; blobs(a, 1.1);
  const c = mk(), x = c.getContext('2d'); blobs(x, 0.2); x.drawImage(st, 0, 0);
  return new THREE.CanvasTexture(c);
}

export function createWorldLayer(map, h) { return new WorldLayer(map, h); }

class WorldLayer {
  constructor(map, h) {
    this.m = map; this.h = h; this.lite = map.lite; this.sel = null; this.tipId = null; this.wx = true;
    this.g = new THREE.Group(); map.scene.add(this.g);
    if (!document.getElementById('nmw-css')) { const st = document.createElement('style'); st.id = 'nmw-css'; st.textContent = CSS; document.head.appendChild(st); }
    this.tip = document.createElement('div'); this.tip.className = 'nmw-tip'; this.tip.setAttribute('aria-hidden', 'true'); map.root.querySelector('.nm3d-labs').appendChild(this.tip);
    this.colors(map.P);
    this.buildNight(); this.buildShips(); this.buildRoads(); this.buildStations(); this.buildTrucks(); this.buildLights(); this.buildWeather(); this.buildPick();
    this.next = {}; this.refresh(true);
  }
  colors(P) {
    const c = this.h.cssColor, cs = getComputedStyle(this.m.host), tok = (n, f) => (cs.getPropertyValue(n) || '').trim() || f;
    this.C = { dark: P.dark, sea: P.sea.clone(), hull: new THREE.Color(P.hull), deck: new THREE.Color(P.deck), warn: P.warn.clone(), crit: c(tok('--crit', P.dark ? '#f0473d' : '#d0312d')), acc: P.acc.clone(),
      trail: new THREE.Color(P.dark ? 0xaab2bd : 0x4a525c), road: new THREE.Color(P.dark ? 0x7b828c : 0x8c939c), stOk: new THREE.Color(P.dark ? 0xc5cad1 : 0x5d636c),
      truck: new THREE.Color(P.dark ? 0xe6e8eb : 0x2f353d), truckE: new THREE.Color(P.dark ? 0x80868f : 0x9aa0a8), rain: new THREE.Color(P.dark ? 0x6f8fc4 : 0x4f6688), storm: new THREE.Color(P.dark ? 0x8aa2e6 : 0x3a4f8a),
      wind: new THREE.Color(P.dark ? 0xdfe5ee : 0x39414c), light: new THREE.Color(P.dark ? 0xffcf7a : 0xd98a1c) };
  }

  // ── night: one shading plane over sea and land, worked out per pixel from the sun's position ──
  buildNight() {
    const h = this.h;
    this.nightMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uSun: { value: new THREE.Vector2() }, uNight: { value: new THREE.Color() }, uA: { value: 0.4 }, uDusk: { value: new THREE.Color(0xff9a52) }, uDuskA: { value: 0.06 }, uGeo: { value: new THREE.Vector3(h.LON0, h.LAT0, h.COS0) } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec2 uSun; uniform vec3 uNight; uniform float uA; uniform vec3 uDusk; uniform float uDuskA; uniform vec3 uGeo; varying vec2 vUv; varying vec3 vW;
        void main(){
          float lon = radians(vW.x / uGeo.z + uGeo.x), lat = radians(uGeo.y - vW.z);
          float s = sin(lat) * sin(uSun.y) + cos(lat) * cos(uSun.y) * cos(lon - uSun.x);
          float el = degrees(asin(clamp(s, -1.0, 1.0)));
          float night = 1.0 - smoothstep(-7.0, 1.0, el);
          float dusk = 1.0 - smoothstep(0.0, 5.0, abs(el + 2.0));
          vec2 q = (vUv - 0.5) * 2.0; float edge = 1.0 - smoothstep(0.5, 0.97, length(q));
          vec3 col = mix(uDusk, uNight, smoothstep(-5.0, -1.0, -el));
          gl_FragColor = vec4(col, (night * uA + dusk * uDuskA) * edge);
        }`,
    });
    const pl = this.night = new THREE.Mesh(new THREE.PlaneGeometry(150, 96), this.nightMat); pl.rotation.x = -Math.PI / 2; pl.position.set(this.h.px(118), this.h.LAND_H + 0.004, this.h.pz(-2.5)); pl.renderOrder = 2; this.g.add(pl);
    this.themeNight();
  }
  themeNight() { const U = this.nightMat.uniforms, d = this.C.dark; U.uNight.value.set(d ? 0x000814 : 0x22314f); U.uA.value = d ? 0.3 : 0.17; U.uDuskA.value = d ? 0.05 : 0.07; }

  // ── ships under way: instanced hulls and bridges, one trail per ship, an invisible larger box for picking ──
  buildShips() {
    const s = new THREE.Shape(); s.moveTo(-0.2, -0.045); s.lineTo(0.12, -0.045); s.quadraticCurveTo(0.2, -0.04, 0.24, 0); s.quadraticCurveTo(0.2, 0.04, 0.12, 0.045); s.lineTo(-0.2, 0.045); s.lineTo(-0.2, -0.045);
    const hullG = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 5 }); hullG.rotateX(-Math.PI / 2);
    const brG = deckGeometry();
    const hitG = new THREE.BoxGeometry(0.62, 0.3, 0.3); hitG.translate(0.02, 0.1, 0);
    this.hullMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 });
    this.deckMat = new THREE.MeshStandardMaterial({ color: this.C.deck, roughness: 0.5, metalness: 0.1 });
    this.hulls = new THREE.InstancedMesh(hullG, this.hullMat, SHIPS); this.bridges = new THREE.InstancedMesh(brG, this.deckMat, SHIPS); this.shipHit = new THREE.InstancedMesh(hitG, new THREE.MeshBasicMaterial({ visible: false }), SHIPS);
    [this.hulls, this.bridges, this.shipHit].forEach(o => { o.count = 0; o.frustumCulled = false; this.g.add(o); });
    this.hulls.setColorAt(0, this.C.hull);
    this.trails = this.lineSet(SHIPS * 5 * 2, true); this.trails.material.opacity = 0.75; this.shipList = [];
  }
  lineSet(n, vc) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); if (vc) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0);
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: !!vc, transparent: true, depthWrite: false })); l.frustumCulled = false; l.renderOrder = 3; this.g.add(l); return l;
  }
  // ── roads: every fuel terminal's roads in one set of lines, faint over the network, clearer close up ──
  buildRoads() {
    const a = [], h = this.h;
    W.STATION_TERMS.forEach(id => W.roadsOf(id).forEach(pts => { for (let i = 1; i < pts.length; i++) a.push(h.px(pts[i - 1][0]), h.LAND_H + 0.003, h.pz(pts[i - 1][1]), h.px(pts[i][0]), h.LAND_H + 0.003, h.pz(pts[i][1])); }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    this.roads = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.C.road, transparent: true, opacity: 0.2, depthWrite: false })); this.roads.renderOrder = 3; this.g.add(this.roads);
  }
  // ── stations: small discs on land, grey when stocked, amber when low, red when dry ──
  buildStations() {
    const h = this.h, list = this.stations = W.STATION_TERMS.flatMap(id => W.stationsOf(id));
    const geo = new THREE.CylinderGeometry(1, 1, 1, 14), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.stMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.1 }), list.length);
    this.stHit = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ visible: false }), list.length);
    list.forEach((s, i) => {
      this.stMesh.setMatrixAt(i, M.compose(new THREE.Vector3(h.px(s.lon), h.LAND_H + 0.018, h.pz(s.lat)), q, new THREE.Vector3(0.034, 0.036, 0.034)));
      this.stHit.setMatrixAt(i, M.compose(new THREE.Vector3(h.px(s.lon), h.LAND_H + 0.05, h.pz(s.lat)), q, new THREE.Vector3(0.09, 0.12, 0.09)));
      this.stMesh.setColorAt(i, this.C.stOk);
    });
    [this.stMesh, this.stHit].forEach(o => { o.visible = false; this.g.add(o); });
    this.stIndex = new Map(list.map((s, i) => [s.id, i]));
  }
  buildTrucks() {
    const g = tankerTruckGeometry();
    this.trMesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.2 }), TRUCKS); this.trMesh.count = 0; this.trMesh.frustumCulled = false; this.trMesh.setColorAt(0, this.C.truck); this.g.add(this.trMesh);
  }
  // ── night lights: soft points on the tank farms, the jetties, ships' mastheads and station canopies ──
  buildLights() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LIGHTS * 3), 3)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(LIGHTS), 1)); g.setAttribute('aOn', new THREE.BufferAttribute(new Float32Array(LIGHTS), 1)); g.setDrawRange(0, 0);
    this.lightMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uColor: { value: this.C.light.clone() }, uScale: { value: 30 }, uA: { value: 1 } },
      vertexShader: 'attribute float aSize; attribute float aOn; uniform float uScale; varying float vOn; void main(){ vOn = aOn; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * clamp(uScale / -mv.z, 0.55, 2.4); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uA; varying float vOn; void main(){ if (vOn < 0.01) discard; float d = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, d); float core = 1.0 - smoothstep(0.0, 0.35, d); gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.55), (a * a * 0.55 + core * 0.4) * vOn * uA); }',
    });
    this.lights = new THREE.Points(g, this.lightMat); this.lights.frustumCulled = false; this.lights.renderOrder = 5; this.g.add(this.lights);
  }
  // ── weather: rain cells as soft drifting patches, wind as short streaks over the sea (full graphics only) ──
  buildWeather() {
    this.cellTex = rainTex(); const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2); this.cells = [];
    for (let i = 0; i < CELLS; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.cellTex, color: this.C.rain, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; m.renderOrder = 4; m.position.y = this.h.LAND_H + 0.02; this.g.add(m); this.cells.push(m); }
    this.windOn = !this.lite;
    if (this.windOn) {
      this.wind = this.lineSet(WIND * 2, true); this.wind.material.opacity = this.C.dark ? 0.55 : 0.5; this.wind.renderOrder = 4;
      this.parts = Array.from({ length: WIND }, () => ({ lon: 0, lat: 0, age: 0, life: 1 })); this.parts.forEach(p => this.spawn(p, true));
      this.mask = this.landMask();
    }
  }
  landMask() { // 0.5° land mask over the map, so wind streaks stay over the sea
    const F = { lon0: 92, lon1: 142, lat0: -13, lat1: 8 }, nx = (F.lon1 - F.lon0) * 2, ny = (F.lat1 - F.lat0) * 2, a = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) a[j * nx + i] = this.h.onLand(F.lon0 + (i + 0.5) / 2, F.lat0 + (j + 0.5) / 2) ? 1 : 0;
    return { F, nx, ny, a, at: (lon, lat) => { const i = Math.floor((lon - F.lon0) * 2), j = Math.floor((lat - F.lat0) * 2); return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : a[j * nx + i]; } };
  }
  spawn(p, first) { p.lon = 94 + Math.random() * 45; p.lat = -11.5 + Math.random() * 17.5; p.life = 2.2 + Math.random() * 2.6; p.age = first ? Math.random() * p.life : 0; }
  windGrid(t) { // the wind field on a 1° grid, refreshed every few seconds and interpolated per streak
    const F = { lon0: 92, lat0: -13 }, nx = 51, ny = 22, u = new Float32Array(nx * ny), v = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const w = W.windAt(F.lon0 + i, F.lat0 + j, t); u[j * nx + i] = w.u; v[j * nx + i] = w.v; }
    this.wg = { F, nx, ny, u, v };
  }
  windAt(lon, lat) {
    const g = this.wg; if (!g) return [0, 0]; const fx = clamp(lon - g.F.lon0, 0, g.nx - 1.001), fy = clamp(lat - g.F.lat0, 0, g.ny - 1.001), i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, k = j * g.nx + i;
    const I = (A) => (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + g.nx] * (1 - a) + A[k + g.nx + 1] * a) * b;
    return [I(g.u), I(g.v)];
  }
  buildPick() {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: this.C.acc, transparent: true, opacity: 0.95, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 6; this.g.add(this.ring);
    this.route = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: this.C.acc, dashSize: 0.12, gapSize: 0.09, transparent: true, opacity: 0.85, depthWrite: false })); this.route.visible = false; this.route.renderOrder = 6; this.route.frustumCulled = false; this.g.add(this.route);
  }

  // ── state from the page ──
  update(o = {}) {
    if ('pick' in o && o.pick !== this.sel) { this.sel = o.pick || null; this.routeKey = ''; this.place(); this.m.dirty = true; }
    if ('weather' in o && !!o.weather !== this.wx) { this.wx = !!o.weather; this.applyWx(); this.m.dirty = true; }
  }
  setTheme(P) {
    this.colors(P); this.themeNight(); this.deckMat.color.copy(this.C.deck); this.roads.material.color.copy(this.C.road); this.ring.material.color.copy(this.C.acc); this.route.material.color.copy(this.C.acc); this.lightMat.uniforms.uColor.value.copy(this.C.light);
    this.cells.forEach(c => c.material.color.copy(c.userData.storm ? this.C.storm : this.C.rain)); if (this.wind) this.wind.material.opacity = this.C.dark ? 0.55 : 0.5;
    this.refresh(true);
  }
  applyWx() { this.cells.forEach(c => { c.visible = this.wx && c.userData.on; }); if (this.wind) this.wind.visible = this.wx && !this.m.reduced; }
  // how close the camera is: stations and trucks show only near the ground (about a terminal's surroundings)
  zoomInfo() {
    const m = this.m, d = m.cam.position.distanceTo(m.ctl.target), fit = m.fitR || 60; if (!m.fitR) return { d, near: false, k: 0, tgt: m.ctl.target };
    return { d, near: d < fit * 0.42, k: clamp((fit * 0.62 - d) / (fit * 0.3), 0, 1), tgt: m.ctl.target };
  }
  // per frame: refresh what is due (ships every second or two, weather every few seconds), move the wind streaks
  frame(now, T, anim, moved) {
    let ch = false; const reduced = this.m.reduced, every = (k, ms) => { if (!this.next[k] || now >= this.next[k]) { this.next[k] = now + ms; return true; } return false; };
    const slow = this.lite || reduced;
    if (every('ships', slow ? 4000 : 1000)) { this.refreshShips(); ch = true; }
    if (moved || every('zoom', 600)) { if (this.refreshZoom()) ch = true; }
    if (every('trucks', slow ? 4000 : 1000)) { if (this.refreshTrucks()) ch = true; }
    if (every('wx', slow ? 10000 : 2500)) { this.refreshWx(); ch = true; }
    if (every('sun', 15000)) { this.refreshSun(); ch = true; }
    if (every('st', 20000)) { this.refreshStations(); ch = true; }
    if (every('lights', slow ? 4000 : 1000)) { this.refreshLights(); ch = true; }
    if (this.wind && this.wx) {
      const on = !reduced; if (this.wind.visible !== on) { this.wind.visible = on; ch = true; }
      if (on && anim) { this.stepWind(now); ch = true; }
    }
    if (anim && !this.lite) { const k = this.cells; for (let i = 0; i < k.length; i++) if (k[i].visible) k[i].rotation.y = (i % 2 ? 1 : -1) * T * 0.012 + i; }
    this.place();
    return ch;
  }
  refresh(all) { this.next = {}; this.refreshShips(); this.refreshZoom(); this.refreshTrucks(); this.refreshWx(); this.refreshSun(); this.refreshStations(); this.refreshLights(); this.place(); this.m.dirty = true; }

  shipScale() { return 1.4 * (0.45 + 0.55 * (this.m.layScale || 1)) * 0.9; }
  refreshShips() {
    const h = this.h, t = W.simMin(), list = this.shipList = W.voyages(t).filter(v => v.atSea && v.pos).slice(0, SHIPS), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = this.shipScale(), S = new THREE.Vector3(sc, sc, sc), P = new THREE.Vector3();
    const tp = this.trails.geometry.attributes.position.array, tc = this.trails.geometry.attributes.color.array; let n = 0;
    const C = this.C, col = new THREE.Color();
    list.forEach((v, i) => {
      S.setScalar(sc*cargoScale(v.qty));
      P.set(h.px(v.pos[0]), 0.004, h.pz(v.pos[1])); q.setFromAxisAngle(up, (90 - v.hdg) * Math.PI / 180); M.compose(P, q, S);
      this.hulls.setMatrixAt(i, M); this.bridges.setMatrixAt(i, M); this.shipHit.setMatrixAt(i, M); this.hulls.setColorAt(i, v.closure ? C.warn : C.hull);
      const tr = v.trail || [], L = tr.length;
      for (let k = 1; k < L && n < SHIPS * 10; k++) {
        const a = tr[k - 1], b = tr[k], fa = (k - 1) / (L - 1), fb = k / (L - 1);
        tp.set([h.px(a[0]), Y_TOP, h.pz(a[1]), h.px(b[0]), Y_TOP, h.pz(b[1])], n * 3);
        col.copy(C.sea).lerp(C.trail, fa * 0.9); tc.set([col.r, col.g, col.b], n * 3); col.copy(C.sea).lerp(C.trail, fb * 0.9); tc.set([col.r, col.g, col.b], n * 3 + 3); n += 2;
      }
    });
    [this.hulls, this.bridges, this.shipHit].forEach(o => { o.count = list.length; o.instanceMatrix.needsUpdate = true; o.boundingSphere = null; });
    if (this.hulls.instanceColor) this.hulls.instanceColor.needsUpdate = true;
    this.trails.geometry.setDrawRange(0, n); this.trails.geometry.attributes.position.needsUpdate = true; this.trails.geometry.attributes.color.needsUpdate = true;
    this.shipIds = list.map(v => v.id);
    this.m.root.dataset.ships = String(list.length); // for tests and tools: how many ships are under way on the map
  }
  refreshZoom() {
    const z = this.zoomInfo(), was = this.near; this.near = z.near; this.zk = z.k;
    const op = (this.C.dark ? 0.16 : 0.22) + z.k * (this.C.dark ? 0.45 : 0.4); let ch = false;
    if (Math.abs(this.roads.material.opacity - op) > 0.01) { this.roads.material.opacity = op; ch = true; }
    if (was !== z.near) { this.stMesh.visible = this.stHit.visible = z.near; if (!z.near) this.trMesh.count = 0; ch = true; this.next.trucks = 0; this.next.lights = 0; }
    return ch;
  }
  refreshTrucks() {
    if (!this.near) { if (this.trMesh.count) { this.trMesh.count = 0; return true; } return false; }
    const h = this.h, t = W.simMin(), tg = this.m.ctl.target, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(0.075, 0.03, 0.032), P = new THREE.Vector3();
    const ids = W.STATION_TERMS.filter(id => { const T = this.m.D.term(id); return Math.hypot(h.px(T.lon) - tg.x, h.pz(T.lat) - tg.z) < 6; });
    let n = 0;
    for (const id of ids) for (const k of W.trucks(id, t, 160)) {
      if (n >= TRUCKS) break; const a = (90 - k.hdg) * Math.PI / 180, off = 0.012; // keep to the left, as in Indonesia
      P.set(h.px(k.lon) - Math.sin(a) * off, h.LAND_H + 0.004, h.pz(k.lat) - Math.cos(a) * off); q.setFromAxisAngle(up, a);
      S.x=.075*Math.max(.72, Math.min(1.25, Math.cbrt((k.capacityKL||24)/24)));
      this.trMesh.setMatrixAt(n, M.compose(P, q, S)); this.trMesh.setColorAt(n, k.livery==='sjip' ? fleetBlue : k.loaded ? this.C.truck : this.C.truckE); n++;
    }
    this.trMesh.count = n; this.trMesh.instanceMatrix.needsUpdate = true; if (this.trMesh.instanceColor) this.trMesh.instanceColor.needsUpdate = true;
    return true;
  }
  refreshStations() {
    const t = W.simMin(), C = this.C; this.stState = new Map();
    W.STATION_TERMS.forEach(id => { const S = W.stationState(id, t); if (S) S.stations.forEach(s => this.stState.set(s.id, s)); });
    this.stations.forEach((s, i) => { const x = this.stState.get(s.id); this.stMesh.setColorAt(i, !x || x.status === 'ok' ? C.stOk : x.status === 'dry' ? C.crit : C.warn); });
    if (this.stMesh.instanceColor) this.stMesh.instanceColor.needsUpdate = true;
  }
  refreshWx() {
    const t = W.simMin(), h = this.h, list = W.wxCells(t).slice(0, CELLS), C = this.C;
    this.cells.forEach((m, i) => {
      const c = list[i]; m.userData.on = !!c; m.visible = this.wx && !!c; if (!c) return;
      m.position.x = h.px(c.lon); m.position.z = h.pz(c.lat); const r = c.r * 1.6; m.scale.set(r * h.COS0, 1, r);
      m.userData.storm = c.storm; m.material.color.copy(c.storm ? C.storm : C.rain);
      m.material.opacity = clamp(c.rain / (c.storm ? 40 : 26), 0.12, 1) * (C.dark ? (c.storm ? 0.5 : 0.36) : (c.storm ? 0.46 : 0.32));
    });
    if (this.windOn) this.windGrid(t);
  }
  refreshSun() {
    const S = W.sunAt(W.simMin()); this.sun = S; this.nightMat.uniforms.uSun.value.set(S.lon * Math.PI / 180, S.lat * Math.PI / 180);
    // a quiet sky tint on the scene's light for the place the camera looks at: cooler and dimmer at night, warmer at dusk
    const m = this.m, tg = m.ctl.target, lon = tg.x / this.h.COS0 + this.h.LON0, lat = this.h.LAT0 - tg.z, el = W.sunElev(lon, lat, W.simMin(), S);
    const night = clamp((-el + 1) / 8, 0, 1), dusk = clamp(1 - Math.abs(el + 1) / 6, 0, 1), P = m.P;
    m.key.intensity = P.key * (1 - 0.22 * night); m.key.color.setRGB(1, 1 - 0.1 * dusk, 1 - 0.22 * dusk);
    m.hemi.color.setRGB(1 - 0.2 * night, 1 - 0.12 * night, 1); this.nightNow = night;
  }
  refreshLights() {
    const m = this.m, h = this.h, S = this.sun || W.sunAt(W.simMin()), t = W.simMin(), g = this.lights.geometry, pos = g.attributes.position.array, size = g.attributes.aSize.array, on = g.attributes.aOn.array;
    let n = 0; const dpr = m.dpr || 1;
    const lit = (x, z) => { const lon = x / h.COS0 + h.LON0, lat = h.LAT0 - z; return clamp((-W.sunElev(lon, lat, t, S) - 1) / 5, 0, 1); };
    const add = (x, y, z, s) => { if (n >= LIGHTS) return; const o = lit(x, z); pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; size[n] = s * dpr; on[n] = o; n++; };
    for (const [id, mk] of m.markers) {
      const r = mk.R * mk.sc, y = h.LAND_H + (mk.top || 0.2) * mk.sc;
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.5; add(mk.x + Math.cos(a) * r * 0.85, y, mk.z + Math.sin(a) * r * 0.85, 4.5); }
      if (mk.t.marine && mk.t.marine.length) { const sd = m.seaDir(id), ux = Math.cos(sd.a), uz = -Math.sin(sd.a), rr = (mk.R * 1.3 + 0.12) * mk.sc; add(mk.x + ux * rr - uz * 0.08, h.LAND_H + 0.05, mk.z + uz * rr + ux * 0.08, 4); add(mk.x + ux * rr + uz * 0.08, h.LAND_H + 0.05, mk.z + uz * rr - ux * 0.08, 4); }
    }
    const sc = this.shipScale();
    (this.shipList || []).forEach(v => add(h.px(v.pos[0]), 0.13 * sc / 1.26, h.pz(v.pos[1]), 3.5));
    if (this.near) this.stations.forEach(s => add(h.px(s.lon), h.LAND_H + 0.06, h.pz(s.lat), 3.2));
    g.setDrawRange(0, n); g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aOn.needsUpdate = true;
  }
  stepWind(now) {
    const dt = this.lastW ? Math.min(0.1, (now - this.lastW) / 1000) : 0.016; this.lastW = now;
    const h = this.h, pa = this.wind.geometry.attributes.position.array, ca = this.wind.geometry.attributes.color.array, C = this.C, K = 0.011, TAIL = 0.016; let n = 0;
    for (const p of this.parts) {
      p.age += dt; if (p.age > p.life || this.mask.at(p.lon, p.lat)) { this.spawn(p); if (this.mask.at(p.lon, p.lat)) continue; }
      const [u, v] = this.windAt(p.lon, p.lat); p.lon += u * K * dt / h.COS0; p.lat += v * K * dt;
      const env = Math.sin(Math.PI * clamp(p.age / p.life, 0, 1)), sp = Math.hypot(u, v), f = clamp(sp / 22, 0.35, 1) * env;
      const x = h.px(p.lon), z = h.pz(p.lat), x0 = h.px(p.lon - u * TAIL / h.COS0), z0 = h.pz(p.lat - v * TAIL);
      pa[n * 3] = x0; pa[n * 3 + 1] = h.LAND_H + 0.01; pa[n * 3 + 2] = z0; pa[n * 3 + 3] = x; pa[n * 3 + 4] = h.LAND_H + 0.01; pa[n * 3 + 5] = z;
      ca[n * 3] = C.sea.r; ca[n * 3 + 1] = C.sea.g; ca[n * 3 + 2] = C.sea.b;
      ca[n * 3 + 3] = C.sea.r + (C.wind.r - C.sea.r) * f; ca[n * 3 + 4] = C.sea.g + (C.wind.g - C.sea.g) * f; ca[n * 3 + 5] = C.sea.b + (C.wind.b - C.sea.b) * f; n += 2;
    }
    this.wind.geometry.setDrawRange(0, n); this.wind.geometry.attributes.position.needsUpdate = true; this.wind.geometry.attributes.color.needsUpdate = true;
  }

  // ── picking and the selection ring ──
  posOf(id) { // map position of a picked ship or station, or null
    if (!id) return null; const h = this.h, [kind, key] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (kind === 'stn') { const s = this.stations[this.stIndex.get(key)]; return s ? { p: new THREE.Vector3(h.px(s.lon), h.LAND_H + 0.008, h.pz(s.lat)), r: 0.13 } : null; }
    if (kind === 'ship') {
      const i = (this.shipIds || []).indexOf(key); if (i >= 0) { const v = this.shipList[i]; return { p: new THREE.Vector3(h.px(v.pos[0]), Y_TOP, h.pz(v.pos[1])), r: 0.3 * this.shipScale() / 1.26, v }; }
      let found = null; this.m.shipGroup.children.forEach(o => { if (!found && o.userData.ship && (o.userData.ship === key || o.userData.vid === key)) found = o; });
      if (found) return { p: found.position.clone().setY(Y_TOP), r: 0.3 * this.shipScale() / 1.26 };
    }
    return null;
  }
  place() {
    const q = this.posOf(this.sel);
    this.ring.visible = !!q; if (q) { this.ring.position.copy(q.p); this.ring.scale.setScalar(q.r); }
    // the picked ship's way ahead, dashed in the accent
    const key = q && q.v ? q.v.id + '|' + Math.round(q.v.left || 0) : '';
    if (key !== this.routeKey) {
      this.routeKey = key; const v = q && q.v;
      if (v && v.path && v.path.pts) {
        const h = this.h, P = v.path, d = P.len - (v.left || 0); let i = 0; while (i < P.cum.length - 1 && P.cum[i] <= d) i++;
        const pts = [new THREE.Vector3(h.px(v.pos[0]), Y_TOP, h.pz(v.pos[1]))].concat(P.pts.slice(i).map(p => new THREE.Vector3(h.px(p[0]), Y_TOP, h.pz(p[1]))));
        this.route.geometry.dispose(); this.route.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.route.computeLineDistances(); this.route.visible = pts.length > 1;
      } else this.route.visible = false;
    }
    // the hover tip follows its object
    if (this.tipId) {
      const p = this.posOf(this.tipId); if (!p) { this.hover(null); return; }
      const v = p.p.clone().project(this.m.cam), x = (v.x + 1) / 2 * this.m.w, y = (1 - v.y) / 2 * this.m.h;
      this.tip.style.transform = `translate(${Math.round(x - this.tip.offsetWidth / 2)}px,${Math.round(y - this.tip.offsetHeight - 14)}px)`;
    }
  }
  hit(ray) {
    let best = null; const take = (id, d) => { if (id && (!best || d < best.d)) best = { id, d }; };
    const a = this.shipHit.count ? ray.intersectObject(this.shipHit, false)[0] : null; if (a && a.instanceId != null) take('ship:' + this.shipIds[a.instanceId], a.distance);
    if (this.stHit.visible) { const b = ray.intersectObject(this.stHit, false)[0]; if (b && b.instanceId != null) take('stn:' + this.stations[b.instanceId].id, b.distance); }
    const c = ray.intersectObjects(this.m.shipGroup.children, true).find(x => { let o = x.object; while (o && !o.userData.ship) o = o.parent; return !!o; });
    if (c) { let o = c.object; while (!o.userData.ship) o = o.parent; take('ship:' + o.userData.ship, c.distance); }
    return best;
  }
  hover(id) {
    if (id === this.tipId) return; this.tipId = id && id.includes(':') ? id : null;
    if (!this.tipId) { this.tip.dataset.on = 'false'; return; }
    const key = this.tipId.slice(this.tipId.indexOf(':') + 1), t = W.simMin();
    if (this.tipId.startsWith('stn:')) { const s = this.stState && this.stState.get(key), st = W.stationById(key); this.tip.innerHTML = `${esc(st ? st.name : key)} <span>· ${s ? (s.days < 10 ? s.days.toFixed(1) : '10+') + ' days of stock' : ''}</span>`; }
    else { const v = W.voyages(t).find(x => x.id === key || x.term + '|' + x.vessel === key); this.tip.innerHTML = v ? `${esc(v.vessel)} <span>· ${v.atSea ? (v.etaAt != null ? (v.kind === 'departing' ? 'sailing to ' + esc(v.toName) : 'ETA ' + this.m.D.tm(v.etaAt, v.tz)) : '') : v.kind === 'alongside' ? 'alongside' : 'at anchor'}</span>` : esc(key); }
    this.tip.dataset.on = 'true'; this.place();
  }
  dispose() { try { this.tip.remove(); this.cellTex.dispose(); } catch (e) {} }
}
