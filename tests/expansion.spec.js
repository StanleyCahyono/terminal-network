const {test,expect}=require('@playwright/test');

test('operator roster, fleet, vessel dimensions and map coverage stay consistent', async ({page})=>{
  await page.goto('/data.js');
  const checks=await page.evaluate(async()=>{
    const D=await import('/data.js?v=42');
    const {vehicleStyle,SJIP,dispatchOrders}=await import('/sim/dispatch.js?v=42');
    const {vesselDimensions}=await import('/sim/bays.js?v=42');
    const {neighborhoods}=await import('/site-neighborhoods.js');
    const {atlasFor}=await import('/site-atlas.js?v=2');
    const {neighborhood}=await import('/site-context.js');
    const {inPoly}=await import('/site-fit.js');
    D.tick();
    const original=D.TERMINALS.filter(t=>t.match==='Confirmed');
    const java=['PLM','SBY','VPK','BLG','BOY','TGR','UJB','CLP','SMG','MLG','TJW','HLP','YIA','JUA','CGK','MLB'];
    const samples=Array.from({length:10000},(_,i)=>'L '+i+' JK');
    return {
      confirmed:original.map(t=>t.id).sort(), inferred:D.TERMINALS.filter(t=>t.match==='Pin estimate').length,
      unique:new Set(D.TERMINALS.map(t=>t.id)).size,
      uncovered:D.TERMINALS.filter(t=>!neighborhoods[t.id]?.r.length||(!t.superhub&&!neighborhood(atlasFor(t),inPoly).blocks.length)).map(t=>t.id),
      profiles:D.TERMINALS.filter(t=>t.match&&t.hydrant&&D.hydrantDetail(t)?.aprons?.length).length,
      share:samples.filter(plate=>vehicleStyle('SBY',plate)==='sjip').length/samples.length,
      away:D.TERMINALS.filter(t=>!java.includes(t.id)&&samples.some(plate=>vehicleStyle(t.id,plate)==='sjip')).map(t=>t.id),
      mismatches:D.TERMINALS.filter(t=>t.truck&&dispatchOrders(t).some(o=>
        o.livery!==vehicleStyle(t.id,o.plate)||(o.livery==='sjip')!==(o.haulier===SJIP))).map(t=>t.id),
      sizes:[1000,6000,15000,40000].map(planned=>vesselDimensions({planned,code:'J2'}).loa)
    };
  });
  expect(checks.confirmed).toHaveLength(27);
  expect(checks.confirmed).toEqual(expect.arrayContaining(['CLP','HLP','UJB','YIA']));
  expect(checks.inferred).toBe(0);
  expect(checks.unique).toBe(42);
  expect(checks.uncovered).toEqual([]);
  expect(checks.profiles).toBe(15);
  expect(checks.share).toBeGreaterThanOrEqual(.15);
  expect(checks.share).toBeLessThanOrEqual(.20);
  expect(checks.away).toEqual([]);
  expect(checks.mismatches).toEqual([]);
  expect(checks.sizes.every((v,i,a)=>!i||v>a[i-1])).toBe(true);
});
