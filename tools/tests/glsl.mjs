// Exercise the exported standalone shader through a WebGL 2 test host.
// node tools/tests/glsl.mjs <skill-dir> <new-dir>
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {compare,decode} from '../../skills/glassomui/scripts/verify/pixels.mjs';

const [kit,out]=process.argv.slice(2);
const pw=createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
mkdirSync(out);
execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
  [join(kit,'scripts/export.py'),'glsl',join(out,'export')]);
const source=readFileSync(join(out,'export','glass.frag'),'utf8');
const report={};
for(const name of (process.env.ENGINES||'chromium,firefox,webkit').split(',')){
  const browser=await pw[name].launch(name==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{});
  try{
    const page=await browser.newPage({viewport:{width:320,height:192}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<style>body{margin:0}</style><canvas width="320" height="192"></canvas>');
    const info=await page.evaluate(source=>{
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',
        {alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});
      if(!gl)return {unavailable:true};
      const w=canvas.width,h=canvas.height;
      const program=gl.createProgram();
      function shader(kind,txt){
        const code=gl.createShader(kind);
        gl.shaderSource(code,txt);gl.compileShader(code);
        if(!gl.getShaderParameter(code,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(code));
        gl.attachShader(program,code);
        gl.deleteShader(code);
      }
      shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}');
      shader(gl.FRAGMENT_SHADER,source);
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const uniform=k=>{
        const loc=gl.getUniformLocation(program,k);
        if(!loc)throw Error('Missing shader uniform '+k);
        return loc;
      };
      // Three distinct, opaque textures in top-left order. The checker and
      // gradients expose stale or missing texture units and UV mistakes.
      for(const [i,key] of ['sharp','mist','illumination'].entries()){
        const data=new Uint8Array(w*h*4);
        for(let j=0;j<w*h;j++){
          const x=j%w,y=Math.floor(j/w);
          data[4*j]=i===0?(Math.floor(x/18)%2?220:20):i===1?92:214;
          data[4*j+1]=Math.round(240*y/(h-1));
          data[4*j+2]=i===0?154:i===1?231:44;
          data[4*j+3]=255;
        }
        gl.activeTexture(gl.TEXTURE0+i);
        gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
        for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform1i(uniform(key),i);
      }
      window.draw=({role=0,opacity=.22,contrast=0,frostLevel=0,darkMode=0,flip=false,layers=1,tint=false})=>{
        gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        for(let i=0;i<layers;i++){
          const box=layers===1?[0,0,w,h]:[12+i*47,52-i*19,196,126];
          const [x,y,width,height]=box;
          gl.viewport(...box);
          gl.uniform4fv(uniform('viewport'),box);
          gl.uniform4f(uniform('uvRect'),x/w,flip?(y+height)/h:1-(y+height)/h,width/w,(flip?-1:1)*height/h);
          gl.uniform4f(uniform('tintRgba'),.2,.8,.5,tint?.38:0);
          for(const [k,v] of Object.entries({unit:1,radius:role===1||role===2?0:35,
            contrast,role,opacity,frostLevel:i===layers-1?frostLevel:0,darkMode}))gl.uniform1f(uniform(k),v);
          gl.drawArrays(gl.TRIANGLES,0,3);
          const err=gl.getError();
          if(err!==gl.NO_ERROR)throw Error('GL error '+err);
        }
        return canvas.toDataURL();
      };
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
    },source);
    report[name]={browser:browser.version(),...info,cases:[]};
    if(info.unavailable){
      console.log(name,'No WebGL 2');
      process.exitCode=process.env.REQUIRE_WEBGL==='1'?1:2;
      continue;
    }
    const draw=async args=>Buffer.from((await page.evaluate(a=>window.draw(a),args)).split(',')[1],'base64');
    const first=await draw({});
    const {data,width,height}=decode(first);
    const alpha=(x,y)=>data[(y*width+x)*4+3];
    assert.equal(alpha(0,0),0);
    assert.equal(alpha(width/2,height/2),255);
    assert.ok(data.some((v,i)=>i%4===3&&v>0&&v<255));
    const green=y=>data[(y*width+width/2)*4+1];
    assert.ok(green(130)>green(50));
    for(const [test,args] of Object.entries({pane:{},selection:{role:1},knob:{role:2},
      dock:{role:3,frostLevel:1},dark:{darkMode:1},tinted:{tint:true},contrast:{contrast:1},
      solid:{opacity:1},flipped:{flip:true},double:{layers:2},triple:{layers:3,frostLevel:1}})){
      const pixels=await draw(args),repeat=await draw(args);
      assert.equal(compare(pixels,repeat).pixels,0,name+' '+test+' unstable');
      const delta=compare(first,pixels).pixels;
      if(test!=='pane')assert.ok(delta>0,name+' '+test+' had no effect');
      writeFileSync(join(out,name+'-'+test+'.png'),pixels);
      report[name].cases.push({test,delta});
    }
    assert.equal(compare(first,await draw({})).pixels,0);
    assert.deepEqual(errors,[]);
    console.log(name,browser.version(),report[name].cases.length,'draws OK');
  }finally{
    await browser.close();
    writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
  }
}
