// Voice assistant (voice-nlu.js understands, voice.js answers, voice-ui.js is the panel, caption and speech).
// The parser and the answers run in Node against the live model: every figure an answer gives must be the module's own.
// The pages run with speech recognition and speech synthesis replaced by stubs, so a test can "say" a sentence and see
// what was spoken back.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const { pathToFileURL } = require('url'), path = require('path'), { execFileSync } = require('child_process');
const url = f => JSON.stringify(pathToFileURL(path.resolve(__dirname, '..', f)).href);
const T0 = Date.now();
function inNode(body) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    const real = Date.now; Date.now = () => ${T0};
    const fs = await import('fs');
    const D = await import(${url('data.js')}); D.tick();
    const W = await import(${url('sim/world.js')} + '?v=2'), P = await import(${url('sim/perf.js')} + '?v=3'), I = await import(${url('insights.js')} + '?v=1');
    const N = await import(${url('voice-nlu.js')} + '?v=2'), V = await import(${url('voice.js')} + '?v=2');
    const model = JSON.parse(fs.readFileSync(new URL(${url('voice-model.json')}), 'utf8'));
    const M = { W, P, I, model, surface: 'console' }; M.lex = N.buildLexicon(D, W.voyages().map(v => v.vessel));
    let st = {}; const ask = (q, s = st) => { const r = V.interpret(q, D, M, s); st = r.state; return r; };
    const res = await (async () => { ${body} })();
    console.log('\\n@@' + JSON.stringify(res));`], { maxBuffer: 64 << 20 }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('@@') + 2));
}

// ── understanding ─────────────────────────────────────────────────────────
// [phrase, intent, terminals, product codes (any of)] — clean phrasings, then the kind of mistakes speech engines make
const PHRASES = [
  ['how is jakarta doing', 'status', ['PLM']], ["how's surabaya", 'status', ['SBY']], ['give me the network brief', 'brief'], ['catch me up', 'brief'],
  ['which terminal is fullest', 'fill'], ['how full is makassar', 'fill', ['UPG']], ['how much ron 92 is in surabaya', 'stock', ['SBY'], ['R92']], ['how much pertamax at jakarta', 'stock', ['PLM'], ['R92']],
  ['how much room is left at balongan', 'ullage', ['BLG']], ['what is the capacity of panjang', 'capacity', ['PNJ']], ['how many days of b40 cover at makassar', 'cover', ['UPG'], ['B40']],
  ['what runs out first', 'runout'], ['when does avtur run out at juanda', 'runout', ['JUA']], ["what's coming into jakarta", 'inflow', ['PLM']], ['what is going out of surabaya', 'outflow', ['SBY']],
  ['busiest terminal this week', 'throughput'], ['how many trucks has boyolali loaded today', 'trucks', ['BOY']], ['truck turnaround at boyolali', 'turnaround', ['BOY']],
  ['which ships are alongside', 'ships'], ['what ships arrive tonight', 'arrivals'], ['where is the kencana samudra', 'vessel'], ['is it late', 'late'],
  ['berth occupancy at surabaya', 'occupancy', ['SBY']], ['demurrage at jakarta', 'demurrage', ['PLM']], ['fees at pulau sambu this month', 'fees', ['SMB']], ['which terminal makes the best margin', 'margin'],
  ['operating cost at balongan', 'cost', ['BLG']], ['how much money did we make last month', 'margin'], ["what's the stock worth", 'value'], ['losses and gains at juanda', 'losses', ['JUA']], ['any quality issues', 'quality'],
  ['any pumps on watch', 'equipment'], ['any alarms', 'alarms'], ['near misses this year', 'safety'], ['energy use at balongan this week', 'energy', ['BLG']],
  ['how much steam is the superhub using', 'steam', ['MLB']], ['co2 per kilolitre at soekarno hatta', 'co2', ['CGK']], ["what's the weather at biak", 'weather', ['BIK']], ['are any berths closed for weather', 'closures'],
  ['which fuel stations are running low', 'stations'], ["what's the dollar rate", 'fx'], ['price of jet fuel', 'price'], ['which blends are running', 'blends'], ['what time is it in makassar', 'time', ['UPG']],
  ['open insights', 'open'], ['open tank 7 at jakarta in 3d', 'open', ['PLM']], ['what if the kencana is a day late', 'whatif'], ['open the weekly report for palembang', 'report', ['PLJ']],
  ['next view', 'next'], ['go back', 'prev'], ['pause', 'pause'], ['resume', 'resume'], ['help', 'help'], ['good morning', 'greet'], ['thanks', 'thanks'], ['who are you', 'who'],
  ['yes please', 'yes'], ['no thanks', 'no'], ['tell me more', 'more'], ['stop', 'cancel'], ['what about surabaya', 'about', ['SBY']],
  // speech-engine mistakes: misheard names, numbers as words, run-together and dropped words, fillers
  ['suck arnold hatter jet stock', 'stock', ['CGK']], ['bally ongan weather', 'weather', ['BLG']], ['how much be forty at makassar', 'stock', ['UPG'], ['B40']], ['how much fame in boyolali', 'stock', ['BOY'], ['FAME']],
  ['ron ninety two stock in surabaya', 'stock', ['SBY'], ['R92']], ['koala namu jet stock', 'stock', ['KNO']], ['how is soerabaya doing', 'status', ['SBY']], ['wether at bee ak', 'weather', ['BIK']],
  ['hey terminal how is jacarta doing', 'status', ['PLM']], ['um so like how full is mac assar then', 'fill', ['UPG']], ['terima kasih', 'thanks'], ['selamat pagi', 'greet'], ['pertamax turbo price', 'price', [], ['R98']],
  ['could you tell me hello mate', 'greet'], ['wat ships arrive tonite', 'arrivals'], ['how much biosolar in panjan', 'stock', ['PNJ'], ['B40']],
];
test(`the parser understands ${PHRASES.length} phrasings, including misheard ones`, () => {
  expect(PHRASES.length).toBeGreaterThanOrEqual(60);
  const got = inNode(`return ${JSON.stringify(PHRASES)}.map(([q]) => { const p = N.parse(q, M.lex, model); return [p.intent, p.terms, p.prods.flatMap(x => x.codes)]; });`);
  const bad = PHRASES.map((x, i) => [x, got[i]]).filter(([[, it, ts = [], ps = []], [gi, gt, gp]]) => gi !== it || (ts.length && JSON.stringify(gt) !== JSON.stringify(ts)) || (ps.length && !ps.some(c => gp.includes(c))));
  expect(bad.map(([x, g]) => `${x[0]} → ${g[0]} ${g[1]} ${g[2]}`)).toEqual([]);
});
test('names, products, times and modifiers are read from the sentence', () => {
  const r = inNode(`const q = s => N.parse(s, M.lex, model);
    return { tank: q('open tank seven at jakarta').tank, t1: q('arrivals in the next 6 hours').time, t2: q('throughput over the last 30 days').time, top: q('top three busiest terminals').mods, cmp: q('jakarta versus surabaya').mods,
      thr: q('how many terminals are above 90 percent full').mods, why: q('why is cover low at makassar').mods.why, trend: q('is margin trending up').mods.trend, dur: q('what if the kencana is 18 hours late').dur,
      fam: q('diesel stock at surabaya').prods[0], heard: q('suck arnold hatter').terms, ph: [N.phonetic('balongan'), N.phonetic('bally ongan')] }`);
  expect(r.tank).toBe('T-07');
  expect(r.t1).toMatchObject({ kind: 'next', hours: 6 });
  expect(r.t2).toMatchObject({ kind: 'past', days: 30 });
  expect(r.top).toMatchObject({ n: 3 });
  expect(r.cmp.compare).toBe(true);
  expect(r.thr).toMatchObject({ count: true, thr: { op: '>', v: 90, pct: true } });
  expect(r.why).toBe(true); expect(r.trend).toBe(true); expect(r.dur).toBe(18);
  expect(r.fam.fam).toBe(true); expect(r.fam.codes).toContain('B40');
  expect(r.heard).toEqual(['CGK']);
});
test('of several things the speech engine heard, the one that fits the network wins', () => {
  const r = inNode(`return [
    N.pickAlternative([{ transcript: 'how is sir a buyer doing', confidence: 0.82 }, { transcript: 'how is surabaya doing', confidence: 0.61 }, { transcript: 'how is so rabaya doing', confidence: 0.4 }], M.lex, model).t,
    N.pickAlternative([{ transcript: 'weather at bake', confidence: 0.9 }, { transcript: 'weather at biak', confidence: 0.7 }], M.lex, model).t,
    (r => [r.intent, r.state.last.terms, r.state.last.prods])(V.interpret([{ transcript: 'how much be for tea at makassar', confidence: 0.9 }, { transcript: 'how much bee for tea at makassar', confidence: 0.8 }], D, M, {})) ];`);
  expect(r[0]).toBe('how is surabaya doing');
  expect(r[1]).toBe('weather at biak');
  expect(r[2]).toEqual(['stock', ['UPG'], ['B40']]);
});

// ── answers: every figure is the module's own ─────────────────────────────
test('answers carry the live figures, rounded for the voice and exact on screen', () => {
  const r = inNode(`
    const sby = D.term('SBY'), upg = D.term('UPG'), held = (t, cs) => t.tanks.filter(k => cs.includes(k.code)).reduce((a, k) => a + D.stock(k).total, 0);
    const a = ask('how much ron 92 is in surabaya'), b = ask('how full is makassar'), c = ask('how many days of b40 cover at makassar'), d = ask("what's the dollar rate"), e = ask('give me the network brief');
    const f = ask('which terminal is fullest'), g = ask('how many terminals are above 20 percent full'), m = ask("what's the margin at surabaya over the last 30 days"), w = ask('weather at biak'), s = ask('which ships are alongside');
    const fills = D.TERMINALS.filter(t => !t.superhub).map(t => { const x = D.tsum(t); return { id: t.id, short: t.short, f: x.inv / x.cap }; }).sort((x, y) => y.f - x.f);
    const cov = D.stockCover(upg).find(x => x.code === 'B40'), u = D.tsum(upg), fl = D.networkFlow(), wx = W.weather('BIK');
    return { a: [a.show, a.say, D.fmt(held(sby, ['R92'])), V.rough(held(sby, ['R92']))], b: [b.show, (u.inv / u.cap * 100).toFixed(1)], c: [c.show, cov.days.toFixed(1)], d: [d.show, D.fmt(P.fxRate())],
      e: [e.show, D.fmt(fl.inRate), D.fmt(fl.outRate)], f: [f.show, fills[0].short], g: [g.say, g.show.split("\\n").slice(1).map(l => +l.split(": ")[1].replace(" %", "")), fills.filter(x => x.f > 0.2).length], m: [m.show, D.fmt(P.moneyHistory(sby, 30).reduce((x, r) => x + r.margin, 0))],
      w: [w.say, wx.wind], s: [s.say, W.voyages().filter(v => v.kind === 'alongside' && !v.hub).length] };`);
  expect(r.a[0]).toContain(r.a[2] + ' kL'); expect(r.a[1]).toContain(r.a[3]);
  expect(r.b[0]).toContain(r.b[1] + ' %');
  expect(r.c[0]).toContain(r.c[1] + ' days');
  expect(r.d[0]).toContain(r.d[1]);
  expect(r.e[0]).toContain(r.e[1]); expect(r.e[0]).toContain(r.e[2]);
  expect(r.f[0]).toContain('1. ' + r.f[1]);
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
  expect(r.g[0].startsWith(words[r.g[1].length] + ' terminal')).toBe(true); expect(r.g[1].every(v => v > 20)).toBe(true); expect(r.g[1].length).toBeGreaterThanOrEqual(r.g[2]);
  expect(r.m[0]).toContain(r.m[1]);
  expect(r.w[0]).toContain(`${r.w[1]} knots`);
  expect(r.s[0].toLowerCase()).toContain(r.s[1] === 0 ? 'no ships' : ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'][r.s[1]] || String(r.s[1]));
});
test('compositional questions: compare, rank, count, threshold, trend, why', () => {
  const r = inNode(`
    const fill = id => { const x = D.tsum(D.term(id)); return x.inv / x.cap; };
    const cmp = ask('jakarta versus surabaya fill'), top = ask('top 3 busiest terminals this week'), thr = ask('is jakarta above 95 percent full'), tr = ask('is margin trending up'), why = ask('why is cover low at makassar'), co2 = ask('co2 per kilolitre by terminal');
    const thrW = D.TERMINALS.filter(t => !t.superhub).map(t => ({ t, v: D.dailyHistory(t, 30).slice(-7).reduce((a, r) => a + r.rec + r.dis, 0) })).sort((a, b) => b.v - a.v).slice(0, 3).map(x => x.t.short);
    return { cmp: cmp.show, hi: fill('PLM') > fill('SBY') ? 'IT Jakarta' : 'IT Surabaya', top: top.show, thrW, thr: thr.say, pl: fill('PLM') > 0.95, tr: tr.show, why: why.say, co2: co2.show.split('\\n').length };`);
  expect(r.cmp.split('\n')[1]).toContain(r.hi);
  r.thrW.forEach((s, i) => expect(r.top).toContain(`${i + 1}. ${s}`));
  expect(r.thr.startsWith(r.pl ? 'Yes' : 'No')).toBe(true);
  expect(r.tr).toMatch(/last 7 days[\s\S]*days before/);
  expect(r.why).toMatch(/drawing about/);
  expect(r.co2).toBeGreaterThan(4);
});
test('conversation: follow-ups reuse the last question, yes runs the offer, unknowns get the nearest questions', () => {
  const r = inNode(`
    const a = ask("how's jakarta doing"), b = ask('what about surabaya'), c = ask('and diesel?'), v = W.voyages().find(x => x.kind === 'inbound' && x.tr);
    const d = ask('where is ' + v.vessel.replace(/^MT /, '')), e = ask('is it late'), f = ask('how many days of b40 cover at makassar'), g = ask('why');
    const h = ask("how's jakarta doing"), y = ask('yes'), u = ask('blorp the wibble'), rep = ask('open the weekly report for palembang'), pr = ask('yes'), mo = ask('how full is surabaya'), more = ask('tell me more');
    return { b: [b.intent, b.state.last.terms], c: [c.state.last.intent, c.state.last.prods], e: [e.intent, e.state.last.vessel, v.vessel], g: g.say, h: h.offer && h.offer.actions, y: y.actions, u: [u.intent, u.chips.length],
      rep: rep.actions, pr: pr.actions, more: more.say };`);
  expect(r.b).toEqual(['about', ['SBY']]);
  expect(r.c[0]).toBe('stock'); expect(r.c[1]).toContain('B40');
  expect(r.e[0]).toBe('late'); expect(r.e[1]).toBe(r.e[2]);
  expect(r.g).toMatch(/drawing about/);
  expect(r.h).toEqual([{ type: 'open', screen: 'terminal', term: 'PLM' }]);
  expect(r.y).toEqual([{ type: 'open', screen: 'terminal', term: 'PLM' }]);
  expect(r.u).toEqual(['unknown', 3]);
  expect(r.rep).toEqual([{ type: 'open', screen: 'reports', days: 7, term: 'PLJ' }]); // the report opens; printing waits for a yes
  expect(r.pr).toEqual([{ type: 'print' }]);
  expect(r.more).toMatch(/By product/);
});
test('what-if runs the scenario planner and offers to open it', () => {
  const r = inNode(`const v = W.voyages().find(x => x.kind === 'inbound' && x.tr && x.term === 'SBY') || W.voyages().find(x => x.kind === 'inbound' && x.tr);
    const a = ask('what if ' + v.vessel.replace(/^MT /, '') + ' is a day late'), ev = a.offer.actions[0].events[0], s = D.runScenario([ev]).summary;
    return { ev, tr: v.tr, show: a.show, s };`);
  expect(r.ev).toMatchObject({ type: 'shipDelay', tr: r.tr, hours: 24 });
  expect(r.show).toContain(`${r.s.worse} product`);
});
test('spoken text is pronounced properly', () => {
  const r = inNode(`return [V.speakable('T-07 holds 1,200 kL of RON 92'), V.speakable('B40 at 3.1 kg CO₂e per kL'), V.speakable('US$1.2 million.'), V.speakable('FAME (B100) is 40 %'), V.spokenTime(D, D.dayStart(0, 'WITA') + 16 * 60 + 40, 'WITA')];`);
  expect(r[0]).toBe('tank seven holds 1,200 kilolitres of RON ninety-two');
  expect(r[1]).toBe('B forty at 3.1 kg CO2 equivalent per kilolitre');
  expect(r[2]).toBe('1.2 million dollars.');
  expect(r[3]).toBe('FAME, B one hundred, is 40 percent');
  expect(r[4]).toBe('4:40 this afternoon');
});

// ── pages ─────────────────────────────────────────────────────────────────
// speech stubs: a recogniser the test talks through, and a speech synthesiser that records what it was asked to say
const STUBS = () => {
  window.__spoken = []; window.__recs = 0; window.__cancel = 0;
  // a metered connection: Automatic never starts the speech-model download in these tests (voice-whisper.spec.js covers it)
  Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
  class Rec { constructor() { window.__rec = this; this.maxAlternatives = 1; } start() { window.__recs++; this.on = true; setTimeout(() => this.onstart && this.onstart(), 0); } stop() { if (!this.on) return; this.on = false; setTimeout(() => this.onend && this.onend(), 0); } abort() { this.stop(); } }
  window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec;
  window.__say = alts => { const r = window.__rec, res = alts.map(t => ({ transcript: t, confidence: 0.8 })); res.isFinal = true; r.onresult({ resultIndex: 0, results: [res] }); if (!r.continuous) r.stop(); };
  const synth = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() { window.__cancel++; }, getVoices: () => [{ name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'g', localService: false }, { name: 'Fred', lang: 'en-US', voiceURI: 'f', localService: true }], addEventListener() {}, onvoiceschanged: null };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};
const spoken = page => page.evaluate(() => window.__spoken.join(' '));

test('console: the mic opens the panel, a typed question answers and navigates, V toggles, a spoken one is read back', async ({ page, context }) => {
  test.setTimeout(90000);
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await context.addInitScript(STUBS);
  await H.signIn(page); await H.openConsole(page);
  const mic = page.locator('[data-voice-btn]'), panel = page.locator('.tv-panel[data-surface="console"]');
  await expect(mic).toBeVisible();
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await mic.click(); await expect(panel).toBeVisible();
  await expect(panel.locator('.tv-status b')).toHaveText(/Ask me anything/);
  await panel.locator('.tv-input').fill('open insights'); await panel.locator('.tv-input').press('Enter');
  await expect(page.locator('nav[aria-label="Primary"] [aria-current="page"]')).toContainText(/Insights/, { timeout: 10000 });
  await expect(panel.locator('.tv-answer')).toContainText(/Insights/);
  // a terminal question answers with live figures and offers to open it
  await panel.locator('.tv-input').fill("how's Surabaya doing?"); await panel.locator('.tv-input').press('Enter');
  await expect(panel.locator('.tv-answer')).toContainText(/IT Surabaya: [\d.]+ % full/);
  await expect(panel.locator('.tv-chip.tv-do')).toHaveText('Open IT Surabaya');
  await expect.poll(() => spoken(page)).toMatch(/Surabaya/);
  await panel.locator('.tv-chip.tv-do').click();
  await expect(page.locator('main')).toContainText('Surabaya', { timeout: 10000 });
  // V closes and opens it; holding V talks (push to talk), and what is heard is answered and spoken
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('v'); await expect(panel).toBeHidden();
  await page.keyboard.down('v'); await page.waitForTimeout(500);
  await expect(panel).toBeVisible(); await expect.poll(() => page.evaluate(() => window.__recs)).toBe(1);
  await expect(panel.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => { window.__spoken = []; window.__say(['what is the whether at bee ak', 'what is the weather at biak']); });
  await page.keyboard.up('v');
  await expect(panel.locator('.tv-heard')).toContainText('weather at biak');
  await expect(panel.locator('.tv-answer')).toContainText(/FT Biak: \w+ \d+ kn/);
  await expect.poll(() => spoken(page)).toMatch(/knots/);
  // settings: speak answers off is remembered
  await panel.locator('.tv-gear').click();
  const sw = panel.locator('.tv-row[data-k="speak"]'); await expect(sw).toHaveAttribute('aria-checked', 'true'); await sw.click(); await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tnops:voice')).speak)).toBe(false);
  await expect(panel.locator('.tv-voice option')).toHaveCount(3);
  expect(errs).toEqual([]);
});

test('console: without speech recognition or a microphone the typed box still answers and says why the mic is off', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'light', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  // no recogniser and no way to record (with a microphone, the on-device model would take over: voice-whisper.spec.js)
  await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); });
  await H.signIn(page); await H.openConsole(page);
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await page.locator('[data-voice-btn]').click();
  const panel = page.locator('.tv-panel[data-surface="console"]');
  await expect(panel.locator('.tv-mic')).toBeDisabled();
  await expect(panel.locator('.tv-note')).toHaveText(/isn’t available in this browser/);
  await panel.locator('.tv-input').fill('open tank 7 at jakarta'); await panel.locator('.tv-input').press('Enter');
  await expect(panel.locator('.tv-answer')).toContainText('IT Jakarta T-07');
  expect(errs).toEqual([]);
});

test('console: a denied microphone is explained in one line', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'network', terminalId: 'PLM', scope: 'network' }); const errs = H.errors(page);
  await context.addInitScript(STUBS);
  await H.signIn(page); await H.openConsole(page);
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  await page.locator('[data-voice-btn]').click();
  const panel = page.locator('.tv-panel[data-surface="console"]');
  await panel.locator('.tv-mic').click();
  await page.evaluate(() => { const r = window.__rec; r.onerror({ error: 'not-allowed' }); r.stop(); });
  await expect(panel.locator('.tv-note')).toHaveText(/Microphone access is blocked/);
  await expect(panel.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false');
  expect(errs).toEqual([]);
});

test('wall: M turns the mic on; spoken commands jump, pause and step the cycle; answers show as a caption', async ({ page, context }) => {
  test.setTimeout(90000);
  await H.vendorReact(context); await H.shell(context, { theme: 'dark' }); const errs = H.errors(page);
  await context.addInitScript(STUBS);
  await H.signIn(page); await page.goto('/wall.html');
  await expect(page.locator('.w-prog li[aria-current="step"]')).toHaveText('Network', { timeout: 20000 });
  await page.waitForFunction(() => !!window.tnVoice, null, { timeout: 15000 });
  const ind = page.locator('.tv-ind');
  await expect(ind).toHaveAttribute('data-on', 'false');
  await page.keyboard.press('m');
  await expect(ind).toHaveAttribute('data-on', 'true');
  await expect.poll(() => page.evaluate(() => window.__recs)).toBeGreaterThan(0);
  await page.evaluate(() => window.__say(["how's surabaya doing"]));
  await expect(page.locator('.w-ttl h1')).toHaveText('Integrated Terminal Surabaya', { timeout: 10000 });
  await expect(page.locator('.w-state')).toHaveText(/Paused/);
  const cap = page.locator('.tv-cap');
  await expect(cap).toHaveAttribute('data-on', 'true'); await expect(cap.locator('.tv-cap-a')).toContainText('Surabaya');
  await page.evaluate(() => window.__say(['next view']));
  await expect(page.locator('.w-ttl h1')).not.toHaveText('Integrated Terminal Surabaya');
  await page.evaluate(() => window.__say(['resume']));
  await expect(page.locator('.w-state')).not.toHaveText(/Paused/);
  await page.evaluate(() => window.__say(['show the ships']));
  await expect(page.locator('.w-prog li[aria-current="step"]')).toHaveText('Ships');
  await page.keyboard.press('m');
  await expect(ind).toHaveAttribute('data-on', 'false');
  expect(errs).toEqual([]);
});

test('phone: the mic opens the voice sheet and a command navigates', async ({ page, context }) => {
  await H.vendorReact(context); const errs = H.errors(page);
  await context.addInitScript(STUBS);
  await page.setViewportSize({ width: 390, height: 844 });
  await H.signIn(page); await page.goto('/app/');
  const mic = page.getByRole('button', { name: 'Ask by voice' }).first();
  await expect(mic).toBeVisible({ timeout: 20000 });
  await mic.click();
  const sheet = page.locator('.sheet .tv-panel[data-surface="app"]');
  await expect(sheet).toBeVisible();
  await sheet.locator('.tv-input').fill('open insights'); await sheet.locator('.tv-input').press('Enter');
  await expect(page).toHaveURL(/#\/.*insights/, { timeout: 10000 });
  await expect(page.locator('.sheet')).toHaveCount(0, { timeout: 5000 });
  await page.goBack(); await expect(page).toHaveURL(/#\/home$/);
  await page.getByRole('button', { name: 'Ask by voice' }).first().click();
  const s2 = page.locator('.sheet .tv-panel[data-surface="app"]');
  await s2.locator('.tv-mic').click();
  await page.evaluate(() => window.__say(['how much room is left at balongan']));
  await expect(s2.locator('.tv-answer')).toContainText(/IT Balongan · Room left: [\d,]+ kL/);
  await expect.poll(() => spoken(page)).toMatch(/Balongan can take about/);
  expect(errs).toEqual([]);
});

// Chrome fails every start with "phrases-not-supported" when phrase boosts are set outside on-device mode, and turning on
// on-device mode can take a tab down. The mic must start plain, show it is starting at once, and give the button back
// if the engine never starts.
test('console: the mic starts without phrase boosts, shows it is starting, and recovers when the engine never starts', async ({ page, context }) => {
  await H.vendorReact(context); await H.shell(context, {}); await H.signIn(page);
  await context.addInitScript(() => {
    window.__log = []; Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    class Rec {
      constructor() { this.phrases = []; window.__rec = this; }
      start() { window.__log.push({ phrases: this.phrases.length, local: !!this.processLocally }); if (window.__never) return; setTimeout(() => { if (this.phrases.length) { this.onerror && this.onerror({ error: 'phrases-not-supported' }); this.onend && this.onend(); } else { this.on = true; this.onstart && this.onstart(); } }, 30); }
      stop() { if (!this.on) return; this.on = false; setTimeout(() => this.onend && this.onend(), 0); }
      abort() { window.__log.push('abort'); this.on = false; }
    }
    window.SpeechRecognition = Rec; window.webkitSpeechRecognition = Rec; window.SpeechRecognitionPhrase = class { constructor(p, b) { this.phrase = p; this.boost = b; } };
  });
  const err = H.errors(page);
  await H.openConsole(page);
  await page.click('[data-voice-btn]'); await page.waitForSelector('.tv-panel:not([hidden])');
  await page.click('.tv-mic');
  await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tv-status')).toContainText('Listening');
  const log = await page.evaluate(() => window.__log);
  expect(log[0]).toEqual({ phrases: 0, local: false });
  await expect(page.locator('.tv-note')).toHaveText('');
  // a second press stops it
  await page.click('.tv-mic'); await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false');
  // an engine that never starts: pressed at once, then the button comes back with a one-line note
  await page.evaluate(() => { window.__never = true; });
  await page.click('.tv-mic');
  await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tv-status')).toContainText('Starting the microphone');
  await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false', { timeout: 12000 });
  await expect(page.locator('.tv-note')).toContainText('didn’t start');
  // pressing during the start cancels it straight away
  await page.click('.tv-mic'); await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'true');
  await page.click('.tv-mic'); await expect(page.locator('.tv-mic')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__log.filter(x => x === 'abort').length)).toBeGreaterThanOrEqual(2);
  expect(err).toEqual([]);
});
