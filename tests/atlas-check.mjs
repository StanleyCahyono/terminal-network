// Run with node tests/atlas-check.mjs. All geometry and sources are local.
import assert from 'node:assert/strict';
import * as D from '../data.js';
import { SITES, inPoly } from '../site-fit.js';
import { atlasFor } from '../site-atlas.js?v=2';
import { layout, route } from '../sch-layout.js';
import { W, H } from '../sch-base.js';

const EPS = 1e-6;
const near = (a,b,why) => assert.ok(Math.abs(a-b)<EPS, why+' ('+a+' vs '+b+')');
const inFrame = ([x,y],why) => assert.ok(x>=0 && x<=W && y>=0 && y<=H, why+' at '+[x,y]);
const ids = rows => rows.map(r=>r.id).sort();
const sites = D.TERMINALS.filter(t=>!t.superhub);
const footprints = new Set(), estimated = [];
let modeled = 0, measured = 0, bayCount = 0, linkCount = 0;
assert.deepEqual(ids(sites), ["BIK","BJM","BLG","BOY","BPN","BTJ","CGK","CLP","DPS","DUM","HLP","HND","JUA","KNO","LBJ","LHW","LOP","MDC","MDN","MEU","MLG","NBX","PDG","PLJ","PLM","PLW","PNJ","PNK","SBY","SMB","SMG","SMH","SOQ","TGR","TJW","TRK","UJB","UPG","VPK","WGP","YIA"]);
assert.equal(atlasFor(D.term('MLB')), null, 'The superhub has its own model');

// Resolve source indices independently of the renderer. Assigned IDs can have
// a different order from the trace. Smaller depots use source order directly.
function checkTanks(t,a) {
  const source = SITES[t.id], traced = [];
  assert.deepEqual(ids(a.tanks),ids(t.tanks),t.id+' tank roster');
  assert.ok(Math.abs(Math.hypot(...a.north)-1)<0.001,t.id+' compass');
  for (const [i,k] of t.tanks.entries()) {
    const tank = a.tanks.find(p=>p.id===k.id), tag = t.id+'/'+k.id;
    const c = t.fit?.assign[k.id]?.c;
    const raw = source.t[c ? c.i : i];
    assert.ok(tank.r>0 && Number.isFinite(tank.r),tag+' radius');
    assert.ok(!a.water.some(poly=>inPoly(tank.x,tank.y,poly)),tag+' in water');
    if (tank.est) {
      assert.ok(!raw,tag+' has source coordinates');
      assert.ok(!inPoly(tank.x,tank.y,a.boundary),tag+' should be outside mapped parcel');
      assert.ok(a.labels.some(l=>/model only/i.test(l.text)),tag+' missing estimate label');
      estimated.push(tag);
      continue;
    }
    assert.ok(raw,tag+' missing source coordinates');
    near(2*tank.r/a.scale,raw[2],tag+' diameter in metres');
    traced.push({tank,raw});
    if(t.match){assert.equal(a.source,'scenario layout');modeled++;}
    else measured++;
  }
  // Every pair must keep its distance, east/west order and north/south order.
  // The signed components catch rotations and reflections missed by distances.
  const components = (x,y,[nx,ny]) => {
    const n = Math.hypot(nx,ny);
    return [(-ny*x+nx*y)/n,(nx*x+ny*y)/n];
  };
  for (const [i,{tank:p,raw:u}] of traced.entries()) {
    for (const {tank:q,raw:v} of traced.slice(i+1)) {
      const dx = (p.x-q.x)/a.scale, dy = (p.y-q.y)/a.scale;
      const x = u[0]-v[0], y = u[1]-v[1], tag = t.id+' '+p.id+' to '+q.id;
      near(Math.hypot(dx,dy),Math.hypot(x,y),tag+' spacing');
      const [east,north] = components(x,y,source.n);
      const [e,n] = components(dx,dy,a.north);
      near(e,east,tag+' easting');
      near(n,north,tag+' northing');
    }
  }
  for (const [i,k] of a.tanks.entries()) for (const p of a.tanks.slice(i+1)) {
    assert.ok(Math.hypot(k.x-p.x,k.y-p.y)>=k.r+p.r-EPS,t.id+' overlap '+k.id+' / '+p.id);
  }
}

function checkYard(t,a) {
  assert.deepEqual(a.berths.map(b=>b.name),t.marine||[],t.id+' berth list');
  for (const b of a.berths) {
    const sea=a.water.find(poly=>inPoly(b.x,b.y,poly));
    assert.ok(sea,t.id+' '+b.name+' must be afloat');
    // The water containing the berth must open onto the edge of the plan.
    // An isolated rectangle in the yard would also pass the afloat check.
    assert.ok(sea.some(([x,y],i)=>{
      const [u,v]=sea[(i+1)%sea.length];
      return (x===u&&y!==v&&(x===0||x===W)) || (y===v&&x!==u&&(y===0||y===H));
    }),t.id+' '+b.name+' has an isolated basin');
    assert.ok(b.len>0 && Number.isFinite(b.angle),t.id+' berth dimensions');
    inFrame(b.land,t.id+' pier');
  }
  assert.deepEqual(a.bays.map(b=>b.no),Array.from({length:t.truck},(_,i)=>i+1),t.id+' bays');
  assert.equal(a.points.some(p=>p.key==='gantry'),!!t.truck,t.id+' gantry');
  for (const p of a.points) {
    assert.ok(!a.water.some(poly=>inPoly(p.x,p.y,poly)),t.id+' '+p.key+' in water');
  }
  if (D.TRANSFERS.some(tr=>tr.term===t.id && tr.type==='Road receipt')) {
    assert.ok(a.points.some(p=>p.key==='road'),t.id+' missing road receipt');
  }
  for (const b of a.bays) {
    const tag = t.id+' bay '+b.no;
    assert.ok(b.w>0 && b.h>0 && Number.isFinite(b.angle),tag+' dimensions');
    assert.ok(!a.water.some(poly=>inPoly(b.x,b.y,poly)),tag+' in water');
    const u = Math.cos(b.angle*Math.PI/180), v = Math.sin(b.angle*Math.PI/180);
    for (const k of a.tanks) {
      const dx = k.x-b.x, dy = k.y-b.y;
      const x = Math.max(0,Math.abs(dx*u+dy*v)-b.w/2);
      const y = Math.max(0,Math.abs(dy*u-dx*v)-b.h/2);
      assert.ok(Math.hypot(x,y)>=k.r-EPS,tag+' intersects '+k.id);
    }
    bayCount++;
  }
}

function checkLinks(a) {
  const pump = a.points.find(p=>p.key==='pumps');
  assert.ok(pump,a.id+' pump node');
  const endpoints = [
    ...a.tanks.map(k=>[k.id,k]),
    ...a.points.filter(p=>p!==pump).map(p=>[p.key,p]),
    ...a.berths.map(b=>['ship:'+b.name,{x:b.land[0],y:b.land[1]}])
  ];
  const starts = new Map(endpoints);
  assert.equal(starts.size,endpoints.length,a.id+' duplicate endpoint');
  assert.deepEqual(a.links.map(l=>l.from).sort(),[...starts.keys()].sort(),a.id+' route coverage');
  for (const {from,to,pts} of a.links) {
    const tag = a.id+' '+from, start = starts.get(from);
    assert.equal(to,pump.key,tag);
    assert.ok(pts.length>=2,tag+' short route');
    const [x,y] = pts[0], [u,v] = pts.at(-1);
    near(Math.hypot(x-start.x,y-start.y),start.r||0,tag+' connection');
    near(Math.hypot(u-pump.x,v-pump.y),0,tag+' pump connection');
    pts.forEach(pt=>inFrame(pt,tag));
    // Test complete segments, including the first connection to a tank shell.
    for (let i=1;i<pts.length;i++) {
      const [x,y] = pts[i-1], dx = pts[i][0]-x, dy = pts[i][1]-y;
      // A rotated tank farm can still have square elbows. Use the relative
      // bearing of consecutive segments, never the map's horizontal axis.
      const length = Math.hypot(dx,dy);
      assert.ok(length>EPS,tag+' collapsed header segment');
      if (i>1) {
        const ax=x-pts[i-2][0], ay=y-pts[i-2][1];
        near((dx*ax+dy*ay)/(length*Math.hypot(ax,ay)),0,tag+' non-square elbow '+(i-1));
      }
      for (const k of a.tanks) {
        const f = Math.max(0,Math.min(1,((k.x-x)*dx+(k.y-y)*dy)/(dx*dx+dy*dy||1)));
        assert.ok(Math.hypot(k.x-x-f*dx,k.y-y-f*dy)>=k.r-EPS,tag+' crosses '+k.id);
      }
    }
    linkCount++;
  }
}

function checkViews(t,a) {
  const process = layout(D,t), before = t.tanks.map(k=>process.tanks[k.id].cx);
  const plan = layout(D,t,{plan:true});
  assert.deepEqual(plan.atlas,a,t.id+' shared plan');
  assert.equal(process.atlas,undefined,t.id+' process diagram must stay independent');
  assert.deepEqual(t.tanks.map(k=>process.tanks[k.id].cx),before,t.id+' mutated process coordinates');
  for (const {id,x,y,r} of a.tanks) {
    const p = plan.tanks[id];
    assert.deepEqual([p.cx,p.cy,p.r],[x,y,r],t.id+' '+id+' plan placement');
    assert.notEqual(p,process.tanks[id],t.id+' '+id+' view isolation');
  }
  for (const tr of D.TRANSFERS.filter(tr=>tr.term===t.id && tr.active)) {
    const paths = route(process,tr);
    assert.ok(paths.length && paths.every(p=>p.length>=2 && p.flat().every(Number.isFinite)),t.id+' process route '+tr.id);
  }
}

for (const t of sites) {
  const a = atlasFor(t);
  assert.equal(a?.id,t.id);
  assert.ok(Number.isFinite(a.scale) && a.scale>0,t.id+' scale');
  assert.ok(a.evidence?.summary && a.evidence.links.length,t.id+' source notes');
  assert.ok(a.boundary.length>=3,t.id+' parcel');
  footprints.add(JSON.stringify(a.boundary));
  for (const poly of [a.boundary,...a.water,...a.roads.map(r=>r.pts)]) poly.forEach(pt=>inFrame(pt,t.id));
  for (const p of [...a.tanks,...a.points,...a.buildings,...a.bays]) inFrame([p.x,p.y],t.id);
  checkTanks(t,a);
  checkYard(t,a);
  checkLinks(a);
  checkViews(t,a);
}
assert.equal(footprints.size,41,'Every site should have its own parcel');
assert.deepEqual(estimated.sort(),['CGK/T-06','CGK/T-07','JUA/T-06']);
assert.equal(measured,252);
assert.equal(modeled,176);
console.log('Atlas passed for',sites.length,'sites,',measured,'mapped tanks,',modeled,'scenario tanks,',estimated.length,'unmatched,',bayCount,'bays and',linkCount,'routes.');
