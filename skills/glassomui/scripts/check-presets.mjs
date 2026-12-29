#!/usr/bin/env node
// Compare an editable project to an independently exported, self-contained HTML.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {openTarget} from './verify/target.mjs';
import {settle} from './verify/interactions.mjs';
import {compare} from './verify/pixels.mjs';
import {styles} from './webview-css.mjs';

const {positionals,values}=parseArgs({allowPositionals:true,options:{reference:{type:'string'}}});
assert.equal(positionals.length,1,'node check-presets.mjs <new-dir> [--reference <trusted-skill-dir>]');
const kit=fileURLToPath(new URL('../',import.meta.url)),out=resolve(positionals[0]);
const source=values.reference?resolve(values.reference):kit;
const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
const write=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx'});
const report={reference:source,kit,results:[]};
mkdirSync(out);
for(const style of styles){
  execFileSync(python,[join(source,'scripts/export.py'),'demo',join(out,style+'.html'),'--style',style]);
  execFileSync(python,[join(kit,'scripts/export.py'),'project',join(out,style),'--preset','home','--style',style]);
}
const host=await openTarget(join(out,'prism.html'),out);
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--disable-background-networking','--force-color-profile=srgb','--disable-partial-raster',
      ...(process.env.CHROMIUM_PATH?[]:['--enable-unsafe-swiftshader'])]});
  report.browser=browser.version();
  async function capture(path,style,viewport){
    const mobile=viewport.width<500,errors=[];
    const page=await browser.newPage({viewport,locale:'ko-KR',deviceScaleFactor:1,isMobile:mobile,
      hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,160))});
      await page.route(/^https?:/,route=>{
        if(new URL(route.request().url()).origin===new URL(host.url).origin)return route.continue();
        errors.push('Unexpected external request');return route.abort();
      });
      await page.goto(new URL(path,host.url).href);
      await page.locator('#app[data-xg-background=photo][data-xg-render=lens]').waitFor({timeout:10000});
      await settle(page,10000);
      const root=page.locator('#app');
      for(const [key,value] of Object.entries({style,'requested-style':style,engine:'webgl2',theme:'dark'}))
        assert.equal(await root.getAttribute('data-xg-'+key),value,path+' '+key);
      assert.equal(await page.locator('#glass').inputValue(),'22');
      assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>/Pretendard/i.test(f.family)&&f.status==='loaded')));
      const image=await page.screenshot();
      assert.deepEqual(errors,[]);
      return image;
    }finally{await page.close()}
  }
  for(const style of styles)for(const viewport of [{width:390,height:844},{width:1280,height:800}]){
    const id=style+'-'+viewport.width;
    const ref=await capture(style+'.html',style,viewport);
    const app=await capture(style+'/index.html',style,viewport);
    write(id+'-demo.png',ref);
    write(id+'-app.png',app);
    const {diff,...match}=compare(ref,app,true);
    const again=compare(app,await capture(style+'/index.html',style,viewport));
    report.results.push({id,...match,repeat:again});
    if(diff)write(id+'-diff.png',diff);
    if(match.status!=='pass'||again.status!=='pass')process.exitCode=1;
    console.log(id,'changed pixels',match.pixels,'repeat',again.pixels);
  }
}finally{
  await browser?.close();host.close();
  write('report.json',JSON.stringify(report,null,2)+'\n');
}
