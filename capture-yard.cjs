const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
 const p=await browser.newPage({viewport:{width:970,height:626}});
 let errors=[];
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.on('pageerror',e=>errors.push(e.stack));
 await p.clock.setFixedTime(new Date('2026-12-13T03:58:18Z'));
 await p.goto('http://localhost:4173/data.js');
 const shot=await p.evaluate(async id=>{
  document.body.replaceChildren();
  const D=await import('/data.js'), T=await import('/vendor/three.module.min.js');
  const {makeSite,siteSnapshot}=await import('/site-scene.js?v=46');
  const {atlasFor}=await import('/site-atlas.js?v=1');
  const {outdoorLight}=await import('/photo-materials.js');
  D.tick();const t=D.term(id),s=atlasFor(t),snap=siteSnapshot(D,t);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const plm=id==='PLM',night=plm;
  const w=plm?970:1320,h=plm?626:728;
  renderer.setSize(w,h);renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,w/h,.55,16200);
  const m=makeSite(D,t,{atlas:s},snap,false);
  scene.add(m.group);m.animate(2.5,night);
  scene.background=new T.Color(night?'#21344a':'#c4d4d6');scene.fog=new T.Fog(scene.background,1700,5400);
  const sun=new T.DirectionalLight(night?'#91b5ec':'#fff1d8',night?1.22:2.82);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  const side=new T.DirectionalLight(night?'#ffdcac':'#d5edff',night?.49:.12);side.position.set(720,480,-680);
  const hemi=new T.HemisphereLight(night?'#afceee':'#edf6ff',night?'#64564a':'#8c998e',night?.84:.48);
  scene.add(sun,sun.target,side,hemi);
  const extent=plm?220:1080;
  sun.target.position.set(...(plm?[436,10,773]:[770,12,445]));
  sun.position.copy(sun.target.position).add(new T.Vector3(-675,808,605));
  sun.shadow.bias=-.0002;sun.shadow.normalBias=extent*.00042;
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:2,far:2750});
  sun.shadow.camera.updateProjectionMatrix();
  if(plm){
    camera.setViewOffset(2560,1278,1267,633,970,626);
    camera.position.set(724.17,71.88,659);camera.lookAt(266.22,0,862.61);
  }else if(id==='UPG'){
    camera.position.set(870,532,635);camera.lookAt(858,0,342);
  }else if(id==='SBY'){
    camera.position.set(828,755,1211);camera.lookAt(857,0,639);
  }else{
    camera.position.set(704,1194,1165);camera.lookAt(770,0,457);
  }
  camera.updateProjectionMatrix();
  const loaded=await Promise.all(['District ground','Terminal ground'].map(name=>m.group.getObjectByName(name).material.yardReady));
  let sky;
  await new Promise(resolve=>{sky=outdoorLight(renderer,scene,{ready:resolve});setTimeout(resolve,5000)});
  scene.environmentIntensity=night?.044:.68;
  renderer.render(scene,camera);
  const jpg=renderer.domElement.toDataURL('image/jpeg',.92).split(',')[1];
  const report={site:id,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls};
  sky?.dispose();m.dispose();renderer.dispose();
  return {jpg,report};
 },process.argv[2]);
 console.log(shot.report);
 const fs=require('node:fs');
 fs.writeFileSync(process.argv[2]+'.jpg',Buffer.from(shot.jpg,'base64'));
 for(let i=0;i<shot.jpg.length;i+=5000)console.log('SCENEJPG:'+shot.jpg.slice(i,i+5000));
 if(errors.length)throw Error(errors.join('\n').slice(0,4500));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
