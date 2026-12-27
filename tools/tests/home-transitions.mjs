#!/usr/bin/env node
// node tools/tests/home-transitions.mjs <before.html> <after.html> <new-dir>
// Compare WebGL fills at equal progress through Home transitions. The clock
// controls this diagnostic only. CSS and real motion are tested separately.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';

const [before,after,output]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
const full=engine==='chromium'&&process.env.FULL_RASTER==='1';
const args=full?['--force-color-profile=srgb','--disable-gpu-compositing','--disable-accelerated-2d-canvas',
  '--disable-gpu-rasterization','--disable-partial-raster','--disable-partial-swap']:[];
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
mkdirSync(output);
const report={engine,full,args,browser:browser.version(),cases:[],errors:[]};

async function inspect(){
  await document.fonts.ready;
  for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);
  if(document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)throw Error('Inactive scene');
  const frames=[],tick=new Map();
  let time=1000,serial=0;
  window.requestAnimationFrame=cb=>{tick.set(++serial,cb);return serial};
  window.cancelAnimationFrame=id=>tick.delete(id);
  performance.now=()=>time;
  const buffer=new Uint8Array(document.querySelector('.pg-art').width*document.querySelector('.pg-art').height*4);
  function save(step){
    const surface=[...document.querySelectorAll('.pg-art')].find(c=>getComputedStyle(c).visibility!=='hidden');
    const gl=surface.getContext('webgl2');
    if(buffer.length!==surface.width*surface.height*4)throw Error('Unexpected viewport');
    gl.readPixels(0,0,surface.width,surface.height,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Invalid framebuffer');
    // SubtleCrypto copies the supplied bytes at invocation. Reuse the scratch array.
    const timeAtSaving=time;
    const result=crypto.subtle.digest('SHA-256',buffer);
    frames.push(result.then(bytes=>({time:timeAtSaving,step,digest:[...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('')})));
  }
  const click=s=>document.querySelector(s).click();
  const press=(s,key)=>document.querySelector(s).dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key}));
  function advance(step,times){
    for(const delta of times){
      time+=delta;
      const ready=[...tick.values()];
      tick.clear();
      if(!ready.length)throw Error(step+' unexpectedly stopped');
      for(const cb of ready)cb(time);
      save(step);
    }
  }
  const around=(step,s,list)=>{click(s);save(step+'-start');advance(step,list)};
  const sun=(name,key,list)=>{press('.pg-sun',key);save(name+'-start');advance(name,list)};
  const shift=(name,key)=>{press('.pg-grip',key);advance(name,[16])};
  shift('move','ArrowRight');shift('move','ArrowDown');
  sun('night','End',[16,38,120,80,117,180,150,128]);
  shift('move-night','ArrowLeft');
  sun('day','Home',[15,105,175]);
  sun('reverse','End',[20,75,90,164]);
  sun('day','Home',[50,50,90,128,277,244]);
  around('sheet','.pg-summary',[16,74,104,96,78]);
  around('close','.pg-close',[17,85,63,99]);
  shift('after-sheet','ArrowUp');
  for(const tab of ['devices','home','appearance','home','study','home'])
    around(tab,'[data-go='+tab+']',[32,54,88,72,106,80]);
  shift('final','ArrowDown');
  const surface=document.querySelector('.pg-art');
  const gl=surface.getContext('webgl2');
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  return {frames:await Promise.all(frames),renderer,surfaces:document.querySelectorAll('.pg-art').length};
}
async function sample(input,width,height,dpr){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,locale:'ko-KR',reducedMotion:'no-preference'});
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(pathToFileURL(resolve(input)).href+'#home');
  await page.waitForSelector('#prism-glassom[data-ready][data-surface]');
  const list=await page.evaluate(inspect);
  await page.close();
  return list;
}
try {
  for(const [width,height,dpr] of [[1280,800,1],[820,800,1.25],[393,740,2.625]]){
    const {frames:prior,...meta}=await sample(before,width,height,dpr);
    const {frames:next,...other}=await sample(after,width,height,dpr);
    assert.deepEqual(meta,other);
    const changes=prior.flatMap((t,i)=>t.digest===next[i]?.digest?[]:[i]);
    const distinct=new Set(prior.map(t=>t.digest)).size;
    report.cases.push({width,height,dpr,...meta,prior,next,changes,distinct});
    console.log(width,prior.length,distinct,changes.length,meta.surfaces,meta.renderer);
    assert.ok(distinct>prior.length*.65);
    assert.equal(prior.length,83);
    assert.deepEqual(prior.map(t=>[t.step,t.time]),next.map(t=>[t.step,t.time]));
  }
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.changes.length===0),'Control transition mismatch');
}finally{
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
  await browser.close();
}
