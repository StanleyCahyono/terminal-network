// Simulated loading tickets. A truck keeps one identity through the gate, bay, road and delivery.
// Only the loading portion of the bay cycle draws inventory. All times use scenario minutes.
import { BASE, REF, NOW, LATE, DIURNAL, clockMin, dayNo, seeded, pad, hashStr } from './clock.js?v=42';
import { term } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { EXCEPTIONS } from './records.js?v=42';
import { ROADS } from './world-geo.js?v=42';

const java = new Set('PLM VPK SBY JUA CGK BLG BOY MLB UJB CLP TGR MLG SMG TJW YIA HLP'.split(' '));
export const SJIP = 'PT. Sinarjaya Intimperkasa';
export function vehicleStyle(id, plate) {
  return java.has(id) && plate && plate !== '—' && (hashStr('paint|' + plate) >>> 0) % 100 < 18 ? 'sjip' : 'contract';
}
export const PLATE = { LHW:'BL', MEU:'BL', MDN:'BK', DUM:'BM', TGR:'A', UJB:'D', SMG:'H', MLG:'N', TJW:'P', BJM:'DA', NBX:'PA', PLM: 'B', CGK: 'B', VPK: 'B', SBY: 'L', JUA: 'W', UPG: 'DD', BIK: 'PA', BOY: 'AD', SMB: 'BP', PLJ: 'BG', PNJ: 'BE', DPS: 'DK', KNO: 'BK', BLG: 'E', MLB: 'H' };
export const HAULIERS = ['PT Nusantara Tangki Logistik', 'PT Lintas Energi Transport', 'PT Samudra Darat Logistik', 'PT Cahaya Trans Niaga', 'CV Mitra Tangki Utama', 'PT Garuda Muda Angkutan', 'PT Bintang Timur Trans'];
export const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
export function plate(t, r) {
  const letter = () => LETTERS[Math.floor(r() * LETTERS.length)];
  return (PLATE[t.id] || 'B') + ' ' + (9000 + Math.floor(r() * 999)) + ' ' + letter() + letter() + (r() < 0.4 ? letter() : '');
}
export const compSizes = kl => Array.from({ length: Math.ceil(kl / 8) }, (_, i) => Math.min(8, kl - 8 * i));
export const OPENING = REF - 500;
export const CONNECT = 6, DISCONNECT = 5, UNLOAD = 35;
const sum = (a, f) => a.reduce((v, x) => v + f(x), 0);
const avg = (a, f) => a.length ? sum(a, f) / a.length : 0;
const clip = (n, max) => Math.max(0, Math.min(n, max));

export function gantryBays(tr) {
  const out = [];
  for (const group of (tr.dst || '').match(/\d+(?:\s*[–-]\s*\d+)?/g) || []) {
    const [a, b] = group.split(/[–-]/).map(Number);
    for (let i = a; i <= (b || a); i++) out.push(i);
  }
  return out.length ? out : [1];
}

// Integrate the local hourly sales profile exactly, including partial hours and local midnight.
const weight = [0];
DIURNAL.forEach(v => weight.push(weight.at(-1) + v));
function salesClock(m, tz) {
  const hour = clockMin(m, tz) / 60, h = Math.floor(hour);
  return dayNo(m, tz) + (weight[h] + (hour - h) * DIURNAL[h]) / weight[24];
}
export const demandBetween = (g, from, to) => Math.max(0, g.sales * (salesClock(to, g.tz) - salesClock(from, g.tz)));
export function emptyAt(g, stock, now) {
  if (stock <= 0) return now;
  let lo = now, hi = now + (1 + stock / g.sales) * 1440;
  for (let j = 0; j < 18; j++) {
    const m = (lo + hi) / 2;
    if (demandBetween(g, now, m) < stock) lo = m;
    else hi = m;
  }
  return hi;
}

// Opening stock is a scenario input. Subsequent receipts must reference a metered ticket.
const grades = new Map();
export function stationGrades(t) {
  if (grades.has(t.id)) return grades.get(t.id);
  const codes = ['R92', 'R90', 'B40', 'R95', 'R98'].filter(code => t.tanks.some(k => k.code === code));
  const rows = (ROADS[t.id]?.stations || []).flatMap((s, i) => {
    const id = t.id + '-' + pad(i + 1), r = seeded('grade|' + id), stock = seeded(BASE + '|open|' + id);
    const primary = codes[i % Math.min(3, codes.length)], other = codes.filter(c => c !== primary);
    return [primary, other[Math.floor(r() * other.length)]].filter(Boolean).map((code, j) => {
      const cap = 40 + 8 * Math.floor(r() * 4), sales = +(cap * (j ? 0.18 + r() * 0.16 : 0.30 + r() * 0.24)).toFixed(1);
      return { id, i, name: s[4], town: s[5], term: t.id, tz: t.tz, code, cap, sales, opening: cap * (0.08 + stock() * 0.72) };
    });
  });
  grades.set(t.id, rows);
  return rows;
}

function downtime(tr, bay) {
  const intervals = (tr.pauses || []).map(([a, b]) => [a, b ?? tr.resumeAt ?? Infinity]);
  for (const e of EXCEPTIONS) {
    if (e.term === tr.term && e.asset === 'Gantry bay ' + bay)
      intervals.push([e.since, e.status === 'Resolved' ? e.res?.at ?? e.since : Infinity]);
  }
  const merged = [];
  for (const [a, b] of intervals.sort((x, y) => x[0] - y[0])) {
    if (b <= tr.start || b <= a) continue;
    if (merged.length && merged.at(-1)[1] >= a) merged.at(-1)[1] = Math.max(merged.at(-1)[1], b);
    else merged.push([Math.max(a, tr.start), b]);
  }
  return merged;
}
const realTime = (t, holds) => holds.reduce((at, [a, b]) => a < at ? at + b - a : at, t);
const workingTime = (t, holds) => t - sum(holds, ([a, b]) => clip(t - a, b - a));
export function metered(o, t) { return clip((workingTime(t, o.holds) - o.slot - CONNECT) * o.rate / 60, o.kl); }
export const loadingNow = (o, t) => t >= o.loadAt && t < o.loadedAt && !o.holds.some(([a, b]) => a <= t && t < b);
export function orderStage(o, t = NOW) {
  if (t < o.gateIn) return 'booked';
  if (t < o.wbIn) return 'gate';
  if (t < o.queuedAt) return 'wbIn';
  if (t < o.bayAt) return 'queue';
  if (t < o.bayOut) return 'bay';
  if (t < o.exitAt) return 'wbOut';
  if (t < o.dep) return 'exit';
  return 'departed';
}

// A pause shifts only uncompleted work. The ticket and original appointment never change.
const schedules = new WeakMap();
function schedule(tr) {
  const bays = gantryBays(tr), stops = bays.map(b => downtime(tr, b)), flow = tr.flow0 || tr.flow || 60;
  const key = [tr.id, tr.start, tr.planned, tr.truck, tr.code, flow, tr.dst, ...stops.map(x => x.join('/'))].join('|');
  const old = schedules.get(tr);
  if (old?.key === key) return old;
  const t = term(tr.term), rate = flow / bays.length, size = tr.truck || 24;
  const batch = old?.batch || tr.batch || t.tanks.find(k => k.id === tr.src)?.batch || null;
  const cycle = CONNECT + size / rate * 60 + DISCONNECT, orders = [];
  const run = Math.floor(BASE / 720).toString(36).toUpperCase();
  for (let i = 0; i < Math.ceil(tr.planned / size); i++) {
    const j = i % bays.length, seq = Math.floor(i / bays.length), bay = bays[j], holds = stops[j];
    const id = tr.term + '-' + run + '-' + tr.id.split('-').at(-1) + '-' + String(i + 1).padStart(3, '0');
    const r = seeded('order|' + id), kl = Math.min(size, tr.planned - i * size);
    const gate = 3 + Math.floor(r() * 5), weigh = 2 + Math.floor(r() * 3), wait = 4 + Math.floor(22 * r());
    const slot = tr.start + 12 + j * cycle / bays.length + seq * cycle;
    const gateIn = Math.max(tr.start, slot - gate - weigh - wait), wbIn = gateIn + gate, queuedAt = wbIn + weigh;
    const bayAt = realTime(slot, holds), loadAt = realTime(slot + CONNECT, holds);
    const loadedAt = realTime(slot + CONNECT + kl * 60 / rate, holds), bayOut = realTime(slot + CONNECT + kl * 60 / rate + DISCONNECT, holds);
    const exitAt = bayOut + 3, dep = exitAt + 2;
    const comps = compSizes(kl), seals = comps.map(() => 'S' + (4000000 + Math.floor(r() * 999999)));
    orders.push({ order: 'DO-' + id, ticket: 'TK-' + id, transfer: tr.id, batch, source: tr.src, term: t.id, code: tr.code,
      plate: plate(t, r), haulier: HAULIERS[Math.floor(r() * HAULIERS.length)], kl, bay, seq, slot, bookedAt: tr.start, gateIn, wbIn, queuedAt, bayAt, loadAt,
      loadedAt, bayOut, exitAt, dep, holds, rate, cycle, seals, comps, confirmed: true });
  }
  const data = { key, orders, batch, end: Math.max(tr.start, ...orders.map(o => o.bayOut)) };
  schedules.set(tr, data);
  return data;
}
function totalAt(run, t) { return sum(run.orders, o => metered(o, t)); }
LATE.gantryMoved = (tr, from, to) => {
  const run = schedule(tr);
  return Math.max(0, totalAt(run, to) - totalAt(run, from));
};
export function syncGantry(tr, t = NOW) {
  if (tr.state === 'Completed') return;
  const run = schedule(tr);
  tr.qty = totalAt(run, t);
  tr.recv = sum(run.orders, o => o.loadedAt <= t ? o.kl : 0);
  tr.remaining = Math.max(0, tr.planned - tr.qty);
  tr.trucksDone = run.orders.filter(o => o.loadedAt <= t).length;
  tr.flow = tr.state === 'In progress' ? sum(run.orders, o => loadingNow(o, t) ? o.rate : 0) : 0;
  tr.trucksH = capacity(run.orders, t);
  tr.etaMin = Number.isFinite(run.end) ? run.end : null;
}
export function advanceGantry(tr, from, to) {
  const source = term(tr.term).tanks.find(k => k.id === tr.src), run = schedule(tr);
  const q = Math.max(0, totalAt(run, to) - totalAt(run, from));
  if (source) source.vol -= q;
  syncGantry(tr, to);
  return to >= run.end ? run.end : null;
}

// Allocate only compatible grades with space, lowest projected cover first. Other orders
// serve commercial customers. Process bookings in creation order so a newer run cannot
// change an earlier customer's confirmed grade, destination or plate.
const allocations = new Map();
export function dispatchOrders(t) {
  const runs = TRANSFERS.filter(tr => tr.term === t.id && tr.node === 'gantry' && (tr.active || tr.state === 'Completed')).map(schedule);
  const old = allocations.get(t.id);
  if (old && old.runs.length === runs.length && runs.every((r, i) => old.runs[i] === r)) return old.orders;
  const pools = stationGrades(t).map(g => ({ g, stock: g.opening, at: OPENING }));
  const towns = ROADS[t.id]?.roads || [];
  const plates = new Set();
  const orders = runs.flatMap(r => r.orders).sort((a, b) => a.bookedAt - b.bookedAt || a.gateIn - b.gateIn || a.order.localeCompare(b.order)).map(entry => {
    let o = entry;
    if (plates.has(o.plate)) {
      const r = seeded('fleet|' + o.order);
      do { o = { ...o, plate: plate(t, r) }; } while (plates.has(o.plate));
    }
    plates.add(o.plate);
    const livery = vehicleStyle(t.id,o.plate);
    o = { ...o, livery, haulier: livery === 'sjip' ? SJIP : o.haulier };
    const estimate = o.slot + o.cycle + 90;
    let pick = null, best = 0.88, projected = 0;
    for (const x of pools) {
      if (x.g.code !== o.code || x.at > estimate) continue;
      const left = Math.max(0, x.stock - demandBetween(x.g, x.at, estimate));
      if (left + o.kl > x.g.cap || left / x.g.sales >= best) continue;
      pick = x; projected = left; best = left / x.g.sales;
    }
    if (pick) {
      pick.stock = projected + o.kl; pick.at = estimate;
      return { ...o, st: pick.g.id, i: pick.g.i, dest: pick.g.name };
    }
    const townIdx = Math.floor(seeded(o.order + '|town')() * towns.length);
    return { ...o, st: null, townIdx, dest: (towns[townIdx]?.[2] || t.short || t.name) + ' · Commercial' };
  });
  allocations.set(t.id, { runs, orders });
  return orders;
}

// Favor the product with the most uncovered sales over the next 18 hours, accounting for
// already booked loads. Commercial orders use the normal stock-rotation fallback.
export function prioritySource(t, candidates, now) {
  if (!candidates.length) return null;
  const grades = stationGrades(t);
  if (!grades.length) return null;
  const assigned = new Map();
  for (const o of dispatchOrders(t)) {
    if (!o.st || o.dep + UNLOAD > now + 1080) continue;
    const id = o.st + o.code;
    assigned.set(id, (assigned.get(id) || 0) + o.kl);
  }
  const unmet = new Map();
  for (const g of grades) {
    const need = demandBetween(g, OPENING, now + 1080) - g.opening - (assigned.get(g.id + g.code) || 0);
    if (need > 0) unmet.set(g.code, (unmet.get(g.code) || 0) + need);
  }
  let best = null, most = 0;
  for (const k of candidates) if (unmet.get(k.code) > most) {
    best = k;
    most = unmet.get(k.code);
  }
  return best;
}

export function capacity(orders, t) {
  const lanes = new Set(); let rate = 0;
  for (const o of orders) {
    if (o.bayOut <= t || lanes.has(o.bay) || o.holds.some(([a, b]) => a <= t && t < b)) continue;
    lanes.add(o.bay); rate += 60 / o.cycle;
  }
  return rate;
}
export function hourlyLoads(t, now = NOW) {
  const hour = now - clockMin(now, t.tz) % 60, d = dayNo(now, t.tz);
  const hourly = Array.from({ length: 24 }, (_, i) => {
    const start = hour - (23 - i) * 60;
    return { hr: Math.floor(clockMin(start, t.tz) / 60), today: dayNo(start, t.tz) === d, n: 0, covered: start >= OPENING };
  });
  for (const o of dispatchOrders(t)) {
    const i = Math.floor((o.loadedAt - hour) / 60) + 23;
    if (o.loadedAt <= now && hourly[i]) hourly[i].n++;
  }
  return hourly;
}
export function dispatchPerformance(t, now = NOW) {
  if (!t?.truck) return null;
  const orders = dispatchOrders(t), start = now - clockMin(now, t.tz);
  const done = orders.filter(o => o.dep >= start && o.dep <= now), active = orders.filter(o => o.gateIn <= now && o.dep > now);
  const hourly = hourlyLoads(t, now), today = sum(hourly, x => x.today ? x.n : 0);
  // Until the first exit, expose the booked cycle explicitly as an estimate.
  const sample = done.length ? done : active.filter(o => Number.isFinite(o.dep));
  const cycle = CONNECT + DISCONNECT + (t.truck <= 4 ? 16 : 24) * 60 / Math.max(20, 60 * (t.truckRate ?? 1));
  const stageAverages = sample.length ? [
    o => o.wbIn - o.gateIn, o => o.queuedAt - o.wbIn, o => o.bayAt - o.queuedAt, o => o.bayOut - o.bayAt,
    o => o.exitAt - o.bayOut, o => o.dep - o.exitAt
  ].map(f => Math.round(avg(sample, f))) : [5, 3, 0, Math.ceil(cycle), 3, 2];
  const wait = stageAverages[2], load = stageAverages[3], gate = sum(stageAverages, x => x) - wait - load;
  const turns = done.map(o => o.dep - o.gateIn).sort((a, b) => a - b);
  const min = Math.max(OPENING, start), occupied = sum(orders, o => Math.max(0, Math.min(now, o.bayOut) - Math.max(min, o.bayAt)));
  const pending = orders.filter(o => o.loadedAt > now && o.slot < start + 1440).length;
  const util = occupied / Math.max(1, t.truck * (now - min));
  return { tat: wait + load + gate, gate, load, wait, util, stageAverages, estimated: !done.length,
    p90: Math.round(turns[Math.ceil(turns.length * 0.90) - 1] || 0), sample: done.length,
    busyNow: active.filter(o => orderStage(o, now) === 'bay').length, queue: active.filter(o => orderStage(o, now) === 'queue').length,
    trucksH: capacity(orders, now), today, hourly, rejects: [], rejected: 0, dos: { issued: today + pending, loaded: today, pending } };
}
export function dispatchJourney(t, journey, now = NOW) {
  const p = dispatchPerformance(t, now);
  if (!p) return null;
  const orders = dispatchOrders(t);
  const fields = ['gateIn', 'wbIn', 'queuedAt', 'bayAt', 'bayOut', 'exitAt', 'dep'];
  const stages = journey.map(([key, label, sub], i) => {
    const trucks = orders.filter(o => orderStage(o, now) === key && !(key === 'bay' && o.holds.some(([a,b]) => a <= now && now < b))).map(o => ({
      plate: o.plate, order: o.order, code: o.code, mins: Math.floor(now - o[fields[i]]),
      bay: key === 'bay' ? o.bay : null, phase: key === 'bay' ? loadingNow(o, now) ? 'Loading' : now < o.loadAt ? 'Connecting' : 'Sealing' : null,
      next: key === 'queue' && Number.isFinite(o.bayAt) ? Math.ceil(o.bayAt - now) : null
    })).sort((a, b) => b.mins - a.mins);
    return { key, label, sub, n: trucks.length, avg: p.stageAverages[i], trucks };
  });
  const held = orders.filter(o => orderStage(o, now) === 'bay' && o.holds.some(([a,b]) => a <= now && now < b));
  return { stages, total: p.tat, tat: p.tat, estimated: p.estimated, held, inside: sum(stages, x => x.n), trucksH: p.trucksH, today: p.today, hourly: p.hourly };
}
