// The live simulation: generators, slot stepping and tick().
// Part of the simulation (see data.js, which re-exports the public API). Fictional demonstration data, not live telemetry.
import { advanceGantry, syncGantry, prioritySource } from './dispatch.js?v=42';
import { BERTH_CLEAR, berthBlocker } from './berth.js?v=42';
import { berthClosures, closureAt } from './weather.js?v=42';
import { releaseBlockers } from '../blend-science.js?v=2';
import { openBooks, postMovement } from './books.js?v=42';
import * as SH from '../superhub.js';
import { ANCHOR, BASE, LATE, NOW, REF, at, day, diurnal, dur, fmt, grid, hash, hhmm, local, pad, rng, setNow, setSnapshot, tm } from './clock.js?v=42';
import { TERMINALS, prod, tank, term } from './catalog.js?v=42';
import { TRANSFERS, derive, mark, srcsOf, stock } from './state.js?v=42';
import { BLENDS, EXCEPTIONS, MAINT, SAMPLES, SCHEDULE, TRACE, activeWO, pumpCount, recipeFor, woNote } from './records.js?v=42';
import { LOG } from './summary.js?v=42';
// ── Live clock (simulation only; no equipment is controlled) ───────────
const VOL = 0.52; // network throughput: trucks, hydrant and pipeline rates (fewer trucks an hour, same truck sizes)
// The network runs in 5-minute slots. Product moves continuously; at every slot boundary new activity is
// generated: vessels, truck loading, pipeline and hydrant runs, blends, lab results, releases and the odd
// pump trip. Random draws are keyed to the run and the slot, so a reopened console replays the same story.
export const SLOT = 5;
export const wave = (id, m, amp) => { const h = hash(id) & 1023; return 1 + amp * (0.67 * Math.sin(m / 3.7 + h) + 0.33 * Math.sin(m / 1.3 + h * 2)); };
export const R = key => rng(hash(BASE + '|' + key));
export const pick = (r, a) => a[Math.floor(r() * a.length)];
export const between = (r, lo, hi, step = 1) => Math.round((lo + r() * (hi - lo)) / step) * step;
export const ymd = m => { const d = local(m, 'WIB'); return pad(d.getUTCFullYear() % 100) + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); };
export const SEQ = {};
export function seq(key, list, re) { if (SEQ[key] == null) SEQ[key] = list.reduce((a, x) => { const m = re.exec(x.id); return m ? Math.max(a, +m[1]) : a; }, 0); return ++SEQ[key]; }
export const VESSELS = ['MT Arunika Bahari', 'MT Seruni Jaya', 'MT Kencana Samudra', 'MT Larasati Timur', 'MT Tirta Mandala', 'MT Gelora Bahari', 'MT Baruna Sakti', 'MT Pelangi Timur', 'MT Mutiara Selatan', 'MT Surya Kencana', 'MT Bintang Selatan', 'MT Dewi Samudra', 'MT Cahaya Bahari', 'MT Rajawali Biru', 'MT Anggrek Laut', 'MT Sinar Kartika', 'MT Nirwana Jaya', 'MT Puspa Bahari', 'MT Melati Samudra', 'MT Kirana Timur', 'MT Samudra Abadi', 'MT Laut Teduh', 'MT Mega Lestari', 'MT Citra Samudra'].concat(['Kartika','Mentari','Lintang','Pusaka','Cahaya','Bintang','Samudra','Surya'].flatMap(n => ['Selatan','Jingga','Nusantara','Pasifik','Utara','Permai','Indah','Biru'].map(k => 'MT ' + n + ' ' + k)));
export const COTS = ['COT 1P / 1S', 'COT 2P / 2S', 'COT 1–4 P/S', 'COT 3P / 3S / 5C', 'COT 1–6 P/S', 'COT 2P / 2S / 4P / 4S'];
export const RON = { R90: 90, R92: 92, R95: 95, R98: 98 };
export const LIVE = ['Scheduled', 'Delayed', 'In progress', 'Paused'];
export const QUEUE = []; // follow-ups due later: samples after a receipt or blend
export const busy = (t, id) => TRANSFERS.some(tr => tr.term === t.id && LIVE.includes(tr.state) && (tr.dst === id || srcsOf(tr).some(([x]) => x === id))) || BLENDS.some(b => b.term === t.id && (b.state === 'Scheduled' || b.state === 'In progress') && (b.dst === id || b.comps.some(c => c.tank === id)));
// a tank is free for new work when idle and released, and not being isolated for a work order (no new movements in the 6 h before it starts)
export const free = (t, k) => k.status === 'Idle' && k.q === 'Released' && !busy(t, k.id) && !(k.wo && k.wo.state === 'Planned' && k.wo.start - 360 <= NOW);
// the pump a new movement runs on: the preferred one, or the first pump in service when that one is out for a work order
export const dutyPump = (t, pref) => { if (!activeWO(t.id, pref)) return pref; for (let i = 1; i <= pumpCount(t); i++) if (!activeWO(t.id, 'P-0' + i)) return 'P-0' + i; return pref; };
export const room = k => k.hla - k.vol - 300;
export const spare = k => stock(k).avail - 300;
export const fill = t => { let v = 0, c = 0; t.tanks.forEach(k => { if (k.kind === 'product') { v += k.vol; c += k.nominal; } }); return c ? v / c : 0; };
export const officer = tid => tid === 'PLM' ? 'S. Wulandari · Quality officer' : tid === 'PLJ' ? 'M. Lubis · Quality officer' : 'Quality officer · ' + tid;
export const trfId = (t, s) => `TRF-${t.id}-${ymd(s).slice(0, 2)}-${String(seq('TRF' + t.id, TRANSFERS, new RegExp(`^TRF-${t.id}-\\d\\d-(\\d+)$`))).padStart(4, '0')}`;
export function add(tr) { Object.assign(tr, { gen: true, pauses: [], recv: 0, qty: 0 }); TRANSFERS.push(tr); derive(tr); mark(tr); return tr; }

export function begin(tr, ev) {
  const t = term(tr.term), r = R('go' + tr.id);
  tr.state = 'In progress'; tr.flow0 = tr.flow0 || tr.rate || Math.round(tr.planned / 10); tr.flow = tr.flow0; tr.recv = tr.qty = 0; tr.active = true;
  if (tr.marine) {
    tr.press = +(5 + r() * 2).toFixed(1); tr.vesselPress = +(tr.press + 1.5 + r()).toFixed(1); tr.vesselTemp = +((tr.temp || 31) + r() * 0.4).toFixed(1);
    const k = t.tanks.find(x => x.id === tr.dst); if (k) { k.q = 'Awaiting test results'; k.batch = tr.batch; }
  }
  mark(tr);
  if (tr.vessel) ev.push(`${tr.vessel} ${tr.marine ? 'discharging' : 'loading'} at ${t.name} ${tr.berth} · ${fmt(tr.planned)} kL ${prod(tr.code).label}.`);
}
export function blendTransfer(b) {
  const done = b.comps.reduce((a, c) => a + (c.done || 0), 0), t = term(b.term);
  const tr = { id: b.id, term: b.term, type: b.mode + ' blend', code: b.code, src: b.comps.map(c => c.tank).join(' + '), srcs: b.comps.map(c => [c.tank, c.qty / b.target]), dst: b.dst, pump: dutyPump(t, 'P-0' + pumpCount(t)), planned: b.target, recv: Math.round(done), qty: done, flow: b.rate, flow0: b.rate, start: b.start, pauses: [], state: 'In progress', gen: b.gen };
  const k = t.tanks.find(x => x.id === b.dst); if (k) { k.batch = b.id; k.q = 'Awaiting test results'; }
  TRANSFERS.push(tr); derive(tr); mark(tr);
}
export function settle(tr, end, ev) {
  const t = term(tr.term), blend = tr.type.includes('blend');
  tr.state = 'Completed'; tr.end = end; tr.flow = 0; tr.active = false;
  tr.nominated ??= tr.planned;
  tr.qty = tr.recv = Math.min(tr.planned, tr.qty ?? tr.recv ?? 0);
  tr.remaining = Math.max(0, tr.nominated - tr.qty);
  if (tr.remaining > 1e-6) {
    tr.shortQty = tr.remaining;
    const what = `${fmt(tr.shortQty, 2)} kL outstanding · ${tr.id} · assign residual or approve short close`;
    EXCEPTIONS.unshift({ id: 'BAL-' + tr.id, term: t.id, sev: 'attention', asset: tr.dst, what, since: end, op: tr.id, owner: tr.vessel ? 'Marine planner' : 'Shift supervisor', status: 'Open', ack: null, res: null, gen: true });
    ev.push(what);
  }
  t.tanks.forEach(k => { if (k.activity && k.activity.ref === tr.id) { k.activity = null; k.status = k.id === tr.dst && (blend || tr.marine) ? 'Settling' : 'Idle'; if (k.id === tr.dst && blend) k.q = 'Awaiting test results'; } });
  const b = BLENDS.find(x => x.id === tr.id); if (b) { b.state = 'Awaiting test results'; b.end = end; b.comps.forEach(c => { if (!tr.shortQty) c.done = c.qty; }); }
  if (tr.node === 'gantry') { ev.push(`${Math.floor(tr.qty / tr.truck + 1e-8)} full trucks loaded at ${t.name} ${tr.dst} · ${fmt(tr.qty)} kL ${prod(tr.code).label}.`); return; }
  if (!blend && !tr.vessel) return; // routine pipeline and hydrant runs finish quietly
  ev.push(`${tr.id} ${tr.shortQty ? "ended short" : "completed"} · ${fmt(tr.recv)} kL ${t.tanks.some(k => k.id === tr.dst) ? 'received' : 'loaded'}${blend ? '. Batch awaiting test results — not released' : ''}.`);
  if (blend || tr.marine) { const k = t.tanks.find(x => x.id === tr.dst); QUEUE.push({ at: end + between(R('q' + tr.id), 20, 60, 5), run: at => takeSample(t, at, b ? b.id : k && k.batch, b ? { type: 'blend', id: b.id } : { type: 'tank', id: tr.dst }, tr.code, tr) }); }
}

// ── Quality: samples, results and release ─────────────────────────────
export function testsFor(code) {
  if (SH.isLube(code)) return HUB.tests(code);
  const p = prod(code), d = Math.round(p.dens), T = (prop, method, unit, spec, now) => ({ prop, method, unit, spec, now });
  if (p.fam === 'Gasoline') return [T('Appearance', 'Visual', '', 'Clear & bright', 1), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '715 – 770', 1), T('Research octane number', 'ASTM D2699', 'RON', '≥ ' + (RON[code] || 92).toFixed(1)), T('Distillation FBP', 'ASTM D86', '°C', '≤ 215')];
  if (code === 'B0') return [T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '815 – 860', 1), T('Sulphur content', 'ASTM D5453', 'mg/kg', '≤ 50'), T('Water content', 'ASTM D6304', 'mg/kg', '≤ 200'), T('FAME content', 'EN 14078', '%v/v', '≤ 0.5')];
  if (code === 'B40') return [T('FAME content', 'EN 14078', '%v/v', '39.0 – 41.0'), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '840 – 870', 1), T('Oxidation stability', 'EN 15751', 'h', '≥ 35'), T('Water content', 'ASTM D6304', 'mg/kg', '≤ 350')];
  if (p.fam === 'Aviation') return [T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', '775 – 840', 1), T('Flash point', 'IP 170', '°C', '≥ 38'), T('Freezing point', 'ASTM D5972', '°C', '≤ −47'), T('Thermal stability (JFTOT)', 'ASTM D3241', '—', 'Pass')];
  return [T('Appearance', 'Visual', '', 'Clear & bright', 1), T('Density @ 15 °C', 'ASTM D4052', 'kg/m³', `${d - 25} – ${d + 25}`, 1)];
}
export function measure(x, code, r, bad) {
  if (SH.isLube(code)) return HUB.measure(x, code, r, bad);
  const p = prod(code), v = (lo, hi, dp) => +(lo + r() * (hi - lo)).toFixed(dp), B40 = code === 'B40', m = RON[code] || 92;
  const res = {
    'Appearance': () => bad ? 'Hazy' : 'Clear & bright',
    'Research octane number': () => bad ? v(m - 0.8, m - 0.2, 1) : v(m + 0.2, m + 0.9, 1),
    'Distillation FBP': () => bad ? v(216, 221, 0) : v(194, 210, 0),
    'Sulphur content': () => bad ? v(52, 60, 0) : v(18, 45, 0),
    'Water content': () => B40 ? (bad ? v(360, 420, 0) : v(120, 280, 0)) : (bad ? v(205, 260, 0) : v(60, 170, 0)),
    'FAME content': () => B40 ? (bad ? v(38.1, 38.8, 1) : v(39.5, 40.6, 1)) : (bad ? v(0.6, 0.9, 1) : v(0, 0.3, 1)),
    'Oxidation stability': () => bad ? v(29, 34, 0) : v(37, 46, 0),
    'Flash point': () => bad ? v(35, 37.5, 1) : v(40, 48, 1),
    'Freezing point': () => bad ? v(-46.5, -45, 1) : v(-56, -49, 1),
    'Thermal stability (JFTOT)': () => bad ? 'Fail' : 'Pass',
  }[x.prop];
  const result = res ? res() : x.prop.startsWith('Density') ? v(p.dens - 1.5, p.dens + 1.5, 1) : (x.result != null ? x.result : '—');
  return { prop: x.prop, method: x.method, result, unit: x.unit, spec: x.spec, status: res && bad ? 'Failed' : 'Passed' };
}
export function takeSample(t, at, batch, link, code, tr) {
  if (!batch || SAMPLES.some(x => x.batch === batch && (x.decision === 'Pending' || (tr && x.at >= tr.start)))) return; // already sampled during this movement
  const r = R('smp' + batch), id = `S-${t.id}-${ymd(at)}-${String(seq('S' + t.id, SAMPLES, new RegExp(`^S-${t.id}-\\d{6}-(\\d+)$`))).padStart(3, '0')}`;
  const tests = testsFor(code).map(x => x.now ? measure(x, code, r, false) : { prop: x.prop, method: x.method, result: null, unit: x.unit, spec: x.spec, status: 'Pending' });
  const b = BLENDS.find(x => x.id === batch);
  SAMPLES.unshift({ id, term: t.id, code, batch, loc: `${b ? b.dst : link.id} · upper / middle / lower running sample`, link, at, status: 'Pending', lab: `LAB-${t.id} · job ${ymd(at).slice(0, 2)}-${between(r, 1000, 9999)}`, decision: 'Pending', by: null, tests, resAt: at + between(r, 90, 180, 5), gen: true });
  if (b && !b.sample) b.sample = id;
  if (!TRACE[batch] && tr && tr.vessel) TRACE[batch] = { product: code, tank: link.id, comps: [{ c: code, tank: tr.vessel, batch: `Cargo ${tr.voyage}`, share: 100, src: tr.id, docs: [`Bill of lading ${tr.voyage}`, 'Load-port certificate of quality'] }], docs: [`Tank sample ${id}`] };
}
export function results(smp, s, ev) {
  const r = R('res' + smp.id), bad = r() < 0.04 ? Math.floor(r() * smp.tests.length) : -1;
  smp.tests = smp.tests.map((x, i) => x.status === 'Pending' ? measure(x, smp.code, r, i === bad) : x);
  smp.status = smp.tests.some(x => x.status === 'Failed') ? 'Failed' : 'Passed';
  smp.decAt = s + between(r, 30, 90, 5);
  if (smp.status === 'Failed') ev.push(`${smp.id} · ${smp.tests.find(x => x.status === 'Failed').prop} out of specification for ${smp.batch}.`);
}
export function decide(smp, s, ev) {
  const t = term(smp.term), b = BLENDS.find(x => x.id === smp.batch);
  const ready = smp.link.type === 'blend' ? b && b.state === 'Awaiting test results' : !TRANSFERS.some(x => x.term === smp.term && x.dst === smp.link.id && x.active);
  if (!ready) return; // a running sample waits until the tank or batch is complete
  // Only the simulated lab issues synthetic references, and never for a failed or incomplete run.
  if (smp.status === 'Passed' && b?.gen && b.certs && !TRANSFERS.some(t => t.id === b.id && t.shortQty))
    b.certs = b.certs.map(([name, status, ref], i) => [name, 'Received', ref || 'SIM-' + smp.id + '-' + i]);
  const reasons = releaseBlockers(smp, b, TRANSFERS);
  const ok = !reasons.length;
  smp.blockers = reasons;
  smp.decision = ok ? 'Released' : 'On hold'; smp.by = { who: officer(t.id), at: s };
  const k = t.tanks.find(x => x.batch === smp.batch); if (k) { k.q = ok ? 'Released' : 'On hold'; if (k.status === 'Settling') k.status = 'Idle'; }
  if (b) { b.state = ok ? 'Released' : 'On hold';  }
  ev.push(ok ? `${smp.batch} released at ${t.name} · all tests passed.` : `${smp.batch} placed on hold at ${t.name}.`);
}

// ── Generators ─────────────────────────────────────────────────────────
export function genVessel(t, s, r, berth, after) {
  const bi = t.marine.indexOf(berth) + 1, vessel = pick(r, VESSELS.filter(v => !TRANSFERS.some(x => x.vessel === v && x.state !== 'Completed'))); if (!vessel) return;
  const arrive = Math.max(s + between(r, 20, 120, 5), after - between(r, 30, 90, 5)), start = Math.max(arrive + between(r, 30, 75, 5), Math.ceil(after / 5) * 5);
  const base = { id: trfId(t, s), term: t.id, vessel, voyage: 'V.' + between(r, 1000, 9999), berth, arm: 'MLA-' + bi, meter: 'FM-0' + bi, comp: pick(r, COTS), arrive, start, state: 'Scheduled', flow: null };
  if (t.shipOut && fill(t) > 0.55 && r() < 0.6) { // strategic storage also loads vessels out
    const k = t.tanks.filter(x => x.kind === 'product' && free(t, x) && spare(x) >= 6000).sort((a, b) => spare(b) - spare(a))[0]; if (!k) return;
    add({ ...base, type: 'Ship loading', code: k.code, src: k.id, dst: `${berth} · ${vessel}`, node: 'ship', pump: dutyPump(t, 'P-01'), planned: Math.min(Math.round(spare(k)), between(r, 8000, 20000)), flow0: between(r, 1200, 2000, 10), batch: k.batch });
    return;
  }
  const ks = t.tanks.filter(k => k.code !== 'FAME' && free(t, k) && room(k) >= Math.max(800, k.nominal * 0.3)).sort((a, b) => room(b) / b.nominal - room(a) / a.nominal);
  const k = pick(r, ks.slice(0, 3)); if (!k) return;
  const p = prod(k.code), planned = Math.min(30000, between(r, room(k) * 0.55, room(k) * 0.85));
  add({ ...base, type: 'Ship-to-shore', code: k.code, dst: k.id, planned, flow0: Math.max(300, between(r, planned / 9, planned / 5, 10)), temp: +(30 + r() * 2).toFixed(1), dens: +(p.dens + (r() - 0.5) * 2).toFixed(1), batch: `${t.id}-${p.short.replace(/[^A-Z0-9.]/gi, '')}-${ymd(s).slice(0, 4)}-${pad(30 + seq('B' + t.id, [], /$^/))}` });
}
export function genTruck(t, s, r) {
  const used = new Set();
  TRANSFERS.filter(x => x.term === t.id && x.active && x.node === 'gantry').forEach(x => (x.dst.match(/\d+(?:\s*[–-]\s*\d+)?/g) || []).forEach(g => { const [a, b] = g.split(/[–-]/).map(Number); for (let i = a; i <= (b || a); i++) used.add(i); }));
  EXCEPTIONS.forEach(e => { const m = e.term === t.id && e.status !== 'Resolved' && /Gantry bay (\d+)/.exec(e.asset); if (m) used.add(+m[1]); });
  if (used.size >= t.truck) return;
  const candidates = t.tanks.filter(x => x.kind === 'product' && free(t, x) &&
    spare(x) >= 6 * (/^B/.test(x.code) ? 32 : t.truck <= 4 ? 16 : 24)).sort((a, b) => spare(b) - spare(a));
  const k = prioritySource(t, candidates, s) || pick(r, candidates.slice(0, 4)); if (!k) return;
  const truck = /^B/.test(k.code) ? 32 : t.truck <= 4 ? 16 : 24, flow0 = Math.max(20, Math.round(between(r, 80, 170) * (t.truckRate ?? 1) * VOL)), n = flow0 > 70 ? 2 : 1;
  // any free bay (or pair of bays) along the shed, not always the first ones
  const starts = []; for (let i = 1; i + n - 1 <= t.truck; i++) { let ok = true; for (let j = i; j < i + n; j++) if (used.has(j)) ok = false; if (ok) starts.push(i); }
  const a = starts.length ? (t.busy ? starts[Math.floor(r() * starts.length)] : starts[0]) : 0;
  const planned = Math.floor(Math.min(between(r, 240, 720), spare(k)) / truck) * truck; // a run of trucks off one tank, so tanks rotate between loading and receiving
  if (!a || planned < truck * 6) return;
  const run = add({ id: trfId(t, s), term: t.id, type: 'Truck dispatch', truck, code: k.code, batch: k.batch, src: k.id, dst: n === 1 ? `Gantry bay ${a}` : `Gantry bays ${a}–${a + n - 1}`, node: 'gantry', pump: dutyPump(t, pick(r, ['P-01', 'P-02'])), planned, flow: 0, flow0, start: s, state: 'In progress' });
  syncGantry(run, s);
}
export function genFeed(t, s, r, node) { // hydrant or outbound pipeline, run back to back, rotating across tanks
  const k = pick(r, t.tanks.filter(x => x.kind === 'product' && free(t, x) && spare(x) >= 600).sort((a, b) => spare(b) - spare(a)).slice(0, 3)); if (!k) return;
  const size = Math.min(1, t.tanks.reduce((a, x) => a + x.nominal, 0) / 30000); // small airport depots draw less
  const flow0 = Math.round((node === 'hydrant' ? between(r, 150, 420) * size : between(r, 280, 420)) * VOL);
  add({ id: trfId(t, s), term: t.id, type: node === 'hydrant' ? 'Hydrant dispatch' : 'Pipeline dispatch', code: k.code, src: k.id, dst: node === 'hydrant' ? 'Hydrant network' : t.pipeOut, node, pump: dutyPump(t, node === 'hydrant' ? 'P-01' : 'P-02'), planned: Math.min(Math.round(spare(k)), between(r, 800, 2500)), flow: flow0, flow0, start: s, state: 'In progress' });
}
export function genInflow(t, s, r, type, comp) { // pipeline or road receipt into the emptiest tank; comp: bio components by road
  const k = t.tanks.filter(x => (comp ? x.code === comp : x.kind === 'product') && free(t, x) && room(x) >= (comp ? 400 : Math.max(300, x.nominal * 0.25))).sort((a, b) => a.vol / a.nominal - b.vol / b.nominal)[0]; if (!k) return;
  const flow0 = Math.round((comp ? between(r, 150, 300) : between(r, 250, 450)) * VOL); // components unload from several road tankers at once
  add({ id: trfId(t, s), term: t.id, type, origin: type === 'Pipeline receipt' ? 'External · source ticket unverified' : null, code: k.code, src: type === 'Road receipt' ? 'Road tankers' : 'Pipeline', dst: k.id, planned: between(r, room(k) * 0.5, room(k) * 0.85), flow: flow0, flow0, start: s, state: 'In progress' });
}
export function genBlend(t, s, r, ev) {
  if (BLENDS.some(b => b.term === t.id && (b.state === 'Scheduled' || b.state === 'In progress'))) return; // one batch on the skid at a time
  let code, dst, src, target = 0;
  for (const c of [...t.blend.products].sort(() => r() - 0.5)) {
    const rec = recipeFor(t, c); if (!rec) continue;
    dst = t.tanks.filter(k => k.code === c && free(t, k) && room(k) >= Math.min(1000, k.nominal * 0.25)).sort((a, b) => room(b) - room(a))[0]; if (!dst) continue; // small depots run small batches
    src = rec.comps.map(([cc, pct]) => ({ c: cc, pct, k: t.tanks.filter(k => k.code === cc && free(t, k) && spare(k) > 300).sort((a, b) => spare(b) - spare(a))[0] }));
    if (src.some(x => !x.k)) continue;
    target = Math.floor(Math.min(room(dst) * 0.9, between(r, 1800, t.blend.mode === 'Inline' ? 4000 : 3200), ...src.map(x => spare(x.k) / x.pct * 100)) / 10) * 10;
    if (target >= Math.min(1000, dst.nominal * 0.25)) { code = c; break; }
  }
  if (!code) return;
  const comps = src.map(x => ({ c: x.c, tank: x.k.id, qty: Math.round(target * x.pct / 100) })); comps[0].qty += target - comps.reduce((a, c) => a + c.qty, 0);
  const id = `BLD-${t.id}-${ymd(s).slice(0, 4)}-${String(seq('BLD' + t.id, BLENDS, new RegExp(`^BLD-${t.id}-\\d{4}-(\\d+)$`))).padStart(3, '0')}`, start = s + between(r, 15, 45, 5);
  const b = { id, term: t.id, code, mode: t.blend.mode, state: 'Scheduled', target, dst: dst.id, comps, rate: t.blend.mode === 'Inline' ? between(r, 550, 850, 2) : between(r, 600, 1000, 10), start, created: `${t.id === 'PLM' ? 'R. Hakim' : 'Shift supervisor · ' + t.id} · ${tm(s, t.tz, { date: true })}`, gen: true };
  if (prod(code).fam === 'Aviation') { b.certs = [[`HEFA-SPK component certificate · lot HS-${ymd(s).slice(0, 4)}-${between(r, 10, 99)}`, 'Received', `DOC-${t.id}-${between(r, 5000, 9999)}`], [`Conventional jet refinery certificate · JFC batch ${ymd(s).slice(0, 4)}-${between(r, 10, 99)}`, 'Received', `DOC-${t.id}-${between(r, 5000, 9999)}`], ['Blended batch certificate of analysis', 'Pending', null], ['Release certificate (RCQ)', 'Not issued', null]]; b.pathway = 'HEFA-SPK synthetic blending component · pathway per terminal procedure'; }
  BLENDS.push(b);
  TRACE[id] = { product: code, tank: dst.id, comps: src.map(x => ({ c: x.c, tank: x.k.id, batch: x.k.batch || '—', share: x.pct, src: 'Released tank stock', docs: [] })), docs: [`Blend order ${id}`] };
  ev.push(`${id} scheduled at ${t.name} · ${fmt(target)} kL ${prod(code).label} into ${dst.id}, start ${tm(start, t.tz)}.`);
}
export function trip(tr, s, r, ev) { // vessel cargo pump trip pauses the discharge for a while
  const id = 'EX-' + seq('EX', EXCEPTIONS, /^EX-(\d+)$/);
  tr.state = 'Paused'; tr.flow = 0; tr.pauses.push([s, null, 'Vessel cargo pump trip (vessel side)']); tr.resumeAt = s + between(r, 20, 60, 5); tr.trip = id;
  EXCEPTIONS.unshift({ id, sev: 'attention', term: tr.term, asset: tr.vessel, what: 'Vessel cargo pump trip — transfer paused', since: s, op: tr.id, owner: `Loading master · ${tr.berth}`, status: 'Open', ack: null, res: null, gen: true });
  mark(tr); ev.push(`${tr.vessel} cargo pump tripped · ${tr.id} paused.`);
}
export function bayFault(t, s, r, ev) { // a loading arm fault isolates one gantry bay for a while
  const out = new Set(EXCEPTIONS.filter(e => e.term === t.id && e.status !== 'Resolved' && /Gantry bay/.test(e.asset)).map(e => e.asset));
  const bay = 1 + Math.floor(r() * t.truck); if (out.has('Gantry bay ' + bay)) return;
  const e = { id: 'EX-' + seq('EX', EXCEPTIONS, /^EX-(\d+)$/), sev: 'attention', term: t.id, asset: 'Gantry bay ' + bay, what: 'Loading arm fault — bay isolated', since: s, op: 'Truck loading continues on the remaining bays', owner: 'Maintenance technician on call', status: 'Open', ack: null, res: null, gen: true };
  EXCEPTIONS.unshift(e); ev.push(`${t.name} gantry bay ${bay} out of service · loading arm repair.`);
  QUEUE.push({ at: s + between(r, 30, 120, 5), run: at => { if (e.status === 'Resolved') return; e.status = 'Resolved'; e.ack = e.ack || { by: 'Maintenance technician', at: s + 5 }; e.res = { by: 'Maintenance technician', at, note: 'Loading arm repaired; bay returned to service.' }; } });
}
// ── Maintenance: work orders that take tanks and pumps out of service ───
// Planned once per run (seeded from the run, so every device has the same plan): one or two tanks per larger terminal,
// some already drained and under inspection, the rest planned over the next days, and one to three pump work orders in
// sequence (never two pumps out at once). The story's PLM T-15 inspection and P-03 seal replacement are work orders too.
export const TANK_DRAINED = ['Internal inspection (API 653)', 'Floor scan and coating repair', 'Internal inspection and sludge removal'];
export const TANK_SCOPES = ['Roof seal replacement', 'Radar gauge and high-level switch proof test', 'Shell nozzle and valve overhaul', 'External inspection and CP survey'];
export const PUMP_SCOPES = ['Mechanical seal replacement', 'Bearing replacement and alignment', 'Vibration analysis and coupling check', 'Motor insulation test and overhaul', 'Impeller and wear-ring inspection'];
const woState = w => w.end <= NOW ? 'Completed' : w.start <= NOW ? 'In progress' : 'Planned';
export function planMaint() {
  const yy = ymd(REF).slice(0, 2);
  TERMINALS.forEach(t => {
    if (t.superhub) return;
    const r = R('wo|' + t.id), hour = m => grid(m, 60, t.tz); let n = 1000 + Math.floor(r() * 8000);
    const mk = (kind, asset, scope, start, end) => { n += 1 + Math.floor(r() * 37); const w = { id: `WO-${t.id}-${yy}-${n}`, term: t.id, kind, asset, scope, start, end }; w.state = woState(w); MAINT.push(w); return w; };
    // tanks: never one the story uses, and never the last two in service for a product
    const ref = new Set(), scan = o => (JSON.stringify(o).match(/T-\d\d/g) || []).forEach(x => ref.add(x));
    [TRANSFERS, BLENDS, SAMPLES, EXCEPTIONS].forEach(L => L.filter(x => x.term === t.id).forEach(scan)); if (SCHEDULE[t.id]) scan(SCHEDULE[t.id]);
    if (t.id === 'PLM') for (let i = 1; i <= 16; i++) ref.add('T-' + pad(i));
    const tankWO = (k, w) => { k.wo = w; if (w.state === 'In progress') Object.assign(k, { status: 'Out of service', reserved: 0 }); k.note = woNote(w); };
    let want = t.tanks.length >= 8 ? (r() < 0.5 ? 2 : 1) : t.tanks.length >= 5 ? (r() < 0.6 ? 1 : 0) : 0;
    if (t.id === 'PLM') { tankWO(tank('PLM', 'T-15'), mk('tank', 'T-15', 'Internal inspection (API 653)', -2880, 7200)); want--; }
    for (let i = 0; i < want; i++) {
      const ks = t.tanks.filter(k => k.kind === 'product' && k.status === 'Idle' && k.q === 'Released' && !k.alarm && !k.wo && !ref.has(k.id) && !busy(t, k.id) && t.tanks.filter(x => x.code === k.code && x.status !== 'Out of service' && !x.wo).length >= 3);
      const k = pick(r, ks); if (!k) break;
      if (i === 0 && r() < 0.6) { // drained and under inspection now
        const w = mk('tank', k.id, pick(r, TANK_DRAINED), hour(REF - between(r, 1440, 5760, 60)), hour(REF + between(r, 600, 5040, 60)));
        Object.assign(k, { vol: Math.round(k.heel * (0.15 + r() * 0.35)), batch: null, water: null }); tankWO(k, w);
      } else { const s0 = hour(REF + between(r, 360, 4320, 60)); tankWO(k, mk('tank', k.id, pick(r, TANK_SCOPES), s0, s0 + between(r, 480, 2160, 60))); }
    }
    // pumps: one at a time, a pump busy at the start of the run is planned for later
    const np = pumpCount(t), inUse = id => TRANSFERS.some(tr => tr.term === t.id && tr.active && tr.pump === id), fixed = [];
    if (t.id === 'PLM') fixed.push(mk('pump', 'P-03', 'Mechanical seal replacement', 1740, 2100));
    let cur = REF - between(r, 360, 1800, 60);
    for (let i = 0, m = 1 + Math.floor(r() * 3); i < m; i++) { // a different pump each time
      const left = Array.from({ length: np }, (_, k) => 'P-0' + (k + 1)).filter(id => !fixed.some(f => f.asset === id)); if (!left.length) break;
      const p = pick(r, left), d = between(r, 240, 960, 60);
      let s0 = hour(cur); if (s0 <= REF && inUse(p)) s0 = hour(REF + between(r, 180, 720, 60));
      fixed.forEach(f => { if (s0 < f.end + 120 && s0 + d > f.start - 120) s0 = hour(f.end + 240); });
      fixed.push(mk('pump', p, pick(r, PUMP_SCOPES), s0, s0 + d)); cur = s0 + d + between(r, 240, 1440, 60);
    }
  });
}
// slot boundary: work orders start when their equipment is free and hand it back when done
export function stepMaint(s, ev) {
  MAINT.forEach(w => {
    const t = term(w.term), k = w.kind === 'tank' ? t.tanks.find(x => x.id === w.asset) : null;
    if (w.state === 'Planned' && w.start <= s) {
      if (k && (k.status !== 'Idle' || busy(t, k.id))) return; // isolation waits until the tank's last movement ends
      if (s > w.start) { const d = w.end - w.start; if (w.planned0 == null) w.planned0 = w.start; w.start = s; w.end = s + d; }
      w.state = 'In progress';
      if (k) { k.status = 'Out of service'; k.wo = w; k.reserved = 0; }
      else TRANSFERS.forEach(tr => { if (tr.term === t.id && tr.pump === w.asset && !tr.ext && (tr.active || tr.state === 'Scheduled')) tr.pump = dutyPump(t, w.asset); }); // duty changed over to a pump in service
      ev.push(`${t.name} ${w.asset} out of service · ${w.id} ${w.scope.toLowerCase()}.`);
    }
    if (w.state === 'In progress' && w.end <= s) {
      w.state = 'Completed';
      if (k && k.status === 'Out of service') k.status = 'Idle';
      ev.push(`${t.name} ${w.asset} back in service · ${w.id} completed.`);
    }
    if (k && w.state !== 'In progress') { const nx = MAINT.filter(x => x.term === w.term && x.asset === w.asset && x.state !== 'Completed').sort((a, b) => a.start - b.start)[0]; k.wo = nx || null; if (nx) k.note = woNote(nx); else if (k.wo == null && /^WO-/.test(k.note || '')) delete k.note; }
    else if (k) k.note = woNote(w);
  });
}

// story alarms that clear on their own: swell at Biak eases, the Sambu meter comes back
export const CLEARS = [
  ['EX-3107', REF + 300, 'D. Rumbewas', 'Swell below berthing limit; Berth 1 reopened.'],
  ['EX-3117', REF + 200, 'Control room · SMB', 'FM-02 communication restored; metered flow available again.', () => { const tr = TRANSFERS.find(x => x.id === 'TRF-SMB-26-0144'); if (tr && tr.meterLost != null) { delete tr.meterLost; tr.flow0 = tr.lastFlow; } }],
];
export const prune = (a, old) => { for (let i = a.length - 1; i >= 0; i--) if (old(a[i])) a.splice(i, 1); };

// Modelled sea-state windows align with the five-minute slots. Pausing an
// existing receipt never changes its nomination, meter reading or tank balance.
function applySeaState(tr, s, ev) {
  if (tr.ext || !tr.vessel || !tr.berth || tr.state === 'Completed') return;
  if (tr.state === 'Scheduled') {
    const blocked = closureAt(tr.term, Math.max(s, tr.start));
    if (blocked) {
      tr.bookedStart ??= tr.start;
      tr.start = blocked.to;
      ev.push(`${tr.vessel} held for weather until ${tm(blocked.to, term(tr.term).tz)}.`);
    }
    return;
  }
  const shut = closureAt(tr.term, s);
  if (!shut) return;
  if (tr.state === 'In progress') {
    tr.state = 'Paused';
    tr.pauses.push([s, null, 'Weather closure · ' + shut.reason]);
    tr.flow = 0;
    tr.resumeAt = shut.to;
    mark(tr);
    derive(tr);
    ev.push(`${tr.vessel} paused for weather until ${tm(shut.to, term(tr.term).tz)}.`);
  } else if (tr.state === 'Paused' && tr.resumeAt != null) {
    tr.resumeAt = Math.max(tr.resumeAt, shut.to);
  }
}

// slot boundary: follow-ups, quality, alarms and new activity
export function generate(s, ev) {
  QUEUE.sort((a, b) => a.at - b.at); while (QUEUE.length && QUEUE[0].at <= s) QUEUE.shift().run(s);
  stepMaint(s, ev);
  CLEARS.forEach(([id, at, by, note, fix]) => { const e = EXCEPTIONS.find(x => x.id === id); if (e && e.status !== 'Resolved' && s >= at) { e.status = 'Resolved'; e.ack = e.ack || { by, at }; e.res = { by, at: s, note }; if (fix) fix(); } });
  TRANSFERS.forEach(tr => {
    if (tr.ext) return; // superhub records are run by the superhub
    if (tr.state === 'Delayed') { // waits while its cause is open, then berths
      if (EXCEPTIONS.some(e => e.status !== 'Resolved' && e.op.includes(tr.id))) { if (tr.start < s + 30) tr.start = Math.ceil(s / 15) * 15 + 60; }
      else { tr.state = 'Scheduled'; tr.start = Math.max(tr.start, Math.ceil(s / 15) * 15 + 60); ev.push(`${tr.vessel} cleared to berth at ${term(tr.term).name} · discharge from ${tm(tr.start, term(tr.term).tz)}.`); }
    }
    if (tr.state === 'Paused' && tr.resumeAt == null) tr.resumeAt = Math.max(s + 30, (tr.pauses.find(p => p[1] == null) || [s])[0] + between(R('rs' + tr.id), 150, 300, 5));
    applySeaState(tr, s, ev);
    if (tr.marine && tr.state === 'In progress' && tr.meterLost == null) { const r = R(`trip|${tr.id}|${s}`); if (r() < 0.004) trip(tr, s, r, ev); }
  });
  // a ship due alongside in the next slot waits at anchorage while another ship still occupies its berth (a berth conflict on
  // the ship schedule until then): its start moves to after clearance following the other ship's expected completion
  TRANSFERS.forEach(tr => {
    if (tr.ext || tr.state !== 'Scheduled' || !tr.berth || !tr.vessel || tr.start > s + SLOT) return;
    const block = berthBlocker(tr, TRANSFERS, s, berthClosures(tr.term)); if (!block) return;
    const { tr: occ, end } = block;
    const t = term(tr.term); if (tr.heldBy !== occ.id) ev.push(`${tr.vessel} holding at anchorage · ${tr.berth} at ${t.name} occupied by ${occ.vessel} until about ${tm(end, t.tz)}.`);
    tr.heldBy = occ.id; tr.start = Math.max(s + 2 * SLOT, Math.ceil(block.free / SLOT) * SLOT);
  });
  SAMPLES.forEach(smp => {
    if (smp.decision !== 'Pending') return;
    if (smp.status === 'Pending') { if (smp.resAt == null) smp.resAt = Math.max(smp.at + 120, REF + between(R('ra' + smp.id), 20, 240, 5)); if (s >= smp.resAt) results(smp, s, ev); }
    else if ((smp.status === 'Passed' || smp.status === 'Failed') && s >= (smp.decAt ?? 0)) decide(smp, s, ev);
  });
  TERMINALS.forEach(t => {
    if (t.superhub) return; // the superhub generates its own activity below
    const r = R(`${t.id}|${s}`), running = f => TRANSFERS.filter(x => x.term === t.id && x.active && f(x)).length;
    (t.marine || []).forEach(berth => { // one vessel alongside and up to two more waiting at every berth
      if (EXCEPTIONS.some(e => e.term === t.id && e.status !== 'Resolved' && e.asset === berth)) return; // berth closed
      const on = TRANSFERS.filter(x => x.term === t.id && x.berth === berth && LIVE.includes(x.state));
      if (on.length < 3 && r() < [0.75, 0.4, 0.2][on.length]) genVessel(t, s, r, berth, on.length ? Math.max(...on.map(x => x.etaMin || x.start + 480)) + BERTH_CLEAR : s);
    });
    if (t.truck) for (let i = 0; i < 3; i++) if (running(x => x.node === 'gantry') < (t.busy ?? t.truck) && r() < 0.85) genTruck(t, s, r); // bays loading round the clock, as many as the storage supports
    if (t.hydrant && running(x => x.node === 'hydrant') < (t.tanks.length >= 7 ? 3 : 2) && r() < 0.75) genFeed(t, s, r, 'hydrant');
    if (t.pipeOut && running(x => x.node === 'pipeout') < 2 && r() < 0.75) genFeed(t, s, r, 'pipeout');
    if (t.pipeIn) { const type = /^Road/.test(t.pipeIn) ? 'Road receipt' : 'Pipeline receipt'; if (running(x => x.type === type && !['FAME', 'HEFA'].includes(x.code)) < (t.tanks.length >= 7 ? 3 : 2) && r() < 0.6) genInflow(t, s, r, type, false); }
    ['FAME', 'HEFA'].forEach(c => { if (t.tanks.some(k => k.code === c) && running(x => x.type === 'Road receipt' && x.code === c) < 2 && r() < 0.6) genInflow(t, s, r, 'Road receipt', c); });
    if (t.blend && r() < 0.7) genBlend(t, s, r, ev);
    if (t.truck && r() < 0.003) bayFault(t, s, r, ev);
  });
  HUB.generate(s, ev);
  prune(TRANSFERS, x => x.state === 'Completed' && x.end < s - 2880);
  prune(BLENDS, x => x.state === 'Released' && x.end != null && x.end < s - 4320);
  prune(SAMPLES, x => x.decision !== 'Pending' && x.at < s - 4320);
  prune(EXCEPTIONS, x => x.status === 'Resolved' && x.res && x.res.at < s - 1440);
}

// product movement between NOW and `to` (both inside one slot)
export function advance(to, ev) {
  const from = NOW, slot = Math.floor(from / SLOT + 1e-9) * SLOT;
  BLENDS.forEach(b => {
    if (b.state === 'Scheduled' && b.start != null && b.start <= to) { b.state = 'In progress'; b.comps.forEach(c => { c.done = 0; c.flow = Math.round(b.rate * c.qty / b.target); }); ev.push(`${b.id} started into ${b.dst}.`); }
    if (b.state === 'In progress' && !TRANSFERS.some(tr => tr.id === b.id)) blendTransfer(b);
  });
  TRANSFERS.forEach(tr => {
    if (tr.ext) return;
    if (from === REF || (tr.state === 'Scheduled' && tr.start <= to)) applySeaState(tr, from, ev);
    if (tr.state === 'Scheduled' && tr.start <= to) begin(tr, ev);
    if (tr.state === 'Paused' && tr.resumeAt != null && tr.resumeAt <= to) {
      const p = tr.pauses.find(x => x[1] == null), at = tr.resumeAt; if (p) p[1] = at;
      tr.state = 'In progress'; tr.resumedAt = at; tr.resumeAt = null;
      if (tr.meterLost != null) tr.flow = null;
      else tr.flow0 = tr.flow0 || Math.round(tr.avgRate) || Math.round(tr.planned / 10);
      mark(tr);
      const e = tr.trip && EXCEPTIONS.find(x => x.id === tr.trip);
      if (e) { e.status = 'Resolved'; e.what = `Vessel cargo pump trip — transfer paused ${Math.round(at - e.since)} min`; e.ack = e.ack || { by: e.owner.split(' · ')[0], at: e.since + 5 }; e.res = { by: e.owner.split(' · ')[0], at, note: `Vessel pump restarted; transfer resumed ${tm(at, term(tr.term).tz)}.` }; }
      ev.push(`${tr.id} resumed${tr.vessel ? ' · ' + tr.vessel : ''}.`);
    }
    if (tr.state !== 'In progress') return;
    if (tr.node === 'gantry') {
      const before = tr.qty || 0, end = advanceGantry(tr, from, to);
      postMovement(tr, from, end ?? to, tr.qty - before, srcsOf(tr));
      if (end != null) settle(tr, end, ev);
      return;
    }
    // flow holds for the whole slot, so the result does not depend on how often the page ticks
    if (tr.flow0) tr.flow = Math.round(tr.flow0 * wave(tr.id, slot, 0.012));
    if (tr.press != null) { if (tr.press0 == null) tr.press0 = tr.press; tr.press = +(tr.press0 * wave(tr.id + 'p', slot, 0.02)).toFixed(1); }
    const rate = tr.flow != null ? tr.flow : tr.lastFlow; // meter offline: progress from tank gauging
    const t0 = Math.max(from, tr.start, tr.resumedAt ?? -Infinity), mins = to - t0;
    if (!(rate > 0) || mins <= 0) return;
    const t = term(tr.term), dst = t.tanks.find(k => k.id === tr.dst);
    let q = Math.min(rate * mins / 60, tr.planned - tr.qty);
    const roomLeft = dst ? Math.max(0, dst.moc - 50 - dst.vol) : Infinity;
    const capacityStop = q > roomLeft;
    q = Math.min(q, roomLeft);
    if (q > 0) {
      postMovement(tr, t0, t0 + q / rate * 60, q, srcsOf(tr));
      tr.qty += q; tr.recv = tr.truck ? Math.floor(tr.qty / tr.truck + 1e-9) * tr.truck : Math.round(tr.qty);
      if (dst) dst.vol += q;
      srcsOf(tr).forEach(([sid, sh]) => { const k = t.tanks.find(x => x.id === sid); if (k) k.vol -= q * sh; });
      const b = BLENDS.find(x => x.id === tr.id);
      if (b) { const fs = b.comps.reduce((a, c) => a + (c.flow || 0), 0) || 1; b.comps.forEach(c => { c.done = Math.min(c.qty, (c.done || 0) + q * (c.flow || 0) / fs); }); }
    }
    if (capacityStop || tr.qty >= tr.planned - 1e-6) settle(tr, t0 + Math.max(0, q) / rate * 60, ev);
  });
  HUB.advance(from, to, ev);
  setNow(to);
  if (LATE.captureMarine) {
    const finished = new Set(TRANSFERS.filter(x => x.vessel && !x.ext && x.state === 'Completed' &&
      ((x.charter?.stopAt ?? x.end + (x.charter?.afterTransferMinutes ?? 0)) > from) &&
      ((x.charter?.stopAt ?? x.end + (x.charter?.afterTransferMinutes ?? 0)) <= to)).map(x => x.term));
    for (const tid of finished) LATE.captureMarine(tid);
  }
  TRANSFERS.forEach(tr => { if (tr.active && !tr.ext) mark(tr); derive(tr); if (tr.node === "gantry") syncGantry(tr, to); });
  TERMINALS.forEach(t => t.tanks.forEach(k => { k.temp = +(k.temp0 - diurnal(REF) + diurnal(NOW)).toFixed(1); }));
}
// Moves the network forward to the real clock. Returns events worth telling the operator about.
export function tick(to = Date.now() / 60000 - BASE) {
  const ev = [];
  while (NOW < to) {
    const edge = (Math.floor(NOW / SLOT + 1e-9) + 1) * SLOT, next = Math.min(to, edge);
    advance(next, ev);
    if (next === edge) generate(edge, ev);
  }
  setSnapshot(`${day(NOW, 'WIB', true)} · ${hhmm(NOW)} WIB`);
  return ev;
}
// run identity: story vessels get this run's names and voyages, record ids move on, and batch and sample codes carry
// the run's own date, so no two runs read alike (every device still sees the same run at the same moment)
export const FLEET = ['MT Bahari Nusantara', 'MT Cakra Samudra', 'MT Dewi Lautan', 'MT Elang Bahari', 'MT Fajar Kencana', 'MT Gema Samudra', 'MT Harapan Jaya', 'MT Intan Pertiwi', 'MT Jaladri Mas', 'MT Kartika Bahari', 'MT Lestari Abadi', 'MT Mega Samudra', 'MT Nirwana Laut', 'MT Ombak Biru', 'MT Pusaka Nusa', 'MT Ratu Selat', 'MT Sakti Bahari', 'MT Tanjung Mas', 'MT Ufuk Timur', 'MT Wahana Laut', 'MT Arta Samudra', 'MT Bima Sakti', 'MT Candra Kirana', 'MT Dharma Bahari', 'MT Embun Pagi', 'MT Garuda Laut', 'MT Hasta Karya', 'MT Indah Kencana', 'MT Jala Pratama', 'MT Kusuma Bahari', 'MT Laksana Jaya', 'MT Merak Laut', 'MT Nusa Indah', 'MT Pandu Samudra', 'MT Rajawali Bahari', 'MT Selat Mas', 'MT Teratai Biru', 'MT Wijaya Kusuma', 'MT Anggrek Timur', 'MT Bunga Laut'];
{ const rr = rng(hash('id|' + ANCHOR)), d0 = local(REF, 'WIB'), yy = pad(d0.getUTCFullYear() % 100), mm = pad(d0.getUTCMonth() + 1), dd = pad(d0.getUTCDate());
  const pm = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1, 1)), ym0 = pad(pm.getUTCFullYear() % 100) + pad(pm.getUTCMonth() + 1);
  const offT = 40 + Math.floor(rr() * 3000), offE = 10 + Math.floor(rr() * 600), names = new Map(), pool = FLEET.slice().sort(() => rr() - 0.5);
  const seen = new Set(); const scan = o => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); Object.values(o).forEach(v => { if (typeof v === 'string') (v.match(/MT [A-Z][a-z]+ [A-Z][a-z]+/g) || []).forEach(n => { if (!names.has(n)) names.set(n, pool[names.size % pool.length]); }); else scan(v); }); };
  const stories = [TRANSFERS, EXCEPTIONS, BLENDS, SAMPLES, TRACE, SCHEDULE, LOG]; stories.forEach(scan);
  const voy = new Map(); TRANSFERS.forEach(tr => { if (tr.voyage && !voy.has(tr.voyage)) voy.set(tr.voyage, 'V.' + String(1000 + Math.floor(rr() * 8999))); });
  const fix = v => v
    .replace(/MT [A-Z][a-z]+ [A-Z][a-z]+/g, n => names.get(n) || n)
    .replace(/V\.\d{4}/g, x => voy.get(x) || x)
    .replace(/TRF-([A-Z]{3})-\d\d-(\d{4})/g, (_, a, n) => `TRF-${a}-${yy}-${String(100 + (+n + offT) % 9800).padStart(4, '0')}`)
    .replace(/EX-(\d{4})/g, (_, n) => `EX-${+n + offE}`)
    .replace(/S-([A-Z]{3})-\d{6}-/g, (_, a) => `S-${a}-${yy}${mm}${dd}-`)
    .replace(/-2610-/g, `-${yy}${mm}-`).replace(/-2609-/g, `-${ym0}-`);
  const done = new Set(); const walk = o => { if (!o || typeof o !== 'object' || done.has(o)) return; done.add(o);
    if (Array.isArray(o)) { o.forEach((v, i) => { if (typeof v === 'string') o[i] = fix(v); else walk(v); }); return; }
    Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string') o[k] = fix(v); else if (typeof v !== 'function') walk(v); }); };
  stories.forEach(walk); CLEARS.forEach(c => { c[0] = fix(c[0]); if (typeof c[3] === 'string') c[3] = fix(c[3]); });
  TERMINALS.forEach(t => { if (!t.superhub) t.tanks.forEach(k => { if (k.batch) k.batch = fix(k.batch); if (k.activity) k.activity.ref = fix(k.activity.ref); }); });
  Object.keys(TRACE).forEach(k => { const nk = fix(k); if (nk !== k) { TRACE[nk] = TRACE[k]; delete TRACE[k]; } });
}
// the lubricant superhub: its own plant model and simulation, sharing the run's clock, random keys and records
export const HUB = SH.createSuperhub({
  REF, SLOT, BASE, now: () => NOW, R, between, pick, rng, hash, tm, hhmm, day, dur, fmt, ymd, seq,
  term, tank, prod, stock, room, spare, recipeFor, srcsOf, derive, mark, add, takeSample,
  TERMINALS, TRANSFERS, BLENDS, SAMPLES, EXCEPTIONS, TRACE, QUEUE, LOG,
});
LATE.HUB = HUB;
TERMINALS.forEach(t => t.tanks.forEach(k => { k.temp0 = k.temp; }));
planMaint(); // this run's maintenance plan, before the clock catches up
TRANSFERS.filter(tr => tr.node === 'gantry').forEach(tr => syncGantry(tr, NOW));
openBooks(TERMINALS, TRANSFERS, srcsOf);
tick(); // catch up from the reference moment to the real clock
