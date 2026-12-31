#!/usr/bin/env node
// Exercise real projects built by this skill. Run in an empty, disposable output directory.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {openTarget} from './verify/target.mjs';
import {auditRoots} from './verify/ui.mjs';
import {version,expectedAssets,collectAssets} from './verify/bundles.mjs';
import {compare} from './verify/pixels.mjs';
import {styles} from './webview-css.mjs';

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  reference:{type:'string'},measure:{type:'boolean'},examples:{type:'boolean'}
}});
assert.equal(positionals.length,1,'node scripts/check-styles.mjs <new-output-dir> [--examples] [--reference <old-skill>] [--measure]');
const kit=fileURLToPath(new URL('../',import.meta.url)), out=resolve(positionals[0]);
const python=process.env.PYTHON||(process.platform==='win32'?'python':'python3');
const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const read=file=>readFileSync(file,'utf8');
const write=(file,data)=>writeFileSync(join(out,file),data,{flag:'wx'});
const report={version,apps:[],pixels:[],measurements:[]};
const expected=expectedAssets({},out);
function build(target,dest,style,source=kit){
  execFileSync(python,[join(source,'scripts/export.py'),target,join(out,dest),...(style?['--style',style]:[])]);
}
mkdirSync(out);
build('project','default');
for(const [platform,style] of [['web','unknown'],['apple','tactile'],['glsl','dew'],['prism','tactile'],
  ['tactile','prism'],['fonts','prism']]){
  const dest=join(out,'invalid.html');
  const result=spawnSync(python,[join(kit,'scripts/export.py'),platform,dest,'--style',style]);
  assert.equal(result.status,2,platform+' should reject '+style);
  assert.ok(!existsSync(dest));
}
const samples=['starter-minimal','dashboard','list-filter','settings-sheet'];
for(const style of styles){
  build('project',style,style);
  build('web',style+'/existing',style.toUpperCase());
  build('android',style+'/android',style);
  const app=join(out,style);
  assert.ok(read(join(app,'android/GlassOptics.java')).includes('DEFAULT_MATERIAL = Material.'+style.toUpperCase()+';'));
  if(style!=='tactile'){
    build('apple',style+'/apple',style);
    assert.ok(read(join(app,'apple/GlassomUI.swift')).includes('static let `default`: GlassomStyle = .'+style+'\n'));
  }
  assert.deepEqual(readFileSync(join(app,'existing/glassomui.js')),readFileSync(join(app,'glass/glassomui.js')));
  if(style==='prism')assert.deepEqual(readFileSync(join(app,'glass/glassomui.js')),
    readFileSync(join(out,'default/glass/glassomui.js')));
  if(values.examples)for(const name of ['demo','catalog','gallery'])build(name,style+'/'+name+'.html',style);
  // A consumer with its own HTML, two independent roots and an explicit override.
  write(style+'/existing/index.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
    <link rel="stylesheet" href="./glassomui-all.css">
    <style>body{margin:0}main{height:280px;position:relative}.xg-card{width:300px;height:140px;position:absolute;top:25px;left:12px}
    .front{top:90px;left:68px}.inside{padding:12px 18px}</style>
    <main id="first"><article data-xg-pane class="xg-card">아래 판</article>
      <article data-xg-pane class="xg-card front"><div class="inside" data-xg-pane>중첩된 내용</div></article></main>
    <main id="second"><article data-xg-pane class="xg-card">다른 스타일</article></main>
    <script type="module">
    import {mount} from './glassomui.mjs';
    const root=document.querySelector('#first');
    window.one=mount(root,{local:true});
    window.two=mount(document.querySelector('#second'),{local:true,style:'prism'});
    </script></html>`);
}
if(values.reference)build('web','reference',undefined,resolve(values.reference));

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:process.env.CHROMIUM_PATH?['--enable-gpu']:['--enable-unsafe-swiftshader']});
const host=await openTarget(join(out,'default/index.html'),out);
const errors=[];
const settle=p=>p.evaluate(async()=>{
  await document.fonts.ready;
  // Color transitions on ::before can outlast the knob even with reduced motion.
  for(let i=0;i<3;i++){
    await new Promise(requestAnimationFrame);
    const active=document.getAnimations().filter(a=>a.playState==='running'&&
      Number.isFinite(a.effect?.getComputedTiming().endTime));
    await Promise.allSettled(active.map(a=>a.finished));
  }
});
const desktop={width:1120,height:706}, mobile={width:390,height:844};
async function tab(viewport=desktop,mode='gpu'){
  const p=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:mode==='live'?'no-preference':'reduce',
    isMobile:viewport===mobile,hasTouch:viewport===mobile,locale:'ko-KR',serviceWorkers:'block',
    forcedColors:mode==='solid'?'active':'none'});
  p.on('pageerror',e=>errors.push([p.url(),e.message]));
  p.setDefaultTimeout(9000);
  await p.addInitScript(mode=>{
    addEventListener('xg-error',e=>{ throw e.detail },true);
    if(mode==='cpu'){
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.startsWith('webgl')?null:get.call(this,type,...args);
      };
    }
  },mode);
  return p;
}
async function load(p,path,style,mode='gpu',check=true){
  const collect=check?collectAssets(p):null;
  const url=new URL('/'+path+'.html',host.url);
  const response=await p.goto(url.href);
  assert.equal(response.status(),200);
  await p.locator('[data-xg-root][data-xg-style]').first().waitFor({state:'attached'});
  await settle(p);
  const roots=await p.evaluate(auditRoots,version);
  const root=roots[0];
  for(const r of roots)assert.deepEqual(r.violations,[],path+' '+r.violations);
  assert.equal(root.requestedStyle,style,path+' requested');
  assert.equal(root.style,mode==='cpu'&&style==='dew'?'prism':style,path+' resolved');
  if(mode!=='solid')assert.equal(root.engine,mode==='cpu'?'canvas2d':'webgl2',path+' renderer');
  assert.equal(root.render,mode==='solid'?'solid':'lens');
  assert.equal(root.motion,mode==='live'?'on':'off');
  if(collect){
    const assets=await collect(expected,new Set(roots.map(r=>r.style)));
    assert.equal(assets.status,'pass',path+' '+assets.reason);
    if(!/\/(demo|catalog|gallery)$/.test(path))assert.equal(assets.expected.defaultStyle,style);
  }
  report.apps.push({path,mode,width:p.viewportSize().width,style:root.style,requested:root.requestedStyle,
    engine:root.engine,render:root.render,roots:roots.length});
  return roots;
}
async function project(style,viewport){
  const p=await tab(viewport), button=name=>p.locator('[data-style="'+name+'"]');
  await load(p,style+'/index',style);
  assert.equal(await button(style).getAttribute('aria-pressed'),'true');
  const first=await p.screenshot();
  write(style+'-'+viewport.width+'.png',first);
  await p.locator('#next').click();
  await settle(p);
  assert.equal(await p.locator('h1').textContent(),'새벽의 물안개');
  assert.ok(compare(first,await p.screenshot()).pixels>10000,'Background did not update');
  await p.locator('#prev').click();
  const range=p.locator('#veil');
  await range.press('ArrowRight');
  assert.equal(await range.inputValue(),'23');
  assert.equal(await p.locator('#panel output').textContent(),'23%');
  for(const next of [...styles.filter(s=>s!==style),style]){
    await button(next).click();
    await settle(p);
    assert.equal(await p.locator('#app').getAttribute('data-xg-style'),next);
    assert.equal(await button(next).getAttribute('aria-pressed'),'true');
    assert.equal(await range.inputValue(),next===style?'23':'50');
  }
  await p.locator('#settings').click();
  await settle(p);
  assert.ok(await p.locator('#sheet').isVisible());
  assert.ok(await p.locator('#motion').isDisabled(),'OS motion preference');
  assert.match(await p.locator('#status').textContent(),new RegExp(style+' · webgl2'));
  await p.locator('#dark').click();
  assert.equal(await p.locator('#app').getAttribute('data-xg-theme'),'light');
  await p.keyboard.press('Escape');
  await p.locator('#sheet').waitFor({state:'hidden'});
  await p.close();
}

async function existing(style,mode){
  const p=await tab(desktop,mode);
  const roots=await load(p,style+'/existing/index',style,mode);
  assert.equal(roots.length,2);
  assert.equal(roots[1].style,'prism');
  const result=await p.evaluate(()=>{
    const {one,two}=window;
    let rejected=false;
    try{one.update({style:'invalid'})}catch(error){rejected=error instanceof TypeError}
    const requested=one.requestedStyle, actual=one.style;
    const top=document.querySelector('.front');
    const before=top.getBoundingClientRect().x;
    top.style.transform='translateX(45.5px)';
    one.render();
    return {rejected,requested,actual,delta:top.getBoundingClientRect().x-before,other:two.style};
  });
  assert.deepEqual(result,{rejected:true,requested:style,actual:roots[0].style,delta:45.5,other:'prism'});
  await settle(p);
  if(mode==='gpu'){
    const fresh=await p.screenshot();
    await p.evaluate(()=>{
      window.one.update({style:window.one.style==='tactile'?'dew':'tactile'});
      window.one.render();
    });
    await settle(p);
    assert.ok(compare(fresh,await p.screenshot()).pixels>1000,'Style change not drawn');
    await p.evaluate(style=>{window.one.update({style});window.one.render()},style);
    await settle(p);
    const match=compare(fresh,await p.screenshot());
    assert.equal(match.pixels,0,'Stale layers after switching '+style);
  }
  assert.equal(await p.evaluate(()=>{
    window.one.destroy();window.two.destroy();
    return document.querySelectorAll('[data-xg-root],[data-xg-style],[data-xg-requested-style],.xg-surface').length;
  }),0);
  await p.close();
}

// Compare the same templates (including their explicit style) against an independent kit.
async function template(name,style,baseline=false){
  const p=await tab();
  const path=style+'/'+name;
  if(baseline){
    await p.route('**/glass/glassomui*',route=>route.fulfill({
      path:join(out,'reference',new URL(route.request().url()).pathname.split('/').pop())
    }));
    await p.goto(new URL('/'+path+'.html',host.url).href);
    await p.waitForSelector('[data-xg-root]');
    assert.equal(await p.locator('#app').getAttribute('data-xg-style'),style);
    assert.equal(await p.locator('#app').getAttribute('data-xg-engine'),'webgl2');
  }else await load(p,path,style);
  if(!baseline){
    await p.setViewportSize({width:320,height:680});
    if(name==='settings-sheet')await p.locator('#open-sheet').click();
    if(name==='list-filter'){
      await p.locator('#add-form input').fill('긴 항목 '+'W'.repeat(70));
      await p.locator('#add-form input').press('Enter');
    }
    await settle(p);
    const issues=await p.evaluate(()=>[...document.querySelectorAll('html,.xg-card,.xg-row,button,.xg-input-pill,dialog,header')]
      .filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>[el.id||el.tagName,el.scrollWidth-el.clientWidth]));
    assert.deepEqual(issues,[],name+' overflow at 320px');
    write(style+'-'+name+'-320.png',await p.screenshot());
    await p.setViewportSize(desktop);
    await p.reload();
    await p.waitForSelector('#app[data-xg-root]');
  }
  const frames=[];
  const capture=async()=>{await settle(p);frames.push(await p.screenshot())};
  await capture();
  if(name==='list-filter'){
    const input=p.locator('#add-form input');
    assert.equal(await p.locator('#remaining').innerText(),'2건 남음');
    assert.match(await p.locator('#progress').innerText(),/33%/);
    await input.focus();
    if(!baseline)assert.ok(await input.evaluate(el=>el.getBoundingClientRect().height>=44&&
      getComputedStyle(el.parentNode).outlineStyle!=='none'));
    await input.fill('   ');
    await input.press('Enter');
    assert.equal(await p.locator('#item-list .xg-row').count(),3);
    await input.fill('유리 테스트');
    await input.press('Enter');
    assert.equal(await p.locator('#item-list .xg-row').count(),4);
    await p.locator('.xg-segment button').last().click();
    assert.equal(await p.locator('.xg-segment button').last().getAttribute('aria-pressed'),'true');
    const rows=p.locator('#item-list .xg-row:visible');
    assert.equal(await rows.count(),1);
    assert.match(await p.locator('#progress').innerText(),/25%/);
    await rows.first().press('Space');
    assert.equal(await rows.count(),0);
    assert.ok(await p.locator('#empty').isVisible());
    assert.equal(await p.locator('#remaining').innerText(),'4건 남음');
    await p.locator('.xg-segment button').nth(1).click();
    assert.equal(await rows.count(),4);
    await rows.last().click();
    assert.equal(await rows.count(),3);
    assert.equal(await p.locator('#remaining').innerText(),'3건 남음');
  }else if(name==='settings-sheet'){
    await p.locator('#open-sheet').click();
    await p.locator('#sheet').waitFor({state:'visible'});
    await capture();
    if(!baseline){
      const motion=p.locator('#sw-motion'),contrast=p.locator('#sw-contrast');
      assert.ok(await motion.isDisabled());
      assert.equal(await motion.getAttribute('aria-checked'),'false');
      await p.emulateMedia({reducedMotion:'no-preference',contrast:'more'});
      await p.waitForSelector('#app[data-xg-contrast=more][data-xg-motion=on]');
      assert.ok(await contrast.isDisabled());
      assert.equal(await contrast.getAttribute('aria-checked'),'true');
      assert.equal(await motion.getAttribute('aria-checked'),'true');
      await motion.click();
      await p.emulateMedia({reducedMotion:'reduce',contrast:'no-preference'});
      await p.waitForSelector('#app[data-xg-contrast=normal][data-xg-motion=off]');
      await p.emulateMedia({reducedMotion:'no-preference'});
      await p.waitForSelector('#sw-motion:enabled');
      assert.equal(await motion.getAttribute('aria-checked'),'false','User preference must survive the system override');
      await p.emulateMedia({reducedMotion:'reduce'});
    }
    await p.locator('#sw-contrast').click();
    assert.equal(await p.locator('#sw-contrast').getAttribute('aria-checked'),'true');
  }else{
    const input=p.locator('input[type="range"]');
    await input.press('ArrowRight');
    assert.equal(await input.inputValue(),'23');
    if(name==='dashboard'){
      await p.locator('[role="switch"]').first().click();
      await p.locator('#details').click();
      assert.ok(await p.locator('#summary').isVisible());
      await p.keyboard.press('Escape');
      await p.locator('[aria-controls=activity]').click();
      assert.ok(!await p.locator('#home').isVisible());
      assert.match(await p.locator('#log').innerText(),/자동 스케줄 꺼짐/);
      await p.locator('[aria-controls=settings]').click();
      await p.locator('#light').click();
      assert.equal(await p.locator('#app').getAttribute('data-xg-theme'),'light');
      await p.locator('[aria-controls=home]').click();
      assert.ok(await p.locator('#home').isVisible());
    }else{
      await p.locator('#theme-btn').click();
      await settle(p);
      const before=await p.screenshot();
      await p.locator('#background-btn').click();
      await settle(p);
      assert.ok(compare(before,await p.screenshot()).pixels>1000,'Background did not change');
    }
  }
  await capture();
  await p.close();
  return frames;
}
async function measure(style){
  const p=await tab(desktop,'live');
  await load(p,style+'/index',style,'live');
  const timing=await p.evaluate(async()=>{
    const card=document.querySelector('#scene'), r=card.getBoundingClientRect(), frames=[];
    for(let i=0;i<144;i++){
      const now=await new Promise(requestAnimationFrame);
      if(i>=23)frames.push(now);
      card.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',bubbles:true,
        clientX:r.left+r.width*(.5+.36*Math.sin(i*.1)),clientY:r.top+r.height*(.5+.33*Math.cos(i*.1))}));
    }
    const intervals=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b);
    return {intervals:intervals.length,rafHz:1000*intervals.length/(frames.at(-1)-frames[0]),
      p95Ms:intervals[Math.ceil(intervals.length*.95)-1],maxMs:intervals.at(-1)};
  });
  console.log('Pointer animation (rAF, not display latency)',style,timing);
  report.measurements.push({style,...timing});
  await p.close();
}
try {
  const initial=await tab();
  await load(initial,'default/index','prism');
  await initial.close();
  // On Canvas 2D, implicit fallback and actively choosing Prism look alike.
  // Only the latter may replace the requested style.
  const fallback=await tab(mobile,'cpu');
  await load(fallback,'dew/index','dew','cpu');
  assert.ok(await fallback.locator('[data-style=dew]').isDisabled());
  await fallback.locator('#next').click();
  assert.equal(await fallback.locator('#app').getAttribute('data-xg-requested-style'),'dew');
  await fallback.locator('[data-style=prism]').click();
  assert.equal(await fallback.locator('#app').getAttribute('data-xg-requested-style'),'prism');
  assert.equal(await fallback.locator('#app').getAttribute('data-xg-style'),'prism');
  await fallback.close();
  for(const style of styles){
    for(const viewport of [desktop,mobile])await project(style,viewport);
    for(const mode of ['gpu','cpu','solid'])await existing(style,mode);
    for(const name of samples){
      const frames=await template(name,style);
      if(values.reference&&style!=='tactile'){
        const reference=await template(name,style,true);
        assert.equal(frames.length,reference.length);
        for(const [i,png] of frames.entries()){
          const id=[style,name,i].join('-'),match=compare(reference[i],png);
          report.pixels.push({id,...match});
          if(match.pixels!==0){
            write(id+'-expected.png',reference[i]);
            write(id+'-actual.png',png);
          }
          assert.equal(match.pixels,0,'Changed reference pixels in '+id);
        }
      }
    }
    if(values.examples)for(const name of ['demo','catalog','gallery']){
      const page=await tab();
      await load(page,style+'/'+name,style);
      if(name==='demo'||name==='catalog'){
        const control=page.locator(name==='demo'?'#contrast':'#cat-contrast');
        await page.emulateMedia({contrast:'more'});
        await page.waitForSelector('[data-xg-contrast=more]');
        assert.ok(await control.isDisabled());
        assert.equal(await control.getAttribute('aria-checked'),'true');
        await page.emulateMedia({contrast:'no-preference'});
        await page.waitForSelector('[data-xg-contrast=normal]');
        assert.ok(await control.isEnabled());
        assert.equal(await control.getAttribute('aria-checked'),'false');
      }
      if(name==='demo'){
        await page.locator('#settings').click();
        await page.locator('[data-style='+(style==='prism'?'tactile':'prism')+']').click();
        await page.locator('#reset').click();
        assert.equal(await page.locator('#glass').inputValue(),'22');
        assert.equal(await page.locator('#app').getAttribute('data-xg-style'),style);
        assert.equal(await page.locator('#app').getAttribute('data-xg-requested-style'),style);
        if(style==='dew'){
          const cpu=await tab(mobile,'cpu');
          await load(cpu,'dew/demo','dew','cpu');
          await cpu.locator('#settings').click();
          await cpu.locator('#reset').click();
          assert.equal(await cpu.locator('#app').getAttribute('data-xg-style'),'prism');
          assert.equal(await cpu.locator('#app').getAttribute('data-xg-requested-style'),'dew');
          await cpu.close();
        }
      }
      await page.close();
    }
    if(values.measure)await measure(style);
    assert.deepEqual(errors,[]);
    console.log(style,'project, templates, classic, ESM, layers, input, fallback and teardown OK');
  }
  console.log('Passed',report.apps.length,'loads and',report.pixels.length,'reference frames');
}finally{
  write('report.json',JSON.stringify({...report,errors},null,2)+'\n');
  await browser.close();await host.close();
}
