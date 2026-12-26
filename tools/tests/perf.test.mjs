import test from 'node:test';
import assert from 'node:assert/strict';
import {cadence} from '../perf-probe.mjs';
import {groupStats} from '../summarize-perf.mjs';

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
