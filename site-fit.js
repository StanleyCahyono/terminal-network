// Fitting a terminal's modelled tanks onto its real site (positions and diameters from OpenStreetMap, see sites.js).
// Pure and deterministic, so the simulation (which sizes each tank from the real tank it stands on) and the schematic's
// site plan (which draws it there) always agree.
// The real farm is cut where its tanks are furthest apart and the pipe rack runs in that cut (or a long strip is folded
// in two), at one scale in metres. Modelled tanks take a compact group of the larger real tanks, bund by bund from left
// to right; real tanks the model does not carry stay unassigned. Where the map has fewer tanks than the model, the rest
// are placed on a fire-spaced grid beside the mapped ones and marked approximate.
import { SITES as MAPPED } from './sites.js';
import { PHOTO } from './site-photo.js';
import { TX0, TX1, RACK0, RACK1, UY } from './sch-base.js';
// traced farms (site-photo.js) take the place of the mapped tanks; Pulau Sambu keeps its mapped tanks but is drawn
// unfolded, as the long shore strip it is
import { plots } from './site-expansion.js';
export const SITES = { ...MAPPED, ...plots };
Object.entries(PHOTO).forEach(([id, P]) => { SITES[id] = { ...(MAPPED[id] || { pub: null, g: [] }), ...P, q: null, conf: 'traced', src: 'photo', exact: true }; });
if (SITES.SMB) SITES.SMB = { ...SITES.SMB, exact: true };
export const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
// rough capacity of a vertical tank from its diameter: shell height grows with diameter (about 10 m on a small tank,
// 18 m on the largest), and about 92 % of the geometric volume is usable below the roof or floating deck
export const shellHeight = d => +Math.max(9, Math.min(15, 7 + d * 0.16)).toFixed(1);
const rawCapacity = d => Math.PI / 4 * d * d * shellHeight(d) * 0.85;
// where a total capacity is published (S.pub), the rough figures are scaled so the mapped tanks add up to it
export const calibration = S => S && S.pub && S.t.length ? Math.max(0.6, Math.min(1.8, S.pub / S.t.reduce((a, c) => a + rawCapacity(c[2]), 0))) : 1;
export const tankCapacity = (d, cal = 1) => Math.max(100, Math.round(rawCapacity(d) * cal / 100) * 100);
const FIT = new Map();
export function siteFit(t) {
  const S = SITES[t.id]; if (!S || S.src === 'scenario' || !t.bunds || !t.tanks) return null;
  if (t.fit) return t.fit; // the simulation has pinned the fit after modelling the remaining mapped tanks
  const key = t.id + '|' + t.tanks.map(k => k.id + (k.diam0 || k.diam)).join(','); if (FIT.has(key)) return FIT.get(key);
  const nb = t.bunds.length, topN = Math.ceil(nb / 2); let rowsB = [t.bunds.slice(0, topN), t.bunds.slice(topN)];
  let need = rowsB.map(row => row.reduce((a, b) => a + b.tanks.length, 0)), nSim = need[0] + need[1];
  const ds = t.tanks.map(k => k.diam0 || k.diam).sort((a, b) => a - b), medD = ds[ds.length >> 1];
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
  // the rack where it really runs (site-photo.js `rack`): tanks north of it above the rack, the rest below; the bunds are
  // shared between the two sides to fit, and a rack along the fence leaves one side empty
  let forced = null;
  if (S.cut != null) {
    const k0 = cand.filter(c => c.y < S.cut).length, sizes = t.bunds.map(b => b.tanks.length), tot = sizes.reduce((a, n) => a + n, 0);
    let best = null;
    for (let j = 0; j <= nb; j++) { const n0 = sizes.slice(0, j).reduce((a, n) => a + n, 0), n1 = tot - n0; if (n0 > k0 || n1 > N - k0) continue;
      const cost = Math.abs(n0 / Math.max(1, tot) - k0 / Math.max(1, N)); if (!best || cost < best.cost) best = { j, cost }; }
    if (best) { forced = k0; rowsB = [t.bunds.slice(0, best.j), t.bunds.slice(best.j)]; need = rowsB.map(row => row.reduce((a, b) => a + b.tanks.length, 0)); }
  }
  // two ways to make two rows: cut across (rows keep their true offset) or fold a long strip end to end
  const option = fold => {
    const srt = cand.slice().sort((a, b) => fold ? a.x - b.x : a.y - b.y), roomY = [RACK0 - 18 - 72, UY - 92 - (RACK1 + 18)];
    const ext = (a, f) => a.length ? [Math.min(...a.map(c => c[f] - fr(c))), Math.max(...a.map(c => c[f] + fr(c)))] : [0, 0];
    let best = null;
    // the cut that gives the largest common scale, then the widest natural gap (a road between tank groups)
    for (let k = forced != null && !fold ? forced : need[0]; k <= (forced != null && !fold ? forced : N - need[1]); k++) {
      const rows = [srt.slice(0, k), srt.slice(k)], xr = fold ? rows.map(r => ext(r, 'x')) : [ext(cand, 'x'), ext(cand, 'x')], yr = rows.map(r => ext(r, 'y'));
      const sc = Math.min(4.2, ...xr.map(([a, b]) => (TX1 - TX0 - 24) / Math.max(1, b - a)), ...yr.map(([a, b], i) => roomY[i] / Math.max(1, b - a)));
      const g = S.exact && !fold && k > 0 && k < N ? ext(rows[1], 'y')[0] - ext(rows[0], 'y')[1] : k > 0 && k < N ? (fold ? srt[k].x - srt[k - 1].x : (srt[k].y - fr(srt[k])) - (srt[k - 1].y + fr(srt[k - 1]))) : 0, sel = rows.map((r, i) => r.map(c => c.d).sort((a, b) => b - a).slice(0, need[i])).flat(), minD = Math.min(...sel), meanD = sel.reduce((a, d) => a + d, 0) / sel.length, score = S.exact ? sc * (g >= 4 ? 1 + Math.min(1, g / 30) : g >= 0 ? 1 : 0.35) : sc * (meanD + minD) * (1 + Math.min(0.4, Math.max(0, g) / 150));
      if (!best || score > best.score) best = { fold, rows, xr, yr, sc, score };
    }
    return best;
  };
  const A = option(false), B = S.exact ? null : option(true), O = B && B.sc > A.sc * 1.3 ? B : A, sc = O.sc;
  const assign = {}, extra = [];
  O.rows.forEach((row, ri) => {
    const n = need[ri], dist = (a, c) => Math.hypot(a.x - c.x, a.y - c.y); let pick = n ? row.slice() : [], bestC = Infinity;
    if (row.length > n) row.forEach(s0 => { const g = row.slice().sort((a, c) => dist(a, s0) - dist(c, s0)).slice(0, n), cost = g.reduce((a, c) => a + dist(c, s0), 0) / (n * medD) - g.reduce((a, c) => a + c.d, 0) / (n * medD) * 10 + g.filter(c => c.est).length * 0.5; if (cost < bestC) { bestC = cost; pick = g; } });
    const taken = new Set(pick);
    row.forEach(c => { if (!taken.has(c)) extra.push({ c, ri }); });
    // bunds take compact clusters, left to right: the leftmost free tank and its nearest free neighbours
    const free = pick.slice(), order = [];
    rowsB[ri].forEach(b => { free.sort((a, c) => a.x - c.x); const seed = free[0], grp = free.slice().sort((a, c) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(c.x - seed.x, c.y - seed.y)).slice(0, b.tanks.length);
      grp.sort((a, c) => a.x - c.x || a.y - c.y).forEach(c => { order.push(c); free.splice(free.indexOf(c), 1); }); });
    rowsB[ri].flatMap(b => b.tanks).forEach((id, i) => { assign[id] = { c: order[i], ri }; });
  });
  const res = { S, O, sc: O.sc, rowsB, assign, extra, medD }; FIT.set(key, res); return res;
}
