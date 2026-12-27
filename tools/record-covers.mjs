#!/usr/bin/env node
// Cover images for the four apps that can open in any of the three styles.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const out = resolve(process.argv[2] || '');
assert.ok(process.argv[2], 'Usage: node tools/record-covers.mjs FRESH_OUTPUT');
mkdirSync(out);
const src = join(out,'sources');
mkdirSync(src);
const exporter = fileURLToPath(new URL('../skills/glassomui/scripts/export.py', import.meta.url));
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
const errors = [];
try {
  for (const kind of ['project','demo','catalog','gallery']) {
    for (const style of ['prism','dew','tactile']) {
      const name = kind+'-'+style;
      const dest = join(src,name+(kind==='project'?'':'.html'));
      execFileSync(process.env.PYTHON || 'python3',[exporter,kind,dest,'--style',style]);
      const url = pathToFileURL(kind==='project'?join(dest,'index.html'):dest);
      const page = await browser.newPage({viewport:{width:840,height:504},locale:'ko-KR',reducedMotion:'reduce'});
      page.on('pageerror',e=>errors.push(e.message));
      await page.route(/^https?:/,r=>{errors.push('Unexpected network request');return r.abort()});
      await page.goto(url.href);
      await page.waitForSelector('[data-xg-engine=webgl2][data-xg-render=lens][data-xg-style='+style+']');
      if (kind==='demo') await page.waitForFunction(()=>!document.querySelector('#gallery').disabled);
      if (kind!=='project') await page.waitForSelector('[data-xg-background=photo]');
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
      });
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const image = await page.screenshot();
      execFileSync('ffmpeg',['-nostdin','-n','-loglevel','error','-i','pipe:0','-frames:v','1',
        '-c:v','libwebp','-quality','88','-compression_level','6',join(out,name+'.webp')],{input:image});
      await page.close();
      console.log(name);
    }
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
