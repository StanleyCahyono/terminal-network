// Voice assistant: understanding. A deterministic parser that runs in the browser (and in Node for the tests and the
// trainer); no language model and no cloud service. Pipeline:
//   1. normalise: lower case, contractions, number words, homophones the speech engines produce ("ron ninety two", "be forty")
//   2. entities: terminals, products, ships, tanks, times, numbers, matched against the live data with exact, fuzzy
//      (Jaro-Winkler) and phonetic (metaphone key + edit distance) matching, so "suck arnold hatter" snaps to Soekarno-Hatta
//   3. intent: a small logistic-regression model trained offline (tools/voice-train.mjs, weights in voice-model.json) over
//      the words and word pairs of the sentence with its entities replaced by placeholders, plus a few hand rules
//   4. modifiers: ranking, comparison, counting, trends, "why", thresholds; and conversation context
// Nothing here touches the page; voice.js answers from the live modules, voice-ui.js does speech and screens.

// ── text ──────────────────────────────────────────────────────────────────
const UNITS = { zero: 0, oh: 0, nought: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const CONTRACT = [[/\bwhat's\b/g, 'what is'], [/\bhow's\b/g, 'how is'], [/\bwhere's\b/g, 'where is'], [/\bwhen's\b/g, 'when is'], [/\bwho's\b/g, 'who is'], [/\bthat's\b/g, 'that is'], [/\bthere's\b/g, 'there is'], [/\bit's\b/g, 'it is'],
  [/\blet's\b/g, 'let us'], [/\bwhat're\b/g, 'what are'], [/\b(\w+)n't\b/g, '$1 not'], [/\bi'm\b/g, 'i am'], [/\b(\w+)'re\b/g, '$1 are'], [/\b(\w+)'ll\b/g, '$1 will'], [/\b(\w+)'ve\b/g, '$1 have'], [/\b(\w+)'d\b/g, '$1 would']];
// words a speech engine hears for the domain's own: applied after number words, before matching
const FIXES = [
  [/\b(?:b|be|bee|bea|b\.)\s*(?:40|forty|for tea|for t|4 0|fourty)\b/g, 'b40'], [/\b(?:b|be|bee)\s*(?:0|zero|nought|oh|o)\b/g, 'b0'], [/\bb\s?100\b/g, 'b100'],
  [/\b(?:ron|rons|ronn|rhon|rom|wrong|run|are|r|iron)\s*(90|92|95|98)\b/g, 'ron $1'], [/\br(90|92|95|98)\b/g, 'ron $1'], [/\boctane\s*(90|92|95|98)\b/g, 'ron $1'], [/\b(90|92|95|98)\s*octane\b/g, 'ron $1'],
  [/\bjet a\s?1\b/g, 'jet a1'], [/\bjet a one\b/g, 'jet a1'], [/\bco 2 e\b|\bco2 e\b|\bco2e\b|\bc o 2\b|\bco2\b|\bcarbon dioxide\b/g, 'co2'],
  [/\bk ?l\b(?! ?h)/g, 'kilolitres'], [/\bkiloliters?\b|\bkilolitres?\b|\bkilo litres?\b|\bkilo liters?\b/g, 'kilolitres'], [/\bper ?cent\b/g, 'percent'],
  [/\b(?:thank|thanks|tang|tanc)\s+(\d{1,2})\b/g, 'tank $1'], [/\b(?:tanks?|tank number|t)\s*(?:#|no\.?|number)?\s*(\d{1,2})\b/g, (m, n) => 'tank ' + (+n)], [/\b(?:tank|tanks)\s+(?:to|too)\b/g, 'tank 2'], [/\b(?:tank|tanks)\s+for\b/g, 'tank 4'], [/\btank won\b/g, 'tank 1'],
  [/\btank tank\b/g, 'tank'], [/\b3 ?d\b|\bthree d\b/g, '3d'],
  [/^ ?(?:hey|hi|ok|okay|halo|hello|yo) terminal\b/g, ' '],
];
function numberWords(toks) { // "ninety two" → 92, "two hundred and fifty" → 250, "three point five" → 3.5; "two three" stays two numbers
  const out = []; let i = 0;
  const U = w => w !== 'oh' && w !== 'nought' && w in UNITS;
  while (i < toks.length) {
    if (!(U(toks[i]) || toks[i] in TENS)) { out.push(toks[i]); i++; continue; }
    let total = 0, cur = 0, last = null, j = i;
    for (; j < toks.length; j++) {
      const x = toks[j];
      if (x in TENS) { if (last === 'unit' || last === 'teen' || last === 'tens') break; cur += TENS[x]; last = 'tens'; continue; }
      if (U(x)) { const u = UNITS[x]; if (u < 10) { if (last === 'unit' || last === 'teen') break; last = 'unit'; } else { if (last === 'unit' || last === 'teen' || last === 'tens') break; last = 'teen'; } cur += u; continue; }
      if (x === 'hundred' && last && last !== 'hundred' && last !== 'thousand') { cur = cur * 100; last = 'hundred'; if (toks[j + 1] === 'and' && (U(toks[j + 2]) || toks[j + 2] in TENS)) j++; continue; }
      if (x === 'thousand' && last && last !== 'thousand') { total += cur * 1000; cur = 0; last = 'thousand'; continue; }
      break;
    }
    let v = total + cur;
    if (toks[j] === 'point' && U(toks[j + 1])) { v = parseFloat(v + '.' + UNITS[toks[j + 1]]); j += 2; }
    out.push(String(v)); i = j;
  }
  return out;
}
export function normalize(text) {
  let s = ' ' + String(text || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/₂/g, '2').replace(/[“”"]/g, ' ') + ' ';
  CONTRACT.forEach(([re, r]) => { s = s.replace(re, r); });
  s = s.replace(/(\w)'s\b/g, '$1').replace(/s' /g, 's ').replace(/'/g, ' ');
  s = s.replace(/&/g, ' and ').replace(/%/g, ' percent ').replace(/\bvs\.?\b/g, 'versus').replace(/\$/g, ' dollars ');
  s = s.replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d)\.(\d)/g, '$1§$2').replace(/(\d)(?=[a-z])/g, '$1 ').replace(/([a-z])-(\d)/g, '$1 $2');
  s = s.replace(/[^a-z0-9§ ]+/g, ' ').replace(/§/g, '.');
  let toks = s.split(/\s+/).filter(Boolean).map(w => w === 'twenty-four' ? 'twenty four' : w).join(' ').split(' ');
  toks = numberWords(toks);
  s = ' ' + toks.join(' ') + ' ';
  FIXES.forEach(([re, r]) => { s = s.replace(re, r); });
  return s.replace(/\s+/g, ' ').trim();
}
export const tokens = s => s ? s.split(' ') : [];

// ── similarity ────────────────────────────────────────────────────────────
export function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
}
export function jaroWinkler(a, b) {
  if (a === b) return 1; const la = a.length, lb = b.length; if (!la || !lb) return 0;
  const win = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1), ma = new Array(la).fill(false), mb = new Array(lb).fill(false); let m = 0;
  for (let i = 0; i < la; i++) for (let j = Math.max(0, i - win); j < Math.min(lb, i + win + 1); j++) if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break; }
  if (!m) return 0; let t = 0, k = 0;
  for (let i = 0; i < la; i++) if (ma[i]) { while (!mb[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const jaro = (m / la + m / lb + (m - t / 2) / m) / 3; let l = 0; while (l < 4 && a[l] === b[l]) l++;
  return jaro + l * 0.1 * (1 - jaro);
}
// a phonetic key in the spirit of Metaphone, tuned for Indonesian names said by English speech engines: vowels drop
// (but a leading one stays as A), doubled letters collapse, soft and silent letters fold together
export function phonetic(w) {
  let s = String(w).toLowerCase().replace(/[^a-z]/g, ''); if (!s) return '';
  s = s.replace(/^kn|^gn|^pn|^wr/, m => m[1]).replace(/^x/, 's').replace(/^wh/, 'w');
  s = s.replace(/oe/g, 'u').replace(/dj/g, 'j').replace(/tj/g, 'c').replace(/sch/g, 'sk').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[iey])/g, 's').replace(/c/g, 'k').replace(/dg(?=[iey])/g, 'j').replace(/g(?=[iey])/g, 'j').replace(/gh(?![aeiou])/g, '').replace(/kh/g, 'k').replace(/th/g, 't').replace(/sh/g, 's').replace(/ng/g, 'n')
    .replace(/z/g, 's').replace(/v/g, 'f').replace(/d/g, 't').replace(/b/g, 'p').replace(/g/g, 'k').replace(/w(?![aeiou])/g, '').replace(/h(?![aeiou])/g, '').replace(/y(?![aeiou])/g, '')
    .replace(/(?<=[aeiou])h/g, '').replace(/er$|re$/, 'r').replace(/(?<=.)[aeiouy]+/g, '').replace(/^[aeiouy]+/, 'A').replace(/(.)\1+/g, '$1').replace(/^h/, '');
  return s.toUpperCase();
}
const phonSim = (a, b) => { const A = phonetic(a), B = phonetic(b); if (!A || !B) return 0; return 1 - lev(A, B) / Math.max(A.length, B.length); };

// ── lexicon from the live data ────────────────────────────────────────────
// the city, airport and nickname each terminal answers to (the data gives the formal name, short name, id and area)
const TERM_ALIASES = {
  PLM: ['jakarta', 'plumpang', 'jakarta terminal', 'integrated terminal jakarta', 'it jakarta', 'jakarta depot', 'jakarta integrated terminal'],
  SBY: ['surabaya', 'tanjung perak', 'perak', 'surabaya terminal'], UPG: ['makassar', 'ujung pandang', 'makasar', 'macassar'],
  BIK: ['biak', 'biak numfor', 'papua'], BOY: ['boyolali'], SMB: ['pulau sambu', 'sambu', 'batam', 'sambu island'], PLJ: ['palembang', 'plaju'],
  PNJ: ['panjang', 'lampung', 'bandar lampung'], JUA: ['juanda', 'surabaya airport', 'sidoarjo', 'juanda airport'],
  CGK: ['soekarno hatta', 'soekarno', 'sukarno hatta', 'cengkareng', 'jakarta airport', 'tangerang', 'soekarno hatta airport'],
  DPS: ['ngurah rai', 'bali', 'denpasar', 'bali airport', 'ngurah rai airport'], KNO: ['kualanamu', 'kuala namu', 'medan', 'deli serdang', 'medan airport'],
  BLG: ['balongan', 'indramayu'], VPK: ['vopak', 'vopak jakarta', 'tanjung priok', 'priok', 'vopak terminal'],
  MLB: ['maiza', 'maiza lubrika', 'lube plant', 'lubricant plant', 'superhub', 'super hub', 'the superhub', 'lubricant superhub', 'kendal', 'lube hub', 'lubrika'],
};
// misheard forms collected from speech engines (the phonetic matcher catches most others)
const HEARD = {
  CGK: ['suck arnold hatter', 'sukarno hatter', 'soekarno hatter', 'so karno hatta', 'sue karno hatta', 'sukarnohatta', 'soekarnohatta', 'suekarno hata', 'soccer no hatta'],
  BLG: ['bally ongan', 'ballon gun', 'balloon gun', 'bal ongan', 'baloongan', 'ballongan'], DPS: ['new rah rye', 'ngura rai', 'nurah rai', 'ngurai rai', 'gurah rai'],
  KNO: ['koala namu', 'kuala noo', 'quala namu'], UPG: ['mac assar', 'makaser'], BOY: ['boy oh lolly', 'boyo lolly', 'boy lolly', 'boyolally'], PLJ: ['palem bang', 'palm bang'],
  SMB: ['pulau sambo', 'pulo sambu', 'sambo'], BIK: ['bee ak', 'biac'], PNJ: ['pan jang', 'panjan'], MLB: ['maser lubrika', 'maiza lubricant', 'my za', 'meiza'], JUA: ['wanda', 'juan da'],
};
// products by code; the spoken names, Indonesian brand names and families
const PROD_ALIASES = {
  R92: ['ron 92', 'pertamax', 'pertamax 92', '92'], R90: ['ron 90', 'pertalite', '90'], R95: ['ron 95', 'pertamax green', 'pertamax 95', '95'], R98: ['ron 98', 'pertamax turbo', '98'],
  B40: ['b40', 'biosolar', 'bio solar', 'solar', 'diesel b40', 'biodiesel b40'], B0: ['b0', 'dex', 'pertamina dex', 'diesel b0', 'pure diesel', 'dexlite'],
  J2: ['jet a1', 'jet a1 2 percent', 'avtur'], J53: ['saf', 'sustainable aviation fuel', 'jet 5.3', 'jet a1 5.3 percent', 'bio jet', 'biojet'], JFC: ['conventional jet', 'jet c'],
  FAME: ['fame', 'b100', 'fatty acid methyl ester'], HEFA: ['hefa', 'hefa spk'], HOMC: ['homc', 'high octane component'], NAP: ['naphtha', 'light naphtha', 'lnap'],
};
const PROD_FAMILIES = { gasoline: ['R90', 'R92', 'R95', 'R98'], petrol: ['R90', 'R92', 'R95', 'R98'], mogas: ['R90', 'R92', 'R95', 'R98'], bensin: ['R90', 'R92', 'R95', 'R98'],
  diesel: ['B40', 'B0'], gasoil: ['B40', 'B0'], 'gas oil': ['B40', 'B0'], jet: ['J2', 'J53', 'JFC'], 'jet fuel': ['J2', 'J53', 'JFC'], 'aviation fuel': ['J2', 'J53', 'JFC'], kerosene: ['J2', 'J53', 'JFC'] };
export const SCREEN_WORDS = {
  performance: ['performance', 'metrics', 'performance metrics', 'kpis', 'kpi'], insights: ['insights', 'insight'], whatif: ['what if', 'what if page', 'scenarios', 'scenario planner', 'planner'], reports: ['reports', 'report'],
  quality: ['quality', 'lab', 'laboratory', 'samples'], trends: ['quality trends', 'trends', 'control charts'], stations: ['fuel stations', 'stations', 'petrol stations', 'gas stations', 'spbu'], map: ['map', 'network map'],
  transfers: ['transfers', 'movements'], blending: ['blending', 'blends'], schedule: ['schedule', 'scheduling', 'berth timeline', 'ship schedule', 'berth schedule', 'gantt'], inventory: ['inventory'], network: ['network', 'overview', 'home'],
  config: ['configuration', 'settings'], money: ['money'], energy: ['energy', 'emissions'], equip: ['equipment', 'equipment and safety'],
};

let LEX = null;
const strip = s => normalize(s).replace(/^(mt|spob|the)\s+/, '');
export function buildLexicon(D, extraVessels = []) {
  const key = (D.TRANSFERS || []).length + '|' + extraVessels.length + '|' + (D.TERMINALS || []).length;
  if (LEX && LEX.key === key && LEX.D === D) return LEX;
  const P = [];
  const add = (kind, id, phrase, tier = 1) => { const n = normalize(phrase); if (!n) return; P.push({ kind, id, n, toks: n.split(' '), flat: n.replace(/ /g, ''), ph: phonetic(n), tier }); };
  (D.TERMINALS || []).forEach(t => {
    add('term', t.id, t.name); if (t.short) { add('term', t.id, t.short); add('term', t.id, t.short.replace(/^(IT|FT|AFT)\s+/, '') + (t.superhub ? '' : '')); }
    add('term', t.id, t.id.toLowerCase(), 1); (TERM_ALIASES[t.id] || []).forEach(a => add('term', t.id, a)); (HEARD[t.id] || []).forEach(a => add('term', t.id, a, 2));
  });
  Object.entries(PROD_ALIASES).forEach(([c, as]) => { if (!D.prod || !D.prod(c)) return; add('prod', c, c.toLowerCase()); as.forEach(a => add('prod', c, a, /^\d+$/.test(a) ? 3 : 1)); const L = D.prod(c).label; if (L) add('prod', c, L); });
  Object.keys(PROD_FAMILIES).forEach(f => add('fam', f, f));
  const vs = new Set([...(D.TRANSFERS || []).map(x => x.vessel).filter(Boolean), ...extraVessels]);
  const firsts = {}; vs.forEach(v => { const w = strip(v).split(' ')[0]; firsts[w] = (firsts[w] || 0) + 1; });
  vs.forEach(v => { const s = strip(v); add('vessel', v, s); const ws = s.split(' '); if (ws.length > 1) { add('vessel', v, ws[0], firsts[ws[0]] === 1 ? 1 : 3); ws.slice(1).forEach(w => { if (!/^\d+$/.test(w)) add('vessel', v, w, 3); }); } });
  Object.entries(SCREEN_WORDS).forEach(([k, ws]) => ws.forEach(w => add('screen', k, w)));
  const exact = new Map(); P.forEach(p => { p.phf = phonetic(p.flat); if (!exact.has(p.n)) exact.set(p.n, []); exact.get(p.n).push(p); });
  LEX = { key, D, P, exact, vessels: [...vs] };
  return LEX;
}

// ordinary words never fuzzy-matched to a name (the model's vocabulary joins them at runtime)
const COMMON = new Set(('a an the is are was were be been am do does did how what when where which who why whose whom will would can could should shall may might must of to in on at by for from with about as into over under '
  + 'and or but not no yes yeah yep nope okay ok please thanks thank you me my i we our us it its this that these those there here than then so very much many more most less least lot lots some any all every each '
  + 'now today tonight tomorrow yesterday week weeks day days hour hours minute minutes month time next last this past ago late early soon still up down left right off going go get got give show open tell let '
  + 'terminal terminals tank tanks ship ships vessel vessels truck trucks product products stock stocks cover fill full level levels price prices fee fees margin cost costs value loss losses gain gains quality '
  + 'energy power steam weather wind waves rain station stations alarm alarms safety network report weekly daily monthly brief briefing status doing look looks like run runs out dry empty high low higher lower highest lowest '
  + 'top best worst busy busiest compare versus against between if delay delayed hold held big screen put pause resume stop previous back help say hey hi hello morning afternoon evening night good great fine '
  + 'number percent kilolitres litres barrel barrels dollar dollars rupiah rate rates exchange crude brent berth berths anchor arrive arriving arrival due eta make made making print save pdf page view views '
  + 'plan plans map trends trend rising falling why because reason which one two three four five seven ten many few sea state closed closure closures open opened room space ullage capacity bun bund area').split(' '));

const NEAR = new WeakMap();
function nearKnown(x, known) {
  let c = NEAR.get(known); if (!c) { c = { m: new Map(), byLen: new Map() }; known.forEach(k => { if (k.length >= 3) { if (!c.byLen.has(k.length)) c.byLen.set(k.length, []); c.byLen.get(k.length).push(k); } }); NEAR.set(known, c); }
  if (c.m.has(x)) return c.m.get(x);
  let best = 0; for (let L = x.length - 2; L <= x.length + 2; L++) (c.byLen.get(L) || []).forEach(k => { const j = jaroWinkler(x, k); if (j > best) best = j; });
  c.m.set(x, best); return best;
}
function windows(toks, maxN = 4) { const out = []; for (let i = 0; i < toks.length; i++) for (let n = 1; n <= maxN && i + n <= toks.length; n++) out.push({ i, n, s: toks.slice(i, i + n).join(' ') }); return out; }
export function matchEntities(text, lex, known = COMMON) {
  const toks = tokens(text), cands = [], W = windows(toks), hit = new Array(toks.length).fill(false);
  const push = (p, w, sc) => cands.push({ kind: p.kind, id: p.id, i: w.i, n: w.n, sc: sc - (p.tier - 1) * 0.06 + w.n * 0.02, tier: p.tier, phrase: p.n, heard: w.s });
  // exact phrases first (a map lookup); then fuzzy and phonetic matching only where nothing matched and a word is unfamiliar
  for (const w of W) { const ps = lex.exact.get(w.s); if (ps) { ps.forEach(p => push(p, w, 1)); for (let k = 0; k < w.n; k++) hit[w.i + k] = true; } }
  for (const w of W) {
    let free = true, unknown = false;
    for (let k = 0; k < w.n; k++) { const x = toks[w.i + k]; if (hit[w.i + k]) free = false; if (!known.has(x) && !/^\d/.test(x)) unknown = true; }
    if (!free || !unknown) continue;
    const flat = w.s.replace(/ /g, ''); if (flat.length < 4) continue;
    const A = flat.length >= 5 ? phonetic(flat) : '';
    // a misspelt ordinary word ("birth", "paws", "rapport", "daiily") is that word, not a name: only a closer name wins
    const kn = w.n === 1 ? nearKnown(flat, known) : 0;
    for (const p of lex.P) {
      if (p.kind === 'screen' || p.flat.length < 4 || Math.abs(p.flat.length - flat.length) > 4 || Math.abs(p.toks.length - w.n) > 2) continue;
      let sc = 0;
      if (p.flat === flat) sc = 0.97;
      else {
        const jw = jaroWinkler(flat, p.flat);
        if (kn >= 0.86 && jw <= kn + 0.02) continue;
        if (jw >= 0.92 && Math.abs(flat.length - p.flat.length) <= 3) sc = 0.85 + (jw - 0.92);
        else if (A.length >= 3 && p.phf && A[0] === p.phf[0] && jw >= 0.72) { const ps = 1 - lev(A, p.phf) / Math.max(A.length, p.phf.length); if (ps >= 0.8 || (ps >= 0.66 && A.length >= 6)) sc = 0.7 + ps * 0.15; }
      }
      if (sc > 0) push(p, w, sc);
    }
  }
  // greedy: longest, best first; overlapping spans give way. Ties of the same span are kept as alternatives (ambiguity).
  cands.sort((a, b) => b.sc - a.sc || b.n - a.n);
  const used = new Array(toks.length).fill(null), picked = [];
  for (const c of cands) {
    const span = Array.from({ length: c.n }, (_, k) => c.i + k);
    if (span.some(k => used[k] && used[k] !== c.i + ':' + c.n)) continue;
    const same = picked.find(x => x.i === c.i && x.n === c.n && x.kind === c.kind);
    if (same) { if (same.id !== c.id && !same.alts.includes(c.id) && c.sc >= same.sc - 0.001) same.alts.push(c.id); continue; }
    if (span.some(k => used[k])) continue;
    span.forEach(k => { used[k] = c.i + ':' + c.n; }); picked.push({ ...c, alts: [] });
  }
  // a bare number is a product only where it reads like one ("how much 92"), never "90 percent" or "top 92"
  const ok = picked.filter(c => !(c.kind === 'prod' && /^\d+$/.test(c.phrase) && (/^(percent|hours?|h|days?|kilolitres|minutes?|kl|tonnes|dollars|metres|knots|of|terminals?)$/.test(toks[c.i + 1] || '') || /^(above|below|over|under|than|top|next|last|by|is|tank|at|about|for|of|in|within|bottom|first)$/.test(toks[c.i - 1] || ''))));
  return ok.sort((a, b) => a.i - b.i);
}

// ── slots: times, numbers, modifiers ──────────────────────────────────────
const WN = { a: 1, an: 1, one: 1, couple: 2 };
export function parseTime(s) {
  let m;
  if ((m = s.match(/\b(?:next|coming|in the next|within|over the next|in|for)\s+(\d+(?:\.\d+)?|a|an|couple of)\s+(hours?|days?|h)\b/))) { const n = WN[m[1].split(' ')[0]] || +m[1]; const h = /^d/.test(m[2]) ? n * 24 : n; return { kind: 'next', hours: h, phrase: m[0] }; }
  if ((m = s.match(/\b(?:last|past|previous)\s+(\d+|a|couple of)?\s*(days?|weeks?|months?)\b/))) { const n = WN[(m[1] || '1').split(' ')[0]] || +(m[1] || 1); const d = /^w/.test(m[2]) ? n * 7 : /^mo/.test(m[2]) ? n * 30 : n; return { kind: 'past', days: d, phrase: m[0] }; }
  if (/\bthis week\b|\bweekly\b|\bthe week\b/.test(s)) return { kind: 'past', days: 7, phrase: 'this week' };
  if (/\bthis month\b|\bmonthly\b/.test(s)) return { kind: 'past', days: 30, phrase: 'this month' };
  if (/\byesterday\b/.test(s)) return { kind: 'yesterday', phrase: 'yesterday' };
  if (/\btonight\b|\bthis evening\b|\bovernight\b/.test(s)) return { kind: 'tonight', phrase: 'tonight' };
  if (/\btomorrow\b/.test(s)) return { kind: 'tomorrow', phrase: 'tomorrow' };
  if (/\btoday\b|\bso far\b|\bthis shift\b/.test(s)) return { kind: 'today', phrase: 'today' };
  if (/\bright now\b|\bat the moment\b|\bcurrently\b|\bnow\b/.test(s)) return { kind: 'now', phrase: 'now' };
  return null;
}
export function parseDuration(s) { // how long a delay or closure lasts: "a day", "18 hours", "two days", "half a day"
  let m;
  if (/\bhalf a day\b/.test(s)) return 12;
  if ((m = s.match(/\b(\d+(?:\.\d+)?|a|an|one|couple of)\s+(hours?|hrs?|h|days?)\b(?!\s+ago)/))) { const n = WN[m[1].split(' ')[0]] || +m[1]; return /^d/.test(m[2]) ? n * 24 : n; }
  if (/\bovernight\b/.test(s)) return 12;
  return null;
}
export function parseMods(s) {
  const o = {};
  let m = s.match(/\b(?:top|best|worst|bottom|highest|lowest|first)\s+(\d+)\b/); if (m) o.n = Math.min(10, +m[1]);
  if (/\b(highest|most|biggest|largest|maximum|max|busiest|greatest|fullest|top|best|leader|leading|heaviest|strongest|furthest ahead)\b/.test(s)) o.rank = 'max';
  if (/\b(lowest|least|smallest|minimum|min|fewest|bottom|emptiest|quietest|weakest|lightest|shortest|tightest)\b/.test(s)) o.rank = 'min';
  if (/\bworst\b/.test(s)) o.rank = 'worst'; else if (/\bbest\b/.test(s)) o.rank = 'best';
  if (/\bwhich (terminal|site|one|depot|airport|product)\b|\bwho has\b|\bwhere is the\b|\bwhere are the\b|\brank\b|\branking\b|\bleague\b/.test(s) && !o.rank) o.rank = 'max';
  if (/\bversus\b|\bcompare\b|\bcompared\b|\bcomparison\b|\bagainst\b|\bor\b|\bthan\b|\bdifference between\b|\bbetween\b/.test(s)) o.compare = true;
  if (/\bhow many\b|\bnumber of\b|\bcount\b/.test(s)) o.count = true;
  if (/\btrend|\btrending\b|\bgoing (up|down)\b|\brising\b|\bfalling\b|\bincreas|\bdecreas|\bclimbing\b|\bdropping\b|\bimproving\b|\bgetting (better|worse)\b|\bover time\b|\bhistory\b/.test(s)) o.trend = true;
  if (/\bwhy\b|\bhow come\b|\bwhat is (causing|driving|behind)\b|\breason\b|\bexplain\b/.test(s)) o.why = true;
  if ((m = s.match(/\b(above|over|more than|greater than|at least|exceed|exceeds|exceeding|below|under|less than|fewer than|at most)\s+(\d+(?:\.\d+)?)/))) o.thr = { op: /above|over|more|greater|least|exceed/.test(m[1]) ? '>' : '<', v: +m[2], pct: new RegExp(m[2] + '\\s*percent').test(s) };
  return o;
}

// ── the model ─────────────────────────────────────────────────────────────
// delexicalised words: entities become placeholders so the model learns the phrasing, not the names
export function delex(norm, ents) {
  const toks = tokens(norm), out = [];
  for (let i = 0; i < toks.length; i++) {
    const e = ents.find(x => x.i === i);
    if (e) { out.push(e.kind === 'term' ? 'TERM' : e.kind === 'prod' || e.kind === 'fam' ? 'PROD' : e.kind === 'vessel' ? 'VESSEL' : e.kind === 'screen' ? 'SCREEN_' + e.id : 'X'); i += e.n - 1; continue; }
    const t = toks[i]; out.push(/^\d+(\.\d+)?$/.test(t) ? (toks[i - 1] === 'tank' ? 'NUM' : 'NUM') : t);
  }
  return out;
}
export function features(words) {
  const f = ['<b>'];
  const w = words.map(x => x.length > 4 && !/^[A-Z_]+$/.test(x) ? x.replace(/(ings?|ed|es|s)$/, '') : x);
  w.forEach((x, i) => { f.push('w:' + x); if (i) f.push('b:' + w[i - 1] + '_' + x); });
  if (w.length) { f.push('s:' + w[0]); f.push('b:<s>_' + w[0]); f.push('e:' + w[w.length - 1]); }
  f.push('n:' + Math.min(6, w.length));
  // character trigrams of the content words, so a misheard word still votes for its intent
  w.forEach(x => { if (/^[a-z]{4,}$/.test(x)) { const p = '_' + x + '_'; for (let i = 0; i + 3 <= p.length; i++) f.push('c:' + p.slice(i, i + 3)); } });
  // the hand-built keyword patterns as features: one weight covers every phrasing a pattern catches, which helps the
  // model with wordings it never saw in training
  const s = ' ' + words.join(' ') + ' '; for (const k in KW) if (KW[k].some(re => re.test(s))) f.push('k:' + k);
  return f;
}
export function scoreModel(model, words) {
  if (!model) return null;
  const L = model.labels, z = new Float64Array(L.length); for (let k = 0; k < L.length; k++) z[k] = model.bias[k] || 0;
  const fs = features(words), seen = new Set();
  for (const f of fs) { if (seen.has(f)) continue; seen.add(f); const ws = model.w[f]; if (!ws) continue; for (let j = 0; j < ws.length; j += 2) z[ws[j]] += ws[j + 1]; }
  let mx = -Infinity; for (const v of z) mx = Math.max(mx, v);
  let sum = 0; const p = Array.from(z, v => { const e = Math.exp(v - mx); sum += e; return e; });
  return L.map((l, k) => ({ intent: l, p: p[k] / sum })).sort((a, b) => b.p - a.p);
}

// hand rules: short commands whose meaning is fixed, and phrasings the model must never miss
const RULES = [
  [/^(yes|yeah|yep|yup|sure|please do|do it|go ahead|ok|okay|alright|all right|yes please|sounds good|absolutely|please|correct|right|that one|open it|show me)( please| thanks)?$/, 'yes'],
  [/^(no|nope|nah|no thanks|no thank you|not now|do not|dont|never mind|nevermind|that is all|that is it|all good)$/, 'no'],
  [/^(go on|tell me more|more|and then|continue|keep going|what else|anything else|more detail|more details|details)$/, 'more'],
  [/^(stop|cancel|quiet|shut up|be quiet|stop talking|enough|hush|silence)$/, 'cancel'],
  [/^(next|next one|next view|next slide|skip|move on|forward)$/, 'next'], [/^(previous|previous one|previous view|go back|back|last one|prev)$/, 'prev'],
  [/^(pause|hold|hold it|freeze|hold on|stay|stay here|hold this|wait)$/, 'pause'], [/^(resume|play|carry on|continue the cycle|keep cycling|unpause|start again|go|cycle)$/, 'resume'],
  [/^(thanks|thank you|cheers|thank you very much|thanks a lot|great thanks|nice one|ta|terima kasih|makasih)$/, 'thanks'],
  [/^(hi|hello|hey|good morning|good afternoon|good evening|morning|halo|selamat pagi|selamat siang|selamat sore|evening|afternoon)( terminal)?$/, 'greet'],
];
// fillers around a short command ("could you tell me… hello mate", "um cancel for me") do not change it
const LEAD = /^((um|uh|er|so|okay|ok|well|like|real quick|quick question|hey|terminal|can you|could you|tell me|i want to know|i wanna know|do you know|please)\s+)+/;
const TAIL = /(\s+(please|mate|then|for me|thanks|thank you|now|um|uh))+$/;
export function ruleIntent(norm) {
  const forms = [norm]; const c = norm.replace(LEAD, '').replace(TAIL, ''); if (c && c !== norm) forms.push(c);
  for (const f of forms) for (const [re, i] of RULES) if (re.test(f)) return i;
  return null;
}
// the hand-built scorer: keyword patterns per intent over the delexicalised sentence. It is the fallback when the model
// file cannot load, and the evaluation compares it with the model (tools/voice-eval.mjs).
const KW = {
  status: [/\bstate of TERM\b/, /\bhow (is|are) (things )?(at |in )?TERM\b/, /\bstatus (of|for|on) TERM\b|\bTERM status\b/, /\btell me about TERM\b/, /\b(happening|going on) at TERM\b/, /\bupdate on TERM\b|\brundown (on|for) TERM\b/, /\bis TERM ok\b/, /\bcheck on TERM\b/, /\bsituation at TERM\b/],
  brief: [/\bbrief/, /\bsummar/, /\bbig picture\b/, /\bcatch me up\b/, /\bcatch\b.*\bup\b/, /\bhow is the SCREEN_network\b|\bSCREEN_network (summary|overview|status)\b/, /\bneed to know\b/, /\bhandover\b/, /\ball the terminals\b/, /\boverall\b/],
  fill: [/\bfull\b|\bfuller\b|\bfullest\b|\bemptiest\b/, /\bfill\b/, /\blevel of\b/],
  stock: [/\bhow much PROD\b(?! can)/, /\bstock\b(?! out)(?!.* worth\b)/, /\binventory\b/, /\bkilolitres of\b/, /\bwhat is in tank\b/, /\bhave we got\b/],
  ullage: [/\bullage\b/, /\broom\b/, /\bspace\b/, /\bspare capacity\b/, /\bcan TERM take\b/, /\bhow much (more )?PROD can\b/],
  capacity: [/\bcapacity of\b/, /\bhow big\b/, /\bstorage capacity\b/, /\bhow many tanks\b/],
  cover: [/\bcover\b/, /\bdays of (stock|PROD)\b/, /\bhow long will\b/, /\blast at\b/],
  runout: [/\brun(s)? out\b/, /\brun dry\b/, /\bstock ?outs?\b/, /\bruns? out first\b/],
  inflow: [/\bcoming in(to)?\b/, /\breceiv/, /\binbound\b/, /\bflowing into\b/, /\breceipts\b/],
  outflow: [/\bgoing out\b/, /\bdispatch/, /\boutbound\b/, /\bsending out\b/, /\bleaving\b/],
  throughput: [/\bbusiest terminal|\bbusy is\b|\bbusier\b|\bquietest\b/, /\bthroughput\b/, /\bmove (today|this)/, /\bdid TERM move\b/],
  trucks: [/\btrucks?\b/, /\btankers\b|\blorries\b/, /\bgantry\b/, /\bloads\b|\bloaded\b/],
  turnaround: [/\bturnaround\b/, /\bwait at\b/, /\bgate to gate\b/],
  ships: [/\bat berth\b/, /\balongside\b/, /\bships? (at|in) TERM\b/, /\bat anchor\b/, /\bwaiting\b/, /\bdischarging\b/, /\bberth status\b/, /\bhow many (ships|vessels)\b/],
  arrivals: [/\barriv/, /\bdue\b/, /\bnext ship\b/, /\bcoming in (today|tonight|tomorrow)\b/, /\bnext (cargo|receipt)\b/, /\bexpected\b|\bupcoming\b/],
  vessel: [/\bwhere is VESSEL\b/, /\bVESSEL\b/],
  late: [/\blate\b|\bdelayed\b|\bon time\b/],
  occupancy: [/\boccupancy\b/, /\butilisation\b/, /\bbusy are the berths\b|\bbusiest berths\b/],
  demurrage: [/\bdemurrage\b/, /\blaytime\b/],
  fees: [/\bfees?\b/, /\brevenue\b/, /\bearn/],
  margin: [/\bmargin\b/, /\bprofit/, /\bmakes? the most money\b/, /\b(SCREEN_)?(money|cash)\b.*\b(make|made|making|earn|earned)\b/, /\b(make|made|making|earn|earned)\b.*\b(SCREEN_)?money\b/, /\bbottom line\b/],
  cost: [/\bcosts?\b/, /\bopex\b/, /\bspending\b/, /\bexpensive\b/],
  value: [/\bworth\b/, /\bvalue\b/, /\bstock worth\b/],
  losses: [/\bloss/, /\bgains?\b/, /\btolerance\b/],
  quality: [/\bquality\b/, /\bspec\b/, /\bsamples\b|\blab\b/, /\bseries (are )?drifting\b/, /\bbatches\b/, /\bholds\b/],
  equipment: [/\bequipment\b/, /\bpumps\b/, /\bmaintenance\b/, /\bwork orders\b/, /\bmeters?\b/, /\bmeters? drifting\b/, /\binspections\b/, /\bbroken\b/],
  alarms: [/\balarm/, /\balerts?\b/, /\bexceptions\b/],
  safety: [/\bsafety\b/, /\bnear miss/, /\bincidents?\b/, /\binjury\b/, /\bpermits\b/],
  energy: [/\benergy\b|\bSCREEN_energy\b/, /\bpower\b/, /\belectricity\b/, /\bmegawatt/, /\bkilowatt/],
  steam: [/\bsteam\b/, /\bboiler\b/],
  co2: [/\bco2\b/, /\bemissions\b/, /\bcarbon\b/],
  weather: [/\bweather\b/, /\bwindy\b|\bwind\b/, /\bwaves\b|\bsea state\b/, /\brain/, /\bstorms?\b/],
  closures: [/\bclosed\b|\bclosures?\b|\bclose\b/, /\bcan ships berth\b/],
  stations: [/\bstations?\b|\bSCREEN_stations\b/, /\bspbu\b/, /\brunning (low|dry)\b/],
  fx: [/\bexchange rate\b/, /\brupiah\b/, /\bdollar\b/, /\bfx\b/, /\busd\b/],
  price: [/\bprices?\b/, /\bbrent\b|\bcrude\b/, /\bbarrel\b/, /\btrading at\b/],
  blends: [/\bblend/, /\bSCREEN_blending\b/],
  time: [/\bwhat time\b/, /\blocal time\b/, /\bthe time\b/],
  open: [/^(open|show|go to|take me to|bring up|display|pull up|switch to|put)\b/, /\bbig screen\b|\bon the wall\b/, /\b3d\b/, /\b(open|show|pull up|bring up|go to)\b.*\bpage\b/, /\bpull ?up\b/],
  whatif: [/\bwhat if\b|\bSCREEN_whatif\b/, /\bif VESSEL\b/, /\bscenario\b/, /\bsimulate\b/],
  report: [/\breport\b|\bSCREEN_reports\b/],
  pause: [/\bpause\b/, /\bhold (this|it)\b/, /\bstop cycling\b/, /\bfreeze\b/, /\bstay on\b/], resume: [/\bresume\b/, /\bcarry on\b/, /\bcycling again\b/, /\bunpause\b/],
  next: [/^next\b|\bnext (view|one)\b/, /\bskip\b/, /\bmove on\b/], prev: [/\bprevious\b/, /\bgo back\b/, /\bback one\b/, /\blast one again\b/],
  help: [/\bhelp\b/, /\bwhat can (i|you)\b/, /\bexamples\b/, /\bhow does this work\b/, /\bwhat do you know\b/],
  who: [/\bwho are you\b|\bwhat are you\b/, /\byour name\b/, /\brobot\b/, /\bwho made you\b/, /\bare you listening\b/],
};
export function keywordScores(words) {
  const s = ' ' + words.join(' ') + ' ', out = [];
  for (const k in KW) { let n = 0; KW[k].forEach(re => { if (re.test(s)) n++; }); if (n) out.push({ intent: k, p: n }); }
  out.sort((a, b) => b.p - a.p); const tot = out.reduce((a, x) => a + x.p, 0) || 1;
  return out.map(x => ({ intent: x.intent, p: x.p / tot }));
}

// ── parse ─────────────────────────────────────────────────────────────────
export let ENS = 0.6; // the keyword scorer's share in the ensemble (tuned on the dev split by tools/voice-eval.mjs)
export const setEnsemble = v => { ENS = v; };
export function parse(text, lex, model, o = {}) {
  if (model && !model._known) model._known = new Set([...COMMON, ...(model.known || [])]);
  const norm = normalize(text), ents = matchEntities(norm, lex, o.known || (model && model._known) || COMMON);
  const words = delex(norm, ents);
  const terms = [], prods = [], vessels = [], screens = [], ambiguous = [];
  ents.forEach(e => {
    if (e.kind === 'term' && !terms.includes(e.id)) { terms.push(e.id); if (e.alts.length) ambiguous.push({ kind: 'term', ids: [e.id, ...e.alts], heard: e.heard }); }
    if (e.kind === 'prod') prods.push({ codes: [e.id], said: e.phrase });
    if (e.kind === 'fam') prods.push({ codes: PROD_FAMILIES[e.id], said: e.id, fam: true });
    if (e.kind === 'vessel' && !vessels.includes(e.id)) { vessels.push(e.id); if (e.alts.length) ambiguous.push({ kind: 'vessel', ids: [e.id, ...e.alts], heard: e.heard }); }
    if (e.kind === 'screen') screens.push(e.id);
  });
  const tm = norm.match(/\btank (\d{1,2})\b/), tank = tm ? 'T-' + String(+tm[1]).padStart(2, '0') : null;
  const rule = o.mode === 'model' ? null : ruleIntent(norm), mode = o.mode || (model ? 'ensemble' : 'keywords');
  let scored = mode === 'keywords' || !model ? keywordScores(words) : scoreModel(model, words);
  if (mode === 'ensemble' && model) { const kw = keywordScores(words), m = new Map(scored.map(x => [x.intent, x.p * (1 - ENS)])); kw.forEach(x => m.set(x.intent, (m.get(x.intent) || 0) + x.p * ENS)); scored = [...m].map(([intent, p]) => ({ intent, p })).sort((a, b) => b.p - a.p); }
  let intent = rule || (scored[0] && scored[0].intent) || 'unknown', conf = rule ? 1 : scored[0] ? scored[0].p : 0;
  const second = scored[1] && !rule ? scored[1] : null;
  // an utterance that is only an entity ("Surabaya?", "and diesel?", "what about Makassar") carries on the last question
  const content = words.filter(w => !/^(what|about|and|the|then|for|at|in|of|with|TERM|PROD|VESSEL|NUM|tank|please|ok|okay|so|now|also|too|same|there|instead|one|over|try|how)$/.test(w));
  if (!rule && (terms.length || prods.length || vessels.length || tank) && !content.length) { intent = 'about'; conf = Math.max(conf, 0.9); }
  return { text, norm, words, intent, conf, second, scored: scored.slice(0, 4), ents, terms, prods, vessels, tank, screens, ambiguous, time: parseTime(norm), dur: parseDuration(norm), mods: parseMods(norm), rule: !!rule };
}
// how well a transcript fits the domain: used to pick among the speech engine's alternatives
export function domainScore(p) {
  const e = p.ents.reduce((a, x) => a + x.sc * (x.kind === 'screen' ? 0.4 : 1), 0);
  return Math.min(1, p.conf) * 1.2 + Math.min(2, e) * 0.5 + (p.intent === 'unknown' ? -1 : 0);
}
export function pickAlternative(alts, lex, model, o = {}) {
  if (!alts || !alts.length) return null;
  const rows = alts.map((a, k) => { const t = typeof a === 'string' ? a : a.transcript, c = typeof a === 'string' ? 1 - k * 0.1 : (a.confidence || Math.max(0.05, 0.9 - k * 0.15)); const p = parse(t, lex, model, o); return { t, asr: c, p, score: domainScore(p) + c * 0.6 - k * 0.04 }; });
  rows.sort((a, b) => b.score - a.score);
  return rows[0];
}
export const NLU = { COMMON, PROD_FAMILIES, TERM_ALIASES, PROD_ALIASES };
