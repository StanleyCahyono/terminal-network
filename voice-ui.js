// Voice assistant UI, shared by the console (a panel under the top bar), the phone app (a bottom sheet) and the wall
// (a small mic indicator and a large caption). Speech in: the browser's SpeechRecognition. Speech out: speechSynthesis.
// Understanding and answers: voice.js, in the page. Every spoken question can also be typed and does exactly the same.
//   const v = mountVoice({ surface, D, mods, act, theme, anchor })   v.open() v.close() v.toggle() v.listen() v.ask(text)
import { interpret, speakable, sentences, buildLexicon } from './voice.js?v=1';

const KEY = 'tnops:voice';
export function loadPrefs() { const d = { speak: true, voice: '', wake: false }; try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return d; } }
export function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage off: settings last for this visit */ } }
const SR = () => (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;
export const support = () => ({ rec: !!SR(), tts: typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function' });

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

export const VOICE_CSS = `
.tv-panel{--tv-acc:var(--acc,#5f87f2);position:fixed;z-index:80;width:min(392px,calc(100vw - 32px));max-height:min(620px,calc(100vh - 80px));overflow:auto;display:flex;flex-direction:column;gap:12px;padding:14px;background:var(--surf);color:var(--ink);border:1px solid var(--pBd,var(--line));border-radius:var(--r-p,16px);box-shadow:var(--shadow,0 20px 48px rgba(0,0,0,.4));font-family:var(--fsans,system-ui,sans-serif);font-size:14px;line-height:1.45}
.tv-panel[hidden]{display:none}
.tv-panel.tv-embed{position:static;width:auto;max-height:none;border:0;box-shadow:none;padding:4px 0 8px;background:transparent}
.tv-embed .tv-x{display:none}
.tv-head{display:flex;align-items:center;gap:12px;min-width:0}
.tv-mic{position:relative;flex:none;width:48px;height:48px;border-radius:50%;border:1px solid var(--line);background:var(--surf2);color:var(--ink);display:grid;place-items:center;cursor:pointer;transition:background-color .18s ease-out,color .18s ease-out,border-color .18s ease-out}
.tv-mic:hover{border-color:var(--ink3)}
.tv-mic[aria-pressed="true"]{background:var(--tv-acc);border-color:var(--tv-acc);color:#fff}
.tv-mic:disabled{opacity:.45;cursor:not-allowed}
.tv-ring{position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--tv-acc);opacity:0;pointer-events:none}
.tv-mic[aria-pressed="true"] .tv-ring{animation:tv-pulse 1.4s ease-out infinite}
@keyframes tv-pulse{0%{transform:scale(.92);opacity:.7}100%{transform:scale(1.28);opacity:0}}
@media (prefers-reduced-motion: reduce){.tv-mic[aria-pressed="true"] .tv-ring{animation:none;opacity:.6;transform:none}}
[data-motion="off"] .tv-mic[aria-pressed="true"] .tv-ring{animation:none;opacity:.6;transform:none}
.tv-status{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.3}
.tv-status b{font-weight:500;font-size:14px}
.tv-status span{font-size:12px;color:var(--ink3)}
.tv-icon{flex:none;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:var(--r-c,8px);background:transparent;color:var(--ink3);cursor:pointer}
.tv-icon:hover{background:var(--surf2);color:var(--ink)}
.tv-heard{margin:0;font-size:13px;color:var(--ink3);overflow-wrap:anywhere}
.tv-heard i{font-style:normal;color:var(--ink2)}
.tv-heard:empty{display:none}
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
.tv-set{display:flex;flex-direction:column;gap:8px}
.tv-set[hidden]{display:none}
.tv-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--line);border-radius:var(--r-c,8px);background:transparent;color:var(--ink);text-align:left;min-width:0;cursor:pointer;font-size:13.5px}
.tv-row span{display:flex;flex-direction:column;min-width:0;line-height:1.3}
.tv-row small{font-size:11.5px;color:var(--ink3)}
.tv-sw{flex:none;position:relative;width:30px;height:16px;border:1px solid var(--line);border-radius:99px;background:var(--surf2)}
.tv-sw::after{content:"";position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:var(--ink3);transition:transform .18s ease-out,background-color .18s ease-out}
.tv-row[aria-checked="true"] .tv-sw{background:var(--tv-acc);border-color:var(--tv-acc)}
.tv-row[aria-checked="true"] .tv-sw::after{transform:translateX(14px);background:#fff}
.tv-sel{width:100%;height:36px;padding:0 8px;border:1px solid var(--line);border-radius:var(--r-c,8px);background:var(--surf2);color:var(--ink);font-size:13.5px}
.tv-lbl{font-size:12px;color:var(--ink3)}
.tv-back{align-self:flex-start;padding:6px 11px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--ink2);font-size:12.5px;cursor:pointer}
.tv-ind{position:fixed;z-index:60;right:1.4rem;top:1.2rem;display:flex;align-items:center;gap:.5rem;padding:.4rem .75rem .4rem .55rem;border:1px solid var(--line);border-radius:99px;background:color-mix(in srgb,var(--surf) 86%,transparent);color:var(--ink3);font-size:.8rem;font-family:var(--fsans,system-ui,sans-serif)}
.tv-ind[data-on="true"]{color:var(--ink);border-color:var(--acc,#5f87f2)}
.tv-ind[data-on="true"] svg{color:var(--acc,#5f87f2)}
.tv-ind[data-live="true"]::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:var(--crit,#f0473d);animation:tv-blink 1.2s ease-in-out infinite}
@keyframes tv-blink{50%{opacity:.25}}
@media (prefers-reduced-motion: reduce){.tv-ind[data-live="true"]::before{animation:none}}
[data-motion="off"] .tv-ind[data-live="true"]::before{animation:none}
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

// ── speech in ─────────────────────────────────────────────────────────────
// N-best alternatives, rescored against the domain in voice.js (names, products, tanks), do the domain biasing.
// Chrome's phrase boosts are left off on purpose: outside on-device mode they fail every start with
// "phrases-not-supported", and switching on on-device recognition can take the tab down on some builds.
function recogniser(o) {
  const C = SR(); if (!C) return null;
  let rec; try { rec = new C(); } catch (e) { return null; }
  rec.lang = o.lang || 'en-US'; rec.interimResults = true; rec.maxAlternatives = 6; rec.continuous = !!o.continuous;
  rec.onstart = () => o.onStart && o.onStart();
  rec.onaudiostart = () => o.onStart && o.onStart();
  rec.onspeechstart = () => o.onSpeech && o.onSpeech();
  rec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i], alts = []; for (let k = 0; k < r.length; k++) alts.push({ transcript: r[k].transcript, confidence: r[k].confidence });
      if (r.isFinal) o.onFinal(alts); else o.onInterim(alts[0] ? alts[0].transcript : '');
    }
  };
  rec.onerror = e => o.onError && o.onError(e.error || 'error');
  rec.onend = () => o.onEnd && o.onEnd();
  return rec;
}
const ERR = {
  'not-allowed': 'Microphone access is blocked. Allow it in the browser’s site settings, or type your question.',
  'service-not-allowed': 'Speech recognition is turned off in this browser. Type your question instead.',
  'audio-capture': 'No microphone was found. Type your question instead.',
  'network': 'Speech recognition couldn’t reach its service. Type your question instead.',
  'no-speech': 'I didn’t hear anything. Press the mic and try again.',
  'language-not-supported': 'Speech recognition doesn’t support English here. Type your question instead.',
  'start': 'The microphone didn’t start. Press it again, or type your question.',
};

// the model file is fetched once per page; the conversation carries over when the phone sheet is closed and opened again
let MODEL_P = null; const CONV = {};
// ── the assistant on a page ───────────────────────────────────────────────
export function mountVoice(o) {
  const surface = o.surface || 'console', D = o.D, prefs = loadPrefs(), tts = speaker(), sup = support();
  if (!document.getElementById('tv-css')) { const st = document.createElement('style'); st.id = 'tv-css'; st.textContent = VOICE_CSS; document.head.appendChild(st); }
  let M = { surface }, model = null, lex = null, conv = CONV[surface] || {}, rec = null, listening = false, starting = false, startT = 0, gotFinal = false, ptt = false, denied = false, open = false, view = 'main', last = null, keepOn = false, capT = 0, retryT = 0, lazyP = null;
  // the trained model and the live modules load once, in the background; questions work before (keyword scorer)
  const ready = Promise.all([
    (MODEL_P = MODEL_P || fetch(new URL(o.modelUrl || 'voice-model.json', document.baseURI).href).then(r => r.ok ? r.json() : null).catch(() => null)),
    (o.mods ? o.mods().catch(() => ({})) : Promise.resolve({})),
  ]).then(([m, mods]) => { model = m; M = { ...M, ...mods, model }; lex = null; return M; });
  const getLex = () => { if (!lex) { try { lex = buildLexicon(D, M.W && M.W.voyages ? M.W.voyages().map(v => v.vessel) : []); } catch (e) { lex = buildLexicon(D); } } return lex; };

  // ── DOM ──
  const root = document.createElement('div'); root.className = 'tv-panel'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Voice assistant'); root.hidden = true; root.dataset.surface = surface;
  root.innerHTML = `<div class="tv-head"><button type="button" class="tv-mic" aria-pressed="false" aria-label="Start listening">${MIC}<span class="tv-ring"></span></button><div class="tv-status" aria-live="polite"><b></b><span></span></div><button type="button" class="tv-icon tv-gear" aria-label="Voice settings" title="Voice settings">${GEAR}</button><button type="button" class="tv-icon tv-x" aria-label="Close voice assistant" title="Close (Esc)">${CLOSE}</button></div>
<p class="tv-heard"></p><div class="tv-answer" aria-live="polite"></div><div class="tv-chips"></div>
<form class="tv-form" autocomplete="off"><input class="tv-input" name="q" placeholder="Type a question" aria-label="Type a question" spellcheck="false" enterkeyhint="send"><button type="submit" class="tv-send" aria-label="Ask">${SEND}</button></form>
<p class="tv-note"></p>
<div class="tv-set" hidden><button type="button" class="tv-row" role="switch" data-k="speak"><span>Speak answers<small>Read each answer out loud</small></span><i class="tv-sw"></i></button>
<label class="tv-lbl" for="tv-voice-${surface}">Voice</label><select class="tv-sel" id="tv-voice-${surface}"></select>
${surface === 'wall' ? '<button type="button" class="tv-row" role="switch" data-k="wake"><span>Wake phrase<small>Only answer after “Hey Terminal”</small></span><i class="tv-sw"></i></button>' : ''}
<button type="button" class="tv-back">Back</button></div>`;
  const $ = s => root.querySelector(s), micB = $('.tv-mic'), statusB = $('.tv-status b'), statusS = $('.tv-status span'), heardEl = $('.tv-heard'), ans = $('.tv-answer'), chipsEl = $('.tv-chips'), form = $('.tv-form'), input = $('.tv-input'), note = $('.tv-note'), setEl = $('.tv-set'), sel = $('.tv-sel');
  // wall: a mic indicator and a caption instead of a panel
  let ind = null, cap = null;
  if (surface === 'wall') {
    ind = document.createElement('div'); ind.className = 'tv-ind'; ind.dataset.on = 'false'; ind.setAttribute('role', 'status'); ind.innerHTML = `${MIC}<span>Mic off · press M</span>`; document.body.appendChild(ind);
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
  const idle = () => setStatus(listening ? 'Listening…' : 'Ask me anything about the network', listening ? 'Speak now, or type below' : !sup.rec ? 'Typed questions only in this browser' : denied ? 'Microphone blocked: type below' : surface === 'console' ? 'Press the mic or hold V to talk' : 'Press the mic to talk');
  const renderSet = () => {
    root.querySelectorAll('.tv-row[data-k]').forEach(b => b.setAttribute('aria-checked', String(!!prefs[b.dataset.k])));
    const vs = voices(); sel.innerHTML = `<option value="">Automatic${vs[0] ? ` (${esc(vs[0].name)})` : ''}</option>` + vs.map(v => `<option value="${esc(v.voiceURI || v.name)}"${(v.voiceURI || v.name) === prefs.voice ? ' selected' : ''}>${esc(v.name)} · ${esc(v.lang)}</option>`).join('');
    sel.disabled = !sup.tts || !prefs.speak;
  };
  const setNote = (t, warn) => { note.textContent = t || ''; note.classList.toggle('tv-warn', !!warn); };
  if (!sup.rec) { micB.disabled = true; micB.title = 'Speech recognition is not available in this browser'; setNote('Speech recognition isn’t available in this browser, so type your question instead.'); }
  if (sup.tts && window.speechSynthesis && 'onvoiceschanged' in window.speechSynthesis) window.speechSynthesis.addEventListener('voiceschanged', () => { if (view === 'settings') renderSet(); });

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
    setNote(''); idle();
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
  const setListening = on => {
    listening = on; if (on) { starting = false; clearTimeout(startT); }
    micB.setAttribute('aria-pressed', String(on || starting)); micB.setAttribute('aria-label', on ? 'Stop listening' : 'Start listening'); idle();
    if (ind) { ind.dataset.on = String(keepOn); ind.dataset.live = String(on); ind.querySelector('span').textContent = keepOn ? (prefs.wake ? 'Listening for “Hey Terminal”' : 'Mic on · press M to stop') : 'Mic off · press M'; }
    if (o.onListen) o.onListen(on);
  };
  const wakeOk = alts => !prefs.wake || alts.some(a => /^\s*(hey|ok|okay|halo|hi)\s+terminal\b/i.test(a.transcript || ''));
  const listen = () => {
    if (!sup.rec || listening || starting) return;
    tts.stop(); // barge-in: the mic stops the answer
    gotFinal = false; setNote('');
    const r = recogniser({ lang: 'en-US', continuous: surface === 'wall' && keepOn,
      onStart: () => { if (rec === r && !listening) setListening(true); }, onSpeech: () => tts.stop(),
      onInterim: t => { heardEl.innerHTML = `<i>${esc(t)}</i>`; if (cap && t && (!prefs.wake || /terminal/i.test(t))) { cap.querySelector('.tv-cap-q').textContent = t; } },
      onFinal: alts => { if (surface === 'wall' && !wakeOk(alts)) return; gotFinal = true; run(alts, false); },
      onError: code => { if (code === 'aborted') return; if (code === 'not-allowed' || code === 'service-not-allowed') { denied = true; keepOn = false; } if (code === 'no-speech' && surface === 'wall') return; setNote(ERR[code] || 'Speech recognition stopped. Press the mic to try again, or type your question.', code !== 'no-speech'); },
      onEnd: () => { if (rec !== r) return; const was = listening; starting = false; if (was && !gotFinal && surface !== 'wall' && !note.textContent) setNote(ERR['no-speech']); clearTimeout(startT); rec = null; setListening(false); if (surface === 'wall' && keepOn && !denied) setTimeout(() => { if (keepOn && !listening && !starting) listen(); }, 300); } });
    if (!r) { setNote(ERR.start, true); return; }
    rec = r; starting = true; micB.setAttribute('aria-pressed', 'true'); setStatus('Starting the microphone…', 'Allow it if the browser asks');
    // a start that never arrives (permission prompt ignored, engine stuck) gives the button back after a few seconds
    clearTimeout(startT); startT = setTimeout(() => { if (starting && rec === r) { starting = false; try { r.abort(); } catch (e) { /* gone */ } rec = null; setListening(false); setNote(ERR.start, true); } }, 8000);
    try { r.start(); } catch (e) { starting = false; clearTimeout(startT); rec = null; setListening(false); setNote(ERR.start, true); }
  };
  const stopListening = () => { if (!rec) return; const r = rec; if (starting) { starting = false; clearTimeout(startT); rec = null; try { r.abort(); } catch (e) { /* already stopped */ } setListening(false); return; } try { r.stop(); } catch (e) { /* already stopped */ } };
  const toggleMic = () => { if (listening || starting) { keepOn = false; stopListening(); } else listen(); };

  // ── panel ──
  const show = v => { view = v; setEl.hidden = v !== 'settings'; [heardEl, ans, chipsEl, form].forEach(el => { el.style.display = v === 'settings' ? 'none' : ''; }); if (v === 'settings') renderSet(); };
  const openP = (o2 = {}) => { if (surface === 'wall' && !o2.settings) return; theme(); place(); root.hidden = false; open = true; show(o2.settings ? 'settings' : 'main'); idle(); if (!o2.settings) { if (o2.listen && sup.rec && !denied) listen(); else if (!o2.noFocus) setTimeout(() => input.focus(), 30); } if (o.onOpen) o.onOpen(true); };
  const closeP = () => { if (!open) return; root.hidden = true; open = false; tts.stop(); stopListening(); if (o.onOpen) o.onOpen(false); };

  // ── events ──
  micB.addEventListener('click', () => toggleMic());
  $('.tv-x').addEventListener('click', () => closeP());
  $('.tv-gear').addEventListener('click', () => show(view === 'settings' ? 'main' : 'settings'));
  $('.tv-back').addEventListener('click', () => show('main'));
  form.addEventListener('submit', e => { e.preventDefault(); const q = input.value; input.value = ''; ask(q, true); });
  chipsEl.addEventListener('click', e => { const b = e.target.closest('.tv-chip'); if (!b) return; const c = chipsEl._c[+b.dataset.i]; if (c.offer) doOffer(c.offer); else ask(c.label, true); });
  setEl.addEventListener('click', e => { const b = e.target.closest('.tv-row[data-k]'); if (!b) return; prefs[b.dataset.k] = !prefs[b.dataset.k]; savePrefs(prefs); if (b.dataset.k === 'speak' && !prefs.speak) tts.stop(); renderSet(); setListening(listening); });
  sel.addEventListener('change', () => { prefs.voice = sel.value; savePrefs(prefs); tts.say('This is how I sound.', prefs); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeP(); } });
  const onResize = () => { if (open) place(); };
  window.addEventListener('resize', onResize);
  // keyboard: V opens and closes the panel; holding V talks while it is held (push to talk). On the wall, M turns the mic on and off.
  let vDown = 0, vTimer = 0;
  const typing = () => { const a = document.activeElement; return a && (/INPUT|TEXTAREA|SELECT/.test(a.tagName) || a.isContentEditable); };
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (surface === 'wall' && (e.key === 'm' || e.key === 'M') && !e.repeat) { e.preventDefault(); if (!sup.rec) { flash('Speech recognition isn’t available in this browser.'); return; } keepOn = !keepOn; if (keepOn) listen(); else { stopListening(); setListening(false); } setListening(listening); return; }
    if (surface !== 'wall' && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault(); if (e.repeat || vDown) return; vDown = Date.now();
      vTimer = setTimeout(() => { if (!sup.rec || denied) return; ptt = true; if (!open) openP({ noFocus: true }); listen(); }, 350);
    }
  };
  const onKeyUp = e => {
    if (surface === 'wall' || !(e.key === 'v' || e.key === 'V') || !vDown) return;
    clearTimeout(vTimer); vDown = 0;
    if (ptt) { ptt = false; stopListening(); return; }
    if (typing()) return;
    if (open) closeP(); else openP({ listen: false });
  };
  const flash = t => { if (cap) { cap.querySelector('.tv-cap-q').textContent = ''; cap.querySelector('.tv-cap-a').textContent = t; cap.dataset.on = 'true'; clearTimeout(capT); capT = setTimeout(() => { cap.dataset.on = 'false'; }, 4000); } };
  if (o.keys !== false) { window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); }
  setListening(false); idle();

  const api = {
    open: openP, close: closeP, toggle: (x = {}) => (open ? closeP() : openP(x)), listen, stop: () => { keepOn = false; stopListening(); }, ask, settings: () => openP({ settings: true }),
    get isOpen() { return open; }, get listening() { return listening; }, get last() { return last; }, get prefs() { return { ...prefs }; }, el: root, ready, tts,
    setTheme: theme,
    destroy() { closeP(); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('resize', onResize); root.remove(); if (ind) ind.remove(); if (cap) cap.remove(); },
  };
  if (typeof window !== 'undefined') window.tnVoice = api; // test and automation hook
  return api;
}
