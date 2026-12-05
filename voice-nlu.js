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
  [/\b(?:b|be|bee|bea|b\.|bead|beat)\s*(?:40|forty|for tea|for t|4 0|fourty|fort|forties|4 zero|four zero|four oh)\b/g, 'b40'], [/\bb4 ?0\b/g, 'b40'], [/\b(?:b|be|bee)\s*(?:0|zero|nought|oh|o)\b/g, 'b0'], [/\bb\s?100\b/g, 'b100'],
  [/\br o n\b/g, 'ron'], [/\b(?:ron|rons|ronn|rhon|rom|wrong|run|are|r|iron|aaron|rhone|roan|ran|rome|ronnie)\s*(90|92|95|98)\b/g, 'ron $1'], [/\bron (9) (0|2|5|8)\b/g, 'ron $1$2'], [/\br(90|92|95|98)\b/g, 'ron $1'], [/\boctane\s*(90|92|95|98)\b/g, 'ron $1'], [/\b(90|92|95|98)\s*octane\b/g, 'ron $1'],
  [/\bjet a\s?1\b/g, 'jet a1'], [/\bjet a one\b/g, 'jet a1'], [/\bco 2 e\b|\bco2 e\b|\bco2e\b|\bc o 2\b|\bco2\b|\bcarbon dioxide\b/g, 'co2'],
  [/\bk ?l\b(?! ?h)/g, 'kilolitres'], [/\bkiloliters?\b|\bkilolitres?\b|\bkilo litres?\b|\bkilo liters?\b/g, 'kilolitres'], [/\bper ?cent\b/g, 'percent'],
  [/\b(?:thank|thanks|tang|tanc)\s+(\d{1,2})\b/g, 'tank $1'], [/\b(?:tanks?|tank number|t)\s*(?:#|no\.?|number)?\s*(\d{1,2})\b/g, (m, n) => 'tank ' + (+n)], [/\b(?:tank|tanks)\s+(?:to|too)\b/g, 'tank 2'], [/\b(?:tank|tanks)\s+for\b/g, 'tank 4'], [/\btank won\b/g, 'tank 1'],
  [/\btank tank\b/g, 'tank'], [/\b3 ?d\b|\bthree d\b/g, '3d'],
  [/\b(much|does|of|the|any|price of) after (?=(is|at|in|run|runs|stock|cover|price|left|do|does|have)\b)/g, '$1 avtur '], [/\bhow much (effort|heifer|heva|hever|have a)\b(?= (is|at|in|do|does)\b)/g, 'how much hefa'],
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
// misheard forms: what English speech engines (the browser's and Whisper) write for each name, by hand: phonetic
// neighbours, split and merged words and English look-alikes. Generated variants (syllable splits, spelling swaps) are
// added to these in buildLexicon, and the phonetic matcher catches most of the rest.
const HEARD = {
  CGK: ['suck arnold hatter', 'sukarno hatter', 'soekarno hatter', 'so karno hatta', 'sue karno hatta', 'sukarnohatta', 'soekarnohatta', 'suekarno hata', 'soccer no hatta', 'sukarno hata', 'soekarno hata',
    'sukarno hotter', 'soekarno hotter', 'sue carno hatta', 'so carno hatta', 'sucarno hatta', 'sukarno hutta', 'sukarno harta', 'soekarno harta', 'sukarno', 'sukarno airport', 'sue karno', 'soccer no hata', 'suck are no hatta'],
  BLG: ['bally ongan', 'ballon gun', 'balloon gun', 'bal ongan', 'baloongan', 'ballongan', 'balloon gan', 'balon gun', 'balong an', 'belong an', 'belongan', 'bellongan', 'belong gun', 'balloon gone', 'balloon again',
    'bal longan', 'baloon gan', 'barlongan', 'balon gan', 'blongan', 'ba longan', 'balloon go', 'palongan', 'palomgan', 'balomgan', 'belonging', 'balanggan'],
  DPS: ['new rah rye', 'ngura rai', 'nurah rai', 'ngurai rai', 'gurah rai', 'ngurah rye', 'gura rai', 'nura rai', 'ngura ray', 'new ra rai', 'new rah rai', 'gura rye', 'nooraj rai'],
  KNO: ['koala namu', 'kuala noo', 'quala namu', 'kuala namoo', 'koala name you', 'koala namoo', 'kwala namu', 'kuala na mu', 'qualanamu', 'koalanamu', 'kuala nemu', 'koala new', 'koala nam you', 'kuala namu airport',
    'koala gnamu', 'qual a namu', 'kuala name you', 'koala namo', 'kuala namo'],
  UPG: ['mac assar', 'makaser', 'make a sir', 'make a sar', 'make assar', 'mac a sir', 'mac a sar', 'macasar', 'makka sar', 'maka sar', 'mak assar', 'my cassar', 'mccasar', 'macassa', 'mukassar', 'make us are',
    'make a star', 'makassa', 'makasser', 'mccassar'],
  BOY: ['boy oh lolly', 'boyo lolly', 'boy lolly', 'boyolally', 'boy ola lee', 'boyo lali', 'boy o lally', 'boyolalli', 'boy a lolly', 'boy olly', 'boil alley', 'boyolaly', 'bo yo lali', 'boy o lali',
    'boy holy', 'boyo lally', 'boy lali', 'boil ali', 'boy allie'],
  PLJ: ['palem bang', 'palm bang', 'palembank', 'palemban', 'pa lembang', 'pallam bang', 'pal and bang', 'pelembang'],
  SMB: ['pulau sambo', 'pulo sambu', 'sambo', 'polo sambu', 'pull out sambu', 'pula sambu', 'pulau some boo', 'pulau sam boo', 'paula sambu', 'pool out sambu', 'pulao sambu', 'pull ow sambu', 'pulau samba',
    'pulo sambo', 'polo sambo', 'pull out some boo', 'pulau sambu island', 'pulau sumbu'],
  BIK: ['bee ak', 'biac', 'biack', 'bee yak', 'bee ack', 'be yak', 'biyak', 'beyak', 'bi ak', 'bee ach', 'bia k', 'bee a k', 'viac', 'viak', 'bioch', 'biok', 'byak', 'beak'],
  PNJ: ['pan jang', 'panjan', 'pan young', 'pan jung', 'panjung', 'pan yang', 'pan jan', 'panjing', 'punjang', 'pan jeng', 'pang jang'],
  PLM: ['plum pang', 'plump ang', 'plumpung', 'plum pan', 'pull them pang', 'pulm pang', 'plom pang', 'plumpong', 'plump hang', 'plum bang', 'plum pong', 'blum pang'],
  SBY: ['sura baya', 'sir a buyer', 'sir about ya', 'sir about yeah', 'sura buyer', 'surah baya', 'sora baya', 'so rabaya', 'sue rabaya', 'surabia', 'surabaja', 'soerabaja', 'soerabaya', 'sura by a', 'sir a by a',
    'sura bayer', 'surra baya', 'sir a baya', 'sure a buyer', 'sir rabaya'],
  MLB: ['maser lubrika', 'maiza lubricant', 'my za', 'meiza', 'maiza lubrica', 'maisa lubrika', 'my sa lubrika', 'mesa lubrika', 'maiza lub rika', 'maize a lubrika', 'mice a lubrika', 'maya za', 'meiza lubrika'],
  JUA: ['wanda', 'juan da', 'juwanda', 'jew anda', 'hwanda', 'juan dah'],
  VPK: ['vo pack', 'vowpack', 'fopak', 'vote pack', 'vopack', 'vo pak', 'foe pack', 'vo pac'],
};
// products: the same for codes and brand names (tier-2 phrases; the spoken number forms are in FIXES)
const PROD_HEARD = {
  J2: ['a fur', 'av tour', 'av tur', 'af tour', 'of tour', 'afture', 'avture', 'aftur', 'avtour', 'abtur', 'avatar', 'av two', 'jet a one', 'jet a 1'],
  HEFA: ['heifer', 'hefer', 'hey fa', 'hey far', 'heffa', 'he fa', 'hayfa', 'haifa', 'h e f a', 'hey for', 'heva', 'hever', 'heffer', 'effa', 'hefer s'],
  FAME: ['f a m e', 'faim', 'fayme', 'b 100'],
  R92: ['pert a max', 'pertamacs', 'perta max', 'pertamex', 'pertermax', 'pert to max', 'pertamaks', 'pertemax', 'party max', 'pert max'],
  R90: ['perta lite', 'pertalight', 'pert a light', 'party light', 'pertelite', 'perta light'],
  R98: ['pert a max turbo', 'party max turbo', 'pertamex turbo'],
  B40: ['bio sola', 'biosola'],
  B0: ['dex light', 'dexlight', 'decks light'],
};
// spelling swaps for generated variants: how an English engine often writes each sound
const SWAPS = [[/oe/g, 'u'], [/u/g, 'oe'], [/k/g, 'c'], [/c/g, 'k'], [/ss/g, 's'], [/([^s])s([aeiou])/g, '$1ss$2'], [/ng$/g, 'n'], [/j/g, 'y'], [/y/g, 'j'], [/au/g, 'ow'], [/a$/g, 'er'], [/u$/g, 'oo'], [/^b/g, 'p'], [/^p/g, 'b'], [/^v/g, 'f']];
// "surabaya" → "su rabaya", "sura baya", "suraba ya": a name split where an engine hears two words (before a consonant
// that starts a syllable; "ng" stays together)
export function splits(w) {
  const out = [];
  for (let i = 2; i < w.length - 1; i++) { if (/[aeiou]/.test(w[i]) || !/[aeiou]/.test(w[i + 1]) || (w[i] === 'g' && w[i - 1] === 'n')) continue; const a = w.slice(0, i), b = w.slice(i); if (a.length >= 2 && b.length >= 2) out.push(a + ' ' + b); }
  return out;
}
// systematic variants of a name: merged words, a split at a syllable, one spelling swap; never only common words
export function variants(name, common = new Set()) {
  const n = String(name).toLowerCase().replace(/-/g, ' ').replace(/[^a-z ]/g, '').trim(), ws = n.split(' '), out = new Set();
  if (ws.length > 1) out.add(ws.join(''));
  ws.forEach((w, k) => { if (w.length >= 5) splits(w).forEach(x => out.add([...ws.slice(0, k), x, ...ws.slice(k + 1)].join(' '))); });
  ws.forEach((w, k) => { if (w.length >= 4) SWAPS.forEach(([re, r]) => { const v = w.replace(re, r); if (v !== w && v.length >= 3) out.add([...ws.slice(0, k), v, ...ws.slice(k + 1)].join(' ')); }); });
  out.delete(n); return [...out].filter(v => v.length >= 4 && !v.split(' ').every(x => common.has(x)));
}
// ships: the words of the names, and how they come out
const SHIP_SWAPS = { samudra: ['samudera', 'samodra', 'sam udra', 'samudro', 'samoodra'], kencana: ['kenchana', 'kenkana', 'ken chana', 'kencanna', 'ken jana', 'kenzana', 'kanchana'], bahari: ['bahary', 'ba hari', 'bajari'],
  selatan: ['selatin', 'sela tan', 'salatan'], timur: ['timor', 'teamur'], jaya: ['jaia', 'jayah'], lestari: ['lestary', 'les tari', 'lustari'], kartika: ['cartika', 'kartica'], mutiara: ['mootiara', 'mutiyara', 'muti ara'],
  arunika: ['aronica', 'arunica', 'a runika'], surya: ['suria', 'soorya'], dewi: ['devi', 'dewey'], segara: ['segarra'], kusuma: ['kusoma'], nusantara: ['nusan tara', 'noosantara'] };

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
// o.exact leaves out the misheard forms (the benchmark's "no correction" baseline)
export function buildLexicon(D, extraVessels = [], o = {}) {
  const key = (D.TRANSFERS || []).length + '|' + extraVessels.length + '|' + (D.TERMINALS || []).length;
  if (!o.exact && LEX && LEX.key === key && LEX.D === D) return LEX;
  const P = [], heard = !o.exact, seen = new Set();
  const add = (kind, id, phrase, tier = 1) => { const n = normalize(phrase); if (!n) return; const k = kind + '|' + id + '|' + n; if (seen.has(k)) return; seen.add(k); P.push({ kind, id, n, toks: n.split(' '), flat: n.replace(/ /g, ''), ph: phonetic(n), tier }); };
  (D.TERMINALS || []).forEach(t => {
    add('term', t.id, t.name); if (t.short) { add('term', t.id, t.short); add('term', t.id, t.short.replace(/^(IT|FT|AFT)\s+/, '') + (t.superhub ? '' : '')); }
    add('term', t.id, t.id.toLowerCase(), 1); (TERM_ALIASES[t.id] || []).forEach(a => add('term', t.id, a));
    if (heard) { (HEARD[t.id] || []).forEach(a => add('term', t.id, a, 2)); [t.short && t.short.replace(/^(IT|FT|AFT)\s+/, ''), ...(TERM_ALIASES[t.id] || []).slice(0, 2)].filter(Boolean).forEach(nm => variants(nm, COMMON).forEach(v => add('term', t.id, v, 2))); }
  });
  Object.entries(PROD_ALIASES).forEach(([c, as]) => { if (!D.prod || !D.prod(c)) return; add('prod', c, c.toLowerCase()); as.forEach(a => add('prod', c, a, /^\d+$/.test(a) ? 3 : 1)); const L = D.prod(c).label; if (L) add('prod', c, L); if (heard) (PROD_HEARD[c] || []).forEach(a => add('prod', c, a, 2)); });
  Object.keys(PROD_FAMILIES).forEach(f => add('fam', f, f));
  const vs = new Set([...(D.TRANSFERS || []).map(x => x.vessel).filter(Boolean), ...extraVessels]);
  const firsts = {}; vs.forEach(v => { const w = strip(v).split(' ')[0]; firsts[w] = (firsts[w] || 0) + 1; });
  vs.forEach(v => { const s = strip(v); add('vessel', v, s); const ws = s.split(' '); if (ws.length > 1) { add('vessel', v, ws[0], firsts[ws[0]] === 1 ? 1 : 3); ws.slice(1).forEach(w => { if (!/^\d+$/.test(w)) add('vessel', v, w, 3); }); }
    if (heard) { ws.forEach((w, k) => (SHIP_SWAPS[w] || []).forEach(x => add('vessel', v, [...ws.slice(0, k), x, ...ws.slice(k + 1)].join(' '), 2))); if (ws.length > 1) add('vessel', v, ws.join(''), 2); if (ws.length > 1 && firsts[ws[0]] === 1) (SHIP_SWAPS[ws[0]] || []).forEach(x => add('vessel', v, x, 3)); } });
  Object.entries(SCREEN_WORDS).forEach(([k, ws]) => ws.forEach(w => add('screen', k, w)));
  const exact = new Map(); P.forEach(p => { p.phf = phonetic(p.flat); if (!exact.has(p.n)) exact.set(p.n, []); exact.get(p.n).push(p); });
  const L = { key, D, P, exact, vessels: [...vs] };
  if (!o.exact) LEX = L;
  return L;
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
export function matchEntities(text, lex, known = COMMON, o = {}) {
  const toks = tokens(text), cands = [], W = windows(toks), hit = new Array(toks.length).fill(false);
  const push = (p, w, sc) => cands.push({ kind: p.kind, id: p.id, i: w.i, n: w.n, sc: sc - (p.tier - 1) * 0.06 + w.n * 0.02, tier: p.tier, phrase: p.n, heard: w.s });
  // exact phrases first (a map lookup); then fuzzy and phonetic matching only where nothing matched and a word is unfamiliar
  for (const w of W) { const ps = lex.exact.get(w.s); if (ps) { ps.forEach(p => push(p, w, 1 + (w.n - 1) * 0.03)); for (let k = 0; k < w.n; k++) hit[w.i + k] = true; } }
  for (const w of (o.exact ? [] : W)) {
    let free = true, unknown = false;
    for (let k = 0; k < w.n; k++) { const x = toks[w.i + k]; if (hit[w.i + k]) free = false; if (!known.has(x) && !/^\d/.test(x)) unknown = true; }
    if (!free || !unknown) continue;
    if (w.n > 1 && (known.has(toks[w.i]) || known.has(toks[w.i + w.n - 1]))) continue; // a fuzzy phrase never starts or ends on an ordinary word ("after run out at" is not "AFT Soekarno-Hatta")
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
        // a short name one sound off ("biek", "maeza"): same first letter and length, one letter different, and not near an ordinary word
        else if (w.n === 1 && p.toks.length === 1 && flat.length >= 4 && flat.length <= 6 && flat[0] === p.flat[0] && Math.abs(flat.length - p.flat.length) <= 1 && lev(flat, p.flat) === 1 && kn < 0.86 && p.kind !== "vessel") sc = 0.8;
        else if (A.length >= 3 && p.phf && A[0] === p.phf[0] && jw >= 0.72) { const ps = 1 - lev(A, p.phf) / Math.max(A.length, p.phf.length); if (ps >= 0.8 || (ps >= 0.66 && A.length >= 6)) sc = 0.7 + ps * 0.15; }
      }
      if (sc > 0) push(p, w, sc);
    }
  }
  // greedy: best first (a longer exact phrase beats a shorter one: "boy oh lolly" is Boyolali, not "boy"); overlapping spans give way. Ties of the same span are kept as alternatives (ambiguity).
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
  const norm = normalize(text), ents = matchEntities(norm, lex, o.known || (model && model._known) || COMMON, o);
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
// A name the engine wrote correctly counts for more than one repaired from a misheard form, so when two alternatives
// read the same, the one that spelt it right wins.
export function domainScore(p) {
  const e = p.ents.reduce((a, x) => a + (x.sc - (x.tier === 2 ? 0.4 : 0)) * (x.kind === 'screen' ? 0.4 : 1), 0);
  return Math.min(1, p.conf) * 1.2 + Math.min(2, e) * 0.5 + (p.intent === 'unknown' ? -1 : 0);
}
// alts: the speech engines' readings, best first: strings, or { transcript, confidence, source }. Whisper's reading
// (source 'whisper') arrives with its own confidence; the browser's come with theirs.
export function pickAlternative(alts, lex, model, o = {}) {
  if (!alts || !alts.length) return null;
  const rows = alts.filter(a => (typeof a === 'string' ? a : a && a.transcript || '').trim()).map((a, k) => { const t = typeof a === 'string' ? a : a.transcript, c = typeof a === 'string' ? 1 - k * 0.1 : (a.confidence || Math.max(0.05, 0.9 - k * 0.15)); const p = parse(t, lex, model, o); return { t, asr: c, p, source: (a && a.source) || 'browser', score: domainScore(p) + c * 0.6 - k * 0.04 }; });
  if (!rows.length) return null;
  rows.sort((a, b) => b.score - a.score);
  return rows[0];
}
// Whisper's prompt: the names it should expect, written the way the network writes them. Whisper reads it as text
// said just before, so the spellings carry over. Kept well under Whisper's limit of 223 prompt tokens.
export function domainPrompt(lex, style = 'question') {
  const ships = lex && lex.vessels ? [...new Set(lex.vessels.map(v => v.replace(/^(MT|SPOB) /, '')))] : [];
  if (style === 'list') {
    const words = [...new Set(ships.flatMap(v => v.split(' ')))].filter(w => /^[A-Z][a-z]{3,}$/.test(w));
    const common = words.map(w => [w, ships.filter(v => v.split(' ').includes(w)).length]).sort((x, y) => y[1] - x[1]).slice(0, 10).map(x => x[0]);
    return 'Plumpang, Surabaya, Makassar, Balongan, Boyolali, Panjang, Biak, Pulau Sambu, Palembang, Juanda, Soekarno-Hatta, Ngurah Rai, Kualanamu, Vopak, Maiza Lubrika. '
      + 'RON 92, Pertamax, Pertalite, B40, FAME, HEFA, avtur, Jet A-1, SAF, ullage, demurrage. MT Kencana Samudra' + (common.length ? ', ' + common.join(', ') : '') + '.';
  }
  // questions like the ones people ask, so the punctuation and casing carry over too
  const named = ['Kencana Samudra', ...ships.filter(v => v !== 'Kencana Samudra')].slice(0, 5);
  return 'How much RON 92, Pertamax, Pertalite, B40, FAME, HEFA and avtur is at Plumpang, Surabaya, Makassar, Balongan, Boyolali, Panjang, Biak and Pulau Sambu? '
    + 'Weather at Palembang, Juanda, Soekarno-Hatta, Ngurah Rai, Kualanamu, Vopak and Maiza Lubrika. Where is the ' + named.join(', the ') + '?';
}
// whether a reading can be answered without a second opinion: a clear question, every name matched exactly (not
// through a mishearing), and no word the assistant doesn't know (a misheard name usually leaves one: "how full is my car")
export function confident(p, model) {
  if (!p || p.intent === 'unknown' || p.conf < 0.8 || (p.ambiguous && p.ambiguous.length)) return false;
  if (!p.ents.every(x => x.tier === 1 && x.sc >= 0.95)) return false;
  const kw = model && model.w ? model.w : {}, kn = new Set(model && model.known || []);
  return p.words.every(w => /^[A-Z_]+$/.test(w) || /^\d/.test(w) || COMMON.has(w) || kn.has(w) || ('w:' + w) in kw || ('w:' + w.replace(/s$/, '')) in kw);
}
export const NLU = { COMMON, PROD_FAMILIES, TERM_ALIASES, PROD_ALIASES, HEARD, PROD_HEARD, SHIP_SWAPS };
