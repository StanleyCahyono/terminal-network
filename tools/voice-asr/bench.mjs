// Speech benchmark for the voice assistant: Whisper (base and small, the same OpenAI weights the browser runs, int8)
// on synthetic spoken questions, with and without the domain prompt, scored on word error rate, on the hard names, and
// on what our parser makes of the transcript with and without its correction layer.
//
// Synthetic voices are not people: treat the numbers as a comparison between set-ups, not as a promise of accuracy.
//
// Set-up (everything goes in the git-ignored work folder, nothing is committed):
//   cd tools/voice-asr/work && npm init -y && npm i @huggingface/transformers@3.8.1 --onnxruntime-node-install-cuda=skip
//   put sherpa-onnx-whisper-base/ and sherpa-onnx-whisper-small/ (k2-fsa/sherpa-onnx release "asr-models") in work/models,
//   and Piper voices (<name>.onnx + .onnx.json) in work/voices; pip install piper-tts
//   for f in config generation_config preprocessor_config tokenizer tokenizer_config; do curl -sL --create-dirs \
//     -o work/hf/onnx-community/whisper-base/$f.json https://huggingface.co/onnx-community/whisper-base/resolve/main/$f.json; done
// Run:
//   node tools/voice-asr/bench.mjs questions      writes work/questions.json
//   python3 -I tools/voice-asr/synth.py           writes work/audio/*.wav
//   node tools/voice-asr/bench.mjs run [base,small] [--prompts=none,list,question] [--misses]   transcribes (cached in work/transcripts.json) and prints the table
//
// Why these model files: the browser loads onnx-community/whisper-base through transformers.js. The ONNX exports from
// sherpa-onnx carry the same weights with int8 quantisation, and are decoded here with the same feature extractor and
// tokenizer (transformers.js) and the same prompt layout (<|startofprev|> prompt <|startoftranscript|><|en|>
// <|transcribe|><|notimestamps|>), greedy, as the browser worker does.
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { createRequire } from 'module';
import { QUESTIONS, NAMES } from './questions.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const WORK = process.env.ASR_WORK || path.join(HERE, 'work');
const cmd = process.argv[2] || 'run';

if (cmd === 'questions') {
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(path.join(WORK, 'questions.json'), JSON.stringify(QUESTIONS, null, 1));
  console.log(`${QUESTIONS.length} questions → ${path.join(WORK, 'questions.json')}`);
  process.exit(0);
}

const req = createRequire(path.join(WORK, 'package.json'));
const ort = req('onnxruntime-node');
const Tm = await import(pathToFileURL(req.resolve('@huggingface/transformers')).href), T = Tm.AutoProcessor ? Tm : Tm.default;
const { setup } = await import(pathToFileURL(path.join(ROOT, 'tools', 'voice-train.mjs')).href);
const { check } = await import(pathToFileURL(path.join(ROOT, 'tools', 'voice-eval.mjs')).href);
const { N, lex, known } = await setup();
const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'voice-model.json'), 'utf8')); model._known = known;

// ── audio ──
function readWav(f) { // 16-bit PCM mono 16 kHz, as synth.py writes it
  const b = fs.readFileSync(f); let o = 12, fmt = null;
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12) }; if (id === 'data') { const s = new Float32Array(n / 2); for (let i = 0; i < s.length; i++) s[i] = b.readInt16LE(o + 8 + i * 2) / 32768; if (fmt.sr !== 16000 || fmt.ch !== 1) throw new Error('want 16 kHz mono: ' + f); return s; } o += 8 + n + (n & 1); }
  throw new Error('no data chunk: ' + f);
}

// ── Whisper, greedy, with an optional prompt ──
T.env.localModelPath = path.join(WORK, 'hf') + '/'; T.env.allowRemoteModels = false; // the small config and tokenizer files, fetched once with curl (see the set-up)
const proc = await T.AutoProcessor.from_pretrained('onnx-community/whisper-base');
const tok = await T.AutoTokenizer.from_pretrained('onnx-community/whisper-base');
const gen = JSON.parse(fs.readFileSync(path.join(WORK, 'hf', 'onnx-community', 'whisper-base', 'generation_config.json'), 'utf8'));
const SOT = 50258, EN = 50259, TRANSCRIBE = 50359, NOTS = 50363, PREV = 50361, EOT = 50257;
const suppress = new Set(gen.suppress_tokens || []);
async function loadModel(size) {
  const dir = path.join(WORK, 'models', 'sherpa-onnx-whisper-' + size);
  const opt = { intraOpNumThreads: 4, graphOptimizationLevel: 'all' };
  const enc = await ort.InferenceSession.create(path.join(dir, size + '-encoder.int8.onnx'), opt), dec = await ort.InferenceSession.create(path.join(dir, size + '-decoder.int8.onnx'), opt);
  const meta = { small: { L: 12, d: 768 }, base: { L: 6, d: 512 } }[size];
  return { enc, dec, ...meta };
}
export function promptIds(text) { return text ? [PREV, ...tok.encode(' ' + text.trim(), { add_special_tokens: false })] : []; }
async function transcribe(M, audio, prompt) {
  const { input_features } = await proc(audio);
  const mel = new ort.Tensor('float32', input_features.data, input_features.dims);
  const t0 = performance.now();
  const { n_layer_cross_k: ck, n_layer_cross_v: cv } = await M.enc.run({ mel });
  const init = [...promptIds(prompt), SOT, EN, TRANSCRIBE, NOTS];
  let kc = new ort.Tensor('float32', new Float32Array(M.L * 448 * M.d), [M.L, 1, 448, M.d]), vc = new ort.Tensor('float32', new Float32Array(M.L * 448 * M.d), [M.L, 1, 448, M.d]);
  let toks = init, off = 0; const outTok = [];
  for (let step = 0; step < 96; step++) {
    const r = await M.dec.run({ tokens: new ort.Tensor('int64', BigInt64Array.from(toks.map(BigInt)), [1, toks.length]), in_n_layer_self_k_cache: kc, in_n_layer_self_v_cache: vc, n_layer_cross_k: ck, n_layer_cross_v: cv, offset: new ort.Tensor('int64', BigInt64Array.from([BigInt(off)]), [1]) });
    off += toks.length; kc = r.out_n_layer_self_k_cache; vc = r.out_n_layer_self_v_cache;
    const V = r.logits.dims[2], lg = r.logits.data.subarray((r.logits.dims[1] - 1) * V, r.logits.dims[1] * V);
    let best = -1, bv = -Infinity;
    for (let i = 0; i < V; i++) { if (suppress.has(i) || (i > EOT)) continue; if (step === 0 && (i === 220 || i === EOT)) continue; if (lg[i] > bv) { bv = lg[i]; best = i; } }
    if (best === EOT) break;
    outTok.push(best); toks = [best];
    if (outTok.length > 12 && outTok.slice(-6).join() === outTok.slice(-12, -6).join()) break; // a loop
  }
  return { text: tok.decode(outTok, { skip_special_tokens: true }).trim(), ms: performance.now() - t0 };
}

// ── scoring ──
// plain words for the error rates (lower case, no punctuation; hyphens split): not the parser's normaliser, which already corrects
const plain = s => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = s => plain(s).split(' ').filter(Boolean);
function wer(ref, hyp) { const a = words(ref), b = words(hyp); let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return { e: p[b.length], n: a.length }; }
const flat = s => plain(s).replace(/ /g, '');
function names(ref, hyp) { // the hard names in the question, and whether the transcript has each one spelt right
  const h = flat(hyp), out = []; let rest = ref;
  [...NAMES].sort((a, b) => b.length - a.length).forEach(n => { if (rest.includes(n)) { out.push(h.includes(flat(n))); rest = rest.replace(n, ' '); } });
  return out;
}

if (cmd === 'run') {
  const sizes = (process.argv[3] || 'base,small').split(',');
  const index = JSON.parse(fs.readFileSync(path.join(WORK, 'audio', 'index.json'), 'utf8'));
  const cacheF = path.join(WORK, 'transcripts.json'), cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
  // prompt styles: none, the names as a list, the names inside questions (what the browser uses)
  const PROMPTS = { none: '', list: N.domainPrompt(lex, 'list'), question: N.domainPrompt(lex, 'question') };
  const styles = (process.argv.find(x => x.startsWith('--prompts=')) || '--prompts=none,list,question').slice(10).split(',');
  styles.filter(P => PROMPTS[P]).forEach(P => console.log(`${P} prompt: ${promptIds(PROMPTS[P]).length - 1} tokens\n  ${PROMPTS[P]}`));
  const byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));
  for (const size of sizes) {
    let M = null;
    for (const P of styles) {
      for (const clip of index) {
        const k = `${size}|${P}|${clip.file}`; if (cache[k] && cache[k].p === PROMPTS[P]) continue;
        M = M || await loadModel(size);
        const r = await transcribe(M, readWav(path.join(WORK, 'audio', clip.file)), PROMPTS[P]);
        cache[k] = { ...r, p: PROMPTS[P] }; process.stdout.write('.');
      }
      fs.writeFileSync(cacheF, JSON.stringify(cache));
    }
  }
  console.log('');
  // the table: per model x prompt x correction, on clean and room clips, the English voices, the Indonesian voice, all
  const rows = [], pc = (a, n) => (100 * a / Math.max(1, n)).toFixed(1);
  const exactLex = N.buildLexicon(lex.D, lex.vessels, { exact: true });
  const groups = (process.argv.find(x => x.startsWith('--groups=')) || '--groups=clean,room,English voices,Indonesian voice,all').slice(9).split(',');
  for (const size of sizes) for (const P of styles) for (const corr of [false, true]) {
    const agg = {}; const add = (g, k, v) => { agg[g] = agg[g] || { we: 0, wn: 0, nok: 0, nn: 0, intent: 0, ex: 0, q: 0, ms: 0 }; agg[g][k] += v; };
    for (const clip of index) {
      const q = byId[clip.id], tr = cache[`${size}|${P}|${clip.file}`]; if (!tr) continue;
      for (const g of [clip.cond, 'all', /id_ID/.test(clip.voice) ? 'Indonesian voice' : 'English voices']) {
        const w = wer(q.ref, tr.text); add(g, 'we', w.e); add(g, 'wn', w.n);
        const nm = names(q.ref, tr.text); add(g, 'nok', nm.filter(Boolean).length); add(g, 'nn', nm.length);
        const p = corr ? N.parse(tr.text, lex, model, { known }) : N.parse(tr.text, exactLex, model, { known, exact: true }), c = check(q, p);
        add(g, 'intent', c.intent ? 1 : 0); add(g, 'ex', c.exact ? 1 : 0); add(g, 'q', 1); add(g, 'ms', tr.ms);
      }
    }
    for (const g of groups) if (agg[g]) { const a = agg[g]; rows.push({ model: size, prompt: P, correction: corr ? 'on' : 'off', clips: g, n: a.q, WER: pc(a.we, a.wn), names: pc(a.nok, a.nn), intent: pc(a.intent, a.q), 'intent+slots': pc(a.ex, a.q), 'ms/clip': Math.round(a.ms / a.q) }); }
  }
  console.table(rows);
  if (process.argv.includes('--misses')) for (const clip of index) { const q = byId[clip.id]; for (const size of sizes) { const tr = cache[`${size}|question|${clip.file}`]; if (!tr) continue; const p = N.parse(tr.text, lex, model, { known }); if (!check(q, p).exact) console.log(`${size} ${clip.cond} ${clip.voice}: "${q.ref}" → "${tr.text}" → ${p.intent} ${p.terms} ${p.prods.map(x => x.codes)} ${p.vessels}`); } }
  fs.writeFileSync(path.join(WORK, 'table.json'), JSON.stringify(rows, null, 1));
}
