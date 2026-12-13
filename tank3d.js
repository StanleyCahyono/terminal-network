import { ownedTexture } from './photo-materials.js';
import { cameraEffects } from './optics.js';
import { tankPaint } from './tank-paint.js';
// 3D tank view: one storage tank in cutaway (a quarter of the shell removed, or the whole shell as x-ray), the product at
// its live level in the product colour, the real roof (fixed cone, internal or external floating deck that rides on the
// product), the high-level and maximum operating marks, nozzles with their valves, the radar gauge and a level scale.
// While the tank receives or dispatches, the line flows and a jet shows on the cut face; the HUD carries every figure as
// text, so the view is readable without WebGL too. Heated tanks (and any tank with a temperature) show temperature layers.
// Same idiom as bay3d.js and hub3d.js: on full graphics the real sky, sun and haze over the terminal (real3d.js); on light
// graphics a studio with room-environment light, key and rim lights.
// Light graphics: no antialiasing or shadows, 1x resolution, about 30 frames a second. Reduced motion: no camera flight,
// no moving pulses, the level jumps to its value.
import { enhanceScene, tankDress } from './industrial3d.js?v=2';
import { createStage, realize } from './real3d.js?v=1';
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

let OPEN = null;
// opts: { D, termId, tankId, theme, reduced, history, onClose }
export function openTank3D(o) {
  // A second tap can resolve the same lazy import twice. Keep one viewer and
  // one history entry so a queued Back cannot immediately close its successor.
  if (OPEN && OPEN.D === o.D && OPEN.termId === o.termId && OPEN.tankId === o.tankId) return OPEN;
  const reuseHistory = !!(o.history && OPEN?.onPop && history.state?.t3d);
  OPEN?.close(true, reuseHistory);
  OPEN = new TankView(o, reuseHistory);
  return OPEN;
}
export function closeTank3D() { if (OPEN) OPEN.close(); }
export const isOpen = () => !!OPEN;

// ── helpers ──
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, dp = 0) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const DEG = Math.PI / 180, CUT0 = 90 * DEG, CUTL = 270 * DEG; // the cut removes the quarter facing the camera (θ 0°–90°)
const polar = (r, th, y) => new THREE.Vector3(r * Math.sin(th), y, r * Math.cos(th));
let CVS;
function cssColor(c, fallback = '#888888') { // any CSS colour (oklch included) → THREE.Color
  try { if (!CVS) { CVS = document.createElement('canvas'); CVS.width = CVS.height = 1; } const x = CVS.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = fallback; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace); } catch (e) { return new THREE.Color(fallback); }
}
import { flowClock, liquid } from './fluid3d.js';
// the product's temperature layers as a vertical gradient: warmer layers a little lighter, a hairline between bands
function layerTexture(color, temps) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d');
  const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(0.6, hi - lo);
  const shade = t => { const k = (t - lo) / span; const col = color.clone(); return k >= 0.5 ? col.lerp(new THREE.Color(1, 1, 1), (k - 0.5) * 0.36) : col.lerp(new THREE.Color(0, 0, 0), (0.5 - k) * 0.44); };
  const g = x.createLinearGradient(0, 0, 0, 256), n = temps.length; // temps run bottom → top; the canvas runs top → bottom
  temps.slice().reverse().forEach((t, i) => g.addColorStop(n === 1 ? 0.5 : i / (n - 1), '#' + shade(t).getHexString(THREE.SRGBColorSpace)));
  x.fillStyle = g; x.fillRect(0, 0, 8, 256);
  x.fillStyle = 'rgba(255,255,255,.28)'; for (let i = 1; i < n; i++) x.fillRect(0, Math.round(256 * i / n), 8, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rulerTexture(H, ink) { // level scale: a tick every metre, longer every five, numbers every five
  const pxm = Math.max(24, Math.min(64, Math.floor(2048 / Math.max(1, H)))), c = document.createElement('canvas'); c.width = 96; c.height = Math.ceil(H * pxm); const x = c.getContext('2d');
  x.fillStyle = ink; x.strokeStyle = ink; x.font = `500 ${Math.round(pxm * 0.42)}px 'Hanken Grotesk', system-ui, sans-serif`; x.textBaseline = 'middle';
  x.fillRect(0, 0, 3, c.height);
  for (let m = 0; m <= Math.floor(H); m++) { const y = c.height - m * pxm; const long = m % 5 === 0; x.fillRect(0, Math.max(0, y - 1.5), long ? 30 : 16, 3); if (long && m > 0) x.fillText(String(m), 36, Math.max(pxm * 0.3, y)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function roofKind(k) { const r = String(k.roof || ''); return /External floating/i.test(r) ? 'efr' : /Internal floating/i.test(r) ? 'ifr' : 'cone'; }

// ── the tank's live figures (shared by the HUD and the scene) ──
export function tankModel(D, t, k) {
  const area = Math.PI / 4 * k.diam * k.diam, H = k.height || 12;
  const flows = D.tankFlows(k).filter(f => f.tr.state === 'In progress' && (f.tr.flow || 0) > 0 && !f.tr.ext);
  let rin = flows.filter(f => f.sign > 0).reduce((a, f) => a + f.tr.flow * (f.share || 1), 0), rout = flows.filter(f => f.sign < 0).reduce((a, f) => a + f.tr.flow * (f.share || 1), 0);
  if (t.superhub && !flows.length) { const m = D.movements(k, D.NOW - 30, D.NOW); rin = m.rec * 2; rout = m.dis * 2; } // the superhub moves tanks in 5-minute steps
  const net = rin - rout, vol = Math.max(0, k.vol || 0);
  const manual = k.tempSrc === 'unavailable', temp = manual ? k.manualTemp : k.temp;
  const heated = k.heated || 0, lvl = Math.min(H * 0.985, vol / area);
  // multi-point temperature: heated tanks are warmest over the coils at the bottom and lose heat at the surface;
  // unheated tanks are a little warmer near the roof in the day (simulated layers around the measured average)
  const dl = heated ? [0.9, 0.2, -1.1] : [-0.4, 0, 0.5];
  const layers = temp != null && lvl > 1.2 ? ['Bottom', 'Middle', 'Top'].map((name, i) => ({ name, t: +(temp + dl[i]).toFixed(1) })) : [];
  let toLabel = 'No movement', toMin = null;
  if (net > 1) { if (vol >= k.hla) toLabel = 'Above high level'; else { toLabel = 'To high level'; toMin = (k.hla - vol) / net * 60; } }
  else if (net < -1) { if (vol <= k.heel) toLabel = 'At the heel'; else { toLabel = 'To the heel'; toMin = (vol - k.heel) / -net * 60; } }
  // A finite balance of active transfers. Never project an observed rate past
  // completion or extrapolate the superhub's retrospective movement average.
  const finish = flows.length && flows.every(f => Number.isFinite(f.tr.remaining))
    ? vol + flows.reduce((v, f) => v + f.sign * (f.share ?? 1) * Math.max(0, f.tr.remaining), 0)
    : null;
  return { area, H, D: k.diam, R: k.diam / 2, vol, finish, nominal: k.nominal, moc: k.moc, hla: k.hla, heel: k.heel, lvl, lvlHla: Math.min(H, k.hla / area), lvlMoc: Math.min(H, k.moc / area),
    pct: k.nominal ? vol / k.nominal : 0, rin, rout, net, flows, temp, manual, heated, layers, toLabel, toMin, roof: roofKind(k), over: vol >= k.hla };
}

// ── palette per theme ──
function palette(theme, real) {
  if (real) return { ...palette('light'), floor: 0x8d8b86, wall: 0xa9a69f, conc: 0x9a978f, real: true };
  return theme !== 'light'
    ? { bg: 0x07080a, floor: 0x0f1113, wall: 0x14161a, steel: 0xaab1ba, steelIn: 0x6f7680, inner: 0x3c4148, cut: 0xdfe3e8, roof: 0x9aa1aa, deck: 0xb9bfc7, conc: 0x22252a, rubber: 0x15161a, copper: 0xb7703d, course: 0x7d848e, moc: 0xc9ced4, hla: 0xf2a43a, crit: 0xf0473d, ink: '#c3c7cd', envI: 0.42, hemi: 0.32, key: 2.3, light: false }
    : { bg: 0xe9eaec, floor: 0xd3d5d8, wall: 0xdcdee1, steel: 0xc6ccd3, steelIn: 0x9aa1a9, inner: 0x8a9098, cut: 0xf6f7f8, roof: 0xb7bdc5, deck: 0xd3d8de, conc: 0xb7babf, rubber: 0x26282c, copper: 0xa8622f, course: 0x9298a0, moc: 0x5c5e62, hla: 0xc27a00, crit: 0xcf3b2e, ink: '#393c41', envI: 0.9, hemi: 0.85, key: 2.5, light: true };
}

class TankView {
  constructor(o, reuseHistory) {
    this.D = o.D; this.termId = o.termId; this.tankId = o.tankId; this.theme = o.theme === 'light' ? 'light' : 'dark'; this.onClose = o.onClose;
    this.reduced = !!o.reduced || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.mode = 'cut'; this.labels = []; this.anims = []; this.clock = new THREE.Clock();
    this.buildDom(); this.refresh();
    if (o.history) {
      if (!reuseHistory) history.pushState({ ...(history.state || {}), t3d: 1 }, '', location.hash);
      this.onPop = () => this.close(false, true);
      window.addEventListener('popstate', this.onPop);
    }
    this.timer = setInterval(() => this.refresh(), 1000);
    this.openFrame = requestAnimationFrame(() => this.root.classList.add('on'));
    this.startTimer = setTimeout(() => this.start(), 30);
  }
  tank() { const t = this.D.term(this.termId); return { t, k: t && t.tanks.find(x => x.id === this.tankId) }; }
  start() {
    if (this.closed) return;
    try { this.buildScene(); this.ok = true; } catch (e) { console.warn('3D view unavailable', e); this.root.classList.remove('t3d-loading'); this.root.classList.add('t3d-nogl'); return; }
    this.refresh(); this.levelCur = this.model.lvl; this.applyLevel(this.levelCur);
    // A mode switch replaces the shell materials. Let the first render compile
    // the active set so no async shader poll can outlive a switch or close.
    this.root.classList.remove('t3d-loading'); this.intro();
    this.loop = this.loop.bind(this); this.clock.getDelta(); this.raf = requestAnimationFrame(this.loop);
  }

  // ── DOM: overlay, canvas, HUD ──
  buildDom() {
    const r = this.root = document.createElement('div'); r.className = 't3d t3d-loading' + (this.theme === 'light' ? ' t3d-light' : '');
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-modal', 'true'); r.setAttribute('aria-label', '3D view of the tank');
    r.innerHTML = `<style>${CSS}</style><div class="t3d-stage"></div><div class="t3d-vig" aria-hidden="true"></div><div class="t3d-labels" aria-hidden="true"></div><div class="t3d-scrim" aria-hidden="true"></div>
      <header class="t3d-top"><div class="t3d-title"><h2></h2><span class="t3d-k"></span></div><div class="t3d-live"><i></i><span></span></div><button class="t3d-x" aria-label="Close 3D view" title="Close (Esc)"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg></button></header>
      <aside class="t3d-left" aria-live="polite"></aside><aside class="t3d-right"></aside>
      <nav class="t3d-modes" aria-label="Choose a view"><button data-mode="cut" aria-pressed="true">Cutaway</button><button data-mode="xray" aria-pressed="false">X-ray</button><button data-mode="shell" aria-pressed="false" title="Show exterior">Whole tank</button></nav>
      <div class="t3d-hint">Drag to orbit · scroll to zoom</div>`;
    document.body.appendChild(r);
    this.q = s => r.querySelector(s);
    this.q('.t3d-x').addEventListener('click', () => this.close());
    this.q('.t3d-modes').addEventListener('click', e => { const b = e.target.closest('button[data-mode]'); if (b) this.setMode(b.dataset.mode); });
    this.onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); } };
    window.addEventListener('keydown', this.onKey, true);
    this.prevFocus = document.activeElement;
    this.focusTimer = setTimeout(() => this.q('.t3d-x').focus({ preventScroll: true }), 30);
  }
  setMode(m) {
    if (m === this.mode) return; this.mode = m;
    this.root.querySelectorAll('.t3d-modes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    if (this.ok) { this.buildBody(); this.syncScene(this.model); this.applyLevel(this.levelCur); }
  }

  // ── data → HUD ──
  refresh() {
    const { t, k } = this.tank(); if (!t || !k) { this.q('.t3d-left').innerHTML = '<p class="t3d-empty">This tank is no longer listed.</p>'; return; }
    const M = this.model = tankModel(this.D, t, k); this.t = t; this.k = k;
    this.renderHud(t, k, M);
    if (this.ok) this.syncScene(M);
  }
  renderHud(t, k, M) {
    const D = this.D, P = D.prod(k.code), tz = t.tz;
    this.q('.t3d-title h2').innerHTML = `${esc(k.id)}<small>${esc(P.label)}</small>`;
    this.q('.t3d-k').textContent = `${t.name} · ${t.superhub ? (k.zone === 'ADD' ? 'Additive store' : k.zone === 'FPT' ? 'Finished products' : 'Base-oil farm') : 'bund ' + k.bund} · ${k.roof}`;
    const moving = M.rin > 1 ? (M.rout > 1 ? 'Receiving and dispatching' : 'Receiving') : M.rout > 1 ? 'Dispatching' : k.status;
    this.q('.t3d-live span').textContent = `${moving} · ${D.tm(D.NOW, tz)}`; this.q('.t3d-live').dataset.state = M.rin > 1 || M.rout > 1 ? 'on' : 'off';
    const big = (v, u, l, sub, cls = '') => `<div class="t3d-big ${cls}"><span class="t3d-l">${l}</span><b>${v}<small>${u}</small></b>${sub ? `<span class="t3d-s">${sub}</span>` : ''}</div>`;
    const tr0 = M.flows[0] && M.flows[0].tr, rateL = M.rin > 1 && M.rout > 1 ? 'Net rate' : M.rin > 1 ? 'Receiving' : M.rout > 1 ? 'Dispatching' : 'Rate';
    const rateSub = tr0 ? `${tr0.type} · ${esc(tr0.id)}` : t.superhub && (M.rin > 1 || M.rout > 1) ? 'last 30 minutes' : 'valves closed';
    const at = M.toMin != null ? D.tm(D.NOW + M.toMin, tz) : null;
    const hlaW = (k.hla / k.nominal * 100).toFixed(1), fillW = clamp(M.pct * 100, 0, 100).toFixed(1);
    this.q('.t3d-left').innerHTML =
      big(nf(M.pct * 100, 1), '%', 'Level', `${nf(M.lvl, 2)} m of ${nf(M.H, 1)} m`, M.over ? 't3d-over' : '') +
      `<div class="t3d-prog" title="High level at ${nf(k.hla / k.nominal * 100, 1)}%"><i style="width:${fillW}%"></i><em style="left:${hlaW}%"></em></div>` +
      big(nf(M.vol), 'kL', 'Volume', `of ${nf(k.nominal)} kL · ${nf(Math.max(0, k.moc - M.vol))} kL to the operating limit`) +
      big(M.temp != null ? nf(M.temp, 1) : '—', '°C', 'Temperature', M.manual ? 'manual dip · probe fault' : M.heated ? `heated to ${nf(M.heated)} °C` : 'multi-point average') +
      big((M.net > 0 ? '+' : M.net < 0 ? '−' : '') + nf(Math.abs(M.net)), 'kL/h', rateL, rateSub) +
      (M.finish == null
        ? big(M.toMin != null ? D.dur(M.toMin) : '—', '', M.toLabel, at ? `if the rate holds · ${at}` : M.over ? 'the high-level alarm is active' : '')
        : big(nf(M.finish), 'kL', 'After active transfers', M.finish < k.heel ? `${nf(k.heel - M.finish)} kL below heel` :
            M.finish >= k.hla ? `${nf(M.finish - k.hla)} kL at or above high level` :
              `${nf(k.hla - M.finish)} kL below high level`, M.finish < k.heel || M.finish >= k.hla ? 't3d-over' : ''));
    const stock = D.stock(k);
    const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    const flows = M.flows.map(f => { const tr = f.tr; return `<div class="t3d-mv"><span class="t3d-dot" data-dir="${f.sign > 0 ? 'in' : 'out'}"></span><span><b>${f.sign > 0 ? 'In' : 'Out'} · ${nf(tr.flow * (f.share || 1))} kL/h</b><em>${esc(tr.type)} · ${f.sign > 0 ? 'from ' + esc(tr.marine ? tr.vessel : tr.src) : 'to ' + esc(tr.dst)}${tr.etaMin ? ' · ends ' + D.tm(tr.etaMin, tz, { tz: false }) : ''}</em></span></div>`; }).join('');
    this.q('.t3d-right').innerHTML = `<div class="t3d-card">
      <dl class="t3d-dl">${row('Product', esc(P.label))}${row('Quality', esc(k.q || '—'))}${k.batch ? row('Batch', esc(k.batch)) : ''}${row('Roof', esc(k.roof))}${row('Size', `Ø ${nf(k.diam, 1)} m × ${nf(M.H, 1)} m`)}${row('High level', `${nf(k.hla)} kL · ${nf(M.lvlHla, 2)} m`)}${row('Operating limit', `${nf(k.moc)} kL · ${nf(M.lvlMoc, 2)} m`)}${row('Heel', `${nf(k.heel)} kL`)}</dl>
      <div class="t3d-layers"><span class="t3d-l">Inventory now</span>
        <div><span>Available to dispatch</span><b>${nf(stock.avail)} kL</b></div>
        ${stock.held ? `<div><span>Quality hold</span><b>${nf(stock.held)} kL</b></div>` : ''}
        ${stock.reserved ? `<div><span>Reserved</span><b>${nf(stock.reserved)} kL</b></div>` : ''}
        <div><span>Receiving capacity</span><b>${nf(stock.rx)} kL</b></div>
        ${M.finish != null && at ? `<div><span>${M.toLabel} if rate holds</span><b>${D.dur(M.toMin)}</b></div>` : ''}
      </div>
      ${M.layers.length ? `<div class="t3d-layers"><span class="t3d-l">Temperature layers · estimated</span>${M.layers.slice().reverse().map(L => `<div><span>${L.name}</span><b>${nf(L.t, 1)} °C</b></div>`).join('')}</div>` : ''}
      ${flows ? `<div class="t3d-mvs"><span class="t3d-l">Moving now</span>${flows}</div>` : ''}</div>`;
  }

  // ── scene ──
  buildScene() {
    const lite = this.lite = document.documentElement.dataset.gfx === 'light', P = this.P = palette(this.theme, !lite), stage = this.q('.t3d-stage');
    const rend = this.rend = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: lite ? 'low-power' : 'high-performance' });
    this.dpr = Math.min(lite ? 1 : 1.5, window.devicePixelRatio || 1); rend.setPixelRatio(this.dpr); rend.setSize(stage.clientWidth || innerWidth, stage.clientHeight || innerHeight);
    rend.toneMapping = THREE.ACESFilmicToneMapping; rend.toneMappingExposure = P.light ? .85 : 1.08; rend.shadowMap.enabled = !lite; rend.shadowMap.type = THREE.PCFSoftShadowMap;
    stage.appendChild(rend.domElement);
    this.effects = cameraEffects(rend, lite);
    const sc = this.scene = new THREE.Scene();
    const M = this.model, R = M.R, H = M.H, span = Math.max(R * 2, H) + 12;
    const cam = this.cam = new THREE.PerspectiveCamera(36, (stage.clientWidth || innerWidth) / (stage.clientHeight || innerHeight), 0.2, lite ? span * 20 : Math.max(1600, span * 20));
    if (lite) {
      sc.background = new THREE.Color(P.bg);
      const pm = new THREE.PMREMGenerator(rend), room = new RoomEnvironment();
      try { this.env = pm.fromScene(room, 0.04); sc.environment = this.env.texture; }
      finally { pm.dispose(); room.dispose?.(); }
      sc.environmentIntensity = P.envI * 1.25;
      sc.add(new THREE.HemisphereLight(0xffffff, P.light ? 0xb8bcc2 : 0x1a1c20, P.hemi * 1.9));
      const key = this.key = new THREE.DirectionalLight(0xffffff, P.key); key.position.set(-span * 0.9, span * 1.6, span * 1.1); sc.add(key);
      const rim = new THREE.DirectionalLight(0x9fb6ff, P.light ? 0.4 : 0.85); rim.position.set(span, span * 0.6, -span * 1.2); sc.add(rim);
    } else {
      // full graphics: the sky over this terminal at the run's clock and its sun, haze and night lighting (real3d.js)
      this.stage = createStage(rend, sc, { cam, lat: this.t.lat, lon: this.t.lon, size: span, fog: 0.0016, post: false });
    }
    const fill = new THREE.PointLight(0xffffff, P.real ? 2.2 : P.light ? 0.6 : 1.1, span * 3, 1.6); fill.position.set(R * 0.8, H * 1.4, R * 0.8); sc.add(fill); // lights the inside of the cut
    const ctl = this.ctl = new OrbitControls(cam, rend.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.maxPolarAngle = Math.PI * 0.49; ctl.screenSpacePanning = false; ctl.enablePan = false;
    this.stair = [112 * DEG, clamp(H / (R * 1.1), 0.9, 2.2)];
    const shape = [R, H, ...this.stair];
    this.mat = {
      shell: tankPaint(new THREE.MeshStandardMaterial({ color: 0xe1e6e5, metalness: .09, roughness: .43 }), 'shell', lite, shape),
      inner: new THREE.MeshStandardMaterial({ color: P.inner, metalness: 0.5, roughness: 0.6, side: THREE.BackSide }), // the inside of the shell and roof reads darker than the outside
      xray: new THREE.MeshStandardMaterial({ color: P.steel, metalness: 0.9, roughness: 0.25, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
      cut: new THREE.MeshStandardMaterial({ color: P.cut, metalness: 0.6, roughness: 0.3 }),
      roof: tankPaint(new THREE.MeshStandardMaterial({ color: M.roof === 'ifr' ? 0xdbe3e7 : 0xf0f1ed, metalness: .13, roughness: .51 }), 'roof', lite, [R, H, 0, 0]),
      deck: tankPaint(new THREE.MeshStandardMaterial({ color: P.deck, metalness: .62, roughness: .36 }), 'roof', lite, [R - .24, H, 0, 0]),
      steel: new THREE.MeshStandardMaterial({ color: P.steel, metalness: 0.85, roughness: 0.3 }),
      dark: new THREE.MeshStandardMaterial({ color: P.steelIn, metalness: 0.6, roughness: 0.5 }),
      conc: new THREE.MeshStandardMaterial({ color: P.conc, roughness: 0.92, metalness: 0 }),
      rubber: new THREE.MeshStandardMaterial({ color: P.rubber, roughness: 0.9 }),
      copper: new THREE.MeshStandardMaterial({ color: P.copper, metalness: 0.8, roughness: 0.35 }),
      course: new THREE.MeshStandardMaterial({ color: P.course, metalness: 0.7, roughness: 0.4 }),
      moc: new THREE.MeshBasicMaterial({ color: P.moc, transparent: true, opacity: 0.85 }),
      hla: new THREE.MeshBasicMaterial({ color: P.hla }),
    };
    this.prodColor = cssColor(this.D.prod(this.k.code).color || '#888');
    this.flowTex = flowClock(); this.flowTex.repeat.set(1, 3); this.flowTexOut = flowClock(); this.flowTexOut.repeat.set(1, 3); this.jetTex = flowClock(); this.jetTex.repeat.set(4, 1);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(lite ? span * 30 : Math.max(2400, span * 30), lite ? span * 30 : Math.max(2400, span * 30)), new THREE.MeshStandardMaterial({ color: P.floor, roughness: 0.95, metalness: 0 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    this.buildStatic(); this.buildBody();
    const cancelFlight = () => { this.anims = this.anims.filter(a => a !== this.flyAnim); };
    ctl.addEventListener('start', cancelFlight);
    // Keep the operator's orbit and relative zoom when the phone turns. Refit
    // the home camera as well, accounting for the desktop telemetry columns.
    this.onResize = () => {
      const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight;
      const before = this.home, delta = cam.position.clone().sub(ctl.target);
      const zoom = before ? delta.length() / before.pos.distanceTo(before.look) : 1;
      const flying = this.anims.includes(this.flyAnim);
      cancelFlight();
      rend.setSize(w, h); cam.aspect = w / h;
      const tall = cam.aspect < .9;
      cam.fov = tall ? 52 : 36;
      const vf = cam.fov * DEG, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
      const clear = w > 900 ? 1 - 2 * (Math.min(320, w * .20) + 26) / w : 1;
      const rad = Math.hypot(R + 3, H / 2 + 2);
      const dist = Math.max(rad / Math.sin(Math.min(vf, hf) / 2) * (tall ? 1.12 : 1.1),
        (R + 1) * 1.14 / (Math.tan(hf / 2) * clear));
      const look = new THREE.Vector3(0, this.B + H * (tall ? .05 : .4), 0);
      const dir = new THREE.Vector3(.58, .35, .78).normalize();
      look.addScaledVector(new THREE.Vector3(dir.z, 0, -dir.x).normalize(), R * (tall ? .10 : .12));
      this.home = { pos: look.clone().addScaledVector(dir, dist), look };
      ctl.minDistance = Math.max(4, R * .7); ctl.maxDistance = dist * 2.6;
      cam.far = Math.max(span * 20, dist * 4);
      cam.updateProjectionMatrix();
      ctl.target.copy(look);
      if (before && !flying && delta.lengthSq()) cam.position.copy(look).add(delta.setLength(dist * zoom));
      else cam.position.copy(this.home.pos);
      ctl.update();
      this.hudBoxes = null;
      this.labels.forEach(L => { L.w = null; });
    };
    this.onResize(); window.addEventListener('resize', this.onResize);
    enhanceScene(this, 'tank');
    if (this.stage) { realize(this.scene); this.stage.update(); }
  }
  m(geo, mat, parent, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = !this.lite; o.receiveShadow = !this.lite; (parent || this.scene).add(o); return o; }
  ring(radius, tube, y, a0, al, mat, parent) { const g = new THREE.TorusGeometry(radius, tube, 6, Math.max(24, Math.round(al / DEG / 3)), al); g.rotateX(-Math.PI / 2); const o = this.m(g, mat, parent, 0, y, 0); o.rotation.y = a0 - Math.PI / 2; o.castShadow = false; return o; }
  label(cls, html, pos) { const el = document.createElement('div'); el.className = 't3d-lab ' + (cls || ''); el.innerHTML = html; this.q('.t3d-labels').appendChild(el); const L = { el, pos: pos || new THREE.Vector3(), cls }; this.labels.push(L); return L; }

  // parts that do not change with the view mode: foundation, back walls, stairs, nozzles and lines, gauge, scale
  buildStatic() {
    const P = this.P, M = this.model, R = M.R, H = M.H, B = this.B = 0.45, mt = this.mat, k = this.k;
    const pr = this.pr = clamp(R * 0.018, 0.12, 0.42);
    this.m(new THREE.CylinderGeometry(R + 0.9, R + 1.25, B, 96), mt.conc, null, 0, B / 2, 0);
    // Projected product surface along the two exposed faces of the cutaway.
    const marks = [new THREE.Vector3(R, 0, 0.13), new THREE.Vector3(0.13, 0, 0.13), new THREE.Vector3(0.13, 0, R)];
    this.finishMark = new THREE.Line(new THREE.BufferGeometry().setFromPoints(marks),
      new THREE.LineDashedMaterial({ color: 0xfabd4a, dashSize: 0.58, gapSize: 0.34, toneMapped: false }));
    this.finishMark.computeLineDistances(); this.scene.add(this.finishMark);
    this.finishL = this.label('t3d-tag', '', new THREE.Vector3());
    // helical stair up the shell to the roof platform (on the left of the cut, so it stays in view)
    const [TS, sweep] = this.stair, steps = clamp(Math.round(H / 0.24), 20, 90);
    const stepG = new THREE.BoxGeometry(0.9, 0.05, 0.28), rail = [];
    for (let i = 0; i <= steps; i++) { const f = i / steps, th = TS + f * sweep, y = B + H * (1 - f); const s = this.m(stepG, mt.dark, null); s.position.copy(polar(R + 0.55, th, y)); s.rotation.y = th; s.castShadow = false; rail.push(polar(R + 1.0, th, y + 0.95)); }
    const railG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), steps * 2, 0.035, 5, false); this.m(railG, mt.steel, null).castShadow = false;
    const plat = this.m(new THREE.BoxGeometry(1.6, 0.08, 1.4), mt.dark, null); plat.position.copy(polar(R + 0.5, TS, B + H + 0.04)); plat.rotation.y = TS;
    // nozzles near the bottom: inlet just behind the left cut face, outlet just behind the right one, each with its valve and line
    const yN = this.yN = B + clamp(H * 0.07, 0.6, 1.1), len = clamp(R * 0.45, 3, 9);
    this.nozzles = [['in', 96 * DEG], ['out', 354 * DEG]].map(([dir, th]) => {
      const g = new THREE.Group(); g.rotation.y = th; g.position.y = yN; this.scene.add(g);
      const pipeG = new THREE.CylinderGeometry(pr, pr, len, 20); pipeG.rotateX(Math.PI / 2); this.m(pipeG, mt.steel, g, 0, 0, R + len / 2);
      const fl = new THREE.CylinderGeometry(pr * 1.7, pr * 1.7, 0.08, 24); fl.rotateX(Math.PI / 2); this.m(fl, mt.steel, g, 0, 0, R + 0.2); this.m(fl, mt.steel, g, 0, 0, R + len * 0.45 - pr * 2.6); this.m(fl, mt.steel, g, 0, 0, R + len * 0.45 + pr * 2.6);
      const vm = new THREE.MeshStandardMaterial({ color: P.steelIn, metalness: 0.4, roughness: 0.5 });
      const cone = new THREE.ConeGeometry(pr * 2.1, pr * 2.4, 4, 1); [1, -1].forEach(s => { const c = this.m(cone, vm, g, 0, 0, R + len * 0.45 + s * pr * 1.2); c.rotation.x = s * Math.PI / 2; }); // bow-tie valve
      const stem = this.m(new THREE.CylinderGeometry(pr * 0.25, pr * 0.25, pr * 3, 8), mt.dark, g, 0, pr * 1.6, R + len * 0.45);
      const wheel = this.ring(pr * 1.4, pr * 0.16, pr * 3.1, 0, Math.PI * 2, mt.dark, g); wheel.position.z = R + len * 0.45; stem.castShadow = false;
      const elbowG = new THREE.CylinderGeometry(pr, pr, yN, 20); this.m(elbowG, mt.steel, g, 0, -yN / 2, R + len);
      const fm = liquid(this.prodColor, dir === 'in' ? this.flowTex : this.flowTexOut, false);
      const flowG = new THREE.CylinderGeometry(pr * 1.12, pr * 1.12, len, 20, 1, true); flowG.rotateX(Math.PI / 2); const flow = this.m(flowG, fm, g, 0, 0, R + len / 2); flow.castShadow = false; flow.renderOrder = 4;
      const L = this.label('t3d-flow', '', polar(R + len * 0.7, th, yN + pr * 4 + 0.6));
      return { dir, th, g, vm, fm, flow, L, len };
    });
    // radar gauge on a still well (the gauge pole of a floating roof), on the far side so the cut shows it
    const GT = 205 * DEG, gr = R * 0.72, roofY = this.roofYAt(gr);
    const pole = this.m(new THREE.CylinderGeometry(0.11, 0.11, roofY - B + 0.6, 12), mt.steel, null); pole.position.copy(polar(gr, GT, B + (roofY - B + 0.6) / 2));
    const head = this.m(new THREE.BoxGeometry(0.55, 0.42, 0.55), mt.dark, null); head.position.copy(polar(gr, GT, roofY + 0.8));
    this.label('t3d-tag', 'Radar level gauge', polar(gr, GT, roofY + 1.6));
    // level scale beside the left cut edge, with a pointer that follows the product
    const ruler = this.m(new THREE.PlaneGeometry(0.9, H), new THREE.MeshBasicMaterial({ map: rulerTexture(H, P.ink), transparent: true, depthWrite: false }), null, R + 0.95, B + H / 2, 0.06); ruler.castShadow = false;
    const ptrG = new THREE.ConeGeometry(0.28, 0.6, 3); ptrG.rotateZ(Math.PI / 2); this.pointer = this.m(ptrG, new THREE.MeshBasicMaterial({ color: this.prodColor }), null, R + 0.45, B, 0.1); this.pointer.castShadow = false;
    this.levelL = this.label('t3d-lvl', '', new THREE.Vector3(R + 1.6, B, 0.1));
    // high-level and operating-limit ticks on the scale, with their labels
    const tick = new THREE.BoxGeometry(0.9, 0.07, 0.07);
    this.hlaTick = this.m(tick, mt.hla, null, R + 0.95, B + M.lvlHla, 0.1); this.mocTick = this.m(tick, mt.moc, null, R + 0.95, B + M.lvlMoc, 0.1);
    this.hlaL = this.label('t3d-mark t3d-hla', 'High level', new THREE.Vector3(R + 1.6, B + M.lvlHla, 0.1));
    this.mocL = this.label('t3d-mark', 'Operating limit', new THREE.Vector3(R + 1.6, B + M.lvlMoc, 0.1));
    if (Math.abs(M.lvlMoc - M.lvlHla) < 0.45) this.mocL.below = true; // the two marks sit close: one label above, one below
    void k;
  }
  roofYAt(r) { const M = this.model; return this.B + M.H + (M.roof === 'efr' ? 0.9 : M.R * 0.16 * (1 - r / M.R)); }

  // parts that change with the view mode: shell, roof, product, floating deck, alarm rings, coils, jets
  buildBody() {
    if (this.body) {
      const shared = new Set(Object.values(this.mat));
      this.body.traverse(o => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose();
        if (o.material) for (const m of [].concat(o.material)) {
          if (shared.has(m)) continue;
          if (m.map !== this.jetTex && m.map !== this.layerTex) if(ownedTexture(m.map))m.map.dispose();
          m.dispose();
        }
      });
      this.scene.remove(this.body);
      if (this.deckL) { this.deckL.el.remove(); this.labels = this.labels.filter(L => L !== this.deckL); this.deckL = null; }
    }
    const g = this.body = new THREE.Group(); this.scene.add(g);
    const cut = this.mode === 'cut', a0 = cut ? CUT0 : 0, al = cut ? CUTL : Math.PI * 2, M = this.model, R = M.R, H = M.H, B = this.B, mt = this.mat, P = this.P;
    const xray = this.mode === 'xray', shellM = xray ? mt.xray : mt.shell;
    const shellG = new THREE.CylinderGeometry(R, R, H, 128, 1, true, a0, al), shell = this.m(shellG, shellM, g, 0, B + H / 2, 0); shell.renderOrder = xray ? 6 : 0; if (xray) shell.castShadow = false;
    if (cut) {
      // Keep the welds, paint and stair contact in place as the view changes.
      const uv = shellG.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (a0 + al * uv.getX(i)) / (2 * Math.PI));
    }
    if (cut) this.m(shellG, mt.inner, g, 0, B + H / 2, 0).castShadow = false;
    this.m(new THREE.CylinderGeometry(R + 0.18, R + 0.18, 0.06, 128, 1, false, a0, al), mt.dark, g, 0, B + 0.03, 0);
    if (cut) { [CUT0, 0].forEach(th => { const e = this.m(new THREE.BoxGeometry(0.09, H, 0.09), mt.cut, g); e.position.copy(polar(R, th, B + H / 2)); e.rotation.y = th; }); }
    // The opaque shader supplies the welds. Retain the physical outlines for X-ray.
    if (xray) for (let y = 2.4; y < H - 0.4; y += 2.4) this.ring(R + 0.012, 0.022, B + y, a0, al, mt.course, g);
    // roof
    if (M.roof === 'efr') {
      this.ring(R + 0.05, 0.09, B + H, a0, al, mt.steel, g); // top angle
      this.ring(R + 0.4, 0.14, B + H - 1.1, a0, al, mt.dark, g); // wind girder
    } else {
      const rise = R * 0.16, roofG = new THREE.ConeGeometry(R + 0.08, rise, 128, 1, true, a0, al), roof = this.m(roofG, xray ? mt.xray : mt.roof, g, 0, B + H + rise / 2, 0); roof.renderOrder = xray ? 6 : 0;
      if (cut) this.m(roofG, mt.inner, g, 0, B + H + rise / 2, 0).castShadow = false;
      if (cut) [140, 185, 230, 275, 320].forEach(d => { const th = d * DEG, rf = this.m(new THREE.BoxGeometry(0.1, 0.22, R * 0.98), mt.dark, g); rf.position.copy(polar(R * 0.49, th, B + H + rise * 0.5 - 0.18)); rf.rotation.order = 'YXZ'; rf.rotation.y = th; rf.rotation.x = Math.atan2(rise, R); rf.castShadow = false; });
      this.m(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 16), mt.steel, g, 0, B + H + rise + 0.2, 0); this.m(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 16), mt.steel, g, 0, B + H + rise + 0.5, 0);
    }
    // alarm rings inside the shell
    this.hlaRing = this.ring(R - 0.04, 0.07, B + M.lvlHla, a0, al, mt.hla, g); this.ring(R - 0.04, 0.05, B + M.lvlMoc, a0, al, mt.moc, g);
    // heating coils (heated tanks): their ends cross the cut faces, so the section shows them
    if (M.heated) [0.3, 0.62].forEach((y, i) => this.ring(R * (0.6 + i * 0.18), clamp(R * 0.014, 0.08, 0.2), B + y, cut ? a0 - 0.03 : 0, cut ? al + 0.06 : Math.PI * 2, mt.copper, g));
    if (this.coilL) { this.coilL.el.remove(); this.labels = this.labels.filter(L => L !== this.coilL); this.coilL = null; }
    if (M.heated) this.coilL = this.label('t3d-tag', `Heating coils · ${M.heated} °C`, new THREE.Vector3(R * 0.69, B + 0.45, 0.2));
    // the product: one body clipped by the cut, the two cut faces shaded by temperature layer
    const Rl = R - 0.06, temps = M.layers.length ? M.layers.map(L => L.t) : [0], tex = this.layerTex = layerTexture(this.prodColor, temps);
    const side = new THREE.MeshStandardMaterial({ map: tex, emissive: this.prodColor, emissiveIntensity: 0.1, roughness: 0.3, metalness: 0, transparent: !cut, opacity: cut ? 1 : 0.85 });
    const top = new THREE.MeshStandardMaterial({ color: this.prodColor.clone().lerp(new THREE.Color(1, 1, 1), 0.12), emissive: this.prodColor, emissiveIntensity: 0.22, roughness: 0.12, metalness: 0, transparent: !cut, opacity: cut ? 1 : 0.88 });
    const liq = this.liq = new THREE.Group(); liq.position.y = B + 0.06; g.add(liq);
    const lg = new THREE.CylinderGeometry(Rl, Rl, 1, 128, 1, false, a0, al); lg.translate(0, 0.5, 0);
    const body = this.m(lg, [side, top, side], liq); body.renderOrder = 1; body.castShadow = false;
    if (cut) {
      const sec = new THREE.MeshStandardMaterial({ map: tex, emissive: this.prodColor, emissiveIntensity: 0.16, roughness: 0.5, side: THREE.DoubleSide });
      const fa = new THREE.PlaneGeometry(Rl, 1); fa.translate(Rl / 2, 0.5, 0); this.m(fa, sec, liq).castShadow = false;
      const fb = new THREE.PlaneGeometry(Rl, 1); fb.translate(-Rl / 2, 0.5, 0); fb.rotateY(Math.PI / 2); this.m(fb, sec, liq).castShadow = false;
    }
    this.surf = this.ring(Rl, 0.05, 0, a0, al, new THREE.MeshBasicMaterial({ color: this.prodColor.clone().lerp(new THREE.Color(1, 1, 1), 0.45) }), g); // surface line
    // floating deck: rides on the product, lands on its legs when the tank is nearly empty
    this.deck = null;
    if (M.roof !== 'cone') {
      const d = this.deck = new THREE.Group(); g.add(d);
      const efr = M.roof === 'efr';
      this.m(new THREE.CylinderGeometry(R - 0.24, R - 0.24, efr ? 0.14 : 0.08, 128, 1, false, a0, al), mt.deck, d, 0, 0.05, 0);
      if (efr) this.ring(R - 0.75, 0.34, 0.3, a0, al, mt.steel, d); // pontoon ring
      this.ring(R - 0.17, 0.09, 0.12, a0, al, mt.rubber, d); // rim seal
      [150, 210, 260, 300].forEach(dd => [0.45, 0.8].forEach(f => { const leg = this.m(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), mt.dark, d); leg.position.copy(polar(R * f, dd * DEG, -0.75)); leg.castShadow = false; }));
      this.m(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 16), mt.dark, d, 0, 0.2, 0);
      if (efr) { // rolling ladder from the gauger's platform down to the deck
        const lad = this.ladder = new THREE.Group(); g.add(lad); const Lh = this.ladLen = H * 0.98;
        [-0.32, 0.32].forEach(x => this.m(new THREE.BoxGeometry(0.06, 0.08, Lh), mt.steel, lad, x, 0, Lh / 2).castShadow = false);
        for (let z = 0.6; z < Lh; z += 0.8) this.m(new THREE.BoxGeometry(0.64, 0.04, 0.12), mt.steel, lad, 0, 0, z).castShadow = false;
      } else this.ladder = null;
      if (efr || cut || xray) this.deckL = this.label('t3d-tag', efr ? 'Floating roof · rides on the product' : 'Internal floating deck', new THREE.Vector3());
    } else { this.ladder = null; if (this.deckL) { this.deckL.el.remove(); this.labels = this.labels.filter(L => L !== this.deckL); this.deckL = null; } }
    // jets on the cut faces while product flows: in through the inlet and rising, down into the outlet
    this.jets = {};
    if (cut) ['in', 'out'].forEach(dir => { const jm = liquid(this.prodColor, this.jetTex); this.jets[dir] = { jm, mesh: null, lvl: -1 }; });
    // temperature band labels on the right cut face
    this.labels.filter(L => L.cls === 't3d-band').forEach(L => L.el.remove()); this.labels = this.labels.filter(L => L.cls !== 't3d-band');
    this.bandL = (cut || xray ? M.layers : []).map(() => this.label('t3d-band', '', new THREE.Vector3()));
    if (this.layerTex && this.oldTex && this.oldTex !== this.layerTex) this.oldTex.dispose(); this.oldTex = this.layerTex;
    tankDress(this, g, a0, al);
  }
  jetMesh(dir, lvl) { // a tube on the cut face from (or into) the nozzle, sized to the depth of product above it
    const J = this.jets[dir]; if (!J) return; const R = this.model.R, B = this.B, y0 = this.yN - 0.06 - B, pr = this.pr, rise = clamp(lvl - y0 - 0.4, 0.2, Math.max(0.4, this.model.H * 0.35)), off = pr * 1.1 + 0.05;
    const pts = dir === 'in' ? [new THREE.Vector3(R - 0.1, y0, off), new THREE.Vector3(R * 0.62, y0 + rise * 0.15, off), new THREE.Vector3(R * 0.4, y0 + rise * 0.6, off), new THREE.Vector3(R * 0.3, y0 + rise, off)]
      : [new THREE.Vector3(off, y0 + rise, R * 0.32), new THREE.Vector3(off, y0 + rise * 0.55, R * 0.45), new THREE.Vector3(off, y0 + rise * 0.12, R * 0.7), new THREE.Vector3(off, y0, R - 0.1)];
    if (J.mesh) { J.mesh.geometry.dispose(); J.mesh.removeFromParent(); }
    J.mesh = this.m(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, pr * 0.85, 10, false), J.jm, this.body, 0, B + 0.06, 0); J.mesh.castShadow = false; J.mesh.renderOrder = 5; J.lvl = lvl;
  }
  syncScene(M) {
    this.target = M.lvl;
    const forecast = M.finish == null ? null : M.finish / M.area;
    this.finishMark.visible = this.mode === 'cut' && forecast != null && forecast > 0 &&
      forecast < M.H && Math.abs(forecast - M.lvl) > 0.06;
    this.finishL.el.innerHTML = '';
    if (this.finishMark.visible) {
      this.finishMark.position.y = this.B + 0.06 + forecast;
      this.finishL.pos.set(M.R * 0.48, this.finishMark.position.y + 0.36, 0.2);
      this.finishL.el.innerHTML = `After transfers · ${nf(forecast, 2)} m`;
    }
    this.nozzles.forEach(N => {
      const on = N.dir === 'in' ? M.rin > 1 : M.rout > 1, rate = N.dir === 'in' ? M.rin : M.rout;
      N.fm.opacity = on ? 0.95 : 0; N.vm.color.copy(on ? this.prodColor : new THREE.Color(this.P.steelIn));
      N.L.el.innerHTML = on ? `<b><span class="t3d-long">${N.dir === 'in' ? 'In' : 'Out'} · </span><span class="t3d-sign">${N.dir === 'in' ? '+' : '−'}</span>${nf(rate)} kL/h</b>` : `<span>${N.dir === 'in' ? 'Inlet' : 'Outlet'}<em class="t3d-long"> · valve closed</em></span>`; N.L.el.dataset.on = String(on);
      const J = this.jets[N.dir]; if (J) J.jm.opacity = on ? 0.85 : 0;
    });
    this.mat.hla.color.set(M.over ? this.P.crit : this.P.hla); this.hlaL.el.dataset.over = String(M.over);
    this.hlaL.el.innerHTML = M.over ? 'High level · reached' : `<span class="t3d-long">High level · </span>${nf(this.k.hla / this.k.nominal * 100, 1)}%`; this.mocL.el.innerHTML = `<span class="t3d-long">Operating limit · </span>${nf(this.k.moc / this.k.nominal * 100, 1)}%`;
    this.bandL.forEach((L, i) => { const b = M.layers[i]; if (b) L.el.innerHTML = `<b>${nf(b.t, 1)} °C</b><span>${b.name}</span>`; });
    if (this.reduced) { this.levelCur = M.lvl; this.applyLevel(M.lvl); }
  }
  // place everything that follows the product level
  applyLevel(lvl) {
    const M = this.model, B = this.B, R = M.R, h = Math.max(0.02, lvl);
    this.liq.scale.y = h; this.surf.position.y = B + 0.06 + h;
    this.pointer.position.y = B + h; this.levelL.pos.set(R + 1.7, B + h, 0.1); this.levelL.el.innerHTML = `<b>${nf(lvl, 2)} m</b>`;
    this.hlaL.pos.y = B + M.lvlHla + (this.mocL.below ? -0.5 : 0.1); this.mocL.pos.y = B + M.lvlMoc + (this.mocL.below ? 0.6 : 0.1);
    if (this.deck) {
      const landed = lvl < 1.6, y = B + 0.06 + Math.max(h, 1.6) - 0.04; this.deck.position.y = y;
      if (this.deckL) { this.deckL.pos.set(-R * 0.25, y + 1.2, -R * 0.35); this.deckL.el.textContent = landed ? 'Floating roof · resting on its legs' : M.roof === 'efr' ? 'Floating roof · rides on the product' : 'Internal floating deck'; }
      if (this.ladder) { const TL = 112 * DEG, p0 = polar(R - 0.35, TL, B + M.H + 0.9), dy = p0.y - (y + 0.25), hz = Math.sqrt(Math.max(0, this.ladLen * this.ladLen - dy * dy)), p1 = polar(Math.max(-R * 0.6, R - 0.35 - Math.min(hz, R * 1.5)), TL, y + 0.25);
        this.ladder.position.copy(p0); this.ladder.lookAt(p1); }
    }
    // band labels sit on the right cut face, at the middle of each layer
    const n = this.bandL.length; this.bandL.forEach((L, i) => L.pos.set(0.15, B + 0.06 + h * (i + 0.5) / n, R * 0.62));
    Object.keys(this.jets || {}).forEach(dir => { const J = this.jets[dir]; if (J && (J.lvl < 0 || Math.abs(J.lvl - lvl) > 0.35)) this.jetMesh(dir, lvl); });
  }

  // ── camera ──
  fly(to, dur, from) {
    if (this.reduced || !dur) { this.cam.position.copy(to.pos); this.ctl.target.copy(to.look); this.ctl.update(); return; }
    const sp = from ? from.pos.clone() : this.cam.position.clone(), sl = from ? from.look.clone() : this.ctl.target.clone(), t0 = performance.now();
    if (this.flyAnim) this.anims = this.anims.filter(a => a !== this.flyAnim);
    this.anims.push(this.flyAnim = now => { const k = clamp((now - t0) / dur, 0, 1), e = ease(k); this.cam.position.lerpVectors(sp, to.pos, e); this.ctl.target.lerpVectors(sl, to.look, e); return k < 1; });
  }
  intro() {
    const from = { pos: this.home.pos.clone().multiplyScalar(1.2).add(new THREE.Vector3(0, this.model.H * .4, 0)), look: this.home.look.clone() };
    this.fly(this.home, 820, from);
  }

  // ── frame ──
  loop() {
    if (this.closed) return; this.raf = requestAnimationFrame(this.loop);
    if (this.lite) { const t0 = performance.now(); if (t0 - (this.lastF || 0) < 31) return; this.lastF = t0; }
    const dt = Math.min(0.08, this.clock.getDelta()), now = performance.now();
    this.anims = this.anims.filter(a => a(now));
    if (!this.reduced) {
      this.flowTex.offset.y += dt * 1.4; this.flowTexOut.offset.y -= dt * 1.4; this.jetTex.offset.x -= dt * 0.9; // pulses run toward the tank on the inlet, away on the outlet
      if (this.target != null && Math.abs(this.levelCur - this.target) > 0.0005) { this.levelCur += (this.target - this.levelCur) * Math.min(1, dt * 1.6); this.applyLevel(this.levelCur); }
    }
    if (this.stage && (this.frameN = (this.frameN || 0) + 1) % 600 === 0) this.stage.update(); // the sun moves with the run's clock
    this.ctl.update(); this.effects.render(this.scene, this.cam, this.stage ? this.stage.night : !this.P.light); this.placeLabels();
  }
  placeLabels() {
    const r = this.rend.domElement.getBoundingClientRect(), v = new THREE.Vector3(), items = [];
    this.labels.forEach(L => { v.copy(L.pos).project(this.cam); const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && L.el.innerHTML;
      if (!vis) { L.el.style.display = 'none'; return; } L.el.style.display = ''; const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height;
      const left = /t3d-(lvl|mark|flow)/.test(L.el.className), band = L.cls === 't3d-band';
      L.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${left || band ? '0' : '-50%'}, -50%)`;
      if (L.w == null || (this.fr = (this.fr || 0) + 1) % 30 === 0) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
      const bx = left || band ? x : x - L.w / 2; items.push({ L, pri: /t3d-lvl/.test(L.el.className) ? 0 : /t3d-(mark|flow)/.test(L.el.className) ? 1 : band ? 2 : 3, box: [bx - 3, y - L.h / 2 - 2, bx + L.w + 3, y + L.h / 2 + 2] }); });
    items.sort((a, b) => a.pri - b.pri);
    const now = performance.now(); if (!this.hudBoxes || now - this.hudAt > 500) { this.hudAt = now; this.hudBoxes = [...this.root.querySelectorAll('.tn-cam, .t3d-title, .t3d-live, .t3d-x, .t3d-left > *, .t3d-card, .t3d-modes')].map(el => { const q = el.getBoundingClientRect(); return [q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]; }).filter(b => b[2] > b[0] && b[3] > b[1]); }
    const placed = [...this.hudBoxes]; items.forEach(it => { const b = it.box, hit = b[0] < 0 || b[2] > r.width || b[1] < 0 || b[3] > r.height || placed.some(p => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]); it.L.el.style.opacity = hit ? '0' : '1'; if (!hit) placed.push(b); });
  }
  close(silent, fromPop) {
    if (this.closed) return; this.closed = true; clearInterval(this.timer); cancelAnimationFrame(this.raf); window.removeEventListener('keydown', this.onKey, true); window.removeEventListener('resize', this.onResize);
    if (this.onPop) window.removeEventListener('popstate', this.onPop);
    cancelAnimationFrame(this.openFrame); clearTimeout(this.startTimer); clearTimeout(this.focusTimer);
    const done = () => {
      try {
        this.effects?.dispose(); this.stage?.dispose();
        this.ctl?.dispose();
        const resources = new Set([this.env, this.key?.shadow, this.flowTex, this.flowTexOut, this.jetTex, ...Object.values(this.mat || {})]);
        this.scene?.traverse(o => {
          if (o.isInstancedMesh) resources.add(o);
          if (o.geometry) resources.add(o.geometry);
          if (o.material) for (const m of [].concat(o.material)) { if(ownedTexture(m.map))resources.add(m.map); resources.add(m); }
        });
        for (const r of resources) r?.dispose?.();
      } finally {
        this.rend?.dispose();
        this.rend?.forceContextLoss();
        this.root.remove();
      }
    };
    if (silent || this.reduced) done(); else { this.root.classList.remove('on'); setTimeout(done, 260); }
    if (OPEN === this) OPEN = null; if (this.prevFocus && this.prevFocus.focus) try { this.prevFocus.focus({ preventScroll: true }); } catch (e) {}
    if (this.onPop && !fromPop && history.state && history.state.t3d) history.back();
    if (!silent && this.onClose) this.onClose();
  }
}

const CSS = `
.t3d{position:fixed;inset:0;z-index:300;background:#07080a;color:#f4f5f6;font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .26s cubic-bezier(.2,.7,.2,1);--panel:rgba(14,15,18,.78);--line:rgba(255,255,255,.09);--ink2:#c3c7cd;--ink3:#8c929a;--acc:#5f87f2;--run:#34c274;--warn:#f2a43a;--crit:#f0473d}
.t3d.on{opacity:1}
.t3d-light{background:#e9eaec;color:#171a20;--panel:rgba(255,255,255,.84);--line:rgba(23,26,32,.08);--ink2:#393c41;--ink3:#5c5e62;--acc:#3e6ae1;--run:#1f8f4e;--warn:#c27a00;--crit:#cf3b2e}
.t3d-stage{position:absolute;inset:0}.t3d-stage canvas{display:block;width:100%;height:100%;outline:none}
.t3d-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.t3d-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 45%,transparent 50%,rgba(0,0,0,.55) 100%)}.t3d-light .t3d-vig{background:radial-gradient(120% 90% at 50% 45%,transparent 55%,rgba(0,0,0,.07) 100%)}
.t3d-scrim{position:absolute;left:0;top:0;bottom:0;width:400px;pointer-events:none;background:linear-gradient(90deg,rgba(7,8,10,.86) 0,rgba(7,8,10,.55) 55%,rgba(7,8,10,0) 100%)}.t3d-light .t3d-scrim{background:linear-gradient(90deg,rgba(233,234,236,.92) 0,rgba(233,234,236,.6) 55%,rgba(233,234,236,0) 100%)}
.t3d-lab{position:absolute;left:0;top:0;white-space:nowrap;transition:opacity .25s;display:flex;align-items:baseline;gap:6px;padding:4px 9px;border-radius:8px;background:var(--panel);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 0 0 1px var(--line);font-size:12px;line-height:1.25;will-change:transform}
.t3d-lab b{font-weight:500;font-size:12.5px}.t3d-lab span{color:var(--ink3)}
.t3d-tag{font-size:11.5px;color:var(--ink3);padding:3px 8px}.t3d-sign{display:none}
.t3d-lvl{box-shadow:0 0 0 1.5px var(--ink2)}.t3d-lvl b{font-size:14px}
.t3d-mark{font-size:11.5px;color:var(--ink2);padding:3px 8px}.t3d-mark span{color:inherit}.t3d-lab em{font-style:normal}.t3d-hla{color:var(--warn)}.t3d-hla[data-over="true"]{color:var(--crit);box-shadow:0 0 0 1.5px var(--crit)}
.t3d-flow[data-on="true"]{box-shadow:0 0 0 1.5px var(--run)}.t3d-flow[data-on="true"] b,.t3d-flow[data-on="true"] b span{color:var(--run)}
.t3d-band{padding:3px 8px;flex-direction:row-reverse}.t3d-band b{font-size:12.5px}
.t3d-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:16px;padding:22px 26px;pointer-events:none}
.t3d-title{display:flex;flex-direction:column;gap:4px;min-width:0}
.t3d-title h2{margin:0;font-size:30px;font-weight:500;letter-spacing:-.025em;line-height:1.1}
.t3d-title h2 small{font-size:15px;font-weight:400;color:var(--ink3);letter-spacing:0;margin-left:10px}
.t3d-k{font-size:13.5px;color:var(--ink3)}
.t3d-live{margin-left:auto;display:flex;align-items:center;gap:8px;height:38px;padding:0 14px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);font-size:13px;color:var(--ink2);white-space:nowrap;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.t3d-live i{width:8px;height:8px;border-radius:50%;background:var(--ink3)}.t3d-live[data-state="on"] i{background:var(--run);box-shadow:0 0 0 4px color-mix(in srgb,var(--run) 25%,transparent);animation:t3dp 2s ease-in-out infinite}
@keyframes t3dp{50%{opacity:.45}}
.t3d-x{pointer-events:auto;width:38px;height:38px;flex:none;border-radius:50%;border:0;background:var(--panel);box-shadow:0 0 0 1px var(--line);color:inherit;display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);transition:background-color .2s}
.t3d-x:hover{background:color-mix(in srgb,var(--panel) 60%,#888)}.t3d-x:focus-visible,.t3d-modes button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.t3d-left,.t3d-right{position:absolute;top:104px;bottom:96px;display:flex;flex-direction:column;gap:14px;overflow:auto;scrollbar-width:none}
.t3d-left::-webkit-scrollbar,.t3d-right::-webkit-scrollbar{display:none}
.t3d-left{left:26px;width:300px}.t3d-right{right:26px;width:320px}
.t3d-big{display:flex;flex-direction:column;gap:2px;padding:2px 0}
.t3d-l{font-size:12.5px;color:var(--ink3)}
.t3d-big b{font-size:40px;font-weight:300;letter-spacing:-.035em;line-height:1.02;text-shadow:0 2px 18px rgba(0,0,0,.35)}
.t3d-light .t3d-big b{text-shadow:none}
.t3d-big b small{font-size:15px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:6px}
.t3d-over b{color:var(--crit)}
.t3d-s{font-size:12.5px;color:var(--ink2)}
.t3d-prog{position:relative;height:4px;border-radius:4px;background:var(--line);margin:-4px 0 4px}.t3d-prog i{display:block;height:100%;background:currentColor;border-radius:4px;transition:width .6s}
.t3d-prog em{position:absolute;top:-4px;width:2px;height:12px;margin-left:-1px;background:var(--warn);border-radius:1px}
.t3d-card{padding:18px;border-radius:18px;background:var(--panel);box-shadow:0 0 0 1px var(--line),0 20px 50px rgba(0,0,0,.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;flex-direction:column;gap:14px}
.t3d-light .t3d-card{box-shadow:0 0 0 1px var(--line),0 16px 40px rgba(0,0,0,.08)}
.t3d-dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0;font-size:12.5px}.t3d-dl dt{color:var(--ink3)}.t3d-dl dd{margin:0;text-align:right;font-weight:500;overflow-wrap:anywhere}
.t3d-layers,.t3d-mvs{display:flex;flex-direction:column;gap:2px;font-size:12.5px}
.t3d-layers div{display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid var(--line)}.t3d-layers div:first-of-type{margin-top:4px}.t3d-layers span{color:var(--ink2)}.t3d-layers b{font-weight:500}
.t3d-mv{display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px solid var(--line)}.t3d-mv:first-of-type{margin-top:4px}
.t3d-mv span:last-child{display:flex;flex-direction:column;gap:1px;min-width:0}.t3d-mv b{font-weight:500}.t3d-mv em{font-style:normal;color:var(--ink3);overflow-wrap:anywhere}
.t3d-dot{width:8px;height:8px;border-radius:50%;margin-top:5px;flex:none;background:var(--run)}.t3d-dot[data-dir="out"]{background:var(--acc)}
.t3d-modes{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:6px;padding:6px;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.t3d-modes button{height:36px;padding:0 16px;border:0;border-radius:99px;background:transparent;color:var(--ink2);font:inherit;font-size:13.5px;font-weight:500;cursor:pointer;transition:background-color .2s,color .2s}
.t3d-modes button:hover{background:var(--line)}
.t3d-modes button[aria-pressed="true"]{background:#f4f5f6;color:#0a0b0d}.t3d-light .t3d-modes button[aria-pressed="true"]{background:#171a20;color:#fff}
.t3d-hint{position:absolute;left:26px;bottom:32px;font-size:12px;color:var(--ink3);pointer-events:none}
.t3d-empty{color:var(--ink3)}
.t3d-loading .t3d-stage::after{content:'Building the 3D tank…';position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:var(--ink3);font-size:14px}
.t3d-nogl .t3d-stage{display:grid;place-items:center}.t3d-nogl .t3d-stage::after{content:'3D needs WebGL, which this browser has turned off. The live figures are still shown.';color:var(--ink3);font-size:14px;max-width:420px;text-align:center}
.t3d-nogl .t3d-hint,.t3d-nogl .t3d-modes{display:none}
@media (min-width:901px){.t3d-left,.t3d-right{max-width:20vw}}
@media (max-width:900px){.t3d-top{padding:12px 14px;gap:10px}.t3d-k{font-size:11.5px}.t3d-title h2{font-size:22px}.t3d-title h2 small{display:block;margin:2px 0 0;font-size:13px}
  .t3d-live{height:30px;padding:0 10px;font-size:11.5px}.t3d-x{width:34px;height:34px}
  .t3d-left{top:auto;bottom:74px;left:12px;right:12px;width:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 12px;padding:10px 14px;border-radius:14px;background:var(--panel);box-shadow:0 0 0 1px var(--line);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);overflow:visible}
  .t3d-left .t3d-big b{font-size:22px}.t3d-left .t3d-big b small{font-size:11.5px;margin-left:3px}.t3d-left .t3d-l{font-size:11px}.t3d-left .t3d-s{display:none}.t3d-left .t3d-prog{display:none}
  .t3d-right,.t3d-scrim,.t3d-hint{display:none}.t3d-modes{bottom:16px}.t3d-modes button{height:32px;padding:0 14px;font-size:12.5px}
  .t3d-lab{font-size:11px;padding:3px 7px}.t3d-lab b{font-size:11.5px}.t3d-tag{display:none}.t3d-long{display:none}.t3d-sign{display:inline}}
@media (max-width:460px){.t3d-left .t3d-big{min-width:0}.t3d-left .t3d-big b{font-size:clamp(16px,5vw,21px);white-space:nowrap}.t3d-left .t3d-big b small{font-size:10.5px}}
@media (max-width:900px) and (max-height:500px){.t3d-left{display:none}}
@media (prefers-reduced-motion:reduce){.t3d,.t3d *{transition:none!important;animation:none!important}}
`;
