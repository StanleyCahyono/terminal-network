// Run with node tests/science-check.mjs. Network and browser access are unnecessary.
import assert from 'node:assert/strict';
import * as D from '../data.js';
import { wilson, seriesStats, shareEstimate, testConforms, releaseBlockers } from '../blend-science.js';
import { productGroups, productBrief, researchView, sources, schedule, scenarioVolume, getPapers } from '../blend-research.js';

const near = (actual, expected) => assert.ok(Math.abs(actual-expected)<1e-6, actual+' ≠ '+expected);
assert.equal(wilson(0,0),null);
assert.equal(wilson(4,3),null);
near(wilson(0,10)[1],.2775328);
near(wilson(10,10)[0],.7224672);

const seq = [0,1,2,3,4,5,6].map((v,at)=>({v,at}));
const signal = seriesStats([...seq].reverse(),{lo:1,hi:6},.5);
assert.equal(signal.passes,6);
assert.equal(signal.count,2);
near(signal.lastValueMae,1);
near(signal.mae,1.953125);
near(signal.path[5].forecast,3.0625);
const altered = seriesStats([...seq.slice(0,5),{v:99,at:5}],{},.5);
near(signal.path[5].forecast,altered.path[5].forecast);
assert.equal(altered.interval,null);
assert.equal(seriesStats([{v:NaN,at:1}]),null);
assert.throws(()=>seriesStats(seq,{},0),RangeError);

const jet = [{c:'J2',qty:96.6},{c:'HEFA',qty:3.4}];
near(shareEstimate(jet,D.bioShare).share,5.37064);
const diesel = [{c:'B0',qty:596},{c:'FAME',qty:404}];
const estimate = shareEstimate(diesel,D.bioShare);
near(estimate.share,40.4);
near(estimate.uncertainty * 2, shareEstimate(diesel,D.bioShare,.004).uncertainty);
assert.equal(shareEstimate([{c:'J2',qty:0}],D.bioShare),null);
const jetSchedule = Object.keys(schedule).find(k=>k.includes('bioavtur'));
assert.equal(scenarioVolume(jetSchedule,2026,10000),null);
assert.equal(scenarioVolume(jetSchedule,2027,10000),100);
assert.equal(scenarioVolume(jetSchedule,2030,-1),null);

const passed = (prop,result,spec)=>({prop,result,spec,status:'Passed'});
assert.ok(testConforms(passed('Freezing point',-47,'≤ −47')));
assert.ok(!testConforms(passed('Freezing point',-45,'≤ −47')));
assert.ok(!testConforms(passed('Research octane number',91.9,'≥ 92')));
assert.ok(!testConforms(passed('Density',false,'≤ 850')));
const sample = {code:'J53',id:'s',term:'a',batch:'b',status:'Passed',link:{type:'blend',id:'b'},tests:[
  passed('Density @ 15 °C',810,'775 – 840'), passed('Flash point',44,'≥ 38'),
  passed('Freezing point',-49,'≤ −47'), passed('Thermal stability (JFTOT)','Pass','Pass')
]};
const blend = {id:'b',sample:'s',term:'a',code:'J53',state:'Awaiting test results',dst:'T-01',
  certs:['Base','HEFA','Batch'].map(name=>[name,'Received',name+'-01'])};
assert.deepEqual(releaseBlockers(sample,blend),[]);
assert.ok(releaseBlockers({...sample,tests:sample.tests.slice(0,-1)},blend).length);
assert.ok(releaseBlockers({...sample,link:{type:'blend',id:'c'}},blend).length);
assert.ok(releaseBlockers(sample,{...blend,certs:blend.certs.slice(1)}).length);
assert.ok(releaseBlockers(sample,{...blend,state:'In progress'}).length);
assert.ok(releaseBlockers(sample,blend,[{term:'a',batch:'b',shortQty:1}]).length);
assert.ok(releaseBlockers(sample,blend,[{term:'a',dst:'T-01',active:true}]).length);
assert.deepEqual(releaseBlockers(sample,blend,[{term:'a',batch:'b',shortQty:1,shortResolved:true}]),[]);

const refs = productGroups(D).flatMap(g=>g[1]);
assert.equal(new Set(refs).size,refs.length);
assert.equal(refs.length,D.PRODUCTS.length+D.COMPONENTS.length+D.HUB.info.GRADES.length+Object.keys(D.HUB.info.COMP).length);
const h = (type,props,...children)=>({type,props,children});
for (const code of refs) {
  const p=D.prod(code), brief=productBrief(p);
  assert.ok(brief.text && !brief.text.includes('undefined'),code);
  assert.ok(brief.refs.length && brief.refs.every(k=>sources[k]?.[1]?.startsWith('https://')),code);
  if (p.famCode) {
    assert.ok(brief.topic.includes(p.fam),code);
    assert.ok(brief.refs.includes('example-'+p.famCode),code);
  }
  assert.ok(researchView(h,D,null,{terminal:D.term('PLM'),net:true,options:{code},set(){}}));
}

const oldFetch = globalThis.fetch;
try {
  const topic=productBrief(D.prod('J2')).topic;
  globalThis.fetch = async()=>({ok:false,status:503});
  await assert.rejects(()=>getPapers(topic),/503/);
  globalThis.fetch = async(url,options)=>{
    assert.equal(new URL(url).searchParams.get('query.bibliographic'),topic);
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.credentials,'omit');
    return {ok:true,json:async()=>({message:{items:[
      {title:['<i>Study</i>'],DOI:'10.1000/a#b'}, {title:['No DOI'],DOI:'unknown'}
    ]}})};
  };
  const papers=await getPapers(topic);
  assert.equal(papers.length,1);
  assert.equal(papers[0].title,'Study');
  assert.equal(papers[0].url,'https://doi.org/10.1000/a%23b');
} finally { globalThis.fetch=oldFetch; }
console.log('Passed release checks, statistics, research lookup and '+refs.length+' catalog entries.');
