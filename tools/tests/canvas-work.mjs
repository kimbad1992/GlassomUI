#!/usr/bin/env node
// node tools/tests/canvas-work.mjs <reference> <candidate> <new-dir>
// Count actual software rays at fixed positions, with no clock dependency.
// Use the separate uninstrumented benchmark for elapsed times.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle,alignPanes} from './layers.mjs';

const [prior,kit,output]=process.argv.slice(2);
const {chromium}=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const report={cases:[],errors:[]};
const keys=['rays','rims','samples','tiles'];
const zero=()=>Object.fromEntries(keys.map(k=>[k,0]));
function instrument(root){
  let source=readFileSync(join(root,'assets/web/glassomui.js'),'utf8');
  const marker='function tracePane(out,field,b,a,nx,ny,d) {';
  source=source.replace(marker,'const scanCounts=window.__scanCounts='+JSON.stringify(zero())+';\n'+marker);
  for(const [i,name] of [marker,'function probeRim(','function sample(src,out,x,y)','function tile(r,radius,ratio,veil,power,clip,dst'].entries()){
    const start=source.indexOf(name);
    assert.ok(start>=0&&start===source.lastIndexOf(name),'Missing or ambiguous '+name);
    const at=source.indexOf('{',start)+1;
    source=source.slice(0,at)+'scanCounts.'+keys[i]+'++;'+source.slice(at);
  }
  return source;
}
const sources=[prior,kit].map(instrument);
mkdirSync(output);
const save=(id,file)=>writeFileSync(join(output,id),file,{flag:'wx'});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-background-networking']});
report.browser=browser.version();

async function exercise(dpr,count,mode){
  const pages=[];
  for(const [i,source] of sources.entries()){
    const page=await browser.newPage({viewport:{width:480,height:338},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    page.on('pageerror',e=>report.errors.push(e.message));
    await layers(page,i?kit:prior,{source,cpu:true,count,controls:false});
    if(mode==='aligned'||mode==='near')await alignPanes(page);
    if(mode==='separate')await page.evaluate(()=>{
      for(const [j,el] of [...host.querySelectorAll('article')].entries())
        Object.assign(el.style,{left:'10%',top:32*j+'%',width:'76%',height:'22%'});
      ui.refresh();
    });
    await settle(page);
    assert.equal(await page.evaluate(()=>ui.engine),'canvas2d');
    pages.push(page);
  }

  const group={dpr,count,mode,before:zero(),after:zero(),moves:[]};
  report.cases.push(group);
  for(const offset of [1,-1,1.625,-2,.125,0]){
    const images=[],move={offset};
    for(const [i,page] of pages.entries()){
      const {calls,bitmap,regions}=await page.evaluate(({offset,mode})=>{
        const cards=[front,middle,firstCard].filter(Boolean);
        for(const [k,el] of cards.entries()){
          if(mode==='front'&&k)continue;
          const x=mode==='cross'?[10.25,-9.5,7.5][k]:10.25;
          const y=mode==='cross'?[-5.5,7.25,5.375][k]:mode==='separate'?0:-5.5;
          const gap=mode==='near'?k*(offset+2.25):0;
          el.style.translate=(x*offset-gap)+'px '+(y*offset+gap*.625)+'px';
        }
        for(const key in window.__scanCounts)window.__scanCounts[key]=0;
        ui.render();
        if(host.dataset.xgRender!=='lens')throw Error('Inactive canvas');
        const regions=cards.map(el=>{
          const {x,y,width,height}=el.getBoundingClientRect();
          return [x,y,width,height];
        });
        return {calls:{...window.__scanCounts},regions,
          bitmap:host.querySelector('canvas.xg-surface').toDataURL().split(',')[1]};
      },{offset,mode});
      assert.ok(keys.every(k=>Number.isSafeInteger(calls[k])&&calls[k]>0),'No raster work');
      if(!i)move.regions=regions;
      else assert.deepEqual(regions,move.regions);
      const build=i?'after':'before';
      move[build]=calls;
      for(const key of keys)group[build][key]+=calls[key];
      images.push(Buffer.from(bitmap,'base64'));
    }
    const {diff,...match}=compare(...images,true);
    group.moves.push({...move,match});
    if(match.status!=='pass'){
      const id=[mode,count,dpr,offset].join('-');
      save(id+'-before.png',images[0]);save(id+'-after.png',images[1]);
      if(diff)save(id+'-diff.png',diff);
    }
  }
  console.log(dpr,count,mode,'rays',group.before.rays,group.after.rays,'rims',group.before.rims,group.after.rims);
  for(const page of pages)await page.close();
}

try{
  for(const dpr of (process.env.DPR||'1,1.25,2.625').split(',').map(Number)){
    await exercise(dpr,1,'front');
    for(const count of [2,3])for(const mode of ['front','separate','cross','aligned','near'])
      await exercise(dpr,count,mode);
  }
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.moves.every(m=>m.match.status==='pass')),'Canvas pixels changed');
  // Optional when comparing independent baselines. A shared traversal for
  // identical panes should never increase work at another tested position.
  if(process.env.CHECK_COINCIDENT==='1')for(const group of report.cases){
    for(const key of ['rays','rims','samples']){
      assert.ok(group.after[key]<=group.before[key],group.mode+' increased '+key);
      if(group.mode==='aligned')assert.ok(group.after[key]<group.before[key],'Did not share '+key);
    }
    if(group.mode==='aligned'&&group.count===3){
      const pair=report.cases.find(r=>r.dpr===group.dpr&&r.count===2&&r.mode==='aligned');
      assert.deepEqual(group.after,pair.after,'An identical third pane traced extra rays');
    }
  }
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
