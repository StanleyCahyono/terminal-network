// Run the local server first. Export the application's actual models for Blender.
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');
const {spawn}=require('child_process');
(async()=>{
 const dir=path.resolve(process.argv[2]||'/tmp/terminal-render');fs.mkdirSync(dir,{recursive:true});
 const server=spawn(process.execPath,['tests/server.js'],{stdio:'ignore'});
 await new Promise(r=>setTimeout(r,500));
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader',...(process.env.PW_SINGLE_PROCESS?['--no-zygote','--single-process']:[])]});
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.goto('http://localhost:4173/login.html');
  await page.exposeFunction('saveAsset',(name,data)=>{fs.writeFileSync(path.join(dir,name),Buffer.from(data,'base64'));});
  const report=await page.evaluate(async()=>{
   const T=await import('/vendor/three.module.min.js');
   const {GLTFExporter}=await import('/vendor/GLTFExporter.js');
   const {siteTruck}=await import('/bay3d.js');
   const {parts}=await import('/model-parts.js');
   const {isoTank,rack,pumpDetail,mixerDetail}=await import('/hardware3d.js');
   const {makeTanker}=await import('/ship3d.js');
   const out=[];
   async function save(name,group){
    group.updateMatrixWorld(true);
    // Flatten instancing to retain each component's colour in Blender.
    const instances=[];group.traverse(o=>{if(o.isInstancedMesh)instances.push(o);});
    for(const o of instances){
     const mats=new Map();
     for(let i=0;i<o.count;i++){
      const matrix=new T.Matrix4();o.getMatrixAt(i,matrix);
      const c=new T.Color();if(o.instanceColor)o.getColorAt(i,c);
      const key=c.getHexString();if(!mats.has(key)){const m=o.material.clone();m.color.multiply(c);mats.set(key,m);}
      const child=new T.Mesh(o.geometry,mats.get(key));child.matrixAutoUpdate=false;child.matrix.multiplyMatrices(o.matrix,matrix);o.parent.add(child);
     }
     o.removeFromParent();
    }
    const exporter=new GLTFExporter();
    const data=await exporter.parseAsync(group,{binary:true,onlyVisible:true});
    let binary='';for(const byte of new Uint8Array(data))binary+=String.fromCharCode(byte);
    await window.saveAsset(name,btoa(binary));out.push([name,data.byteLength]);
   }
   await save('sjip-truck.glb',siteTruck({size:32,comps:[1,2,3,4],livery:'sjip',plate:'L 8159 UUC'},new T.Color('#c99d48'),{fam:'Diesel'}));
   const iso=new T.Group(),a=parts(iso,false);isoTank(a);a.finish();await save('iso-tank.glb',iso);
   const skid=new T.Group(),k=parts(skid,false);for(let i=0;i<4;i++)rack(k,-1.65+i*1.1,5.4,false);k.finish();await save('gantry-risers.glb',skid);
   const pump=new T.Group(),p=parts(pump,false);pumpDetail(p,0);p.finish();await save('pump-detail.glb',pump);
   await save('product-tanker.glb',makeTanker({name:'MT. TERMINAL NUSANTARA',loa:126,beam:21,draft:6.5}).group);
   return out;
  });console.log(JSON.stringify(report));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
