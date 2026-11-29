// `node tools/scene-check.js` — runs each scene.js jump headless and reports where it landed.
const { execFileSync } = require('child_process'), p = require('path');
for (const sc of ['play', 'fight', 'spin', 'boss', 'shop', 'win', 'dead']) {
  const code = `global.SC_SCENE=${JSON.stringify(sc)};global.setTimeout=(f)=>f();
const fs=require('fs'),p=require('path');const L={};
const ctx=new Proxy({},{get:(t,k)=>(k in t?t[k]:()=>({width:0})),set:(t,k,v)=>((t[k]=v),true)});
const canvas={width:0,height:0,style:{},getContext:()=>ctx,addEventListener:()=>{},getBoundingClientRect:()=>({left:0,top:0,width:960,height:544})};
let raf;Object.assign(global,{window:global,innerWidth:960,innerHeight:544,devicePixelRatio:1,document:{getElementById:()=>canvas,createElement:()=>canvas},requestAnimationFrame:(f)=>(raf=f)});
global.addEventListener=(n,f)=>{(L[n]=L[n]||[]).push(f)};
const root=${JSON.stringify(p.join(__dirname, '..'))};
for(const [,s] of fs.readFileSync(p.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g))(0,eval)(fs.readFileSync(p.join(root,s),'utf8'));
let err=0;console.error=(...a)=>{err++;console.log('ERR',...a)};
(L.load||[]).forEach(f=>f());let t=0;for(let i=0;i<240;i++){t+=16.7;raf(t)}
console.log(${JSON.stringify(sc)},'state='+SC.state,'room='+(SC.room&&SC.room.kind),'enemies='+SC.query('enemy').map(e=>e.type).join(','),err?'ERRORS '+err:'ok');`;
  try { process.stdout.write(execFileSync(process.execPath, ['-e', code]).toString()); }
  catch (e) { console.log(sc, 'CRASH', String(e.stdout || e.message).slice(0, 300)); }
}
