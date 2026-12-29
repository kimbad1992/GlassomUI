import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const script=resolve('skills/glassomui/scripts/export.py');
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'GlassomUI 새 앱 '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return (name,...options)=>{
    const path=join(dir,name), [target,...args]=options;
    const result=spawnSync(process.env.PYTHON||'python3',[script,target,path,...args],{encoding:'utf8'});
    return {...result,path,read:file=>readFileSync(join(path,file),'utf8')};
  };
}
test('editable presets include their scene and preserve the default project',t=>{
  const run=fixture(t);
  for(const [name,marker] of [['default','starter-minimal.html'],['home','demo.js'],['minimal','Minimal Starter'],
      ['dashboard','Dashboard Blueprint'],['tactile-wave','modules'],['tactile-gallery','gallery'],['tactile-scroll','scroll']]){
    const tactile=name.startsWith('tactile-');
    const app=run(name,'project',...(name==='default'?[]:['--preset',name]),...(tactile?[]:['--style','dew']));
    assert.equal(app.status,0,app.stderr);
    const html=app.read('index.html');
    assert.ok(html.includes(tactile?'data-initial-view="'+marker+'"':marker),name);
    assert.ok(!html.includes('../web/')&&!html.includes('../demo/'));
    assert.ok(app.read('glass/glassomui.js').includes("const defaultStyle='"+(tactile?'tactile':'dew')+"';"));
    if(name==='home'||tactile){
      for(const file of ['wallpapers/skyline.webp','fonts/pretendard.css','fonts/OFL.txt',
        ...(tactile?['afterglow.webm','atlas.webp','glass-wall.js']:['demo.css','demo.js'])])
        assert.ok(existsSync(join(app.path,file)),file);
    }
    if(name==='home')assert.ok(html.includes('data-initial-style="dew"'));
    assert.equal(run(name,'project','--preset','home').status,2);
    assert.equal(app.read('index.html'),html);
  }
});
test('invalid preset combinations never create partial projects',t=>{
  const run=fixture(t);
  for(const args of [['project','--preset','tactile-wave','--style','dew'],['web','--preset','home'],
    ['project','--preset','home','--view','scroll'],['project','--preset','unknown']]){
    const result=run('invalid',...args);
    assert.equal(result.status,2);
    assert.equal(existsSync(result.path),false);
  }
});
