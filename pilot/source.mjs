// Synthetic fixtures only. This adapter has no write path or network dependencies.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sites = ['DEMO-A', 'DEMO-B'];
export const staleAfterSeconds = 900;

export function observe(home, site, now) {
  // Refreshing an API response or restarting the server must never refresh an observation.
  const source = JSON.parse(readFileSync(join(home, 'sample.json'), 'utf8'));
  if (!sites.includes(site) || !Number.isSafeInteger(source.capturedMs)) throw Error('Invalid simulation clock');
  const timestamp = source.capturedMs - (site === 'DEMO-B' ? 3600000 : 0);
  const ageSeconds = Math.floor((now - timestamp) / 1000);
  const status = ageSeconds < 0 ? 'clock-error' : ageSeconds >= staleAfterSeconds ? 'stale' : 'fresh';
  return {
    site, id: site + '-' + timestamp, source: 'local-synthetic-fixture', synthetic: true,
    observedAt: new Date(timestamp).toISOString(), ageSeconds, staleAfterSeconds, status,
    cases: [
      { id: 'RECEIPT-01', kind: 'receipt-variance', ticketKL: 24, acceptedKL: site === 'DEMO-A' ? 23.93 : 23.95 },
      { id: 'DELIVERY-02', kind: 'late-delivery', minutesLate: site === 'DEMO-A' ? 37 : 21 },
    ],
  };
}

// Each row covers one route, product and shift over one complete WIB calendar week.
// The signed differences are individual receipts (accepted minus ticket kL).
const before = '2026-11-23', after = '2026-11-30';
const samples = [
  ['DEMO-A', before, 'East', 'D', 8, 85, [41,48,66,54,76,81,93,84,102,116], [-0.07,0.04,-0.03], 237, 11850000],
  ['DEMO-A', after,  'East', 'D', 9, 29, [45,47,48,49,62,60,66,71,80,98], [-0.02,0.01,-0.02], 239, 11472000],
  ['DEMO-A', before, 'West', 'D', 9, 18, [38,44,45,49,63,69,75,78,96,118], [0.02,-0.05,0.03], 236, 12036000],
  ['DEMO-A', after,  'West', 'D', 8, 39, [40,44,52,61,67,75,83,92,100,105], [0.06,-0.08], 232, 12528000],
  ['DEMO-A', after,  'New',  'N', 10, 0, [39,42,43,45,46,48,51,55,59,60], [0.02], 240, 10560000],
  ['DEMO-B', before, 'South', 'D', 9, 15, [32,42,44,47,60,64,66,78,89,96], [-0.04,0.01], 235, 11515000],
  ['DEMO-B', after,  'South', 'D', 9, 13, [35,39,47,49,56,63,70,76,80,90], [-0.05,0.03], 234, 11466000],
].map(([site, week, route, shift, otif, outage, turnaround, differences, accepted, cost]) => ({
  site, week, route, shift, product: 'Demo diesel', otif, due: 10, outage, turnaround, differences, accepted, cost,
}));

function measure(rows) {
  const sum = key => rows.reduce((n, r) => n + r[key], 0);
  const times = rows.flatMap(r => r.turnaround).sort((a,b) => a - b);
  const diffs = rows.flatMap(r => r.differences);
  const amount = dir => +diffs.reduce((n, d) => n + Math.max(0, dir * d), 0).toFixed(6);
  const gainKL = amount(1), lossKL = amount(-1);
  return {
    ordersDue: sum('due'), ordersOnTimeInFull: sum('otif'),
    servicePct: sum('due') ? +(100 * sum('otif') / sum('due')).toFixed(2) : null,
    outageRouteMinutes: sum('outage'), gateVisits: times.length,
    p90GateMinutes: times[Math.ceil(.90 * times.length) - 1] ?? null,
    gainKL, lossKL, unnettedVarianceKL: +(gainKL + lossKL).toFixed(6),
    acceptedKL: sum('accepted'), costIDR: sum('cost'),
    costPerAcceptedKLIDR: sum('accepted') ? +(sum('cost') / sum('accepted')).toFixed(2) : null,
  };
}

export function weekly(site) {
  const scoped = samples.filter(r => r.site === site);
  const key = r => [r.route, r.product, r.shift].join(' / ');
  const matched = [], excluded = [];
  for (const name of new Set(scoped.map(key))) {
    const pair = scoped.filter(r => key(r) === name);
    const prior = pair.find(r => r.week === before), pilot = pair.find(r => r.week === after);
    if (!prior || !pilot) { excluded.push(name); continue; }
    matched.push({ name, prior, pilot });
  }
  const compare = rows => {
    const baseline = measure(rows.map(r => r.prior)), trial = measure(rows.map(r => r.pilot));
    const change = {};
    for (const metric of ['servicePct', 'outageRouteMinutes', 'p90GateMinutes', 'gainKL', 'lossKL', 'unnettedVarianceKL', 'costPerAcceptedKLIDR']) {
      change[metric === 'servicePct' ? 'servicePoints' : metric] = baseline[metric] == null || trial[metric] == null
        ? null : +(trial[metric] - baseline[metric]).toFixed(6);
    }
    return { baseline, trial, change };
  };
  return {
    site, synthetic: true, weekStartWIB: { baseline: before, trial: after },
    pairKey: 'site / route / product / shift', excluded, combined: compare(matched),
    routes: matched.map(r => ({ name: r.name, ...compare([r]) })),
  };
}
