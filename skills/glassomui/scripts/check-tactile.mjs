#!/usr/bin/env node
// node scripts/check-tactile.mjs <offline Tactile HTML or --source folder> [--measure] [--gallery-only]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {statSync} from 'node:fs';
import {openTarget} from './verify/target.mjs';
import {pathToFileURL} from 'node:url';
import {auditRoots} from './verify/ui.mjs';
import {version} from './verify/bundles.mjs';
import {decode} from './verify/pixels.mjs';

const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path=process.argv[2];
assert(path,'Supply an export.py tactile HTML file or source folder');
const folder=statSync(path).isDirectory();
const measure=process.argv.includes('--measure');
const galleryOnly=process.argv.includes('--gallery-only');
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||undefined,
  args:process.env.CHROMIUM_PATH?['--enable-gpu']:['--enable-unsafe-swiftshader']
});
const server=folder?await openTarget(join(path,'index.html')):null;
const errors=[];
const settle=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));

async function open(width,height,{scale=1,cpu=false,reduce=false}={}){
  const p=await browser.newPage({locale:'ko-KR',viewport:{width,height},deviceScaleFactor:scale,
    reducedMotion:reduce?'reduce':'no-preference',isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,route=>{
    if(server&&new URL(route.request().url()).origin===new URL(server.url).origin)return route.continue();
    errors.push('External request during local run');return route.abort();
  });
  p.on('response',r=>{if(!r.ok()&&r.status()>=400)errors.push('Asset '+r.status()+': '+r.url().slice(0,150))});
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
  await p.goto(server?.url??pathToFileURL(resolve(path)).href);
  await p.evaluate(()=>document.fonts.ready);
  await settle(p);
  assert.equal(await p.getAttribute('#desk','data-xg-style'),'tactile');
  const first=await p.getAttribute('html','data-initial-view');
  if(first&&first!=='modules'){
    assert.equal(await p.getAttribute('#desk','data-page'),first);
    await p.click('[data-view=modules]');
    await settle(p);
  }
  if(cpu||process.env.REQUIRE_WEBGL)assert.equal(await p.getAttribute('#desk','data-xg-engine'),cpu?'canvas2d':'webgl2');
  return p;
}

async function audit(p,stage){
  await settle(p);
  const reports=await p.evaluate(auditRoots,version);
  // The reduced-motion journey keeps its photo mosaic mounted when the
  // viewport is hidden. Require the active scene's own canvas at every step.
  const active=stage==='gallery'?'collection':'desk';
  assert.ok(reports.some(r=>r.id===active&&r.surfaceVisible&&r.render==='lens'),
    stage+' missing visible surface on '+active);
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
  assert.equal(await q('.scroll-tools').getAttribute('data-xg-float'),'pill');
  assert.equal(await q('#prints button').count(),12);
  assert.equal(await q('#prints .plate[data-xg-finish=spectrum]').count(),6);
  const positions=()=>p.evaluate(()=>['#scroll-lens','#prints .plate','.scroll-tools'].map(s=>
    document.querySelector(s).getBoundingClientRect().top));
  const initial=await positions();
  await p.evaluate(()=>scrollTo(0,324));await settle(p);
  const next=await positions();
  assert.deepEqual(initial.map((x,i)=>Math.round(x-next[i])),[324,324,0],
    'The opening lens and following plate must travel with the page while the player stays reachable');
  await p.evaluate(()=>scrollTo(0,0));await settle(p);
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
  // PageDown can still advance a compositor scroll after the keyup. Wait for
  // it to settle so this click starts 120px from the end, not on the replay state.
  await p.evaluate(async()=>{
    let changed=performance.now(),y=scrollY;
    while(performance.now()-changed<140){
      await new Promise(requestAnimationFrame);
      if(scrollY!==y){y=scrollY;changed=performance.now()}
    }
    window.scrollTo({top:document.documentElement.scrollHeight-innerHeight-120,behavior:'instant'});
  });
  await settle(p);
  assert(Math.abs(await p.evaluate(()=>document.documentElement.scrollHeight-innerHeight-scrollY-120))<2);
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
    await p.emulateMedia({contrast:'more'});
    await p.waitForSelector('#desk[data-xg-contrast=more]');
    assert(await q('#settings [data-toggle=contrast]').isDisabled());
    assert.equal(await q('#settings [data-toggle=contrast]').getAttribute('aria-checked'),'true');
    assert.equal(await q('#wave').getAttribute('aria-disabled'),'true');
    await p.emulateMedia({contrast:'no-preference'});
    await p.waitForSelector('#desk[data-xg-contrast=normal]');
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

async function opticalCheck(p){
  // Use the same test grid in both GPU samplers. Changing just the active
  // layer must preserve the bent lines on the face, bevel and side wall.
  await p.evaluate(()=>{
    const c=document.querySelector('.wall-scene'),gl=c.getContext('webgl2');
    const video=document.querySelector('#film');
    const source=document.createElement('canvas');
    const w=source.width=video.videoWidth,h=source.height=video.videoHeight;
    const ctx=source.getContext('2d');
    const loc=gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'movieLayer');
    const t=gl.TEXTURE_2D,a=gl.TEXTURE_2D_ARRAY;
    window.pattern=(movie,grid)=>{
      ctx.fillStyle='#444';ctx.fillRect(0,0,w,h);
      if(grid){
        ctx.fillStyle='#f5f5f5';
        for(let i=0;i<w;i+=40)ctx.fillRect(i,0,4,h);
        for(let i=0;i<h;i+=40)ctx.fillRect(0,i,w,4);
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.generateMipmap(t);
      gl.activeTexture(gl.TEXTURE0);
      gl.texSubImage3D(a,0,0,0,5,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.generateMipmap(a);
      gl.uniform1f(loc,movie?5:-1);
      gl.drawElementsInstanced(gl.TRIANGLES,wallStats.indices,gl.UNSIGNED_SHORT,0,wallStats.count);
      if(gl.getError())throw Error('Invalid gallery grid');
    };
  });
  const clip={x:390,y:209,width:500,height:382};
  const shot=async movie=>{
    await p.evaluate(on=>pattern(on,true),movie);
    return decode(await p.screenshot({clip}));
  };
  const photo=await shot(false),video=await shot(true);
  let errors=0,white=0;
  for(let i=0;i<photo.data.length;i+=4){
    if(Math.max(Math.abs(photo.data[i]-video.data[i]), Math.abs(photo.data[i+1]-video.data[i+1]),
      Math.abs(photo.data[i+2]-video.data[i+2]))>2)errors++;
    if(video.data[i]>160)white++;
  }
  assert(white>7000,'The reference grid was not rendered');
  assert(errors<photo.width*photo.height*.003,'Refraction differs for photos and film '+errors);
  // Flat illumination isolates the broad reflection from changes in content.
  await p.evaluate(()=>pattern(true,false));
  const surface=async(x,y)=>{
    await p.mouse.move(x,y);await p.waitForTimeout(980);await settle(p);
    return decode(await p.screenshot({clip:{x:490,y:323,width:300,height:126}}));
  };
  const samples=[await surface(335,330),await surface(655,385),await surface(970,475)];
  const zones=Array(6).fill(0);
  for(let i=0;i<300*126;i++){
    const values=samples.map(s=>s.data[i*4]);
    if(Math.max(...values)-Math.min(...values)>8)zones[Math.floor(i%300/50)]++;
  }
  console.log('Glass grid', {errors,white,zones});
  assert(zones.every(v=>v>1000),'The reflection missed a section of the card');
}

async function gallery3d(){
  const p=await open(1280,800);
  try{
    if(await p.getAttribute('#desk','data-xg-engine')!=='webgl2'){
      console.warn('UNVERIFIED. The 3D gallery requires WebGL 2.');
      process.exitCode=2;
      return;
    }
    await p.click('[data-view=gallery]');
    await p.waitForFunction(()=>document.querySelector('#film').currentTime>.22);
    await p.evaluate(()=>{
      const view=document.querySelector('#viewport');
      window.homeCoords=[view.scrollLeft,view.scrollTop];
      const c=document.querySelector('.wall-scene'),gl=c.getContext('webgl2');
      const draw=gl.drawElementsInstanced,upload=gl.texSubImage2D,atlas=gl.texSubImage3D;
      const stats=window.wallStats={tiles:0,full:0,movies:0,atlas:0,indices:0,count:0};
      gl.texSubImage2D=function(...a){
        if(a.at(-1) instanceof HTMLVideoElement)stats.movies++;
        return upload.apply(this,a);
      };
      gl.texSubImage3D=function(...a){stats.atlas++;return atlas.apply(this,a)};
      gl.drawElementsInstanced=function(...a){
        if(a[4]<=2)stats.tiles++;
        else{stats.full++;stats.indices=a[1];stats.count=a[4]}
        return draw.apply(this,a);
      };
    });
    const stats=()=>p.evaluate(()=>({...wallStats}));
    const frame=()=>p.screenshot({clip:{x:503,y:388,width:274,height:80}});
    const early=decode(await frame());
    await p.waitForFunction(()=>wallStats.tiles>=5);
    const late=decode(await frame()),playing=await stats();
    let changed=0;
    for(let i=0;i<early.data.length;i+=4)if(Math.abs(early.data[i]-late.data[i])>6)changed++;
    assert(changed>1100,'Playback did not change the image inside the glass');
    assert(playing.movies>0&&playing.full===0,'Movie playback repainted the photo wall');
    await p.click('#film-play');
    await p.waitForFunction(()=>document.querySelector('#film').paused);
    const pose=()=>p.evaluate(()=>[...document.querySelectorAll('#collection .in-frame')].map(el=>{
      const m=new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return Math.abs(m.m14)+Math.abs(m.m24);
    }));
    assert((await pose()).some(a=>a>.00008),'No camera perspective');
    await p.mouse.move(605,398);await p.mouse.down();
    await p.mouse.move(367,243,{steps:10});await p.waitForTimeout(220);await p.mouse.up();
    assert(await p.locator('#viewport').isVisible(),'Drag selected a photo');
    await p.waitForFunction(()=>wallStats.count>=6);
    const atlas=await stats();
    assert(atlas.indices>2000&&atlas.atlas===0,'The glass mesh or photo textures were rebuilt');
    await p.mouse.move(128,490);
    await p.waitForTimeout(1010);await settle(p);
    const idle=await stats();await p.waitForTimeout(260);assert.deepEqual(await stats(),idle,'Paused film still drawing');
    await p.click('#film-play');
    await p.waitForFunction(()=>!document.querySelector('#film').paused);
    await p.evaluate(()=>{
      const unit=parseFloat(document.querySelector('#collection').style.getPropertyValue('--tile'));
      const view=document.querySelector('#viewport');
      view.scrollTo(homeCoords[0]+2.11*unit,homeCoords[1]);
    });
    await p.waitForFunction(()=>document.querySelector('#film').paused);
    await p.evaluate(()=>document.querySelector('#viewport').scrollTo(...homeCoords));
    await p.waitForFunction(()=>!document.querySelector('#film').paused);
    await p.click('#film-play');await p.mouse.move(833,333);await p.waitForTimeout(1020);await settle(p);
    await opticalCheck(p);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.waitForFunction(()=>!document.querySelector('.wall-scene'));
    assert(await p.locator('#film-tools').isHidden());
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.waitForSelector('.wall-scene');
    await p.keyboard.press('ArrowRight');await p.waitForTimeout(760);await p.keyboard.press('Enter');
    assert.equal(await p.locator('#scene-name').textContent(),'Cloud Nine');
    assert(await p.locator('#film').evaluate(v=>v.paused));
  }finally{await p.close()}
}

async function touchGallery(){
  const p=await open(393,851,{scale:2});
  try{
    if(await p.getAttribute('#desk','data-xg-engine')!=='webgl2'){
      console.warn('UNVERIFIED. The 3D gallery requires WebGL 2.');
      process.exitCode=2;
      return;
    }
    await p.tap('[data-view=gallery]');
    await p.waitForFunction(()=>document.querySelector('#film').currentTime>.1);
    const pos=()=>p.locator('#viewport').evaluate(el=>el.scrollLeft);
    const start=await pos();
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:413}]:[]});
    await touch('touchStart',315);
    for(let x=291;x>=40;x-=24){
      await touch('touchMove',x);await p.waitForTimeout(22);
    }
    await p.waitForTimeout(180);await touch('touchEnd');
    await p.waitForTimeout(420);
    assert((await pos())>start+80,'Horizontal swipe did not pan');
    assert(await p.locator('#viewport').isVisible());
    const player=await p.locator('.pan-tools').boundingBox();
    assert(player.x>=0&&player.x+player.width<=393,'Playback controls clipped');
    await p.evaluate(base=>document.querySelector('#viewport').scrollLeft=base+600,start);
    await p.waitForFunction(()=>document.querySelector('#film').paused);
    await p.tap('#film-play');
    await p.waitForTimeout(1040);
    await p.waitForFunction(()=>!document.querySelector('#film').paused);
    await p.tap('#film-play');
    assert(await p.locator('#film').evaluate(v=>v.paused));
    await p.touchscreen.tap(196,426);
    assert.equal(await p.locator('#scene-name').textContent(),'Afterglow');
    assert.equal(await p.getAttribute('#desk','data-xg-background'),'photo');
    await p.tap('[data-view=gallery]');
    await p.waitForSelector('.wall-scene');
    await p.evaluate(()=>document.querySelector('.wall-scene').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await p.waitForFunction(()=>document.querySelector('#collection').dataset.xgRender==='lens');
    assert(await p.locator('#film-tools').isHidden());
    assert.equal(await p.locator('#collection button').count(),12);
    console.log('Mobile gallery swipe, frame capture and context loss OK');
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
    for(const name of ['idle','hover','rest','pan','paused','opacity','scroll']){
      if(name==='pan')await p.click('[data-view=gallery]');
      if(name==='paused')await p.click('#film-play');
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
        const mesh=proto.drawElementsInstanced,left=view.scrollLeft,top=view.scrollTop;
        let calls=0,meshes=0;
        proto.drawElementsInstanced=function(...args){meshes++;return mesh.apply(this,args)};
        proto.drawArraysInstanced=function(...args){calls++;return draw.apply(this,args)};
        const times=[];
        try{
          await new Promise(done=>requestAnimationFrame(function frame(now){
            times.push(now);const t=now-times[0];
            if(name==='hover')card.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',bubbles:true,
              clientX:r.x+r.width*(.5+.44*Math.sin(.004*t)),clientY:r.y+r.height*(.5+.3*Math.cos(.006*t))}));
            if(name==='pan'){view.scrollLeft=left+300*Math.sin(.003*t);view.scrollTop=top+140*Math.cos(.003*t)}
            if(name==='opacity'){slider.value=50+48*Math.cos(.004*t);slider.dispatchEvent(new Event('input',{bubbles:true}))}
            if(t<2400)requestAnimationFrame(frame);else done();
          }));
        }finally{proto.drawArraysInstanced=draw;proto.drawElementsInstanced=mesh}
        const d=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
        const pct=f=>+d[Math.floor(f*d.length)].toFixed(2);
        return {frames:d.length,p50:pct(.5),p95:pct(.95),max:d.at(-1).toFixed(2),drawCalls:calls,meshes};
      },name);
      console.log(name,result);
      if(name==='pan')assert(result.meshes>0,'3D gallery was not drawn');
      else if(['idle','rest','paused'].includes(name))assert.equal(result.drawCalls+result.meshes,0,'Unexpected redraws during '+name);
      else assert(result.drawCalls>0,'Nothing rendered during '+name);
    }
  }finally{await p.close()}
}

try {
  if(!galleryOnly){
    await journey(1280,800,1);
    await journey(393,851,3);
    await journey(320,680,1,true);
  }
  await gallery3d();
  await touchGallery();
  if(measure)await cadence();
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();await server?.close();
}
