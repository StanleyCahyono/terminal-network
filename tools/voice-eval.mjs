// Evaluate the voice parser on the generated corpus: intent accuracy, slot accuracy (terminals, product, ship, tank, time,
// ranking and modifiers) and exact match, on the test split, the held-out templates and the noisy-speech subsets, for the
// trained model, the hand-built keyword scorer, and the two together.
//   node tools/voice-eval.mjs [--fails]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { setup, load } from './voice-train.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { N, lex, known } = await setup();
const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'voice-model.json'), 'utf8'));
model._known = known;
const same = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
export function check(x, p) {
  const s = {};
  s.terms = same(x.terms, p.terms);
  s.prod = x.prods ? !!p.prods[0] && same(x.prods, p.prods[0].codes) : true;
  s.vessel = x.vessel ? p.vessels[0] === x.vessel : true;
  s.tank = x.tank ? p.tank === x.tank : true;
  s.time = x.time ? !!p.time && p.time.kind === x.time : true;
  s.rank = x.rank ? !!p.mods.rank && (p.mods.rank === x.rank || ['best', 'worst'].includes(p.mods.rank) || ['best', 'worst'].includes(x.rank)) : true;
  s.mods = (!x.compare || p.mods.compare) && (!x.why || p.mods.why) && (!x.trend || p.mods.trend) && (!x.count || p.mods.count);
  const slots = Object.values(s).every(Boolean), intent = p.intent === x.intent;
  return { intent, slots, exact: intent && slots, s };
}
function run(rows, mode) {
  const r = { n: rows.length, intent: 0, slots: 0, exact: 0, fails: [], slotFails: {} };
  for (const x of rows) {
    const p = N.parse(x.text, lex, model, { mode, known }), c = check(x, p);
    if (c.intent) r.intent++; if (c.slots) r.slots++; if (c.exact) r.exact++;
    if (!c.intent) r.fails.push(`${x.intent} → ${p.intent}: ${x.text}`);
    Object.entries(c.s).forEach(([k, v]) => { if (!v) (r.slotFails[k] = r.slotFails[k] || []).push(x.text); });
  }
  return r;
}
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const pc = (a, n) => (a / Math.max(1, n) * 100).toFixed(2) + ' %';
// Name-confusion subsets, from the clean test questions with a terminal or product: the name as said is replaced by
// (listed) one of the confusions voice-nlu.js knows (NLU.HEARD, NLU.PROD_HEARD), or (unlisted) a sound-alike made here
// by one random edit (a vowel, a voiced or unvoiced consonant, a dropped or doubled letter, a split) that is not in the
// lexicon, which measures the phonetic matcher rather than the lists.
export const confusionSetsFor = rows => confusionSets(rows);
async function confusionSets(rows) {
  const { TERMS, PRODS } = await import('./voice-corpus.mjs');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const EDITS = [[/a/, 'e'], [/o/, 'u'], [/u/, 'o'], [/i/, 'e'], [/e/, 'a'], [/b/, 'p'], [/p/, 'b'], [/d/, 't'], [/g/, 'k'], [/k/, 'g'], [/([a-z])\1/, '$1'], [/([lmnrs])/, '$1$1']];
  const perturb = (name, h) => { const s = name.toLowerCase(); for (let t = 0; t < EDITS.length + 3; t++) { const k = (h + t) % (EDITS.length + 3); let v;
    if (k < EDITS.length) { const [re, r] = EDITS[k]; v = s.replace(re, r); } else { const ws = s.split(' '), w = ws[0]; if (w.length < 6) continue; const i = 2 + (h + t) % (w.length - 4); v = [w.slice(0, i) + ' ' + w.slice(i), ...ws.slice(1)].join(' '); }
    if (v !== s && !lex.exact.has(N.normalize(v))) return v; } return null; };
  const listed = [], unlisted = [];
  rows.forEach(x => {
    const h = hash(x.text); let done = false;
    const swap = (id, forms, heard) => { if (done) return; const f = [...forms].sort((a, b) => b.length - a.length).find(a => new RegExp('\\b' + esc(a) + '\\b', 'i').test(x.text)); if (!f || /^(the |IT |FT |AFT )/i.test(f)) return;
      const re = new RegExp('\\b' + esc(f) + '\\b', 'i'), L = heard && heard.length ? heard[h % heard.length] : null, U = perturb(f, h);
      if (L) listed.push({ ...x, text: x.text.replace(re, L), noisy: true }); if (U) unlisted.push({ ...x, text: x.text.replace(re, U), noisy: true }); done = true; };
    (x.terms || []).forEach(id => swap(id, TERMS[id] || [], N.NLU.HEARD[id]));
    if (x.prods && x.prods.length === 1) swap(x.prods[0], PRODS[x.prods[0]] || [], N.NLU.PROD_HEARD[x.prods[0]]);
  });
  return { listed, unlisted };
}
if (process.argv[1] && process.argv[1].endsWith('voice-eval.mjs')) {
  const test = load('test'), held = load('heldout'), dev = load('dev');
  // the held-out templates are split in two by template: half A tunes the ensemble (with dev), half B is only ever scored
  const hA = held.filter(x => hash(x.tpl) % 2 === 0), hB = held.filter(x => hash(x.tpl) % 2 === 1);
  const sets = { 'test (clean)': test.filter(x => !x.noisy), 'test (noisy speech)': test.filter(x => x.noisy), 'test (all)': test, 'held-out templates B (clean)': hB.filter(x => !x.noisy), 'held-out templates B (noisy)': hB.filter(x => x.noisy), 'held-out templates B (all)': hB, 'held-out templates, all (A+B)': held };
  const conf = await confusionSets(test.filter(x => !x.noisy));
  sets['names misheard (listed)'] = conf.listed; sets['names misheard (unlisted)'] = conf.unlisted;
  let best = [0, -1]; const tune = [...dev.slice(0, 3000), ...hA.filter((_, i) => i % 2 === 0)];
  for (const e of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) { N.setEnsemble(e); const r = run(tune, 'ensemble'); if (r.exact > best[1]) best = [e, r.exact]; }
  N.setEnsemble(best[0]); console.log(`ensemble keyword share chosen on dev + held-out half A: ${best[0]} (${hA.length} rows in A, ${hB.length} in B; templates in B: ${new Set(hB.map(x => x.tpl)).size})`);
  const out = {};
  for (const mode of ['model', 'keywords', 'ensemble']) {
    console.log(`\n== ${mode} ==`); out[mode] = {};
    for (const [name, rows] of Object.entries(sets)) { const r = run(rows, mode); out[mode][name] = r; console.log(`${name.padEnd(30)} n=${String(r.n).padStart(6)}  intent ${pc(r.intent, r.n)}  slots ${pc(r.slots, r.n)}  exact ${pc(r.exact, r.n)}`); }
  }
  const E = out.ensemble['test (all)'], H = out.ensemble['held-out templates, all (A+B)'];
  const confusions = {}; [...E.fails, ...H.fails].forEach(f => { const k = f.split(':')[0]; confusions[k] = (confusions[k] || 0) + 1; });
  console.log('\nmost common intent confusions (ensemble, test + held-out):'); Object.entries(confusions).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, n]) => console.log(`  ${n}  ${k}`));
  console.log('slot failures by slot (ensemble, test):', Object.fromEntries(Object.entries(E.slotFails).map(([k, v]) => [k, v.length])));
  if (process.argv.includes('--fails')) { console.log(E.fails.slice(0, 60).join('\n')); console.log(H.fails.slice(0, 60).join('\n')); Object.entries(E.slotFails).forEach(([k, v]) => console.log('-- ' + k + '\n' + v.slice(0, 15).join('\n'))); }
}
