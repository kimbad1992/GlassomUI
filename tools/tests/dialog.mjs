#!/usr/bin/env node
// node tools/tests/dialog.mjs <exported-demo.html> <new-dir>
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const [demo,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-background-networking']});
const rows=[];
const sections={settings:'options',photo:'pictures',detail:'status'};
try{
  for(const [width,height,deviceScaleFactor] of [[1280,800,1],[393,660,2.625]]){
    for(const [idle,first] of [['native','settings'],['native','photo'],['native','detail'],
      ['none','settings'],['early','photo'],['busy','detail'],['ready','settings'],
      ['focus','detail'],['hover','photo']]){
      const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,
        reducedMotion:'no-preference',locale:'ko-KR'});
      page.setDefaultTimeout(7000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(mode=>{
        if(mode==='native')return;
        if(mode==='none'){window.requestIdleCallback=undefined;return}
        window.requestIdleCallback=callback=>{window.warm=()=>callback({timeRemaining:()=>mode==='busy'?0:30});return 1};
      },idle);
      await page.goto(pathToFileURL(resolve(demo)).href);
      await page.waitForSelector('#app[data-xg-background=photo][data-xg-render=lens]');
      await page.evaluate(()=>document.fonts.ready);
      if(idle==='ready'||idle==='busy'||idle==='early')await page.waitForFunction(()=>!!window.warm);
      if(idle==='ready'||idle==='busy')await page.evaluate(()=>window.warm());
      await page.waitForTimeout(650);
      const closed=async()=>page.evaluate(()=>{
        const sheet=document.getElementById('sheet');
        const got=document.activeElement;
        sheet.querySelector('#close').focus({preventScroll:true});
        return {ready:sheet.hasAttribute('data-prepared'),right:sheet.getBoundingClientRect().right,
          focusStayed:got===document.activeElement,open:sheet.open,
          painted:!!sheet.querySelector('.xg-wash[data-xg-painted]'),
          overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
      });
      const state=await closed();
      assert.equal(state.open,false);
      assert.ok(state.focusStayed&&state.right<=0&&!state.painted&&state.overflow===0,JSON.stringify(state));
      if(idle!=='native')assert.equal(state.ready,idle==='ready');
      assert.equal(await page.getByRole('dialog').count(),0);
      const times=[];
      for(const id of [first,'settings','photo','detail']){
        const button=page.locator('#'+id);
        if(idle==='hover'&&!times.length)await button.hover();
        await button.focus();
        if((idle==='focus'||idle==='hover')&&!times.length){
          await page.evaluate(()=>window.warm());
          await page.waitForTimeout(90);
          const prep=await closed();
          assert.ok(prep.focusStayed&&prep.ready&&!prep.painted&&prep.right<=0);
          assert.equal(await page.getByRole('dialog').count(),0);
          assert.equal(await page.locator('#sheet section:not([hidden])').getAttribute('id'),sections[id]);
        }
        const duration=await button.evaluate(el=>{
          const start=performance.now();el.click();return performance.now()-start;
        });
        times.push(duration);
        const dialog=page.getByRole('dialog');
        await dialog.waitFor({state:'visible'});
        assert.deepEqual(await dialog.evaluate(el=>({
          focus:document.activeElement.id,prepared:el.hasAttribute('data-prepared'),
          visible:[...el.querySelectorAll('.sheet-body>section')].filter(s=>!s.hidden).map(s=>s.id),
          active:el.matches(':modal'),scroll:el.querySelector('.sheet-body').scrollTop
        })),{focus:'close',prepared:false,visible:[sections[id]],active:true,scroll:0});
        if(idle==='early'&&times.length===1)await page.evaluate(()=>window.warm());
        await dialog.locator('.xg-wash[data-xg-painted]').waitFor({state:'attached'});
        await page.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>
          a.effect?.getComputedTiming().endTime<Infinity).map(a=>a.finished)));
        if(times.length%2)await page.keyboard.press('Escape');
        else await dialog.locator('#close').click();
        await page.locator('#sheet').waitFor({state:'hidden'});
        assert.equal(await button.evaluate(el=>document.activeElement===el),true);
        assert.equal((await closed()).ready,false);
      }
      assert.deepEqual(errors,[]);
      rows.push({width,idle,first,state,times});
      console.log(width,idle,first,state.ready,times[0].toFixed(2));
      await page.close();
    }
  }
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(rows,null,2),{flag:'wx'});
  await browser.close();
}
