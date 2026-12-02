// Terminal schematic: an operator overview mimic in the console's own world. A quiet graphite field (the ISA-101 discipline:
// grey for normal, colour for product identity and for state), cylinders with their real roof types, valves that show the
// line-up, pumps that turn while they run, and each live movement flowing in its product colour.
// Every label is fitted with real text measurement, so labels never collide; elements carry stable keys so selection,
// hover and live updates transition smoothly instead of being re-created.
import { SITES } from './sites.js';
const MONO = "'Hanken Grotesk', sans-serif", SANS = "'Hanken Grotesk', sans-serif";
const PAL = {
  light: { bg: '#e9ebed', land: '#f3f4f5', fence: '#b7bcc2', road: '#e1e3e6', roadLine: '#c3c7cc', grid: '#d9dbde', bund: '#e8e9eb', bundBd: '#cfd1d5', water: '#dfe7ec', wave: '#c6d3db', waterBd: '#b9c6cf', quay: '#d9dadd', pipe: '#b3b8be', head: '#9aa0a7', act: '#2f353b', sel: '#3e6ae1', selSoft: 'rgba(62,106,225,.13)', selSoft0: 'rgba(62,106,225,0)', pause: '#c27a00', txt: '#171a20', txt2: '#3a3d42', mute: '#5c5e62', faint: '#868a90', shell: '#ffffff', shellBd: '#6b7077', shellA: '#e3e5e8', shellB: '#ffffff', shellC: '#d3d6da', deck: '#c9ccd1', liquidA: 0.82, eq: '#ffffff', eqBd: '#6b7077', run: '#171a20', warn: '#c27a00', crit: '#cf3b2e', ok: '#1f9d55', hatch: 'rgba(23,26,32,.26)', hullFill: '#f6f6f7', ringTrack: '#dcdfe2', building: '#e6e8eb', bayLine: '#d4d6d9', truck: '#5c5e62', pulse: '#ffffff', waterLvl: '#5a7d99' },
  dark: { bg: '#0b0d0f', land: '#111316', fence: '#2c3238', road: '#181b1f', roadLine: '#2b3036', grid: '#1d2024', bund: '#16191c', bundBd: '#2a2f35', water: '#0c1419', wave: '#16232c', waterBd: '#22323d', quay: '#1f2327', pipe: '#3a4047', head: '#4d555d', act: '#f4f5f6', sel: '#5f87f2', selSoft: 'rgba(95,135,242,.2)', selSoft0: 'rgba(95,135,242,0)', pause: '#f2a43a', txt: '#f4f5f6', txt2: '#c3c7cd', mute: '#8c929a', faint: '#5f666e', shell: '#1c1f23', shellBd: '#7d848c', shellA: '#14171a', shellB: '#2a2e33', shellC: '#101214', deck: '#3a3f45', liquidA: 0.9, eq: '#17191c', eqBd: '#5d646c', run: '#f4f5f6', warn: '#f2a43a', crit: '#f0473d', ok: '#34c274', hatch: 'rgba(0,0,0,.5)', hullFill: '#1a1d21', ringTrack: '#23272c', building: '#1a1d21', bayLine: '#262a2f', truck: '#8c929a', pulse: '#ffffff', waterLvl: '#5b88aa' },
  darkHC: { mute: '#c0c6ce', faint: '#9aa1a9', pipe: '#6a727b', head: '#8a929b', bundBd: '#4c535b', shellBd: '#b4bac2', eqBd: '#9aa1a9', grid: '#262a2f', fence: '#4a5159', roadLine: '#454c54' },
  lightHC: { mute: '#3a3d42', faint: '#55585d', pipe: '#7d838a', head: '#62686f', bundBd: '#9aa0a7', shellBd: '#3f4449', eqBd: '#3f4449', grid: '#c9ccd0', fence: '#8b9198', roadLine: '#a9aeb4' }
};
// Motion: the shell's shared timing (with fallbacks). [data-motion="off"] and reduced motion switch all of it off.
const EASE = 'var(--ease-out, cubic-bezier(.2,.7,.2,1))', T_MED = 'var(--t-med, .2s)', T_FAST = 'var(--t-fast, .12s)', T_SLOW = 'var(--t-slow, .32s)';
const tx = (...props) => props.map(([p, d]) => `${p} ${d || T_MED} ${EASE}`).join(', ');
const FADE_IN = { animation: `tnfade ${T_MED} ${EASE} both` };

// ── text measurement ────────────────────────────────────────────────────
const MEAS = new Map(); let CTX;
function textW(s, size, wt = 400, fam = SANS) {
  const font = `${wt} ${size}px ${fam}`, key = font + '|' + s;
  let w = MEAS.get(key);
  if (w === undefined) {
    if (CTX === undefined) {
      CTX = null;
      try {
        CTX = document.createElement('canvas').getContext('2d');
        // web fonts arrive after the first paint: forget measurements taken with the fallback font
        if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => MEAS.clear());
      } catch (e) { CTX = null; }
    }
    if (CTX) { CTX.font = font; w = CTX.measureText(s).width; } else w = s.length * size * (fam === MONO ? 0.62 : 0.6);
    if (MEAS.size > 6000) MEAS.clear();
    MEAS.set(key, w);
  }
  return w;
}
// small safety margin: SVG text is shaped at its on-screen size, which can round a little wider than the canvas measure
const FIT_PAD = 1.5;
// longest prefix that fits, with an ellipsis
function clip(s, max, size, wt = 400, fam = SANS) {
  max -= FIT_PAD;
  if (textW(s, size, wt, fam) <= max) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (textW(s.slice(0, m).trimEnd() + '…', size, wt, fam) <= max) lo = m; else hi = m - 1; }
  return lo > 0 ? s.slice(0, lo).trimEnd() + '…' : '';
}
// first candidate text (full wording first, then abbreviations) at the largest size that fits; else the last one clipped
function pick(cands, max, sizes, wt = 400, fam = SANS) {
  for (const s of cands) for (const fs of sizes) if (textW(s, fs, wt, fam) <= max - FIT_PAD) return { s, fs };
  const fs = sizes[sizes.length - 1];
  return { s: clip(cands[cands.length - 1], max, fs, wt, fam), fs };
}
// word wrap by measured width, at most `lines` lines (the last one clipped when text remains)
function wrapW(str, max, size, lines = 9, wt = 400, fam = SANS) {
  const out = []; let cur = '';
  const words = String(str).split(' ');
  words.forEach(w => { const nx = cur ? cur + ' ' + w : w; if (cur && textW(nx, size, wt, fam) > max - FIT_PAD) { out.push(cur); cur = w; } else cur = nx; });
  if (cur) out.push(cur);
  if (out.length > lines) { const rest = out.slice(lines - 1).join(' '); out.length = lines - 1; out.push(clip(rest, max, size, wt, fam)); }
  return out.map(l => clip(l, max, size, wt, fam));
}

// ── geometry ────────────────────────────────────────────────────────────
// Left to right the plant reads as the product moves: receipt (jetty, pipeline, road) → metering → receipt manifold →
// tank farm (two rows of bunds around the receipt and dispatch headers) → dispatch manifold → pump house → outlets
// (gantry, hydrant, pipeline, ship loading). Utilities and safety systems run along the bottom.
export const W = 1540, H = 890;
const RY = 424, DY = 452;                  // receipt and dispatch headers
const TX0 = 372, TX1 = 1140;               // tank farm
const M1X = 334, M2X = 1150;               // manifolds
const PCX = 1228, SUCX = 1206;             // pump centres and suction column
const OX = 1292, OW = 236;                 // outlet column
const WATER = 190, QUAY = 198;             // marine edge
const UY = 830, UH = 48;                   // utilities band
const ROADX = 300;
const wave2 = (id, m) => 1 + 0.12 * Math.sin(m / 9 + (hashS(id) % 97));
let NOW_ = 0;
const STATIC = new Map();
const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export function layout(D, t, opt = {}) {
  const marine = !!(t.marine && t.marine.length);
  const nb = t.bunds.length, topN = Math.ceil(nb / 2);
  const rowsB = [t.bunds.slice(0, topN), t.bunds.slice(topN)];
  const maxNom = Math.max(...t.tanks.map(k => k.nominal));
  const ROW = [{ y0: 66, y1: 392 }, { y0: 486, y1: 804 }];
  const tanks = {}, bunds = [];
  rowsB.forEach((row, ri) => {
    const n = row.reduce((a, b) => a + b.tanks.length, 0); if (!n) return;
    const bg = 26, pad = 14;
    const slot = Math.min(150, (TX1 - TX0 - bg * (row.length - 1) - pad * 2 * row.length) / n);
    const { y0, y1 } = ROW[ri];
    const wMax = Math.min(100, slot - 34);
    const base = y1 - 92;
    const rowW = n * slot + bg * (row.length - 1) + pad * 2 * row.length;
    const wide = slot >= 128, tagDy = wide ? [0, 23, 40, 55] : [0, 22, 38, 53];
    let x = TX0 + (TX1 - TX0 - rowW) / 2;
    row.forEach(b => {
      const ks = b.tanks.map(id => t.tanks.find(z => z.id === id));
      const w = slot * ks.length + pad * 2;
      bunds.push({ id: b.id, x, y: y0, w, h: y1 - y0, row: ri, codes: [...new Set(ks.map(k => D.prod(k.code).short))], nom: ks.reduce((a, k) => a + k.nominal, 0), n: ks.length });
      ks.forEach((k, i) => {
        const s0 = x + pad + slot * i, cx = s0 + slot / 2 - 4;
        const f = Math.sqrt(k.nominal / maxNom);
        const tw = Math.max(34, wMax * f), th = 64 + 70 * f;
        const tagY = base + 22;
        tanks[k.id] = { k, cx, tw, th, x0: cx - tw / 2, x1: cx + tw / 2, top: base - th, base, slot, s0, row: ri, gapX: s0 + slot - 2, nozX: cx + tw / 2, nozY: base - 9, tagY, tagW: slot - 14, wide, tagDy, frameB: tagY + tagDy[3] + 7 };
      });
      x += w + bg;
    });
  });
  const eqs = D.equipment(t);
  const pumps = eqs.filter(e => e.type === 'Pump');
  const pys = pumps.map((p, i) => (RY + DY) / 2 - (pumps.length - 1) * 27 + i * 54);
  const aviation = !!t.hydrant;
  const outTop = t.truck ? { id: 'GTY', kind: 'gantry', x: OX, y: 74, w: OW, h: 262 } : null;
  const lowerKind = t.hydrant ? 'hydrant' : t.pipeOut ? 'pipeout' : t.shipOut ? 'ship' : null;
  let outBot = lowerKind ? { id: lowerKind === 'hydrant' ? 'HYD' : lowerKind === 'pipeout' ? 'PL-OUT' : 'SHIP', kind: lowerKind, x: OX, y: 560, w: OW, h: 150 } : null;
  const nAp = lowerKind === 'hydrant' && D.AIRPORTS && D.AIRPORTS[t.id] ? D.AIRPORTS[t.id].aprons.length : 0;
  let top = outTop; if (!top && outBot) { top = { ...outBot, y: 74, h: lowerKind === 'hydrant' ? 214 + nAp * 56 + 26 : 200 }; outBot = null; }
  const blend = !!t.blend;
  const half = Math.ceil(pumps.length / 2);
  const pr = pumps.map((p, i) => {
    let out = top ? 'top' : 'none';
    if (outBot && i >= half) out = 'bot';
    if (blend && i === pumps.length - 1) out = 'blend';
    const node = out === 'top' ? top : out === 'bot' ? outBot : null;
    const ey = out === 'top' ? (top.kind === 'hydrant' ? top.y + 30 : top.y + 46 + i * 26) : out === 'bot' ? outBot.y + 46 + (i - half) * 24 : 0;
    return { id: p.id, py: pys[i], lx: 1266 + i * 6, out, ey, node };
  });
  const bc = marine ? t.marine.length : 0;
  const by = bc === 1 ? [300] : bc === 2 ? [206, 560] : [150, 390, 630];
  const hl = bc === 1 ? 340 : bc === 2 ? 300 : 210;
  const meters = eqs.filter(e => e.type === 'Flow meter');
  const berths = marine ? t.marine.map((name, i) => {
    const r = hashS('berth:' + t.id + ':' + name), arm = 'MLA-' + (i + 1);
    return { name, y: by[i], len: hl, arm, meter: (meters[i] || meters[0] || {}).id, nArms: 3 + (r % 3), live: (r >> 3) % 2 };
  }) : [];
  const L = { marine, aviation, tanks, bunds, eqs, pumps, pys, pr, top, bot: outBot, blend, berths, meters, blendBox: blend ? { x: 1180, y: Math.max(...pys, DY) + 70, w: 96, h: 74 } : null };
  if (opt.plan) planGeometry(D, t, L, rowsB);
  // operating areas for the supporting views: the workspace flies the camera to each one, and the detail layer fills in
  const ar = [];
  if (marine) L.berths.forEach((b, i) => ar.push({ id: 'berth' + i, label: b.name, box: [0, b.y - b.len / 2 - 30, 340, b.y + b.len / 2 + 40] }));
  else ar.push({ id: 'inlet', label: /Road/.test(t.pipeIn || '') ? 'Road receipt' : 'Pipeline inlet', box: [0, RY - 160, 344, RY + 190] });
  rowsB.forEach((row, ri) => { if (row.length) ar.push({ id: 'farm' + ri, label: `Bunds ${row[0].id}${row.length > 1 ? '–' + row[row.length - 1].id : ''}`, box: ri === 0 ? [TX0 - 20, 30, TX1 + 20, RY + 20] : [TX0 - 20, DY - 20, TX1 + 20, UY - 8] }); });
  if (pys.length) ar.push({ id: 'pumps', label: blend ? 'Pumps and blending' : 'Pump house', box: [M2X - 20, Math.min(...pys) - 60, 1296, L.blendBox ? L.blendBox.y + L.blendBox.h + 24 : Math.max(...pys) + 60] });
  if (top) ar.push({ id: top.kind, label: top.kind === 'gantry' ? 'Gantry' : top.kind === 'hydrant' ? 'Filtration and hydrant' : top.kind === 'pipeout' ? 'Pipeline out' : 'Ship loading', box: [OX - 20, top.y - 30, W - 4, top.kind === 'gantry' ? top.y + top.h + 92 : top.y + top.h + 24] });
  if (outBot) ar.push({ id: outBot.kind, label: outBot.kind === 'hydrant' ? 'Hydrant' : outBot.kind === 'pipeout' ? 'Pipeline out' : 'Ship loading', box: [OX - 28, outBot.y - 30, W - 4, outBot.y + outBot.h + 20] });
  ar.push({ id: 'util', label: 'Utilities', box: [0, UY - 30, W, H] });
  L.areas = ar;
  return L;
}

// ── site plan geometry: tanks to their real diameter, in bund grids along the central road and its pipe rack ──
// Each bund holds a grid of cells sized for its largest tank with fire spacing (about half a diameter shell to shell);
// one scale (px per metre) fits the widest row, so tank sizes compare truthfully across the terminal.
const ROADW = 24, RACK0 = 404, RACK1 = 474, PROW = [{ y0: 66, y1: RACK0 - 14 }, { y0: RACK1 + 14, y1: UY - 66 }];
function planGeometry(D, t, L, rowsB) {
  if (SITES[t.id]) return planReal(D, t, L, rowsB, SITES[t.id]);
  const geo = rowsB.map(row => row.map(b => { const ks = b.tanks.map(id => t.tanks.find(z => z.id === id)), n = ks.length, cols = n <= 2 ? n : Math.ceil(n / 2), rows = n <= 2 ? 1 : 2, dm = Math.max(...ks.map(k => k.diam)), cell = dm * 1.55, mg = dm * 0.32;
    return { b, ks, n, cols, rows, cell, mg, wm: cols * cell + 2 * mg, hm: rows * cell + 2 * mg }; }));
  let sc = Infinity;
  geo.forEach(row => { if (!row.length) return; const wm = row.reduce((a, g) => a + g.wm, 0), avail = TX1 - TX0 - ROADW * (row.length - 1) - 20; sc = Math.min(sc, avail / wm, (PROW[0].y1 - PROW[0].y0 - 40) / Math.max(...row.map(g => g.hm))); });
  sc = Math.min(sc, 4.2);
  L.scale = sc; L.planBunds = []; const tanks = {};
  geo.forEach((row, ri) => {
    const rowW = row.reduce((a, g) => a + g.wm * sc, 0) + ROADW * (row.length - 1); let x = TX0 + (TX1 - TX0 - rowW) / 2;
    row.forEach(g => {
      const w = g.wm * sc, hgt = g.hm * sc, y = ri === 0 ? PROW[0].y1 - hgt : PROW[1].y0, cellP = g.cell * sc, mgP = g.mg * sc;
      const nearFirst = Math.ceil(g.n / g.rows);
      L.planBunds.push({ id: g.b.id, x, y, w, h: hgt, row: ri, cols: g.cols, rows: g.rows, cell: cellP, mg: mgP, codes: [...new Set(g.ks.map(k => D.prod(k.code).short))], nom: g.ks.reduce((a, k) => a + k.nominal, 0), n: g.n });
      g.ks.forEach((k, i) => {
        const near = i < nearFirst, ci = near ? i : i - nearFirst, rr = g.rows === 1 ? 0 : (ri === 0 ? (near ? 1 : 0) : (near ? 0 : 1));
        const cx = x + mgP + cellP * (ci + 0.5), cy = y + mgP + cellP * (rr + 0.5), r = k.diam / 2 * sc;
        const edge = ri === 0 ? y + hgt : y, toward = ri === 0 ? 1 : -1;
        // near-row tanks drop straight to the rack; far-row tanks run out beside the shell, then down the gap between near tanks
        const far = g.rows === 2 && !near, gx = far ? cx + cellP / 2 : cx;
        tanks[k.id] = { k, cx, cy, r, row: ri, x0: cx - r, x1: cx + r, top: cy - r, base: cy + r, gapX: gx, nozX: far ? cx + r : cx, nozY: far ? cy : cy + toward * r, edge, far, tw: 2 * r, th: 2 * r, slot: cellP, s0: cx - cellP / 2 };
      });
      x += w + ROADW;
    });
  });
  L.tanks = tanks;
}

// ── true site layout: the terminal's real tanks (positions and diameters from OpenStreetMap, see sites.js) ──
// The real farm is cut where its tanks are furthest apart and the pipe rack is drawn in that cut (or, for a long strip,
// folded in two), at one scale in metres. Modelled tanks take the largest real tanks, bund by bund from left to right;
// real tanks the model does not carry are drawn faintly. Where the map has fewer tanks than the model, the rest are
// placed on a fire-spaced grid beside the mapped ones and counted as approximate.
const hull = P => { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); };
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function planReal(D, t, L, rowsB, S) {
  const need = rowsB.map(row => row.reduce((a, b) => a + b.tanks.length, 0)), nSim = need[0] + need[1];
  const ds = t.tanks.map(k => k.diam).sort((a, b) => a - b), medD = ds[ds.length >> 1];
  let cand = S.t.map(([x, y, d], i) => ({ x, y, d, i, est: false }));
  if (cand.length < nSim) {
    const P = S.o.length > 2 ? S.o : null, pts = cand.length ? cand : (P || [[0, 0]]).map(([x, y]) => ({ x, y }));
    const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length, sp = medD * 1.75, grid = [];
    const xs = (P || pts.map(p => [p.x, p.y])).map(p => p[0]), ys = (P || pts.map(p => [p.x, p.y])).map(p => p[1]);
    const gx0 = Math.min(...xs) - (P ? 0 : sp * 4), gx1 = Math.max(...xs) + (P ? 0 : sp * 4), gy0 = Math.min(...ys) - (P ? 0 : sp * 4), gy1 = Math.max(...ys) + (P ? 0 : sp * 4);
    for (let r = 0, y = gy0 + sp / 2; y < gy1; y += sp * 0.87, r++) for (let x = gx0 + sp / 2 + (r % 2 ? sp / 2 : 0); x < gx1; x += sp) {
      if (P && !inPoly(x, y, P)) continue;
      if (P && P.some(([px, py]) => Math.hypot(px - x, py - y) < medD)) continue;
      if (cand.some(c => Math.hypot(c.x - x, c.y - y) < c.d / 2 + medD * 1.1)) continue;
      grid.push({ x, y, d: medD, est: true, k2: Math.hypot(x - mx, y - my) });
    }
    grid.sort((a, b) => a.k2 - b.k2); cand = cand.concat(grid.slice(0, nSim - cand.length));
  }
  const N = cand.length, fr = c => c.d / 2;
  // two ways to make two rows: cut across (rows keep their true offset) or fold a long strip end to end
  const option = fold => {
    const srt = cand.slice().sort((a, b) => fold ? a.x - b.x : a.y - b.y), roomY = [RACK0 - 18 - 72, UY - 92 - (RACK1 + 18)];
    const ext = (a, f) => a.length ? [Math.min(...a.map(c => c[f] - fr(c))), Math.max(...a.map(c => c[f] + fr(c)))] : [0, 0];
    let best = null;
    // the cut that gives the largest common scale, then the widest natural gap (a road between tank groups)
    for (let k = need[0]; k <= N - need[1]; k++) {
      const rows = [srt.slice(0, k), srt.slice(k)], xr = fold ? rows.map(r => ext(r, 'x')) : [ext(cand, 'x'), ext(cand, 'x')], yr = rows.map(r => ext(r, 'y'));
      const sc = Math.min(4.2, ...xr.map(([a, b]) => (TX1 - TX0 - 24) / Math.max(1, b - a)), ...yr.map(([a, b], i) => roomY[i] / Math.max(1, b - a)));
      const g = k > 0 && k < N ? (fold ? srt[k].x - srt[k - 1].x : (srt[k].y - fr(srt[k])) - (srt[k - 1].y + fr(srt[k - 1]))) : 0, sel = rows.map((r, i) => r.map(c => c.d).sort((a, b) => b - a).slice(0, need[i])).flat(), minD = Math.min(...sel), meanD = sel.reduce((a, d) => a + d, 0) / sel.length, score = sc * (meanD + minD) * (1 + Math.min(0.4, Math.max(0, g) / 150));
      if (!best || score > best.score) best = { fold, rows, xr, yr, sc, score };
    }
    return best;
  };
  const A = option(false), B = option(true), O = B.sc > A.sc * 1.3 ? B : A, sc = O.sc;
  const X = (c, ri) => (TX0 + TX1) / 2 + (c.x - (O.xr[ri][0] + O.xr[ri][1]) / 2) * sc;
  const Y = (c, ri) => ri === 0 ? RACK0 - 18 + (c.y - O.yr[0][1]) * sc : RACK1 + 18 + (c.y - O.yr[1][0]) * sc;
  const tanks = {}, extra = [], bunds = []; let enlarged = false;
  O.rows.forEach((row, ri) => {
    // the modelled tanks take a compact group of the larger real tanks (the model covers one operating block)
    const n = need[ri], dist = (a, c) => Math.hypot(a.x - c.x, a.y - c.y); let pick = row.slice(), bestC = Infinity;
    if (row.length > n) row.forEach(s0 => { const g = row.slice().sort((a, c) => dist(a, s0) - dist(c, s0)).slice(0, n), cost = g.reduce((a, c) => a + dist(c, s0), 0) / (n * medD) - g.reduce((a, c) => a + c.d, 0) / (n * medD) * 10 + g.filter(c => c.est).length * 0.5; if (cost < bestC) { bestC = cost; pick = g; } });
    const taken = new Set(pick);
    row.forEach(c => { if (!taken.has(c)) extra.push({ cx: X(c, ri), cy: Y(c, ri), r: c.d / 2 * sc, d: c.d, row: ri }); });
    // bunds take compact clusters, left to right: the leftmost free tank and its nearest free neighbours
    const free = pick.slice(), order = [];
    rowsB[ri].forEach(b => { free.sort((a, c) => a.x - c.x); const seed = free[0], grp = free.slice().sort((a, c) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(c.x - seed.x, c.y - seed.y)).slice(0, b.tanks.length);
      grp.sort((a, c) => a.x - c.x || a.y - c.y).forEach(c => { order.push(c); free.splice(free.indexOf(c), 1); }); });
    const ks = rowsB[ri].flatMap(b => b.tanks.map(id => t.tanks.find(z => z.id === id)));
    ks.forEach((k, i) => { const c = order[i], r = c.d / 2 * sc, cx = X(c, ri), cy = Y(c, ri); tanks[k.id] = { k, cx, cy, r, row: ri, dm: c.d, est: c.est, x0: cx - r, x1: cx + r, top: cy - r, base: cy + r, tw: 2 * r, th: 2 * r, slot: 2 * r + 10, s0: cx - r - 5 }; });
    // legibility floor: a tank too small to read at this scale is drawn larger, and its neighbours are eased apart
    // just enough to keep the fire gap (positions stay true to within a few metres)
    const rowT = ks.map(k => tanks[k.id]), rowX = extra.filter(e => e.row === ri), items = rowT.concat(rowX), RMIN = 13;
    rowT.forEach(a => { if (a.r < RMIN) { a.r = RMIN; enlarged = true; } });
    for (let it = 0; it < 40; it++) { let moved = false;
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const p = items[i], q = items[j], need2 = p.r + q.r + (p.k && q.k ? 18 : 6); let dx = q.cx - p.cx, dy = q.cy - p.cy, dd = Math.hypot(dx, dy);
        if (dd >= need2) continue; if (dd < 0.01) { dx = 1; dy = 0; dd = 1; } const m = (need2 - dd) / 2; p.cx -= dx / dd * m; p.cy -= dy / dd * m; q.cx += dx / dd * m; q.cy += dy / dd * m; moved = true; }
      items.forEach(a => { a.cy = ri === 0 ? Math.min(a.cy, RACK0 - 18 - a.r) : Math.max(a.cy, RACK1 + 18 + a.r); });
      if (!moved) break; }
    rowT.forEach(a => Object.assign(a, { x0: a.cx - a.r, x1: a.cx + a.r, top: a.cy - a.r, base: a.cy + a.r, tw: 2 * a.r, th: 2 * a.r, slot: 2 * a.r + 10, s0: a.cx - a.r - 5 }));
    rowsB[ri].forEach(b => {
      const as = b.tanks.map(id => tanks[id]), pad = Math.max(7, 0.28 * Math.max(...as.map(a => a.dm)) * sc), ks2 = as.map(a => a.k);
      let x0 = Math.min(...as.map(a => a.x0)) - pad, x1 = Math.max(...as.map(a => a.x1)) + pad, y0 = Math.min(...as.map(a => a.top)) - pad, y1 = Math.max(...as.map(a => a.base)) + pad;
      if (ri === 0) y1 = Math.min(y1, RACK0 - 8); else y0 = Math.max(y0, RACK1 + 8);
      // the bund wall follows its tanks: the convex hull of the shells plus the fire gap, kept off the rack road
      const hp = []; as.forEach(a => { for (let j = 0; j < 20; j++) { const an = j / 20 * Math.PI * 2; hp.push([a.cx + Math.cos(an) * (a.r + pad), Math.max(ri === 1 ? RACK1 + 8 : -1e4, Math.min(ri === 0 ? RACK0 - 8 : 1e4, a.cy + Math.sin(an) * (a.r + pad)))]); } });
      bunds.push({ id: b.id, hull: hull(hp), x: x0, y: y0, w: x1 - x0, h: y1 - y0, row: ri, cols: 1, rows: 1, cell: 0, mg: 0, codes: [...new Set(ks2.map(k => D.prod(k.code).short))], nom: ks2.reduce((a, k) => a + k.nominal, 0), n: ks2.length });
    });
  });
  // each tank's line leaves on the rack side, or runs out beside the shell to the nearest clear lane between tanks
  const obst = Object.values(tanks).map(a => ({ cx: a.cx, cy: a.cy, r: a.r, row: a.row })).concat(extra);
  Object.values(tanks).forEach(a => {
    const dir = a.row === 0 ? 1 : -1, b = bunds.find(z => z.id === t.bunds.find(bb => bb.tanks.includes(a.k.id)).id), edge = a.row === 0 ? b.y + b.h : b.y;
    const blocked = x => obst.some(o => o.row === a.row && (o.cy - a.cy) * dir > 1 && Math.abs(o.cx - x) < o.r + 3);
    const lanes = [0, 1, -1, 1.6, -1.6, 2.4, -2.4].map(f => f ? a.cx + Math.sign(f) * (a.r + 5 + (Math.abs(f) - 1) * 12) : a.cx);
    const lane = lanes.find(x => !blocked(x)) ?? a.cx, side = lane !== a.cx;
    Object.assign(a, { gapX: lane, far: side, nozX: side ? a.cx + Math.sign(lane - a.cx) * a.r : a.cx, nozY: side ? a.cy : a.cy + dir * a.r, edge });
  });
  // the site boundary, mapped with the same cut (drawn only when the cut is clean)
  let outline = null;
  if (!O.fold && S.o.length > 2 && O.yr[0][1] < O.yr[1][0]) {
    const ya = O.yr[0][1], yb = O.yr[1][0];
    outline = S.o.map(([x, y]) => { const sx = (TX0 + TX1) / 2 + (x - (O.xr[0][0] + O.xr[0][1]) / 2) * sc; const sy = y <= ya ? RACK0 - 18 + (y - ya) * sc : y >= yb ? RACK1 + 18 + (y - yb) * sc : RACK0 - 18 + (y - ya) / (yb - ya) * (RACK1 - RACK0 + 36); return [sx, sy]; });
  }
  const nEst = Object.values(tanks).filter(a => a.est).length;
  Object.assign(L, { tanks, planBunds: bunds, scale: sc, real: { extra, outline, north: S.n, fold: O.fold, nEst, mapped: S.t.length, note: `Tank positions from OpenStreetMap${nEst ? ` · ${nEst} placed approximately` : ''}${O.fold ? ' · farm folded in two' : ''}${enlarged ? ' · small tanks enlarged to read' : ''}` } });
}

export function route(L, tr) {
  const into = id => { const a = L.tanks[id]; return a ? [[a.gapX, a.row === 0 ? RY : RY], [a.gapX, a.nozY], [a.nozX, a.nozY]] : []; };
  const outOf = id => { const a = L.tanks[id]; return a ? [[a.nozX, a.nozY], [a.gapX, a.nozY], [a.gapX, DY]] : []; };
  if (tr.marine) { const b = L.berths.find(x => x.name === tr.berth) || L.berths[0]; if (!b) return []; return [[[112, b.y], [312, b.y], [312, RY], [M1X + 10, RY], ...into(tr.dst)]]; }
  if (tr.type === 'Road receipt' && L.marine) return [[[ROADX, UY - 30], [ROADX, RY], [M1X + 10, RY], ...into(tr.dst)]];
  if (tr.type === 'Road receipt') return [[[150, RY + 96], [150, RY], [M1X + 10, RY], ...into(tr.dst)]];
  if (tr.type === 'Pipeline receipt') return [[[8, RY], [M1X + 10, RY], ...into(tr.dst)]];
  const p = L.pr.find(x => x.id === tr.pump) || L.pr[0]; if (!p) return [];
  const srcs = tr.srcs || [[tr.src, 1]];
  const toPump = [[M2X + 8, DY], [SUCX, DY], [SUCX, p.py], [PCX - 12, p.py]];
  if (tr.type.includes('blend')) { const bb = L.blendBox; return srcs.map(([sid]) => [...outOf(sid), ...toPump, [PCX + 14, p.py], [1272, p.py], [1272, bb.y + bb.h / 2], [bb.x + bb.w, bb.y + bb.h / 2], [bb.x, bb.y + bb.h / 2], [M2X + 8, bb.y + bb.h / 2], [M2X + 8, RY], ...into(tr.dst).slice(0)]); }
  const tgt = p.node ? p : (tr.node === 'gantry' ? L.pr.find(x => x.out === 'top') : L.pr.find(x => x.out === 'bot') || L.pr.find(x => x.out === 'top')) || p;
  return srcs.map(([sid]) => [...outOf(sid), ...toPump, [PCX + 14, p.py], [p.lx, p.py], [p.lx, tgt.ey], [(tgt.node || { x: OX }).x, tgt.ey]]);
}

// polyline with rounded elbows (radius r, shrunk on short legs)
function rpath(pp, r = 7) {
  if (pp.length < 2) return '';
  let d = `M${pp[0][0].toFixed(1)} ${pp[0][1].toFixed(1)}`;
  for (let i = 1; i < pp.length - 1; i++) {
    const [ax, ay] = pp[i - 1], [bx, by] = pp[i], [cx, cy] = pp[i + 1];
    const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by);
    if (l1 < 0.5 || l2 < 0.5) continue;
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const p1 = [bx - (bx - ax) / l1 * rr, by - (by - ay) / l1 * rr], p2 = [bx + (cx - bx) / l2 * rr, by + (cy - by) / l2 * rr];
    d += `L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}Q${bx.toFixed(1)} ${by.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const z = pp[pp.length - 1]; return d + `L${z[0].toFixed(1)} ${z[1].toFixed(1)}`;
}
const SHORT = { 'Receiving · paused': ['Rx paused'], 'Out of service': ['Out of svc'], Dispatching: ['Dispatch'], Released: ['Rel.'], Awaiting: ['Await.'], 'On hold': ['Hold'], 'Temp n/a': ['n/a'] };
const STATE_OK = /Running|Loading|Discharging/;

export function render(h, D, t, L, o) {
  NOW_ = D.NOW;
  const dark = o.theme === 'dark', C = o.contrast === 'high' ? { ...PAL[dark ? 'dark' : 'light'], ...PAL[dark ? 'darkHC' : 'lightHC'] } : PAL[dark ? 'dark' : 'light'];
  // progressive detail: the fitted overview stays calm; instruments, closed valves, line sizes and bund internals fade in on zoom
  const plan = !!o.plan, zoom = W / Math.max(1, o.view.w), fine = zoom >= 1.3, deep = zoom >= 1.6; o = { ...o, deep };
  const DEEP = { opacity: deep ? 1 : 0, transition: tx(['opacity', T_SLOW]), pointerEvents: 'none' };
  const micro = (key, x, y, str, st = {}) => h('text', { key, x, y, fontFamily: SANS, fontSize: 7.2, fill: C.mute, ...st }, str);
  const FINE = { opacity: fine ? 1 : 0, transition: tx(['opacity', T_SLOW]), pointerEvents: fine ? 'auto' : 'none' };
  const MAIN = [], late = [], top = []; let K = MAIN;
  // static layers (ground, roads, bunds, idle pipework, buildings) are built once per terminal, view mode and zoom band and
  // reused as the same React elements on every live update, so React skips them instead of diffing thousands of nodes
  const ck = [t.id, plan, dark, o.contrast === 'high', fine, deep, o.focus.size > 0, o.present ? 1 : 0].join('|'), SC = STATIC.get(ck) || {}; if (!STATIC.has(ck)) { if (STATIC.size > 40) STATIC.clear(); STATIC.set(ck, SC); }
  const cached = (part, build) => { if (!SC[part]) { const keep = K; K = []; build(); SC[part] = h('g', { key: 'st-' + part }, ...K); K = keep; } K.push(SC[part]); };
  const T = (key, x, y, s, st = {}) => h('text', { key, x, y, fontFamily: SANS, fontSize: 12, fill: C.mute, ...st }, s);
  const dim = o.focus.size > 0;
  const pipe = (key, pp, w = 1.6, col = C.pipe) => K.push(h('path', { key, d: rpath(pp), fill: 'none', stroke: col, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round', style: { opacity: dim ? 0.55 : 1, transition: tx(['opacity']) } }));
  const header = (key, pp) => { K.push(h('path', { key: key + 'o', d: rpath(pp, 10), fill: 'none', stroke: C.head, strokeWidth: 8, strokeLinecap: 'round', style: { opacity: dim ? 0.6 : 1, transition: tx(['opacity']) } }), h('path', { key: key + 'i', d: rpath(pp, 10), fill: 'none', stroke: C.bg, strokeWidth: 4.4, strokeLinecap: 'round' })); };
  const eqById = id => L.eqs.find(x => x.id === id);
  const stroke = id => { const e = eqById(id); if (o.selEq === id) return C.sel; if (e && /Comms|Fault|Trip/.test(e.status)) return C.warn; return C.eqBd; };
  const sw = id => o.selEq === id ? 2.2 : 1.2;
  const eqSt = id => ({ stroke: stroke(id), strokeWidth: sw(id), transition: tx(['stroke'], ['stroke-width'], ['fill']) });
  const G = (id, kids, label, extra = {}) => { const e = eqById(id); return h('g', { key: 'eq-' + id, style: { cursor: 'pointer', transition: tx(['transform', T_FAST], ['opacity']) }, onClick: ev => { ev.stopPropagation(); o.onEq(id); }, onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onEq(id); } }, role: 'button', tabIndex: 0, 'aria-pressed': o.selEq === id, 'aria-label': `${label}${e ? ' · ' + e.status : ''}`, ...extra }, ...kids, h('title', { key: 'title' }, `${label}${e ? ' · ' + e.status : ''}`)); };
  const rd = (e, k) => { const r = e && e.readings.find(x => x.k === k); return r && r.v != null ? r.v : null; };
  const dot = (key, x, y, st) => h('circle', { key, cx: x, cy: y, r: 3.2, fill: st === 'run' ? C.ok : st === 'warn' ? C.warn : st === 'crit' ? C.crit : C.faint });
  const eqDot = (key, id, x, y) => { const e = eqById(id); return dot(key, x, y, !e ? 'idle' : /Comms|Fault|Trip/.test(e.status) ? 'warn' : STATE_OK.test(e.status) ? 'run' : 'idle'); };
  // ISA-style valve (bow tie): filled when open on a live route, outlined when closed
  const valve = (key, x, y, open, col, vert = false) => h('path', { key, d: vert ? `M${x - 5} ${y - 6}L${x + 5} ${y - 6}L${x - 5} ${y + 6}L${x + 5} ${y + 6}Z` : `M${x - 6} ${y - 5}L${x - 6} ${y + 5}L${x + 6} ${y - 5}L${x + 6} ${y + 5}Z`, fill: open ? col : C.bg, stroke: open ? col : C.eqBd, strokeWidth: 1.1, strokeLinejoin: 'round', style: { transition: tx(['fill'], ['stroke']) } });

  // ── definitions: cylinder shading, hatch, flow animation ──
  K.push(h('defs', { key: 'defs' },
    h('pattern', { id: 'tnHold', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: C.hatch, strokeWidth: 2.2 })),
    h('pattern', { id: 'scDots', width: 22, height: 22, patternUnits: 'userSpaceOnUse' }, h('circle', { cx: 1, cy: 1, r: 0.9, fill: C.grid })),
    h('pattern', { id: 'scWaves', width: 46, height: 18, patternUnits: 'userSpaceOnUse' }, h('path', { d: 'M0 9q5.75 -4 11.5 0t11.5 0t11.5 0t11.5 0', fill: 'none', stroke: C.wave, strokeWidth: 0.9 })),
    h('linearGradient', { id: 'scShell', x1: 0, x2: 1, y1: 0, y2: 0 }, h('stop', { offset: 0, stopColor: C.shellA }), h('stop', { offset: 0.42, stopColor: C.shellB }), h('stop', { offset: 1, stopColor: C.shellC })),
    h('radialGradient', { id: 'scRoof', cx: 0.38, cy: 0.34, r: 0.75 }, h('stop', { offset: 0, stopColor: C.shellB }), h('stop', { offset: 1, stopColor: C.shellA })),
    h('linearGradient', { id: 'scLiq', x1: 0, x2: 1, y1: 0, y2: 0 }, h('stop', { offset: 0, stopColor: '#000', stopOpacity: dark ? 0.42 : 0.26 }), h('stop', { offset: 0.38, stopColor: '#fff', stopOpacity: dark ? 0.1 : 0.16 }), h('stop', { offset: 0.5, stopColor: '#fff', stopOpacity: 0 }), h('stop', { offset: 1, stopColor: '#000', stopOpacity: dark ? 0.5 : 0.3 })),
    h('radialGradient', { id: 'scHalo' }, h('stop', { offset: 0, stopColor: C.sel, stopOpacity: dark ? 0.09 : 0.06 }), h('stop', { offset: 0.6, stopColor: C.sel, stopOpacity: dark ? 0.03 : 0.02 }), h('stop', { offset: 1, stopColor: C.sel, stopOpacity: 0 })),
    h('filter', { id: 'scBloom', x: '-20%', y: '-20%', width: '140%', height: '140%' }, h('feGaussianBlur', { stdDeviation: 3 })),
    h('style', null, '@keyframes scSpin{to{transform:rotate(360deg)}}.sc-imp{transform-box:fill-box;transform-origin:center;animation:scSpin 1.6s linear infinite}@keyframes scIn{from{opacity:0;transform:translateY(6px) scale(.9)}}.sc-in{transform-box:fill-box;transform-origin:center;animation:scIn .8s cubic-bezier(.2,.7,.2,1) backwards}@keyframes scDraw{from{stroke-dashoffset:1}}.sc-draw{animation:scDraw 1.4s cubic-bezier(.4,0,.2,1) backwards}@keyframes scBlink{50%{opacity:.25}}.sc-blink{animation:scBlink 1.6s ease-in-out infinite}g[role=button]{outline:none}g[role=button]:focus-visible{filter:drop-shadow(0 0 2px ' + C.sel + ') drop-shadow(0 0 5px ' + C.sel + ')}')));
  cached('A', () => {
  K.push(h('rect', { key: 'bg', x: -2400, y: -1400, width: W + 4800, height: H + 2800, fill: C.bg }));
  if (!plan) K.push(h('rect', { key: 'grid', x: -2400, y: -1400, width: W + 4800, height: H + 2800, fill: 'url(#scDots)' }));
  else {
    const fx0 = L.marine ? QUAY + 6 : 6;
    K.push(h('rect', { key: 'land', x: fx0, y: 6, width: W - 6 - fx0, height: UY - 16, rx: 26, fill: C.land }));
    K.push(h('rect', { key: 'fence', x: fx0 + 4, y: 10, width: W - 14 - fx0, height: UY - 24, rx: 22, fill: 'none', stroke: C.fence, strokeWidth: 1.2, strokeDasharray: '6 4' }));
    const rd = (key, x, y, w, hh) => K.push(h('rect', { key, x, y, width: w, height: hh, rx: Math.min(w, hh) / 2, fill: C.road }));
    // the perimeter road hugs the bunds (fire-truck access on every side); the rack road runs from the receipt manifold to the pump house
    const PB = L.planBunds || [], fx = PB.length ? Math.min(...PB.map(b => b.x)) - 40 : TX0, fX = PB.length ? Math.max(...PB.map(b => b.x + b.w)) + 24 : TX1, fy = PB.length ? Math.min(...PB.map(b => b.y)) - 40 : 14, fY = PB.length ? Math.max(...PB.map(b => b.y + b.h)) + 26 : UY - 30;
    rd('r-ring-t', fx, fy, fX - fx + 16, 16); rd('r-ring-b', fx, fY, fX - fx + 16, 16); rd('r-ring-l', fx, fy, 16, fY - fy + 16); rd('r-ring-r', fX, fy, 16, fY - fy + 16);
    rd('r-rack', M1X - 6, RACK0 + 2, M2X + 30 - M1X, RACK1 - RACK0 - 4);
    K.push(h('line', { key: 'r-cl', x1: M1X + 30, x2: M2X, y1: (RACK0 + RACK1) / 2 + 22, y2: (RACK0 + RACK1) / 2 + 22, stroke: C.roadLine, strokeWidth: 1, strokeDasharray: '10 8' }));
    L.farm = [fx, fy, fX + 16, fY + 16];
    if (!L.real) PB.forEach((b, i) => { const nx = (PB[i + 1] && PB[i + 1].row === b.row) ? PB[i + 1] : null; if (nx) rd('r-gap' + i, b.x + b.w + 4, b.row === 0 ? fy : RACK1 - 4, ROADW - 8, b.row === 0 ? RACK0 + 4 - fy : fY + 6 - RACK1); });
    // the real site boundary (OpenStreetMap), clipped to the farm, and the mapped tanks this model does not carry
    if (L.real && L.real.outline) K.push(h('clipPath', { key: 'site-clip', id: 'scSite-' + t.id }, h('rect', { x: M1X - 20, y: 14, width: M2X - M1X + 60, height: UY - 34, rx: 18 })),
      h('path', { key: 'site', d: 'M' + L.real.outline.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z', fill: 'none', stroke: C.fence, strokeWidth: 1.4, strokeDasharray: '7 4', clipPath: `url(#scSite-${t.id})` }, h('title', null, 'Site boundary · OpenStreetMap')));
    if (L.real) L.real.extra.forEach((e, i) => K.push(h('g', { key: 'xt' + i }, h('circle', { cx: e.cx, cy: e.cy, r: e.r, fill: C.bund, stroke: C.faint, strokeWidth: 1, strokeDasharray: '3 2.5' }), h('title', null, `Mapped tank · Ø ${Math.round(e.d)} m · not in this model (additive, slop, water or another operator's)`))));
    // rack sleepers along the central road (fine detail)
    K.push(h('g', { key: 'sleepers', style: FINE }, ...Array.from({ length: Math.floor((M2X - M1X) / 16) }, (_, i) => h('line', { key: i, x1: M1X + 14 + i * 16, x2: M1X + 14 + i * 16, y1: RY - 8, y2: DY + 8, stroke: C.bundBd, strokeWidth: 0.8 }))));
  }

  K.push(h('ellipse', { key: 'halo', cx: (TX0 + TX1) / 2, cy: (RY + DY) / 2, rx: 620, ry: 470, fill: 'url(#scHalo)', style: { pointerEvents: 'none' } }));
  // ── utilities and safety band ──
  K.push(h('rect', { key: 'ub', x: 16, y: UY, width: W - 32, height: UH, rx: 14, fill: C.bund, stroke: C.bundBd }));
  K.push(T('ubt', 30, UY - 9, 'Utilities and safety', { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));

  });
  // ── inlet zone ──
  if (L.marine) {
    K.push(h('rect', { key: 'water', x: -2400, y: -1400, width: WATER + 2400, height: H + 2800, fill: C.water }));
    K.push(h('rect', { key: 'waves', x: 0, y: 0, width: WATER, height: UY - 12, fill: 'url(#scWaves)' }));
    K.push(h('rect', { key: 'quay', x: WATER, y: -1400, width: QUAY - WATER, height: H + 2800, fill: C.quay }));
    K.push(h('line', { key: 'quayline', x1: WATER, x2: WATER, y1: -1400, y2: H + 1400, stroke: C.waterBd, strokeWidth: 1 }));
    K.push(T('basin', 14, 24, t.marine.some(n => /River/.test(n)) ? 'River berth' : 'Harbour basin', { fill: C.faint, fontSize: 11.5 }));
    L.berths.forEach((b, bi) => {
      const kb = 'b' + bi + '-', y0 = b.y - b.len / 2, y1 = b.y + b.len / 2, cx = 54, hw = 24;
      const tr = D.TRANSFERS.find(x => x.term === t.id && x.marine && x.berth === b.name && (x.active || x.state === 'Delayed'));
      const alongside = tr && tr.active, P = tr ? D.prod(tr.code) : null;
      // trestle (pipe rack on piles) from the quay to the jetty head, the jetty head platform and its dolphins
      K.push(h('rect', { key: kb + 'trestle', x: 150, y: b.y - 7, width: WATER - 150, height: 14, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.8 }));
      K.push(h('g', { key: kb + 'piles', style: FINE }, ...Array.from({ length: Math.floor((WATER - 158) / 9) + 1 }, (_, i) => h('line', { key: i, x1: 158 + i * 9, x2: 158 + i * 9, y1: b.y - 7, y2: b.y + 7, stroke: C.bundBd, strokeWidth: 0.6 }))));
      K.push(h('rect', { key: kb + 'head', x: 104, y: b.y - 40, width: 46, height: 80, rx: 4, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
      const bd1 = b.len * 0.3, md = b.len * 0.5 + 8;
      [-1, 1].forEach(s => {
        K.push(h('rect', { key: kb + 'bd' + s, x: 86, y: b.y + s * bd1 - 9, width: 12, height: 18, rx: 2, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
        K.push(h('line', { key: kb + 'bdw' + s, x1: 98, x2: 104, y1: b.y + s * bd1, y2: b.y + s * (bd1 - 14), stroke: C.bundBd, strokeWidth: 1 }));
        K.push(h('circle', { key: kb + 'md' + s, cx: 120, cy: b.y + s * md, r: 6, fill: C.quay, stroke: C.bundBd, strokeWidth: 0.9 }));
        K.push(h('line', { key: kb + 'mdw' + s, x1: 120, x2: 127, y1: b.y + s * (md - 6), y2: b.y + s * 40, stroke: C.bundBd, strokeWidth: 0.8, strokeDasharray: '2 2' }));
      });
      // berth name and status on the jetty head
      K.push(T(kb + 'name', 127, b.y - 48, clip(b.name, 120, 12, 600), { fill: C.txt, fontWeight: 600, textAnchor: 'middle' }));
      // the ship: bow up, cargo tanks port and starboard, manifold amidships facing the jetty, deckhouse aft
      const hull = `M${cx} ${y0}C${cx + hw * 0.7} ${y0 + 22} ${cx + hw} ${y0 + 50} ${cx + hw} ${y0 + 74}L${cx + hw} ${y1 - 14}Q${cx + hw} ${y1} ${cx + hw - 12} ${y1}L${cx - hw + 12} ${y1}Q${cx - hw} ${y1} ${cx - hw} ${y1 - 14}L${cx - hw} ${y0 + 74}C${cx - hw} ${y0 + 50} ${cx - hw * 0.7} ${y0 + 22} ${cx} ${y0}Z`;
      if (tr) {
        K.push(h('path', { key: kb + 'hull', d: hull, fill: C.hullFill, stroke: C.shellBd, strokeWidth: 1.2 }));
        // mooring lines: bow and stern to the mooring dolphins, springs to the jetty head
        [[cx + 6, y0 + 22, 120, b.y - md], [cx + 10, y1 - 10, 120, b.y + md], [cx + hw, b.y - 30, 104, b.y - 12], [cx + hw, b.y + 30, 104, b.y + 12]].forEach(([a1, a2, a3, a4], i) => K.push(h('line', { key: kb + 'ml' + i, x1: a1, y1: a2, x2: a3, y2: a4, stroke: C.mute, strokeWidth: 0.8 })));
        const c0 = y0 + 54, c1 = y1 - 46, n = 6, step = (c1 - c0) / n;
        const m = String(tr.comp || '').match(/(\d)\s*[–-]\s*(\d)/), act = new Set();
        if (m) { for (let i = +m[1]; i <= +m[2]; i++) { act.add(i + 'P'); act.add(i + 'S'); } } else (String(tr.comp || '').match(/\d[PSC]/g) || []).forEach(x => { act.add(x); if (x.endsWith('C')) { act.add(x[0] + 'P'); act.add(x[0] + 'S'); } });
        for (let i = 0; i < n; i++) ['P', 'S'].forEach((sd, j) => { const on = act.has((i + 1) + sd); K.push(h('rect', { key: kb + 'c' + i + sd, x: j ? cx + 1.5 : cx - hw + 5, y: c0 + i * step + 1.5, width: hw - 6.5, height: step - 3, rx: 2, fill: on ? P.color : C.bund, fillOpacity: on ? 0.75 : 1, stroke: C.bundBd, strokeWidth: 0.7 })); });
        K.push(h('rect', { key: kb + 'house', x: cx - hw + 6, y: y1 - 40, width: hw * 2 - 12, height: 26, rx: 3, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.9 }));
        K.push(h('rect', { key: kb + 'funnel', x: cx - 5, y: y1 - 12, width: 10, height: 7, rx: 2, fill: C.shellBd }));
        K.push(h('line', { key: kb + 'manif', x1: cx - hw + 4, x2: cx + hw, y1: b.y, y2: b.y, stroke: C.shellBd, strokeWidth: 1.6 }));
        const vn = pick([tr.vessel], step * n - 8, [12, 11.5, 11, 10.5], 600), my = (c0 + c1) / 2;
        K.push(h('text', { key: kb + 'vessel', x: cx, y: my, transform: `rotate(-90 ${cx} ${my})`, textAnchor: 'middle', dominantBaseline: 'middle', fontFamily: SANS, fontSize: vn.fs, fontWeight: 600, fill: C.txt, paintOrder: 'stroke', stroke: C.hullFill, strokeWidth: 5 }, vn.s, vn.s !== tr.vessel ? h('title', null, tr.vessel) : null));
        const voy = clip(`${tr.state === 'Delayed' ? 'At anchor · delayed' : tr.state}`, 180, 11), vw = textW(voy, 11);
        K.push(T(kb + 'voy', Math.max(6 + vw / 2, Math.min(WATER - 6 - vw / 2, cx + 20)), y1 + 17, voy, { textAnchor: 'middle', fontSize: 11, fill: tr.state === 'In progress' ? C.mute : C.pause }));
      } else {
        K.push(h('path', { key: kb + 'hull', d: hull, fill: 'none', stroke: C.waterBd, strokeWidth: 1, strokeDasharray: '5 4' }));
        K.push(T(kb + 'vacant', cx, b.y + 4, 'Vacant', { textAnchor: 'middle', fill: C.faint, fontSize: 11.5 }));
      }
      // marine loading arm bank on the jetty head: the live arm reaches the ship's manifold, the others are parked
      const nA = Math.max(b.nArms, 2), liveI = Math.min(nA - 1, b.live + (nA > 3 ? 1 : 0)), ay0 = b.y - 28, aStep = 56 / (nA - 1), armSel = o.selEq === b.arm;
      const kids = [];
      for (let i = 0; i < nA; i++) {
        const ay = ay0 + i * aStep, isLive = i === liveI, conn = isLive && alongside;
        kids.push(h('rect', { key: 'ab' + i, x: 110, y: ay - 3, width: 7, height: 6, rx: 1.5, fill: C.eq, stroke: isLive ? (armSel ? C.sel : C.eqBd) : C.bundBd, strokeWidth: isLive ? 1.2 : 0.8 }));
        if (conn) kids.push(h('path', { key: 'aa' + i, d: `M110 ${ay}L${cx + hw + 14} ${ay - 6}L${cx + hw} ${b.y}`, fill: 'none', stroke: armSel ? C.sel : P.color, strokeWidth: 2.2, strokeLinejoin: 'round', strokeLinecap: 'round' }));
        else kids.push(h('path', { key: 'aa' + i, d: `M110 ${ay}L101 ${ay - 2.5}L104 ${ay + 2}`, fill: 'none', stroke: isLive && armSel ? C.sel : C.mute, strokeWidth: 1.2, strokeLinejoin: 'round', strokeLinecap: 'round' }));
      }
      kids.push(h('rect', { key: 'hit', x: 98, y: ay0 - 8, width: 24, height: 72, fill: 'transparent' }));
      K.push(G(b.arm, kids, `${b.name} marine loading arms · ${b.arm} ${alongside ? 'connected' : 'parked'}`));
      K.push(T(kb + 'armt', 127, b.y + 54, b.arm, { textAnchor: 'middle', fontSize: 10.5, fill: C.faint }));
      // jetty line with its meter skid on the quay
      const bd = alongside && D.berthDetail ? D.berthDetail(tr) : null;
      if (bd) { const lr = n => Math.round((8 + (hashS(tr.id + n) % 14)) * wave2(tr.id + n, NOW_)), cx2 = 206, cy2 = b.y + 78;
        K.push(h('g', { key: kb + 'l2', style: DEEP },
          h('rect', { x: cx2 - 5, y: cy2 - 9, width: 104, height: 84, rx: 5, fill: C.eq, stroke: C.bundBd, strokeWidth: 0.6 }),
          micro('h', cx2, cy2, `${b.name} detail`, { fontWeight: 600, fill: C.txt }),
          micro('e', cx2, cy2 + 9, 'ESD-1 and ESD-2 ready'),
          micro('e2', cx2, cy2 + 65, 'Emergency release armed', { fill: C.faint }),
          micro('a', cx2, cy2 + 17, `${b.arm} envelope within limits`),
          micro('p', cx2, cy2 + 25, `Ship ${D.fmt(bd.vesselPress, 1) ?? '—'} · shore ${D.fmt(bd.press, 1) ?? '—'} bar`),
          micro('t', cx2, cy2 + 33, `Cargo ${D.fmt(bd.temp, 1) ?? '—'} °C · ${D.fmt(bd.dens, 1) ?? '—'} kg/m³`),
          micro('q', cx2, cy2 + 41, `${D.fmt(bd.done)} of ${D.fmt(bd.planned)} kL`),
          micro('m', cx2, cy2 + 49, `Mooring ${['H', 'B', 'S', 'S2'].map(n => lr(n)).join(' / ')} t`),
          micro('d', cx2, cy2 + 57, `Gangway landed`, { fill: C.faint }))); }
      if (bd) [[`${b.arm} · ERS armed`, C.txt], [`${Math.round(bd.pct * 100)}% discharged`, C.mute], [`Draft ${D.fmt(bd.ship.draft, 1)} m`, C.faint]]
        .forEach(([txt, col], li) => K.push(T(kb + 'bd' + li, 206, b.y + 30 + li * 15, clip(txt, 100, 11), { fontSize: 11, fill: col })));
    });
  } else {
    const name = t.pipeIn || 'Pipeline receipt', road = /Road/.test(name), sel = o.selEq === 'PL-IN', e = eqById('PL-IN'), pin = road ? null : rd(e, 'Inlet pressure');
    K.push(T('corridor', 14, 24, road ? 'Road receipt' : 'Pipeline corridor', { fill: C.faint, fontSize: 11.5 }));
    if (!road) {
      // incoming line with its pig receiver (barrel, reducer, closure) and the pipeline's own tag
      late.push(G('PR-1', [h('path', { key: 'b', d: `M54 ${RY - 26}h46a6 6 0 0 1 6 6v8l10 6l-10 6v8a6 6 0 0 1 -6 6h-46z`, fill: C.eq, style: eqSt('PR-1') }), h('rect', { key: 'cl', x: 48, y: RY - 30, width: 6, height: 34, rx: 2, fill: C.eq, style: eqSt('PR-1') }), T('t', 79, RY - 10, 'PIG', { textAnchor: 'middle', fontSize: 10.5, fill: C.txt, fontWeight: 600 })], 'Pig receiver PR-1'));
      K.push(T('prt', 48, RY - 38, 'Pig receiver', { fontSize: 11, fill: C.faint }));
      // inlet station: emergency shutdown valve, pressure and temperature transmitters on the incoming line
      const ptr = D.TRANSFERS.find(x => x.term === t.id && x.type === 'Pipeline receipt' && x.state === 'In progress');
      late.push(h('g', { key: 'sdv', style: FINE }, valve('v', 136, RY, true, C.act), h('rect', { x: 131, y: RY - 19, width: 10, height: 8, rx: 1.5, fill: C.eq, stroke: C.eqBd }), h('line', { x1: 136, x2: 136, y1: RY - 11, y2: RY - 5, stroke: C.eqBd }), h('text', { x: 136, y: RY + 22, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.faint }, 'SDV'), h('title', null, 'Inlet shutdown valve SDV-01 · open')));
      [['PT', 160, pin != null ? `${D.fmt(pin, 1)} bar` : '—'], ['TT', 186, (() => { const tt = ptr ? (ptr.temp ?? (t.tanks.find(k => k.id === ptr.dst) || {}).temp) : null; return tt != null ? `${D.fmt(tt, 1)} °C` : '—'; })()]].forEach(([tag, x, v]) => late.push(h('g', { key: 'inst-' + tag, style: FINE },
        h('line', { x1: x, x2: x, y1: RY - 22, y2: RY - 2, stroke: C.eqBd, strokeWidth: 0.8, strokeDasharray: '2 2' }), h('circle', { cx: x, cy: RY - 31, r: 9, fill: C.eq, stroke: C.eqBd, strokeWidth: 1 }),
        h('text', { x, y: RY - 28, textAnchor: 'middle', fontFamily: SANS, fontSize: 8.5, fontWeight: 600, fill: C.mute }, tag), h('text', { x, y: RY - 45, textAnchor: 'middle', fontFamily: SANS, fontSize: 9, fill: C.mute }, v))));
    }

    late.push(G('PL-IN', [h('rect', { key: 'b', x: 8, y: RY - 110, width: 150, height: 40, rx: 10, fill: C.eq, style: { stroke: sel ? C.sel : C.eqBd, strokeWidth: sel ? 2.2 : 1.2, transition: tx(['stroke'], ['stroke-width']) } }),
      h('text', { key: 'n', x: 18, y: RY - 94, fontFamily: SANS, fontSize: 11.5, fontWeight: 600, fill: C.txt }, clip(name, 132, 11.5, 600)),
      h('text', { key: 'v', x: 18, y: RY - 78, fontFamily: SANS, fontSize: 11, fill: C.mute }, road ? 'Tankers unload below' : pin != null ? `Inlet ${D.fmt(pin, 1)} bar(g)` : 'Inlet line')], name));
  }

  // ── bunds: concrete wall with its inner face, a sump and drain valve, title outside ──
  // ── which tank valves are open: every tank on a live route ──
  const live = new Map(); o.active.forEach(tr => { if (tr.state !== 'In progress') return; const c = D.prod(tr.code).color; (tr.srcs || [[tr.src]]).forEach(([s]) => s && live.set(s, c)); if (tr.dst && L.tanks[tr.dst]) live.set(tr.dst, c); });

  const tanksArr = Object.values(L.tanks);
  cached('B', () => {
  const bundTitles = [];
  if (plan) (L.planBunds || []).forEach(b => {
    // bund wall (double line for its thickness), low intermediate walls between tank pairs, stair crossings on the road side
    if (b.hull) { const d = 'M' + b.hull.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z'; K.push(h('path', { key: 'bund-' + b.id, d, fill: C.bund, stroke: C.bundBd, strokeWidth: 2.4, strokeLinejoin: 'round' }), h('path', { key: 'bundi-' + b.id, d, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.8, transform: `translate(${b.x + b.w / 2} ${b.y + b.h / 2}) scale(${((b.w - 7) / b.w).toFixed(4)} ${((b.h - 7) / b.h).toFixed(4)}) translate(${-(b.x + b.w / 2)} ${-(b.y + b.h / 2)})` })); }
    else { K.push(h('rect', { key: 'bund-' + b.id, x: b.x, y: b.y, width: b.w, height: b.h, rx: 8, fill: C.bund, stroke: C.bundBd, strokeWidth: 2.4 }));
    K.push(h('rect', { key: 'bundi-' + b.id, x: b.x + 3.5, y: b.y + 3.5, width: b.w - 7, height: b.h - 7, rx: 5, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.8 })); }
    for (let c = 1; c < b.cols; c++) K.push(h('line', { key: 'bw-' + b.id + c, x1: b.x + b.mg + b.cell * c, x2: b.x + b.mg + b.cell * c, y1: b.y + 8, y2: b.y + b.h - 8, stroke: C.bundBd, strokeWidth: 0.9, strokeDasharray: '5 4' }));
    if (b.rows === 2) K.push(h('line', { key: 'bh-' + b.id, x1: b.x + 8, x2: b.x + b.w - 8, y1: b.y + b.mg + b.cell, y2: b.y + b.mg + b.cell, stroke: C.bundBd, strokeWidth: 0.9, strokeDasharray: '5 4' }));
    const ey = b.row === 0 ? b.y + b.h : b.y; if (!b.hull) [0.2, 0.8].forEach((f, i) => K.push(h('rect', { key: 'st-' + b.id + i, x: b.x + b.w * f - 4, y: ey - 3, width: 8, height: 6, rx: 1.5, fill: C.land, stroke: C.bundBd, strokeWidth: 0.8 })));
    let ty = b.row === 0 ? b.y - 9 : b.y + b.h + 17, tx0 = b.x; const title = `Bund ${b.id}`, w0 = textW(title, 12.5, 600);
    const sub = pick([`${b.codes.join(' / ')} · ${b.n} tank${b.n === 1 ? '' : 's'} · ${D.fmt(b.nom)} kL`, `${b.codes.join(' / ')} · ${D.fmt(b.nom)} kL`, b.codes.join(' / ')], Math.max(b.w, b.hull ? 260 : 0) - w0 - 10, [11.5]);
    // titles of irregular (true layout) bunds step aside rather than overprint a neighbour's title or tanks
    if (b.hull) { const wT = w0 + (sub.s ? 8 + textW(sub.s, 11.5) : 0), clash = (x, y) => bundTitles.some(q => x < q[2] && x + wT > q[0] && y - 13 < q[3] && y + 3 > q[1]) || tanksArr.some(a => x < a.x1 + 6 && x + wT > a.x0 - 6 && y - 13 < a.base + 4 && y + 3 > a.top - 22);
      const tries = [[b.x, ty], [b.x + b.w - wT, ty], [b.x, ty + (b.row === 0 ? -16 : 16)], [b.x + b.w - wT, ty + (b.row === 0 ? -16 : 16)]], ok = tries.find(([x, y]) => !clash(x, y)) || tries[0]; [tx0, ty] = ok; bundTitles.push([tx0, ty - 13, tx0 + wT, ty + 3]); }
    K.push(T('bundt-' + b.id, tx0, ty, title, { fill: C.txt, fontWeight: 600, fontSize: 12.5 }));
    if (sub.s) K.push(T('bunds-' + b.id, tx0 + w0 + 8, ty, sub.s, { fontSize: 11.5 }));
  });
  else L.bunds.forEach(b => {
    K.push(h('rect', { key: 'bund-' + b.id, x: b.x, y: b.y, width: b.w, height: b.h, rx: 16, fill: C.bund, stroke: C.bundBd, strokeWidth: 1.2 }));
    const sx = b.x + 14, sy = b.row === 0 ? b.y + 14 : b.y + b.h - 14;
    K.push(h('g', { key: 'bundf-' + b.id, style: FINE }, h('rect', { x: b.x + 4, y: b.y + 4, width: b.w - 8, height: b.h - 8, rx: 12, fill: 'none', stroke: C.bundBd, strokeWidth: 0.6, opacity: 0.7 }), h('rect', { x: sx - 5, y: sy - 5, width: 10, height: 10, rx: 2, fill: 'none', stroke: C.bundBd, strokeWidth: 0.9 }), h('path', { d: `M${sx - 3} ${sy - 3}l6 6m0 -6l-6 6`, stroke: C.bundBd, strokeWidth: 0.7 }), h('title', null, `Bund ${b.id} · sump and drain valve · sized for 110% of the largest tank`)));
    const ty = b.row === 0 ? b.y - 11 : b.y + b.h + 19;
    const title = `Bund ${b.id}`, w0 = textW(title, 12.5, 600);
    K.push(T('bundt-' + b.id, b.x, ty, title, { fill: C.txt, fontWeight: 600, fontSize: 12.5 }));
    const codes = b.codes.join(' / '), tanks = `${b.n} tank${b.n === 1 ? '' : 's'}`, nom = `${D.fmt(b.nom)} kL`;
    const sub = pick([`${codes} · ${tanks} · ${nom} nominal`, `${codes} · ${tanks} · ${nom}`, `${codes} · ${nom}`, codes], b.w - w0 - 10, [11.5]);
    if (sub.s) K.push(T('bunds-' + b.id, b.x + w0 + 8, ty, sub.s, { fontSize: 11.5 }));
  });

  // ── pipework ──
  tanksArr.forEach(a => pipe('tp-' + a.k.id, [[a.nozX, a.nozY], [a.gapX, a.nozY], [a.gapX, a.row === 0 ? DY : RY]]));
  if (L.marine) {
    L.berths.forEach((b, bi) => pipe('bp-' + bi, [[150, b.y], [312, b.y], [312, RY], [M1X, RY]], 2));
    pipe('road', [[ROADX, UY - 30], [ROADX, RY]]);
  } else if (/Road/.test(t.pipeIn || '')) pipe('road-in', [[150, RY + 96], [150, RY], [M1X, RY]], 2);
  else { pipe('pl-a', [[0, RY], [48, RY]]); pipe('pl-b', [[116, RY], [M1X, RY]], 2); if (L.tanks && (D.unloadBoard && D.unloadBoard(t) || t.tanks.some(k => /FAME|HEFA/.test(k.code)))) pipe('road-in', [[150, RY + 96], [150, RY]]); }
  header('hdr-r', [[M1X + 10, RY], [M2X + 8, RY]]);
  header('hdr-d', [[M1X + 10, DY], [M2X + 8, DY]]);
  if (L.pys.length) { pipe('ph-in', [[M2X + 8, DY], [SUCX, DY]], 2); pipe('ph-col', [[SUCX, Math.min(...L.pys)], [SUCX, Math.max(...L.pys)]], 2); }
  L.pr.forEach(p => { pipe('pi-' + p.id, [[SUCX, p.py], [PCX - 12, p.py]]); if (p.node) pipe('po-' + p.id, [[PCX + 14, p.py], [p.lx, p.py], [p.lx, p.ey], [p.node.x, p.ey]]); });
  if (L.blend) { const bb = L.blendBox, pb = L.pr.find(p => p.out === 'blend'); if (pb) pipe('pb-' + pb.id, [[PCX + 14, pb.py], [1272, pb.py], [1272, bb.y + bb.h / 2], [bb.x + bb.w, bb.y + bb.h / 2]]); pipe('blend-ret', [[bb.x, bb.y + bb.h / 2], [M2X + 8, bb.y + bb.h / 2], [M2X + 8, RY]]); }
  K.push(T('hdr-rt', M1X + 30, RY - 10, plan ? (fine ? 'Pipe rack · receipt header 16"' : 'Pipe rack') : fine ? 'Receipt header · 16"' : 'Receipt header', { fontSize: 11, fill: C.faint }));
  K.push(T('hdr-dt', M1X + 30, DY + 20, fine ? 'Dispatch header · 14"' : plan ? '' : 'Dispatch header', { fontSize: 11, fill: C.faint }));
  });
  // tank inlet / outlet valves (MOV) on each nozzle
  tanksArr.forEach(a => { const col = live.get(a.k.id), vx = plan ? a.gapX : (a.nozX + a.gapX) / 2, vy = plan ? (a.row === 0 ? a.edge + 9 : a.edge - 9) : a.nozY; K.push(h('g', { key: 'movg-' + a.k.id, style: col ? { opacity: 1 } : FINE }, valve('mov', vx, vy, !!col, col || C.act, plan))); });

  // ── movements: each in its product colour, flowing; the selected one in the selection blue with a halo ──
  const drawn = [];
  o.active.forEach(tr => { const sel = o.selIds.includes(tr.id), col = D.prod(tr.code).color; route(L, tr).forEach((pp, i) => { if (pp.length) drawn.push({ id: tr.id + '-' + i, pp, sel, col, paused: tr.state !== 'In progress' }); }); });
  const head = (pp, col, key) => { const n = pp.length; if (n < 2) return null; const [ax, ay] = pp[n - 2], [bx, by] = pp[n - 1], ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
    return h('path', { key, d: 'M-6 -4.5L2 0L-6 4.5Z', fill: col, transform: `translate(${bx - Math.cos(ang * Math.PI / 180) * 3},${by - Math.sin(ang * Math.PI / 180) * 3}) rotate(${ang})` }); };
  drawn.forEach(d => { const dd = rpath(d.pp); K.push(h('g', { key: 'mv-' + d.id, style: { opacity: dim && !d.sel ? 0.35 : 1, transition: tx(['opacity']) } }, d.paused ? null : h('path', { key: 'glow', d: dd, fill: 'none', stroke: d.col, strokeWidth: 10, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: dark ? 0.16 : 0.12, filter: 'url(#scBloom)' }), head(d.pp, d.paused ? C.pause : d.col, 'hd'),
    h('path', { key: 'l', d: dd, fill: 'none', stroke: d.paused ? C.pause : d.col, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round', ...(d.paused ? { strokeDasharray: '7 5' } : { pathLength: 1, strokeDasharray: 1, className: 'sc-draw', style: { animationDelay: '500ms' } }) }),
    d.paused ? null : h('path', { key: 'f', d: dd, fill: 'none', stroke: C.pulse, strokeWidth: 1.1, strokeLinecap: 'round', strokeDasharray: '1 11', opacity: 0.7, style: { animation: 'tnflow 1.1s linear infinite' } }))); });
  drawn.filter(d => d.sel).forEach(d => { const dd = rpath(d.pp); K.push(h('g', { key: 'sel-' + d.id, style: FADE_IN },
    h('path', { key: 'halo', d: dd, fill: 'none', stroke: C.selSoft, strokeWidth: 13, strokeLinecap: 'round', strokeLinejoin: 'round' }), head(d.pp, d.paused ? C.pause : C.sel, 'hd'),
    h('path', { key: 'l', d: dd, fill: 'none', stroke: d.paused ? C.pause : C.sel, strokeWidth: 3.6, strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: d.paused ? '7 5' : undefined }),
    d.paused ? null : h('path', { key: 'f', d: dd, fill: 'none', stroke: '#ffffff', strokeWidth: 1.6, strokeLinecap: 'round', strokeDasharray: '2 10', style: { animation: 'tnflow .9s linear infinite' } }))); });

  // ── metering: a skid per jetty line (or the pipeline inlet) with the prover loop and an automatic sampler ──
  const meter = (id, x, y) => { const e = eqById(id), f = rd(e, 'Flow'); return G(id, [
    h('rect', { key: 'b', x, y: y - 12, width: 40, height: 24, rx: 7, fill: C.eq, style: eqSt(id) }),
    h('text', { key: 'q', x: x + 20, y: y + 4, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fontWeight: 600, fill: C.txt }, 'FQ'),
    h('text', { key: 'i', x: x + 20, y: y - 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, f != null ? `${id} · ${D.fmt(f)} kL/h` : id)], 'Flow meter ' + id); };
  const prover = (x, y) => K.push(G('PV-1', [h('path', { key: 'l', d: `M${x} ${y}v-26a8 8 0 0 1 8 -8h22a8 8 0 0 1 8 8v26`, fill: 'none', style: eqSt('PV-1') }), h('circle', { key: 's', cx: x + 19, cy: y - 34, r: 4, fill: C.eq, style: eqSt('PV-1') })], 'Meter prover PV-1'));
  if (L.marine) { L.berths.forEach((b, i) => { if (b.meter) late.push(meter(b.meter, 236, b.y)); }); if (L.berths[0] && eqById('PV-1')) prover(238, L.berths[0].y - 16); }
  else if (L.meters[0]) { late.push(meter(L.meters[0].id, 208, RY)); if (eqById('PV-1')) prover(212, RY - 18); }

  // ── road-tanker unloading bays ──
  const ub = D.unloadBoard ? D.unloadBoard(t) : null;
  const unloadBlock = (bx, by0, bw, link) => {
    const slots = ub ? ub.bays : [], nU = Math.max(2, slots.length), rowH = 48 / nU;
    K.push(h('rect', { key: 'road-b', x: bx, y: by0, width: bw, height: 54, rx: 10, fill: C.eq, stroke: C.eqBd, strokeWidth: 1.2 }));
    K.push(T('road-t', bx, by0 - 8, pick(ub ? [`Road unloading · ${D.fmt(ub.kLh)} kL/h · ${ub.queue} waiting`, `Road unloading · ${D.fmt(ub.kLh)} kL/h`] : ['Road unloading'], bw + 8, [11]).s, { fontSize: 11, fill: C.mute }));
    for (let i = 0; i < nU; i++) { const s0 = slots[i], cy = by0 + 3 + rowH * (i + 0.5), lab = s0 ? 'U' + s0.bay : 'U' + (i + 1);
      K.push(T('road-u' + i, bx + 8, cy + 3.5, lab, { fontSize: 10.5, fill: s0 ? C.mute : C.faint }));
      if (s0 && s0.truck) { const tx0 = bx + 28, tl = bw - 64, th2 = Math.min(12, rowH - 4), ty0 = cy - th2 / 2, comps = s0.truck.comps, cw = tl / comps.length, col = s0.prod ? s0.prod.color : C.mute;
        K.push(h('rect', { key: 'rt' + i, x: tx0, y: ty0, width: tl, height: th2, rx: th2 / 2, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }));
        comps.forEach((c, j) => { const f = c.cap ? c.v / c.cap : 0, hh = th2 * f; if (hh > 0.2) K.push(h('rect', { key: 'rtc' + i + '-' + j, x: tx0 + j * cw + 0.6, y: ty0 + th2 - hh, width: cw - 1.2, height: hh, rx: 1.5, fill: col, style: { transition: tx(['height', T_SLOW], ['y', T_SLOW]) } })); });
        K.push(h('rect', { key: 'rcab' + i, x: tx0 + tl + 2, y: ty0 + 0.5, width: 9, height: th2 - 1, rx: 2.5, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }));
        K.push(dot('rdot' + i, bx + bw - 10, cy, /Unloading/.test(s0.phase) ? 'run' : 'idle'));
        if (o.on3d) K.push(h('rect', { key: 'rhit' + i, x: bx + 2, y: cy - rowH / 2, width: bw - 4, height: rowH, rx: 6, fill: 'transparent', style: { cursor: 'pointer' }, onClick: ev => { ev.stopPropagation(); o.on3d(s0.tr, s0.bay); } }, h('title', null, `${lab} · ${s0.phase} · ${s0.truck.plate} · open 3D view`))); }
      else K.push(T('road-i' + i, bx + 28, cy + 3.5, 'Idle', { fontSize: 10.5, fill: C.faint })); }
    link();
  };
  if (!L.marine && (ub || t.tanks.some(k => /FAME|HEFA/.test(k.code)) || /Road/.test(t.pipeIn || ''))) unloadBlock(20, RY + 96, 196, () => {});
  if (L.marine) unloadBlock(206, UY - 84, 120, () => {});

  // ── manifolds: the header block with a valve per header ──
  [['M-01', M1X, 'Receipt manifold M-01'], ['M-02', M2X, 'Dispatch manifold M-02']].forEach(([id, x, lab]) => late.push(G(id, [
    h('rect', { key: 'b', x, y: RY - 22, width: 18, height: DY - RY + 44, rx: 6, fill: C.eq, style: eqSt(id) }),
    valve('v1', x + 9, RY, true, C.act, true), valve('v2', x + 9, DY, true, C.act, true),
    h('text', { key: 'i', x: x + 9, y: RY - 30, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, id)], lab)));

  // ── pump house: centrifugal pumps, impeller turning while running, discharge pressure under each ──
  if (L.pys.length) {
    const y0 = Math.min(...L.pys) - 32, y1 = Math.max(...L.pys) + 36;
    K.push(h('rect', { key: 'ph', x: 1182, y: y0, width: 84, height: y1 - y0, rx: 12, fill: C.bund, stroke: C.bundBd }));
    K.push(T('pht', 1182, y0 - 8, 'Pump house', { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));
    L.pr.forEach(p => { const e = eqById(p.id), run = e && e.status === 'Running', dp = rd(e, 'Discharge pressure');
      late.push(G(p.id, [
        h('path', { key: 'n', d: `M${PCX} ${p.py - 13}H${PCX + 14}V${p.py - 5}`, fill: 'none', style: { stroke: stroke(p.id), transition: tx(['stroke']) }, strokeWidth: 1.3 }),
        h('circle', { key: 'c', cx: PCX, cy: p.py, r: 13, style: { fill: C.eq, ...eqSt(p.id) } }),
        h('g', { key: 'imp', className: run ? 'sc-imp' : undefined }, h('path', { d: `M${PCX} ${p.py - 7}V${p.py + 7}M${PCX - 6} ${p.py - 3.5}L${PCX + 6} ${p.py + 3.5}M${PCX - 6} ${p.py + 3.5}L${PCX + 6} ${p.py - 3.5}`, stroke: run ? C.ok : C.faint, strokeWidth: 1.6, strokeLinecap: 'round' })),
        h('text', { key: 'i', x: PCX - 18, y: p.py + 4, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fontWeight: 600, fill: C.txt }, p.id.replace('P-0', 'P')),
        h('text', { key: 'p', x: PCX, y: p.py + 26, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: run ? C.mute : C.faint }, run && dp != null ? `${D.fmt(dp, 1)} bar` : e && e.note ? 'Maint.' : 'Standby'),
        h('g', { key: 'l2', style: DEEP }, micro('a', PCX, p.py + 34, run ? `${D.fmt(rd(e, 'Motor current')) ?? '—'} A · ${D.fmt(rd(e, 'Vibration'), 1) ?? '—'} mm/s` : e && e.note ? clip(e.note, 70, 6.8) : 'Ready', { textAnchor: 'middle' }))], `Pump ${p.id}`)); });
  }

  // ── outlets ──
  const box = (n, kids, label, extra) => late.push(G(n.id, [h('rect', { key: 'b', x: n.x, y: n.y, width: n.w, height: n.h, rx: 12, fill: C.eq, style: eqSt(n.id) }), ...kids], label, extra));
  [L.top, L.bot].filter(Boolean).forEach(n => {
    if (n.kind === 'gantry') {
      const bays = t.truck, bh = (n.h - 16) / bays, board = D.gantryBoard ? D.gantryBoard(t) : null;
      const kids = [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, clip(board ? `Gantry · ${bays} bays · ${D.fmt(board.trucksH, 1)} trucks/h · ${board.queue} waiting` : `Gantry · ${bays} bays`, n.w, 11.5, 500))];
      // canopy: the roof edge and columns behind the bays
      kids.push(h('rect', { key: 'can', x: n.x + 6, y: n.y + 6, width: n.w - 12, height: n.h - 12, rx: 8, fill: 'none', stroke: C.bayLine, strokeDasharray: '1 4', strokeLinecap: 'round' }));
      for (let i = 0; i < bays; i++) {
        const y = n.y + 8 + i * bh, no = i + 1, b = board ? board.bays[i] : { idle: true }, cy = y + bh / 2;
        if (i) kids.push(h('line', { key: 'l' + i, x1: n.x + 8, x2: n.x + n.w - 8, y1: y, y2: y, stroke: C.bayLine }));
        kids.push(h('text', { key: 't' + i, x: n.x + 12, y: cy + 4, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: b.idle ? C.faint : C.mute }, String(no)));
        const sc = b.idle ? null : b.phase === 'Isolated' ? 'crit' : /Loading/.test(b.phase) ? 'run' : /Stopped/.test(b.phase || '') ? 'warn' : 'idle';
        // batch controller and loading arm riser at the bay's island
        kids.push(h('rect', { key: 'bc' + i, x: n.x + 26, y: cy - 5, width: 8, height: 10, rx: 2, fill: C.bund, stroke: C.bayLine }));
        if (b.truck && b.phase !== 'Isolated') {
          const tx0 = n.x + 44, tl = 112, th2 = Math.min(14, bh - 9), ty0 = cy - th2 / 2, comps = b.truck.comps, cw = tl / comps.length, col = b.prod ? b.prod.color : C.mute, loading = /Loading/.test(b.phase) && !b.stopped;
          kids.push(h('rect', { key: 'tk' + i, x: tx0, y: ty0, width: tl, height: th2, rx: th2 / 2, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }));
          comps.forEach((c, j) => { const f = c.cap ? c.v / c.cap : 0, hh = th2 * f; if (hh > 0.2) kids.push(h('rect', { key: 'tc' + i + '-' + j, x: tx0 + j * cw + 0.8, y: ty0 + th2 - hh, width: cw - 1.6, height: hh, rx: 2, fill: col, style: { transition: tx(['height', T_SLOW], ['y', T_SLOW]) } })); if (j) kids.push(h('line', { key: 'td' + i + '-' + j, x1: tx0 + j * cw, x2: tx0 + j * cw, y1: ty0 + 1, y2: ty0 + th2 - 1, stroke: C.shellBd, strokeWidth: 0.6 })); });
          kids.push(h('rect', { key: 'cab' + i, x: tx0 + tl + 3, y: ty0 + 0.5, width: 14, height: th2 - 1, rx: 3, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }));
          if ((loading || /Earth/.test(b.phase)) && b.truck.active >= 0) { const ax = tx0 + (b.truck.active + 0.5) * cw; kids.push(h('path', { key: 'arm' + i, d: `M${n.x + 34} ${cy}H${ax}`, stroke: loading ? col : C.mute, strokeWidth: 1.6, strokeLinecap: 'round' }), h('circle', { key: 'armh' + i, cx: ax, cy, r: 3, fill: loading ? C.pulse : 'none', stroke: loading ? col : C.mute, strokeWidth: 1.4 })); }
          const lab = b.phase === 'Loading' ? Math.round(b.frac * 100) + '%' : /Pulling/.test(b.phase) ? 'In' : /Earth/.test(b.phase) ? 'Earth' : /Arm up/.test(b.phase) ? 'Out' : 'Stop';
          kids.push(h('text', { key: 'pc' + i, x: n.x + n.w - 18, y: cy + 4, textAnchor: 'end', fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: loading ? C.txt : C.mute }, lab));
          { const pre = comps.reduce((a2, c) => a2 + (c.cap || 0), 0) * 1000, del = comps.reduce((a2, c) => a2 + (c.v || 0), 0) * 1000, on = /Loading|Earth|Arm up/.test(b.phase);
            kids.push(h('g', { key: 'l2' + i, style: DEEP }, micro('b', tx0, ty0 + th2 + 7, clip(`${b.truck.plate} · ${D.fmt(del)} / ${D.fmt(pre)} L`, n.w - 108, 7.2)), ...['E', 'O', 'V', 'D'].map((pp, j) => h('g', { key: 'pm' + j }, h('circle', { cx: n.x + n.w - 56 + j * 10, cy: ty0 + th2 + 5, r: 2, fill: on && (pp !== 'V' && pp !== 'D' || loading) ? C.ok : C.faint }), micro('pt' + j, n.x + n.w - 53 + j * 10, ty0 + th2 + 7, pp, { fontSize: 5.5 }))))); }
        } else if (b.phase === 'Isolated') kids.push(h('text', { key: 'iso' + i, x: n.x + 44, y: cy + 4, fontFamily: SANS, fontSize: 11, fill: C.crit }, clip('Isolated · ' + (b.fault || 'arm fault').toLowerCase(), n.w - 70, 11)));
        else kids.push(h('text', { key: 'idle' + i, x: n.x + 44, y: cy + 4, fontFamily: SANS, fontSize: 11, fill: C.faint }, 'Idle'));
        if (sc) kids.push(dot('sd' + i, n.x + n.w - 10, cy, sc));
        if (b.tr && o.on3d) kids.push(h('rect', { key: 'hit' + i, x: n.x + 2, y: y + 1, width: n.w - 4, height: bh - 2, rx: 6, fill: 'transparent', style: { cursor: 'pointer' }, onClick: ev => { ev.stopPropagation(); o.on3d(b.tr, no); } }, h('title', null, `Bay ${no} · ${b.phase}${b.truck ? ' · ' + b.truck.plate : ''}${/Loading|Earth/.test(b.phase) ? ' · earth OK · overfill OK · vapour hose connected' : ''} · open 3D view`)));
      }
      box(n, kids, `Truck loading gantry · ${bays} bays`);
      // vapour recovery: vapour collected from every bay goes to the VRU; additive is injected at each bay's meter
      const vy = n.y + n.h + 22, vru = eqById('VRU-1'), add = eqById('ADD-1');
      if (vru) { K.push(h('path', { key: 'vap', d: rpath([[n.x + 60, n.y + n.h], [n.x + 60, vy + 14]]), fill: 'none', stroke: C.mute, strokeWidth: 1.3, strokeDasharray: '4 3' }));
        const run = vru.status === 'Running', eff = rd(vru, 'Recovery efficiency');
        late.push(G('VRU-1', [h('rect', { key: 'b', x: n.x, y: vy + 14, width: 112, height: 40, rx: 9, fill: C.eq, style: eqSt('VRU-1') }),
          h('rect', { key: 'c1', x: n.x + 9, y: vy + 21, width: 9, height: 26, rx: 4.5, fill: 'none', stroke: C.eqBd }), h('rect', { key: 'c2', x: n.x + 22, y: vy + 21, width: 9, height: 26, rx: 4.5, fill: 'none', stroke: C.eqBd }),
          h('text', { key: 't', x: n.x + 38, y: vy + 31, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'VRU'),
          h('text', { key: 'v', x: n.x + 38, y: vy + 45, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, run && eff != null ? `${D.fmt(eff, 1)}% recovered` : 'Standby'),
          eqDot('d', 'VRU-1', n.x + 103, vy + 23)], 'Vapour recovery unit VRU-1'));
        K.push(T('vapt', n.x + 66, vy + 6, 'Vapour', { fontSize: 10, fill: C.faint })); }
      if (add) { const lvl = rd(add, 'Additive tank level');
        late.push(G('ADD-1', [h('rect', { key: 'b', x: n.x + 124, y: vy + 14, width: 112, height: 40, rx: 9, fill: C.eq, style: eqSt('ADD-1') }),
          h('rect', { key: 'tk', x: n.x + 133, y: vy + 21, width: 13, height: 26, rx: 3, fill: 'none', stroke: C.eqBd }), lvl != null ? h('rect', { key: 'lv', x: n.x + 134, y: vy + 46 - 24 * lvl / 100, width: 11, height: 24 * lvl / 100, rx: 2, fill: C.mute, opacity: 0.6 }) : null,
          h('text', { key: 't', x: n.x + 152, y: vy + 31, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Additive'),
          h('text', { key: 'v', x: n.x + 152, y: vy + 45, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, lvl != null ? `Tank ${lvl}%` : ''),
          eqDot('d', 'ADD-1', n.x + 227, vy + 23)], 'Additive injection skid ADD-1'));
        K.push(h('path', { key: 'addl', d: rpath([[n.x + 180, vy + 14], [n.x + 180, n.y + n.h]]), fill: 'none', stroke: C.mute, strokeWidth: 1.1, strokeDasharray: '1 3', strokeLinecap: 'round' })); }
    } else if (n.kind === 'hydrant') {
      // aviation: issue filtration (filter water separators, then a microfilter) feeding the airport hydrant loop and its pit valves
      const e = eqById('HYD'), pr = rd(e, 'Hydrant pressure'), kids = [];
      const htr = D.TRANSFERS.filter(x => x.term === t.id && x.node === 'hydrant' && x.state === 'In progress'), act = htr.length > 0, hcol = act ? D.prod(htr[0].code).color : null, hq = htr.reduce((a2, x) => a2 + (x.flow || 0), 0);
      kids.push(h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Filtration and hydrant'));
      const iy = n.y + 30, oy = n.y + 136, f1 = n.x + 24, f2 = n.x + 74, mfx = n.x + 128;
      const run = (key, pp) => { kids.push(h('path', { key, d: rpath(pp, 6), fill: 'none', stroke: act ? hcol : C.head, strokeWidth: act ? 2.6 : 2, strokeLinecap: 'round', strokeLinejoin: 'round' })); if (act) kids.push(h('path', { key: key + 'f', d: rpath(pp, 6), fill: 'none', stroke: C.pulse, strokeWidth: 1, strokeDasharray: '1 11', opacity: 0.7, style: { animation: 'tnflow 1.1s linear infinite' } })); };
      run('ih', [[n.x, iy], [f1 + 11, iy], [f1 + 11, iy + 14]]);
      kids.push(h('path', { key: 'ih2', d: rpath([[f1 + 11, iy], [f2 + 11, iy], [f2 + 11, iy + 14]], 6), fill: 'none', stroke: C.head, strokeWidth: 2, strokeLinecap: 'round' }));
      kids.push(h('path', { key: 'oh2', d: rpath([[f2 + 11, oy - 18], [f2 + 11, oy], [f1 + 11, oy]], 6), fill: 'none', stroke: C.head, strokeWidth: 2, strokeLinecap: 'round' }));
      run('oh', [[f1 + 11, oy - 18], [f1 + 11, oy], [mfx + 9, oy], [mfx + 9, oy - 8]]);
      // the airport side: every apron of the real airport as a row, one mark per stand; the hydrant main branches only to the
      // aprons it serves (the others are fuelled by refuellers). Marks: fuelling (product colour), aircraft on stand, vacant.
      const HD = D.hydrantDetail ? D.hydrantDetail(t) : null, aps = HD ? HD.aprons : [], ry0 = n.y + 214, rowH = 56, mx = n.x + n.w - 16, hydRows = aps.map((a2, i) => a2.hyd ? i : -1).filter(i => i >= 0), lastHyd = hydRows.length ? hydRows[hydRows.length - 1] : 0;
      run('mf', [[mfx + 9, oy - 44], [mfx + 9, oy - 58], [mx, oy - 58], [mx, ry0 + lastHyd * rowH + 25]]);
      kids.push(h('text', { key: 'hp', x: mx - 4, y: n.y + 38, textAnchor: 'end', fontFamily: SANS, fontSize: 21, fontWeight: 300, letterSpacing: '-0.03em', fill: C.txt }, pr != null ? `${D.fmt(pr, 1)} bar` : '—'));
      kids.push(h('text', { key: 'hpl', x: mx - 4, y: n.y + 53, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: C.mute }, 'Hydrant pressure'));
      kids.push(h('text', { key: 'hq', x: mx - 4, y: n.y + 67, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: act ? C.txt : C.faint }, act ? `${D.fmt(hq)} kL/h` : 'No flow'));
      if (HD) kids.push(h('text', { key: 'apl', x: n.x + 14, y: ry0 - 14, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.mute }, clip(`${HD.airport.name} · ${HD.airport.icao}`, n.w - 28, 11, 500)));
      aps.forEach((ap, i) => {
        const y = ry0 + i * rowH, fu = ap.stands.filter(x => x.fuel).length, occ = ap.stands.filter(x => x.occupied).length, x0 = n.x + 14, x1 = mx - 12, step = Math.min(7.5, (x1 - x0) / ap.stands.length), tw = Math.max(1.8, step - 1.8), ty = y + 18;
        kids.push(h('text', { key: 'an' + i, x: x0, y: y + 10, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.txt }, clip(ap.name, n.w - 96, 11, 500)));
        kids.push(h('text', { key: 'ac' + i, x: x1 + 4, y: y + 10, textAnchor: 'end', fontFamily: SANS, fontSize: 10.5, fill: fu ? C.txt : C.mute }, ap.hyd ? `${fu} / ${ap.stands.length}` : `${ap.stands.length}`));
        if (ap.hyd) kids.push(h('path', { key: 'ab' + i, d: `M${mx} ${ty + 5}H${x1 + 2}`, stroke: fu ? hcol || C.head : C.head, strokeWidth: fu ? 2.4 : 2, strokeLinecap: 'round' }));
        ap.stands.forEach((st, j) => { const cx3 = x0 + j * step, col = st.fuel ? (hcol || C.sel) : st.occupied ? (ap.hyd ? C.mute : C.faint) : null;
          kids.push(h('rect', { key: 's' + i + '-' + j, x: cx3, y: ty, width: tw, height: 10, rx: Math.min(1.5, tw / 2), fill: col || 'none', stroke: col ? 'none' : C.eqBd, strokeWidth: 0.7, strokeDasharray: ap.hyd ? undefined : '1.5 1.5' }, h('title', null, `Stand ${st.id} · ${st.occupied ? `${st.reg} · ${st.cat} · ` : ''}${st.state}${st.fuel ? ` · ${D.fmt(st.rate)} L/min` : ''}`))); });
        kids.push(h('text', { key: 'as' + i, x: x0, y: ty + 23, fontFamily: SANS, fontSize: 10, fill: C.faint }, clip(`${ap.hyd ? 'Hydrant' : 'Refuellers'} · ${occ} occupied${ap.est ? ' · count est.' : ''}`, n.w - 28, 10)));
        if (fu) kids.push(h('g', { key: 'ad' + i, style: DEEP }, ...ap.stands.map((st, j) => st.fuel ? micro('m' + j, x0 + j * step + tw / 2, ty - 2, st.id, { textAnchor: 'middle', fontSize: 5.6, fill: C.txt }) : null).filter(Boolean)));
      });
      if (HD) kids.push(h('text', { key: 'apt', x: n.x + 14, y: n.y + n.h - 10, fontFamily: SANS, fontSize: 10, fill: C.faint }, clip(`${HD.fuelling.length} stands fuelling · ${HD.dispUsed} of ${HD.airport.dispensers} dispensers · ${HD.refuelling} by refueller`, n.w - 28, 10)));
      box(n, kids, 'Hydrant network supply');
      ['FWS-1', 'FWS-2'].forEach((id, i) => { const f = eqById(id); if (!f) return; const fxx = i ? f2 : f1, fy = iy + 14, dp = rd(f, 'Differential pressure'), on = f.status === 'Running';
        late.push(G(id, [h('rect', { key: 'v', x: fxx, y: fy, width: 22, height: oy - 18 - fy, rx: 11, fill: C.eq, style: eqSt(id) }),
          h('line', { key: 'e1', x1: fxx + 4, x2: fxx + 18, y1: fy + 30, y2: fy + 30, stroke: C.eqBd, strokeWidth: 0.8 }), h('line', { key: 'e2', x1: fxx + 4, x2: fxx + 18, y1: fy + 56, y2: fy + 56, stroke: C.eqBd, strokeWidth: 0.8 }),
          h('text', { key: 'n', x: fxx + 11, y: oy + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, id.replace('FWS-', 'FWS ')),
          h('text', { key: 'd', x: fxx + 11, y: oy + 31, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: on ? C.mute : C.faint }, dp != null ? `ΔP ${D.fmt(dp, 2)}` : ''),
          dot('s', fxx + 11, fy + 14, on ? 'run' : 'idle'),
          h('g', { key: 'l2', style: DEEP }, h('rect', { x: fxx - 3, y: oy + 36, width: 28, height: 3, rx: 1.5, fill: C.ringTrack }), h('rect', { x: fxx - 3, y: oy + 36, width: 28 * Math.min(1, (dp || 0) / 1.0), height: 3, rx: 1.5, fill: (dp || 0) > 0.8 ? C.warn : C.ok }), micro('lim', fxx + 11, oy + 46, 'limit 1.0', { textAnchor: 'middle', fontSize: 5.8 }))], `Filter water separator ${id} · ΔP ${dp} bar, change at 1.0 bar`)); });
      if (eqById('MF-1')) { const m2 = eqById('MF-1'), dp = rd(m2, 'Differential pressure'); late.push(G('MF-1', [h('rect', { key: 'v', x: mfx, y: oy - 44, width: 18, height: 36, rx: 9, fill: C.eq, style: eqSt('MF-1') }), h('text', { key: 'n', x: mfx + 9, y: oy + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, 'MF'), h('text', { key: 'd', x: mfx + 9, y: oy + 31, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, dp != null ? `ΔP ${D.fmt(dp, 2)}` : '')], `Microfilter MF-1 · ΔP ${dp} bar`)); }
    } else if (n.kind === 'pipeout') {
      const e = eqById('PL-OUT'), pr = rd(e, 'Line pressure'), lab = t.pipeOut || 'Pipeline dispatch';
      box(n, [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Pipeline out'),
        h('path', { key: 'ar', d: `M${n.x + 16} ${n.y + 30}H${n.x + n.w - 18}M${n.x + n.w - 26} ${n.y + 22}l8 8-8 8`, stroke: C.head, fill: 'none', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        ...wrapW(lab, n.w - 28, 12, 2, 500).map((ln, i) => h('text', { key: 'w' + i, x: n.x + 16, y: n.y + 64 + i * 16, fontFamily: SANS, fontSize: 12, fontWeight: 500, fill: C.txt }, ln)),
        h('text', { key: 'p', x: n.x + 16, y: n.y + 106, fontFamily: SANS, fontSize: 22, fontWeight: 300, fill: C.txt }, pr != null ? `${D.fmt(pr, 1)} bar(g)` : '—'),
        h('text', { key: 'pl', x: n.x + 16, y: n.y + 124, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, 'Line pressure at the launcher')], lab);
      if (eqById('PL-1')) late.push(G('PL-1', [h('path', { key: 'b', d: `M${n.x + n.w - 86} ${n.y + n.h - 40}h46a6 6 0 0 1 6 6v6l9 5-9 5v6a6 6 0 0 1 -6 6h-46z`, fill: C.eq, style: eqSt('PL-1') }), h('text', { key: 't', x: n.x + n.w - 62, y: n.y + n.h - 20, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.txt }, 'PIG')], 'Pig launcher PL-1'));
    } else {
      box(n, [h('text', { key: 'lab', x: n.x, y: n.y - 9, fontFamily: SANS, fontSize: 11.5, fontWeight: 500, fill: C.mute }, 'Ship loading'),
        h('path', { key: 'ar', d: `M${n.x + 16} ${n.y + 30}H${n.x + n.w - 18}M${n.x + n.w - 26} ${n.y + 22}l8 8-8 8`, stroke: C.head, fill: 'none', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        ...wrapW('Export through the jetty lines. Loading pumps line up to the berth in use.', n.w - 28, 11.5, 4).map((ln, i) => h('text', { key: 'w' + i, x: n.x + 16, y: n.y + 62 + i * 15, fontFamily: SANS, fontSize: 11.5, fill: C.txt }, ln))], 'Ship loading via berths');
      { const ex = D.TRANSFERS.find(x => x.term === t.id && x.node === 'ship' && x.state === 'In progress'), col = ex ? D.prod(ex.code).color : C.pipe, ly = UY - 16, b0 = L.berths[L.berths.length - 1];
        const pp = [[n.x + n.w / 2, n.y + n.h], [n.x + n.w / 2, ly], [ROADX + 22, ly], [ROADX + 22, b0 ? b0.y + 16 : RY], [150, b0 ? b0.y + 16 : RY]];
        K.push(h('path', { key: 'export', d: rpath(pp, 10), fill: 'none', stroke: col, strokeWidth: ex ? 3 : 2, strokeDasharray: ex ? undefined : '8 5', strokeLinecap: 'round', strokeLinejoin: 'round' }));
        K.push(T('exportt', n.x + n.w / 2 - 8, ly - 7, ex ? `Export line · ${D.fmt(ex.flow)} kL/h to ${ex.berth || 'the jetty'}` : 'Export line to the jetty · idle', { fontSize: 11, fill: C.mute, textAnchor: 'end' })); }
    }
  });
  if (L.blend) { const bb = L.blendBox, e = eqById('BS-1'), bl = D.BLENDS.find(b => b.term === t.id && b.state === 'In progress'), comp = bl && bl.comps.find(c => /FAME|HEFA|HOMC/.test(c.c)), tot = bl ? bl.comps.reduce((a, c) => a + (c.flow || 0), 0) : 0;
    late.push(G('BS-1', [h('rect', { key: 'b', x: bb.x, y: bb.y, width: bb.w, height: bb.h, rx: 12, fill: C.eq, style: eqSt('BS-1') }),
      h('circle', { key: 'rc', cx: bb.x + 18, cy: bb.y + 22, r: 8, fill: 'none', stroke: C.eqBd }), h('text', { key: 'rct', x: bb.x + 18, y: bb.y + 25, textAnchor: 'middle', fontFamily: SANS, fontSize: 7.5, fontWeight: 600, fill: C.mute }, 'FFC'),
      h('text', { key: 'i', x: bb.x + 32, y: bb.y + 26, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'BS-1'),
      h('text', { key: 'm', x: bb.x + 10, y: bb.y + 48, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, clip(comp && tot ? `${D.prod(comp.c).short} ${D.fmt(comp.flow / tot * 100, 1)}%` : `${t.blend.mode} blend`, bb.w - 18, 10.5)),
      h('text', { key: 'r', x: bb.x + 10, y: bb.y + 63, fontFamily: SANS, fontSize: 10.5, fill: C.faint }, clip(tot ? `${D.fmt(tot)} kL/h` : e ? e.status : '', bb.w - 18, 10.5)),
      eqDot('d', 'BS-1', bb.x + bb.w - 10, bb.y + 12)], 'Blend skid BS-1'));
    K.push(T('bst', bb.x, bb.y - 8, 'Blending', { fontSize: 11.5, fill: C.mute, fontWeight: 500 })); }

  // ── utilities: fire water, foam, oily water separator, slop tank ──
  const ux = [{ id: 'FW-1', w: 230 }, { id: 'FOAM-1', w: 150 }, { id: 'OWS-1', w: 170 }, { id: 'SLOP-1', w: 150 }];
  let uxx = L.marine ? 360 : 260; const cyU = UY + UH / 2;
  ux.forEach(u => { const e = eqById(u.id); if (!e) return; const x = uxx, kids = [];
    if (u.id === 'FW-1') { const lvl = rd(e, 'Fire water tank level'), p = rd(e, 'Ring main pressure');
      kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 9, width: 22, height: 30, rx: 4, fill: 'none', stroke: C.eqBd }), h('rect', { key: 'lv', x: x + 9, y: UY + 38 - 28 * (lvl || 0) / 100, width: 20, height: 28 * (lvl || 0) / 100, rx: 3, fill: C.water, stroke: 'none' }));
      ['J', 'E', 'D'].forEach((l, i) => kids.push(h('circle', { key: 'p' + i, cx: x + 44 + i * 18, cy: cyU, r: 7, fill: C.eq, stroke: i === 0 ? C.ok : C.eqBd, strokeWidth: 1.2 }), h('text', { key: 'pt' + i, x: x + 44 + i * 18, y: cyU + 3.5, textAnchor: 'middle', fontFamily: SANS, fontSize: 8.5, fontWeight: 600, fill: C.mute }, l)));
      kids.push(h('text', { key: 't', x: x + 106, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Fire water'), h('text', { key: 'v', x: x + 106, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${lvl}% · ${D.fmt(p, 1)} bar(g)`)); }
    else if (u.id === 'FOAM-1') { const lvl = rd(e, 'Concentrate level'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 12, width: 26, height: 24, rx: 12, fill: 'none', stroke: C.eqBd }), h('text', { key: 't', x: x + 42, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Foam AFFF'), h('text', { key: 'v', x: x + 42, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${lvl}% concentrate`)); }
    else if (u.id === 'OWS-1') { const v = rd(e, 'Oil in water, outlet'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 13, width: 30, height: 22, rx: 3, fill: 'none', stroke: C.eqBd }), ...[0, 1, 2, 3].map(i => h('line', { key: 'pl' + i, x1: x + 13 + i * 6, x2: x + 17 + i * 6, y1: UY + 31, y2: UY + 17, stroke: C.eqBd, strokeWidth: 0.8 })), h('text', { key: 't', x: x + 46, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Oily water sep.'), h('text', { key: 'v', x: x + 46, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: v > 15 ? C.crit : C.mute }, `${v} mg/L · limit 15`)); }
    else { const v = rd(e, 'Level'); kids.push(h('rect', { key: 'tk', x: x + 8, y: UY + 14, width: 34, height: 20, rx: 10, fill: 'none', stroke: C.eqBd, strokeDasharray: '3 2' }), h('rect', { key: 'lv', x: x + 10, y: UY + 32 - 16 * v / 100, width: 30, height: 16 * v / 100, rx: 3, fill: C.mute, opacity: 0.45 }), h('text', { key: 't', x: x + 50, y: cyU - 3, fontFamily: SANS, fontSize: 11, fontWeight: 600, fill: C.txt }, 'Slop tank'), h('text', { key: 'v', x: x + 50, y: cyU + 12, fontFamily: SANS, fontSize: 10.5, fill: C.mute }, `${v}% · underground`)); }
    kids.push(h('rect', { key: 'hit', x, y: UY + 2, width: u.w - 8, height: UH - 4, rx: 10, fill: 'transparent', style: { stroke: o.selEq === u.id ? C.sel : 'transparent', strokeWidth: 1.6 } }));
    K.push(G(u.id, kids, e.name)); uxx += u.w; });
  K.push(T('ubn', W - 32, cyU + 4, 'ESD tested weekly · gas detection on line', { fontSize: 10.5, fill: C.faint, textAnchor: 'end' }));

  if (plan) {
    const g = L.top && L.top.kind === 'gantry' && D.gantryBoard ? D.gantryBoard(t) : null;
    if (g) { const qx = OX, qy = 446, nq = Math.min(10, g.queue);
      K.push(h('rect', { key: 'lot', x: qx, y: qy, width: OW, height: 92, rx: 12, fill: C.road }));
      K.push(T('lott', qx, qy - 8, `Truck queue · ${g.queue} waiting`, { fontSize: 11.5, fill: C.mute, fontWeight: 500 }));
      for (let i = 0; i < 10; i++) { const cx2 = qx + 14 + (i % 5) * 44, cy2 = qy + 14 + Math.floor(i / 5) * 40; K.push(h('rect', { key: 'lsl' + i, x: cx2 - 2, y: cy2 - 4, width: 40, height: 28, rx: 3, fill: 'none', stroke: C.roadLine, strokeWidth: 0.8, strokeDasharray: '3 3' }));
        if (i < nq) K.push(h('g', { key: 'lq' + i }, h('rect', { x: cx2 + 2, y: cy2 + 2, width: 26, height: 16, rx: 5, fill: C.bund, stroke: C.shellBd, strokeWidth: 0.8 }), h('rect', { x: cx2 + 29, y: cy2 + 3, width: 7, height: 14, rx: 2, fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 }))); }
      K.push(h('g', { key: 'gate' }, h('rect', { x: OX + OW - 54, y: qy + 98, width: 54, height: 22, rx: 5, fill: C.eq, stroke: C.eqBd }), h('text', { x: OX + OW - 27, y: qy + 113, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, 'Gate'),
        h('rect', { x: OX, y: qy + 98, width: 120, height: 22, rx: 5, fill: 'none', stroke: C.eqBd, strokeDasharray: '3 2' }), h('text', { x: OX + 60, y: qy + 113, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, 'Weighbridge'))); }
    cached('C', () => {
    const occ = [L.farm, [M1X - 30, RACK0 - 40, M2X + 40, RACK1 + 40], [1170, 300, W, UY], [OX - 30, 20, W, 560]];
    if (L.marine) { occ.push([0, 0, 336, UY]); } else occ.push([0, RY - 130, 270, RY + 170]);
    occ.push(L.marine ? [QUAY, 20, QUAY + 150, 80] : [20, UY - 100, 230, UY - 40], [0, 0, 150, 36]);
    const blds = [['Control room', 112, 52, 'Operations, ESD and fire panel'], ['Laboratory', 92, 46, 'Quality testing and retained samples'], ['Fire station', 128, 58, 'Fire water tanks, jockey, electric and diesel pumps', 'fire'], ['Workshop', 100, 48, 'Maintenance workshop and store'], ['Substation', 84, 40, '20 kV substation and emergency generator'], ['Admin and car park', 138, 58, 'Offices, permits and visitor car park', 'park']];
    const free = (x, y, w, hh) => x > (L.marine ? QUAY + 14 : 14) && x + w < W - 14 && y > 24 && y + hh < UY - 24 && !occ.some(q => x < q[2] + 14 && x + w > q[0] - 14 && y < q[3] + 14 && y + hh > q[1] - 14);
    blds.forEach(([name, w, hh, note, kind], bi) => { let spot = null;
      for (let y = 30; y < UY - 60 && !spot; y += 12) for (let x = 20; x < W - 40 && !spot; x += 12) if (free(x, y, w, hh)) spot = [x, y];
      if (!spot) return; const [x, y] = spot; occ.push([x, y, x + w, y + hh]);
      const kids = [h('rect', { key: 'sh', x: x + 3, y: y + 4, width: w, height: hh, rx: 6, fill: '#000', opacity: 0.22 }), h('rect', { key: 'b', x, y, width: w, height: hh, rx: 6, fill: C.building, stroke: C.bundBd, strokeWidth: 1 })];
      if (kind === 'fire') [0, 1].forEach(i => kids.push(h('circle', { key: 'ft' + i, cx: x + w - 18 - i * 30, cy: y + hh / 2 + 4, r: 12, fill: C.water, stroke: C.bundBd })));
      if (kind === 'park') for (let i = 0; i < 6; i++) kids.push(h('line', { key: 'pk' + i, x1: x + 64 + i * 11, x2: x + 64 + i * 11, y1: y + 22, y2: y + hh - 6, stroke: C.roadLine, strokeWidth: 0.8 }));
      kids.push(h('text', { key: 't', x: x + 9, y: y + 17, fontFamily: SANS, fontSize: 11, fontWeight: 500, fill: C.txt2 }, clip(name, (kind ? w - 70 : w - 14) + (kind === 'park' ? 50 : 0), 11, 500)), h('title', { key: 'ti' }, `${name} · ${note}`));
      K.push(h('g', { key: 'bld' + bi }, ...kids)); });
    });
    // north arrow and scale bar
    const nx = L.marine ? QUAY + 26 : 34, ny = L.marine ? 52 : UY - 70, m50 = 50 * (L.scale || 2);
    const nr = L.real ? Math.atan2(L.real.north[0], -L.real.north[1]) * 180 / Math.PI : 0;
    if (L.real) K.push(T('site-note', nx - 6, L.marine ? ny + 36 : ny - 30, L.real.note, { fontSize: 11, fill: C.faint }));
    K.push(h('g', { key: 'north' }, h('path', { d: `M${nx} ${ny - 16}l6 16l-6 -4l-6 4z`, fill: C.mute, transform: `rotate(${nr.toFixed(1)} ${nx} ${ny - 4})` }, h('title', null, 'True north')), h('text', { x: nx, y: ny + 14, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fontWeight: 600, fill: C.mute }, 'N'),
      h('path', { d: `M${nx + 22} ${ny + 4}v-5M${nx + 22} ${ny + 4}h${m50}v-5M${nx + 22 + m50 / 2} ${ny + 4}v-3`, fill: 'none', stroke: C.mute, strokeWidth: 1.2 }), h('text', { x: nx + 22 + m50 / 2, y: ny + 18, textAnchor: 'middle', fontFamily: SANS, fontSize: 10, fill: C.mute }, '50 m')));
  }
  // ── live tags on the pipe runs: each route's own longest free segment, never on another tag or a box ──
  const boxes = [L.top, L.bot].filter(Boolean).map(n => [n.x - 4, n.y - 24, n.x + n.w + 4, n.y + n.h + 74]);
  if (L.pys.length) boxes.push([1176, Math.min(...L.pys) - 46, 1270, Math.max(...L.pys) + 40]);
  if (L.blendBox) { const bb = L.blendBox; boxes.push([bb.x - 4, bb.y - 22, bb.x + bb.w + 4, bb.y + bb.h + 4]); }
  if (L.marine) L.berths.forEach(b => boxes.push([226, b.y - 36, 282, b.y + 14], [200, b.y + 16, 306, b.y + 62])); else boxes.push([40, RY - 44, 126, RY + 12], [126, RY - 44, 196, RY + 28], [196, RY - 58, 258, RY + 14], [4, RY - 114, 162, RY - 66]);
  boxes.push(L.marine ? [200, UY - 100, 330, UY - 26] : [16, RY + 80, 220, RY + 154]);
  const hit = bx => boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]);
  o.active.forEach(tr => { const pp = (route(L, tr)[0] || []); if (pp.length < 2) return;
    const inBund = (x, y) => (plan ? L.planBunds : L.bunds).some(b => x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 40 && y < b.y + b.h + 30);
    const segs = []; for (let i = 0; i < pp.length - 1; i++) { const [ax, ay] = pp[i], [bx2, by2] = pp[i + 1], len = Math.hypot(bx2 - ax, by2 - ay); if (len < 40 || inBund((ax + bx2) / 2, (ay + by2) / 2)) continue; const shared = ay === by2 && (ay === RY || ay === DY); segs.push({ x: (ax + bx2) / 2, y: (ay + by2) / 2, len, shared }); }
    segs.sort((a2, b2) => (a2.shared - b2.shared) || (b2.len - a2.len));
    const flow = tr.state === 'In progress' && (tr.flow ?? tr.lastFlow) ? `${D.fmt(tr.flow ?? tr.lastFlow)} kL/h` : tr.state;
    const txt = `${tr.id.replace(/^(TRF|BLD)-[A-Z]+-/, '')} · ${flow}`, tw = textW(txt, 10.5, 500) + 24, th = 18;
    for (const g of segs) { const bx3 = [g.x - tw / 2, g.y - th / 2, g.x + tw / 2, g.y + th / 2]; if (hit(bx3)) continue; boxes.push(bx3);
      const sel = o.selIds.includes(tr.id), col = D.prod(tr.code).color, can = o.on3d && (tr.node === 'gantry' || tr.type === 'Road receipt' || tr.marine);
      top.push(h('g', { key: 'tag-' + tr.id, style: { cursor: can ? 'pointer' : 'default', ...FADE_IN }, onClick: can ? ev => { ev.stopPropagation(); o.on3d(tr.id); } : undefined },
        h('rect', { x: bx3[0], y: bx3[1], width: tw, height: th, rx: th / 2, fill: C.eq, stroke: sel ? C.sel : tr.state === 'Paused' ? C.pause : col, strokeWidth: sel ? 1.6 : 1.1 }),
        h('circle', { cx: bx3[0] + 10, cy: g.y, r: 3.4, fill: col }),
        h('text', { x: bx3[0] + 17, y: g.y + 3.7, fontFamily: SANS, fontSize: 10.5, fontWeight: 500, fill: tr.state === 'Paused' ? C.pause : C.txt }, txt),
        h('title', null, `${tr.id} · ${tr.type} · ${flow}${can ? ' · open 3D view' : ''}`)));
      break; } });

  K.push(...late);
  tanksArr.forEach((a, i) => K.push(h('g', { key: 'in-' + a.k.term + a.k.id, className: 'sc-in', style: { animationDelay: `${60 + i * 45}ms` } }, (plan ? planTank : tank)(h, D, a, o, C, live.get(a.k.id)))));
  K.push(...top);
  const vh = o.view.w * H / W;
  return h('svg', { ref: o.svgRef, viewBox: `${o.view.x} ${o.view.y} ${o.view.w} ${vh}`, width: '100%', style: o.present ? { display: 'block', width: '100%', height: '100%', background: C.bg, fontVariantNumeric: 'tabular-nums' } : { display: 'block', aspectRatio: `${W} / ${H}`, background: C.bg, fontVariantNumeric: 'tabular-nums' }, role: 'group', 'aria-label': `Illustrative operational schematic of ${t.name}` }, ...K);
}

// ── tank: an upright cylinder in elevation with its roof type, radar gauge, level, alarm marks and live tag ──
function tank(h, D, a, o, C, liveCol) {
  const k = a.k, st = D.stock(k), p = D.prod(k.code);
  const { cx, tw, th, x0, x1, top, base } = a, ry = Math.min(6, tw * 0.11);
  const sel = o.selTank === k.id, rel = o.related.has(k.id), hov = o.hover === k.id;
  const faded = (o.focus.size > 0 && !o.focus.has(k.id)) || (!o.has(k.code) && k.kind !== 'component');
  const E = [], oos = k.status === 'Out of service', roof = k.roof || '';
  const efr = roof.includes('External'), ifr = roof.includes('Internal'), dome = roof.includes('Dome');
  const fill = Math.min(1, st.fill), ly = base - th * fill, hhF = Math.min(0.985, k.hla / k.nominal + 0.035), ullage = Math.max(0, k.nominal * hhF - k.vol), landed = (efr || ifr) && fill < 0.07 && !oos;
  const on = sel || hov || rel;
  E.push(h('rect', { key: 'frame', x: a.s0 + 2, y: top - 40, rx: 12, width: a.slot - 4, height: a.frameB - (top - 40), strokeWidth: sel ? 1.6 : 1, strokeDasharray: sel ? undefined : '4 3', style: { fill: sel ? C.selSoft : C.selSoft0, stroke: sel || rel ? C.sel : C.mute, opacity: on ? (sel ? 1 : 0.8) : 0, transition: tx(['opacity'], ['fill'], ['stroke']) } }));
  // ground shadow, shell body with a curved base, shading across the cylinder
  E.push(h('ellipse', { key: 'shadow', cx, cy: base + 2, rx: tw / 2 + 5, ry: ry + 2, fill: '#000', opacity: 0.18 }));
  const body = `M${x0} ${top}L${x0} ${base}A${tw / 2} ${ry} 0 0 0 ${x1} ${base}L${x1} ${top}Z`;
  E.push(h('path', { key: 'shell', d: body, fill: 'url(#scShell)' }));
  const liq = { transition: tx(['y', T_SLOW], ['height', T_SLOW], ['cy', T_SLOW], ['d', T_SLOW]) };
  if (!oos && fill > 0) {
    E.push(h('path', { key: 'liq', d: `M${x0 + 0.6} ${ly}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${ly}Z`, fill: p.color, fillOpacity: C.liquidA, style: liq }));
    E.push(h('path', { key: 'liqs', d: `M${x0 + 0.6} ${ly}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${ly}Z`, fill: 'url(#scLiq)', style: liq }));
    if (k.q !== 'Released') E.push(h('path', { key: 'hold', d: `M${x0} ${ly}L${x0} ${base}A${tw / 2} ${ry} 0 0 0 ${x1} ${base}L${x1} ${ly}Z`, fill: 'url(#tnHold)', style: liq }));
    if (k.water) { const wh = Math.max(1.5, th * Math.min(0.04, k.water / 1000)); E.push(h('path', { key: 'water', d: `M${x0 + 0.6} ${base - wh}L${x0 + 0.6} ${base}A${tw / 2 - 0.6} ${ry} 0 0 0 ${x1 - 0.6} ${base}L${x1 - 0.6} ${base - wh}Z`, fill: C.waterLvl })); }
    // liquid surface: a lit ellipse, or the floating deck that rides on it
    if (efr || ifr) E.push(h('ellipse', { key: 'deck', cx, cy: ly, rx: tw / 2 - 1.5, ry: ry * 0.9, fill: C.deck, stroke: C.shellBd, strokeWidth: 0.9, style: liq }));
    else E.push(h('ellipse', { key: 'surf', cx, cy: ly, rx: tw / 2 - 0.8, ry: ry * 0.85, fill: p.color, stroke: '#fff', strokeOpacity: 0.35, strokeWidth: 0.8, style: liq }));
  } else if (efr || ifr) E.push(h('ellipse', { key: 'deck', cx, cy: base - 3, rx: tw / 2 - 1.5, ry: ry * 0.9, fill: C.deck, stroke: C.shellBd, strokeWidth: 0.9 }));
  E.push(h('path', { key: 'outline', d: body, fill: 'none', strokeDasharray: oos ? '4 3' : undefined, style: { stroke: sel ? C.sel : C.shellBd, strokeWidth: sel ? 2 : 1.2, transition: tx(['stroke'], ['stroke-width']) } }));
  // roof by type; a floating roof shows its rim, wind girder and rolling ladder down to the deck
  if (efr) {
    E.push(h('ellipse', { key: 'rim', cx, cy: top, rx: tw / 2, ry, fill: 'none', stroke: C.shellBd, strokeWidth: 1.2 }));
    E.push(h('line', { key: 'girder', x1: x0 - 2, x2: x1 + 2, y1: top + 6, y2: top + 6, stroke: C.shellBd, strokeWidth: 1 }));
    if (!oos) E.push(h('line', { key: 'ladder', x1: x1 - 4, y1: top + 1, x2: cx + tw * 0.12, y2: (fill > 0 ? ly : base - 3) - 1, stroke: C.shellBd, strokeWidth: 1, strokeDasharray: '2 1.5', style: liq }));
  } else {
    const rh = dome ? tw * 0.2 : Math.max(5, tw * 0.1);
    E.push(h('path', { key: 'roof', d: dome ? `M${x0} ${top}Q${cx} ${top - rh * 2} ${x1} ${top}A${tw / 2} ${ry} 0 0 1 ${x0} ${top}Z` : `M${x0} ${top}L${cx} ${top - rh}L${x1} ${top}A${tw / 2} ${ry} 0 0 1 ${x0} ${top}Z`, fill: 'url(#scShell)', stroke: C.shellBd, strokeWidth: 1.2, strokeLinejoin: 'round' }));
  }
  // radar level gauge on the roof (on the gauge pole for a floating roof)
  const gx = cx + tw * 0.24, gy = efr ? top - 4 : top - (dome ? tw * 0.13 : Math.max(5, tw * 0.1) * 0.5) - 1;
  E.push(h('path', { key: 'radar', d: `M${gx} ${gy}v-6m-3.5 0h7`, stroke: C.shellBd, strokeWidth: 1.2, strokeLinecap: 'round' }));
  // independent alarm marks on the right of the shell: high level (HLA) and the separate high-high switch (LSHH)
  const hy = base - th * (k.hla / k.nominal), hhy = base - th * hhF;
  E.push(h('path', { key: 'hla', d: `M${x1 + 2} ${hy}l6 -3.5v7z`, fill: C.mute }));
  E.push(h('line', { key: 'lshh', x1: x1 + 2, x2: x1 + 9, y1: hhy, y2: hhy, stroke: fill >= k.hla / k.nominal ? C.crit : C.faint, strokeWidth: 1.3 }));
  if (landed) E.push(h('text', { key: 'landed', x: cx, y: base - 10, textAnchor: 'middle', fontFamily: SANS, fontSize: 9.5, fill: C.warn }, 'Roof landed'));
  // side-entry mixer while blending
  if (k.status === 'Blending') E.push(h('g', { key: 'mixer' }, h('line', { x1: x0 - 7, x2: x0, y1: base - 12, y2: base - 12, stroke: C.shellBd, strokeWidth: 1.4 }), h('g', { className: 'sc-imp' }, h('path', { d: `M${x0 - 10} ${base - 16}v8M${x0 - 14} ${base - 12}h8`, stroke: liveCol || C.mute, strokeWidth: 1.4, strokeLinecap: 'round' }))));
  // id + alarm + hold
  E.push(h('text', { key: 'id', x: cx, y: top - (efr ? 15 : 22), textAnchor: 'middle', fontFamily: SANS, fontSize: 12, fontWeight: 600, style: { fill: sel ? C.sel : C.txt, transition: tx(['fill']) } }, k.id));
  const sev = null; // alarms are not shown in this product
  if (sev) { const ax = cx + 27, ay = top - (efr ? 30 : 36); E.push(sev === 'critical' ? h('rect', { key: 'alarm', className: 'sc-blink', x: ax - 5, y: ay - 1, width: 10, height: 10, transform: `rotate(45 ${ax} ${ay + 4})`, fill: C.crit }) : h('path', { key: 'alarm', d: `M${ax} ${ay - 1}l6.5 11h-13z`, fill: C.warn })); }
  if (k.q === 'On hold') { const ax = cx - 36, ay = top - (efr ? 26 : 32); E.push(h('rect', { key: 'hold-i', x: ax, y: ay, width: 11, height: 11, rx: 2, fill: 'none', stroke: C.txt, strokeWidth: 1.2 }), h('path', { key: 'hold-b', d: `M${ax + 3.8} ${ay + 3}v5M${ax + 7.2} ${ay + 3}v5`, stroke: C.txt, strokeWidth: 1.4 })); }
  // tag: product, headline value, second line, status, each fitted into the slot
  const tx0 = a.s0 + 8, tw2 = a.tagW, ty = a.tagY, dy = a.tagDy, wide = a.wide;
  const temp = k.tempSrc === 'unavailable' ? 'Temp n/a' : D.fmt(k.temp, 1) + ' °C';
  const big = o.mode === 'temp' ? temp : o.mode === 'status' ? (k.q === 'Released' ? 'Released' : k.q === 'On hold' ? 'On hold' : 'Awaiting') : Math.round(st.fill * 100) + '%';
  const bigAlt = o.mode === 'temp' && k.tempSrc !== 'unavailable' ? [D.fmt(k.temp, 1) + '°C'] : (SHORT[big] || []);
  const l2 = o.mode === 'temp' ? `${D.fmt(st.level)} mm` : o.mode === 'status' ? (k.activity ? k.activity.ref.replace(/^(TRF|BLD)-[A-Z]+-/, '') : '—') : `${D.fmt(k.vol)} kL`;
  const l3 = k.status, l3c = sev === 'critical' ? C.crit : /Receiving|Dispatching|Blending/.test(l3) ? C.txt : C.mute;
  const f1 = pick([p.short], tw2 - 14, wide ? [12.5, 12] : [12, 11.5], 500);
  const f2 = pick([big, ...bigAlt], tw2, wide ? [22, 20, 18, 16] : [20, 18, 16, 15], 300);
  const f3 = pick([l2], tw2, wide ? [12.5, 12, 11.5] : [12, 11.5, 11]);
  const f4 = pick([l3, ...(SHORT[l3] || [])], tw2, wide ? [12, 11.5, 11] : [11.5, 11]);
  E.push(h('rect', { key: 'sw', x: tx0, y: ty - 9, width: 9, height: 9, rx: 4.5, fill: p.kind === 'component' ? 'none' : p.color, stroke: p.kind === 'component' ? p.color : 'none', strokeWidth: 1.6 }));
  if (o.deep) { const gsv = k.vol * D.vcf(k.code, k.temp || 30), ull = Math.max(0, k.nominal * Math.min(0.985, k.hla / k.nominal + 0.035) - k.vol);
    E.push(h('text', { key: 'l2', x: tx0, y: ty + dy[3] + 10, fontFamily: SANS, fontSize: 6.8, fill: C.mute, style: FADE_IN }, clip(`GSV ${D.fmt(gsv)} kL · ${D.fmt(k.temp, 1)} °C · ${D.fmt(k.dens15, 1)} kg/m³ · room to HH ${D.fmt(ull)} kL`, tw2 + 10, 6.8))); }
  E.push(h('g', { key: 'tag-' + o.mode, style: FADE_IN },
    h('text', { key: 'p', x: tx0 + 14, y: ty, fontFamily: SANS, fontSize: f1.fs, fontWeight: 500, fill: C.mute }, f1.s),
    h('text', { key: 'v', x: tx0 - 1, y: ty + dy[1], fontFamily: SANS, fontSize: f2.fs, fontWeight: 300, fill: C.txt, letterSpacing: '-0.03em' }, f2.s),
    h('text', { key: 'l2', x: tx0, y: ty + dy[2], fontFamily: SANS, fontSize: f3.fs, fill: C.txt2 }, f3.s),
    h('text', { key: 'l3', x: tx0, y: ty + dy[3], fontFamily: SANS, fontSize: f4.fs, fill: l3c }, f4.s)));
  return h('g', { key: 'tank-' + k.term + '-' + k.id, style: { cursor: 'pointer', opacity: faded ? 0.35 : 1, transition: tx(['opacity'], ['transform', T_FAST]) }, onClick: ev => { ev.stopPropagation(); o.onTank(k.id); }, onMouseEnter: () => o.onHover(k.id), onMouseLeave: () => o.onHover(null), onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onTank(k.id); } }, role: 'button', tabIndex: 0, 'aria-pressed': sel, 'aria-label': `${k.id} ${p.label}, ${Math.round(st.fill * 100)}% full, ${D.fmt(k.vol)} kL, ${k.status}, ${k.q}` }, ...E, h('title', { key: 'title' }, `${k.id} · ${p.label} · ${D.fmt(k.vol)} kL (${Math.round(st.fill * 100)}%) · ${k.status} · ${k.q}\n${roof}${landed ? ' · roof landed on its legs' : ''}\nUllage to the high-high switch (LSHH): ${D.fmt(ullage)} kL${k.water ? ` · water bottom ${k.water} mm` : ''}`));
}

// ── site-plan tank: seen from above, to its real diameter. Roof by type (floating deck and pontoon with the rolling ladder,
// cone roof spokes and centre vent, dome highlight), fill as a ring in the product colour, the live % at the centre ──
function planTank(h, D, a, o, C, liveCol) {
  const k = a.k, st = D.stock(k), p = D.prod(k.code), { cx, cy, r } = a;
  const sel = o.selTank === k.id, rel = o.related.has(k.id), hov = o.hover === k.id;
  const faded = (o.focus.size > 0 && !o.focus.has(k.id)) || (!o.has(k.code) && k.kind !== 'component');
  const roof = k.roof || '', efr = roof.includes('External'), ifr = roof.includes('Internal'), dome = roof.includes('Dome'), oos = k.status === 'Out of service';
  const fill = Math.max(0, Math.min(1, st.fill)), E = [], R2 = r + 4, circ = 2 * Math.PI * R2;
  E.push(h('circle', { key: 'halo', cx, cy, r: r + 11, style: { fill: sel ? C.selSoft : C.selSoft0, stroke: sel || rel ? C.sel : C.mute, strokeWidth: sel ? 1.6 : 1, strokeDasharray: sel ? undefined : '4 3', opacity: sel || hov || rel ? 1 : 0, transition: tx(['opacity'], ['fill']) } }));
  E.push(h('circle', { key: 'shadow', cx: cx + 2.5, cy: cy + 3.5, r, fill: '#000', opacity: 0.28 }));
  E.push(h('circle', { key: 'shell', cx, cy, r, fill: 'url(#scRoof)', stroke: sel ? C.sel : C.shellBd, strokeWidth: sel ? 2 : 1.1, strokeDasharray: oos ? '4 3' : undefined }));
  E.push(h('circle', { key: 'tint', cx, cy, r: r - 1, fill: p.color, opacity: oos ? 0 : 0.16 }));
  if (efr || ifr) {
    E.push(h('circle', { key: 'deck', cx, cy, r: r * 0.84, fill: 'none', stroke: C.shellBd, strokeWidth: 0.9, opacity: efr ? 1 : 0.6 }));
    if (efr) { E.push(h('circle', { key: 'pont', cx, cy, r: r * 0.7, fill: 'none', stroke: C.shellBd, strokeWidth: 0.6, strokeDasharray: '2 2' })); E.push(h('line', { key: 'ladder', x1: cx + r * 0.84, y1: cy, x2: cx + r * 0.2, y2: cy - r * 0.18, stroke: C.shellBd, strokeWidth: 1.1 })); }
  }
  if (!efr) { const n = 12; for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; E.push(h('line', { key: 'sp' + i, x1: cx + Math.cos(an) * r * 0.2, y1: cy + Math.sin(an) * r * 0.2, x2: cx + Math.cos(an) * (r - 1.5), y2: cy + Math.sin(an) * (r - 1.5), stroke: C.shellBd, strokeWidth: 0.5, opacity: dome ? 0.25 : 0.45 })); } E.push(h('circle', { key: 'vent', cx, cy, r: Math.max(1.8, r * 0.08), fill: C.shell, stroke: C.shellBd, strokeWidth: 0.8 })); }
  E.push(h('path', { key: 'spec', d: `M${cx - r * 0.72} ${cy - r * 0.42}A${r * 0.84} ${r * 0.84} 0 0 1 ${cx + r * 0.12} ${cy - r * 0.83}`, fill: 'none', stroke: '#ffffff', strokeOpacity: 0.22, strokeWidth: 1.6, strokeLinecap: 'round' }));
  if (liveCol) E.push(h('circle', { key: 'glow', cx, cy, r: R2, fill: 'none', stroke: liveCol, strokeWidth: 9, opacity: 0.22, filter: 'url(#scBloom)' }));
  // fill ring: track, then the live arc from twelve o'clock; hatched (dashed) while held for quality
  E.push(h('circle', { key: 'track', cx, cy, r: R2, fill: 'none', stroke: C.ringTrack, strokeWidth: 3 }));
  if (!oos && fill > 0) { const f = Math.min(0.9999, fill), an = -Math.PI / 2 + f * Math.PI * 2, x2 = cx + Math.cos(an) * R2, y2 = cy + Math.sin(an) * R2;
    E.push(h('path', { key: 'ring', d: `M${cx} ${cy - R2}A${R2} ${R2} 0 ${f > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`, fill: 'none', stroke: p.color, strokeWidth: 3, strokeDasharray: k.q !== 'Released' ? '3 2' : undefined, style: { transition: tx(['d', T_SLOW]) } })); }
  // high-level and high-high marks on the ring
  [[k.hla / k.nominal, C.mute], [Math.min(0.985, k.hla / k.nominal + 0.035), fill >= k.hla / k.nominal ? C.crit : C.faint]].forEach(([f, col], i) => { const an = -Math.PI / 2 + f * Math.PI * 2; E.push(h('line', { key: 'm' + i, x1: cx + Math.cos(an) * (R2 - 3), y1: cy + Math.sin(an) * (R2 - 3), x2: cx + Math.cos(an) * (R2 + 4), y2: cy + Math.sin(an) * (R2 + 4), stroke: col, strokeWidth: 1.5 })); });
  if (k.status === 'Blending') E.push(h('g', { key: 'mixer', className: 'sc-imp' }, h('path', { d: `M${cx - r * 0.5} ${cy}h${r}M${cx} ${cy - r * 0.5}v${r}`, stroke: liveCol || C.mute, strokeWidth: 1.4, strokeLinecap: 'round', opacity: 0.8 })));
  // labels: id above, value at the centre (or beside a small tank), product below
  const temp = k.tempSrc === 'unavailable' ? 'n/a' : D.fmt(k.temp, 1) + '°';
  const big = o.mode === 'temp' ? temp : o.mode === 'status' ? (k.q === 'Released' ? 'Rel.' : k.q === 'On hold' ? 'Hold' : 'Await.') : Math.round(st.fill * 100) + '%';
  const fs = Math.max(11, Math.min(22, r * 0.5)), inside = r >= 17;
  E.push(h('text', { key: 'id', x: cx, y: cy - R2 - 7, textAnchor: 'middle', fontFamily: SANS, fontSize: 11.5, fontWeight: 600, style: { fill: sel ? C.sel : C.txt, transition: tx(['fill']) } }, k.id));
  E.push(h('g', { key: 'tag-' + o.mode, style: FADE_IN },
    h('text', { key: 'v', x: inside ? cx : cx + R2 + 6, y: inside ? cy + fs * 0.32 : cy + 4, textAnchor: inside ? 'middle' : 'start', fontFamily: SANS, fontSize: fs, fontWeight: 300, letterSpacing: '-0.03em', fill: C.txt, paintOrder: 'stroke', stroke: C.land, strokeWidth: 3, strokeOpacity: 0.6 }, big),
    inside && r >= 24 ? h('text', { key: 'p', x: cx, y: cy + fs * 0.32 + 14, textAnchor: 'middle', fontFamily: SANS, fontSize: 10.5, fontWeight: 500, fill: C.mute }, p.short) : null));
  const sev = null; // alarms are not shown in this product
  if (sev) { const ax = cx + R2 * 0.75 + 6, ay = cy - R2 * 0.75 - 6; E.push(sev === 'critical' ? h('rect', { key: 'alarm', className: 'sc-blink', x: ax - 5, y: ay - 5, width: 10, height: 10, transform: `rotate(45 ${ax} ${ay})`, fill: C.crit }) : h('path', { key: 'alarm', d: `M${ax} ${ay - 6}l6.5 11h-13z`, fill: C.warn })); }
  if (k.q === 'On hold') E.push(h('g', { key: 'hold' }, h('rect', { x: cx - R2 * 0.75 - 12, y: cy - R2 * 0.75 - 11, width: 11, height: 11, rx: 2, fill: C.land, stroke: C.txt, strokeWidth: 1.2 }), h('path', { d: `M${cx - R2 * 0.75 - 8.2} ${cy - R2 * 0.75 - 8}v5M${cx - R2 * 0.75 - 4.8} ${cy - R2 * 0.75 - 8}v5`, stroke: C.txt, strokeWidth: 1.4 })));
  const ull = Math.max(0, k.nominal * Math.min(0.985, k.hla / k.nominal + 0.035) - k.vol);
  if (o.deep) E.push(h('text', { key: 'l2', x: cx, y: cy + R2 + 8.5, textAnchor: 'middle', fontFamily: SANS, fontSize: 6.2, fill: C.mute, style: FADE_IN }, `GSV ${D.fmt(k.vol * D.vcf(k.code, k.temp || 30))} kL · ${D.fmt(k.temp, 1)} °C · room ${D.fmt(ull)}`));
  return h('g', { key: 'ptank-' + k.term + '-' + k.id, style: { cursor: 'pointer', opacity: faded ? 0.35 : 1, transition: tx(['opacity']) }, onClick: ev => { ev.stopPropagation(); o.onTank(k.id); }, onMouseEnter: () => o.onHover(k.id), onMouseLeave: () => o.onHover(null), onKeyDown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); o.onTank(k.id); } }, role: 'button', tabIndex: 0, 'aria-pressed': sel, 'aria-label': `${k.id} ${p.label}, ${Math.round(st.fill * 100)}% full, ${D.fmt(k.vol)} kL, ${k.status}, ${k.q}` },
    ...E, h('title', { key: 'title' }, `${k.id} · ${p.label} · ${D.fmt(k.vol)} kL (${Math.round(st.fill * 100)}%) · ${k.status} · ${k.q}\n${roof} · Ø ${a.dm || k.diam} m × ${k.height} m${a.est ? ' · position approximate' : a.dm ? ' · position from OpenStreetMap' : ''}\nUllage to the high-high switch (LSHH): ${D.fmt(ull)} kL`));
}
