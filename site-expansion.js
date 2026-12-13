import { facilities } from './sim/facilities.js';

// Candidate circular footprints in metres east and south of local anchors.
// These do not establish tank identity or ownership. See MAPS.md.
const groups = {
  HLP: [[0,0,19],[28,7,20],[23,35,21],[51,42,22]],
  SMG: [[0,0,25],[-11,-38,30],[-37,24,24],[37,-22,34],[-53,-9,25],[10,71,24],[15,-73,35],[56,61,34],[-65,-51,35],[-28,84,25],[-26,-84,30],[-83,28,34]],
  TJW: [[0,0,26],[3,34,21],[-1,-38,25],[63,3,20],[10,-65,11],[37,-59,14],[47,66,30],[65,-59,13],[55,111,37]],
  BJM: [[0,0,10],[2,19,10],[25,17,12],[28,-45,18],[-27,-51,19],[6,-79,26],[-29,-82,19],[42,-82,25],[8,-115,24],[-29,-116,27]],
};
export const plots = {}, settings = {}, references = {};
for (const t of facilities) {
  const { id, shore, heading, truck, marine, area } = t;
  const air = !!heading, west = shore === 'W', east = shore === 'E', north = shore === 'N', south = shore === 'S';
  const angle = (air ? (heading % 90 - 45) * .46 : Math.round((t.lon % 1 - .5)*36)) * Math.PI / 180;
  const rows = t.spec.split('|').map(s => s.split(','));
  const pitch = Math.max(30, ...rows.flat().map(s => Math.sqrt(+s.split(':')[1]*1000 / (Math.PI*3))+14));
  const tank = groups[id] || rows.flatMap((row, j) => row.map((s, i) => {
    const x=(i-(row.length-1)/2)*pitch, z=(j-(rows.length-1)/2)*pitch*1.18;
    return [x*Math.cos(angle)-z*Math.sin(angle),z*Math.cos(angle)+x*Math.sin(angle),
      Math.sqrt(+s.split(':')[1]*1000/(Math.PI*3))];
  }));
  const w=Math.max(92,...tank.map(([x,,d])=>Math.abs(x)+d/2+20)), h=Math.max(70,...tank.map(([,z,d])=>Math.abs(z)+d/2+20));
  const cut=12+Math.round((t.lon%1)*5500)/100;
  plots[id]={src:'scenario',n:[0,-1],g:[],t:tank,o:[[-w,-h+cut],[-w+cut,-h],[w-10,-h],[w,-h+10],[w,h-20],[w-20,h],[-w,h]]};
  const left=west?304:76, top=north?235:70, bottom=south?650:805;
  const right=east?1240:1490, dx=right-left, dz=bottom-top;
  const p=(u,v)=>[Math.round(left+u*dx),Math.round(top+v*dz)];
  const pump=p(.55,.42), shed=p(.77,.61), apron=p(.78,.39);
  const quay=north?202:south?692:west?256:1284;
  const sea=shore ? [north||south ? [[0,south?890:0],[1540,south?890:0],[1540,quay],[1240,quay],[1100,quay+(north?-21:21)],[400,quay],[0,quay]] :
    [[west?0:1540,0],[quay,0],[quay,530],[quay+(west?-26:26),740],[quay,890],[west?0:1540,890]]] : [];
  const docks=(marine||[]).map((_,i)=>{
    const f=marine.length===1?.49:.28+i*.42;
    return north||south ? [1540*f,south?797:92,264,0,1540*f,south?670:224] :
      [west?129:1412,890*f,227,90,west?285:1256,890*f];
  });
  const frontage=bottom+(north?23:12);
  const streets=[[24,'yard',...p(.015,.05),...p(.51,.05),...p(.51,.92),...p(.015,.92),...p(.015,.05)],
    [30,'street',left,frontage,p(.94,0)[0],frontage,...p(.96,.90),...p(.96,.08)],
    [20,'yard',...p(.51,.10),...p(.96,.10)]];
  if(truck)for(const v of [.40,.82])streets.push([29,'yard',...p(.61,v),...p(.96,v)]);
  if(id==='MLG')streets.push([12,'rail',0,25,900,38,1540,15]);
  const blocks=[[...p(.57,.18),89,42,0],[...p(.58,.84),70,45,0]];
  if(air){
    const yaw=heading-90, c=Math.cos(yaw*Math.PI/180),s=Math.sin(yaw*Math.PI/180);
    streets.push([58,'apron',apron[0]-210*c,apron[1]-210*s,apron[0]+210*c,apron[1]+210*s]);
    blocks.push([...apron,345,132,yaw,'apron'],[...p(.83,.79),180,54,0]);
  } else if(!t.refinery)blocks.push([...p(.83,.23),156,60,0],[...p(.68,.22),85,52,0]);
  settings[id]={title:t.short+' · '+area,setting:t.refinery?'Refinery and product jetty':air?t.icao+' · '+t.iata:
    id==='BJM'?'River terminal':shore?'Coastal transfer terminal':id==='MLG'?'Inland rail depot':'Inland pipeline depot',
    frame:[...p(.04,.09),...p(.49,.88)],photoEdge:true,sea,docks,blocks,streets,pump,
    labels:[[...p(.26,.015),air?t.icao+' · '+t.iata:t.short,0]],road:p(.87,north?.925:.91),
    blend:t.refinery?p(.75,.43):p(.56,.64),hydrant:air?apron:null,inlet:t.pipeIn?p(.35,.055):null,
    pipeout:t.pipeOut?p(.91,.62):null,shed:truck?[...shed,24,62,0]:null,shore};
  references[id]={summary:(t.match==='Confirmed'?'Operator-confirmed site. ':'Inferred pin match. ')+
    (groups[id]?'Candidate circular footprints from OSM. ':'Storage positions reconstructed from scenario capacities. ')+
    'Equipment, internal roads, operating data and property boundaries are estimates.',
    links:[['Map area','https://www.openstreetmap.org/#map=15/'+t.lat+'/'+t.lon],...(air?[['OurAirports · '+t.icao,'https://ourairports.com/airports/'+t.icao+'/']]:[])]};
}
