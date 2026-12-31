import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {auditNative} from '../../skills/glassomui/scripts/verify/native.mjs';
import {openTarget} from '../../skills/glassomui/scripts/verify/target.mjs';
import {encode} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {compareCaptures} from '../../skills/glassomui/scripts/verify/captures.mjs';

const skill=resolve('skills/glassomui');
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'글래썸 검증 '));
  t.after(()=>rmSync(dir,{recursive:true}));
  return dir;
}
const exec=(...args)=>spawnSync(process.execPath,[join(skill,'scripts/check-native.mjs'),...args],{encoding:'utf8'});

test('local build pins match normalized content and never replace project configuration',t=>{
  const dir=fixture(t),cli=join(skill,'scripts/verify-project.mjs');
  const pins=(...files)=>spawnSync(process.execPath,[cli,'--assets',...files],{cwd:dir,encoding:'utf8'});
  writeFileSync(join(dir,'1.js'),'  abc\r\n');
  writeFileSync(join(dir,'2.mjs'),'abc\n');
  writeFileSync(join(dir,'색.css'),'\nabc');
  writeFileSync(join(dir,'empty.js'),'\r\n ');
  writeFileSync(join(dir,'build.json'),'{}');
  const hash='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const result=pins('1.js','2.mjs','색.css');
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),{assets:{js:[hash],css:[hash]}});
  assert.equal(pins('2.mjs').status,1);
  assert.equal(pins('empty.js','색.css').status,1);
  assert.equal(pins('1.js','색.css','--config','build.json').status,1);
  assert.equal(pins('1.js','색.css','build.json').status,1);
  assert.equal(readFileSync(join(dir,'build.json'),'utf8'),'{}');
});

test('project checks separate native source, build, runtime and physical evidence',t=>{
  const dir=fixture(t),shader=join(skill,'assets/native/glsl/glass.frag');
  const base={build:'unit-build',scenario:'sheet',device:'unit-device'};
  const inspect=(name,platform,target,expected,evidence)=>{
    const cfg={...base,platform,target,output:'artifacts/'+name};
    if(evidence){
      cfg.evidence=name+'-data.json';
      writeFileSync(join(dir,cfg.evidence),JSON.stringify(evidence));
    }
    const path=join(dir,name+'.json');
    writeFileSync(path,JSON.stringify(cfg));
    const result=spawnSync(process.execPath,[join(skill,'scripts/verify-project.mjs'),'--config',path],
      {cwd:dir,encoding:'utf8'});
    assert.equal(result.status,expected,result.stderr+' '+result.stdout);
    return JSON.parse(readFileSync(join(dir,cfg.output,'report.json'),'utf8')).checks;
  };
  const sample=resolve('examples/android');
  const source=inspect('android','android',sample,2);
  assert.equal(source.android.status,'pass');
  assert.equal(source.build.status,'unverified');
  const host={...base,platform:'android',native:{build:{status:'pass',source:'unit-test'},
    runtime:{status:'fail',source:'unit-test'}}};
  const observed=inspect('runtime','android',sample,1,host);
  assert.equal(observed.build.status,'pass');
  assert.equal(observed.runtime.status,'fail');
  const mismatch=inspect('stale','android',sample,2,{...host,build:'wrong'});
  assert.equal(mismatch.runtime.status,'unverified');
  const apple=join(dir,'Content.swift');
  writeFileSync(apple,'Text("Example").glassomUI(GlassomTokens.radius)');
  assert.equal(inspect('apple','apple',apple,2,host).apple.status,'pass');
  const pane='Text("Example").glassomPane(radius: GlassomTokens.Radius.card)';
  writeFileSync(apple,`GlassomBackdrop(id: "Example") { Color.blue } content: { ${pane} }`);
  assert.equal(inspect('apple-pane','apple',apple,2,host).apple.status,'pass');
  writeFileSync(apple,pane);
  assert.equal(inspect('apple-pane-alone','apple',apple,1,host).apple.status,'fail');
  assert.equal(inspect('glsl','glsl',shader,2).shader.status,'pass');
  writeFileSync(join(dir,'old.frag'),'void main() {}');
  assert.equal(inspect('old','glsl','old.frag',1).shader.status,'fail');
});

test('host PNGs must be independent and match in name, size and every channel',t=>{
  const dir=fixture(t),baseline='원래 화면',captures='새 화면';
  const run=(name,config={baseline,captures})=>compareCaptures(config,dir,join(dir,name));
  for(const name of [baseline,captures])mkdirSync(join(dir,name));
  assert.equal(run('none').status,'unverified');
  const write=(name,state,pixel,width=1)=>writeFileSync(join(dir,name,state+'.png'),
    encode({width,height:1,data:Buffer.alloc(width*4,pixel)}));
  for(const folder of [baseline,captures])write(folder,'light',16);
  assert.equal(run('same').status,'pass');
  assert.equal(run('alias',{baseline,captures:baseline}).status,'unverified');
  write(captures,'light',17);
  const changed=run('change');
  assert.equal(changed.status,'fail');
  assert.equal(changed.images[0].pixels,1);
  assert.equal(changed.images[0].maxDelta,1);
  assert.ok(readFileSync(join(dir,'change/visual/diff-light.png')).length);
  write(captures,'light',16,2);
  assert.equal(run('size').status,'fail');
  write(captures,'light',16);
  write(captures,'dark',16);
  assert.deepEqual(run('extra').unexpected,['dark.png']);
  write(baseline,'dark',16);
  write(baseline,'sheet',16);
  assert.deepEqual(run('absent').absent,['sheet.png']);
});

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
  assert.equal(exec('--platform','android',dir).status,1);
  write('App.kt','fun App() { GlassomBackdrop { GlassomCard { Text("Hello") } } }');
  assert.equal(exec('--platform','android',dir).status,0);
  write('App.swift','GlassomPresetBackdrop()\nGlassomCard { GlassomButton("OK") {} }\nlet palette = GlassomTokens.spacing');
  const [gradient]=auditNative(dir,'apple');
  assert.equal(gradient.hasComponentRef,true);
  assert.equal(gradient.hasEngineRef,false);
  assert.equal(exec(dir,'--platform','apple').status,1);
  assert.equal(exec(dir).status,1);
  write('App.swift','Text("hello").glassomUI(GlassomTokens.spacing)');
  assert.equal(exec(dir).status,0);
  assert.equal(exec(dir,'--platform','windows').status,2);
  assert.equal(exec(dir,'--platform').status,2);
  write('App.kt','fun App() { GlassomBackdrop { GlassomCard { Text(GlassomTokens.palette) } }; Button(Modifier.height(43.dp)) }');
  assert.equal(exec(dir).status,1);
  write('App.kt','fun App() { GlassomBackdrop { GlassomCard { Text(GlassomTokens.palette) } }; Button(Modifier.height(143.dp)) }');
  assert.equal(exec(dir).status,0);
});

test('native documentation snippets contain a real optical entry point',t=>{
  const dir=fixture(t);
  const text=readFileSync(join(skill,'references/native.md'),'utf8');
  const blocks=text.split('```').filter((_,i)=>i%2);
  for(const [ext,tag] of [['kt','kotlin'],['java','java'],['swift','swift']]){
    const sample=blocks.find(block=>block.startsWith(tag+'\n')&&
      (ext!=='kt'||block.includes('GlassomCard')));
    assert.ok(sample,tag);
    const file=join(dir,'Screen.'+ext);
    writeFileSync(file,sample.slice(tag.length+1));
    const [audit]=auditNative(file);
    assert.equal(audit.status,'pass',audit.violations.join(' / '));
    assert.equal(audit.hasEngineRef,true);
  }
  const file=join(dir,'App.java');
  writeFileSync(file,'GlassOptics g = new GlassOptics(scale); GlassomScene scene = new GlassomScene(scale); GlassomTokens.Optics.APP_OPACITY;');
  assert.equal(auditNative(file)[0].hasEngineRef,false);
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
  const {hostname,port}=new URL(target.url);
  assert.equal(hostname,'127.0.0.1');
  assert.ok(Number(port)>=49152);
  assert.equal(await (await fetch(target.url)).text(),'홈랩');
  assert.match((await fetch(new URL('app.mjs',target.url))).headers.get('content-type'),/javascript/);
  assert.equal((await fetch(new URL('missing.html',target.url))).status,404);
  assert.equal((await fetch(new URL('%xx',target.url))).status,404);
  await assert.rejects(openTarget(file,join(skill,'assets/web')));
});
