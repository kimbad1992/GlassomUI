#!/usr/bin/env node
// Usage: node tools/record-studies.mjs DIST FRAME_DIR [modules gallery scroll web home]
// Each shot is a browser frame. The page clock advances independently of screenshot I/O.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [dist, out, ...selection] = process.argv.slice(2);
assert.ok(out, 'Expected export and capture directories');
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',...JSON.parse(process.env.EXTRA_FLAGS || '[]')]});
const frames = {modules:150, gallery:150, scroll:200, web:250, home:125};
const faults = [];
const cycle = (i, count) => i * Math.PI * 2 / count;
const shot = (page, name) => page.screenshot({path:join(out,name+'.png')});
const tick = 40;

async function open(name) {
  const file = name==='web' ? 'GlassomUI-Web/index.html' : name==='home' ? 'GlassomUI-Prism.html' : 'GlassomUI-Tactile.html';
  const win = name==='home' ? {width:1024,height:760} : {width:1408,height:792};
  const page = await browser.newPage({viewport:win,deviceScaleFactor:1,locale:'ko-KR',serviceWorkers:'block',
    reducedMotion:'no-preference'});
  page.on('pageerror', e=>faults.push(e.message));
  page.setDefaultTimeout(18000);
  await page.route(/^https?:/, route=>{faults.push('Network request');return route.abort()});
  const url = pathToFileURL(resolve(dist,file));
  if(name!=='web')url.hash = name;
  await page.goto(url.href);
  await page.evaluate(()=>document.fonts.ready);
  if(name==='home'){
    await page.waitForSelector('#prism-glassom[data-ready] .pg-grip');
  } else {
    const root = name==='web' ? '#app' : '#desk';
    await page.waitForSelector(root+'[data-xg-engine=webgl2][data-xg-style=tactile][data-xg-render=lens]');
    if(name!=='web') assert.equal(await page.locator(root).getAttribute('data-page'),name);
    if(name==='gallery'){
      await page.waitForSelector('canvas.wall-scene');
      await page.waitForFunction(()=>document.querySelector('#film').readyState>=2 && !document.querySelector('#film').paused);
      // Seek the actual playing texture to the exposure time of each output frame.
      // Decoding and the application's own seeked listener still drive WebGL uploads.
      const info = await page.locator('#film').evaluate(video=>{
        video.playbackRate = 0;
        return [video.muted, video.duration, video.videoWidth, video.videoHeight];
      });
      assert.deepEqual(info,[true,6,576,432]);
    }
  }
  await page.waitForTimeout(720);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
  await page.clock.install();
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+900)));
  return page;
}

async function expose(page, time) {
  // The page clock is paused between samples, so bound the decoder wait in Node.
  let timer;
  try {
    const seek=page.locator('#film').evaluate(async (film,time)=>{
      // Chromium rewinds at the last 24 Hz WebM timestamp. Expose just before it.
      time=Math.min(time,film.duration-1/24-.002);
      if(Math.abs(film.currentTime-time)>.0001){
        await new Promise(done=>{
          film.addEventListener('seeked',done,{once:true});
          film.currentTime=time;
        });
      }
      return !film.paused && film.readyState>=2 && Math.abs(film.currentTime-time)<.01;
    },time);
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Video seek timed out at '+time)),10000);
    });
    return await Promise.race([seek,timeout]);
  } finally {clearTimeout(timer)}
}

async function record(name) {
  const count = frames[name];
  assert.ok(count,'Unknown scene '+name);
  const dest = join(out,name+'-frames');
  mkdirSync(dest);
  const page = await open(name);
  const rect = await page.locator({modules:'#wave',gallery:'#viewport',scroll:'#scroll-lens',web:'#scene',home:'.pg-grip'}[name]).boundingBox();
  assert.ok(rect && rect.width>0);
  const point = (x,y)=>page.mouse.move(rect.x+x*rect.width,rect.y+y*rect.height);
  const centreX=rect.x+rect.width/2, centreY=rect.y+rect.height/2;
  const extent = await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
  const poses = [];
  if(name==='scroll') assert.ok(extent>450,'Missing scroll study');
  if(name==='gallery'||name==='home'){
    await point(.5,.5);
    await page.mouse.down();
  }else if(name==='modules'){
    await point(.5,.42);
  }
  await page.clock.runFor(512);
  for(let i=0;i<count;i++){
    const t=cycle(i,count);
    if(name==='modules'){
      await point(.50+.36*Math.sin(t),.42+.23*Math.sin(2*t));
      if(i===88)await page.mouse.down();
      if(i===91)await page.mouse.up();
    }else if(name==='gallery'){
      assert.ok(await expose(page,(i+.15)/25),'The central video must remain active');
      await page.mouse.move(centreX+310*Math.sin(t),centreY+124*Math.sin(2*t));
    }else if(name==='scroll'){
      const y=Math.round(.5*(1-Math.cos(t))*extent);
      await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);
      await page.mouse.move(765+305*Math.sin(t),344+77*Math.cos(2*t));
    }else if(name==='web'){
      const cue = {30:'[data-style=prism]',62:'#next',94:'[data-style=dew]',126:'#next',
        158:'[data-style=tactile]',202:'#next'}[i];
      if(cue)await page.locator(cue).evaluate(button=>button.click());
      if(i<30||i>=158)await point(.48+.30*Math.sin(3*t),.46+.20*Math.cos(2*t));
    }else{
      await page.mouse.move(centreX+114*Math.sin(t),centreY+62*Math.sin(2*t));
    }
    // runFor issues intermediate rAFs. A 40 ms jump would trigger the wall's
    // slow-display fallback even when the GPU can draw at its full resolution.
    await page.clock.runFor(tick);
    if(name==='gallery'){
      const frame=await page.evaluate(()=>{
        const view=document.querySelector('#viewport'),scene=view.querySelector('canvas.wall-scene');
        return [view.scrollLeft,view.scrollTop,scene.width,scene.height];
      });
      assert.deepEqual(frame.slice(2),[1408,792]);
      poses.push(frame);
    }
    if(name==='scroll')poses.push(await page.evaluate(()=>scrollY));
    if(name==='home')poses.push((await page.locator('.pg-deck').boundingBox()).x);
    if(name==='web')poses.push(await page.locator('#app').getAttribute('data-xg-style'));
    if(i==={modules:61,gallery:1,scroll:0,web:12,home:0}[name])await shot(page,name);
    await page.screenshot({type:'jpeg',quality:97,path:join(dest,String(i).padStart(4,'0')+'.jpg')});
    if(i%50===0)console.log(name,i,'/',count);
  }
  if(name==='home'||name==='gallery')await page.mouse.up();
  const span=values=>Math.max(...values)-Math.min(...values);
  if(name==='home')assert.ok(span(poses)>90,'The grip did not move');
  if(name==='web')assert.deepEqual([...new Set(poses)],['tactile','prism','dew']);
  if(name==='scroll')assert.equal(span(poses),extent);
  if(name==='gallery'){
    assert.ok(span(poses.map(p=>p[0]))>560 && span(poses.map(p=>p[1]))>210);
    assert.equal(await page.locator('#desk').getAttribute('data-page'),'gallery');
  }
  assert.deepEqual(faults,[]);
  await page.close();
  writeFileSync(join(out,name+'.json'),JSON.stringify({browser:browser.version(),name,count,poses})+'\n');
}
try{
  mkdirSync(out,{recursive:true});
  for(const name of selection.length?selection:Object.keys(frames))await record(name);
}finally{await browser.close()}
