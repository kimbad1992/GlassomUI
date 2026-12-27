#!/usr/bin/env node
// Exercise an app without demo IDs. CDP captures do not touch page styles.
import {createRequire} from 'node:module';
import {resolve, join} from 'node:path';
import {mkdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fitSurface} from './viewport.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [kit, output] = process.argv.slice(2);
mkdirSync(output);
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-gpu-compositing','--disable-gpu-rasterization','--disable-accelerated-2d-canvas']});
const report = [];
async function exercise(style, withSwitch, cpu) {
  const id = [style,withSwitch?'control':'plain',cpu?'cpu':'gpu'].join('-');
  const p = await browser.newPage({viewport:{width:720,height:440}});
  const surfaceSize=await fitSurface(p);
  await p.setContent(`<style>
    body{margin:0;height:980px}main,aside{position:relative;width:360px;height:420px;float:left}
    section{width:330px;height:310px;overflow:auto}article{margin:70px 0 320px 18px;
      padding:22px;width:202px;height:126px;border-radius:26px}
    .right{translate:48px 0}.travel{transition:translate .25s}
    @keyframes drift{to{transform:translateY(46px)}}.drift{animation:drift .3s linear infinite alternate}
    </style>
    <main><section><article data-xg-pane><strong>Control panel</strong>
      ${withSwitch?'<button data-xg-switch role="switch" aria-checked="true"></button>':''}
    </article></section></main><aside><article data-xg-pane>Unrelated panel</article></aside>`);
  await p.addStyleTag({path:join(kit,'assets/web/glassomui-all.css')});
  await p.addScriptTag({path:join(kit,'assets/web/glassomui.js')});
  await p.evaluate(({style,cpu})=>{
    if(cpu){
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        return kind==='webgl2'?null:original.call(this,kind,...args);
      };
    }
    window.counts={main:0,aside:0};
    window.box=null;
    // The shape shader receives the exact CSS geometry sent to WebGL.
    const proto=WebGL2RenderingContext.prototype;
    const lookup=proto.getUniformLocation, send=proto.uniform4fv, locations=new WeakMap();
    proto.getUniformLocation=function(program,name){
      const loc=lookup.call(this,program,name);
      if(loc&&name==='area')locations.set(loc,!!lookup.call(this,program,'shape'));
      return loc;
    };
    proto.uniform4fv=function(loc,values,...rest){
      if(locations.get(loc)){
        const root=this.canvas.parentElement.localName;
        counts[root]++;
        if(root==='main')window.box=values.slice(0,4);
      }
      return send.call(this,loc,values,...rest);
    };
    window.card=document.querySelector('main article');
    const mount=selector=>GlassomUI.mount(document.querySelector(selector),{local:true,style,theme:'dark',
      background(ctx,w,h){
        for(let x=0;x<w;x+=8){ctx.fillStyle=x%16?'#95aafc':'#341759';ctx.fillRect(x,0,8,h)}
      }});
    window.ui=mount('main');
    window.second=mount('aside');
  },{style,cpu});
  assert.equal(await p.evaluate(()=>ui.engine),cpu?'canvas2d':'webgl2');
  const cdp=await p.context().newCDPSession(p);
  const capture=async()=>Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64');
  const settle=()=>p.evaluate(async()=>{
    await new Promise(r=>setTimeout(r,230));
    await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getComputedTiming().endTime<Infinity).map(a=>a.finished));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  const changes={
    translate:()=>card.style.translate='26px 12px',
    transform:()=>card.style.transform='translate(-8px,20px)',
    nested:()=>card.parentElement.scrollTop=24,
    outer:()=>scrollTo(0,22),
    css:()=>{card.style.translate='';card.classList.add('travel','right')},
    cancel:()=>{card.classList.remove('right');card.getBoundingClientRect();card.getAnimations().forEach(a=>a.cancel())},
    reset:()=>{card.className='';card.style.cssText='';card.parentElement.scrollTop=0;scrollTo(0,0)}
  };
  await settle();
  const failures=[];
  for(const [name,change] of Object.entries(changes)){
    await p.evaluate(change);
    await settle();
    const before=await capture();
    await p.evaluate(()=>ui.render());
    const forced=await capture();
    const {pixels,diff}=compare(forced,before,true);
    if(pixels){
      failures.push({name,pixels});
      for(const [label,data] of Object.entries({before,forced,diff}))
        writeFileSync(join(output,id+'-'+name+'-'+label+'.png'),data);
    }
  }
  // Sample the last submitted box after all rAF callbacks. Do not repair a
  // sample by calling render() or changing page styles while measuring it.
  const motion=cpu?null:await p.evaluate(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    await wait(260);
    counts.main=counts.aside=0;
    const samples=[];
    const record=(mode,index)=>{
      const {left,top}=card.querySelector('strong').getBoundingClientRect();
      const origin=document.querySelector('main').getBoundingClientRect();
      samples.push({mode,index,glass:box.slice(0,2),text:[left-origin.left,top-origin.top]});
    };
    record('initial',0);
    const done=new MessageChannel();
    const series=async(mode,change)=>{
      for(let n=0;n<20;n++){
        await new Promise(resolve=>{
          done.port1.onmessage=()=>{record(mode,n);resolve()};
          requestAnimationFrame(()=>{change(n);done.port2.postMessage(1)});
        });
      }
    };
    await series('script',i=>{card.style.translate=(i<=9?i*4:(19-i)*4)+'px 0'});
    await tick();await tick();
    card.classList.add('drift');
    await series('css',()=>{});
    card.classList.remove('drift');
    await tick();await tick();
    // Starting a Web Animation need not change a DOM attribute.
    const travel=card.animate([{transform:'translateY(0px)'},{transform:'translateY(55px)'}],
      {duration:320,direction:'alternate',iterations:Infinity,easing:'linear'});
    ui.refresh();
    await travel.ready;
    await tick();
    await series('waapi',()=>{});
    travel.cancel();
    await tick();await tick();
    record('stopped',0);
    await series('explicit',i=>{
      card.style.translate=(i<=9?i*4:(19-i)*4)+'px 0';
      ui.render();
    });
    await wait(280);
    record('end',0);
    const draws=counts.main;
    await wait(200);
    done.port1.close();done.port2.close();
    return {samples,idle:counts.main-draws,other:counts.aside};
  });
  if(motion){
    const {samples,idle,other}=motion;
    const off=s=>s.text.map((v,i)=>v-s.glass[i]);
    const origin=off(samples[0]);
    for(const mode of ['script','css','waapi','stopped','explicit','end']){
      const part=samples.filter(s=>s.mode===mode);
      if(part.length>1&&new Set(part.map(s=>s.text.join())).size<3)
        failures.push({name:mode+' did not move'});
      const wrong=part.filter(s=>off(s).some((v,i)=>Math.abs(v-origin[i])>1/256));
      if(wrong.length)failures.push({name:mode+' motion',wrong:wrong.length});
    }
    if(idle||other)failures.push({name:'extra draws',idle,other});
  }
  await p.evaluate(()=>{ui.destroy();second.destroy()});
  assert.equal(await p.locator('[data-xg-root],.xg-surface').count(),0);
  await p.close();
  report.push({id,surfaceSize,failures,motion});
  console.log(id,JSON.stringify(failures));
}
try {
  for(const [style,cpu] of [['prism',false],['dew',false],['prism',true],['tactile',false],['tactile',true]])
    for(const controls of [false,true])await exercise(style,controls,cpu);
  assert.ok(report.every(r=>!r.failures.length),'A glass surface did not follow its contents');
}finally{
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
