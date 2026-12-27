#!/usr/bin/env node
// node tools/tests/dew-edges.mjs <original-skill-dir> <skill-dir> <new-dir>
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {boundary,curves,unlinked} from './dew-boundary.mjs';
import {decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [original,candidate,dir]=process.argv.slice(2);
mkdirSync(dir);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas','--force-color-profile=srgb']});
const sample='<!doctype html><meta charset="utf-8"><style>body{margin:0;font:13px sans-serif}main{position:relative;width:100vw;height:100vh}article{position:absolute;left:16.5px;width:248px;border-radius:27px;height:91px;padding:22px 24px;top:22px}.pill{top:127px;height:54px;padding:18px}.tall{top:194px;height:182px}.last{top:390px;height:50px;padding:16px;}</style><main><article data-xg-pane>알림</article><article class="pill" data-xg-pane="pill">전체</article><article class="tall" data-xg-pane>사진</article><article class="last" data-xg-pane="pill">공간</article></main>';
async function scene(kit,dpr,theme,opacity,offset){
 const errors=[];
 const p=await browser.newPage({viewport:{width:284,height:446},deviceScaleFactor:dpr,locale:'ko-KR'});
 p.on('pageerror',e=>errors.push(e.message));
 await p.setContent(sample);
 await p.addStyleTag({path:join(kit,'assets/web/glassomui-all.css')});
 await p.addScriptTag({path:join(kit,'assets/web/glassomui.js')});
 await p.evaluate(({theme,opacity,offset})=>{
  for(const pane of document.querySelectorAll('article'))pane.style.left=(16+offset)+'px';
  const ui=window.ui=GlassomUI.mount(document.querySelector('main'),{style:'dew',local:true,theme,opacity,background(ctx,w,h){
    const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#8cdccc');g.addColorStop(.5,'#f6f6dc');g.addColorStop(.8,'#ffe9b0');g.addColorStop(1,'#92d6ad');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }});
  if(ui.engine!=='webgl2'||ui.style!=='dew')throw Error('wrong renderer');
 },{theme,opacity,offset});
 await p.evaluate(()=>document.fonts.ready);
 await p.waitForTimeout(150);
 const geom=await p.evaluate(curves);
 const buf=await p.screenshot({type:'png',scale:'device'});
 // The browser may resample the canvas if a CSS dimension times DPR is
 // fractional. Also check the pre-composited pixels with no filter footprint.
 const raw=Buffer.from(await p.evaluate(()=>{
   ui.render();
   return document.querySelector('.xg-surface').toDataURL().split(',')[1];
 }),'base64');
 await p.close();
 assert.deepEqual(errors,[]);
 return {buf,raw,geom};
}
const line=(img,y,f,l)=>{
 let min=255;
 for(let x=f;x<l;x++){
   const i=4*(y*img.width+x);
   min=Math.min(min,.2126*img.data[i]+.7152*img.data[i+1]+.0722*img.data[i+2]);
 }
 return +min.toFixed(0);
};

// For each row of the top-left arc, compare the darkest sample to the
// interpolated darkness of its neighbors. A one-row spike is a visible dot.
function roughness(buf,dpr){
 const img=decode(buf),rows=[];
 for(let y=Math.round(25*dpr);y<Math.round(50*dpr);y++)
   rows.push(line(img,y,Math.floor(11*dpr),Math.ceil(40*dpr)));
 const noise=rows.slice(1,-1).map((v,i)=>Math.abs(v-(rows[i]+rows[i+2])/2));
 return {rows,max:Math.max(...noise),mean:noise.reduce((a,b)=>a+b,0)/noise.length};
}

const cases=[];
try{
  for(const dpr of [1,1.25,1.5,2,2.625,3]){
    for(const [theme,opacity,offset] of [['light',50,.5],['light',0,0],['light',100,.25],
      ['light',50,.65625],['dark',50,.75],['dark',0,.125],['dark',100,.375]]){
      const args=[dpr,theme,opacity,offset],id=args.join('-');
      const a=await scene(original,...args),b=await scene(candidate,...args);
      assert.deepEqual(a.geom,b.geom);
      const fractional=b.geom.viewport.some(n=>!Number.isInteger(n*dpr));
      const {diff,...result}=boundary(a.buf,b.buf,b.geom,!fractional);
      const {diff:rawDiff,...raw}=boundary(a.raw,b.raw,b.geom,true);
      result.unlinked=unlinked(diff,rawDiff);
      const before=roughness(a.buf,dpr),after=roughness(b.buf,dpr);
      cases.push({id,...result,before,after,raw});
      for(const [label,buf] of Object.entries({before:a.buf,after:b.buf,diff}))
        if(buf)writeFileSync(join(dir,id+'-'+label+'.png'),buf);
      writeFileSync(join(dir,id+'-raw-diff.png'),rawDiff);
      if(result.outside||raw.outside||offset===.5)console.log(id,'max',before.max,after.max,'outside',result.outside,raw.outside);
    }
  }
  const avg=key=>cases.reduce((s,c)=>s+c[key].mean,0)/cases.length;
  console.log('mean fluctuation',avg('before'),avg('after'));
  assert.ok(cases.every(c=>c.pixels>0&&c.outside===0&&!c.unlinked&&c.raw.pixels>0&&c.raw.outside===0));
  assert.ok(avg('after')<avg('before')*.6,'Subpixel aliasing not reduced');
  assert.ok(cases[0].after.max<cases[0].before.max*.4,'Low-DPI corner remains jagged');
}finally{
  writeFileSync(join(dir,'report.json'),JSON.stringify({browser:browser.version(),cases},null,2));
  await browser.close();
}
