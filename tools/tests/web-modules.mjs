#!/usr/bin/env node
// Export to an independent host with react, react-dom, vue, typescript,
// esbuild and playwright installed in it or a parent folder.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {openTarget} from '../../skills/glassomui/scripts/verify/target.mjs';
import {auditRoots} from '../../skills/glassomui/scripts/verify/ui.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [kit,destination]=process.argv.slice(2);
const out=resolve(destination);
mkdirSync(out);
const require=createRequire(join(out,'package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {build}=require('esbuild');
const put=(name,content)=>writeFileSync(join(out,name),content,{flag:'wx'});
put('package.json',JSON.stringify({private:true,type:'module',sideEffects:false}));
execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
  [join(kit,'scripts/export.py'),'web',join(out,'glass')]);
const runtime=await import(pathToFileURL(join(out,'glass/glassomui.mjs')));
assert.equal(globalThis.GlassomUI,undefined);
assert.throws(()=>runtime.mount(null),/browser/);
assert.equal(runtime.default.mount,runtime.mount);
assert.equal(runtime.version,'4.0.0');
assert.ok(require('./glass/glassomui-tailwind.preset.js').theme.extend.colors);
put('contracts.mts',`
import glass, {mount,version,type GlassomInstance} from './glass/glassomui.mjs';
const root = document.createElement('main');
const ui: GlassomInstance = mount(root, {local:true, style:'dew',
  background(ctx,w,h,light) {ctx.fillStyle=light?'white':'blue';ctx.fillRect(0,0,w,h)}});
ui.update({style:'tactile',theme:'light',opacity:55}); ui.transition({style:'prism'}, root);
ui.transition({contrast:true},{clientX:2,clientY:4});
ui.refresh(); ui.render(); ui.invalidate(); ui.destroy();
glass.mount(root).destroy();
console.log(version, ui.motion, ui.style, ui.engine, ui.opacity);
// @ts-expect-error Local mode is fixed at mount.
ui.update({local:false});
// @ts-expect-error Unknown styles must be rejected.
ui.update({style:'glass'});
`);
execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'--noEmit','--strict',
  '--module','NodeNext','--target','ES2022','contracts.mts'],{cwd:out,stdio:'inherit'});

const scripts={
  classic:`const {mount}=window.GlassomUI;`,
  module:`import {mount} from './glass/glassomui.mjs';`,
  react:`
    import React,{createElement as h,StrictMode,useLayoutEffect,useRef,useState} from 'react';
    import {createRoot} from 'react-dom/client';
    import {mount} from './glass/glassomui.mjs';
    const app=createRoot(document.querySelector('#app'));
    function Panel(){
      const ref=useRef(null), ui=useRef(null);
      const [x,setX]=useState(0);
      useLayoutEffect(()=>{
        ui.current=mount(ref.current,options);
        return ()=>{ui.current.destroy();ui.current=null};
      },[]);
      return h('main',{ref},h('article',{'data-xg-pane':'',style:{translate:x+'px 0'}},
        h('button',{onClick:()=>{setX(36);advance(ui.current)}},'상태')));
    }
    app.render(h(StrictMode,null,h(Panel)));
    window.cleanup=()=>app.unmount();`,
  vue:`
    import {createApp,h,ref,onMounted,onBeforeUnmount} from 'vue';
    import {mount} from './glass/glassomui.mjs';
    const app=createApp({setup(){
      const el=ref(null), x=ref(0);
      let ui;
      onMounted(()=>{ui=mount(el.value,options)});
      onBeforeUnmount(()=>ui.destroy());
      return ()=>h('main',{ref:el},h('article',{'data-xg-pane':'',style:{translate:x.value+'px 0'}},
        h('button',{onClick:()=>{x.value=36;advance(ui)}},'상태')));
    }});
    app.mount('#app');
    window.cleanup=()=>app.unmount();`
};
const plain=`
 const root=document.createElement('main');
 root.innerHTML='<article data-xg-pane style="translate:0px 0"><button>상태</button></article>';
 document.querySelector('#app').append(root);
 const ui=mount(root,options);
 root.querySelector('button').onclick=()=>{
   root.firstElementChild.nextElementSibling.style.translate='36px 0';
   advance(ui);
 };
 window.cleanup=()=>ui.destroy();`;
for(const [name,script] of Object.entries(scripts)){
  const direct=name==='classic'||name==='module';
  const js="const options={local:true,theme:'dark'};const advance=ui=>ui.update({style:ui.style==='prism'?'dew':'tactile'});"+script+(direct?plain:'');
  if(direct)put(name+'.js',js);
  else await build({stdin:{contents:js,resolveDir:out},bundle:true,format:'esm',
    define:{'process.env.NODE_ENV':'"development"'},outfile:join(out,name+'.js')});
  put(name+'.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
    <link rel="stylesheet" href="./glass/glassomui-all.css">
    <style>body{margin:0}main{width:480px;height:326px;overflow:clip}
    article{margin:32px;padding:20px;width:290px;height:178px}button{height:44px;width:86px}</style>
    <div id="app"></div>${name==='classic'?'<script src="./glass/glassomui.js"></script>':''}
    <script type="module" src="./${name}.js"></script></html>`);
}
const target=await openTarget(join(out,'classic.html'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas']});
try{
  for(const name of Object.keys(scripts)){
    const page=await browser.newPage({viewport:{width:480,height:326},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log(name,e.message)});
    page.setDefaultTimeout(6000);
    await page.goto(new URL(name+'.html',target.url).href);
    for(const style of ['prism','dew','tactile']){
      if(style!=='prism')await page.getByRole('button',{name:'상태'}).click();
      await page.waitForSelector('[data-xg-style='+style+'][data-xg-render=lens]');
      await page.waitForTimeout(270);
      const report=await page.evaluate(auditRoots,runtime.version);
      assert.equal(report.length,1);assert.equal(report[0].engine,'webgl2');
      assert.deepEqual(report[0].violations,[]);
      assert.equal((await page.locator('article').boundingBox()).x,style==='prism'?32:68);
      const png=await page.screenshot();
      put(name+'-'+style+'.png',png);
      const reference=readFileSync(join(out,'classic-'+style+'.png'));
      assert.equal(compare(reference,png).pixels,0,name+' '+style);
    }
    await page.evaluate(()=>window.cleanup());
    await page.waitForTimeout(180);
    assert.equal(await page.locator('[data-xg-root],.xg-surface,[data-xg-own]').count(),0);
    assert.deepEqual(errors,[]);
    console.log(name,'mount, update, pixels and disposal OK');
    await page.close();
  }
}finally{await browser.close();target.close()}
