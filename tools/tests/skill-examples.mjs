// Compile the actual React and Vue blocks from the installed skill's web guide.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [source,dest]=process.argv.slice(2);
const kit=resolve(source),out=resolve(dest);
mkdirSync(out);
const require=createRequire(join(out,'package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {build}=require('esbuild');
const {parse,compileScript}=require('@vue/compiler-sfc');
const modulePath=file=>pathToFileURL(join(kit,'scripts/verify',file+'.mjs'));
const {openTarget}=await import(modulePath('target'));
const {settle}=await import(modulePath('interactions'));
const {compare}=await import(modulePath('pixels'));
const write=(file,text)=>writeFileSync(join(out,file),text,{flag:'wx'});
execFileSync(process.env.PYTHON||'python3',[join(kit,'scripts/export.py'),'web',join(out,'glass'),'--style','dew']);
copyFileSync(join(kit,'assets/demo/wallpapers/skyline.webp'),join(out,'photo.webp'));
const blocks=readFileSync(join(kit,'references/web.md'),'utf8').split('```').filter((_,i)=>i%2);
const sample=prefix=>blocks.find(s=>s.startsWith(prefix)).split('\n').slice(1).join('\n');
write('Screen.jsx',sample('jsx\n'));
const {descriptor,errors}=parse(sample('vue\n'),{filename:'Screen.vue'});
assert.deepEqual(errors,[]);
write('Screen.mjs',compileScript(descriptor,{id:'screen',inlineTemplate:true}).content);
write('loader.mjs',sample('js\n// 루트 하나당')+'\nexport {photoLoader};');
const entries={
  react:`import {createRoot} from 'react-dom/client';
    import {StrictMode} from 'react';
    import {GlassScreen} from './Screen.jsx';
    const app=createRoot(document.querySelector('#app'));
    window.show=props=>app.render(<StrictMode><GlassScreen {...props}>
      <button onClick={()=>window.clicks++}>필터</button>
    </GlassScreen></StrictMode>);`,
  vue:`import {createApp,h,shallowRef} from 'vue';
    import Screen from './Screen.mjs';
    const state=shallowRef({});
    const app=createApp({render:()=>h(Screen,state.value,()=>h('button',{onClick:()=>window.clicks++},'필터'))});
    app.mount('#app');
    window.show=props=>{state.value=props};`
};
for(const [name,entry] of Object.entries(entries)){
  await build({stdin:{contents:entry+`
    window.clicks=0;
    window.show({});
    window.cleanup=()=>app.unmount();
    import {photoLoader} from './loader.mjs';
    window.photoLoader=photoLoader;`,resolveDir:out,loader:'jsx'},jsx:'automatic',
    bundle:true,format:'esm',define:{'process.env.NODE_ENV':'"development"'},outfile:join(out,name+'.js')});
  write(name+'.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="./glass/glassomui-all.css">
    <style>body{margin:0}article{min-height:250px}button{min-height:44px}</style>
    <div id="app"></div><script type="module" src="./`+name+`.js"></script></html>`);
}
const host=await openTarget(join(out,'react.html'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try{
  for(const name of Object.keys(entries)){
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',error=>errors.push(error.message));
    p.setDefaultTimeout(6500);
    await p.goto(new URL(name+'.html',host.url).href);
    await p.waitForSelector('main[data-xg-style=dew][data-xg-render=lens]');
    assert.equal(await p.locator('canvas.xg-surface').count(),1);
    await p.evaluate(async()=>{
      const photo=new Image();
      photo.src='photo.webp';
      await photo.decode();
      window.scene=document.createElement('canvas');
      scene.width=520;scene.height=540;
      const ctx=scene.getContext('2d');
      ctx.filter='grayscale(1)';
      ctx.drawImage(photo,0,0,520,540);
      window.update=background=>show({material:'tactile',theme:'light',opacity:22,background,finish:'spectrum'});
      update(photo);
    });
    await p.waitForSelector('main[data-xg-style=tactile][data-xg-theme=light][data-xg-background=photo] article[data-xg-pane][data-xg-finish=spectrum]');
    await settle(p,5000);
    const photo=await p.screenshot();
    assert.equal(await p.locator('main').evaluate(el=>Number(getComputedStyle(el).getPropertyValue('--xg-veil'))),.22);
    await p.evaluate(()=>update(scene));
    await settle(p,5000);
    assert.ok(compare(photo,await p.screenshot()).pixels>3000,'Filtered scene must reach the renderer');
    await p.getByRole('button',{name:'필터'}).press('Enter');
    assert.equal(await p.evaluate(()=>clicks),1);
    await p.evaluate(()=>show({material:'prism',theme:'dark',opacity:64}));
    await p.waitForSelector('main[data-xg-style=prism][data-xg-theme=dark]');
    assert.equal(await p.locator('canvas.xg-surface').count(),1);
    assert.deepEqual(await p.evaluate(async()=>{
      const seen=[];
      const loader=photoLoader({update:({background})=>seen.push(background.src.split('?').pop())},()=>seen.push('error'));
      await Promise.all([loader.select('photo.webp?old'),loader.select('photo.webp?new')]);
      const pending=loader.select('photo.webp?cancelled');
      loader.cancel();await pending;
      await loader.select('missing.webp');
      return seen;
    }),['new','error']);
    await p.evaluate(()=>{window.root=document.querySelector('main');cleanup()});
    await p.waitForFunction(()=>!root.isConnected&&!root.hasAttribute('data-xg-root')&&!root.querySelector('.xg-surface'));
    assert.deepEqual(errors,[]);
    console.log(name,'documented component, default, photo, filtered canvas, props, keyboard, teardown OK');
    await p.close();
  }
}finally{await browser.close();host.close()}
