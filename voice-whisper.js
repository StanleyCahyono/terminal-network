// Whisper in the browser, for the voice assistant: the accurate speech engine. The model (onnx-community/whisper-base,
// quantised) is downloaded from huggingface.co once, by the browser, and kept in its cache; it runs in a Web Worker
// (voice-whisper-worker.js) on WebGPU where there is one, else WebAssembly. The audio never leaves the device.
//   whisper.state()                    { status: 'none' | 'loading' | 'ready' | 'failed', progress 0..1, error }
//   whisper.load(onProgress)           downloads (or opens from the cache) and gets the model ready
//   whisper.transcribe(Float32Array, { prompt, lang })   16 kHz mono audio → { text, ms }
//   whisper.downloaded()               true once it has been downloaded in this browser
export const MODEL = 'onnx-community/whisper-base';
export const SIZE_MB = 77; // encoder and decoder, 8-bit (WebGPU with 16-bit floats loads about 95 MB instead)
const KEY = 'tnops:whisper';
const mark = v => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { /* storage off */ } };
const marked = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };

let W = null, seq = 0, S = { status: 'none', progress: 0, error: null, device: null }, loadP = null;
const waiting = new Map(), listeners = new Set();
const emit = () => listeners.forEach(f => { try { f({ ...S }); } catch (e) { /* a listener failed */ } });
function worker() {
  if (W) return W;
  if (typeof Worker === 'undefined') throw new Error('no-worker');
  W = new Worker(new URL('./voice-whisper-worker.js?v=1', import.meta.url), { type: 'module' });
  W.onmessage = e => {
    const m = e.data || {};
    if (m.type === 'progress') { S = { ...S, status: 'loading', progress: Math.max(S.progress, Math.min(0.99, m.progress || 0)) }; emit(); return; }
    const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id);
    if (m.type === 'error') p.reject(new Error(m.error || 'whisper')); else p.resolve(m);
  };
  W.onerror = e => { const err = new Error((e && e.message) || 'worker'); waiting.forEach(p => p.reject(err)); waiting.clear(); S = { ...S, status: 'failed', error: err.message }; emit(); try { W.terminate(); } catch (x) { /* gone */ } W = null; loadP = null; if (e && e.preventDefault) e.preventDefault(); };
  return W;
}
const call = (msg, transfer) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); try { worker().postMessage({ ...msg, id }, transfer || []); } catch (e) { waiting.delete(id); reject(e); } });

export const whisper = {
  state: () => ({ ...S }),
  subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
  supported: () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined',
  downloaded: () => !!(marked() && marked().model === MODEL),
  load() {
    if (S.status === 'ready') return Promise.resolve(S);
    if (loadP) return loadP;
    S = { ...S, status: 'loading', progress: 0, error: null }; emit();
    loadP = call({ type: 'load', model: MODEL }).then(m => { S = { ...S, status: 'ready', progress: 1, device: m.device }; mark({ model: MODEL, at: Date.now(), device: m.device }); emit(); return S; })
      .catch(e => { S = { ...S, status: 'failed', error: String(e && e.message || e) }; loadP = null; emit(); throw e; });
    return loadP;
  },
  async transcribe(audio, o = {}) {
    await whisper.load();
    const a = audio instanceof Float32Array ? audio : new Float32Array(audio);
    const copy = a.slice(0); // the worker takes ownership of the buffer
    const m = await call({ type: 'run', audio: copy, prompt: o.prompt || '', lang: o.lang || 'en' }, [copy.buffer]);
    return { text: String(m.text || '').trim(), ms: m.ms };
  },
  // forget the model: the browser cache entry and the mark (the settings' "Remove")
  async forget() { mark(null); S = { status: 'none', progress: 0, error: null, device: null }; loadP = null; if (W) { try { W.terminate(); } catch (e) { /* gone */ } W = null; } try { if (typeof caches !== 'undefined') await caches.delete('transformers-cache'); } catch (e) { /* no cache */ } emit(); },
};
// whether the background download may start without asking: on Wi-Fi or a wired line, never on a metered or slow link;
// where the browser doesn't say, only on a desktop
export function mayDownload(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  const c = nav.connection || nav.mozConnection || nav.webkitConnection;
  if (c) { if (c.saveData) return false; if (c.type) return /wifi|ethernet/.test(c.type); return !c.effectiveType || c.effectiveType === '4g'; }
  return !(nav.maxTouchPoints > 1) && !/Mobi|Android|iPhone|iPad/.test(nav.userAgent || '');
}
