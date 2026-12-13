// Framing and picking for the terminal scene. Hit tests use simple solids
// independent of the visual detail level.
import * as T from './vendor/three.module.min.js';
import { berthFrame } from './site-waterfront.js?v=1';

const v=(...p)=>new T.Vector3(...p);
const turns={PLM:-.04,SBY:-.45,UPG:-.77,BIK:.42,SMB:.19,PLJ:-.38,BOY:-.76,BLG:.3,VPK:-.36,PNJ:-.67,JUA:.5,DPS:-.38,KNO:.37,CGK:-.43};
const rads=angle=>angle*Math.PI/180;
function bounds(site,mode){
  const pts=[],push=(x,z,r=0,h=15)=>{
    for(const i of [-1,1])for(const j of [-1,1])pts.push(v(x+r*i/1.27,0,z+r*j/1.27),v(x+r*i/1.27,h,z+r*j/1.27));
  };
  if(mode==='whole'||mode==='north'||mode==='tanks'){
    for(const t of site.tanks)if(!t.est||mode!=='tanks')push(t.x,t.y,t.r,Math.max(25,site.scale*17));
  }
  if(mode==='whole'||mode==='north'||mode==='apron'){
    for(const b of site.buildings.filter(b=>b.kind==='apron')){
      const a=rads(b.angle);
      for(const k of [-1,1])push(b.x+k*Math.cos(a)*b.w*.42,b.y+k*Math.sin(a)*b.w*.42,b.h*.45,29);
    }
  }
  if(mode!=='tanks'&&mode!=='port'&&mode!=='apron'){
    for(const b of site.bays)push(b.x,b.y,b.h*.54,24);
    for(const p of site.points)push(p.x,p.y,12,20);
  }
  if(mode!=='tanks')for(const b of site.berths){
    const {x,z,lx,lz,size}=berthFrame(b),angle=rads(b.angle);
    for(const s of [-1,1]){
      const dx=Math.cos(angle)*s*size,dz=Math.sin(angle)*s*size;
      // Include the tallest mast, the mooring dolphins and the shore end.
      push(b.x+dx*121,b.y+dz*121,23*size,63*size);
      push(x+dx*122,z+dz*122,12*size,12*size);
    }
    push(lx,lz,20);
  }
  return pts;
}

// Set distance by fitting each point after projection. Long diagonal sites can
// fill the view without chopping off the nearest ship or hiding the far tanks.
export function frameFor(camera,site,mode,asset,portrait){
  const [nx,nz]=site.north;
  let angle=turns[site.id]||0,elev=.79;
  if(mode==='north'){angle=Math.atan2(-nx,-nz);elev=110;}
  else if(mode==='port'){
    const b=site.berths[0],dx=b.land[0]-b.x,dz=b.land[1]-b.y;
    // Look inland from the water so the terminal stays in the background.
    angle=Math.atan2(dx,dz)+Math.PI+(portrait?.72:.27);elev=.5;
  }else if(mode==='apron'){
    const apron=site.buildings.find(b=>b.kind==='apron');
    angle=-rads(apron.angle)-.4;elev=.53;
  }else if(mode==='tanks'){angle+=.24;elev=.58;}
  else if(portrait)angle+=Math.sign(angle||1)*1.15;
  if(asset){
    let size=asset.span||100;
    if(asset.type==='bay'||asset.type==='gantry'){
      const b=site.bays.find(b=>b.no===asset.no)||site.bays[0];
      angle=-rads(b?.angle||0)-.38;elev=asset.no ? .144 : .57;
      if(asset.no)size*=.53;
      if(!asset.no)size=Math.max(100,...site.bays.map(b=>Math.hypot(asset.pos.x-b.x,asset.pos.z-b.y)*2.65+b.w*2));
    }else if(asset.type==='iso'){angle=.86;elev=.26;
    }else if(asset.type==='ship'){
      const b=site.berths.find(b=>b.name===asset.berth);
      angle=Math.atan2(b.land[0]-b.x,b.land[1]-b.y)+Math.PI+.61;elev=.35;size=Math.max(b.len*.71,asset.span*.83);
    }else{angle=-.6;elev=asset.k ? .53 : .6;}
    const to=asset.pos.clone();
    to.y=asset.k?asset.h*.53+1:asset.type==='ship'?Math.max(3,asset.pos.y*.19):asset.pos.y*.45;
    const d=size/(2*Math.tan(rads(camera.fov/2))*Math.min(camera.aspect*.93,1.22));
    return {target:to,offset:v(Math.sin(angle),elev,Math.cos(angle)).setLength(Math.max(asset.type==='iso'?9:asset.type==='bay'?16:42,d))};
  }
  const pts=bounds(site,mode),axis=v(Math.sin(angle),elev,Math.cos(angle)).normalize();
  const across=v(axis.z,0,-axis.x).normalize(),up=axis.clone().cross(across);
  const target=new T.Box3().setFromPoints(pts).getCenter(v());
  const slope=Math.tan(rads(camera.fov/2));
  // Bias toward the nearer objects to balance the perspective.
  const vertical=(portrait ? .57 : .74)*slope,horizon=(portrait ? .9 : .87)*slope*camera.aspect;
  let dist=0;
  for(let pass=0;pass<4;pass++){
    dist=0;
    for(const p of pts){
      const d=p.clone().sub(target);
      dist=Math.max(dist,d.dot(axis)+Math.max(Math.abs(d.dot(across))/horizon,Math.abs(d.dot(up))/vertical));
    }
    if(pass===3)break;
    const span=new T.Box2();
    for(const p of pts){
      const d=p.clone().sub(target),k=1/(dist-d.dot(axis));
      span.expandByPoint(new T.Vector2(d.dot(across)*k,d.dot(up)*k));
    }
    const mid=span.getCenter(new T.Vector2());
    target.addScaledVector(across,mid.x*dist);
    target.addScaledVector(v(-axis.x,0,-axis.z).normalize(),mid.y*dist/axis.y*.9);
  }
  return {target,offset:axis.multiplyScalar(dist)};
}

export function picker(model,site){
  const meshes=[],cyl=new T.CylinderGeometry(1,1,1,28),box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial();
  function add(mesh,key){
    mesh.userData.key=key;mesh.updateMatrixWorld();meshes.push(mesh);
  }
  for(const a of model.assets.values()){
    const mesh=new T.Mesh(a.k?cyl:box,mat);
    mesh.position.copy(a.pos);
    if(a.k){
      const h=a.h+Math.max(1.8,a.r*.10);
      mesh.scale.set(a.r*1.015,h,a.r*1.015);mesh.position.y=h/2;
    }else if(a.type==='bay'){
      const b=site.bays[a.no-1];
      mesh.scale.set(b.w*.99,Math.max(6,a.pos.y),b.h);mesh.rotation.y=-rads(b.angle);
    }else if(a.type==='ship'){
      const b=site.berths.find(b=>b.name===a.berth);
      const {x,z,lx,lz,size}=berthFrame(b);
      mesh.scale.set(b.len*.99,b.len*.115,b.len*.21);mesh.rotation.y=-rads(b.angle);
      // A vacant berth is still selectable on the pier and access bridge.
      const deck=new T.Mesh(box,mat),bridge=new T.Mesh(box,mat);
      deck.position.set(x,8*size,z);deck.scale.set(81*size,16*size,28*size);
      deck.rotation.y=mesh.rotation.y;add(deck,a.key);
      bridge.position.set((x+lx)/2,6*size,(z+lz)/2);
      bridge.scale.set(Math.hypot(lx-x,lz-z),10*size,15*size);
      bridge.rotation.y=-Math.atan2(lz-z,lx-x);add(bridge,a.key);
    }else if(a.type==='gantry')continue;
    else mesh.scale.set(Math.min(46,a.span*.52),Math.min(36,a.pos.y),Math.min(38,a.span*.42));
    if(!a.k)mesh.position.y=mesh.scale.y*.5;
    add(mesh,a.key);
  }
  const ray=new T.Raycaster(),uv=new T.Vector2(),p=v();
  return {
    pick(camera,cv,e){
      const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      uv.set(x/r.width*2-1,1-y/r.height*2);
      camera.updateMatrixWorld();
      ray.setFromCamera(uv,camera);
      const hit=ray.intersectObjects(meshes,false)[0];
      if(hit)return hit.object.userData.key;
      // On a miss only, use the nearest visible small target for a finger tap.
      let k=null,best=e.pointerType==='touch'?16:4;
      for(const m of meshes){
        p.copy(m.position).project(camera);if(p.z< -1||p.z>1)continue;
        const d=Math.hypot((p.x+1)*r.width/2-x,(1-p.y)*r.height/2-y);
        if(d<best){best=d;k=m.userData.key;}
      }
      return k;
    },
    dispose(){cyl.dispose();box.dispose();mat.dispose();}
  };
}
