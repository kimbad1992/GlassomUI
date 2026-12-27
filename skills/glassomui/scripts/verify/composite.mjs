// Optional live composite check for discrete drags and wheel steps. Replaying
// in separate browser contexts leaves the ordinary input sample uninstrumented
// by screenshots. The stream is a sample of browser composites, not scanout.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {compare,decode} from './pixels.mjs';
import {overall} from './evidence.mjs';

const missing=reason=>({status:'unverified',reason});
const save=(dir,file,png)=>writeFileSync(join(dir,file),png,{flag:'wx'});
const fingerprint=png=>{
  const {data,width,height}=decode(png);
  return width+'x'+height+'-'+createHash('sha256').update(data).digest('hex');
};

export function compositeActions(actions){
  const indices=[];
  for(const [i,{type,motion}] of actions.entries()){
    if(motion?.composite===undefined)continue;
    if(!['drag','wheel'].includes(type)||!motion.pane||!motion.foreground||typeof motion.composite!=='boolean')
      throw Error('Use motion.composite true or false with a drag or wheel action, pane and foreground');
    if(motion.composite)indices.push(i);
  }
  return indices;
}

// Each position must be stationary when sampled twice. Multiple steps can
// revisit one pose, in particular on the return journey. Track their order.
export function classify(poses,frames){
  const collapse=items=>items.filter((item,i)=>!i||item!==items[i-1]);
  const expected=poses.map(p=>p.pose),observed=collapse(frames.map(f=>f.pose));
  const mismatches=frames.filter(f=>f.pose<0).length;
  const details={expected,observed,mismatches};
  if(poses.some(p=>!p.stable)||!poses.length)
    return {...details,...missing('Held positions did not settle')};
  if(new Set(expected).size<4||collapse(expected).length!==expected.length)
    return {...details,...missing('Need at least four distinct positions and visible motion on every step')};
  if(mismatches)return {...details,status:'fail',reason:'Unexpected pixels during discrete motion'};
  if(observed.length!==expected.length||observed.some((v,i)=>v!==expected[i]))
    return {...details,...missing('Incomplete or out-of-order composite sequence')};
  return {...details,status:'pass'};
}

// Compare an exact reference pair after recording. Preserve the source files.
function difference(dir,pose,file,name){
  const {diff,pixels,maxDelta,first,reason,expected,actual}=compare(
    readFileSync(join(dir,pose)),readFileSync(join(dir,file)),true);
  if(!diff)return {pose,file,pixels,reason,expected,actual};
  save(dir,name,diff);
  return {pose,file,pixels,maxDelta,first,diff:name};
}

// Diagnose the first bad frame only. Reference choice never changes the
// verdict. Do not translate, align, crop or mask any of the input pixels.
function diagnose(dir,file,count){
  const actual=readFileSync(join(dir,file));
  let closest;
  for(let i=0;i<count;i++){
    const pose='pose-'+i+'.png';
    const {pixels}=compare(readFileSync(join(dir,pose)),actual);
    if(pixels===undefined)continue;
    if(!closest||pixels<closest.pixels)closest={pose,pixels};
    if(pixels===1)break;
  }
  if(!closest)return {file,reason:'No reference of the same size'};
  return difference(dir,closest.pose,file,'diff.png');
}

function recorder(dir,index){
  const poses=[],frames=[],pending=[],keys=new Map();
  const result={action:index,poses,frames},endpoints=[];
  let cdp,streaming=false,bytes=0,truncated=false,failedAck=false;
  const capture=async()=>Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64');
  const reference=async()=>{
    await pause(90);
    const png=await capture();
    await pause(45);
    const second=await capture();
    const key=fingerprint(png),stable=png.equals(second)||key===fingerprint(second);
    const pose=keys.get(key)??keys.size;
    if(!keys.has(key)){
      keys.set(key,pose);
      save(dir,'pose-'+pose+'.png',png);
    }
    if(!stable)save(dir,'unstable-'+poses.length+'.png',second);
    poses.push({pose,stable});
  };
  const receive=event=>{
    cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{failedAck=true});
    // Defer PNG decoding and disk writes until the stream has stopped.
    bytes+=event.data.length;
    if(bytes>128*1024*1024||pending.length>=2400){truncated=true;return}
    pending.push(event);
  };
  async function open(page){
    cdp=await page.context().newCDPSession(page);
    await pause(220); // Let the held button finish its pressed transition.
  }
  async function close(){
    if(!cdp)return;
    try{if(streaming)await cdp.send('Page.stopScreencast')}
    finally{
      cdp.off('Page.screencastFrame',receive);
      await cdp.detach();
      cdp=null;streaming=false;
    }
  }
  const checkpoint=async id=>{
    const png=await capture();
    if(keys.get(fingerprint(png))!==poses.at(id)?.pose){
      result.environmentChanged=true;
      const file=id?'last.png':'first.png';
      save(dir,file,png);
      endpoints.push({file,step:id?poses.length-1:0});
    }
  };
  return {
    held:{begin:async page=>{await open(page);await reference()},step:reference,end:close},
    sampled:{
      async begin(page){
        await open(page);
        await checkpoint(0);
        cdp.on('Page.screencastFrame',receive);
        await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
        streaming=true;
        await pause(120);
      },
      step:()=>pause(55),
      async end(){
        if(!cdp)return;
        try{
          if(!streaming)return;
          await pause(120);
          await cdp.send('Page.stopScreencast');
          streaming=false;
          cdp.off('Page.screencastFrame',receive);
          await checkpoint(-1);
        }finally{await close()}
      }
    },
    finish(){
      const comparable=!result.environmentChanged&&poses.every(p=>p.stable);
      for(const {data,metadata} of pending){
        const png=Buffer.from(data,'base64'),pose=keys.get(fingerprint(png))??-1;
        const frame={pose,at:metadata.timestamp};
        if(pose===-1&&comparable){
          frame.file='unexpected-'+frames.length+'.png';
          save(dir,frame.file,png);
        }
        frames.push(frame);
      }
      pending.length=0;
      // Diagnose at most one unstable held pair and the two endpoints.
      // These samples have no valid motion verdict, even for a one-byte delta.
      const step=poses.findIndex(p=>!p.stable);
      const changes=step<0?endpoints:[{step,file:'unstable-'+step+'.png'},...endpoints];
      if(changes.length)result.instability=changes.map(({step,file})=>{
        const pose='pose-'+poses[step].pose+'.png';
        return {step,...difference(dir,pose,file,'diff-'+file)};
      });
      const match=classify(poses,frames);
      if(result.environmentChanged)Object.assign(match,missing('Held endpoints differ between replays'));
      else if((truncated||failedAck)&&match.status==='pass')Object.assign(match,missing('Incomplete composite capture'));
      if(match.status==='fail'){
        const bad=frames.find(f=>f.pose===-1);
        result.difference=diagnose(dir,bad.file,keys.size);
      }
      return {...result,...match,truncated,failedAck};
    }
  };
}

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function verifyComposites(out,indices,exercise,actions=[]){
  const recorders=new Map(),dir=join(out,'composites');
  try{
    mkdirSync(dir);
    for(const index of indices){
      const path=join(dir,String(index));
      mkdirSync(path);
      recorders.set(index,recorder(path,index));
    }
    for(const pass of ['held','sampled']){
      const replay=await exercise(new Map([...recorders].map(([i,r])=>[i,r[pass]])));
      if(replay.status!=='pass')return {status:replay.status,reason:pass+' replay: '+replay.reason};
    }
    const samples=[...recorders.values()].map(r=>r.finish());
    const status=overall(samples);
    const wheel=s=>actions[s.action]?.type==='wheel';
    const drags=samples.filter(s=>!wheel(s)),wheels=samples.filter(wheel);
    return {status,reason:samples.find(s=>s.status===status)?.reason,drags,...(wheels.length?{wheels}:{})};
  }catch(error){return {status:'fail',reason:error.message}}
}
