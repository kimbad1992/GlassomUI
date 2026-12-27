import {synchrony,stats} from './evidence.mjs';

const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const point=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);

export function locator(page,target){
  if(typeof target==='string'&&target.trim())return page.locator('css='+target);
  if(target?.role&&typeof target.name==='string')return page.getByRole(target.role,{name:target.name,exact:true});
  throw Error('Use a CSS selector or {role,name} target');
}

export async function settle(page,timeout){
  await page.evaluate(async timeout=>{
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    const work=async()=>{
      await document.fonts.ready;
      for(let i=0;i<4;i++)await tick();
      await Promise.allSettled(document.getAnimations().filter(a=>
        a.playState==='running'&&a.effect?.getComputedTiming().endTime<Infinity).map(a=>a.finished));
      await tick();await tick();
    };
    let timer;
    try{
      await Promise.race([work(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Fonts or transitions did not settle')),timeout);
      })]);
    }finally{clearTimeout(timer)}
  },timeout);
}

async function condition(page,expect){
  const el=locator(page,expect.target);
  const count=await el.count();
  check(count<=1,'Ambiguous expected state');
  if(expect.visible===false)return !count||!await el.isVisible();
  if(!count||!await el.isVisible())return false;
  if(expect.visible===true)return true;
  if(typeof expect.text==='string')return (await el.innerText()).trim()===expect.text;
  if(typeof expect.attribute==='string'&&'equals' in expect)
    return await el.getAttribute(expect.attribute)===expect.equals;
  if(typeof expect.value==='string')return await el.inputValue()===expect.value;
  throw Error('Specify a visible state, text, value, or attribute and equals');
}

async function readSubmission(page){
  const {ambiguous,frames}=await page.evaluate(()=>window.__glassomVerification.stop());
  // DOM layout is quantized. This bound applies to submission positions
  // only. Lossless screenshot comparisons still require exact RGBA.
  const result=synchrony(frames,1/32);
  const waits=frames.flatMap(f=>f.submittedMs>=f.inputMs&&f.submittedMs<=f.time?[f.submittedMs-f.inputMs]:[]);
  const aligned=frames.filter(f=>f.glass&&Math.hypot(f.glass[0]-f.pane[0],f.glass[1]-f.pane[1])>1/32);
  const sample={...result,offPane:aligned.map(f=>f.id),
    reason:ambiguous?'No unique top-level shader pane matches the selected element':result.reason,
    submissionWaitMs:stats(waits),samples:frames};
  if(aligned.length&&result.status==='pass'){
    sample.status='unverified';
    sample.reason='Submitted rectangle does not identify the selected pane';
  }
  return sample;
}

async function drag(page,target,action,live,timeout,recorder) {
  const {delta,steps=12,motion,reverse=true}=action;
  check(point(delta)&&Math.hypot(...delta)>0&&Number.isInteger(steps)&&steps>=3&&steps<=240,'Invalid drag path');
  await target.scrollIntoViewIfNeeded();
  const r=await target.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  const {width,height}=page.viewportSize();
  check([x,x+delta[0]].every(v=>v>=0&&v<width)&&[y,y+delta[1]].every(v=>v>=0&&v<height),
    'Drag must remain inside the viewport');
  const hit=await target.evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[x,y]);
  check(hit,'Drag target is covered');
  await page.mouse.move(x,y);
  await page.mouse.down();
  const pane=motion?locator(page,motion.pane):target;
  let sample;
  try{
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const start=await pane.boundingBox();
    check(start,'Requested pane is not visible');
    if(live&&motion)await page.evaluate(pair=>window.__glassomVerification.start(pair),motion);
    if(recorder)await recorder.begin(page);
    const move=async i=>{
      await page.mouse.move(x+delta[0]*i/steps,y+delta[1]*i/steps);
      if(live&&motion)await page.evaluate(ms=>window.__glassomVerification.sample(ms),timeout);
      if(recorder)await recorder.step(page);
    };
    for(let i=1;i<=steps;i++)await move(i);
    const end=await pane.boundingBox();
    check(end,'Requested pane disappeared');
    if(reverse)for(let i=steps-1;i>=0;i--)await move(i);
    if(live&&motion)sample=await readSubmission(page);
    const distance=Math.hypot(end.x-start.x,end.y-start.y);
    if(motion||!action.expect)check(distance>=1,'Drag did not move the requested pane');
    return {distance,submission:sample};
  }finally{
    try{if(recorder)await recorder.end(page)}
    finally{await page.mouse.up()}
  }
}

// Use actual wheel input. The discrete path is useful for comparing live
// composites against stationary poses in another browser context. Wait for
// the selected scroller itself, not for an unrelated ancestor to move.
async function wheel(page,target,action,live,timeout,recorder) {
  const {at,delta,steps=6,reverse=true,motion}=action;
  const {width,height}=page.viewportSize();
  check(point(at)&&at[0]>=0&&at[0]<width&&at[1]>=0&&at[1]<height,'Supply a wheel point inside the viewport');
  check(point(delta)&&Number.isInteger(steps)&&steps>=3&&steps<=120&&typeof reverse==='boolean'&&
    delta.filter(Boolean).length===1&&delta.every(n=>Number.isSafeInteger(n/steps)),
    'Use one wheel axis, integer CSS pixels per step and 3 to 120 steps');
  const horizontal=delta[0]!==0,key=horizontal?'scrollLeft':'scrollTop';
  const source=await target.evaluateHandle(el=>
    el===document.body||el===document.documentElement?document.scrollingElement:el);
  const watch=live&&motion;
  try{
    const [from,extent,hit]=await source.evaluate((el,{at,key,horizontal})=>[el[key],
      horizontal?el.scrollWidth-el.clientWidth:el.scrollHeight-el.clientHeight,
      el.contains(document.elementFromPoint(...at))],{at,key,horizontal});
    check(hit,'Wheel point is outside the target');
    const total=horizontal?delta[0]:delta[1],to=from+total;
    check(Math.abs(to)<=extent&&Math.abs(total)<=extent,'Wheel path exceeds scroll range');
    await page.mouse.move(...at);
    await settle(page,timeout);
    const pane=motion&&locator(page,motion.pane);
    const start=motion&&await pane.boundingBox();
    if(motion)check(start,'Requested pane is not visible');
    if(watch)await page.evaluate(({motion,source})=>window.__glassomVerification.start(motion,source),{motion,source});
    if(recorder)await recorder.begin(page);
    const move=async(i,sign)=>{
      await page.mouse.wheel(delta[0]*sign/steps,delta[1]*sign/steps);
      const value=from+total/steps*i;
      const reached=await page.waitForFunction(({source,key,value})=>source[key]===value,
        {source,key,value},{timeout}).catch(()=>null);
      check(reached,'Wheel target did not reach '+key+' '+value+' CSS px');
      await reached.dispose();
      if(watch)await page.evaluate(ms=>window.__glassomVerification.sample(ms),timeout);
      if(recorder)await recorder.step(page);
    };
    for(let i=1;i<=steps;i++)await move(i,1);
    if(motion){
      const end=await pane.boundingBox();
      check(end&&Math.hypot(end.x-start.x,end.y-start.y)>=1,'Wheel did not move the requested pane');
    }
    if(reverse)for(let i=steps-1;i>=0;i--)await move(i,-1);
    const submission=watch?await readSubmission(page):undefined;
    return {from,to,axis:horizontal?'x':'y',steps,reverse,submission};
  }finally{
    try{if(recorder)await recorder.end(page)}
    finally{await source.dispose()}
  }
}

export async function act(page,action,live,timeout,recorder){
  const {type,expect}=action;
  const target=locator(page,action.target);
  await target.waitFor({state:'visible'});
  const started=performance.now();
  if(expect){
    check(['visible','text','value','attribute'].filter(k=>k in expect).length===1,'Supply exactly one expected state');
    check(!await condition(page,expect),'Expected state was already true before '+type);
  }
  let details={};
  if(type==='drag')details=await drag(page,target,action,live,timeout,recorder);
  else if(type==='wheel')details=await wheel(page,target,action,live,timeout,recorder);
  else if(type==='scroll'){
    const dy=action.dy;
    check(Number.isFinite(dy)&&dy!==0,'Supply a vertical scroll distance');
    const [from,to]=await target.evaluate((el,dy)=>{
      if(el===document.body||el===document.documentElement)el=document.scrollingElement;
      const from=el.scrollTop;
      el.scrollBy({top:dy,behavior:'instant'});
      return [from,el.scrollTop];
    },dy);
    check((to-from)*dy>0,'No usable scroll range');
    details={from,to};
  }else{
    check(expect,'An explicit state change is required for '+type);
    if(type==='click')await target.click();
    else if(type==='press'){
      check(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Enter','Space','Escape','Tab'].includes(action.key),
        'Use a single navigation or activation key');
      await target.press(action.key);
    }else if(type==='range'){
      check(Number.isFinite(action.value),'Supply a numeric range value');
      if('value' in expect){
        const expected=locator(page,expect.target);
        const self=await target.evaluate((el,node)=>el===node,await expected.elementHandle());
        check(!self,'Assert a host effect, such as an output label or a mirrored input');
      }
      await target.evaluate((el,value)=>{
        if(!el.matches('input[type=range]:enabled')||el.valueAsNumber===value)throw Error('Inactive or unchanged range');
        el.valueAsNumber=value;
        if(el.valueAsNumber!==value)throw Error('Range value is outside its supported steps');
        for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));
      },action.value);
    }else throw Error('Unknown action '+type);
  }
  if(expect){
    const deadline=performance.now()+timeout;
    while(!await condition(page,expect)){
      check(performance.now()<deadline,'No matching state after '+type);
      await page.waitForTimeout(35);
    }
  }
  await settle(page,timeout);
  if(expect)check(await condition(page,expect),'State did not persist after '+type);
  return {status:'pass',type,elapsedMs:performance.now()-started,...details};
}
