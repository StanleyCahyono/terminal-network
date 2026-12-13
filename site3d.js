// On-demand 3D site explorer. WebGL is optional. Keyboard-accessible text
// navigation remains available if the browser cannot render the canvas.
import { outdoorLight } from './photo-materials.js';
import { cameraEffects } from './optics.js';
import { inspectionLights, sunDirection } from './site-lighting.js';
import * as T from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { picker, frameFor } from './site-camera.js?v=1';
import { layout } from './schematic.js?v=45';
import { makeSite, siteSnapshot } from './site-scene.js?v=46';
import { siteLayers, layerStyle } from './site-layers.js?v=1';
import { replaySite } from './site-replay.js?v=1';

const style = `
.tn-site3d{--s3-panel:#f8fbfaed;--s3-rule:#203c4929;--s3-sub:#4b6369;--s3-fg:#162d36;--s3-accent:#006f70;--s3-inv:#f5ffff;
  color:var(--s3-fg);background:#d3e0e4;box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;
  padding:0;margin:0;border:0;overflow:hidden;font:14px/1.35 'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;overscroll-behavior:contain}
.tn-site3d::backdrop{background:#0a1820}
.tn-site3d[data-night=true]{--s3-panel:#0c2029ee;--s3-rule:#a1cddd38;--s3-fg:#effcfc;--s3-sub:#afc6ce;--s3-accent:#79ddcf;--s3-inv:#092c2c;background:#0d2633}
.tn-site3d *{box-sizing:border-box}.tn-site3d [hidden]{display:none!important}
.tn-site3d canvas,.tn-site3d .labels,.tn-site3d .fallback{position:absolute;inset:0;width:100%;height:100%}
.tn-site3d canvas{touch-action:none;outline-offset:-4px}
.tn-site3d .fallback{display:grid;place-content:center;text-align:center;line-height:1.65;padding:16px;color:var(--s3-sub)}
.tn-site3d .labels{pointer-events:none;overflow:hidden}
.tn-site3d button,.tn-site3d select{font:inherit;line-height:1.25;background:transparent;color:inherit;border-radius:7px;padding:9px 12px;
  border:1px solid transparent;cursor:pointer;white-space:nowrap;touch-action:manipulation}
.tn-site3d button:hover,.tn-site3d select:hover{background:var(--s3-rule)}
.tn-site3d button[aria-pressed=true],.tn-site3d button.action{background:var(--s3-accent);color:var(--s3-inv)}
.tn-site3d button:focus-visible,.tn-site3d select:focus-visible{outline:2px solid var(--s3-accent);outline-offset:2px}
.tn-site3d select{border-color:var(--s3-rule);text-overflow:ellipsis;max-width:265px;min-width:144px}
.tn-site3d option,.tn-site3d optgroup{background:var(--s3-panel);color:var(--s3-fg)}
.tn-site3d .panel{background:var(--s3-panel);border:1px solid var(--s3-rule);border-radius:14px;box-shadow:0 5px 20px #00223514;
  backdrop-filter:blur(10px);display:flex;align-items:center;gap:7px}
.tn-site3d header,.tn-site3d footer{position:absolute;z-index:2;left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right));display:flex;justify-content:space-between;gap:12px;pointer-events:none}
.tn-site3d header{top:max(16px,env(safe-area-inset-top));align-items:start}
.tn-site3d footer{bottom:max(16px,env(safe-area-inset-bottom));align-items:end}
.tn-site3d .panel{pointer-events:auto}.tn-site3d .title{padding:12px 18px;min-width:0;display:block}
.tn-site3d h2,.tn-site3d h3{font-weight:600;font-size:18px;line-height:1.15;letter-spacing:-.03em;margin:0 0 5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tn-site3d h3{font-size:16px}.tn-site3d small{display:block;font-size:12px;color:var(--s3-sub)}
.tn-site3d .tools{padding:6px;gap:3px}.tn-site3d .close{font-size:22px;line-height:1;padding:6px 11px;border-left:1px solid var(--s3-rule)}
.tn-site3d .info{padding:14px 17px;min-width:260px;max-width:510px;gap:16px}
.tn-site3d .info>div{min-width:0}
.tn-site3d .mark{display:block;width:fit-content;position:absolute;left:0;top:0;pointer-events:auto;padding:3px 7px;box-shadow:0 2px 6px #192e4329;
  font-size:11px;font-weight:600;line-height:15px;color:#effffe;background:#13313de6;border:1px solid #b2d4db80;border-radius:5px;white-space:nowrap}
.tn-site3d .mark:hover,.tn-site3d .mark[aria-pressed=true]{background:#005f63;color:white;border-color:white}
.tn-site3d .mark::after{content:'';position:absolute;left:50%;top:100%;height:9px;border-left:1px solid #436872}
.tn-site3d .mark[data-emphasis=true]{background:#fffdf5;color:#183743;border-color:#44636a}
.tn-site3d .note{display:block;padding:8px 12px;max-width:360px}
.tn-site3d .note small+small{margin-top:3px}
.tn-site3d .tools .north{display:inline-flex;align-items:center;gap:3px;padding:7px 8px;font-size:11px;font-weight:700}
.tn-site3d .north svg{display:block;width:14px;height:21px;overflow:visible}
@media(max-width:910px){.tn-site3d .note{display:none}.tn-site3d .tools{flex-wrap:wrap;justify-content:flex-end}.tn-site3d .title{flex-shrink:1}.tn-site3d .tools select{max-width:185px}}
@media(max-width:720px){.tn-site3d header{display:grid;gap:5px}.tn-site3d .title{padding:9px 12px 10px;max-width:calc(100vw - 30px)}
.tn-site3d h2{font-size:16px;margin-right:34px}.tn-site3d .tools{flex-wrap:nowrap;justify-content:flex-start;width:calc(100vw - 32px);overflow-x:auto;gap:2px;padding:4px;font-size:12px;backdrop-filter:none}
.tn-site3d .tools button{padding:7px 9px}.tn-site3d select{min-width:105px;padding:7px;flex:1}
.tn-site3d .close{position:fixed;top:max(22px,calc(env(safe-area-inset-top) + 6px));right:24px}
.tn-site3d .info{width:100%;min-width:0;padding:10px;gap:7px}.tn-site3d .info small{font-size:11px}.tn-site3d .info button{font-size:12px;padding:7px 9px}
.tn-site3d .mark{font-size:10px;padding:2px 5px}}
@media(max-height:520px){.tn-site3d .title{padding:6px 10px}.tn-site3d .note{display:none}.tn-site3d .info{padding:8px 10px}.tn-site3d .title small{display:none}}

/* Keep navigation in reach in portrait. */
.tn-site3d{--s3-panel:#102333ee;--s3-rule:#f0fcff29;--s3-sub:#bad1db;--s3-fg:#f7fcff;--s3-accent:#80e3d0;--s3-inv:#13342f}
.tn-site3d canvas{outline:none}.tn-site3d canvas:focus-visible{outline:none}
.tn-site3d .panel{border-radius:11px;box-shadow:0 2px 5px #08182519,0 10px 28px #091e2626}
.tn-site3d .title{padding:13px 16px}
.tn-site3d h2{font-size:17px}
.tn-site3d h3{font-size:17px;white-space:normal;letter-spacing:-.02em}
.tn-site3d .info{gap:13px;max-width:min(43vw,495px)}
.tn-site3d .info>div{flex:1}
.tn-site3d .stamp::before{content:'';display:inline-block;vertical-align:1px;width:6px;height:6px;border-radius:50%;margin-right:7px;background:var(--s3-accent)}
.tn-site3d select{background-color:#ffffff0a;max-width:206px}
.tn-site3d option,.tn-site3d optgroup{color:white;background:#102333}
.tn-site3d button{font-size:13px;font-weight:550}
.tn-site3d .preset{display:flex;align-items:center;gap:7px;padding:10px 12px}
.tn-site3d .preset svg{flex:none;width:18px;height:18px}
.tn-site3d .view-controls{display:flex;flex-direction:column;gap:8px;align-items:end;max-width:54%;pointer-events:none}
.tn-site3d .presets{padding:5px;gap:2px;pointer-events:auto}
.tn-site3d .source{color:#f4fafc;font-size:11px;line-height:1.35;padding:4px 8px;background:#0b1e2cd9;border-radius:6px;max-width:min(100%,555px);text-align:right;text-wrap:balance}
.tn-site3d .source a{color:inherit;pointer-events:auto;text-decoration:underline;text-underline-offset:2px}
.tn-site3d .source a:focus-visible{outline:2px solid var(--s3-accent);outline-offset:1px}
.tn-site3d .zoom-tools{position:absolute;right:max(16px,env(safe-area-inset-right));top:50%;transform:translateY(-50%);flex-direction:column;gap:2px;padding:4px}
.tn-site3d .zoom-tools button{font-size:21px;padding:0 6px;width:32px;height:33px;line-height:1}
.tn-site3d button[aria-pressed=true]{background:#75e8d52b;color:#a3f5e1;border-color:#77edcf48}
.tn-site3d .mark{padding:3px 7px;font-size:11px;letter-spacing:.01em;line-height:14px;background:#0c2535db;box-shadow:0 1px 3px #0d1c2644,0 3px 13px #0d1c2634;border:1px solid #f9fffe45;border-radius:5px}
.tn-site3d .mark::after{height:12px;border-color:#f9ffff;filter:drop-shadow(0 0 2px #152a38)}
.tn-site3d .mark[data-emphasis=true]{background:#143c47ee;color:#fff;border-color:#e4fffa9c}
.tn-site3d .mark:hover,.tn-site3d .mark[aria-pressed=true]{background:#a5f6e6;color:#0b282d;border-color:white}
.tn-site3d .measure{border-radius:8px;height:4px;margin-top:8px;background:#ffffff30;overflow:hidden}
.tn-site3d .measure i{display:block;border-radius:6px;height:100%;background:#92e6d4}
.tn-site3d .reading{color:#f3f9fa}
.tn-site3d .details{margin-top:3px}
.tn-site3d .tools .close{font-size:23px}
@media(max-width:960px){.tn-site3d .source{font-size:10.5px}.tn-site3d .preset{padding:9px 8px;gap:4px}.tn-site3d .tools select{max-width:166px}.tn-site3d .info{min-width:0}}
@media(max-width:740px){
.tn-site3d .zoom-tools{display:none}
.tn-site3d header,.tn-site3d footer{left:10px;right:10px}
.tn-site3d header{top:max(10px,env(safe-area-inset-top));display:grid}
.tn-site3d .tools{width:calc(100vw - 20px);font-size:12px;padding:4px;gap:2px;flex-wrap:nowrap;backdrop-filter:none}
.tn-site3d .tools select{flex:1;min-width:62px;max-width:none}
.tn-site3d .title{max-width:calc(100vw - 20px);padding:9px 13px}
.tn-site3d .tools .close{top:max(17px,calc(env(safe-area-inset-top) + 6px));right:16px}
.tn-site3d footer{display:flex;flex-direction:column-reverse;bottom:max(10px,env(safe-area-inset-bottom));gap:5px;align-items:stretch}
.tn-site3d .info,.tn-site3d .view-controls{width:100%;max-width:none}
.tn-site3d .source{width:100%;text-align:center}.tn-site3d .view-controls{gap:5px}
.tn-site3d .info{padding:10px 13px}.tn-site3d .details{margin-top:1px}
.tn-site3d h2,.tn-site3d h3{font-size:15px}
.tn-site3d .presets{width:100%;justify-content:space-around;gap:1px}
.tn-site3d .preset{flex:1;padding:7px 4px;justify-content:center;font-size:12px}
.tn-site3d .tools button{font-size:12px;padding:7px 8px}
.tn-site3d .mark{padding:2px 5px;font-size:10.5px}
}
@media(max-width:400px){.tn-site3d .preset svg{display:none}}
@media(max-height:540px) and (orientation:landscape){
.tn-site3d header{top:6px;display:flex}.tn-site3d .title{padding:7px 10px;max-width:30vw}
.tn-site3d .tools{max-width:65vw;flex-wrap:nowrap;padding:3px}.tn-site3d .tools .close{position:static}
.tn-site3d .title h2{margin:5px 0}.tn-site3d .preset svg,.tn-site3d .zoom-tools{display:none}
.tn-site3d .source{font-size:10px;line-height:1.25}
.tn-site3d footer{flex-direction:row;align-items:end;bottom:6px}.tn-site3d .info{width:54%;max-width:54%;padding:7px 10px}.tn-site3d .view-controls{width:auto;max-width:45%}
.tn-site3d .preset{padding:7px 5px;font-size:11px}.tn-site3d .details{font-size:10px}.tn-site3d h3{font-size:14px}
}
`;

let opened;
export function openSite3D(o) {
  opened?.close();
  const {D:liveD,termId,theme,onTank,onBay}=o, liveTerm=liveD.term(termId);
  if(!liveTerm||liveTerm.superhub)return;
  let offset=o.replay<0&&o.asset!=='risk'?Math.max(-1440,o.replay):null;
  let {D,t}=replaySite(liveD,liveTerm,offset);
  const layout2=layout(liveD,liveTerm,{plan:true}), reduced=!!o.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let night=theme==='dark', key='whole', showLabels=true, run=true, selected=null;
  const dialog=document.createElement('dialog');
  dialog.className='tn-site3d';dialog.dataset.night=String(night);
  dialog.setAttribute('aria-label','3D site plan of '+t.name);
  dialog.innerHTML=`<style>${style}${layerStyle}</style>
    <canvas tabindex="-1" aria-label="Site model. Drag to orbit, right-drag to pan, scroll to zoom. Use the list to focus an asset."></canvas>
    <div class="labels" aria-hidden="true"></div>
    <div class="fallback" hidden>3D display is unavailable on this device.<br>Pick an asset above to inspect its current state, or close to return to the site plan.</div>
    <header><div class="panel title"><h2></h2><small class="stamp"></small></div>
    <div class="panel tools">
      <select aria-label="Focus a site area or asset"></select>
      <button type="button" class="north" aria-label="View from above with north up" title="North up">
        <svg viewBox="-7 -11 14 22" aria-hidden="true"><path fill="#dc6847" d="M0-10 5 0H-5Z"/><path fill="currentColor" d="M0 10 5 0H-5Z"/></svg>N
      </button>
      <button type="button" class="reset" title="Reset camera and selection (Home)">Fit site</button>
      <button type="button" class="labels-toggle" aria-pressed="true">Labels</button>
      <button type="button" class="light" aria-label="Night lighting">Night</button>
      <button type="button" class="close" aria-label="Close 3D site plan" title="Close (Esc)">×</button>
    </div></header>
    <div class="zoom-tools panel"><button type="button" class="plus" aria-label="Zoom in">+</button><button type="button" class="minus" aria-label="Zoom out">−</button></div>
    <footer><div class="panel info"><div><h3></h3><small class="reading"></small><small class="details"></small><div class="measure" hidden><i></i></div></div>
      <button type="button" class="action" hidden></button></div>
      <div class="view-controls">
      <small class="source"></small>
      <div class="panel presets" role="group" aria-label="Camera views">
        <button class="preset aerial" data-preset="whole" type="button"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l9-4 9 4-9 5zM3 11l9 5 9-5M3 16l9 5 9-5"/></svg>Overview</button>
        <button class="preset tanks" data-preset="tanks" type="button"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0m0 0v12a8 3 0 0 0 16 0V6M4 13a8 3 0 0 0 16 0"/></svg>Tanks</button>
        <button class="preset port" data-preset="port" type="button"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14l9-4 9 4-3 5m-12 0-3-5m4-2V6h10v6M12 6V2M2 21q2-2 5 0t5 0 5 0 5 0"/></svg>Berths</button>
        <button class="preset gantry" data-preset="gantry" type="button"><svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17V7h11v10m0-7h4l3 4v3H3m6 1a2 2 0 1 0-4 0 2 2 0 1 0 4 0m10 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0"/></svg>Gantry</button></div>
      </div>
    </footer>`;
  const $=s=>dialog.querySelector(s), cv=$('canvas'), list=$('select'), labels=$('.labels');
  $('h2').textContent=t.name;
  const atlas=layout2.atlas;
  const [nx,nz]=atlas?.north||[0,-1];
  const source=$('.source');
  if(atlas){
    const credit=(title,url)=>{
      const a=document.createElement('a');
      a.href=url;a.textContent=title;a.target='_blank';a.rel='noopener noreferrer';
      return a;
    };
    source.append((atlas.source||'Modelled positions')+' · Surroundings and connections estimated · ',
      credit('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'),document.createElement('br'),
      credit('EOxCloudless','https://cloudless.eox.at/'),' by ',credit('EOX IT Services GmbH','https://eox.at/'),
      ' (Contains modified Copernicus Sentinel data 2016 & 2017) · ',
      credit('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'));
  }else source.textContent=(layout2.real?.note||'Modelled tank positions')+' · Illustrative site';
  $('.port').hidden=!atlas?.berths.length;
  const remotePort=atlas?.berths.some(b=>b.remote);
  if(remotePort)$('.port').lastChild.textContent='Off-site port';
  $('.gantry').hidden=!atlas?.bays.length;
  const airside=atlas?.buildings.some(b=>b.kind==='apron');
  if(airside){
    $('.port').hidden=false;$('.port').dataset.preset='apron';$('.port').textContent='Apron';
  }
  $('.north').hidden=!atlas;
  document.body.append(dialog);dialog.showModal();
  const events=new AbortController(), on=(el,evt,fn)=>el.addEventListener(evt,fn,{signal:events.signal});
  const lite=o.gfx==='light'||window.innerWidth<650;
  let frame,refresh,observer,renderer,controls,model,snap,transition,marking,hits,homeDist=1600,mode='whole',lastSize='',dirty=true,latest=0,marks=[];
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.55,16200);
  const vec=(x,y,z)=>new T.Vector3(x,y,z), hemi=new T.HemisphereLight(), sun=new T.DirectionalLight(), side=new T.DirectionalLight(0xd5edff);
  const origin=vec(770,12,445), sunCenter=new T.Object3D();
  sunCenter.position.copy(origin);sun.target=sunCenter;
  // Raking light across the tank rows, with a cooler fill from the sea.
  sun.position.copy(origin).add(sunDirection);side.position.set(720,480,-680);
  scene.add(sunCenter,hemi,sun,side);
  const lightForeground=lite?null:inspectionLights(scene);
  // Equirectangular sky for reflections on paint, glass and machined steel.
  // Each viewer has one fixed atlas and graphics mode. During rebuilds the
  // static meshes move into the new group before the old model is disposed.
  let cache={};
  let sky,nightSky;
  let photographicLight,effects;
  function skyLight(){
    if(lite)return;
    let texture=night?nightSky:sky;
    if(!texture){
      const w=night?256:512,h=w/2,rgba=new Float32Array(w*h*4);
      for(let i=0;i<w*h;i++){
        const u=(i%w+.5)/w,v=(Math.floor(i/w)+.5)/h;
        const y=Math.sin((v-.5)*Math.PI),z=Math.cos((v-.5)*Math.PI);
        const a=2*Math.PI*(u-.5),haze=Math.exp(-Math.abs(y)*6);
        if(night){
          // Low urban skyglow replaces the bright daytime sun in reflections.
          const glow=haze*(.8+.2*Math.cos(3*a));
          rgba.set([.009+.044*glow,.017+.065*haze,.042+.102*haze,1],i*4);
        }else{
          const light=Math.max(0,y*.69+z*(-.54*Math.cos(a)+.48*Math.sin(a)));
          const sunDisk=24*Math.pow(light,750)+3*Math.pow(light,32);
          rgba.set(y>0?[.29+.6*haze+sunDisk,.5+.41*haze+.88*sunDisk,.81+.14*haze+.68*sunDisk,1]:
            [.18+.48*haze,.21+.5*haze,.17+.56*haze,1],i*4);
        }
      }
      texture=new T.DataTexture(rgba,w,h,T.RGBAFormat,T.FloatType);
      texture.mapping=T.EquirectangularReflectionMapping;
      if(renderer.extensions.has('OES_texture_float_linear'))texture.minFilter=texture.magFilter=T.LinearFilter;
      texture.needsUpdate=true;
      if(night)nightSky=texture;else sky=texture;
    }
    scene.environment=texture;
    if(night){scene.background=texture;scene.backgroundIntensity=.8;scene.backgroundBlurriness=0;}
  }
  const layers=siteLayers(dialog,{scene,on,focus,refresh:update,risk:o.asset==='risk',riskOptions:o.riskOptions,offset,
    scrub(mins){
      if(!run||mins===offset)return;
      offset=mins;
      ({D,t}=replaySite(liveD,liveTerm,offset));
      o.onReplay?.(offset);
      update();
    }
  });
  // A detail view can temporarily own the screen and history. Keep the
  // camera and controls intact while its dialog is closed.
  function openDetail(open){
    if(!o.nested){close();open();return;}
    transition=null;
    dialog.close();
    function resume(){
      if(!run||dialog.open)return;
      dialog.showModal();resize();update();
      if(renderer)draw(performance.now());
    }
    cancelAnimationFrame(frame);
    try{open(resume);}catch(e){resume();throw e;}
  }
  function illuminate(){
    dialog.dataset.night=String(night);
    $('.light').setAttribute('aria-pressed',String(night));
    scene.background=new T.Color(night?'#21344a':'#c4d4d6');
    scene.fog=new T.Fog(scene.background,1700,5400);
    hemi.color.set(night?'#b7d5f2':'#e1f0ff');hemi.groundColor.set(night?'#75604c':'#a89b81');
    hemi.intensity=night?.71:lite?1.09:.36;
    sun.color.set(night?'#9abff5':'#ffebcc');sun.intensity=night?1.09:3.32;
    side.color.set(night?'#ffd6a4':'#cde4ff');side.intensity=night?.32:lite?.42:.13;
    scene.environmentIntensity=night?.73:.39;
    if(renderer)renderer.toneMappingExposure=night?1.03:.96;
    if(renderer)skyLight();
    photographicLight?.apply();
    $('.light').textContent=night?'Day':'Night';
    $('.light').setAttribute('aria-label',night?'Switch to daylight':'Switch to night lighting');
    dirty=true;
  }
  function fallback(){
    $('.north').hidden=true;$('.zoom-tools').hidden=true;$('.presets').hidden=true;
    cv.hidden=true;$('.fallback').hidden=false;labels.hidden=true;$('.labels-toggle').hidden=true;$('.reset').hidden=true;
    if(frame)cancelAnimationFrame(frame);
    controls?.dispose();controls=null;hits?.dispose();hits=null;
    model?.dispose();model=null;
    cache=null;
    photographicLight?.dispose();sky?.dispose();nightSky?.dispose();sky=nightSky=null;scene.environment=null;scene.background=null;
    effects?.dispose();effects=null;renderer?.dispose();renderer=null;
    const assets=new Map(),add=(key,title,type,extra={})=>assets.set(key,{key,title,type,...extra});
    t.tanks.forEach(k=>add('tank:'+k.id,k.id,'tank',{k,est:atlas?.tanks.find(a=>a.id===k.id)?.est}));
    (atlas?.berths||layout2.berths).forEach(b=>add('ship:'+b.name,b.label||b.name,'ship',{berth:b.name,remote:b.remote,tr:snap.active.find(a=>a.berth===b.name)}));
    snap.board?.bays.forEach(b=>add('bay:'+b.bay,'Bay '+b.bay,'bay',{no:b.bay,tr:snap.active.find(a=>a.id===b.tr)}));
    model={assets,dispose(){}};
  }
  function close(){
    if(!run)return;run=false;events.abort();layers.dispose();clearInterval(refresh);cancelAnimationFrame(frame);observer?.disconnect();
    controls?.dispose();hits?.dispose();model?.dispose();marking?.geometry.dispose();marking?.material.dispose();sun.shadow.dispose();
    cache=null;
    photographicLight?.dispose();sky?.dispose();nightSky?.dispose();effects?.dispose();renderer?.dispose();renderer?.forceContextLoss();dialog.close();dialog.remove();opened=null;o.onClose?.();
  }
  function choices(){
    const prior=list.value;
    const entries=[...model.assets.values()];
    const items=[new Option('Whole site','whole')];
    if(remotePort&&renderer)items.push(new Option('Off-site port','port'));
    for(const [name,itemsHere] of [['Operating areas',entries.filter(a=>!['tank','bay'].includes(a.type))],
      ['Tanks',entries.filter(a=>a.type==='tank')],['Gantry bays',entries.filter(a=>a.type==='bay')]]){
      if(!itemsHere.length)continue;
      const opt=document.createElement('optgroup');opt.label=name;
      for(const a of itemsHere)opt.append(new Option(a.title+(a.k?' · '+D.prod(a.k.code).short:'')+(a.remote?' · Off-site':a.est?' · Estimated':''),a.key));
      items.push(opt);
    }
    list.replaceChildren(...items);
    list.value=model.assets.has(prior)?prior:'whole';
  }
  function makeMarks(){
    const prev=new Map(marks.map(m=>[m.a.key,m]));marks=[];
    if(renderer)for(const a of model.assets.values()){
      let m=prev.get(a.key);
      if(m){m.a=a;prev.delete(a.key);}
      else{
        const el=document.createElement('button');el.type='button';el.tabIndex=-1;el.className='mark';
        el.dataset.asset=a.key;el.hidden=true;labels.append(el);m={a,el};
        el.onclick=()=>{
          if(layers.toggle(a.key))return;
          if(a.key===key&&transition)return;
          if(a.key===key&&!$('.action').hidden)$('.action').click();
          else focus(a.key);
        };
      }
      marks.push(m);
    }
    for(const m of prev.values())m.el.remove();
  }
  function read(){
    const fmt=v=>D.fmt(v), p=selected, k=p?.k, tr=p?.tr, b=p?.no?snap.board?.bays[p.no-1]:null;
    const historical=offset<0;
    $('.stamp').textContent=(historical?'Replay · '+D.tm(D.NOW,t.tz,{date:true}):D.tm(D.NOW,t.tz))+' · '+t.tanks.length+' tanks';
    let title=p?.title||'Whole site', row='', details='', open=null, btn='';
    if(k){
      const st=D.stock(k);
      title=k.id+' · '+D.prod(k.code).label+(p.est?' · Estimated position':'');
      row=fmt(k.vol)+' kL of '+fmt(k.nominal)+' kL · '+Math.round(st.fill*100)+'% full';
      details=historical?k.status+' · Estimated level · Quality not archived':k.status+' · '+k.q+' · '+fmt(st.avail)+' kL available';
      if(onTank&&!historical){open=resume=>onTank(k.id,resume);btn='Cutaway';}
    } else if(p?.type==='iso'){
      row='22K2 · 20 ft portable tank';
      details='6.06 × 2.44 × 2.59 m frame · Illustrative equipment';
    } else if(b||p?.type==='ship'||p?.type==='road'){
      row=b?[b.truck?.plate,b.phase||'Idle',b.phase==='Loading'?Math.round(b.frac*100)+'%':null].filter(Boolean).join(' · '):
        tr?[tr.vessel||tr.type,tr.state].join(' · '):'Unoccupied';
      details=tr?[D.prod(tr.code).short,fmt(tr.recv)+' / '+fmt(tr.planned)+' kL',tr.flow==null?'No flow reading':fmt(tr.flow)+' kL/h'].join(' · '):'No active movement';
      if(tr&&onBay&&!historical&&(tr.marine||tr.type==='Road receipt'||tr.node==='gantry')){
        open=resume=>onBay(tr.id,p.no,resume);btn=p.type==='ship'?'Open jetty':'Open bay';
      }
      if(b?.truck?.haulier)details=b.truck.haulier+' · '+details;
      if(p.modelOnly)details+=' · Simulated slot only';
      if(p.remote)details+=' · Off-site, shown separately';
    } else if(p?.type==='gantry' && snap.board){
      const g=snap.board;row=g.loading+' loading · '+g.queue+' queued · '+g.bays.length+' bays';
      details=fmt(g.kLh)+' kL/h · Select a bay for its load';
    } else if(p){
      const routes=p.routes||snap.active.filter(a=>p.type==='pumps'?a.pump:p.type==='apron'?a.type==='Hydrant dispatch':a.type==='Pipeline receipt');
      row=p.name||routes.length+' active movements';
      details=fmt(routes.reduce((v,a)=>v+(a.flow||0),0))+' kL/h combined';
    } else if(model.offsite){
      const occupied=atlas.berths.filter(b=>model.assets.get('ship:'+b.name)?.tr).length;
      title='Off-site port';
      row=occupied+' of '+atlas.berths.length+' berths occupied';
      details='Select a berth to inspect it or choose Overview to return to the terminal.';
    } else {
      title=({'tanks':'Tank farm',port:'Marine berths',apron:'Airside apron'})[mode]||atlas?.title||title;
      const inv=t.tanks.reduce((v,k)=>v+k.vol,0),held=t.tanks.reduce((v,k)=>v+D.stock(k).held,0);
      row=fmt(inv)+(historical?' kL estimated on site':' kL on site · '+fmt(held)+' kL held for quality');
      details=snap.active.length+' active movements · Select an asset to inspect';
    }
    if(p?.est&&!k)title+=' · Estimated position';
    $('.measure').hidden=!k;
    if(k)$('.measure i').style.width=T.MathUtils.clamp(D.stock(k).fill*100,0,100)+'%';
    $('h3').textContent=title;$('.reading').textContent=row;$('.details').textContent=details;
    const button=$('.action');button.hidden=!open;button.textContent=btn;button.onclick=open?()=>openDetail(open):null;
    layers.render({D,t,model,snap,offset,key});
    if(renderer)layers.fit(camera,cv.clientWidth,cv.clientHeight,!!selected);
    if(k&&layers.description(key))$('.details').textContent+=' · '+layers.description(key);
    for(const m of marks){
      const a=m.a, k=a.k, b=a.no&&snap.board?.bays[a.no-1];
      const metric=layers.metric(a.key),pin=layers.pin(a.key),color=pin||metric?.[0];
      m.el.toggleAttribute('data-color',!!color);
      if(color)m.el.style.setProperty('--layer-color',color);
      m.priority=a.key===key?6:pin?5:metric?2:a.type==='ship'||a.type==='gantry'?4:k?.q==='On hold'?3:k?.activity||b?.truck?2:1;
      m.el.dataset.emphasis=String(m.priority===4||m.priority===3);
      m.el.setAttribute('aria-pressed',String(a.key===key));
      const text=k?[a.title,metric?.[1]??(k.q==='On hold'?'Hold':Math.round(D.stock(k).fill*100)+'%'),a.est?'Estimated':''].filter(Boolean).join(' · '):
        a.title+(a.remote?' · Off-site':'')+(a.tr?.vessel?' · '+a.tr.vessel:b?.truck?' · '+b.truck.plate:'');
      if(m.el.textContent!==text){m.el.textContent=text;m.w=0;}
    }
    marks.sort((a,b)=>b.priority-a.priority);
    dirty=true;
  }
  function placeMarks(){
    if(!showLabels||!renderer)return;
    const w=cv.clientWidth,h=cv.clientHeight,pt=vec(0,0,0),taken=[];
    const head=$('header').getBoundingClientRect(),foot=$('footer').getBoundingClientRect(),panel=layers.position();
    const distance=camera.position.distanceTo(controls.target);
    for(const m of marks){
      const {el,a}=m;
      if(!!a.remote!==!!model.offsite){el.hidden=true;continue;}
      pt.copy(a.pos).project(camera);
      const x=(pt.x+1)*.5*w, y=(1-pt.y)*.5*h;
      if(layers.follow&&!layers.pin(a.key)){el.hidden=true;continue;}
      const far=a.type==='bay'&&distance>homeDist/3.6&&!layers.pin(a.key);
      const crowded=a.type==='tank'&&m.priority===1&&distance>homeDist/1.55;
      if((far||crowded||m.priority<2&&distance>homeDist*.77||selected&&a.key!==key&&distance<homeDist*.31)&&a.key!==key||pt.z>1||pt.z< -1||x<0||x>w-40||y<head.bottom+27||y>foot.top){el.hidden=true;continue;}
      if(!m.w){el.hidden=false;m.w=el.offsetWidth;}
      const x0=Math.round(x-m.w/2),y0=Math.round(y-28),x1=x0+m.w;
      if(x0<4||x1>w-4||(x0<panel.right+4&&y0<panel.bottom+4)||taken.some(r=>x0<r.x1+4&&x1+4>r.x0&&Math.abs(y0-r.y0)<31)){el.hidden=true;continue;}
      taken.push({x0,x1,y0});el.hidden=false;el.style.transform='translate('+x0+'px,'+y0+'px)';
    }
  }
  function applyCamera(target,offset){
    controls.target.copy(target);camera.position.copy(target).add(offset);
    controls.update();dirty=true;
  }
  function selectionRing(){
    if(!marking)return;
    const a=selected;
    marking.visible=!!(a?.k||a?.type==='bay');
    if(!marking.visible)return;
    marking.position.set(a.pos.x,a.k?1.4:1.3,a.pos.z);
    if(a.k){
      const r=a.r*1.08;
      marking.scale.set(r,1,r);
      marking.rotation.y=0;
    }else{
      const b=atlas.bays[a.no-1];
      marking.rotation.y=-b.angle*Math.PI/180;
      marking.scale.set(b.w*.49,1,b.h*.46);
    }
  }
  function displayPort(show){
    if(!model.showPort||model.offsite===show)return false;
    model.showPort(show);
    if(show)model.group.getObjectByName('Off-site quay')?.material.yardReady.then(()=>{
      if(run&&renderer&&model.offsite)dirty=true;
    });
    return true;
  }
  function focus(next,immediate=false,north=false){
    key=model.assets.has(next)?next:'whole';
    mode=north?'north':['tanks','port','apron'].includes(next)?next:key;
    selected=model.assets.get(key)||null;
    const offsite=mode==='port'||!!selected?.remote;
    // Switching between unrelated coordinate systems is a cut, never a flyover.
    if(displayPort(offsite))immediate=true;
    list.value=model.offsite&&!selected?'port':key;read();
    dialog.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===(model.offsite?'port':mode))));
    $('.north').setAttribute('aria-pressed',String(mode==='north'));
    if(!renderer)return;
    if(!lite){
      const extent=selected?Math.max(55,Math.min(1030,selected.span*1.65)):1030;
      sunCenter.position.copy(selected?.pos||origin);
      sun.position.copy(sunCenter.position).add(sunDirection);
      Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent});
      sun.shadow.normalBias=extent*.00042;sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate=true;
    }
    selectionRing();
    const endpoints=mode==='whole'&&layers.follow?layers.targets(model):[];
    const frameSite=endpoints.length?{...atlas,tanks:endpoints,points:[],bays:[],berths:[],buildings:[]}:atlas;
    const dest=frameFor(camera,frameSite,mode,selected,cv.clientWidth<cv.clientHeight*.91);
    if(mode==='whole'&&!endpoints.length)homeDist=dest.offset.length();
    controls.maxDistance=Math.max(controls.maxDistance,dest.offset.length()*1.05);
    if(immediate||reduced){transition=null;applyCamera(dest.target,dest.offset);}
    else transition={start:performance.now(),from:controls.target.clone(),eye:camera.position.clone().sub(controls.target),dest};
  }
  function resize(){
    if(!renderer)return;
    const w=cv.clientWidth,h=cv.clientHeight;
    if(!w||!h||lastSize===w+'x'+h)return;
    lastSize=w+'x'+h;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    homeDist=frameFor(camera,atlas,'whole',null,w<h*.91).offset.length();
    controls.minDistance=5;controls.maxDistance=Math.max(homeDist*1.52,2900);
    marks.forEach(m=>m.w=0);
    focus(mode,true,mode==='north');
  }
  function zoomBy(factor){
    if(!controls)return;
    transition=null;
    const d=camera.position.clone().sub(controls.target);
    d.setLength(T.MathUtils.clamp(d.length()*factor,controls.minDistance,controls.maxDistance));
    applyCamera(controls.target,d);
  }
  function rebuild(){
    const prev=model;
    if(renderer){
      model=makeSite(D,t,layout2,snap,lite,cache);
      // Reduced-motion views sleep between changes, even while textures load.
      if(!cache.watching){
        cache.watching=true;
        for(const name of ['Terminal ground','District ground']){
          model.group.getObjectByName(name)?.material?.yardReady?.then(()=>{
            if(run&&renderer)dirty=true;
          });
        }
      }
    }else fallback();
    prev?.dispose();
    if(renderer){
      displayPort(mode==='port'||!!model.assets.get(key)?.remote);
      hits?.dispose();hits=picker(model,atlas);scene.add(model.group);renderer.shadowMap.needsUpdate=true;
    }
    choices();makeMarks();
    if(!model.assets.has(key)){key='whole';if(marking)marking.visible=false;}
    selected=model.assets.get(key)||null;list.value=model.offsite&&!selected?'port':key;selectionRing();
  }
  function update(){
    if(!run||!dialog.open)return;
    const old=snap;snap=siteSnapshot(D,t);
    snap.follow=snap.active.some(a=>a.id===layers.follow)?layers.follow:null;
    snap.signature+='|'+(snap.follow||'')+'|'+(offset??'live');
    if(!old||old.signature!==snap.signature)rebuild();
    read();
  }
  function draw(now){
    if(!renderer||!run||!dialog.open)return;
    frame=requestAnimationFrame(draw);
    if(document.hidden||(!transition&&!dirty&&(reduced||now-latest<(lite?80:40))))return;
    const t0=transition;
    if(t0){
      const x=Math.min(1,Math.max(0,(now-t0.start)/640)),f=x*x*(3-2*x);
      const {from,eye,dest}=t0;
      const lift=Math.min(260,from.distanceTo(dest.target)*.38)*Math.sin(f*Math.PI);
      const span=Math.exp(Math.log(eye.length())*(1-f)+Math.log(dest.offset.length())*f);
      const q=new T.Quaternion().setFromUnitVectors(eye.clone().normalize(),dest.offset.clone().normalize());
      const dir=eye.clone().applyQuaternion(new T.Quaternion().slerp(q,f)).setLength(span);
      dir.y+=lift;
      applyCamera(from.clone().lerp(dest.target,f),dir);
      if(x>=1)transition=null;
    }
    controls.update();
    if(dirty&&atlas){
      camera.updateMatrixWorld();
      const heading=vec(nx,0,nz).transformDirection(camera.matrixWorldInverse);
      $('.north svg').style.transform='rotate('+Math.atan2(heading.x,heading.y)+'rad)';
    }
    if(dirty&&scene.fog){
      const dist=camera.position.distanceTo(controls.target);
      // Keep depth precision on the quay and road markings at overview scale.
      const near=T.MathUtils.clamp(dist*.008,.55,16);
      if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix();}
      scene.fog.near=Math.max(1330,dist*.86);
      scene.fog.far=scene.fog.near+3700;
    }
    if(dirty)lightForeground?.(model.group,controls.target,camera.position.distanceTo(controls.target),night);
    model.animate(reduced?1:now/1000,night);
    effects.render(scene,camera,night);
    if(dirty)placeMarks();
    latest=now;dirty=false;
  }
  function setup(){
    renderer=new T.WebGLRenderer({canvas:cv,antialias:!lite,alpha:false,powerPreference:lite?'low-power':'high-performance'});
    renderer.setPixelRatio(Math.min(lite?1:1.75,window.devicePixelRatio||1));
    skyLight();
    if(!lite)photographicLight=outdoorLight(renderer,scene,{active:()=>!night,backdrop:true,ready(){if(run){dirty=true;}}});
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=night?1.03:.96;
    effects=cameraEffects(renderer,lite,atlas?.scale||1);
    renderer.shadowMap.enabled=!lite;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    sun.castShadow=!lite;sun.shadow.mapSize.set(4096,4096);sun.shadow.bias=-.0002;sun.shadow.normalBias=.42;
    Object.assign(sun.shadow.camera,{left:-1030,right:1030,bottom:-920,top:920,near:2,far:2750});
    sun.shadow.camera.updateProjectionMatrix();
    controls=new OrbitControls(camera,cv);
    controls.enableDamping=false;controls.dampingFactor=.14;controls.maxPolarAngle=Math.PI*.457;controls.minPolarAngle=.02;
    controls.screenSpacePanning=false;controls.zoomToCursor=true;controls.autoRotate=false;
    controls.addEventListener('start',()=>transition=null);
    controls.addEventListener('change',()=>dirty=true);
    marking=new T.Mesh(new T.RingGeometry(.955,1,96).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#ffd164',side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.89}));
    marking.visible=false;scene.add(marking);
    const activate=e=>{
      const turn=pointer;pointer=null;
      if(!turn||turn.id!==e.pointerId||turn.moved||Math.hypot(e.clientX-turn.x,e.clientY-turn.y)>turn.limit)return;
      const asset=hits?.pick(camera,cv,e);
      if(!asset||layers.toggle(asset))return;
      if(asset===key){
        if(!transition&&!$('.action').hidden)$('.action').click();
        return;
      }
      focus(asset);
    };
    let pointer=null;
    on(cv,'pointerdown',e=>{
      pointer=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY,limit:e.pointerType==='touch'?10:5}:null;
    });
    on(cv,'pointermove',e=>{
      if(pointer&&Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>pointer.limit)pointer.moved=true;
      if(!pointer&&e.pointerType==='mouse'&&!transition){
        cv.style.cursor=hits?.pick(camera,cv,e)?'pointer':'grab';
      }
    });
    on(cv,'pointercancel',()=>pointer=null);
    on(cv,'pointerup',activate);
    on(cv,'webglcontextlost',()=>{if(!run)return;fallback();choices();focus(key,true);});
    observer=new ResizeObserver(resize);observer.observe(cv);
  }
  opened={close};on(dialog,'cancel',e=>{e.preventDefault();close();});
  on($('.close'),'click',close);on(list,'change',()=>{if(layers.toggle(list.value))list.value=key;else focus(list.value);});
  for(const btn of dialog.querySelectorAll('[data-preset]'))on(btn,'click',()=>focus(btn.dataset.preset));
  on($('.plus'),'click',()=>zoomBy(.72));on($('.minus'),'click',()=>zoomBy(1/.72));
  on($('.reset'),'click',()=>focus('whole'));on($('.light'),'click',()=>{night=!night;illuminate();});
  on($('.north'),'click',()=>focus('whole',false,true));
  on($('.labels-toggle'),'click',()=>{showLabels=!showLabels;labels.hidden=!showLabels;$('.labels-toggle').setAttribute('aria-pressed',String(showLabels));dirty=true;});
  on(dialog,'keydown',e=>{
    if(e.target===list||e.target.tagName==='INPUT')return;
    if(e.key==='Home'){e.preventDefault();focus('whole');}
    if(e.key==='+'||e.key==='=')zoomBy(.8);
    if(e.key==='-')zoomBy(1.25);
  });
  try{
    illuminate();
    // Avoid creating a renderer when the graphics API is unavailable.
    if(cv.getContext('webgl2',{antialias:!lite,powerPreference:lite?'low-power':'high-performance'}))setup();
    update();
    if(renderer)resize();
    if(o.asset)focus(o.asset==='risk'?'tanks':o.asset,true);
    // Let the dialog, focus selector and close button paint before the
    // first GPU upload. A close or a drill-down cancels the pending frame.
    if(renderer)frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(draw);});
    refresh=setInterval(()=>{if(offset==null)update();},3000);
  }catch(error){close();throw error;}
  return opened;
}
