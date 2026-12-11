// Schematic geometry: where every tank, bund, pump, outlet and berth sits in the process and site plan views,
// and the polyline each live movement follows.
import { siteFit } from './site-fit.js';
import { attachAtlas } from './site-atlas.js?v=1';
import { pick, W, H, RY, DY, TX0, TX1, M1X, M2X, PCX, SUCX, OX, OW, UY, ROADX, hashS, ROADW, RACK0, RACK1, PROW } from './sch-base.js?v=42';

export function layout(D, t, opt = {}) {
  const marine = !!(t.marine && t.marine.length);
  const nb = t.bunds.length, topN = Math.ceil(nb / 2);
  const rowsB = [t.bunds.slice(0, topN), t.bunds.slice(topN)];
  const maxNom = Math.max(...t.tanks.map(k => k.nominal));
  const ROW = [{ y0: 66, y1: 392 }, { y0: 486, y1: 804 }];
  const tanks = {}, bunds = [];
  // How the farm reads at this tank count. Up to about ten tanks a row: one rank of tall cylinders with a four-line tag.
  // Narrower slots: the same rank with a compact tag (id, %, product, then volume and status only where they fit).
  // Narrower still: each bund holds two ranks, the near rank beside the pipe rack and the far rank stepped back behind it,
  // with shorter cylinders; every row of a farm drawn this way uses the same height scale, so tank sizes still compare.
  const BG = 26, PAD = 14, AV = TX1 - TX0;
  const rowN = rowsB.map(row => row.reduce((a, b) => a + b.tanks.length, 0));
  const slot1 = rowsB.map((row, ri) => rowN[ri] ? Math.min(150, (AV - BG * (row.length - 1) - PAD * 2 * row.length) / rowN[ri]) : 150);
  const ranked = slot1.some(s => s < 56), compact = ranked || slot1.some(s => s < 72);
  const TH0 = 34, TH1 = 30, ID_H = 25, TAG_H = 60, RANK_GAP = 6, TOP_M = 12; // heights: cylinder, id above it, tag below it (with the deep line)
  // one width scale for a ranked farm, set by its narrowest slot
  const slotOf = (row, ri) => { const two = ranked && rowN[ri] >= 6, nc = row.reduce((a, b) => a + (two ? Math.ceil(b.tanks.length / 2) : b.tanks.length), 0); return two ? Math.min(112, (AV - BG * (row.length - 1) - PAD * 2 * row.length) / nc) : slot1[ri]; };
  const wRank = Math.min(64, ...rowsB.map((row, ri) => rowN[ri] ? slotOf(row, ri) - 26 : 64));
  rowsB.forEach((row, ri) => {
    const n = rowN[ri]; if (!n) return;
    const { y0, y1 } = ROW[ri];
    const two = ranked && n >= 6, cols = row.map(b => two ? Math.ceil(b.tanks.length / 2) : b.tanks.length), nc = cols.reduce((a, c) => a + c, 0);
    const slot = slotOf(row, ri);
    const wMax = ranked ? wRank : Math.min(100, slot - (compact ? 26 : 34));
    const rowW = nc * slot + BG * (row.length - 1) + PAD * 2 * row.length;
    const wide = !compact && slot >= 128, tagDy = wide ? [0, 23, 40, 55] : [0, 22, 38, 53];
    // rank bases: ranked farms stack (far, near) above the rack and (near, far) below it; single-rank rows sit by the rack
    const baseA = y0 + TOP_M + ID_H + TH0 + TH1, baseB = baseA + TAG_H + RANK_GAP + ID_H + TH0 + TH1;
    const nearBase = ranked ? (ri === 0 ? baseB : baseA) : y1 - 92, farBase = ri === 0 ? baseA : baseB;
    let by0 = y0, by1 = y1;
    if (ranked && !two) { if (ri === 0) by0 = nearBase - TH0 - TH1 - ID_H - TOP_M; else by1 = nearBase + TAG_H + 8; }
    let x = TX0 + (AV - rowW) / 2;
    row.forEach((b, bi) => {
      const ks = b.tanks.map(id => t.tanks.find(z => z.id === id)), nUp = two ? Math.ceil(ks.length / 2) : ks.length;
      const w = slot * cols[bi] + PAD * 2;
      const split = two && ks.length > 1 ? baseA + TAG_H + RANK_GAP / 2 : null;
      bunds.push({ id: b.id, x, y: by0, w, h: by1 - by0, row: ri, split, codes: [...new Set(ks.map(k => D.prod(k.code).short))], nom: ks.reduce((a, k) => a + k.nominal, 0), n: ks.length });
      ks.forEach((k, i) => {
        // the first half of the bund's tanks reads along the upper rank (far above the rack, near below it)
        const upper = i < nUp, far = two && (ri === 0 ? upper : !upper), ci = upper ? i : i - nUp;
        const s0 = x + PAD + slot * ci, cx = s0 + slot / 2 - 4, base = far ? farBase : nearBase;
        const f = Math.sqrt(k.nominal / maxNom);
        const tw = Math.max(ranked ? 24 : 34, wMax * f), th = ranked ? TH0 + TH1 * f : 64 + 70 * f;
        // the near rank's line drops beside its own tank; the far rank's runs just outside it, past the near rank
        const gapX = two ? s0 + slot - (far ? 2 : 6.5) : s0 + slot - 2;
        const tagY = compact ? base + (ranked ? 22 : 24) : base + 22, cdy = ranked ? [0, 14, 27] : [0, 16, 31, 45];
        tanks[k.id] = { k, cx, tw, th, x0: cx - tw / 2, x1: cx + tw / 2, top: base - th, base, slot, s0, row: ri, rank: two ? (far ? 'far' : 'near') : null, gapX, nozX: cx + tw / 2, nozY: base - 9,
          tagY, tagW: slot - 14, labW: slot - 10, compact, ranked, idDy: ranked ? 16 : 22, wide, tagDy: compact ? cdy : tagDy, frameT: base - th - (ranked ? 30 : 40), frameB: compact ? base + (ranked ? TAG_H - 1 : 84) : tagY + tagDy[3] + 7 };
      });
      x += w + BG;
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
  if (outTop && outBot) Object.assign(outBot, { y: 604, h: 140 }); // below the gantry's truck queue and gate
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
  rowsB.forEach((row, ri) => { if (row.length) ar.push({ id: 'farm' + ri, label: L.real ? (ri === 0 ? 'Upper tank farm' : 'Lower tank farm') : `Bunds ${row[0].id}${row.length > 1 ? '–' + row[row.length - 1].id : ''}`, box: ri === 0 ? [TX0 - 20, 30, TX1 + 20, RY + 20] : [TX0 - 20, DY - 20, TX1 + 20, UY - 8] }); });
  if (pys.length) ar.push({ id: 'pumps', label: blend ? 'Pumps and blending' : 'Pump house', box: [M2X - 20, Math.min(...pys) - 60, 1296, L.blendBox ? L.blendBox.y + L.blendBox.h + 24 : Math.max(...pys) + 60] });
  if (top) ar.push({ id: top.kind, label: top.kind === 'gantry' ? 'Gantry' : top.kind === 'hydrant' ? 'Filtration and hydrant' : top.kind === 'pipeout' ? 'Pipeline out' : 'Ship loading', box: [OX - 20, top.y - 30, W - 4, top.kind === 'gantry' ? top.y + top.h + 92 : top.y + top.h + 24] });
  if (outBot) ar.push({ id: outBot.kind, label: outBot.kind === 'hydrant' ? 'Hydrant' : outBot.kind === 'pipeout' ? 'Pipeline out' : 'Ship loading', box: [OX - 28, outBot.y - 30, W - 4, outBot.y + outBot.h + 20] });
  ar.push({ id: 'util', label: 'Utilities', box: [0, UY - 30, W, H] });
  L.areas = ar;
  return opt.plan ? attachAtlas(t,L) : L;
}

// ── site plan geometry: tanks to their real diameter, in bund grids along the central road and its pipe rack ──
// Each bund holds a grid of cells sized for its largest tank with fire spacing (about half a diameter shell to shell);
// one scale (px per metre) fits the widest row, so tank sizes compare truthfully across the terminal.
function planGeometry(D, t, L, rowsB) {
  const F = siteFit(t); if (F) return planReal(D, t, L, F.rowsB || rowsB, F);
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

// ── true site layout: draw the fit from site-fit.js (tanks where the real tanks stand), with bunds, lanes and boundary ──
const hull = P => { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); };
// ── pipe routing for true layouts: a shortest path on a 4-unit grid, turns cost extra, ground already carrying a line is
// cheaper (so lines share a run), and ground hard against a shell is dearer (so runs keep to the middle of a gap).
// Each tank leaves from the point of its shell that gives the shortest run; the run ends on the rack edge.
const PIPES = new Map();
function pipeRoutes(id, tanks, extra) {
  const all = Object.values(tanks), key = id + '|' + all.map(a => `${a.k.id}:${a.cx.toFixed(0)},${a.cy.toFixed(0)},${a.r.toFixed(0)}`).join(';');
  let R = PIPES.get(key);
  if (!R) {
    R = {}; const obst = all.map(a => ({ cx: a.cx, cy: a.cy, r: a.r })).concat(extra.map(e => ({ cx: e.cx, cy: e.cy, r: e.r }))), G = 4, gx0 = M1X + 14, gx1 = M2X - 6;
    [0, 1].forEach(ri => {
      const row = all.filter(a => a.row === ri); if (!row.length) return;
      const ya = ri === 0 ? Math.max(8, Math.min(...row.map(a => a.top)) - 40) : RACK1, yb = ri === 0 ? RACK0 : Math.min(UY - 12, Math.max(...row.map(a => a.base)) + 40);
      const xa = Math.max(M1X + 2, Math.min(...row.map(a => a.x0)) - 48), xb = Math.min(M2X - 2, Math.max(...row.map(a => a.x1)) + 48);
      const nx = Math.ceil((xb - xa) / G) + 1, ny = Math.ceil((yb - ya) / G) + 1, N = nx * ny, cost = new Float32Array(N), used = new Uint8Array(N);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = xa + i * G, y = ya + j * G; let c = 1;
        for (const o of obst) { const d = Math.hypot(x - o.cx, y - o.cy) - o.r; if (d < 2.5) { c = Infinity; break; } if (d < 9) c += (9 - d) * 0.35; }
        cost[j * nx + i] = c; }
      const goal = j => ri === 0 ? j === ny - 1 : j === 0, toward = ri === 0 ? 1 : -1;
      const cell = (x, y) => [Math.max(0, Math.min(nx - 1, Math.round((x - xa) / G))), Math.max(0, Math.min(ny - 1, Math.round((y - ya) / G)))];
      // tanks nearest the rack first, so the farther lines can join theirs
      row.slice().sort((p, q) => Math.abs(p.cy - RY) - Math.abs(q.cy - RY)).forEach(a => {
        const S = N * 4, dist = new Float32Array(S).fill(Infinity), prev = new Int32Array(S).fill(-1), heap = [];
        const push = (s, d) => { heap.push([d, s]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
        const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
        const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        // four nozzles: the shell's rack-side point costs nothing extra, the sides a little, the back more
        const noz = [[0, toward, 0], [1, 0, 6], [-1, 0, 6], [0, -toward, 18]];
        const starts = {};
        noz.forEach(([ux, uy, pen]) => { const [i, j] = cell(a.cx + ux * (a.r + 4), a.cy + uy * (a.r + 4)), c = j * nx + i; if (cost[c] === Infinity) return; const d = DIRS.findIndex(q => q[0] === ux && q[1] === uy), s = c * 4 + d; if (pen < dist[s]) { dist[s] = pen; starts[s] = [a.cx + ux * a.r, a.cy + uy * a.r]; push(s, pen); } });
        let end = -1;
        while (heap.length) { const [d0, s] = pop(); if (d0 > dist[s]) continue; const c = s >> 2, dir = s & 3, i = c % nx, j = (c / nx) | 0;
          if (goal(j) && xa + i * G >= gx0 && xa + i * G <= gx1) { end = s; break; }
          DIRS.forEach(([di, dj], nd) => { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) return; const cc = jj * nx + ii; if (cost[cc] === Infinity) return;
            const w = (used[cc] ? 0.45 : cost[cc]) + (nd === dir ? 0 : 5), s2 = cc * 4 + nd; if (d0 + w < dist[s2]) { dist[s2] = d0 + w; prev[s2] = s; push(s2, d0 + w); } }); }
        if (end < 0) { a.path = [[a.cx, a.cy + toward * a.r], [a.cx, ri === 0 ? RACK0 : RACK1]]; R[a.k.id] = a.path; return; }
        const cells = []; let s = end, first = end; while (s >= 0) { cells.push(s >> 2); first = s; s = prev[s]; }
        cells.reverse(); cells.forEach(c => { used[c] = 1; });
        const pts = [starts[first], ...cells.map(c => [xa + (c % nx) * G, ya + ((c / nx) | 0) * G])];
        // keep only the corners
        const out = [pts[0]]; for (let k = 1; k < pts.length - 1; k++) { const [p0, p1, p2] = [out[out.length - 1], pts[k], pts[k + 1]]; if ((p1[0] - p0[0]) * (p2[1] - p1[1]) !== (p1[1] - p0[1]) * (p2[0] - p1[0])) out.push(p1); }
        out.push(pts[pts.length - 1]); out[out.length - 1] = [out[out.length - 1][0], ri === 0 ? RACK0 : RACK1];
        R[a.k.id] = out;
      });
    });
    if (PIPES.size > 30) PIPES.clear(); PIPES.set(key, R);
  }
  all.forEach(a => { const p = R[a.k.id]; if (!p) return; a.path = p; const [n0, n1] = p; const v = n0[0] === n1[0];
    Object.assign(a, { nozX: n0[0], nozY: n0[1], gapX: p[p.length - 1][0], far: !v, valve: [n0[0] + Math.sign(n1[0] - n0[0]) * Math.min(10, Math.abs(n1[0] - n0[0]) / 2), n0[1] + Math.sign(n1[1] - n0[1]) * Math.min(10, Math.abs(n1[1] - n0[1]) / 2), v] }); });
}

function planReal(D, t, L, rowsB, F) {
  const { S, O, sc, assign } = F;
  const X = (c, ri) => (TX0 + TX1) / 2 + (c.x - (O.xr[ri][0] + O.xr[ri][1]) / 2) * sc;
  const Y = (c, ri) => ri === 0 ? RACK0 - 18 + (c.y - O.yr[0][1]) * sc : RACK1 + 18 + (c.y - O.yr[1][0]) * sc;
  const tanks = {}, extra = F.extra.map(({ c, ri }) => ({ cx: X(c, ri), cy: Y(c, ri), r: c.d / 2 * sc, d: c.d, row: ri })), bunds = []; let enlarged = false;
  [0, 1].forEach(ri => {
    const ks = rowsB[ri].flatMap(b => b.tanks.map(id => t.tanks.find(z => z.id === id)));
    // an approximate (unmapped) position is drawn at the tank's own size; a mapped one at the real diameter
    ks.forEach(k => { const c = assign[k.id].c, d = c.est ? k.diam : c.d, r = d / 2 * sc, cx = X(c, ri), cy = Y(c, ri); tanks[k.id] = { k, cx, cy, r, row: ri, dm: d, est: c.est, x0: cx - r, x1: cx + r, top: cy - r, base: cy + r, tw: 2 * r, th: 2 * r, slot: 2 * r + 10, s0: cx - r - 5 }; });
    // legibility floor: a tank too small to read at this scale is drawn larger, and its neighbours are eased apart
    // just enough to keep the fire gap (positions stay true to within a few metres)
    const rowT = ks.map(k => tanks[k.id]), rowX = extra.filter(e => e.row === ri), items = rowT.concat(rowX), RMIN = S.exact ? 6 : 13;
    rowT.forEach(a => { if (a.r < RMIN) { a.r = RMIN; enlarged = true; } });
    for (let it = 0; it < (S.exact ? 0 : 40); it++) { let moved = false;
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
  // each tank's line runs on the ground between the tanks to the pipe rack: orthogonal runs that keep off every shell
  // and join a neighbour's line where they meet, as tank lines join a common run on site
  pipeRoutes(t.id, tanks, extra);
  Object.values(tanks).forEach(a => { const b = bunds.find(z => z.id === t.bunds.find(bb => bb.tanks.includes(a.k.id)).id); a.edge = a.row === 0 ? b.y + b.h : b.y; });
  // the site boundary, mapped with the same cut (drawn only when the cut is clean)
  let outline = null;
  const emptyRow = !O.fold && S.o.length > 2 ? (!O.rows[1].length ? 1 : !O.rows[0].length ? 0 : -1) : -1;
  if (emptyRow >= 0) { const ri = 1 - emptyRow; outline = S.o.map(([x, y]) => [X({ x }, ri), Y({ y }, ri)]); }
  else if (!O.fold && S.o.length > 2 && O.yr[0][1] < O.yr[1][0]) {
    const ya = O.yr[0][1], yb = O.yr[1][0];
    outline = S.o.map(([x, y]) => { const sx = (TX0 + TX1) / 2 + (x - (O.xr[0][0] + O.xr[0][1]) / 2) * sc; const sy = y <= ya ? RACK0 - 18 + (y - ya) * sc : y >= yb ? RACK1 + 18 + (y - yb) * sc : RACK0 - 18 + (y - ya) / (yb - ya) * (RACK1 - RACK0 + 36); return [sx, sy]; });
  }
  const nEst = Object.values(tanks).filter(a => a.est).length;
  if (S.g && S.g.length && L.top && L.top.kind === 'gantry' && !L.bot) L.top.h = 330; // room to draw the real sheds
  Object.assign(L, { tanks, planBunds: bunds, scale: sc, real: { extra, outline, sheds: S.g || [], north: S.n, fold: O.fold, nEst, mapped: S.t.length, note: S.src === 'photo' ? 'Tank layout traced from satellite imagery' : `Tank positions from OpenStreetMap${S.q ? ` (${S.q})` : ''}${nEst ? ` · ${nEst} placed approximately` : ''}${O.fold ? ' · farm folded in two' : ''}${enlarged ? ' · small tanks enlarged to read' : ''}` } });
}

export function route(L, tr) {
  const into = id => { const a = L.tanks[id]; if (a && a.path) return [[a.gapX, RY], ...a.path.slice().reverse()]; return a ? [[a.gapX, a.row === 0 ? RY : RY], [a.gapX, a.nozY], [a.nozX, a.nozY]] : []; };
  const outOf = id => { const a = L.tanks[id]; if (a && a.path) return [...a.path, [a.gapX, DY]]; return a ? [[a.nozX, a.nozY], [a.gapX, a.nozY], [a.gapX, DY]] : []; };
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
