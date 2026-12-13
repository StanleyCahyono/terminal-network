// Rebuild the embedded EOxCloudless 2016 backgrounds. See assets/terrain/SOURCES.md.
// Standalone Node.js 22 script. ImageMagick handles WMS PNG replies at some coasts.
import fs from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { spawnSync } from 'node:child_process';

const out = new URL('../assets/terrain/',import.meta.url);
const pixels = 640, metresPerPixel = 10, radius = 6378137;
// Same catalogue origins and east/south registrations as the neighbourhood vectors.
const sites = {
  PLM:[106.8997,-6.1352], SBY:[112.7304,-7.2116], UPG:[119.4116,-5.1137],
  BIK:[136.0723,-1.1811], BOY:[110.669,-7.5336], SMB:[103.898,1.1613],
  PLJ:[104.8293,-3.0066], PNJ:[105.3197,-5.4679], JUA:[112.7805,-7.3744],
  CGK:[106.6764,-6.1119], DPS:[115.1618,-8.7416], KNO:[98.8923,3.6523],
  BLG:[108.3788,-6.3633], VPK:[106.9021,-6.1054], BTJ:[95.41997,5.525087],
  PDG:[100.280384,-0.785964], SMH:[104.698147,-2.897653], HLP:[106.890318,-6.266989],
  YIA:[110.057264,-7.905338], PNK:[109.404493,-0.152258], TRK:[117.564169,3.325145],
  BPN:[116.89452,-1.268342], MDC:[124.92625,1.548591], PLW:[119.908647,-0.916462],
  HND:[119.553702,-5.075539], LOP:[116.278169,-8.759962], LBJ:[119.888306,-8.480694],
  WGP:[120.302002,-9.66922], SOQ:[131.287,-0.894], LHW:[97.15,5.186],
  MEU:[96.135,4.142], MDN:[98.675,3.775], DUM:[101.43,1.684], TGR:[106.002,-5.962],
  UJB:[107.69,-6.94], CLP:[109.004,-7.704], SMG:[110.433,-6.959], MLG:[112.639,-7.987],
  TJW:[114.391,-8.135], BJM:[114.568,-3.292], NBX:[135.49,-3.36]
};
const offsets = {
  HLP:[-26,-545], SMH:[277,-515], LHW:[-318,-835], MDN:[-588,162],
  SMG:[367,9], TJW:[1024,-162], BJM:[109,555], TGR:[-303,-17], CLP:[-697,20]
};
function source(id) {
  const [lon,lat] = sites[id], [east,south] = offsets[id] || [0,0];
  const phi = lat*Math.PI/180, k = 1/Math.cos(phi);
  const x = radius*lon*Math.PI/180 + east*k;
  const y = radius*Math.asinh(Math.tan(phi)) - south*k;
  const d = pixels*metresPerPixel*k/2;
  const bounds = [x-d,y-d,x+d,y+d].map(v=>v.toFixed(3)).join(',');
  return 'https://tiles.maps.eox.at/wms?service=WMS&version=1.1.1&request=GetMap'+
    '&layers=s2cloudless_3857&styles=&srs=EPSG:3857&bbox='+bounds+
    '&width='+pixels+'&height='+pixels+'&format=image/jpeg';
}
function encodePng(input) {
  if(input.readUInt32BE(0)!==0x89504e47 || input.readUInt32BE(16)!==pixels ||
     input.readUInt32BE(20)!==pixels) throw Error('Invalid WMS PNG');
  for(const tool of process.platform==='win32'?['magick']:['magick','convert']){
    const run = spawnSync(tool,['png:-','-background','#707958','-alpha','remove',
      '-alpha','off','-strip','-quality','92','jpeg:-'],{input,timeout:15000,maxBuffer:4000000});
    if(run.error?.code==='ENOENT')continue;
    if(run.status!==0)throw Error(run.stderr?.toString()||'ImageMagick failed');
    return run.stdout;
  }
  throw Error('ImageMagick required for WMS PNG replies');
}
function valid(data){
  if(data.length<20||data.readUInt16BE(0)!==0xffd8||data.readUInt16BE(data.length-2)!==0xffd9)return false;
  for(let p=2;p+10<data.length;p+=2+data.readUInt16BE(p+2)){
    if([0xffc0,0xffc1,0xffc2].includes(data.readUInt16BE(p)))
      return data.readUInt16BE(p+5)===pixels && data.readUInt16BE(p+7)===pixels;
  }
  return false;
}
async function download(id) {
  const file = new URL(id+'.jpg',out);
  if(!process.argv.includes('--refresh') && valid(await fs.readFile(file).catch(()=>Buffer.alloc(0))))return;
  for(let attempt=0;attempt<4;attempt++){
    try{
      const res = await fetch(source(id),{signal:AbortSignal.timeout(35000)});
      const type = res.headers.get('content-type')?.split(';')[0];
      if(!res.ok||!['image/jpeg','image/png'].includes(type))
        throw Error('Unexpected WMS response '+res.status+' '+type);
      const raw = Buffer.from(await res.arrayBuffer());
      const data = type==='image/png'?encodePng(raw):raw;
      if(!valid(data))throw Error('Invalid satellite image');
      await fs.writeFile(file,data);
      console.log(id,data.length);
      return;
    }catch(e){
      if(attempt===3)throw e;
      await delay(2000*(1+attempt));
    }
  }
}
await fs.mkdir(out,{recursive:true});
const queue = Object.keys(sites);
async function worker(){
  while(queue.length){
    const id=queue.shift();
    try{ await download(id); }
    catch(e){ console.error(id,e.message,e.cause?.message||''); process.exitCode=1; }
    await delay(200);
  }
}
await Promise.all([worker(),worker()]);
