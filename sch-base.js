// Shared base of the terminal schematic: palette, motion, fitted text measurement, canvas geometry and small helpers.
export const MONO = "'Hanken Grotesk', sans-serif", SANS = "'Hanken Grotesk', sans-serif";
export const PAL = {
  light: { bg: '#e2e9e9', land: '#e7efea', fence: '#8ca89f', road: '#c8d4d4', roadLine: '#8fa4a7', grid: '#c7dbd2', bund: '#e2e8e7', bundBd: '#b5c6c7', water: '#b4d9df', wave: '#f1ffff', waterBd: '#608e9e', quay: '#a0b5bd', pipe: '#8ba3aa', head: '#708b95', act: '#2f353b', sel: '#3e6ae1', selSoft: 'rgba(62,106,225,.13)', selSoft0: 'rgba(62,106,225,0)', pause: '#c27a00', txt: '#112d3c', txt2: '#3a3d42', mute: '#3d5c67', faint: '#536f79', shell: '#ffffff', shellBd: '#4b6774', shellA: '#b1c4c8', shellB: '#ffffff', shellC: '#d3d6da', deck: '#c9ccd1', liquidA: 0.82, eq: '#ffffff', eqBd: '#4b6774', run: '#112d3c', warn: '#c27a00', crit: '#cf3b2e', ok: '#1f9d55', hatch: 'rgba(23,26,32,.26)', hullFill: '#f6f6f7', ringTrack: '#dcdfe2', building: '#c3d3d8', bayLine: '#93acb5', truck: '#3d5c67', pulse: '#ffffff', waterLvl: '#5a7d99' },
  dark: { bg: '#0e161e', land: '#16232a', fence: '#466269', road: '#283b42', roadLine: '#395960', grid: '#1d2024', bund: '#1c2c34', bundBd: '#354f59', water: '#103849', wave: '#468695', waterBd: '#377484', quay: '#354951', pipe: '#496371', head: '#607b87', act: '#f4f5f6', sel: '#5f87f2', selSoft: 'rgba(95,135,242,.2)', selSoft0: 'rgba(95,135,242,0)', pause: '#f2a43a', txt: '#f4f5f6', txt2: '#c3c7cd', mute: '#abc2c9', faint: '#92acb6', shell: '#1c1f23', shellBd: '#7d848c', shellA: '#1a2e3b', shellB: '#465f6e', shellC: '#101214', deck: '#3a3f45', liquidA: 0.9, eq: '#17191c', eqBd: '#5d646c', run: '#f4f5f6', warn: '#f2a43a', crit: '#f0473d', ok: '#34c274', hatch: 'rgba(0,0,0,.5)', hullFill: '#223a46', ringTrack: '#23272c', building: '#223a46', bayLine: '#3d5a66', truck: '#abc2c9', pulse: '#ffffff', waterLvl: '#5b88aa' },
  darkHC: { mute: '#c0c6ce', faint: '#9aa1a9', pipe: '#6a727b', head: '#8a929b', bundBd: '#4c535b', shellBd: '#b4bac2', eqBd: '#9aa1a9', grid: '#3d5a66', fence: '#4a5159', roadLine: '#454c54' },
  lightHC: { mute: '#3a3d42', faint: '#55585d', pipe: '#7d838a', head: '#62686f', bundBd: '#708b95', shellBd: '#3f4449', eqBd: '#3f4449', grid: '#c9ccd0', fence: '#8b9198', roadLine: '#a9aeb4' }
};
// Motion: the shell's shared timing (with fallbacks). [data-motion="off"] and reduced motion switch all of it off.
export const EASE = 'var(--ease-out, cubic-bezier(.2,.7,.2,1))', T_MED = 'var(--t-med, .2s)', T_FAST = 'var(--t-fast, .12s)', T_SLOW = 'var(--t-slow, .32s)';
export const tx = (...props) => props.map(([p, d]) => `${p} ${d || T_MED} ${EASE}`).join(', ');
export const FADE_IN = { animation: `tnfade ${T_MED} ${EASE} both` };

// ── text measurement ────────────────────────────────────────────────────
const MEAS = new Map(); let CTX;
export function textW(s, size, wt = 400, fam = SANS) {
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
export const FIT_PAD = 1.5;
// longest prefix that fits, with an ellipsis
export function clip(s, max, size, wt = 400, fam = SANS) {
  max -= FIT_PAD;
  if (textW(s, size, wt, fam) <= max) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (textW(s.slice(0, m).trimEnd() + '…', size, wt, fam) <= max) lo = m; else hi = m - 1; }
  return lo > 0 ? s.slice(0, lo).trimEnd() + '…' : '';
}
// first candidate text (full wording first, then abbreviations) at the largest size that fits; else the last one clipped
export function pick(cands, max, sizes, wt = 400, fam = SANS) {
  for (const s of cands) for (const fs of sizes) if (textW(s, fs, wt, fam) <= max - FIT_PAD) return { s, fs };
  const fs = sizes[sizes.length - 1];
  return { s: clip(cands[cands.length - 1], max, fs, wt, fam), fs };
}
// like pick, but never clips: null when no candidate fits at any size (the caller drops that line)
export function pickFit(cands, max, sizes, wt = 400, fam = SANS) {
  for (const s of cands) for (const fs of sizes) if (textW(s, fs, wt, fam) <= max - FIT_PAD) return { s, fs };
  return null;
}
// word wrap by measured width, at most `lines` lines (the last one clipped when text remains)
export function wrapW(str, max, size, lines = 9, wt = 400, fam = SANS) {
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
export const RY = 424, DY = 452;                  // receipt and dispatch headers
export const TX0 = 372, TX1 = 1140;               // tank farm
export const M1X = 334, M2X = 1150;               // manifolds
export const PCX = 1228, SUCX = 1206;             // pump centres and suction column
export const OX = 1292, OW = 236;                 // outlet column
export const WATER = 190, QUAY = 198;             // marine edge
export const UY = 830, UH = 48;                   // utilities band
export const ROADX = 300;
export const wave2 = (id, m) => 1 + 0.12 * Math.sin(m / 9 + (hashS(id) % 97));
export let NOW_ = 0;
export const STATIC = new Map();
export const hashS = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };


// polyline with rounded elbows (radius r, shrunk on short legs)
export function rpath(pp, r = 7) {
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
export const SHORT = { 'Receiving · paused': ['Rx paused'], 'Out of service': ['Out of svc'], Dispatching: ['Dispatch'], Released: ['Rel.'], Awaiting: ['Await.'], 'On hold': ['Hold'], 'Temp n/a': ['n/a'] };
export const STATE_OK = /Running|Loading|Discharging/;
export const ROADW = 24, RACK0 = 404, RACK1 = 474, PROW = [{ y0: 66, y1: RACK0 - 14 }, { y0: RACK1 + 14, y1: UY - 66 }];
export const setNow = v => { NOW_ = v; };
