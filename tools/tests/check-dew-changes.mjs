#!/usr/bin/env node
// Compare whole images from screens.mjs or the clean mounts in overlap.mjs.
// Preserve every raw change, including the explicitly requested Dew correction.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boundary} from './dew-boundary.mjs';

const [before,after,out,replay]=process.argv.slice(2);
mkdirSync(out);
const load=dir=>JSON.parse(readFileSync(join(dir,'report.json')));
const a=load(before),b=load(after),rows=r=>r.cases||r.captures.filter(c=>!c.run);
const proof=replay?load(replay):null;
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(a.browser,b.browser);
assert.deepEqual(a.args,b.args);
assert.deepEqual([a.errors,b.errors],[[],[]]);
assert.deepEqual(rows(a).map(r=>r.id),rows(b).map(r=>r.id));
assert.ok(rows(b).length);
if(b.cases)assert.ok(b.cases.every(c=>c.ok));
else for(const r of [a,b]){
  assert.ok(a.gpu&&a.gpu===b.gpu,'Hardware renderer changed');
  assert.equal(r.captures.length,3*rows(r).length);
  for(const run of [0,1,2])
    assert.deepEqual(r.captures.filter(c=>c.run===run).map(c=>c.id),rows(r).map(c=>c.id));
  assert.ok(r.captures.every(c=>c.gpu===r.gpu||c.id.includes('-cpu-')&&!c.gpu));
  assert.ok(r.captures.every(c=>!c.run||c.status==='pass'));
}
const report={browser:b.browser,images:[],changed:0,pixels:0,outside:0,unexplained:0};
for(const {id,geometry} of rows(b)){
  const file=id+(b.cases?'-fresh':'')+'.png';
  const old=readFileSync(join(before,file)),current=readFileSync(join(after,file));
  const {diff,...result}=boundary(old,current,geometry);
  // If the browser stretched a floating layer, require proof from both
  // lossless source canvases and an exact full-frame replay of the old layer.
  if(proof&&geometry.arcs.some(a=>a.layer)){
    const row=proof[id];
    assert.ok(row&&row.before===hash(old)&&row.after===hash(current),id+' missing or stale replay');
    assert.equal(row.material.outside,0);
    assert.equal(row.restored.pixels,0);
    result.replay=row;
  }
  assert.equal(typeof result.pixels,'number');
  report.images.push({id,...result});
  if(!result.pixels)continue;
  report.changed++;
  report.pixels+=result.pixels;
  report.outside+=result.outside;
  if(!result.replay)report.unexplained+=result.outside;
  writeFileSync(join(out,id+'-diff.png'),diff);
  if(result.outside)console.log(id,result.pixels,result.outside,result.firstOutside,result.replay?'exact replay':'not explained');
}
console.log('images',report.images.length,'changed',report.changed,'pixels',report.pixels,
  'outside projected curves',report.outside,'unexplained',report.unexplained);
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
assert.ok(report.changed,'Dew correction was not exercised');
assert.equal(report.unexplained,0);
