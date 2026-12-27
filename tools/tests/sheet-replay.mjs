#!/usr/bin/env node
// Compare the actual unscaled sheet bitmaps. Then replay only the original
// bitmap in a test page. Every other pixel must match the original screenshot.
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boundary} from './dew-boundary.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [original,candidate,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const source=JSON.parse(readFileSync(join(candidate,'report.json')));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:source.args});
const report={};
const hash=b=>createHash('sha256').update(b).digest('hex');
mkdirSync(out);
async function exercise(dir,app,width,height,dpr,previous={}){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,locale:'ko-KR',
    timezoneId:'Asia/Seoul',reducedMotion:'reduce',serviceWorkers:'block'});
  await page.clock.setFixedTime(new Date('2026-01-15T03:21:00Z'));
  await page.goto(pathToFileURL(join(dir,app+'.html')).href);
  await page.waitForSelector('[data-xg-render=lens][data-xg-background=photo]');
  const wait=()=>page.evaluate(async()=>{
    await document.fonts.ready;
    for(let i=0;i<5;i++)await new Promise(r=>requestAnimationFrame(r));
    await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime<Infinity).map(a=>a.finished));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  await wait();
  const click=sel=>page.locator(sel).first().evaluate(el=>el.click());
  const snap=()=>page.screenshot({type:'png',caret:'initial',scale:'device'});
  const change=async n=>{
    await page.locator('#sheet-haze').evaluate((el,value)=>{
      el.valueAsNumber=value;
      el.dispatchEvent(new Event('input',{bubbles:true}));
    },n);
    await page.waitForTimeout(220);
  };
  // Match the exact preceding slider values and captures in screens.mjs.
  await wait();await snap();
  if(app==='demo'){
    await click('#settings');
    await wait();await snap();
    await click('[data-style=prism]');
    for(const value of [0,50,100]){await change(value);await wait();await snap()}
  }else{
    await click('#cat-theme');
    await wait();await snap();
  }
  await click('[data-style=dew]');
  if(app==='catalog')await click('#cat-sheet-open');
  const all={};
  for(const n of app==='demo'?[0,50,100]:[null]){
    if(n!==null)await change(n);
    await wait();
    const id=[app,width,height,dpr,'gpu',n===null?'nested':'dew'+n].join('-');
    const screen=await snap(),expected=readFileSync(join(dir,id+'.png'));
    const repeated=compare(expected,screen,true);
    if(repeated.diff)writeFileSync(join(out,id+'-state-diff.png'),repeated.diff);
    assert.equal(repeated.pixels,0,id+' did not reproduce');
    const wash=page.locator('dialog[open] > canvas.xg-wash[data-xg-painted]');
    const capture=await wash.evaluate(c=>{
      const el=c.parentElement,w=el.clientWidth,h=el.clientHeight,css=getComputedStyle(el);
      const radius=Math.min(w/2,h/2,Math.max(parseFloat(css.borderTopLeftRadius),parseFloat(css.borderBottomLeftRadius)));
      const pixel=Math.max(w/c.width,h/c.height),arcs=[];
      for(const x of [-1,1])for(const y of [-1,1])arcs.push({x,y,radius,pixel,cx:x<0?radius:w-radius,cy:y<0?radius:h-radius});
      return {raw:c.toDataURL().split(',')[1],geom:{arcs,viewport:[w,h],dpr:devicePixelRatio}};
    });
    const raw=Buffer.from(capture.raw,'base64'),geom=capture.geom;
    all[id]={raw,screen,geom};
    const prev=previous[id];
    if(!prev)continue;
    assert.deepEqual(geom,prev.geom);
    const {diff,...material}=boundary(prev.raw,raw,geom,true);
    for(const [label,buf] of Object.entries({diff,before:prev.raw,after:raw}))
      if(buf)writeFileSync(join(out,id+'-'+label+'.png'),buf);
    // Draw through an opaque 2D surface, exactly like the original wash.
    const replace=data=>wash.evaluate(async(c,data)=>{
      const image=new Image();
      image.src='data:image/png;base64,'+data;
      await image.decode();
      c.getContext('2d').drawImage(image,0,0);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    },data.toString('base64'));
    await replace(prev.raw);
    const replay=await snap();
    const {diff:replayDiff,...restored}=compare(prev.screen,replay,true);
    if(replayDiff)writeFileSync(join(out,id+'-unexplained.png'),replayDiff);
    report[id]={before:hash(prev.screen),after:hash(screen),material,restored};
    console.log(id,material.pixels,material.outside,restored.pixels);
    await replace(raw);
  }
  await page.close();
  return all;
}
try{
  const dims=source.captures.filter(c=>!c.run&&c.geometry.arcs.some(a=>a.layer))
    .map(c=>[c.id.split('-')[0],...c.geometry.viewport,c.dpr]);
  for(const args of new Map(dims.map(v=>[v.join(),v])).values())
    await exercise(candidate,...args,await exercise(original,...args));
  assert.ok(dims.length>0&&Object.keys(report).length===dims.length);
  assert.ok(Object.values(report).every(r=>r.material.outside===0&&r.restored.pixels===0));
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
