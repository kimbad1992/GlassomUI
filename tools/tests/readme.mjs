#!/usr/bin/env node
// Run the unedited README example against the projects shipped with the demo ZIP.
import assert from 'node:assert/strict';
import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const [dir, out] = process.argv.slice(2);
assert.ok(out, 'Usage: node tools/tests/readme.mjs EXTRACTED_DEMOS FRESH_REPORT_DIR');
const root = fileURLToPath(new URL('../../', import.meta.url));
const readme = readFileSync(join(root, 'README.md'), 'utf8').replaceAll('\r\n', '\n');
const code = readme.match(/```html\n([\s\S]*?)\n```/);
assert.ok(code && code[1].includes('GlassomUI.mount'), 'Missing README style picker');
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const styles = ['prism', 'dew', 'tactile'];
mkdirSync(out);
for (const style of styles) {
  cpSync(join(dir, 'web', style, 'glass'), join(out, style, 'glass'), {recursive:true});
  writeFileSync(join(out, style, 'style-picker.html'), code[1]);
}
for (const engine of ['webgl2', 'canvas2d']) {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
      ...(engine==='canvas2d'?['--disable-webgl']:[])]});
  const errors = [];
  try {
    for (const start of styles) {
      const p = await browser.newPage({viewport:{width:320,height:680},locale:'ko-KR'});
      p.on('pageerror',e=>errors.push(e.message));
      await p.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort()});
      await p.goto(pathToFileURL(resolve(out,start,'style-picker.html')).href);
      const app = p.locator('#app');
      assert.equal(await app.getAttribute('data-xg-engine'), engine);
      const button = name=>p.locator('button[data-style='+name+']');
      assert.equal(await button('dew').isDisabled(),engine==='canvas2d');
      async function expectStyle(requested) {
        const real = engine==='canvas2d' && requested==='dew'?'prism':requested;
        assert.equal(await app.getAttribute('data-xg-requested-style'), requested);
        assert.equal(await app.getAttribute('data-xg-style'), real);
        assert.equal(await p.locator('button[aria-pressed=true]').getAttribute('data-style'), real);
        const label = real===requested?real:requested+' → '+real;
        assert.equal(await p.locator('#current').textContent(),label+' · '+engine);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      await expectStyle(start);
      await p.screenshot({path:join(out,engine+'-'+start+'.png')});
      for (const name of ['tactile','prism','dew','tactile']) {
        if (await button(name).isDisabled()) continue;
        await button(name).focus();
        await p.keyboard.press('Enter');
        await expectStyle(name);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    console.log('OK README',engine,'three defaults, keyboard transitions, status, 320px');
  } finally {await browser.close()}
}
