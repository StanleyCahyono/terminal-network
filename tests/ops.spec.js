// Operations features: the ship schedule (berth Gantt, laytime, berth conflicts), the truck journey and planned maintenance.
// Model checks run the simulation in Node (as in data.spec.js); screen checks open the console.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');
const { pathToFileURL } = require('url'), path = require('path'), { execFileSync } = require('child_process');
const url = f => JSON.stringify(pathToFileURL(path.resolve(__dirname, '..', f)).href);
const T0 = Date.now();
function inNode(body, { offsetMs = 0 } = {}) {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
    globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.window = globalThis; globalThis.location = { reload() {} };
    Date.now = () => ${T0} + ${offsetMs};
    const D = await import(${url('data.js')});
    const res = await (async () => { ${body} })();
    console.log('\\n@@' + JSON.stringify(res));`], { maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  return JSON.parse(out.slice(out.lastIndexOf('@@') + 2));
}

test.describe('ship schedule model', () => {
  test('every overlap of two calls at one berth is a berth conflict, and nothing else is', () => {
    const bad = inNode(`D.tick(); const S = D.shipSchedule(), bad = [];
      for (const g of S.groups) for (const b of g.berths) for (let i = 0; i < b.bars.length; i++) for (let j = i + 1; j < b.bars.length; j++) {
        const x = b.bars[i], y = b.bars[j], ov = Math.min(x.end, y.end) - Math.max(x.start, y.start) >= 1 && Math.max(x.end, y.end) > D.NOW && !(x.state === 'Completed' && y.state === 'Completed');
        const cf = S.conflicts.some(c => (c.a === x.id && c.b === y.id) || (c.a === y.id && c.b === x.id));
        if (ov !== cf) bad.push(g.term + ' ' + b.name + ' ' + x.id + '/' + y.id); }
      for (const c of S.conflicts) if (!(c.to > c.from && c.mins > 0 && c.text && c.fix)) bad.push('malformed ' + c.id);
      for (const g of S.groups) for (const b of g.berths) for (const x of b.bars) { const l = x.laytime; if (!(x.end > x.start && l.allowed > 0 && l.accrued >= 0 && l.projected >= l.accrued - 1e-6 && l.rate > 0)) bad.push('bar ' + x.id); }
      return bad;`);
    expect(bad).toEqual([]);
  });
  test('a second ship booked onto an occupied berth raises a conflict with the overlap', () => {
    const r = inNode(`D.tick();
      const tr = D.TRANSFERS.find(x => x.marine && x.state === 'In progress' && !x.ext && !D.term(x.term).superhub && x.etaMin > D.NOW + 120);
      const twin = { ...tr, id: 'TRF-TEST-0001', vessel: 'MT Uji Coba', state: 'Scheduled', start: Math.round(D.NOW + 30), arrive: Math.round(D.NOW), planned: 9000, flow0: 900, clearMinutes: 60, recv: 0, qty: 0, pauses: [] };
      D.TRANSFERS.push(twin);
      const S = D.shipSchedule({ term: tr.term }), c = S.conflicts.find(x => x.a === twin.id || x.b === twin.id);
      const bars = S.groups[0].berths.find(b => b.name === tr.berth).bars;
      const end = bars.find(b => b.id === tr.id).end, workEnd = bars.find(b => b.id === twin.id).workEnd;
      return { has: !!c, other: c && (c.a === twin.id ? c.b : c.a), id: tr.id, from: c && c.from, to: c && c.to, start: twin.start, end, workEnd, txt: c && c.text };`);
    expect(r.has).toBe(true);
    expect(r.other).toBe(r.id);
    expect(r.from).toBe(r.start);
    // The scheduled transfer needs ten hours plus any closures. Occupancy
    // includes a further hour while the ship clears the berth.
    expect(r.workEnd - r.start).toBeGreaterThanOrEqual(600 - 1e-6);
    expect(r.to).toBeCloseTo(Math.min(r.end, r.workEnd + 60), 6);
    expect(r.txt).toContain('MT Uji Coba');
  });
});

test('truck journey stages add up to the turnaround and match the gantry', () => {
  const bad = inNode(`D.tick(); const bad = [];
    for (const t of D.TERMINALS.filter(t => t.truck && !t.superhub)) {
      const j = D.truckJourney(t), g = D.gantryBoard(t);
      if (j.stages.map(s => s.key).join() !== 'gate,wbIn,queue,bay,wbOut,exit') bad.push(t.id + ' stages');
      if (j.stages.reduce((a, s) => a + s.avg, 0) !== j.total || j.total !== D.truckPerformance(t).tat) bad.push(t.id + ' total');
      if (!(j.total >= 10 && j.total <= 300)) bad.push(t.id + ' turnaround ' + j.total);
      if (j.stages.some(s => !(s.n >= 0 && s.avg >= 0 && s.n === s.trucks.length && s.trucks.every(k => k.mins >= 0 && k.plate)))) bad.push(t.id + ' counts');
      if (j.inside !== j.stages.reduce((a, s) => a + s.n, 0)) bad.push(t.id + ' inside');
      const st = k => j.stages.find(s => s.key === k);
      if (st('queue').n !== g.queue) bad.push(t.id + ' queue ' + st('queue').n + '/' + g.queue);
      if (st('bay').n > t.truck || st('bay').n !== g.bays.filter(b => !b.idle && b.phase !== 'Isolated').length) bad.push(t.id + ' bays');
      if (j.hourly.length !== 24) bad.push(t.id + ' hourly');
    }
    return bad;`);
  expect(bad).toEqual([]);
});

test.describe('maintenance', () => {
  test('the plan is the same everywhere in a run and keeps the PLM story', () => {
    const sig = 'D.tick(); return { w: D.MAINT.map(w => [w.id, w.asset, w.start, w.end, w.state].join(":")).join("|"), t15: D.tank("PLM", "T-15").note, st: D.tank("PLM", "T-15").status };';
    const a = inNode(sig), b = inNode(sig);
    expect(a.w).toBe(b.w);
    expect(a.w.length).toBeGreaterThan(0);
    expect(a.st).toBe('Out of service');
    expect(a.t15).toMatch(/^WO-PLM-\d\d-\d+ · .*inspection.* · returns /i);
  });
  for (const offsetMs of [0, 6 * 3600e3]) test(`equipment under a work order is out of service and no movement uses it (+${offsetMs / 3600e3} h)`, () => {
    const bad = inNode(`D.tick(); const bad = [];
      const touches = (tr, id) => tr.dst === id || tr.src === id || (tr.srcs || []).some(([x]) => x === id) || (tr.src || '').split(' + ').includes(id);
      for (const w of D.MAINT) { const t = D.term(w.term);
        if (w.kind === 'tank') { const k = D.tank(w.term, w.asset);
          if (w.state === 'In progress' && k.status !== 'Out of service') bad.push(w.id + ' status ' + k.status);
          if (w.state !== 'Completed' && !(k.note || '').startsWith(w.id) && !(D.MAINT.some(x => x.asset === w.asset && x.term === w.term && x.state === 'In progress'))) bad.push(w.id + ' note');
          // no generated movement on the tank while it is out of service
          D.TRANSFERS.filter(tr => tr.term === w.term && tr.gen && touches(tr, w.asset) && tr.start < Math.min(w.end, D.NOW) && (tr.end == null || tr.end > w.start) && w.state !== 'Planned').forEach(tr => bad.push(w.id + ' used by ' + tr.id));
          D.BLENDS.filter(b => b.term === w.term && b.gen && (b.dst === w.asset || b.comps.some(c => c.tank === w.asset)) && b.start < Math.min(w.end, D.NOW) && (b.end == null || b.end > w.start) && w.state !== 'Planned').forEach(b => bad.push(w.id + ' blend ' + b.id));
        } else if (w.state === 'In progress') { const e = D.equipment(t).find(x => x.id === w.asset);
          if (!e || e.status !== 'Out of service' || !(e.note || '').includes(w.id)) bad.push(w.id + ' pump ' + (e && e.status));
          D.TRANSFERS.filter(tr => tr.term === w.term && tr.active && tr.pump === w.asset).forEach(tr => bad.push(w.id + ' pump used by ' + tr.id)); } }
      return bad;`, { offsetMs });
    expect(bad).toEqual([]);
  });
  test('work orders of every terminal run on the Maintenance lane of its scheduling board', () => {
    const bad = inNode(`D.tick(); const bad = [];
      for (const t of D.TERMINALS.filter(t => !t.superhub)) { const s = D.scheduleFor(t.id), ws = D.maintFor(t.id);
        for (const w of ws) if (!s.items.some(i => i.id === w.id && i.lane === 'Maintenance' && i.type === 'Maintenance' && i.b > i.a)) bad.push(w.id);
        if (ws.length && !s.lanes.includes('Maintenance')) bad.push(t.id + ' lane'); }
      return bad;`);
    expect(bad).toEqual([]);
  });
});

test.describe('screens', () => {
  test('ship schedule draws berths, warns of conflicts and opens a transfer', async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'schedule', terminalId: 'JUA', scope: 'terminal' }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page, '[aria-label="Ship schedule"]');
    const ss = page.locator('[aria-label="Ship schedule"]');
    await expect(ss.getByRole('heading', { name: 'Ship schedule' })).toBeVisible();
    await expect(ss.locator('select')).toHaveValue('all'); // an airport depot has no berths: the network view
    expect(await ss.locator('.ss-row').count()).toBeGreaterThan(8);
    expect(await ss.locator('.ss-bar').count()).toBeGreaterThan(5);
    const ov = await ss.locator('.ss-ov').count();
    expect(await ss.locator('.ss-cf').count()).toBe(Math.min(3, ov)); // every overlap drawn on the chart is also a warning
    if (ov) await expect(ss.getByText(/Berth conflict ·/).first()).toBeVisible();
    // choosing a terminal narrows the chart to its berths
    await ss.locator('select').selectOption('SBY');
    await expect(ss.locator('.ss-rl')).toHaveCount(2);
    const bar = ss.locator('.ss-bar').first(), id = await bar.getAttribute('data-id');
    await bar.click();
    await expect(page.locator('[aria-label="Ship schedule"]')).toHaveCount(0);
    await expect(page.getByText(id).first()).toBeVisible();
    expect(errs).toEqual([]);
  });
  test('ship schedule fits a phone: the chart scrolls, the page does not', async ({ page, context }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await H.vendorReact(context); await H.shell(context, { theme: 'light', screen: 'schedule', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page, '[aria-label="Ship schedule"]');
    const m = await page.locator('.ss-sc').evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth, doc: document.documentElement.scrollWidth, vw: window.innerWidth }));
    expect(m.sw).toBeGreaterThan(m.cw);
    expect(m.doc).toBeLessThanOrEqual(m.vw);
    expect(errs).toEqual([]);
  });
  test('the scheduling board has a Maintenance lane with work orders', async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'schedule', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page, '[aria-label="Board"]');
    await expect(page.locator('[aria-label="Board"]').getByText('Maintenance', { exact: true })).toBeVisible();
    const wo = page.locator('[data-iid^="WO-PLM-"]').first();
    await wo.click();
    await expect(page.locator('[aria-label="Activity detail"]').getByText('Work order')).toBeVisible();
    expect(errs).toEqual([]);
  });
  test('the truck journey shows six stages and lists the trucks in one', async ({ page, context }) => {
    await H.vendorReact(context); await H.shell(context, { theme: 'dark', screen: 'terminal', terminalId: 'PLM', scope: 'terminal' }); const errs = H.errors(page);
    await H.signIn(page); await H.openConsole(page, '[aria-label="Truck journey"]');
    const j = page.locator('[aria-label="Truck journey"]');
    await expect(j.locator('.op-jstage')).toHaveCount(6);
    await expect(j.getByText('Select a stage to see the trucks in it.')).toBeVisible();
    await j.getByRole('button', { name: /^Bay/ }).click();
    await expect(j.locator('.op-jlh').first()).toContainText('Bay');
    await expect(j.locator('.op-jbars i')).toHaveCount(24);
    expect(errs).toEqual([]);
  });
});
