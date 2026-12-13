const {test,expect}=require('@playwright/test');
const H=require('./helpers');

test('Remote ports open independently and coastal berths stay in the yard',async({page})=>{
  const errors=H.errors(page);
  await page.goto('/data.js');
  await page.addScriptTag({url:'/app/vendor/react.production.min.js'});
  await page.addScriptTag({url:'/app/vendor/react-dom.production.min.js'});
  const results=await page.evaluate(async()=>{
    const D=await import('/data.js');
    const T=await import('/vendor/three.module.min.js');
    const {yardAtlas}=await import('/site-atlas.js?v=1');
    const {layout}=await import('/sch-layout.js');
    const {renderAtlas}=await import('/atlas-plan.js');
    const {siteSnapshot,makeSite}=await import('/site-scene.js');
    const {picker}=await import('/site-camera.js?v=1');
    const node=document.createElement('div');
    document.body.append(node);
    const root=ReactDOM.createRoot(node),result={};
    D.tick();
    for(const id of ['PLM','BLG','SBY']){
      const t=D.term(id),L=layout(D,t,{plan:true}),yard=yardAtlas(L.atlas);
      const snap=siteSnapshot(D,t),opened=[];
      const opts={active:snap.active,selIds:[],focus:new Set(),related:new Set(),has:()=>true,
        onSite:key=>opened.push(key),on3d:id=>opened.push('transfer:'+id)};
      ReactDOM.flushSync(()=>root.render(renderAtlas(React.createElement,D,t,L,opts)));
      node.querySelectorAll('[aria-label^="Off-site "]').forEach(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
      const model=makeSite(D,t,L,snap,true),original=model.group,hits=picker(model,L.atlas);
      const scene=new T.Scene();
      scene.add(original);
      try{
        const view=result[id]={
          opened,
          water:node.querySelectorAll('[fill="url(#at-water-'+id+')"]').length,
          links:yard.links.filter(l=>l.from.startsWith('ship:')).length,
          berths:yard.berths.length,
          roster:L.atlas.berths.map(b=>model.assets.get('ship:'+b.name)?.berth)
        };
        if(id==='SBY')continue;
        for(const [i,b] of L.atlas.berths.entries()){
          const [x,y,u,v]=L.areas.find(a=>a.id==='berth'+i).box;
          const w=Math.max(320,Math.max(u-x,(v-y)*1540/890)*1.06);
          const view={x:(x+u-w)/2,y:(y+v-w*890/1540)/2,w};
          ReactDOM.flushSync(()=>root.render(renderAtlas(React.createElement,D,t,L,{...opts,view})));
          const shortcut=node.querySelector('[aria-label^="Off-site '+b.name+'"]');
          const rect=shortcut.getBoundingClientRect(),bounds=node.querySelector('svg').getBoundingClientRect();
          if(rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom)
            throw new Error(id+' '+b.name+' shortcut clipped at berth zoom');
          shortcut.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        }
        const b=L.atlas.berths[0],camera=new T.PerspectiveCamera(45,1,.1,1000);
        camera.position.set(b.x,200,b.y);camera.up.set(0,0,-1);camera.lookAt(b.x,0,b.y);
        const pick=()=>hits.pick(camera,node,{clientX:50,clientY:50});
        node.style.cssText='position:fixed;left:0;top:0;width:100px;height:100px';
        view.inlandPick=pick();
        model.showPort(true);
        model.animate(1,true);
        view.portPick=pick();
        view.portOnly=scene.children.length===1&&!!scene.getObjectByName('Off-site quay')&&!scene.getObjectByName('Terminal ground');
        model.showPort(false);
        view.restored=scene.children.length===1&&scene.children[0]===original&&pick()===view.inlandPick;
      }finally{hits.dispose();model.dispose();}
      if(scene.children.length)throw new Error(id+' retained a disposed scene');
    }
    root.unmount();
    return result;
  });
  for(const [id,roster] of [['PLM',['Jetty 1','Jetty 2']],['BLG',['Berth 1']]]){
    expect(results[id]).toEqual({
      roster,opened:[...roster,...roster].map(name=>'ship:'+name),water:0,links:0,berths:0,
      inlandPick:null,portPick:'ship:'+roster[0],portOnly:true,restored:true
    });
  }
  expect(results.SBY).toMatchObject({opened:[],water:1,links:2,berths:2});
  expect(errors).toEqual([]);
});
