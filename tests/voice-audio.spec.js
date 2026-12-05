// The microphone side of the voice assistant, with Chromium's fake microphone (playing a voice-like sound) and the permission
// prompt answered: the live level meter, and the accurate engine (Whisper in a worker). The worker is replaced by a
// stand-in that reports download progress and returns a fixed transcript, so no model is downloaded in tests.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const fs = require('fs'), os = require('os'), path = require('path');
const local = process.env.PW_CHROMIUM || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
// the microphone hears a voice-like sound: a 140 Hz buzz with its harmonics, in syllables of 150 ms, two seconds of it then
// one of quiet, over and over (Chromium's own fake tone is so steady that noise suppression soon removes it)
function voiceWav() {
  const rate = 48000, n = rate * 3, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate, f0 = 140 + 20 * Math.sin(2 * Math.PI * 0.7 * t), env = t < 2 ? Math.pow(Math.sin(Math.PI * ((t / 0.15) % 1)), 2) : 0;
    let s = 0; for (let h = 1; h <= 12; h++) s += Math.sin(2 * Math.PI * f0 * h * t) * (h < 4 ? 1 : 3 / h) * (h === 5 || h === 6 ? 1.6 : 1);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * env * 0.09)) * 32767), 44 + i * 2);
  }
  const f = path.join(os.tmpdir(), 'tn-voice-test.wav'); fs.writeFileSync(f, buf); return f;
}
test.use({ launchOptions: { ...(local ? { executablePath: local } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${voiceWav()}`, '--autoplay-policy=no-user-gesture-required'] } });

// a recogniser that hears whatever the test says (Chrome-like), and speech synthesis that records
const STUBS = (o = {}) => {
  window.__recs = []; window.__spoken = [];
  Object.defineProperty(navigator, 'connection', { value: { type: 'wifi', saveData: false }, configurable: true });
  if (o.noRec) { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true }); }
  else {
    class Rec { constructor() { window.__recs.push(this); } start() { this.on = true; setTimeout(() => this.onstart && this.onstart(), 0); } stop() { if (!this.on) return; this.on = false; setTimeout(() => this.onend && this.onend(), 0); } abort() { this.stop(); } }
    window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec;
    window.__say = t => { const r = window.__recs.filter(x => x.on).pop(), res = [{ transcript: t, confidence: 0.9 }]; res.isFinal = true; r.onresult({ resultIndex: 0, results: [res] }); };
  }
  const synth = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() {}, getVoices: () => [], addEventListener() {}, onvoiceschanged: null };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};
// the stand-in worker: progress in steps of 21 %, then ready (or a failed download); each run returns `text`
const fakeWorker = (context, c) => context.route(/voice-whisper-worker\.js/, r => r.fulfill({ contentType: 'text/javascript', body: `
  const C = ${JSON.stringify(c)};
  self.onmessage = e => { const m = e.data;
    if (m.type === 'load') { if (C.fail) { setTimeout(() => self.postMessage({ type: 'error', id: m.id, error: 'Failed to fetch' }), 400); return; }
      let p = 0; const step = () => { p += 0.21; if (p < 1) { self.postMessage({ type: 'progress', progress: p }); setTimeout(step, C.step || 150); } else self.postMessage({ type: 'ready', id: m.id, device: 'wasm' }); }; step(); }
    if (m.type === 'run') setTimeout(() => self.postMessage({ type: 'result', id: m.id, text: /Plumpang/.test(m.prompt) && m.audio.length > 4000 ? C.text : '', ms: 9 }), C.delay || 700);
  };` }));

async function open(page, context, o = {}) {
  await H.vendorReact(context); await H.shell(context, { theme: o.theme || 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' });
  if (o.prefs) await context.addInitScript(p => { if (!localStorage.getItem('tnops:voice')) localStorage.setItem('tnops:voice', JSON.stringify(p)); }, o.prefs);
  await context.addInitScript(STUBS, o);
  await H.signIn(page); await H.openConsole(page);
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await page.locator('[data-voice-btn]').click();
  const panel = page.locator('.tv-panel[data-surface="console"]'); await expect(panel).toBeVisible();
  return panel;
}

test('the level meter follows the microphone while listening', async ({ page, context }) => {
  await fakeWorker(context, { text: '' });
  const errs = H.errors(page), panel = await open(page, context, { prefs: { engine: 'fast' } });
  await panel.locator('.tv-mic').click();
  await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await expect.poll(() => panel.evaluate(p => +p.dataset.level), { timeout: 8000 }).toBeGreaterThan(0.2);
  await expect.poll(() => panel.locator('.tv-lvl i.on').count(), { timeout: 8000 }).toBeGreaterThan(0);
  await panel.locator('.tv-mic').click();
  await expect(panel.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false');
  await expect(panel).toHaveAttribute('data-level', '0.00');
  expect(errs).toEqual([]);
});

test('reduced motion: the meter still shows the level, the ring around the mic stays still', async ({ page, context }) => {
  await fakeWorker(context, { text: '' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errs = H.errors(page), panel = await open(page, context, { prefs: { engine: 'fast' } });
  await panel.locator('.tv-mic').click();
  await expect.poll(() => panel.locator('.tv-lvl i.on').count(), { timeout: 8000 }).toBeGreaterThan(0);
  expect(await panel.locator('.tv-ring').evaluate(e => getComputedStyle(e).transform)).toBe('none');
  expect(errs).toEqual([]);
});

test('wall: the mic indicator carries the level meter', async ({ page, context }) => {
  await fakeWorker(context, { text: '' });
  await H.vendorReact(context); await H.shell(context, { theme: 'dark' }); const errs = H.errors(page);
  await context.addInitScript(() => localStorage.setItem('tnops:voice', JSON.stringify({ engine: 'fast' })));
  await context.addInitScript(STUBS, {});
  await H.signIn(page); await page.goto('/wall.html');
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 20000 });
  await page.keyboard.press('m');
  const ind = page.locator('.tv-ind'); await expect(ind).toHaveAttribute('data-live', 'true');
  await expect.poll(() => ind.locator('.tv-lvl i.on').count(), { timeout: 8000 }).toBeGreaterThan(0);
  await page.keyboard.press('m'); await expect(ind).toHaveAttribute('data-on', 'false');
  expect(errs).toEqual([]);
});

test('Automatic: the first mic use downloads the model in the background; then Whisper reads the question', async ({ page, context }) => {
  test.setTimeout(60000);
  await fakeWorker(context, { text: 'How full is Makassar?', step: 400 });
  const errs = H.errors(page), panel = await open(page, context), mic = panel.locator('.tv-mic');
  // first question: the browser's recogniser answers while the model downloads
  await mic.click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await expect(panel.locator('.tv-dl')).toBeVisible();
  await expect(panel.locator('.tv-dl span')).toHaveText(/^Downloading the speech model, (21|42|63|84)%$/);
  await page.evaluate(() => window.__say('how full is surabaya'));
  await expect(panel.locator('.tv-answer')).toContainText(/Surabaya/, { timeout: 5000 });
  await expect(panel.locator('.tv-note')).toHaveText(/accurate speech model is ready/, { timeout: 8000 });
  await expect(panel.locator('.tv-dl')).toBeHidden();
  // second question: the browser hears it wrong; Whisper's reading wins
  await mic.click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await page.waitForTimeout(1200); // the fake microphone is "speaking": Whisper gets audio
  await page.evaluate(() => window.__say('how full is my car'));
  await expect(panel.locator('.tv-status b')).toHaveText('Transcribing…', { timeout: 5000 });
  await expect(panel).toHaveAttribute('data-phase', 'transcribing');
  await expect(panel.locator('.tv-answer')).toContainText(/Makassar/, { timeout: 5000 });
  await expect(panel.locator('.tv-heard')).toContainText('Makassar');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tnops:whisper')).model)).toBe('onnx-community/whisper-base');
  // third question: the browser hears it clearly (sure, every word known, the name exact): answered at once, no Whisper wait
  await mic.click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__phases = []; new MutationObserver(() => window.__phases.push(document.querySelector('.tv-panel').getAttribute('data-phase'))).observe(document.querySelector('.tv-panel'), { attributes: true, attributeFilter: ['data-phase'] }); window.__say('how full is surabaya'); });
  await expect(panel.locator('.tv-heard')).toContainText('surabaya', { timeout: 4000 });
  await expect(panel.locator('.tv-answer')).toContainText(/Surabaya/);
  expect(await page.evaluate(() => window.__phases)).not.toContain('transcribing');
  expect(errs).toEqual([]);
});

test('Accurate: a failed download falls back to the browser with a one-line note', async ({ page, context }) => {
  await fakeWorker(context, { fail: true });
  const errs = H.errors(page), panel = await open(page, context, { prefs: { engine: 'accurate' } }), mic = panel.locator('.tv-mic');
  await mic.click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await expect(panel.locator('.tv-note')).toHaveText('The accurate speech model couldn’t download, so the browser’s recogniser is used.', { timeout: 5000 });
  await page.evaluate(() => window.__say('how full is surabaya'));
  await expect(panel.locator('.tv-answer')).toContainText(/Surabaya/, { timeout: 5000 });
  await panel.locator('.tv-gear').click();
  await expect(panel.locator('.tv-get span')).toHaveText('The download didn’t finish');
  await expect(panel.locator('.tv-dlb')).toHaveText('Try again');
  expect(errs).toEqual([]);
});

test('settings: engine and recognition language are remembered and used; Download now shows progress', async ({ page, context }) => {
  await fakeWorker(context, { text: '', step: 250 });
  const errs = H.errors(page); let panel = await open(page, context, { theme: 'light' });
  await panel.locator('.tv-gear').click();
  const auto = panel.locator('.tv-row[data-engine="auto"]'), acc = panel.locator('.tv-row[data-engine="accurate"]');
  await expect(auto).toHaveAttribute('aria-checked', 'true');
  await expect(panel.locator('.tv-get span')).toHaveText(/Not downloaded · about \d+ MB/);
  await expect(panel.locator('.tv-lang')).toHaveValue('en-US');
  await panel.locator('.tv-lang').selectOption('en-SG');
  await panel.locator('.tv-dlb').click();
  await expect(panel.locator('.tv-get span')).toHaveText(/^Downloading, \d+%$/);
  await expect(panel.locator('.tv-get .tv-bar')).toBeVisible();
  await expect(panel.locator('.tv-dlb')).toBeHidden();
  await expect(panel.locator('.tv-get span')).toHaveText('Downloaded · runs on this device', { timeout: 5000 });
  await acc.click(); await expect(acc).toHaveAttribute('aria-checked', 'true'); await expect(auto).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tnops:voice')))).toMatchObject({ engine: 'accurate', lang: 'en-SG' });
  await page.reload(); await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await page.locator('[data-voice-btn]').click(); panel = page.locator('.tv-panel[data-surface="console"]');
  await panel.locator('.tv-gear').click();
  await expect(panel.locator('.tv-row[data-engine="accurate"]')).toHaveAttribute('aria-checked', 'true');
  await expect(panel.locator('.tv-lang')).toHaveValue('en-SG');
  await expect(panel.locator('.tv-get span')).toHaveText('Downloaded · runs on this device');
  await panel.locator('.tv-back').click();
  await panel.locator('.tv-mic').click();
  await expect.poll(() => page.evaluate(() => window.__recs.length ? window.__recs[0].lang : null)).toBe('en-SG');
  expect(errs).toEqual([]);
});

test('no speech recognition in the browser (Firefox): Whisper alone, after its download', async ({ page, context }) => {
  test.setTimeout(60000);
  await fakeWorker(context, { text: 'Weather at Biak.' });
  const errs = H.errors(page), panel = await open(page, context, { noRec: true }), mic = panel.locator('.tv-mic');
  await expect(mic).toBeEnabled();
  await mic.click(); // the model isn't there yet: it downloads, and the progress line says why the mic waits
  await expect(panel.locator('.tv-dl span')).toHaveText(/Downloading the speech model, \d+%/);
  await expect(mic).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.locator('.tv-note')).toHaveText('The speech model is ready. Press the mic and ask.', { timeout: 5000 });
  await mic.click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…', { timeout: 5000 });
  await expect(panel.locator('.tv-status .tv-sub')).toContainText('words appear when you stop');
  await page.waitForTimeout(1500);
  await mic.click(); // stop: what was said is transcribed
  await expect(panel.locator('.tv-answer')).toContainText(/Biak/, { timeout: 6000 });
  expect(errs).toEqual([]);
});
