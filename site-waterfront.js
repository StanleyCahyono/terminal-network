// Site waterfront. The shore and berth axes come from the shared plan.
// Deck fittings, hull forms and water effects are illustrative.
import * as T from './vendor/three.module.min.js';
import { photoPavement } from './photo-materials.js';
const V = (x,y,z)=>new T.Vector3(x,y,z);
const pi=Math.PI, dark='#1e3442', white='#f1f4ee', gold='#f6a92f', iron='#627887',
      zinc='#bcced1', paint='#9f4631', edge='#293942', rubber='#16242b';
const surfaces=new WeakMap();
const yaw=b=>pi/2-b.angle*pi/180;

// Keep the shore masks in fixed plan coordinates even where sea extends
// to the horizon. Red represents shoaling, green occlusion and blue lights.
function field(lite){
  const cv=document.createElement('canvas'), scale=lite?.5:1;
  cv.width=1540*scale;cv.height=890*scale;
  const ctx=cv.getContext('2d');
  ctx.scale(scale,scale);
  ctx.fillStyle='#000';ctx.fillRect(0,0,1540,890);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
  const texture=new T.CanvasTexture(cv);
  texture.flipY=false;
  function line(u,v,x,z,w,c){
    ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(x,z);
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
  }
  return {texture,ctx,line};
}
function quay(A,site,polys,mask,lite){
  const {box,cyl,put}=A;
  let seed=39;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  for(const p of polys)for(let i=0;i<p.length;i++){
    if(p.length===2&&i===1)continue; // Open quay, no closing edge.
    const [x,z]=p[i],[u,v]=p[(i+1)%p.length],len=Math.hypot(x-u,z-v);
    if(len<.5 || (x===u&&(x===0||x===1540)) || (z===v&&(z===0||z===890)))continue;
    const near=site.berths.some(b=>Math.hypot(b.land[0]-(x+u)/2,b.land[1]-(z+v)/2)<len/2+85);
    const natural=!near&&['BIK','SMB','PNJ','PLJ'].includes(site.id);
    mask.line(x,z,u,v,84,'#160000');mask.line(x,z,u,v,37,'#230000');
    mask.line(x,z,u,v,18,'#281500');mask.line(x,z,u,v,8,'#144000');
    A.local((x+u)/2,(z+v)/2,-Math.atan2(v-z,u-x),1,()=>{
      if(natural){
        for(let k=0;k<len;k+=lite?8:4){
          const s=1.7+rand()*2.9;
          put('crown',rand()<.5?'#807e6f':'#5c6663',V(k-len/2,-1.3,rand()*3-1.5),s,s*.69,s*1.2,rand()*pi);
        }
        return;
      }
      box(0,-1.9,0,len+.35,4.2,2.6,'#4d5d5f');
      box(0,.29,0,len+.52,.58,4.3,'#b6b8b0');
      for(let k=7;k<len-3;k+=lite?38:20){
        const a=k-len/2;
        box(a,-1.15,0,1.7,3.6,3.5,iron);
        if(k%3===1){
          box(a,.68,0,4,.36,2.4,dark);
          cyl(a,1.36,0,.77,1.4,gold);
          cyl(a,2.02,0,1.03,.5,dark);
        }
      }
    });
  }
}

// The detached berths share one quay. Their old inset bounds carry no
// geographical meaning, so continue the water out to the horizon instead.
export function portWater(A,berths,lite){
  const b=berths[0],[x,z]=b.land,a=b.angle*pi/180;
  const u=Math.cos(a),v=Math.sin(a);
  const side=Math.sign((b.y-z)*u-(b.x-x)*v)||1;
  const at=(along,across=0)=>[x+u*along-v*across*side,z+v*along+u*across*side];
  const far=14000;
  const sea=water(A,{berths,shore:[[at(-1400),at(1400)]],
    water:[[at(-far),at(far),at(far,far),at(-far,far)]]},lite);
  const concrete=photoPavement(new T.MeshStandardMaterial(),10,false,true);
  // A lazily opened port may render before any image has decoded. Sampling
  // Three's empty texture returns black. Keep a lit concrete fallback until
  // each map is usable, and signal the reduced-motion viewer to draw again.
  const {map,normalMap,roughnessMap}=concrete;
  concrete.map=concrete.normalMap=concrete.roughnessMap=null;
  concrete.color.set('#abaea7');
  concrete.yardReady=Promise.all([map,normalMap,roughnessMap].map(m=>m.photoReady)).then(([color,normal,rough])=>{
    if(color){concrete.map=map;concrete.color.set(0xffffff);}
    if(normal)concrete.normalMap=normalMap;
    if(rough)concrete.roughnessMap=roughnessMap;
    concrete.needsUpdate=true;
  });
  const bank=new T.Mesh(new T.PlaneGeometry(far*2,far).rotateX(-pi/2),concrete);
  const [cx,cz]=at(0,-far/2);
  bank.name='Off-site quay';bank.position.set(cx,0,cz);bank.rotation.y=-a;
  bank.receiveShadow=true;A.group.add(bank);
  for(const {land:[lx,lz],len} of berths){
    A.local(lx,lz,-a-side*pi/2,len/240,()=>{
      // Bring the elevated access deck down to the apron at the quay wall.
      const tilt=new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.atan2(7.87,56));
      A.put('box','#95a8a9',V(-28,3.08,0),57,1.8,14.6,tilt);
      for(const s of [-1,1]){
        A.pipe([-56,2.7,s*6.8],[0,10.57,s*6.8],.25,gold);
        for(let i=0;i<=7;i++)A.cyl(-56+i*8,1.35+i*7.87/7,s*6.8,.18,2.7,gold);
      }
      for(const j of [-1,0,1])A.run([[0,9.32,j*2.7],[-56,1.45,j*2.7],[-62,1.45,j*2.7],[-62,-1,j*2.7]],1,j?zinc:iron);
    });
  }
  return sea;
}

export function water(A,site,lite=false){
  if(!site.water?.length)return null;
  const mask=field(lite), time={value:0}, night={value:0};
  surfaces.set(A,mask);
  quay(A,site,site.shore||site.water,mask,lite);
  // A repeatable random field for the short capillary waves. Filtered mip
  // levels avoid shimmer when the camera zooms out.
  const noise=new Uint8Array(128*128*4);
  let r=32;
  for(let i=0;i<noise.length;i++){r=(Math.imul(1664525,r)+1013904223)>>>0;noise[i]=r>>>24;}
  const tile=new T.DataTexture(noise,128,128,T.RGBAFormat);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.generateMipmaps=true;
  tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
  tile.needsUpdate=true;
  const material=new T.ShaderMaterial({
    fog:true,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),time,night,ripples:{value:tile},coast:{value:mask.texture},
      river:{value:site.id==='PLJ'?1:0},island:{value:['SMB','BIK'].includes(site.id)?1:0}},
    defines:lite?{LIGHT_DETAIL:1}:{},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(wp,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 wp;
      uniform sampler2D ripples,coast;
      uniform float time,night,river,island;
      const vec2 extent=vec2(1540.,890.);
      vec3 sampleField(vec2 p){
        vec2 uv=p/extent;
        vec2 d=min(uv,1.-uv)*extent;
        return texture2D(coast,uv).rgb*smoothstep(-.15,4.,min(d.x,d.y));
      }
      void main(){
        vec2 world=wp.xz;
        vec2 p=mat2(.9397,-.342,.342,.9397)*world;
        float t=mod(time,12000.);
        vec2 wind=vec2(.24,.92)*t;
        vec3 viewDir=isOrthographic?vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]):normalize(cameraPosition-wp);
        vec4 swell=texture2D(ripples,(p+wind)*vec2(.00021,.00069));
        vec2 chop=texture2D(ripples,(p-wind*2.2)*vec2(.0011,.0037)+swell.rg*.019).rg-.5;
        vec2 wave=chop*.25+.095*(swell.gb-.5);
        #ifndef LIGHT_DETAIL
          wave+=(texture2D(ripples,(p+wind)*vec2(.003,.011)+chop*.018).bg-.5)*.18;
          wave+=(texture2D(ripples,(p-wind*.55)*vec2(.007,.024)).rg-.5)*.072;
        #endif
        wave+=.034*vec2(sin(p.y*.31+p.x*.13+t*.91+swell.g*4.),cos(p.y*.58-p.x*.07-t*1.5+swell.b*4.));
        vec3 N=normalize(vec3(wave.x*.56,1.,wave.y));
        vec3 shore=sampleField(world+wave*4.);
        vec2 toward=viewDir.xz/max(.25,viewDir.y);
        vec3 reflected=sampleField(world-9.*toward+wave*36.);
        vec3 farGlow=sampleField(world-23.*toward+wave*56.);
        float fresnel=pow(1.-clamp(dot(N,viewDir),.0,1.),3.);
        float haze=.24*swell.x+.4*texture2D(ripples,world*.000046).r+.81*shore.r;
        vec3 deep=mix(vec3(.008,.061,.118),vec3(.014,.092,.149),island);
        vec3 shoal=mix(vec3(.031,.26,.285),vec3(.036,.381,.369),island);
        deep=mix(deep, vec3(.044,.101,.098),river);
        shoal=mix(shoal,vec3(.174,.244,.161),river);
        vec3 water=mix(deep,shoal,min(1.,haze))*(.91+wave.y*.68+wave.x*.4);
        vec3 sky=mix(vec3(.31,.58,.81),vec3(.8,.9,.99),fresnel);
        vec3 halfDir=normalize(viewDir+normalize(vec3(-.28,.73,-.63)));
        float glint=pow(max(dot(halfDir,N),.0),310.);
        float fleck=pow(clamp(1.-abs(.129-wave.y)*7.,.0,1.),6.)*smoothstep(.032,.15,wave.x);
        vec3 col=mix(water,sky,.053+fresnel*.67+wave.y*.057);
        col+=vec3(1.,.93,.76)*(glint*1.14+fleck*.38);
        col*=1.-.61*shore.g-.22*reflected.g;
        col*=mix(vec3(1.),vec3(.16,.2,.28),night);
        float glow=.5*shore.b+reflected.b*.40+farGlow.b*.23;
        col+=vec3(1.,.58,.21)*glow*(.14+night*1.46)*(.64+wave.x*3.);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  material.addEventListener('dispose',()=>{mask.texture.dispose();tile.dispose()});
  for(const poly of site.water){
    const shape=new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)));
    const plane=new T.Mesh(new T.ShapeGeometry(shape).rotateX(-pi/2),material);
    plane.position.y=-.85;plane.raycast=()=>{};
    A.group.add(plane);
  }
  return {time,night};
}

// Loft the beam, sheer and waterline independently. Bow and stern flare at
// different rates. A single vertex-coloured shell keeps the plate count low.
function hull(A,key,deck,navy){
  const stations=[[-120,11,12],[-118,15.8,12],[-113,18.5,12],[-101,19.5,12],
    [-82,19.8,12],[59,19.8,12],[77,19.2,12.2],[90,17.6,12.8],
    [100,15.2,13.7],[108,11.5,14.7],[114,7.3,15.4],[118,3.4,15.9],[120,.18,16.1]];
  const vertices=[],indices=[],shades=[];
  function face(a,b,c,d,tint){
    const n=vertices.length/3, color=new T.Color(tint);
    for(const v of [a,b,c,d]){vertices.push(...v);shades.push(...color.toArray());}
    indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  const colors=['#82332d','#c15436','#d8c5aa',navy,'#405d72','#f0e7cf'];
  const ribs=stations.map(([z,w,h])=>{
    const taper=Math.max(0,(z-67)/53), cut=Math.max(0,(-z-91)/29);
    const stack=s=>[
      [w*s*.86,-5,z-10*taper+5*cut],
      [w*s*.966,-.8,z-7*taper+3.3*cut],
      [w*s*.995,1.56,z-5*taper+1.7*cut],
      [w*s,2.02,z-4.6*taper+1.45*cut],
      [w*s,h-1.7,z-.62*taper],
      [w*s,h-.52,z-.15*taper],
      [w*s,h,z]
    ];
    return [stack(-1),stack(1)];
  });
  for(let i=1;i<ribs.length;i++){
    const [a,b]=ribs[i-1],[c,d]=ribs[i];
    for(let j=0;j<colors.length;j++){
      face(a[j],c[j],c[j+1],a[j+1],colors[j]);
      face(b[j],b[j+1],d[j+1],d[j],colors[j]);
    }
    face(a[6],c[6],d[6],b[6],deck);
  }
  for(const j of [0,1,2,3,4,5]){
    const [s,t]=ribs[0],[a,b]=ribs.at(-1);
    face(s[j],s[j+1],t[j+1],t[j],colors[j]);
    face(a[j],b[j],b[j+1],a[j+1],colors[j]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.16}));
  m.castShadow=m.receiveShadow=true;
  m.userData.pick=m.userData.asset=key;A.attach(m);
  return stations;
}

function ship(A,key,tr,accent,side,lite){
  const {box,cyl,put,pipe,run}=A;
  const alt=(tr.vessel.charCodeAt(tr.vessel.length-1)+tr.vessel.length)%3;
  const deck=['#aa5038','#27685f','#b44832'][alt];
  const rails=hull(A,key,deck,['#142c43','#1c3b4a','#1c303a'][alt]);
  const vent=(x,y,z,h,r=1)=>{
    cyl(x,y+h/2,z,r,h,zinc);cyl(x,y+h,z,r*1.29,.69,white);
  };
  // Deck edge follows the rising forecastle.
  for(const s of [-1,1]){
    for(let i=1;i<rails.length;i++){
      const [z,w,y]=rails[i-1],[u,d,h]=rails[i];
      const n=lite?1:Math.ceil((u-z)/10);
      for(let k=0;k<n;k++){
        const t=k/n;
        cyl((w+(d-w)*t)*s*.971,y+.82+(h-y)*t,z+(u-z)*t,.16,1.64,white);
      }
      for(const j of lite?[1.7]:[.8,1.7])pipe([s*w*.971,y+j,z],[s*d*.971,h+j,u],.15,white);
    }
    box(16.4*s,12.09,-4,.53,.18,155,'#e6be62');
  }
  // Cargo pipe rack, deck trunks and the midships manifold.
  const n=lite?4:7;
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*1.44;
    const c=i===1?gold:i===2?accent:i%2?white:zinc;
    run([[x,12.5,-72],[x,15.3,-68],[x,15.3,71],[x,13.2,78]],.58,c);
  }
  for(let i=-3;i<=3;i++){
    const z=21.4*i;
    box(0,13.45,z,10.6,2.45,.9,iron);
    if(!i)continue;
    for(const s of [-1,1]){
      box(s*10.7,12.23,z,10.1,.43,18.7,deck);
      cyl(s*11.7,12.9,z,2.82,1.5,dark);
      cyl(s*11.7,13.7,z,2.47,.89,zinc);
      cyl(s*11.7,14.35,z,1.57,.46,white);
      run([[0,16.1,z-4.9],[s*9,16.1,z-4.9],[s*9,13,z-4.9]],.47,white);
      if(!lite){
        box(s*11.7,14.78,z,.42,.4,3.6,iron);
        vent(s*14.5,12.4,z+6.6,2.4,.61);
        cyl(s*7,13.5,z+4.5,.47,2.55,paint);
        cyl(s*7,15,z+4.5,1.01,.25,gold);
      }
    }
  }
  box(0,14.8,0,36.7,1.5,14.5,iron);
  for(let j=-2;j<=2;j++){
    pipe([-17,16.9,j*2.56],[17,16.9,j*2.56],.96,j?white:accent);
    for(const s of [-1,1])pipe([s*16,16.9,j*2.56],[s*17.8,16.9,j*2.56],1.22,gold);
  }
  for(const z of [-32,37]){
    box(0,17,z,13,1.2,2.9,iron);
    box(0,18.2,z+1.29,13,.37,.32,white);
    for(const x of [-6,6])cyl(x,15.5,z,.37,6.1,zinc);
  }
  // Accommodation block with recessed window bands and outboard bridge wings.
  box(0,13.24,-89,34,2.5,27,'#667e84');
  for(let j=0;j<4;j++){
    const y=14.5+j*4.66, width=29-j*1.34, z=-89+j*.72;
    box(0,y+2.3,z,width,4.6,16.2,white);
    box(0,y+4.5,z,width+1.6,.79,17.8,'#c7d6d4');
    for(const s of [-1,1]){
      if(!lite)for(let i=-2;i<=2;i++)box(i*4.15,y+2.56,z+s*8.15,2.07,1.61,.29,dark);
      for(const k of [-4.5,.1,4.5])box(s*width/2,y+2.48,z+k,.34,1.52,2.3,dark);
    }
  }
  box(0,33.4,-85.4,39.7,1.28,15.8,white);
  box(0,35.6,-85.5,30.8,4.3,14.5,'#133548');
  box(0,37.95,-85.4,33.4,1.17,16.5,white);
  for(const s of [-1,1]){
    box(18.9*s,34.65,-85.4,1.82,2.38,15.8,white);
    for(const z of [-90,-85,-80])box(s*15.49,35.5,z,.27,4.2,.47,zinc);
    if(!lite)for(let i=-4;i<=4;i++)box(i*3.67,35.7,-85.5+7.33*s,.4,4.2,.32,zinc);
    put('dome','#f26824',V(16.2*s,22,-92),2.1,2.22,7.1);
    for(const z of [-96,-88])pipe([14*s,26,z],[17.9*s,23,z],.63,white);
    cyl(10*s,40.3,-85.6,.8,4.3,white);
    put('dome',white,V(10*s,42.3,-85.6),1.7,1.7,1.7);
  }
  box(0,20.4,-104.6,11.4,16.6,9.9,white);
  box(0,33.6,-104.6,10.1,12,8.9,paint);
  box(0,38.54,-104.6,10.56,3.1,9.4,edge);
  for(const s of [-1,1])cyl(s*2.4,40.9,-104.6,1.55,3.7,dark);
  // Two masts and deck machinery.
  for(const [y,z,h] of [[38.4,-85,17.6],[14.6,101,13.9]]){
    cyl(0,y+h/2,z,.59,h,white);
    box(0,y+h*.57,z,11,.55,.7,white);
    box(0,y+h*.83,z,6.6,.51,.91,white);
    if(!lite)for(const s of [-1,1])pipe([0,y+h*.7,z],[s*4,y,z-3],.13,zinc);
    cyl(0,y+h+.3,z,.47,.86,gold);
  }
  for(const s of [-1,1])for(const z of [-111,89,99]){
    const y=z>0?14.8:12;
    box(s*8.2,y+.53,z,5.7,1.12,4.8,iron);
    vent(s*8.2,y+1,z,1.21,1.7);
  }
  // A mast crane alongside the central walkway, away from the loading arms.
  const x=-side*13;
  cyl(x,19.05,7,1.64,13.8,white);
  pipe([x,25,7],[x,29,31],.98,gold);
  pipe([x,21,5],[x,28,22],.47,zinc);
}

import { vesselDimensions } from './sim/bays.js?v=42';
export function berth(A,b,tr,D,lite=false){
  const {box,cyl,pipe,run,put,tag}=A;
  const [lx,lz]=b.land, a=yaw(b), size=b.len/240;
  const dx=Math.cos(a), dz=-Math.sin(a);
  const side=Math.sign((lx-b.x)*dx+(lz-b.y)*dz)||1;
  const key='ship:'+b.name;
  const accent=tr?D.prod(tr.code).color:gold;
  tag(key);
  // Port and starboard vary by the side facing land. The bow always follows
  // the 2D bearing and the pier terminates exactly at the mapped connection.
  const ratio=tr?Math.min(1.1,Math.max(.39,vesselDimensions(tr).loa/190)):1;
  const dxHull=side*18*(1-ratio);
  const deck=38*side, start=deck*size;
  const mask=surfaces.get(A);
  if(mask){
    const {ctx,line}=mask;
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(-a);ctx.scale(size,size);
    if(tr){
      ctx.save();ctx.translate(dxHull,0);ctx.scale(ratio,ratio);
      line(0,-95,0,88,55,'#002200');
      line(0,-98,0,87,46,'#004900');
      line(0,-100,0,80,42,'#004900');
      line(0,74,0,106,28,'#004100');
      line(-15,-85,15,-85,19,'#000087');
      line(-13,99,13,99,8,'#00006e');
      for(const j of [-1,1])line(16*j,-65,17*j,68,8,'#00002f');
      ctx.restore();
    }
    line(deck,-41,deck,41,29,'#003600');
    line(deck,-33,deck,33,21,'#004100');
    for(const i of [-1,1])line(deck,i*32,deck,i*32+1,14,'#00009d');
    ctx.restore();
    line(b.x+start*dx,b.y+start*dz,lx,lz,18*size,'#003c00');
    mask.texture.needsUpdate=true;
  }
  A.local(b.x,b.y,a,size,()=>{
    if(tr)A.local(dxHull,0,0,ratio,()=>{
      ship(A,key,tr,accent,side,lite);
      const asset=A.assets.get(key);
      if(asset){asset.loa=vesselDimensions(tr).loa;asset.span=b.len*ratio*1.48;}
    });
    // Pile-supported loading platform, bridge to the mooring dolphins.
    box(deck,5.8,0,26,4,78,'#87999a');
    box(deck,8.12,0,26.7,1.43,79.3,'#c2c8c0');
    for(const s of [-1,1]){
      const z=s*34;
      for(const x of [29,47]){
        cyl(x*side,1,z,1.66,10.7,dark);
        cyl(x*side,2.7,z,1.81,1.3,gold);
      }
      box(deck,9,z+4*s,26,.35,1,gold);
      cyl(44*side,19.4,z,.44,22,white);
      box(44*side,30.1,z,4.85,1.54,2,edge);
      box(44*side,29.44,z,4.69,.61,2,white);
      A.lamp(44*side,30.9,z,1.9);A.lamp(44*side,29,z,1.3);
      const foot=[[deck,7,z],[29*side,7,79*s],[37*side,7,122*s]];
      for(let i=1;i<foot.length;i++){
        const [u,,v]=foot[i-1],[x,,w]=foot[i];
        const g=Math.hypot(x-u,w-v);
        box((x+u)/2,7,(w+v)/2,g,1.7,4.3,iron,-Math.atan2(w-v,x-u));
        if(!lite)for(const j of [-1,1]){
          pipe([u+j*1.9,10,v],[x+j*1.9,10,w],.16,gold);
          for(let k=0;k<5;k++)cyl(u+j*1.9+(x-u)*k/5,8.8,v+(w-v)*k/5,.16,2.5,gold);
        }
        box(x,6.7,w,12,3.7,14.4,'#96a8a7');
        cyl(x,1.5,w,3,10,dark);cyl(x,9.7,w,1.7,3.5,gold);cyl(x,11.4,w,2.3,.62,edge);
        box(x-6.4*side,5.4,w,2.35,8.1,8.5,rubber);
        if(tr){
          const k=s>0?100:-107;
          pipe([13*side,s>0?15:13,k],[x,10,w],.34,'#e2d399');
          if(!lite)pipe([14*side,s>0?15:13,k-s*3],[x,10,w+s*1.8],.2,'#e2d399');
        }
      }
      for(const z of [12*s,31*s])box(23.3*side,5,z,4.7,10,9,rubber);
    }
    for(let i=-1;i<=1;i++){
      const z=i*17, linked=!!tr&&i===0;
      const elbow=[side*(linked?27:34),linked?30:34,z];
      const base=[43*side,22,z],tip=[linked?dxHull+side*17*ratio:side*30,linked?17*ratio:24,linked?0:z];
      box(side*43,11,z,8.8,5.2,7.5,iron);
      cyl(43*side,16.6,z,1.43,11.6,'#cc8a24');
      run([base,elbow,tip],.84,gold);
      run([base,elbow,tip].map(([x,y,v])=>[x,y,v-1.84]),.73,linked?accent:zinc);
      pipe([43*side,18,z],[elbow[0],elbow[1]-2,z],.47,white);
      for(const p of [base,elbow,tip])put('dome',iron,V(...p),2,2,2);
      box(46*side,21.3,z,5,3.1,3.7,'#df9320');
      for(let j=0;j<4;j++)box(46*side,20.32+j*.59,z+1.89,4.28,.22,.12,iron);
      for(const y of [12,18,21])cyl(43*side,y,z,1.72,.4,white);
      for(const d of [-1,1])pipe([43*side,22,z+1.17*d],[elbow[0],elbow[1],z+1.17*d],.16,iron);
      cyl(38*side,13,z,1.54,8,white);
    }
    for(const j of [-1,0,1])box(side*(35+j*2.9),10.45,0,1.74,1.74,72,j?zinc:iron);
    if(tr)A.local(dxHull,0,0,ratio,()=>{
      A.lamp(0,56.8,-85,1.3,'#ffe2b0');A.lamp(0,28.9,101,1.2,'#ffe2b0');
      for(const s of [-1,1]){
        A.lamp(s*13,36,-78,1.1);A.lamp(s*15,36,-88,.86);
        for(const z of [-61,-31,0,31,61])A.lamp(18*s,14,z,.49);
      }
    });
  });
  const x=b.x+start*dx,z=b.y+start*dz;
  A.ports.set(key,[lx,9.32*size,lz]);
  const len=Math.hypot(lx-x,lz-z);
  if(len>2)A.local((x+lx)/2,(z+lz)/2,-Math.atan2(lz-z,lx-x),size,()=>{
    const span=len/size;
    box(0,5.97,0,span+1,3.8,14.6,'#95a8a9');
    for(const dz of [-6.8,6.8]){
      box(0,10.6,dz,span,.56,.48,gold);
      for(let i=0;i<=span;i+=8)cyl(i-span*.5,9,dz,.18,3.2,gold);
    }
    for(const j of [-1,0,1]){
      pipe([-span/2,9.32,j*2.7],[span/2,9.32,j*2.7],1,j?zinc:iron);
      for(let s=-span/2+8;s<span/2;s+=24)pipe([s,9.32,j*2.7],[s+1.28,9.32,j*2.7],1.3,white);
    }
    for(let k=15;k<span;k+=25){
      box(k-span*.5,3.52,0,3,1.78,15,dark);
      for(const dz of [-5,5])cyl(k-span*.5,.5,dz,1.21,7.8,iron);
    }
  });
  tag(null);
}
