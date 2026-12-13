// Builds sds/<code>.pdf, a full 16-section safety data sheet for every product in the catalogue, plus sds/index.json.
// Run after changing sds.js, sds-doc.js or the catalogue:   node tools/build-sds.mjs   (or: npm run sds)
// Optional: node tools/build-sds.mjs R92 MSX-15W40   builds only those codes.
// Uses the Chromium that Playwright drives (A4, header and "Page X of N" footer on every page).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readdirSync, unlinkSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// the simulation expects a browser; give it the little it touches
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
const url = f => pathToFileURL(join(root, f)).href;
const D = await import(url('data.js'));
const { ALL } = await import(url('sim/catalog.js') + '?v=42');
const { sdsDocHtml, sdsDocChrome, sdsDocCodes } = await import(url('sds-doc.js'));
const { sdsFor, sdsPdf } = await import(url('sds.js'));

const only = process.argv.slice(2), codes = sdsDocCodes(D, ALL).filter(c => !only.length || only.includes(c));
const out = join(root, 'sds'); mkdirSync(out, { recursive: true });
const date = process.env.SDS_DATE || new Date().toISOString().slice(0, 10);
const logo = 'data:image/png;base64,' + readFileSync(join(root, 'assets/logo-sds.png')).toString('base64'); // the red flame, on every page
const browser = await chromium.launch();
const ctx = await browser.newContext();
let done = 0;
async function worker(list) {
  const page = await ctx.newPage();
  for (const code of list) {
    const html = sdsDocHtml(code, D, { date }), ch = sdsDocChrome(code, D, { logo });
    await page.setContent(html, { waitUntil: 'load' });
    const file = join(root, sdsPdf(code).split('/').map(decodeURIComponent).join('/'));
    await page.pdf({ path: file, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: ch.header, footerTemplate: ch.footer, margin: { top: '30mm', bottom: '20mm', left: '16mm', right: '16mm' }, preferCSSPageSize: false });
    if (++done % 25 === 0) console.log(done + ' / ' + codes.length);
  }
  await page.close();
}
const N = 4, parts = Array.from({ length: N }, (_, i) => codes.filter((_, j) => j % N === i));
await Promise.all(parts.map(worker));
await browser.close();
// remove sheets for products no longer in the catalogue (full builds only)
if (!only.length) { const keep = new Set(codes.map(c => sdsPdf(c).slice(4))); readdirSync(out).filter(f => f.endsWith('.pdf') && !keep.has(f)).forEach(f => unlinkSync(join(out, f))); }
const index = sdsDocCodes(D, ALL).map(c => { const s = sdsFor(c, D); return { code: c, name: D.prod(c).label || c, type: s.type, signal: s.signal, file: sdsPdf(c) }; });
writeFileSync(join(out, 'index.json'), JSON.stringify({ date, count: index.length, sheets: index }, null, 1) + '\n');
console.log(`Built ${codes.length} safety data sheet${codes.length === 1 ? '' : 's'} into sds/ (${date}).`);
