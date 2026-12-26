#!/usr/bin/env node
// node tools/tests/overlap.mjs <skill-dir> <new-dir> [reference-dir]
// Compare the untouched result of each host mutation with the same DOM
// freshly mounted. Preserve both to distinguish stale state from a new design.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle} from './layers.mjs';
import {curves} from './dew-boundary.mjs';

const [kit,output,reference]=process.argv.slice(2);
mkdirSync(output);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const args=['--disable-gpu-compositing','--disable-accelerated-2d-canvas','--disable-gpu-rasterization','--force-color-profile=srgb'];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
const report={browser:browser.version(),args,errors:[],cases:[]};
const save=(file,content)=>writeFileSync(join(output,file),content,{flag:'wx'});

async function exercise(style,cpu,sheet,dpr) {
  const page=await browser.newPage({viewport:{width:520,height:400},deviceScaleFactor:dpr,
    reducedMotion:'reduce',locale:'ko-KR'});
  const group=[cpu?'canvas2d':style,sheet?'sheet':'cards',dpr].join('-');
  page.on('pageerror',e=>report.errors.push([group,e.message]));
  await layers(page,kit,{style,cpu,sheet});
  const changes={
    single:()=>{firstCard.hidden=true;middle.hidden=true},
    double:()=>middle.hidden=false,
    triple:()=>firstCard.hidden=false,
    slide:()=>front.style.translate='-51px -30px',
    reverse:()=>front.style.translate='18px 16px',
    scroll:()=>front.querySelector('.content').scrollTop=36,
    toggle:()=>front.querySelector('button').setAttribute('aria-checked','false'),
    invisible:()=>front.style.visibility='hidden',
    visible:()=>{front.style.visibility='';front.style.translate=''},
    reorder:()=>host.append(firstCard),
    restore:()=>host.insertBefore(firstCard,middle),
    detach:()=>middle.remove(),
    reattach:()=>host.insertBefore(middle,front),
    nest:()=>{
      const inner=document.createElement('div');
      inner.className='inside';inner.dataset.xgPane='';
      inner.innerHTML='<div class="inside" data-xg-pane>알림</div>';
      firstCard.append(inner);
    },
    size:()=>{front.style.width='49%';middle.style.borderRadius='18px'},
    light:()=>ui.update({theme:cfg.theme='light'}),
    opaque:()=>ui.update({opacity:cfg.opacity=100}),
    clear:()=>ui.update({opacity:cfg.opacity=0}),
    moveOff:()=>front.style.translate='-260px 170px',
    back:()=>{front.style.translate='';ui.update({opacity:cfg.opacity=50})}
  };
  if(!cpu)changes.style=()=>ui.update({style:cfg.style=cfg.style==='prism'?'dew':'prism'});
  if(sheet)changes.layer=()=>{front.dataset.xgLayer='clear'};
  await settle(page);
  const snap=async()=>page.screenshot({type:'png',scale:'device',caret:'initial'});
  for(const [name,change] of Object.entries(changes)){
    const id=group+'-'+name;
    await page.evaluate(change);
    await settle(page);
    const actual=await snap();
    assert.equal(actual.readUInt32BE(16),520*dpr);
    const inspect=()=>page.evaluate(()=>({
      style:ui.style,engine:ui.engine,render:host.dataset.xgRender,
      surfaces:host.querySelectorAll('.xg-surface').length,
      live:host.querySelectorAll('[data-xg-live]').length,
      painted:host.querySelectorAll('.xg-wash[data-xg-painted]').length,
      knobs:host.querySelectorAll('.xg-knob').length,
      scroll:front.querySelector('.content').scrollTop
    }));
    const current=await inspect();
    assert.equal(current.engine,cpu?'canvas2d':'webgl2');
    assert.equal(current.render,'lens');
    assert.equal(current.surfaces,1);assert.equal(current.knobs,1);
    if(name==='scroll')assert.equal(current.scroll,36);
    await page.evaluate(()=>{ui.destroy();attach()});
    await settle(page);
    const fresh=await snap(), clean=await inspect();
    save(id+'-fresh.png',fresh);
    const test=(kind,a,b)=>{
      const {diff,...result}=compare(a,b,true);
      if(result.status!=='pass'){
        save(id+'-'+kind+'.png',b);
        if(diff)save(id+'-'+kind+'-diff.png',diff);
      }
      return result;
    };
    const update=test('update',fresh,actual);
    const design=reference?test('design',readFileSync(join(reference,id+'-fresh.png')),fresh):null;
    const state=JSON.stringify(current)===JSON.stringify(clean);
    const ok=state&&update.status==='pass'&&(!design||design.status==='pass');
    report.cases.push({id,ok,current,clean,update,design,geometry:await page.evaluate(curves)});
    if(!ok)console.log(id,update.pixels,design?.pixels,state?'':'state differs');
  }
  await page.evaluate(()=>ui.destroy());
  assert.equal(await page.locator('[data-xg-root],[data-xg-own],.xg-surface').count(),0);
  console.log(group,report.cases.length);
  await page.close();
}
try{
  for(const dpr of (process.env.DPR||'1,1.25').split(',').map(Number))
    for(const [style,cpu] of [['prism',false],['dew',false],['prism',true]])
      for(const sheet of [false,true])await exercise(style,cpu,sheet,dpr);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.ok),'Layer state or pixels changed');
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
