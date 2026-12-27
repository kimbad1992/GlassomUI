#!/usr/bin/env node
// node tools/summarize-perf.mjs <one benchmark output directory> <new-summary.json>
// Recompute distributions from raw observations, including breaks between
// runs. Never form an interval across a page navigation or pool unlike devices.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {stats,durationStats} from '../skills/glassomui/scripts/verify/evidence.mjs';

const read=(dir,key)=>JSON.parse(readFileSync(join(dir,key+'.json'),'utf8'));
const sum=values=>values.reduce((n,x)=>n+x,0);
const gaps=times=>times.slice(1).map((t,i)=>t-times[i]);
const duration=durationStats;
const totalOf=(rows,get)=>sum(rows.map(get));
const collect=(rows,get)=>rows.flatMap(row=>get(row)??[]).filter(Number.isFinite);
const counter=(rows,key)=>Object.fromEntries([...new Set(rows.flatMap(r=>Object.keys(r[key]||{})))].sort()
  .map(k=>[k,totalOf(rows,r=>r[key]?.[k]||0)]));

function shown(raw) {
  const {display,marks}=raw.trace||raw;
  if(!marks)return [];
  assert.equal(marks.length,2,'Trace markers missing');
  const sorted=display.filter(t=>t>=marks[0]&&t<=marks[1]);
  return sorted.filter((t,i)=>i===sorted.length-1||sorted[i+1]-t>1000).map(v=>v/1000);
}

function cadence(runs,field,extract) {
  const values=[],fps=[];
  let slowest;
  for(const r of runs){
    const raw=gaps(extract(r.raw));
    assert.equal(raw.length,r[field].count,'Interval count in saved trace differs');
    assert.ok(raw.every(v=>v>=0),'Unordered timestamps');
    if(!raw.length)continue;
    const rate=raw.length*1000/sum(raw);
    assert.ok(Math.abs(rate-r[field].fps)<1e-5,'Reported rate differs from raw stamps');
    fps.push(rate);
    if(!slowest||rate<slowest.fps)slowest={repeat:r.repeat,fps:rate};
    for(const gap of raw)values.push(gap);
  }
  if(!values.length)return null;
  return {intervalMs:stats(values),pooledFps:values.length*1000/sum(values),
    medianFps:stats(fps).p50,slowest};
}

// A long interval can be an intentionally unchanged scene (e.g. scrolling
// less than a physical pixel). Keep the raw gap and do not infer dropped
// hardware frames. Ignore discontinuous open/close or theme idle periods.
function compareSchedule(r) {
  const idle=gaps(r.raw.reference);
  assert.ok(idle.length===24&&idle.every(v=>Number.isFinite(v)&&v>0),'Invalid reference pulses');
  const referenceMs=stats(idle);
  const summarize=times=>{
    const values=gaps(times);
    if(!values.length)return null;
    const longer=values.filter(v=>v>referenceMs.p50*1.5);
    return {count:values.length,longIntervals:longer.length,longestMs:stats(longer).max};
  };
  const continuous=r.raw.stamps.length>1;
  return {repeat:r.repeat,referenceMs,raf:summarize(r.raw.stamps),
    browser:continuous?summarize(shown(r.raw)):null};
}

// A callback can repeat the same scroll offset, slider value or transform.
// These are DOM observations and requests, separate from CDP display stamps.
function transitions(values,n){
  assert.ok(Array.isArray(values)&&values.length===n,'Missing or extra position samples');
  let changed=0,repeated=0,run=0,longestRepeat=0;
  for(let i=0;i<n;i++){
    assert.ok(Number.isFinite(values[i])||typeof values[i]==='string','Invalid position sample');
    if(!i)continue;
    if(values[i]!==values[i-1]){changed++;run=0}
    else{repeated++;longestRepeat=Math.max(++run,longestRepeat)}
  }
  return {changed,repeated,longestRepeat};
}

// A draw wrapper may return without issuing any draw, clear, blit or
// texture-copy command. Retain those timers in the overall distribution.
function gpuAudit(rows) {
  const mode=rows[0].raw.timer?.audit?.mode;
  const withCommands=[],withoutCommands=[],collection=[];
  for(const {raw} of rows){
    const t=raw.timer, a=t?.audit;
    assert.ok(a&&a.mode===mode&&['observe','flush'].includes(mode),'Mixed GPU audit modes');
    assert.ok(Number.isFinite(a.collectMs)&&a.collectMs>=0&&Number.isFinite(a.markMs),'Invalid GPU timing marks');
    collection.push(a.collectMs);
    const contexts=Array.from({length:t.contexts},()=>[]);
    for(const q of a.samples){
      const list=contexts[q.context];
      assert.ok(Number.isInteger(q.context)&&list&&list.length===q.index,'GPU query order changed');
      assert.ok(Number.isInteger(q.commands)&&q.commands>=0&&Number.isFinite(q.startMs)&&
        q.startMs>=a.markMs&&Number.isFinite(q.stopMs)&&q.stopMs>=q.startMs,'Invalid GPU observation');
      list.push(q.gpuMs);
      if(q.gpuMs===null)continue;
      assert.ok(!t.disjoint&&Number.isFinite(q.gpuMs)&&q.gpuMs>=0,'Invalid GPU query result');
      (q.commands?withCommands:withoutCommands).push(q.gpuMs);
    }
    const values=contexts.flat().filter(ms=>ms!==null);
    assert.equal(a.samples.length-values.length,t.lost,'Unreported GPU query loss');
    assert.deepEqual(values,t.gpuMs,'GPU query values changed');
    assert.deepEqual(values,raw.costs?.gpuMs??[],'GPU cost values changed');
  }
  return {mode,withCommands:duration(withCommands),withoutCommands:duration(withoutCommands),
    collectionMs:stats(collection)};
}

export function groupStats(rows) {
  const costs=Object.fromEntries([...new Set(rows.flatMap(r=>Object.keys(r.raw.costs||{})))].sort()
    .map(k=>[k,duration(collect(rows,r=>r.raw.costs?.[k]))]));
  const timers=rows.map(r=>r.raw.timer).filter(Boolean);
  const browser=cadence(rows,'browserDisplay',shown);
  const raf=cadence(rows,'raf',raw=>raw.stamps);
  const {device,phase,style,count,sheet,stack,alignment,manual,build}=rows[0];
  assert.ok(rows.every(r=>r.manual===manual),'Mixed manual and automatic rendering');
  assert.ok(rows.every(r=>r.alignment===alignment),'Mixed overlap layouts');
  const group={device,phase,style,count,sheet,stack,alignment,manual,build,runs:rows.length,
    raf,browser,overlap:totalOf(rows,r=>r.overlap||0)};
  if(rows.some(r=>r.raw.host)){
    assert.ok(rows.every(r=>r.raw.host),'Missing host observation');
    group.host=rows.map(({raw:{host},repeat})=>{
      const {startUtcMs,endUtcMs,cpuBusyPct,unavailable}=host;
      const gpu=host.gpu&&[...new Set(host.gpu.map(g=>g.device))].map(device=>{
        const samples=host.gpu.filter(g=>g.device===device);
        return {device,busyPct:stats(samples.map(g=>g.busyPct)),celsius:stats(samples.map(g=>g.celsius))};
      });
      return {repeat,startUtcMs,endUtcMs,cpuBusyPct,gpu,unavailable};
    });
  }
  if(rows.some(r=>r.raw.reference)){
    assert.ok(rows.every(r=>Array.isArray(r.raw.reference)),'Missing reference pulses');
    group.schedule=rows.map(compareSchedule);
  }
  if(phase){
    group.readyMs=stats(collect(rows,r=>r.readyMs));
    group.distinct=stats(collect(rows,r=>r.positions));
    if(raf&&rows.some(r=>r.raw.positionSamples)){
      group.positions=rows.map(({raw,repeat,positions})=>{
        const observed=transitions(raw.positionSamples,raw.stamps.length);
        assert.equal(new Set(raw.positionSamples).size,positions,'Distinct position count changed');
        if(phase!=='scroll')return {repeat,observed};
        const requested=transitions(raw.scrollRequests,raw.stamps.length);
        return {repeat,observed,requested};
      });
    }
    group.dispatchMs=duration(collect(rows,r=>r.raw.dispatch));
    group.firstDispatchMs=duration(collect(rows,r=>r.raw.dispatch[0]));
    if(phase==='open'){
      group.openMs=duration(collect(rows,r=>r.raw.dispatch.filter((_,i)=>i%2===0)));
      group.closeMs=duration(collect(rows,r=>r.raw.dispatch.filter((_,i)=>i%2===1)));
    }
  }
  if(Object.keys(costs).length||timers.length){
    group.costs=costs;
    group.calls=counter(rows,'calls');
    group.idle=counter(rows,'idle');
    group.timer={runs:timers.length,unavailable:timers.filter(t=>!t.gpuMs.length).length,
      lost:totalOf(timers,t=>t.lost),disjoint:timers.filter(t=>t.disjoint).length};
    if(timers.some(t=>t.audit))group.timer.audit=gpuAudit(rows);
  }
  return group;
}

export function aggregate(dir){
  const {browser,devices,rounds,profile,gpu,audit,results,styles,scenarios,stack,alignment,duration,transitions}=read(dir,'report');
  assert.ok(Number.isInteger(rounds)&&rounds>0);
  const groups=new Map(),skipped=[],environments=new Set();
  const expected=rounds*devices.length*(scenarios?scenarios.length*2:styles.length*(stack?3:4));
  assert.equal(results.length,expected,'Incomplete benchmark');
  for(const row of results){
    if(row.skip){skipped.push(row);continue}
    const {device,phase,build,repeat,style,count,sheet}=row;
    const id=phase?[device,phase,repeat,build]:[device,style,count,sheet?'sheet':'panes',repeat];
    const raw=read(dir,id.join('-'));
    assert.equal(raw.repeat,repeat);
    assert.equal(raw.device,device);
    assert.equal(raw.raw.timer?.audit?.mode,audit,'GPU audit differs from report');
    assert.equal(raw.alignment,alignment,'Different overlap layout in raw trace');
    assert.equal(row.alignment,alignment,'Different overlap layout in row');
    assert.deepEqual(raw.browserDisplay,row.browserDisplay);
    const identity=phase?[device,phase,build]:[device,style,count,sheet,!!stack];
    assert.deepEqual(identity,phase?[raw.device,raw.phase,raw.build]:
      [raw.device,raw.style,raw.count,raw.sheet,!!raw.stack]);
    const key=identity.join('|');
    const env=phase?{device,width:raw.width,height:raw.height,dpr:raw.dpr,gpu:raw.gpu,build,
      buffers:raw.buffers,desynchronized:raw.desynchronized}:{device,...raw.info};
    environments.add(JSON.stringify({...env,surfaceSize:raw.surfaceSize}));
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(raw);
  }
  const summaries=[];
  for(const rows of groups.values()){
    rows.sort((a,b)=>a.repeat-b.repeat);
    assert.deepEqual(rows.map(r=>r.repeat),Array.from({length:rounds},(_,i)=>i),'Missing or duplicate repeat');
    summaries.push(groupStats(rows));
  }
  return {browser,profile,gpu,audit,duration,transitions,rounds,alignment,skipped,
    environments:[...environments].map(s=>JSON.parse(s)),groups:summaries};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [input,output]=process.argv.slice(2);
  if(!input||!output)throw Error('Supply one complete benchmark directory and a new output file');
  const result=aggregate(input);
  writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(result.groups.length,'groups,',result.rounds,'runs each,',result.skipped.length,'skipped');
}
