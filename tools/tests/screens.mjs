#!/usr/bin/env node
// Export fresh HTML in a new directory, then exercise real entry points.
// node tools/tests/screens.mjs <skill-dir> <new-dir> [reference-dir]
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {curves} from './dew-boundary.mjs';

const [skill, output, reference] = process.argv.slice(2);
const require = createRequire(resolve('package.json'));
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
mkdirSync(output);
const file = name => join(output, name);
const previous = name => join(reference || output, name);
const save = (name, data) => writeFileSync(file(name), data, {flag:'wx'});
for (const [kind, name] of [['prism','prism.html'], ['demo','demo.html'], ['gallery','gallery.html'],
  ['catalog','catalog.html'], ['templates','app'], ['web','app/glass']]) {
  execFileSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
    [join(skill, 'scripts/export.py'), kind, file(name)]);
}

// Fix the raster backend for pixel comparisons. WebGL still runs on the
// detected device. Do not use these switches for real-time measurements.
const args=['--disable-background-networking','--force-color-profile=srgb',
  '--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas'];
// A second comparison can isolate damage-dependent backdrop blur in Blink.
// Both builds need their own fresh repeats under these exact flags. Never
// compare those bitmaps with a run that used incremental rasterization.
if(process.env.FULL_RASTER==='1')args.push('--disable-partial-raster','--disable-partial-swap');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
const report = {browser:browser.version(), args, errors:[], captures:[]};
const old = reference && JSON.parse(readFileSync(previous('report.json')));
const sizes = [[1280,800,1], [390,844,2], [393,660,2.625], [1440,540,1.25], [900,670,1.5]];
const settle = p => p.evaluate(async () => {
  await document.fonts.ready;
  const tick = () => new Promise(r => requestAnimationFrame(r));
  for (let i=0; i<5; i++) await tick();
  await Promise.allSettled(document.getAnimations().filter(a => a.effect?.getComputedTiming().endTime < Infinity)
    .map(a => a.finished));
  await tick();
  await tick();
});
async function scenario(app, [width,height,dpr], cpu, run) {
  const prism = app === 'prism';
  const p = await browser.newPage({viewport:{width,height}, deviceScaleFactor:dpr,
    locale:'ko-KR', timezoneId:'Asia/Seoul', reducedMotion:'reduce', serviceWorkers:'block'});
  const group = [app.split('/').pop(), width, height, dpr, cpu?'cpu':'gpu'].join('-');
  p.setDefaultTimeout(12000);
  p.on('pageerror', e => report.errors.push([group,e.message]));
  await p.clock.setFixedTime(new Date('2026-01-15T03:21:00Z'));
  await p.addInitScript(cpu => {
    addEventListener('xg-error', e => {throw e.detail}, true);
    if (cpu) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type,...args) {
        return type==='webgl2' ? null : original.call(this,type,...args);
      };
    }
  }, cpu);
  await p.goto(pathToFileURL(file(app+'.html')).href + (prism?'#home':''));
  await p.waitForSelector(prism ? '#prism-glassom[data-ready][data-surface]' :
    app==='demo' || app==='catalog' ? '[data-xg-render=lens][data-xg-background=photo]' : '[data-xg-render=lens]');
  await settle(p);
  const info = await p.evaluate(() => {
    const surface = document.querySelector('.pg-art,.xg-surface');
    const gl = surface.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {gpu:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      desynchronized:gl?.getContextAttributes().desynchronized, dpr:devicePixelRatio};
  });
  assert.equal(!!info.gpu, !cpu, group);
  if (!cpu) {
    report.gpu ??= info.gpu;
    assert.equal(info.gpu,report.gpu,'Renderer changed during capture');
  }
  const click = selector => p.locator(selector).first().evaluate(el => el.click());
  const capture = async name => {
    await settle(p);
    const id = group+'-'+name;
    const png = await p.screenshot({type:'png', caret:'initial', scale:'device'});
    assert.equal(png.readUInt32BE(16),Math.round(width*dpr));
    assert.equal(png.readUInt32BE(20),Math.round(height*dpr));
    const result = {id, run, ...info, geometry:await p.evaluate(curves)};
    if (!run) save(id+'.png', png);
    if (reference || run) {
      const expected = readFileSync(previous(id+'.png'));
      const {diff,...match} = compare(expected, png, true);
      Object.assign(result, match);
      if (match.status !== 'pass') {
        console.log(id, run, match);
        if (run) save(id+'-'+run+'-actual.png',png);
        if (diff) save(id+'-'+run+'-diff.png', diff);
      }
    }
    report.captures.push(result);
  };
  const drag = async selector => {
    const {x,y,width:w,height:h} = await p.locator(selector).first().boundingBox();
    const left=x+w/2, top=y+h/2;
    await p.mouse.move(left,top);
    await p.mouse.down();
    await settle(p);
    await p.mouse.move(left+Math.round(width*.08),top-52);
    await capture('drag');
    await p.mouse.move(left-12,top+28);
    await capture('reverse');
    await p.mouse.up();
    await p.mouse.move(0,0);
    await capture('release');
  };
  await capture('start');
  if (prism) {
    await drag('.pg-grip');
    await click('.pg-sun');
    await capture('night');
    await click('.pg-summary');
    await capture('modal');
    await click('.pg-close');
    await click('[data-go=devices]');
    await capture('devices');
    await click('[data-go=appearance]');
    await capture('appearance');
    await click('[data-go=study]');
    await capture('study');
  } else if (app==='demo') {
    await click('#settings');
    await capture('sheet');
    for (const style of cpu ? ['prism'] : ['prism','dew']) {
      await click('[data-style='+style+']');
      assert.equal(await p.locator('#app').getAttribute('data-xg-style'),style);
      for (const value of [0,50,100]) {
        await p.locator('#sheet-haze').evaluate((input,n) => {
          input.valueAsNumber=n;
          input.dispatchEvent(new Event('input',{bubbles:true}));
        },value);
        await p.waitForTimeout(220); // let the 160 ms tint layer merge
        await capture(style+value);
      }
    }
    await click('#close');
    await click('#theme');
    await capture('light');
    await click('#gallery');
    await p.waitForSelector('#wordmark');
    await drag('#wordmark');
  } else if (app==='catalog') {
    await click('#cat-theme');
    await capture('light');
    if (!cpu) await click('[data-style=dew]');
    await click('#cat-sheet-open');
    await capture('nested');
  } else if (app==='gallery') {
    await drag('#lens');
    await click('#shape');
    await capture('round');
    await click('#tone');
    await click('#shape');
    await capture('rect');
  }
  await p.close();
}
try {
  for (let run=0; run<(reference ? 1 : 3); run++) {
    for (const size of sizes) {
      const main = size[0]===390 || size[0]===1280;
      const apps = main ? ['prism','demo','catalog','gallery','app/dashboard','app/list-filter',
        'app/settings-sheet','app/starter-minimal'] : ['prism','demo'];
      for (const app of apps) {
        await scenario(app,size,false,run);
        if (size[0]===390 && ['prism','demo','gallery'].includes(app)) await scenario(app,size,true,run);
      }
      console.log('round', run+1, size[0], report.captures.length);
    }
  }
  if (old) {
    assert.deepEqual([old.browser,old.gpu,old.args], [report.browser,report.gpu,report.args]);
    assert.equal(old.errors.length,0);
    assert.deepEqual(old.captures.filter(c=>!c.run).map(c=>c.id),report.captures.map(c=>c.id));
    assert.ok(!old.captures.some(c=>c.status==='fail'), 'Unstable reference');
  }
  console.log('errors',report.errors);
  assert.equal(report.errors.length,0);
  assert.ok(report.captures.every(c=>c.status!=='fail'), 'Pixel difference detected');
} finally {
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
