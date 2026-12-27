import test from 'node:test';
import assert from 'node:assert/strict';
import {encode, compare, decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {compositeActions,classify,verifyComposites} from '../../skills/glassomui/scripts/verify/composite.mjs';
import {overall, latency, presentation, synchrony, physicalEvidence, stats} from '../../skills/glassomui/scripts/verify/evidence.mjs';

test('only explicitly selected drag pairs enable a separate composite replay', () => {
  const drag={type:'drag',motion:{pane:'article',foreground:'article strong',composite:true}};
  const off={...drag,motion:{...drag.motion,composite:false}};
  assert.deepEqual(compositeActions([off,drag,{type:'click'},drag]),[1,3]);
  for(const invalid of [{...drag,type:'click'},{...drag,motion:{composite:true}},
    {...drag,motion:{...drag.motion,composite:'false'}}])assert.throws(()=>compositeActions([invalid]),/composite/);
});

test('held and moving pixels must agree through the entire reversal', () => {
  const expected=[0,1,2,3,2,1,0],frames=ids=>ids.map(pose=>({pose,stable:true}));
  const replay=ids=>classify(frames(expected),frames(ids));
  assert.equal(replay([0,0,1,2,3,3,2,1,0,0]).status,'pass');
  for(const ids of [[0,1,2,3],[0,1,2,3,1,2,0],[1,2,3,2,1,0],[]])assert.equal(replay(ids).status,'unverified');
  assert.equal(replay([0,1,2,-1,3,2,1,0]).status,'fail');
  assert.equal(replay([0,1,2,-1,-1,3,2,1,0]).mismatches,2);
  const ref=frames(expected);ref[2].stable=false;
  assert.equal(classify(ref,frames([0,-1,1,2])).status,'unverified');
  for(const ids of [[0,1,0],[0,1,2,2,3]])assert.equal(classify(frames(ids),frames(ids)).status,'unverified');
});

test('unstable captures keep the exact held reference, including a repeated endpoint', async t => {
  const out=mkdtempSync(join(tmpdir(),'glassom-replay-'));
  t.after(()=>{
    if(dirname(out)===resolve(tmpdir()))rmSync(out,{recursive:true,force:true});
  });
  const sample=(value,width=2)=>{
    const data=Buffer.alloc(width*4);
    data[4]=value;
    return encode({width,height:1,data}).toString('base64');
  };
  const captures=[0,0, 4,5, 8,8, 12,12, 0,0, 1].map(v=>sample(v));
  captures.push(sample(0,3));
  const cdp={
    async send(command){
      if(command==='Page.captureScreenshot')return {data:captures.shift()};
    },
    on(){},off(){},async detach(){}
  };
  const page={context:()=>({newCDPSession:()=>cdp})};
  const result=await verifyComposites(out,[0],async recorders=>{
    const replay=recorders.get(0);
    await replay.begin(page);
    for(let i=0;i<4;i++)await replay.step();
    await replay.end();
    return {status:'pass'};
  });
  assert.equal(captures.length,0);
  assert.equal(result.status,'unverified',result.reason);
  const {instability}=result.drags[0];
  assert.deepEqual(instability.map(d=>[d.step,d.pose,d.file]),[
    [1,'pose-1.png','unstable-1.png'],[0,'pose-0.png','first.png'],[4,'pose-0.png','last.png']]);
  for(const delta of instability.slice(0,2)){
    assert.deepEqual([delta.first,delta.pixels,delta.maxDelta],[[1,0],1,1]);
    const diff=decode(readFileSync(join(out,'composites','0',delta.diff)));
    assert.equal(diff.data[3],0);
    assert.equal(diff.data[7],255);
  }
  assert.equal(instability[2].diff,undefined);
  assert.deepEqual(instability[2].expected,[2,1]);
  assert.deepEqual(instability[2].actual,[3,1]);
});

test('one pixel, every channel, even transparent RGB', () => {
  const data = Buffer.alloc(24, 0);
  const reference = encode({width: 3, height: 2, data});
  assert.equal(compare(reference, reference).pixels, 0);
  assert.equal(compare(reference, encode({width: 2, height: 3, data})).status, 'fail');
  for (let i = 0; i < 4; i++) {
    const changed = Buffer.from(data);
    changed[16+i]++;
    const result = compare(reference, encode({width: 3, height: 2, data: changed}), true);
    assert.equal(result.status, 'fail');
    assert.equal(result.pixels, 1);
    assert.equal(result.maxDelta, 1);
    assert.deepEqual(result.first, [1, 1]);
    assert.equal(decode(result.diff).data[19], 255);
  }
  assert.throws(() => compare(reference, reference.subarray(0, 25)));
});

const path = [0, 10, 18, -6, 2, 2, 0, 0];
const motion = (a, b) => path.map((_, id) => {
  const x = path[Math.max(0, id - a)], y = path[Math.max(0, id - b)];
  return {id, glass: [x, x/2], foreground: [y + 30, y/2 + 80]};
});
test('motion, reversal, pause and release', () => {
  assert.equal(synchrony(motion(0, 0)).status, 'pass');
  for (const [a, b, behind] of [[1, 0, 'glass'], [0, 1, 'foreground'], [0, 2, 'foreground']]) {
    const result = synchrony(motion(a, b));
    assert.equal(result.status, 'fail');
    assert.equal(result.behind, behind);
    assert.equal(result.frames, a + b);
  }
  const dropped = motion(0, 0);
  dropped.splice(2, 1);
  assert.equal(synchrony(dropped).status, 'unverified');
  assert.equal(synchrony([]).status, 'unverified');
  assert.equal(synchrony(motion(10, 10)).status, 'unverified');
  assert.equal(synchrony(motion(0, 10)).status, 'fail');
  const lastOnly = motion(0,0).slice(0,4);
  for(const row of lastOnly)row.foreground = lastOnly[0].foreground;
  lastOnly[1].glass=lastOnly[2].glass=lastOnly[0].glass;
  assert.equal(synchrony(lastOnly).status, 'fail');
  assert.equal(synchrony(lastOnly).behind,'unknown');
});

const time = (endMs, uncertaintyMs = 0, source = 'sensor') =>
  ({synchronized: true, source, samples: [{id: 1, startMs: 0, endMs, uncertaintyMs}]});
test('10 ms bounds include measurement uncertainty, invalid/missing evidence cannot pass', () => {
  for (const [ms, error, status] of [[5.01,0,'pass'],[9.99,0,'pass'], [10,0,'pass'], [10.01,0,'fail'],
    [9.99,.02,'unverified'], [10.01,.02,'unverified'], [10.04,.02,'fail']]) {
    assert.equal(latency('input', time(ms, error)).status, status);
    assert.equal(latency('render', time(ms, error, 'frame-trace')).status, status);
  }
  for (const bad of [null, {}, time(-1), time(1, -1), time(Infinity), time(1, 0, 'rAF'),
    {...time(3), synchronized: false}, {...time(3), samples: []}])
    assert.equal(latency('input', bad).status, 'unverified');
  const trace = time(3);
  trace.samples.push({id: 2, startMs: 2, endMs: 12.2, uncertaintyMs: .1}, {});
  assert.equal(latency('input', trace).status, 'fail');
  const measured=latency('input',trace);
  assert.equal(measured.limitMs, 10);
  assert.equal(measured.over10ms, 1);
  assert.deepEqual(measured.over,[2]);
  assert.equal(measured.over5ms, 1);
  const early=latency('input',time(8));
  assert.equal(early.over5ms,1);
  assert.equal(early.over10ms,0);
  assert.equal(overall([synchrony(motion(1, 1)), latency('input', time(10))]), 'pass');
  assert.equal(overall([synchrony(motion(1, 1)), latency('input', time(10.01))]), 'fail');
  assert.equal(overall([]), 'unverified');
  assert.equal(overall([{status: 'pass'}, {status: 'unverified'}]), 'unverified');
  assert.equal(stats(path).max, 18);
});

const screen = {source: 'display-trace', maxHz: 240, allowedHz: 240, scheduleKnown: true, uncertaintyMs: 0,
  slots: [0,1,2,3].map(id => ({id, state: 'presented', presentedMs: id*1000/240}))};
test('decimal endpoints and uncertainties stay on the exact 10 ms boundary',()=>{
  for(const [startMs,endMs,uncertaintyMs,status] of [
    [6.1,16.1,0,'pass'],[1.81,11.8,.01,'pass'],[6.1,16.1,1e-12,'unverified'],
    [6.1,16.11,.01,'unverified'],[6.1,16.100000000000005,0,'fail'],
    [-.003,9.997,0,'pass'],[1e-7,10.0000001,0,'pass'],[1e-7,10.00000011,0,'fail']
  ]){
    const trace={...time(0),samples:[{id:0,startMs,endMs,uncertaintyMs}]};
    assert.equal(latency('input',trace).status,status,JSON.stringify(trace));
  }
});
test('actual miss, lost observation, idle and variable refresh', () => {
  assert.equal(presentation(screen).status, 'pass');
  assert.equal(presentation(screen).budgetMs, 1000/240);
  assert.equal(presentation({...screen, allowedHz: 120}).status, 'fail');
  assert.equal(presentation({...screen, scheduleKnown: false}).status, 'unverified');
  for (const [state, status] of [['missed','fail'], ['lost','unverified'], ['idle','pass']]) {
    const trace = structuredClone(screen);
    trace.slots[1].state = state;
    assert.equal(presentation(trace).status, status);
  }
  const missing = structuredClone(screen);
  missing.slots.splice(2, 1);
  assert.equal(presentation(missing).lost, 1);
  assert.equal(presentation(missing).status, 'unverified');
  const missed=structuredClone(screen);
  missed.slots[1].state=missed.slots[2].state='missed';
  const result=presentation(missed);
  assert.equal(result.status,'fail');
  assert.equal(result.missed,2);
  assert.equal(result.longest,2);
  assert.equal(result.inconsistent,0);
  assert.equal(result.intervalMs.max,12.5);
});

test('foreign build or missing scenario cannot supply evidence', () => {
  const identity = {platform: 'web', device: 'lab', build: 'test1', scenario: 'drag'};
  const proof = {...identity, input: time(4), render: time(3, 0, 'frame-trace'), display: screen,
    sync: {source: 'high-speed-camera', frames: motion(0, 0)}};
  assert.equal(overall(Object.values(physicalEvidence(proof, identity))), 'pass');
  for (const key of ['input', 'render', 'sync', 'display']) {
    const incomplete = structuredClone(proof);
    incomplete[key].lost = 1;
    assert.equal(overall(Object.values(physicalEvidence(incomplete, identity))), 'unverified');
  }
  for (const id of [{...identity, build: 'other'}, {...identity, platform: 'apple'}, {}, null]) {
    assert.equal(overall(Object.values(physicalEvidence(proof, id))), 'unverified');
  }
});

test('reject incomplete timelines, contradictory rates and uncertain slot boundaries', () => {
  const view = structuredClone(screen);
  view.slots[3].presentedMs = 100;
  assert.equal(presentation(view).status, 'unverified');
  assert.equal(presentation(view).inconsistent, 1);
  assert.equal(presentation({...screen,allowedHz:360}).status, 'unverified');
  assert.equal(presentation({...screen,uncertaintyMs:3}).status, 'unverified');
  assert.equal(presentation({...screen,uncertaintyMs:undefined}).status, 'unverified');
  view.slots[3].presentedMs = 12.53;
  assert.equal(presentation({...view,uncertaintyMs:.02}).status, 'pass');
  const lost = time(1);
  lost.samples.push({id:3,startMs:3,endMs:5,uncertaintyMs:0});
  assert.equal(latency('input', lost).status, 'unverified');
  assert.equal(latency('input', {...time(2),lost:1}).status, 'unverified');
});
