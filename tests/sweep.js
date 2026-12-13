// Every-control sweep of the phone app: opens each screen, taps every distinct control on it (buttons, rows, chips,
// toggles, sheets, map dots, site plan tanks), and records anything that throws, does nothing, or leaves a blank screen.
// After each tap it puts things back (closes a sheet, goes back, closes a new tab) and checks the back gesture.
// Used by tests/app.spec.js (bounded) and runnable on its own for a full report:
//   PORT=4187 node tests/server.js &  BASE=http://localhost:4187 node tests/sweep.js
const SEL = ['.scr:not(.under) button', '.scr:not(.under) [role="button"]', '.scr:not(.under) a[href]', '.scr:not(.under) input', '.scr:not(.under) select', '.scr:not(.under) textarea', '.sheet button', '.sheet select', '.sheet input', '.sheet [role="button"]'].join(',');

// mark the controls on screen (each distinct kind once) and describe them
async function mark(page) {
  return page.evaluate(sel => {
    const out = [], seen = new Map();
    document.querySelectorAll('[data-sw]').forEach(e => e.removeAttribute('data-sw'));
    document.querySelectorAll(sel).forEach(el => {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      if (el.closest('[aria-hidden="true"]') && !el.closest('.sheet')) return;
      if (el.disabled) return;
      const lab = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.value || el.tagName).replace(/\s+/g, ' ').trim();
      const kind = el.closest('.siteplan') ? 'plan' : el.closest('.nm') ? 'map' : el.closest('.sheet') ? 'sheet' : 'scr';
      const key = `${kind}|${el.tagName}|${el.getAttribute('type') || ''}|${String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).split(' ')[0]}|${lab.replace(/[0-9]+([.,][0-9]+)*/g, '#').replace(/(T|P|FM|MLA|M|WO)-[A-Z#-]*/g, 'ID').slice(0, 48)}`;
      const n = seen.get(key) || 0; seen.set(key, n + 1);
      if (n >= (kind === 'plan' || kind === 'map' ? 1 : 1)) return;
      const i = out.length; el.setAttribute('data-sw', String(i));
      const sel = ['aria-selected', 'aria-pressed', 'aria-checked'].some(a => el.getAttribute(a) === 'true') || !!el.querySelector(':scope > .ck');
      out.push({ i, key, lab: lab.slice(0, 70), tag: el.tagName, type: el.getAttribute('type') || '', kind, sel });
    });
    return out;
  }, SEL);
}
const sig = page => page.evaluate(() => {
  const a = document.querySelector('.app'); if (!a) return 'none';
  const s = a.innerHTML.replace(/[0-9]/g, '').replace(/style="[^"]*"/g, '').replace(/transform="[^"]*"/g, '').replace(/ c[xy]="[^"]*"/g, '').replace(/ d="[^"]*"/g, '');
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return location.hash + '|' + h + '|' + (document.querySelector('.sheet') ? 'sheet' : '') + '|' + ((document.querySelector('.toast') || {}).innerText || '') + '|' + (document.activeElement && document.activeElement.tagName);
});
const state = page => page.evaluate(() => ({ hash: location.hash, sheet: !!document.querySelector('.sheet:not(.out)'), toast: ((document.querySelector('.toast') || {}).innerText || ''), text: ((document.querySelector('.scr:not(.under) .scr-scroll') || {}).innerText || '').length, title: ((document.querySelector('.scr:not(.under) .nav-title') || {}).innerText || '') }));

async function open(page, base, route) {
  await page.goto(base + '/app/manifest.webmanifest'); // a fresh document (a hash-only navigation would keep the old one, and any overlay)
  await page.goto(base + '/app/' + route); await page.waitForSelector('.scr .scr-scroll', { timeout: 20000 }); await page.waitForTimeout(900);
}
// edge swipe from the left edge (the app's own back gesture in the installed app) through CDP touch events
async function edgeSwipe(page) {
  const c = await page.context().newCDPSession(page), y = 420, pts = [4, 40, 90, 150, 220, 300];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0], y }] });
  for (const x of pts.slice(1)) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach(); await page.waitForTimeout(700);
}

// sweep one route; returns findings
async function sweepRoute(page, base, route, o = {}) {
  const found = [], done = new Set(), cap = o.cap || 60, t0 = Date.now();
  await open(page, base, route);
  const home = await state(page);
  if (home.text < 20) found.push({ route, what: 'blank screen on open' });
  for (let n = 0; n < cap; n++) {
    if (o.budget && Date.now() - t0 > o.budget) { found.push({ route, what: 'time budget reached', note: true }); break; }
    let list = await mark(page), c = list.find(x => !done.has(x.key));
    if (!c) break; done.add(c.key);
    const before = await sig(page), st0 = await state(page), errN = o.errs.length;
    const pagesBefore = page.context().pages().length;
    try {
      const loc = page.locator(`[data-sw="${c.i}"]`);
      if (c.tag === 'INPUT' && c.type === 'range') { await loc.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); }
      else if (c.tag === 'INPUT' || c.tag === 'TEXTAREA') { await loc.fill('ja'); }
      else if (c.tag === 'SELECT') { const vals = await loc.evaluate(e => [...e.options].map(x => x.value)); const cur = await loc.inputValue(); const v = vals.find(x => x !== cur); if (v != null) await loc.selectOption(v); }
      else { try { await loc.click({ timeout: 2500 }); } catch (e) { await loc.dispatchEvent('click'); found.push({ route, ctl: c.lab, what: 'covered by another element (tapped through)', note: true }); } }
    } catch (e) { found.push({ route, ctl: c.lab, what: 'could not tap: ' + e.message.split('\n')[0] }); continue; }
    await page.waitForTimeout(c.tag === 'INPUT' || c.tag === 'SELECT' ? 250 : 650);
    const after = await sig(page), st1 = await state(page), newPages = page.context().pages().length - pagesBefore;
    if (o.errs.length > errN) found.push({ route, ctl: c.lab, what: 'error: ' + o.errs.slice(errN).join(' | ').slice(0, 300) });
    if (st1.hash !== st0.hash && st1.text < 20) found.push({ route, ctl: c.lab, what: `blank screen at ${st1.hash}` });
    const overlay = await page.evaluate(() => [...document.body.children].some(e => !['root'].includes(e.id) && !e.matches('script, style, .desk, noscript, svg') && e.getBoundingClientRect().height > 100));
    if (after === before && !newPages && !overlay && !/^(INPUT|TEXTAREA)$/.test(c.tag)) found.push({ route, ctl: c.lab, key: c.key, what: c.sel ? 'already selected, no change' : 'nothing happened', note: c.sel });
    if (overlay) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); if (await page.evaluate(() => !!document.querySelector('.b3d'))) found.push({ route, ctl: c.lab, what: 'overlay did not close on Escape' }); }
    // put things back
    if (newPages > 0) { for (const p of page.context().pages().slice(pagesBefore)) await p.close(); }
    if (st1.sheet) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
    const st2 = await state(page);
    if (st2.hash !== home.hash) {
      const depth = h => h.split('/').length;
      if (depth(st2.hash) > depth(home.hash) && o.swipe && !o.swiped) { o.swiped = true; await edgeSwipe(page); const s3 = await state(page); if (s3.hash === st2.hash) found.push({ route, ctl: 'edge swipe back', what: 'did not go back', note: true }); }
      const s4 = await state(page);
      if (s4.hash !== home.hash && depth(s4.hash) > depth(home.hash)) { await page.goBack(); await page.waitForTimeout(650); }
      const s5 = await state(page);
      if (s5.hash !== home.hash) { await open(page, base, route); }
      else if (s5.text < 20) found.push({ route, ctl: c.lab, what: 'blank screen after going back' });
    }
  }
  return { found, tapped: done.size };
}

async function routes(page, base) {
  await open(page, base, '#/home');
  const ids = await page.evaluate(async () => { const D = await import('/data.js?v=17');
    const live = D.TRANSFERS.find(x => x.state === 'In progress' && x.marine), truck = D.TRANSFERS.find(x => x.state === 'In progress' && x.node === 'gantry'), sch = D.TRANSFERS.find(x => x.state === 'Scheduled' && !D.term(x.term).superhub), done = D.TRANSFERS.find(x => x.state === 'Completed');
    const smp = D.SAMPLES.find(x => x.decision === 'Pending' && x.status === 'Passed') || D.SAMPLES[0], b = D.BLENDS.find(x => x.state === 'In progress') || D.BLENDS[0];
    return { live: live && live.id, truck: truck && truck.id, sch: sch && sch.id, done: done && done.id, smp: smp && smp.id, b: b && b.id }; });
  return ['#/home', '#/home/insights', '#/home/map~all', '#/home/search', '#/terminals', '#/terminals/terminal~PLM', '#/terminals/terminal~CGK', '#/terminals/terminal~BIK', '#/terminals/terminal~PLM/tank~PLM~T-15',
    '#/transfers', ids.live && `#/transfers/transfer~${ids.live}`, ids.truck && `#/transfers/transfer~${ids.truck}`, ids.sch && `#/transfers/transfer~${ids.sch}`, ids.done && `#/transfers/transfer~${ids.done}`,
    '#/more', '#/more/settings', '#/more/quality', ids.smp && `#/more/sample~${ids.smp}`, '#/more/blending', ids.b && `#/more/batch~${ids.b}`, '#/more/hub', '#/more/hubArea~marine', '#/more/hubArea~tanks', '#/more/hubArea~lab', '#/more/whatif', '#/more/activity'].filter(Boolean);
}
module.exports = { sweepRoute, routes, open, edgeSwipe };

if (require.main === module) (async () => {
  const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
  const base = process.env.BASE || 'http://localhost:4173', VENDOR = path.resolve(__dirname, '..', 'app', 'vendor');
  const br = await chromium.launch(), only = process.argv[2] ? process.argv[2].split(',') : null;
  const ctx = await br.newContext({ viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true });
  await ctx.route(/(unpkg|jsdelivr|cdnjs)/, r => { const u = r.request().url(); return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(VENDOR, /react-dom/.test(u) ? 'react-dom.production.min.js' : 'react.production.min.js')) }); });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('tnops:session', JSON.stringify({ user: 'management', exp: Date.now() + 3600e3, keep: false })); localStorage.setItem('tnops:app', JSON.stringify({ installSeen: true, theme: 'dark' })); });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|ERR_|net::/.test(m.text())) errs.push(m.text()); });
  const rs = only || await routes(page, base); let total = 0, all = [];
  for (const r of rs) { const o = { errs, swipe: true, cap: +(process.env.CAP || 80) }; const { found, tapped } = await sweepRoute(page, base, r, o); total += tapped; all = all.concat(found); console.log(`${r}: ${tapped} controls${found.length ? '\n  ' + found.map(f => `${f.note ? '(note) ' : ''}${f.ctl || ''} → ${f.what}`).join('\n  ') : ''}`); }
  console.log(`\n${rs.length} screens, ${total} controls, ${all.filter(f => !f.note).length} findings`);
  await br.close();
})();
