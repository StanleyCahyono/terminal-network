// Shared test helpers: React comes from the vendored copy (no CDN in tests), sign-in, opening a console screen, error capture.
const fs = require('fs'), path = require('path');
const VENDOR = path.resolve(__dirname, '..', 'app', 'vendor');
const REACT = fs.readFileSync(path.join(VENDOR, 'react.production.min.js')), RDOM = fs.readFileSync(path.join(VENDOR, 'react-dom.production.min.js'));
exports.USER = process.env.TN_USER || 'management';
exports.vendorReact = async ctx => ctx.route(/(unpkg|jsdelivr|cdnjs)/, r => { const u = r.request().url(); if (/react-dom/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: RDOM }); if (/react/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: REACT }); return r.continue(); });
exports.errors = page => { const out = []; page.on('pageerror', e => out.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|ERR_|net::/.test(m.text())) out.push(m.text()); }); return out; };
// tests sign in with a session record (as the sign-in page writes it), so no password is kept in the repository
exports.signIn = async (page, user = exports.USER) => page.addInitScript(u => { localStorage.setItem('tnops:session', JSON.stringify({ user: u, exp: Date.now() + 3600e3, keep: false })); }, user);
exports.shell = async (ctx, o) => ctx.addInitScript(s => { const v = JSON.parse(localStorage.getItem('tnops:shell') || '{}'); Object.assign(v, { v: 3 }, s); localStorage.setItem('tnops:shell', JSON.stringify(v)); }, o);
exports.openConsole = async (page, ready = 'nav[aria-label="Primary"]') => { await page.goto('/Terminal%20Network.dc.html?console'); await page.waitForSelector(ready, { timeout: 20000 }); };
