#!/usr/bin/env node
// Spaced pointer reversals provide a separate diagnostic from continuous
// motion. CDP reports Chromium's internal input pipeline. Neither the GPU
// completion fence nor the physical input and scanout are observable here.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {stats} from '../skills/glassomui/scripts/verify/evidence.mjs';
import {fitSurface} from './tests/viewport.mjs';

const relevant=new Set(['EventLatency','RendererMainProcessing','Swap',
  'SubmitCompositorFrameToPresentationCompositorFrame','SwapEndToPresentationCompositorFrame']);
const mark=/^xg-drag-(\d+)$/;
const track=e=>[e.pid,e.tid,e.id2?.local].join('/');
const ms=(end,start)=>(end-start)/1000;
const verbose=process.env.TRACE_STALLS==='1';
function summarize(samples){
  const values=field=>samples.map(s=>s[field]).filter(Number.isFinite);
  return Object.fromEntries(['generationToMain','handler','mainEndToSubmit','submitToSwapEnd','mainToSwapEnd','swapEndToPresentation',
    'generationToPresentation'].map(key=>{
    const list=values(key);
    return [key,{...stats(list),over5ms:list.filter(n=>n>5).length}];
  }));
}

export function matchInput(records,expected){
  const marks=records.filter(e=>mark.test(e.name));
  const steps=records.filter(e=>relevant.has(e.name));
  const spans=[];
  // Chrome reuses local track IDs. Only match a mark inside the main
  // processing span of exactly one completed drag on the same renderer.
  const live=new Map();
  // Nested spans can end at the same microsecond as the enclosing event.
  // Order them explicitly even if CDP sent them in separate chunks.
  const order=e=>e.name==='EventLatency'?(e.ph==='b'?2:1):(e.ph==='b'?3:0);
  for(const e of steps.sort((a,b)=>a.ts-b.ts||order(a)-order(b))){
    if(!e.id2?.local||!['b','e'].includes(e.ph))continue;
    const k=track(e);
    if(e.name==='EventLatency'&&e.ph==='b'){
      const data=e.args?.event_latency;
      if(live.has(k))live.get(k).ambiguous=true;
      live.set(k,{type:data?.event_type,ambiguous:live.has(k),pid:e.pid,
        track:k,start:e.ts,interval:data?.vsync_interval_ms});
      continue;
    }
    const s=live.get(k);
    if(!s)continue;
    if(e.name==='EventLatency'){
      live.delete(k);
      if(s.type==='MOUSE_DRAGGED')spans.push({...s,end:e.ts});
      continue;
    }
    const key=e.name+e.ph;
    if(key in s)s.ambiguous=true;
    s[key]=e.ts;
  }
  const rows=[];
  for(let i=0;i<expected;i++){
    const candidates=marks.filter(e=>e.name==='xg-drag-'+i);
    const event=candidates[0];
    const found=event&&spans.filter(s=>s.pid===event.pid&&s.RendererMainProcessingb<=event.ts&&
      event.ts<=s.RendererMainProcessinge);
    if(candidates.length!==1||found.length!==1){rows.push({i,lost:'No unique processing span'});continue}
    const s=found[0];
    const {start,end,RendererMainProcessingb:begin,RendererMainProcessinge:stop,Swapb,Swape:swap}=s;
    const times=[start,begin,event.ts,stop,s.SubmitCompositorFrameToPresentationCompositorFrameb,
      Swapb,swap,s.SwapEndToPresentationCompositorFrameb,s.SwapEndToPresentationCompositorFramee,end];
    if(s.ambiguous||!times.every((t,j)=>Number.isSafeInteger(t)&&(!j||t>=times[j-1]))||
      s.SubmitCompositorFrameToPresentationCompositorFramee!==end||
      s.SwapEndToPresentationCompositorFramee!==end||s.SwapEndToPresentationCompositorFrameb!==swap||
      marks.filter(m=>m.pid===s.pid&&begin<=m.ts&&m.ts<=stop).length!==1){
      rows.push({i,lost:'Incomplete or ambiguous swap'});continue;
    }
    const submit=s.SubmitCompositorFrameToPresentationCompositorFrameb;
    rows.push({i,track:s.track,interval:s.interval,start,begin,mark:event.ts,stop,submit,swap,end,
      generationToMain:ms(begin,start),handler:ms(stop,begin),mainToSwapEnd:ms(swap,begin),
      mainEndToSubmit:ms(submit,stop),submitToSwapEnd:ms(swap,submit),
      swapEndToPresentation:ms(end,swap),generationToPresentation:ms(end,start)});
  }
  const extra=marks.filter(m=>Number(mark.exec(m.name)[1])>=expected).length;
  return {rows,lost:rows.filter(r=>r.lost).length+extra,extra,metrics:summarize(rows)};
}

async function run(browser,path,viewport){
  const page=await browser.newPage({...viewport,locale:'ko-KR',timezoneId:'Asia/Seoul',
    reducedMotion:'no-preference',serviceWorkers:'block'});
  try{
    const surfaceSize=await fitSurface(page);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const start=performance.now();
    await page.goto(pathToFileURL(resolve(path,'prism.html')).href+'#home');
    await page.waitForSelector('#prism-glassom[data-surface][data-ready]');
    await page.evaluate(()=>document.fonts.ready);
    const readyMs=performance.now()-start;
    await page.waitForTimeout(700);
    const grip=await page.locator('.pg-grip').boundingBox();
    const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.evaluate(()=>{
      let i=0;
      addEventListener('pointermove',event=>{
        if(event.buttons)performance.mark('xg-drag-'+i++);
      },true);
    });
    const cdp=await page.context().newCDPSession(page),records=[],tasks=[];
    cdp.on('Tracing.dataCollected',({value})=>{
      for(const e of value){
        if(mark.test(e.name))records.push(e);
        else if(relevant.has(e.name)&&e.cat.split(',').includes('input'))records.push(e);
        else if(verbose&&e.ph==='X'&&e.dur>=750){
          const {pid,tid,ts,dur,name}=e;
          tasks.push({pid,tid,ts,dur,name});
        }
      }
    });
    const categories='blink.user_timing,input,latencyInfo,benchmark';
    await cdp.send('Tracing.start',{categories:categories+(verbose?',devtools.timeline,toplevel,cc,gpu':'')});
    await page.waitForTimeout(110);
    const deck=page.locator('.pg-deck'),initial=await deck.boundingBox();
    // A narrow window can clamp horizontal movement entirely.
    const points=[],vertical=viewport.viewport.width<530;
    for(let i=0;i<20;i++){
      const f=[.17,.91,.49,.81,.05,1,.77,.2,.64,0][i%10];
      const dx=vertical?0:viewport.viewport.width*.29*f,dy=vertical?-70*f:0;
      await page.mouse.move(x+dx,y+dy);
      await page.waitForTimeout(47+i%5*4);
      const pos=await deck.boundingBox();
      points.push({dx,dy,x:pos.x-initial.x,y:pos.y-initial.y});
    }
    await page.mouse.up();
    await page.waitForTimeout(120);
    const ended=new Promise(r=>cdp.once('Tracing.tracingComplete',r));
    await cdp.send('Tracing.end');
    const state=await ended;
    assert.deepEqual(errors,[]);
    assert.ok(!state.dataLossOccurred,'Chrome reported a trace buffer overrun');
    assert.ok(points.every(({x,y},i)=>Math.hypot(x-(points[i-1]?.x??0),y-(points[i-1]?.y??0))>1),
      'Card stopped moving');
    const result=matchInput(records,points.length);
    const timeline=verbose?tasks.sort((a,b)=>a.ts-b.ts):undefined;
    return {...result,surfaceSize,readyMs,points,state,records,timeline};
  }finally{await page.close()}
}

async function main(){
  const [before,after,out]=process.argv.slice(2);
  if(!out)throw Error('node tools/trace-input.mjs <original-dir> <candidate-dir> <new-dir>');
  const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
  const rounds=Number(process.env.ROUNDS||5);
  assert.ok(Number.isSafeInteger(rounds)&&rounds>0);
  const devices=(process.env.DEVICES||'desktop,phone').split(',');
  assert.ok(devices.every(d=>['desktop','phone'].includes(d)));
  mkdirSync(out);
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--disable-background-networking']});
  const write=(name,obj)=>writeFileSync(join(out,name+'.json'),JSON.stringify(obj,null,2),{flag:'wx'});
  const samples=new Map();
  try{
    for(let i=0;i<rounds;i++)for(const [name,width,height,deviceScaleFactor] of [
      ['desktop',1280,800,1],['phone',393,660,2.625]]){
      if(!devices.includes(name))continue;
      for(const build of i%2?['after','before']:['before','after']){
        const key=name+'-'+build;
        const settings={viewport:{width,height},deviceScaleFactor};
        const result=await run(browser,build==='before'?before:after,settings);
        write(key+'-'+i,{settings,version:browser.version(),...result});
        if(!samples.has(key))samples.set(key,{rows:[],lost:0,ready:[]});
        samples.get(key).ready.push(result.readyMs);
        samples.get(key).rows.push(...result.rows);
        samples.get(key).lost+=result.lost;
        console.log(i,key,result.lost,result.metrics.generationToPresentation.p95);
      }
    }
    const groups={};
    for(const [key,data] of samples){
      groups[key]={expected:data.rows.length,lost:data.lost,readyMs:stats(data.ready),
        first:summarize(data.rows.filter(r=>r.i===0)),subsequent:summarize(data.rows.filter(r=>r.i>0)),
        metrics:summarize(data.rows)};
      if(data.lost)process.exitCode=2;
    }
    write('summary',{rounds,verbose,groups});
  }finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  main().catch(error=>{console.error(error);process.exitCode=1});
