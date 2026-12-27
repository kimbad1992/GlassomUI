#!/usr/bin/env node
// node tools/tests/prism-upload.mjs <exported-prism.html> <new-dir>
// Verify every decoded component before light, glass and compositing. The
// extra context and synchronous readback live only in this test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {encode} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [input,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const results=[];
function observe(noBitmap){
  const log=window.uploadLog={sources:[],components:[],created:0,closed:0,allocations:0,waiting:false,
    files:0,revoked:0,decodes:0};
  const decode=HTMLImageElement.prototype.decode;
  const make=URL.createObjectURL,release=URL.revokeObjectURL;
  URL.createObjectURL=function(file){log.files++;return make.call(this,file)};
  URL.revokeObjectURL=function(src){log.revoked++;return release.call(this,src)};
  HTMLImageElement.prototype.decode=async function(){
    await decode.call(this);
    if(!this.src.startsWith('blob:'))return;
    log.decodes++;
    if(window.holdUpload){
      window.holdUpload=false;log.waiting=true;
      await new Promise(done=>window.release=done);
      log.waiting=false;
    }
  };
  const proto=WebGL2RenderingContext.prototype,native=proto.texImage2D;
  const contexts=new Set();
  proto.texImage2D=function(...args){
    const value=native.apply(this,args);
    if(args.length===9&&args[8]===null&&this.canvas.matches?.('.pg-art'))log.allocations++;
    if(args.length===6&&this.canvas.matches?.('.pg-art')){
      contexts.add(this);
      const image=args[5];
      log.sources.push({context:[...contexts].indexOf(this),kind:image.constructor.name});
    }
    return value;
  };
  if(noBitmap){window.createImageBitmap=undefined;return}
  const create=window.createImageBitmap.bind(window),close=ImageBitmap.prototype.close;
  const live=new WeakSet();
  ImageBitmap.prototype.close=function(){
    if(live.delete(this))log.closed++;
    return close.call(this);
  };
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:false,desynchronized:true,antialias:false});
  if(!gl)throw Error('Verification context unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  function read(source,w,h){
    native.call(gl,gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete texture');
    const data=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during reference read');
    return data;
  }
  const checked=new WeakSet();
  window.createImageBitmap=async function(image,...args){
    const bmp=await create(image,...args);
    log.created++;
    live.add(bmp);
    if(!checked.has(image)){
      checked.add(image);
      const {width:w,height:h}=bmp;
      const a=read(image,w,h),b=read(bmp,w,h);
      let count=0,max=0;
      for(let i=0;i<a.length;i++)if(a[i]!==b[i]){count++;max=Math.max(max,Math.abs(a[i]-b[i]))}
      log.components.push({w,h,count,max});
    }
    if(window.holdNext){
      window.holdNext=false;log.waiting=true;
      await new Promise(done=>window.release=done);
      log.waiting=false;
    }
    return bmp;
  };
}

async function check(dpr,noBitmap){
  const page=await browser.newPage({viewport:{width:393,height:660},deviceScaleFactor:dpr,
    locale:'ko-KR',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(observe,noBitmap);
  await page.goto(pathToFileURL(resolve(input)).href+'#home');
  await page.waitForSelector('#prism-glassom[data-ready][data-surface]:not([data-cpu])');
  await page.evaluate(()=>document.fonts.ready);
  const paired=dpr!==1;
  const n=await page.locator('.pg-art').count();
  assert.equal(n,paired?2:1,'Expected the fractional Chromium path');
  const scene=i=>page.locator('.pg-scenes button').nth(i);
  const selected=i=>page.waitForFunction(i=>document.querySelectorAll('.pg-scenes button')[i]
    .getAttribute('aria-pressed')==='true',i);
  const snapshot=()=>page.evaluate(()=>window.uploadLog);
  const drag=async()=>{
    const before=await snapshot();
    const grip=page.locator('.pg-grip');
    const box=await grip.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x,y-42,{steps:4});await page.mouse.up();
    await page.waitForFunction(y=>Math.abs(document.querySelector('.pg-grip').getBoundingClientRect().top-y)>10,box.y);
    const after=await snapshot();
    assert.deepEqual(after.sources,before.sources,'Photo uploaded during drag');
    assert.equal(after.allocations,before.allocations,'First drag created a backing buffer');
  };
  try{
    const first=await snapshot();
    assert.equal(first.sources.length,n);
    assert.equal(first.allocations,2*n);
    assert.equal(new Set(first.sources.map(s=>s.context)).size,n);
    await drag();
    await page.locator('[data-go=appearance]').click();
    for(const id of [1,2]){
      await scene(id).click();await selected(id);
      assert.equal((await snapshot()).sources.length,(id+1)*n);
    }
    if(paired&&!noBitmap){
      const active=await snapshot();
      assert.equal(active.components.length,3);
      assert.ok(active.components.every(x=>x.count===0));
      assert.ok(active.sources.every(x=>x.kind==='ImageBitmap'));
      await page.evaluate(()=>window.holdNext=true);
      await scene(0).click();
      await page.waitForFunction(()=>uploadLog.waiting);
      await scene(1).click();await selected(1);
      await page.evaluate(()=>window.release());
      await page.waitForFunction(()=>uploadLog.created===uploadLog.closed&&!uploadLog.waiting);
      assert.equal(await scene(1).getAttribute('aria-pressed'),'true');
      assert.equal((await snapshot()).sources.length,4*n,'Superseded image was published');
      await page.evaluate(()=>window.holdNext=true);
      await scene(0).click();
      await page.waitForFunction(()=>uploadLog.waiting);
      await scene(1).click();
      await page.evaluate(()=>window.release());
      await page.waitForFunction(()=>uploadLog.created===uploadLog.closed&&!uploadLog.waiting);
      assert.equal(await scene(1).getAttribute('aria-pressed'),'true');
      assert.equal((await snapshot()).sources.length,4*n,'Reselection left a stale upload pending');
    }else assert.equal((await snapshot()).created,0);
    const png=encode({width:2,height:2,data:Buffer.from([
      12,80,142,0, 66,180,72,255, 207,34,167,128, 251,255,255,64])});
    const upload=()=>page.locator('.pg-upload').setInputFiles({name:'alpha.png',mimeType:'image/png',buffer:png});
    await page.evaluate(()=>window.holdUpload=true);
    const prior=await snapshot();
    await upload();
    await page.waitForFunction(()=>uploadLog.waiting);
    await scene(paired&&!noBitmap?1:2).click();
    await page.evaluate(()=>window.release());
    await page.waitForFunction(()=>!uploadLog.waiting);
    const canceled=await snapshot();
    assert.equal(canceled.revoked,prior.revoked+1,'Canceled object URL leaked');
    assert.deepEqual(canceled.sources,prior.sources);
    await upload();
    await selected(3);
    const result=await snapshot();
    assert.equal(result.decodes,2,'Expected one decode per uploaded file');
    assert.equal(result.files,result.revoked+1);
    assert.equal(result.created,result.closed);
    assert.ok(result.sources.slice(-n).every(x=>x.kind==='HTMLImageElement'));
    assert.deepEqual(errors,[]);
    console.log('dpr',dpr,'fallback',noBitmap,'uploads',result.sources.length,'released',result.closed);
    results.push({dpr,noBitmap,...result});
  }finally{await page.close()}
}

try{
  await check(2.625,false);
  await check(2.625,true);
  await check(1,false);
}finally{
  await browser.close();
  writeFileSync(join(out,'report.json'),JSON.stringify(results,null,2));
}
