#!/usr/bin/env node
// node tools/benchmark-layers.mjs <skill-dir> <new-output> [original-skill-dir]
// Pass a reference for interleaved runs, saved in before/ and after/.
// STACK=1 moves all panes independently. STACK=aligned and STACK=near
// keep their edges coincident or within a few CSS pixels of each other.
// PROFILE=1 counts calls, PROFILE=gpu also inserts asynchronous GPU timers.
// The unprofiled timed section has no hooks. No pixel capture during timing.
// Use the same explicit Canvas 2D submit in paired tests. The original
// software path does not follow a CSS translate on its own.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import assert from 'node:assert/strict';
import {layers,settle} from './tests/layers.mjs';
import {fitSurface} from './tests/viewport.mjs';
import {observeHost} from './host-samples.mjs';
import {cadence,traceDisplay,profileCalls,instrument,summarize,referencePulses} from './perf-probe.mjs';

const [candidate,output,original]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const rounds=Number(process.env.ROUNDS||5),duration=Number(process.env.PHASE_MS||10000);
const gpu=process.env.PROFILE==='gpu',profile=process.env.PROFILE==='1'||gpu;
const mode=process.env.STACK||'0';
assert.ok(['0','1','aligned','near'].includes(mode),'Expected STACK=0, 1, aligned or near');
const stack=mode!=='0',alignment=stack&&mode!=='1'?mode:undefined;
const styles=(process.env.STYLES||'prism,dew,canvas2d').split(',');
const devices=(process.env.DEVICES||'desktop,phone').split(',');
const sizes={desktop:[1280,800,1],phone:[393,660,2.625]};
mkdirSync(output);
function build(kit,tag){
  const dir=tag?join(output,tag):output;
  if(tag)mkdirSync(dir);
  const source=profile?instrument(readFileSync(join(kit,'assets/web/glassomui.js'),'utf8')):null;
  const save=(name,record)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(record),{flag:'wx'});
  return {kit,tag,source,save,results:[]};
}
const builds=original?[build(original,'before'),build(candidate,'after')]:[build(candidate,'')];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-background-networking']});
async function measure(device,style,count,sheet,repeat,{kit,tag,source,save,results}){
  const [width,height,deviceScaleFactor]=sizes[device];
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,locale:'ko-KR',reducedMotion:'no-preference'});
  const surfaceSize=await fitSurface(page);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const cpu=style==='canvas2d';
  await layers(page,kit,{style:cpu?'prism':style,cpu,sheet,count,source,aligned:!!alignment});
  await settle(page);
  if(profile)await page.evaluate(profileCalls,gpu);
  const info=await page.evaluate(()=>{
    const el=document.querySelector('.xg-surface');
    const gl=el.getContext('webgl2'),debug=gl?.getExtension('WEBGL_debug_renderer_info');
    return {gpu:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),engine:ui.engine,mode:ui.style,
      render:host.dataset.xgRender,width:el.width,height:el.height,dpr:devicePixelRatio};
  });
  assert.equal(info.engine,cpu?'canvas2d':'webgl2');
  assert.equal(info.mode,cpu?'prism':style);
  assert.equal(info.render,'lens');
  const reference=await page.evaluate(referencePulses);
  const stop=profile?null:await traceDisplay(page);
  const manual=cpu&&!!original;
  const finish=monitor?.begin();
  const data=await page.evaluate(async({duration,profile,stack,alignment,cpu,manual})=>{
    const stamps=[];
    const cards=[front,...(stack?[firstCard,middle].filter(Boolean):[])];
    const position=()=>cards.map(card=>{
      const r=card.getBoundingClientRect();
      return [r.x,r.y,r.width,r.height];
    });
    const turn=async ms=>new Promise(done=>{
      const start=performance.now();
      function move(t){
        const u=(t-start)/620;
        const x=-innerWidth*.14*(1-Math.abs(u%2-1)),y=innerHeight*.07*Math.sin(Math.PI*u);
        front.style.translate=x+'px '+y+'px';
        if(alignment){
          for(let i=1;i<cards.length;i++){
            const gap=alignment==='near'?i*(2.25+1.75*Math.sin(u*3.7)):0;
            cards[i].style.translate=(x-gap)+'px '+(y+gap*.625)+'px';
          }
        }else if(stack){
          if(firstCard)firstCard.style.translate=innerWidth*.11*Math.sin(u*3.7)+'px '+innerHeight*.12*Math.cos(u*2.5)+'px';
          if(middle)middle.style.translate=innerWidth*.08*Math.cos(u*4.5)+'px '+innerHeight*.13*Math.sin(u*3.2)+'px';
        }
        if(manual)ui.render();
        stamps.push(t);
        if(t-start<ms)requestAnimationFrame(move);else done();
      }
      requestAnimationFrame(move);
    });
    // Verify both the DOM and the renderer. A moving caption over stale
    // glass can otherwise be mistaken for a full-rate renderer.
    // Transformed DOMRect heights can differ by a float ULP because the
    // browser subtracts translated edges. Verify the actual CSS sizes before
    // and after movement independently from the displayed positions.
    const sizes=()=>cards.map(card=>{
      const css=getComputedStyle(card);
      return [css.width,css.height];
    });
    const initial=position(),layout=alignment?sizes():null;
    const proto=(cpu?CanvasRenderingContext2D:WebGL2RenderingContext).prototype;
    const method=cpu?'putImageData':'drawArraysInstanced',draw=proto[method];
    const submitted=new Set();
    proto[method]=function(...args){
      submitted.add(document.timeline.currentTime);
      return draw.apply(this,args);
    };
    try{
      await turn(400);
      await new Promise(requestAnimationFrame);
    }finally{proto[method]=draw}
    const warmup={callbacks:stamps.length,submissions:submitted.size};
    if(submitted.size<Math.max(2,stamps.length-1))
      throw Error('Missing renderer submissions during warm-up '+JSON.stringify(warmup));
    const moved=position();
    if(alignment){
      const agrees=(rows,limit)=>rows.every(([x,y])=>Math.abs(x-rows[0][0])<=limit&&Math.abs(y-rows[0][1])<=limit);
      const after=sizes();
      const stable=[...layout,...after].every(([w,h])=>w===layout[0][0]&&h===layout[0][1]);
      if(!stable||!agrees(initial,0)||!agrees(moved,alignment==='near'?8:0)||
        alignment==='near'&&agrees(moved,0))
        throw Error('Stack did not match '+alignment+' '+JSON.stringify({initial,moved,layout,after}));
      warmup.layout=layout;
    }
    if(moved.some(([x,y,w,h],i)=>!w||!h||Math.hypot(x-initial[i][0],y-initial[i][1])<1))
      throw Error('An expected layer did not move during warm-up');
    stamps.length=0;
    if(profile){window.costs={};window.calls={}}
    performance.mark('xg-measure-start');
    await turn(duration);
    performance.mark('xg-measure-stop');
    const costs=window.costs,calls=window.calls;
    window.costs=null;window.calls=null;
    return {stamps,costs,calls,initial,moved,warmup};
  },{duration,profile,stack,alignment,cpu,manual});
  if(finish)data.host=finish();
  const trace=stop?await stop():{shown:[]};
  if(stop)assert.equal(trace.marks.length,2);
  if(gpu&&!cpu){
    data.timer=await page.evaluate(()=>gpuProbe.collect());
    if(data.timer.gpuMs.length)data.costs.gpuMs=data.timer.gpuMs;
  }
  await settle(page);
  const idle=profile?await page.evaluate(async()=>{
    window.calls={};
    await new Promise(r=>setTimeout(r,250));
    return calls;
  }):undefined;
  await page.evaluate(()=>ui.destroy());
  await page.close();
  assert.deepEqual(errors,[]);
  const costs=summarize(data.costs);
  const result={device,style,count,sheet,stack,alignment,manual,repeat,info,surfaceSize,raf:cadence(data.stamps),
    browserDisplay:cadence(trace.shown),overlap:trace.overlap,calls:data.calls,idle,costs};
  const id=[device,style,count,sheet?'sheet':'panes',repeat].join('-');
  save(id,{...result,raw:{...data,trace,reference}});
  results.push(result);
  console.log(tag,id, result.raf.fps?.toFixed(1),result.browserDisplay.fps?.toFixed(1),
    costs.frame?.p95?.toFixed(2),costs.gpuMs?.p95?.toFixed(2),idle);
  if(profile){
    assert.deepEqual(idle,{},'Repeated work while idle');
    assert.ok(data.costs.frame?.length>=data.stamps.length-1,'Renderer missed callbacks');
    const draws=cpu?data.calls.putImageData:data.calls.drawArraysInstanced;
    assert.ok(draws>=data.stamps.length-1,'No draw for a moving layer');
  }
}
let monitor;
try{
  monitor=observeHost();
  const tests=stack?[[2,false],[3,false],[3,true]]:[[1,false],[2,false],[3,false],[3,true]];
  for(let i=0;i<rounds;i++)for(const device of devices)for(const style of styles)
    for(const [count,sheet] of (i%2?[...tests].reverse():tests))
      for(const version of (i%2?[...builds].reverse():builds))
        await measure(device,style,count,sheet,i,version);
}finally{
  monitor?.close();
  for(const {tag,results,save} of builds)
    save('report',{browser:browser.version(),tag,devices,styles,rounds,duration,profile,gpu,stack,alignment,results});
  await browser.close();
}
