#!/usr/bin/env node
// node tools/tests/resize-motion.mjs <kit> <new-dir>
// Exercise an application's own ResizeObservers and separate rAF producers.
// Collect submitted rectangles without touching the page during a paint.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {layers,settle} from './layers.mjs';

const [kit,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const report=[];
let source=readFileSync(join(kit,'assets/web/glassomui.js'),'utf8');
for(const [at,probe] of [
  ['function frame(force,geom){','if(window.metrics)metrics.reads++;'],
  ['gl.uniform4fv(loc.area,areas);','if(window.metrics)metrics.draws.push(...areas);']
]){
  assert.equal(source.split(at).length,2,'Missing or ambiguous probe at '+at);
  source=source.replace(at,at+probe);
}
async function exercise(){
  const tick=()=>new Promise(done=>requestAnimationFrame(done));
  const settle=async()=>{await tick();await tick();await tick()};
  const cards=[firstCard,middle,front];
  const bounds=()=>cards.flatMap(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [x,y,width,height];
  });
  const results={};
  const start=()=>window.metrics={reads:0,draws:[],errors:[],poses:[]};
  const finish=key=>{
    const {draws,...summary}=window.metrics;
    results[key]={...summary,submissions:draws.length/12};
    window.metrics=null;
  };
  const errors=[];
  addEventListener('error',e=>errors.push(e.message));
  const check=()=>{
    const actual=metrics.draws.slice(-12),expected=bounds();
    if(expected.some((x,i)=>!Number.isFinite(actual[i])||Math.abs(x-actual[i])>1/256))
      metrics.errors.push({expected,actual});
    metrics.poses.push(expected);
  };
  for(const node of [host,front]){
    start();
    const observer=new ResizeObserver(([entry])=>{
      front.style.transform='translateX('+(entry.contentRect.width%33)+'px)';
    });
    observer.observe(node);
    await settle();
    for(let i=0;i<12;i++){
      node.style.width=((node===host?432:222)+i*5)+'px';
      await settle();check();
    }
    observer.disconnect();
    finish(node===host?'parent':'pane');
    node.style.width='';front.style.transform='';
    await settle();
  }
  const modes=['independent','promises','immediate'];
  if(ui.style==='tactile')modes.push('pressure');
  for(const mode of modes){
    start();
    const box=front.getBoundingClientRect();
    const hit=mode==='pressure'?{clientX:box.left+box.width/2,clientY:box.top+box.height/2}:{};
    front.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',...hit}));
    for(let step=0;step<24;step++){
      const move=el=>el.style.translate=(step%2?16:-12)+'px 0px';
      if(mode==='independent'||mode==='pressure'){
        await Promise.all(cards.map(el=>new Promise(r=>requestAnimationFrame(()=>{move(el);r()}))));
      }else{
        await tick();
        for(const el of cards){
          move(el);
          if(mode==='promises')await Promise.resolve();
        }
        if(mode==='immediate')ui.render();
      }
      // Sample after this rAF's resize delivery, before the next move.
      await new Promise(resolve=>setTimeout(resolve,0));
      check();
    }
    if(mode==='pressure')finish(mode); // Count drag frames separately from the tail of a real ripple.
    front.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));
    await settle();
    if(mode!=='pressure')finish(mode);
    else await new Promise(r=>setTimeout(r,850));
  }
  await new Promise(r=>setTimeout(r,250));
  start();await settle();finish('idle');
  ui.destroy();
  return {results,errors};
}
try{
  for(const engine of (process.env.PW_ENGINE||'chromium,firefox,webkit').split(',')){
    const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
    try{
      for(const style of ['prism','dew','tactile']){
        const page=await browser.newPage({viewport:{width:512,height:384},reducedMotion:'no-preference'});
        const faults=[];
        page.on('pageerror',e=>faults.push(e.message));
        await layers(page,kit,{source,style});
        await settle(page);
        assert.deepEqual(await page.evaluate(()=>[ui.style,ui.engine]),[style,'webgl2']);
        const {results,errors}=await page.evaluate(exercise);
        report.push({engine,version:browser.version(),style,results,errors,faults});
        console.log(engine,style,Object.values(results).map(r=>[r.reads,r.submissions,r.errors.length]),errors.length);
        assert.deepEqual(faults,[]);assert.deepEqual(errors,[]);
        for(const [mode,r] of Object.entries(results)){
          assert.deepEqual(r.errors,[],mode);
          if(mode==='idle'){assert.equal(r.reads,0);assert.equal(r.submissions,0);continue}
          assert.ok(new Set(r.poses.map(p=>p.join())).size>=2);
          if(['independent','promises','immediate','pressure'].includes(mode)){
            assert.equal(r.submissions,24,'Missing or duplicate draws in '+mode);
            // Allow the press, release and final position check.
            assert.ok(r.reads<=27,'Redundant frames in '+mode);
          }
        }
        await page.close();
      }
    }finally{await browser.close()}
  }
}finally{writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'})}
