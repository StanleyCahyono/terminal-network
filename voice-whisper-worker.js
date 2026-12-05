// Whisper in a Web Worker (see voice-whisper.js), so transcribing never freezes the page. transformers.js comes from
// jsDelivr at a pinned version; the model files come from huggingface.co on first use and stay in the browser's cache
// ("transformers-cache"). WebGPU runs the encoder where the device has it (16-bit floats); the decoder, and everything
// on devices without WebGPU, runs on WebAssembly with 8-bit weights.
// Prompting: Whisper is given the network's names as the text said just before (<|startofprev|> …), then
// <|startoftranscript|><|en|><|transcribe|><|notimestamps|>, and decodes greedily.
import { env, AutoProcessor, AutoTokenizer, WhisperForConditionalGeneration } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false; env.useBrowserCache = true;
let P = null, T = null, M = null, device = 'wasm', ID = null;
const post = (m, t) => self.postMessage(m, t || []);

async function webgpu() {
  try { if (!self.navigator || !navigator.gpu) return null; const a = await navigator.gpu.requestAdapter(); return a ? { f16: a.features && a.features.has('shader-f16') } : null; } catch (e) { return null; }
}
async function load(model) {
  if (M) return;
  // progress over every file, against the expected total (sizes arrive one file at a time)
  const files = new Map(), EXPECT = 77e6;
  const progress_callback = p => { if (p.status !== 'progress' && p.status !== 'done') return; const f = files.get(p.file) || { loaded: 0, total: 0 }; if (p.status === 'done') f.loaded = f.total || f.loaded; else { f.loaded = p.loaded || 0; f.total = p.total || f.total; } files.set(p.file, f);
    let l = 0, t = 0; files.forEach(x => { l += x.loaded; t += x.total; }); post({ type: 'progress', progress: l / Math.max(t, EXPECT) }); };
  P = await AutoProcessor.from_pretrained(model, { progress_callback });
  T = await AutoTokenizer.from_pretrained(model, { progress_callback });
  const gpu = await webgpu();
  if (gpu && gpu.f16) {
    try { M = await WhisperForConditionalGeneration.from_pretrained(model, { dtype: { encoder_model: 'fp16', decoder_model_merged: 'q8' }, device: { encoder_model: 'webgpu', decoder_model_merged: 'wasm' }, progress_callback }); device = 'webgpu'; } catch (e) { M = null; }
  }
  if (!M) { M = await WhisperForConditionalGeneration.from_pretrained(model, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm', progress_callback }); device = 'wasm'; }
  const id = t => T.model.tokens_to_ids.get(t);
  ID = { prev: id('<|startofprev|>'), sot: id('<|startoftranscript|>'), en: id('<|en|>'), id: id('<|id|>'), transcribe: id('<|transcribe|>'), nots: id('<|notimestamps|>') };
}

// a decoding loop ("the one who is the one who is…") is cut at its first repeat
function unloop(text) {
  const w = text.split(/\s+/); for (let n = 1; n <= 6; n++) for (let i = 0; i + 3 * n <= w.length; i++) { const a = w.slice(i, i + n).join(' '); if (a === w.slice(i + n, i + 2 * n).join(' ') && a === w.slice(i + 2 * n, i + 3 * n).join(' ')) return w.slice(0, i + n).join(' '); }
  return text;
}
async function run(audio, prompt, lang) {
  const t0 = performance.now();
  const { input_features } = await P(audio);
  const pr = prompt ? T.encode(' ' + prompt.trim(), { add_special_tokens: false }).slice(-200) : [];
  const init = [...(pr.length ? [ID.prev, ...pr] : []), ID.sot, lang === 'id' ? ID.id : ID.en, ID.transcribe, ID.nots];
  const out = await M.generate({ inputs: input_features, decoder_input_ids: init, max_new_tokens: 96 });
  const ids = (out.tolist ? out.tolist() : out)[0].map(Number).slice(init.length);
  let text = unloop(T.decode(ids, { skip_special_tokens: true }).trim());
  // with no clear speech Whisper can repeat its prompt back: that is not an answer
  if (prompt && text.length > 30 && prompt.toLowerCase().includes(text.toLowerCase().replace(/[.?!]+$/, ''))) text = '';
  return { text, ms: Math.round(performance.now() - t0) };
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.type === 'load') { await load(m.model); post({ type: 'ready', id: m.id, device }); }
    else if (m.type === 'run') { if (!M) throw new Error('not-loaded'); const r = await run(m.audio, m.prompt, m.lang); post({ type: 'result', id: m.id, ...r }); }
  } catch (err) { post({ type: 'error', id: m.id, error: String(err && err.message || err) }); }
};
