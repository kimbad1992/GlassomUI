import {layers} from './layers.mjs';
import {fitSurface} from './viewport.mjs';
import {decode,compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
// node tools/tests/scroll-motion.mjs <skill> <new-directory>
// A discrete pose atlas distinguishes a split frame from a position that
// the browser simply never captured. Never use capture for FPS or latency.
const digest=buf=>createHash('sha256').update(buf).digest('hex');
const [kit,out]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
const save=(f,d)=>writeFileSync(join(out,f),d,{flag:'wx'});
const args=[];
if(process.env.FULL_RASTER==='1')args.push('--disable-partial-raster','--disable-partial-swap');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
const controls={reference:process.env.BASELINE==='1',promote:process.env.PROMOTE==='1',
  immediate:process.env.IMMEDIATE==='1',secondHold:process.env.SECOND_HOLD==='1'};
const report={browser:browser.version(),args,groups:[],errors:[],...controls};
const selection=(key,allowed,defaults=allowed)=>{
  const values=process.env[key]?.split(',')??defaults;
  assert.ok(values.every(v=>allowed.includes(v))&&values.length===new Set(values).size,'Invalid '+key);
  return values;
};
const axes=selection('AXES',['y','x']),views=selection('VIEWS',['nested','document']);
const styles=selection('STYLES',['dew','prism','tactile','canvas2d'],['dew']);
const modes=selection('MODES',['script','smooth','wheel']);
const limit=48;
const pause=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function inspect(view,style,axis){
  const id=[view,style,axis].join('-'),horizontal=axis==='x';
  const page=await browser.newPage({viewport:{width:416,height:284},deviceScaleFactor:1,locale:'ko-KR',reducedMotion:'no-preference'});
  const size=await fitSurface(page);
  page.on('pageerror',e=>report.errors.push([id,e.message]));
  const cpu=style==='canvas2d';
  await layers(page,kit,{style:cpu?'prism':style,cpu,count:1,controls:false});
  const nested=view==='nested';
  await page.evaluate(({nested,limit,horizontal,controls})=>{
    ui.destroy();
    document.documentElement.style.scrollbarWidth='none';
    const scroller=document.createElement('section');
    scroller.style.cssText='position:absolute;inset:0;scrollbar-width:none;overflow:auto';
    if(nested&&controls.promote)scroller.style.willChange='scroll-position';
    scroller.append(front);
    host.append(scroller);
    front.style.cssText='top:96px;left:82px;height:148px;width:235px;color:white';
    const spacer=document.createElement('div');
    spacer.style[horizontal?'width':'height']='calc(100% + '+limit+'px)';
    if(horizontal)spacer.style.height='1px';
    scroller.append(spacer);
    if(!nested){
      host.style.overflow=scroller.style.overflow='visible';
      cfg.local=false;
    }
    window.box=nested?scroller:document.scrollingElement;
    (nested?scroller:host).dataset.xgScroll=nested?'self':'viewport';
    window.offset=horizontal?'scrollLeft':'scrollTop';
    window.corner=horizontal?'left':'top';
    window.readOffset=()=>box[offset];
    window.immediate=controls.immediate;
    attach();
  },{nested,limit,horizontal,controls});
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(300);
  await page.mouse.move(189,174);
  await pause(page);
  const initial=await page.evaluate(()=>[ui.engine,ui.style,readOffset(),offset==='scrollTop'?box.scrollHeight-box.clientHeight:box.scrollWidth-box.clientWidth,front.getBoundingClientRect()[corner]]);
  const start=horizontal?82:96;
  assert.deepEqual(initial,[cpu?'canvas2d':'webgl2',cpu?'prism':style,0,limit,start]);
  const cdp=await page.context().newCDPSession(page);
  const refs=[];
  // Read the white glyphs independently of the GL canvas. The search
  // band stays inside the pane and avoids the bright perimeter at both ends.
  function label(data,width){
    const [lo,hi,a,b]=horizontal?[46,144,111,132]:[52,142,96,161];
    for(let i=lo;i<hi;i++){
      let count=0;
      for(let j=a;j<b;j++){
        const p=(horizontal?j*width+i:i*width+j)*4;
        if(data[p]>=248&&data[p+1]>=248&&data[p+2]>=248)count++;
      }
      if(count>=3)return i;
    }
    throw Error('No white glyphs in '+id);
  }
  const markers=await page.locator('.xg-scroll-marker').count();
  assert.equal(markers,report.reference?0:1);
  assert.equal(await page.evaluate(()=>document.getAnimations().length),0);
  let first;
  for(const y of [...Array.from({length:limit+1},(_,i)=>i),0]){
    const top=await page.evaluate(y=>{box[offset]=y;ui.render();return front.getBoundingClientRect()[corner]},y);
    assert.equal(top,start-y);await pause(page);
    // The second hold is an independent diagnostic, never a second accepted reference.
    if(controls.secondHold){await page.evaluate(()=>ui.render());await pause(page)}
    const img=Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64');
    const {data,width,height}=decode(img);
    first??=label(data,width);
    assert.equal(first-label(data,width),y,'Unstable held glyph position');
    if(refs.length===limit+1)assert.ok(data.equals(refs[0].data),'Unstable first pose');
    else {
      assert.ok(!refs.some(x=>x.data.equals(data)));
      refs.push({data,img,width,height});
    }
  }
  save(id+'-held.json',JSON.stringify(refs.map(v=>digest(v.data))));
  save(id+'-start.png',refs[0].img);save(id+'-end.png',refs[limit].img);
  for(const mode of modes){
    for(const stall of [0,28]){
      const group=id+'-'+mode+'-'+stall,stream=[];
      const receive=e=>{
        cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(err=>report.errors.push([group,err.message]));
        stream.push(e);
      };
      await page.evaluate(()=>{box[offset]=0});
      await pause(page);
      cdp.on('Page.screencastFrame',receive);
      await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
      await page.waitForTimeout(110);
      await page.evaluate(stall=>{
        window.rows=[];window.record=true;
        function tick(t){
          if(!record)return;
          rows.push([t,readOffset(),front.getBoundingClientRect()[corner]]);
          if(stall){const end=performance.now()+stall;while(performance.now()<end){}}
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      },stall);
      for(const target of [limit,0,limit,0]){
        if(mode==='wheel'){
          const delta=target?110:-110;
          await page.mouse.wheel(horizontal?delta:0,horizontal?0:delta);
        }
        else if(mode==='smooth')await page.evaluate(y=>box.scrollTo({[corner]:y,behavior:'smooth'}),target);
        else await page.evaluate(y=>new Promise(done=>{
          let i=0;
          function change(){
            const pos=++i*8;
            box[offset]=y?pos:48-pos;
            if(immediate)ui.render();
            if(i<6)requestAnimationFrame(change);else done();
          }
          requestAnimationFrame(change);
        }),target);
        await page.waitForFunction(y=>readOffset()===y,target,{timeout:4000});
        await page.waitForTimeout(110);
      }
      const rows=await page.evaluate(()=>{window.record=false;return rows});
      await page.waitForTimeout(120);
      await cdp.send('Page.stopScreencast');cdp.off('Page.screencastFrame',receive);
      const frames=[];
      for(const e of stream){
        const png=Buffer.from(e.data,'base64'),{data,width,height}=decode(png);
        assert.deepEqual([width,height],[refs[0].width,refs[0].height]);
        const pose=refs.findIndex(x=>x.data.equals(data));
        const frame={hash:digest(data),text:first-label(data,width),at:e.metadata.timestamp,scroll:horizontal?e.metadata.scrollOffsetX:e.metadata.scrollOffsetY,pose};
        if(pose<0){
          // Use separate bands only to diagnose a failed whole-frame comparison.
          function best(x0,y0,x1,y1){
            let best;
            const image=new Uint32Array(data.buffer,data.byteOffset,data.length/4);
            refs.forEach(({data:a},y)=>{
              const ref=new Uint32Array(a.buffer,a.byteOffset,a.length/4);
              let pixels=0;
              for(let j=y0;j<y1;j++)for(let k=j*width+x0;k<j*width+x1;k++)if(image[k]!==ref[k])pixels++;
              if(!best||pixels<best.pixels)best={offset:y,pixels};
            });
            return best;
          }
          frame.rim=horizontal?best(263,145,366,232):best(238,22,294,139);
          frame.nearest=best(0,0,width,height);
          const f=group+'-'+frames.length;
          if(!frames.some(r=>r.pose<0&&r.text===frame.text)){
            const expected=refs[frame.nearest.offset].img;
            save(f+'-expected.png',expected);save(f+'-actual.png',png);
            save(f+'-diff.png',compare(expected,png,true).diff);
          }
        }
        frames.push(frame);
      }
      const bad=frames.filter(f=>f.pose<0),split=frames.filter(f=>f.text!==(f.pose<0?f.rim.offset:f.pose));
      const ends=frames.map(f=>f.text).filter(v=>v===0||v===limit)
        .filter((v,i,a)=>!i||v!==a[i-1]);
      const reached=ends.join() === [0,limit,0,limit,0].join()&&
        (mode==='wheel'||frames.some(f=>f.text>0&&f.text<limit));
      const valid=rows.every(([,value,pos])=>pos===start-value)&&[0,limit].every(y=>rows.some(([,value])=>y===value));
      const status=bad.length||split.length||!reached||!valid?'fail':'pass';
      report.groups.push({id:group,size,initial,markers,frames,rows,mismatches:bad.length,split:split.length,reached,valid,status});
      console.log(group,frames.length,'unequal frames',bad.length,'separated',split.length,status);
    }
  }
  await page.evaluate(()=>ui.destroy());
  assert.equal(await page.locator('.xg-scroll-marker').count(),0);await page.close();
}
try{
  for(const axis of axes)
    for(const view of views)
      for(const style of styles)await inspect(view,style,axis);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.groups.length&&report.groups.every(g=>g.status==='pass'),'Scroll frames or controls differ');
}finally{save('report.json',JSON.stringify(report,null,2));await browser.close()}
