// Train the voice assistant's intent model: multinomial logistic regression (softmax) over the words, word pairs and
// character trigrams of each question with its entities replaced by placeholders (voice-nlu.js does the same at runtime).
// Adagrad, a few epochs, then small weights are dropped and the rest rounded, so the file stays small.
//   node tools/voice-corpus.mjs && node tools/voice-train.mjs      writes voice-model.json (shipped with the pages)
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
const imp = f => { const [p, q] = f.split('?'); return import(pathToFileURL(path.join(ROOT, p)).href + (q ? '?' + q : '')); };
const DIR = path.join(ROOT, 'tools', 'voice-corpus');
export const load = k => fs.readFileSync(path.join(DIR, k + '.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

export async function setup() {
  const D = await imp('data.js'); D.tick();
  const N = await imp('voice-nlu.js'), meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8'));
  const lex = N.buildLexicon(D, meta.vessels);
  const known = new Set([...N.NLU.COMMON]); meta.vocab.forEach(w => N.normalize(w).split(' ').forEach(x => x && !/^\d/.test(x) && known.add(x)));
  return { D, N, lex, known, meta };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t0 = Date.now(), { N, lex, known } = await setup();
  const train = load('train'), dev = load('dev');
  const featsOf = x => { const norm = N.normalize(x.text), ents = N.matchEntities(norm, lex, known); return N.features(N.delex(norm, ents)); };
  const labels = [...new Set(train.map(x => x.intent))].sort(), L = labels.length, li = Object.fromEntries(labels.map((l, i) => [l, i]));
  // feature index: kept when seen at least twice
  const cnt = new Map(), X = train.map(x => { const f = [...new Set(featsOf(x))]; f.forEach(k => cnt.set(k, (cnt.get(k) || 0) + 1)); return f; });
  const fid = new Map(); [...cnt].forEach(([k, c]) => { if (c >= 2) fid.set(k, fid.size); });
  const F = fid.size, Wt = new Float32Array(F * L), G = new Float32Array(F * L).fill(1e-6), B = new Float32Array(L), GB = new Float32Array(L).fill(1e-6);
  const Xi = X.map(f => f.map(k => fid.get(k)).filter(v => v != null)), Y = train.map(x => li[x.intent]);
  console.log(`${train.length} examples, ${F} features, ${L} intents (${((Date.now() - t0) / 1000).toFixed(1)} s to featurise)`);
  const lr = 0.4, l2 = +(process.env.L2 || 2e-6), z = new Float64Array(L), order = Xi.map((_, i) => i);
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  // FTRL-Proximal with an L1 penalty (McMahan et al.): most weights stay exactly zero, so the model ships small
  const ALPHA = +(process.env.ALPHA || 0.3), BETA = 1, L1 = +(process.env.L1 || 0.6), L2F = +(process.env.L2 || 0.01);
  const Zs = new Float32Array(F * L), Ns = new Float32Array(F * L);
  const wOf = o => { const zz = Zs[o]; if (Math.abs(zz) <= L1) return 0; return -(zz - Math.sign(zz) * L1) / ((BETA + Math.sqrt(Ns[o])) / ALPHA + L2F); };
  void lr; void l2; void G; void GB;
  for (let ep = 0; ep < +(process.env.EPOCHS || 6); ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    let loss = 0;
    for (const n of order) {
      const f = Xi[n], y = Y[n];
      for (let k = 0; k < L; k++) z[k] = B[k];
      for (const a of f) { const o = a * L; for (let k = 0; k < L; k++) { const v = wOf(o + k); Wt[o + k] = v; z[k] += v; } }
      let mx = -Infinity; for (let k = 0; k < L; k++) mx = Math.max(mx, z[k]);
      let s = 0; for (let k = 0; k < L; k++) { z[k] = Math.exp(z[k] - mx); s += z[k]; }
      loss -= Math.log(z[y] / s + 1e-12);
      for (let k = 0; k < L; k++) {
        const g = z[k] / s - (k === y ? 1 : 0); if (Math.abs(g) < 1e-5) continue;
        GB[k] += g * g; B[k] -= 0.3 * g / Math.sqrt(GB[k]);
        for (const a of f) { const o = a * L + k, sig = (Math.sqrt(Ns[o] + g * g) - Math.sqrt(Ns[o])) / ALPHA; Zs[o] += g - sig * Wt[o]; Ns[o] += g * g; }
      }
    }
    console.log(`epoch ${ep + 1}: loss ${(loss / order.length).toFixed(4)}`);
  }
  for (let o = 0; o < F * L; o++) Wt[o] = wOf(o);
  // export: sparse, rounded to two decimals
  const w = {}; let kept = 0;
  for (const [k, a] of fid) { const row = []; for (let j = 0; j < L; j++) { const v = Wt[a * L + j]; if (Math.abs(v) >= 0.02) { row.push(j, Math.round(v * 100) / 100); kept++; } } if (row.length) w[k] = row; }
  const model = { v: 1, trained: new Date().toISOString().slice(0, 10), labels, bias: Array.from(B, v => Math.round(v * 100) / 100), known: [...known].filter(x => !N.NLU.COMMON.has(x)).sort(), w };
  // quick check on the dev split (model only, no rules): the full evaluation is tools/voice-eval.mjs
  let ok = 0; dev.forEach(x => { const norm = N.normalize(x.text), ents = N.matchEntities(norm, lex, known), s = N.scoreModel(model, N.delex(norm, ents)); if (s[0].intent === x.intent) ok++; });
  const json = JSON.stringify(model); fs.writeFileSync(path.join(ROOT, 'voice-model.json'), json);
  const gz = (await import('zlib')).gzipSync(json).length;
  console.log(`dev intent accuracy (model only) ${(ok / dev.length * 100).toFixed(2)} % · ${kept} weights · ${(json.length / 1024).toFixed(0)} KB, ${(gz / 1024).toFixed(0)} KB gzipped · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
