// Historical fixtures are functions of a local date and a fixed site profile.
// A later dispatch or gauge reading cannot alter a previous date.
import { BASE, NOW, dayNo, dayStart, tm, zone } from './clock.js?v=42';
import { TERMINALS } from './catalog.js?v=42';
import { TRANSFERS } from './state.js?v=42';
import { statement, tickets, signedDays, profile, prior } from './books.js?v=42';
import { dailyDemurrage, truckPerformance } from './forecast.js?v=42';

TERMINALS.forEach(profile);
const sum=(list,p)=>list.reduce((n,e)=>n+(p(e)||0),0);
function finalise(r,cap){
  const through=r.rec+r.dis;
  return {...r,lgPct:through?r.lgKl/through*100:0,fill:Math.min(1,Math.max(0,r.close/cap))};
}
export function liveDay(t) {
  const a=dayStart(0,t.tz),b=NOW,r=statement(t,a,b),p=truckPerformance(t);
  const legs=t.tanks.filter(k=>k.kind==='product').flatMap(k=>tickets(k,a,b)).filter(l=>l.q>0);
  const inbound=type=>sum(legs,l=>l.type===type?l.q:0);
  const shipIn=inbound('Ship-to-shore'),pipeIn=inbound('Pipeline receipt'),roadIn=inbound('Road receipt');
  const blendIn=Math.max(0,r.rec-shipIn-pipeIn-roadIn);
  return finalise({open:r.open,rec:r.rec,dis:r.dis,adj:r.adj,close:r.close,lgKl:r.variance,shipIn,pipeIn,roadIn,blendIn,
    ships:new Set(legs.filter(l=>l.type==='Ship-to-shore').map(l=>l.id)).size,
    trucks:p?.today||0,tat:p?.tat??null,demurrage:dailyDemurrage(t,r.day)??0,source:'Run tickets and simulated gauges'},profile(t));
}
export function dailyHistory(t, days=30){
  const today=dayNo(NOW,t.tz),cap=profile(t),saved=signedDays(t.id);
  return Array.from({length:days},(_,i)=>{
    const day=today-days+1+i, date=tm(day*1440-zone(t.tz)-BASE+720,t.tz,{date:true,tz:false}).replace(/ \d\d:\d\d$/,'');
    const r=saved.get(day)?.report?{...saved.get(day).report,contracts:saved.get(day).contracts,source:'Signed cutoff'}:day===today?liveDay(t):prior(t,day,cap);
    return finalise({day,date,...r},cap);
  });
}
export function networkHistory(days = 30, ids) {
  const ts = TERMINALS.filter(t => !t.superhub && (!ids || ids.includes(t.id))), per = ts.map(t => dailyHistory(t, days));
  return per[0].map((_, i) => { const row = { day: per[0][i].day, date: per[0][i].date }; ['open', 'rec', 'dis', 'close', 'lgKl', 'shipIn', 'pipeIn', 'roadIn', 'blendIn', 'ships', 'trucks', 'demurrage'].forEach(k => { row[k] = per.reduce((a, h) => a + (h[i][k] || 0), 0); }); row.lgPct = row.rec + row.dis ? row.lgKl / (row.rec + row.dis) * 100 : 0; return row; });
}
