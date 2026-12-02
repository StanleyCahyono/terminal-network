// Schematic geometry: where every tank, bund, pump, outlet and berth sits in the process and site plan views,
// and the polyline each live movement follows.
import { SITES } from './sites.js?v=1';
import { pick, W, H, RY, DY, TX0, TX1, M1X, M2X, PCX, SUCX, OX, OW, UY, ROADX, hashS, ROADW, RACK0, RACK1, PROW } from './sch-base.js?v=1';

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
