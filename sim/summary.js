// Terminal summaries, search index and operator actions.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { LATE, NOW, at } from './clock.js?v=2';
import { TERMINALS, prod, term } from './catalog.js?v=2';
import { TRANSFERS, stock, volAt } from './state.js?v=2';
import { BLENDS, EXCEPTIONS, MAINT, SAMPLES, SCHEDULE, SEV, scheduleFor } from './records.js?v=2';
// ── Summaries ──────────────────────────────────────────────────────────
export function tsum(t, prods) {
  const has = c => !prods || !prods.length || prods.includes(c);
  let inv = 0, cap = 0, held = 0, rx = 0, rsv = 0, avail = 0, holds = 0, comp = 0; const byProd = {};
  t.tanks.forEach(k => {
    const s = stock(k);
    if (k.kind === 'component') { comp += s.total; return; }
    if (!has(k.code)) return;
    inv += s.total; cap += k.moc; held += s.held; rx += s.rx; rsv += s.reserved; avail += s.avail;
    if (k.q !== 'Released') holds++;
    byProd[k.code] = (byProd[k.code] || 0) + s.total;
  });
  const trs = TRANSFERS.filter(tr => tr.term === t.id && tr.active && has(tr.code));
  const sch = scheduleFor(t.id).items.filter(i => i.a > NOW && i.a < NOW + 2880);
  const rxN = sch.filter(i => i.type === 'Receipt' && !i.lane.startsWith('T-') && !i.lane.includes('line')).length + (SCHEDULE[t.id] ? 0 : 0);
  const dxN = sch.filter(i => i.type === 'Dispatch').length;
  const ex = EXCEPTIONS.filter(e => e.term === t.id && e.status !== 'Resolved').sort((a, b) => SEV[a.sev].rank - SEV[b.sev].rank || a.since - b.since);
  const products = [...new Set(t.tanks.filter(k => k.kind === 'product').map(k => k.code))];
  // the product shows no alarms: exceptions still drive the simulation (closures, delays, waiting reasons) but are not surfaced
  const live = trs.filter(x => x.state === 'In progress'), ship = live.find(x => x.marine), now = ship ? `${ship.vessel} discharging at ${ship.berth}` : live.length ? `${live.length} movement${live.length > 1 ? 's' : ''} running` : 'Quiet';
  return { inv, cap, held, rx, rsv, avail, holds, comp, byProd, trs, active: trs.length, rxN, dxN, ex: [], top: null, now, products, tankN: t.tanks.length };
}
export function invTrend(t, prods, hours = 24, step = 60) {
  const has = c => !prods || !prods.length || prods.includes(c);
  const out = [];
  for (let x = NOW - hours * 60; x <= NOW + 0.1; x += step) { let v = 0; t.tanks.forEach(k => { if (k.kind === 'product' && has(k.code)) v += volAt(k, x); }); out.push({ t: x, v }); }
  return out;
}
export function caps(t) {
  const c = [];
  if (t.marine) c.push('Marine'); if (t.blend) c.push('Blending'); if (t.truck) c.push('Truck loading'); if (t.hydrant) c.push('Hydrant'); if (t.pipeIn || t.pipeOut) c.push('Pipeline');
  if (t.superhub) c.push('Filling & packaging', 'Grease plant', 'ISO tanks', 'Rail');
  return c;
}

// ── Search index ───────────────────────────────────────────────────────
export function searchIndex() {
  const out = [];
  TERMINALS.forEach(t => { out.push({ type: 'Terminal', label: t.name, sub: `${t.area} · ${t.tz}`, go: ['terminal', { terminalId: t.id }] }); t.tanks.forEach(k => out.push({ type: 'Tank', label: `${k.id} · ${prod(k.code).label}`, sub: t.name, go: ['terminal', { terminalId: t.id, focus: { type: 'tank', id: k.id } }] })); });
  TRANSFERS.forEach(tr => { out.push({ type: tr.type.includes('blend') ? 'Batch' : 'Transfer', label: tr.id, sub: `${tr.type} · ${prod(tr.code).label} · ${term(tr.term).name}`, go: tr.type.includes('blend') ? ['blending', { terminalId: tr.term, focus: { type: 'blend', id: tr.id } }] : ['transfers', { terminalId: tr.term, focus: { type: 'transfer', id: tr.id } }] }); if (tr.vessel) out.push({ type: 'Vessel', label: tr.vessel, sub: `${tr.voyage} · ${tr.berth} · ${term(tr.term).name}`, go: ['transfers', { terminalId: tr.term, focus: { type: 'transfer', id: tr.id } }] }); });
  BLENDS.forEach(b => { if (!out.find(o => o.label === b.id)) out.push({ type: 'Batch', label: b.id, sub: `${b.state} · ${prod(b.code).label} · ${term(b.term).name}`, go: ['blending', { terminalId: b.term, focus: { type: 'blend', id: b.id } }] }); });
  // maintenance work orders open the asset in the terminal workspace
  MAINT.forEach(w => out.push({ type: 'Work order', label: w.id, sub: `${w.asset} · ${w.scope} · ${w.state} · ${term(w.term).name}`, go: ['terminal', { terminalId: w.term, focus: w.kind === 'tank' ? { type: 'tank', id: w.asset } : null }] }));
  SAMPLES.forEach(s => out.push({ type: 'Sample', label: s.id, sub: `${s.batch} · ${s.status}`, go: ['quality', { terminalId: s.term, focus: { type: 'sample', id: s.id } }] }));
  if (LATE.HUB.id && LATE.HUB.state.ready) { // superhub equipment and products open their detail panel in the superhub workspace
    const t = term(LATE.HUB.id), S = LATE.HUB.state, add = (type, id, label) => out.push({ type, label, sub: t.name, go: ['terminal', { terminalId: t.id, focus: { type: 'asset', id } }] });
    S.blenders.forEach(b => add('Blender', b.id, `${b.id} · ${b.type === 'ILB' ? 'In-line' : b.type === 'ABB' ? 'Automated batch' : 'Simple batch'} blender, ${b.hall.toLowerCase()}`));
    S.lines.forEach(l => add('Line', l.id, `${l.id} · Filling line, ${LATE.HUB.info.HALLS[l.hall]}`));
    S.isoCranes.forEach(c => add('Crane', c.id, `${c.id} · ISO crane position, bay ${c.bay}`));
    LATE.HUB.info.GRADES.forEach(G => add('Product', G.code, G.label));
  }
  return out;
}

// ── Mutable store actions (simulation only; no equipment is controlled) ─
export const LOG = [];
export function ackEx(id, who, at) { const e = EXCEPTIONS.find(x => x.id === id); if (e && !e.ack) { e.ack = { by: who, at }; if (e.status === 'Open') e.status = 'Acknowledged'; } }
export function resolveEx(id, who, at, note) { const e = EXCEPTIONS.find(x => x.id === id); if (e) { e.res = { by: who, at, note: note || 'Resolved by operator.' }; e.status = 'Resolved'; } }
