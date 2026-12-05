// Voice assistant UI, shared by the console (a panel under the top bar), the phone app (a bottom sheet) and the wall
// (a small mic indicator and a large caption). Every spoken question can also be typed and does exactly the same.
// Speech in, two engines (voice-listen.js runs the listening, voice-whisper.js the accurate engine):
//   Fast: the browser's SpeechRecognition, continuous, with our own end of utterance (the question ends after a pause,
//     not at the first breath). Words appear as they are heard.
//   Accurate: Whisper on this device (downloaded once). While someone speaks, the browser's live words show where the
//     browser has a recogniser; when they stop, Whisper transcribes the audio and its reading, rescored with the
//     browser's alternatives (pickAlternative), is the answer. On iOS the two can't share the microphone, so there
//     Whisper listens alone. Firefox, which has no recogniser, gets voice through Whisper.
//   Automatic (default): Accurate once the model is downloaded (it starts downloading on first mic use over Wi-Fi),
//     Fast until then.
// Speech out: speechSynthesis. Understanding and answers: voice.js, in the page.
//   const v = mountVoice({ surface, D, mods, act, theme, anchor })   v.open() v.close() v.toggle() v.listen() v.ask(text)
import { interpret, speakable, sentences, buildLexicon, pickAlternative } from './voice.js?v=2';
import { domainPrompt, confident } from './voice-nlu.js?v=2';
import { createSession, openMic, micPermission, micSupported, micState, releaseMic, startCue, isIOS, LANGS, suggestLang, SR } from './voice-listen.js?v=1';
import { whisper, mayDownload, SIZE_MB } from './voice-whisper.js?v=1';

const KEY = 'tnops:voice';
const DEF = () => ({ speak: true, voice: '', wake: false, engine: 'auto', lang: suggestLang(), cue: true });
export function loadPrefs() { const d = DEF(); try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return d; } }
export function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage off: settings last for this visit */ } }
export const support = () => ({ rec: !!SR(), whisper: whisper.supported() && micSupported(), tts: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function' });
export { LANGS };

// voices: the person's choice, else the most natural English voice the device has
export function rankVoices(vs) {
  const sc = v => (/^en/i.test(v.lang) ? 10 : 0) + (/en[-_](GB|AU|US)/i.test(v.lang) ? 2 : 0) + (/natural|neural/i.test(v.name) ? 6 : 0) + (/premium|enhanced/i.test(v.name) ? 5 : 0) + (/google/i.test(v.name) ? 4 : 0) + (/samantha|daniel|serena|karen|moira|aria|jenny|libby|sonia/i.test(v.name) ? 2 : 0) + (v.localService ? 0.5 : 0) - (/compact|espeak|novelty|whisper|bad news|bells|zarvox|trinoids|albert|jester|organ|cellos|bubbles/i.test(v.name) ? 8 : 0);
  return (vs || []).filter(v => /^en|^id/i.test(v.lang)).sort((a, b) => sc(b) - sc(a));
}
export const voices = () => { try { return support().tts ? rankVoices(window.speechSynthesis.getVoices()) : []; } catch (e) { return []; } };

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MIC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
export const MIC_SVG = MIC;
const GEAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const CLOSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SEND = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
// the live level: five bars that light from the left as the voice gets louder (a meter, not decoration, so it also
// moves under reduced motion; only its easing is dropped there)
const BARS = '<span class="tv-lvl" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';

export const VOICE_CSS = `
.tv-panel{--tv-acc:var(--acc,#5f87f2);position:fixed;z-index:80;width:min(392px,calc(100vw - 32px));max-height:min(640px,calc(100vh - 80px));overflow:auto;display:flex;flex-direction:column;gap:12px;padding:14px;background:var(--surf);color:var(--ink);border:1px solid var(--pBd,var(--line));border-radius:var(--r-p,16px);box-shadow:var(--shadow,0 20px 48px rgba(0,0,0,.4));font-family:var(--fsans,system-ui,sans-serif);font-size:14px;line-height:1.45}
.tv-panel[hidden]{display:none}
.tv-panel.tv-embed{position:static;width:auto;max-height:none;border:0;box-shadow:none;padding:4px 0 8px;background:transparent;overflow:visible}
.tv-embed .tv-x{display:none}
.tv-head{display:flex;align-items:center;gap:12px;min-width:0}
.tv-mic{position:relative;flex:none;width:48px;height:48px;border-radius:50%;border:1px solid var(--line);background:var(--surf2);color:var(--ink);display:grid;place-items:center;cursor:pointer;transition:background-color .18s ease-out,color .18s ease-out,border-color .18s ease-out}
.tv-mic:hover{border-color:var(--ink3)}
.tv-mic[aria-pressed="true"]{background:var(--tv-acc);border-color:var(--tv-acc);color:#fff}
.tv-mic:disabled{opacity:.45;cursor:not-allowed}
.tv-ring{position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--tv-acc);opacity:0;pointer-events:none;transform:scale(calc(.94 + var(--tv-l,0) * .16));transition:transform .09s linear,opacity .09s linear}
.tv-panel[data-phase="listening"] .tv-ring{opacity:calc(.25 + var(--tv-l,0) * .6)}
.tv-panel[data-phase="starting"] .tv-ring{opacity:.35;transform:scale(.94)}
@media (prefers-reduced-motion: reduce){.tv-panel[data-phase] .tv-ring{transform:none;transition:none}}
[data-motion="off"] .tv-panel[data-phase] .tv-ring,.tv-panel[data-motion="off"][data-phase] .tv-ring{transform:none;transition:none}
.tv-status{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.3}
.tv-status b{font-weight:500;font-size:14px}
.tv-status span{font-size:12px;color:var(--ink3)}
.tv-sub{display:flex;align-items:center;gap:8px;min-width:0}
.tv-sub>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tv-lvl{flex:none;display:none;align-items:flex-end;gap:2px;height:12px}
.tv-lvl i{width:3px;border-radius:2px;background:var(--line);transition:background-color .08s linear}
.tv-lvl i:nth-child(1){height:5px}.tv-lvl i:nth-child(2){height:7px}.tv-lvl i:nth-child(3){height:9px}.tv-lvl i:nth-child(4){height:11px}.tv-lvl i:nth-child(5){height:12px}
.tv-lvl i.on{background:var(--tv-acc)}
.tv-panel[data-phase="listening"] .tv-lvl,.tv-panel[data-phase="starting"] .tv-lvl{display:inline-flex}
@media (prefers-reduced-motion: reduce){.tv-lvl i{transition:none}}
[data-motion="off"] .tv-lvl i{transition:none}
.tv-icon{flex:none;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:var(--r-c,8px);background:transparent;color:var(--ink3);cursor:pointer}
.tv-icon:hover{background:var(--surf2);color:var(--ink)}
.tv-heard{margin:0;font-size:13px;color:var(--ink3);overflow-wrap:anywhere}
.tv-heard i{font-style:normal;color:var(--ink2)}
.tv-heard:empty{display:none}
.tv-work{display:none;height:3px;border-radius:99px;background:var(--surf2);overflow:hidden}
.tv-work b{display:block;height:100%;width:34%;border-radius:inherit;background:var(--tv-acc);animation:tv-slide 1.1s cubic-bezier(.45,0,.2,1) infinite}
.tv-panel[data-phase="transcribing"] .tv-work{display:block}
@keyframes tv-slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
@media (prefers-reduced-motion: reduce){.tv-work b{animation:none;width:100%;opacity:.5}}
[data-motion="off"] .tv-work b{animation:none;width:100%;opacity:.5}
.tv-answer{white-space:pre-line;font-size:14.5px;color:var(--ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.tv-answer:empty{display:none}
.tv-answer .tv-lead{display:block;font-size:15px;font-weight:500;margin-bottom:6px;white-space:normal}
.tv-answer .tv-rows{display:block;color:var(--ink2);font-size:13px}
.tv-chips{display:flex;flex-wrap:wrap;gap:6px}
.tv-chips:empty{display:none}
.tv-chip{max-width:100%;padding:6px 11px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--ink2);font-size:12.5px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
.tv-chip:hover{background:var(--surf2);color:var(--ink)}
.tv-chip.tv-do{border-color:var(--tv-acc);color:var(--ink)}
.tv-form{display:flex;align-items:center;gap:6px;height:40px;padding:0 4px 0 14px;border:1px solid var(--line);border-radius:99px;background:var(--surf2)}
.tv-form:focus-within{border-color:var(--ink3)}
.tv-input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-size:14px;color:var(--ink)}
.tv-send{flex:none;width:32px;height:32px;border:0;border-radius:50%;display:grid;place-items:center;background:var(--ink);color:var(--surf);cursor:pointer}
.tv-note{margin:0;font-size:12px;color:var(--ink3)}
.tv-note:empty{display:none}
.tv-note.tv-warn{color:var(--warnInk,var(--warn,#c27a00))}
.tv-dl{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--ink3)}
.tv-dl[hidden]{display:none}
.tv-bar{display:block;height:3px;border-radius:99px;background:var(--surf2);overflow:hidden}
.tv-bar b{display:block;height:100%;width:0;border-radius:inherit;background:var(--tv-acc);transition:width .3s ease-out}
[data-motion="off"] .tv-bar b{transition:none}
@media (prefers-reduced-motion: reduce){.tv-bar b{transition:none}}
.tv-set{display:flex;flex-direction:column;gap:8px}
.tv-set[hidden]{display:none}
.tv-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--line);border-radius:var(--r-c,8px);background:transparent;color:var(--ink);text-align:left;min-width:0;cursor:pointer;font-size:13.5px;font-family:inherit}
.tv-row span{display:flex;flex-direction:column;min-width:0;line-height:1.3}
.tv-row small{font-size:11.5px;color:var(--ink3)}
.tv-sw{flex:none;position:relative;width:30px;height:16px;border:1px solid var(--line);border-radius:99px;background:var(--surf2)}
.tv-sw::after{content:"";position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:var(--ink3);transition:transform .18s ease-out,background-color .18s ease-out}
.tv-row[aria-checked="true"] .tv-sw{background:var(--tv-acc);border-color:var(--tv-acc)}
.tv-row[aria-checked="true"] .tv-sw::after{transform:translateX(14px);background:#fff}
.tv-grp{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:var(--r-c,8px);overflow:hidden}
.tv-grp .tv-row{border:0;border-radius:0}
.tv-grp>*+*{border-top:1px solid var(--line)}
.tv-rad{flex:none;width:16px;height:16px;border-radius:50%;border:1.5px solid var(--ink4,var(--ink3))}
.tv-row[aria-checked="true"] .tv-rad{border:5px solid var(--tv-acc)}
.tv-get{display:flex;align-items:center;gap:10px;padding:0 10px 10px 10px;margin-top:-4px;font-size:12px;color:var(--ink3);border-top:0!important}
.tv-get .tv-bar{flex:1}
.tv-get .tv-bar[hidden]{display:none}
.tv-get span{flex:1;min-width:0}
.tv-dlb{flex:none;padding:5px 11px;border:1px solid var(--tv-acc);border-radius:99px;background:transparent;color:var(--ink);font-size:12px;font-family:inherit;cursor:pointer}
.tv-dlb:hover{background:var(--surf2)}
.tv-dlb[hidden]{display:none}
.tv-sel{width:100%;height:36px;padding:0 8px;border:1px solid var(--line);border-radius:var(--r-c,8px);background:var(--surf2);color:var(--ink);font-size:13.5px;font-family:inherit}
.tv-lbl{font-size:12px;color:var(--ink3);margin-top:4px}
.tv-hint{margin:-2px 0 0;font-size:11.5px;color:var(--ink3)}
.tv-back{align-self:flex-start;padding:6px 11px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--ink2);font-size:12.5px;cursor:pointer;font-family:inherit}
.tv-ind{position:fixed;z-index:60;right:1.4rem;top:1.2rem;display:flex;align-items:center;gap:.5rem;padding:.4rem .75rem .4rem .55rem;border:1px solid var(--line);border-radius:99px;background:color-mix(in srgb,var(--surf) 86%,transparent);color:var(--ink3);font-size:.8rem;font-family:var(--fsans,system-ui,sans-serif)}
.tv-ind[data-on="true"]{color:var(--ink);border-color:var(--acc,#5f87f2)}
.tv-ind[data-on="true"] svg{color:var(--acc,#5f87f2)}
.tv-ind[data-live="true"]::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:var(--crit,#f0473d)}
.tv-ind .tv-lvl{height:.9rem;gap:.15rem}
.tv-ind .tv-lvl i{width:.2rem}
.tv-ind .tv-lvl i:nth-child(1){height:.35rem}.tv-ind .tv-lvl i:nth-child(2){height:.5rem}.tv-ind .tv-lvl i:nth-child(3){height:.65rem}.tv-ind .tv-lvl i:nth-child(4){height:.8rem}.tv-ind .tv-lvl i:nth-child(5){height:.9rem}
.tv-ind .tv-lvl i.on{background:var(--acc,#5f87f2)}
.tv-ind[data-live="true"] .tv-lvl{display:inline-flex}
.tv-cap{position:fixed;z-index:61;left:50%;bottom:6vh;transform:translateX(-50%);width:min(70rem,calc(100vw - 4rem));padding:1.4rem 2rem 1.6rem;border-radius:1.2rem;background:color-mix(in srgb,var(--surf) 94%,transparent);border:1px solid var(--line);box-shadow:0 24px 64px rgba(0,0,0,.45);color:var(--ink);font-family:var(--fsans,system-ui,sans-serif);opacity:0;pointer-events:none;transition:opacity .25s ease-out}
.tv-cap[data-on="true"]{opacity:1}
.tv-cap p{margin:0}
.tv-cap .tv-cap-q{font-size:1.15rem;color:var(--ink3);margin-bottom:.4rem}
.tv-cap .tv-cap-a{font-size:2rem;line-height:1.3;font-weight:500;text-wrap:balance}
[data-motion="off"] .tv-cap{transition:none}
`;

// ── speech out ────────────────────────────────────────────────────────────
function speaker() {
  let gen = 0;
  const api = {
    speaking: false,
    stop() { gen++; api.speaking = false; try { if (support().tts) window.speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ } },
    say(text, prefs, done) {
      api.stop(); if (!text || !prefs.speak || !support().tts) { if (done) done(); return; }
      const my = ++gen, parts = sentences(speakable(text)), vs = voices(), v = vs.find(x => x.voiceURI === prefs.voice || x.name === prefs.voice) || vs[0] || null;
      api.speaking = true;
      const next = i => {
        if (my !== gen) return;
        if (i >= parts.length) { api.speaking = false; if (done) done(); return; }
        const u = new window.SpeechSynthesisUtterance(parts[i]);
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
        u.rate = 1.04; u.pitch = 1.0;
        u.onend = () => setTimeout(() => next(i + 1), 140); u.onerror = () => { api.speaking = false; if (done) done(); };
        try { window.speechSynthesis.speak(u); } catch (e) { api.speaking = false; }
      };
      next(0);
    },
  };
  return api;
}

// ── speech in: messages ───────────────────────────────────────────────────
// N-best alternatives, rescored against the domain in voice.js (names, products, tanks), do the domain biasing.
// Chrome's phrase boosts are left off on purpose: outside on-device mode they fail every start with
// "phrases-not-supported", and switching on on-device recognition can take the tab down on some builds.
const ERR = {
  'not-allowed': 'Microphone access is blocked. Allow it in the browser’s site settings, or type your question.',
  'service-not-allowed': 'Speech recognition is turned off in this browser. Type your question instead.',
  'audio-capture': 'No microphone was found. Type your question instead.',
  'network': 'Speech recognition couldn’t reach its service. Type your question instead.',
  'no-speech': 'I didn’t hear anything. Press the mic and try again.',
  'language-not-supported': 'Speech recognition doesn’t support this language here. Pick another in voice settings.',
  'start': 'The microphone didn’t start. Press it again, or type your question.',
};
const ENGINES = [
  ['auto', 'Automatic', 'Accurate once it is downloaded, Fast until then'],
  ['accurate', 'Accurate (on this device)', `Whisper base, about ${SIZE_MB} MB, downloaded once`],
  ['fast', 'Fast (browser)', 'The browser’s own recogniser; names are less reliable'],
];

// the model file is fetched once per page; the conversation carries over when the phone sheet is closed and opened again
let MODEL_P = null; const CONV = {};
// ── the assistant on a page ───────────────────────────────────────────────
export function mountVoice(o) {
  const surface = o.surface || 'console', D = o.D, prefs = loadPrefs(), tts = speaker(), sup = support(), iOS = isIOS();
  if (!document.getElementById('tv-css')) { const st = document.createElement('style'); st.id = 'tv-css'; st.textContent = VOICE_CSS; document.head.appendChild(st); }
  let M = { surface }, model = null, lex = null, conv = CONV[surface] || {}, ptt = false, denied = false, open = false, view = 'main', last = null, keepOn = false, capT = 0, retryT = 0, lazyP = null;
  // listening: phase idle → starting → listening → (transcribing) → idle; each question is a turn (see listening below)
  let phase = 'idle', cur = null, X = 0, startT = 0, pulseT = 0, useW = false, dlNote = false;
  // the trained model and the live modules load once, in the background; questions work before (keyword scorer)
  const ready = Promise.all([
    (MODEL_P = MODEL_P || fetch(new URL(o.modelUrl || 'voice-model.json', document.baseURI).href).then(r => r.ok ? r.json() : null).catch(() => null)),
    (o.mods ? o.mods().catch(() => ({})) : Promise.resolve({})),
  ]).then(([m, mods]) => { model = m; M = { ...M, ...mods, model }; lex = null; return M; });
  const getLex = () => { if (!lex) { try { lex = buildLexicon(D, M.W && M.W.voyages ? M.W.voyages().map(v => v.vessel) : []); } catch (e) { lex = buildLexicon(D); } } return lex; };
  const canTalk = () => sup.rec || sup.whisper;

  // ── DOM ──
  const root = document.createElement('div'); root.className = 'tv-panel'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Voice assistant'); root.hidden = true; root.dataset.surface = surface; root.dataset.phase = 'idle';
  const langOpts = LANGS.map(([c, l]) => `<option value="${c}">${esc(l)}</option>`).join('');
  root.innerHTML = `<div class="tv-head"><button type="button" class="tv-mic" aria-pressed="false" aria-label="Start listening">${MIC}<span class="tv-ring"></span></button><div class="tv-status" aria-live="polite"><b></b><span class="tv-sub"><span></span>${BARS}</span></div><button type="button" class="tv-icon tv-gear" aria-label="Voice settings" title="Voice settings">${GEAR}</button><button type="button" class="tv-icon tv-x" aria-label="Close voice assistant" title="Close (Esc)">${CLOSE}</button></div>
<div class="tv-work" aria-hidden="true"><b></b></div><p class="tv-heard"></p><div class="tv-answer" aria-live="polite"></div><div class="tv-chips"></div>
<form class="tv-form" autocomplete="off"><input class="tv-input" name="q" placeholder="Type a question" aria-label="Type a question" spellcheck="false" enterkeyhint="send"><button type="submit" class="tv-send" aria-label="Ask">${SEND}</button></form>
<div class="tv-dl" hidden><span></span><i class="tv-bar"><b></b></i></div>
<p class="tv-note"></p>
<div class="tv-set" hidden><div class="tv-grp"><button type="button" class="tv-row" role="switch" data-k="speak"><span>Speak answers<small>Read each answer out loud</small></span><i class="tv-sw"></i></button>
<button type="button" class="tv-row" role="switch" data-k="cue"><span>Start sound<small>A short tone when the mic opens</small></span><i class="tv-sw"></i></button>
${surface === 'wall' ? '<button type="button" class="tv-row" role="switch" data-k="wake"><span>Wake phrase<small>Only answer after “Hey Terminal”</small></span><i class="tv-sw"></i></button>' : ''}</div>
<label class="tv-lbl" for="tv-voice-${surface}">Voice</label><select class="tv-sel tv-voice" id="tv-voice-${surface}"></select>
<span class="tv-lbl" id="tv-eng-${surface}">Speech engine</span>
<div class="tv-grp" role="radiogroup" aria-labelledby="tv-eng-${surface}">${ENGINES.map(([k, t, s]) => `<button type="button" class="tv-row" role="radio" data-engine="${k}"><span>${esc(t)}<small>${esc(s)}</small></span><i class="tv-rad"></i></button>${k === 'accurate' ? '<div class="tv-get"><span></span><i class="tv-bar" hidden><b></b></i><button type="button" class="tv-dlb">Download now</button></div>' : ''}`).join('')}</div>
<p class="tv-hint">Accurate keeps your audio on this device.</p>
<label class="tv-lbl" for="tv-lang-${surface}">Recognition language</label><select class="tv-sel tv-lang" id="tv-lang-${surface}">${langOpts}</select>
<p class="tv-hint">For English with an Indonesian accent, English (Singapore) usually hears the names best.</p>
<button type="button" class="tv-back">Back</button></div>`;
  const $ = s => root.querySelector(s), micB = $('.tv-mic'), statusB = $('.tv-status b'), statusS = $('.tv-sub>span:first-child'), heardEl = $('.tv-heard'), ans = $('.tv-answer'), chipsEl = $('.tv-chips'), form = $('.tv-form'), input = $('.tv-input'), note = $('.tv-note'), setEl = $('.tv-set'), sel = $('.tv-voice'), langSel = $('.tv-lang'), dl = $('.tv-dl'), getEl = $('.tv-get');
  // wall: a mic indicator and a caption instead of a panel
  let ind = null, cap = null;
  if (surface === 'wall') {
    ind = document.createElement('div'); ind.className = 'tv-ind'; ind.dataset.on = 'false'; ind.setAttribute('role', 'status'); ind.innerHTML = `${MIC}<span>Mic off · press M</span>${BARS}`; document.body.appendChild(ind);
    cap = document.createElement('div'); cap.className = 'tv-cap'; cap.setAttribute('aria-live', 'polite'); cap.innerHTML = '<p class="tv-cap-q"></p><p class="tv-cap-a"></p>'; document.body.appendChild(cap);
  }
  if (o.container) { root.classList.add('tv-embed'); o.container.appendChild(root); } else document.body.appendChild(root);

  const theme = () => { const t = o.theme ? o.theme() : document.documentElement.dataset.theme; if (t) root.dataset.theme = t; };
  const place = () => {
    if (o.container) return;
    const a = o.anchor && o.anchor(), vw = window.innerWidth;
    if (vw < 560) { root.style.left = '16px'; root.style.right = '16px'; root.style.width = 'auto'; root.style.top = ((a ? a.bottom : 56) + 8) + 'px'; return; }
    root.style.width = ''; root.style.left = 'auto'; root.style.top = ((a ? a.bottom : 56) + 8) + 'px'; root.style.right = Math.max(16, vw - (a ? a.right : vw - 16)) + 'px';
  };
  const setStatus = (b, s) => { statusB.textContent = b; statusS.textContent = s || ''; };
  const idle = () => {
    if (phase === 'starting') return setStatus('Starting the microphone…', 'Allow it if the browser asks');
    if (phase === 'listening') return setStatus('Listening…', useW && !(cur && cur.s && cur.s.text) ? (iOS || !sup.rec ? 'Speak now; words appear when you stop' : 'Speak now, or type below') : 'Speak now, or type below');
    if (phase === 'transcribing') return setStatus('Transcribing…', 'On this device');
    setStatus('Ask me anything about the network', !canTalk() ? 'Typed questions only in this browser' : denied ? 'Microphone blocked: type below' : surface === 'console' ? 'Press the mic or hold V to talk' : 'Press the mic to talk');
  };
  const renderSet = () => {
    root.querySelectorAll('.tv-row[data-k]').forEach(b => b.setAttribute('aria-checked', String(!!prefs[b.dataset.k])));
    const vs = voices(); sel.innerHTML = `<option value="">Automatic${vs[0] ? ` (${esc(vs[0].name)})` : ''}</option>` + vs.map(v => `<option value="${esc(v.voiceURI || v.name)}"${(v.voiceURI || v.name) === prefs.voice ? ' selected' : ''}>${esc(v.name)} · ${esc(v.lang)}</option>`).join('');
    sel.disabled = !sup.tts || !prefs.speak;
    root.querySelectorAll('.tv-row[data-engine]').forEach(b => { b.setAttribute('aria-checked', String(prefs.engine === b.dataset.engine)); b.tabIndex = prefs.engine === b.dataset.engine ? 0 : -1; });
    root.querySelector('.tv-row[data-engine="fast"]').disabled = !sup.rec;
    const ws = whisper.state(), bar = getEl.querySelector('.tv-bar'), btn = getEl.querySelector('.tv-dlb');
    const got = ws.status === 'ready' || whisper.downloaded();
    getEl.querySelector('span').textContent = !sup.whisper ? 'Not available in this browser' : ws.status === 'loading' && !got ? `Downloading, ${Math.round(ws.progress * 100)}%` : ws.status === 'failed' && !got ? 'The download didn’t finish' : got ? (ws.device === 'webgpu' ? 'Downloaded · runs on the graphics chip' : 'Downloaded · runs on this device') : `Not downloaded · about ${SIZE_MB} MB`;
    bar.hidden = !(ws.status === 'loading' && !got); bar.querySelector('b').style.width = Math.round(ws.progress * 100) + '%';
    btn.hidden = !sup.whisper || got || ws.status === 'loading'; btn.textContent = ws.status === 'failed' ? 'Try again' : 'Download now';
    langSel.value = prefs.lang;
  };
  const setNote = (t, warn) => { note.textContent = t || ''; note.classList.toggle('tv-warn', !!warn); };
  if (!canTalk()) { micB.disabled = true; micB.title = 'Speech recognition is not available in this browser'; setNote('Speech recognition isn’t available in this browser, so type your question instead.'); }
  if (sup.tts && window.speechSynthesis && 'onvoiceschanged' in window.speechSynthesis) window.speechSynthesis.addEventListener('voiceschanged', () => { if (view === 'settings') renderSet(); });

  // ── the level meter ──
  let lvl = 0, lvlRaf = 0;
  const bars = () => [...root.querySelectorAll('.tv-lvl i'), ...(ind ? ind.querySelectorAll('.tv-lvl i') : [])];
  const drawLevel = () => { lvlRaf = 0; const n = Math.round(lvl * 5); root.style.setProperty('--tv-l', lvl.toFixed(2)); root.dataset.level = lvl.toFixed(2); bars().forEach((b, i) => b.classList.toggle('on', i % 5 < n)); };
  const setLevel = v => { lvl = v; if (!lvlRaf) lvlRaf = (window.requestAnimationFrame || (f => setTimeout(f, 16)))(drawLevel); };
  // where no stream may run beside the recogniser (iOS), its sound events drive the meter: a pulse that fades
  const pulse = () => { if (cur && cur.mic) return; clearInterval(pulseT); let v = 0.75; setLevel(v); pulseT = setInterval(() => { v *= 0.7; setLevel(v < 0.05 ? 0 : v); if (v < 0.05) clearInterval(pulseT); }, 80); };

  // ── the speech model download (Accurate) ──
  const showDl = () => {
    const s = whisper.state(), loading = s.status === 'loading' && !whisper.downloaded();
    dl.hidden = !loading || !dlNote || dlNote === 'done'; dl.querySelector('span').textContent = `Downloading the speech model, ${Math.round(s.progress * 100)}%`; dl.querySelector('b').style.width = Math.round(s.progress * 100) + '%';
    if (view === 'settings') renderSet();
  };
  const unsub = whisper.subscribe(s => {
    showDl();
    if (s.status === 'ready' && dlNote && dlNote !== 'done') { dlNote = 'done'; dl.hidden = true; setNote(sup.rec ? 'The accurate speech model is ready. It runs on this device from now on.' : 'The speech model is ready. Press the mic and ask.'); }
    if (s.status === 'failed' && dlNote === 'auto') { dlNote = false; dl.hidden = true; } // a background download that fails is retried on a later visit, quietly
    if (s.status === 'failed' && dlNote && dlNote !== 'done') { dlNote = 'done'; dl.hidden = true; setNote(sup.rec ? 'The accurate speech model couldn’t download, so the browser’s recogniser is used.' : 'The speech model couldn’t download. Type your question instead.', true); }
  });
  const download = (visible = true) => { if (!sup.whisper) return null; if (visible) dlNote = visible; showDl(); return whisper.load().catch(() => null); };
  // which engine this question uses
  const plan = () => {
    const have = whisper.state().status === 'ready' || whisper.downloaded();
    let w = sup.whisper && have && (prefs.engine !== 'fast' || !sup.rec);
    if (!sup.rec && sup.whisper && have) w = true;
    return { whisper: w, rec: sup.rec && !(w && iOS) };
  };

  // ── answering ──
  const run = (q, typed) => {
    tts.stop(); clearTimeout(retryT);
    const r = interpret(q, D, { ...M, lex: getLex() }, conv); last = r; conv = CONV[surface] = r.state || {};
    heardEl.innerHTML = r.heard ? `You ${typed ? 'asked' : 'said'}: <i>${esc(r.heard)}</i>` : '';
    const lines = String(r.show || r.say || '').split('\n'), lead = lines.shift();
    ans.innerHTML = `<span class="tv-lead">${esc(lead)}</span>${lines.length ? `<span class="tv-rows">${esc(lines.join('\n'))}</span>` : ''}`;
    const chips = []; if (r.offer && r.offer.actions && r.offer.actions.length) chips.push({ label: r.offer.label || String(r.offer.ack || 'Yes').replace(/^Opening /, 'Open ').replace(/^Showing /, 'Show ').replace(/\.$/, ''), offer: r.offer });
    (r.chips || []).filter(c => !chips.some(x => x.label === c)).slice(0, 3 - chips.length).forEach(c => chips.push({ label: c }));
    chipsEl.innerHTML = chips.map((c, i) => `<button type="button" class="tv-chip${c.offer ? ' tv-do' : ''}" data-i="${i}">${esc(c.label)}</button>`).join(''); chipsEl._c = chips;
    if (!dlNote || (dlNote === 'done' && typed)) { if (dlNote) dlNote = false; setNote(''); } idle(); // a download's last word stays until the next question
    if (cap) { cap.querySelector('.tv-cap-q').textContent = r.heard ? '“' + r.heard + '”' : ''; cap.querySelector('.tv-cap-a').textContent = r.say || lead; cap.dataset.on = 'true'; clearTimeout(capT); capT = setTimeout(() => { if (!tts.speaking) cap.dataset.on = 'false'; else capT = setTimeout(() => { cap.dataset.on = 'false'; }, 6000); }, Math.max(6000, (r.say || '').length * 70)); }
    (r.actions || []).forEach(a => { if (a.type === 'hush') tts.stop(); else if (o.act) o.act(a, r); });
    if (!r.retry) tts.say(r.say, prefs, () => { if (cap) { clearTimeout(capT); capT = setTimeout(() => { cap.dataset.on = 'false'; }, 2500); } });
    // money, energy and equipment figures load on the first question that needs them, then the question runs again
    if (r.retry && !M.P) { const again = () => { if (M.P) run(q, typed); }; if (o.lazyMods && !lazyP) lazyP = o.lazyMods().then(x => { M = { ...M, ...x }; }).catch(() => {}); (lazyP || Promise.resolve()).then(() => { retryT = setTimeout(again, 30); }); }
    if (o.onAnswer) o.onAnswer(r);
    return r;
  };
  const ask = (q, typed = true) => { if (!String(q || '').trim()) return null; return run(q, typed); };
  const doOffer = off => { tts.stop(); (off.actions || []).forEach(a => o.act && o.act(a, last)); const s = off.ack || 'Done.'; conv = { ...conv, offer: null }; ans.innerHTML = `<span class="tv-lead">${esc(s)}</span>`; chipsEl.innerHTML = ''; tts.say(s, prefs); if (cap) { cap.querySelector('.tv-cap-a').textContent = s; cap.dataset.on = 'true'; clearTimeout(capT); capT = setTimeout(() => { cap.dataset.on = 'false'; }, 4000); } };

  // ── listening ──
  // One turn per question: { s: the session, mic, x: the cancel count when it began }. Cancelling (closing the panel,
  // pressing the mic while it starts, M off on the wall) bumps X, so a late result of that turn is dropped.
  const listening = () => phase === 'starting' || phase === 'listening';
  const setPhase = p => {
    phase = p; root.dataset.phase = p; if (p !== 'starting') clearTimeout(startT);
    if (p !== 'listening' && p !== 'starting') { clearInterval(pulseT); setLevel(0); }
    const on = listening();
    micB.setAttribute('aria-pressed', String(on)); micB.setAttribute('aria-label', on ? 'Stop listening' : 'Start listening'); idle();
    if (ind) { ind.dataset.on = String(keepOn); ind.dataset.live = String(p === 'listening'); ind.querySelector('span').textContent = keepOn ? (p === 'transcribing' ? 'Transcribing…' : prefs.wake ? 'Listening for “Hey Terminal”' : 'Mic on · press M to stop') : 'Mic off · press M'; }
    if (o.onListen) o.onListen(on);
  };
  const wakeOk = alts => !prefs.wake || alts.some(a => /^\s*(hey|ok|okay|halo|hi)\s+terminal\b/i.test(a.transcript || ''));
  const closeTurn = t => { if (t && t.mic) { t.mic.close({ release: iOS }); t.mic = null; } };
  const again = () => { if (surface === 'wall' && keepOn && !denied && !listening()) listen(); };
  // the end of a question: the answer, then on the wall the next question
  const deliver = (alts, reason, t) => {
    if (t.x !== X) return;
    setPhase('idle');
    const best = alts.find(a => a && String(a.transcript || '').trim());
    if (!best) { if (surface !== 'wall' && reason !== 'stopped' && reason !== 'released' && !note.textContent) setNote(ERR['no-speech']); }
    else if (surface !== 'wall' || wakeOk(alts)) run(alts, false);
    again();
  };
  const finished = (res, t) => {
    if (t.x !== X) return;
    const audio = t.mic && t.whisper ? t.mic.audio() : null; closeTurn(t); if (cur === t) cur = null;
    const code = res.reason, browserAlts = res.alts || [];
    if (code === 'start' || (ERR[code] && code !== 'no-speech')) { if (code === 'not-allowed' || code === 'service-not-allowed') { denied = true; keepOn = false; } setPhase('idle'); setNote(ERR[code], true); return; }
    // Whisper reads the audio; its reading goes first, the browser's alternatives after it, and the parser picks
    // the browser's reading, when it is sure and every name in it matches exactly, answers at once; Whisper (a few
    // seconds on most devices) is for readings that look shaky
    const sure = () => { const a = browserAlts[0]; if (!a || (a.confidence || 0) < 0.75) return false; let b = null; try { b = pickAlternative([a], getLex(), M.model || null); } catch (e) { return false; }
      return !!b && confident(b.p, M.model); };
    if (t.whisper && audio && audio.length > 16000 * 0.25 && !sure()) {
      setPhase('transcribing');
      whisper.transcribe(audio, { prompt: domainPrompt(getLex()), lang: prefs.lang === 'id-ID' ? 'id' : 'en' })
        .then(r => deliver(r.text ? [{ transcript: r.text, confidence: 0.92, source: 'whisper' }, ...browserAlts] : browserAlts, code, t))
        .catch(() => { if (t.x === X && !browserAlts.length) setNote('The speech model couldn’t transcribe that. Try again, or type your question.', true); deliver(browserAlts, code, t); });
      return;
    }
    deliver(browserAlts, code, t);
  };
  const listen = () => {
    if (!canTalk() || listening()) return;
    tts.stop(); // barge-in: the mic stops the answer
    if (!dlNote || dlNote === 'done') { dlNote = false; setNote(''); }
    const p = plan();
    // Automatic: the model starts downloading on the first mic use when the connection allows; Accurate downloads it now
    if (sup.whisper && !p.whisper && whisper.state().status === 'none' && ((prefs.engine === 'auto' && mayDownload()) || prefs.engine === 'accurate' || !sup.rec)) download(prefs.engine === 'auto' && sup.rec ? 'auto' : true);
    if (!p.rec && !p.whisper) { dlNote = true; showDl(); return; } // no recogniser (Firefox) before the model is ready: the progress line says why
    useW = p.whisper;
    const t = cur = { mic: null, whisper: p.whisper, x: X, s: null };
    setPhase('starting');
    if (prefs.cue) startCue();
    const s = t.s = createSession({ lang: prefs.lang || 'en-US', make: p.rec ? () => { const C = SR(); try { return C ? new C() : null; } catch (e) { return null; } } : null, holding: () => ptt,
      onStart: () => { if (cur === t && phase === 'starting') setPhase('listening'); },
      onSound: () => { if (cur !== t) return; tts.stop(); pulse(); },
      onInterim: x => { if (cur !== t) return; heardEl.innerHTML = x ? `<i>${esc(x)}</i>` : ''; if (cap && x && (!prefs.wake || /terminal/i.test(x))) cap.querySelector('.tv-cap-q').textContent = x; if (phase === 'listening') idle(); },
      onError: code => { if (cur === t && code === 'network') setNote(ERR.network, true); },
      onDone: res => finished(res, t) });
    // the microphone: Whisper needs the audio; on desktop a stream beside the recogniser drives the meter; on iOS no
    // stream is held while the recogniser runs (permission is asked once, then released)
    const captureOnly = p.whisper && !p.rec;
    if (p.whisper || (!iOS && micSupported())) {
      const opened = openMic({ pcm: p.whisper, onLevel: v => { if (cur === t && listening()) setLevel(v); }, onActivity: () => { if (cur === t && !p.rec) s.activity(); } }); // voice activity keeps the question open only when there is no recogniser to say so (a noisy room would hold it open)
      Promise.race([opened, new Promise(r => setTimeout(() => r('late'), 4000))]).then(m => {
        if (m === 'late') { opened.then(x => x && x.close()); m = null; }
        if (t.x !== X || s.done) { if (m) m.close(); return; }
        t.mic = m || null;
        if (!m && p.whisper) { // no audio for Whisper: the browser's recogniser carries on alone if there is one
          t.whisper = false; if (p.rec) return;
          s.abort(); cur = null; const st = micState(); if (st === 'denied') denied = true; setPhase('idle'); setNote(ERR[st === 'denied' ? 'not-allowed' : 'audio-capture'], true); return;
        }
        if (captureOnly) s.start(); // Whisper alone: the session starts with the audio
      });
    } else if (iOS && micSupported() && !micState()) micPermission().then(() => releaseMic()); // ask once, let go before the recogniser runs
    if (!captureOnly) s.start();
    // a start that never arrives (permission prompt ignored, engine stuck) gives the button back after a few seconds
    clearTimeout(startT); startT = setTimeout(() => { if (cur === t && phase === 'starting') { X++; cur = null; s.abort(); closeTurn(t); setPhase('idle'); setNote(ERR.start, true); } }, 8000);
  };
  // stop: what was said so far is answered (the question ends now); cancel: it is dropped
  const stopListening = (cancel = false) => {
    if (phase === 'starting' || cancel) { X++; const t = cur; cur = null; if (t) { t.s && t.s.abort(); closeTurn(t); } if (phase !== 'idle') setPhase('idle'); return; }
    if (cur && cur.s) cur.s.stop('stopped');
  };
  const toggleMic = () => { if (listening()) { keepOn = false; stopListening(); } else listen(); };

  // ── panel ──
  const show = v => { view = v; setEl.hidden = v !== 'settings'; [heardEl, ans, chipsEl, form].forEach(el => { el.style.display = v === 'settings' ? 'none' : ''; }); if (v === 'settings') renderSet(); };
  // warm the downloaded model in the background when the panel opens, so the first question doesn't wait for it
  const warm = () => { if (sup.whisper && whisper.downloaded() && prefs.engine !== 'fast' && whisper.state().status === 'none') whisper.load().catch(() => {}); };
  const openP = (o2 = {}) => { if (surface === 'wall' && !o2.settings) return; theme(); place(); root.hidden = false; open = true; show(o2.settings ? 'settings' : 'main'); idle(); warm(); if (!o2.settings) { if (o2.listen && canTalk() && !denied) listen(); else if (!o2.noFocus) setTimeout(() => input.focus(), 30); } if (o.onOpen) o.onOpen(true); };
  const closeP = () => { if (!open) return; root.hidden = true; open = false; tts.stop(); stopListening(true); if (o.onOpen) o.onOpen(false); };

  // ── events ──
  micB.addEventListener('click', () => toggleMic());
  $('.tv-x').addEventListener('click', () => closeP());
  $('.tv-gear').addEventListener('click', () => show(view === 'settings' ? 'main' : 'settings'));
  $('.tv-back').addEventListener('click', () => show('main'));
  form.addEventListener('submit', e => { e.preventDefault(); const q = input.value; input.value = ''; ask(q, true); });
  chipsEl.addEventListener('click', e => { const b = e.target.closest('.tv-chip'); if (!b) return; const c = chipsEl._c[+b.dataset.i]; if (c.offer) doOffer(c.offer); else ask(c.label, true); });
  setEl.addEventListener('click', e => {
    const b = e.target.closest('.tv-row[data-k]');
    if (b) { prefs[b.dataset.k] = !prefs[b.dataset.k]; savePrefs(prefs); if (b.dataset.k === 'speak' && !prefs.speak) tts.stop(); renderSet(); setPhase(phase); return; }
    const r = e.target.closest('.tv-row[data-engine]');
    if (r && !r.disabled) { prefs.engine = r.dataset.engine; savePrefs(prefs); if (prefs.engine === 'accurate' && sup.whisper && !whisper.downloaded()) download(false); renderSet(); return; }
    if (e.target.closest('.tv-dlb')) { download(false); renderSet(); }
  });
  setEl.addEventListener('keydown', e => { // arrow keys move between the engines, as in any radio group
    const r = e.target.closest('.tv-row[data-engine]'); if (!r || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return; e.preventDefault();
    const all = [...root.querySelectorAll('.tv-row[data-engine]:not(:disabled)')], i = all.indexOf(r), n = all[(i + (/Down|Right/.test(e.key) ? 1 : all.length - 1)) % all.length]; n.click(); n.focus();
  });
  sel.addEventListener('change', () => { prefs.voice = sel.value; savePrefs(prefs); tts.say('This is how I sound.', prefs); });
  langSel.addEventListener('change', () => { prefs.lang = langSel.value; savePrefs(prefs); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeP(); } });
  const onResize = () => { if (open) place(); };
  window.addEventListener('resize', onResize);
  // keyboard: V opens and closes the panel; holding V talks while it is held (push to talk). On the wall, M turns the mic on and off.
  let vDown = 0, vTimer = 0;
  const typing = () => { const a = document.activeElement; return a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable); };
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (surface === 'wall' && (e.key === 'm' || e.key === 'M') && !e.repeat) { e.preventDefault(); if (!canTalk()) { flash('Speech recognition isn’t available in this browser.'); return; } keepOn = !keepOn; if (keepOn) listen(); else stopListening(true); setPhase(phase); return; }
    if (surface !== 'wall' && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault(); if (e.repeat || vDown) return; vDown = Date.now();
      vTimer = setTimeout(() => { if (!canTalk() || denied) return; ptt = true; if (!open) openP({ noFocus: true }); listen(); }, 350);
    }
  };
  const onKeyUp = e => {
    if (surface === 'wall' || !(e.key === 'v' || e.key === 'V') || !vDown) return;
    clearTimeout(vTimer); vDown = 0;
    // push to talk let go: the question ends after the last words come in
    if (ptt) { ptt = false; if (phase === 'starting') stopListening(true); else if (cur && cur.s) cur.s.release(); return; }
    if (typing()) return;
    if (open) closeP(); else openP({ listen: false });
  };
  const flash = t => { if (cap) { cap.querySelector('.tv-cap-q').textContent = ''; cap.querySelector('.tv-cap-a').textContent = t; cap.dataset.on = 'true'; clearTimeout(capT); capT = setTimeout(() => { cap.dataset.on = 'false'; }, 4000); } };
  if (o.keys !== false) { window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); }
  setPhase('idle'); idle();

  const api = {
    open: openP, close: closeP, toggle: (x = {}) => (open ? closeP() : openP(x)), listen, stop: () => { keepOn = false; stopListening(); }, ask, settings: () => openP({ settings: true }),
    get isOpen() { return open; }, get listening() { return listening(); }, get phase() { return phase; }, get last() { return last; }, get prefs() { return { ...prefs }; }, el: root, ready, tts, whisper,
    setTheme: theme,
    destroy() { closeP(); unsub(); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('resize', onResize); root.remove(); if (ind) ind.remove(); if (cap) cap.remove(); },
  };
  if (typeof window !== 'undefined') window.tnVoice = api; // test and automation hook
  return api;
}
