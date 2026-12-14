// Brand tests: every page shows the red flame as its tab and home-screen icon, and Reports prints as an A4 company document.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const BASE = `http://localhost:${+(process.env.PORT || 4173)}`;

const PAGES = ['Terminal Network.dc.html', 'Blending.dc.html', 'Configuration.dc.html', 'Insights.dc.html', 'Inventory.dc.html', 'Network.dc.html', 'Performance.dc.html', 'Quality.dc.html', 'Reports.dc.html', 'Scenarios.dc.html', 'Scheduling.dc.html', 'Superhub.dc.html', 'Terminal Workspace.dc.html', 'Transfers.dc.html', 'wall.html', 'plant.html', 'login.html', 'index.html', 'app/index.html', 'tools/password.html'];
const links = (html, rel) => [...html.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(t => new RegExp(`rel="${rel}"`).test(t)).map(t => /href="([^"]+)"/.exec(t)[1]);
// decoded size and corner alpha of an image, measured by the browser
const measure = (page, url) => page.evaluate(async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return { w: im.naturalWidth, h: im.naturalHeight, corner: g.getImageData(0, 0, 1, 1).data[3] }; }, url);

test.describe('icons', () => {
  for (const p of PAGES) {
    test(`${p} links the flame as its tab and home-screen icon`, async ({ request }) => {
      const base = new URL(encodeURI(p), BASE + '/'), res = await request.get(base.href); expect(res.status()).toBe(200);
      const html = await res.text(), head = html.slice(0, html.indexOf('</head>'));
      const icons = links(head, 'icon'), touch = links(head, 'apple-touch-icon');
      expect(icons.length).toBeGreaterThan(0); expect(touch.length).toBe(1);
      for (const href of [...icons, ...touch]) {
        const r = await request.get(new URL(href, base).href);
        expect(r.status(), href).toBe(200); expect(r.headers()['content-type'], href).toMatch(/^image\//);
      }
    });
  }
  test('favicon.ico holds 16, 32 and 48 px images', async ({ request }) => {
    const b = await (await request.get('/favicon.ico')).body();
    expect(b.readUInt16LE(2)).toBe(1); // ICO
    const n = b.readUInt16LE(4), sizes = Array.from({ length: n }, (_, i) => b[6 + i * 16] || 256).sort((a, c) => a - c);
    expect(sizes).toEqual([16, 32, 48]);
  });
  test('the manifest icons resolve, with maskable ones, at the sizes they claim', async ({ page, request }) => {
    await page.goto('/app/manifest.webmanifest');
    const man = await (await request.get('/app/manifest.webmanifest')).json();
    expect(man.icons.filter(i => i.purpose === 'maskable').length).toBeGreaterThan(0);
    for (const i of man.icons) {
      const url = new URL(i.src, BASE + '/app/').href, r = await request.get(url); expect(r.status(), i.src).toBe(200);
      const m = await measure(page, url), [w, h] = i.sizes.split('x').map(Number);
      expect([m.w, m.h], i.src).toEqual([w, h]);
      if (i.purpose === 'maskable') expect(m.corner, i.src).toBe(255); // full bleed: the launcher crops it
    }
  });
  test('the apple-touch-icon is a solid 180 × 180 square', async ({ page }) => {
    await page.goto('/app/manifest.webmanifest');
    const m = await measure(page, BASE + '/app/icons/apple-touch-icon.png');
    expect(m).toEqual({ w: 180, h: 180, corner: 255 }); // iOS fills transparency with black, so none
  });
  test('the service worker precaches every icon the app links', async ({ request }) => {
    const sw = await (await request.get('/app/sw.js')).text(), man = await (await request.get('/app/manifest.webmanifest')).json();
    expect(sw).toMatch(/const CACHE = 'tn-app-v\d+'/);
    for (const i of man.icons) expect(sw, i.src).toContain(`'${i.src}'`);
    expect(sw).toContain("'icons/apple-touch-icon.png'");
  });
});

test.describe('report print', () => {
  test.beforeEach(async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'reports', terminalId: 'PLM', scope: 'network' }); await H.signIn(page);
  });
  test('Ctrl+P prints the A4 document: flame on every page, internal-use footer, white paper', async ({ page }) => {
    const errs = H.errors(page);
    await H.openConsole(page, '.rp-root'); await page.waitForTimeout(800);
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /favicon\.ico/);
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    const doc = page.locator('#rp-print-root .rpd');
    await expect(doc).toHaveCount(1);
    const css = await page.locator('#rp-print-root style').textContent();
    expect(css).toContain('@top-left'); expect(css).toContain('counter(pages)'); expect(css).toContain('Issued for internal reference use only');
    expect(css).toContain('size:A4');
    const head = decodeURIComponent(await page.locator('#rp-print-root .rpd-fbh img').getAttribute('src'));
    expect(head).toContain('data:image/png;base64,'); // the flame, inside the running header
    expect(head).toContain('Network operations report');
    await expect(doc).toContainText('Issued for internal reference use only');
    await expect(doc.locator('thead')).toHaveCount(2);
    await page.emulateMedia({ media: 'print' });
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
    await expect(page.locator('.rp-root')).toBeHidden();
    await expect(doc.locator('h1')).toBeVisible();
    expect(await doc.locator('h1').evaluate(e => getComputedStyle(e).color)).toBe('rgb(17, 17, 17)');
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThanOrEqual(2);
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    await expect(page.locator('#rp-print-root')).toHaveCount(0);
    expect(errs).toEqual([]);
  });
  test('the print button mounts the document, names the file and cleans up afterwards', async ({ page }) => {
    const errs = H.errors(page);
    await H.openConsole(page, '.rp-root');
    const before = await page.title();
    await page.evaluate(() => { window.print = () => { window.__printed = { html: document.getElementById('rp-print-root').innerHTML, title: document.title }; dispatchEvent(new Event('afterprint')); }; });
    await page.getByRole('button', { name: 'Print or save PDF' }).click();
    await page.waitForFunction(() => window.__printed);
    const p = await page.evaluate(() => window.__printed);
    expect(p.title).toMatch(/^Network operations report \d\d \w{3} \d{4}$/);
    expect(p.html).toContain('Issued for internal reference use only');
    expect(p.html).toMatch(/Generated \d\d \w{3} \d{4}, \d\d:\d\d WIB/);
    await expect(page.locator('#rp-print-root')).toHaveCount(0);
    expect(await page.title()).toBe(before);
    expect(errs).toEqual([]);
  });
  test('the standalone document prints to PDF for a terminal, with and without margin boxes', async ({ page, browser }) => {
    await H.openConsole(page, '.rp-root');
    for (const marginBoxes of [true, false]) {
      const html = await page.evaluate(async mb => {
        const D = await import(new URL('./data.js?v=17', document.baseURI).href), R = await import(new URL('./reports.js?v=2', document.baseURI).href);
        const logo = await fetch('assets/logo-sds.png').then(r => r.blob()).then(b => new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); }));
        return R.reportDocHtml(D, { days: 30, terminalId: 'PLM' }, { logo, marginBoxes: mb });
      }, marginBoxes);
      expect(html).toContain('Integrated Terminal Jakarta operations report');
      expect(html).toContain('Issued for internal reference use only');
      const p2 = await browser.newPage(), errs = H.errors(p2);
      await p2.setContent(html, { waitUntil: 'load' }); await p2.emulateMedia({ media: 'print' });
      if (!marginBoxes) await expect(p2.locator('.rpd-fbh img')).toBeVisible(); // header on the first page instead
      else await expect(p2.locator('.rpd-fbh img')).toBeHidden();
      const pdf = await p2.pdf({ preferCSSPageSize: true, printBackground: true });
      expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
      expect(errs).toEqual([]);
      await p2.close();
    }
  });
});
