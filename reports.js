// Reports: daily history for a terminal or the network over 7 or 30 days: stock, receipts and dispatches, losses and
// gains, ships and trucks, demurrage. Export to Excel (real .xlsx via SheetJS, CSV if it cannot load) and print to PDF.
// Built as React elements from data.js so it updates with every tick. Printing (the button or Ctrl/Cmd+P) swaps the
// page for an A4 company document in the safety data sheets' style: see reportPrint() below.
import { day, hhmm, MON } from './sim/clock.js?v=42';

const usd = v => '$' + Math.round(v).toLocaleString('en-US');
const pct = (v, dp = 2) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(dp) + '%';

export function reportModel(D, o) {
  const t = o.terminalId ? D.term(o.terminalId) : null, net = !t || t.superhub;
  const rows = net ? D.networkHistory(o.days) : D.dailyHistory(t, o.days);
  const tot = k => rows.reduce((a, r) => a + (r[k] || 0), 0);
  const first = rows[0], last = rows[rows.length - 1], thr = tot('rec') + tot('dis');
  const terms = net ? D.TERMINALS.filter(x => !x.superhub) : [t];
  const byTerm = terms.map(x => { const h = D.dailyHistory(x, o.days), s = h.reduce((a, r) => ({ rec: a.rec + r.rec, dis: a.dis + r.dis, lg: a.lg + r.lgKl, dem: a.dem + r.demurrage }), { rec: 0, dis: 0, lg: 0, dem: 0 }); return { t: x, close: h[h.length - 1].close, ...s, lgPct: s.rec + s.dis ? s.lg / (s.rec + s.dis) * 100 : 0 }; });
  return { t, net, title: net ? 'Network' : t.name, rows, first, last, rec: tot('rec'), dis: tot('dis'), lg: tot('lgKl'), lgPct: thr ? tot('lgKl') / thr * 100 : 0, ships: tot('ships'), trucks: tot('trucks'), dem: tot('demurrage'), byTerm };
}

// stock line over the period, with receipts (up) and dispatches (down) as bars on one kL axis below it
function charts(h, D, M, w) {
  const W = Math.max(320, w || 900), H1 = 170, H2 = 120, L = 64, R = 12, T = 14, n = M.rows.length, iw = W - L - R, X = i => L + (n > 1 ? i / (n - 1) : 0.5) * iw, bw = Math.max(3, iw / n * 0.36);
  const vmax = Math.max(...M.rows.map(r => r.close)) * 1.06, vmin = Math.min(...M.rows.map(r => r.close)) * 0.9, Y = v => T + (1 - (v - vmin) / (vmax - vmin || 1)) * (H1 - T - 22);
  const line = M.rows.map((r, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(r.close).toFixed(1)).join('');
  const qmax = Math.max(1, ...M.rows.map(r => Math.max(r.rec, r.dis))), mid = H2 / 2, Q = v => v / qmax * (mid - 12);
  const step = n > 14 ? Math.ceil(n / 8) : 1, ticks = (lo, hi) => { const s = Math.pow(10, Math.floor(Math.log10((hi - lo) / 3 || 1))); const k = Math.ceil((hi - lo) / 3 / s) * s; const out = []; for (let v = Math.ceil(lo / k) * k; v <= hi; v += k) out.push(v); return out; };
  return h('div', { className: 'rp-charts' },
    h('div', { className: 'rp-ch' }, h('div', { className: 'rp-cht' }, h('b', null, 'Closing stock'), h('span', null, 'kL, end of each day')),
      h('svg', { width: W, height: H1, viewBox: `0 0 ${W} ${H1}`, role: 'img', 'aria-label': `Closing stock over ${n} days, from ${D.fmt(M.first.close)} to ${D.fmt(M.last.close)} kL` },
        ...ticks(vmin, vmax).map(v => h('g', { key: 'y' + v }, h('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), className: 'rp-grid' }), h('text', { x: L - 8, y: Y(v) + 4, textAnchor: 'end', className: 'rp-tk' }, D.fmt(v)))),
        h('path', { d: line + `L${X(n - 1)} ${H1 - 22}L${X(0)} ${H1 - 22}Z`, className: 'rp-area' }), h('path', { d: line, className: 'rp-line' }),
        ...M.rows.map((r, i) => (i % step === 0 && i < n - 1 - step / 2) || i === n - 1 ? h('text', { key: 'x' + i, x: X(i), y: H1 - 6, textAnchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', className: 'rp-tk' }, r.date) : null).filter(Boolean),
        ...M.rows.map((r, i) => h('circle', { key: 'p' + i, cx: X(i), cy: Y(r.close), r: 6, fill: 'transparent' }, h('title', null, `${r.date}: ${D.fmt(r.close)} kL`))))),
    h('div', { className: 'rp-ch' }, h('div', { className: 'rp-cht' }, h('b', null, 'Receipts and dispatches'), h('span', { className: 'rp-leg' }, h('i', { className: 'in' }), 'Received', h('i', { className: 'out' }), 'Dispatched')),
      h('svg', { width: W, height: H2, viewBox: `0 0 ${W} ${H2}`, role: 'img', 'aria-label': `Daily receipts and dispatches over ${n} days` },
        h('line', { x1: L, x2: W - R, y1: mid, y2: mid, className: 'rp-ax' }), h('text', { x: L - 8, y: 14, textAnchor: 'end', className: 'rp-tk' }, D.fmt(qmax)), h('text', { x: L - 8, y: H2 - 6, textAnchor: 'end', className: 'rp-tk' }, D.fmt(qmax)),
        ...M.rows.flatMap((r, i) => [h('rect', { key: 'r' + i, x: X(i) - bw / 2, y: mid - Q(r.rec), width: bw, height: Math.max(0.5, Q(r.rec)), rx: 1.5, className: 'rp-in' }, h('title', null, `${r.date}: received ${D.fmt(r.rec)} kL`)),
          h('rect', { key: 'd' + i, x: X(i) - bw / 2, y: mid + 1, width: bw, height: Math.max(0.5, Q(r.dis)), rx: 1.5, className: 'rp-out' }, h('title', null, `${r.date}: dispatched ${D.fmt(r.dis)} kL`))]))));
}

export function reportView(h, D, o) {
  live = { D, o };
  const M = reportModel(D, o), tz = M.t && !M.net ? M.t.tz : 'WIB';
  const kpis = [['Closing stock', D.fmt(M.last.close), 'kL'], ['Received', D.fmt(M.rec), 'kL'], ['Dispatched', D.fmt(M.dis), 'kL'], ['Losses and gains', pct(M.lgPct, 3), `${D.sgn(M.lg)} kL`], ['Ships', String(M.ships), 'calls'], ['Trucks loaded', D.fmt(M.trucks), ''], ['Demurrage', usd(M.dem), '']];
  return h('div', { className: 'rp-root' }, h('style', null, RP_CSS),
    h('header', { className: 'rp-head' },
      h('div', { className: 'rp-ti' }, h('h1', null, `${M.title} · last ${o.days} days`), h('p', null, `${M.rows[0].date} to ${M.last.date} · generated ${D.tm(D.NOW, tz, { date: true })}`)),
      h('div', { className: 'rp-ctl rp-noprint' },
        h('span', { className: 'rp-seg', role: 'group', 'aria-label': 'Period' }, ...[7, 30].map(d => h('button', { key: d, type: 'button', 'aria-pressed': o.days === d ? 'true' : 'false', onClick: () => o.setDays(d) }, `${d} days`))),
        h('span', { className: 'rp-seg', role: 'group', 'aria-label': 'Scope' }, h('button', { type: 'button', 'aria-pressed': M.net ? 'true' : 'false', onClick: () => o.setNet(true) }, 'Network'), h('button', { type: 'button', 'aria-pressed': M.net ? 'false' : 'true', onClick: () => o.setNet(false), disabled: !o.canTerm }, o.termLabel)),
        h('button', { type: 'button', className: 'rp-btn', onClick: () => exportXlsx(D, M, o) }, 'Download Excel'),
        h('button', { type: 'button', className: 'rp-btn rp-pri', onClick: () => printReport() }, 'Print or save PDF'))),
    h('section', { className: 'rp-kpis', 'aria-label': 'Totals for the period' }, ...kpis.map(([l, v, u]) => h('div', { key: l }, h('span', null, l), h('b', null, v, u ? h('small', null, ' ' + u) : null)))),
    charts(h, D, M, o.chartW),
    h('section', { className: 'rp-sec' }, h('h2', null, 'Daily movements'),
      h('div', { className: 'rp-tw' }, h('table', { className: 'rp-t' },
        h('thead', null, h('tr', null, ...['Date', 'Opening kL', 'Received kL', 'of which ship', 'pipeline', 'road', 'Dispatched kL', 'Gain or loss', 'Closing kL', 'Ships', 'Trucks', 'Demurrage'].map(x => h('th', { key: x }, x)))),
        h('tbody', null, ...M.rows.slice().reverse().map(r => h('tr', { key: r.day }, h('td', null, r.date), h('td', null, D.fmt(r.open)), h('td', null, D.fmt(r.rec)), h('td', null, r.shipIn ? D.fmt(r.shipIn) : '—'), h('td', null, r.pipeIn ? D.fmt(r.pipeIn) : '—'), h('td', null, r.roadIn ? D.fmt(r.roadIn) : '—'), h('td', null, D.fmt(r.dis)),
          h('td', { className: Math.abs(r.lgPct) > D.LG_TOL ? 'rp-bad' : '' }, `${pct(r.lgPct, 3)} · ${D.sgn(r.lgKl)}`), h('td', null, D.fmt(r.close)), h('td', null, r.ships || '—'), h('td', null, r.trucks ? D.fmt(r.trucks) : '—'), h('td', null, r.demurrage ? usd(r.demurrage) : '—')))),
        h('tfoot', null, h('tr', null, h('td', null, 'Period'), h('td', null, D.fmt(M.first.open)), h('td', null, D.fmt(M.rec)), h('td', null, ''), h('td', null, ''), h('td', null, ''), h('td', null, D.fmt(M.dis)), h('td', null, `${pct(M.lgPct, 3)} · ${D.sgn(M.lg)}`), h('td', null, D.fmt(M.last.close)), h('td', null, M.ships), h('td', null, D.fmt(M.trucks)), h('td', null, usd(M.dem))))))),
    M.net ? h('section', { className: 'rp-sec' }, h('h2', null, 'By terminal'),
      h('div', { className: 'rp-tw' }, h('table', { className: 'rp-t' },
        h('thead', null, h('tr', null, ...['Terminal', 'Closing kL', 'Received kL', 'Dispatched kL', 'Gain or loss', 'Demurrage'].map(x => h('th', { key: x }, x)))),
        h('tbody', null, ...M.byTerm.map(x => h('tr', { key: x.t.id, className: 'rp-click', onClick: () => o.onTerm(x.t.id) }, h('td', null, x.t.short || x.t.name), h('td', null, D.fmt(x.close)), h('td', null, D.fmt(x.rec)), h('td', null, D.fmt(x.dis)), h('td', { className: Math.abs(x.lgPct) > D.LG_TOL ? 'rp-bad' : '' }, `${pct(x.lgPct, 3)} · ${D.sgn(x.lg)}`), h('td', null, x.dem ? usd(x.dem) : '—'))))))) : null,
    h('p', { className: 'rp-note' }, `Losses and gains tolerance ±${D.LG_TOL.toFixed(2)}% of the volume moved. Demurrage in US dollars from charter rates.`));
}

// Excel: one workbook, one sheet per table. SheetJS loads on first use; without it the daily table downloads as CSV.
function load(src) { return new Promise((res, rej) => { if (window.XLSX) return res(window.XLSX); const s = document.createElement('script'); s.src = src; s.onload = () => res(window.XLSX); s.onerror = rej; document.head.appendChild(s); }); }
function sheetRows(D, M) {
  const daily = [['Date', 'Opening kL', 'Received kL', 'Ship kL', 'Pipeline kL', 'Road kL', 'Dispatched kL', 'Gain or loss kL', 'Gain or loss %', 'Closing kL', 'Ships', 'Trucks', 'Demurrage USD'], ...M.rows.map(r => [r.date, r.open, r.rec, r.shipIn, r.pipeIn, r.roadIn, r.dis, r.lgKl, +r.lgPct.toFixed(3), r.close, r.ships, r.trucks, r.demurrage])];
  const terms = [['Terminal', 'Closing kL', 'Received kL', 'Dispatched kL', 'Gain or loss kL', 'Gain or loss %', 'Demurrage USD'], ...M.byTerm.map(x => [x.t.name, x.close, x.rec, x.dis, x.lg, +x.lgPct.toFixed(3), x.dem])];
  const summary = [['Report', `${M.title} · last ${M.rows.length} days`], ['Period', `${M.rows[0].date} to ${M.last.date}`], ['Generated', D.tm(D.NOW, 'WIB', { date: true })], [], ['Closing stock kL', M.last.close], ['Received kL', M.rec], ['Dispatched kL', M.dis], ['Gain or loss kL', M.lg], ['Gain or loss %', +M.lgPct.toFixed(3)], ['Ship calls', M.ships], ['Trucks loaded', M.trucks], ['Demurrage USD', M.dem]];
  return { summary, daily, terms };
}
async function exportXlsx(D, M, o) {
  const S = sheetRows(D, M), name = `${M.title} report ${M.last.date}`.replace(/[^\w\- ]+/g, '');
  try {
    const X = await load('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'), wb = X.utils.book_new();
    [['Summary', S.summary], ['Daily movements', S.daily], ['By terminal', S.terms]].forEach(([n, rows]) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map((_, i) => ({ wch: i ? 14 : 26 })); X.utils.book_append_sheet(wb, ws, n); });
    X.writeFile(wb, name + '.xlsx'); o.toast && o.toast('Report downloaded as Excel.');
  } catch (e) {
    const csv = S.daily.map(r => r.map(v => typeof v === 'string' && /[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(',')).join('\n'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '.csv'; document.body.appendChild(a); a.click(); a.remove(); o.toast && o.toast('Excel could not load, so the daily table downloaded as CSV.');
  }
}

export const RP_CSS = `
.rp-root{display:flex;flex-direction:column;gap:28px;min-width:0}
.rp-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px 24px}
.rp-ti h1{margin:0;font-size:30px;font-weight:500;letter-spacing:-.025em;line-height:1.1}
.rp-ti p{margin:6px 0 0;font-size:12.5px;color:var(--ink3)}
.rp-ctl{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.rp-seg{display:inline-flex;border:1px solid var(--line);border-radius:var(--r-c);overflow:hidden}
.rp-seg button{border:0;background:transparent;color:var(--ink);height:32px;padding:0 12px;font-size:12.5px;white-space:nowrap}
.rp-seg button[aria-pressed="true"]{background:var(--ink);color:var(--surf)}
.rp-seg button:disabled{opacity:.4;cursor:not-allowed}
.rp-btn{height:32px;padding:0 14px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--ink);font-size:12.5px;white-space:nowrap}
.rp-btn:hover{background:var(--surf2)}
.rp-pri{background:var(--acc);border-color:var(--acc);color:var(--accInk)}
.rp-pri:hover{background:var(--acc);filter:brightness(1.08)}
.rp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:22px}
.rp-kpis>div{display:flex;flex-direction:column;gap:4px;border-top:2px solid var(--line);padding-top:10px;min-width:0}
.rp-kpis span{font-size:12.5px;color:var(--ink3)}
.rp-kpis b{font-size:26px;font-weight:300;letter-spacing:-.03em;white-space:nowrap}
.rp-kpis small{font-size:12px;color:var(--ink3);letter-spacing:0}
.rp-charts{display:flex;flex-direction:column;gap:14px;background:var(--surf);border:1px solid var(--pBd);border-radius:var(--r-p);padding:16px 16px 10px;min-width:0;overflow:hidden}
.rp-ch svg{display:block;max-width:100%}
.rp-cht{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;padding-bottom:4px}
.rp-cht b{font-weight:500;font-size:13.5px}
.rp-cht span{font-size:12px;color:var(--ink3);display:inline-flex;align-items:center;gap:6px}
.rp-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-left:8px}
.rp-leg i.in,.rp-in{fill:var(--acc);background:var(--acc)}
.rp-leg i.out,.rp-out{fill:var(--ink3);background:var(--ink3)}
.rp-grid{stroke:var(--line2)}.rp-ax{stroke:var(--line)}
.rp-tk{font-size:11px;fill:var(--ink3)}
.rp-line{fill:none;stroke:var(--acc);stroke-width:2;stroke-linejoin:round}
.rp-area{fill:var(--acc);opacity:.1}
.rp-sec{display:flex;flex-direction:column;gap:10px;min-width:0}
.rp-sec h2{margin:0;font-size:19px}
.rp-tw{overflow-x:auto;background:var(--surf);border:1px solid var(--pBd);border-radius:var(--r-p)}
.rp-t{border-collapse:collapse;width:100%;min-width:880px;font-size:12.5px;font-variant-numeric:tabular-nums}
.rp-t th{font-weight:500;color:var(--ink3);text-align:right;padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
.rp-t td{text-align:right;padding:8px 12px;border-top:1px solid var(--line2);white-space:nowrap}
.rp-t th:first-child,.rp-t td:first-child{text-align:left}
.rp-t tfoot td{font-weight:500;border-top:1px solid var(--line);background:var(--surf2)}
.rp-click{cursor:pointer}.rp-click:hover td{background:var(--surf2)}
.rp-bad{color:var(--critInk)}
.rp-note{margin:0;font-size:12px;color:var(--ink3);max-width:760px}
`;

// ---------------------------------------------------------------------------------------------------------------
// Print document. One A4 company report built from the same model: the red flame, title and scope at the top of
// every page, and "Page X of N", the generation time (WIB) and the internal-use line at the foot of every page,
// all in @page margin boxes (Chrome and Edge 131+). Browsers without margin boxes get the header on the first page
// and the footer at the end instead, so nothing is faked. White paper and dark ink whatever the app theme.
// In the console the document is mounted as a direct child of <body> on beforeprint, and the print stylesheet
// hides everything else, so the button and Ctrl/Cmd+P print exactly the same thing.
export const REPORT_ISSUE = 'Issued for internal reference use only'; // the wording of SDS_ISSUE in sds-doc.js
const FONT = "Carlito, Calibri, 'DejaVu Sans', Arial, sans-serif"; // the safety data sheets' type
const NAVY = '#1f4e86', RED = '#b00012';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cssStr = s => '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\A ') + '"';
const pad2 = n => String(n).padStart(2, '0');
const dayDate = d => { const x = new Date(d * 864e5); return `${pad2(x.getUTCDate())} ${MON[x.getUTCMonth()]} ${x.getUTCFullYear()}`; }; // history rows count local days since 1970
const dash = v => v ? v : '—';

// a string twin of React.createElement, so the screen's chart code draws the print charts too
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const ATTR = { className: 'class', textAnchor: 'text-anchor', strokeWidth: 'stroke-width' };
function hs(tag, props, ...kids) {
  let a = '';
  for (const k in props || {}) { const v = props[k]; if (k === 'key' || v == null || v === false || typeof v === 'function') continue; a += ` ${ATTR[k] || k}="${esc(v)}"`; }
  return new Raw(`<${tag}${a}>${kids.flat(Infinity).filter(c => c != null && c !== false).map(c => c instanceof Raw ? c.s : esc(c)).join('')}</${tag}>`);
}

// the running header as one small SVG picture: flame, title and scope on the left, time and the internal-use line on the right
function headSvg(logo, t1, t2, r1, r2) {
  const W = 672, H = 46, lh = 30, lw = lh * 144 / 122, x = logo ? 44 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
    + (logo ? `<image x="0" y="${H - 7 - lh}" width="${lw.toFixed(1)}" height="${lh}" href="${logo}" xlink:href="${logo}"/>` : '')
    + `<g font-family="${FONT.replace(/"/g, '')}">`
    + `<text x="${x}" y="${H - 24}" font-size="15.3" font-weight="700" fill="#111">${esc(t1)}</text>`
    + `<text x="${x}" y="${H - 10}" font-size="11.4" fill="#333">${esc(t2)}</text>`
    + `<text x="${W}" y="${H - 24}" font-size="11.4" text-anchor="end" fill="#333">${esc(r1)}</text>`
    + `<text x="${W}" y="${H - 10}" font-size="11.4" font-weight="700" text-anchor="end" fill="${RED}">${esc(r2)}</text>`
    + `</g><rect x="0" y="${H - 1.6}" width="${W}" height="1.6" fill="#222"/></svg>`;
}

// margin boxes: Chromium 131+ (Chrome, Edge). Others print the in-flow fallback header and footer.
const marginBoxes = () => { try { const m = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent); return !!m && +m[1] >= 131; } catch (e) { return false; } };

export function reportPrint(D, o, opt = {}) {
  const M = reportModel(D, o), logo = opt.logo === undefined ? LOGO : opt.logo, mb = opt.marginBoxes ?? marginBoxes();
  const scope = M.net ? 'Network' : M.t.name, title = `${scope} operations report`;
  const from = dayDate(M.rows[0].day), to = dayDate(M.last.day), period = `${from.slice(-4) === to.slice(-4) ? from.slice(0, -5) : from} to ${to}`;
  const stamp = `Generated ${day(D.NOW, 'WIB', true)}, ${hhmm(D.NOW, 'WIB')} WIB`;
  const head = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(headSvg(logo, title, `Last ${o.days} days · ${period}`, stamp, REPORT_ISSUE));
  const foot = `font:8.5pt/1.3 ${FONT};color:#222;vertical-align:top;padding-top:4px;border-top:1px solid #222`;
  const css = `
@page{size:A4;margin:${mb ? '30mm 16mm 20mm' : '16mm 16mm 16mm'}!important;
  ${mb ? `@top-left{content:url("${head}");vertical-align:bottom;width:100%;padding-bottom:5mm}
  @bottom-left{content:"Page " counter(page) " of " counter(pages);${foot};font-weight:700}
  @bottom-right{content:${cssStr(stamp + '  ·  ' + REPORT_ISSUE)};${foot};text-align:right;white-space:pre}` : ''}
}
.rpd{font:9.6pt/1.42 ${FONT};color:#111;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rpd *{box-sizing:border-box}.rpd b{font-weight:700}
.rpd-fb{display:none}.rpd.nomb .rpd-fb{display:block}
.rpd-fbh img{display:block;width:100%;height:auto;margin:0 0 14px}
.rpd-fbf{margin-top:16px;padding-top:4px;border-top:1px solid #222;font-size:8.5pt;color:#222}
.rpd-title{margin:0 0 14px}
.rpd-title h1{margin:0;font-size:17pt;line-height:1.2;font-weight:700}
.rpd-title p{margin:3px 0 0;color:#333}
.rpd-sec{margin:0 0 16px}
.rpd-bar{margin:0 0 8px;background:${NAVY};color:#fff;font-weight:700;font-size:10.5pt;line-height:1.4;padding:3px 8px;border:1px solid #222;break-after:avoid;page-break-after:avoid}
.rpd-kpis{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid #888;break-inside:avoid}
.rpd-kpis>div{display:flex;flex-direction:column;justify-content:space-between;gap:4px;padding:5px 6px 6px;border-left:1px solid #c6cbd1}
.rpd-kpis>div:first-child{border-left:0}
.rpd-kpis span{font-size:8.5pt;line-height:1.2;color:#444}
.rpd-kpis b{font-size:13pt;line-height:1.1;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.rpd-kpis small{display:block;font-size:8.5pt;font-weight:400;color:#444;margin-top:1px}
.rpd .rp-charts{display:flex;flex-direction:column;gap:10px;break-inside:avoid;padding:0;border:0;border-radius:0;background:none;overflow:visible}
.rpd .rp-ch{break-inside:avoid}
.rpd .rp-ch svg{display:block;width:100%;height:auto;overflow:visible}
.rpd .rp-cht{display:flex;flex-wrap:wrap;gap:2px 12px;align-items:baseline;margin:0 0 2px}
.rpd .rp-cht b{font-size:10pt}
.rpd .rp-cht span{font-size:8.5pt;color:#444;display:inline-flex;align-items:center;gap:5px}
.rpd .rp-leg i{display:inline-block;width:9px;height:9px;margin-left:8px}
.rpd .rp-leg i.in,.rpd .rp-in{fill:${NAVY};background:${NAVY}}
.rpd .rp-leg i.out,.rpd .rp-out{fill:#9aa1a9;background:#9aa1a9}
.rpd .rp-grid{stroke:#e1e4e8}.rpd .rp-ax{stroke:#555}
.rpd .rp-tk{font-size:11px;fill:#333}
.rpd .rp-line{fill:none;stroke:${NAVY};stroke-width:1.8;stroke-linejoin:round}
.rpd .rp-area{fill:${NAVY};opacity:.08}
.rpd-t{width:100%;border-collapse:collapse;border:1px solid #888;font-size:8.5pt;line-height:1.3;font-variant-numeric:tabular-nums;break-inside:auto}
.rpd-t thead{display:table-header-group}
.rpd-t tfoot{display:table-row-group}
.rpd-t tr{break-inside:avoid;page-break-inside:avoid}
.rpd-t th{background:#e8edf4;font-weight:700;text-align:right;vertical-align:bottom;padding:3px 5px;border:1px solid #888}
.rpd-t td{text-align:right;padding:2.5px 5px;border-bottom:1px solid #d5d9de;white-space:nowrap}
.rpd-t th:first-child,.rpd-t td:first-child{text-align:left}
.rpd-t tbody tr:nth-child(even) td{background:#f5f7f9}
.rpd-t tfoot td{font-weight:700;border-top:1.2px solid #222;border-bottom:0}
.rpd-t td.bad{color:${RED};font-weight:700}
.rpd-note{margin:0;font-size:8.5pt;color:#333}
`;
  const kpis = [['Closing stock', D.fmt(M.last.close), 'kL'], ['Received', D.fmt(M.rec), 'kL'], ['Dispatched', D.fmt(M.dis), 'kL'], ['Losses and gains', pct(M.lgPct, 3), `${D.sgn(M.lg)} kL`], ['Ships', String(M.ships), 'calls'], ['Trucks loaded', D.fmt(M.trucks), 'trucks'], ['Demurrage', usd(M.dem), 'US dollars']];
  const bad = v => Math.abs(v) > D.LG_TOL ? ' class="bad"' : '', sum = k => M.rows.reduce((a, r) => a + (r[k] || 0), 0);
  const daily = `<table class="rpd-t"><thead>
<tr><th rowspan="2">Date</th><th rowspan="2">Opening kL</th><th colspan="4" style="text-align:center">Received kL</th><th rowspan="2">Dispatched kL</th><th colspan="2" style="text-align:center">Gain or loss</th><th rowspan="2">Closing kL</th><th rowspan="2">Ships</th><th rowspan="2">Trucks</th><th rowspan="2">Demurrage USD</th></tr>
<tr><th>Total</th><th>Ship</th><th>Pipeline</th><th>Road</th><th>kL</th><th>%</th></tr></thead><tbody>`
    + M.rows.map(r => `<tr><td>${esc(r.date)}</td><td>${D.fmt(r.open)}</td><td>${D.fmt(r.rec)}</td><td>${dash(r.shipIn && D.fmt(r.shipIn))}</td><td>${dash(r.pipeIn && D.fmt(r.pipeIn))}</td><td>${dash(r.roadIn && D.fmt(r.roadIn))}</td><td>${D.fmt(r.dis)}</td><td${bad(r.lgPct)}>${D.sgn(r.lgKl)}</td><td${bad(r.lgPct)}>${pct(r.lgPct, 3)}</td><td>${D.fmt(r.close)}</td><td>${dash(r.ships)}</td><td>${dash(r.trucks && D.fmt(r.trucks))}</td><td>${dash(r.demurrage && usd(r.demurrage))}</td></tr>`).join('')
    + `</tbody><tfoot><tr><td>Period</td><td>${D.fmt(M.first.open)}</td><td>${D.fmt(M.rec)}</td>${['shipIn', 'pipeIn', 'roadIn'].map(k => `<td>${dash(sum(k) && D.fmt(sum(k)))}</td>`).join('')}<td>${D.fmt(M.dis)}</td><td${bad(M.lgPct)}>${D.sgn(M.lg)}</td><td${bad(M.lgPct)}>${pct(M.lgPct, 3)}</td><td>${D.fmt(M.last.close)}</td><td>${M.ships}</td><td>${D.fmt(M.trucks)}</td><td>${usd(M.dem)}</td></tr></tfoot></table>`;
  const byTerm = M.net ? `<section class="rpd-sec"><h2 class="rpd-bar">By terminal</h2><table class="rpd-t"><thead><tr><th>Terminal</th><th>Closing kL</th><th>Received kL</th><th>Dispatched kL</th><th>Gain or loss kL</th><th>Gain or loss %</th><th>Demurrage USD</th></tr></thead><tbody>`
    + M.byTerm.map(x => `<tr><td>${esc(x.t.name)}</td><td>${D.fmt(x.close)}</td><td>${D.fmt(x.rec)}</td><td>${D.fmt(x.dis)}</td><td${bad(x.lgPct)}>${D.sgn(x.lg)}</td><td${bad(x.lgPct)}>${pct(x.lgPct, 3)}</td><td>${dash(x.dem && usd(x.dem))}</td></tr>`).join('')
    + '</tbody></table></section>' : '';
  const body = `<div class="rpd${mb ? '' : ' nomb'}">
<div class="rpd-fb rpd-fbh"><img src="${head}" alt=""></div>
<div class="rpd-title"><h1>${esc(title)}</h1><p>Daily figures for the last ${o.days} days, ${esc(period)}. Volumes in kilolitres (kL), demurrage in US dollars.</p></div>
<section class="rpd-sec"><h2 class="rpd-bar">Summary for the period</h2><div class="rpd-kpis">${kpis.map(([l, v, u]) => `<div><span>${esc(l)}</span><b>${esc(v)}<small>${esc(u)}</small></b></div>`).join('')}</div></section>
<section class="rpd-sec"><h2 class="rpd-bar">Stock and movements</h2>${charts(hs, D, M, 672)}</section>
<section class="rpd-sec"><h2 class="rpd-bar">Daily movements</h2>${daily}</section>
${byTerm}
<p class="rpd-note">Losses and gains tolerance ±${D.LG_TOL.toFixed(2)}% of the volume moved; figures outside it are in red. Demurrage in US dollars from charter rates.</p>
<div class="rpd-fb rpd-fbf">${esc(stamp)} · ${REPORT_ISSUE}</div>
</div>`;
  return { title, file: `${title} ${to}`, css, body, head };
}

// the whole document on its own, e.g. for page.pdf() or a new window
export function reportDocHtml(D, o, opt) {
  const P = reportPrint(D, o, opt);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(P.file)}</title><style>${P.css}html,body{margin:0;background:#fff}</style></head><body>${P.body}</body></html>`;
}

// in the console: the flame for the header, the document mounted around each print, the page itself hidden on paper
let live = null, LOGO = null, keptTitle = null;
const logoReady = typeof fetch === 'function' && typeof FileReader === 'function'
  ? fetch(new URL('./assets/logo-sds.png', import.meta.url)).then(r => r.ok ? r.blob() : null).then(b => b && new Promise(res => { const fr = new FileReader(); fr.onload = () => res(LOGO = fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b); })).catch(() => null)
  : Promise.resolve(null);
const HOST_CSS = `#rp-print-root{display:none}
@media print{html,body{background:#fff!important;height:auto!important;min-height:0!important;overflow:visible!important;margin:0!important;color-scheme:light}
body>*:not(#rp-print-root){display:none!important}#rp-print-root{display:block!important}#rp-print-root,#rp-print-root *{visibility:visible!important}}`;
function mountPrint() {
  // only on the Reports page, and not over an open safety data sheet, which prints itself
  if (!live || typeof document === 'undefined' || !document.querySelector('.rp-root') || document.querySelector('.sds-print')) return null;
  const P = reportPrint(live.D, live.o);
  let root = document.getElementById('rp-print-root');
  if (!root) { root = document.createElement('div'); root.id = 'rp-print-root'; root.setAttribute('aria-hidden', 'true'); document.body.appendChild(root); }
  root.innerHTML = `<style>${P.css}${HOST_CSS}</style>${P.body}`;
  if (keptTitle == null) keptTitle = document.title;
  document.title = P.file; // the suggested file name for Save as PDF
  return root;
}
function unmountPrint() {
  const root = typeof document !== 'undefined' && document.getElementById('rp-print-root'); if (root) root.remove();
  if (keptTitle != null) { document.title = keptTitle; keptTitle = null; }
}
export async function printReport() {
  await logoReady;
  const root = mountPrint(); if (!root) return;
  const img = root.querySelector('img'); try { if (img && img.decode) await img.decode(); } catch (e) {}
  window.print();
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('beforeprint', mountPrint);
  window.addEventListener('afterprint', unmountPrint);
}
