// The listening session (voice-listen.js) in the console panel, against recogniser stubs that behave like the real ones:
//   chrome: results are added one by one (finals, then the phrase in progress as an interim), the engine may end by itself
//   safari: every final repeats the whole sentence so far, and the engine also ends early
// The session decides itself when the question is over: after 1.5 s of quiet, not at the engine's first pause.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

const REC = kind => {
  window.__recs = []; window.__spoken = [];
  Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); // no model download here
  const res = (t, fin) => { const r = [{ transcript: t, confidence: 0.85 }]; r.isFinal = fin; return r; };
  class Rec {
    constructor() { window.__recs.push(this); this.finals = []; this.said = ''; }
    start() { this.on = true; setTimeout(() => { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); }, 0); }
    stop() { if (!this.on) return; this.on = false; setTimeout(() => this.onend && this.onend(), 0); }
    abort() { this.on = false; setTimeout(() => this.onend && this.onend(), 0); }
    emit(results) { this.onresult && this.onresult({ resultIndex: 0, results }); }
  }
  const live = () => window.__recs.filter(r => r.on).pop();
  // a phrase in progress (interim), then the same phrase final
  window.__interim = t => { const r = live(); r.emit(kind === 'safari' ? [res((r.said + ' ' + t).trim(), false)] : [...r.finals.map(f => res(f, true)), res(t, false)]); };
  window.__final = t => {
    const r = live(); r.said = (r.said + ' ' + t).trim(); r.finals.push(kind === 'safari' ? r.said : t);
    r.emit(r.finals.map(f => res(f, true)));
  };
  // the engine ends by itself, as Chrome does after a pause and Safari does at random
  window.__drop = () => { const r = live(); r.on = false; r.onend && r.onend(); };
  window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec;
  const synth = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() {}, getVoices: () => [], addEventListener() {}, onvoiceschanged: null };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};

async function open(page, context, kind) {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' });
  await context.addInitScript(REC, kind);
  await H.signIn(page); await H.openConsole(page);
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await page.locator('[data-voice-btn]').click();
  const panel = page.locator('.tv-panel[data-surface="console"]'); await expect(panel).toBeVisible();
  return panel;
}
const listen = async (page, panel) => { await panel.locator('.tv-mic').click(); await expect(panel.locator('.tv-status b')).toHaveText('Listening…'); };

for (const kind of ['chrome', 'safari']) {
  test(`${kind}: a one-second pause doesn't end the question; 1.5 s of quiet does`, async ({ page, context }) => {
    const errs = H.errors(page), panel = await open(page, context, kind), mic = panel.locator('.tv-mic');
    await listen(page, panel);
    await page.evaluate(() => { window.__interim('how much ron'); });
    await page.evaluate(() => { window.__final('how much ron 92'); });
    await page.waitForTimeout(1000);
    await expect(mic).toHaveAttribute('aria-pressed', 'true'); // still listening after a 1 s pause
    await expect(panel.locator('.tv-heard')).toContainText('how much ron 92');
    const t0 = await page.evaluate(() => { window.__final('is in surabaya'); return Date.now(); });
    await expect(mic).toHaveAttribute('aria-pressed', 'false', { timeout: 4000 });
    const took = await page.evaluate(t => Date.now() - t, t0);
    expect(took).toBeGreaterThan(1300); expect(took).toBeLessThan(3200);
    await expect(panel.locator('.tv-heard')).toHaveText('You said: how much ron 92 is in surabaya');
    await expect(panel.locator('.tv-answer')).toContainText(/Surabaya/);
    expect(errs).toEqual([]);
  });

  test(`${kind}: an engine that ends early is restarted and nothing is said twice`, async ({ page, context }) => {
    const errs = H.errors(page), panel = await open(page, context, kind), mic = panel.locator('.tv-mic');
    await listen(page, panel);
    await page.evaluate(() => { window.__final('how full'); window.__final('is'); });
    await page.evaluate(() => window.__drop());
    await expect.poll(() => page.evaluate(() => window.__recs.filter(r => r.on).length)).toBe(1);
    expect(await page.evaluate(() => window.__recs.length)).toBe(2);
    await expect(mic).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => { window.__interim('makassar'); });
    await page.evaluate(() => window.__drop()); // ends again with only an interim heard
    await expect.poll(() => page.evaluate(() => window.__recs.length)).toBe(3);
    await page.evaluate(() => { window.__final('please'); });
    await expect(mic).toHaveAttribute('aria-pressed', 'false', { timeout: 4000 });
    await expect(panel.locator('.tv-heard')).toHaveText('You said: how full is makassar please');
    await expect(panel.locator('.tv-answer')).toContainText(/Makassar/);
    expect(errs).toEqual([]);
  });
}

test('chrome: an engine that fails at once over and over gives up instead of looping', async ({ page, context }) => {
  const errs = H.errors(page), panel = await open(page, context, 'chrome'), mic = panel.locator('.tv-mic');
  await listen(page, panel);
  await page.evaluate(() => { const loop = () => { const r = window.__recs.filter(x => x.on).pop(); if (r) { r.on = false; r.onend && r.onend(); } if (window.__recs.length < 40) setTimeout(loop, 5); }; loop(); });
  await expect(mic).toHaveAttribute('aria-pressed', 'false', { timeout: 4000 });
  expect(await page.evaluate(() => window.__recs.length)).toBeLessThan(10);
  expect(errs).toEqual([]);
});

test('console: holding V keeps listening through long pauses; letting go ends the question', async ({ page, context }) => {
  const errs = H.errors(page), panel = await open(page, context, 'chrome'), mic = panel.locator('.tv-mic');
  await page.locator('.tv-x').click(); await expect(panel).toBeHidden();
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.down('v');
  await expect(panel).toBeVisible(); await expect(mic).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('.tv-status b')).toHaveText('Listening…');
  await page.evaluate(() => window.__final('how much room is left'));
  await page.waitForTimeout(2600); // longer than the quiet window: still listening while V is held
  await expect(mic).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.__final('at balongan'));
  await page.keyboard.up('v');
  await expect(mic).toHaveAttribute('aria-pressed', 'false', { timeout: 3000 });
  await expect(panel.locator('.tv-heard')).toHaveText('You said: how much room is left at balongan');
  await expect(panel.locator('.tv-answer')).toContainText(/Balongan/);
  expect(errs).toEqual([]);
});

test('console: the start sound plays when the mic opens and can be turned off', async ({ page, context }) => {
  await context.addInitScript(() => {
    window.__tones = 0; const C = window.AudioContext;
    window.AudioContext = class extends C { createOscillator() { window.__tones++; return super.createOscillator(); } };
  });
  const errs = H.errors(page), panel = await open(page, context, 'chrome'), mic = panel.locator('.tv-mic');
  await listen(page, panel);
  expect(await page.evaluate(() => window.__tones)).toBe(1);
  await mic.click(); await expect(mic).toHaveAttribute('aria-pressed', 'false');
  await panel.locator('.tv-gear').click();
  const cue = panel.locator('.tv-row[data-k="cue"]'); await expect(cue).toHaveAttribute('aria-checked', 'true'); await cue.click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tnops:voice')).cue)).toBe(false);
  await panel.locator('.tv-back').click();
  await listen(page, panel);
  expect(await page.evaluate(() => window.__tones)).toBe(1);
  expect(errs).toEqual([]);
});

test('console: nothing said: the mic gives up after a few seconds with a one-line note', async ({ page, context }) => {
  test.setTimeout(40000);
  const errs = H.errors(page), panel = await open(page, context, 'chrome');
  await listen(page, panel);
  await expect(panel.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false', { timeout: 12000 });
  await expect(panel.locator('.tv-note')).toHaveText(/didn’t hear anything/);
  expect(errs).toEqual([]);
});
