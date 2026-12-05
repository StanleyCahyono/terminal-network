// Listening for the voice assistant (voice-ui.js): one spoken question from the first word to the end of the sentence.
//   createSession(): the browser recogniser in continuous mode with our own end of utterance. Final segments and the
//     latest interim words are gathered; the question ends after about 1.5 s of quiet following the last word, at
//     15 s, or after 8 s if nobody speaks. When the engine stops on its own (Chrome and Safari both do after a pause, and
//     Safari's continuous mode drops out), it is started again and the words carry on. Safari re-sends the whole
//     transcript in each result; that is merged, not repeated.
//   openMic(): the microphone, asked for once, with a level for the meter and, for Whisper, the audio at 16 kHz mono
//     with energy-based voice activity (the same end-of-utterance rules).
//   iOS: holding a microphone stream open while webkitSpeechRecognition runs can break recognition, so there the
//     stream is released before the recogniser starts and the meter follows the recogniser's sound events instead.
// Nothing here leaves the device; the browser recogniser may use its maker's service (Whisper does not).

export const LANGS = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-AU', 'English (Australia)'], ['en-IN', 'English (India)'], ['en-SG', 'English (Singapore)'], ['id-ID', 'Bahasa Indonesia']];
// Indonesian-accented English: the Singapore model is trained on Southeast Asian English and hears Malay and
// Indonesian place names best, so it is the suggestion when the device is set up in Indonesian.
export function suggestLang(langs) { const ls = (langs || (typeof navigator !== 'undefined' && navigator.languages) || []).map(x => String(x).toLowerCase()); return ls.some(l => l === 'id' || l.startsWith('id-') || l === 'in' || l.startsWith('ms')) ? 'en-SG' : 'en-US'; }
export function isIOS(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false; const ua = nav.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (nav.maxTouchPoints > 1 && /Macintosh/.test(ua));
}
export const SR = () => (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

// ── merging what the engine heard ─────────────────────────────────────────
const wordsOf = s => String(s || '').trim().split(/\s+/).filter(Boolean);
const key = w => w.toLowerCase().replace(/[^a-z0-9]/g, '');
// prev + next without repeating: Safari sends "how is", then "how is Surabaya"; a restart can repeat the last words
export function mergeText(prev, next) {
  const a = wordsOf(prev), b = wordsOf(next); if (!a.length) return b.join(' '); if (!b.length) return a.join(' ');
  const A = a.map(key), B = b.map(key);
  if (B.length >= A.length && A.every((w, i) => w === B[i])) return b.join(' '); // cumulative: next contains prev
  if (A.length >= B.length && B.every((w, i) => w === A[A.length - B.length + i])) return a.join(' '); // next already at the end of prev
  for (let k = Math.min(A.length, B.length); k >= 2; k--) { let ok = true; for (let i = 0; i < k; i++) if (A[A.length - k + i] !== B[i]) { ok = false; break; } if (ok) return [...a, ...b.slice(k)].join(' '); } // overlap
  return [...a, ...b].join(' ');
}

// ── the session ───────────────────────────────────────────────────────────
// o: { lang, make() (a recogniser, or null for capture only), silenceMs, maxMs, noSpeechMs, holding() (push to talk),
//      onStart, onInterim(text), onSound(), onError(code, hard), onDone({ alts, text, reason }) }
const HARD = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'phrases-not-supported']);
export function createSession(o) {
  const silenceMs = o.silenceMs || 1500, maxMs = o.maxMs || 15000, noSpeechMs = o.noSpeechMs || 8000, now = () => Date.now();
  let rec = null, runs = 0, done = false, started = false, finishing = false, t0 = now(), last = 0, heard = false, timer = 0, failT = 0, restarts = [], hardErr = null;
  let carry = [], cur = [], interim = ''; // carry: alternatives of earlier runs (one list per run); cur: this run's finals
  const altsOf = list => list.map(r => r.alts);
  // the whole utterance as up to six readings: the k-th reading takes each segment's k-th alternative (or its best)
  const readings = () => {
    const segs = [...carry, ...altsOf(cur)].filter(s => s && s.length), live = interim.trim(), out = [];
    const n = Math.max(1, ...segs.map(s => s.length));
    for (let k = 0; k < n; k++) {
      let t = ''; segs.forEach(s => { t = mergeText(t, (s[k] || s[0]).transcript); }); if (live) t = mergeText(t, live);
      const conf = segs.length ? segs.reduce((x, s) => x + ((s[k] || s[0]).confidence || 0.8), 0) / segs.length : 0.7;
      if (t && !out.some(x => x.transcript === t)) out.push({ transcript: t, confidence: k ? Math.min(conf, 0.85 - k * 0.1) : conf || 0.8 });
    }
    return out;
  };
  const text = () => (readings()[0] || {}).transcript || '';
  const activity = () => { last = now(); heard = true; };
  const finish = reason => {
    if (done || finishing) return; finishing = true; clearInterval(timer);
    const end = () => { if (done) return; done = true; clearTimeout(failT); const r = rec; rec = null; if (r) { r.onresult = r.onend = r.onerror = null; } o.onDone && o.onDone({ alts: readings(), text: text(), reason: hardErr || reason }); };
    // a recogniser still running is asked to stop; its last final result arrives before its end, which closes the session
    if (rec && started) { try { rec.stop(); } catch (e) { /* already stopped */ } failT = setTimeout(end, 900); rec._end = end; } else end();
  };
  const startRec = () => {
    if (!o.make || done || finishing) return;
    const r = o.make(); if (!r) { finish('start'); return; }
    rec = r; runs++; started = false; cur = [];
    r.lang = o.lang || 'en-US'; r.interimResults = true; r.maxAlternatives = 6; r.continuous = true;
    r.onstart = r.onaudiostart = () => { if (rec !== r) return; if (!started) { if (runs === 1) t0 = now(); started = true; o.onStart && o.onStart(runs > 1); } }; // the clock runs from the first start
    r.onsoundstart = r.onspeechstart = () => { if (rec !== r) return; activity(); o.onSound && o.onSound(); };
    r.onresult = e => {
      if (rec !== r) return; activity(); o.onSound && o.onSound();
      // rebuild this run from the whole result list (Chrome adds results; Safari re-sends and grows them)
      const finals = [], live = []; const R = e.results || [];
      for (let i = 0; i < R.length; i++) { const x = R[i], alts = []; for (let k = 0; k < x.length; k++) alts.push({ transcript: String(x[k].transcript || '').trim(), confidence: x[k].confidence }); if (!alts.length || !alts[0].transcript) continue; if (x.isFinal) finals.push({ alts }); else live.push(alts[0].transcript); }
      // cumulative finals (each one repeats the one before) collapse into the last
      cur = finals.reduce((acc, f) => { const p = acc[acc.length - 1]; if (p && mergeText(p.alts[0].transcript, f.alts[0].transcript) === f.alts[0].transcript.trim().split(/\s+/).join(' ') && wordsOf(f.alts[0].transcript).length >= wordsOf(p.alts[0].transcript).length) acc[acc.length - 1] = f; else acc.push(f); return acc; }, []);
      interim = live.reduce((t, x) => mergeText(t, x), '');
      if (interim && cur.length) { const ft = cur.map(f => f.alts[0].transcript).join(' '); if (mergeText(ft, interim) === ft) interim = ''; }
      o.onInterim && o.onInterim(text());
    };
    r.onerror = e => { if (rec !== r) return; const c = (e && e.error) || 'error'; if (HARD.has(c)) { hardErr = c; o.onError && o.onError(c, true); finish('error'); } else if (c !== 'no-speech' && c !== 'aborted') o.onError && o.onError(c, false); };
    r.onend = () => {
      if (rec !== r) return;
      if (r._end) { r._end(); return; }
      // the engine stopped by itself: keep what it heard and start it again, unless it keeps failing at once
      if (cur.length) carry.push(...altsOf(cur)); else if (interim) carry.push([{ transcript: interim, confidence: 0.7 }]);
      cur = []; interim = '';
      const t = now(); restarts = restarts.filter(x => t - x < 3000); restarts.push(t);
      if (hardErr || restarts.length > 4) { finish(hardErr ? 'error' : 'stalled'); return; }
      if (!started && runs === 1) { finish('start'); return; } // never started at all
      setTimeout(startRec, restarts.length > 2 ? 250 : 30);
    };
    try { r.start(); } catch (e) { rec = null; finish('start'); }
  };
  const tick = () => {
    if (done || finishing) return; const t = now();
    if (o.holding && o.holding()) { if (t - t0 > 60000) finish('max'); return; }
    if (!heard && (started || runs > 1) && t - t0 > noSpeechMs) { finish('no-speech'); return; }
    if (heard && t - last > silenceMs) { finish('silence'); return; }
    if (t - t0 > maxMs) finish('max');
  };
  const api = {
    start() { t0 = now(); timer = setInterval(tick, 100); if (o.make) startRec(); else { started = true; o.onStart && o.onStart(false); } return api; },
    activity, // voice heard by the capture's activity detector
    release() { if (!done) { last = Math.min(last, now() - silenceMs + 350); if (!heard) finish('released'); } }, // push to talk let go: end shortly, after a last result
    stop: reason => finish(reason || 'stopped'),
    abort() { if (done) return; done = true; clearInterval(timer); clearTimeout(failT); const r = rec; rec = null; if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort(); } catch (e) { /* gone */ } } },
    get text() { return text(); }, get alts() { return readings(); }, get heard() { return heard; }, get done() { return done; }, get started() { return started; }, get runs() { return runs; },
  };
  return api;
}

// ── the microphone ────────────────────────────────────────────────────────
let STREAM = null, PERM = null;
const AC = () => (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
const CONSTRAINTS = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } };
export const micSupported = () => typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
// asked once per page: later starts reuse the permission (and on desktop the stream), so they don't prompt again
export async function micPermission() {
  if (STREAM && STREAM.getTracks().some(t => t.readyState === 'live')) return true;
  if (!micSupported()) return false;
  try { STREAM = await navigator.mediaDevices.getUserMedia(CONSTRAINTS); PERM = 'granted'; return true; } catch (e) { PERM = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'error'; STREAM = null; return false; }
}
export const micState = () => PERM;
export function releaseMic() { if (STREAM) { STREAM.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* stopped */ } }); STREAM = null; } }

// the capture: a level (0..1) for the meter, voice activity, and optionally the audio at 16 kHz for Whisper
const WORKLET = `class C extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('tv-capture',C);`;
export async function openMic(o = {}) {
  if (!(await micPermission())) return null;
  const C = AC(); if (!C) return null;
  let ctx; try { ctx = new C(); } catch (e) { return null; }
  try { if (ctx.state === 'suspended') await ctx.resume(); } catch (e) { /* resumes on the next gesture */ }
  const src = ctx.createMediaStreamSource(STREAM), an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.2; src.connect(an);
  const buf = new Float32Array(an.fftSize), rate = ctx.sampleRate, chunks = []; let total = 0, node = null, sink = null, closed = false;
  let floor = 0.004, level = 0, speaking = false, lastVoice = 0, firstVoice = -1;
  const keepPcm = !!o.pcm, maxSamples = 30 * 16000;
  // resample to 16 kHz mono by averaging (the stream is already mono; rates are 44.1 or 48 kHz)
  let carry = 0; const ratio = rate / 16000;
  const push = x => {
    if (!keepPcm || total >= maxSamples) return;
    const n = Math.floor((x.length + carry) / ratio), out = new Float32Array(n); let pos = -carry;
    for (let i = 0; i < n; i++) { const a = Math.max(0, Math.floor(pos)), b = Math.min(x.length, Math.floor(pos + ratio)); let s = 0; for (let j = a; j < b; j++) s += x[j]; out[i] = b > a ? s / (b - a) : 0; pos += ratio; }
    carry = (x.length + carry) - n * ratio; chunks.push(out); total += n;
  };
  if (keepPcm) {
    try {
      if (!ctx.audioWorklet) throw new Error('no worklet');
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      node = new AudioWorkletNode(ctx, 'tv-capture'); node.port.onmessage = e => push(e.data); src.connect(node);
      sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
    } catch (e) {
      node = ctx.createScriptProcessor(4096, 1, 1); node.onaudioprocess = e => push(e.inputBuffer.getChannelData(0).slice(0)); src.connect(node);
      sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink); sink.connect(ctx.destination);
    }
  }
  // level and voice activity every 50 ms: RMS against a slowly learnt noise floor
  const iv = setInterval(() => {
    if (closed) return; an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    const rms = Math.sqrt(s / buf.length); floor = rms < floor ? floor * 0.9 + rms * 0.1 : floor * 0.995 + rms * 0.005;
    level = Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-6) + 60) / 50)); // −60 dBFS … −10 dBFS → 0 … 1
    const voice = rms > Math.max(0.012, floor * 3.2);
    if (voice) { lastVoice = performance.now(); if (firstVoice < 0) firstVoice = total; if (!speaking) { speaking = true; o.onVoice && o.onVoice(true); } o.onActivity && o.onActivity(); } else if (speaking && performance.now() - lastVoice > 300) { speaking = false; o.onVoice && o.onVoice(false); }
    o.onLevel && o.onLevel(level);
  }, 50);
  return {
    get level() { return level; }, get voiced() { return firstVoice >= 0; }, rate,
    // the audio so far (16 kHz), from a little before the first voice, or null when nobody spoke
    audio() { if (!keepPcm || firstVoice < 0) return null; const all = new Float32Array(total); let k = 0; chunks.forEach(c => { all.set(c, k); k += c.length; }); return all.subarray(Math.max(0, firstVoice - 8000)); },
    close(o2 = {}) { if (closed) return; closed = true; clearInterval(iv); try { src.disconnect(); if (node) node.disconnect(); if (sink) sink.disconnect(); } catch (e) { /* gone */ } try { ctx.close(); } catch (e) { /* closed */ } if (o2.release) releaseMic(); },
  };
}

// a short soft rising tone when the microphone opens (optional, on by default)
let CUE = null;
export function startCue() {
  const C = AC(); if (!C) return;
  try {
    CUE = CUE && CUE.state !== 'closed' ? CUE : new C(); const ctx = CUE; if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + 0.01, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(660, t); osc.frequency.exponentialRampToValueAtTime(990, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g); g.connect(ctx.destination); osc.start(t); osc.stop(t + 0.18);
  } catch (e) { /* no audio output: the visual state is enough */ }
}
