// Product tanker and jetty for the 3D view, built at real scale from the vessel's particulars.
// The hull is lofted from cross-sections (full midbody, fine flared bow with raked stem, transom stern, sheer),
// painted like a working tanker; deck, accommodation and fittings follow common product-tanker layouts.
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

// seeded choices, so a given vessel always wears the same livery on every device
export function seededRng(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } let a = h >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pickR = (r, a) => a[Math.floor(r() * a.length)];
const TOPSIDES = [[0.022, 0.040, 0.070], [0.008, 0.009, 0.011], [0.012, 0.035, 0.022], [0.060, 0.065, 0.075], [0.075, 0.012, 0.012], [0.010, 0.045, 0.140]];
const DECKS = [0x5e2a23, 0x5e2a23, 0x3e5446, 0x6b6e72];
const FUNNELS = [[0x2b3038, 0xb8342a], [0xe8eaec, 0x1d4fa0], [0x1d3f7a, 0xf2c230], [0x2b3038, 0x2f9a5a], [0xd8dadd, 0xb8342a], [0x8a1f1a, 0xe8eaec]];
export const PORTS = ['Jakarta', 'Tanjung Priok', 'Surabaya', 'Batam', 'Palembang', 'Makassar', 'Belawan', 'Balikpapan', 'Dumai', 'Semarang', 'Cilacap', 'Pontianak'];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.6, metalness: o.m ?? 0.1, ...(o.e != null ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.map ? { map: o.map } : {}), ...(o.side ? { side: o.side } : {}), ...(o.vc ? { vertexColors: true } : {}), ...(o.t != null ? { transparent: true, opacity: o.t, depthWrite: false } : {}) });
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// hull form: half-beam, bottom and deck height along the length (t = 0 stern … 1 bow)
function form(L, B, D, T) {
  const hb = t => t < 0.1 ? B / 2 * (0.84 + 0.16 * smooth(0, 0.1, t)) : t <= 0.66 ? B / 2 : B / 2 * Math.pow(Math.max(0, 1 - Math.pow((t - 0.66) / 0.34, 1.8)), 0.62);
  const n = t => t < 0.1 ? 3.2 + 2.8 * smooth(0, 0.1, t) : t <= 0.66 ? 6 : 6 - 4.2 * Math.pow((t - 0.66) / 0.34, 1.1);
  const bot = t => -T + (t > 0.9 ? 3.4 * Math.pow((t - 0.9) / 0.1, 2) : 0) + (t < 0.07 ? 3.0 * Math.pow(1 - t / 0.07, 1.6) : 0);
  const deck = t => (D - T) + (t < 0.5 ? 0.7 * Math.pow((0.5 - t) / 0.5, 2) : 2.2 * Math.pow((t - 0.5) / 0.5, 2.3)) + 2.0 * smooth(0.89, 0.92, t); // sheer and forecastle
  return { hb, n, bot, deck };
}
function section(f, t, s) { // point on the starboard section from keel (s = 0) to deck edge (s = 1)
  const yT = f.deck(t), yB = f.bot(t), H = yT - yB, n = f.n(t), ph = s * Math.PI / 2;
  return [f.hb(t) * Math.pow(Math.sin(ph), 2 / n), yT - H * Math.pow(Math.cos(ph), 2 / n)];
}
function hullGeometry(L, B, D, T, f) {
  const NS = 84, M = 22, pos = [], col = [], idx = [];
  const red = new THREE.Color(0x7a2219), boot = new THREE.Color(0x121416), top = new THREE.Color(0x1b2633), white = new THREE.Color(0xd8dadd), redTop = 1.25, bootTop = 1.85;
  const paint = (y, yT) => y < redTop ? red : y < bootTop ? boot : y > yT - 0.32 ? white : top;
  [1, -1].forEach(sd => { for (let i = 0; i <= NS; i++) { const t = i / NS, x = -L / 2 + t * L, yT = f.deck(t); for (let k = 0; k <= M; k++) { const [z, y] = section(f, t, k / M); pos.push(x, y, sd * z); const c = paint(y, yT); col.push(c.r, c.g, c.b); } } });
  const side = (sd, i, k) => (sd > 0 ? 0 : (NS + 1) * (M + 1)) + i * (M + 1) + k;
  [1, -1].forEach(sd => { for (let i = 0; i < NS; i++) for (let k = 0; k < M; k++) { const a = side(sd, i, k), b = side(sd, i + 1, k), c = side(sd, i + 1, k + 1), d = side(sd, i, k + 1); if (sd > 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); } });
  // transom plate
  const c0 = pos.length / 3, yC = (f.deck(0) + f.bot(0)) / 2; pos.push(-L / 2, yC, 0); col.push(top.r, top.g, top.b);
  for (let k = 0; k < M; k++) { idx.push(c0, side(1, 0, k + 1), side(1, 0, k)); idx.push(c0, side(-1, 0, k), side(-1, 0, k + 1)); }
  idx.push(c0, side(-1, 0, M), side(1, 0, M));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function deckGeometry(L, f, inset = 0.25) {
  const NS = 84, pos = [], idx = [];
  for (let i = 0; i <= NS; i++) { const t = i / NS, x = -L / 2 + t * L, z = Math.max(0, f.hb(t) - inset), y = f.deck(t) - 0.03; pos.push(x, y, z, x, y, -z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function waterlineFoam(L, f) { // thin foam band hugging the hull where it meets the water
  const NS = 84, pos = [], idx = [], zAt = t => { let lo = 0, hi = 1; for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2; if (section(f, t, m)[1] < 0) lo = m; else hi = m; } return section(f, t, lo)[0]; };
  [1, -1].forEach((sd, si) => { for (let i = 0; i <= NS; i++) { const t = i / NS, x = -L / 2 + t * L, z = zAt(t); pos.push(x, 0.04, sd * (z + 0.05), x, 0.04, sd * (z + 0.9 + 0.6 * Math.sin(i * 1.7))); if (i) { const b = si * (NS + 1) * 2 + (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

import { parts } from './model-parts.js';
import { coupling } from './fluid3d.js';
export function makeTanker(o) {
  const rr = seededRng('ship:' + o.name), top3 = pickR(rr, TOPSIDES), deckC = pickR(rr, DECKS), [funC, bandC] = pickR(rr, FUNNELS), tiers = 4 + Math.floor(rr() * 3), strake = rr() < 0.7, crane = rr() < 0.85, redTop = 0.6 + rr() * 1.2;
  const L = o.loa, B = o.beam, T = o.draft, D = Math.max(T + 4.5, B * 0.5), f = form(L, B, D, T), g = new THREE.Group(), add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const X = t => -L / 2 + t * L, deckAt = x => f.deck((x + L / 2) / L);
  // hull, deck, foam
  // hull paint by height, crisp lines: antifouling red up to just above the waterline, black boot-top, dark topsides, white sheer strake
  const hm = std(0xffffff, { r: 0.5, m: 0.25, side: THREE.DoubleSide }), deckTopAt = (D - T);
  hm.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHY; varying float vHX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHY = position.y; vHX = position.x;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHY; varying float vHX;').replace('#include <color_fragment>', `#include <color_fragment>
      float u = clamp((vHX + ${(L / 2).toFixed(2)}) / ${L.toFixed(2)}, 0.0, 1.0);
      float sheer = (u < 0.5 ? 0.7 * pow((0.5 - u) / 0.5, 2.0) : 2.2 * pow((u - 0.5) / 0.5, 2.3)) + 2.0 * smoothstep(0.89, 0.92, u);
      float top = ${deckTopAt.toFixed(2)} + sheer;
      vec3 c = vHY < ${redTop.toFixed(2)} ? vec3(0.20, 0.018, 0.012) : (vHY < ${(redTop + 0.6).toFixed(2)} ? vec3(0.006, 0.007, 0.008) : vec3(${top3.map(v => v.toFixed(3)).join(', ')}));
      ${strake ? 'if (vHY > top - 0.38) c = vec3(0.70, 0.71, 0.72);' : ''}
      // Welded plate rhythm, variable paint below the scuppers and waterline.
      vec2 seam = abs(fract(vec2(vHX * 0.14, vHY * 0.42)) - 0.5);
      float panel = smoothstep(0.004, 0.014, min(seam.x, seam.y));
      float streak = pow(max(0.0, sin(vHX * 3.0) * sin(vHX * 0.71)), 10.0);
      c *= (0.87 + 0.13 * panel) * (0.84 + 0.16 * smoothstep(0.0, 2.0, vHY));
      c += vec3(0.022, 0.008, 0.002) * streak * smoothstep(top - 2.3, top, vHY);
      // Metric graduation strokes printed on the hull, referenced to keel depth.
      float offset = min(abs(vHX + ${(L * 0.37).toFixed(2)}), abs(vHX - ${(L * 0.31).toFixed(2)}));
      float height = vHY + ${T.toFixed(2)};
      if (vHY < top - 1.3 && mod(height, 0.2) < 0.065 && offset < (mod(height, 1.0) < 0.1 ? 0.31 : 0.15)) c = vec3(0.82);
      diffuseColor.rgb = c;`);
  };
  const hull = new THREE.Mesh(hullGeometry(L, B, D, T, f), hm); hull.castShadow = hull.receiveShadow = true; g.add(hull);
  const deck = new THREE.Mesh(deckGeometry(L, f), std(deckC, { r: 0.85, side: THREE.DoubleSide })); deck.receiveShadow = true; g.add(deck);
  g.add(new THREE.Mesh(waterlineFoam(L, f), new THREE.MeshBasicMaterial({ color: 0xe9f1f4, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })));
  const steel = std(0xc9ced4, { m: 0.75, r: 0.35 }), white = std(0xe8eaec, { r: 0.45 }), grey = std(0x8f969e, { m: 0.5, r: 0.45 }), redPipe = std(0xb3392b, { m: 0.4, r: 0.45 }), yellow = std(0xe8a92a, { m: 0.3, r: 0.45 }), dark = std(0x23272d, { m: 0.4, r: 0.5 }), glass = std(0x0b1016, { m: 0.6, r: 0.12, e: 0x2d3d55, ei: o.light ? 0.04 : 0.22 });
  // deck-edge handrails with stanchions
  const railPts = (sd, h) => { const out = []; for (let t = 0.1; t <= 0.965; t += 0.01) out.push(new THREE.Vector3(X(t), f.deck(t) + h, sd * Math.max(0.2, f.hb(t) - 0.12))); return out; };
  [1, -1].forEach(sd => { [1.05, 0.55].forEach(h => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts(sd, h)), 160, 0.03, 4), steel))); });
  const stN = Math.floor(L * 0.86 / 2.4), stan = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 4), steel, stN * 2), m4 = new THREE.Matrix4();
  for (let i = 0; i < stN; i++) { const t = 0.1 + i / stN * 0.86; [1, -1].forEach((sd, j) => { m4.makeTranslation(X(t), f.deck(t) + 0.52, sd * Math.max(0.2, f.hb(t) - 0.12)); stan.setMatrixAt(i * 2 + j, m4); }); } g.add(stan);
  // cargo pipe rack along the centreline, catwalk above it, supports
  const x0 = X(0.2), x1 = X(0.86), len = x1 - x0, xm = (x0 + x1) / 2, dY = deckAt(xm);
  [-0.85, 0, 0.85].forEach((z, i) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(i === 1 ? 0.32 : 0.26, i === 1 ? 0.32 : 0.26, len, 14), i === 1 ? redPipe : grey); p.rotation.z = Math.PI / 2; add(p, xm, dY + 1.0, z); });
  const deckKit=parts(g,false), longitudinal=new THREE.Vector3(1,0,0);
  const bays=Math.max(4,Math.round(len/13));
  for(let j=0;j<bays;j++){
    const x=x0+(j+.5)*len/bays;
    for(const z of [-.85,0,.85])coupling(deckKit,new THREE.Vector3(x,dY+1,z),longitudinal,z===0?.32:.26);
    for(const s of [-1,1]){
      const zz=s*B*.29, y=deckAt(x);
      deckKit.run([[x,dY+1,s*.85],[x,dY+1.56,s*1.06],[x,dY+1.56,zz],[x,y+.35,zz]],.117,'#c6c7bb');
      deckKit.cyl(x,y+.33,zz,.53,.54,'#647078','drum');
      deckKit.cyl(x,y+.64,zz,.63,.11,'#d3dbd5','drum');
      for(let a=0;a<8;a++)deckKit.cyl(x+.49*Math.sin(a*Math.PI/4),y+.73,zz+.49*Math.cos(a*Math.PI/4),.049,.13,'#495864');
      deckKit.cyl(x,y+1.1,zz+s*.85,.061,2.14,'#dccb7d');
      deckKit.put('hoop','#e34223',new THREE.Vector3(x,y+2.17,zz+s*.85),.41,2.25,.41);
    }
    for(const z of [1.32,2.48])deckKit.box(x,dY+3.01,z,.055,1.16,.055,'#c8d5d9');
  }
  for(let x=x0;x<x1;x+=.37)deckKit.box(x,dY+2.513,1.9,.087,.026,1.15,'#596670');
  deckKit.finish();
  const nSup = Math.floor(len / 6) + 1, posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6), grey, nSup * 3), bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 3.6), grey, nSup * 2);
  for (let i = 0; i < nSup; i++) { const x = x0 + i * 6; [-1.25, 1.25, 2.5].forEach((z, j) => { m4.makeTranslation(x, dY + 1.2, z); posts.setMatrixAt(i * 3 + j, m4); }); [0.7, 2.38].forEach((y, j) => { m4.makeTranslation(x, dY + y, 0.6); bars.setMatrixAt(i * 2 + j, m4); }); }
  g.add(posts); g.add(bars);
  add(new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 1.2), grey), xm, dY + 2.45, 1.9); [1.32, 2.48].forEach(z => g.add(add(new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.04), steel), xm, dY + 3.4, z)));
  // tank domes, P/V vent risers, hatches
  for (let i = 0; i < 6; i++) { const x = x0 + 6 + i * (len - 12) / 5; [-1, 1].forEach(sd => { const dm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.55, 18), grey); add(dm, x, deckAt(x) + 0.28, sd * B * 0.3);
    const vr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8), steel); add(vr, x + 2.2, deckAt(x) + 1.3, sd * B * 0.2); const vc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.4, 10), redPipe); add(vc, x + 2.2, deckAt(x) + 2.7, sd * B * 0.2); }); }
  // midships manifold on the jetty side (+z): header, three risers with valves, handwheels and flanges; drip tray; hose crane
  const mx = 0, mz = B / 2 - 1.6, mY = deckAt(mx);
  add(new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 2.6), grey), mx, mY + 0.07, mz);
  const hdr = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 8.4, 14), redPipe); hdr.rotation.z = Math.PI / 2; add(hdr, mx, mY + 0.55, mz - 1.0);
  [-3, 0, 3].forEach((dx, i) => { const x = mx + dx;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 14), redPipe), x, mY + 1.0, mz - 1.0);
    const el = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 14), redPipe); el.rotation.x = Math.PI / 2; add(el, x, mY + 1.45, mz - 0.3);
    const vb = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.44, 0.38, 2, 0.06), redPipe); add(vb, x, mY + 1.45, mz - 0.55);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), steel), x, mY + 1.95, mz - 0.55);
    const hw = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 20), yellow); hw.rotation.x = Math.PI / 2; add(hw, x, mY + 2.22, mz - 0.55);
    const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 20), steel); fl.rotation.x = Math.PI / 2; add(fl, x, mY + 1.45, mz + 0.42);
  });
  const cx = mx - 7, cz = B / 2 - 2.6; if (crane) { add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 3.6, 14), white), cx, mY + 1.8, cz);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 9.5), white); jib.rotation.x = -0.35; add(jib, cx, mY + 4.9, cz + 3.6);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 4.4, 4), dark), cx, mY + 4.5, cz + 7.8); }
  // accommodation: five tiers stepping back, window bands, wraparound bridge with wings, compass deck, radar mast, funnel, lifeboat
  const ax0 = X(0.035), aDepth = L * 0.115, aY = deckAt(ax0 + aDepth / 2), tierH = 2.85, cols = 22, win = canvasTex(1024, 64, (x, w, h) => { x.fillStyle = '#e6e8ea'; x.fillRect(0, 0, w, h); for (let i = 0; i < cols; i++) { const x0 = 10 + i * (w / cols), ww = w / cols - 20; x.fillStyle = '#b9bec4'; x.fillRect(x0 - 2, 8, ww + 4, h - 16); const gr = x.createLinearGradient(0, 10, 0, h - 10); gr.addColorStop(0, '#3b4a5c'); gr.addColorStop(1, '#1c2530'); x.fillStyle = gr; x.fillRect(x0, 10, ww, h - 20); } }),
    lit = canvasTex(1024, 64, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); for (let i = 0; i < cols; i++) if ((i * 7) % 6 === 0) { x.fillStyle = '#ffd99a'; x.fillRect(10 + i * (w / cols), 10, w / cols - 20, h - 20); } });
  const winMat = new THREE.MeshStandardMaterial({ map: win, emissiveMap: lit, emissive: 0xffffff, emissiveIntensity: o.light ? 0 : 1.15, roughness: 0.3, metalness: 0.15 });
  for (let i = 0; i < tiers; i++) { const w = B * 0.86 - i * 0.7, dp = aDepth - i * 1.1, xc = ax0 + dp / 2, y = aY + tierH * (i + 0.5);
    add(new THREE.Mesh(new RoundedBoxGeometry(dp, tierH - 0.05, w, 2, 0.2), white), xc, y, 0);
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, 1.0), winMat); fw.rotation.y = Math.PI / 2; add(fw, ax0 + dp + 0.02, y + 0.15, 0);
    [-1, 1].forEach(sd => { const sw = new THREE.Mesh(new THREE.PlaneGeometry(dp * 0.86, 1.0), winMat); if (sd < 0) sw.rotation.y = Math.PI; add(sw, xc, y + 0.15, sd * (w / 2 + 0.02)); });
    const deckEdge = new THREE.Mesh(new THREE.BoxGeometry(dp + 0.5, 0.16, w + 0.5), white); add(deckEdge, xc + 0.1, y + tierH / 2, 0); }
  const bY = aY + tierH * tiers, bDp = aDepth - 6.0, bx = ax0 + bDp / 2 + 1.0;
  add(new THREE.Mesh(new RoundedBoxGeometry(bDp, 3.1, B * 0.7, 2, 0.25), white), bx, bY + 1.55, 0);
  const bw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, B * 0.68), glass); bw.rotation.z = -0.22; add(bw, bx + bDp / 2 + 0.12, bY + 1.85, 0);
  [-1, 1].forEach(sd => { add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, B * 0.17 + 1.2), white), bx + bDp / 2 - 1.7, bY + 0.15, sd * (B * 0.35 + B * 0.085 + 0.6));
    const wr = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.04, 0.04), steel); add(wr, bx + bDp / 2 - 1.7, bY + 1.25, sd * (B / 2 + 1.15)); const wg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.1), glass); wg.rotation.y = sd > 0 ? 0 : Math.PI; add(wg, bx + bDp / 2 - 1.2, bY + 1.85, sd * (B * 0.35 + 0.03)); });
  add(new THREE.Mesh(new THREE.BoxGeometry(bDp + 0.4, 0.18, B * 0.72), white), bx, bY + 3.2, 0);
  const mastX = bx - 0.5, mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 5.2, 10), white); add(mast, mastX, bY + 5.8, 0);
  add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.2), white), mastX, bY + 6.8, 0);
  const radars = [new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 3.2), grey), new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 2.4), grey)]; add(radars[0], mastX + 0.4, bY + 7.6, 0); add(radars[1], mastX + 1.6, bY + 4.1, 0);
  const funX = ax0 + 3.2, fun = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 6.2, 28), std(funC, { m: 0.3, r: 0.5 })); fun.scale.z = 1.7; fun.rotation.z = 0.1; add(fun, funX, bY + 3.6, 0);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.86, 1.1, 28), std(bandC, { r: 0.5 })); band.scale.z = 1.7; band.rotation.z = 0.1; add(band, funX + 0.18, bY + 4.4, 0);
  [-0.7, 0.7].forEach(z => add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 12), dark), funX - 0.4, bY + 7.2, z * 1.4));
  const lb = new THREE.Mesh(new THREE.CapsuleGeometry(1.0, 5.2, 6, 16), std(0xf06a1c, { r: 0.5 })); lb.rotation.z = Math.PI / 2 + 0.55; add(lb, X(0.012), aY + 2.4, -B * 0.18);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.25, 2.6), grey); ramp.rotation.z = 0.55; add(ramp, X(0.014), aY + 1.3, -B * 0.18);
  // forecastle: windlasses, foremast, anchor pockets
  const fx = X(0.95), fY = f.deck(0.95); [-1, 1].forEach(sd => { add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), grey), fx - 3, fY + 0.55, sd * 2.2); const ap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.2), dark); add(ap, X(0.93), fY - 2.0, sd * (f.hb(0.93) + 0.02)); });
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 9, 8), white), X(0.9), fY + 4.5, 0);
  // Floodlights, aerials and satellite domes above the bridge.
  const beacon = new THREE.MeshBasicMaterial({ color: 0xffe2a7, toneMapped: false });
  for (const s of [-1, 1]) {
    const az = s * B * 0.24;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 1, 12), grey), bx + 1.2, bY + 3.72, az);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.73, 16, 10), white), bx + 1.2, bY + 4.68, az);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 5.25, 6), grey), bx + 1.9, bY + 5.8, az * 1.22);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.42), beacon), mastX, bY + 6.97, 2.35 * s);
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 3.8), white), X(0.9), fY + 7.18, 0);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), beacon), X(0.9), fY + 9.15, 0);
  // names: bow on both sides, stern with port of registry
  const nameTex = canvasTex(1024, 140, (x, w, h) => { x.fillStyle = '#ffffff'; x.font = "600 92px 'Hanken Grotesk', Arial, sans-serif"; const tw = x.measureText(o.name.toUpperCase()).width, k = Math.min(1, (w - 40) / tw); x.font = `600 ${Math.floor(92 * k)}px 'Hanken Grotesk', Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.name.toUpperCase(), w / 2, h / 2 + 4); });
  const tN = 0.76, nx = X(tN), slope = Math.atan2(f.hb(tN - 0.02) - f.hb(tN + 0.02), 0.04 * L), nW = Math.min(11, B * 0.42);
  [1, -1].forEach(sd => { const nm = new THREE.Mesh(new THREE.PlaneGeometry(nW, nW * 0.137), new THREE.MeshBasicMaterial({ map: nameTex, transparent: true, depthWrite: false })); nm.rotation.y = sd > 0 ? -slope : Math.PI + slope; nm.position.set(nx, f.deck(tN) - 2.0, sd * (f.hb(tN) + 0.18)); g.add(nm); });
  const sternTex = canvasTex(1024, 280, (x, w, h) => { x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = "600 92px 'Hanken Grotesk', Arial, sans-serif"; const k2 = Math.min(1, (w - 40) / x.measureText(o.name.toUpperCase()).width); x.font = `600 ${Math.floor(92 * k2)}px 'Hanken Grotesk', Arial, sans-serif`; x.fillText(o.name.toUpperCase(), w / 2, 110); x.font = "500 64px 'Hanken Grotesk', Arial, sans-serif"; x.fillText((o.port || pickR(rr, PORTS)).toUpperCase(), w / 2, 220); });
  const st = new THREE.Mesh(new THREE.PlaneGeometry(B * 0.6, B * 0.6 * 0.273), new THREE.MeshBasicMaterial({ map: sternTex, transparent: true, depthWrite: false })); st.rotation.y = -Math.PI / 2; st.position.set(-L / 2 - 0.05, f.deck(0) - 1.8, 0); g.add(st);
  return { group: g, L, B, D, T, deckAt, hbAt: x => f.hb((x + L / 2) / L), manifold: new THREE.Vector3(mx, mY + 1.45, mz + 0.55), flanges: [-3, 0, 3].map(dx => new THREE.Vector3(mx + dx, mY + 1.45, mz + 0.55)), radars,
    fairleads: { bow: new THREE.Vector3(X(0.95), f.deck(0.95) + 0.9, f.hb(0.95) + 0.1), fwd: new THREE.Vector3(X(0.72), f.deck(0.72) + 0.9, f.hb(0.72) + 0.1), aft: new THREE.Vector3(X(0.24), f.deck(0.24) + 0.9, f.hb(0.24) + 0.1), stern: new THREE.Vector3(X(0.05), f.deck(0.05) + 0.9, f.hb(0.05) + 0.1) } };
}

// Two crossing wind-wave fields share one tile. The normal texture is periodic so
// changing the phase costs two uniforms per frame and never needs an upload.
export function makeWater(light) {
  const n = 256, field = new Float32Array(n * n), rng = seededRng('channel');
  for (let k = 0; k < 18; k++) {
    const angle = (rng() - 0.5) * 1.9, freq = 2 + k * 1.47;
    const fx = Math.round(Math.sin(angle) * freq), fy = Math.round(Math.cos(angle) * freq);
    const phase = rng() * Math.PI * 2, amplitude = 1.4 / freq;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      field[j * n + i] += amplitude * Math.sin((i * fx + j * fy) * Math.PI * 2 / n + phase);
    }
  }
  const data = new Uint8ClampedArray(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = field[j * n + (i + 1) % n] - field[j * n + (i + n - 1) % n];
    const dy = field[((j + 1) % n) * n + i] - field[((j + n - 1) % n) * n + i];
    const q = (j * n + i) * 4;
    data[q] = 128 + dx * 106; data[q + 1] = 128 + dy * 106;
    data[q + 2] = 255; data[q + 3] = 255;
  }
  const nt = new THREE.DataTexture(new Uint8Array(data.buffer), n, n);
  nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(46, 46);
  nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter;
  nt.generateMipmaps = true; nt.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({
    color: light ? 0x236f80 : 0x0c394a, roughness: 0.26, metalness: 0.21,
    normalMap: nt, normalScale: new THREE.Vector2(0.62, 0.62)
  });
  const phase = { value: new THREE.Vector2() };
  const sky = { value: new THREE.Color(light ? 0x91c9d4 : 0x276282) };
  m.onBeforeCompile = shader => {
    shader.uniforms.chopPhase = phase;
    shader.uniforms.waterSky = sky;
    const ripple = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `
      vec2 windUV = mat2(1.79, 0.87, -0.87, 1.79) * vNormalMapUv + chopPhase;
      vec2 chop = texture2D(normalMap, windUV).xy * 2.0 - 1.0;
      mapN.xy = (mapN.xy + mat2(0.65,-0.31,0.31,0.65) * chop) * normalScale;
    `);
    shader.fragmentShader = 'uniform vec2 chopPhase; uniform vec3 waterSky;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', ripple)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.5);
        outgoingLight = mix(outgoingLight, waterSky, 0.04 + 0.68 * rim);
        #include <opaque_fragment>
      `);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), m);
  mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true;
  return { mesh, tick(dt) {
    nt.offset.x += dt * 0.004; nt.offset.y += dt * 0.009;
    phase.value.x -= dt * 0.012; phase.value.y -= dt * 0.017;
  } };
}
