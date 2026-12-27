// node tools/tests/webview.mjs <android-output> <new-dir> [reference-output] [--same] [--versions=before,after]
// Compare real Window buffers, including the one just before a remount.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {compare,decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {boundary} from './dew-boundary.mjs';
import {cadence} from '../perf-probe.mjs';
import {durationStats} from '../../skills/glassomui/scripts/verify/evidence.mjs';

const [folder,out,reference,...flags]=process.argv.slice(2);
const same=flags[0]==='--same';
const versions=flags[Number(same)]?.match(/^--versions=(\d+\.\d+\.\d+),(\d+\.\d+\.\d+)$/);
assert.ok(!reference?.startsWith('--')&&flags.length===Number(same)+Number(!!versions),
  'Use [reference-output] [--same] [--versions=before,after]');
const load=d=>JSON.parse(readFileSync(join(d,'web.json')));
const image=(d,id)=>readFileSync(join(d,id+'.png'));
const current=load(folder),before=reference&&load(reference);
const {engine}=current.initial;
const styles=engine==='webgl2'?['prism','dew']:['prism'];
if(current.tactile)styles.push('tactile');
const report={provider:current.provider,engine,companion:current.companion,
  reference:before?(same?'identical':'dew-curves'):null,actions:[],design:[],timing:[],
  version:current.initial.version,referenceVersion:before?.initial.version};
mkdirSync(out);
function frameMetrics(phase){
  const [header,...lines]=readFileSync(join(folder,'frames.csv'),'utf8').trim().split(/\r?\n/);
  const columns=header.split(',');
  const rows=lines.map(line=>line.split(',')).filter(r=>r[0]===phase);
  const numbers=name=>rows.map(r=>{
    const raw=r[columns.indexOf(name)];
    assert.ok(raw&&Number.isSafeInteger(+raw)&&+raw>=0,name);
    return +raw;
  });
  const values=numbers('totalNs').map(n=>n/1e6);
  const lost=numbers('observationsLost').reduce((a,b)=>a+b,0);
  if((!values.length||lost)&&!process.exitCode)process.exitCode=2;
  return {...durationStats(values),lost};
}
function save(name,result,ok,design=false){
  const {diff,status:pixelStatus,...values}=result;
  if(diff&&(!ok||design&&values.pixels)){
    values.difference=name+'-diff.png';
    writeFileSync(join(out,values.difference),diff);
  }
  if(!ok){
    process.exitCode=1;
    console.error('Mismatch',name,values);
  }
  return {...values,pixelStatus,ok};
}
function geometry(s,buffer){
  const {width,height}=decode(buffer),{dpr,pixel}=s;
  const [left,top]=current.offset.map(px=>px/dpr);
  const arcs=[];
  if(s.style==='dew')for(const r of s.cards){
    const {radius}=r;
    for(const x of [-1,1])for(const y of [-1,1]){
      arcs.push({x,y,radius,pixel,layer:true,
        cx:left+r.x+(x<0?radius:r.w-radius),cy:top+r.y+(y<0?radius:r.h-radius)});
    }
  }
  return {arcs,viewport:[width/dpr,height/dpr],dpr};
}
try{
  // A version bump must be explicit. Check the CSS token on every sample
  // without relaxing geometry, rendering path or pixel comparisons.
  const expected=versions?.[2]??current.initial.version;
  assert.ok(typeof expected==='string'&&expected.length>0,'Missing CSS version');
  function checkVersion(run,version){
    for(const s of [run.initial,...run.samples])assert.equal(s.version,version,s.id+' CSS version');
  }
  checkVersion(current,expected);
  if(before)checkVersion(before,versions?.[1]??expected);
  assert.ok(['webgl2','canvas2d'].includes(engine));
  assert.equal(current.samples.length,styles.length*10);
  if(before){
    assert.equal(!!before.tactile,!!current.tactile,'Compare the same requested styles');
    assert.equal(before.provider,current.provider);
    assert.deepEqual(before.offset,current.offset);
    assert.equal(before.initial.engine,engine);
  }
  for(const style of styles){
    const id=s=>style+'-'+s;
    const state=step=>current.samples.find(s=>s.id===id(step));
    const top=step=>state(step).cards.find(c=>c.id==='c');
    for(const [key,delta] of [['x',-44.5],['y',-38.25]]){
      const change=top('move')[key]-top('triple')[key];
      assert.ok(Math.abs(change-delta)<.05,'Unapplied '+key+' translation in '+style);
    }
    assert.deepEqual(state('reorder').cards,state('fresh').cards);
    assert.deepEqual(state('single').cards,state('restore').cards);
    for(const [step,count] of Object.entries({single:1,double:2,triple:3,off:3,on:3,move:3,reorder:3,fresh:3,motion:3,restore:1})){
      const s=state(step);
      assert.equal(s.engine,engine);assert.equal(s.render,'lens');assert.equal(s.style,style);
      assert.equal(s.cards.length,count);assert.ok(s.surface.every(v=>v>0));
      const off=step==='off',expected=style==='dew'?[off?2:24,37,24]:[off?5:30,29,25];
      assert.ok(expected.every((v,i)=>Math.abs(v-s.knob[i])<.05),s.id+' unexpected knob '+s.knob);
      if(step==='motion'){
        assert.ok(s.times.length>=3&&s.times.every((v,i,a)=>Number.isFinite(v)&&(!i||v>a[i-1])));
        assert.equal(s.positions.length,s.times.length);
        const range=Math.max(...s.positions)-Math.min(...s.positions);
        assert.ok(range>60&&range<69,'Expected visible motion of the middle card');
        report.timing.push({style,range,individual:s.individual,raf:cadence(s.times),totalMs:frameMetrics(s.id)});
      }
      // The warm reorder may be stale in the original. The freshly mounted
      // state and its equality to the candidate reorder are checked separately.
      if(before&&(same||step!=='reorder')){
        const old=before.samples.find(b=>b.id===s.id);
        for(const k of ['dpr','cards','width','height','surface','pixel','style','engine','knob'])
          assert.deepEqual(s[k],old[k],s.id+' '+k);
        const actual=image(folder,s.id);
        const match=boundary(image(reference,s.id),actual,geometry(s,actual));
        report.design.push({id:s.id,...save(s.id,match,same?match.pixels===0:match.outside===0,true)});
      }
    }
    for(const [a,b,equal] of [['single','double',false],['double','triple',false],
      ['triple','off',false],['off','on',false],['on','move',false],
      ['move','reorder',false],['reorder','fresh',true],['single','restore',true]]){
      const match=compare(image(folder,id(a)),image(folder,id(b)),true);
      const name=id(a+'-'+b);
      report.actions.push({name,equal,...save(name,match,Number.isFinite(match.pixels)&&(match.pixels===0)===equal)});
    }
  }
  if(engine!=='webgl2'){
    console.error('No WebGL 2, Dew unverified');
    if(!process.exitCode)process.exitCode=process.env.REQUIRE_WEBGL==='1'?1:2;
  }
  console.log(current.provider,engine,report.actions.length,'checks',report.design.length,'reference images');
  for(const {style,raf,totalMs} of report.timing)
    console.log(style,raf.fps.toFixed(1),'rAF/s',totalMs.p95,'ms p95',totalMs.lost,'lost',
      totalMs.over10ms+'/'+totalMs.count,'FrameMetrics samples over 10ms');
}finally{writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')}
