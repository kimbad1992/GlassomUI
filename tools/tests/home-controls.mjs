#!/usr/bin/env node
// node tools/tests/home-controls.mjs <before.html> <after.html> <new-dir>
// The visible output must be unchanged. Check that an actual card move
// reaches the screen even when the fixed sun and navigation are reused.
import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {settle} from './layers.mjs';

const [before,after,output]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium',motion=process.env.TRANSITIONS==='1';
const args=engine==='chromium'?['--force-color-profile=srgb','--disable-gpu-compositing',
  '--disable-accelerated-2d-canvas','--disable-gpu-rasterization','--disable-partial-raster','--disable-partial-swap']:[];
mkdirSync(output);
const save=(path,data)=>writeFileSync(join(output,path),data,{flag:'wx'});
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
const report={engine,motion,browser:browser.version(),args,cases:[],errors:[]};

function profile(){
  const proto=WebGL2RenderingContext.prototype,get=proto.getUniformLocation,put=proto.uniform1i;
  const names=new WeakSet(),overlay=new WeakSet();
  const counts=window.counts={sun:0,nav:0,overlays:0,copies:0,blits:0};
  proto.getUniformLocation=function(program,name){
    const loc=get.call(this,program,name);
    if(loc&&name==='task'){names.add(loc);overlay.add(program);}
    return loc;
  };
  proto.uniform1i=function(loc,id){
    if(names.has(loc)){
      if(id===1)counts.sun++;
      if(id===2)counts.nav++;
    }
    return put.call(this,loc,id);
  };
  const use=proto.useProgram;
  proto.useProgram=function(program){
    if(overlay.has(program))counts.overlays++;
    return use.call(this,program);
  };
  const blit=proto.blitFramebuffer;
  proto.blitFramebuffer=function(...args){
    if(this.getParameter(this.DRAW_FRAMEBUFFER_BINDING))counts.copies++;else counts.blits++;
    return blit.apply(this,args);
  };
}

async function snapshot(page){
  await settle(page);
  const state=await page.evaluate(()=>{
    const surface=[...document.querySelectorAll('.pg-art')].find(c=>getComputedStyle(c).visibility!=='hidden');
    const gl=surface?.getContext('webgl2');
    const error=gl?.getError();
    if(!gl||error!==gl.NO_ERROR||gl.isContextLost())
      throw Error('Invalid WebGL surface '+JSON.stringify({error,counts:window.counts,surface:!!surface,gl:!!gl,lost:gl?.isContextLost()}));
    const deck=document.querySelector('.pg-deck');
    const {x,y,width,height}=deck.getBoundingClientRect();
    const active=document.activeElement;
    return {box:[x,y,width,height],mode:deck.dataset.mode,counts:{...window.counts},
      paired:document.querySelectorAll('.pg-art').length>1,
      focus:active?.id||active?.className||active?.tagName,focusVisible:active?.matches(':focus-visible')};
  });
  return {...state,png:await page.screenshot()};
}

const grip=key=>page=>page.locator('.pg-grip').press(key);
const click=s=>page=>page.locator(s).click();
const home=click('[data-go=home]');
const press=(s,k)=>page=>page.locator(s).press(k);
const steps=[
  ['initial',async()=>{}],
  ['right',grip('Shift+ArrowRight')],
  ['down',grip('ArrowDown')],
  ['back',grip('ArrowLeft')],
  ['origin',grip('Home')],
  ['night',press('.pg-sun','End')],
  ['night-right',grip('ArrowRight')],
  ['night-back',grip('Home')],
  ['popup',click('.pg-summary')],
  ['close',click('.pg-close')],
  ['day',press('.pg-sun','Home')],
  ['devices',click('[data-go=devices]')],
  ['home',home],
  ['appearance',click('[data-go=appearance]')],
  ['opaque',press('#pg-val','End')],
  ['new-photo',async page=>{
    await page.locator('.pg-scenes button').nth(1).click();
    await page.waitForFunction(()=>document.querySelector('.pg-name').textContent==='설산');
  }],
  ['new-home',home],
  ['photo-down',grip('ArrowDown')],
  ['study',click('[data-go=study]')],
  ['last',home]
];

async function check(width,height,dpr){
  const baseline=[],tests=[];
  const resize=page=>page.setViewportSize({width:width-17,height:height+13});
  const restore=page=>page.setViewportSize({width,height});
  const actions=[...steps,['resize',resize],['restore',restore],['moved',grip('ArrowDown')]];
  report.cases.push({width,height,dpr,tests});
  // Firefox gives the focus ring to the foreground tab. Run one complete
  // sequence at a time so both captures include the same keyboard focus.
  for(const [index,html] of [before,after].entries()){
    const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,locale:'ko-KR',reducedMotion:motion?'no-preference':'reduce'});
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>report.errors.push(e.message));
    p.on('console',msg=>{if(/INVALID_|GL_INVALID|glError|texture.*format/i.test(msg.text()))console.log(html===before?'before':'after',msg.text().slice(0,300))});
    await p.addInitScript(profile);
    await p.goto(pathToFileURL(resolve(html)).href+'#home');
    await p.waitForSelector('#prism-glassom[data-ready][data-surface]');
    for(const [name,step] of actions){
      await step(p);await p.mouse.move(1,1);
      // Wait out the 780 ms solar sweep and 392 ms tab animation in
      // real time. Only held states enter the pixel comparison.
      if(motion&&!['right','down','back','origin','night-right','night-back','photo-down','moved'].includes(name))
        await p.waitForTimeout(name==='day'||name==='night'?900:500);
      const frame=await snapshot(p);
      if(!index){baseline.push(frame);continue}
      const {png:reference,...prior}=baseline.shift(),{png,...next}=frame;
      const {diff,...result}=compare(reference,png,true);
      tests.push({name,prior,next,result});
      if(result.status!=='pass'){
        const id=[width,dpr,name].join('-');
        save(id+'-before.png',reference);save(id+'-after.png',png);
        if(diff)save(id+'-diff.png',diff);
      }
    }
    await p.close();
  }
  for(const {prior,next} of tests){
    assert.equal(prior.mode,next.mode);
    assert.equal(prior.paired,next.paired);
    assert.deepEqual(prior.box,next.box);
    assert.equal(prior.focus,next.focus);
    assert.equal(prior.focusVisible,next.focusVisible);
  }
  const first=tests[0],last=tests[4];
  assert.notDeepEqual(first.next.box,tests[1].next.box);
  assert.ok(last.next.counts.blits>first.next.counts.blits);
  const used=side=>key=>last[side].counts[key]-first[side].counts[key];
  const beforeMove=used('prior'),afterMove=used('next');
  assert.ok(beforeMove('sun')>0&&beforeMove('nav')>0);
  if(first.next.paired){
    assert.equal(last.next.counts.copies,0);
    for(const k of ['sun','nav','overlays'])assert.equal(afterMove(k),beforeMove(k));
  }else{
    assert.ok(first.next.counts.copies>=2);
    for(const k of ['sun','nav','overlays'])assert.equal(afterMove(k),0);
  }
  console.log(width,dpr,tests.length,tests.filter(t=>t.result.pixels!==0).length);
}
try{
  for(const size of [[1280,800,1],[820,800,1.25],[393,740,2.625]])await check(...size);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.tests.every(t=>t.result.status==='pass')),'Control pixels changed');
}finally{save('report.json',JSON.stringify(report,null,2));await browser.close()}
