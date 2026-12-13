const {test,expect}=require('@playwright/test');
const H=require('./helpers');

test('The site plan and whole-site camera include selectable jetties alongside the tanks',async({page})=>{
  const errors=H.errors(page);
  await page.goto('/data.js');
  await page.addScriptTag({url:'/app/vendor/react.production.min.js'});
  await page.addScriptTag({url:'/app/vendor/react-dom.production.min.js'});
  const results=await page.evaluate(async()=>{
    const D=await import('/data.js');
    const T=await import('/vendor/three.module.min.js');
    const {layout}=await import('/sch-layout.js');
    const {renderAtlas}=await import('/atlas-plan.js');
    const {siteSnapshot,makeSite}=await import('/site-scene.js');
    const {picker,frameFor}=await import('/site-camera.js?v=1');
    const {berthFrame}=await import('/site-waterfront.js?v=1');
    const node=document.createElement('div');
    node.style.cssText='position:fixed;left:0;top:0;width:1000px;height:600px';
    document.body.append(node);
    const root=ReactDOM.createRoot(node),result={};
    D.tick();
    for(const id of ['PLM','BLG','SBY']){
      const t=D.term(id),L=layout(D,t,{plan:true}),yard=L.atlas;
      const snap=siteSnapshot(D,t),opened=[];
      const opts={active:snap.active,selIds:[],focus:new Set(),related:new Set(),has:()=>true,
        onSite:key=>opened.push(key)};
      function pier(b){
        const el=node.querySelector('[role="button"][aria-label^="'+b.name+'"]');
        if(!el?.querySelector('path'))throw new Error(id+' missing pier for '+b.name);
        const rect=el.getBoundingClientRect(),bounds=node.querySelector('svg').getBoundingClientRect();
        if(!rect.width||!rect.height||rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom)
          throw new Error(id+' '+b.name+' clipped in the plan');
        return el;
      }
      ReactDOM.flushSync(()=>root.render(renderAtlas(React.createElement,D,t,L,opts)));
      for(const b of yard.berths)pier(b).dispatchEvent(new MouseEvent('click',{bubbles:true}));
      const model=makeSite(D,t,L,snap,true),hits=picker(model,yard);
      const scene=new T.Scene();
      scene.add(model.group);
      try{
        const water=node.querySelectorAll('[fill="url(#at-water-'+id+')"]').length;
        for(const [i,b] of yard.berths.entries()){
          const [x,y,u,v]=L.areas.find(a=>a.id==='berth'+i).box;
          const w=Math.max(320,Math.max(u-x,(v-y)*1540/890)*1.06);
          const view={x:(x+u-w)/2,y:(y+v-w*890/1540)/2,w};
          ReactDOM.flushSync(()=>root.render(renderAtlas(React.createElement,D,t,L,{...opts,view})));
          pier(b).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        }
        if(id==='PLM'){
          // This crop ends west of both piers. Keeping a berth label within
          // the map must never pull an offscreen ship back over the yard.
          const view={x:0,y:80,w:400};
          ReactDOM.flushSync(()=>root.render(renderAtlas(React.createElement,D,t,L,{...opts,view})));
          if([...node.querySelectorAll('svg text')].some(el=>el.textContent.startsWith('Jetty ')))
            throw new Error('Offscreen jetty label in the western crop');
        }
        // Pick targets alone are insufficient. Check the actual deck pieces
        // and water material are visible in the same scene as the tank farm.
        model.animate(1,true);
        const owners=new Set();
        let sea=false,ground=false;
        scene.traverseVisible(mesh=>{
          if(mesh.name==='Terminal ground')ground=true;
          if(mesh.material?.name==='Harbour water')sea=true;
          for(const key of mesh.userData.assets||[])if(key)owners.add(key);
        });
        const picks=[];
        for(const [width,height] of [[1000,600],[390,844]]){
          node.style.width=width+'px';node.style.height=height+'px';
          const camera=new T.PerspectiveCamera(36,width/height,.55,16200);
          const {target,offset}=frameFor(camera,yard,'whole',null,width<height);
          camera.position.copy(target).add(offset);
          camera.lookAt(target);camera.updateMatrixWorld();
          const rect=node.getBoundingClientRect();
          for(const b of yard.berths){
            const {x,z,lx,lz,size}=berthFrame(b);
            for(const spot of [[b.x,0,b.y],[x,8*size,z],[(x+lx)/2,6*size,(z+lz)/2]]){
              const p=new T.Vector3(...spot).project(camera);
              if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)
                throw new Error(id+' '+b.name+' outside whole-site view at '+width);
              picks.push(hits.pick(camera,node,{
                clientX:rect.left+(p.x+1)*rect.width/2,clientY:rect.top+(1-p.y)*rect.height/2
              }));
            }
          }
        }
        result[id]={opened,water,ground,sea,picks,
          tanks:yard.tanks.every(tank=>owners.has('tank:'+tank.id)),
          links:yard.links.filter(l=>l.from.startsWith('ship:')).length,
          decks:yard.berths.filter(b=>owners.has('ship:'+b.name)).map(b=>b.name),
          roster:yard.berths.map(b=>model.assets.get('ship:'+b.name)?.berth)};
      }finally{hits.dispose();model.dispose();}
      if(scene.children.length)throw new Error(id+' retained a disposed scene');
    }
    root.unmount();
    return result;
  });
  for(const [id,roster] of [['PLM',['Jetty 1','Jetty 2']],['BLG',['Berth 1']],['SBY',['Berth 1','Berth 2']]]){
    const keys=[...roster,...roster].map(name=>'ship:'+name);
    expect(results[id],id).toEqual({roster,opened:keys,picks:keys.flatMap(k=>[k,k,k]),water:1,ground:true,sea:true,tanks:true,
      decks:roster,links:roster.length});
  }
  expect(errors).toEqual([]);
});
