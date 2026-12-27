#!/usr/bin/env node
// node tools/tests/switch-origin.mjs <original> <candidate> <new-dir>
// Compare identical histories. Separately compare Chromium's native SVG
// backdrop when the element's layout origin changes after attachment.
// Exit 1 on any build difference, 2 if the original control is unstable.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {layers,alignPanes,settle} from './layers.mjs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [original,kit,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const args=process.env.SOFTWARE==='1'?['--disable-gpu-compositing','--disable-accelerated-2d-canvas',
  '--disable-gpu-rasterization','--force-color-profile=srgb']:[];
if(process.env.FULL_RASTER==='1')args.push('--disable-partial-raster','--disable-partial-swap');
mkdirSync(out);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
const report={browser:browser.version(),args,groups:[],errors:[],status:'fail'};
const save=(file,data)=>writeFileSync(join(out,file),data,{flag:'wx'});
function check(id,a,b){
  const {diff,...result}=compare(a,b,true);
  if(result.status!=='pass'){
    save(id+'-before.png',a);save(id+'-after.png',b);
    if(diff)save(id+'-diff.png',diff);
  }
  return result;
}

async function replay(path,dpr,sheet,mode,id){
  const page=await browser.newPage({viewport:{width:520,height:400},deviceScaleFactor:dpr,
    reducedMotion:'reduce',locale:'ko-KR'});
  page.on('pageerror',e=>report.errors.push([id,e.message]));
  try{
    await layers(page,path,{cpu:true,sheet,aligned:mode==='initial'});
    // Negative control only. Remove the backdrop filter from the generated
    // knob in both builds, preserving the card, light and reflection.
    if(mode==='no-filter')await page.addStyleTag({content:'.xg-knob::before{backdrop-filter:none!important}'});
    await settle(page);
    if(mode==='layout'||mode==='no-filter')await alignPanes(page);
    await page.evaluate(mode=>{
      firstCard.hidden=true;
      const goal=middle.getBoundingClientRect();
      const from=front.getBoundingClientRect();
      front.style.borderRadius=middle.style.borderRadius='29px';
      const offset=mode==='translate'?[goal.x-from.x,goal.y-from.y]:[0,0];
      window.place=(x,y)=>{
        front.style.translate=(x+offset[0])+'px '+(y+offset[1])+'px';
        middle.style.translate=x+'px '+y+'px';
        ui.render(); // Same explicit submit in the original Canvas fallback.
      };
      place(0,0);
    },mode);
    const snap=async()=>{
      await settle(page);
      const info=await page.evaluate(()=>{
        const knob=front.querySelector('.xg-knob');
        const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]};
        return {engine:ui.engine,kind:host.dataset.xg,render:host.dataset.xgRender,
          filtered:getComputedStyle(knob,'::before').backdropFilter!=='none',
          front:rect(front),back:rect(middle),knob:rect(knob),bitmaps:[...host.querySelectorAll('canvas')].map(el=>
            [el.className,el.toDataURL().split(',')[1]])};
      });
      assert.equal(info.engine,'canvas2d');
      assert.equal(info.kind,'svg');
      assert.equal(info.render,'lens');
      assert.equal(info.filtered,mode!=='no-filter');
      assert.deepEqual(info.front,info.back);
      const bitmaps=Object.fromEntries(info.bitmaps.map(([name,data])=>[name,Buffer.from(data,'base64')]));
      delete info.bitmaps;
      const image=await page.screenshot({type:'png',scale:'device',caret:'initial'});
      return {info,image,bitmaps};
    };
    const start=await snap();
    await page.evaluate(()=>place(13.5,-10.5));
    const moved=await snap();
    await page.evaluate(()=>place(0,0));
    const back=await snap();
    await page.evaluate(()=>{ui.destroy();attach()});
    const cold=await snap();
    return {start,moved,back,cold};
  }finally{await page.close()}
}

async function exercise(dpr,sheet,mode){
  const id=[dpr,sheet?'sheet':'cards',mode].join('-');
  const a=await replay(original,dpr,sheet,mode,id),b=await replay(kit,dpr,sheet,mode,id);
  const group={id,mode,dpr,sheet,states:[],replays:[],controls:[]};
  for(const key of Object.keys(a)){
    const prior=a[key],actual=b[key],name=id+'-'+key;
    assert.deepEqual(prior.info,actual.info);
    assert.deepEqual(Object.keys(prior.bitmaps),Object.keys(actual.bitmaps));
    const bitmaps={};
    for(const [kind,data] of Object.entries(prior.bitmaps))
      bitmaps[kind]=check(name+'-'+kind,data,actual.bitmaps[kind]);
    const image=check(name,prior.image,actual.image);
    group.states.push({key,info:prior.info,bitmaps,image});
  }
  for(const [label,run] of [['original',a],['candidate',b]]){
    const root=id+'-'+label;
    const back=check(root+'-return',run.start.image,run.back.image);
    const remount=check(root+'-remount',run.back.image,run.cold.image);
    const bitmaps={};
    for(const [kind,data] of Object.entries(run.back.bitmaps))
      bitmaps[kind]=check(root+'-remount-'+kind,data,run.cold.bitmaps[kind]);
    group.replays.push({label,back,remount,bitmaps});
  }
  // Keep a mismatch even when one of the builds reproduces it by itself.
  // Re-run the entire sequence so that controls have the same CSS history.
  if(group.states.some(s=>s.image.status!=='pass')){
    for(const [label,path,run] of [['original',original,a],['candidate',kit,b]]){
      const repeat=await replay(path,dpr,sheet,mode,id+'-'+label+'-repeat');
      for(const {key,image} of group.states)if(image.status!=='pass'){
        assert.deepEqual(run[key].info,repeat[key].info);
        const root=id+'-'+key+'-'+label;
        const self=check(root+'-repeat',run[key].image,repeat[key].image);
        const other=check(root+'-other',(label==='original'?b:a)[key].image,repeat[key].image);
        group.controls.push({label,key,self,other});
      }
    }
  }
  report.groups.push(group);
  console.log(id,'across builds',group.states.map(s=>s.image.pixels),'remount',group.replays.map(r=>r.remount.pixels));
}

try{
  for(const dpr of (process.env.DPR||'1,1.25,2.625').split(',').map(Number))
    for(const sheet of [false,true])for(const mode of ['initial','translate','layout','no-filter'])
      await exercise(dpr,sheet,mode);
  assert.deepEqual(report.errors,[]);
  const same=r=>r.status==='pass';
  const unstable=[];
  for(const {states,replays,mode,id} of report.groups){
    assert.ok(states.every(s=>same(s.image)&&Object.values(s.bitmaps).every(same)),id+' build mismatch');
    assert.ok(replays.every(r=>Object.values(r.bitmaps).every(same)),id+' bitmap changed after remount');
    // Since all four poses have been compared exactly across builds, a
    // within-build change here has the same coordinates and signed channels.
    const originalRun=replays[0],currentRun=replays[1];
    assert.deepEqual(originalRun.back,currentRun.back,id+' new return difference');
    assert.deepEqual(originalRun.remount,currentRun.remount,id+' new remount difference');
    if(!same(originalRun.back)||(mode!=='layout'&&!same(originalRun.remount)))unstable.push(id);
  }
  report.unstable=unstable;
  report.status=unstable.length?'unverified':'pass';
  if(unstable.length){
    console.error('Original control changed on return or remount:',unstable);
    process.exitCode=2;
  }
}finally{
  save('report.json',JSON.stringify(report,null,2));await browser.close();
}
