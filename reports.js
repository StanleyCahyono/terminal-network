// Reports: daily history for a terminal or the network over 7 or 30 days: stock, receipts and dispatches, losses and
// gains, ships and trucks, demurrage. Export to Excel (real .xlsx via SheetJS, CSV if it cannot load) and print to PDF.
// Built as React elements from data.js so it updates with every tick.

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
  const M = reportModel(D, o), tz = M.t && !M.net ? M.t.tz : 'WIB';
  const kpis = [['Closing stock', D.fmt(M.last.close), 'kL'], ['Received', D.fmt(M.rec), 'kL'], ['Dispatched', D.fmt(M.dis), 'kL'], ['Losses and gains', pct(M.lgPct, 3), `${D.sgn(M.lg)} kL`], ['Ships', String(M.ships), 'calls'], ['Trucks loaded', D.fmt(M.trucks), ''], ['Demurrage', usd(M.dem), '']];
  return h('div', { className: 'rp-root' }, h('style', null, RP_CSS),
    h('header', { className: 'rp-head' },
      h('div', { className: 'rp-ti' }, h('h1', null, `${M.title} · last ${o.days} days`), h('p', null, `${M.rows[0].date} to ${M.last.date} · generated ${D.tm(D.NOW, tz, { date: true })} · figures are simulated`)),
      h('div', { className: 'rp-ctl rp-noprint' },
        h('span', { className: 'rp-seg', role: 'group', 'aria-label': 'Period' }, ...[7, 30].map(d => h('button', { key: d, type: 'button', 'aria-pressed': o.days === d ? 'true' : 'false', onClick: () => o.setDays(d) }, `${d} days`))),
        h('span', { className: 'rp-seg', role: 'group', 'aria-label': 'Scope' }, h('button', { type: 'button', 'aria-pressed': M.net ? 'true' : 'false', onClick: () => o.setNet(true) }, 'Network'), h('button', { type: 'button', 'aria-pressed': M.net ? 'false' : 'true', onClick: () => o.setNet(false), disabled: !o.canTerm }, o.termLabel)),
        h('button', { type: 'button', className: 'rp-btn', onClick: () => exportXlsx(D, M, o) }, 'Download Excel'),
        h('button', { type: 'button', className: 'rp-btn rp-pri', onClick: () => window.print() }, 'Print or save PDF'))),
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
    h('p', { className: 'rp-note' }, `Losses and gains tolerance ±${D.LG_TOL.toFixed(2)}% of the volume moved. Demurrage in US dollars from charter rates. Past days are simulated, seeded per terminal and day; today is live.`));
}

// Excel: one workbook, one sheet per table. SheetJS loads on first use; without it the daily table downloads as CSV.
function load(src) { return new Promise((res, rej) => { if (window.XLSX) return res(window.XLSX); const s = document.createElement('script'); s.src = src; s.onload = () => res(window.XLSX); s.onerror = rej; document.head.appendChild(s); }); }
function sheetRows(D, M) {
  const daily = [['Date', 'Opening kL', 'Received kL', 'Ship kL', 'Pipeline kL', 'Road kL', 'Dispatched kL', 'Gain or loss kL', 'Gain or loss %', 'Closing kL', 'Ships', 'Trucks', 'Demurrage USD'], ...M.rows.map(r => [r.date, r.open, r.rec, r.shipIn, r.pipeIn, r.roadIn, r.dis, r.lgKl, +r.lgPct.toFixed(3), r.close, r.ships, r.trucks, r.demurrage])];
  const terms = [['Terminal', 'Closing kL', 'Received kL', 'Dispatched kL', 'Gain or loss kL', 'Gain or loss %', 'Demurrage USD'], ...M.byTerm.map(x => [x.t.name, x.close, x.rec, x.dis, x.lg, +x.lgPct.toFixed(3), x.dem])];
  const summary = [['Report', `${M.title} · last ${M.rows.length} days`], ['Period', `${M.rows[0].date} to ${M.last.date}`], ['Generated', D.tm(D.NOW, 'WIB', { date: true })], [], ['Closing stock kL', M.last.close], ['Received kL', M.rec], ['Dispatched kL', M.dis], ['Gain or loss kL', M.lg], ['Gain or loss %', +M.lgPct.toFixed(3)], ['Ship calls', M.ships], ['Trucks loaded', M.trucks], ['Demurrage USD', M.dem], [], ['Note', 'Simulated figures. Past days are seeded per terminal and day; today is live.']];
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
@media print{
  body *{visibility:hidden!important}
  .rp-root,.rp-root *{visibility:visible!important}
  .rp-root{position:absolute;left:0;top:0;width:100%;padding:0 6mm;color:#171a20;--ink:#171a20;--ink2:#393c41;--ink3:#5c5e62;--surf:#fff;--surf2:#f3f4f5;--line:#d4d6d9;--line2:#e6e8ea;--pBd:#d4d6d9;--acc:#3e6ae1;--critInk:#b4231a}
  .rp-noprint{display:none!important}
  .rp-tw{overflow:visible;border-color:#d4d6d9}.rp-t{min-width:0;font-size:10.5px}.rp-t td,.rp-t th{padding:5px 6px}
  .rp-charts,.rp-sec{break-inside:avoid}
}
`;
