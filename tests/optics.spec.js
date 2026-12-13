const {test,expect}=require('@playwright/test');
const H=require('./helpers');

test('contact shading follows depth, survives resize and releases its buffers',async({page})=>{
  const errors=H.errors(page);
  await page.goto('/login.html');
  const report=await page.evaluate(async()=>{
    const T=await import('/vendor/three.module.min.js');
    const {cameraEffects}=await import('/optics.js');
    const renderer=new T.WebGLRenderer(),gl=renderer.getContext();
    const camera=new T.PerspectiveCamera(40,1,.1,100);
    camera.position.set(3,3,5);camera.lookAt(0,.45,0);
    const scene=new T.Scene();scene.background=new T.Color(0x888888);
    // A flat grey box on an identically coloured floor has no contrast
    // until the camera reconstructs the occlusion at their contact edge.
    const grey=new T.MeshBasicMaterial({color:0x888888});
    const floor=new T.Mesh(new T.PlaneGeometry(90,90).rotateX(-Math.PI/2),grey);
    const box=new T.Mesh(new T.BoxGeometry(2,1,2),grey);box.position.y=.5;
    scene.add(floor,box);
    const light=cameraEffects(renderer,true),full=cameraEffects(renderer,false);
    function draw(fx,w,h){
      renderer.setSize(w,h);
      camera.aspect=w/h;camera.updateProjectionMatrix();
      fx.render(scene,camera);
      const image=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,image);
      // Ignore the far edge of the finite floor and the canvas border.
      const red=image.filter((_,i)=>i%4===0&&i>w*4*3&&i<w*4*(h-3));
      return {dim:red.filter(c=>c<130).length,normal:red.filter(c=>Math.abs(c-136)<=2).length,
        error:gl.getError(),canvas:renderer.getRenderTarget()===null};
    }
    const plain=draw(light,192,128),first=draw(full,192,128),second=draw(full,231,157);
    light.dispose();full.dispose();
    const textures=renderer.info.memory.textures;
    grey.dispose();floor.geometry.dispose();box.geometry.dispose();renderer.dispose();
    return {plain,first,second,enabled:full.enabled,lite:light.enabled,textures};
  });
  expect(report).toMatchObject({plain:{dim:0},lite:false,textures:0});
  for(const frame of [report.first,report.second]){
    expect(frame).toMatchObject({canvas:true,error:0});
    expect(frame.normal).toBeGreaterThan(10000);
    if(report.enabled)expect(frame.dim).toBeGreaterThan(30);
  }
  expect(errors).toEqual([]);
});

test('tank paint and harbour shaders draw and the reflected water moves in both modes',async({page})=>{
  const errors=H.errors(page);
  await page.goto('/login.html');
  const images=await page.evaluate(async()=>{
    const T=await import('/vendor/three.module.min.js');
    const {harbourWater,harbourField}=await import('/marine-water.js');
    const {tankPaint}=await import('/tank-paint.js');
    const {cameraEffects}=await import('/optics.js');
    const renderer=new T.WebGLRenderer(),gl=renderer.getContext();
    renderer.setSize(256,144);renderer.toneMapping=T.ACESFilmicToneMapping;
    const camera=new T.PerspectiveCamera(39,256/144,.1,500);
    camera.position.set(0,9,17);camera.lookAt(0,1.6,0);
    const results=[];
    for(const lite of [false,true]){
      const fx=cameraEffects(renderer,lite),scene=new T.Scene();
      const water=harbourWater(harbourField(lite,100,100,-50,-50),{lite});
      const sun=new T.DirectionalLight(0xfff0de,3);sun.position.set(-1,1,.75);
      scene.add(new T.Mesh(new T.PlaneGeometry(180,180).rotateX(-Math.PI/2),water.material),
        sun,new T.HemisphereLight(0xbadeff,0xa1937f,1.4));
      const spec=[3,5,.82,1.8];
      for(const surface of ['shell','roof']){
        const roof=surface==='roof';
        const mat=tankPaint(new T.MeshStandardMaterial(),surface,lite,spec);
        const tank=new T.Mesh(new T.CylinderGeometry(roof?.3:3,3,roof?.52:5,48,1,!roof),mat);
        tank.position.set(-3,roof?5.26:2.5,0);
        scene.add(tank);
      }
      function capture(t){
        water.time.value=t;
        fx.render(scene,camera);
        const image=new Uint8Array(256*144*4);
        gl.readPixels(0,0,256,144,gl.RGBA,gl.UNSIGNED_BYTE,image);
        return image;
      }
      const a=capture(0),b=capture(2.4);
      results.push({motion:a.filter((c,i)=>Math.abs(c-b[i])>3).length,gl:gl.getError(),
        bright:a.filter((c,i)=>i%4===0&&c>160).length});
      scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
      fx.dispose();
    }
    renderer.dispose();return results;
  });
  for(const image of images){
    expect(image.gl).toBe(0);
    expect(image.motion).toBeGreaterThan(100);
    expect(image.bright).toBeGreaterThan(500);
  }
  expect(errors).toEqual([]);
});
