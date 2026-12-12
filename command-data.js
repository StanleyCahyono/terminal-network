// Read-only command centre. Preserve the distinction between a tank valuation,
// a contribution earned so far, and a possible future cost.
import { statement, signedDays } from './sim/books.js?v=42';
import { freight } from './sim/commercial.js?v=47';
import { stationNetwork } from './sim/world.js?v=42';
import { fxRate, fxSource, priceUsdKl, moneyHistory, today } from './sim/perf.js?v=47';
import { stockRisk } from './stock-risk.js?v=1';
import { flowPlan } from './flow-planner.js?v=1';

const sum = (rows, key) => rows.reduce((a, r) => a + r[key], 0);
const byValue = (a, b) => b.amountIdr - a.amountIdr || a.term.localeCompare(b.term);
const kl = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const per = (amount, revenue) => revenue > 0 ? 100 * amount / revenue : null;
const minGap = .01; // same minimum review quantity in kL as the shift desk
const median = xs => {
  const a = xs.slice().sort((x,y) => x-y);
  return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)]) / 2;
};

// Compare gauge minus book as a share of movement, not absolute kL across
// tanks of different sizes. A signed day can itself be a partial cutoff.
// No generated terminal aggregates are ever relabelled as tank observations.
export function varianceCheck(row, observations, tolerancePct) {
  const prior = observations.filter(Number.isFinite), n = prior.length;
  const through = row.rec + row.dis;
  const pct = through > 0 ? 100 * row.variance / through : null;
  const center = n ? median(prior) : null;
  const mad = n ? median(prior.map(x => Math.abs(x - center))) : null;
  const score = n >= 8 && mad > 1e-8 && pct !== null ? .67448975 * (pct - center) / mad : null;
  const outside = pct === null || Math.abs(pct) > tolerancePct;
  const unusual = score !== null && Math.abs(score) >= 3.5;
  const source = pct === null ? 'No throughput' : score !== null ? 'Signed tank cutoffs' :
    n < 8 ? 'Tolerance only · sparse history' : 'Tolerance only · flat history';
  return { n, pct, score, source, center, mad, unusual, outside,
    flagged: Math.abs(row.variance) > minGap && (outside || unusual) };
}

function checkTanks(D, t, day, price) {
  const history = new Map();
  for (const [d, s] of signedDays(t.id)) {
    if (d >= day || d < day - 60) continue;
    for (const r of s.rows || []) {
      const key = r.id + '/' + r.code, through = r.rec + r.dis;
      if (!(through > 0) || !Number.isFinite(r.variance)) continue;
      if (!history.has(key)) history.set(key, []);
      history.get(key).push(100 * r.variance / through);
    }
  }
  return statement(t).rows.map(r => {
    const check = varianceCheck(r, history.get(r.id + '/' + r.code) || [], D.LG_TOL);
    return { term:t.id, tank:r.id, code:r.code, varianceKl:r.variance,
      amountIdr: Math.abs(r.variance) * price(r.code), ...check };
  });
}

function inventory(t) {
  const day = today(t.tz), fx = fxRate(day), price = code => priceUsdKl(code,day) * fx;
  let inventoryKl = 0, inventoryIdr = 0;
  const volume = new Map();
  for (const k of t.tanks) {
    const qty = Math.max(0,k.vol || 0);
    inventoryKl += qty;
    inventoryIdr += qty * price(k.code);
    volume.set(k.code, (volume.get(k.code) || 0) + qty);
  }
  return {day, fx, price, volume, inventoryKl, inventoryIdr};
}

function economics(t) {
  // Use the same cutoff, overhead, energy and incurred demurrage as Performance.
  // Its opex already includes handling, so don't subtract handling twice.
  const m = moneyHistory(t, 1)[0], f = freight(t);
  const freightRevenueIdr = sum(f, 'revenue'), freightCostIdr = sum(f, 'cost');
  const revenueIdr = m.fees * m.fx + freightRevenueIdr;
  const costIdr = m.handlingIdr + freightCostIdr;
  const contributionIdr = revenueIdr - costIdr;
  const operatingIdr = m.margin * m.fx + freightRevenueIdr - freightCostIdr;
  return { billableKl:m.billableKl, throughputFees:m.throughputFees, grossUsdKl:m.grossUsdKl,
    throughputIdr:m.throughputFees*m.fx, minimumIdr:m.floorFees*m.fx, storageIdr:m.storageFees*m.fx,
    revenueIdr, costIdr, contributionIdr, operatingIdr, freightRevenueIdr, freightCostIdr,
    fixedIdr:m.opex*m.fx - m.handlingIdr, energyIdr:m.energy*m.fx, accruedIdr:m.dem*m.fx,
    marginPct:per(contributionIdr,revenueIdr), operatingPct:per(operatingIdr,revenueIdr) };
}

function deliveryRisks(stations, price) {
  return stations.flatMap(s => s.grades.filter(g => g.atRisk).map(g => ({
    id:s.id, term:s.term, name:s.name, code:g.code, kl:g.next.kl, order:g.next.order,
    confirmed:!!g.next.confirmed, action:g.action, runoutAt:g.runoutAt, atRisk:true,
    slackMin:Number.isFinite(g.next.acceptAt) ? g.slackMin : null,
    priority:s.priorityGrade.code === g.code, stockKl:g.stock,
    acceptAt:Number.isFinite(g.next.acceptAt) ? g.next.acceptAt : null,
    unmetKl:g.unmet72KL, amountIdr:g.unmet72KL * price(g.code)
  })));
}

function siteData(D, t, options, stations) {
  const { day, fx, price, volume, inventoryKl, inventoryIdr } = inventory(t);
  const grades = stockRisk(D,t,options).map(r => {
    const unitIdr = price(r.code), stock = volume.get(r.code) || 0;
    // Above target is an inventory screen. A zero or missing usage estimate
    // cannot justify designating all physical stock as excess.
    const extra = r.demandDay > 0 ? Math.max(0,r.freeKl - options.coverDays*r.demandDay) : 0;
    return { ...r, term:t.id, unitIdr, inventoryKl:stock, inventoryIdr:stock*unitIdr,
      excessKl:extra, excessIdr:extra*unitIdr, riskIdr:r.expectedShortKl*unitIdr };
  });
  const flow = flowPlan(D,t,options);
  const checks = checkTanks(D,t,day,price);
  const deliveries = deliveryRisks(stations,price);
  return { id:t.id, name:t.name, short:t.short || t.name, tz:t.tz, grades, flow, fx,
    inventoryKl, inventoryIdr, excessKl:sum(grades,'excessKl'), excessIdr:sum(grades,'excessIdr'),
    riskIdr:sum(grades,'riskIdr'), expectedShortKl:sum(grades,'expectedShortKl'),
    demurrageUsd:flow.expectedUsd, demurrageIdr:flow.expectedUsd*fx,
    checks, anomalies:checks.filter(r=>r.flagged).sort(byValue), deliveries, deliveryCount:deliveries.length,
    customerCount:new Set(deliveries.map(r=>r.id)).size, ...economics(t) };
}

// Rank exposure, not claimed savings. Do not add station-level demand to
// terminal shortfalls or add the value of stock to a prospective charge.
function opportunities(D, site) {
  const {id:term, grades, deliveries, anomalies, flow, fx} = site, rows = [];
  function add(kind, title, detail, amountIdr, basis, screen, focus = null) {
    if (amountIdr > 0 && Number.isFinite(amountIdr))
      rows.push({term,kind,title,detail,amountIdr,basis,screen,focus});
  }
  for (const r of grades) {
    const name = D.prod(r.code).label;
    if (r.riskIdr > 0) {
      add('Supply','Review '+name+' supply',kl(r.expectedShortKl)+' kL mean peak gap over 72 h · '+kl(100*r.probability)+'% shortage risk',
        r.riskIdr,'Shortfall value','desk',{type:'outlook',id:r.code});
    } else if (r.excessIdr > 0) {
      const tank = D.term(term).tanks.filter(k=>k.code===r.code).sort((a,b)=>D.stock(b).avail-D.stock(a).avail)[0];
      add('Cover','Review '+name+' replenishment',kl(r.excessKl)+' kL of free stock above target',r.excessIdr,
        'Above-target stock','terminal',{type:'tank',id:tank.id});
    }
  }
  for (const r of anomalies) add('Inventory','Reconcile '+r.tank+' · '+r.code,kl(r.varianceKl)+' kL vs book · '+r.source,
    r.amountIdr,'Absolute difference','desk',{type:'books',id:r.tank,period:'day'});
  for (const b of flow.berths) {
    const tr = D.TRANSFERS.find(r=>r.term===term && r.id===b.id);
    add('Berth','Check '+b.vessel+' arrival',b.berth+' · '+kl(b.probability*100)+'% chance of additional demurrage',
      b.expectedUsd*fx,'Expected demurrage',tr?'transfers':'schedule',tr?{type:'transfer',id:tr.id}:null);
  }
  for (const r of deliveries.filter(r=>r.priority)) add('Dispatch',r.action+' · '+r.name,
    r.code+' · '+kl(r.unmetKl)+' kL unmet in 72 h under confirmed supply',r.amountIdr,
    'Unmet demand value','desk',{type:'dispatch',id:r.id});
  const candidate = flow.plans.find(p=>p.name===flow.gantry.best), first = flow.gantry.recommendations[0];
  if (candidate && first) add('Gantry','Review '+candidate.name.toLowerCase(),
    'Compare wait and late arrival costs across '+flow.gantry.count+' loads',
    (flow.plans[0].costUsd - candidate.costUsd) * fx, 'Estimated cost difference',
    'transfers',{type:'transfer',id:first.transfer});
  return rows;
}

const additive = ['inventoryKl','inventoryIdr','excessKl','excessIdr','riskIdr','expectedShortKl',
  'billableKl','throughputFees','throughputIdr','minimumIdr','storageIdr',
  'revenueIdr','costIdr','contributionIdr','operatingIdr','energyIdr','fixedIdr','accruedIdr',
  'freightRevenueIdr','freightCostIdr','demurrageUsd','demurrageIdr','deliveryCount','customerCount'];

export function commandData(D, options = {}) {
  const coverDays = Number.isFinite(options.coverDays) && options.coverDays > 0 ? options.coverDays : 7;
  const terms = D.TERMINALS.filter(t => !options.termId || t.id === options.termId);
  const network = stationNetwork();
  const sites = terms.filter(t=>!t.superhub).map(t=>siteData(D,t,{...options,coverDays},
    network.terms.find(r=>r.term===t.id)?.stations || []));
  const h = terms.find(t=>t.superhub);
  let hub = null;
  if (h) {
    const {inventoryKl,inventoryIdr} = inventory(h);
    hub = {id:h.id,name:h.name,inventoryKl,inventoryIdr};
  }
  const totals = Object.fromEntries(additive.map(key=>[key,sum(sites,key)]));
  totals.networkInventoryIdr = totals.inventoryIdr + (hub?.inventoryIdr || 0);
  totals.networkInventoryKl = totals.inventoryKl + (hub?.inventoryKl || 0);
  totals.grossUsdKl = totals.billableKl>0 ? totals.throughputFees/totals.billableKl : null;
  totals.marginPct = per(totals.contributionIdr,totals.revenueIdr);
  totals.operatingPct = per(totals.operatingIdr,totals.revenueIdr);
  const decisions = sites.flatMap(s=>opportunities(D,s)).sort(byValue).slice(0,5);
  const deliveries = sites.flatMap(s=>s.deliveries)
    .sort((a,b)=>(a.slackMin ?? -Infinity)-(b.slackMin ?? -Infinity) || byValue(a,b));
  const anomalies = sites.flatMap(s=>s.anomalies).sort(byValue);
  const assumptions = [
    'Tank stock includes all owners and components at daily model prices. The lubricant hub adds bulk tanks only to network stock. All other measures cover fuel sites.',
    'Rupiah per US dollar · '+kl(fxRate())+' · '+fxSource()+'. Each site uses its local pricing day.',
    'Above target counts free stock beyond '+coverDays+' days of forecast demand. Heels, holds and reservations are excluded. A zero demand estimate gives no excess recommendation.',
    'Shortfall value prices the mean peak gap per grade over 72 hours. The gaps can occur at different times. Demurrage estimates cover additional charges only.',
    'Fuel throughput counts each external kL once at dispatch by default. Planning rates vary by terminal and agreement within US$1.50–2.00/kL. Saved contracts override the rate and direction. Gross USD/kL equals total volume fees divided by billable kL. Internal movements, minimums, storage, hub tolls and freight are excluded.',
    'Contribution uses local days to date. Contract fees and freight less handling and transport costs. Freight earns Rp 45,000/kL against Rp 220,000/trip, Rp 12,000/kL and Rp 1,800/minute waiting.',
    'Operating margin also deducts the daily fixed allocation, energy and accrued demurrage from Performance. A signed day freezes terminal fees at cutoff. Freight includes departures through now.',
    'Each delivery represents the next confirmed or proposed load for one at-risk station and grade. Customers count unique stations. Shift desk opens the most urgent grade per station.',
    'Tank checks compare gauge less book against '+D.LG_TOL+'% of throughput. A gap over 0.01 kL also flags with no movement or a robust score of at least 3.5 in magnitude. Scores require eight variable signed cutoffs for the same tank and grade within 60 prior days.',
    'Reviews rank by IDR amount. These values can overlap and include both inventory and charges. Do not sum them or treat them as achievable savings.'
  ];
  return {sites,hub,totals,decisions,anomalies,deliveries,assumptions,coverDays};
}
