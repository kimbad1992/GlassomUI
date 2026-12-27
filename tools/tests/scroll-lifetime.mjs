// node tools/tests/scroll-lifetime.mjs <skill> <new-directory>
// Also run with PW_ENGINE=firefox or webkit to exercise real fallback paths.
import {layers,settle} from './layers.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const [kit,out]=process.argv.slice(2);
mkdirSync(out);
const engine=process.env.PW_ENGINE||'chromium';
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
const results={engine,version:browser.version(),checks:[],errors:[]};
try{
  for(const mode of ['native','disabled','interrupted']){
    const page=await browser.newPage({viewport:{width:430,height:310},deviceScaleFactor:1.5});
    page.on('pageerror',e=>results.errors.push(e.message));
    await layers(page,kit,{cpu:true,count:1,controls:false});
    await settle(page);
    const initial=await page.evaluate(mode=>{
      ui.destroy();
      window.faults=[];
      addEventListener('error',event=>faults.push(event.message),true);
      host.style.overflow='visible';
      cfg.local=false;
      window.scroller=document.createElement('section');
      scroller.style.cssText='position:relative;overflow:auto;width:390px;height:272px;scrollbar-width:none';
      scroller.append(front);
      const spacer=document.createElement('div');
      spacer.style.cssText='width:600px;height:480px';
      scroller.append(spacer);
      host.append(scroller);
      host.style.paddingBottom='60px';
      window.extent=()=>[scroller.scrollWidth,scroller.scrollHeight,
        document.scrollingElement.scrollWidth,document.scrollingElement.scrollHeight];
      const before=extent();
      const supported=typeof ScrollTimeline==='function';
      if(mode==='disabled')Object.defineProperty(window,'ScrollTimeline',{value:undefined});
      window.observed=[];
      const native=Element.prototype.animate;
      Element.prototype.animate=function(frames,...args){
        const marker=this.getRootNode()?.host?.classList?.contains('xg-scroll-marker');
        if(marker&&mode==='interrupted'&&frames.height)throw Error('Incomplete animation support');
        const animation=native.call(this,frames,...args);
        if(marker)observed.push(animation);
        return animation;
      };
      window.reads=0;
      const bounds=front.getBoundingClientRect;
      front.getBoundingClientRect=function(){reads++;return bounds.call(this)};
      host.dataset.xgScroll='viewport';
      scroller.dataset.xgScroll='self';
      attach();
      return {supported,before};
    },mode);
    const expected=mode==='native'&&initial.supported;
    if(engine==='chromium')assert.ok(initial.supported);
    const counts=[];
    async function check(count){
      await settle(page);
      const state=await page.evaluate(()=>({
        extent:extent(),
        markers:host.querySelectorAll('.xg-scroll-marker').length,
        exposed:document.getAnimations().length,
        active:observed.filter(a=>a.effect).length,
        visible:[...host.querySelectorAll('.xg-scroll-marker')].some(el=>
          !el.hasAttribute('aria-hidden')||el.offsetWidth||el.offsetHeight||el.shadowRoot),
        reads
      }));
      counts.push(state);
      assert.deepEqual(state.extent,initial.before);
      assert.equal(state.exposed,0);
      assert.equal(state.markers,expected?count:0);
      assert.equal(state.active,expected?count*2:0);
      assert.equal(state.visible,false);
      await page.waitForTimeout(190);
      assert.equal(await page.evaluate(()=>reads),state.reads,'Idle geometry loop');
      return state.reads;
    }
    const before=await check(2);
    const scroll=await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>{
        scroller.scrollTo(23,19);scrollTo(0,25);resolve();
      }));
      return [scroller.scrollLeft,scroller.scrollTop,scrollY];
    });
    assert.deepEqual(scroll,[23,19,25]);
    assert.ok((await check(2))>before,'Native scrolling never reached the renderer');
    await page.evaluate(()=>delete scroller.dataset.xgScroll);
    await check(1);
    await page.evaluate(()=>{scroller.dataset.xgScroll='viewport'});
    await check(1);
    await page.evaluate(()=>{scroller.dataset.xgScroll=''});
    await check(2);
    await page.evaluate(()=>scroller.querySelector('.xg-scroll-marker')?.remove());
    await check(2);
    await page.evaluate(()=>{delete host.dataset.xgScroll;ui.refresh()});
    await check(1);
    await page.evaluate(()=>{scroller.scrollTo(0,0);ui.destroy()});
    await check(0);
    await page.evaluate(()=>{attach();ui.render()});
    await check(1);
    await page.evaluate(()=>{ui.destroy();ui.destroy()});
    await check(0);
    const teardown=await page.evaluate(()=>({created:observed.length,faults,
      live:observed.filter(a=>a.effect||a.playState!=='idle').length}));
    assert.deepEqual(teardown.faults,[]);
    assert.equal(teardown.live,0);
    if(mode==='interrupted'&&initial.supported)assert.ok(teardown.created>0);
    results.checks.push({mode,initial,scroll,counts,teardown});
    console.log(engine,mode,expected,counts.length,teardown.created);
    await page.close();
  }
  assert.deepEqual(results.errors,[]);
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(results,null,2),{flag:'wx'});
  await browser.close();
}
