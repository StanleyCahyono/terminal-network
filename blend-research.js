// Curated reading list for the simulator. External publications are opened only on request.
// Operational recipes, limits, test data and approvals always stay local to this application.
import { releaseBlockers, shareEstimate, seriesStats } from './blend-science.js?v=2';
export { releaseBlockers };
export const sources = {
  decree: ['ESDM · 113.K/2026, p. 4', 'https://jdih.esdm.go.id/dokumen/download?id=2026kmesdm113k.pdf#page=4'],
  b40: ['ESDM · B40 introduction', 'https://www.esdm.go.id/en/media-center/news-archives/wujudkan-ketahanan-energi-dan-kurangi-impor-menteri-esdm-mandatori-b40-berlaku-1-januari-2025'],
  fame: ['US DOE · B100 properties', 'https://afdc.energy.gov/fuels/biodiesel-specifications'],
  ron: ['ASTM D2699 · octane test', 'https://store.astm.org/standards/d2699'],
  nonlin: ['SAE · blending behavior', 'https://doi.org/10.4271/2020-01-2145'],
  R90: ['Ditjen Migas · RON 90', 'https://migas.esdm.go.id/cms/uploads/regulasi/regulasi-kkkl/2017/kepdirjen-no.-0486.k_10_djm.s_2017-%28spesifikasi-bbm-bensin-90%29.pdf#page=4'],
  R92: ['Pertamina · RON 92', 'https://onesolution.pertamina.com/Product/Download?filename=20201216033458atc_Spesifikasi+Pertamax_Pertamax+Turbo.pdf#page=2'],
  R95: ['Ditjen Migas · RON 95', 'https://migas.esdm.go.id/cms/uploads/regulasi/regulasi-kkkl/2022/kepdirjen-standar-dan-mutu-%28spesifikasi%29-bensin-ron-91-dan-95.pdf#page=8'],
  R98: ['Pertamina · RON 98', 'https://onesolution.pertamina.com/Product/Download?filename=atc_Pertamax+Spesifikasi.pdf#page=1'],
  hefa: ['ICAO · SAF pathways', 'https://www.icao.int/SAF/saf-conversion-processes'],
  jet: ['ASTM D7566 · qualification', 'https://store.astm.org/d7566-24c.html'],
  api: ['API · engine oil categories', 'https://www.api.org/products-and-services/engine-oil/eolcs-categories-and-classifications/oil-categories'],
  sae: ['SAE J300 · engine oils', 'https://doi.org/10.4271/J300_202405'],
  marine: ['CIMAC · marine lubricants', 'https://www.cimac.com/cms/upload/workinggroups/WG8/Documents/Recommendations/Recommendation_31_2018-03-25_CIMAC_WG8-SG4_2-Stroke_Lubrication_FINAL.pdf#page=48'],
  grease: ['NLGI · consistency grades', 'https://www.nlgi.org/grease-glossary/nlgi-grade/'],
  iso: ['ISO 3448 · industrial viscosity', 'https://www.iso.org/standard/8774.html'],
  visc: ['ASTM D445 · viscosity test', 'https://store.astm.org/standards/d445'],
  base: ['API 1509 · base oil interchange', 'https://www.api.org/-/media/files/certification/engine-oil-diesel/publications/api%201509-20th%20edition%20annex%20e.pdf?hash=A4E926E4FDD89B6AF0E1702717B7936D67E44ED9&la=en#page=1'],
  nsf: ['NSF · example H1 and HX-1 certificate', 'https://info.nsf.org/USDA/letters/170900.pdf#page=1'],
  foam: ['ASTM D892 · foaming', 'https://store.astm.org/standards/d892'],
  vi: ['ASTM D2270 · viscosity index', 'https://store.astm.org/standards/d2270'],
  pour: ['ASTM D97 · pour point', 'https://store.astm.org/standards/d97'],
  HY: ['ISO 11158 · hydraulics', 'https://www.iso.org/standard/84812.html'],
  CP: ['ISO 6743-3 · compressors', 'https://www.iso.org/standard/26482.html'],
  HT: ['ISO 6743-12 · thermal fluids', 'https://www.iso.org/standard/13221.html'],
  GO: ['ISO 12925-1 · enclosed gears', 'https://www.iso.org/standard/87200.html'],
  TB: ['ISO 11366 · turbine oil', 'https://www.iso.org/standard/87917.html'],
  wilson: ['NIST · Wilson interval', 'https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm'],
  ewma: ['NIST · EWMA', 'https://www.itl.nist.gov/div898/handbook/toolaids/pff/mpc.pdf#page=33'],
  meter: ['NIST · uncertainty model', 'https://www.nist.gov/system/files/documents/2017/05/09/tn1297s.pdf#page=13']
};

const lubeNotes = {
  AE: ['Engine viscosity and performance are separate claims. Match the SAE grade, API category and approval to the order.', 'sae', 'api'],
  ME: ['Identify cylinder or system service before comparing grades. Keep the maker approval and base number with the batch.', 'marine', 'visc'],
  MT: ['Separate marine and railway approvals. Equal viscosity alone cannot establish interchangeability.', 'marine', 'visc'],
  CB: ['Keep the viscosity test temperature, water separation and oxidation results together for each bearing oil lot.', 'iso', 'visc'],
  SC: ['Retain the named application and customer specification. Compare viscosity only for the same grade at the same temperature.', 'iso', 'visc'],
  GR: ['NLGI grades describe consistency from worked penetration at 25 °C. Compare thickener family, base oil and product approval separately.', 'grease'],
  GE: ['Track gas engine approval and ash class separately from the engine oil viscosity grade.', 'sae', 'visc'],
  TR: ['Preserve equipment and friction approvals alongside the viscosity result. Cross-check the exact drivetrain application.', 'visc'],
  CP: ['Record compressor class and service fluid for every order. Air, gas and refrigeration service have distinct applications.', 'CP', 'iso'],
  HY: ['Record the hydraulic performance category separately from the ISO viscosity grade. Compare only matching test temperatures.', 'HY', 'iso', 'visc'],
  HT: ['Keep heat transfer fluid type and thermal history with each lot. Trend viscosity changes against a fresh sample.', 'HT', 'visc'],
  GO: ['Check enclosed gear service and performance requirements alongside viscosity. A matching ISO grade alone cannot establish approval.', 'GO', 'iso'],
  TB: ['Distinguish new-oil results from in-service monitoring. Review turbine type, water separation and oxidation history.', 'TB', 'iso'],
};
// Public manufacturer examples by service family. A name or grade match is never evidence
// for the simulator's formulation, a current approval or the certificate for an individual lot.
const examples = {
  AE: ['Meditran LE Ultimate', 'assets/uploads/files/PTPL%20IR%202018.pdf#page=55'],
  ME: ['Medripal 70 SAE 50', 'assets/uploads/industry/pdf/7c2e7-medripal-70-sae50.pdf#page=1'],
  MT: ['Diloka Gen 7 field trial', 'news/detail/1520/pertamina-lubricants-dan-pt-kai-perkuat-kerja-sama-strategis'],
  CB: ['Sebana HP', 'assets/uploads/Final_Book_Annual-Report-2020.pdf#page=89'],
  SC: ['Medripal 11 series', 'assets/uploads/industry/pdf/6b3ad-medripal-11-series.pdf#page=1'],
  GR: ['Grease X-NL', 'assets/uploads/industry/pdf/d7c81-grease-x-nl-series.pdf#page=1'],
  GE: ['NG Lube HSG 40', 'assets/uploads/files/PTPL%20IR%202016.pdf#page=312'],
  TR: ['Translik HD', 'assets/uploads/files/PTPL%20IR%202016.pdf#page=315'],
  CP: ['GC Lube PGL', 'assets/uploads/industry/pdf/1aedb-gc-lube-pgl-series.pdf#page=1'],
  HY: ['Turalik series', 'assets/uploads/industry/pdf/bf3cc-turalik-series.pdf#page=1'],
  HT: ['Termo series', 'news/detail/1127/termo-series-solusi-permasalahan-heat-transfer-oil'],
  GO: ['Masri RG', 'assets/uploads/industry/pdf/2a536-masri-rg-series.pdf#page=1'],
  TB: ['Turbolube XT', 'assets/uploads/industry/pdf/259a2-turbolube-xt.pdf#page=1']
};
for (const [id,[name,url]] of Object.entries(examples)) {
  sources['example-'+id]=['Pertamina example · '+name, 'https://www.pertaminalubricants.com/'+url];
}
const fuelNotes = {
  R90: 'This grade enters the model as finished stock. Check its incoming certificate against the grade and retain the measured research octane number.',
  R92: 'Some sites model light naphtha with a high-octane component. The grade number describes the final laboratory result required by the scenario.',
  R95: 'The model supports both a component route and a finished-grade route. A 50/50 volume split between RON 92 and 98 does not establish RON 95.',
  R98: 'In this model RON 95 and a high-octane component feed the blend. Check the final test result before assigning the grade.',
  NAP: 'Light naphtha is a blend stock. Associate its assay, volatility and distillation data with the source lot.',
  HOMC: 'The model groups high-octane components under one label. Keep each source assay and blend response distinct.',
  B0: 'The simulation treats the diesel base as zero FAME for recipe arithmetic. A measured residual would change the finished fraction.',
  FAME: 'The model treats this component as B100. Compare the incoming certificate, water and oxidation data before allocating a lot. The US B100 reference below covers the feedstock only.',
  B40: 'B40 denotes a nominal 40% biodiesel share. This simulation targets 40.4% by volume. Its recipe tolerance and laboratory limits are scenario settings.',
  J2: 'J2 is a local label for a nominal 2% scenario. The configured recipe uses 2.04% HEFA-SPK by volume.',
  J53: 'J53 is a local label for a nominal 5.3% scenario. On sites using J2 as an input, count its existing synthetic share as well as the added HEFA-SPK.',
  HEFA: 'The HEFA-SPK route is listed under ASTM D7566 Annex A2. ICAO lists a 50% maximum for this pathway. The HC-HEFA and co-processing routes have distinct limits.',
  JFC: 'This is the conventional aviation component in the scenario. Keep its refinery certificate with the synthetic lot and finished-fuel test record.',
};
// The notes refer to finished-oil tests. Raw materials require their own supplier specifications.
const packages = {
  'DI-HDD':'AE','DI-RR':'MT','DI-MAR':'ME','DI-GEO':'GE','DI-DTF':'TR',
  'DI-HAW':'HY','DI-HZF':'HY','DI-CMP':'CP','DI-TUR':'TB','DI-CIR':'CB',
  'DI-IGO':'GO','AO-HTO':'HT','DI-GRS':'GR'
};
function materialBrief(p) {
  const key=p.code;
  const note=(text,...refs)=>({text,refs,topic:p.label+' lubricants'});
  if (['WO-H1','DI-FG'].includes(key))
    return note('Verify the exact supplier and product registration. H1 covers incidental food contact and HX-1 covers ingredients. The certificate below illustrates the distinction. It belongs to a different product.', 'nsf');
  if (p.fam==='Base oil')
    return note('Record stock identity, supplier, test temperature and measured viscosity. For engine oils, evaluate any stock substitution against the applicable base oil interchange rules.', 'base','visc');
  if (p.fam==='Grease raw material')
    return note('Keep supplier lot and assay with the grease batch. The NLGI consistency grade is determined on the finished grease.', 'grease');
  if (key.startsWith('AF-'))
    return note('Track the additive lot separately from finished-oil foam tendency and stability. Compare results at matching test temperatures.', 'foam');
  if (key.startsWith('VII-'))
    return note('The viscosity modifier is one input. Compare the finished oil using measured kinematic viscosities at 40 °C and 100 °C to calculate viscosity index.', 'vi','visc');
  if (key==='PPD-PMA')
    return note('Link the additive lot to the finished-oil pour point test and the base stock used in the trial.', 'pour');
  const family=lubeNotes[packages[key]];
  if (family) return note('Trace the package lot to the finished lubricant. '+family[0], ...family.slice(1));
  return note('Match the incoming material specification to its supplier certificate and receiving lot. Preserve the blending order and finished-oil viscosity result.', 'visc');
}
export function productBrief(p) {
  const k = p.code, family = lubeNotes[p.famCode];
  if (family) return {
    text:family[0]+' The linked Pertamina example is a family analogue only. Verify the exact grade and current supplier sheet.',
    refs:['example-'+p.famCode,...family.slice(1)], topic:p.fam + ' lubricant properties'
  };
  if (['B40','B0','FAME'].includes(k)) return { text:fuelNotes[k], refs:['b40','decree','fame'], topic:'FAME biodiesel diesel blends oxidation stability' };
  if (['J2','J53','JFC','HEFA'].includes(k)) return { text:fuelNotes[k] + ' Trace the approved pathway and certification. Sustainability eligibility needs separate evidence.', refs:['hefa','jet','decree'], topic:'HEFA SPK jet fuel blend properties' };
  if (fuelNotes[k]) return { text:fuelNotes[k] + ' Octane response can be nonlinear. Verify the final fuel with a D2699 result.', refs: [k.startsWith('R') ? k : null,'ron','nonlin'].filter(Boolean), topic:'gasoline blending research octane number nonlinear' };
  return materialBrief(p);
}

// Fixed public subjects only. Do not put terminal names, user searches or recipe details in a request.
const papers = new Map();
export async function getPapers(topic) {
  if (papers.has(topic)) return papers.get(topic);
  const ctrl = new AbortController(), timeout = setTimeout(() => ctrl.abort(), 8500);
  try {
    const args = new URLSearchParams({ 'query.bibliographic': topic, filter:'type:journal-article', rows:'6', select:'DOI,title,published' });
    const res = await fetch('https://api.crossref.org/works?' + args, { signal:ctrl.signal, credentials:'omit', referrerPolicy:'no-referrer' });
    if (!res.ok) throw new Error('Crossref HTTP ' + res.status);
    const records = (await res.json()).message?.items || [];
    const items = records.filter(x => x.title?.[0] && /^10\.\d{4,9}\/\S+$/i.test(x.DOI)).slice(0,3).map(x => ({
      title:String(x.title[0]).replace(/<[^>]*>/g,'').slice(0,190), year:x.published?.['date-parts']?.[0]?.[0],
      url:'https://doi.org/' + encodeURIComponent(x.DOI).replace(/%2F/g,'/')
    }));
    if (!items.length) throw new Error('No matches');
    papers.set(topic,items);
    return items;
  } finally { clearTimeout(timeout); }
}

// Selected rows from the 2026 ESDM schedule, for what-if planning only. A dash stays null.
export const schedule = {
  'Specified diesel · JBT': [40,50,50,50,50],
  'General diesel · JBU': [40,40,50,50,50],
  'General gasoline · bioethanol': [5,5,10,10,10],
  'General jet · bioavtur': [null,1,1,5,5]
};
export function scenarioVolume(row,year,volume) {
  const percent = schedule[row]?.[year-2026];
  return percent == null || !Number.isFinite(volume) || volume < 0 ? null : volume * percent / 100;
}
export function productGroups(D) {
  const hub = D.HUB?.info, groups = [
    ['Fuel grades', D.PRODUCTS.map(p=>p.code)],
    ['Fuel components', D.COMPONENTS.map(p=>p.code)]
  ];
  if (hub) {
    for (const [id, family] of Object.entries(hub.FAMILIES))
      groups.push([family.name, hub.GRADES.filter(g=>g.P.fam === id).map(g=>g.code)]);
    groups.push(['Base oils & other materials', Object.keys(hub.COMP)]);
  }
  return groups.filter(g=>g[1].length);
}
const n = (v,d=1) => Number.isFinite(v) ? v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
const box = { minWidth:0, border:'1px solid var(--pBd)', background:'var(--surf)', borderRadius:'var(--r-p)', overflowWrap:'anywhere', padding:'17px 18px', display:'grid', alignContent:'start', gap:13 };
const small = { color:'var(--ink3)', fontSize:12, lineHeight:1.55 };
const copy = { color:'var(--ink2)', fontSize:13, lineHeight:1.55 };
const spread = { display:'flex', flexWrap:'wrap', alignItems:'center', gap:'8px 13px', minWidth:0 };
const bar = { border:'1px solid var(--line)', background:'var(--surf)', color:'var(--ink)', padding:'6px 9px', fontSize:12, minHeight:32, borderRadius:'var(--r-c)', maxWidth:'100%', minWidth:0 };
const title = { fontSize:16, letterSpacing:'-.015em', fontWeight:550, color:'var(--ink)', lineHeight:1.3 };
const caption = { ...small, fontSize:10.5, fontFamily:'var(--fid)', textTransform:'uppercase', letterSpacing:'.065em', fontWeight:500 };
const num = { fontFamily:'var(--fnum)', fontVariantNumeric:'tabular-nums' };
const two = { display:'grid', gap:14, gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,340px),1fr))', minWidth:0 };
function href(h,label,url) {
  return h('a',{href:url,key:url,target:'_blank',rel:'noopener noreferrer',style:{color:'var(--acc)',fontSize:12,lineHeight:1.45,textDecoration:'underline',textUnderlineOffset:'3px',overflowWrap:'anywhere'}}, label + ' ↗');
}
function refs(h,keys) {return h('div',{style:spread},...keys.map(k=>href(h,...sources[k])));}
function select(h,name,current,choices,on,extra) {
  return h('select',{'aria-label':name,title:name,value:current,onChange:e=>on(e.currentTarget.value),style:{...bar,...extra}},
    ...choices.map(([v,text])=>h('option',{key:v,value:v},text)));
}
function metric(h,label,value,sub,emphasis) {
  return h('div',{style:{minWidth:0,display:'grid',gap:3,alignContent:'start'}},
    h('div',{style:small},label),
    h('div',{style:{...num,fontWeight:500,fontSize:18,color:emphasis || 'var(--ink)'}},value),
    sub && h('div',{style:small},sub));
}
const columns = {display:'grid',gap:12,gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,123px),1fr))'};
function shareView(h,D,code,components,o,set) {
  const u = o.meter ?? 0.2;
  const est = shareEstimate(components,D.bioShare,u/100);
  if (!est || !['J2','J53','B40'].includes(code)) return null;
  const fromInput = components.filter(c=>c.c==='J2').reduce((a,c)=>a+c.qty*D.bioShare(c.c)/est.total,0);
  return h('div',{style:{display:'grid',gap:9,padding:'12px 13px',background:'var(--surf2)',borderRadius:'var(--r-c)'}},
    h('div',{style:{...spread,justifyContent:'space-between'}},
      h('span',{style:caption},code==='B40'?'FAME fraction':'Synthetic fraction'),
      h('label',{style:{...spread,...small}},'Assumed meter σ',select(h,'Relative meter uncertainty',u,[0.05,0.1,0.2,0.5,1].map(d=>[d,d+'%']),v=>set({meter:+v})))),
    h('div',{style:columns},
      metric(h,'Recipe share',n(est.share,3)+'%',fromInput ? n(fromInput,3)+' pp from J2' : 'Volume basis'),
      metric(h,'Approx. 95% range',n(est.low,3)+' – '+n(est.high,3)+'%','Meter uncertainty only')),
    h('div',{style:small},'Assumes independent, unbiased meter errors with a normal approximation, fixed component assays and additive volumes. No residual tank stock included. ',href(h,...sources.meter)));
}
function composition(h,D,parts,byMass) {
  const all = parts.filter(c=>Number.isFinite(c.qty) && c.qty>0), total = all.reduce((a,c)=>a+c.qty,0);
  if (!total) return h('div',{style:small},'No positive component quantities recorded.');
  const rows = all.map(c=>({...c,p:D.prod(c.c),pct:c.qty/total*100}));
  return h('div',{style:{minWidth:0}},
    h('div',{style:{...caption,marginBottom:8}},byMass?'Formulation by mass · simulated':'Component volumes · simulated'),
    h('div',{style:{display:'flex',height:13,overflow:'hidden',gap:1,borderRadius:3,background:'var(--surf2)'}},
      ...rows.map((c,i)=>h('span',{key:i,title:c.p.label+' · '+n(c.pct,2)+'%',style:{background:c.p.color,flex:c.qty+' 1 0',minWidth:1}}))),
    ...rows.map((c,i)=>h('div',{key:i,style:{display:'flex',alignItems:'baseline',gap:9,paddingTop:8,...copy,fontSize:12}},
      h('span',{style:{width:8,height:8,background:c.p.color,flexShrink:0,borderRadius:8}}),
      h('span',{style:{flex:1}},c.p.label),
      h('span',{style:num},n(c.pct,2)+'%'))));
}

export function blendPanel(h,D,t,b,o,set,openResearch) {
  const p=D.prod(b.code), brief=productBrief(p);
  const smp=D.SAMPLES.find(x=>x.batch===b.id && x.term===t.id && x.link?.type==='blend');
  const gates = ['On hold','Awaiting test results'].includes(b.state) ? releaseBlockers(smp,b,D.TRANSFERS) : [];
  const meter = ['B40','J2','J53'].includes(b.code);
  const est = meter && shareEstimate(b.comps,D.bioShare);
  return h('details',{key:'science-'+b.id,style:{...box,display:'block',padding:0}},
    h('summary',{style:{padding:'12px 15px',fontSize:13,cursor:'pointer',lineHeight:1.55}},
      h('b',null,'Blend science'),h('span',{style:{...small,marginLeft:12}},
        est ? (b.code==='B40'?'FAME ':'Synthetic share ')+n(est.share,3)+'%  ·  Explore uncertainty' : p.fam+'  ·  View evidence')),
    h('div',{style:{...two,padding:'0 15px 14px'}},
      h('div',{style:{display:'grid',gap:10,alignContent:'start'}},h('div',{style:copy},brief.text),refs(h,brief.refs),
        gates.length ? h('div',{style:{...copy,color:'var(--warnInk)'}},gates.join(' · ')) : null,
        h('div',{style:small},'Scenario assumptions only. Batch release requires laboratory evidence.'),
        openResearch && h('button',{type:'button',style:{...bar,justifySelf:'start',cursor:'pointer'},onClick:openResearch},'Explore grade in Quality →')),
      est ? shareView(h,D,b.code,b.comps,o,set) : composition(h,D,b.comps,!!p.lube)));
}
function readings(h,o,set,brief) {
  const topic=brief.topic, status=o.search?.topic===topic?o.search:null, cached=papers.get(topic);
  const lookup=async()=>{
    set({search:{topic,loading:true}});
    try {await getPapers(topic); set({search:{topic}});} catch {set({search:{topic,error:true}});}
  };
  return h('div',{style:{display:'grid',gap:9,minWidth:0}},
    h('div',{style:caption},'Research sources'),refs(h,brief.refs),
    h('div',{style:{...spread,borderTop:'1px solid var(--line)',paddingTop:12}},
      !cached && h('button',{type:'button',style:{...bar,cursor:'pointer'},onClick:lookup,disabled:!!status?.loading},
        status?.loading?'Checking Crossref…':status?.error?'Retry Crossref':'Find research papers'),
      h('span',{style:{...small,flex:'1 1 180px'}},cached?'Crossref results · relevance ranked, unreviewed':'Only the public topic goes to Crossref. No batch data.')),
    h('div',{role:'status',style:{...small,display:'grid',gap:8}},
      status?.error && !cached ? h('span',null,'Unable to load papers. Use the references above or ',href(h,'search Crossref','https://search.crossref.org/?q='+encodeURIComponent(topic)),'.') : null,
      ...(cached || []).map(x=>href(h,(x.year?x.year+' · ':'')+x.title,x.url))));
}
function historyChart(h,S,series) {
  const pts=S.path, all=pts.map(p=>p.v), hi=Math.max(...all), lo=Math.min(...all), range=hi-lo || 1;
  const x=i=>14+i/Math.max(1,pts.length-1)*474, y=v=>17+(hi-v)/range*110;
  const dot=(i,p)=>h('circle',{key:i,cx:x(i),cy:y(p.v),r:p.outside?4:p.live?3:2.25,
    fill:p.outside?'var(--critInk)':p.live?'var(--ink)':'var(--ink3)'},
    h('title',null,p.date+' · '+p.batch+' · '+n(p.v,series.dp)+' '+series.unit));
  return h('div',{style:{minWidth:0}},
    h('div',{style:{...spread,...small,justifyContent:'space-between'}},
      h('span',null,'● Assay · ',h('b',{style:{color:'var(--acc)'}},'━ Smoothed mean')),
      h('span',{style:num},n(lo,series.dp)+' – '+n(hi,series.dp)+' '+series.unit)),
    h('svg',{role:'img','aria-label':series.label+' by observation, '+pts.length+' simulated results',viewBox:'0 0 502 144',
      style:{display:'block',width:'100%',background:'var(--surf2)',borderRadius:4,marginTop:6}},
      ...[17,44.5,72,99.5,127].map(v=>h('line',{key:'grid'+v,x1:14,x2:488,y1:v,y2:v,stroke:'var(--line)',strokeWidth:.65})),
      ...[series.spec?.lo,series.spec?.hi].filter(v=>Number.isFinite(v)&&y(v)>=5&&y(v)<=139).map((v,i)=>h('line',{key:'lim'+i,x1:14,x2:488,y1:y(v),y2:y(v),stroke:'var(--critInk)',strokeDasharray:'4 3'})),
      h('polyline',{fill:'none',points:pts.map((p,i)=>x(i)+','+y(p.v)).join(' '),stroke:'var(--ink4)',strokeWidth:1.2}),
      h('polyline',{fill:'none',points:pts.map((p,i)=>x(i)+','+y(p.level)).join(' '),stroke:'var(--acc)',strokeWidth:2.2}),
      ...pts.map((p,i)=>dot(i,p))),
    h('div',{style:{...spread,...small,justifyContent:'space-between',marginTop:4}},
      h('span',null,pts[0].date), h('span',null,'Batch sequence'), h('span',null,pts.at(-1).date)));
}
function statistics(h,D,P,t,code,o,set) {
  const trend=P?.qualityTrends(t).find(s=>s.code===code);
  if (!trend) {
    const samples=(t.superhub?D.HUB.state.samples:D.SAMPLES).filter(s=>s.code===code && (t.superhub || s.term===t.id) && s.tests?.length)
      .sort((a,b)=>b.at-a.at);
    const current = samples[0];
    return h('section',{style:box},h('div',{style:title},'Laboratory coverage'),
      h('div',{style:copy},current ? 'Latest simulated panel · '+current.batch : 'No comparable series for this grade at '+t.name+'.'),
      !current ? h('div',{style:small},'Select another site or product. The analysis needs results for the same grade, method and test temperature.') :
      current.tests.map((q,i)=>h('div',{key:i,style:{...spread,...copy,justifyContent:'space-between',borderTop:'1px solid var(--line)',paddingTop:8}},
        h('span',null,q.prop),h('span',{style:{...num,color:q.status==='Failed'?'var(--critInk)':'var(--ink)'}},
          q.result==null?q.status:q.result+' '+q.unit))),
      current && h('div',{style:small},'No historical model for this selection. Showing individual observations only.'));
  }
  const series = trend.props.find(p=>p.k===o.key) || trend.props[0];
  // Per-batch history contains a seeded demonstration plus this run's samples. Expose the distinction.
  const S = seriesStats(series.pts,series.spec,o.alpha || .25);
  if (!S) return h('section',{style:box},'No valid results.');
  const shown=S.path.filter(x=>x.live).length, dp=series.dp, unit=series.unit;
  const change = S.lastValueMae > 0 ? (1 - S.mae/S.lastValueMae)*100 : null;
  return h('section',{style:box},
    h('div',{style:{...spread,justifyContent:'space-between'}},
      h('div',{style:title},'Laboratory signal'),
      select(h,'Quality property',series.k,trend.props.map(p=>[p.k,p.label]),k=>set({key:k}))),
    h('div',{style:small},t.name+' · '+(S.n-shown)+' generated observations · '+shown+' run samples · '+series.method),
    h('div',{style:columns},metric(h,'Latest result',n(S.latest,dp)+' '+unit,S.path.at(-1).date),
      metric(h,'Within demo limits',S.passes+' / '+S.n, S.interval && '95% interval '+S.interval.map(v=>n(v*100,1)+'%').join(' – '),S.passes<S.n?'var(--critInk)':null)),
    historyChart(h,S,series),
    h('div',{style:{...spread,justifyContent:'space-between'}},h('span',{style:caption},'One-step backtest'),
      h('label',{style:{...spread,...small}},'New result weight',
        select(h,'New result weight',S.alpha,[[.1,'10%'],[.25,'25%'],[.5,'50%'],[.8,'80%']],a=>set({alpha:+a})))),
    S.count>=5 ? h('div',{style:columns},
      metric(h,'Smoothed MAE',n(S.mae,dp+1)+' '+unit,'Mean absolute error'),
      metric(h,'Last-value MAE',n(S.lastValueMae,dp+1)+' '+unit, S.count+' predictions')) : null,
    h('div',{style:copy},S.count<5?'At least ten observations are needed to compare errors.' :
      change==null?'The last-value model made no errors.':Math.abs(change)<0.05?'The errors are nearly equal.':
        'Smoothing gave '+n(Math.abs(change),1)+'% '+(change>0?'less':'more')+' error than repeating the previous value.'),
    h('details',{style:small},h('summary',{style:{cursor:'pointer',color:'var(--acc)'}},'How to interpret the model'),
      h('p',null,'After five observations, each forecast uses only earlier results in this sequence. The mean applies the selected weight to the newest reading. Limits appear as dashed lines if in view. Red points fall outside the demo limits.'),
      h('p',null,'The Wilson interval describes the fraction within limits under an independent-observation assumption. Correlation and simulated drift can narrow it artificially. Changing the weight after reviewing the errors makes the comparison exploratory. These data cannot validate plant performance or authorize release.'),
      refs(h,['ewma','wilson'])));
}
function policy(h,o,set,code) {
  const row=o.policy && schedule[o.policy]?o.policy:
    ['J2','J53','HEFA','JFC'].includes(code) ? Object.keys(schedule)[3] :
    ['B40','B0','FAME'].includes(code) ? Object.keys(schedule)[0] : Object.keys(schedule)[2];
  const size = o.volume ?? 10000, volume = size === '' ? NaN : Number(size);
  return h('section',{style:box},h('div',{style:{...spread,justifyContent:'space-between'}},
    h('span',{style:title},'Indonesia · procurement scenario'),
    h('span',{style:caption},'2026 decree snapshot')),
    h('div',{style:{...spread,justifyContent:'space-between'}},
      select(h,'Illustrative procurement category',row,Object.keys(schedule).map(k=>[k,k]),policy=>set({policy})),
      h('label',{style:{...spread,...copy}},'Finished kL',h('input',{type:'number',min:0,step:100,value:size,
        onChange:e=>set({volume:e.currentTarget.value}),style:{...bar,...num,width:114}}))),
    h('div',{style:{display:'grid',gap:10,gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,86px),1fr))'}},
      ...schedule[row].map((pct,i)=>{
        const year=2026+i,value=scenarioVolume(row,year,volume);
        return h('div',{key:year,style:{display:'grid',gap:6}},
          h('div',{style:{...spread,justifyContent:'space-between',...small}},
            h('span',null,year),h('b',{style:num},pct==null?'—':pct+'%')),
          h('div',{style:{height:7,background:'var(--surf3)',borderRadius:4}},
            h('div',{style:{height:'100%',width:(pct || 0)*2+'%',background:'var(--acc)',borderRadius:4}})),
          h('span',{style:{...num,fontSize:13}},value==null?'—':n(value,1)+' kL'));
      })),
    h('div',{style:small},!Number.isFinite(volume)||volume<0?'Enter a nonnegative volume. ' : '',
      'Indicative bio-component volume using selected rows of the published schedule. Bar scale 0–50%. A dash means no listed percentage. Confirm the current scope and exemptions before budgeting. This scenario never edits a batch. ',href(h,...sources.decree)));
}

export function researchView(h,D,P,{terminal,net,preferred,options={},set}) {
  const o=options, groups=productGroups(D);
  const codes=groups.flatMap(g=>g[1]);
  const initial=terminal.superhub ? D.HUB.info.GRADES[0].code : terminal.blend?.products?.[0] || 'B40';
  const code=[o.code,preferred,initial].find(k=>codes.includes(k)) || codes[0];
  const p=D.prod(code), brief=productBrief(p);
  const sites=D.TERMINALS.filter(t=>p.lube ? t.superhub : !t.superhub && (t.tanks.some(k=>k.code===code) || t.blend?.products?.includes(code)));
  const active=(net && sites.find(t=>t.id===o.site)) || (net && !sites.includes(terminal) && sites[0]) || terminal;
  const recipe=(p.lube ? D.HUB.info.GRADE[code]?.recipe : D.recipeFor(active,code)?.comps) || [];
  const components=recipe.map(([c,qty])=>({c,qty}));
  const local=sites.includes(active);
  return h('div',{style:{display:'grid',gap:15,minWidth:0,alignContent:'start'}},
    h('div',{style:{...spread,justifyContent:'space-between'}},
      h('div',{style:spread},
        h('select',{style:{...bar,width:275},value:code,'aria-label':'Research grade',onChange:e=>set({code:e.currentTarget.value,key:null,site:null,policy:null,search:null})},
          ...groups.map(([name,list])=>h('optgroup',{label:name,key:name}, ...list.map(c=>h('option',{key:c,value:c},D.prod(c).label))))),
        net && sites.length ? select(h,'Reference terminal',active.id,sites.map(t=>[t.id,t.name]),site=>set({site,key:null})) :
          h('span',{style:small},active.name)),
      h('span',{style:small},codes.length+' grades & materials · '+Object.keys(D.HUB.info.FAMILIES).length+' lubricant families')),
    h('div',{style:two},
      h('section',{style:box},
        h('div',{style:{...spread,justifyContent:'space-between'}},h('span',{style:caption},p.fam),h('span',{style:caption},p.code)),
        h('div',{style:{...title,fontSize:21,display:'flex',alignItems:'center',gap:10}},
          h('span',{style:{width:12,height:12,flexShrink:0,borderRadius:10,background:p.color}}),p.label),
        h('div',{style:copy},brief.text),
        recipe.length ? h('div',{style:small},p.lube?'Illustrative formulation. Actual supplier formulations remain unverified.':active.blend?.products.includes(code)?active.name+' · configured recipe':'Network example. No local recipe is scheduled by this view.') : null,
        recipe.length ? composition(h,D,components,p.lube):null,
        shareView(h,D,code,components,o,set),readings(h,o,set,brief)),
      local ? statistics(h,D,P,active,code,o,set) : h('section',{style:box},
        h('span',{style:title},'Outside this site’s catalog'),h('div',{style:copy},'Switch to All terminals to review the sites that handle this material.'))),
    !p.lube && policy(h,o,set,code));
}
