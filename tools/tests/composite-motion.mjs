#!/usr/bin/env node
// Compare captured live browser composites with fully settled poses of
// the *same app*. No page edits, repositioning, masks or tolerances in
// comparisons. These are samples, not proof of every physical scanout.
// node tools/tests/composite-motion.mjs <skill-dir> <new-dir>
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {decode,compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle} from './layers.mjs';
import {fitSurface} from './viewport.mjs';

const [kit,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const report={browser:browser.version(),errors:[],groups:[]};
const save=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx'});
const property=process.env.MOTION_PROPERTY||'transform';
assert.ok(['transform','translate','scale'].includes(property));
report.property=property;
const poses=property==='scale'?['1','.875','.975','.75','1.08','.9','.8','1']:
  [[0,0],[-96,-32],[32,4],[-48,24],[24,-40],[-108,8],[-40,-60],[0,0]]
    .map(([x,y])=>property==='translate'?x+'px '+y+'px':'translate3d('+x+'px,'+y+'px,0)');
const modes=(process.env.MODES||'script,animation,css,transition,replace').split(',');
assert.ok(modes.every(m=>['script','animation','replace','css','transition'].includes(m)));
const stall=Number(process.env.STALL_MS||0);
assert.ok(Number.isFinite(stall)&&stall>=0&&stall<=60);
report.stallMs=stall;
// CDP may sample only a subset of the positions in a rapid script loop.
// A separate replay can hold each position for several rAF callbacks.
// Keep the original single-frame run to check fast direction changes.
const hold=Number(process.env.SCRIPT_HOLD_FRAMES||1);
assert.ok(Number.isInteger(hold)&&hold>=1&&hold<=12);
report.scriptHoldFrames=hold;
const tick=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const unique=arr=>[...new Set(arr)];
function nearest(refs,img){
  const bytes=new Uint32Array(img.buffer,img.byteOffset,img.byteLength/4);
  const distances=refs.map(({data},i)=>{
    const prior=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4);
    let pixels=0;
    for(let j=0;j<bytes.length;j++)if(prior[j]!==bytes[j])pixels++;
    return {i,pixels};
  });
  return distances.sort((a,b)=>a.pixels-b.pixels)[0];
}
async function exercise(style,count,sheet,dpr,controls){
  const cpu=style==='canvas2d';
  const group=[style,count,sheet?'sheet':'panes',dpr,controls?'controls':'plain'].join('-');
  const page=await browser.newPage({viewport:{width:512,height:384},deviceScaleFactor:dpr,
    locale:'ko-KR',reducedMotion:'no-preference'});
  const surface=await fitSurface(page);
  page.on('pageerror',e=>report.errors.push({group,message:e.message}));
  await layers(page,kit,{style:cpu?'prism':style,cpu,count,sheet,controls});
  await page.addStyleTag({content:'@keyframes step-panes{'+poses.map((t,i)=>
    (100*i/(poses.length-1))+'%{'+property+':'+t+'}').join('')+'}'});
  await page.evaluate(property=>{front.style.willChange=property},property);
  await settle(page);
  const info=await page.evaluate(()=>[ui.engine,ui.style]);
  assert.deepEqual(info,cpu?['canvas2d','prism']:['webgl2',style]);
  const cdp=await page.context().newCDPSession(page);
  const refs=[];
  for(const transform of poses){
    await page.evaluate(([key,t])=>{front.style[key]=t;ui.render()},[property,transform]);
    await tick(page);
    const png=Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64');
    const {data,width,height}=decode(png);
    if(refs.length===poses.length-1){
      assert.ok(refs[0].data.equals(data),group+' did not return to the same pose');
    }else{
      assert.ok(!refs.some(r=>r.data.equals(data)),group+' did not visibly move');
      save(group+'-pose-'+refs.length+'.png',png);
      refs.push({data,png,width,height});
    }
  }
  for(const mode of modes){
    const id=group+'-'+mode;
    await tick(page);
    const stream=[];
    const received=e=>{
      cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});
      stream.push(e);
    };
    cdp.on('Page.screencastFrame',received);
    await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
    await page.waitForTimeout(90);
    const samples=await page.evaluate(async({poses,mode,stall,property,hold})=>{
      const tick=()=>new Promise(r=>requestAnimationFrame(r));
      const samples=[];
      const delay=()=>{
        // Deliberately hold up just the app thread during the stress run.
        // The independently composited caption can still move in that time.
        if(!stall)return;
        const end=performance.now()+stall;
        while(performance.now()<end){}
      };
      const initial=front.getBoundingClientRect();
      if(mode==='animation'||mode==='replace'||mode==='css'){
        // A discrete transform can be promoted to the compositor thread.
        // Keep the original action and all intermediate visible pixels.
        let travel;
        if(mode==='css'){
          front.style.animation='step-panes 420ms steps(1,end) 3 forwards';
          travel=front.getAnimations().find(a=>a.animationName==='step-panes');
        }else{
          const keyframes=poses.map(t=>({[property]:t,easing:'steps(1,end)'}));
          const timing={duration:420,iterations:3,fill:'forwards'};
          if(mode==='replace'){
            // An existing Animation can begin moving a different property.
            travel=front.animate([{outlineOffset:'0px'},{outlineOffset:'0px'}],timing);
            ui.refresh();
            await travel.ready;await tick();await tick();
            travel.effect.setKeyframes(keyframes);
            travel.currentTime=0;
          }else travel=front.animate(keyframes,timing);
          ui.refresh();
        }
        await travel.ready;
        do{
          await tick();
          samples.push(travel.currentTime);
          delay();
        }while(travel.playState==='running');
        await travel.finished;
        if(mode==='css')front.style.animation='';
        else travel.cancel();
      }else if(mode==='transition'){
        front.style.transition=property+' 70ms steps(1,end)';
        for(let round=0;round<2;round++)for(const t of poses.slice(1)){
          front.style[property]=t;
          const move=front.getAnimations().find(a=>a.transitionProperty===property);
          if(!move)throw Error('Transition did not start at '+t+' round '+round+
            ' '+JSON.stringify(front.getAnimations().map(a=>[a.id,a.playState])));
          do{
            await tick();
            samples.push(move.currentTime);
            delay();
          }while(move.playState==='running');
          await move.finished;
        }
        front.style.transition='';
      }else{
        for(let round=0;round<6;round++)for(const t of poses){
          samples.push(await tick());
          front.style[property]=t;
          delay();
          for(let i=1;i<hold;i++)await tick();
        }
      }
      await tick();await tick();
      const last=front.getBoundingClientRect();
      if(initial.x!==last.x||initial.y!==last.y)throw Error('Missed last pose');
      if(front.getAnimations().length)throw Error('Animation survived the final pose');
      return samples;
    },{poses,mode,stall,property,hold});
    await page.waitForTimeout(150);
    await cdp.send('Page.stopScreencast');
    cdp.off('Page.screencastFrame',received);
    const frames=[];
    for(const {data,metadata} of stream){
      const img=Buffer.from(data,'base64'),current=decode(img);
      assert.deepEqual([current.width,current.height],[refs[0].width,refs[0].height],'Capture size changed');
      const pose=refs.findIndex(r=>r.data.equals(current.data));
      const frame={at:metadata.timestamp,pose};
      if(pose<0){
        frame.closest=nearest(refs,current.data);
        const file=id+'-'+frames.length;
        save(file+'-actual.png',img);
        if(!frames.some(f=>f.pose<0)){
          const {diff}=compare(refs[frame.closest.i].png,img,true);
          if(diff)save(file+'-diff.png',diff);
        }
      }
      frames.push(frame);
    }
    const matched=unique(frames.map(f=>f.pose).filter(x=>x>=0));
    const mismatches=frames.filter(f=>f.pose<0).length;
    const requiredPoses=mode==='script'&&hold>1?refs.length:3;
    const result={id,surface,frames,mismatches,matched,samples,requiredPoses};
    report.groups.push(result);
    console.log(id,frames.length,'poses',matched.length,'mismatches',mismatches);
  }
  await page.evaluate(()=>ui.destroy());
  await page.close();
}
try{
  for(const dpr of (process.env.DPR||'1,1.25').split(',').map(Number))
    for(const style of (process.env.STYLES||'prism,dew,tactile').split(','))
      for(const [count,sheet,controls] of [[1,false,false],[2,false,true],[3,false,true],[3,true,true]])
        await exercise(style,count,sheet,dpr,controls);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.groups.length>0&&report.groups.every(g=>g.mismatches===0&&g.matched.length>=g.requiredPoses),
    'Unmatched live frame or too few distinct poses');
}finally{
  save('report.json',JSON.stringify(report,null,2));await browser.close();
}
