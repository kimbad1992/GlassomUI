#!/usr/bin/env node
// node tools/tests/z-order.mjs <skill-dir> <new-dir>
// Compare explicitly stacked siblings against their DOM-ordered equivalent.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {auditRoots} from '../../skills/glassomui/scripts/verify/ui.mjs';
import {layers,settle} from './layers.mjs';

const [kit,output]=process.argv.slice(2);
mkdirSync(output);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.PW_ENGINE||'chromium';
assert.ok(['chromium','firefox','webkit'].includes(engine));
const args=engine==='chromium'?
  ['--disable-gpu-compositing','--disable-accelerated-2d-canvas','--disable-gpu-rasterization','--force-color-profile=srgb']:[];
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH,args}:{});
const report={engine,browser:browser.version(),args,errors:[],cases:[]};
const save=(file,content)=>writeFileSync(join(output,file),content,{flag:'wx'});

const states=[
  ['auto',['auto','auto','auto']],
  ['raise',[8,4,1]],['tie',[3,3,0]],['variable',[0,7,3]],
  ['hidden',[6,2,1]],['fractional',[1,9,5]],
  ['default',[2,0,1]],['reenable',[2,0,1]],['reset',[0,0,0]],
  ['grid',[0,0,0]],['grid-z',[0,1,0]],['flex',[0,1,0]],['flex-tie',[0,0,0]],
  ['flex-reset',[0,0,0]],['controls',[3,1,2]]
];

async function exercise(style,cpu,dpr){
  const group=[cpu?'canvas2d':style,dpr].join('-');
  const options={viewport:{width:520,height:400},deviceScaleFactor:dpr,reducedMotion:'reduce'};
  const [live,clean]=await Promise.all([browser.newPage(options),browser.newPage(options)]);
  for(const page of [live,clean]){
    page.on('pageerror',e=>report.errors.push([group,e.message]));
    await layers(page,kit,{style,cpu});
    await page.addStyleTag({content:`
      .rank .middle{z-index:var(--middle)}
      .grid{display:grid;grid-template:100%/100%}
      .grid article{grid-area:1/1;position:relative}
      .flex{display:flex}
      .flex article{position:relative;flex:0 0 58%;box-sizing:border-box;margin-right:-58%}
    `});
    assert.deepEqual(await page.evaluate(()=>[ui.engine,ui.style]),[cpu?'canvas2d':'webgl2',style]);
  }
  for(const [name,z] of states){
    const id=group+'-'+name;
    const take=async (page,reference)=>{
      await page.evaluate(({z,name,reference})=>{
        const cards=[firstCard,middle,front];
        const enabled=name!=='default';
        if(reference)ui.destroy();
        if(enabled&&!reference)host.setAttribute('data-xg-stack','z-index');
        else host.removeAttribute('data-xg-stack');
        host.classList.toggle('rank',name==='variable');
        host.style.setProperty('--middle',z[1]);
        cards.forEach((el,i)=>el.style.zIndex=name==='variable'&&i===1?'':z[i]);
        const layout=name.startsWith('grid')||name.startsWith('flex');
        const rank=layout&&name!=='flex-reset'?[5,2,1]:[0,0,0];
        host.classList.toggle('grid',name.startsWith('grid'));
        host.classList.toggle('flex',name.startsWith('flex'));
        cards.forEach((el,i)=>el.style.order=rank[i]);
        if(name==='controls'){
          for(const el of [firstCard,middle]){
            const control=document.createElement('button');
            control.dataset.xgSwitch='';
            control.setAttribute('aria-checked','false');
            control.setAttribute('aria-label',el.className);
            el.append(control);
          }
        }
        middle.hidden=name==='hidden';
        front.style.transform=name==='fractional'?'translate(-36.5px,12.25px)':'';
        if(reference){
          const order=[0,1,2];
          if(layout){
            // Obtain the host engine's actual stacking order independently.
            // WebKit can paint isolated grid siblings in document order.
            host.append(...cards);
            const orderAtPoint=document.elementsFromPoint(236,181).filter(el=>cards.includes(el));
            if(orderAtPoint.length!==3)throw Error('Missing '+name+' overlap');
            order.sort((i,j)=>orderAtPoint.indexOf(cards[j])-orderAtPoint.indexOf(cards[i]));
          }else if(enabled)order.sort((i,j)=>(Number(z[i])||0)-(Number(z[j])||0));
          host.append(...order.map(i=>cards[i]));
          attach();
        }else if(!cards.every((card,i)=>card===host.querySelectorAll('article')[i])){
          throw Error('Do not change tab or reading order to alter the rendering');
        }
      },{z,name,reference});
      await settle(page);
      assert.equal(await page.locator('[data-xg-render=lens] .xg-knob').count(),name==='controls'?3:1);
      if(!reference){
        const [root]=await page.evaluate(auditRoots);
        assert.equal(root.overlap.pairs,name==='hidden'?1:3);
        assert.equal(root.warnings.length>0,name==='default',id);
        if(name==='grid')assert.equal(root.overlap.inversions,3);
      }
      return page.screenshot({scale:'device',caret:'initial'});
    };
    const [actual,expected]=await Promise.all([take(live,false),take(clean,true)]);
    const {diff,...result}=compare(expected,actual,true);
    report.cases.push({id,...result});
    if(result.status!=='pass'){
      console.error(id,result.pixels,result.maxDelta);
      save(id+'-expected.png',expected);save(id+'-actual.png',actual);
      if(diff)save(id+'-diff.png',diff);
    }
  }
  for(const page of [live,clean]){
    await page.evaluate(()=>ui.destroy());
    await page.close();
  }
  console.log(group,report.cases.length);
}
try{
  for(const dpr of (process.env.DPR||'1,1.25').split(',').map(Number))
    for(const [style,cpu] of [['prism',false],['dew',false],['prism',true]])
      await exercise(style,cpu,dpr);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.status==='pass'),'Paint order differs from CSS');
}finally{
  save('report.json',JSON.stringify(report,null,2));await browser.close();
}
