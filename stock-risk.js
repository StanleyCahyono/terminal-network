// Site-grade outlook. All learning and sampling are local and read-only.
import { dayNo, clockMin, DIURNAL, seeded } from './sim/clock.js?v=42';
import { signedDays, prior, profile } from './sim/books.js?v=42';
import { DEMAND_DAYS as DAYS, importedDemand } from './demand-input.js?v=1';

const HORIZON = 72, TRIALS = 512, STEP = 6;
const sum = a => a.reduce((s, v) => s + v, 0);
const mean = a => sum(a) / a.length;
const weights = DIURNAL.map(v => v / sum(DIURNAL));
const cache = new WeakMap();

// One observation per completed local date. Revisions replace earlier records.
// With a dated grade feed, missing days stay missing and zeros stay in the fit.
function history(D, t, code, today, saved) {
  const uploaded = importedDemand(t)?.get(code)?.filter(([d]) => d >= today - DAYS && d < today);
  if (uploaded?.length) return { rows: uploaded, source: 'Imported daily demand' };
  const grade = new Map();
  for (const r of t.demandHistory?.[code] || []) {
    if (Number.isInteger(r.day) && r.day >= today - DAYS && r.day < today &&
        Number.isFinite(r.kl) && r.kl >= 0) grade.set(r.day, r.kl);
  }
  if (grade.size) return {
    rows: [...grade].sort((a,b) => a[0]-b[0]), source: 'Grade history'
  };

  // Match the demand model's product allocation for dates without grade data.
  const cap = profile(t);
  const share = p => t.tanks.reduce((v,k) => v + (k.code === p ? k.moc : 0), 0) / cap;
  let fraction = share(code);
  if (code === 'FAME' || code === 'HEFA') {
    fraction = (t.blend?.products || []).reduce((v,p) =>
      v + share(p) * (D.recipeFor(t,p)?.comps.find(([c]) => c === code)?.[1] || 0) / 100, 0) || fraction;
  }
  const rows = [];
  let measured = 0;
  for (let d = today - DAYS; d < today; d++) {
    const s = saved.get(d);
    // A noon sign-off covers part of a day. Treating it as a full day biases demand low.
    const draws = s && s.to - s.from >= 1439 && s.to - s.from <= 1440
      ? s.rows?.filter(k => k.code === code && Number.isFinite(k.dis) && k.dis >= 0) : null;
    if (draws?.length) {
      rows.push([d, sum(draws.map(k => k.dis))]);
      measured++;
    } else {
      rows.push([d, prior(t,d,cap).dis * fraction]);
    }
  }
  return { rows, source: measured === DAYS ? 'Signed draws' : measured ? 'Signed draws + site profile' : 'Allocated site profile' };
}

// Ridge regression with an unpenalised intercept and seven weekday indicators.
// Solving the diagonal weekday block directly shrinks sparse weekdays toward
// the common intercept. Lambda = 2 has the weight of two observations.
function fit(rows) {
  const sums = new Float64Array(7), counts = new Float64Array(7);
  for (const [day,kl] of rows) {
    sums[day % 7] += kl;
    counts[day % 7]++;
  }
  let numerator = 0, denominator = 0;
  for (let j = 0; j < 7; j++) {
    numerator += sums[j] / (counts[j] + 2);
    denominator += counts[j] / (counts[j] + 2);
  }
  const intercept = numerator / denominator;
  const baseline = mean(rows.slice(-28).map(r => r[1]));
  return {
    Ridge: day => (sums[day % 7] + 2 * intercept) / (counts[day % 7] + 2),
    Baseline: () => baseline
  };
}

function demandModel(rows, source, today) {
  const n = rows.length;
  const split = n >= 56 ? 14 : n >= 28 ? 7 : 0;
  let model = 'Baseline', baselineMae = null, ridgeMae = null;
  if (split) {
    // Select using the penultimate block only. Refit up to the start of the
    // untouched final block, score it once, then refit on all days for deployment.
    const score = (fit, block) => mean(block.map(([d,y]) => Math.abs(fit(d) - y)));
    const train = rows.slice(0, -2 * split), valid = rows.slice(-2 * split, -split);
    const candidates = fit(train);
    if (score(candidates.Ridge, valid) < .99 * score(candidates.Baseline, valid)) model = 'Ridge';
    const evaluation = fit(rows.slice(0, -split)), test = rows.slice(-split);
    baselineMae = score(evaluation.Baseline, test);
    ridgeMae = score(evaluation.Ridge, test);
  }
  const predict = fit(rows)[model];
  const daily = Array.from({ length: 4 }, (_,j) => predict(today + j));
  const residuals = rows.map(([d,kl]) => kl - predict(d));
  const avg = mean(residuals);
  const diagnostics = { source, model, n, holdoutN: split,
    mae: model === 'Ridge' ? ridgeMae : baselineMae, baselineMae, ridgeMae };
  return { daily, errors: residuals.map(r => r - avg), diagnostics };
}

// During an offline update an older projection module may lack captureSchedule.
// Recover the unreserved hourly draws from the no-forecast path, and the full
// booked daily volume by subtracting it from a high-demand path. Release volumes
// in this compatibility path are only available rounded to the nearest kL.
function previousSchedule(D, t, code, plan) {
  const fixed = D.projection(t, code, { demandMult: 0 });
  const mult = plan.demand > 0 ? 1 + sum(plan.events.filter(e => e.draw).map(e => Math.abs(e.kl)+1)) / plan.demand : 1;
  const high = D.projection(t, code, { demandMult: mult });
  const residual = h => fixed.pts[h].v - high.pts[h].v;
  const hours = Array.from({length: HORIZON}, (_,h) => ({
    committed: fixed.pts[h].v - fixed.pts[h+1].v,
    known: h % 24 ? 0 : Math.max(0, high.demand - residual(h+24) + residual(h))
  }));
  const releases = plan.events.filter(e => e.kl > 0 && e.rel != null && e.rel <= HORIZON)
    .map(e => ({ hour: e.rel, kl: e.kl, kind: e.kind, id: e.id, delayable: e.delayable }));
  for (const r of releases) hours[Math.max(0, Math.ceil(r.hour)-1)].committed += r.kl;
  return { hours, releases };
}

// Stress assumptions, in hours. Delays are incremental to the planned window,
// after existing weather, maintenance, laboratory and quality constraints.
function lag(r, u) {
  if (u < .7) return 0;
  const extra = r.kind === 'ship' ? (r.delayable ? 4 : 2) : r.kind === 'pipe' ? 2 : 1;
  return u < .95 ? extra : extra * 3;
}

function simulate(t, code, today, firstHour, plan, schedule, model, mult, delay) {
  const { hours, releases } = schedule;
  const { daily, errors, diagnostics } = model;
  const due = new Float64Array(HORIZON), demand = new Float64Array(4);
  const known = [0,0,0], profile = new Float64Array(HORIZON);
  let demandDay = 0;
  for (let h = 0; h < HORIZON; h++) {
    known[Math.floor(h/24)] += hours[h].known;
    profile[h] = weights[(h+firstHour) % 24];
    demandDay += daily[Math.floor((h+firstHour)/24)] * profile[h] * mult / 3;
  }
  const snapshots = Array.from({length: HORIZON / STEP}, () => new Float64Array(TRIALS));
  const hits = new Uint16Array(snapshots.length);
  // Compare interventions against identical draws. One shared terminal demand
  // shock across grades reflects their common allocated dispatch history.
  const rand = seeded('outlook|' + today + '|' + t.id);
  const releaseDraws = releases.map(e => seeded('release|' + today + '|' + t.id + '|' + e.id));
  let short = 0;
  for (let i = 0; i < TRIALS; i++) {
    // Resample consecutive forecast residuals to keep multi-day swings together.
    const offset = Math.floor(rand() * errors.length);
    for (let j = 0; j < 4; j++) {
      demand[j] = Math.max(0, daily[j] + errors[(offset + j) % errors.length]) * mult;
    }
    due.fill(0);
    for (let j = 0; j < releases.length; j++) {
      const r = releases[j];
      const h = Math.max(0, Math.ceil(r.hour + delay + lag(r, releaseDraws[j]())) - 1);
      if (h < HORIZON) due[h] += r.kl;
    }
    let balance = plan.start, peak = 0;
    for (let b = 0; b < 3; b++) {
      const from = b*24, to = from + 24;
      let total = 0;
      for (let h = from; h < to; h++) total += profile[h] * demand[Math.floor((firstHour + h)/24)];
      // Firm bookings replace overlapping forecast. Only the uncovered portion
      // of those bookings is charged to free stock, exactly as in projection().
      const residual = total > 0 ? Math.max(0, 1 - known[b]/total) : 0;
      for (let h = from; h < to; h++) {
        const draw = residual * profile[h] * demand[Math.floor((firstHour + h)/24)];
        balance += due[h] - draw - hours[h].committed;
        if (balance < -1e-7) peak = Math.max(peak, -balance);
        if ((h+1) % STEP === 0) {
          const j = (h+1)/STEP - 1;
          snapshots[j][i] = balance;
          if (peak > 0) hits[j]++;
        }
      }
    }
    short += peak;
  }
  const path = [{ hour: 0, p10Kl: plan.start, p50Kl: plan.start, p90Kl: plan.start, probability: 0 }];
  snapshots.forEach((s, j) => {
    s.sort();
    const q = p => s[Math.ceil(TRIALS*p)-1];
    path.push({ hour: (j+1)*STEP, p10Kl: q(.1), p50Kl: q(.5), p90Kl: q(.9), probability: hits[j]/TRIALS });
  });
  const { p10Kl, p50Kl, p90Kl, probability } = path.at(-1);
  return { code, freeKl: plan.start, reservedKl: plan.reserved, demandDay, probability,
    expectedShortKl: short/TRIALS, trials: TRIALS, p10Kl, p50Kl, p90Kl, path, diagnostics };
}

// Net balances can go below zero to expose unmet demand. Probability is
// cumulative over hourly checks, including any gaps a later receipt fills.
export function stockRisk(D, t, { demandMult = 1, delayHours = 0 } = {}) {
  if (!t || t.superhub) return [];
  const today = dayNo(D.NOW, t.tz), firstHour = Math.floor(clockMin(D.NOW, t.tz)/60);
  const saved = signedDays(t.id);
  const mult = Number.isFinite(demandMult) ? Math.max(0, demandMult) : 1;
  const delay = Number.isFinite(delayHours) ? Math.max(0, delayHours) : 0;
  // Replacing or clearing the upload releases its fitted models too.
  const scope = importedDemand(t) || t;
  let memo = cache.get(scope);
  if (!memo || memo.today !== today || memo.saved !== saved) {
    memo = { today, saved, byCode: new Map() };
    cache.set(scope, memo);
  }
  return D.coverProducts(t).map(code => {
    let entry = memo.byCode.get(code);
    const inputs = JSON.stringify([t.demandHistory?.[code], t.tanks.map(k => [k.code,k.moc])]);
    if (!entry || entry.inputs !== inputs) {
      const {rows, source} = history(D, t, code, today, saved);
      entry = { inputs, model: demandModel(rows, source, today), results: new Map() };
      memo.byCode.set(code, entry);
    }
    let schedule;
    const plan = D.projection(t, code, {
      captureSchedule(hours, releases) { schedule = { hours, releases }; }
    });
    if (!schedule) schedule = previousSchedule(D, t, code, plan);
    const key = JSON.stringify([firstHour, plan.start, plan.reserved, schedule, mult, delay]);
    if (!entry.results.has(key)) {
      if (entry.results.size >= 4) entry.results.delete(entry.results.keys().next().value);
      entry.results.set(key, simulate(t, code, today, firstHour, plan, schedule, entry.model, mult, delay));
    }
    return entry.results.get(key);
  });
}
