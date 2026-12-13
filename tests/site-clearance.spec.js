const {test,expect}=require('@playwright/test');
const H=require('./helpers');
// Lock the simulation to the reported Jakarta Bay 12 view, including its loading roster.
test.beforeEach(async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-13T03:58:18Z'));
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
      const {yardAtlas}=await import('/site-atlas.js');
      const {districtPlan}=await import('/site-surroundings.js');
      const {bayRoutes,rackPort,equipmentScale}=await import('/site-feeds.js');
      const {projection}=await import('/site-roads.js');
      function crossFeeds(a,b){
        // 2D separation on the common elevated deck, including the pipe radii.
        const dist=([x,y],p,q)=>Math.hypot(...projection(x,y,p,q).map((v,i)=>v-[x,y][i]));
        for(let i=1;i<a.pts.length-1;i++)for(let j=1;j<b.pts.length-1;j++){
          const p=a.pts[i-1],q=a.pts[i],u=b.pts[j-1],v=b.pts[j];
          const side=([ax,ay],[bx,by],[x,y])=>(bx-ax)*(y-ay)-(by-ay)*(x-ax);
          if(side(p,q,u)*side(p,q,v)<0&&side(u,v,p)*side(u,v,q)<0)return true;
          if(Math.min(dist(p,u,v),dist(q,u,v),dist(u,p,q),dist(v,p,q))<a.r+b.r-.001)return true;
        }
        return false;
      }
      D.tick();const sites=D.TERMINALS.filter(t=>!t.superhub),failures=[];
      const subset=sites.filter((_,i)=>i%3===batch);
      for(const t of subset){
        const site=atlasFor(t),snap=siteSnapshot(D,t),plan=roadPlan(site);
        const zones=plan.zones.filter(z=>z.road),feeds=new Map();
        const fail=why=>failures.push(t.id+' '+why);
        const sockets=new Set(),routes=bayRoutes(site);
        const roads=plan.roads.filter(r=>r.kind!=='rail'&&r.kind!=='apron');
        const yard=yardAtlas(site),district=districtPlan(yard);
        if(site.buildings.some(b=>b.kind!=='apron')||district.lots?.length)
          fail('decorative building visible');
        if(roads.filter(r=>r.kind==='street').length!==1||
           [...roads,...district.roads].some(r=>r.mapped||r.kind==='yard'||r.kind==='drive'&&r.w<26))
          fail('minor streets or duplicate main road');
        for(const road of roads){
          for(const k of site.tanks)if(onRoad([k.x,k.y],road,k.r))fail('road crosses '+k.id);
          for(const pt of [road.pts[0],road.pts.at(-1)]){
            const [x,y]=pt;
            if(Math.min(x,y,1540-x,890-y)<.1)continue;
            if(roads.some(o=>o!==road&&onRoad(pt,o,road.w/2)))continue;
            const stands=[...plan.pads,...site.buildings,...site.points.filter(p=>p.key==='road').map(p=>({...p,w:92,h:73}))];
            if(!stands.some(b=>gap(b,x,y)<=road.w/2))fail('road ends in grass at '+pt);
          }
        }
        for(const {pts,r,no} of routes){
          for(let i=1;i<pts.length;i++){
            const [x,y]=pts[i-1],[u,v]=pts[i];
            for(const t of site.tanks){
              const [a,b]=projection(t.x,t.y,pts[i-1],pts[i]);
              if(Math.hypot(a-t.x,b-t.y)<t.r+r)fail('feed '+no+' crosses '+t.id);
            }
            if(i<2)continue;
            // Allow a four-degree transition into Makassar's rotated sheds.
            const [a,b]=pts[i-2],dot=Math.abs((u-x)*(x-a)+(v-y)*(y-b));
            const cosine=dot/(Math.hypot(u-x,v-y)*Math.hypot(x-a,y-b));
            if(!Number.isFinite(cosine)||cosine>.07&&cosine<.9975)fail('skew feed '+no);
          }
        }
        if(!roads.some(r=>r.pts.some(([x,z])=>Math.min(x,z,1540-x,890-z)<.1)))
          fail('no exterior access');
        for(const b of site.buildings.filter(b=>b.kind==='apron')){
          if(!roads.some(r=>r.pts.some(p=>gap(b,...p)<r.w/2)))fail('apron without service access');
        }
        const receipt=site.points.find(p=>p.key==='road');
        if(receipt&&plan.parcel){
          if(roads.some(r=>r.kind==='street'&&onRoad([receipt.x,receipt.y],r,43)))
            fail('receipt overlaps frontage');
          if(!roads.some(r=>r.access&&onRoad([receipt.x,receipt.y],r,37)))
            fail('unconnected receipt');
        }
        for(const a of routes)for(const b of routes)if(a.no<b.no&&crossFeeds(a,b))
          fail('intersecting feeds '+a.no+' and '+b.no);
        const image=new Image();
        image.src='/assets/terrain/'+site.id+'.jpg';
        await image.decode();
        if(image.naturalWidth!==640||image.naturalHeight!==640)fail('invalid satellite crop');
        for(const pad of plan.pads)for(const tank of site.tanks){
          if(gap(pad,tank.x,tank.y)<tank.r)fail('turning area on '+tank.id);
        }
        if(plan.parcel&&plan.roads.some(r=>r.mapped&&r.kind==='rail'&&
          r.pts.slice(1).some((q,i)=>blockedSpans(r.pts[i],q,[plan.parcel]).length)))
          fail('neighbourhood rail crosses yard');
        const cache={},model=makeSite(D,t,{atlas:site},snap,true,cache);
        try{
          // Test both the ground pass (including baked shadows) and the instanced models.
          if(cache.ground.trees?.length||district.trees?.length)fail('tree placements on ground');
          if(model.group.getObjectByName('District roofs')||model.group.getObjectByName('District facades'))fail('district buildings drawn');
          model.group.updateMatrixWorld(true);
          model.group.traverse(mesh=>{
            if(/^(?:trees?|shrubs?|leaves|crown|branch|foliage)\b/i.test(mesh.name))fail('vegetation drawn '+mesh.name);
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
              const end=rackPort(site,b),start=pts[0];
              const pump=site.points.find(p=>p.key==='pumps'),s=equipmentScale(site,pump);
              if(end.some((v,i)=>Math.abs(pts.at(-1)[i]-v)>.001))fail('bay '+no+' disconnected from riser');
              if(Math.abs(start[0]-pump.x-5.93*s)>.001||Math.abs(start[1]-2.11*s)>.001||
                Math.abs(start[2]-pump.y)>4.17*s)fail('bay '+no+' disconnected from pump');
              if(sockets.has(start.join()))fail('shared discharge socket '+no);
              sockets.add(start.join());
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
        foliage:model.group.children.filter(m=>/^(?:trees?|shrubs?|leaves|crown|branch|foliage)\b/i.test(m.name)).map(m=>m.name),
        tyre:model.group.getObjectByName('tyre rubber')?.geometry.type,
        plate:snap.board.bays[11].truck.plate,
        paved:gap(pad,...approach)===0,
        crosses:plan.roads.some(r=>r.kind==='street'&&onRoad([520,698],r)),
        bases:bases.length,
        conflicts:bases.filter(p=>plan.roads.some(r=>onRoad(p,r)))
      };
    }finally{model.dispose()}
  });
  expect(result).toMatchObject({tyre:'LatheGeometry',plate:'B 9156 JS',paved:true,crosses:true,conflicts:[]});
  expect(result.foliage).toEqual([]);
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
      // Check what actually reached the linked shader. The browser can
      // clear or cap its resource timing buffer before the first frame.
      const compile=material.onBeforeCompile;
      let uniforms;
      material.onBeforeCompile=function(shader,...args){
        compile.call(this,shader,...args);
        uniforms=shader.uniforms;
      };
      renderer.render(scene,camera);
      const gl=renderer.getContext(),pixels=new Uint8Array(256*144*4);
      gl.readPixels(0,0,256,144,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return {
        mask:mask.width,
        maskHeight:mask.height,
        texture:material.map.image.width,
        aerial:uniforms?.aerialReady.value,
        terrainPath:uniforms?.yardAerial.value.image?.src,
        grain:uniforms?.grainReady.value,
        detailWidth:uniforms?.yardGrain.value.image?.width,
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
  expect(result.aerial).toBe(1);
  expect(result.terrainPath).toContain('/assets/terrain/UJB.jpg');
  expect(result.grain).toBe(1);
  expect(result.detailWidth*.48/2).toBeGreaterThanOrEqual(200);
  expect(result.error).toBe(0);
  expect(errors).toEqual([]);
});

for(const id of ['PLM','UJB']){
  test(id+' local aerial decodes as a JPEG',async({page})=>{
    const size=await page.evaluate(async id=>{
      const image=new Image();
      image.src='/assets/terrain/'+id+'.jpg';
      await image.decode();
      return [image.naturalWidth,image.naturalHeight];
    },id);
    expect(Math.min(...size)).toBeGreaterThan(0);
  });
}
