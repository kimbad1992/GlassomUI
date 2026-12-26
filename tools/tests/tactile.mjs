#!/usr/bin/env node
// node tools/tests/tactile.mjs <offline Tactile HTML> [--measure]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {auditRoots} from '../../skills/glassomui/scripts/verify/ui.mjs';

const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path=process.argv[2];
assert(path,'Supply an export.py tactile HTML');
const measure=process.argv.includes('--measure');
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||undefined,
  args:process.env.CHROMIUM_PATH?['--enable-gpu']:['--enable-unsafe-swiftshader']
});
const errors=[];
const settle=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));

async function open(width,height,{scale=1,cpu=false,reduce=false}={}){
  const p=await browser.newPage({locale:'ko-KR',viewport:{width,height},deviceScaleFactor:scale,
    reducedMotion:reduce?'reduce':'no-preference',isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,route=>{errors.push('Network request during offline run');return route.abort()});
  await p.addInitScript(cpu=>{
    addEventListener('xg-error',e=>{throw e.detail},true);
    if(cpu){
      const context=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:context.call(this,type,...args);
      };
    }
    // Estimate only live 2D WebGL texture storage. Framebuffers, canvas and decoded photos are separate.
    const textures=new Map(),proto=WebGL2RenderingContext.prototype;
    const {texStorage2D,deleteTexture}=proto;
    proto.texStorage2D=function(target,levels,format,w,h){
      const bytes=(format===this.R8?1:4)*w*h*(1-.25**levels)/.75;
      textures.set(this.getParameter(this.TEXTURE_BINDING_2D),{bytes,canvas:this.canvas});
      return texStorage2D.apply(this,arguments);
    };
    proto.deleteTexture=function(t){textures.delete(t);return deleteTexture.call(this,t)};
    window.storage=root=>{
      const canvas=document.querySelector(root+' > canvas.xg-surface');
      return [...textures.values()].reduce((sum,t)=>sum+(t.canvas===canvas?t.bytes:0),0);
    };
  },cpu);
  await p.goto(pathToFileURL(resolve(path)).href);
  await p.evaluate(()=>document.fonts.ready);
  await settle(p);
  assert.equal(await p.getAttribute('#desk','data-xg-style'),'tactile');
  if(await p.getAttribute('html','data-initial-view')==='scroll'){
    assert.equal(await p.getAttribute('#desk','data-page'),'scroll');
    await p.click('[data-view=modules]');
    await settle(p);
  }
  if(cpu||process.env.REQUIRE_WEBGL)assert.equal(await p.getAttribute('#desk','data-xg-engine'),cpu?'canvas2d':'webgl2');
  return p;
}

async function audit(p,stage){
  await settle(p);
  const reports=await p.evaluate(auditRoots,'4.0.0');
  assert(reports.length);
  for(const r of reports)assert.deepEqual(r.violations,[],stage+' '+JSON.stringify(r.violations));
  const overflow=await p.evaluate(()=>[...document.querySelectorAll('#modules,.xg-hero,.xg-quick-grid,.xg-segment,dialog,button')]
    .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.id,el.scrollWidth-el.clientWidth]));
  assert.deepEqual(overflow,[],stage+' overflow '+JSON.stringify(overflow));
}

// Keep the showcase aligned with the thirteen categories in references/design.md.
async function catalog(p){
  const groups=[
    ['.xg-shell .xg-container .xg-grid .xg-stack'],
    ['header.xg-topbar .xg-actions .xg-icon-btn'],
    ['nav.xg-nav[data-xg-tabs] [aria-current=page]'],
    ['.xg-hero[data-xg-pane=pill] .xg-status-badge'],
    ['.xg-card[data-xg-pane]','#sprite .xg-squircle'],
    ['.xg-quick-grid .xg-quick-btn[aria-pressed] .xg-quick-tile[data-xg-pane=circle]'],
    ['.xg-btn--primary','.xg-btn--ghost','.xg-btn--ink','.xg-btn--full'],
    ['.xg-segment[data-xg-tabs]','.xg-input-pill input'],
    ['.xg-opacity-bar [data-xg-opacity] input[type=range]','output[data-xg-output]'],
    ['button[data-xg-switch][role=switch][aria-checked]'],
    ['.xg-list .xg-row','.xg-metric .xg-kpi','.xg-spark','.xg-stats','.xg-meter > div','.xg-badge'],
    ['dialog.xg-sheet[data-xg-float] .xg-sheet-body','.xg-toast[role=status]'],
    ['#sprite button .xg-icon use']
  ];
  const missing=await p.evaluate(groups=>groups.flat().filter(s=>!document.querySelector(s)),groups);
  assert.deepEqual(missing,[]);
  const icons=await p.locator('#sprite use').evaluateAll(list=>list.map(el=>el.getAttribute('href'))
    .filter(ref=>ref.startsWith('#xg-')&&document.querySelector(ref)));
  assert.equal(new Set(icons).size,24,'Each icon needs its own embedded SVG symbol');
}

async function scrolling(p,click){
  const q=s=>p.locator(s);
  const stopped=async()=>assert.equal(await q('#auto-scroll').getAttribute('aria-pressed'),'false');
  await click('[data-view=scroll]');
  await p.waitForFunction(()=>document.querySelector('#desk').dataset.xgBackground==='photo');
  await audit(p,'scroll');
  assert.equal(await q('.scroll-tools').getAttribute(p.viewportSize().width>850?'data-xg-pane':'data-xg-float'),'pill');
  assert.equal(await q('#prints button').count(),12);
  assert(await p.evaluate(()=>document.documentElement.scrollHeight>2*innerHeight));
  if(p.viewportSize().width===393){
    const portrait=p.viewportSize();
    await p.setViewportSize({width:812,height:375});
    await audit(p,'landscape');
    assert(await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const nav=rect('[data-xg-tabs].xg-nav'),lens=rect('#scroll-lens'),bar=rect('.scroll-tools');
      return nav.bottom<=lens.top&&lens.bottom<=bar.top&&bar.bottom<=innerHeight;
    }),'Landscape controls overlap the glass preview');
    await p.setViewportSize(portrait);
    await settle(p);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>document.querySelector('#auto-scroll').disabled);
  await click('#prints button:first-child');
  assert.equal(await q('#backdrop-name').textContent(),'Long Exposure');
  assert.equal(await q('#prints button[aria-pressed=true]').count(),1);
  await click('#scroll-home');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForFunction(()=>!document.querySelector('#auto-scroll').disabled);
  await click('#auto-scroll');
  await p.waitForFunction(()=>window.scrollY>50);
  for(const speed of ['2×','4×']){
    await click('#speed');
    assert.equal(await q('#speed').textContent(),speed);
    assert.equal(await q('#auto-scroll').getAttribute('aria-pressed'),'true');
  }
  if(p.viewportSize().width===393){
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:188,y}]:[]});
    const before=await p.evaluate(()=>scrollY);
    await touch('touchStart',610);
    for(let i=1;i<=10;i++)await touch('touchMove',610-24*i);
    await touch('touchEnd');
    await cdp.detach();
    await p.waitForFunction(start=>scrollY>start+120,before);
  }else await p.mouse.wheel(0,110);
  await p.waitForFunction(()=>document.querySelector('#auto-scroll').ariaPressed==='false');
  await p.waitForFunction(()=>document.querySelector('#scroll-progress').value>0);
  await click('#auto-scroll');
  await q('#auto-scroll').press('PageDown');
  await stopped();
  await p.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight-innerHeight-120,behavior:'instant'}));
  await click('#auto-scroll');
  await p.waitForFunction(()=>document.querySelector('#scroll-progress').value===100&&
    document.querySelector('#auto-scroll').ariaPressed==='false');
  await click('#auto-scroll');
  await p.waitForFunction(()=>document.querySelector('#scroll-progress').value<10);
  await click('#scroll-home');
  await stopped();
  await p.waitForFunction(()=>window.scrollY===0);
  await click('#auto-scroll');
  await click('[data-view=modules]');
  await stopped();
  assert.equal(await q('#scene-name').textContent(),'Long Exposure');
  assert.equal(await p.evaluate(()=>window.scrollY),0);
}

async function journey(width,height,scale,cpu=false){
  const p=await open(width,height,{scale,cpu,reduce:true});
  try{
    const q=s=>p.locator(s);
    const click=s=>width<500?q(s).tap():q(s).click();
    await audit(p,'modules');
    await catalog(p);
    assert.equal(await q('#wave').getAttribute('aria-disabled'),'true');
    assert(await q('#modules [data-xg-switch][data-toggle=motion]').isDisabled());
    for(const finish of ['clear','soft','spectrum']){
      await click('#modules [data-finish='+finish+']');
      assert.equal(await q('#wave').getAttribute('data-xg-finish'),finish);
    }
    await q('#opacity').press('Home');
    await q('#opacity').press('ArrowRight');
    assert.equal(await q('#transmission').textContent(),'99');
    assert.equal(await q('#sheet-opacity').inputValue(),'1');
    await click('[data-settings]');
    await audit(p,'settings');
    await q('#sheet-opacity').press('End');
    await click('#settings [data-toggle=contrast]');
    assert.equal(await q('#desk').getAttribute('data-xg-contrast'),'more');
    await click('#settings .xg-btn--primary');
    assert.equal(await q('#opacity').inputValue(),'100');
    await click('#reset');
    assert.equal(await q('#opacity').inputValue(),'22');
    await click('#show-icons');
    await audit(p,'icons');
    assert.equal(await q('#sprite button').count(),24);
    await q('#search').fill('unknown-icon');
    assert(await q('#no-results').isVisible());
    await q('#search').fill('물방울');
    assert.equal(await q('#sprite button:visible').textContent(),'drop');
    await q('#search').fill('moon');
    assert.equal(await q('#sprite button:visible').count(),1);
    await click('#sprite button:visible');
    assert.match(await q('.wave-symbol use').getAttribute('href'),/#xg-moon$/);
    await click('#show-icons');
    assert.equal(await q('#sprite button:visible').count(),24);
    await click('#icons [data-close]');
    await click('#theme');
    assert.equal(await q('#desk').getAttribute('data-xg-theme'),'light');
    await click('[data-view=gallery]');
    await p.waitForFunction(()=>document.querySelector('#collection').dataset.xgRender==='lens');
    await audit(p,'gallery');
    assert.equal(await q('nav.xg-nav').getAttribute('data-xg-float'),'pill');
    assert.equal(await q('#collection button').count(),12);
    const stats=await p.evaluate(()=>({bytes:Math.round(storage('#collection')),
      size:[document.querySelector('#collection canvas').width,document.querySelector('#collection canvas').height]}));
    if(!cpu)assert(stats.bytes<48e6,'Large photo board retained excessive WebGL texture storage');
    if(width>850){
      const before=await q('#viewport').evaluate(el=>el.scrollLeft);
      await p.mouse.move(width*.53,height*.52);await p.mouse.down();
      await p.mouse.move(width*.39,height*.49,{steps:8});await p.mouse.up();
      assert(await q('#viewport').isVisible(),'A drag activated a tile');
      assert((await q('#viewport').evaluate(el=>el.scrollLeft))>before+50);
    }
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    assert.equal(await q('#scene-name').textContent(),'Cloud Nine');
    assert.equal(await q('#desk').getAttribute('data-xg-background'),'photo');
    assert(await q('#viewport').isHidden());
    assert(await q('#wave').evaluate(el=>document.activeElement===el));
    if(!cpu&&width>850){
      // Re-entering the gallery must not retain a new blur texture for every photo.
      const bytes=[];
      for(const i of [5,6,5]){
        await click('[data-view=gallery]');
        await settle(p);
        await q('#collection button').nth(i).click();
        await settle(p);
        await p.waitForTimeout(100); // include prewarming the opposite theme
        bytes.push(await p.evaluate(()=>Math.round(storage('#desk'))));
      }
      assert(bytes[2]<=bytes[0],'Unreleased WebGL textures after photo changes '+bytes);
    }
    await click('[data-settings]');await click('#clear-photo');
    await click('#settings .xg-btn--primary');
    assert.equal(await q('#scene-name').textContent(),'빛의 물결');
    assert.equal(await q('#desk').getAttribute('data-xg-background'),'paint');
    await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
    await click('[data-view=gallery]');
    await p.waitForFunction(()=>document.querySelectorAll('#collection .fallback').length===12);
    assert(await q('#collection .fallback').first().isVisible());
    await p.keyboard.press('Escape');
    assert(await q('#opacity').isDisabled());
    await p.emulateMedia({forcedColors:'none',reducedMotion:'no-preference'});
    await p.waitForFunction(()=>document.querySelector('#desk').dataset.xgRender==='lens');
    assert(await q('#opacity').isEnabled());
    await click('#reset');
    if(cpu)assert(await q('#wave').isDisabled(),'A static fallback should not promise an animated lens');
    else await click('#wave');
    await scrolling(p,click);
    console.log('Tactile',width,height,await q('#desk').getAttribute('data-xg-engine'),stats);
  }finally{await p.close()}
}

async function cadence(){
  const p=await open(1280,800);
  try{
    console.log(browser.version(),await p.evaluate(()=>{
      const gl=document.querySelector('#desk canvas').getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'Unreported renderer';
    }));
    for(const name of ['idle','hover','rest','pan','opacity','scroll']){
      if(name==='pan')await p.click('[data-view=gallery]');
      if(name==='opacity')await p.click('[data-view=modules]');
      if(name==='scroll'){
        await p.click('[data-view=scroll]');
        await p.click('#speed');await p.click('#speed');
      }
      await p.waitForTimeout(950);
      if(name==='scroll')await p.click('#auto-scroll');
      const result=await p.evaluate(async name=>{
        const card=document.querySelector('#wave'),r=card.getBoundingClientRect();
        const view=document.querySelector('#viewport'),slider=document.querySelector('#opacity');
        const proto=WebGL2RenderingContext.prototype,draw=proto.drawArraysInstanced;
        let calls=0;
        proto.drawArraysInstanced=function(...args){calls++;return draw.apply(this,args)};
        const times=[];
        try{
          await new Promise(done=>requestAnimationFrame(function frame(now){
            times.push(now);const t=now-times[0];
            if(name==='hover')card.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',bubbles:true,
              clientX:r.x+r.width*(.5+.44*Math.sin(.004*t)),clientY:r.y+r.height*(.5+.3*Math.cos(.006*t))}));
            if(name==='pan'){view.scrollLeft=400+300*Math.sin(.003*t);view.scrollTop=200+140*Math.cos(.003*t)}
            if(name==='opacity'){slider.value=50+48*Math.cos(.004*t);slider.dispatchEvent(new Event('input',{bubbles:true}))}
            if(t<2400)requestAnimationFrame(frame);else done();
          }));
        }finally{proto.drawArraysInstanced=draw}
        const d=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
        const pct=f=>+d[Math.floor(f*d.length)].toFixed(2);
        return {frames:d.length,p50:pct(.5),p95:pct(.95),max:d.at(-1).toFixed(2),drawCalls:calls};
      },name);
      console.log(name,result);
      if(['idle','rest','pan'].includes(name))assert.equal(result.drawCalls,0,'Unexpected redraws during '+name);
      else assert(result.drawCalls>0,'Nothing rendered during '+name);
    }
  }finally{await p.close()}
}

try {
  await journey(1280,800,1);
  await journey(393,851,3);
  await journey(320,680,1,true);
  if(measure)await cadence();
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
