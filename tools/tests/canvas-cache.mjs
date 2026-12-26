#!/usr/bin/env node
// Compare each partial update (including a cached stack) to a completely
// fresh raster with identical host state. No accelerated context is available.
import {layers,settle} from './layers.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const [expected,kit,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas']}:{});
mkdirSync(out);
const report=[];
// Optional seeded layouts. Alternate independent movements and just the top
// pane so both establishing and discarding the cached lower layers are tested.
// Include the 1% veil rounding regression (layout index 3) in the quick run.
const trials=Number(process.env.EXTRA_LAYOUTS||6);
assert.ok(Number.isSafeInteger(trials)&&trials>=0);
let seed=25867;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function vary(index){
  const panes=Array.from({length:index%3?1:3},()=>({
    left:(random()*75-21)+'%',top:(random()*60-10)+'%',
    width:(24+random()*82)+'%',height:(24+random()*82)+'%',
    borderRadius:random()>.6?'50%':(random()*115+.5)+'px',
    translate:(random()*40-20)+'px '+(random()*40-20)+'px'
  }));
  return {panes,options:index%3?null:{
    opacity:[0,1,22,50,78,100][Math.floor(index/3)%6],
    contrast:index%4===0,theme:index%5===0?'light':'dark'
  }};
}
function applyLayout({panes,options}){
  const cards=Array.from(host.querySelectorAll('article')).reverse();
  panes.forEach((css,i)=>Object.assign(cards[i].style,css));
  if(options){
    options.background=options.contrast?'azure':(ctx,w,h)=>{
      ctx.fillStyle='#eefad1';ctx.fillRect(0,0,w,h);
      for(let i=0;i<w;i+=21){ctx.fillStyle='#4f328f';ctx.fillRect(i,0,6,h)}
      for(let j=0;j<h;j+=17){ctx.fillStyle='#17bab0';ctx.fillRect(0,j,w,5)}
    };
    Object.assign(cfg,options);ui.update(options);
  }
  ui.refresh();
}
const steps=[
  ()=>{},()=>front.style.translate='-47px 8px',()=>front.style.translate='-74.25px 41.5px',
  ()=>front.style.translate='-74.25px 62.5px',()=>front.style.translate='-74.25px 21.5px',
  ()=>front.style.translate='-160px -81px',()=>front.style.translate='158px 84px',
  ()=>front.style.translate='0 0',()=>middle.style.translate='47px -35px',
  ()=>front.style.translate='-62px 23px',()=>middle.style.borderRadius='82px',
  ()=>front.style.translate='-63px 22px',()=>front.style.borderRadius='50%',
  ()=>front.style.translate='-62px 21px',()=>front.style.translate='-62px 0',
  ()=>{cfg.theme='light';ui.update({theme:cfg.theme})},
  ()=>front.style.translate='-60px 20px',()=>front.style.translate='-59px 19px',
  ()=>{cfg.opacity=0;ui.update({opacity:cfg.opacity})},
  ()=>front.style.translate='-70px 0',()=>front.style.translate='-72px 0',
  ()=>{cfg.opacity=85;ui.update({opacity:cfg.opacity})},
  ()=>front.style.translate='-70px 0',()=>front.style.translate='-42px 0',
  ()=>{cfg.background='graphite';ui.update({background:cfg.background})},
  ()=>front.style.translate='-37px 8px',()=>front.style.translate='-10px 15px',
  ()=>{host.append(middle);ui.refresh()},()=>middle.style.translate='-31px 9px',
  ()=>middle.style.translate='-28px 10px',()=>firstCard.hidden=true,
  ()=>middle.style.translate='10px -12px',()=>firstCard.hidden=false,
  ()=>middle.style.translate='17px -47px',()=>middle.style.translate='12px -56px',
  ()=>{host.style.width='88%';host.style.height='91vh'},
  ()=>middle.style.translate='13px -46px',()=>middle.style.translate='40px 12px',
  ()=>{middle.style.translate='61px 12px';ui.invalidate()},
  ()=>{ // A small plate disappears completely behind the next plate.
    Object.assign(firstCard.style,{left:'24%',top:'30%',width:'21%',height:'21%'});
    Object.assign(front.style,{left:'1%',top:'1%',width:'97%',height:'94%',translate:'none',borderRadius:'18px'});
    Object.assign(middle.style,{left:'27%',top:'2%',width:'55%',height:'65%',translate:'none',borderRadius:'24px'});
    ui.refresh();
  },
  ()=>middle.style.translate='5.75px -2.5px',
  ()=>middle.style.translate='-198px 119px',
  ()=>front.style.translate='163px 72px',
  ()=>middle.style.translate='12px 84px',
  ()=>front.style.translate='-178px -98px',
  ()=>{front.style.translate='8px 7px';middle.style.translate='-30% 8%'},
  ()=>{front.style.translate='0px -72px';middle.style.translate='-28% 1%'},
  ()=>{cfg.opacity=0;ui.update({opacity:cfg.opacity})},
  ()=>{front.style.translate='15px 20px';middle.style.translate='-35% 8%'},
  ()=>{cfg.opacity=1;ui.update({opacity:cfg.opacity})},
  ()=>{front.style.translate='0 0';middle.style.translate='0 8px'},
  ()=>{cfg.opacity=100;ui.update({opacity:cfg.opacity})},
  ()=>{firstCard.style.translate='103.5px -28.75px';middle.style.translate='0 0'},
  ()=>{front.style.translate='0 -21.25px';middle.style.translate='-39.5px -11.25px'},
  ()=>{cfg.opacity=30;ui.update({opacity:cfg.opacity})},
  ()=>{front.style.borderRadius='180px';front.style.translate='0 -55px'},
  ()=>{front.hidden=true;middle.style.translate='10% 4%'},
  ()=>{front.hidden=false;middle.style.translate='-22% 2%'},
  ()=>{front.style.translate='0 0';host.append(firstCard);ui.refresh()},
  ()=>{ui.destroy();attach()}
];
for(let i=0;i<trials;i++)steps.push(vary(i));
// Every integer veil, including intersections on fractional pixel centers.
// Use the same overlapping geometry at each opacity and vary the artwork.
if(process.env.ALL_OPACITIES==='1'){
  const panes=Array.from({length:3},(_,i)=>({
    left:(2+9*i)+'%',top:(4+7*i)+'%',width:'78%',height:'70%',
    borderRadius:(18+16*i)+'px',translate:(i*.25)+'px '+(i*.5)+'px'
  }));
  for(let opacity=0;opacity<=100;opacity++)steps.push({panes,options:{
    opacity,contrast:opacity%3===0,theme:opacity%2?'light':'dark'
  }});
}
// The same warped light can be reused by consecutive identical panes, but
// every blended byte at an antialiased edge must still be rounded in order.
{
  const pane={left:'38.5px',top:'16.375px',width:'262.625px',height:'166.25px',
    borderRadius:'38.75px',translate:'-.375px .5px'};
  const other={...pane,translate:'-.375px .75px'};
  const square={...pane,borderRadius:'2px'};
  const sequence=[[pane,pane,pane],[pane,pane,other],[other,pane,pane],
    [pane,other,pane],[pane,square,square],[square,pane,square],[square,square,pane]];
  for(const opacity of [0,1,22,50,100]){
    const options={opacity,contrast:opacity%2===0,theme:opacity===1?'light':'dark'};
    for(const panes of sequence)steps.push({panes,options});
  }
  if(process.env.ALL_OPACITIES==='1'){
    for(let opacity=0;opacity<=100;opacity++)steps.push({panes:sequence[0],
      options:{opacity,contrast:opacity%2===1,theme:opacity%3===0?'light':'dark'}});
  }
}
// Aligned rims, a subpixel split and a moving stack. Half-pixel corner
// radii exercise the transition to the rectangular core at low DPR.
for(const [index,borderRadius] of ['0.5px','0.875px','1px','1.125px','29px','25%','50%'].entries()){
  const wide=index%2===0;
  const pane={left:wide?'32.125px':'-23.625px',top:wide?'50.25px':'-33.875px',
    width:wide?'316.5px':'223.75px',height:wide?'156.375px':'223.75px',
    borderRadius,translate:'0px 0px'};
  const options={opacity:[1,50,100,0,22,1,50][index],theme:wide?'light':'dark',contrast:index%3===0};
  steps.push({panes:[pane,pane,pane],options});
  steps.push({panes:[{...pane,translate:'.375px -.5px'}]});
  steps.push({panes:[0,1,2].map(i=>({...pane,translate:(5.75+3*i)+'px '+(-3.25-2*i)+'px'}))});
}

async function app(skill,dpr) {
  const page=await browser.newPage({viewport:{width:480,height:338},deviceScaleFactor:dpr,reducedMotion:'reduce'});
  page.on('pageerror',e=>report.push({error:e.message}));
  await layers(page,skill,{cpu:true,controls:false});
  await page.evaluate(()=>addEventListener('xg-error',e=>window.fault=String(e.detail?.stack||e.detail),true));
  await settle(page);
  assert.equal(await page.evaluate(()=>ui.engine),'canvas2d');
  return page;
}
async function sample(page,action,remount){
  if(typeof action==='function')await page.evaluate(action);
  else await page.evaluate(applyLayout,action);
  return Buffer.from(await page.evaluate(remount=>{
    if(remount){ui.destroy();attach()}
    ui.render();
    if(host.dataset.xgRender!=='lens')throw Error('Inactive canvas '+window.fault);
    return host.querySelector('canvas.xg-surface').toDataURL().split(',')[1];
  },remount),'base64');
}
try{
  for(const dpr of (process.env.DPR||'1,1.25,2.625').split(',').map(Number)){
    assert.ok(dpr>0&&Number.isFinite(dpr));
    const a=await app(expected,dpr),b=await app(kit,dpr);
    for(const [i,action] of steps.entries()){
      const reference=await sample(a,action,true),actual=await sample(b,action,false);
      const {diff,...match}=compare(reference,actual,true);
      const id=dpr+'-'+i;
      report.push({id,...match});
      if(match.status!=='pass'){
        if(typeof action!=='function')console.log(id,action);
        console.log(id,match);
        for(const [label,buf] of Object.entries({reference,actual,diff}))
          if(buf)writeFileSync(join(out,id+'-'+label+'.png'),buf);
      }
    }
    await a.close();await b.close();
    console.log(dpr,report.length);
  }
  assert.ok(report.every(r=>r.status==='pass'));
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
