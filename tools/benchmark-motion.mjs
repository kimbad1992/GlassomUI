#!/usr/bin/env node
// Local exports only. Run without PROFILE for an unmodified browser trace.
// node tools/benchmark-motion.mjs <original-dir> <candidate-dir> <new-dir>
import assert from 'node:assert/strict';
import {instrument,cadence,profileCalls,summarize,traceDisplay,referencePulses} from './perf-probe.mjs';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {stats} from '../skills/glassomui/scripts/verify/evidence.mjs';
import {fitSurface} from './tests/viewport.mjs';
import {observeHost} from './host-samples.mjs';

const [original, candidate, out] = process.argv.slice(2);
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const rounds = Number(process.env.ROUNDS || 5);
const duration = Number(process.env.PHASE_MS || 10000);
const transitions = Number(process.env.TRANSITIONS || 10);
const gpu = process.env.PROFILE === 'gpu';
const audit = process.env.GPU_AUDIT || '';
assert.ok(!audit || (gpu && ['observe','flush'].includes(audit)),
  'GPU_AUDIT requires PROFILE=gpu and observe or flush');
const profile = process.env.PROFILE === '1' || gpu;
const scenarios = (process.env.PHASES || 'home,manual,auto,scroll,opacity,sheet,open,theme').split(',');
const sizes = {desktop:[1280,800,1],phone:[393,660,2.625]};
const devices = (process.env.DEVICES || 'desktop,phone').split(',');
mkdirSync(out);
const save = (key,value) => writeFileSync(join(out,key+'.json'),JSON.stringify(value),{flag:'wx'});
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-background-networking']});

async function sample(build, device, phase, repeat) {
  const home=phase==='home', poster=['manual','auto'].includes(phase);
  const [width,height,deviceScaleFactor]=device==='desktop'&&phase==='scroll'?[1440,540,1.25]:sizes[device];
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,
    locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'no-preference',serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  const surfaceSize=await fitSurface(page);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const name=home?'prism.html':'demo.html';
  let html=join(build==='before'?original:candidate,name);
  if(profile){
    const copy=join(out,build+'-'+name);
    if(repeat===0 && device===devices[0] && (home||phase===scenarios.find(s=>s!=='home')))
      writeFileSync(copy,instrument(readFileSync(html,'utf8'),home),{flag:'wx'});
    html=copy;
    await page.addInitScript(profileCalls,audit||gpu);
  }
  const url=pathToFileURL(html).href+(home?'#home':poster?'#showcase':'');
  const start=performance.now();
  await page.goto(url);
  await page.waitForSelector(home?'#prism-glassom[data-ready][data-surface]':
    poster?'#wordmark':'#app[data-xg-background=photo][data-xg-render=lens]');
  await page.evaluate(()=>document.fonts.ready);
  const readyMs=performance.now()-start;
  const info=await page.evaluate(()=>{
    const el=document.querySelector('.pg-art,.xg-surface');
    const gl=el.getContext('webgl2');
    const dbg=gl?.getExtension('WEBGL_debug_renderer_info');
    return {gpu:dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),dpr:devicePixelRatio,
      webgl:!!gl,desynchronized:gl?.getContextAttributes().desynchronized,
      buffers:document.querySelectorAll('.pg-art,.xg-surface').length};
  });
  assert.ok(info.webgl, 'No WebGL 2');
  if(phase==='sheet')await page.locator('#settings').click();
  await page.waitForTimeout(700);
  const reference=await page.evaluate(referencePulses);
  let point;
  if(home||phase==='manual'){
    const {x,y,width:w,height:h}=await page.locator(home?'.pg-grip':'#wordmark').boundingBox();
    point={x:x+w/2,y:y+h/2};
    await page.mouse.move(point.x,point.y);
    await page.mouse.down();
  }
  const stop=profile&&!audit?null:await traceDisplay(page);
  const finish=monitor?.begin();
  const data=await page.evaluate(async({phase,duration,point,transitions,profile})=>{
    const $=s=>document.querySelector(s);
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    // Sample the same coordinates as before, without adding post-write
    // layout reads. Positions can legitimately repeat across callbacks.
    const stamps=[],dispatch=[],positionSamples=[],scrollRequests=[],actions=[];
    const distance=Math.min(630,document.scrollingElement.scrollHeight-innerHeight);
    if(phase==='scroll'&&distance<24)return {skip:'No scroll range'};
    const target=phase==='home'?$('.pg-grip'):phase==='manual'?$('#landscape'):$(phase==='sheet'?'#sheet-haze':'#glass');
    const deck=$('.pg-deck'),drifter=$('#drifter'),mirror=$('#haze'),app=$('#app');
    const fire=fn=>{const t=performance.now();fn();dispatch.push(performance.now()-t)};
    if(phase==='auto')$('#float').click();
    if(profile){window.costs={};window.calls={}}
    performance.mark('xg-measure-start');
    const first=performance.now();
    if(phase==='open'||phase==='theme'){
      for(let i=0;i<transitions;i++){
        const before=app.dataset.xgTheme,at=performance.now();
        fire(()=>$(phase==='open'?'#settings':'#theme').click());
        if(phase==='open'){
          if(!$('#sheet').open)throw Error('Sheet did not open');
          await delay(460);
          fire(()=>$('#close').click());
          await delay(140);
          if($('#sheet').open)throw Error('Sheet did not close');
        }else{
          await delay(700);
          while($('.xg-previous')&&performance.now()-at<3000)await delay(16);
          if($('.xg-previous'))throw Error('Theme transition did not finish');
          if(before===app.dataset.xgTheme)throw Error('Theme did not change');
        }
        actions.push(performance.now()-at);
      }
    }else await new Promise(done=>{
      function tick(t){
        const elapsed=t-(stamps[0]??t), u=elapsed/(['sheet','opacity'].includes(phase)?330:phase==='scroll'?650:900);
        stamps.push(t);
        const f=1-Math.abs(u%2-1);
        if(point){
          const dx=(phase==='home'?innerWidth*.32:innerWidth*.12)*f;
          const dy=Math.sin(u*Math.PI)*Math.min(75,innerHeight*.09);
          // Read the applied inline position, without forcing style or layout.
          // This catches hosts ignoring synthetic events or clamping all moves.
          positionSamples.push(phase==='home'?deck.style.getPropertyValue('--card-x')+'/'+deck.style.getPropertyValue('--card-y'):
            drifter.style.left+'/'+drifter.style.top);
          fire(()=>target.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,buttons:1,bubbles:true,
            pointerType:'mouse',isPrimary:true,clientX:point.x+dx,clientY:point.y+dy})));
        }else if(phase==='scroll'){
          const y=Math.round(f*distance);
          positionSamples.push(scrollY);scrollRequests.push(y);fire(()=>scrollTo(0,y));
        }else if(phase==='auto'){
          positionSamples.push(drifter.style.top);
        }else{
          const value=Math.round(5+90*f);
          fire(()=>{target.value=value;target.dispatchEvent(new Event('input',{bubbles:true}))});
          positionSamples.push(mirror.value);
        }
        if(elapsed<duration)requestAnimationFrame(tick);else done();
      }
      requestAnimationFrame(tick);
    });
    performance.mark('xg-measure-stop');
    const elapsed=performance.now()-first;
    const costs=window.costs, calls=window.calls;
    window.costs=null;window.calls=null;
    if(phase==='auto')$('#float').click();
    return {stamps,elapsed,dispatch,positionSamples,positions:new Set(positionSamples).size,
      scrollRequests:phase==='scroll'?scrollRequests:undefined,actions,costs,calls};
  },{phase,duration,point,transitions,profile});
  if(finish)data.host=finish();
  if(point)await page.mouse.up();
  const {display,marks,shown,overlap,timeline}=stop?await stop():{shown:[]};
  if(gpu&&!data.skip){
    data.timer=await page.evaluate(()=>gpuProbe.collect());
    if(data.timer.gpuMs.length)data.costs.gpuMs=data.timer.gpuMs;
  }
  await page.waitForTimeout(300);
  const idle=profile?await page.evaluate(async()=>{
    window.calls={};
    await new Promise(r=>setTimeout(r,250));
    return calls;
  }):undefined;
  await page.close();
  assert.deepEqual(errors,[]);
  if(data.skip)return {build,device,phase,repeat,skip:data.skip};
  if(!data.actions.length)assert.ok(data.positions>2,'Missing motion in '+phase);
  if(stop)assert.equal(marks.length,2,'Unmatched trace markers');
  const record={build,device,phase,repeat,width,height,surfaceSize,readyMs,...info,elapsed:data.elapsed,positions:data.positions,
    raf:cadence(data.stamps),browserDisplay:cadence(shown),overlap,
    dispatch:stats(data.dispatch),firstDispatchMs:data.dispatch[0],calls:data.calls,idle,
    costs:summarize(data.costs)};
  save([device,phase,repeat,build].join('-'),{...record,raw:{...data,marks,display,timeline,reference}});
  return record;
}

const results=[];
let monitor;
try{
  monitor=observeHost();
  for(let i=0;i<rounds;i++)for(const device of devices)for(const phase of scenarios)
    for(const build of i%2?['after','before']:['before','after']){
      const r=await sample(build,device,phase,i);
      results.push(r);
      console.log(i,device,phase,build,r.skip||[r.raf.fps?.toFixed(1),r.browserDisplay.fps?.toFixed(1),
        r.costs.layout?.count,r.costs.frame?.p95??r.costs.paint?.p95,r.idle]);
    }
}finally{
  monitor?.close();
  save('report',{browser:browser.version(),rounds,duration,transitions,profile,gpu,audit:audit||undefined,devices,scenarios,results});
  await browser.close();
}
