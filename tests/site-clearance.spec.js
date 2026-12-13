const {test,expect}=require('@playwright/test');
const H=require('./helpers');
const fs=require('node:fs'),path=require('node:path');
const hasTerrain=id=>fs.existsSync(path.join(__dirname,'..','assets','terrain',id+'.jpg'));

// Lock the simulation to the reported Jakarta Bay 12 view, including its loading roster.
test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-13T03:58:18Z'));
  // Some checkouts generate aerials separately. Exercise the ordinary network
  // fallback for absent images. Existing files must still load and decode.
  await page.route('**/assets/terrain/*.jpg*',route=>{
    const id=path.basename(new URL(route.request().url()).pathname,'.jpg');
    return hasTerrain(id)?route.continue():route.abort();
  });
  await page.goto('/data.js');
});

for(let batch=0;batch<3;batch++){
  test('atlas pipe clearance and bay feeds, group '+(batch+1),async({page})=>{
    test.setTimeout(120000);
    const errors=H.errors(page);
    const result=await page.evaluate(async batch=>{
      const D=await import('/data.js');
      const {atlasFor}=await import('/site-atlas.js');
      const {siteSnapshot,makeSite}=await import('/site-scene.js');
      const {roadPlan,blockedSpans,onRoad,gap}=await import('/site-roads.js');
      D.tick();const sites=D.TERMINALS.filter(t=>!t.superhub),failures=[];
      const subset=sites.filter((_,i)=>i%3===batch);
      for(const t of subset){
        const site=atlasFor(t),snap=siteSnapshot(D,t),plan=roadPlan(site);
        const zones=plan.zones.filter(z=>z.road),feeds=new Map();
        const fail=why=>failures.push(t.id+' '+why);
        const model=makeSite(D,t,{atlas:site},snap,true);
        try{
          model.group.updateMatrixWorld(true);
          model.group.traverse(mesh=>{
            if(!mesh.matrixWorld.elements.every(Number.isFinite)||
               (mesh.isInstancedMesh&&!mesh.instanceMatrix.array.every(Number.isFinite)))fail('non-finite transform '+mesh.name);
            const {routePoints:pts,bayFeed:no,flowState,sourceTank}=mesh.userData;
            if(!pts)return;
            if(pts.length<2||!pts.every(p=>p.length===3&&p.every(Number.isFinite)))fail('invalid pipe route');
            if(no!=null){
              if(feeds.has(no))fail('duplicate feed '+no);
              feeds.set(no,pts);
              const b=site.bays.find(b=>b.no===no),row=snap.board.bays[no-1];
              if(!b||!row){fail('unknown bay '+no);return}
              const tr=snap.active.find(v=>v.id===row.tr);
              const state=row.fault||row.phase==='Isolated'?'isolated':
                row.stopped||tr?.state==='Paused'?'paused':
                !row.idle&&row.phase==='Loading'&&tr?.state==='In progress'&&tr.flow>0?'loading':'idle';
              if(flowState!==state)fail('bay '+no+' '+flowState+' instead of '+state);
              if(state==='loading'&&row.src&&sourceTank!==row.src)fail('bay '+no+' source '+sourceTank+' instead of '+row.src);
              if(![pts[0],pts.at(-1)].some(([x,y,z])=>y>=0&&gap(b,x,z)<.01))fail('bay '+no+' disconnected from its riser');
            }
            for(let i=1;i<pts.length;i++){
              const [x,y,z]=pts[i-1],[u,h,v]=pts[i];
              if(Math.min(y,h)<0||Math.min(y,h)>=Math.max(10,site.scale*6)||Math.hypot(u-x,v-z)<.01)continue;
              // Ignore internal elbows on a stand when a mapped drive ends on it.
              if(no!=null&&site.bays.some(b=>b.no===no&&gap(b,x,z)<.01&&gap(b,u,v)<.01))continue;
              if(blockedSpans([x,z],[u,v],zones).some(([a,b])=>b-a>.05))fail('exposed crossing at '+[x,z,u,v]);
            }
          });
          for(const b of site.bays)if(!feeds.has(b.no))fail('missing feed '+b.no);
          for(const p of model.group.userData.pipeBases||[]){
            if(plan.roads.some(r=>onRoad(p,r)))fail('pipe support in road '+p);
          }
        }finally{model.dispose()}
      }
      return {total:sites.length,checked:subset.length,failures};
    },batch);
    expect(result.total).toBe(41);
    expect(result.checked).toBeGreaterThan(0);
    expect(result.failures).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('Jakarta Bay 12 has paved access and clears the street at the former crossing',async({page})=>{
  const errors=H.errors(page);
  const result=await page.evaluate(async()=>{
    const D=await import('/data.js');
    const {atlasFor}=await import('/site-atlas.js');
    const {siteSnapshot,makeSite}=await import('/site-scene.js');
    const {roadPlan,onRoad,gap,at,laneScale}=await import('/site-roads.js');
    D.tick();const t=D.term('PLM'),site=atlasFor(t),snap=siteSnapshot(D,t);
    const b=site.bays[11],plan=roadPlan(site);
    const model=makeSite(D,t,{atlas:site},snap,false);
    try{
      const bases=model.group.userData.pipeBases;
      const pad=plan.pads.find(p=>gap(p,b.x,b.y)===0);
      const approach=at(b,0,-b.h/2-4.76*laneScale(site,b)-5);
      const ground=model.group.getObjectByName('Terminal ground');
      await ground.material.yardReady;
      return {
        plate:snap.board.bays[11].truck.plate,
        paved:gap(pad,...approach)===0,
        crosses:plan.roads.some(r=>r.kind==='street'&&onRoad([520,698],r)),
        bases:bases.length,
        conflicts:bases.filter(p=>plan.roads.some(r=>onRoad(p,r)))
      };
    }finally{model.dispose()}
  });
  expect(result).toMatchObject({plate:'B 9156 JS',paved:true,crosses:true,conflicts:[]});
  expect(result.bases).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('terminal ground compiles with its mask and local imagery',async({page})=>{
  const errors=H.errors(page);
  const result=await page.evaluate(async()=>{
    const D=await import('/data.js');
    const T=await import('/vendor/three.module.min.js');
    const {atlasFor}=await import('/site-atlas.js');
    const {siteSnapshot,makeSite}=await import('/site-scene.js');
    D.tick();const t=D.term('UJB'),site=atlasFor(t);
    const model=makeSite(D,t,{atlas:site},siteSnapshot(D,t),false);
    const ground=model.group.getObjectByName('Terminal ground'),material=ground.material;
    const renderer=new T.WebGLRenderer({alpha:true});
    renderer.setSize(256,144);
    try{
      const scene=new T.Scene(),camera=new T.OrthographicCamera(-770,770,445,-445,.1,2000);
      scene.add(ground,new T.HemisphereLight(0xffffff,0xa5b2aa,2));
      camera.up.set(0,0,-1);camera.position.set(770,1000,445);camera.lookAt(770,0,445);
      await material.yardReady;
      const mask=material.yardMask.image||material.yardMask;
      renderer.render(scene,camera);
      const gl=renderer.getContext(),pixels=new Uint8Array(256*144*4);
      gl.readPixels(0,0,256,144,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return {
        mask:mask.width,
        maskHeight:mask.height,
        texture:material.map.image.width,
        terrainRequested:performance.getEntriesByType('resource').some(r=>r.name.includes('/assets/terrain/UJB.jpg')),
        calls:renderer.info.render.calls,
        error:gl.getError(),
        variation:new Set(pixels.filter((_,i)=>i%4===0)).size
      };
    }finally{model.group.add(ground);renderer.dispose();model.dispose()}
  });
  expect(result.calls).toBeGreaterThan(0);
  expect(result.variation).toBeGreaterThan(8);
  expect(result.mask).toBeGreaterThan(0);
  expect(result.maskHeight).toBeGreaterThan(0);
  expect(result.texture).toBeGreaterThanOrEqual(1540);
  if(hasTerrain('UJB'))expect(result.terrainRequested).toBe(true);
  expect(result.error).toBe(0);
  expect(errors).toEqual([]);
});

for(const id of ['PLM','UJB']){
  test(id+' local aerial decodes as a JPEG',async({page})=>{
    test.skip(!hasTerrain(id),'Aerials have not been generated in this checkout');
    const size=await page.evaluate(async id=>{
      const image=new Image();
      image.src='/assets/terrain/'+id+'.jpg';
      await image.decode();
      return [image.naturalWidth,image.naturalHeight];
    },id);
    expect(Math.min(...size)).toBeGreaterThan(0);
  });
}
