// Compare the actual Activity buffers. No OS overlays, crops, masks or alignment.
import {readFileSync as read, writeFileSync as write, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {stats,latencyLimitMs} from '../../skills/glassomui/scripts/verify/evidence.mjs';

const [, ,original,current,out,mode] = process.argv;
const tactile = mode === '--tactile';
if (mode && !tactile) throw Error('Expected --tactile');
if (!out) throw Error('node tools/tests/android-probe.mjs <reference> <run> <new-report-dir>');
mkdirSync(out);
const scenes = ['start','dew','sheet','close','dark','lake','prism','city','day','latest','compact','restored'];
if (tactile) scenes.push('tactile','tactile-sheet','tactile-close','tactile-prism');
const report = {screens:{}, actions:{}, original:metrics(original), current:metrics(current)};
const image = (dir,scene) => read(join(dir,scene + '.png'));
for (const scene of scenes) {
  const {diff,...result} = compare(image(original,scene),image(current,scene),true);
  if (diff) write(join(out,scene + '-diff.png'),diff);
  if (result.status !== 'pass') process.exitCode = 1;
  report.screens[scene] = result;
}
for (const [scene,reference,shouldMatch] of [
  ['dew','start',false],['sheet','dew',false],['close','dew',true],['dark','close',false],
  ['lake','dark',false],['prism','lake',false],['city','prism',false],['day','start',true],
  ['latest','day',true],['compact','latest',false],['restored','start',true],
  ...(tactile ? [['tactile','start',false],['tactile-sheet','tactile',false],
    ['tactile-close','tactile',true],['tactile-prism','start',true]] : [])
]) {
  const {pixels} = compare(image(current,scene), image(current,reference));
  const ok = Number.isFinite(pixels) && (pixels === 0) === shouldMatch;
  if (!ok) process.exitCode = 1;
  report.actions[scene] = {reference,shouldMatch,pixels,ok};
}
write(join(out,'comparison.json'),JSON.stringify(report,null,2));
console.table(Object.entries(report.screens).map(([scene,r]) => {
  const phase = {start:'initial',latest:'rapid',compact:'resize',restored:'restore'}[scene] || scene;
  return {scene, pixels:r.pixels, action:report.actions[scene]?.ok, frames:report.current[phase]?.count,
    oldMaxMs:report.original[phase]?.totalMs.max, newMaxMs:report.current[phase]?.totalMs.max};
}));

function metrics(path) {
  const [header,...lines] = read(join(path,'frames.csv'),'utf8').trim().split(/\r?\n/).map(s=>s.split(','));
  if (!lines.length || header[0] !== 'phase') throw Error('No frame metrics');
  const frames = lines.map(([phase,...columns]) => {
    if (columns.length !== header.length - 1 || columns.some(n => !n || !Number.isFinite(+n)))
      throw Error('Incomplete frame metrics');
    return {phase, ...Object.fromEntries(columns.map((value,i) => [header[i+1],Number(value)]))};
  });
  const result = {};
  for (const key of new Set(['all',...frames.map(f=>f.phase)])) {
    const records = key === 'all' ? frames : frames.filter(f=>f.phase===key);
    const times = field=>stats(records.map(f=>f[field]).filter(n=>n>=0).map(n=>n/1e6));
    result[key] = {
      count: records.length, observationsLost: records.reduce((n,f)=>n+f.observationsLost,0),
      limitMs: latencyLimitMs, over10ms: records.filter(f=>f.totalNs>latencyLimitMs*1e6).length,
      over5ms: records.filter(f=>f.totalNs>5e6).length,
      overDeadline: records.filter(f=>f.deadlineNs>0 && f.totalNs>f.deadlineNs).length,
      totalMs:times('totalNs'), gpuMs:times('gpuNs'), layoutMs:times('layoutNs'),
      animationMs:times('animationNs'), drawMs:times('drawNs'), commandMs:times('commandNs')
    };
  }
  return result;
}
