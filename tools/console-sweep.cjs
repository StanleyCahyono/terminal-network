// Console control sweep: opens every screen, clicks every visible button, switch, tab and select, and reports page errors,
// controls that change nothing and blank screens. Run: node tools/console-sweep.cjs  (env: SCREENS, TERMS, ROLE, THEME, VW, VHH, MAX).
// Click every control on every console screen; report page errors, controls that do nothing, and blank screens.
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const ROOT=require('path').resolve(__dirname,'..'), PORT=+(process.env.PORT||8811);
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]);let f=path.join(ROOT,u);try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');}catch(e){}fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);res.end('nf');return}res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});res.end(d)});});
const REACT=fs.readFileSync(ROOT+'/app/vendor/react.production.min.js'),RDOM=fs.readFileSync(ROOT+'/app/vendor/react-dom.production.min.js');
const SCREENS=(process.env.SCREENS||'network,insights,reports,whatif,terminal,transfers,blending,quality,schedule,inventory,config').split(',');
const TERMS=(process.env.TERMS||'PLM').split(',');
const SKIP=/Sign out|Phone view|Leave|Present|Save image|Excel|CSV|Print|Download/i;
(async()=>{await new Promise(r=>srv.listen(PORT,r));const b=await chromium.launch();const report=[];
for(const term of TERMS) for(const screen of SCREENS){
  const ctx=await b.newContext({viewport:{width:+(process.env.VW||1500),height:+(process.env.VHH||950)},hasTouch:!!process.env.VW});
  await ctx.route(/(unpkg|jsdelivr|cdnjs)/,r=>{const u=r.request().url();if(/react-dom/.test(u))return r.fulfill({contentType:'text/javascript',body:RDOM});if(/react/.test(u))return r.fulfill({contentType:'text/javascript',body:REACT});return r.continue();});
  await ctx.addInitScript(([s,t,role,th])=>{const process={env_theme:th};localStorage.setItem('tnops:session',JSON.stringify({user:role,exp:Date.now()+36e5}));localStorage.setItem('tnops:shell',JSON.stringify({v:3,theme:process.env_theme||'dark',screen:s,terminalId:t,scope:s==='network'||s==='insights'?'network':'terminal'}));},[screen,term,process.env.ROLE||'r.hakim',process.env.THEME||'dark']);
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/favicon|net::|ERR_|fonts/.test(m.text()))errs.push('console: '+m.text().slice(0,200));});
  p.on('dialog',d=>d.dismiss().catch(()=>{}));
  await p.goto(`http://localhost:${PORT}/Terminal%20Network.dc.html?console`); await p.waitForTimeout(3500);
  const main='main, [role=main], .tn-main';
  // controls inside the page area (not the shell rail/topbar), plus the top bar once
  const handles=await p.$$eval('button, [role=button], [role=switch], [role=tab], select, a[href^="#"], input[type=checkbox]',els=>els.map((e,i)=>{const r=e.getBoundingClientRect();e.setAttribute('data-sw',String(i));return {i,tag:e.tagName,txt:(e.getAttribute('aria-label')||e.textContent||e.getAttribute('title')||'').trim().replace(/\s+/g,' ').slice(0,60),vis:r.width>2&&r.height>2&&getComputedStyle(e).visibility!=='hidden',dis:e.disabled||e.getAttribute('aria-disabled')==='true',inRail:!!e.closest('nav[aria-label="Primary"]')}}));
  let n=0;
  for(const hd of handles){ if(!hd.vis||hd.dis||hd.inRail||SKIP.test(hd.txt)) continue; n++; if(n>(+process.env.MAX||140)) break;
    const sel=`[data-sw="${hd.i}"]`; const el=await p.$(sel); if(!el) continue;
    const before=await p.evaluate(()=>(()=>{let h=0;const s=document.body.innerText+[...document.querySelectorAll('select,input')].map(x=>x.value).join(',')+[...document.querySelectorAll('[aria-pressed],[aria-selected],[aria-expanded],[aria-sort]')].map(x=>(x.getAttribute('aria-pressed')||'')+(x.getAttribute('aria-selected')||'')+(x.getAttribute('aria-expanded')||'')+(x.getAttribute('aria-sort')||'')).join('');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h})()+'|'+document.querySelectorAll('*').length+'|'+location.hash+'|'+(document.activeElement&&document.activeElement.outerHTML.slice(0,40)));
    const e0=errs.length;
    try{ if(hd.tag==='SELECT'){ const opts=await el.$$eval('option',o=>o.map(x=>x.value)); if(opts.length>1) await el.selectOption(opts[opts.length-1]); } else await el.click({timeout:1500}); }catch(err){ continue; }
    await p.waitForTimeout(250);
    const after=await p.evaluate(()=>(()=>{let h=0;const s=document.body.innerText+[...document.querySelectorAll('select,input')].map(x=>x.value).join(',')+[...document.querySelectorAll('[aria-pressed],[aria-selected],[aria-expanded],[aria-sort]')].map(x=>(x.getAttribute('aria-pressed')||'')+(x.getAttribute('aria-selected')||'')+(x.getAttribute('aria-expanded')||'')+(x.getAttribute('aria-sort')||'')).join('');for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h})()+'|'+document.querySelectorAll('*').length+'|'+location.hash+'|'+(document.activeElement&&document.activeElement.outerHTML.slice(0,40)));
    let blank=await p.evaluate(()=>document.body.innerText.trim().length<200); if(blank){ await p.waitForTimeout(2500); blank=await p.evaluate(()=>document.body.innerText.trim().length<200); }
    if(errs.length>e0) report.push({term,screen,ctl:hd.txt,issue:'error',detail:errs.slice(e0).join(' | ').slice(0,300)});
    else if(before===after) report.push({term,screen,ctl:hd.txt,issue:'no visible change'});
    if(blank){ report.push({term,screen,ctl:hd.txt,issue:'blank screen'}); break; }
    await p.keyboard.press('Escape').catch(()=>{});
  }
  if(errs.length) report.push({term,screen,ctl:'(load)',issue:'errors total',detail:[...new Set(errs)].slice(0,5).join(' | ').slice(0,400)});
  console.log(term,screen,'controls',n); await ctx.close();
}
fs.writeFileSync(process.env.OUT||'console-sweep-report.json',JSON.stringify(report,null,1)); await b.close(); srv.close();
const by={}; report.forEach(r=>{const k=r.issue;by[k]=(by[k]||0)+1}); console.log(by);
})();
