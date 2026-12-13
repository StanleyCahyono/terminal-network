// Bay detail: trucks at the gantry and unloading bays, ships at the berths.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { NOW, hashStr, pad, seeded } from './clock.js?v=42';
import { prod, term } from './catalog.js?v=42';
import { TRANSFERS, vcf } from './state.js?v=42';
import { EXCEPTIONS } from './records.js?v=42';
import { vehicleStyle, SJIP, dispatchOrders, hourlyLoads, metered, capacity, orderStage, gantryBays, plate, compSizes } from './dispatch.js?v=42';
export { PLATE, HAULIERS, LETTERS, plate } from './dispatch.js?v=42';
// ── Bay detail: the trucks at each gantry or unloading bay, and the ships at the berths ─────────────────
// Derived from the live transfer and seeded by its id, so every device shows the same truck at the same bay
// at the same moment. Plates, transporters, suppliers and destinations are made up for the simulation.
export const SPBU = { PLM: '31', CGK: '36', VPK: '31', SBY: '54', JUA: '54', UPG: '74', BIK: '82', BOY: '44', SMB: '14', PLJ: '24', PNJ: '25', DPS: '54', KNO: '14', BLG: '34', MLB: '44' };
export const BIO_SUPPLIERS = [['PT Sawit Energi Lestari', 'Dumai'], ['PT Bio Nusantara Hijau', 'Kuala Tanjung'], ['PT Andalas Biodiesel', 'Padang'], ['PT Borneo Green Fuel', 'Balikpapan'], ['PT Jawa Nabati Energi', 'Gresik'], ['PT Selat Sunda Bioenergi', 'Cilegon']];
export const compsFor = compSizes;
export function baysOf(tr) {
  if (tr.node === 'gantry') return gantryBays(tr);
  if (tr.type === 'Road receipt') { const n = (tr.flow0 || tr.flow || 0) > 220 ? 3 : 2, base = /FAME|HEFA/.test(tr.code) ? 1 : 3; return Array.from({ length: n }, (_, i) => base + i); }
  return [];
}
// Receipts keep a separate supplier cycle. Outbound slots share the order used by the road trip.
export function baySlot(tr, t, bay, idx, nb) {
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24);
  const fault = !unload && EXCEPTIONS.find(e => e.term === t.id && e.status !== 'Resolved' && e.asset === 'Gantry bay ' + bay);
  const orders = unload ? [] : dispatchOrders(t).filter(o => o.transfer === tr.id && o.bay === bay);
  // The 3D detail card can preview the next booked truck, while the board keeps an empty lane idle.
  const order = orders.find(o => NOW < o.bayOut) || orders.at(-1);
  const idle = !unload && (!order || orderStage(order) === 'departed' || NOW < order.bayAt || NOW >= order.bayOut);
  const rate = order?.rate || Math.max(20, (tr.flow0 || tr.flow || 100) / nb);
  const fill = size / rate * 60, cycle = order?.cycle || 9 + fill + 7;
  const pm = Math.max(0, tr.pumpMin || 0);
  const elapsed = pm + seeded(tr.id + ':off:' + bay)() * cycle * Math.min(1, pm / (cycle * 1.5));
  const seq = order?.seq ?? Math.floor(elapsed / cycle), ph = order ? NOW - order.bayAt : elapsed % cycle;
  const r = seeded(order?.order || tr.id + ':truck:' + bay + ':' + seq);
  const stopped = tr.state !== 'In progress' || !!fault;
  let phase, frac = 0;
  if (unload) {
    if (ph < 2) phase = 'Pulling in';
    else if (ph < 9) phase = 'Earthing · seal check · sampling';
    else if (ph < 9 + fill) { phase = 'Unloading'; frac = (ph - 9) / fill; }
    else { phase = 'Hose off · paperwork'; frac = 1; }
  } else if (order) {
    frac = metered(order, NOW) / order.kl;
    phase = idle ? NOW < order.bayAt ? 'Booked' : 'Departed' : ph < 2 ? 'Pulling in' :
      NOW < order.loadAt ? 'Earthing · overfill probe · arm down' : NOW < order.loadedAt ? 'Loading' : 'Arm up · sealing';
  } else phase = 'Idle';
  if (fault) phase = 'Isolated';
  else if (stopped) phase = 'Stopped · ' + (tr.pauses?.at(-1)?.[2] || tr.state);
  const g = unload ? 1 - frac : frac, kl = order?.kl ?? size;
  let left = g * kl;
  const comps = compsFor(kl).map((cap, i) => { const v = Math.max(0, Math.min(cap, left)); left -= v; return { cap, v, seal: order?.seals[i], code: tr.code }; });
  const active = comps.findIndex(c => unload ? c.v > 0.001 : c.v < c.cap - 0.001);
  const k = t.tanks.find(x => x.id === (unload ? tr.dst : tr.src)) || {};
  const temp = +((k.temp || 30.5) + (r() - 0.5) * 0.6).toFixed(1), dens = +((prod(tr.code).dens || 800) + (r() - 0.5) * 2.4).toFixed(1);
  const gov = +(g * kl).toFixed(2), vcfv = vcf(tr.code, temp), gsv = +(gov * vcfv).toFixed(2);
  const sup = unload ? BIO_SUPPLIERS[Math.floor(r() * BIO_SUPPLIERS.length)] : null;
  const truck = { size: kl, comps, active, plate: order?.plate || (unload ? plate(t, r) : '—'),
    haulier: unload ? sup[0] : order?.haulier, origin: unload ? sup[1] : null,
    order: unload ? 'PO ' + (2600 + Math.floor(r() * 99)) + '-' + (10000 + Math.floor(r() * 89999)) : order?.order,
    dest: unload ? 'Tank ' + tr.dst : order?.dest, ticket: order?.ticket, batch: order?.batch, code: tr.code, slot: order?.slot,
    seals: order?.seals || (unload ? comps.map(() => 'S' + (4000000 + Math.floor(r() * 999999))) : []),
    coa: unload ? 'CoA ' + sup[1].slice(0, 3).toUpperCase() + '-' + (2611 + Math.floor(r() * 2)) + '-' + (100 + Math.floor(r() * 899)) : null,
    sample: unload ? { dens, visual: 'Clear and bright', ok: true } : null };
  truck.livery=vehicleStyle(t.id,truck.plate);
  if(truck.livery==='sjip')truck.haulier=SJIP;
  return { bay, label: unload ? 'U' + bay : 'Bay ' + bay, arm: (unload ? 'UH-' : 'LA-') + pad(bay), meter: unload ? 'FM-U' + bay : 'FM-G' + pad(bay),
    bcu: unload ? null : 'BCU-' + pad(bay), phase, idle: idle && !fault, frac, fault: fault ? fault.what : null,
    stopped, seq: seq + 1, inBay: idle ? 0 : Math.max(0, Math.round(ph)), cycle, truck,
    preset: kl, gov, gsv, temp, dens, vcf: +vcfv.toFixed(4), rateLmin: Math.round(rate * 1000 / 60),
    minsLeft: unload ? Math.ceil(cycle - ph) : Number.isFinite(order?.bayOut) ? Math.max(0, Math.ceil(order.bayOut - NOW)) : null };
}
export function bayDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr) return null;
  const t = term(tr.term), bays = baysOf(tr);
  if (!bays.length) return null;
  const slots = bays.map((b, i) => baySlot(tr, t, b, i, bays.length));
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24), nb = bays.length;
  if (!unload) {
    const orders = dispatchOrders(t).filter(o => o.transfer === tr.id);
    const queue = orders.filter(o => orderStage(o) === 'queue').sort((a, b) => a.bayAt - b.bayAt).map(o => ({
      plate: o.plate, livery:o.livery, size: o.kl, order: o.order, bay: o.bay, wait: Number.isFinite(o.bayAt) ? Math.ceil(o.bayAt - NOW) : null
    }));
    return { id: tr.id, kind: 'gantry', term: t.id, tName: t.name, tz: t.tz, code: tr.code, prod: prod(tr.code), state: tr.state, src: tr.src, dst: tr.dst, pump: tr.pump,
      flow: tr.state === 'In progress' ? tr.flow || 0 : 0, planned: tr.planned, done: tr.qty ?? tr.recv, size,
      trucksTotal: orders.length, trucksDone: orders.filter(o => o.loadedAt <= NOW).length, trucksH: capacity(orders, NOW), eta: tr.etaMin, slots, queue,
      avgWait: queue.length ? Math.round(queue.reduce((a, q) => a + (q.wait ?? 0), 0) / queue.length) : 0 };
  }
  // Receipt queue: drifts smoothly with time (no re-rolls) and advances one truck each time a bay frees, so plates move up the line
  const sn = hashStr(tr.id) % 997, per = (size / Math.max(20, (tr.flow0 || tr.flow || 100) / nb) * 60 + (unload ? 16 : 11)) / nb;
  const left = Math.max(0, Math.ceil(tr.planned / size) - Math.floor((tr.qty != null ? tr.qty : tr.recv) / size) - nb);
  const drift = (unload ? 1.2 : 1.8) + (unload ? 1.1 : 1.6) * (Math.sin(NOW / 47 + sn) + 0.6 * Math.sin(NOW / 113 + sn * 1.7));
  const queue = Math.min(left, Math.max(0, Math.round(drift)));
  const pm = Math.max(0, tr.pumpMin || 0), ord = Math.floor(pm / per), into = pm - ord * per;
  const qTrucks = Array.from({ length: queue }, (_, i) => { const rq = seeded(`${tr.id}:q:${ord + i}`); const reg=plate(t,rq);return { plate: reg, livery:vehicleStyle(t.id,reg), size, wait: Math.max(1, Math.round((i + 1) * per - into)) }; });
  return { id: tr.id, kind: unload ? 'unload' : 'gantry', term: t.id, tName: t.name, tz: t.tz, code: tr.code, prod: prod(tr.code), state: tr.state, src: tr.src, dst: tr.dst, pump: tr.pump,
    flow: tr.state === 'In progress' ? (tr.flow || 0) : 0, planned: tr.planned, done: tr.qty != null ? tr.qty : tr.recv, size, trucksTotal: Math.ceil(tr.planned / size), trucksDone: Math.floor((tr.qty != null ? tr.qty : tr.recv) / size),
    trucksH: (tr.flow || 0) / size, eta: tr.etaMin, slots, queue: qTrucks, avgWait: qTrucks.length ? Math.round(qTrucks.reduce((a, q) => a + q.wait, 0) / qTrucks.length) : 0 };
}
// the whole gantry of a terminal: every bay with what is happening there now
// Historical counts are metered tickets. Hours before the simulation opens are tagged uncovered.
export function gantryHourly(t) { return hourlyLoads(t); }
export function gantryBoard(t) {
  if (!t || !t.truck) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry');
  const bays = Array.from({ length: t.truck }, (_, i) => ({ bay: i + 1, label: `Bay ${i + 1}`, idle: true }));
  trs.forEach(tr => { const d = bayDetail(tr); d.slots.forEach(s => { const b = bays[s.bay - 1]; if (b && !s.idle) Object.assign(b, s, { idle: false, tr: tr.id, code: tr.code, prod: prod(tr.code), src: tr.src }); }); });
  EXCEPTIONS.forEach(e => { const m = e.term === t.id && e.status !== 'Resolved' && /Gantry bay (\d+)/.exec(e.asset); if (m && bays[+m[1] - 1] && bays[+m[1] - 1].idle) Object.assign(bays[+m[1] - 1], { idle: false, phase: 'Isolated', fault: e.what }); });
  const loading = bays.filter(b => b.phase === 'Loading').length, trucksH = capacity(dispatchOrders(t), NOW);
  const hourly = gantryHourly(t, trucksH), today = hourly.filter(x => x.today).reduce((a, x) => a + x.n, 0);
  const queue = trs.reduce((a, tr) => a + bayDetail(tr).queue.length, 0);
  return { bays, loading, busy: bays.filter(b => !b.idle).length, trucksH, today, hourly, queue, kLh: trs.reduce((a, tr) => a + (tr.state === 'In progress' ? tr.flow || 0 : 0), 0) };
}
export function unloadBoard(t) {
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.type === 'Road receipt');
  if (!trs.length) return null;
  const bays = []; trs.forEach(tr => bayDetail(tr).slots.forEach(s => bays.push({ ...s, tr: tr.id, code: tr.code, prod: prod(tr.code), dst: tr.dst })));
  return { bays, kLh: trs.reduce((a, tr) => a + (tr.state === 'In progress' ? tr.flow || 0 : 0), 0), queue: trs.reduce((a, tr) => a + bayDetail(tr).queue.length, 0) };
}
// ship particulars and loading-arm state for a marine transfer
// Use the whole manifest when a voyage is split across multiple tanks.
export function vesselDimensions(tr) {
  const parcels = tr.voyage ? TRANSFERS.filter(x=>x.term===tr.term && x.voyage===tr.voyage && x.vessel===tr.vessel) : [];
  const mass = (parcels.length ? parcels : [tr]).reduce((a,p)=>a+(p.planned||0)*(prod(p.code)?.dens||850)/1000,0);
  const dwt=Math.max(1000,Math.ceil(mass/90)*100);
  const loa=Math.round(24+4.45*Math.cbrt(dwt)), beam=Math.round(loa*.166*10)/10;
  return {dwt,loa,beam,draft:Math.round((1.2+.282*Math.cbrt(dwt))*10)/10};
}
export function berthDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr || !tr.marine) return null;
  const r = seeded(tr.id + ':ship'), t = term(tr.term);
  const { dwt, loa, beam, draft } = vesselDimensions(tr);
  const live = tr.state === 'In progress', pct = tr.planned ? (tr.recv || 0) / tr.planned : 0;
  return { id: tr.id, term: t.id, tName: t.name, vessel: tr.vessel, voyage: tr.voyage, berth: tr.berth, arm: tr.arm, meter: tr.meter, comp: tr.comp, code: tr.code, prod: prod(tr.code), state: tr.state,
    flow: live ? (tr.flow ?? tr.lastFlow ?? 0) : 0, planned: tr.planned, done: tr.recv || 0, pct, eta: tr.etaMin, press: tr.press, vesselPress: tr.vesselPress, temp: tr.temp, dens: tr.dens, dst: tr.dst,
    ship: { dwt, loa, beam, draft, flag: 'Indonesia', built: 2004 + Math.floor(r() * 18), tanks: (tr.comp || '').split('/').length * 2, armConnected: !!tr.arm && tr.state !== 'Scheduled' && tr.state !== 'Delayed' } };
}
