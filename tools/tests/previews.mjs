#!/usr/bin/env node
// Run against the extracted ZIP in file: mode. Exercise actual clicks and downloads.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [dir,out,mode] = process.argv.slice(2);
const reduced=mode==='--reduced';
const photo=mode==='--photo-fallback';
assert.ok(out && (!mode||reduced||photo),
  'Usage: node tools/tests/previews.mjs EXTRACTED_DEMOS FRESH_REPORT_DIR [--reduced|--photo-fallback]');
mkdirSync(out);
const engines=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const browser=await engines[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']}:{});
const context=await browser.newContext({viewport:{width:1366,height:860},locale:'ko-KR',
  reducedMotion:reduced?'reduce':'no-preference',acceptDownloads:true,serviceWorkers:'block'});
context.setDefaultTimeout(16000);
const errors=[];
context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
await context.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()});
const page=await context.newPage();
const url=pathToFileURL(resolve(dir,'index.html')).href;
let opened=0, saved=0;
const ready=style=>'[data-xg-style='+style+'][data-xg-requested-style='+style+'][data-xg-engine=webgl2][data-xg-render=lens]';
async function checkWidth(p) {
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow: '+await p.title());
}
async function visit(selector, expected, test) {
  const [app]=await Promise.all([context.waitForEvent('page'),page.locator(selector).click()]);
  try {
    await app.waitForSelector(expected);
    await app.evaluate(()=>document.fonts.ready);
    await checkWidth(app);
    if (test) await test(app);
    opened++;
  } finally {
    await app.close();
    await page.bringToFront();
  }
}
async function download(selector,key) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  assert.equal(await file.failure(),null);
  assert.match(file.suggestedFilename(),/\.html$/);
  const digest=await page.evaluate(async key=>{
    const html=demos.pages[key].map(n=>demos.chunks[n]).join('');
    const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(html));
    return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('');
  },key);
  assert.equal(createHash('sha256').update(readFileSync(await file.path())).digest('hex'),digest,key);
  await file.delete();
  saved++;
}
async function images() {
  await page.evaluate(async()=>{
    await Promise.all([...document.images].map(img=>img.decode()));
    await document.fonts.ready;
  });
}
try {
  await page.goto(url);
  assert.equal(await page.locator('#warning').isVisible(),false);
  assert.equal(await page.locator('#styles [aria-pressed=true]').getAttribute('data-style'),'prism');
  assert.equal(await page.locator('#views [aria-pressed=true]').getAttribute('data-view'),'gallery');
  for(const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    await images();
    await checkWidth(page);
    if (width===390 || width===1440) {
      await page.screenshot({path:join(out,'index-'+width+'.png'),fullPage:true});
    }
  }
  await page.locator('#guide').focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog').isVisible(),false);
  for(const view of ['gallery','modules','scroll']) {
    await page.locator('[data-view='+view+']').click();
    await images();
    await visit(view==='gallery'?'#preview':'#launch','#desk[data-page='+view+']'+ready('tactile'),async p=>{
      if (view==='gallery') {
        if (reduced) {
          await p.waitForSelector('#collection [data-xg-pane]');
          assert.ok(await p.locator('#film').evaluate(film=>film.paused));
        } else {
          await p.waitForSelector('canvas.wall-scene');
          if (photo) {
            // Opt in only when the browser cannot decode the bundled video.
            await p.waitForSelector('#film-play:disabled');
            assert.ok(await p.locator('#film').evaluate(v=>v.paused&&!v.hasAttribute('src')));
            assert.equal(await p.locator('#collection .film-tag').count(),0);
            await p.waitForSelector('#collection .in-frame');
            console.log('OK 3D wall, video replaced by photo');
          } else {
            await p.waitForFunction(()=>{const film=document.querySelector('#film');return film.muted&&!film.paused&&film.currentTime>.06});
          }
        }
        await p.locator('[data-view=modules]').click();
        await p.waitForSelector('#wave');
        await p.waitForFunction(()=>location.hash==='#modules'&&document.querySelector('#viewport').hidden);
        await p.locator('[data-view=scroll]').click();
        await p.waitForFunction(()=>location.hash==='#scroll'&&!document.querySelector('#scroll-study').hidden);
      } else if (view==='scroll') {
        await p.mouse.wheel(0,540);
        await p.waitForFunction(()=>scrollY>100);
      } else {
        assert.equal(await p.locator('#wave').getAttribute('aria-disabled'), String(reduced));
        if (!reduced) await p.locator('#wave').click();
      }
    });
    await download('#download','tactile-'+view);
    console.log('OK Tactile',view);
  }
  for(const style of ['prism','dew','tactile']) {
    await page.locator('[data-style='+style+']').click();
    await images();
    for(const [id,kind] of [['web','project'],['city','demo'],['catalog','catalog'],['still','gallery']]) {
      const key=kind+'-'+style;
      assert.equal(await page.locator('#'+id+' img').getAttribute('src'),'images/'+key+'.webp');
      await visit('#'+id+' a:first-child',ready(style),async p=>{
        if(kind==='project') {
          assert.ok(new URL(p.url()).pathname.endsWith('/web/'+style+'/index.html'));
          await p.locator('#settings').click();
          await p.waitForSelector('dialog[open]');
          const links=await p.locator('dialog a[href]').evaluateAll(list=>list.map(a=>a.href));
          assert.equal(links.length,4);
          for(const link of links) {
            await p.goto(link);
            await p.waitForSelector(ready(style));
            await checkWidth(p);
          }
        } else {
          await p.waitForSelector('[data-xg-background=photo]');
          if(kind==='demo') await p.locator('#settings').click();
          if(kind==='catalog') await p.locator('#cat-sheet-open').click();
          if(kind==='gallery') {
            await p.locator('#sets button').nth(1).click();
            await p.waitForFunction(()=>document.querySelector('#title').textContent==='Manhattan Bridge');
          }
        }
      });
      if(kind!=='project')await download('#'+id+' a.save',key);
    }
    console.log('OK',style,'4 apps and 4 templates');
  }
  await visit('#lens a:first-child','#prism-glassom[data-ready][data-surface]');
  await download('#lens a.save','prism');
  await visit('#home a:first-child','#prism-glassom[data-ready] .pg-grip');
  assert.equal(opened,17);
  assert.equal(saved,13);
  assert.deepEqual(errors,[]);
  console.log('OK',engine,browser.version(),opened,'launches,',saved,'HTML downloads, 12 templates, 5 widths, offline');
} finally {
  await browser.close();
}
