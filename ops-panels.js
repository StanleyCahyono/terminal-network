// Live operations band for the terminal workspace: gantry bays, road-tanker unloading, berths and the inline blender,
// drawn as a monitoring board. Every tile opens the 3D bay view (bay3d.js) on the transfer it shows.
// Built as React elements from data.js so it updates with every tick.

const pct = v => Math.round(Math.max(0, Math.min(1, v || 0)) * 100);
const st = phase => !phase ? 'idle' : phase === 'Isolated' ? 'fault' : /Loading|Unloading/.test(phase) ? 'run' : /Stopped/.test(phase) ? 'warn' : 'busy';

// side view of a road tanker: cab on the right, compartments fill from the bottom in the product colour
const idleRanges = ns => { const out = []; for (let i = 0; i < ns.length; i++) { let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; out.push(j > i ? `${ns[i]}–${ns[j]}` : String(ns[i])); i = j; } return 'Bays ' + out.join(', '); };
function truckSvg(h, comps, color, active, flowing, key) {
  const n = comps.length, x0 = 4, x1 = 92, cw = (x1 - x0) / n;
  const kids = [
    h('rect', { key: 'tank', x: x0, y: 6, width: x1 - x0, height: 22, rx: 11, fill: 'var(--op-tank)', stroke: 'var(--op-line)', strokeWidth: 1 }),
    h('clipPath', { key: 'cp', id: 'tc' + key }, h('rect', { x: x0 + 1, y: 7, width: x1 - x0 - 2, height: 20, rx: 10 })),
  ];
  const fills = comps.map((c, i) => { const f = c.cap ? c.v / c.cap : 0, hh = 20 * f; return h('rect', { key: 'f' + i, x: x0 + i * cw, y: 27 - hh, width: cw, height: hh, fill: color, opacity: 0.92, style: { transition: 'height .8s cubic-bezier(.2,.7,.2,1), y .8s cubic-bezier(.2,.7,.2,1)' } }); });
  kids.push(h('g', { key: 'fills', clipPath: `url(#tc${key})` }, ...fills));
  for (let i = 1; i < n; i++) kids.push(h('line', { key: 'd' + i, x1: x0 + i * cw, x2: x0 + i * cw, y1: 7, y2: 27, stroke: 'var(--op-line)', strokeWidth: 1 }));
  if (active >= 0 && active < n) { const ax = x0 + (active + 0.5) * cw; kids.push(h('line', { key: 'arm', x1: ax, x2: ax, y1: -2, y2: flowing ? 14 : 5, stroke: 'var(--op-arm)', strokeWidth: 2, strokeLinecap: 'round' }));
    if (flowing) kids.push(h('line', { key: 'flow', className: 'op-flow', x1: ax, x2: ax, y1: 0, y2: 26, stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeDasharray: '2 4' })); }
  kids.push(h('path', { key: 'cab', d: 'M96 10h10a6 6 0 0 1 5 3l4 7v8H96z', fill: 'var(--op-cab)', stroke: 'var(--op-line)', strokeWidth: 1 }), h('path', { key: 'win', d: 'M101 13h5l3 6h-8z', fill: 'var(--op-win)' }),
    h('rect', { key: 'ch', x: 2, y: 28, width: 113, height: 3, rx: 1.5, fill: 'var(--op-line)' }));
  [[14], [24], [80], [90], [106]].forEach(([cx], i) => kids.push(h('circle', { key: 'w' + i, cx, cy: 33, r: 4.2, fill: 'var(--op-wheel)', stroke: 'var(--op-surf)', strokeWidth: 1.2 })));
  return h('svg', { viewBox: '0 -3 118 41', className: 'op-truck', 'aria-hidden': true }, ...kids);
}

function bayTile(h, D, b, onOpen, unload) {
  const s = st(b.idle ? null : b.phase), color = b.prod ? b.prod.color : 'var(--ink4)', k = b.truck;
  const label = unload ? `U${b.bay}` : `Bay ${b.bay}`;
  if (b.idle) return h('div', { key: b.bay, className: 'op-tile', 'data-st': 'idle' }, h('div', { className: 'op-th' }, h('b', null, label), h('i', { className: 'op-dot' })), h('div', { className: 'op-idle' }, 'Idle'));
  const loading = /Loading|Unloading/.test(b.phase) && !b.stopped, frac = b.frac || 0;
  const big = b.phase === 'Isolated' ? null : loading ? `${pct(frac)}%` : /Pulling/.test(b.phase) ? 'Arriving' : /Earth/.test(b.phase) ? 'Connecting' : /Arm up|Hose off/.test(b.phase) ? 'Finishing' : 'Stopped';
  return h('button', { key: b.bay, type: 'button', className: 'op-tile', 'data-st': s, onClick: () => onOpen(b.tr, b.bay), title: `${label} · ${b.phase}${k ? ' · ' + k.plate : ''} · open 3D view`, 'aria-label': `${label}, ${b.phase}${k ? ', truck ' + k.plate : ''}. Open the 3D view.` },
    h('div', { className: 'op-th' }, h('b', null, label), h('span', { className: 'op-prod' }, h('i', { style: { background: color } }), b.code || ''), h('i', { className: 'op-dot' })),
    b.phase === 'Isolated' ? h('div', { className: 'op-fault' }, b.fault || 'Bay isolated') : k ? truckSvg(h, k.comps, color, loading || /Earth/.test(b.phase) ? k.active : -1, loading, (unload ? 'u' : 'g') + b.bay) : null,
    big ? h('div', { className: 'op-big', 'data-word': loading ? 'false' : 'true' }, h('span', null, big), loading && b.minsLeft != null ? h('small', null, `${b.minsLeft} min`) : null) : null,
    k && b.phase !== 'Isolated' ? h('div', { className: 'op-sub' }, `${k.plate} · ${k.size} kL`) : null);
}

function gantryPanel(h, D, t, onOpen) {
  const g = D.gantryBoard && D.gantryBoard(t); if (!g) return null;
  return h('section', { key: 'gantry', className: 'op-panel op-wide', 'aria-label': 'Truck loading gantry' },
    h('header', { className: 'op-ph' }, h('h3', null, 'Truck gantry'), h('div', { className: 'op-stats' },
      h('span', null, h('b', null, g.loading), ` of ${t.truck} loading`), h('span', null, h('b', null, D.fmt(g.trucksH, 1)), ' trucks/h'), h('span', null, h('b', null, D.fmt(g.kLh)), ' kL/h'), h('span', null, h('b', null, D.fmt(g.today)), ' today'), h('span', { 'data-warn': g.queue > t.truck * 4 ? 'true' : 'false' }, h('b', null, g.queue), ' waiting at the gantry'))),
    // a long shed lists the bays in use, then the idle ones on one line
    t.truck > 12 ? h('div', { className: 'op-bays', style: { '--n': t.truck } }, ...g.bays.filter(b => !b.idle).map(b => bayTile(h, D, b, onOpen, false)), h('div', { key: 'idle', className: 'op-tile', style: { opacity: 1, cursor: 'default', justifyContent: 'center', color: 'var(--ink3)', fontSize: '12.5px' } }, `${g.bays.filter(b => b.idle).length} bays idle`, h('span', { style: { color: 'var(--ink4)', fontSize: '11.5px' } }, idleRanges(g.bays.filter(b => b.idle).map(b => b.bay)))))
      : h('div', { className: 'op-bays', style: { '--n': t.truck } }, ...g.bays.map(b => bayTile(h, D, b, onOpen, false))));
}
function unloadPanel(h, D, t, onOpen) {
  const u = D.unloadBoard && D.unloadBoard(t); if (!u) return null;
  const dsts = [...new Set(u.bays.map(b => b.dst))].map(id => t.tanks.find(k => k.id === id)).filter(Boolean);
  return h('section', { key: 'unload', className: 'op-panel', 'aria-label': 'Road tanker unloading' },
    h('header', { className: 'op-ph' }, h('h3', null, 'Road receipts'), h('div', { className: 'op-stats' }, h('span', null, h('b', null, D.fmt(u.kLh)), ' kL/h'), h('span', null, h('b', null, u.queue), ' waiting to unload'))),
    h('div', { className: 'op-bays op-bays-s' }, ...u.bays.map(b => bayTile(h, D, b, onOpen, true))),
    h('div', { className: 'op-tanks' }, ...dsts.map(k => { const f = k.nominal ? k.vol / k.nominal : 0, p = D.prod(k.code);
      return h('div', { key: k.id, className: 'op-tankrow' }, h('span', null, `Into ${k.id}`), h('span', { className: 'op-bar' }, h('i', { style: { width: pct(f) + '%', background: p.color } })), h('b', null, `${pct(f)}%`), h('span', { className: 'op-mute' }, `${D.fmt(k.vol)} kL ${p.short}`)); })));
}
function marinePanel(h, D, t, onOpen) {
  if (!t.marine || !t.marine.length) return null;
  const live = D.TRANSFERS.filter(x => x.term === t.id && x.marine && (x.active || x.state === 'Delayed'));
  return h('section', { key: 'marine', className: 'op-panel', 'aria-label': 'Berths' },
    h('header', { className: 'op-ph' }, h('h3', null, 'Berths'), h('div', { className: 'op-stats' }, h('span', null, h('b', null, live.filter(x => x.state === 'In progress').length), ` of ${t.marine.length} discharging`))),
    h('div', { className: 'op-berths' }, ...t.marine.map(bn => { const tr = live.find(x => x.berth === bn); if (!tr) return h('div', { key: bn, className: 'op-berth', 'data-st': 'idle' }, h('b', null, bn), h('span', { className: 'op-mute' }, 'Vacant'));
      const d = D.berthDetail(tr), p = d.prod, s = tr.state === 'In progress' ? 'run' : tr.state === 'Paused' ? 'warn' : 'busy';
      return h('button', { key: bn, type: 'button', className: 'op-berth', 'data-st': s, onClick: () => onOpen(tr.id), 'aria-label': `${bn}, ${d.vessel}, ${tr.state}. Open the 3D view.` },
        h('div', { className: 'op-th' }, h('b', null, bn), h('span', { className: 'op-prod' }, h('i', { style: { background: p.color } }), tr.code), h('i', { className: 'op-dot' })),
        h('div', { className: 'op-vessel' }, d.vessel), h('span', { className: 'op-bar' }, h('i', { style: { width: pct(d.pct) + '%', background: p.color } })),
        h('div', { className: 'op-big' }, h('span', null, `${D.fmt(d.flow)}`), h('small', null, 'kL/h')),
        h('div', { className: 'op-sub op-wrap' }, `${D.fmt(d.done)} of ${D.fmt(d.planned)} kL`), h('div', { className: 'op-sub op-wrap' }, tr.state === 'In progress' && d.eta ? `Completes ${D.tm(d.eta, t.tz)}` : tr.state)); })));
}
function blendPanel(h, D, t) {
  const b = D.BLENDS.find(x => x.term === t.id && x.state === 'In progress'); if (!b) return null;
  const rec = D.recipeFor(t, b.code); if (!rec) return null;
  const bioC = b.comps.find(c => D.bioShare(c.c) >= 99 || /FAME|HEFA/.test(c.c)) || b.comps[b.comps.length - 1], tgtRow = rec.comps.find(([c]) => c === bioC.c), tgt = tgtRow ? tgtRow[1] : 0, tol = rec.tol || 0.5;
  const fs = b.comps.reduce((a, c) => a + (c.flow || 0), 0) || 1, ratio0 = (bioC.flow || 0) / fs * 100;
  // the blend controller trims around its setpoint; a small deterministic wander keeps the readout honest about that
  const seed = b.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0), now = D.NOW;
  const ratio = tgt + (ratio0 - tgt) * 0.3 + 0.16 * Math.sin(now * 0.9 + seed) + 0.07 * Math.sin(now * 2.7 + seed * 0.3);
  const lo = tgt - tol * 2, hi = tgt + tol * 2, X = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)), inTol = Math.abs(ratio - tgt) <= tol;
  const done = b.comps.reduce((a, c) => a + (c.done || 0), 0);
  return h('section', { key: 'blend', className: 'op-panel', 'aria-label': 'Inline blender' },
    h('header', { className: 'op-ph' }, h('h3', null, `${b.mode} blender · ${D.prod(b.code).short}`), h('div', { className: 'op-stats' }, h('span', null, h('b', null, D.fmt(fs)), ' kL/h'), h('span', null, `into ${b.dst}`))),
    h('div', { className: 'op-blend' },
      h('div', { className: 'op-ratio', 'data-ok': inTol ? 'true' : 'false' }, h('span', { className: 'op-mute' }, `${D.prod(bioC.c).short} content`), h('b', null, ratio.toFixed(2), h('small', null, '% v/v')), h('span', { className: 'op-mute' }, `Recipe ${tgt.toFixed(1)} ± ${tol}`)),
      h('div', { className: 'op-gauge', role: 'img', 'aria-label': `${D.prod(bioC.c).short} ${ratio.toFixed(2)} percent, recipe ${tgt} plus or minus ${tol}` },
        h('span', { className: 'op-tol', style: { left: X(tgt - tol) + '%', width: (X(tgt + tol) - X(tgt - tol)) + '%' } }), h('span', { className: 'op-set', style: { left: X(tgt) + '%' } }), h('span', { className: 'op-needle', style: { left: X(ratio) + '%' } }),
        h('span', { className: 'op-tick', style: { left: '0%' } }, lo.toFixed(1)), h('span', { className: 'op-tick', style: { left: '100%' } }, hi.toFixed(1))),
      h('div', { className: 'op-comps' }, ...b.comps.map(c => { const p = D.prod(c.c); return h('div', { key: c.c, className: 'op-comp' }, h('i', { style: { background: p.color } }), h('span', null, `${p.short} · ${c.tank}`), h('b', null, `${D.fmt(c.flow)} kL/h`), h('span', { className: 'op-mute' }, `${D.fmt(c.done)} / ${D.fmt(c.qty)} kL`)); })),
      h('div', { className: 'op-tankrow' }, h('span', null, 'Batch'), h('span', { className: 'op-bar' }, h('i', { style: { width: pct(done / b.target) + '%', background: D.prod(b.code).color } })), h('b', null, `${pct(done / b.target)}%`), h('span', { className: 'op-mute' }, `${D.fmt(done)} / ${D.fmt(b.target)} kL`))));
}

// one transfer's bays as lanes, for an inline row on All ongoing transfers
export function bayStrip(h, D, tr, onOpen) {
  const d = D.bayDetail && D.bayDetail(tr); if (!d) return null;
  const unload = d.kind === 'unload', p = D.prod(tr.code), bays = d.slots.map(s0 => ({ ...s0, idle: false, tr: tr.id, code: tr.code, prod: p }));
  const lead = d.slots.find(s0 => s0.truck && s0.phase !== 'Isolated'), k = lead && lead.truck;
  const facts = unload && k ? [`${k.haulier} · from ${k.origin}`, `${k.coa} · seals checked`, `Receipt sample ${D.fmt(k.sample.dens, 1)} kg/m³ · ${k.sample.visual.toLowerCase()}`] : k ? [`${k.haulier}`, `${k.order} → ${k.dest}`] : [];
  return h('div', { className: 'op-band op-strip', role: 'group', 'aria-label': `${unload ? 'Unloading' : 'Loading'} bays for ${tr.id}` }, h('style', null, OPS_CSS),
    h('div', { className: 'op-bays op-bays-s' }, ...bays.map(b => bayTile(h, D, b, () => onOpen(tr.id, b.bay), unload))),
    h('div', { className: 'op-sfacts' },
      h('div', null, h('b', null, d.queue.length), d.queue.length === 1 ? ' truck waiting' : ' trucks waiting', d.queue.length ? h('span', { className: 'op-mute' }, ` · next ${d.queue[0].plate} in ${d.queue[0].wait} min`) : null),
      h('div', null, h('b', null, `${D.fmt(d.trucksDone)} / ${D.fmt(d.trucksTotal)}`), ' trucks this run', h('span', { className: 'op-mute' }, ` · ${d.size} kL each`)),
      ...facts.map((f, i) => h('div', { key: i, className: 'op-mute' }, f))));
}

export function opsBand(h, D, t, o = {}) {
  const onOpen = o.onOpen || (() => {});
  const gantry = gantryPanel(h, D, t, onOpen), rest = [unloadPanel(h, D, t, onOpen), marinePanel(h, D, t, onOpen), blendPanel(h, D, t)].filter(Boolean);
  if (!gantry && !rest.length) return null;
  return h('div', { className: 'op-band', role: 'region', 'aria-label': 'Live operations' }, h('style', null, OPS_CSS), gantry, rest.length ? h('div', { className: 'op-grid' }, ...rest) : null);
}

export const OPS_CSS = `
.op-band{--op-tank:color-mix(in srgb,var(--ink) 6%,transparent);--op-line:color-mix(in srgb,var(--ink) 22%,transparent);--op-cab:var(--surf3);--op-win:color-mix(in srgb,var(--ink) 55%,transparent);--op-wheel:var(--ink2);--op-arm:var(--ink2);--op-surf:var(--surf);
  display:flex;flex-direction:column;gap:14px;min-width:0}
.op-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:14px;min-width:0}
.op-panel{background:var(--surf);border:1px solid var(--pBd);border-radius:var(--r-p);padding:16px 16px 14px;display:flex;flex-direction:column;gap:12px;min-width:0}
.op-ph{display:flex;align-items:baseline;justify-content:space-between;gap:6px 16px;flex-wrap:wrap;min-width:0}
.op-ph h3{margin:0;font-size:16px;font-weight:500;letter-spacing:-.015em}
.op-stats{display:flex;gap:4px 16px;flex-wrap:wrap;font-size:12.5px;color:var(--ink3)}
.op-stats b{font-weight:500;color:var(--ink);font-size:14px;margin-right:2px}.op-stats [data-warn="true"] b{color:var(--warnInk)}
.op-bays{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:0;border-top:3px solid var(--op-line);border-radius:2px;padding-top:6px}
.op-bays-s{grid-template-columns:repeat(auto-fill,minmax(150px,200px))}
.op-tile,.op-berth{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:6px;padding:10px 12px 11px;border-radius:12px;background:transparent;box-shadow:inset 0 0 0 1px transparent;min-width:0;position:relative;transition:box-shadow var(--t-med) var(--ease-out),background-color var(--t-med) var(--ease-out),transform var(--t-fast) var(--ease-out)}
.op-tile+.op-tile::before,.op-berth+.op-berth::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:1px;background:var(--line2)}
.op-tile:hover,.op-berth:hover{background:var(--surf2)}
.op-tile:active,.op-berth:active{transform:scale(.98)}
.op-tile:focus-visible,.op-berth:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
div.op-tile,div.op-berth{cursor:default;opacity:.55}div.op-tile:hover,div.op-berth:hover{background:transparent}

.op-th{display:flex;align-items:center;gap:6px;min-width:0;font-size:12.5px}.op-th b{font-weight:500}
.op-prod{display:inline-flex;align-items:center;gap:4px;color:var(--ink3);font-size:11.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.op-prod i{width:7px;height:7px;border-radius:50%;flex:none}
.op-dot{margin-left:auto;width:7px;height:7px;border-radius:50%;background:var(--ink4);flex:none}
[data-st="run"] .op-dot{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 22%,transparent)}[data-st="warn"] .op-dot{background:var(--warn)}[data-st="fault"] .op-dot{background:var(--crit)}[data-st="busy"] .op-dot{background:var(--acc)}
.op-truck{display:block;width:100%;height:auto;overflow:visible}
.op-flow{animation:opflow .9s linear infinite}@keyframes opflow{to{stroke-dashoffset:-12}}
.op-big{display:flex;align-items:baseline;gap:6px;min-width:0;min-height:24px}.op-big span{font-size:22px;font-weight:300;letter-spacing:-.03em;line-height:1.05;white-space:nowrap}.op-big[data-word="true"] span{font-size:14px;font-weight:400;letter-spacing:0;color:var(--ink2)}.op-big small{font-size:12px;color:var(--ink3)}
.op-sub{font-size:11.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.op-idle{font-size:13px;color:var(--ink3);padding:20px 0 10px}
.op-fault{font-size:12.5px;color:var(--critInk);padding:12px 0 6px;line-height:1.3}
.op-mute{color:var(--ink3)}
.op-strip{flex-direction:row;flex-wrap:wrap;align-items:flex-start;gap:12px 28px}.op-strip .op-bays{flex:0 1 auto;min-width:min(100%,320px)}.op-sfacts{display:flex;flex-direction:column;gap:5px;font-size:12.5px;padding-top:12px;min-width:220px;flex:1 1 260px}.op-sfacts b{font-weight:500}
.op-tanks{display:flex;flex-direction:column;gap:6px}
.op-tankrow{display:grid;grid-template-columns:auto minmax(60px,1fr) auto auto;align-items:center;gap:10px;font-size:12.5px}.op-tankrow b{font-weight:500}
.op-bar{display:block;height:6px;border-radius:6px;background:var(--surf3);overflow:hidden;min-width:0}.op-bar i{display:block;height:100%;border-radius:6px;transition:width .8s var(--ease-out)}
.op-berths{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,240px));gap:0}.op-wrap{white-space:normal}
.op-vessel{font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.op-blend{display:flex;flex-direction:column;gap:12px}
.op-ratio{display:flex;flex-direction:column;gap:2px}.op-ratio b{font-size:38px;font-weight:300;letter-spacing:-.035em;line-height:1}.op-ratio b small{font-size:14px;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:6px}
.op-ratio[data-ok="false"] b{color:var(--warnInk)}
.op-gauge{position:relative;height:30px;margin:0 10px 6px}
.op-gauge::before{content:'';position:absolute;left:0;right:0;top:9px;height:6px;border-radius:6px;background:var(--surf3)}
.op-gauge .op-tol{position:absolute;top:9px;height:6px;border-radius:6px;background:color-mix(in srgb,var(--ok) 55%,transparent)}
.op-set{position:absolute;top:4px;width:2px;height:16px;margin-left:-1px;background:var(--ink3);border-radius:2px}
.op-needle{position:absolute;top:1px;width:4px;height:22px;margin-left:-2px;background:var(--ink);border-radius:3px;box-shadow:0 0 0 3px var(--surf);transition:left .8s var(--ease-out)}
.op-tick{position:absolute;top:22px;transform:translateX(-50%);font-size:11px;color:var(--ink3)}
.op-comps{display:flex;flex-direction:column;gap:6px}
.op-comp{display:grid;grid-template-columns:8px minmax(0,1fr) auto auto;gap:10px;align-items:center;font-size:12.5px}.op-comp i{width:8px;height:8px;border-radius:50%}.op-comp b{font-weight:500}
@media (prefers-reduced-motion:reduce){.op-flow{animation:none}}
[data-motion="off"] .op-flow{animation:none}
`;
