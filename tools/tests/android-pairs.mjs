// Aggregate SceneProbe runs independently of Windows or adb. Keep the
// application frame timings separate from startup and physical latency.
// node tools/tests/android-pairs.mjs <dir> <prefix> <rounds> <new-output.json>
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {stats,durationStats} from '../../skills/glassomui/scripts/verify/evidence.mjs';

const [dir,prefix,rounds,output]=process.argv.slice(2);
assert.ok(output&&Number.isSafeInteger(+rounds)&&+rounds>0);
const phases=['dark','day','city','lake','rapid','resize','restore','dew','sheet','close','prism'];
const read=path=>readFileSync(path,'utf8');
const result={};
for(const build of ['before','after']){
  const runs=[];
  for(let i=1;i<=Number(rounds);i++){
    const folder=join(dir,prefix+'-'+build+'-'+i);
    const audit=JSON.parse(read(join(folder+'-audit','comparison.json')));
    assert.equal(Object.keys(audit.screens).length,12);
    assert.equal(Object.keys(audit.actions).length,11);
    assert.ok(Object.values(audit.screens).every(s=>s.status==='pass'&&s.pixels===0),folder);
    assert.ok(Object.values(audit.actions).every(a=>a.ok),folder);
    const [header,...lines]=read(join(folder,'frames.csv')).trim().split(/\r?\n/);
    const cols=header.split(',');
    const frames=lines.map(line=>{
      const values=line.split(',');
      assert.equal(values.length,cols.length);
      const data=Object.fromEntries(cols.map((c,j)=>[c,j?Number(values[j]):values[j]]));
      assert.ok([...phases,'initial'].includes(data.phase));
      for(const k of ['observationsLost','totalNs','deadlineNs'])
        assert.ok(values[cols.indexOf(k)]&&Number.isSafeInteger(data[k]),k);
      assert.ok(data.observationsLost>=0&&data.totalNs>=0);
      return data;
    });
    assert.equal(frames.length,audit.current.all.count);
    assert.equal(stats(frames.map(f=>f.totalNs/1e6)).max,audit.current.all.totalMs.max);
    runs.push(frames);
  }
  const summary={};
  for(const name of ['all',...phases,'initial']){
    const groups=runs.map(run=>run.filter(f=>name==='all'?f.phase!=='initial':f.phase===name));
    const frames=groups.flat();
    if(name==='initial'&&!frames.length)continue;
    if(name!=='initial')assert.ok(groups.every(g=>g.length),'Missing scene '+name);
    const times=group=>group.map(f=>f.totalNs/1e6);
    const peaks=groups.map(group=>stats(times(group)).max);
    summary[name]={...durationStats(times(frames)),over5:frames.filter(f=>f.totalNs>5e6).length,
      peaks,medianPeak:stats(peaks).p50,
      late:frames.filter(f=>f.deadlineNs>0&&f.totalNs>f.deadlineNs).length,
      unknownDeadline:frames.filter(f=>f.deadlineNs<=0).length,
      observationsLost:frames.reduce((n,f)=>n+f.observationsLost,0)};
    if(summary[name].observationsLost)process.exitCode=2;
  }
  result[build]=summary;
  console.log(build,summary.all);
}
writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
