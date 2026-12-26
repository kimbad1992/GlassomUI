#!/usr/bin/env node
// Compare full host composites and the actual floating-layer bitmaps.
// node tools/tests/dock-cache.mjs <reference-kit> <candidate-kit> <new-dir>
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle} from './layers.mjs';

const [reference,candidate,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','webkit','firefox'].includes(engine));
const args=['--disable-gpu-compositing','--disable-accelerated-2d-canvas',
  '--disable-gpu-rasterization','--force-color-profile=srgb'];
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
mkdirSync(out);
const report={browser:browser.version(),engine,cases:[],groups:[],errors:[]};
const save=(name,value)=>writeFileSync(join(out,name),value,{flag:'wx'});
const offsets=[0,.125,.25,.375,.5,.625,.75,.875,1,1.125,1.25,1.375,1.5,1.625,1.75,1.875,2,-.25,-.125,0];
const actions=[...offsets,'scale','offset','color','border','veil','clip','reset','toggle','scroll','reverse'];
function instrument(){
  window.copies=0;
  const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage;
  proto.drawImage=function(from,...args){
    if(this.canvas.matches?.('.xg-wash')&&from.matches?.('.xg-surface'))window.copies++;
    return draw.call(this,from,...args);
  };
}
async function step(action){
  window.copies=0;
  switch(action){
    case 'scale':front.style.transform='scale(.9325)';break;
    case 'offset':front.style.translate='-4.375px 1.5px';break;
    case 'color':ui.update({theme:'light'});break;
    case 'border':front.style.borderRadius='42px';break;
    case 'veil':ui.update({opacity:85});break;
    case 'clip':front.style.translate='-218.25px -23.875px';break;
    case 'reset':front.style.transform='';front.style.translate='0 0';break;
    case 'toggle':front.querySelector('button')?.setAttribute('aria-checked','false');break;
    case 'scroll':{const box=front.querySelector('.content');if(box)box.scrollTop=19;break}
    case 'reverse':front.style.translate='-18.25px 6.875px';break;
    default:front.style.translate=action+'px 0';
  }
  if(typeof action!=='number')ui.render();
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
}
function sample(){
  const el=front.querySelector('.xg-wash');
  if(!el?.hasAttribute('data-xg-painted'))throw Error('Unpainted sheet');
  const {left,top,width,height}=el.getBoundingClientRect();
  return {copies,box:[left,top,width,height],bitmap:el.toDataURL().split(',')[1]};
}
async function test(style,controls,dpr){
  const group=[style,controls?'controls':'plain',dpr].join('-');
  const pages=[];
  for(const kit of [reference,candidate]){
    const page=await browser.newPage({viewport:{width:520,height:400},deviceScaleFactor:dpr,
      locale:'ko-KR',reducedMotion:'reduce'});
    pages.push(page);
    page.on('pageerror',e=>report.errors.push([group,e.message]));
    await page.evaluate(instrument);
    await layers(page,kit,{style,sheet:true,controls});
    // Fractional geometry exposes differences between client width,
    // physical width and scaled positions used for actual optical samples.
    await page.evaluate(()=>Object.assign(front.style,{left:'158.25px',top:'112.375px',
      width:'265.5px',height:'180.25px'}));
    await settle(page);
    assert.deepEqual(await page.evaluate(()=>[ui.engine,ui.style]),['webgl2',style]);
  }
  const copies=[0,0];
  let origin;
  for(const [i,action] of actions.entries()){
    const id=group+'-'+i;
    await Promise.all(pages.map(p=>p.evaluate(step,action)));
    // A live theme or switch transition runs on each page's own timeline.
    // Compare their completed states. Read every translation immediately.
    if(typeof action!=='number')await Promise.all(pages.map(settle));
    const states=await Promise.all(pages.map(p=>p.evaluate(sample)));
    assert.deepEqual(states[0].box,states[1].box);
    if(typeof action==='number'){
      if(!i)origin=states[0].box[0];
      assert.ok(Math.abs(states[0].box[0]-origin-action)<1/64,'Sheet did not move');
    }
    if(i<offsets.length)states.forEach((s,j)=>copies[j]+=s.copies);
    function diff(label,[a,b]){
      const {diff,...match}=compare(a,b,true);
      if(match.status!=='pass'){
        console.error(id,label,match.pixels);
        save(id+'-'+label+'-before.png',a);save(id+'-'+label+'-after.png',b);
        if(diff)save(id+'-'+label+'-diff.png',diff);
      }
      return match;
    }
    const layer=diff('layer',states.map(s=>Buffer.from(s.bitmap,'base64')));
    const screen=diff('screen',await Promise.all(pages.map(p=>p.screenshot({scale:'device',caret:'initial'}))));
    report.cases.push({id,action,layer,screen,copies:states.map(s=>s.copies)});
  }
  for(const page of pages){await page.evaluate(()=>ui.destroy());await page.close()}
  report.groups.push({group,copies});
  console.log(group,report.cases.length,'copies',...copies);
  assert.ok(copies[0]>0&&copies[1]>0);
  if(!controls)assert.ok(copies[1]<copies[0],'No copies were saved for '+group);
}
try{
  for(const dpr of (process.env.DPR||'1,1.25,2.625').split(',').map(Number))
    for(const style of ['prism','dew'])
      for(const controls of [false,true])await test(style,controls,dpr);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.layer.status==='pass'&&c.screen.status==='pass'));
}finally{
  save('report.json',JSON.stringify(report,null,2));await browser.close();
}
