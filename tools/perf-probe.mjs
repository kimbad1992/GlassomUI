import assert from 'node:assert/strict';
import {stats,durationStats} from '../skills/glassomui/scripts/verify/evidence.mjs';

// Measurement copies only. Retain the raw stamps. Display::FrameDisplayed is
// browser-wide and cannot identify a particular layer or a physical scanout.
export async function traceDisplay(page) {
  const cdp=await page.context().newCDPSession(page);
  const marks=[],display=[];
  const verbose=process.env.TRACE_STALLS==='1',tasks=[];
  let main;
  cdp.on('Tracing.dataCollected',({value})=>{
    for(const row of value){
      if(row.name==='Display::FrameDisplayed')display.push(row.ts);
      if(/^xg-measure-(start|stop)$/.test(row.name)){
        marks.push(row.ts);
        main=row.tid;
      }
      if(verbose&&row.ph==='X'&&(row.name==='FireAnimationFrame'||row.dur>=750)){
        const {name,tid,ts,dur}=row;
        tasks.push({name,tid,ts,dur});
      }
    }
  });
  const categories='blink.user_timing,disabled-by-default-display.framedisplayed';
  await cdp.send('Tracing.start',{categories:categories+(verbose?',devtools.timeline':'')});
  return async()=>{
    const finished=new Promise(done=>cdp.once('Tracing.tracingComplete',done));
    await cdp.send('Tracing.end');
    const state=await finished;
    assert.ok(!state.dataLossOccurred,'Chrome reported a trace buffer overrun');
    marks.sort((a,b)=>a-b);
    if(marks.length)assert.ok(marks.length===2&&marks[0]<marks[1],'Missing or unordered trace markers');
    display.sort((a,b)=>a-b);
    const raw=display.filter(t=>t>=marks[0]&&t<=marks[1]);
    const shown=raw.filter((t,i)=>i===raw.length-1||raw[i+1]-t>1000).map(v=>v/1000);
    const timeline=verbose?tasks.filter(t=>t.tid===main&&t.ts+t.dur>=marks[0]&&t.ts<=marks[1])
      .sort((a,b)=>a.ts-b.ts):undefined;
    return {marks,display,shown,overlap:raw.length-shown.length,timeline};
  };
}

export function cadence(stamps) {
  const gaps = stamps.slice(1).map((v,i)=>v-stamps[i]);
  return {...stats(gaps),fps:gaps.length ? 1000*gaps.length/(stamps.at(-1)-stamps[0]) : null};
}

// Outside the timed phase. A background workload or a browser frame cap can
// change the callback schedule even when the OS display mode is unchanged.
// Save timestamps, never treat them as the physical display's scanout.
export function referencePulses(){
  return new Promise(done=>{
    const stamps=[];
    function tick(t){
      stamps.push(t);
      if(stamps.length===25)done(stamps);
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

export function summarize(costs){
  return Object.fromEntries(Object.entries(costs||{}).map(([name,values])=>[name,{...durationStats(values),
    total:values.reduce((a,b)=>a+b,0)}]));
}

export function instrument(source, home=false) {
  const functions = home ? ['paint','prepare','draw'] :
    ['layout','readGeometry','compose','refract','paintDock','frame','paintTracks','draw'];
  for (const name of functions) {
    const signature = 'function '+name+'(';
    const match=name==='frame'?'function frame(force,geom)':name==='draw'?
      (home?'function draw(g,s)':'function draw(force=false,preRead=null)'):signature;
    const at = source.indexOf(match);
    assert.ok(at>=0,match);
    const timeGPU=name==='draw'?'if(window.gpuProbe&&gl)gpuProbe.start(gl);':'';
    const endGPU=name==='draw'?'if(window.gpuProbe&&gl)gpuProbe.stop(gl);':'';
    source = source.slice(0,at)+source.slice(at).replace(signature,
      'function '+name+'(...args){if(!window.costs)return bench_'+name+'(...args);'+timeGPU+
      'const t=performance.now();try{return bench_'+name+'(...args)}'+
      'finally{(costs.'+name+'??=[]).push(performance.now()-t);'+endGPU+'}}\nfunction bench_'+name+'(');
  }
  return source;
}

// Called inside the test page. Never poll the GPU during the timed interval.
export function profileCalls(gpu) {
  // Diagnostic copies only. A timer can include the wait until another
  // command is submitted, even if draw() did not issue a draw call.
  const audit=gpu==='observe'||gpu==='flush';
  const work=()=>['drawArrays','drawArraysInstanced','blitFramebuffer','copyTexSubImage2D','clear']
    .reduce((n,k)=>n+(window.calls?.[k]||0),0);
  for(const [type,names] of [[Element,['getBoundingClientRect','querySelectorAll']],
    [WebGL2RenderingContext,['drawArrays','blitFramebuffer','drawArraysInstanced','copyTexSubImage2D',...(audit?['clear']:[])]],
    [CanvasRenderingContext2D,['drawImage','putImageData']],[window,['getComputedStyle']]]){
    const proto=type.prototype||type;
    for(const name of names){
      const original=proto[name];
      proto[name]=function(...args){
        if(window.calls)calls[name]=(calls[name]||0)+1;
        return original.apply(this,args);
      };
    }
  }
  if(!gpu)return;
  const groups=new Map(),samples=audit?new Map():null;
  window.gpuProbe={
    start(gl){
      if(!groups.has(gl)){
        const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT);
        groups.set(gl,{ext,queries:[],id:groups.size});
      }
      const {ext,queries}=groups.get(gl);
      if(!ext)return;
      const q=gl.createQuery();
      if(audit)samples.set(q,{context:groups.get(gl).id,index:queries.length,commands:work(),startMs:performance.now(),gpuMs:null});
      gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      queries.push(q);
    },
    stop(gl){
      const {ext,queries}=groups.get(gl);
      if(!ext)return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      if(audit){
        const entry=samples.get(queries.at(-1));
        entry.stopMs=performance.now();
        entry.commands=work()-entry.commands;
        // A separate control, never enabled for the default timer.
        if(gpu==='flush')gl.flush();
      }
    },
    async collect(){
      const gpuMs=[];
      const started=audit?performance.now():0;
      let lost=0,disjoint=false;
      for(const [gl,{ext,queries}] of groups){
        if(!ext)continue;
        const deadline=performance.now()+3000;
        while(queries.length&&!gl.getQueryParameter(queries.at(-1),gl.QUERY_RESULT_AVAILABLE)&&
              performance.now()<deadline&&!gl.isContextLost())await new Promise(r=>setTimeout(r,25));
        if(gl.isContextLost()||gl.getParameter(ext.GPU_DISJOINT_EXT))disjoint=true;
        for(const query of queries){
          if(disjoint||!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))lost++;
          else{
            const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
            gpuMs.push(ms);
            if(audit)samples.get(query).gpuMs=ms;
          }
          gl.deleteQuery(query);
        }
      }
      if(disjoint){lost+=gpuMs.length;gpuMs.length=0}
      const result={gpuMs,disjoint,lost,contexts:groups.size};
      if(audit){
        result.audit={mode:gpu,collectMs:performance.now()-started,
          markMs:performance.getEntriesByName('xg-measure-start','mark')[0]?.startTime,
          samples:[...samples.values()]};
        if(disjoint)for(const entry of result.audit.samples)entry.gpuMs=null;
      }
      return result;
    }
  };
}
