#!/usr/bin/env node
// node tools/tests/opacity-frames.mjs <skill-dir> <new-dir>
// Separate the range's own output from an application layout mutation in
// the same batch. Use real WebGL submissions, without forcing ui.render().
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';

const [kit,output]=process.argv.slice(2);
mkdirSync(output);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const report={cases:[],errors:[]};

async function exercise(browser,engine,style,mixed){
  const page=await browser.newPage({viewport:{width:600,height:340},reducedMotion:'reduce'});
  page.on('pageerror',e=>report.errors.push(e.message));
  try{
    await page.setContent(`<style>
      body{margin:0}main{position:relative;width:600px;height:340px}
      section{display:flex;padding:40px 15px}i{white-space:pre;font:18px monospace}
      article{position:relative;flex:none;width:340px;height:166px;padding:14px;border-radius:26px}
    </style>
    <main><section><i>1</i><article data-xg-pane>
      <strong>Opacity</strong>
      <div data-xg-opacity><input type="range" min="0" max="100" value="50" aria-label="Opacity"></div>
      <output data-xg-output></output><span data-xg-output></span>
    </article></section></main>`);
    await page.addStyleTag({path:join(kit,'assets/web/glassomui-all.css')});
    await page.addScriptTag({path:join(kit,'assets/web/glassomui.js')});
    const result=await page.evaluate(async({style,mixed})=>{
      const proto=WebGL2RenderingContext.prototype,locations=new WeakSet();
      const locate=proto.getUniformLocation,send=proto.uniform4fv;
      let x=null,submits=0;
      proto.getUniformLocation=function(program,name){
        const pos=locate.call(this,program,name);
        if(pos&&name==='area'&&locate.call(this,program,'shape'))locations.add(pos);
        return pos;
      };
      proto.uniform4fv=function(pos,values,...rest){
        if(locations.has(pos)){x=values[0];submits++}
        return send.call(this,pos,values,...rest);
      };
      const root=document.querySelector('main'),input=root.querySelector('input');
      const card=root.querySelector('article'),sibling=root.querySelector('i');
      const ui=GlassomUI.mount(root,{local:true,style,opacity:50,theme:'dark'});
      if(ui.engine!=='webgl2'||ui.style!==style)throw Error('Expected '+style+' WebGL');
      const tick=()=>new Promise(requestAnimationFrame);
      await document.fonts.ready;
      await new Promise(done=>setTimeout(done,250));
      await tick();await tick();
      const start=card.getBoundingClientRect().left,initial=x,before=submits;
      input.focus();
      const labels=[];
      for(const value of [0,10,20]){
        input.value=String(value);
        input.dispatchEvent(new Event('input',{bubbles:true}));
        if(mixed&&value===0)sibling.textContent='123456';
        // Allow mutation delivery and a microtask paint, without crossing a frame.
        await Promise.resolve();await Promise.resolve();await Promise.resolve();
        labels.push([...root.querySelectorAll('[data-xg-output]')].map(n=>n.textContent));
      }
      const early=x,intermediate=submits-before;
      input.blur();
      await tick();await tick();await tick();
      const final=x,end=card.getBoundingClientRect().left,updates=submits-before;
      const value=input.getAttribute('aria-valuetext');
      ui.destroy();
      return {start,initial,early,final,end,intermediate,updates,labels,value};
    },{style,mixed});
    report.cases.push({engine,style,mixed,...result});
    console.log(engine,style,mixed?'with host':'labels',result.intermediate,result.updates);
  }finally{await page.close()}
}

try{
  for(const engine of ['chromium','firefox','webkit']){
    const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
    try{
      for(const style of ['prism','dew','tactile'])for(const mixed of [false,true])
        await exercise(browser,engine,style,mixed);
    }finally{await browser.close()}
  }
  assert.deepEqual(report.errors,[]);
  for(const t of report.cases){
    assert.deepEqual(t.labels,[['0%','0%'],['10%','10%'],['20%','20%']]);
    assert.equal(t.value,'20%');
    assert.equal(t.initial,t.start);
    assert.equal(t.final,t.end);
    assert.ok(t.updates>0);
    if(t.mixed){
      assert.ok(t.end>t.start);
      assert.equal(t.early,t.end,'The application move must reach this paint');
    }else assert.equal(t.intermediate,0,'Submitted a transient label-only range value');
  }
}finally{writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2))}
