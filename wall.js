// Wall mode: the terminal network on a control-room screen. Full screen, no menus; it cycles on its own through the
// 3D network map, the key figures, the ship berths and the schematics of the three busiest terminals, with a crossfade
// between views, a progress strip, and the time in WIB, WITA and WIT. Space pauses, the arrows change view, Esc goes
// back to the console, F toggles full screen. Moving the mouse shows a few controls, which hide again on their own.
// Reduced motion: views cut instead of fading and the map does not fly. Light graphics: the map and schematics drop
// their costly effects (gfx.js), and nothing here blurs.
// Sizes are in rem, and the root font size follows the screen (16px on a 1080p screen, 32px on 4K), so the wall
// reads the same from across the room on either.
import * as D from './data.js?v=17';
import * as A from './auth.js';
import * as G from './gfx.js?v=1';
import { coverState } from './insights.js?v=1';

const root = document.documentElement, React = window.React, ReactDOM = window.ReactDOM;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, dp = 0) => v == null || !isFinite(v) ? '—' : D.fmt(v, dp);
const PREF = (() => { try { return JSON.parse(localStorage.getItem('tnops:shell')) || {}; } catch (e) { return {}; } })();
const THEME = root.dataset.theme === 'light' ? 'light' : 'dark', CONTRAST = PREF.contrast === 'high' ? 'high' : 'normal';
const GFX = root.dataset.gfx = G.resolve(PREF.gfx || 'auto');
const reduced = () => root.dataset.motion === 'off' || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const CONSOLE = 'Terminal%20Network.dc.html';
const FADE = 900; // ms
const PACE = Math.max(0, Math.min(600, +new URLSearchParams(location.search).get('dwell') || 0)); // wall.html?dwell=30 holds every view 30 s
const shortName = t => t.short || t.name;
const hhmm = (min, tz) => (D.tm(min, tz, { tz: false }) || '').split(' ').pop();

// ── data for the views ──
function busiest(n = 3) { // terminals ranked by product moving in and out right now (the superhub has its own wall)
  return D.TERMINALS.filter(t => !t.superhub).map(t => { const f = D.networkFlow({ terms: [t.id] }); return { t, rate: f.inRate + f.outRate, f }; }).sort((a, b) => b.rate - a.rate).slice(0, n);
}
function trucksToday(ts = D.TERMINALS) { return ts.reduce((a, t) => { const g = D.gantryBoard(t); return a + (g ? g.today : 0); }, 0); }
function coverRisks() {
  const out = [];
  D.TERMINALS.filter(t => !t.superhub).forEach(t => (D.stockCover(t) || []).forEach(c => { const st = coverState(c); if (st !== 'none') out.push({ t, c, st }); }));
  const rank = { crit: 0, warn: 1, mid: 2, ok: 3 };
  return out.sort((a, b) => rank[a.st] - rank[b.st] || (a.c.days ?? 99) - (b.c.days ?? 99));
}

// ── page ──
const CSS = `
.w{position:fixed;inset:0;overflow:hidden;background:var(--bg);color:var(--ink)}
.w[data-awake="false"]{cursor:none}
.w-slide{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity ${FADE}ms cubic-bezier(.4,0,.2,1),visibility 0s linear ${FADE}ms}
.w-slide.on{opacity:1;visibility:visible;transition:opacity ${FADE}ms cubic-bezier(.4,0,.2,1),visibility 0s}
[data-motion="off"] .w-slide{transition:none}
.w-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;justify-content:space-between;gap:3rem;padding:2.25rem 2.75rem 4rem;pointer-events:none;background:linear-gradient(180deg,rgba(var(--scrim),.94) 0,rgba(var(--scrim),.66) 50%,rgba(var(--scrim),0) 100%)}
.w-bot{position:absolute;left:0;right:0;bottom:0;height:13rem;pointer-events:none;background:linear-gradient(0deg,rgba(var(--scrim),.94) 0,rgba(var(--scrim),.6) 55%,rgba(var(--scrim),0) 100%)}
.w:not([data-slide="map"]) .w-bot{display:none}
.w-brand{display:flex;align-items:center;gap:1.25rem;min-width:0}
.w-brand img{width:2.125rem;height:auto;flex:none;display:block}
.w-ttl{min-width:0}
.w-ttl h1{margin:0;font-size:1.875rem;font-weight:500;letter-spacing:-.02em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-ttl p{margin:.35rem 0 0;font-size:1.125rem;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-clock{flex:none;text-align:right}
.w-clock b{display:block;font-size:3rem;font-weight:300;letter-spacing:-.035em;line-height:1}
.w-clock b small{font-size:1.125rem;font-weight:500;color:var(--ink3);letter-spacing:0;margin-left:.5rem}
.w-clock span{display:block;margin-top:.45rem;font-size:1.125rem;color:var(--ink3)}
.w-clock em{font-style:normal;color:var(--ink2)}
.w-prog{position:absolute;left:2.75rem;right:2.75rem;bottom:2.125rem;display:flex;align-items:flex-end;gap:2.5rem}
.w-prog ol{flex:1;display:flex;gap:.875rem;margin:0;padding:0;list-style:none;min-width:0}
.w-prog li{flex:1;min-width:0;display:flex;flex-direction:column;gap:.7rem;font-size:1.0625rem;color:var(--ink4);transition:color .3s}
.w-prog li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-prog li[aria-current="step"]{color:var(--ink)}
.w-prog li.done{color:var(--ink3)}
.w-prog i{display:block;height:3px;border-radius:3px;background:var(--line);overflow:hidden}
.w-prog i b{display:block;height:100%;background:var(--ink);transform-origin:0 50%;transform:scaleX(0)}
.w-prog li.done i b{transform:scaleX(1);background:var(--ink3)}
.w-state{flex:none;font-size:1.0625rem;color:var(--ink3);white-space:nowrap}
.w-state[data-paused="true"]{color:var(--ink)}
.w-state[data-paused="true"]::before{content:'';display:inline-block;width:.55rem;height:.55rem;margin-right:.6rem;border-radius:50%;background:var(--warn);vertical-align:.08em}
.w-ctl{position:absolute;left:50%;bottom:6.25rem;transform:translate(-50%,.75rem);display:flex;align-items:center;gap:.375rem;padding:.5rem;border-radius:99px;background:var(--panel);box-shadow:0 0 0 1px var(--line),0 1.25rem 3rem rgba(0,0,0,.35);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);opacity:0;pointer-events:none;transition:opacity .25s cubic-bezier(.2,.7,.2,1),transform .25s cubic-bezier(.2,.7,.2,1)}
.w[data-awake="true"] .w-ctl{opacity:1;transform:translate(-50%,0);pointer-events:auto}
[data-motion="off"] .w-ctl{transition:none}
.w-ctl button{width:max(44px,3.5rem);height:max(44px,3.5rem);border:0;border-radius:50%;background:transparent;color:var(--ink);display:grid;place-items:center;cursor:pointer;transition:background-color .2s}
.w-ctl button:hover{background:var(--surf2)}
.w-ctl button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.w-ctl svg{width:max(20px,1.5rem);height:max(20px,1.5rem)}
.w-ctl hr{width:1px;height:1.75rem;margin:0 .375rem;border:0;background:var(--line)}
.w-msg{position:absolute;inset:0;display:grid;place-items:center;color:var(--ink3);font-size:1.25rem;text-align:center;padding:0 20%}
/* map */
.w-map{position:absolute;inset:0;pointer-events:none}
.w-map .nm3d-big .nm3d-lab{font-size:max(13px,1.0625rem);padding:.3rem .75rem .3rem .65rem;border-radius:.6rem}
.w-map .nm3d-big .nm3d-lab.nm3d-s{font-size:max(12px,.95rem);padding:.25rem .6rem}
.w-mapfigs{position:absolute;right:2.75rem;bottom:8.75rem;display:flex;gap:3.5rem;text-align:right}
/* big numerals */
.w-n > span{display:block;font-size:1.1875rem;color:var(--ink3)}
.w-n b{display:block;margin-top:.45rem;font-size:3.5rem;font-weight:300;letter-spacing:-.04em;line-height:1;white-space:nowrap}
.w-n b small{font-size:1.375rem;font-weight:400;color:var(--ink3);letter-spacing:0;margin-left:.5rem}
.w-n p{margin:.7rem 0 0;font-size:1.1875rem;color:var(--ink2)}
/* key figures */
.w-figs{position:absolute;inset:10rem 2.75rem 9rem;display:grid;grid-template-columns:1.5fr 1fr 1fr;grid-template-rows:auto auto minmax(0,1fr);gap:3.25rem 4.5rem}
.w-figs .w-n{border-top:1px solid var(--line);padding-top:1.25rem;min-width:0}
.w-figs .w-n b{font-size:5.25rem}
.w-figs .w-hero b{font-size:8rem;letter-spacing:-.05em}
.w-fill{position:relative;height:.375rem;margin-top:1.25rem;border-radius:.375rem;background:var(--line);overflow:hidden}
.w-fill i{position:absolute;left:0;top:0;bottom:0;background:var(--ink);border-radius:.375rem}
.w-risks{grid-column:1/-1;border-top:1px solid var(--line);padding-top:1.25rem;min-height:0;display:flex;flex-direction:column;gap:1rem}
.w-risks > span{font-size:1.1875rem;color:var(--ink3)}
.w-risks ul{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem 4.5rem}
.w-risks li{display:flex;align-items:baseline;gap:.9rem;padding:.55rem 0;border-bottom:1px solid var(--line2);font-size:1.25rem;min-width:0}
.w-risks li > span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-risks li em{font-style:normal;color:var(--ink3)}
.w-risks li b{font-size:2rem;font-weight:300;letter-spacing:-.03em}
.w-risks li b small{font-size:1rem;color:var(--ink3);letter-spacing:0;margin-left:.35rem;font-weight:400}
.w-dot{width:.7rem;height:.7rem;border-radius:50%;flex:none;align-self:center;background:var(--ink4)}
.w-dot[data-st="crit"]{background:var(--crit)}.w-dot[data-st="warn"]{background:var(--warn)}.w-dot[data-st="mid"]{background:var(--ink3)}.w-dot[data-st="ok"]{background:var(--ok)}
/* ships */
.w-ships{position:absolute;inset:9.75rem 2.75rem 8.75rem;display:flex;flex-direction:column;min-height:0}
.w-shsum{display:flex;gap:4rem;margin-bottom:1.5rem}
.w-shsum .w-n b{font-size:3rem}
.w-tl{flex:1;position:relative;display:flex;flex-direction:column;min-height:0}
.w-axis{position:relative;height:2.25rem;margin-left:16rem;font-size:1.0625rem;color:var(--ink3)}
.w-axis span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}
.w-axis span.w-day{color:var(--ink2)}
.w-rows{flex:1;display:flex;flex-direction:column;min-height:0;position:relative}
.w-row{flex:1;display:flex;min-height:0;border-top:1px solid var(--line2)}
.w-row.w-g{border-top-color:var(--line)}
.w-rl{width:16rem;flex:none;display:flex;align-items:center;gap:.7rem;font-size:1.125rem;min-width:0;padding-right:1rem}
.w-rl b{font-weight:500;white-space:nowrap}
.w-rl span{color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.w-trk{flex:1;position:relative;min-width:0}
.w-over{position:absolute;left:16rem;right:0;top:2.25rem;bottom:0;pointer-events:none}
.w-over i{position:absolute;top:0;bottom:0;width:1px;background:var(--line2)}
.w-over i.w-day{background:var(--line)}
.w-now{position:absolute;top:-2.25rem;bottom:0;width:2px;margin-left:-1px;background:var(--acc)}
.w-now span{position:absolute;top:0;left:.6rem;font-size:1.0625rem;color:var(--acc);white-space:nowrap;font-weight:500}
.w-bar{position:absolute;top:16%;bottom:16%;border-radius:.4rem;overflow:hidden;display:flex;align-items:center;gap:.6rem;padding:0 .8rem;font-size:1rem;white-space:nowrap;box-sizing:border-box;min-width:3px}
.w-bar > *{position:relative}
.w-bar b{font-weight:500}
.w-bar em{font-style:normal;color:var(--ink2);overflow:hidden;text-overflow:ellipsis}
.w-bar u{position:absolute;left:0;top:0;bottom:0;text-decoration:none}
.w-wait{position:absolute;bottom:5%;height:2px;background:repeating-linear-gradient(90deg,var(--ink3) 0 .3rem,transparent .3rem .6rem)}
.w-bar[data-st="done"]{opacity:.42}
/* terminal */
.w-sch{position:absolute;top:8.75rem;left:2.75rem;right:2.75rem;bottom:15.75rem}
.w-sch svg{border-radius:.75rem}
.w-tfigs{position:absolute;left:2.75rem;right:2.75rem;bottom:7.75rem;display:flex;gap:4.5rem}
.w-tfigs .w-n b{font-size:3.25rem}
`;

const ICON = {
  prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>', play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke-linejoin="round"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', unfull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  exit: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;

let el, S = null, MAP = null, BUSY = [], cur = -1, elapsed = 0, paused = false, last = performance.now(), awakeT = 0;
const SLIDES = [];

function build() {
  const st = document.createElement('style'); st.textContent = CSS + G.GFX_CSS; document.head.appendChild(st);
  el = document.getElementById('wall'); el.className = 'w'; el.dataset.awake = 'false';
  el.innerHTML = `<div class="w-slides"></div><div class="w-bot" aria-hidden="true"></div>
    <header class="w-top"><div class="w-brand"><img src="assets/logo.png" alt=""><div class="w-ttl"><h1 aria-live="polite"></h1><p></p></div></div><div class="w-clock" role="timer" aria-label="Time"></div></header>
    <footer class="w-prog"><ol aria-label="Views"></ol><span class="w-state" aria-live="polite"></span></footer>
    <div class="w-ctl" role="toolbar" aria-label="Wall mode controls">
      <button data-a="prev" aria-label="Previous view" title="Previous view (←)">${svg('prev')}</button>
      <button data-a="pause" aria-label="Pause" title="Pause (Space)">${svg('pause')}</button>
      <button data-a="next" aria-label="Next view" title="Next view (→)">${svg('next')}</button><hr>
      <button data-a="full" aria-label="Full screen" title="Full screen (F)">${svg('full')}</button>
      <button data-a="exit" aria-label="Exit wall mode" title="Back to the console (Esc)">${svg('exit')}</button>
    </div>`;
  const host = el.querySelector('.w-slides');
  const add = (k, label, html, o) => { const s = document.createElement('section'); s.className = 'w-slide'; s.dataset.k = k; s.setAttribute('aria-label', label); s.innerHTML = html; host.appendChild(s); SLIDES.push({ k, el: s, ...o }); };
  add('map', 'Network map', '<div class="w-map"></div><div class="w-mapfigs"></div>', { dwell: 20, label: () => 'Network', enter: enterMap, leave: () => MAP && MAP.stop(), render: renderMap, cues: [[0.36, () => tour(0)], [0.72, () => tour(null)]] });
  add('figures', 'Key figures', '<div class="w-figs"></div>', { dwell: 15, label: () => 'Key figures', render: renderFigures });
  add('ships', 'Ships', '<div class="w-ships"></div>', { dwell: 16, label: () => 'Ships', render: renderShips });
  [0, 1, 2].forEach(i => add('term', 'Terminal schematic', '<div class="w-sch"></div><div class="w-tfigs"></div>', { i, dwell: 15, label: () => BUSY[i] ? shortName(BUSY[i].t) : 'Terminal', render: function () { renderTerm(this); } }));
  el.querySelector('.w-ctl').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b) return; ({ prev: () => go(cur - 1), next: () => go(cur + 1), pause: () => setPaused(!paused), full: toggleFull, exit })[b.dataset.a](); wake(); });
  window.addEventListener('keydown', onKey);
  ['mousemove', 'pointerdown', 'touchstart'].forEach(t => window.addEventListener(t, wake, { passive: true }));
  el.addEventListener('focusin', wake);
  document.addEventListener('fullscreenchange', syncFull);
}

// ── controls ──
function onKey(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const onBtn = e.target && e.target.closest && e.target.closest('button');
  if (e.key === ' ' || e.key === 'Spacebar') { if (onBtn) return; e.preventDefault(); setPaused(!paused); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
  else if (e.key === 'Escape') { e.preventDefault(); exit(); }
  else if (e.key === 'f' || e.key === 'F') toggleFull();
}
function wake() { el.dataset.awake = 'true'; clearTimeout(awakeT); awakeT = setTimeout(sleep, 2600); renderState(); }
function sleep() { // the controls stay while the pointer rests on them or a key has moved focus into them
  const c = el.querySelector('.w-ctl'); if (c.matches(':hover') || c.querySelector(':focus-visible')) { awakeT = setTimeout(sleep, 2600); return; }
  if (c.contains(document.activeElement)) document.activeElement.blur(); el.dataset.awake = 'false'; renderState();
}
function exit() { try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} location.href = CONSOLE; }
function toggleFull() { try { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen && root.requestFullscreen().catch(() => {}); } catch (e) {} }
function syncFull() { const b = el.querySelector('[data-a="full"]'), on = !!document.fullscreenElement; b.innerHTML = svg(on ? 'unfull' : 'full'); b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); b.title = on ? 'Leave full screen (F)' : 'Full screen (F)'; }
function setPaused(p) {
  paused = p; const b = el.querySelector('[data-a="pause"]'); b.innerHTML = svg(p ? 'play' : 'pause'); b.setAttribute('aria-label', p ? 'Resume' : 'Pause'); b.title = p ? 'Resume (Space)' : 'Pause (Space)';
  el.dataset.paused = String(p); renderState();
}
function renderState() { const s = el.querySelector('.w-state'); s.dataset.paused = String(paused); s.textContent = paused ? 'Paused · Space resumes' : el.dataset.awake === 'true' ? 'Space pauses · arrows change view · Esc exits' : ''; }

// ── cycle ──
function go(i) {
  const n = SLIDES.length; i = ((i % n) + n) % n;
  const prev = SLIDES[cur];
  if (i === 0 || !BUSY.length) BUSY = busiest(3); // re-rank once a cycle
  cur = i; elapsed = 0; last = performance.now();
  const s = SLIDES[i]; s.fired = new Set();
  try { s.enter && s.enter(); s.render(); } catch (e) { console.error(e); }
  if (prev && prev !== s) { prev.el.classList.remove('on'); if (prev.leave) setTimeout(() => { if (SLIDES[cur] !== prev) prev.leave(); }, reduced() ? 0 : FADE + 50); }
  s.el.classList.add('on'); el.dataset.slide = s.k;
  renderTitle(); renderProgress();
}
function step() {
  const now = performance.now(), s = SLIDES[cur]; if (!s) return;
  if (!paused) elapsed += (now - last) / 1000; last = now;
  const dwell = PACE || s.dwell, f = Math.min(1, elapsed / dwell);
  (s.cues || []).forEach(([at, fn], j) => { if (f >= at && !s.fired.has(j)) { s.fired.add(j); try { fn(); } catch (e) { console.error(e); } } });
  const bar = el.querySelector('.w-prog li[aria-current="step"] i b'); if (bar) bar.style.transform = `scaleX(${f.toFixed(4)})`;
  if (elapsed >= dwell) go(cur + 1);
}
function live() { // every few seconds: the simulation moves on, the visible view and the clock follow
  if (!A.session()) { location.replace(A.loginUrl()); return; }
  if (D.runChanged()) { location.reload(); return; }
  D.tick(); renderClock();
  const s = SLIDES[cur]; try { s && s.render(); } catch (e) { console.error(e); }
  if (s && s.k === 'term') renderTitle();
}

// ── chrome ──
function renderTitle() {
  const s = SLIDES[cur], h1 = el.querySelector('.w-ttl h1'), p = el.querySelector('.w-ttl p');
  const T = { map: ['Network', `${D.TERMINALS.filter(t => !t.superhub).length} terminals and the lubricant superhub · live`], figures: ['Key figures', 'Across the network, now'], ships: ['Ships', 'Every berth, from 6 hours ago to 30 hours ahead'] }[s.k];
  if (T) { h1.textContent = T[0]; p.textContent = T[1]; return; }
  const b = BUSY[s.i]; if (!b) return;
  h1.textContent = b.t.name; p.textContent = `${s.i === 0 ? 'Busiest terminal now' : `Busiest terminal ${s.i + 1} of 3`} · ${nf(b.rate)} kL/h moving · ${D.tm(D.NOW, b.t.tz)}`;
}
function renderProgress() {
  const ol = el.querySelector('.w-prog ol');
  ol.innerHTML = SLIDES.map((s, j) => `<li${j === cur ? ' aria-current="step"' : ''}${j < cur ? ' class="done"' : ''}><span>${esc(s.label())}</span><i><b></b></i></li>`).join('');
}
function renderClock() {
  const N = D.NOW, d = (D.tm(N, 'WIB', { date: true, tz: false }) || '').split(' ').slice(0, -1).join(' ');
  el.querySelector('.w-clock').innerHTML = `<b>${hhmm(N, 'WIB')}<small>WIB</small></b><span><em>${hhmm(N, 'WITA')}</em> WITA · <em>${hhmm(N, 'WIT')}</em> WIT${d ? ' · ' + esc(d) : ''}</span>`;
}
const big = (label, v, u, sub, cls = '') => `<div class="w-n ${cls}"><span>${label}</span><b>${v}${u ? `<small>${u}</small>` : ''}</b>${sub ? `<p>${sub}</p>` : ''}</div>`;

// ── 1 · network map ──
async function enterMap() {
  if (MAP) { MAP.start(); MAP.update({ theme: THEME, present: true, selected: null, prods: [] }); MAP.flyTo(null, reduced() ? 0 : 1400); return; }
  const host = SLIDES[0].el.querySelector('.w-map');
  try {
    const m = await import('./netmap3d.js?v=2');
    MAP = m.createNetMap(host, { D, theme: THEME, gfx: GFX, selected: null, onSelect: () => {} });
    await MAP.ready; MAP.update({ theme: THEME, present: true, selected: null, prods: [] }); MAP.flyTo(null, 0);
    if (SLIDES[cur] !== SLIDES[0]) MAP.stop();
  } catch (e) { console.warn('wall: map unavailable', e); host.innerHTML = '<div class="w-msg">The 3D map needs WebGL, which this screen has turned off.</div>'; }
}
function tour(i) { // the map visits the busiest terminal, then pulls back (not with reduced motion)
  if (!MAP || reduced()) return;
  const id = i == null ? null : BUSY[i] && BUSY[i].t.id; MAP.update({ selected: id }); MAP.flyTo(id, 2200);
}
function renderMap() {
  if (MAP) MAP.update({ theme: THEME, present: true, prods: [] });
  const f = D.networkFlow();
  SLIDES[0].el.querySelector('.w-mapfigs').innerHTML = big('Stock', nf(f.inv), 'kL', `${nf(f.cap ? f.inv / f.cap * 100 : 0, 1)}% full`) + big('Coming in', nf(f.inRate), 'kL/h') + big('Going out', nf(f.outRate), 'kL/h');
}

// ── 2 · key figures ──
function renderFigures() {
  const f = D.networkFlow(), ss = D.shipSchedule(), pct = f.cap ? f.inv / f.cap : 0;
  const bars = ss.groups.flatMap(g => g.berths.flatMap(b => b.bars)), soon = bars.filter(b => b.state === 'Scheduled' && b.arrive > D.NOW && b.arrive <= D.NOW + 1440).length;
  const loading = D.TERMINALS.reduce((a, t) => { const g = D.gantryBoard(t); return a + (g ? g.loading : 0); }, 0);
  const risks = coverRisks(), crit = risks.filter(r => r.st === 'crit').length, warn = risks.filter(r => r.st === 'warn').length;
  const inn = f.inn.filter(x => x.rate > 0).map(x => `${x.label.toLowerCase()} ${nf(x.rate)}`).join(' · '), out = f.out.filter(x => x.rate > 0).map(x => `${x.label.toLowerCase()} ${nf(x.rate)}`).join(' · ');
  const list = risks.slice(0, 6).map(r => `<li><i class="w-dot" data-st="${r.st}"></i><span>${esc(shortName(r.t))} <em>· ${esc(r.c.prod.label)}</em></span><b>${r.c.heldNow ? 'on hold' : nf(r.c.days, 1)}<small>${r.c.heldNow ? '' : 'days'}</small></b></li>`).join('');
  SLIDES[1].el.querySelector('.w-figs').innerHTML =
    big('Stock in the network', nf(f.inv), 'kL', `${nf(pct * 100, 1)}% of ${nf(f.cap)} kL tank capacity<div class="w-fill" role="img" aria-label="${nf(pct * 100, 1)}% full"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>`, 'w-hero') +
    big('Coming in', nf(f.inRate), 'kL/h', inn ? `By ${inn}` : 'Nothing receiving') +
    big('Going out', nf(f.outRate), 'kL/h', out ? `By ${out}` : 'Nothing dispatching') +
    big('Ships at berth', nf(ss.totals.alongside), ss.totals.alongside === 1 ? 'ship' : 'ships', `${nf(ss.totals.anchor)} at anchor · ${soon} arriving in 24 h`) +
    big('Trucks loaded today', nf(trucksToday()), '', `${nf(loading)} loading now`) +
    big('Stock cover risks', nf(crit + warn), '', crit + warn ? `${crit} critical · ${warn} under 3 days` : 'Every product has 3 days or more') +
    `<div class="w-risks"><span>Lowest stock cover</span><ul>${list || '<li><span>No cover figures yet.</span></li>'}</ul></div>`;
}

// ── 3 · ships ──
function renderShips() {
  const ss = D.shipSchedule(), N = D.NOW, from = N - 360, to = N + 1800, span = to - from, x = m => ((Math.max(from, Math.min(to, m)) - from) / span * 100).toFixed(3) + '%';
  const bars = ss.groups.flatMap(g => g.berths.flatMap(b => b.bars)), soon = bars.filter(b => b.state === 'Scheduled' && b.arrive > N && b.arrive <= N + 1800).length;
  const pumped = bars.filter(b => b.state === 'In progress').reduce((a, b) => a + (b.qty - (b.done || 0)), 0);
  const d0 = D.dayStart(0, 'WIB'), ticks = []; for (let m = d0 - 1440; m <= to; m += 180) if (m > from + 30 && m < to - 30) ticks.push(m);
  const tlab = m => { const day = ((m - d0) % 1440 + 1440) % 1440 === 0; const s = D.tm(m, 'WIB', { date: true, tz: false }) || ''; return { day, l: day ? s.split(' ').slice(0, -1).join(' ') : s.split(' ').pop() }; };
  let rows = '';
  ss.groups.forEach(g => g.berths.forEach((b, j) => {
    const items = b.bars.filter(r => (r.end || r.start + 600) > from && r.arrive < to).map(r => {
      const P = D.prod(r.code), col = P.color, st = r.state === 'Completed' ? 'done' : r.state === 'In progress' ? 'live' : 'sched';
      const s0 = Math.max(from, r.start), e0 = Math.min(to, r.end || r.start + 600), wait = r.arrive < r.start && r.start > from ? `<i class="w-wait" style="left:${x(r.arrive)};width:calc(${x(r.start)} - ${x(r.arrive)})"></i>` : '';
      const bg = st === 'sched' ? 'transparent' : `color-mix(in oklab, ${col} ${st === 'live' ? 26 : 22}%, var(--surf))`, bd = st === 'sched' ? `inset 0 0 0 1px color-mix(in oklab, ${col} 75%, transparent)` : `inset 3px 0 0 ${col}`;
      const room = (e0 - s0) / span > 0.04; // too short to carry a name: the tooltip has it
      const prog = st === 'live' ? `<u style="width:${((r.pct || 0) * 100).toFixed(1)}%;background:color-mix(in oklab, ${col} 48%, var(--surf))"></u>` : '';
      const what = st === 'live' ? `${esc(P.short || r.code)} · ${nf((r.pct || 0) * 100)}% of ${nf(r.qty)} kL` : st === 'sched' ? `${esc(P.short || r.code)} · ${nf(r.qty)} kL · arrives ${hhmm(r.arrive, 'WIB')}` : `${esc(P.short || r.code)} · ${nf(r.qty)} kL`;
      return `${wait}<div class="w-bar" data-st="${st}" style="left:${x(s0)};width:calc(${x(e0)} - ${x(s0)});background:${bg};box-shadow:${bd}" title="${esc(r.vessel)} · ${what}">${prog}${room ? `<b>${esc(r.vessel)}</b><em>${what}</em>` : ''}</div>`;
    }).join('');
    rows += `<div class="w-row${j === 0 ? ' w-g' : ''}"><div class="w-rl">${j === 0 ? `<b>${esc(g.short)}</b>` : ''}<span>${esc(b.name)}</span></div><div class="w-trk">${items}</div></div>`;
  }));
  SLIDES[2].el.querySelector('.w-ships').innerHTML =
    `<div class="w-shsum">${big('Alongside', nf(ss.totals.alongside), ss.totals.alongside === 1 ? 'ship' : 'ships')}${big('At anchor', nf(ss.totals.anchor), '')}${big('Arriving in 30 h', nf(soon), soon === 1 ? 'ship' : 'ships')}${big('Still to pump', nf(pumped), 'kL')}</div>
    <div class="w-tl"><div class="w-axis" aria-hidden="true">${ticks.filter(m => m < N - 40 || m > N + 170).map(m => { const t = tlab(m); return `<span class="${t.day ? 'w-day' : ''}" style="left:${x(m)}">${esc(t.l)}</span>`; }).join('')}</div>
      <div class="w-over" aria-hidden="true">${ticks.map(m => `<i class="${tlab(m).day ? 'w-day' : ''}" style="left:${x(m)}"></i>`).join('')}</div>
      <div class="w-rows">${rows}</div>
      <div class="w-over" aria-hidden="true"><div class="w-now" style="left:${x(N)}"><span>Now ${hhmm(N, 'WIB')}</span></div></div></div>`;
}

// ── 4–6 · busiest terminals ──
async function loadSchematic() { if (!S) S = await import('./schematic.js?v=27'); return S; }
function renderTerm(s) {
  const b = BUSY[s.i], host = s.el.querySelector('.w-sch'); if (!b) { host.innerHTML = '<div class="w-msg">No terminal is moving product right now.</div>'; return; }
  const t = D.term(b.t.id), f = D.networkFlow({ terms: [t.id] }), sm = D.tsum(t, []), active = D.TRANSFERS.filter(tr => tr.term === t.id && tr.active), g = D.gantryBoard(t), run = active.filter(x => x.state === 'In progress').length;
  s.el.querySelector('.w-tfigs').innerHTML = big('Tank farm', nf(sm.cap ? sm.inv / sm.cap * 100 : 0, 1), '% full', `${nf(sm.inv)} of ${nf(sm.cap)} kL`) + big('Coming in', nf(f.inRate), 'kL/h') + big('Going out', nf(f.outRate), 'kL/h') +
    big('Moving now', nf(run), run === 1 ? 'transfer' : 'transfers', active.length > run ? `${active.length - run} paused` : '') + (g ? big('Trucks today', nf(g.today), '', `${nf(g.loading)} loading now`) : '');
  if (!React || !ReactDOM) { host.innerHTML = '<div class="w-msg">The schematic could not load.</div>'; return; }
  loadSchematic().then(S => {
    if (!s.root || s.rootEl !== host) { host.innerHTML = ''; s.root = ReactDOM.createRoot(host); s.rootEl = host; s.ref = React.createRef(); }
    if (s.tid !== t.id || !s.L || Date.now() - s.Lat > 60000) { s.L = S.layout(D, t, { plan: true }); s.tid = t.id; s.Lat = Date.now(); }
    const none = () => {}, focus = new Set();
    s.root.render(S.render(React.createElement, D, t, s.L, { svgRef: s.ref, theme: THEME, active, selIds: [], selTank: null, selEq: null, related: focus, focus, has: () => true, mode: 'level', plan: true, contrast: CONTRAST, gfx: GFX, present: true, hover: null, view: { x: 0, y: 0, w: S.W }, onTank: none, onEq: none, onHover: none, onBg: none }));
  }).catch(e => { console.error(e); host.innerHTML = '<div class="w-msg">The schematic could not load.</div>'; });
}

// ── start ──
A.ready.then(() => {
  if (!A.session()) { location.replace(A.loginUrl()); return; }
  D.tick(); build(); renderClock(); setPaused(false);
  const boot = document.getElementById('wall-boot'); if (boot) boot.remove();
  go(0);
  setInterval(step, 200); setInterval(live, 3000);
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
});
