#!/usr/bin/env node
// Export to an independent host with react, react-dom, vue, typescript,
// esbuild and playwright installed in it or a parent folder.
// BUNDLERS=1 adds Vite, webpack, mini-css-extract-plugin, css-loader,
// Tailwind CSS v3 and PostCSS. VERIFY_BUNDLES=1 runs the installed skill
// against the same apps, including their production entry points.
import {createRequire} from 'node:module';
import {execFileSync,spawnSync} from 'node:child_process';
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
const preset=require('./glass/glassomui-tailwind.preset.js');
assert.ok(preset.theme.extend.colors);
if(process.env.BUNDLERS==='1'){
  const postcss=require('postcss'),tailwind=require('tailwindcss');
  const classes={
    'font-xg':['font-family','--xg-font'],
    'text-xg-ink':['color','--xg-ink'],
    'rounded-xg-card':['border-radius','--xg-radius-card'],
    'p-xg-pad':['padding','--xg-card-pad'],
    'shadow-xg-float':['--tw-shadow','--xg-lift-float'],
    'max-w-xg-shell':['max-width','--xg-container-max']
  };
  const sheet=await postcss([tailwind({
    presets:[preset],corePlugins:{preflight:false},
    content:[{raw:'<article class="'+Object.keys(classes).join(' ')+'"></article>'}]
  })]).process('@tailwind utilities;', {from:undefined});
  for(const [name,[prop,token]] of Object.entries(classes)){
    let count=0;
    sheet.root.walkRules('.'+name,r=>r.walkDecls(prop,d=>{
      assert.ok(d.value.includes('var('+token+')'),name+' linked to '+token);
      count++;
    }));
    assert.equal(count,1,name+' must resolve to one utility');
  }
  put('tailwind.css',sheet.css);
  console.log('Tailwind',require('tailwindcss/package.json').version,'six token groups OK');
}
put('contracts.mts',`
import glass, {mount,version,type GlassomInstance} from './glass/glassomui.mjs';
const root = document.createElement('main');
const ui: GlassomInstance = mount(root, {local:true, style:'dew',
  background(ctx,w,h,light) {ctx.fillStyle=light?'white':'blue';ctx.fillRect(0,0,w,h)}});
ui.update({theme:'light',opacity:55}); ui.transition({style:'prism'}, root);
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
        h('button',{onClick:()=>{setX(36);ui.current.update({style:'dew'})}},'상태')));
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
        h('button',{onClick:()=>{x.value=36;ui.update({style:'dew'})}},'상태')));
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
   ui.update({style:'dew'});
 };
 window.cleanup=()=>ui.destroy();`;
const files={};
// The host owns pointer input. The kit should also follow a drag submitted
// by a delegated handler outside the component's mount/update lifecycle.
const drag=`
 const area=document.querySelector('#app');
 let anchor;
 area.addEventListener('pointerdown',event=>{
   const el=event.target;
   if(!el.matches('article'))return;
   anchor=event.clientX;el.setPointerCapture(event.pointerId);
 });
 area.addEventListener('pointermove',event=>{
   const el=event.target;
   if(event.buttons&&el.matches('article')&&el.hasPointerCapture(event.pointerId))
     el.style.translate=(event.clientX-anchor)+'px 0';
 });
`;
for(const [name,script] of Object.entries(scripts)){
  const direct=name==='classic'||name==='module';
  const js="const options={local:true,theme:'dark'};"+script+(direct?plain:'')+drag;
  if(direct)put(name+'.js',js);
  else await build({stdin:{contents:js,resolveDir:out},bundle:true,format:'esm',
    define:{'process.env.NODE_ENV':'"development"'},outfile:join(out,name+'.js')});
  files[name]={css:'./glass/glassomui-all.css',js:'./'+name+'.js'};
  if(!direct&&process.env.BUNDLERS==='1'){
    const {production}=await import('./production.mjs');
    Object.assign(files,await production(require,out,name,js));
  }
}
for(const [name,file] of Object.entries(files)){
  put(name+'.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
    <link rel="stylesheet" href="${file.css}">
    <style>body{margin:0}main{width:480px;height:326px;overflow:clip}
    article{margin:32px;padding:20px;width:290px;height:178px}button{height:44px;width:86px}</style>
    <div id="app"></div>${name==='classic'?'<script src="./glass/glassomui.js"></script>':''}
    <script type="module" src="${file.js}"></script></html>`);
}
const target=await openTarget(join(out,'classic.html'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas']});
try{
  for(const name of Object.keys(files)){
    const page=await browser.newPage({viewport:{width:480,height:326},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.log(name,e.message)});
    page.setDefaultTimeout(6000);
    await page.goto(new URL(name+'.html',target.url).href);
    for(const style of ['prism','dew']){
      if(style==='dew')await page.getByRole('button',{name:'상태'}).click();
      await page.waitForSelector('[data-xg-style='+style+'][data-xg-render=lens]');
      await page.waitForTimeout(270);
      const report=await page.evaluate(auditRoots,runtime.version);
      assert.equal(report.length,1);assert.equal(report[0].engine,'webgl2');
      assert.deepEqual(report[0].violations,[]);
      assert.equal((await page.locator('article').boundingBox()).x,style==='dew'?68:32);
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

if(process.env.VERIFY_BUNDLES==='1'){
  const cli=resolve(kit,'scripts/verify-project.mjs');
  const cwd={cwd:out,encoding:'utf8'};
  for(const [name,{css,js}] of Object.entries(files)){
    const direct=['classic','module'].includes(name);
    // Pin only the artifacts built locally above. No hashes from a page
    // response are used as their own expected value.
    const pins=direct?{}:JSON.parse(execFileSync(process.execPath,[cli,'--assets',js,css],cwd));
    const config={...pins,platform:'web',device:'production-test',scenario:'drag then switch',
      width:480,height:326,timeout:18000,build:name,target:name+'.html',ready:'main[data-xg-root]',
      roots:[{selector:'main',style:'prism',engine:'webgl2'}],
      actions:[
        {type:'drag',target:'article',delta:[72,0],steps:8,motion:{pane:'article',foreground:'article button'}},
        {type:'click',target:{role:'button',name:'상태'},expect:{target:'main',attribute:'data-xg-style',equals:'dew'}}
      ],
      baseline:'verify-classic/visual',output:'verify-'+name};
    const file=name+'.json';
    put(file,JSON.stringify(config,null,2));
    const run=spawnSync(process.execPath,[cli,'--config',file],{...cwd,timeout:150000});
    assert.equal(run.status,2,run.stdout+' '+run.stderr);
    const {checks}=JSON.parse(readFileSync(join(out,config.output,'report.json')));
    for(const check of ['project','motion','accessibility'])assert.equal(checks[check].status,'pass',name+' '+check);
    assert.equal(checks.motion.samples,17);
    assert.equal(checks.project.assets.expected.source,direct?'skill':'pinned');
    assert.equal(checks.pixels.status,name==='classic'?'unverified':'pass',name+' '+checks.pixels.reason);
    assert.equal(checks.pixels.images.length,6);
    console.log(name,'project verified',checks.motion.samples,'submissions, pixels',checks.pixels.status);
  }
}
