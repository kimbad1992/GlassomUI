#!/usr/bin/env node
// Probe the standalone #home page without changing its optics, CSS or clocks.
// Captured frames are browser composites. Missing frames are never interpolated.
import {strict as assert} from 'node:assert';
import {fitSurface} from './viewport.mjs';
import {createRequire} from 'node:module';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {stats} from '../../skills/glassomui/scripts/verify/evidence.mjs';

const [input, out] = process.argv.slice(2);
const fractional=process.argv.includes('--fractional');
mkdirSync(out);
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const report=[];
const states=[0,96,218,340,514,418,142,-62];
const tick=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
function probe() {
  const proto=WebGL2RenderingContext.prototype;
  const find=proto.getUniformLocation, rect=proto.uniform4fv, names=new WeakMap();
  const samples=window.samples=[], pending=window.pending=[];
  proto.getUniformLocation=function(program,key){
    const loc=find.call(this,program,key);
    if(loc)names.set(loc,key);
    return loc;
  };
  let submitted;
  proto.uniform4fv=function(loc,box,...args){
    if(names.get(loc)==='box'&&box[2]>180){
      submitted=[box[0]-box[2],box[1]-box[3]];
      if(pending.length) {
        const t=pending.at(-1);
        samples.push({wait:performance.now()-t,burst:pending.length,submitted});
        pending.length=0;
      }
    }
    return rect.call(this,loc,box,...args);
  };
  addEventListener('pointermove',e=>{if(e.buttons)pending.push(performance.now())},true);
  window.geometry=()=>({submitted,deck:document.querySelector('.pg-deck').getBoundingClientRect().x,
    label:document.querySelector('.pg-copy strong').getBoundingClientRect().x});
}

// Templates come from the same drag with the button held down. Search each
// feature independently. Only report unambiguous matches at the captured pose.
function feature(ref, part) {
  const {img,points,offset}=ref;
  const {x,y,width,height}=points[part], samples=[];
  const rgb=part==='text'?[7,18,30]:part==='icon'?[0,119,100]:null;
  for(let j=Math.ceil(y); j<y+height; j+=2)for(let i=Math.ceil(x); i<x+width; i+=2){
    const k=(j*img.width+i)*4;
    if(rgb && rgb.some((v,c)=>Math.abs(img.data[k+c]-v)>1))continue;
    samples.push(k);
  }
  assert.ok(samples.length>25,part+' has no measurable pixels');
  return {offset,score(data){
    let error=0;
    for(const k of samples)for(let c=0;c<3;c++)error+=Math.abs(data[k+c]-img.data[k+c]);
    return error/(samples.length*3);
  }};
}
function estimate(sample,templates) {
  const scores=templates.map(t=>[t.offset,t.score(sample)]).sort((a,b)=>a[1]-b[1]);
  return scores[0][1]<2&&scores[1][1]>scores[0][1]+2?scores[0][0]:null;
}
async function run(name, html) {
  const filename=join(out,name+'.html');
  writeFileSync(filename,html);
  const page=await browser.newPage({viewport:{width:1280,height:fractional?802:800},
    deviceScaleFactor:fractional?1.25:1,locale:'ko-KR'});
  const surfaceSize=await fitSurface(page);
  page.setDefaultTimeout(7000);
  await page.addInitScript(probe);
  await page.goto(pathToFileURL(filename).href+'#home');
  await page.waitForSelector('#prism-glassom[data-ready][data-surface]');
  await page.evaluate(()=>document.fonts.ready);
  await tick(page);
  const actual=await page.evaluate(()=>document.querySelector('.pg-art').getContext('webgl2').getContextAttributes().desynchronized);
  const layers=await page.locator('.pg-art').count();
  const cdp=await page.context().newCDPSession(page);
  const start=await page.locator('.pg-grip').boundingBox();
  const move=offset=>page.mouse.move(start.x+start.width/2+offset,start.y+start.height/2);
  await move(0); await page.mouse.down(); await page.waitForTimeout(210);
  const refs=[];
  for(const offset of states) {
    await move(offset);await tick(page);
    const points=await page.evaluate(()=>{
      const pos=s=>document.querySelector(s).getBoundingClientRect().toJSON();
      const deck=pos('.pg-deck');
      return {edge:{x:deck.x-4,y:deck.y-3,width:140,height:25},icon:pos('.pg-ok'),text:pos('.pg-copy strong')};
    });
    const img=decode(Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    refs.push({points,img,offset});
  }
  const parts=['edge','text','icon'];
  const templates=Object.fromEntries(parts.map(part=>[part,refs.map(ref=>feature(ref,part))]));
  await move(0);await tick(page);
  const stream=[];
  cdp.on('Page.screencastFrame',frame=>{
    cdp.send('Page.screencastFrameAck',{sessionId:frame.sessionId}).catch(()=>{});
    stream.push(frame);
  });
  await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
  for(let cycle=0;cycle<6;cycle++)for(const offset of states)await move(offset);
  await move(0);await tick(page);await page.waitForTimeout(120);
  await cdp.send('Page.stopScreencast');
  // A host rAF can also deliver a final move after the page's callback.
  const late=await page.evaluate(async states=>{
    const deck=document.querySelector('.pg-grip'), r=deck.getBoundingClientRect();
    const origin=geometry(),sample=[];
    const ch=new MessageChannel();
    for(const dx of states)await new Promise(done=>{
      ch.port1.onmessage=()=>{sample.push({dx,...geometry()});done()};
      requestAnimationFrame(()=>{
        deck.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,isPrimary:true,bubbles:true,buttons:1,
          clientX:r.left+r.width/2+dx,clientY:r.top+r.height/2}));
        ch.port2.postMessage(0);
      });
    });
    ch.port1.close();ch.port2.close();
    return {origin,sample};
  },states);
  await page.mouse.up();
  await tick(page);
  const timing=await page.evaluate(()=>samples.map(x=>x.wait));
  if(!process.argv.includes('--ab')){
    const grip=page.locator('.pg-view:not(.pg-double) .pg-grip');
    await grip.press('Home');
    await tick(page);
    const position=()=>page.evaluate(()=>geometry().deck);
    const initial=await position();
    await grip.press('ArrowRight');await tick(page);
    assert.ok(Math.abs(await position()-initial-12)<.01);
    const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:dx===undefined?[]:
      [{x:start.x+start.width/2+dx,y:start.y+start.height/2}]});
    await touch('touchStart',12);await touch('touchMove',192);await tick(page);
    assert.ok(Math.abs(await position()-initial-192)<.01);
    await touch('touchCancel');await tick(page);
    assert.ok(Math.abs(await position()-initial-12)<.01);
    await page.locator('.pg-sun').click();
    await page.waitForSelector('.pg-double');
    await grip.press('ArrowRight');
    await tick(page);
    const mirror=await page.evaluate(()=>Array.from(document.querySelectorAll('.pg-deck'),el=>
      [el.getBoundingClientRect().left,!!el.closest('[inert][aria-hidden=true]')]));
    assert.equal(mirror.length,2);
    assert.deepEqual(mirror[1],[mirror[0][0],true]);
    await page.waitForSelector('.pg-double',{state:'detached'});
    await page.waitForTimeout(650);
    const surface=page.locator('.pg-art').first();
    await surface.evaluate(el=>{
      window.restore=el.getContext('webgl2').getExtension('WEBGL_lose_context');
      restore.loseContext();
    });
    await page.waitForSelector('#prism-glassom:not([data-surface])');
    await page.waitForTimeout(120);
    await page.evaluate(()=>restore.restoreContext());
    await page.waitForSelector('#prism-glassom[data-surface]:not([data-cpu])');
    await tick(page);
    assert.ok(Math.abs(await position()-initial-24)<.01);
    assert.equal(await page.locator('.pg-art:visible').count(),1);
    assert.equal(await page.locator('.pg-art').count(),layers);
  }
  await page.close();
  const frames=[];
  for(const {data,metadata} of stream){
    const bytes=Buffer.from(data,'base64');
    const image=decode(bytes);
    const [edge,text,icon]=parts.map(part=>estimate(image.data,templates[part]));
    const lost=[edge,text,icon].includes(null), different=!lost&&(edge!==text||edge!==icon);
    if(different||!frames.length||edge===418&&!frames.some(f=>f.edge===418))
      writeFileSync(join(out,name+'-'+frames.length+'.png'),bytes);
    frames.push({at:metadata.timestamp,edge,text,icon,lost,different});
  }
  const summary={name,surfaceSize,desynchronized:actual,layers,observed:frames.length,lost:frames.filter(f=>f.lost).length,
    poses:new Set(frames.map(f=>f.edge).filter(Number.isFinite)).size,
    mismatch:frames.filter(f=>f.different).length,
    lateMismatch:late.sample.filter(f=>Math.abs(f.deck-f.submitted[0])>.01).length,
    stalePair:late.sample.filter(f=>Math.abs(f.deck-late.origin.deck-f.dx)>.01).length,
    inputToUniformMs:stats(timing)};
  console.log(summary);
  report.push({...summary,frames,late,timing});
}
try {
  const html=readFileSync(input,'utf8');
  await run('as-built',html);
  if(process.argv.includes('--ab')){
    const defer=html.replace(/  put\(deck,x-g\.box\[2\][^\n]*\n  if\(shadow\)put\([^\n]*/, '  dirty=true;')
      .replace('function place(x,y){','let dirty=false;function place(x,y){')
      .replace('  setupPainter();',`  if(dirty){
        dirty=false;
        const x=g.box[0]-g.box[2],y=g.box[1]-g.box[3];
        put(deck,x,y);if(shadow)put(shadow.querySelector('.pg-deck'),x,y);
      }
      setupPainter();`);
    assert.ok(defer.includes('dirty=true;'));
    const sync=h=>h.replace('desynchronized:true,','');
    await run('composited',sync(html));
    await run('batched',defer);
    await run('both',sync(defer));
  }else{
    assert.equal(report[0].layers,report[0].desynchronized?2:1);
    assert.ok(report[0].poses>=3,'Too few poses captured');
    assert.equal(report[0].lost,0,'Unresolved browser composites');
    assert.equal(report[0].mismatch,0);
    assert.equal(report[0].lateMismatch,0);
    assert.equal(report[0].stalePair,0);
  }
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
