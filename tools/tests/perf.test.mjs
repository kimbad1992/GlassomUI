import test from 'node:test';
import assert from 'node:assert/strict';
import {cadence} from '../perf-probe.mjs';
import {groupStats} from '../summarize-perf.mjs';
import {matchInput} from '../trace-input.mjs';

function sample(repeat) {
  const t=repeat*1000;
  const stamps=[t,t+8,t+16];
  const raw={stamps,marks:[t*1000,(t+20)*1000],
    display:[t-1,t,t+8,t+8.1,t+16,t+22].map(v=>Math.round(v*1000)),
    actions:[],dispatch:[6,2]};
  return {repeat,device:'desktop',phase:'open',build:'after',readyMs:100,positions:0,
    raw,overlap:1,raf:cadence(stamps),browserDisplay:cadence([t,t+8.1,t+16])};
}
test('group native CDP stamps per page, outside markers and close pulses stay separate',()=>{
  const result=groupStats([sample(0),sample(1)]);
  assert.equal(result.runs,2);
  assert.equal(result.browser.intervalMs.count,4);
  assert.equal(result.raf.pooledFps,125);
  assert.equal(result.browser.pooledFps,125);
  assert.equal(result.overlap,2);
  assert.equal(result.firstDispatchMs.count,2);
  assert.equal(result.openMs.over5ms,2);
  assert.equal(result.closeMs.over5ms,0);
  assert.equal(result.dispatchMs.max,6);
  const damaged=sample(0);
  damaged.raw.display.splice(1,1);
  assert.throws(()=>groupStats([damaged]),/Interval count/);
});

test('measure quiet browser pulses per run and keep intentional idle out of gaps',()=>{
  const rows=[sample(0),sample(1)];
  for(const r of rows)r.raw.reference=Array.from({length:25},(_,i)=>i*(r.repeat?4:8));
  const {schedule}=groupStats(rows);
  assert.deepEqual(schedule.map(s=>s.referenceMs.p50),[8,4]);
  assert.deepEqual(schedule.map(s=>s.raf.longIntervals),[0,2]);
  assert.deepEqual(schedule.map(s=>s.browser.longIntervals),[0,2]);
  const idle=rows[1];
  idle.raw.stamps=[];
  idle.raf=cadence([]);
  assert.equal(groupStats([idle]).schedule[0].browser,null);
  rows[0].raw.reference.pop();
  assert.throws(()=>groupStats(rows),/reference pulses/);
  delete rows[0].raw.reference;
  assert.throws(()=>groupStats(rows),/Missing reference/);
});

test('profile costs, disjoint observations and extra idle work stay visible',()=>{
  const make=repeat=>({repeat,style:'prism',device:'phone',count:3,sheet:false,stack:true,
    raf:cadence([0,10,20]),browserDisplay:cadence([]),calls:{drawArrays:6},idle:repeat?{drawArrays:1}:{},
    raw:{stamps:[0,10,20],trace:{shown:[]},costs:{frame:[.25,6],...(repeat?{}:{gpuMs:[1,2]})},
      timer:{lost:repeat?2:0,disjoint:!!repeat,gpuMs:repeat?[]:[1,2]}}});
  const result=groupStats([make(0),make(1)]);
  assert.equal(result.browser,null);
  assert.equal(result.raf.pooledFps,100);
  assert.equal(result.timer.lost,2);
  assert.equal(result.timer.disjoint,1);
  assert.equal(result.idle.drawArrays,1);
  assert.equal(result.calls.drawArrays,12);
  assert.equal(result.costs.frame.over5ms,2);
  assert.equal(result.costs.gpuMs.count,2);
});

function drag(i,ts){
  const span=(name,from,to)=>['b','e'].map((ph,j)=>({
    name,pid:203,tid:45,id2:{local:'0xc'},ph,ts:ts+(j?to:from),
    args:name==='EventLatency'&&!j?{event_latency:{event_type:'MOUSE_DRAGGED'}}:{}
  }));
  return [
    ...span('EventLatency',0,6500),
    ...span('RendererMainProcessing',1000,1500),
    {pid:203,tid:51,ts:ts+1200,name:'xg-drag-'+i},
    ...span('SubmitCompositorFrameToPresentationCompositorFrame',2000,6500),
    ...span('Swap',2900,3000),
    ...span('SwapEndToPresentationCompositorFrame',3000,6500)
  ];
}
test('match local tracks reused across drags, preserve the presentation wait',()=>{
  const input=[...drag(1,50000),...drag(0,10000)];
  const good=matchInput(input,2);
  assert.equal(good.lost,0);
  assert.equal(good.rows[1].mark,51200);
  assert.equal(good.metrics.generationToPresentation.over5ms,2);
  assert.equal(good.metrics.mainToSwapEnd.max,2);
  assert.equal(good.metrics.mainEndToSubmit.max,.5);
  assert.equal(good.metrics.submitToSwapEnd.max,1);
  assert.equal(good.metrics.swapEndToPresentation.max,3.5);
  const noSwap=input.filter(e=>!(e.name==='Swap'&&e.ts===13000));
  assert.equal(matchInput(noSwap,2).lost,1);
  assert.equal(matchInput([...input,{name:'xg-drag-1',ts:51200,pid:203}],2).lost,1);
  const changed=input.map(e=>e.name==='xg-drag-1'?{...e,pid:204}:e);
  assert.equal(matchInput(changed,2).lost,1);
  const shifted=input.map(e=>e.name==='xg-drag-1'?{...e,ts:51501}:e);
  assert.equal(matchInput(shifted,2).lost,1);
  assert.equal(matchInput([],2).metrics.mainToSwapEnd.p95,null);
});
