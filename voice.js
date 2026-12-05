// Voice assistant: understands a question (voice-nlu.js) and answers it from the live modules. No network, no language model.
//   interpret(text, D, mods, state) → { intent, entities, say, show, actions, chips, offer, state }
// `say` is what is spoken (rough figures, local times in words), `show` the on-screen text with the exact figures. `actions`
// are neutral descriptors each host maps to its own navigation (console go(), app router, wall views). `state` carries the
// conversation: the last question, an offer waiting for yes or no, and more detail for "tell me more".
// mods: { W: sim/world.js, P: sim/perf.js (optional; loaded lazily by the page), I: insights.js (optional), model, surface }
import { parse, pickAlternative, buildLexicon, NLU } from './voice-nlu.js?v=2';
export { pickAlternative, buildLexicon };

// ── speaking ──────────────────────────────────────────────────────────────
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const words99 = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
// how a sentence should be read aloud: units and codes in words
export function speakable(s) {
  return String(s)
    .replace(/\bT-0?(\d{1,2})\b/g, (_, n) => 'tank ' + words99(+n))
    .replace(/\bRON (\d{2})\b/g, (_, n) => 'RON ' + words99(+n))
    .replace(/\bB100\b/g, 'B one hundred').replace(/\bB(\d{1,2})\b/g, (_, n) => 'B ' + words99(+n))
    .replace(/\s*\(([^)]*)\)/g, ', $1,').replace(/,\s*([.,;:!?])/g, '$1')
    .replace(/\bJet A-1\b/gi, 'Jet A one').replace(/\bJ53\b/g, 'J fifty-three')
    .replace(/CO₂e|CO2e/g, 'CO2 equivalent').replace(/CO₂/g, 'CO2')
    .replace(/\bper kL\b/g, 'per kilolitre').replace(/(\d)\s?kL\/h\b/g, '$1 kilolitres an hour').replace(/(\d)\s?kL\b/g, '$1 kilolitres').replace(/\bkL\b/g, 'kilolitres')
    .replace(/(\d)\s?MWh\b/g, '$1 megawatt hours').replace(/(\d)\s?MW\b/g, '$1 megawatts').replace(/(\d)\s?kWh\b/g, '$1 kilowatt hours')
    .replace(/(\d)\s?t\/h\b/g, '$1 tonnes an hour').replace(/(\d)\s?kn\b/g, '$1 knots').replace(/(\d)\s?m\b/g, '$1 metres')
    .replace(/US\$\s?(\d[\d,]*(?:\.\d+)?)\s?(million|thousand|billion)?/g, (_, n, u) => n + (u ? ' ' + u : '') + ' dollars').replace(/\bRp\s?([\d.,]+)/g, '$1 rupiah')
    .replace(/(\d)\s?%/g, '$1 percent').replace(/\bh\b/g, 'hours').replace(/·/g, ',').replace(/\s+/g, ' ').trim();
}
// split into sentence-sized pieces for the speech engine
export const sentences = s => String(s).match(/[^.!?]+[.!?]*/g)?.map(x => x.trim()).filter(Boolean) || [];

// rough figures for the voice; exact ones for the screen
export function rough(n) {
  if (n == null || !isFinite(n)) return null; const a = Math.abs(n), s = n < 0 ? 'minus ' : '';
  if (a >= 1e9) return s + trim1(a / 1e9) + ' billion';
  if (a >= 1e6) return s + trim1(a / 1e6) + ' million';
  if (a >= 10000) return s + Math.round(a / 1000) + ' thousand';
  if (a >= 1000) return s + (Math.round(a / 100) * 100).toLocaleString('en-US');
  if (a >= 100) return s + Math.round(a / 10) * 10;
  if (a >= 10) return s + Math.round(a);
  return s + trim1(a);
}
const trim1 = v => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const ex = (D, n, dp = 0) => D.fmt(n, dp);
const money = (D, usd, exact) => exact ? 'US$' + (Math.abs(usd) >= 1e6 ? (usd / 1e6).toFixed(2) + ' million' : D.fmt(usd)) : 'US$' + rough(usd);
const pcT = v => (v * 100).toFixed(1) + ' %', pcS = v => Math.round(v * 100) + ' %';
const plural = (n, a, b) => `${n} ${n === 1 ? a : b || a + 's'}`;
const nWord = n => n < 20 ? ONES[n] : String(n);
const list = xs => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
// a time in the terminal's zone, said the way people say it
export function spokenTime(D, min, tz = 'WIB') {
  const cm = D.clockMin(min, tz), d = Math.floor((min - D.dayStart(0, tz)) / 1440), h = Math.floor(cm / 60), m = Math.floor(cm % 60);
  const h12 = h % 12 || 12, hm = m ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}`;
  const part = h < 5 ? 'at night' : h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : h < 21 ? 'in the evening' : 'at night';
  if (d === 0) return h >= 21 || (h >= 17 && cm > D.clockMin(D.NOW, tz)) && h >= 18 ? `${hm} tonight` : `${hm} ${h < 12 ? 'this morning' : h < 17 ? 'this afternoon' : 'this evening'}`;
  if (d === 1) return `${hm} tomorrow ${part === 'at night' ? 'night' : part.replace('in the ', '')}`;
  if (d === -1) return `${hm} yesterday ${part.replace('in the ', '').replace('at ', '')}`;
  return `${hm} ${part}, ${D.tm(min, tz, { date: true, tz: false }).replace(/ \d\d:\d\d$/, '')}`;
}
const textTime = (D, min, tz) => D.tm(min, tz, { date: Math.floor((min - D.dayStart(0, tz)) / 1440) !== 0 });
const hoursSay = h => h < 1.5 ? 'about an hour' : h < 36 ? `about ${Math.round(h)} hours` : `about ${trim1(h / 24)} days`;
const daysSay = d => d < 1 ? `${hoursSay(d * 24)}` : d < 1.5 ? 'about a day' : `about ${trim1(d)} days`;

// ── names ─────────────────────────────────────────────────────────────────
const tName = t => t.superhub ? 'the superhub' : t.short.replace(/^(IT|FT|AFT)\s+/, '');
const tShow = t => t.short || t.name;
const pName = (D, code) => { const p = D.prod(code); return p ? p.label : code; };

// ── variety: the same answer is not phrased the same way every time ──────
let turn = 0;
const vary = (xs, k = 0) => xs[(turn + k) % xs.length];

// ── help and suggestions ──────────────────────────────────────────────────
export const EXAMPLES = [
  ['brief', 'Give me the network brief'], ['status', "How's Surabaya doing?"], ['fill', 'Which terminal is fullest?'], ['stock', 'How much RON 92 is in Jakarta?'],
  ['cover', 'How many days of B40 cover at Makassar?'], ['runout', 'What runs out first?'], ['ships', 'Which ships are alongside?'], ['arrivals', 'What ships arrive tonight?'],
  ['vessel', 'Where is the Kencana Samudra?'], ['whatif', 'What if the next ship to Surabaya is a day late?'], ['weather', "What's the weather at Biak?"], ['closures', 'Are any berths closed for weather?'],
  ['trucks', 'How many trucks has Boyolali loaded today?'], ['margin', 'Which terminal makes the best margin this month?'], ['energy', 'Energy use at Balongan this week'], ['co2', 'CO2 per kilolitre by terminal'],
  ['stations', 'Which fuel stations are running low?'], ['fx', "What's the dollar rate?"], ['price', 'Price of jet fuel'], ['quality', 'Any quality series drifting?'],
  ['equipment', 'Any pumps on watch?'], ['safety', 'Near misses this year'], ['report', 'Open the weekly report for Palembang'], ['open', 'Open tank 7 at Jakarta in 3D'],
  ['occupancy', 'How busy are the berths at Surabaya?'], ['losses', 'Losses and gains at Juanda'], ['value', "What's the stock worth?"], ['inflow', "What's coming into Jakarta right now?"],
];
const toks = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
export function suggest(text, n = 3, prefer = []) {
  const a = new Set(toks(text)); const sc = EXAMPLES.map(([i, q], k) => { const b = toks(q); let s = 0; b.forEach(w => { if (a.has(w)) s += 1; else for (const x of a) if (x.length > 3 && (w.startsWith(x.slice(0, 4)) || x.startsWith(w.slice(0, 4)))) { s += 0.5; break; } }); if (prefer.includes(i)) s += 1.5; return { q, s: s / Math.sqrt(b.length + 1) - k * 0.001 }; });
  return sc.sort((x, y) => y.s - x.s).slice(0, n).map(x => x.q);
}

// ── context: which terminals and products a question is about ────────────
// a question carries on from the last one only when it reads like a follow-up: "and diesel?", "what about Surabaya",
// "is it late", "why", or a very short question; a full new question starts afresh
export function isFollowUp(p, last) {
  if (!last) return false;
  const content = p.words.filter(w => !/^(TERM|PROD|VESSEL|NUM|the|a|an|and|what|about|how|is|are|it|at|in|of|for|please|then|so)$/.test(w));
  return p.intent === 'about' || /^(and|what about|how about|same for|also|then|but|now)\b/.test(p.norm) || /\b(it|its|there|that one|that terminal|that ship|same|them|this one)\b/.test(p.norm) || (content.length <= 1 && !p.terms.length && !p.vessels.length);
}
function scopeOf(D, p, last, follow) {
  const inherit = follow && last;
  const terms = (p.terms.length ? p.terms : inherit && !(p.mods.rank || p.mods.n) ? (last.terms || []) : []).map(id => D.term(id)).filter(Boolean);
  const prods = p.prods.length ? p.prods[0].codes : inherit ? last.prods || [] : [];
  const fam = p.prods[0] && p.prods[0].fam ? { gasoline: 'petrol', petrol: 'petrol', diesel: 'diesel', gasoil: 'diesel', jet: 'jet fuel', 'jet fuel': 'jet fuel', 'aviation fuel': 'jet fuel', kerosene: 'jet fuel' }[p.prods[0].said] || p.prods[0].said : null;
  return { terms, prods, said: fam || (inherit && !p.prods.length ? last.said : null) };
}
const NET = D => D.TERMINALS.filter(t => !t.superhub);

// ── time windows over daily histories ─────────────────────────────────────
function win(time) {
  if (!time) return { n: 1, label: 'today', say: 'today' };
  if (time.kind === 'yesterday') return { n: 1, off: 1, label: 'yesterday', say: 'yesterday' };
  if (time.kind === 'past') { const n = Math.max(1, Math.round(time.days || (time.hours || 24) / 24)); return n === 1 ? { n: 1, label: 'today', say: 'today' } : { n, label: /week/.test(time.phrase || '') && n === 7 ? 'this week' : `the last ${n} days`, say: /week/.test(time.phrase || '') && n === 7 ? 'this week' : `over the last ${n} days` }; }
  return { n: 1, label: 'today', say: 'today' };
}
const rowsIn = (rows, w) => rows.slice(rows.length - w.n - (w.off || 0), rows.length - (w.off || 0));
const sumK = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);

// ── metrics: one value per terminal, so any metric can be asked for one terminal, compared, ranked or counted ─────
// v(t, ctx) → number or null (does not apply). unit: how it reads. agg: how the network figure is formed.
function metrics(D, M) {
  const P = M.P, W = M.W;
  const hist = (t, w) => { if (t.superhub) return null; const r = rowsIn(D.dailyHistory(t, Math.max(30, w.n + (w.off || 0))), w); return r; };
  return {
    fill: { name: 'fill', pct: true, v: (t, c) => { const s = held(D, t, c.prods); return s.cap ? s.inv / s.cap : null; }, fmt: v => pcT(v), say: v => pcS(v) + ' full', agg: 'ratio', num: (t, c) => held(D, t, c.prods).inv, den: (t, c) => held(D, t, c.prods).cap, high: 'is the fullest', low: 'is the emptiest' },
    stock: { name: 'stock', v: (t, c) => held(D, t, c.prods).inv, fmt: v => ex(D, v) + ' kL', say: v => rough(v) + ' kL', agg: 'sum', high: 'holds the most', low: 'holds the least' },
    ullage: { name: 'room left', v: (t, c) => { const s = held(D, t, c.prods); return s.cap ? s.cap - s.inv : null; }, fmt: v => ex(D, v) + ' kL', say: v => rough(v) + ' kL of room', agg: 'sum', high: 'has the most room', low: 'has the least room' },
    capacity: { name: 'capacity', v: (t, c) => held(D, t, c.prods).cap || null, fmt: v => ex(D, v) + ' kL', say: v => rough(v) + ' kL', agg: 'sum', high: 'is the biggest', low: 'is the smallest' },
    cover: { name: 'cover', v: (t, c) => { if (t.superhub) return null; const r = D.stockCover(t).filter(x => !c.prods.length || c.prods.includes(x.code)).filter(x => !x.heldNow); return r.length ? Math.min(...r.map(x => x.days)) : null; }, fmt: v => v.toFixed(1) + ' days', say: v => daysSay(v), agg: 'min', high: 'has the most cover', low: 'has the least cover' },
    inflow: { name: 'flow in', v: (t, c) => D.networkFlow({ terms: [t.id], prods: c.prods }).inRate, fmt: v => ex(D, v) + ' kL/h', say: v => rough(v) + ' kL/h', agg: 'sum', high: 'is receiving the most', low: 'is receiving the least' },
    outflow: { name: 'flow out', v: (t, c) => D.networkFlow({ terms: [t.id], prods: c.prods }).outRate, fmt: v => ex(D, v) + ' kL/h', say: v => rough(v) + ' kL/h', agg: 'sum', high: 'is sending out the most', low: 'is sending out the least' },
    throughput: { name: 'throughput', v: (t, c) => { const r = hist(t, c.w); return r ? sumK(r, 'rec') + sumK(r, 'dis') : null; }, fmt: v => ex(D, v) + ' kL', say: v => rough(v) + ' kL', agg: 'sum', high: 'is the busiest', low: 'is the quietest', hist: true },
    trucks: { name: 'trucks loaded', v: (t, c) => { if (c.w.n === 1 && !c.w.off) { const g = D.gantryBoard(t); return g ? g.today : null; } const r = hist(t, c.w); return r && t.truck ? sumK(r, 'trucks') : null; }, fmt: v => ex(D, v) + ' trucks', say: v => rough(v) + ' trucks', agg: 'sum', high: 'loads the most trucks', low: 'loads the fewest trucks', hist: true },
    turnaround: { name: 'truck turnaround', v: t => { const p = D.truckPerformance(t); return p ? p.tat : null; }, fmt: v => v + ' min', say: v => v + ' minutes', agg: 'avg', high: 'has the slowest turnaround', low: 'has the quickest turnaround' },
    occupancy: { name: 'berth occupancy', pct: true, v: t => { const o = D.berthOccupancy(t); return o && !t.superhub ? o.pct : null; }, fmt: v => pcT(v), say: v => pcS(v), agg: 'avg', high: 'has the busiest berths', low: 'has the quietest berths' },
    demurrage: { name: 'demurrage', v: t => D.demurrage(t.id).reduce((a, d) => a + d.accrued, 0), fmt: v => money(D, v, true), say: v => money(D, v), agg: 'sum', high: 'is paying the most demurrage', low: 'is paying the least demurrage' },
    losses: { name: 'losses and gains', v: t => t.superhub ? null : D.lossGain(t).today, fmt: v => (v > 0 ? '+' : '') + v.toFixed(2) + ' %', say: v => `${v < 0 ? 'a loss of' : 'a gain of'} ${Math.abs(v).toFixed(2)} %`, agg: 'avg', high: 'shows the biggest gain', low: 'shows the biggest loss' },
    fees: P && { name: 'fees', v: (t, c) => sumK(moneyRows(P, t, c.w), 'fees'), fmt: v => money(D, v, true), say: v => money(D, v), agg: 'sum', high: 'earns the most fees', low: 'earns the least fees', hist: true },
    margin: P && { name: 'margin', v: (t, c) => sumK(moneyRows(P, t, c.w), 'margin'), fmt: v => money(D, v, true), say: v => money(D, v), agg: 'sum', high: 'makes the best margin', low: 'makes the weakest margin', hist: true },
    cost: P && { name: 'operating cost', v: (t, c) => sumK(moneyRows(P, t, c.w), 'opex') + sumK(moneyRows(P, t, c.w), 'energy'), fmt: v => money(D, v, true), say: v => money(D, v), agg: 'sum', high: 'costs the most to run', low: 'costs the least to run', hist: true },
    value: P && { name: 'stock value', v: (t, c) => { const s = P.stockValue(t); return c.prods.length ? s.rows.filter(r => c.prods.includes(r.code)).reduce((a, r) => a + r.usd, 0) : s.usd; }, fmt: v => money(D, v, true), say: v => money(D, v), agg: 'sum', high: 'holds the most valuable stock', low: 'holds the least valuable stock' },
    energy: P && { name: 'energy use', v: (t, c) => sumK(rowsIn(P.energyHistory(t, Math.max(30, c.w.n + (c.w.off || 0))), c.w), 'kwh') / 1000, fmt: v => ex(D, v, 1) + ' MWh', say: v => rough(v) + ' MWh', agg: 'sum', high: 'uses the most energy', low: 'uses the least energy', hist: true },
    co2: P && { name: 'CO₂e per kL', v: (t, c) => { const r = rowsIn(P.energyHistory(t, Math.max(30, c.w.n + (c.w.off || 0))), c.w), thr = sumK(r, 'thr'); return thr ? sumK(r, 'co2') * 1000 / thr : null; }, fmt: v => v.toFixed(2) + ' kg CO₂e per kL', say: v => 'about ' + trim1(v) + ' kilos of CO₂e for every kilolitre', agg: 'avg', high: 'has the highest emissions per kilolitre', low: 'has the lowest emissions per kilolitre', hist: true },
    stations: W && { name: 'stations running low', v: t => { const s = W.stationState && W.stationState(t.id); return s ? s.low : null; }, fmt: v => plural(v, 'station') + ' low', say: v => plural(v, 'station') + ' low', agg: 'sum', high: 'has the most stations running low', low: 'has the fewest stations running low' },
  };
}
// stock and capacity of the tanks holding the products asked about (components included), or of the whole terminal
const held = (D, t, prods) => { if (!prods || !prods.length) { const s = D.tsum(t); return { inv: s.inv, cap: s.cap }; } let inv = 0, cap = 0; t.tanks.forEach(k => { if (prods.includes(k.code)) { inv += D.stock(k).total; cap += k.moc; } }); return { inv, cap }; };
const moneyRows = (P, t, w) => rowsIn(P.moneyHistory(t, Math.max(30, w.n + (w.off || 0))), w);

// ── the answer ────────────────────────────────────────────────────────────
export function interpret(input, D, M = {}, state = {}) {
  turn = (state.turn || 0) + 1;
  const lex = M.lex || buildLexicon(D, M.W && M.W.voyages ? M.W.voyages().map(v => v.vessel) : []);
  const alts = Array.isArray(input) ? input : null;
  let p, heard = alts ? null : String(input || '');
  if (alts) { const best = pickAlternative(alts, lex, M.model || null); p = best ? best.p : parse('', lex, M.model || null); heard = best ? best.t : ''; }
  else p = parse(heard, lex, M.model || null);
  const last = state.last || null, out = { heard, intent: p.intent, conf: p.conf, entities: { terms: p.terms, prods: p.prods.map(x => x.codes), vessels: p.vessels, tank: p.tank, time: p.time, mods: p.mods }, say: '', show: '', actions: [], chips: [], offer: null, more: null };
  const done = o => { Object.assign(out, o); if (!out.show) out.show = out.say; if (out.offer && out.offer.say && out.say && !/\?\s*$/.test(out.say) && turn % 2 === 0) out.say += ' ' + out.offer.say; if (!out.chips.length) { const k = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(); out.chips = suggest(heard, 5, [out.intent]).filter(q => k(q) !== k(heard)).slice(0, 3); } out.state = { turn, last: out.keep === false ? last : out.ctx || last, offer: out.offer, more: out.more, surface: M.surface }; delete out.ctx; delete out.keep; return out; };
  if (!heard.trim()) return done({ intent: 'empty', say: "I didn't catch anything. Try again, or type your question.", keep: false });

  let intent = p.intent;
  // one-word replies to an offer or to more detail
  if (intent === 'yes') { if (state.offer && state.offer.ask) return interpret(state.offer.ask, D, M, { ...state, offer: null }); if (state.offer) return done({ intent: 'yes', say: state.offer.ack || vary(['Done.', 'Okay, there you go.', 'Sure.']), actions: state.offer.actions, keep: false }); return done({ say: "Sure, but I'm not sure what to. Ask me something about the network.", keep: false }); }
  if (intent === 'no') return done({ say: vary(['Okay.', 'No problem.', 'Alright.']), keep: false });
  if (intent === 'more') { if (state.more) return done({ intent: 'more', say: state.more.say, show: state.more.show || state.more.say, actions: state.more.actions || [], keep: false }); return done({ say: "That's all I have on that. Ask me something else.", keep: false }); }
  if (intent === 'cancel') return done({ say: '', show: 'Stopped.', actions: [{ type: 'hush' }], keep: false });
  if (intent === 'thanks') return done({ say: /terima|makasih/.test(p.norm) ? 'Sama-sama.' : vary(["You're welcome.", 'Any time.', 'Happy to help.']), keep: false });
  // "print it" after a report: the person asked, so the print dialog opens (never on its own)
  if (/^(print|print it|print that|print the report|print or save pdf|save (a |it as a )?pdf)$/.test(p.norm) && last && last.intent === 'report') return done({ intent: 'print', say: 'Opening the print dialog.', actions: [{ type: 'print' }], keep: false });
  if (intent === 'greet') { const h = Math.floor(D.clockMin(D.NOW, 'WIB') / 60), g = h < 11 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; return done({ say: /selamat|halo/.test(p.norm) ? `Selamat ${h < 11 ? 'pagi' : h < 15 ? 'siang' : 'sore'}. What can I check for you?` : `${g}. What would you like to know?`, keep: false }); }
  if (intent === 'who') return done({ say: "I'm the terminal assistant. I read the same live figures as these screens and answer out loud. I run in your browser, so nothing you say leaves it.", keep: false });
  if (intent === 'help') return done({ say: 'Ask about stock, cover, ships, trucks, weather, money, energy or quality, for one terminal or the whole network. You can compare, rank, or ask what if. For example:', show: 'Ask about stock, cover, ships, trucks, weather, money, energy or quality, for one terminal or the whole network. Compare ("Jakarta versus Surabaya"), rank ("top 3 busiest"), or ask what if ("what if the Kencana is a day late").', chips: ['Give me the network brief', 'What runs out first?', 'Which ships arrive tonight?'], keep: false });
  if (['next', 'prev', 'pause', 'resume'].includes(intent) && M.surface !== 'wall') return done({ say: 'That one is for the wall display. Open wall mode from the user menu, then ask again.', keep: false });
  if (['next', 'prev', 'pause', 'resume'].includes(intent)) return done({ say: { next: 'Next view.', prev: 'Going back.', pause: 'Holding this view.', resume: 'Carrying on.' }[intent], actions: [{ type: 'wall', cmd: intent }], keep: false });

  // entities: carry on from the last question
  // "why?" or "how come" on its own explains the last answer
  if (last && /^(why|how come|why is that|why so|why not|explain|what is causing that|whats behind that|what is behind that)$/.test(p.norm.replace(/'/g, ''))) { intent = last.intent; p.mods.why = true; p.intent = 'about'; p.conf = 1; }
  if (intent === 'about' || intent === 'unknown' && last && (p.terms.length || p.prods.length || p.vessels.length)) intent = last ? (last.intent === 'status' && p.prods.length && !p.terms.length ? 'stock' : last.intent) : p.vessels.length ? 'vessel' : p.terms.length ? 'status' : p.prods.length ? 'stock' : 'unknown';
  if (intent === 'brief' && p.terms.length === 1) intent = 'status';
  if (intent === 'late' && !p.vessels.length && last && last.vessel) p.vessels = [last.vessel];

  // not sure what was meant: say so, and offer the nearest questions
  const LOW = 0.34;
  if (intent === 'unknown' || (!p.rule && p.conf < LOW && !(p.terms.length && intent === 'status'))) {
    const near = suggest(heard, 3, p.scored ? p.scored.slice(0, 2).map(x => x.intent) : []);
    return done({ intent: 'unknown', say: vary(["Sorry, I didn't understand that.", "I'm not sure what you mean.", "I didn't get that one."]) + ' The closest questions I know are on screen.', show: `I didn't understand "${heard}". The closest questions I know:`, chips: near, keep: false });
  }
  if (!p.rule && p.second && p.conf < 0.5 && p.second.p > p.conf * 0.7 && intent !== 'about') {
    const a = EXAMPLES.find(e => e[0] === intent), b = EXAMPLES.find(e => e[0] === p.second.intent);
    if (a && b) return done({ intent: 'clarify', say: `Do you mean ${a[1].replace(/\?$/, '').toLowerCase()}, or ${b[1].replace(/\?$/, '').toLowerCase()}?`, chips: [a[1], b[1], 'Help'], keep: false });
  }
  // a name heard two ways
  const amb = p.ambiguous.find(a => a.kind === 'term');
  if (amb && intent !== 'brief') { const opts = amb.ids.slice(0, 3).map(id => D.term(id)).filter(Boolean); if (opts.length > 1) return done({ intent: 'clarify', say: `Which one: ${list(opts.map(tName).map((x, i) => i === opts.length - 1 ? 'or ' + x : x)).replace(' and or ', ' or ')}?`, chips: opts.map(t => heard.replace(new RegExp(amb.heard, 'i'), t.short)), keep: false }); }

  const vAmb = p.ambiguous.find(a => a.kind === 'vessel');
  if (vAmb && ['vessel', 'late', 'whatif'].includes(intent) && vAmb.ids.length > 1) { const opts = vAmb.ids.slice(0, 3); return done({ intent: 'clarify', say: `Which ship: ${opts.slice(0, -1).map(v => v.replace(/^MT /, 'the ')).join(', ')} or ${opts[opts.length - 1].replace(/^MT /, 'the ')}?`, chips: opts.map(v => intent === 'whatif' ? `What if ${v} is a day late?` : `Where is ${v}?`), keep: false }); }
  const S = scopeOf(D, p, last, isFollowUp(p, last));
  if (/\b(by|each|every|per|all) terminals?\b|\bacross terminals\b/.test(p.norm) && !S.terms.length && !p.mods.rank) p.mods.n = 6;
  const w = win(p.time), c = { prods: S.prods, w };
  const ctx = { intent, terms: S.terms.map(t => t.id), prods: S.prods, said: S.said, vessel: p.vessels[0] || (last && last.vessel) || null, tank: p.tank, time: p.time };
  const goTerm = (t, extra = {}) => ({ type: 'open', screen: 'terminal', term: t.id, ...extra });
  const offerOpen = (t, what) => ({ say: vary([`Want me to open ${what || tName(t)}?`, 'Shall I open it?', 'Want to see it?']), label: `Open ${t.short || t.name}`, actions: [goTerm(t)], ack: `Opening ${what || tName(t)}.` });
  const H = { D, M, p, S, c, w, ctx, last, heard, goTerm, offerOpen, state };

  switch (intent) {
    case 'status': return done(status(H));
    case 'brief': return done(brief(H));
    case 'runout': return done(runout(H));
    case 'ships': case 'arrivals': case 'vessel': case 'late': return done(ships(H, intent));
    case 'weather': case 'closures': return done(weatherA(H, intent));
    case 'fx': case 'price': return done(market(H, intent));
    case 'quality': case 'equipment': case 'alarms': case 'safety': return done(health(H, intent));
    case 'steam': return done(steam(H));
    case 'blends': return done(blends(H));
    case 'time': return done(timeA(H));
    case 'open': return done(openA(H));
    case 'whatif': return done(whatif(H));
    case 'report': return done(report(H));
    case 'stations': if (!p.mods.rank && !p.mods.compare && !p.mods.count && S.terms.length <= 1) return done(stations(H));
  }
  const MET = metrics(D, M), m = MET[intent];
  if (m === undefined || m === null) {
    if (MET[intent] === null) return done({ say: 'One moment, the money and energy figures are still loading. Ask me again in a second.', ctx, keep: false, retry: true });
    return done({ intent: 'unknown', say: "I can't answer that one yet. Here are questions I can.", chips: suggest(heard), keep: false });
  }
  return done(metricAnswer(H, intent, m, MET));
}

// ── generic metric answers: one terminal, compare, rank, count, threshold, trend, why ─────
function metricAnswer(H, key, m, MET) {
  const { D, p, S, c, w, ctx } = H, pl = S.prods.length ? ' of ' + (S.said || pName(D, S.prods[0])) : '';
  const when = m.hist ? ' ' + w.say : '';
  const pool = (S.terms.length > 1 ? S.terms : NET(D).concat(key === 'stock' || key === 'fill' || key === 'capacity' || key === 'ullage' || key === 'value' || key === 'energy' ? D.TERMINALS.filter(t => t.superhub) : [])).map(t => ({ t, v: safe(() => m.v(t, c)) })).filter(x => x.v != null && isFinite(x.v));
  const holds = t => !S.prods.length || t.tanks.some(k => S.prods.includes(k.code));
  // a product a terminal does not hold
  if (S.terms.length === 1 && S.prods.length && !holds(S.terms[0]) && ['stock', 'fill', 'cover', 'ullage', 'capacity', 'value'].includes(key)) {
    const t = S.terms[0], who = NET(D).filter(holds).slice(0, 3);
    return { say: `${cap1(tName(t))} doesn't hold ${S.said || pName(D, S.prods[0])}.${who.length ? ` ${list(who.map(tName))} ${who.length > 1 ? 'do' : 'does'}. Want ${tName(who[0])}?` : ''}`, chips: who.map(x => `${cap1(m.name)} of ${S.said || pName(D, S.prods[0])} at ${x.short}`), offer: who[0] ? { ask: `${m.name} of ${S.said || pName(D, S.prods[0])} at ${who[0].short}` } : null, ctx: { ...ctx, terms: who[0] ? [who[0].id] : [] } };
  }
  // count: "how many terminals are above 90 percent full"
  if (p.mods.count && p.mods.thr) {
    const thr = p.mods.thr, tv = m.pct || /full|percent/.test(p.norm) && key === 'fill' ? thr.v / 100 : thr.v, hit = pool.filter(x => thr.op === '>' ? x.v > tv : x.v < tv).sort((a, b) => thr.op === '>' ? b.v - a.v : a.v - b.v);
    const names = hit.length > 5 ? `. The ${thr.op === '>' ? 'highest' : 'lowest'} are ${list(hit.slice(0, 3).map(x => tName(x.t)))}` : hit.length ? ': ' + list(hit.map(x => tName(x.t))) : '';
    const s = `${hit.length ? cap1(nWord(hit.length)) : 'No'} terminal${hit.length === 1 ? ' is' : 's are'} ${thr.op === '>' ? 'above' : 'below'} ${thr.v}${key === 'fill' || thr.pct ? ' %' : ''}${key === 'fill' ? ' full' : ''}${names}.`;
    return { say: s, show: s + (hit.length ? '\n' + hit.map(x => `${tShow(x.t)}: ${m.fmt(x.v)}`).join('\n') : ''), ctx };
  }
  // threshold on one terminal: "is Jakarta above 80 percent full"
  if (p.mods.thr && S.terms.length === 1) {
    const t = S.terms[0], v = m.v(t, c), thr = p.mods.thr, tv = key === 'fill' || thr.pct ? thr.v / 100 : thr.v, yes = thr.op === '>' ? v > tv : v < tv;
    return { say: `${yes ? 'Yes' : 'No'}, ${tName(t)} is at ${m.say(v)}${pl}.`, show: `${yes ? 'Yes' : 'No'}. ${tShow(t)} ${m.name}${pl}: ${m.fmt(v)}`, ctx };
  }
  // rank: highest, lowest, top 3
  if (p.mods.rank || (p.mods.n && S.terms.length !== 1) || (!S.terms.length && /\bwhich\b|\bwhat terminal\b|\bwho\b/.test(p.norm))) {
    const low = p.mods.rank === 'min' || p.mods.rank === 'worst' && !['cost', 'demurrage', 'co2', 'turnaround'].includes(key) || /\b(emptiest|quietest|lowest|least|fewest|smallest|weakest|slowest)\b/.test(p.norm);
    const sorted = pool.slice().sort((a, b) => low ? a.v - b.v : b.v - a.v), n = Math.min(sorted.length, p.mods.n || 1);
    if (!sorted.length) return { say: `I don't have ${m.name} figures for those terminals.`, ctx };
    const top = sorted.slice(0, n), first = top[0].t;
    const say = n === 1 ? `${cap1(tName(first))} ${low ? m.low : m.high}${pl}${when}, at ${m.say(top[0].v)}.` + (sorted[1] ? ` Next is ${tName(sorted[1].t)} at ${m.say(sorted[1].v)}.` : '') : `The top ${n}${low ? ' from the bottom' : ''}${when}${n > 3 ? ', led by' : ':'} ${list(top.slice(0, 3).map(x => `${tName(x.t)} at ${m.say(x.v)}`))}.`;
    return { say, show: `${cap1(m.name)}${pl}${when}, ${low ? 'lowest' : 'highest'} first:\n` + sorted.slice(0, Math.max(n, 5)).map((x, i) => `${i + 1}. ${tShow(x.t)}: ${m.fmt(x.v)}`).join('\n'), offer: H.offerOpen(first), actions: [], ctx: { ...ctx, terms: [first.id] }, tour: top.map(x => x.t.id) };
  }
  // compare two or more terminals
  if (S.terms.length > 1) {
    const rows = S.terms.map(t => ({ t, v: safe(() => m.v(t, c)) })).filter(x => x.v != null);
    if (rows.length < 2) return { say: `I only have ${m.name} for ${rows.map(x => tName(x.t)).join('') || 'neither'} of those.`, ctx };
    const s = rows.slice().sort((a, b) => b.v - a.v), [a, b] = s, diff = a.v - b.v;
    const dtxt = m.pct ? `${Math.round(diff * 100)} points` : key === 'cover' ? daysSay(diff) : m.say(diff).replace(/ full$/, '');
    return { say: `${cap1(tName(a.t))} is higher, at ${m.say(a.v)}, against ${m.say(b.v)} at ${tName(b.t)}. That's ${dtxt} more.`, show: `${cap1(m.name)}${pl}${when}:\n` + s.map(x => `${tShow(x.t)}: ${m.fmt(x.v)}`).join('\n'), ctx };
  }
  // trend: this window against the one before
  if (p.mods.trend && m.hist && S.terms.length <= 1) {
    const n = Math.max(7, w.n), cur = { n, label: '' }, prev = { n, off: n }, ts = S.terms.length ? S.terms : NET(D);
    const a = ts.reduce((s, t) => s + (safe(() => m.v(t, { ...c, w: cur })) || 0), 0), b = ts.reduce((s, t) => s + (safe(() => m.v(t, { ...c, w: prev })) || 0), 0), ch = b ? (a - b) / Math.abs(b) : 0;
    const dir = Math.abs(ch) < 0.03 ? 'about flat' : ch > 0 ? `up ${Math.round(ch * 100)} %` : `down ${Math.round(-ch * 100)} %`;
    return { say: `${cap1(m.name)}${pl} ${S.terms.length ? 'at ' + tName(S.terms[0]) : 'across the network'} is ${dir} on the ${n} days before: ${m.say(a)} against ${m.say(b)}.`, show: `${cap1(m.name)}, last ${n} days: ${m.fmt(a)}\nThe ${n} days before: ${m.fmt(b)}`, ctx };
  }
  // one terminal, or the network
  const t = S.terms[0];
  if (t) {
    const v = safe(() => m.v(t, c));
    if (v == null) return { say: `${cap1(tName(t))} doesn't have ${m.name}${key === 'occupancy' ? ' — it has no berths' : key === 'trucks' || key === 'turnaround' ? ' — it has no truck gantry' : ''}.`, ctx };
    let say = `${cap1(tName(t))}${key === 'fill' ? ' is' : '\'s'} ${key === 'fill' ? m.say(v) : `${m.name}${pl}${when} is ${m.say(v)}`}${key === 'fill' && pl ? pl.replace(' of ', ' for ') : ''}.`;
    if (key === 'stock') say = `${cap1(tName(t))} has ${m.say(v)}${pl}${pl ? '' : ' in its tanks'}.`;
    if (key === 'ullage') say = `${cap1(tName(t))} can take about ${rough(v)} kilolitres more${pl}.`;
    if (key === 'cover') { const r = D.stockCover(t).filter(x => !S.prods.length || S.prods.includes(x.code)).filter(x => !x.heldNow).sort((a, b) => a.days - b.days)[0]; say = S.prods.length ? `${cap1(tName(t))} has ${daysSay(v)} of ${pName(D, r.code)}.` : `The tightest product at ${tName(t)} is ${pName(D, r.code)}, with ${daysSay(v)} of cover.`; }
    if (key === 'co2') say = `${cap1(tName(t))} puts out ${m.say(v)}${when}.`;
    if (key === 'losses') say = `${cap1(tName(t))} shows ${m.say(v)} today, book against physical.`;
    if (key === 'trucks') say = `${cap1(tName(t))} has loaded ${m.say(v)} ${w.say}.`;
    if (key === 'inflow' || key === 'outflow') say = v ? `${cap1(tName(t))} is ${key === 'inflow' ? 'receiving' : 'sending out'} about ${rough(v)} kilolitres an hour${pl} right now.` : `Nothing is ${key === 'inflow' ? 'coming into' : 'going out of'} ${tName(t)}${pl} right now.`;
    if (key === 'stock' && p.tank) { const k = t.tanks.find(x => x.id === p.tank); if (k) { say = `${p.tank} at ${tName(t)} holds ${rough(k.vol)} kL of ${pName(D, k.code)}, ${pcS(k.vol / k.moc)} full.`; return { say, show: `${t.short} ${k.id}: ${ex(D, k.vol)} kL of ${pName(D, k.code)} (${pcT(k.vol / k.moc)} of ${ex(D, k.moc)} kL)`, offer: { say: '', actions: [{ type: 'tank3d', term: t.id, tank: k.id }, H.goTerm(t, { focus: { type: 'tank', id: k.id } })], ack: `Opening ${p.tank}.` }, ctx }; } }
    const why = p.mods.why ? whyOf(H, key, t, v) : null;
    const more = moreOf(H, key, t);
    return { say: why ? say + ' ' + why : say + (more && turn % 3 === 0 ? ' Want more detail?' : ''), show: `${tShow(t)} · ${cap1(m.name)}${pl}${when}: ${m.fmt(v)}` + (why ? '\n' + why : ''), more, offer: H.offerOpen(t), ctx };
  }
  // the network
  const tot = m.agg === 'sum' ? pool.reduce((a, x) => a + x.v, 0) : m.agg === 'min' ? Math.min(...pool.map(x => x.v)) : m.agg === 'ratio' ? pool.reduce((a, x) => a + m.num(x.t, c), 0) / Math.max(1, pool.reduce((a, x) => a + m.den(x.t, c), 0)) : pool.reduce((a, x) => a + x.v, 0) / Math.max(1, pool.length);
  const top = pool.slice().sort((a, b) => b.v - a.v)[0];
  let say = `Across the network, ${m.name}${pl}${when} is ${m.say(tot)}.`;
  if (key === 'cover') { const lo = pool.slice().sort((a, b) => a.v - b.v)[0]; say = `The tightest cover is at ${tName(lo.t)}, with ${daysSay(lo.v)}${pl}.`; }
  else if (top && m.agg !== 'min') say += ` ${cap1(tName(top.t))} ${m.high}, at ${m.say(top.v)}.`;
  const why = p.mods.why ? whyOf(H, key, null, tot) : null;
  return { say: why ? say + ' ' + why : say, show: `${cap1(m.name)}${pl}${when}, network: ${m.agg === 'min' ? '' : m.fmt(tot)}\n` + pool.slice().sort((a, b) => b.v - a.v).slice(0, 6).map(x => `${tShow(x.t)}: ${m.fmt(x.v)}`).join('\n') + (why ? '\n' + why : ''), ctx };
}
const safe = f => { try { return f(); } catch { return null; } };

// drivers behind a figure, from the modules themselves
function whyOf(H, key, t, v) {
  const { D, M, S } = H, P = M.P;
  if (key === 'cover' || key === 'runout') {
    const T = t || (H.M.I ? null : null); const ts = t ? [t] : NET(D);
    const r = ts.flatMap(x => D.stockCover(x).filter(y => !S.prods.length || S.prods.includes(y.code)).filter(y => !y.heldNow).map(y => ({ ...y, t: x }))).sort((a, b) => a.days - b.days)[0]; void T;
    if (!r) return null;
    const pj = D.projection(r.t, r.code), next = pj.events.find(e => e.kl > 0 && e.rel != null);
    return `It's drawing about ${rough(r.demand)} kilolitres a day${next ? `${next.label && /^(MT|SPOB) /.test(next.label) ? `, and the next receipt, ${next.label.replace(/^MT /, 'the ')},` : `, and the next receipt, a ${String(next.label || 'delivery').toLowerCase()},`} should be released around ${spokenTime(D, D.NOW + next.rel * 60, r.t.tz)}` : ', with no receipt due in the next three days'}.`;
  }
  if (key === 'fill' && t) { const s = D.tsum(t, S.prods), rx = D.networkFlow({ terms: [t.id], prods: S.prods }); return `${rx.inRate > rx.outRate ? 'Receipts are outrunning dispatches' : 'Dispatches are outrunning receipts'}: about ${rough(rx.inRate)} kilolitres an hour in, ${rough(rx.outRate)} out, with ${plural(s.holds, 'tank')} not released.`; }
  if ((key === 'margin' || key === 'fees' || key === 'cost') && P) { const ts = t ? [t] : D.TERMINALS, rows = ts.flatMap(x => moneyRows(P, x, H.w)); const f = sumK(rows, 'fees'), o = sumK(rows, 'opex'), e = sumK(rows, 'energy'), d = sumK(rows, 'dem'); return `Fees of ${money(D, f)} against running costs of ${money(D, o)}, energy at ${money(D, e)}${d > 0 ? ` and demurrage of ${money(D, d)}` : ''}.`; }
  if (key === 'losses' && t) { const l = D.lossGain(t); return l.over ? `It's outside the ${D.LG_TOL} % tolerance today; ${plural(l.overDays, 'day')} in the last 30 were.` : `It's inside the ${D.LG_TOL} % tolerance.`; }
  if (key === 'occupancy' && t) { const n = D.demurrage(t.id); return n.length ? `${plural(n.length, 'ship')} on the berths or waiting${n.some(x => x.waiting) ? ', one at anchor: ' + n.find(x => x.waiting).reason : ''}.` : 'No ships are alongside or waiting now.'; }
  if (key === 'co2' && P) { const em = P.energyModel(30, t ? [t.id] : null), x = em.tot; return `Most of it is electricity for the pumps${x.heating ? ' and steam heating' : ''}; the grid factor is the main difference between terminals.`; }
  if (key === 'turnaround' && t) { const p = D.truckPerformance(t); return p ? `About ${p.wait} minutes queuing, ${p.load} at the bay and ${p.gate} at the gate.` : null; }
  return null;
}
// a second, longer answer for "tell me more"
function moreOf(H, key, t) {
  const { D, S } = H;
  if (key === 'stock' || key === 'fill') { const s = D.tsum(t, S.prods), by = Object.entries(s.byProd).sort((a, b) => b[1] - a[1]).slice(0, 4); return { say: `By product: ${list(by.map(([c, v]) => `${pName(D, c)} ${rough(v)} kilolitres`))}.`, show: by.map(([c, v]) => `${pName(D, c)}: ${ex(D, v)} kL`).join('\n') }; }
  if (key === 'cover') { const r = D.stockCover(t).filter(x => !x.heldNow).sort((a, b) => a.days - b.days).slice(0, 4); return { say: list(r.map(x => `${pName(D, x.code)} ${daysSay(x.days)}`)) + '.', show: r.map(x => `${pName(D, x.code)}: ${x.days.toFixed(1)} days`).join('\n') }; }
  return null;
}

// ── named answers ─────────────────────────────────────────────────────────
function status(H) {
  const { D, M, S, ctx } = H, t = S.terms[0];
  if (!t) return brief(H);
  if (t.superhub) { const K = D.HUB && D.HUB.state && D.HUB.state.kpi; const U = D.HUB && D.HUB.state && D.HUB.state.utilities;
    return { say: K && K.out ? `The superhub has shipped about ${rough(K.out.today)} tonnes today${K.out.pct != null ? `, ${pcS(K.out.pct)} of plan so far` : ''}.${K.lines ? ` ${K.lines.running} of ${K.lines.of} filling lines are running.` : ''}${U ? ` It's drawing ${trim1(U.power.mw)} megawatts.` : ''}` : 'The superhub is starting up.', show: K && K.out ? `Maiza Lubrika: ${ex(D, K.out.today)} t out today${K.out.pct != null ? ` (${pcT(K.out.pct)} of plan)` : ''}${K.lines ? ` · ${K.lines.running}/${K.lines.of} lines running` : ''}` : '', offer: H.offerOpen(t, 'the superhub'), ctx, tour: [t.id] }; }
  const s = D.tsum(t), cov = D.stockCover(t).filter(x => !x.heldNow).sort((a, b) => a.days - b.days)[0], W = M.W;
  const wx = W && W.weather ? W.weather(t.id) : null, v = W && W.voyages ? W.voyages().filter(x => x.term === t.id && (x.kind === 'inbound' || x.kind === 'anchor')).sort((a, b) => (a.etaAt || a.eta) - (b.etaAt || b.eta))[0] : null;
  const fill = s.cap ? s.inv / s.cap : 0, parts = [];
  parts.push(vary([`${cap1(tName(t))} is ${pcS(fill)} full`, `${cap1(tName(t))}'s at ${pcS(fill)} full`, `${cap1(tName(t))} is sitting at ${pcS(fill)}`]) + (s.now && s.now !== 'Quiet' ? `, with ${s.now.replace(/^(\d+) movements running$/, '$1 movements running')}.` : ', and it\'s quiet right now.'));
  if (cov) parts.push(cov.days < 2 ? `${pName(D, cov.code)} is tight, at ${daysSay(cov.days)} of cover.` : `Cover is fine; the lowest is ${pName(D, cov.code)} at ${daysSay(cov.days)}.`);
  if (wx && wx.closed) parts.push(`Berths are closed for weather until ${spokenTime(D, wx.closed.to, t.tz)}.`);
  else if (v) parts.push(`The next ship, ${v.vessel.replace(/^MT /, 'the ')}, ${v.kind === 'anchor' ? 'is waiting at anchor' : `is due around ${spokenTime(D, v.etaAt || v.eta, t.tz)}`}.`);
  const show = [`${tShow(t)}: ${pcT(fill)} full · ${ex(D, s.inv)} of ${ex(D, s.cap)} kL`, s.now, cov ? `Lowest cover: ${pName(D, cov.code)} ${cov.days.toFixed(1)} days` : null, wx ? `Weather: ${wx.text}${wx.closedText ? ' · ' + wx.closedText : ''}` : null, v ? `Next ship: ${v.vessel} ${v.kind === 'anchor' ? 'at anchor' : 'ETA ' + textTime(D, v.etaAt || v.eta, t.tz)}` : null].filter(Boolean).join('\n');
  return { say: parts.join(' '), show, offer: H.offerOpen(t), more: moreOf(H, 'cover', t), ctx, tour: [t.id] };
}
function brief(H) {
  const { D, M, ctx } = H, W = M.W, f = D.networkFlow(), ts = NET(D), I = M.I ? safe(() => M.I.insightsModel(D)) : null;
  const flat = I ? I.flat : ts.flatMap(t => D.stockCover(t).map(r => ({ ...r, t })));
  const outs = flat.filter(r => r.stockoutH != null).sort((a, b) => a.stockoutH - b.stockoutH), low = flat.filter(r => !r.heldNow).sort((a, b) => a.days - b.days)[0];
  const vs = W && W.voyages ? W.voyages() : [], along = vs.filter(v => v.kind === 'alongside').length, anchor = vs.filter(v => v.kind === 'anchor').length, due = vs.filter(v => v.kind === 'inbound' && (v.etaAt || v.eta) < D.NOW + 720).length;
  const cl = W && W.forecastClosures ? W.forecastClosures(D.NOW, 24) : [], st = W && W.stationNetwork ? safe(() => W.stationNetwork()) : null;
  const named = new Set(); const parts = [];
  parts.push(`The network is ${pcS(f.inv / f.cap)} full, taking in about ${rough(f.inRate)} kilolitres an hour and sending out ${rough(f.outRate)}.`);
  if (outs.length) { const o = outs[0]; named.add(o.t.id); parts.push(`Watch ${pName(D, o.code)} at ${tName(o.t)}: it runs out in ${hoursSay(o.stockoutH)} on current plans.`); }
  else if (low) { named.add(low.t.id); parts.push(`No stock-outs in the next three days; the tightest is ${pName(D, low.code)} at ${tName(low.t)}, with ${daysSay(low.days)}.`); }
  parts.push(`${cap1(plural(along, 'ship'))} ${along === 1 ? 'is' : 'are'} alongside${anchor ? `, ${nWord(anchor)} at anchor` : ''}${due ? `, and ${nWord(due)} more due in the next 12 hours` : ''}.`);
  if (cl.length) { const T = D.term(cl[0].term); named.add(T.id); parts.push(`Weather closes the berths at ${list([...new Set(cl.map(x => tName(D.term(x.term))))].slice(0, 3))} in the next day.`); }
  if (st && st.low) parts.push(`${cap1(plural(st.low, 'fuel station'))} ${st.low === 1 ? 'is' : 'are'} running low.`);
  const show = [`Network ${pcT(f.inv / f.cap)} full · in ${ex(D, f.inRate)} kL/h · out ${ex(D, f.outRate)} kL/h`, outs[0] ? `First stock-out: ${pName(D, outs[0].code)} at ${tShow(outs[0].t)} in ${Math.round(outs[0].stockoutH)} h` : low ? `Tightest cover: ${pName(D, low.code)} at ${tShow(low.t)}, ${low.days.toFixed(1)} days` : null, `Ships: ${along} alongside · ${anchor} at anchor · ${due} due in 12 h`, cl.length ? `Weather closures in 24 h: ${cl.map(x => `${D.term(x.term).short} ${D.tm(x.from, D.term(x.term).tz)}–${D.tm(x.to, D.term(x.term).tz)}`).join(', ')}` : 'No weather closures in the next 24 h', st ? `Fuel stations: ${st.low} low of ${st.n}` : null].filter(Boolean).join('\n');
  return { intent: 'brief', say: parts.join(' '), show, ctx: { ...ctx, terms: [...named].slice(0, 1) }, tour: [...named], actions: [{ type: 'tour', terms: [...named] }], offer: { say: '', actions: [{ type: 'open', screen: 'insights' }], ack: 'Opening Insights.' } };
}
function runout(H) {
  const { D, S, p, ctx } = H, ts = S.terms.length ? S.terms : NET(D);
  const rows = ts.filter(t => !t.superhub).flatMap(t => D.stockCover(t).filter(r => !S.prods.length || S.prods.includes(r.code)).map(r => ({ ...r, t })));
  const outs = rows.filter(r => r.stockoutH != null).sort((a, b) => a.stockoutH - b.stockoutH);
  const wh = p.time && (p.time.kind === 'next' ? p.time.hours : p.time.kind === 'tomorrow' ? 48 : p.time.kind === 'tonight' ? 12 : null);
  const inW = wh ? outs.filter(r => r.stockoutH <= wh) : outs;
  if (!inW.length) { const lo = rows.filter(r => !r.heldNow).sort((a, b) => a.days - b.days)[0]; return { say: `Nothing runs out ${wh ? `in the next ${Math.round(wh)} hours` : 'in the next three days'}${S.terms.length === 1 ? ' at ' + tName(S.terms[0]) : ''}.${lo ? ` The tightest is ${pName(D, lo.code)} at ${tName(lo.t)}, with ${daysSay(lo.days)}.` : ''}`, show: lo ? `No stock-outs projected. Tightest: ${pName(D, lo.code)} at ${tShow(lo.t)}, ${lo.days.toFixed(1)} days` : 'No stock-outs projected', ctx }; }
  const o = inW[0], at = D.NOW + o.stockoutH * 60, why = whyOf({ ...H, S: { ...S, prods: [o.code] } }, 'cover', o.t);
  return { say: `${pName(D, o.code)} at ${tName(o.t)} runs out first, around ${spokenTime(D, at, o.t.tz)}.${inW.length > 1 ? ` Then ${pName(D, inW[1].code)} at ${tName(inW[1].t)}.` : ''}${p.mods.why && why ? ' ' + why : ''}`, show: inW.slice(0, 6).map(r => `${pName(D, r.code)} at ${tShow(r.t)}: ${Math.round(r.stockoutH)} h (${textTime(D, D.NOW + r.stockoutH * 60, r.t.tz)})`).join('\n'), more: why ? { say: why } : null, offer: H.offerOpen(o.t), ctx: { ...ctx, terms: [o.t.id], prods: [o.code] }, tour: [o.t.id] };
}
function ships(H, intent) {
  const { D, M, S, p, ctx } = H, W = M.W; if (!W || !W.voyages) return { say: 'Ship positions are still loading.', ctx };
  const vs = W.voyages(), mine = S.terms.length ? vs.filter(v => S.terms.some(t => t.id === v.term)) : vs.filter(v => !v.hub || intent === 'vessel');
  const vName = n => n.replace(/^MT /, 'the ');
  if (intent === 'vessel' || intent === 'late') {
    const name = p.vessels[0] || ctx.vessel; const v = name && vs.find(x => x.vessel === name);
    if (!v) { if (name) { const tr = D.TRANSFERS.find(x => x.vessel === name); return { say: `${vName(name)} isn't on its way to us in the next two days.${tr ? ` Its last call was at ${tName(D.term(tr.term))}.` : ''}`, ctx: { ...ctx, vessel: name } }; } return { say: 'Which ship do you mean?', chips: vs.filter(x => x.kind !== 'departing').slice(0, 3).map(x => `Where is ${x.vessel}?`), ctx }; }
    const T = D.term(v.term), tr = v.tr ? D.TRANSFERS.find(x => x.id === v.tr) : null, dm = D.demurrage(v.term).find(d => d.vessel === v.vessel);
    let say;
    if (intent === 'late') {
      const late = tr && tr.state === 'Delayed', shut = v.closure;
      say = late ? `Yes, ${vName(v.vessel)} is running late${tr.delayH ? ` by about ${Math.round(tr.delayH)} hours` : ''}.` : shut ? `It's on time, but the berths at ${tName(T)} are closed for weather when it gets there, so expect a wait at anchor.` : dm && dm.over ? `${cap1(vName(v.vessel))} is alongside but over its laytime, building demurrage at about ${money(D, dm.perHour)} an hour.` : v.kind === 'anchor' ? `It's arrived and waiting at anchor: ${dm ? dm.reason.replace(/^./, c => c.toLowerCase()) : 'waiting for a berth'}.` : `No, ${vName(v.vessel)} is on time${v.etaAt || v.eta ? `, due around ${spokenTime(D, v.etaAt || v.eta, T.tz)}` : ''}.`;
    } else say = v.kind === 'alongside' ? `${cap1(vName(v.vessel))} is alongside at ${tName(T)}${v.berth ? ', ' + v.berth : ''}, ${v.loading ? 'loading' : 'discharging'} ${v.product || 'cargo'}.` : v.kind === 'anchor' ? `${cap1(vName(v.vessel))} is at anchor off ${tName(T)}${dm ? `, ${dm.reason.replace(/^./, c => c.toLowerCase())}` : ''}.` : v.kind === 'departing' ? `${cap1(vName(v.vessel))} has left ${tName(T)}, heading for ${v.toName}.` : v.atSea ? `${cap1(vName(v.vessel))} is at sea${(v.left || 0) > 5 ? `, ${rough(v.left)} nautical miles out` : ', almost in'}, due at ${tName(T)} around ${spokenTime(D, v.etaAt || v.eta, T.tz)}.${v.closureText ? ' ' + v.closureText : ''}` : `${cap1(vName(v.vessel))} is next due at ${tName(T)} around ${spokenTime(D, v.eta, T.tz)}.`;
    return { intent, say, show: `${v.vessel} · ${v.kind === 'alongside' ? 'Alongside ' + (v.berth || '') : v.kind === 'anchor' ? 'At anchor' : v.kind === 'departing' ? 'Sailed for ' + v.toName : 'Inbound, ETA ' + textTime(D, v.etaAt || v.eta, T.tz)} · ${tShow(T)}${v.product ? ' · ' + v.product : ''}${v.qty ? ' · ' + ex(D, v.qty) + ' kL' : ''}${dm ? `\nLaytime ${Math.round(dm.used)} of ${dm.allowed} h${dm.accrued > 0 ? ' · demurrage ' + money(D, dm.accrued, true) : ''}` : ''}`, offer: { say: '', actions: [{ type: 'ship', id: v.id, term: v.term }], ack: `Showing ${vName(v.vessel)}.` }, ctx: { ...ctx, vessel: v.vessel, terms: [v.term] }, tour: [v.term] };
  }
  if (intent === 'arrivals') {
    const t0 = D.NOW, tz = S.terms[0] ? S.terms[0].tz : 'WIB', tm = p.time, end = !tm ? t0 + 1440 : tm.kind === 'next' ? t0 + tm.hours * 60 : tm.kind === 'tonight' ? D.dayStart(1, tz) + 360 : tm.kind === 'tomorrow' ? D.dayStart(2, tz) : tm.kind === 'today' ? D.dayStart(1, tz) : t0 + 2880;
    const from = tm && tm.kind === 'tomorrow' ? D.dayStart(1, tz) : tm && tm.kind === 'tonight' ? Math.max(t0, D.dayStart(0, tz) + 1080) : t0;
    const a = mine.filter(v => (v.kind === 'inbound' || v.kind === 'planned') && (v.etaAt || v.eta) >= from && (v.etaAt || v.eta) < end).sort((x, y) => (x.etaAt || x.eta) - (y.etaAt || y.eta));
    const lbl = !tm ? 'in the next 24 hours' : tm.kind === 'next' ? `in the next ${tm.hours} hours` : tm.kind === 'tonight' ? 'tonight' : tm.kind === 'tomorrow' ? 'tomorrow' : 'today';
    if (!a.length) { const nx = mine.filter(v => v.kind === 'inbound' || v.kind === 'planned').sort((x, y) => (x.etaAt || x.eta) - (y.etaAt || y.eta))[0]; return { say: `No ships are due ${lbl}${S.terms.length ? ' at ' + tName(S.terms[0]) : ''}.${nx ? ` The next is ${vName(nx.vessel)} at ${tName(D.term(nx.term))}, around ${spokenTime(D, nx.etaAt || nx.eta, nx.tz)}.` : ''}`, ctx: { ...ctx, vessel: nx ? nx.vessel : null } }; }
    const f = a[0];
    return { say: `${cap1(nWord(a.length))} ${a.length === 1 ? 'ship is' : 'ships are'} due ${lbl}. First is ${vName(f.vessel)} at ${tName(D.term(f.term))}, around ${spokenTime(D, f.etaAt || f.eta, f.tz)}.`, show: a.slice(0, 8).map(v => `${textTime(D, v.etaAt || v.eta, v.tz)} · ${v.vessel} → ${v.tName}${v.product ? ' · ' + v.product : ''}${v.qty ? ' · ' + ex(D, v.qty) + ' kL' : ''}`).join('\n'), ctx: { ...ctx, vessel: f.vessel }, offer: { say: '', actions: [{ type: 'ship', id: f.id, term: f.term }], ack: `Showing ${vName(f.vessel)}.` }, tour: [...new Set(a.map(v => v.term))].slice(0, 4) };
  }
  // ships now: alongside and at anchor
  const al = mine.filter(v => v.kind === 'alongside'), an = mine.filter(v => v.kind === 'anchor');
  if (p.mods.count) return { say: `${cap1(plural(al.length, 'ship'))} alongside and ${nWord(an.length)} at anchor${S.terms.length ? ' at ' + tName(S.terms[0]) : ''}.`, ctx };
  const say = (al.length ? `${cap1(plural(al.length, 'ship').replace(/^\d+/, x => nWord(+x)))} alongside${al.length <= 3 ? ': ' + list(al.map(v => `${vName(v.vessel)}${S.terms.length ? '' : ' at ' + tName(D.term(v.term))}`)) : ''}.` : `No ships alongside${S.terms.length ? ' at ' + tName(S.terms[0]) : ''}.`) + (an.length ? ` ${cap1(nWord(an.length))} waiting at anchor${an.length <= 2 ? ': ' + list(an.map(v => vName(v.vessel))) : ''}.` : '');
  return { say, show: [...al.map(v => `Alongside · ${v.vessel} · ${v.tName} ${v.berth || ''}${v.product ? ' · ' + v.product : ''}`), ...an.map(v => `At anchor · ${v.vessel} · ${v.tName}`)].join('\n') || 'No ships alongside or at anchor', ctx: { ...ctx, vessel: (al[0] || an[0] || {}).vessel || ctx.vessel }, offer: { say: '', actions: [{ type: 'open', screen: 'schedule', term: S.terms[0] ? S.terms[0].id : null }], ack: 'Opening the ship schedule.' }, actions: H.M.surface === 'wall' ? [{ type: 'wall', cmd: 'view', view: 'ships' }] : [] };
}
function weatherA(H, intent) {
  const { D, M, S, ctx } = H, W = M.W; if (!W || !W.weather) return { say: 'Weather is still loading.', ctx };
  if (intent === 'closures' || !S.terms.length) {
    const cl = W.forecastClosures(D.NOW, 48), now = cl.filter(c => c.from <= D.NOW), mine = S.terms.length ? cl.filter(c => S.terms.some(t => t.id === c.term)) : cl;
    if (!mine.length) return { say: `No berth closures for weather in the next two days${S.terms.length ? ' at ' + tName(S.terms[0]) : ''}.${!S.terms.length ? ' ' + windiest(H) : ''}`, ctx };
    const c0 = mine[0], T = D.term(c0.term);
    return { say: `${now.length && now.some(c => mine.includes(c)) ? `Berths at ${tName(T)} are closed now, until ${spokenTime(D, c0.to, T.tz)}` : `Berths at ${tName(T)} close from ${spokenTime(D, c0.from, T.tz)} to ${spokenTime(D, c0.to, T.tz)}`}, ${c0.reason}.${mine.length > 1 ? ` ${cap1(plural(mine.length - 1, 'more closure'))} after that.` : ''}`, show: mine.map(c => `${D.term(c.term).short}: ${textTime(D, c.from, D.term(c.term).tz)} to ${textTime(D, c.to, D.term(c.term).tz)} · ${c.reason}`).join('\n'), ctx: { ...ctx, terms: [T.id] }, tour: [...new Set(mine.map(c => c.term))] };
  }
  const t = S.terms[0], w = W.weather(t.id);
  return { say: `At ${tName(t)}, the wind is ${w.dir} at ${w.wind} knots${w.gust > w.wind + 5 ? `, gusting ${w.gust}` : ''}${w.wave != null ? `, waves ${w.wave} metres` : ''}, ${w.rainTxt.toLowerCase()}.${w.closedText ? ' ' + w.closedText + '.' : ''}`, show: `${tShow(t)}: ${w.text}${w.closedText ? '\n' + w.closedText : ''}`, ctx, tour: [t.id] };
}
function windiest(H) { const { D, M } = H; const ws = NET(D).map(t => M.W.weather(t.id)).filter(Boolean).sort((a, b) => b.wind - a.wind); return ws[0] ? `Windiest is ${tName(D.term(ws[0].term))}, ${ws[0].wind} knots.` : ''; }
function market(H, intent) {
  const { D, M, S, p, ctx } = H, P = M.P; if (!P) return { say: 'One moment, market prices are still loading.', ctx, keep: false, retry: true };
  if (intent === 'fx') { const r = P.fxRate(), src = P.fxSource ? safe(() => P.fxSource()) : null; return { say: `The dollar is at about ${D.fmt(Math.round(r / 10) * 10)} rupiah.`, show: `US$1 = Rp ${D.fmt(r)}${src && src.text ? ' · ' + src.text : ''}`, ctx }; }
  const codes = S.prods.length ? S.prods : ['R92', 'B40', 'J2'];
  const brent = /\b(brent|crude|oil price)\b/.test(p.norm) ? "I don't have a crude price feed. " : '';
  const rows = codes.map(c => ({ c, bbl: P.priceUsdBbl(c), kl: P.priceUsdKl(c) })).filter(r => r.bbl);
  if (!rows.length) return { say: `${brent}I don't have a price for that product.`, ctx };
  return { say: brent + list(rows.slice(0, 3).map(r => `${pName(D, r.c)} is about ${Math.round(r.bbl)} dollars a barrel`)) + '.', show: (brent ? brent + 'Product prices:\n' : '') + rows.map(r => `${pName(D, r.c)}: US$${r.bbl.toFixed(2)}/bbl · US$${D.fmt(r.kl)}/kL`).join('\n'), ctx };
}
function health(H, intent) {
  const { D, M, S, ctx } = H, P = M.P, ids = S.terms.length ? S.terms.map(t => t.id) : null, at = S.terms.length ? ' at ' + tName(S.terms[0]) : '';
  if (!P) return { say: 'One moment, those figures are still loading.', ctx, keep: false, retry: true };
  if (intent === 'quality') { const q = P.qualityModel(ids); const d = q.drifting; return { say: d.length ? `${cap1(plural(d.length, 'quality series'))}${d.length === 1 ? ' is' : ' are'} drifting${at}${q.outSpec.length ? `, ${nWord(q.outSpec.length)} out of specification` : ''}. ${d[0] ? `The first is ${d[0].label} at ${tName(d[0].t)}.` : ''}` : `Quality's in control${at}; no series are drifting.`, show: d.length ? d.slice(0, 6).map(s => `${s.t.short} · ${s.label}: ${s.props.filter(x => x.st !== 'ok').map(x => x.label + ' — ' + x.why).join('; ')}`).join('\n') : `${D.fmt(q.batches)} batches, all in control`, offer: { say: '', actions: [{ type: 'open', screen: 'quality', view: 'trends', term: ids ? ids[0] : null }], ack: 'Opening quality trends.' }, ctx }; }
  const E = P.equipmentModel(ids);
  if (intent === 'safety') { const yr = E.near.reduce((a, x) => a + x.year, 0), lti = E.ltiMin; return { say: `${cap1(plural(yr, 'near miss', 'near misses'))} reported in the last year${at}.${lti ? ` ${S.terms.length ? 'It has' : `${cap1(tName(lti.t))} has the shortest run, at`} ${D.fmt(lti.ltiDays)} days without a lost-time injury.` : ''} ${plural(E.permits.length, 'permit')} to work are open.`, show: `Near misses, 12 months: ${yr}\nDays without a lost-time injury: ${lti ? D.fmt(lti.ltiDays) + (S.terms.length ? '' : ' (lowest, ' + lti.t.short + ')') : '—'}\nOpen permits: ${E.permits.length}`, ctx }; }
  const lead = intent === 'alarms' ? 'No alarms are showing. ' : '';
  return { say: `${lead}${E.watch.length ? `${cap1(plural(E.watch.length, 'pump'))} on vibration watch` : 'No pumps on watch'}, ${plural(E.drifting.length, 'meter')} drifting and ${plural(E.overdue.length, 'tank inspection')} overdue${at}.`, show: `${lead}Pumps on watch: ${E.watch.length}${E.watch[0] ? ` (worst ${E.watch[0].t.short} ${E.watch[0].name}, ${E.watch[0].week} mm/s)` : ''}\nMeters drifting: ${E.drifting.length}\nInspections due: ${E.due.length} · overdue ${E.overdue.length}`, offer: { say: '', actions: [{ type: 'open', screen: 'performance', tab: 'equip', term: ids ? ids[0] : null }], ack: 'Opening equipment.' }, ctx };
}
function steam(H) {
  const { D, ctx } = H, U = D.HUB && D.HUB.state && D.HUB.state.utilities;
  if (!U) return { say: "Only the superhub raises steam, and it's still starting up.", ctx };
  return { say: `The superhub is using about ${trim1(U.steam.demand)} tonnes of steam an hour, of ${U.steam.cap} it can raise, and ${trim1(U.power.mw)} megawatts of power.`, show: `Steam ${U.steam.demand.toFixed(1)} t/h of ${U.steam.cap} t/h · power ${U.power.mw.toFixed(2)} MW · boilers ${U.steam.boilers.filter(b => b.state === 'Running').length} running`, ctx: { ...ctx, terms: ['MLB'] } };
}
function blends(H) {
  const { D, S, ctx } = H, b = D.BLENDS.filter(x => x.state === 'In progress' && (!S.terms.length || S.terms.some(t => t.id === x.term)));
  if (!b.length) return { say: `No blends running${S.terms.length ? ' at ' + tName(S.terms[0]) : ''} right now.`, ctx };
  return { say: `${cap1(plural(b.length, 'blend'))} running: ${list(b.slice(0, 3).map(x => `${pName(D, x.code)} at ${tName(D.term(x.term))}`))}.`, show: b.map(x => `${D.term(x.term).short} · ${pName(D, x.code)} into ${x.dst} · ${ex(D, x.target)} kL`).join('\n'), offer: { say: '', actions: [{ type: 'open', screen: 'blending', term: b[0].term }], ack: 'Opening blending.' }, ctx };
}
function timeA(H) { const { D, S, ctx } = H, t = S.terms[0], tz = t ? t.tz : 'WIB'; return { say: `It's ${spokenTime(D, D.NOW, tz).replace(/ (this|tonight).*/, '')}${t ? ' at ' + tName(t) : ''}, ${tz} time.`, show: `${D.tm(D.NOW, tz)}${t ? ' · ' + t.short : ''}`, ctx, keep: false }; }
function stations(H) {
  const { D, M, S, ctx } = H, W = M.W; if (!W || !W.stationNetwork) return { say: 'Station data is still loading.', ctx };
  if (S.terms.length) { const s = W.stationState(S.terms[0].id); if (!s) return { say: `${cap1(tName(S.terms[0]))} doesn't supply fuel stations.`, ctx }; const lo = s.stations.slice().sort((a, b) => a.days - b.days)[0];
    return { say: `${cap1(tName(S.terms[0]))} supplies ${s.n} stations; ${s.low ? `${nWord(s.low)} ${s.low === 1 ? 'is' : 'are'} running low` : 'none are low'}. ${s.delivered} of ${s.planned} deliveries done today.${lo && s.low ? ` Lowest is ${lo.name}, ${hoursSay(lo.days * 24)} left.` : ''}`, show: `${S.terms[0].short}: ${s.n} stations · ${s.low} low · ${s.dry} dry · deliveries ${s.delivered}/${s.planned}\n` + s.stations.slice().sort((a, b) => a.days - b.days).slice(0, 4).map(x => `${x.name}: ${x.days.toFixed(1)} days`).join('\n'), offer: { say: '', actions: [{ type: 'open', screen: 'stations', term: S.terms[0].id }], ack: 'Opening the stations.' }, ctx }; }
  const n = W.stationNetwork(), lo = n.lowest[0];
  return { say: `${cap1(plural(n.low, 'station'))} of ${n.n} ${n.low === 1 ? 'is' : 'are'} running low.${lo ? ` Lowest is ${lo.name} near ${lo.tName.replace(/^(IT|FT|AFT) /, '')}, ${hoursSay(lo.days * 24)} of stock left.` : ''} ${n.delivered} of ${n.planned} deliveries are done today.`, show: `${n.low} of ${n.n} stations low · deliveries ${n.delivered}/${n.planned}\n` + n.lowest.slice(0, 5).map(x => `${x.name} (${x.tName}): ${x.days.toFixed(1)} days`).join('\n'), offer: { say: '', actions: [{ type: 'open', screen: 'stations' }], ack: 'Opening the stations.' }, ctx };
}
const SCREEN_OPEN = { performance: 'performance', money: 'performance', energy: 'performance', equip: 'performance', insights: 'insights', whatif: 'whatif', reports: 'reports', quality: 'quality', trends: 'quality', transfers: 'transfers', blending: 'blending', schedule: 'schedule', inventory: 'inventory', network: 'network', map: 'network', config: 'config', stations: 'stations' };
const SCREEN_SAY = { performance: 'Performance', money: 'the money figures', energy: 'energy', equip: 'equipment and safety', insights: 'Insights', whatif: 'the what-if planner', reports: 'Reports', quality: 'Quality', trends: 'quality trends', transfers: 'Transfers', blending: 'Blending', schedule: 'the ship schedule', inventory: 'Inventory', network: 'the network', map: 'the map', config: 'Configuration', stations: 'the fuel stations' };
function openA(H) {
  const { D, S, p, ctx } = H, t = S.terms[0], sc = p.screens.find(x => SCREEN_OPEN[x]);
  if (p.tank) { const T = t || (H.last && H.last.terms && D.term(H.last.terms[0])); if (!T) return { say: 'Which terminal is that tank at?', chips: NET(D).slice(0, 3).map(x => `Open ${p.tank} at ${x.short}`), ctx };
    const k = T.tanks.find(x => x.id === p.tank); if (!k) return { say: `${cap1(tName(T))} has no ${p.tank}. It has tanks ${T.tanks[0].id} to ${T.tanks[T.tanks.length - 1].id}.`, ctx };
    const in3d = /\b3d\b|three d/.test(p.norm), a = in3d ? [{ type: 'tank3d', term: T.id, tank: k.id }] : [H.goTerm(T, { focus: { type: 'tank', id: k.id } })];
    return { say: `${in3d ? 'Opening' : 'Showing'} ${k.id} at ${tName(T)}${in3d ? ' in 3D' : ''}: ${pName(D, k.code)}, ${pcS(k.vol / k.moc)} full.`, show: `${T.short} ${k.id} · ${pName(D, k.code)} · ${ex(D, k.vol)} of ${ex(D, k.moc)} kL`, actions: a, ctx: { ...ctx, terms: [T.id], tank: k.id } }; }
  if (sc) { const a = { type: 'open', screen: SCREEN_OPEN[sc], term: t ? t.id : null, tab: { money: 'money', energy: 'energy', equip: 'equip' }[sc], view: sc === 'trends' ? 'trends' : null };
    return { say: `${vary(['Opening', 'Here is', 'Bringing up'])} ${SCREEN_SAY[sc]}${t ? ' for ' + tName(t) : ''}.`, actions: [a], ctx }; }
  if (t) return { say: `${vary(['Opening', 'Here is', 'Bringing up'])} ${tName(t)}.`, actions: [H.goTerm(t), { type: 'wall', cmd: 'view', view: t.superhub ? 'hub' : 't:' + t.id }], ctx, tour: [t.id] };
  if (/\bships?\b/.test(p.norm)) return { say: 'Showing the ships.', actions: [{ type: 'wall', cmd: 'view', view: 'ships' }, { type: 'open', screen: 'schedule' }], ctx };
  return { say: 'What should I open? A terminal, a tank, or a page like Insights or Reports.', chips: ['Open Insights', 'Open Jakarta', 'Open the weekly report'], ctx };
}
function whatif(H) {
  const { D, M, S, p, ctx } = H, n = p.norm, hours = p.dur || (/\bday\b/.test(n) ? 24 : null), W = M.W;
  let ev = null, label = '';
  const t = S.terms[0];
  const vName = p.vessels[0] || (/\b(it|that ship|the ship)\b/.test(n) && ctx.vessel) || null;
  if (vName || /\b(late|delay|delayed)\b/.test(n)) {
    let v = vName && W && W.voyages ? W.voyages().find(x => x.vessel === vName && x.tr) : null;
    if (!v && t && W && W.voyages) v = W.voyages().filter(x => x.term === t.id && x.tr && (x.kind === 'inbound' || x.kind === 'anchor')).sort((a, b) => (a.etaAt || a.eta) - (b.etaAt || b.eta))[0];
    if (!v) return { say: 'Which ship should be late? Name it, or the terminal it is going to.', chips: (W && W.voyages ? W.voyages().filter(x => x.tr && x.kind === 'inbound').slice(0, 3) : []).map(x => `What if ${x.vessel} is a day late?`), ctx };
    const h = hours || 24; ev = { type: 'shipDelay', term: v.term, tr: v.tr, hours: h }; label = `If ${v.vessel.replace(/^MT /, 'the ')} is ${h === 24 ? 'a day' : hoursSay(h).replace('about ', '')} late`;
  } else if (/\bgantry\b|\btrucks? (can t|cannot|stop)\b|\bloading stops\b/.test(n)) { if (!t) return { say: 'Which terminal’s gantry?', ctx }; const h = hours || 6; ev = { type: 'gantryClosed', term: t.id, hours: h }; label = `If the gantry at ${tName(t)} is out for ${h} hours`; }
  else if (/\bpipeline\b/.test(n)) { if (!t) return { say: 'Which terminal’s pipeline?', ctx }; const h = hours || 12; ev = { type: 'pipelineOut', term: t.id, hours: h }; label = `If the pipeline into ${tName(t)} is out for ${h} hours`; }
  else if (/\bweather\b|\bstorm\b/.test(n)) { if (!t) return { say: 'Weather at which terminal?', ctx }; const h = hours || 12; ev = { type: 'weather', term: t.id, hours: h }; label = `If weather closes the berths at ${tName(t)} for ${h} hours`; }
  else if (/\bberth\b/.test(n)) { if (!t || !t.marine || !t.marine.length) return { say: 'Which terminal’s berth?', ctx }; const h = hours || 12; ev = { type: 'berthClosed', term: t.id, berth: t.marine[0], hours: h }; label = `If ${t.marine[0]} at ${tName(t)} closes for ${h} hours`; }
  else if (/\bdemand\b|\bsales\b/.test(n)) { const m = n.match(/(\d+)\s*percent/), up = !/\b(down|drop|falls?|lower|less|cut)\b/.test(n), pct = m ? (up ? 100 + +m[1] : 100 - +m[1]) : up ? 120 : 80; ev = { type: 'demand', term: t ? t.id : 'all', pct, ...(S.prods.length === 1 ? { code: S.prods[0] } : {}) }; label = `If demand ${pct > 100 ? 'rises' : 'falls'} ${Math.abs(pct - 100)} %${t ? ' at ' + tName(t) : ' across the network'}`; }
  if (!ev) return { say: "I can try a late ship, a closed berth, a gantry or pipeline outage, weather, or a change in demand. What should I try?", chips: ['What if the next ship to Surabaya is a day late?', 'What if demand rises 20 percent?', 'What if the gantry at Boyolali is out for 6 hours?'], ctx };
  const r = D.runScenario([ev]), s = r.summary, worst = r.rows.find(x => x.worse);
  const say = !worst ? `${label}, nothing runs short: cover stays above the plan's limits.` : worst.newOut ? `${label}, ${pName(D, worst.code)} at ${tName(D.term(worst.term))} runs out in ${hoursSay(worst.sc.stockoutH)}.` : worst.unmet ? `${label}, about ${rough(worst.unmet)} kilolitres of ${pName(D, worst.code)} can't be loaded at ${tName(D.term(worst.term))}.` : `${label}, ${pName(D, worst.code)} at ${tName(D.term(worst.term))} drops to ${daysSay(worst.sc.days)} of cover, ${daysSay(Math.abs(worst.dDays))} less than planned.`;
  return { say: say + ' Want to see it in the planner?', show: `${D.describeEvent ? safe(() => D.describeEvent(ev)) || label : label}\n${s.worse} product${s.worse === 1 ? '' : 's'} worse · ${s.newStockouts} new stock-out${s.newStockouts === 1 ? '' : 's'}${s.unmet ? ` · ${ex(D, s.unmet)} kL unmet` : ''}\n` + r.rows.filter(x => x.worse).slice(0, 4).map(x => `${x.short} ${pName(D, x.code)}: ${x.base.days.toFixed(1)} → ${x.sc.days.toFixed(1)} days${x.sc.stockoutH != null ? ` · out in ${Math.round(x.sc.stockoutH)} h` : ''}`).join('\n'), offer: { say: '', actions: [{ type: 'open', screen: 'whatif', events: [ev] }], ack: 'Opening the planner with that scenario.' }, ctx: { ...ctx, terms: [ev.term].filter(x => x !== 'all') } };
}
function report(H) {
  const { S, p, ctx } = H, n = p.norm, days = /\bmonth|30|monthly\b/.test(n) ? 30 : 7, t = S.terms[0];
  if (H.M.surface === 'app' || H.M.surface === 'wall') return { say: `Reports open in the desktop console, where you can print them or save a PDF. Here, I can read you the ${t ? 'status' : 'network brief'} instead.`, chips: [t ? `How's ${t.short} doing?` : 'Give me the network brief', 'What runs out first?', 'Which ships arrive tonight?'], ctx };
  return { say: `Here's the ${days === 30 ? 'monthly' : 'weekly'} report for ${t ? tName(t) : 'the network'}. Want to print it or save a PDF?`, show: `${days === 30 ? 'Last 30 days' : 'Last 7 days'} · ${t ? t.short : 'Network'}`, actions: [{ type: 'open', screen: 'reports', days, term: t ? t.id : null }], chips: [days === 30 ? 'Open the weekly report' : 'Open the monthly report', 'Give me the network brief'], offer: { say: '', label: 'Print or save PDF', actions: [{ type: 'print' }], ack: 'Opening the print dialog.' }, ctx };
}
export const VOICE = { EXAMPLES, NLU };
