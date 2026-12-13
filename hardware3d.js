import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { coupling } from './fluid3d.js';
import { parts } from './model-parts.js';
const V=(...p)=>new T.Vector3(...p);
const steel='#536270', chrome='#c2cbd1',white='#f1f3ea',red='#c02f27',yellow='#ffbd16',blue='#095ba9',ink='#15212b',frame='#0a3472';
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1),tau=Math.PI*2;
const axial=d=>new T.Quaternion().setFromUnitVectors(Y,d);

function sign(A,text,x,y,z,w,h,rot=0,bg=white,fg=ink){
  const c=document.createElement('canvas');c.width=1024;c.height=192;
  const g=c.getContext('2d');
  g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.fillStyle=fg;g.font='900 122px Arial';
  g.textBaseline='middle';g.textAlign='center';g.fillText(text,512,104,952);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.38}));
  m.position.set(x,y,z);m.rotation.y=rot;A.attach(m);
}

// Cab-over body in metres, with the front axle .65 m behind the grille.
// The glass follows a continuous raked curve into the side windows. The
// dashboard, seats and steering wheel sit inside the cab behind the glass.
export function truckCab(A,truck,paint,lite){
  const {box,pipe,cyl,put}=A, dark='#11171c', trim='#38434c';
  const enamel=new T.MeshPhysicalMaterial({color:paint,metalness:.13,roughness:.29,
    clearcoat:lite?.25:.85,clearcoatRoughness:.2});
  const shell=(y,z,w,h,d,r)=>{
    const panel=new T.Mesh(new RoundedBoxGeometry(w,h,d,lite?1:3,r),enamel);
    panel.position.set(0,y,z);panel.castShadow=panel.receiveShadow=true;A.attach(panel);
  };
  shell(1.72,-1.2,2.47,1.2,2.4,.16);
  shell(2.76,-1.97,2.45,1.19,.84,.14);
  shell(3.34,-1.22,2.45,.29,2.37,.135);
  shell(.85,-.02,2.53,.49,.43,.094);
  const arc=[];
  for(const s of [-1,1]){
    const side=[[1.216,-1.62,0],[1.216,-.24,1]];
    for(let i=1;i<=5;i++){
      const a=i*Math.PI/10;
      side.push([.986+.23*Math.cos(a),-.24+.23*Math.sin(a),1]);
    }
    for(let i=1;i<(s<0?7:6);i++){
      const x=1-i/6;
      side.push([.986*x,.061-.071*x*x,1]);
    }
    for(const [x,z,rake] of s<0?side:side.reverse())arc.push([s*x,z,rake]);
  }
  const pos=[],colors=[],idx=[];
  for(const [t,tint] of [[0,'#0a151e'],[.072,'#192c37'],[.67,'#4e737e'],[.9,'#112e40'],[1,'#0a1e2f']]){
    const base=pos.length/3;
    for(const [i,[x,z,rake]] of arc.entries()){
      pos.push(x*(1-.022*t),2.238+t*1.04,z-rake*t*.132);
      colors.push(...new T.Color(tint).toArray());
      if(base&&i){
        const k=base+i,n=k-arc.length;
        idx.push(n-1,n,k,n-1,k,k-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const pane=new T.Mesh(geo,new T.MeshPhysicalMaterial({vertexColors:true,
    metalness:.22,roughness:.076,clearcoat:lite?0:1,clearcoatRoughness:.096,
    envMapIntensity:1.35,transparent:true,opacity:.71,depthWrite:false}));
  pane.name='Laminated cab glazing';pane.receiveShadow=true;A.attach(pane);
  box(0,2.73,-1.55,2.21,1.04,.068,dark);
  box(0,2.31,-.4,2.31,.18,.6,trim);
  box(0,2.261,.027,2.23,.078,.067,dark);
  box(0,3.235,-.04,2.26,.073,.32,dark);
  if(truck.livery==='sjip')sign(A,'PT. SINARJAYA INTIMPERKASA',0,3.13,.012,1.66,.144,0,dark,white);
  if(truck.plate)sign(A,truck.plate,-.68,.808,.207,.61,.175,0,'#f8be38',ink);
  // Recessed air intake and rolled horizontal louvers over a dark radiator.
  box(0,1.57,.01,1.51,.97,.081,dark);
  for(let i=0;i<4;i++){
    const y=1.175+i*.228,w=1.37+i*.087;
    put('box',chrome,V(0,y,.101),w,.085,.067,new T.Quaternion().setFromAxisAngle(X,.31));
    box(0,y-.054,.084,w-.035,.029,.058,trim);
  }
  box(0,2.015,.06,1.84,.115,.094,chrome);
  put('drum',chrome,V(0,2.032,.12),.183,.039,.115,axial(Z));
  put('drum',paint,V(0,2.032,.142),.148,.028,.088,axial(Z));
  for(const s of [-1,1]){
    box(s*.64,2.58,-1.14,.57,.58,.24,trim);
    box(s*.64,2.92,-1.15,.38,.23,.18,dark);
    pipe([s*1.171,2.251,-.09],[s*1.143,3.26,-.224],.065,paint);
    box(s*1.208,2.74,-1.118,.046,1.04,.06,dark);
    box(s*1.239,2.016,-1.32,.033,.076,.254,dark);
    box(s*1.237,1.736,-1.57,.017,.994,.016,trim);
    box(s*1.236,1.914,-.883,.012,.079,1.27,yellow);
    for(const y of [.535,.79])box(s*1.083,y,-1.56,.346,.065,.65,chrome);
    for(const y of [2.36,3.15])pipe([s*1.18,y,-.198],[s*1.416,y,.116],.025,dark);
    box(s*1.43,2.757,.102,.211,.671,.119,dark);
    box(s*1.43,2.743,.038,.168,.583,.018,steel);
    box(s*1.43,2.54,.165,.2,.015,.012,trim);
    // Wiper arms and blades follow the bowed windscreen.
    pipe([s*.224,2.25,.102],[s*.544,2.368,.109],.017,dark);
    pipe([s*.155,2.373,.087],[s*.973,2.351,.044],.018,dark);
    box(s*1.007,1.422,.002,.346,.615,.102,trim);
    box(s*1.007,1.643,.068,.292,.106,.048,'#f3a328');
    for(const y of [1.241,1.449]){
      box(s*1.007,y,.055,.287,.164,.065,chrome);
      put(y<1.4?'lens':'drum',white,V(s*1.007,y,.101),.091,.034,.064,axial(Z));
    }
    box(s*.915,.979,.198,.403,.069,.021,white);
    box(s*.818,.67,.198,.382,.081,.018,dark);
    box(s*.986,3.491,-.521,.215,.064,.212,trim);
    cyl(s*.986,3.592,-.521,.079,.151,'#ee8b11','drum');
    box(s*.989,3.295,.047,.155,.055,.098,'#f89526');
    if(lite)continue;
    // Curved wheel openings, tread inserts and split mirror heads.
    box(s*1.43,2.35,.11,.202,.148,.112,dark);
    for(let j=0;j<7;j++){
      const p=i=>[s*1.225,.53+.634*Math.sin(i*Math.PI/7),-.65+.634*Math.cos(i*Math.PI/7)];
      pipe(p(j),p(j+1),.048,trim);
    }
    for(let i=0;i<7;i++)box(s*(.064+i*.096),1.56,.064,.012,.872,.019,trim);
  }
  if(!lite){
    const tilt=new T.Quaternion().setFromAxisAngle(X,.53);
    put('hoop',dark,V(.628,2.476,-.587),.223,.72,.223,tilt);
    pipe([.628,2.34,-.478],[.628,2.476,-.587],.039,trim);
  }
}

export function vehicleTrim(group,front,mid,len,truck,axles,cabColor){
  const A=parts(group,false),{pipe,box,cyl,put}=A;
  const home=truck.livery==='sjip',paint=home?'#046bcc':cabColor||'#ebebe5',tail=mid-len/2;
  A.local(0,front,0,1,()=>truckCab(A,truck,paint,false));
  const dark='#12181f';
  for(const side of [-1,1]){
    for(const [z,dual] of axles){
      const x=side*(dual?1.348:1.27);
      const hub=(r,w,c,dx=0)=>put('drum',c,V(x+dx*side,.53,z),r,w,r,axial(X));
      hub(.414,.031,dark,-.023);hub(.328,.032,chrome);hub(.266,.044,steel);hub(.125,.068,chrome);
      for(let i=0;i<10;i++){
        const a=tau*i/10;
        for(const [r,c,b] of [[.173,white,.024],[.239,dark,.033]])
          put('post',c,V(x+.033*side,.53+r*Math.sin(a),z+r*Math.cos(a)),b,.028,b,axial(X));
      }
      for(const f of [.04,.098,.156])hub(.535,.019,'#0b1014',-f);
      // Individual tread blocks, brake drum, air spring and axle suspension.
      for(let i=0;i<36;i++)for(const lane of [-1,0,1]){
        const angle=tau*i/36;
        const q=new T.Quaternion().setFromAxisAngle(X,Math.PI/2-angle);
        put('box',dark,V(x+side*(lane*.081-.105),.53+.529*Math.sin(angle),z+.529*Math.cos(angle)),.067,.018,.063,q);
      }
      put('drum',steel,V(side*.77,.53,z),.244,.28,.244,axial(X));
      cyl(side*.77,.91,z-.23,.13,.28,dark,'drum');
      for(let j=0;j<4;j++)box(side*.78,.745+j*.026,z,.13,.022,.86-.1*j,steel);
      box(side*1.04,1.1,z,.61,.065,1.19,steel);
      box(side*1.04,.67,z-.61,.55,.8,.044,dark);
    }
    for(const y of [.72,.97,1.24])box(side*1.17,y,mid+.32,.092,.076,len*.38,chrome);
    for(const z of [-1,0,1])box(side*1.17,.96,mid+.32+len*.18*z,.086,.58,.086,chrome);
    pipe([side*1.18,1.54,tail+.63],[side*1.18,1.54,tail+len-.6],.065,chrome);
    for(let i=0;i<4;i++){
      const z=mid+(i-1.5)*.48;
      pipe([side*1.17,1.49,z],[side*1.17,1.92,z],.071,steel);
      pipe([side*1.18,1.67,z],[side*1.348,1.67,z],.106,chrome);
      put('post',i%2?blue:red,V(side*1.36,1.67,z),.085,.043,.085,axial(X));
      box(side*1.23,1.84,z,.06,.085,.31,yellow);
    }
    for(let i=0;i<10;i++)put('drum',i%2?ink:steel,V(side*(1.01+i*.029),1.19,mid-1.05),.355,.03,.355,axial(X));
    for(const z of [tail+.33,tail+len-.38])box(side*1.235,2.2,z,.045,.18,.17,yellow);
    // Reflective side underrun guards and compartment outlet tags.
    for(let i=0;i<4;i++)sign(A,String(i+1),side*1.355,1.8,mid+(i-1.5)*.48,.13,.10,side*Math.PI/2,yellow,ink);
    if(home)sign(A,'PT. SINARJAYA INTIMPERKASA',side*1.239,2.57,mid,len*.72,.59,side*Math.PI/2);
  }
  // Rear frame crossmembers, mudflaps, landing feet and vapor-recovery plumbing.
  for(const s of [-1,1]){
    box(s*.52,.92,mid,.11,.29,len,steel);
    box(s*1.01,.55,tail+.36,.55,.69,.045,dark);
    box(s*.78,.38,mid+len*.31,.12,.72,.12,chrome);
    box(s*.78,.08,mid+len*.31,.34,.07,.36,steel);
    pipe([s*.4,3.38,tail+.32],[s*.4,3.38,tail+len-.25],.044,chrome);
    for(let i=0;i<4;i++)pipe([s*.4,3.38,mid+(i-1.5)*len/4],[s*.4,3.15,mid+(i-1.5)*len/4],.039,chrome);
  }
  for(let z=tail+.5;z<tail+len;z+=.74)box(0,.87,z,1.94,.12,.08,steel);
  A.finish();
}

// Open-frame 20-foot portable tank in metres.
export function isoTank(A,lite=false){
  const {box,put,pipe,cyl}=A;
  const end=2.965, wall=1.157, cy=1.30;
  put('drum',white,V(0,cy,0),1.066,5.08,1.066,axial(Z));
  for(const s of [-1,1]){
    put('dome',white,V(0,cy,s*2.54),1.064,1.064,.309);
    for(const y of [.085,2.505]){
      box(0,y,s*end,2.42,.15,.125,frame);
      box(s*wall,y,0,.12,.14,5.96,frame);
    }
    for(const v of [-1,1]){
      box(s*wall,1.295,v*end,.124,2.59,.127,frame);
      for(const y of [.083,2.507]){
        box(s*1.135,y,v*2.941,.168,.166,.176,frame);
        box(s*1.135,y,v*3.033,.079,.061,.009,ink);
        box(s*1.22,y,v*2.94,.009,.055,.086,ink);
      }
      for(const y of [.13,2.46]){
        pipe([s*1.13,y,v*2.35],[s*1.13,y<1?.68:1.93,v*end],.047,frame);
        pipe([s*.52,y,v*end],[s*1.15,y<1?.62:1.94,v*end],.051,frame);
      }
      box(s*.63,.313,v*2.29,.192,.46,.22,steel);
    }
    for(const z of [.82,2.29])put('drum',chrome,V(0,cy,z*s),1.077,.048,1.077,axial(Z));
    box(s*.86,2.46,0,.43,.07,5.83,chrome);
    for(const x of [.56,.99])box(s*x,1.29,s*3.035,.049,2.4,.05,chrome);
    for(let i=0;i<9;i++)box(s*.775,.22+.27*i,s*3.04,.46,.032,.04,chrome);
    if(!lite){
      for(let i=0;i<54;i++)box(s*.86,2.502,-2.82+.105*i,.414,.009,.039,steel);
      sign(A,'22K2   T11',s*1.083,1.49,-1.65,1.06,.3,s*Math.PI/2);
      sign(A,'UN PORTABLE TANK',s*1.081,1.214,-1.65,1.19,.155,s*Math.PI/2);
    }
  }
  box(-.47,1.38,2.991,.99,1.76,.088,white);
  sign(A,'22K2  T11',-.47,1.93,3.046,.89,.23);
  sign(A,'UN PORTABLE TANK',-.47,1.67,3.046,.88,.14);
  for(let i=0;i<7;i++)box(-.5,1.44-.096*i,3.043,.55+.14*(i%2),.036,.01,steel);
  cyl(0,2.391,0,.395,.148,chrome,'drum');cyl(0,2.49,0,.41,.06,frame,'drum');
  pipe([0,.64,2.49],[0,.41,2.94],.11,steel);
  coupling(A,V(0,.4,2.97),Z,.094,!lite);
  box(.22,.47,2.96,.39,.044,.048,red);
}

function handwheel(A,x,y,z,r){
  A.cyl(x,y-.18,z,.04,.39,steel);
  for(let i=0;i<12;i++){
    const point=j=>[x+Math.cos(tau*j/12)*r,y,z+Math.sin(tau*j/12)*r];
    A.pipe(point(i),point(i+1),r*.102,red);
    if(i%3===0)A.pipe([x,y,z],point(i),r*.072,red);
  }
}
function gauge(A,x,y,z,r){
  A.cyl(x,y-r*1.57,z,r*.2,1.62*r,chrome);
  for(const [d,c,b] of [[0,ink,1],[.26,white,.88]])
    A.put('drum',c,V(x,y,z+r*d),r*b,r*.39,r*b,axial(Z));
  A.pipe([x,y,z+r*.481],[x+r*.32,y+r*.56,z+r*.481],r*.06,red);
  for(let i=0;i<=8;i++){
    const a=i*Math.PI/6-.5;
    A.box(x+Math.cos(a)*.71*r,y+Math.sin(a)*.71*r,z+.47*r,r*.084,r*.085,.017,ink);
  }
}

export function rack(A,x,h,lite){
  const {box,cyl,pipe}=A;
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.69,y=h-.41-i*.24,mark=[yellow,red,blue,'#278467'][i];
    cyl(x,(y+.03)/2,z,.098,y-.55,white);
    cyl(x,1.19,z,.132,1.43,ink);
    cyl(x,2.62,z,.109,1.23,mark);
    pipe([x+.26,y,z],[x+1.43,y,z],.101,white);
    for(let j=0;j<7;j++){
      const point=n=>[x+.26-.26*Math.cos(n*Math.PI/14),y-.26+.26*Math.sin(n*Math.PI/14),z];
      pipe(point(j),point(j+1),.104,white);
    }
    pipe([x+1.43,y,z],[x+1.43,y,-2.38],.094,white);
    pipe([x+1.43,y,-2.38],[x,y,-2.38],.094,white);
    cyl(x,y-.64,-2.38,.104,1.28,chrome);
    for(const v of [.51,1.44,2.01,y-.36])coupling(A,V(x,v,z),Y,.103,!lite&&v<1.9);
    pipe([x,1.17,z],[x+.39,1.17,z],.104,chrome);
    coupling(A,V(x+.33,1.17,z),X,.111,!lite);
    cyl(x+.49,1.15,z,.149,.29,steel);
    if(!lite){
      gauge(A,x+.17,1.91,z+.127,.122);
      handwheel(A,x+.49,1.61,z,.156);
      box(x-.11,.41,z,.51,.22,.33,chrome);
      for(const f of [0,.16])box(x+.135,2.49+f,z,.039,.055,.19,ink);
      for(const v of [-1,1])cyl(x+.1,.435,z+v*.11,.026,.156,ink);
    }
  }
  for(const [dx,y,r,c] of [[-.19,h-.23,.079,red],[.19,.68,.09,chrome],[.21,h-1.23,.072,ink]]){
    pipe([x+dx,y,-2.62],[x+dx,y,2.62],r,c);
    for(const z of [-1.64,1.64])coupling(A,V(x+dx,y,z),Z,r,false);
  }
  box(x,2.32,1.76,.55,.76,.43,chrome);
  box(x+.286,2.41,1.76,.034,.28,.35,ink);
  for(let j=-1;j<2;j++)box(x+.303,2.12,1.76+.1*j,.037,.053,.055,j?red:yellow);
}

export function pumpDetail(A,z){
  for(const x of [1.04,2.86,3.64,4.72])coupling(A,V(x,2.11,z),X,.34);
  for(let i=0;i<22;i++){
    const a=tau*i/22;
    A.pipe([-3.57,2.12+.98*Math.sin(a),z+.98*Math.cos(a)],[-.97,2.12+.98*Math.sin(a),z+.98*Math.cos(a)],.067,steel);
  }
  for(const x of [-.5,.54])coupling(A,V(x,2.12,z),X,.46);
  for(let i=0;i<12;i++){
    const a=tau*i/12,y=2.12+Math.cos(a)*.99,b=z+Math.sin(a)*.99;
    A.pipe([2.89,y,b],[3.016,y,b],.065,chrome);
  }
  handwheel(A,4.15,3.6,z,.5);gauge(A,3.35,3.19,z,.31);
  for(const x of [-3.87,-.91,1,2.75])for(const s of [-1,1])A.cyl(x,1.33,z+s*.85,.089,.224,steel);
}

export function mixerDetail(A,x){
  for(const y of [2.48,4.88,6.56])A.cyl(x,y,0,1.637,.048,steel,'drum');
  for(const y of [1.67,3.7,6.03,8.27])coupling(A,V(x,y,-2.25),Y,.145);
  A.cyl(x,8.72,0,.51,1.13,blue,'drum');
  for(let i=0;i<18;i++)A.cyl(x+.525*Math.cos(i*tau/18),8.78,.525*Math.sin(i*tau/18),.039,.88,steel);
  A.cyl(x,9.395,0,.563,.23,chrome,'drum');
  for(let i=0;i<12;i++)A.cyl(x+.46*Math.cos(i*tau/12),8.14,.46*Math.sin(i*tau/12),.048,.21,ink);
  A.pipe([x,2.1,0],[x,2.1,1.98],.129,chrome);gauge(A,x,2.69,1.98,.24);
  handwheel(A,x,2.9,-2.25,.32);
}

export function refinery(A){
  const {box,pipe,cyl,put}=A;
  box(0,.16,0,62,.32,39,'#8d9691');
  for(const [x,h,r] of [[-22,29,2.1],[-10,44,2.9],[3,36,2.36],[16,21,1.92]]){
    cyl(x,h/2,-5,r,h,chrome,'drum');put('dome',white,V(x,h,-5),r,1.15,r);
    cyl(x,1.9,-5,r+.46,3.8,steel,'drum');
    for(let y=5;y<h;y+=5.2){
      cyl(x,y,-5,r+.81,.19,steel,'drum');
      for(const v of [.57,1.07])put('hoop',yellow,V(x,y+v,-5),r+.76,1,r+.76);
      for(let i=0;i<10;i++)cyl(x+(r+.76)*Math.cos(i*tau/10),y+.6,-5+(r+.76)*Math.sin(i*tau/10),.048,1.13,yellow);
    }
    for(const v of [-.31,.31])cyl(x+v,h/2,-5+r+.91,.044,h,steel);
    for(let y=.5;y<h;y+=.49)box(x,y,-5+r+.91,.66,.049,.079,steel);
    A.run([[x,h,-5],[x,h+2,-5],[x+4.6,h+2,-5],[x+4.6,2.5,-5],[x+4.6,2.5,9]],.34,white);
    coupling(A,V(x+4.6,4,-5),Y,.34);
    A.lamp(x,h+2.1,-5,.32,red);
    for(const y of [2,4.37]){
      put('drum',chrome,V(x,y,4),1.12,7,1.12,axial(X));
      for(const s of [-1,1])coupling(A,V(x+s*3.42,y,4),X,.72);
    }
  }
  for(let i=0;i<6;i++)pipe([-31,2.5,9+i],[31,2.5,9+i],.29,i%3?chrome:yellow);
  for(let x=-29;x<31;x+=6)box(x,1.07,11.5,.41,2.22,7,steel);
}

export { sign as equipmentSign };
