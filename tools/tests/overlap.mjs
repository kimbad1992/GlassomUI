#!/usr/bin/env node
// node tools/tests/overlap.mjs <skill-dir> <new-dir> [reference-dir]
// Compare the untouched result of each host mutation with the same DOM
// freshly mounted. Preserve both to distinguish stale state from a new design.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle,renderers,rendererLabel} from './layers.mjs';
import {curves} from './dew-boundary.mjs';

const [kit,output,reference]=process.argv.slice(2);
mkdirSync(output);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const args=engine==='chromium'?
  ['--disable-gpu-compositing','--disable-accelerated-2d-canvas','--disable-gpu-rasterization','--force-color-profile=srgb']:[];
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
const mode=process.env.STACK||'0';
assert.ok(['0','1','aligned','near'].includes(mode),'Expected STACK=0, 1, aligned or near');
const dense=mode==='aligned'||mode==='near';
const report={engine,browser:browser.version(),args,mode,errors:[],cases:[]};
const compareTactile=reference&&JSON.parse(readFileSync(join(reference,'report.json'),'utf8'))
  .cases.some(c=>c.id.startsWith('tactile-'));
const save=(file,content)=>writeFileSync(join(output,file),content,{flag:'wx'});

async function exercise(style,cpu,sheet,dpr) {
  const settings={viewport:{width:520,height:400},deviceScaleFactor:dpr,
    reducedMotion:'reduce',locale:'ko-KR'};
  const page=await browser.newPage(settings);
  const group=[rendererLabel(style,cpu),sheet?'sheet':'cards',dpr].join('-');
  page.on('pageerror',e=>report.errors.push([group,e.message]));
  await layers(page,kit,{style,cpu,sheet,aligned:dense});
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
  if(mode!=='0'){
    for(const key of Object.keys(changes))delete changes[key];
    const prefix=dense?'stack-'+mode+'-':'stack-';
    for(let i=0;i<12;i++)changes[prefix+i]=(target=page)=>target.evaluate(({i,mode})=>{
      const u=[0,1,2,3,4,-1,-2,1,0,-3,3,0][i];
      if(mode==='1'){
        firstCard.style.translate=13.75*u+'px '+8.5*u+'px';
        middle.style.translate=7.5*u+'px '+(-12.25*u)+'px';
        front.style.translate=(-19.25*u)+'px '+3.5*u+'px';
      }else{
        firstCard.hidden=i<3;
        const gap=mode==='aligned'?0:[.125,.25,.5,1,2.5,4,-.125,-2,-1,3.25,.5,.25][i];
        for(const [j,el] of [front,middle,firstCard].entries()){
          const x=-29.5*u-gap*j,y=-21.75*u+gap*j*.625;
          el.style.translate=x+'px '+y+'px';
        }
      }
      if(i===4)host.insertBefore(middle,firstCard);
      if(i===6)host.insertBefore(firstCard,middle);
      middle.hidden=i===7;
      if(i===9)front.querySelector('button').setAttribute('aria-checked','false');
      if(i===11)front.querySelector('button').setAttribute('aria-checked','true');
    },{i,mode});
  }
  await settle(page);
  const snap=async()=>page.screenshot({type:'png',scale:'device',caret:'initial'});
  for(const [name,change] of Object.entries(changes)){
    const id=group+'-'+name;
    const control=page.locator('.top button');
    const prior=await control.getAttribute('aria-checked');
    if(name.startsWith('stack-'))await change();
    else await page.evaluate(change);
    await settle(page);
    const actual=await snap();
    assert.equal(actual.readUInt32BE(16),520*dpr);
    const inspect=()=>page.evaluate(()=>({
      requested:cfg.style,style:ui.style,engine:ui.engine,render:host.dataset.xgRender,
      surfaces:host.querySelectorAll('.xg-surface').length,
      live:host.querySelectorAll('[data-xg-live]').length,
      painted:host.querySelectorAll('.xg-wash[data-xg-painted]').length,
      knobs:host.querySelectorAll('.xg-knob').length,
      scroll:front.querySelector('.content').scrollTop
    }));
    const current=await inspect();
    assert.equal(current.engine,cpu?'canvas2d':'webgl2');
    assert.equal(current.style,current.requested);
    assert.equal(current.render,'lens');
    assert.equal(current.surfaces,1);assert.equal(current.knobs,1);
    if(name==='scroll')assert.equal(current.scroll,36);
    let rects;
    if(dense){
      // Fractional translations can affect subtraction of the rectangle's
      // floating point edges, even when the CSS dimensions are identical.
      // Preserve the raw bounds, check layout and scale separately from
      // position and keep the full image comparison exact.
      rects=await page.evaluate(()=>[front,middle,firstCard].filter(el=>!el.hidden)
        .map(el=>{
          const {x,y,width,height}=el.getBoundingClientRect();
          const css=getComputedStyle(el);
          const layout=[css.width,css.height,css.boxSizing,css.transform,css.scale];
          return {x,y,width,height,layout};
        }));
      const step=Number(name.split('-').at(-1));
      assert.equal(rects.length,step<3||step===7?2:3);
      const [top]=rects;
      for(const r of rects.slice(1)){
        assert.ok(r.width>0&&r.height>0);
        assert.deepEqual(r.layout,top.layout);
        assert.equal(r.x===top.x&&r.y===top.y,mode==='aligned');
        assert.ok(Math.max(Math.abs(r.x-top.x),Math.abs(r.y-top.y))<=8);
      }
    }
    const checked=await control.getAttribute('aria-checked');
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
    // Preserve the cold comparison. Blink can quantize a translucent CSS
    // background differently after a color transition, even once finished.
    // Independently replay the same toggle at the destination coordinates.
    // Never mask pixels or tolerate a channel delta in the replay.
    let replay,rest;
    if(checked!==prior)rest=test('rest',fresh,actual);
    if(name.startsWith('stack-')&&checked!==prior){
      const copy=await browser.newPage(settings);
      copy.on('pageerror',e=>report.errors.push([id,e.message]));
      try{
        await layers(copy,kit,{style,cpu,sheet,aligned:dense});
        if(dense){
          // A switch and its pane change in the same task. Start the
          // independent replay at the previous pose with that switch state.
          const step=Number(name.split('-').at(-1));
          await changes['stack-'+mode+'-'+(step-1)](copy);
          await copy.evaluate(prior=>{
            ui.destroy();
            front.querySelector('button').setAttribute('aria-checked',prior);
            attach();
          },prior);
          await settle(copy);
          await change(copy);
        }else{
          const positions=await page.evaluate(()=>[firstCard,middle,front].map(el=>el.style.translate));
          await copy.evaluate(({positions,prior})=>{
            [firstCard,middle,front].forEach((el,i)=>el.style.translate=positions[i]);
            front.querySelector('button').setAttribute('aria-checked',prior);
          },{positions,prior});
          await settle(copy);
          await copy.locator('.top button').evaluate((el,v)=>el.setAttribute('aria-checked',v),checked);
        }
        await settle(copy);
        assert.equal(await copy.locator('.top button').getAttribute('aria-checked'),checked);
        replay=await copy.screenshot({type:'png',scale:'device',caret:'initial'});
        save(id+'-replayed.png',replay);
        if(rest.status==='fail')console.log(id,'cold vs toggled',rest.pixels,rest.maxDelta);
      }finally{await copy.close()}
    }
    const update=test('update',replay||fresh,actual);
    const design=reference&&(style!=='tactile'||compareTactile)?test('design',readFileSync(join(reference,id+'-fresh.png')),fresh):null;
    const state=JSON.stringify(current)===JSON.stringify(clean);
    const ok=state&&update.status==='pass'&&(!design||design.status==='pass');
    report.cases.push({id,ok,current,clean,update,rest,design,rects,geometry:await page.evaluate(curves)});
    if(!ok)console.log(id,update.pixels,design?.pixels,state?'':'state differs');
  }
  await page.evaluate(()=>ui.destroy());
  assert.equal(await page.locator('[data-xg-root],[data-xg-own],.xg-surface').count(),0);
  console.log(group,report.cases.length);
  await page.close();
}

try{
  for(const dpr of (process.env.DPR||'1,1.25').split(',').map(Number))
    for(const [style,cpu] of renderers){
      // A 4.1.0 reference has no Tactile. Always run its cold/warm comparison.
      for(const sheet of [false,true])await exercise(style,cpu,sheet,dpr);
    }
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.ok),'Layer state or pixels changed');
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
