// Terminal equipment for the geographic site view. Positions and headings come
// from the shared plan. The individual machine and vehicle shapes are illustrative.
// All parts use the site's instance batches and inherit their bay or area pick ID.
import { rack, isoTank, pumpDetail, mixerDetail, refinery, equipmentSign } from './hardware3d.js';
import { siteTruck } from './bay3d.js?v=46';
import { color } from './model-parts.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import * as T from './vendor/three.module.min.js';

const V = (x,y,z) => new T.Vector3(x,y,z);
const deg = Math.PI / 180;
const alongZ = new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2);
const alongX = new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2);
const white='#eef1e9', steel='#475f6f', blue='#186476', zinc='#aabdc2',
      deck='#69838a', yellow='#edb139', orange='#d85033', glass='#153647',
      tyre='#202d34', asphalt='#566369', line='#ffe185';

// Bay numbers on both the canopy fascia and the approach pavement stay sharp
// when zooming. All digits are made of instanced strokes.
function number(A,n,x,y,z,size,flat=false){
  const digits=String(n);
  const strokes=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgcde','abc','abcdefg','abcdfg'];
  const segments=[[0,1,1],[.5,.5],[.5,-.5],[0,-1,1],[-.5,-.5],[-.5,.5],[0,0,1]];
  for(let j=0;j<digits.length;j++){
    for(const ch of strokes[digits[j]]){
      const [u,v,horizontal]=segments[ch.charCodeAt(0)-97];
      const cx=x+(u+1.65*(j-(digits.length-1)/2))*size;
      const a=(horizontal?1.12:.2)*size,b=(horizontal?.2:.94)*size;
      if(flat) A.box(cx,y,z-v*size,a,.025,b,white);
      else A.box(cx,y+v*size,z,a,b,.035,white);
    }
  }
}

// Scale the tank barrel to the active truck size. This chassis is drawn
// facing -Z, then aligned to the direction of travel by its containing lane.
function truck(A,row,lite,dispenser=false){
  const {box,put}=A,home=row.truck?.livery==='sjip',col=home?'#056ccc':row.prod?.color||blue;
  const len=dispenser?4.7:row.truck.size>=24?9.3:row.truck.size>=16?7.8:6.3;
  const nose=-len*.5-1.5, tail=nose+len+3;
  const cab=nose+1.27, mid=tail-len*.5-.25;
  box(0,1.08,0,2.08,.45,tail-nose,tyre);
  const cabPaint=dispenser?yellow:home?'#056ccc':orange;
  const cabBody=new T.Mesh(new RoundedBoxGeometry(2.43,2.7,2.53,3,.17),new T.MeshStandardMaterial({color:cabPaint,metalness:.12,roughness:.31}));
  cabBody.position.set(0,2.1,cab);cabBody.castShadow=cabBody.receiveShadow=true;A.attach(cabBody);
  const windshield=new T.Mesh(new RoundedBoxGeometry(2.23,.94,.07,2,.035),new T.MeshStandardMaterial({color:glass,metalness:.25,roughness:.08}));
  windshield.position.set(0,2.92,nose-.017);A.attach(windshield);
  for(const side of [-1,1])box(side*1.22,2.92,cab-.35,.035,.82,1.35,glass);
  box(0,3.36,nose,.2+2.1,.065,.31,tyre);
  box(0,1.26,nose,2.5,.32,.21,zinc);
  box(0,1.78,nose,1.74,.66,.12,tyre);
  if(!lite){
    box(0,2.45,nose,2.4,.11,.11,white);
    for(const s of [-1,1]){
      box(s*1.19,2.92,cab+.57,.11,.94,1,orange);
      box(s*1.34,2.75,cab-1.1,.27,.46,.14,steel);
      box(s*1.02,1.64,nose-.065,.31,.22,.10,white);
      box(s*.9,1.04,tail,.46,.18,.14,orange);
      box(s*1.1,.9,cab+2.1,.22,.3,1.32,zinc);
    }
  }
  const axles=[cab,tail-1.12,tail-2.32];
  if(!dispenser&&row.truck.size>=24) axles.push(cab+2.9);
  for(const z of axles){
    for(const side of [-1,1]){
      put('drum',tyre,V(side*1.08,.79,z),.54,.40,.54,alongX);
      put('drum',zinc,V(side*1.30,.79,z),.30,.033,.30,alongX);
      for(let i=0;i<6;i++)put('post',steel,V(side*1.33,.79+.18*Math.sin(i*Math.PI/3),z+.18*Math.cos(i*Math.PI/3)),.029,.035,.029,alongX);
    }
  }
  if(dispenser){
    box(0,1.82,mid,2.5,1.15,len,yellow);
    for(const z of [mid-1,mid+.86]) {
      put('post',steel,V(0,2.54,z),.57,1.94,.57,alongX);
      for(const s of [-1,1])put('post',orange,V(s*.95,2.54,z),.66,.1,.66,alongX);
    }
    box(0,3.48,mid,2.3,.14,3.64,zinc);
    for(const s of [-1,1]){
      box(s*1.1,4.18,mid,.07,.07,3.64,yellow);
      for(const v of [-1,1])box(s*1.1,3.4,mid+v*1.73,.08,1.6,.08,yellow);
    }
    return;
  }
  put('drum',home?'#056ccc':white,V(0,2.57,mid),1.2,len,1.18,alongZ);
  for(const s of [-1,1]){
    put('drum',col,V(0,2.57,mid+s*(len*.5-.55)),1.24,.48,1.22,alongZ);
    {
      put('dome',white,V(0,2.57,mid+s*len*.5),1.18,1.12,.32);
      box(s*1.18,2.57,mid,.09,.35,len-.25,col);
      box(s*1.24,1.45,mid,.18,.15,len,zinc);
    }
  }
  box(0,3.75,mid,.81,.13,len-.45,deck);
  for(const side of [-1,1]){
    box(side*1.34,2.9,nose+.13,.18,.48,.12,steel);
    box(side*.95,1.58,nose-.08,.29,.38,.06,white);
    if(home)equipmentSign(A,'PT. SINARJAYA INTIMPERKASA',side*1.25,2.62,mid,len*.73,.48,side*Math.PI/2);
  }
  for(let y=1.42;y<1.96;y+=.14)box(0,y,nose-.075,1.46,.046,.035,zinc);
  for(let i=0;i<6;i++)box(0,1.25+.41*i,tail+.12,.68,.065,.07,steel);
  for(const x of [-.33,.33])box(x,2.41,tail+.12,.065,2.61,.075,steel);
  if(!lite){
    const ports=Math.max(1,row.truck.comps?.length||1);
    for(let i=0;i<ports;i++)A.cyl(0,3.87,mid+len*((i+.5)/ports-.5),.25,.1,zinc);
    for(const x of [-.33,.33])box(x,2.41,tail+.12,.065,2.61,.075,steel);
    for(let i=0;i<6;i++)box(0,1.25+.41*i,tail+.12,.68,.065,.07,steel);
  }
}

// One continuous roof per physical shed, divided at the bay pitch. Each bay
// remains independently clickable from its lane, steelwork, or canopy.
function lane(A,b,row,w,d,lite,edge,unloading=false){
  const {box,pipe,put,run}=A;
  const isolated=row?.phase==='Isolated', occupied=!!row?.truck&&!row.idle&&!isolated;
  const c=isolated||row?.stopped?orange:occupied?row.prod?.color||blue:steel;
  const roof=unloading?5.55:6.64;
  const half=unloading?2.25:Math.min(d*.215,4.24);
  const e=w*.5, postX=e-.44, edgeZ=half-.37;
  rack(A,-postX,roof-.4,lite);
  // Concrete, wheel paths, setback and lane markings.
  for(const s of [-1,1]){
    const end=s*(d/2+2.38);
    box(0,.088,end,w,.29,4.76,'#737c7c');
    box(0,.239,end,w*.63,.018,4.76,asphalt);
    box(0,.255,end+s*.96,w*.62,.017,.215,white);
    for(const side of [-1,1])box(side*w*.315,.254,end,.145,.023,4.76,line);
    if(!lite){
      box(0,.254,end-s*1.47,w,.016,.29,steel);
      for(let u=-w*.48;u<w*.48;u+=.095)box(u,.267,end-s*1.47,.043,.014,.261,tyre);
    }
  }
  box(0,.075,0,w,.34,d,'#899496');
  box(0,.25,0,w*.63,.046,d-.18,asphalt);
  for(const s of [-1,1]){
    box(s*w*.315,.28,0,.145,.046,d-.27,line);
    box(s*postX,.40,0,.81,.3,2*half+.78,zinc);
    box(s*postX,.59,0,.82,.12,2*half+.78,yellow);
    if(!lite)box(s*.92,.285,0,.45,.022,d-.4,'#475357');
  }
  // Keep the pavement number clear of the longest vehicle on short lanes.
  const marking=Math.min(.72,(d/2-6.2)/3.4), stripe=d/2-marking*1.72;
  box(0,.30,stripe,2.28,.045,3.23*marking,blue);
  number(A,b.no,0,.34,stripe,marking,true);
  if(!lite){
    const arrow=1.23-d/2;
    box(0,.3,arrow,.17,.035,1.9,white);
    for(const s of [-1,1])box(s*.27,.30,arrow+.61,.18,.04,1.01,white,-s*.65);
    for(const s of [-1,1]) for(const v of [-1,1]){
      const x=s*postX,z=v*(half+.18);
      A.cyl(x,1.19,z,.14,1.19,yellow);
      A.cyl(x,1.43,z,.15,.23,tyre);
    }
  }
  // Portal frame with continuous girders, bracing and an elevated service deck.
  for(const v of [-1,1]){
    box(0,roof-.18,v*edgeZ,w,.34,.27,steel);
    for(const s of [-1,1]){
      const x=s*postX;
      box(x,roof/2,v*edgeZ,.23,roof,.23,steel);
      box(x,1.01,v*edgeZ,.4,1.52,.42,zinc);
      if(!lite)pipe([x,roof-1.57,v*edgeZ],[x-s*1.27,roof-.26,v*edgeZ],.1,zinc);
    }
  }
  const x=-postX+.38;
  box(x,3.47,0,1.15,.23,2*half+.72,deck);
  for(const y of [3.78,4.42])box(x+.55,y,0,.075,.09,2*half+.71,yellow);
  for(const v of [-1,1])box(x+.55,3.97,v*(half+.32),.08,.96,.08,yellow);
  const elbow=occupied?-1.03:x+.36;
  run([[x,.55,-1],[x,5.05,-1],[elbow,5.05,-1],[elbow,4.18,-.47]],.118,c);
  A.cyl(x,4.85,-1,.23,.31,zinc);
  box(postX-.12,1.83,1.47,.61,.95,.53,white);
  box(postX-.12,1.9,1.76,.45,.39,.067,glass);
  if(!lite){
    for(const z of [-.8,.8])pipe([x,.6,z],[x,2.23,z],.12,steel);
    for(const v of [-1,1])box(x,4,v*(half+.32),1.14,.09,.09,yellow);
    for(let j=0;j<2;j++)box(0,roof-.67,-half+.65+j*.35,w,.22,.22,j===0?zinc:c);
    if(edge)for(const v of [-1,1])pipe([edge*postX,1.57,v*edgeZ],[edge*postX,roof-.52,-v*edgeZ],.065,zinc);
  }
  // Shallow two-pitch roof, ridge cap, white gutters and a numbered fascia.
  const pitch=.105;
  for(const v of [-1,1]){
    const q=new T.Quaternion().setFromAxisAngle(V(1,0,0),v*pitch);
    put('box',unloading?'#617880':'#50808c',V(0,roof+half*pitch/2,v*half/2),w,.14,half*1.012,q);
    box(0,roof-.10,v*half,w,.38,.22,white);
    box(0,roof-.32,v*half,w,.1,.21,orange);
    if(!lite)for(let i=0;i<26;i++){
      put('box',deck,V(((i+.5)/26-.5)*w,roof+half*pitch/2+.107,v*half/2),.066,.059,half,q);
    }
  }
  box(0,roof+half*pitch+.086,0,w,.12,.29,zinc);
  box(0,roof-.71,half,1.6,1.13,.2,glass);
  number(A,b.no,0,roof-.7,half+.123,.39);
  box(0,roof-1.25,half+.14,1.62,.12,.06,c);
  if(!lite) A.lamp?.(postX-.35,roof-.65,half,.25,occupied?'#bdfbe2':'#ffedc7');
  if(occupied){
    if(lite)A.local(0,0,Math.PI,1,()=>truck(A,row,lite));
    else A.attach(siteTruck(row.truck,color(row.prod?.color||blue),row.prod));
    const n=row.truck.comps?.length||1,active=Math.max(0,row.truck.active||0);
    const len=row.truck.size>=32?11.2:row.truck.size>=24?9.2:6.6;
    const port=len*(.5-(active+.5)/n)-(row.truck.size>=24?1.35:1.075);
    if(!unloading){
      run([[elbow,4.18,-.47],[0,4.53,port],[0,3.81,port]],.106,zinc);
      A.cyl(0,3.91,port,.226,.23,steel);
    } else run([[x,.64,-1],[-1.54,.63,0],[1.15,1.47,-1.35-len*.15]],.074,tyre);
  }
}

export function gantry(A,site,board,active,lite){
  let last;
  for(const [i,b] of site.bays.entries()){
    const row=board?.bays?.[b.no-1],key='bay:'+b.no;
    const scale=Math.min(b.w/6.3,b.h/15.3,site.scale*1.54);
    const edge=site.bays[i-1]?.angle!==b.angle?-1:site.bays[i+1]?.angle!==b.angle?1:0;
    const tr=active.find(v=>v.id===row?.tr);
    A.assets.set(key,{key,title:'Bay '+b.no,type:'bay',no:b.no,est:b.est,tr,
      width:b.w,depth:b.h,angle:b.angle,
      pos:V(b.x,scale*7.3,b.y),span:Math.max(38,b.h*1.87)});
    A.tag(key);
    const a=deg*b.angle, dx=-b.w*.5+.44*scale;
    const port=[b.x+dx*Math.cos(a),.68*scale,b.y+dx*Math.sin(a)];
    const top=[port[0],5.93*scale,port[2]];
    A.pipe(port,top,.11*scale,white);
    if(last && b.angle===site.bays[i-1].angle && Math.hypot(top[0]-last[0],top[2]-last[2])<b.w*1.6)
      A.pipe(last,top,.147*scale,zinc);
    else if(!A.ports.has('gantry'))A.ports.set('gantry',port);
    last=top;
    A.local(b.x,b.y,-deg*b.angle,scale,()=>lane(A,b,row,b.w/scale,b.h/scale,lite,edge));
  }
  A.tag(null);
}

// The pump, metering and blend skids share a curb and pipe supports.
function skid(A,type,live,lite){
  const {box,cyl,pipe,put,run}=A;
  const color=live?blue:steel;
  box(0,.13,0,15,.36,10.6,'#a7ada8');
  for(const s of [-1,1]){
    box(0,.41,s*5.1,15,.22,.31,white);
    box(s*7.33,.41,0,.3,.22,10.28,white);
    if(!lite)for(const z of [-4.5,4.5]) {
      cyl(s*6.85,1.09,z,.12,1.55,yellow);
      cyl(s*6.85,1.49,z,.13,.34,steel);
    }
  }
  if(type==='blend'){
    // Mixer vessels with a common service bridge and a recirculation header.
    box(0,.56,0,13,.46,5,steel);
    for(let j=-1;j<=1;j++){
      const x=j*4.3;
      if(!lite)mixerDetail(A,x);
      cyl(x,4.18,0,1.62,6.74,zinc,'drum');
      cyl(x,7.78,0,1.62,.52,white,'cone');
      cyl(x,8.33,0,.37,.7,color);
      for(const y of [1.15,6.9])cyl(x,y,0,1.68,.31,color,'drum');
      run([[x,7.9,0],[x,8.95,0],[x,8.95,-2.25],[x,1.27,-2.25],[x,1.27,-3.45]],.13,white);
      if(!lite) {
        cyl(x,2.34,-2.25,.23,.27,orange);
        for(const side of [-1,1])box(x+side*.33,4.14,1.72,.068,6.7,.068,steel);
        for(let i=0;i<12;i++)box(x,i*.49+1.4,1.72,.71,.06,.07,steel);
      }
    }
    pipe([-6.55,1.27,-3.45],[6.55,1.27,-3.45],.25,zinc);
    box(0,7.02,2.42,13.5,.2,1.48,deck);
    for(const y of [7.52,8.06])box(0,y,3.14,13.5,.087,.087,yellow);
    for(let i=-3;i<=3;i++)box(i*2.22,7.55,3.14,.092,1.1,.092,yellow);
    A.lamp?.(-6.6,8.17,3.13,.28);
  }else if(type==='pumps'){
    for(const s of [-1,1]){
      const z=2.4*s;
      if(!lite)pumpDetail(A,z);
      box(0,.61,z,10,.59,2.55,'#788b8c');
      box(0,1.01,z,8.25,.32,2.16,steel);
      put('drum',color,V(-2.15,2.12,z),.98,3.42,.98,alongX);
      put('post',zinc,V(.22,2.12,z),.45,1.65,.45,alongX);
      put('drum',blue,V(1.96,2.12,z),1.23,1.95,1.23,alongX);
      box(-2.23,3,z,.95,.63,.85,zinc);
      pipe([2.68,2.11,z],[5.94,2.11,z],.32,zinc);
      run([[1.91,2.87,z],[1.91,4.11,z],[-5.92,4.11,z],[-5.92,1.5,z]],.27,white);
      for(const x of [1.25,-.33,-4.1])put('post',steel,V(x,4.11,z),.42,.17,.42,alongX);
      cyl(4.15,2.11,z,.49,1.27,blue);
      cyl(4.15,3.09,z,.26,.7,orange);
      if(!lite){
        for(let i=0;i<7;i++)put('post',deck,V(-3.43+i*.42,2.12,z),1.05,.086,1.05,alongX);
        for(const x of [-3.8,3.8])box(x,1.16,z,1,.25,2.34,yellow);
      }
    }
    for(const s of [-1,1])pipe([s*5.93,s<0?1.53:2.11,-4.17],[s*5.93,s<0?1.53:2.11,4.17],.41,zinc);
  }else{
    for(const x of [-4.89,4.89])box(x,1.11,0,.54,1.57,8.46,steel);
    for(const z of [-2.83,0,2.83]){
      pipe([-6.5,2.18,z],[6.5,2.18,z],.42,white);
      put('post',color,V(0,2.18,z),.77,3,.77,alongX);
      for(const s of [-1,1]){
        put('post',steel,V(s*1.53,2.18,z),.87,.19,.87,alongX);
        box(s*3.59,2.18,z,.8,1.2,1,blue);
        cyl(s*3.59,3.06,z,.25,.84,zinc);
        cyl(s*3.59,3.54,z,.54,.17,orange);
      }
      box(0,3.19,z,1.09,.94,.81,white);
      box(0,3.28,z+.44,.82,.43,.08,glass);
    }
  }
}

export function equipment(A,site,snap,p,routes,lite){
  const {x,y:z,key,kind}=p;
  if(kind==='gantry'||kind==='rail')return;
  const live=routes.some(t=>t.flow>0&&t.state==='In progress');
  const asset=A.assets.get(key);
  const slots=snap.roadBoard?.bays||[],count=Math.max(2,slots.length);
  const radius=kind==='road'?Math.hypot(count*3.73,10.55):kind==='hydrant'?7.7:9.35;
  const clear=Math.min(...site.tanks.map(k=>Math.hypot(k.x-x,k.y-z)-k.r),
    ...site.points.filter(k=>k!==p&&k.key!=='gantry').map(k=>Math.hypot(k.x-x,k.y-z)/2));
  const scale=Math.min((clear-1)/radius,kind==='road'?2.8:kind==='hydrant'?2.41:3.24,site.scale*1.43);
  const socket={
    road:[-(count-1)*3.725-3.285,.68,0],blend:[0,1.27,-3.45],hydrant:[-3.77,.4,-3.4],
    inlet:[-6.5,2.18,0],pipeout:[6.5,2.18,0],pumps:[-5.93,1.53,0]
  }[kind];
  if(socket){
    const [dx,h,dz]=socket;
    A.ports.set(key,[x+dx*scale,h*scale,z+dz*scale]);
    if(kind==='pumps')A.ports.set('outlet',[x+5.93*scale,2.11*scale,z]);
  }
  if(asset){
    asset.pos.y=scale*(kind==='blend'?9.38:kind==='road'?6.72:5.08);
    asset.span=Math.max(55,scale*(kind==='road'?Math.max(39,count*11):31));
  }
  A.tag(key);
  A.local(x,z,0,scale,()=>{
    if(kind==='road'){
      for(let i=0;i<count;i++)A.local((i-(count-1)*.5)*7.45,0,0,1,
        ()=>lane(A,{no:slots[i]?.bay||i+1},slots[i],7.45,21,lite,!i?-1:i===count-1?1:0,true));
      const pad=count*3.725+1.81;
      A.box(pad,.085,0,3.56,.19,8.82,asphalt);
      const pos=V(x+pad*scale,2.2*scale,z);
      A.assets.set('iso',{key:'iso',title:'T11 ISO tank',type:'iso',pos,span:12*scale});
      A.tag('iso');
      A.local(pad,0,0,1,()=>isoTank(A,lite),.18);
    }else if(kind==='hydrant'){
      // The service stand is occupied only when the simulated apron has a dispatch.
      A.box(0,.11,0,12,.27,14.32,'#878f8d');
      for(const s of [-1,1])A.box(s*5.53,.27,0,.15,.065,13.92,line);
      for(const z of [-3.4,3.4]){
        A.cyl(-3.77,.35,z,1.31,.14,yellow,'drum');
        A.cyl(-3.77,.45,z,1.01,.13,steel,'drum');
      }
      const dispatch=routes.find(r=>r.type==='Hydrant dispatch');
      if(dispatch)A.local(1.09,0,0,1,()=>truck(A,{truck:{}},lite,true));
    }else {
      skid(A,kind,live,lite);
      if(site.id==='CLP'&&kind==='blend'){
        A.local(0,-24,0,.86,()=>refinery(A));
        A.run([[0,1.27,-3.45],[0,1.27,-8],[0,2.15,-8],[0,2.15,-16.26]],.24,zinc);
        asset.span=scale*96;asset.pos.z-=scale*19;asset.pos.y=scale*12;
      }
    }
  });
  A.tag(null);
}
