// Pure release rules and descriptive statistics used by the action journal and both QA screens.
// No telemetry, production assay or public specification is inferred from simulated recipes.
const panels = {
  gasoline: ['Appearance', 'Density', 'Research octane number', 'Distillation FBP'],
  B0: ['Density', 'Water content', 'Sulphur content', 'FAME content'],
  B40: ['Density', 'FAME content', 'Water content', 'Oxidation stability'],
  jet: ['Density', 'Flash point', 'Freezing point', 'Thermal stability'],
};
const gasoline = code => /^R(90|92|95|98)$/.test(code);
const aviation = code => ['J2','J53'].includes(code);
const required = code => panels[gasoline(code) ? 'gasoline' : aviation(code) ? 'jet' : code] || [];
export function testConforms(test) {
  if (test?.status !== 'Passed' || test.result == null || !String(test.result).trim() || /^[-—]$/.test(String(test.result))) return false;
  const spec = String(test.spec ?? '').replace(/−/g, '-').trim();
  if (!spec || !['string','number'].includes(typeof test.result)) return false;
  const value = Number(test.result);
  const pair = spec.match(/^(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)$/);
  if (pair) return Number.isFinite(value) && value >= +pair[1] && value <= +pair[2];
  const bound = spec.match(/^(>=|<=|≥|≤|>|<)\s*(-?\d+(?:\.\d+)?)$/);
  if (bound) return Number.isFinite(value) && (bound[1] === '>' ? value > +bound[2] : bound[1] === '<' ? value < +bound[2] :
      /[≥>]/.test(bound[1]) ? value >= +bound[2] : value <= +bound[2]);
  if (/^(pass|clear & bright)$/i.test(spec)) return String(test.result).toLowerCase() === spec.toLowerCase();
  // Only recognized simulator fuel specifications can support release.
  return false;
}

export function releaseBlockers(sample, blend, transfers = []) {
  if (!sample) return ['No linked sample'];
  const reasons = [], tests = sample.tests || [], jet = aviation(sample.code);
  if (!sample.batch || !sample.code || !sample.term) reasons.push('Incomplete batch identity');
  if (sample.status !== 'Passed' || !tests.length || !tests.every(testConforms)) reasons.push('Every required result must pass its recorded specification');
  const missing = required(sample.code).filter(name => !tests.some(q => q.prop?.startsWith(name)));
  if (missing.length) reasons.push('Missing panel results for ' + missing.join(', '));
  if (sample.link?.type === 'transfer') reasons.push('A ship sample cannot release tank stock');
  if (sample.link?.type === 'blend' && !blend) reasons.push('No matching blend record');
  if (blend) {
    if (blend.id !== sample.batch || blend.term !== sample.term || blend.code !== sample.code ||
        (sample.link && (sample.link.type !== 'blend' || sample.link.id !== blend.id)) ||
        (blend.sample && blend.sample !== sample.id)) reasons.push('Sample and batch identity differ');
    if (!['Awaiting test results', 'On hold', 'Released'].includes(blend.state)) reasons.push('Blend has not finished');
    const certs = blend.certs || [];
    if (jet && certs.length < 3) reasons.push('Link jet component and blended batch certificates');
    if (certs.some(c => c[1] !== 'Received' || !String(c[2] || '').trim())) reasons.push('Outstanding certificate or document reference');
  }
  const dst = blend?.dst || (sample.link?.type === 'tank' ? sample.link.id : null);
  const linked = transfers.filter(tr => tr.term === sample.term &&
    (tr.id === sample.batch || tr.batch === sample.batch || (dst && tr.dst === dst && tr.active)));
  if (linked.some(tr => tr.active || tr.state === 'In progress' || tr.state === 'Paused')) reasons.push('Movement still in progress');
  if (linked.some(tr => tr.shortQty > 1e-6 && !tr.shortResolved)) reasons.push('Review the outstanding receipt quantity');
  return reasons;
}

export function wilson(passes, n) {
  if (!Number.isInteger(n) || n <= 0 || !Number.isInteger(passes) || passes < 0 || passes > n) return null;
  const z = 1.95996398454, p = passes / n, d = 1 + z * z / n;
  const centre = (p + z * z / (2 * n)) / d;
  const radius = z / d * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, centre - radius), Math.min(1, centre + radius)];
}

// Chronological one-step evaluation. Score the prior model before ingesting that result.
export function seriesStats(points, spec = {}, alpha = 0.25) {
  if (!(alpha > 0 && alpha <= 1)) throw new RangeError('Invalid smoothing weight');
  const data = points.filter(p => Number.isFinite(p.v) && Number.isFinite(p.at)).sort((a,b) => a.at-b.at);
  if (!data.length) return null;
  const bounded = Number.isFinite(spec.lo) || Number.isFinite(spec.hi);
  let level = data[0].v, prev = level, errors = 0, baseline = 0, count = 0, passes = 0;
  const path = data.map((p,i) => {
    const outside = (Number.isFinite(spec.lo) && p.v < spec.lo) || (Number.isFinite(spec.hi) && p.v > spec.hi);
    if (!outside) passes++;
    if (i >= 5) { errors += Math.abs(p.v-level); baseline += Math.abs(p.v-prev); count++; }
    const forecast = i ? level : null;
    level += alpha * (p.v-level);
    prev = p.v;
    return { ...p, level, forecast, outside };
  });
  return { n:data.length, path, passes:bounded ? passes : null, interval:bounded ? wilson(passes,data.length) : null,
    alpha, count, latest:prev, level, mae:count ? errors/count : null, lastValueMae:count ? baseline/count : null };
}

// Volumes and their relative standard uncertainties are independent; source assays fixed.
// First-order propagation of y = sum(v_i * a_i) / sum(v_i), a_i in percentage points.
export function shareEstimate(components, bioShare, relative = 0.002) {
  if (!components.length || !Number.isFinite(relative) || relative < 0 ||
      components.some(c => !Number.isFinite(c.qty) || c.qty < 0 || !Number.isFinite(bioShare(c.c)))) return null;
  const total = components.reduce((a,c) => a + c.qty, 0);
  if (!total) return null;
  const share = components.reduce((a,c) => a + c.qty * bioShare(c.c), 0) / total;
  const uncertainty = Math.hypot(...components.map(c => (bioShare(c.c)-share) * relative * c.qty / total));
  return { total, share, uncertainty, low: Math.max(0,share - 1.96*uncertainty), high: Math.min(100,share + 1.96*uncertainty) };
}
