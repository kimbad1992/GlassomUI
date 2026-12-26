#!/usr/bin/env node
// node tools/tests/animation-sync.mjs <reference-kit> <candidate-kit> <new-dir>
// Hold the application's own animation at the same progress in both builds.
// Also exercise a live reversal, cancellation and unmount with no test clock.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {layers,settle} from './layers.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {fitSurface} from './viewport.mjs';

const [reference,kit,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
mkdirSync(out);
const args=engine==='chromium'&&process.env.FULL_RASTER==='1'?
  ['--force-color-profile=srgb','--disable-gpu-compositing','--disable-gpu-rasterization',
    '--disable-accelerated-2d-canvas','--disable-partial-raster','--disable-partial-swap']:[];
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
const report={engine,args,browser:browser.version(),cases:[],interruption:[],errors:[]};
const save=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx'});
const scenarios=[
  ['transform','translate3d(-83.5px, 21.25px, 0)'],
  ['translate','-44.5px 24.5px'],
  ['scale','.911'],
  ['rotate','3deg'],
  ['transform','translate3d(13px,-27px,0) scale(.965)','parent'],
  ['opacity','.8','text'],
  ['transform','translate3d(-76px,10px,0)','transition'],
  ['transform','translate3d(-53px,-28px,0)','css'],
  ['translate','22px 13px','replace']
];
const tick=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
function begin([name,value,kind]){
  const el=kind==='text'?front.querySelector('strong'):kind==='parent'?front.parentElement:front;
  window.target=el;
  window.initialStyle=el.style.cssText;
  if(kind==='transition'){
    el.style.transition=name+' 1s linear';
    el.getBoundingClientRect();
    el.style[name]=value;
    window.travel=el.getAnimations().find(a=>a.transitionProperty===name);
  }else if(kind==='css'){
    el.style.animation='go 1s linear';
    window.travel=el.getAnimations().find(a=>a.animationName==='go');
  }else if(kind==='replace'){
    window.travel=el.animate([{outlineOffset:'0px'},{outlineOffset:'0px'}],{duration:1000});
    ui.render();
    travel.effect.setKeyframes([{[name]:'none'},{[name]:value}]);
  }else{
    window.travel=el.animate([{[name]:name==='opacity'?'1':'none'},{[name]:value}],{duration:1000});
  }
  if(!travel)throw Error('Missing '+name+' '+kind);
  travel.playbackRate=0;
  travel.currentTime=0;
  window.original=JSON.stringify(travel.effect.getKeyframes());
  ui.refresh();
}
function sample(ms){
  travel.currentTime=ms;
  ui.render();
  if(original!==JSON.stringify(travel.effect.getKeyframes()))throw Error('Animation keyframes changed');
  const r=front.getBoundingClientRect(),ink=front.querySelector('strong').getBoundingClientRect();
  const css=getComputedStyle(target);
  return {box:[r.x,r.y,r.width,r.height],ink:[ink.x,ink.y,ink.width,ink.height],
    transform:[css.transform,css.translate,css.rotate,css.scale,css.opacity],
    state:travel.playState,time:travel.currentTime};
}
async function reset(){
  travel.cancel();
  target.style.cssText=initialStyle;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  if(target.getAnimations().length)throw Error('A motion effect survived cancel');
}
async function interruption(){
  const tick=()=>new Promise(r=>requestAnimationFrame(r));
  const events=[];
  const record=e=>events.push(e.type);
  for(const type of ['transitionrun','transitioncancel','transitionend'])front.addEventListener(type,record);
  const transition=()=>front.getAnimations().find(a=>a.transitionProperty==='transform');
  const start=front.getBoundingClientRect().x;
  front.style.transition='transform 500ms linear';
  front.getBoundingClientRect();
  front.style.transform='translate(-88px,0)';
  const forward=transition();
  if(!forward)throw Error('Missing forward transition');
  await forward.ready;
  await tick();await tick();
  forward.currentTime=220;
  const midway=front.getBoundingClientRect().x;
  front.style.transform='none';
  const back=transition();
  if(!back||back===forward)throw Error('Transition could not reverse');
  await back.finished;await tick();await tick();
  if(front.getBoundingClientRect().x!==start||midway>=start-1)throw Error('Wrong reversal');
  if(front.getAnimations().length)throw Error('Extra effect after reversal');
  front.style.cssText='';
  const keys=[{translate:'0px 0px'},{translate:'42px 18px'}];
  const travel=front.animate(keys,{duration:1000,iterations:Infinity});
  ui.refresh();await travel.ready;await tick();await tick();
  travel.pause();await travel.ready;await tick();await tick();
  if(front.getAnimations().some(a=>a!==travel))throw Error('Extra effect during pause');
  travel.play();ui.refresh();await travel.ready;await tick();await tick();
  ui.destroy();await tick();
  const remaining=front.getAnimations();
  if(remaining.length!==1||remaining[0]!==travel||travel.playState!=='running')throw Error('Unmount changed host motion');
  travel.cancel();
  return events;
}
async function exercise(style,sheet,dpr){
  const group=[style,sheet?'sheet':'panes',dpr].join('-');
  const pages=[];
  for(const source of [reference,kit]){
    const page=await browser.newPage({viewport:{width:512,height:384},deviceScaleFactor:dpr,
      locale:'ko-KR',reducedMotion:'no-preference'});
    if(engine==='chromium')await fitSurface(page);
    page.on('pageerror',e=>report.errors.push({group,message:e.message}));
    await layers(page,source,{style,sheet});
    await page.addStyleTag({content:'@keyframes go{from{transform:none}to{transform:translate3d(-53px,-28px,0)}}'});
    await page.evaluate(()=>{
      const section=document.createElement('section');
      host.append(section);section.append(front);
      Object.assign(section.style,{position:'absolute',inset:0});
      ui.refresh();
    });
    await settle(page);
    assert.deepEqual(await page.evaluate(()=>[ui.engine,ui.style]),['webgl2',style]);
    pages.push(page);
  }
  const apply=(fn,arg)=>Promise.all(pages.map(p=>p.evaluate(fn,arg)));
  for(const [name,value,kind] of scenarios){
    await apply(begin,[name,value,kind]);
    await Promise.all(pages.map(tick));
    for(const ms of [0,125,489,819,995]){
      const id=[group,kind||'api',name,ms].join('-');
      const [a,b]=await apply(sample,ms);
      assert.deepEqual(a,b,id+' geometry');
      assert.equal(a.time,ms);
      await Promise.all(pages.map(tick));
      const [before,after]=await Promise.all(pages.map(p=>p.screenshot({scale:'device',caret:'initial'})));
      const {diff,...match}=compare(before,after,true);
      const row={id,...match,geometry:a};
      report.cases.push(row);
      if(match.status!=='pass'){
        console.log(id,match.pixels,match.maxDelta);
        save(id+'-before.png',before);save(id+'-after.png',after);
        if(diff)save(id+'-diff.png',diff);
        // Preserve the failure. Distinguish a one-off compositor change
        // from a stable difference at the exact same held time.
        await Promise.all(pages.map(p=>p.waitForTimeout(420)));
        const [left,right]=await Promise.all(pages.map(p=>p.screenshot({scale:'device',caret:'initial'})));
        row.repeat={before:compare(before,left).pixels,after:compare(after,right).pixels,
          between:compare(left,right).pixels};
        console.log('repeat',row.repeat);
        for(const [side,png] of [['before',left],['after',right]])
          if(row.repeat[side])save(id+'-'+side+'-repeat.png',png);
      }
    }
    await apply(reset);
    // A rotated rectangle can also trigger the independent Dew thumb lift.
    // Finish that return before starting an unrelated parent animation.
    if(name==='rotate')await Promise.all(pages.map(p=>p.waitForTimeout(400)));
    await Promise.all(pages.map(settle));
  }
  const [before,after]=await apply(interruption);
  report.interruption.push({group,before,after});
  assert.deepEqual(before,after,group+' transition events');
  assert.ok(after.includes('transitioncancel')&&after.includes('transitionend'));
  for(const p of pages)await p.close();
  console.log(group,report.cases.length);
}
try{
  for(const dpr of (process.env.DPR||'1,1.25').split(',').map(Number))
    for(const style of (process.env.STYLES||'prism,dew').split(','))
      for(const sheet of [false,true])await exercise(style,sheet,dpr);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.status==='pass'));
}finally{
  save('report.json',JSON.stringify(report,null,2));await browser.close();
}
