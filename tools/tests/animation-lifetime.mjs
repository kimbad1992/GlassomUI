#!/usr/bin/env node
// node tools/tests/animation-lifetime.mjs <skill-dir> <new-dir>
// Hold a reference to each helper even after the app removes its pane.
// Check the associations directly, independent of the GC schedule.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {layers,settle} from './layers.mjs';

const [kit,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const report=[];
async function audit(partial){
  const created=[],hostErrors=[];
  const original=window.Animation;
  window.Animation=new Proxy(original,{construct(C,args){
    if(partial)throw new TypeError('Simulated partial Web Animations support');
    const a=new C(...args);
    created.push(a);
    return a;
  }});
  const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const test=(v,s)=>{if(!v)throw Error(s)};
  const run=node=>node.animate([{transform:'translate(0)'},{transform:'translate(24px)'}],{duration:650,iterations:Infinity});
  const report=()=>created.map(a=>[a.playState,a.effect?.getTiming().fill??null]);
  const output={};
  const start=async node=>{
    const a=run(node);
    ui.refresh();
    await a.ready;
    await tick();
    test(node.getAnimations().every(v=>v===a),'Effect visible to host code');
    return a;
  };
  // Chromium and Firefox can dispatch observer errors without a pageerror.
  window.addEventListener('error',e=>hostErrors.push(e.message));
  host.addEventListener('xg-error',e=>hostErrors.push(String(e.detail)));
  try{
    const text=await start(front.querySelector('strong'));
    text.cancel();await tick();
    output.text=report();
    // Changing properties on the same Animation must not reuse old names.
    const mix=front.animate([{outlineOffset:'0px'},{outlineOffset:'0px'}],{duration:650,iterations:Infinity});
    ui.refresh();await mix.ready;await tick();
    mix.effect.setKeyframes([{translate:'0px'},{translate:'12px'}]);
    ui.refresh();ui.refresh();
    await tick();
    test(created.length===(partial?0:1),'Property change was not tracked exactly once');
    mix.effect.setKeyframes([{outlineOffset:'0px'},{outlineOffset:'0px'}]);
    ui.refresh();await tick();
    test(created.every(a=>a.playState==='idle'&&!a.effect),'Changed property retained a helper');
    mix.cancel();await tick();created.length=0;
    const card=await start(front);
    output.start=report();
    for(let i=0;i<6;i++)await tick();
    output.hold=report();
    card.pause();await card.ready;await tick();
    output.pause=report();
    card.play();ui.refresh();await card.ready;await tick();
    output.resume=report();
    const parent=front.parentElement,ref=front.nextSibling;
    front.remove();await tick();await tick();
    output.removed=report();
    card.cancel();
    parent.insertBefore(front,ref);ui.refresh();await tick();
    const ending=await start(front);
    ui.destroy();await tick();
    output.destroy=report();
    test(ending.playState==='running','Unmount cancelled app animation');
    ending.cancel();
  }finally{window.Animation=original}
  output.errors=hostErrors;
  return output;
}
const held=['finished','none'],free=['idle',null];
const tracked={text:[],start:[held],hold:[held],pause:[free],resume:[free,held],
  removed:[free,free],destroy:[free,free,free],errors:[]};
const fallback=Object.fromEntries(Object.keys(tracked).map(k=>[k,[]]));
try{
  for(const engine of (process.env.PW_ENGINE||'chromium,firefox,webkit').split(',')){
    const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
    try{
      for(const partial of [false,true]){
        const errors=[];
        const page=await browser.newPage({viewport:{width:512,height:384},reducedMotion:'no-preference'});
        page.on('pageerror',e=>errors.push(e.message));
        await layers(page,kit);
        await settle(page);
        const found=await page.evaluate(audit,partial);
        report.push({engine,browser:browser.version(),partial,errors,found});
        assert.deepEqual(errors,[]);
        assert.deepEqual(found,partial?fallback:tracked);
        await page.close();
        console.log(engine,partial?'partial':'supported','clean');
      }
    }finally{await browser.close()}
  }
}finally{writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'})}
