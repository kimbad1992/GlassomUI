#!/usr/bin/env node
// node tools/tests/webgl-work.mjs <reference-kit> <candidate-kit> <new-dir>
// Compare entire drawing buffers, including each blended edge. Geometry is
// triangle-strip area before clipping, not a timer or a GPU fragment count.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {compare} from '../../skills/glassomui/scripts/verify/pixels.mjs';
import {layers,settle} from './layers.mjs';

const [prior,kit,output]=process.argv.slice(2);
const engine=process.env.PW_ENGINE||'chromium';
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(output);
const save=(file,data)=>writeFileSync(join(output,file),data,{flag:'wx'});
const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
const report={engine,browser:browser.version(),cases:[],errors:[]};

// Capture the actual size of the interior cut out of each ring. Frame and
// lens uniforms use different names and never count as a pane.
function install(){
  const proto=WebGL2RenderingContext.prototype,find=proto.getUniformLocation;
  const meta=new WeakMap(),values=new WeakMap();
  let program;
  proto.getUniformLocation=function(p,key){
    const loc=find.call(this,p,key);
    if(loc)meta.set(loc,{p,key});
    return loc;
  };
  const use=proto.useProgram;
  proto.useProgram=function(p){program=p;return use.call(this,p)};
  window.rings=[];
  for(const name of ['uniform2fv','uniform3fv','uniform4fv']){
    const put=proto[name];
    proto[name]=function(location,data,...rest){
      const hit=meta.get(location);
      if(hit&&['area','shape'].includes(hit.key)){
        if(!values.has(hit.p))values.set(hit.p,{});
        values.get(hit.p)[hit.key]=Float32Array.from(data);
      }
      return put.call(this,location,data,...rest);
    };
  }
  const instanced=proto.drawArraysInstanced;
  proto.drawArraysInstanced=function(mode,start,vertices,count){
    if(vertices===10&&mode===this.TRIANGLE_STRIP){
      const {area,shape}=values.get(program);
      for(let i=0;i<count;i++){
        const inset=shape[i*shape.length/count+1];
        const [x,y,w,h]=area.slice(4*i,4*i+4);
        window.rings.push({x,y,w,h,inset,inner:Math.max(0,w-2*inset)*Math.max(0,h-2*inset)});
      }
    }
    return instanced.call(this,mode,start,vertices,count);
  };
}

function sample({layout,offset,opacity}){
  const cards=[...host.querySelectorAll('article')];
  for(const [i,el] of cards.entries()){
    const last=i===cards.length-1;
    let x=0,y=0,w=224,h=146,r=29;
    switch(layout){
      case 'cross': x=(i-1)*71;y=i*54-60;r+=i*9;break;
      case 'separate':x=i*133-112;w=105;break;
      case 'near':x=i*(offset+2.25);y=-.625*x;break;
      case 'capsule':w=188.375;h=48.125;r=24;break;
      case 'circle':w=h=94;r=47;x=i*.125;break;
      case 'radius':r=[1,67,20][i];x=i*1.5;break;
      case 'offset':x=last?19.25+offset:0;y=last?-10.5:0;break;
      case 'inset':w=last?173:206;h=last?120:149;r=last?23:48;break;
      case 'cover':x=last?-45:0;y=last?-28:0;w=last?301:208;h=last?200:134;break;
      case 'mixed':x=i===1?95:0;break;
      case 'edge':x=-159+i*.25;y=-125+i*.75;break;
      case 'aligned':break;
      default:throw Error(layout);
    }
    Object.assign(el.style,{boxSizing:'border-box',width:w+'px',height:h+'px',
      left:112+x+'px',top:90+y+'px',borderRadius:r+'px',
      transform:'translate('+(offset*3.125)+'px,'+(-offset*1.75)+'px)'});
  }
  ui.update({opacity});
  window.rings.length=0;
  ui.render();
  const canvas=host.querySelector('canvas.xg-surface');
  if(host.dataset.xgRender!=='lens'||ui.engine!=='webgl2'||!canvas.width)throw Error('Inactive canvas');
  const rings=window.rings.slice();
  return {rings,bitmap:canvas.toDataURL().split(',')[1]};
}

const inputs=['aligned','near','cross','separate','capsule','circle','radius','offset','inset','cover','mixed','edge'];
const sizes=[[-1.25,0],[0,1],[.125,22],[-.5,50],[1.375,83],[2.125,100]];
async function run(style,count,dpr){
  const pages=[];
  for(const root of [prior,kit]){
    const page=await browser.newPage({viewport:{width:480,height:338},deviceScaleFactor:dpr,reducedMotion:'reduce'});
    page.on('pageerror',e=>report.errors.push(e.message));
    const source='('+install.toString()+')();\n'+readFileSync(join(root,'assets/web/glassomui.js'),'utf8');
    await layers(page,root,{style,count,controls:false,aligned:true,source});
    await settle(page);
    assert.equal(await page.evaluate(()=>ui.style),style);
    pages.push(page);
  }
  for(const layout of inputs){
    const entry={style,count,dpr,layout,before:0,after:0,moves:[]};
    report.cases.push(entry);
    for(const [offset,opacity] of sizes){
      const images=[];
      const data={offset,opacity};
      for(const [i,page] of pages.entries()){
        const {rings,bitmap}=await page.evaluate(sample,{layout,offset,opacity});
        assert.equal(rings.length,count,'Missing or duplicate draw');
        const area=rings.reduce((sum,r)=>sum+r.w*r.h-r.inner,0);
        const key=i?'after':'before';
        entry[key]+=area;data[key]=rings;
        images.push(Buffer.from(bitmap,'base64'));
      }
      const {diff,...result}=compare(...images,true);
      for(const [i,b] of data.before.entries()){
        const a=data.after[i];
        for(const k of ['x','y','w','h'])assert.equal(a[k],b[k],'Different pane geometry');
        assert.ok(a.inset<=b.inset);
        if(i===count-1)assert.equal(a.inset,b.inset);
      }
      entry.moves.push({...data,result});
      if(result.status!=='pass'){
        const id=[style,count,dpr,layout,opacity].join('-');
        save(id+'-before.png',images[0]);save(id+'-after.png',images[1]);
        if(diff)save(id+'-diff.png',diff);
      }
    }
    if(count===1||layout==='separate')assert.equal(entry.after,entry.before);
    if(count>1&&['aligned','near'].includes(layout))assert.ok(entry.after<entry.before);
  }
  for(const page of pages)await page.close();
  console.log(style,count,dpr,'comparisons',inputs.length*sizes.length);
}
try{
  for(const dpr of (process.env.DPR||'1,1.25,2.625').split(',').map(Number))
    for(const style of ['prism','dew'])for(const count of [1,2,3])await run(style,count,dpr);
  assert.deepEqual(report.errors,[]);
  assert.ok(report.cases.every(c=>c.moves.every(m=>m.result.status==='pass')),'WebGL pixels changed');
}finally{
  save('report.json',JSON.stringify(report,null,2));
  await browser.close();
}
