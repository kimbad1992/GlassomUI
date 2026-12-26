#!/usr/bin/env node
// node tools/tests/version-layout.mjs <old screens-dir> <new screens-dir> <fresh dir>
// Inspect real Catalog and starter pages. Keep unmodified captures, including
// version text and its effect on backdrop filters. Record every changed pixel.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [before,after,output]=process.argv.slice(2);
const require=createRequire(resolve('package.json'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {PNG}=require(process.env.PNGJS_MODULE||'pngjs');
const args=['--disable-background-networking','--force-color-profile=srgb','--disable-gpu-compositing',
  '--disable-gpu-rasterization','--disable-accelerated-2d-canvas','--disable-partial-raster','--disable-partial-swap'];
mkdirSync(output);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
const report={browser:browser.version(),args,cases:[],errors:[]};
const save=(name,data)=>writeFileSync(join(output,name),data,{flag:'wx'});
const settle=page=>page.evaluate(async()=>{
  await document.fonts.ready;
  for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);
  await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime<1000)
    .map(a=>a.finished));
});
function ranges(a,b){
  const left=PNG.sync.read(a),right=PNG.sync.read(b);
  const {width:w,height:h}=left;
  assert.equal(w,right.width);assert.equal(h,right.height);
  const spans=[];
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){
    const i=4*(y*w+x);
    if(left.data.readUInt32BE(i)===right.data.readUInt32BE(i))continue;
    let r=spans.at(-1);
    if(!r||x>r.x2+1){r={x,y,x2:x,y2:y,count:0};spans.push(r)}
    r.x2=x;r.y=Math.min(r.y,y);r.y2=Math.max(r.y2,y);r.count++;
  }
  return spans;
}

// Compare a single version digit without masking the other characters. The
// badge stays visible under the toast and blurs under the dialog's 6px filter.
function versionChanges(cases){
  return cases.map(t=>{
    const {first,next,dpr,kind,spans}=t;
    assert.equal(first.version.length,next.version.length);
    const changed=Array.from(first.version,(_,i)=>i).filter(i=>first.version[i]!==next.version[i]);
    assert.equal(changed.length,1,'Supply two releases differing by one digit');
    const boxes=(entry,pad=0)=>[entry.first,entry.next].map(sample=>{
      const index=sample.text.indexOf(sample.version)+changed[0];
      const [x,y,w,h]=sample.glyphs[index];
      // Include device pixel rounding at the glyph bounds and, only for
      // the background badge, three standard deviations of the blur.
      return [Math.floor((x-pad)*dpr)-1,Math.floor((y-pad)*dpr)-1,
        Math.ceil((x+w+pad)*dpr)+1,Math.ceil((y+h+pad)*dpr)+1];
    });
    const digit=boxes(t);
    const badge=kind==='row'||kind==='toast'
      ?boxes(cases.find(c=>c.kind==='badge'&&c.width===t.width&&c.dpr===dpr),kind==='row'?18:0):[];
    const inside=(span,regions)=>regions.some(([x,y,x2,y2])=>
      span.x>=x&&span.x2<=x2&&span.y>=y&&span.y2<=y2);
    const count=regions=>spans.filter(s=>inside(s,regions)).reduce((sum,s)=>sum+s.count,0);
    return {id:t.id,digit:count(digit),badge:count(badge),
      outside:spans.filter(s=>!inside(s,digit)&&!inside(s,badge))};
  });
}

async function collect(folder,app,width,height,dpr){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,locale:'ko-KR',
    timezoneId:'Asia/Seoul',reducedMotion:'reduce',serviceWorkers:'block'});
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(pathToFileURL(resolve(folder,app+'.html')).href);
  await page.waitForSelector(app==='catalog'?'[data-xg-render=lens][data-xg-background=photo]':'[data-xg-render=lens]');
  const shots=[];
  for(const kind of app==='catalog'?['badge','row','toast']:['starter']){
    if(kind==='row')await page.locator('#cat-sheet-open').evaluate(el=>el.click());
    if(kind==='toast'){
      await page.locator('#cat-sheet-close').evaluate(el=>el.click());
      await settle(page);
      await page.locator('#cat-toast-btn').evaluate(el=>el.click());
    }
    await settle(page);
    const sample=await page.evaluate(kind=>{
      const selectors={badge:'header .xg-badge',row:'#cat-sheet .xg-row strong',toast:'#cat-toast',starter:'h2'};
      const node=[...document.querySelectorAll(selectors[kind])].find(el=>el.textContent.includes(GlassomUI.version));
      if(!node||!node.getClientRects().length)throw Error('Missing visible version in '+kind);
      const {x,y,width,height}=node.getBoundingClientRect();
      const text=node.textContent,reader=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
      const glyphs=[];
      while(reader.nextNode()){
        const n=reader.currentNode;
        for(let i=0;i<n.length;i++){
          const range=document.createRange();range.setStart(n,i);range.setEnd(n,i+1);
          const box=range.getBoundingClientRect();
          glyphs.push([box.x,box.y,box.width,box.height]);
        }
      }
      return {text,version:GlassomUI.version,box:[x,y,width,height],glyphs};
    },kind);
    shots.push({kind,sample,png:await page.screenshot({scale:'device'})});
  }
  await page.close();
  return shots;
}

async function inspect(app,width,height,dpr){
  const old=await collect(before,app,width,height,dpr);
  const current=await collect(after,app,width,height,dpr);
  for(const [i,{kind,sample:first,png:a}] of old.entries()){
    const {sample:next,png:b}=current[i];
    const {diff,...result}=compare(a,b,true),spans=ranges(a,b);
    assert.equal(result.pixels,spans.reduce((sum,r)=>sum+r.count,0));
    const id=[width,dpr,kind].join('-');
    if(diff){
      save(id+'-before.png',a);save(id+'-after.png',b);save(id+'-diff.png',diff);
    }
    const boxMatch=first.box.every((v,j)=>next.box[j]===v);
    const labelMatch=first.text.replace(first.version,next.version)===next.text;
    report.cases.push({id,width,height,dpr,kind,first,next,result,spans,boxMatch,labelMatch});
    console.log(id,boxMatch,labelMatch,result.pixels,spans.length);
  }
}
try{
  for(const size of [[1280,800,1],[390,844,2],[393,660,2.625],[1440,540,1.25],[900,670,1.5]]){
    for(const app of ['catalog','app/starter-minimal'])await inspect(app,...size);
  }
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(t=>t.labelMatch&&t.boxMatch),'Text or box changed beyond its version');
  report.changes=versionChanges(report.cases);
  for(const item of report.changes){
    assert.ok(item.digit>0,'No changed digit in '+item.id);
    assert.deepEqual(item.outside,[],'Unexpected pixels in '+item.id);
  }
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
