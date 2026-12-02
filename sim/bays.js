// Bay detail: trucks at the gantry and unloading bays, ships at the berths.
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { DIURNAL, NOW, clockMin, day, dayNo, hashStr, pad, seeded } from './clock.js?v=1';
import { prod, term } from './catalog.js?v=1';
import { TRANSFERS, vcf } from './state.js?v=1';
import { EXCEPTIONS } from './records.js?v=1';
import { fill, seq } from './engine.js?v=1';
// ── Bay detail: the trucks at each gantry or unloading bay, and the ships at the berths ─────────────────
// Derived from the live transfer and seeded by its id, so every device shows the same truck at the same bay
// at the same moment. Plates, transporters, suppliers and destinations are made up for the simulation.
export const PLATE = { PLM: 'B', CGK: 'B', VPK: 'B', SBY: 'L', JUA: 'W', UPG: 'DD', BIK: 'PA', BOY: 'AD', SMB: 'BP', PLJ: 'BG', PNJ: 'BE', DPS: 'DK', KNO: 'BK', BLG: 'E', MLB: 'H' };
export const SPBU = { PLM: '31', CGK: '36', VPK: '31', SBY: '54', JUA: '54', UPG: '74', BIK: '82', BOY: '44', SMB: '14', PLJ: '24', PNJ: '25', DPS: '54', KNO: '14', BLG: '34', MLB: '44' };
export const HAULIERS = ['PT Nusantara Tangki Logistik', 'PT Lintas Energi Transport', 'PT Samudra Darat Logistik', 'PT Cahaya Trans Niaga', 'CV Mitra Tangki Utama', 'PT Garuda Muda Angkutan', 'PT Bintang Timur Trans'];
export const BIO_SUPPLIERS = [['PT Sawit Energi Lestari', 'Dumai'], ['PT Bio Nusantara Hijau', 'Kuala Tanjung'], ['PT Andalas Biodiesel', 'Padang'], ['PT Borneo Green Fuel', 'Balikpapan'], ['PT Jawa Nabati Energi', 'Gresik'], ['PT Selat Sunda Bioenergi', 'Cilegon']];
export const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
export function plate(t, r) { const p = PLATE[t.id] || 'B'; return `${p} ${9000 + Math.floor(r() * 999)} ${LETTERS[Math.floor(r() * 23)]}${LETTERS[Math.floor(r() * 23)]}${r() < 0.4 ? LETTERS[Math.floor(r() * 23)] : ''}`; }
export const compsFor = kl => kl >= 32 ? [8, 8, 8, 8] : kl >= 24 ? [8, 8, 8] : kl >= 16 ? [8, 8] : [kl];
export function baysOf(tr) {
  if (tr.node === 'gantry') { const out = []; (tr.dst.match(/\d+(?:\s*[–-]\s*\d+)?/g) || []).forEach(g => { const [a, b] = g.split(/[–-]/).map(Number); for (let i = a; i <= (b || a); i++) out.push(i); }); return out.length ? out : [1]; }
  if (tr.type === 'Road receipt') { const n = (tr.flow0 || tr.flow || 0) > 220 ? 3 : 2, base = /FAME|HEFA/.test(tr.code) ? 1 : 3; return Array.from({ length: n }, (_, i) => base + i); }
  return [];
}
// one bay: which truck is there now and how far it is through its cycle
export function baySlot(tr, t, bay, idx, nb) {
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24), comps = compsFor(size);
  const rate = Math.max(20, (tr.flow0 || tr.flow || 100) / nb); // kL/h through this bay
  const fill = size / rate * 60, conn = unload ? 9 : 6, disc = unload ? 7 : 5, cycle = conn + fill + disc;
  const pm0 = Math.max(0, tr.pumpMin || 0), off = seeded(tr.id + ':off:' + bay)() * cycle * Math.min(1, pm0 / (cycle * 1.5)), el = pm0 + off; // bays drift apart as the run goes on, so a fresh run starts every bay from empty
  const seq = Math.floor(el / cycle), ph = el - seq * cycle;
  const r = seeded(`${tr.id}:truck:${bay}:${seq}`);
  const stopped = tr.state !== 'In progress', fault = !unload && EXCEPTIONS.find(e => e.term === t.id && e.status !== 'Resolved' && e.asset === 'Gantry bay ' + bay);
  let phase, frac = 0;
  if (fault) { phase = 'Isolated'; frac = 0; }
  else if (ph < 2) phase = 'Pulling in';
  else if (ph < conn) phase = unload ? 'Earthing · seal check · sampling' : 'Earthing · overfill probe · arm down';
  else if (ph < conn + fill) { phase = unload ? 'Unloading' : 'Loading'; frac = (ph - conn) / fill; }
  else { phase = unload ? 'Hose off · paperwork' : 'Arm up · sealing'; frac = 1; }
  if (stopped && !fault) phase = 'Stopped · ' + (tr.pauses && tr.pauses.length && tr.pauses[tr.pauses.length - 1][2] || tr.state);
  const g = unload ? 1 - frac : frac; // compartments: full arriving for a receipt, empty arriving for a dispatch
  let left = g * size; const comp = comps.map(c => { const v = Math.max(0, Math.min(c, left)); left -= v; return { cap: c, v }; });
  if (!unload) { /* top loading fills compartment by compartment; the arm sits over the one being filled */ }
  const active = comp.findIndex(c => (unload ? c.v > 0.001 : c.v < c.cap - 0.001));
  const k = t.tanks.find(x => x.id === (unload ? tr.dst : (tr.src || '').split(' ')[0])) || {};
  const temp = +((k.temp || 30.5) + (r() - 0.5) * 0.6).toFixed(1), dens = +((prod(tr.code).dens || 800) + (r() - 0.5) * 2.4).toFixed(1);
  const gov = +(g * size).toFixed(2), vcfv = vcf(tr.code, temp), gsv = +(gov * vcfv).toFixed(2);
  const sup = unload ? BIO_SUPPLIERS[Math.floor(r() * BIO_SUPPLIERS.length)] : null;
  const minsLeft = phase === 'Loading' || phase === 'Unloading' ? Math.round((1 - frac) * fill) + disc : phase.startsWith('Earth') ? Math.round(conn - ph + fill + disc) : phase === 'Pulling in' ? Math.round(cycle - ph) : Math.max(1, Math.round(cycle - ph));
  return {
    bay, label: unload ? `U${bay}` : `Bay ${bay}`, arm: unload ? `UH-${pad(bay)}` : `LA-${pad(bay)}`, meter: unload ? `FM-U${bay}` : `FM-G${pad(bay)}`, bcu: unload ? null : `BCU-${pad(bay)}`,
    phase, frac, fault: fault ? fault.what : null, stopped, seq: seq + 1, inBay: Math.max(0, Math.round(ph)), cycle,
    truck: { plate: plate(t, r), size, comps: comp, active, haulier: unload ? sup[0] : HAULIERS[Math.floor(r() * HAULIERS.length)], origin: unload ? sup[1] : null,
      order: unload ? `PO ${2600 + Math.floor(r() * 99)}-${10000 + Math.floor(r() * 89999)}` : `LO ${2612}-${10000 + Math.floor(r() * 89999)}`,
      dest: unload ? `Tank ${tr.dst}` : `SPBU ${SPBU[t.id] || '31'}.${100 + Math.floor(r() * 899)}.${pad(Math.floor(r() * 99))}`,
      seals: comps.map(() => `S${(4000000 + Math.floor(r() * 999999))}`), coa: unload ? `CoA ${sup[1].slice(0, 3).toUpperCase()}-${2611 + Math.floor(r() * 2)}-${100 + Math.floor(r() * 899)}` : null,
      sample: unload ? { dens, visual: 'Clear and bright', ok: true } : null },
    preset: size, gov, gsv, temp, dens, vcf: +vcfv.toFixed(4), rateLmin: Math.round(rate * 1000 / 60), minsLeft,
  };
}
export function bayDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr) return null;
  const t = term(tr.term), bays = baysOf(tr);
  if (!bays.length) return null;
  const slots = bays.map((b, i) => baySlot(tr, t, b, i, bays.length));
  const unload = tr.type === 'Road receipt', size = tr.truck || (/FAME|HEFA/.test(tr.code) ? 32 : 24), nb = bays.length;
  // queue: drifts smoothly with time (no re-rolls) and advances one truck each time a bay frees, so plates move up the line
  const sn = hashStr(tr.id) % 997, per = (size / Math.max(20, (tr.flow0 || tr.flow || 100) / nb) * 60 + (unload ? 16 : 11)) / nb;
  const left = Math.max(0, Math.ceil(tr.planned / size) - Math.floor((tr.qty != null ? tr.qty : tr.recv) / size) - nb);
  const drift = (unload ? 1.2 : 1.8) + (unload ? 1.1 : 1.6) * (Math.sin(NOW / 47 + sn) + 0.6 * Math.sin(NOW / 113 + sn * 1.7));
  const queue = Math.min(left, Math.max(0, Math.round(drift)));
  const pm = Math.max(0, tr.pumpMin || 0), ord = Math.floor(pm / per), into = pm - ord * per;
  const qTrucks = Array.from({ length: queue }, (_, i) => { const rq = seeded(`${tr.id}:q:${ord + i}`); return { plate: plate(t, rq), size, wait: Math.max(1, Math.round((i + 1) * per - into)) }; });
  return { id: tr.id, kind: unload ? 'unload' : 'gantry', term: t.id, tName: t.name, tz: t.tz, code: tr.code, prod: prod(tr.code), state: tr.state, src: tr.src, dst: tr.dst, pump: tr.pump,
    flow: tr.state === 'In progress' ? (tr.flow || 0) : 0, planned: tr.planned, done: tr.qty != null ? tr.qty : tr.recv, size, trucksTotal: Math.ceil(tr.planned / size), trucksDone: Math.floor((tr.qty != null ? tr.qty : tr.recv) / size),
    trucksH: (tr.flow || 0) / size, eta: tr.etaMin, slots, queue: qTrucks, avgWait: qTrucks.length ? Math.round(qTrucks.reduce((a, q) => a + q.wait, 0) / qTrucks.length) : 0 };
}
// the whole gantry of a terminal: every bay with what is happening there now
// trucks loaded per hour over the last 24 h (local time); the current hour so far from the live rate
export function gantryHourly(t, trucksH) {
  const day = dayNo(NOW, t.tz), cm = clockMin(NOW, t.tz), hourNow = Math.floor(cm / 60), cap = t.truck * 60 / 30;
  return Array.from({ length: 24 }, (_, i) => { const hr = (hourNow - 23 + i + 24) % 24, today = i >= 23 - hourNow, r = seeded(`th:${t.id}:${today ? day : day - 1}:${hr}`);
    return { hr, today, n: i === 23 ? Math.round(trucksH * (cm % 60) / 60) : Math.round(cap * Math.min(1, DIURNAL[hr] * 0.72) * (0.8 + r() * 0.25)) }; });
}
export function gantryBoard(t) {
  if (!t || !t.truck) return null;
  const trs = TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry');
  const bays = Array.from({ length: t.truck }, (_, i) => ({ bay: i + 1, label: `Bay ${i + 1}`, idle: true }));
  trs.forEach(tr => { const d = bayDetail(tr); d.slots.forEach(s => { const b = bays[s.bay - 1]; if (b) Object.assign(b, s, { idle: false, tr: tr.id, code: tr.code, prod: prod(tr.code), src: tr.src }); }); });
  EXCEPTIONS.forEach(e => { const m = e.term === t.id && e.status !== 'Resolved' && /Gantry bay (\d+)/.exec(e.asset); if (m && bays[+m[1] - 1] && bays[+m[1] - 1].idle) Object.assign(bays[+m[1] - 1], { idle: false, phase: 'Isolated', fault: e.what }); });
  // a bay turns a truck in no less than about 23 min (pull in, earth, load, arm up, pull out), which caps the gantry's throughput
  const loading = bays.filter(b => b.phase === 'Loading').length, trucksH = Math.min(t.truck * 60 / 23, trs.reduce((a, tr) => a + (tr.state === 'In progress' ? (tr.flow || 0) / (tr.truck || 24) : 0), 0));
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
export function berthDetail(trOrId) {
  const tr = typeof trOrId === 'string' ? TRANSFERS.find(x => x.id === trOrId) : trOrId; if (!tr || !tr.marine) return null;
  const r = seeded(tr.id + ':ship'), t = term(tr.term);
  const dwt = Math.round((tr.planned > 25000 ? 30000 : tr.planned > 15000 ? 17500 : 6500) * (0.9 + r() * 0.25) / 100) * 100;
  const loa = Math.round(70 + Math.sqrt(dwt) * 0.75), beam = Math.round(loa * 0.165 * 10) / 10, draft = Math.round((4 + dwt / 4500) * 10) / 10;
  const live = tr.state === 'In progress', pct = tr.planned ? (tr.recv || 0) / tr.planned : 0;
  return { id: tr.id, term: t.id, tName: t.name, vessel: tr.vessel, voyage: tr.voyage, berth: tr.berth, arm: tr.arm, meter: tr.meter, comp: tr.comp, code: tr.code, prod: prod(tr.code), state: tr.state,
    flow: live ? (tr.flow ?? tr.lastFlow ?? 0) : 0, planned: tr.planned, done: tr.recv || 0, pct, eta: tr.etaMin, press: tr.press, vesselPress: tr.vesselPress, temp: tr.temp, dens: tr.dens, dst: tr.dst,
    ship: { dwt, loa, beam, draft, flag: 'Indonesia', built: 2004 + Math.floor(r() * 18), tanks: (tr.comp || '').split('/').length * 2, armConnected: !!tr.arm && tr.state !== 'Scheduled' && tr.state !== 'Delayed' } };
}
