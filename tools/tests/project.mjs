#!/usr/bin/env node
// node tools/tests/project.mjs <skill-dir> <new-dir>
// Work entirely outside the checkout, as an agent would after installing a skill.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {cpSync,readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {openTarget} from '../../skills/glassomui/scripts/verify/target.mjs';
import {digest} from '../../skills/glassomui/scripts/verify/bundles.mjs';

const [source,dest]=process.argv.slice(2);
const dir=resolve(dest),installed=join(dir,'설치본','glassomui'),app=join(dir,'테스트 앱');
mkdirSync(dir);
cpSync(source,installed,{recursive:true,errorOnExist:true});
const script=name=>join(installed,'scripts',name);
const run=promisify(execFile);
const exportTo=(kind,file)=>run(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
  [script('export.py'),kind,file],{cwd:dir});
const cli=script('verify-project.mjs');
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const host={platform:'web',build:'test-host',scenario:'local',device:'test-browser',timeout:8000,
  ready:'#app[data-xg-root]',roots:[{selector:'#app',style:'prism',engine:'webgl2'}]};
const results=[];
async function verify(name,test,status,requireWebGL=process.env.REQUIRE_WEBGL){
  const cfg={...test,output:name};
  const config=join(dir,name+'.json');
  writeFileSync(config,JSON.stringify(cfg,null,2),{flag:'wx'});
  const args=[cli,'--config',config];
  // Use async child processes so a local URL server can continue to respond.
  const result=await run(process.execPath,args,{cwd:dir,timeout:125000,
    env:{...process.env,REQUIRE_WEBGL:requireWebGL}})
    .then(data=>({...data,code:0}),error=>error);
  const file=join(dir,name,'report.json');
  if(result.killed)throw Error(name+' timed out');
  const report=json(file);
  const compact=Object.fromEntries(Object.entries(report.checks).map(([k,v])=>[k,v.status]));
  results.push({name,status:report.status,checks:compact,code:result.code});
  writeFileSync(join(dir,'tests.json'),JSON.stringify(results,null,2));
  console.log(name,report.status,...Object.values(compact).slice(0,4));
  assert.equal(report.status,status,result.stdout+' '+result.stderr);
  assert.equal(result.code,{unverified:2,pass:0,fail:1}[status]);
  assert.equal(readFileSync(join(dir,name,'summary.txt'),'utf8').trim(),result.stdout.trim().split(/\r?\n/).slice(0,-1).join('\n'));
  return report.checks;
}
const click=(target,expect)=>({type:'click',target,expect});
const attr=(target,attribute,equals)=>({target,attribute,equals});
const theme=click({role:'button',name:'테마 전환'},attr('#app','data-xg-theme','light'));
const templates={
 'starter-minimal':[theme],
 'list-filter':[click('.xg-segment button:nth-of-type(2)',attr('.xg-segment button:nth-of-type(2)','aria-pressed','true'))],
 dashboard:[theme,click('#sw-away + button',attr('#sw-away + button','aria-checked','true'))],
 'settings-sheet':[click('#open-sheet',{target:'#sheet',visible:true}),
   click('#sw-contrast',attr('#app','data-xg-contrast','more')),
   {type:'range',target:'#sheet-op',value:55,expect:attr('#sheet-op','aria-valuetext','55%')},
   {type:'press',target:'#done-sheet',key:'Enter',expect:{target:'#sheet',visible:false}}]
};
await exportTo('templates',app);
await exportTo('web',join(app,'glass'));
for(const [name,actions] of Object.entries(templates)){
  const target=join(app,name+'.html');
  const sheet=name==='settings-sheet';
  const ui=await run(process.execPath,[script('check-ui.mjs'),target],{cwd:dir}).catch(error=>error);
  if(sheet){
    assert.equal(ui.code,2);
    assert.match(ui.stderr,/UNVERIFIED/);
  }else{
    assert.match(ui.stdout,/desktop/);assert.match(ui.stdout,/mobile/);
  }
  const roots=sheet?[{...host.roots[0],panes:['#sheet']}]:host.roots;
  const checks=await verify(name,{...host,target,scenario:name,roots,actions},'unverified');
  assert.equal(checks.project.status,'pass');
  assert.equal(checks.accessibility.status,'pass');
  if(name==='settings-sheet')assert.equal(checks.accessibility.actions[2].disabled,true);
  assert.match(checks.pixels.reason,/Stable candidate/);
}

const original=join(app,'before.html');
writeFileSync(original,'<!doctype html><button onclick="this.textContent=\'Saved\'">Save</button>');
const beforeConfig={...host,mode:'before',target:original,ready:'button',roots:undefined,
  actions:[click('button',{target:'button',text:'Saved'})]};
const previous=await verify('before',beforeConfig,'unverified');
assert.equal(previous.original.status,'pass');
assert.equal(previous.pixels.status,'unverified');
assert.ok(readFileSync(join(dir,'before/original/state-1.png')).length);
const invalidBefore=await verify('before-broken',{...beforeConfig,actions:[click('button',{target:'button',text:'Save'})]},'fail');
assert.equal(invalidBefore.original.status,'fail');

const fixture=`<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="./glass/glassomui-all.css">
<style>
 html,body{margin:0}main,aside{display:inline-block;vertical-align:top;position:relative;width:45vw;height:420px}
 article{left:20px;top:42px;height:128px;width:210px;padding:22px;border-radius:26px}
 section{overflow:auto;height:200px}aside article{margin-bottom:400px}
</style>
<main><article data-xg-pane><strong>거실 조명</strong><button>이동</button></article></main>
<aside><section><article data-xg-pane>활동 기록</article></section></aside>
<script type="module">
 import {mount} from './glass/glassomui.mjs';
 const card=document.querySelector('main article'),grip=card.querySelector('button');
 const mountA=mount(document.querySelector('main'),{local:true,style:'prism'});
 const mountB=mount(document.querySelector('aside'),{local:true,style:'dew'});
 let down;
 grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);down=e.clientX};
 grip.onpointermove=e=>{if(e.buttons)card.style.translate=(e.clientX-down)+'px 0'};
</script>`;
const path=join(app,'패널.html');
writeFileSync(path,fixture);
const roots=[{selector:'main',style:'prism',engine:'webgl2'},{selector:'aside',style:'dew',engine:'webgl2'}];
const drag={type:'drag',target:{role:'button',name:'이동'},delta:[108,0],steps:10,
  motion:{pane:'main article',foreground:'main strong'}};
const test={...host,ready:'aside[data-xg-root]',target:path,roots,scenario:'two roots',
  actions:[drag,{type:'scroll',target:'aside section',dy:16}]};
const quick=async(...args)=>run(process.execPath,[script('check-ui.mjs'),path,...args],{cwd:dir}).catch(error=>error);
assert.match((await quick('--expect-pane','main article','--live')).stdout,/desktop/);
assert.equal((await quick('--expect-pane','main strong')).code,1);
assert.equal((await quick('--expect-pane','article')).code,1);
const unrelated=await verify('unrelated',{...test,roots:[{...roots[0],panes:['aside article']},roots[1]]},'fail');
assert.match(unrelated.project.reason,/top-level glass pane/);
const checks=await verify('multiple',{...test,baseline:'multiple/visual'},'unverified');
assert.equal(checks.pixels.status,'unverified');
assert.equal(checks.project.status,'pass');
assert.equal(checks.motion.status,'pass');
assert.equal(checks.composite,undefined);
assert.equal(checks.project.actions[0].submission.count,21);
const full={...test,fullRaster:true,baseline:'multiple/visual'};
const mixedRaster=await verify('full-raster',full,'unverified');
assert.equal(mixedRaster.pixels.status,'unverified');
assert.match(mixedRaster.pixels.reason,/environment/);
assert.equal(mixedRaster.motion.status,'pass');
assert.ok(json(join(dir,'full-raster','visual','manifest.json')).flags.includes('--disable-partial-raster'));
const repeated=await verify('full-repeat',{...full,baseline:'full-raster/visual'},'unverified');
assert.equal(repeated.pixels.status,'pass');
assert.equal(repeated.motion.status,'pass');
const invalid=await verify('bad-raster',{...test,fullRaster:'false'},'fail');
assert.match(invalid.setup.reason,/fullRaster/);
const server=await openTarget(path);
try{
  const ui=await run(process.execPath,[script('check-ui.mjs'),server.url],{cwd:dir});
  assert.match(ui.stdout,/dew/);
  const verified=await verify('url',{...test,target:server.url,baseline:'multiple/visual'},'unverified');
  assert.equal(verified.pixels.status,'pass');
  assert.equal(verified.motion.status,'pass');
  assert.equal(verified.input.status,'unverified');
  const missing=await verify('missing',{...test,target:new URL('absent.html',server.url).href},'fail');
  assert.match(missing.project.reason,/404/);
}finally{server.close()}
const again=spawnSync(process.execPath,[cli,'--config',join(dir,'url.json')],{cwd:dir,encoding:'utf8'});
assert.equal(again.status,1);assert.match(again.stderr,/EEXIST/);
const bad=(name,html,extra={})=>{
  const target=join(app,name+'.html');
  writeFileSync(target,html);
  return verify(name,{...test,target,...extra},'fail');
};
// A document wheel uses the exported app. The nested fixture also checks
// a horizontal path and a transient pixel invisible to the final-state check.
const wheel={type:'wheel',target:'html',at:[4,160],delta:[0,36],steps:6,
  motion:{pane:'article',foreground:'article h2',composite:true}};
const docScroll=await verify('wheel-document',{...host,width:390,height:500,
  target:join(app,'list-filter.html'),actions:[wheel]},'unverified');
assert.equal(docScroll.motion.status,'pass');
assert.equal(docScroll.composite.status,'pass',docScroll.composite.reason);
assert.equal(docScroll.composite.wheels[0].observed.length,13);
const nestedWheel={...wheel,target:'aside section',at:[610,135],
  motion:{pane:'aside article',foreground:'aside strong',composite:true}};
const scroller=fixture.replace('<aside><section><article data-xg-pane>활동 기록',
  '<aside><section data-xg-scroll style="scrollbar-width:none"><article data-xg-pane><strong>활동 기록</strong>')
  .replace('</style>','section::after{content:"";display:block;width:1200px;height:1px}</style>');
const inner=join(app,'스크롤.html');
writeFileSync(inner,scroller);
const wheelConfig={...test,target:inner,actions:[nestedWheel,{...nestedWheel,delta:[18,0]}]};
const nestedCheck=await verify('wheel-nested',wheelConfig,'unverified');
assert.equal(nestedCheck.motion.status,'pass');
assert.equal(nestedCheck.composite.status,'pass',nestedCheck.composite.reason);
assert.deepEqual(nestedCheck.composite.wheels.map(w=>w.observed.length),[13,13]);
assert.equal(nestedCheck.motion.samples,26);
const brokenWheel=await bad('wheel-wrong',scroller.replace('</script>',`
 const edge=document.createElement('div');
 edge.style.cssText='position:fixed;top:0;left:0;z-index:10;width:1px;height:1px;pointer-events:none;background:red';
 document.querySelector('section').addEventListener('scroll',()=>{
   document.body.append(edge);
   requestAnimationFrame(()=>requestAnimationFrame(()=>edge.remove()));
 });
</script>`),{actions:[nestedWheel]});
assert.equal(brokenWheel.motion.status,'pass');
assert.equal(brokenWheel.composite.status,'fail');
assert.equal(brokenWheel.composite.wheels[0].difference.pixels,1);
assert.deepEqual(brokenWheel.composite.wheels[0].difference.first,[0,0]);
for(const [name,change,reason] of [
  ['outside',{at:[-1,1]},/inside the viewport/],['blocked',{at:[20,120]},/outside the target/],
  ['fractional',{delta:[0,5]},/integer CSS/],['overflow',{delta:[0,6000]},/scroll range/]
]){
  const invalidWheel=await verify('wheel-'+name,{...wheelConfig,actions:[{...nestedWheel,...change}]},'fail');
  assert.match(invalidWheel.project.reason,reason);
}

const login=await bad('login','<input type="password">',{timeout:1800});
assert.match(login.project.reason,/Login/);
const wrong=await bad('wrong-page','<h1>Not ready</h1>',{timeout:1800});
assert.match(wrong.project.reason,/Ready/);
const unmounted=await bad('missing-js',fixture.replace('glassomui.mjs','unused.mjs'),{timeout:1800});
assert.ok(unmounted.project.errors.some(e=>e.includes('404')));
const stale=await bad('stale',fixture.replace('let down;', "window.GlassomUI={version:'3.5'};let down;"));
assert.match(stale.project.reason,/version mismatch/);
const duplicate=await bad('wrong-root',fixture,{roots:[roots[0],roots[0]]});
assert.match(duplicate.project.reason,/Duplicate/);
const broken=await bad('bad-second',fixture.replace('<aside>','<aside style="--xg-ds-version:3.5">'));
assert.match(broken.project.reason,/aside.*version/);
const idle=await bad('broken-input',fixture.replace('if(e.buttons)','if(false)'));
assert.match(idle.project.reason,/did not move/);
const changed=await bad('design-change',fixture.replace('활동 기록','이전 기록'),{baseline:'multiple/visual'});
assert.equal(changed.pixels.status,'fail');
assert.ok(changed.pixels.comparison[0].pixels>0);
const empty=await bad('no-panes',fixture.replaceAll(' data-xg-pane',''));
assert.match(empty.project.reason,/No visible glass components/);
const hidden=await bad('hidden-canvas',fixture.replace('</style>','.xg-surface{opacity:0!important}</style>'));
assert.match(hidden.project.reason,/visible glass rendering/);
const cpuPage=join(app,'fallback.html');
writeFileSync(cpuPage,fixture.replace('<script type="module">',`<script>
  const context=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args) {
    return type==='webgl2'?null:context.call(this,type,...args);
  };
</script><script type="module">`));
const fallback={...test,target:cpuPage,actions:[test.actions[1]],
  roots:roots.map(({selector,style})=>({selector,style,allowFallback:true}))};
for(const value of [undefined,'0','1']){
  const result=await run(process.execPath,[script('check-ui.mjs'),cpuPage],
    {cwd:dir,env:{...process.env,REQUIRE_WEBGL:value}}).then(r=>({...r,code:0}),error=>error);
  assert.equal(result.code,value==='1'?1:0,result.stdout+result.stderr);
  if(value==='1')assert.match(result.stderr,/requires WebGL 2/);
  else assert.match(result.stdout,/canvas2d/);
}
const software=await verify('software',fallback,'unverified','0');
assert.equal(software.project.status,'pass');
assert.equal(software.project.states[0][1].engine,'canvas2d');
assert.equal(software.project.states[0][1].style,'prism');
assert.match(software.project.states[0][1].fallback,/unavailable/);
const required=await verify('required-gl',fallback,'fail','1');
assert.match(required.project.reason,/Unexpected engine/);
const forbidden=await verify('fallback-forbidden',{...fallback,
  roots:fallback.roots.map(root=>({...root,allowFallback:false}))},'fail','0');
assert.match(forbidden.project.reason,/Expected dew/);
const inert=await bad('range-without-listener',fixture.replace('<strong>','<input type="range" value="20"><strong>'),
  {actions:[{type:'range',target:'input',value:45,expect:{target:'main input',value:'45'}}]});
assert.match(inert.project.reason,/host effect/);
const dupSize=join(app,'two-equal.html');
writeFileSync(dupSize,fixture.replace('</main>','<article data-xg-pane style="top:240px">다른 카드</article></main>'));
const group={...test,actions:[{...drag,motion:{...drag.motion,pane:'main article:first-of-type'}}]};
const equal=await verify('two-equal',{...group,target:dupSize},'unverified');
assert.equal(equal.project.status,'pass');
assert.equal(equal.motion.status,'pass');
assert.equal(equal.project.actions[0].submission.count,21);
const stack=(name,coords,move='')=>{
  const file=join(app,name+'.html');
  const extra=coords.map(([x,y])=>'<article data-xg-pane style="left:'+x+'px;top:'+y+
    'px;pointer-events:none">다른 카드</article>').join('');
  writeFileSync(file,fixture.replace('article{left','article{position:absolute;left')
    .replace('</main>',extra+'</main>').replace('if(e.buttons)card.style.translate',
      'if(e.buttons){'+move+'} if(e.buttons)card.style.translate'));
  return file;
};
const live={...group,actions:[{...drag,motion:{...group.actions[0].motion,composite:true}}]};
const stacked=await verify('three-equal',{...live,target:stack('three',[[208,98],[124,141]])},'unverified');
assert.equal(stacked.project.status,'pass');
assert.equal(stacked.motion.status,'pass');
assert.equal(stacked.project.actions[0].submission.count,21);
assert.equal(stacked.project.states[0][0].overlap.pairs,3);
assert.equal(stacked.composite.status,'pass',stacked.composite.reason);
assert.equal(stacked.composite.drags[0].observed.length,21);
// Add a transient error to a single pixel, without touching the submitted
// glass rectangle or the DOM foreground measurement.
const transient=await verify('wrong-composite',{...live,target:stack('transient',[[208,98],[124,141]],`
  const pixel=document.body.appendChild(document.createElement('i'));
  pixel.style.cssText='position:fixed;inset:0;width:1px;height:1px;background:#f0f;z-index:1000';
  setTimeout(()=>pixel.remove(),42);`)},'fail');
assert.equal(transient.motion.status,'pass');
assert.equal(transient.composite.status,'fail');
assert.ok(transient.composite.drags[0].mismatches>0);
assert.equal(transient.composite.drags[0].difference.pixels,1);
assert.deepEqual(transient.composite.drags[0].difference.first,[0,0]);
const clock=join(app,'clock.html');
writeFileSync(clock,fixture.replace('</script>',`
  const clock=document.body.appendChild(document.createElement('span'));
  function update(){clock.textContent=performance.now();requestAnimationFrame(update)}
  update();
</script>`));
const varying=await verify('changing-scene',{...test,target:clock,
  actions:[{...drag,steps:3,reverse:false,motion:{...drag.motion,composite:true}}]},'unverified');
assert.equal(varying.motion.status,'pass');
assert.equal(varying.composite.status,'unverified');
const changing=varying.composite.drags[0];
assert.ok(changing.instability.length>=1&&changing.instability.length<=3);
assert.ok(changing.instability.some(d=>d.file.startsWith('unstable-')));
for(const d of changing.instability){
  assert.equal(d.pose,'pose-'+changing.poses[d.step].pose+'.png');
  assert.ok(d.pixels>0&&d.maxDelta>0&&d.first.length===2);
  assert.equal(d.diff,'diff-'+d.file);
  assert.ok(readFileSync(join(dir,'changing-scene','composites','0',d.diff)).length>0);
}
const lagging=await verify('lagging',{...group,target:stack('lagging',[[208,98],[124,141]],
  'Object.assign(card.querySelector("strong").style,{position:"relative",left:(down-e.clientX)/2+"px"});')},'fail');
assert.equal(lagging.project.status,'pass');
assert.equal(lagging.motion.status,'fail');
assert.ok(lagging.project.actions[0].submission.mismatches>0);
const ambiguous=await verify('ambiguous',{...group,target:stack('coincident',[[20,42]])},'unverified');
assert.equal(ambiguous.project.status,'pass');
assert.equal(ambiguous.motion.status,'unverified');
assert.match(ambiguous.motion.reason,/unique/);
const concurrent=await verify('concurrent',{...group,target:stack('concurrent',[[208,98]],
  'card.nextElementSibling.style.translate=(down-e.clientX)+"px 0";')},'unverified');
assert.equal(concurrent.project.status,'pass');
assert.equal(concurrent.motion.status,'unverified');
assert.match(concurrent.motion.reason,/unique/);
const split=fixture.replace('<link rel="stylesheet" href="./glass/glassomui-all.css">',
  ['glassomui-tokens','glassomui','glassomui-kit'].map(name=>
    '<link rel="stylesheet" href="./glass/'+name+'.css">').join('\n'));
const missingDew=await bad('missing-dew-css',split);
assert.equal(missingDew.project.assets.css,false);
const inactive=await bad('inactive-dew-css',split.replace('<style>',
  '<link rel="stylesheet" media="print" href="./glass/glassomui-dew.css">\n<style>'));
assert.equal(inactive.project.assets.css,false);
assert.ok(inactive.project.assets.files.some(f=>f.name==='glassomui-dew.css'&&!f.active));
const imported=join(app,'imported.html');
writeFileSync(imported,split.replace('<style>',`<style>@import "./glass/glassomui-dew.css";`));
const viaImport=await verify('imported',{...test,target:imported},'unverified');
assert.equal(viaImport.project.assets.css,true);
const legacy=join(app,'legacy');
mkdirSync(legacy);
writeFileSync(join(legacy,'glassomui-dew.css'),'/* outdated resource */');
const mixed=await bad('conflicting-dew-css',fixture.replace('<style>',
  '<link rel="stylesheet" href="./legacy/glassomui-dew.css">\n<style>'));
assert.equal(mixed.project.assets.css,false);
const prismOnly=join(app,'split-css.html');
writeFileSync(prismOnly,split.replace("style:'dew'","style:'prism'"));
const partial=await verify('split',{...test,target:prismOnly,roots:roots.map(r=>({...r,style:'prism'}))},'unverified');
assert.equal(partial.project.status,'pass');
assert.equal(partial.project.assets.css,true);
const addon=join(app,'glass','glassomui-webview.css');
const generate=()=>run(process.execPath,[script('webview-css.mjs'),join(app,'glass')],{cwd:dir});
await generate();
await assert.rejects(generate(),/EEXIST/);
const legacyTarget=join(app,'webview.html');
const extended=fixture.replace('<style>','<link rel="stylesheet" href="./glass/glassomui-webview.css">\n<style>');
writeFileSync(legacyTarget,extended);
const modern=await verify('webview',{...test,target:legacyTarget,baseline:'multiple/visual'},'unverified');
assert.equal(modern.project.assets.css,true);
assert.equal(modern.project.assets.expected.companion,digest(readFileSync(addon,'utf8')));
assert.equal(modern.pixels.status,'pass');
appendFileSync(addon,'\n/* another version */\n');
const staleCSS=await bad('old-companion',extended);
assert.equal(staleCSS.project.assets.css,false);
const runtime=join(app,'glass','glassomui.js'), css=join(app,'glass','glassomui-all.css');
appendFileSync(runtime,'\n// Changed build without a version bump\n');
await assert.rejects(generate(),/matching GlassomUI bundle/);
const mismatch=await verify('old-js',{...test,actions:[drag]},'fail');
assert.equal(mismatch.project.assets.status,'fail');
const hash=path=>digest(readFileSync(path,'utf8'));
const pinned=await verify('pinned',{...test,assets:{js:[hash(runtime)],css:[hash(css)]}},'unverified');
assert.equal(pinned.project.status,'pass');
assert.equal(pinned.project.assets.status,'pass');
const home=join(dir,'홈랩.html');
await exportTo('prism',home);
const standalone=await verify('home',{...host,target:home,kind:'home',fragment:'home',
  ready:'#prism-glassom[data-ready]',roots:[{selector:'#prism-glassom',style:'prism',engine:'webgl2'}],
  actions:[{...drag,target:'.pg-grip',motion:{pane:'.pg-deck',foreground:'.pg-copy strong',composite:true}}]},'unverified');
assert.equal(standalone.project.status,'pass');
assert.equal(standalone.motion.status,'pass');
assert.equal(standalone.composite.status,'pass',standalone.composite.reason);
assert.equal(standalone.composite.drags[0].observed.length,21);
assert.equal(standalone.accessibility.status,'pass');
console.log('Installed skill verified in',dir);
