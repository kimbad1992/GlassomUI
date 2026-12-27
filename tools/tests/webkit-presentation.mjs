#!/usr/bin/env node
// node tools/tests/webkit-presentation.mjs <old-prism.html> <new-prism.html> <new-dir>
// A second screenshot alone cannot flush a discarded WebGL surface. Compare
// the visible state after input to the same state redrawn across two paints.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {settle} from './layers.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [baseline,candidate,output]=process.argv.slice(2);
mkdirSync(output);
const {webkit}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await webkit.launch();
const report={engine:browser.version(),cases:[],errors:[]};
const save=(path,bytes)=>writeFileSync(join(output,path),bytes,{flag:'wx'});
const states=[
  ['initial',async()=>{}],
  ['right',page=>page.locator('.pg-grip').press('Shift+ArrowRight')],
  ['left',page=>page.locator('.pg-grip').press('ArrowLeft')],
  ['reset',page=>page.locator('.pg-grip').press('Home')],
  ['dark',page=>page.locator('.pg-sun').press('End')],
  ['light',page=>page.locator('.pg-sun').press('Home')],
  ['options',page=>page.locator('.pg-nav button').nth(2).click()],
  ['first',page=>page.locator('.pg-nav button').first().click()],
];
async function run(mode,file,width,height,dpr,reference) {
  const tag=[mode,width,dpr].join('-');
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,
    reducedMotion:'reduce',locale:'ko-KR',timezoneId:'Asia/Seoul'});
  const html=readFileSync(file,'utf8');
  const hooks=html.match(/function paint\((?:bitmap)?\)\{/g);
  assert.equal(hooks?.length,1,'Expected one Home paint entry point');
  // Always rebuild the reference matte. On the original renderer a cache
  // hit can leave a discarded default buffer black before the overlay.
  const repeat=reference?'paint':'()=>{revision++;paint()}';
  save(tag+'.html',html.replace(hooks[0],'window.repeatGlassPaint='+repeat+';'+hooks[0]));
  page.on('pageerror',error=>report.errors.push([tag,error.message]));
  await page.clock.setFixedTime(new Date('2026-01-15T03:21:00Z'));
  await page.goto(pathToFileURL(resolve(output,tag+'.html')).href+'#home');
  await page.waitForSelector('#prism-glassom[data-ready][data-surface]:not([data-cpu])');
  const samples={};
  const snap=async()=>{
    await settle(page);
    return page.screenshot({type:'png',scale:'device',caret:'initial'});
  };
  const redraw=async()=>{
    await page.evaluate(()=>window.repeatGlassPaint());
    return snap();
  };
  for(const [name,act] of states){
    const id=tag+'-'+name;
    await act(page);
    const actual=await snap(),second=await redraw(),third=await redraw();
    // An old theme can persist for a second paint. Require two identical
    // reference draws and never retry the candidate's first presentation.
    const retry=!reference&&compare(second,third).pixels!==0;
    const expected=retry?await redraw():third;
    const diff=compare(actual,expected).pixels;
    const check=compare(retry?third:second,expected).pixels;
    const design=reference?compare(reference[name],actual).pixels:null;
    samples[name]=expected;
    save(id+'.png',actual);
    if(diff)save(id+'-redrawn.png',expected);
    const state=await page.evaluate(()=>{
      const gl=document.querySelector('.pg-art').getContext('webgl2');
      const rect=document.querySelector('.pg-deck').getBoundingClientRect();
      return {retained:gl.getContextAttributes().preserveDrawingBuffer,glError:gl.getError(),
        left:rect.x,top:rect.y};
    });
    console.log(id,diff,check,design,state.retained,state.left);
    report.cases.push({id,mode,diff,check,design,retry,...state});
  }
  await page.close();
  return samples;
}
try{
  for(const size of [[1280,800,1],[390,844,2],[901,620,1.25]]){
    const reference=await run('before',baseline,...size);
    await run('after',candidate,...size,reference);
  }
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>!c.glError&&c.check===0&&
    (c.mode==='before'||(c.retained&&c.diff===0&&c.design===0))),'WebKit has stale or changed frames');
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
