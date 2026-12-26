import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {auditNative} from '../../skills/glassomui/scripts/verify/native.mjs';
import {openTarget} from '../../skills/glassomui/scripts/verify/target.mjs';

const skill=resolve('skills/glassomui');
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'글래썸 검증 '));
  t.after(()=>rmSync(dir,{recursive:true}));
  return dir;
}
const exec=(...args)=>spawnSync(process.execPath,[join(skill,'scripts/check-native.mjs'),...args],{encoding:'utf8'});

test('audits mixed platforms separately and rejects runtime-only and import-only hosts',t=>{
  const dir=fixture(t);
  const write=(name,body)=>writeFileSync(join(dir,name),body);
  write('GlassomComposeKit.kt','GlassomCard { Text(GlassomTokens.palette) }');
  write('GlassomUI.swift','Text("A").glassomUI(GlassomTokens.touchMin)');
  const only=auditNative(dir);
  assert.deepEqual(only.map(r=>[r.appFiles,r.status]),[[0,'fail'],[0,'fail']]);
  write('App.kt','import kit.GlassomCard\nimport kit.GlassomTokens\n// GlassomCard { GlassomTokens.touch }\nval a="GlassomCard { GlassomTokens.a }"');
  write('App.swift','/* Button().glassomUI(GlassomTokens.spacing) */\nimport GlassomUI');
  assert.ok(auditNative(dir).every(r=>!r.hasEngineRef&&!r.hasTokensRef));
  write('App.kt','fun App() { GlassomCard { Text(GlassomTokens.palette) } }');
  assert.equal(exec('--platform','android',dir).status,0);
  assert.equal(exec(dir,'--platform','apple').status,1);
  assert.equal(exec(dir).status,1);
  write('App.swift','Text("hello").glassomUI(GlassomTokens.spacing)');
  assert.equal(exec(dir).status,0);
  assert.equal(exec(dir,'--platform','windows').status,2);
  assert.equal(exec(dir,'--platform').status,2);
  write('App.kt','fun App() { GlassomCard { Text(GlassomTokens.palette) }; Button(Modifier.height(43.dp)) }');
  assert.equal(exec(dir).status,1);
  write('App.kt','fun App() { GlassomCard { Text(GlassomTokens.palette) }; Button(Modifier.height(143.dp)) }');
  assert.equal(exec(dir).status,0);
});

test('token checker requires each CSS input before comparing generated assets',t=>{
  const dir=fixture(t),scripts=join(dir,'scripts'),web=join(dir,'assets/web');
  mkdirSync(scripts);mkdirSync(web,{recursive:true});
  copyFileSync(join(skill,'scripts/sync_tokens.py'),join(scripts,'sync_tokens.py'));
  copyFileSync(join(skill,'tokens.json'),join(dir,'tokens.json'));
  for(const file of ['glassomui-kit.css','glassomui.css','glassomui-dew.css','glassomui-tactile.css']){
    const run=spawnSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
      [join(scripts,'sync_tokens.py'),'--check'],{encoding:'utf8'});
    assert.equal(run.status,1);
    assert.ok(run.stderr.includes(file),run.stderr);
    copyFileSync(join(skill,'assets/web',file),join(web,file));
  }
});

test('the local loader serves UTF-8 HTML and JS modules only within the selected web root',async t=>{
  const dir=fixture(t);
  const file=join(dir,'첫 화면.html');
  writeFileSync(file,'홈랩');
  writeFileSync(join(dir,'app.mjs'),'export default 1;');
  const target=await openTarget(file);
  t.after(()=>target.close());
  assert.equal(await (await fetch(target.url)).text(),'홈랩');
  assert.match((await fetch(new URL('app.mjs',target.url))).headers.get('content-type'),/javascript/);
  assert.equal((await fetch(new URL('missing.html',target.url))).status,404);
  assert.equal((await fetch(new URL('%xx',target.url))).status,404);
  await assert.rejects(openTarget(file,join(skill,'assets/web')));
});
