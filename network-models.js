import * as T from './vendor/three.module.min.js';

// Combine small map silhouettes in one instanced draw per material.
function combine(build) {
  const positions=[],normals=[];
  function add(g,x,y,z,turn=0){
    g.rotateZ(turn);g.translate(x,y,z);
    const n=g.index?g.toNonIndexed():g;
    positions.push(...n.attributes.position.array);normals.push(...n.attributes.normal.array);
    n.dispose();if(n!==g)g.dispose();
  }
  const box=(x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d),x,y,z);
  const tube=(x,y,z,r,h,sideways=false)=>add(new T.CylinderGeometry(r,r,h,12),x,y,z,sideways?Math.PI/2:0);
  build(box,tube,add);
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  out.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  return out;
}
export function deckGeometry(){
  return combine((box,tube)=>{
    box(-.152,.074,0,.068,.05,.067);
    box(-.134,.105,0,.037,.018,.089);
    box(-.134,.118,0,.041,.005,.091);
    tube(-.162,.119,0,.009,.043);
    tube(-.123,.141,0,.0026,.048);
    for(const s of [-1,1]){
      tube(.034,.058,s*.008,.004,.28,true);
      for(let i=0;i<6;i++)tube(-.077+i*.043,.055,s*.024,.009,.014);
    }
    box(.019,.064,0,.031,.015,.083);
    tube(.18,.072,0,.0027,.05);
  });
}
export const cargoScale=kl=>Math.max(.63,Math.min(1.48,Math.cbrt(Math.max(1,kl||8000)/9000)));

export function tankerTruckGeometry(){
  return combine((box,tube,add)=>{
    box(0,.266,0,1,.112,.7);
    box(.387,.51,0,.222,.626,.83);
    tube(-.108,.594,0,.356,.666,true);
    for(const s of [-1,1])add(new T.SphereGeometry(1,12,6).scale(.049,.355,.355),-.108+s*.332,.594,0);
    for(let j=0;j<3;j++)tube(-.32+.2*j,.96,0,.057,.056);
    for(const x of [-.42,-.289,.2,.412])add(new T.CylinderGeometry(1,1,1,10).rotateX(Math.PI/2).scale(.065,.174,.852),x,.17,0);
  });
}
