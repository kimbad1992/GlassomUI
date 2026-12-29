import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {existsSync,readFileSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {auditRoots} from './ui.mjs';
import {openTarget} from './target.mjs';
import {collectAssets,expectedAssets,version} from './bundles.mjs';
import {installProbe} from './probe.mjs';
import {act,locator,settle} from './interactions.mjs';
import {compare} from './pixels.mjs';
import {overall} from './evidence.mjs';
import {fitSurface} from './surface.mjs';
import {compositeActions,verifyComposites} from './composite.mjs';

const require=createRequire(resolve('package.json'));
const check=(ok,message)=>{if(!ok)throw Error(message)};
const write=(dir,name,data)=>writeFileSync(join(dir,name),data,{flag:'wx'});
const defaultRaster=['--force-color-profile=srgb','--disable-gpu-compositing',
  '--disable-gpu-rasterization','--disable-accelerated-2d-canvas'];
const unfound=reason=>({status:'unverified',reason});
const fail=error=>({status:'fail',reason:error.message||String(error)});

async function inspect(page,config,mode,initial){
  const forced=mode==='forced',home=config.kind==='home';
  const panes=config.roots.flatMap(r=>r.panes||[]);
  const audits=home?[]:await page.evaluate(auditRoots,{version,panes});
  const roots=[],used=new Set();
  if(!home)check(audits.length===config.roots.length,'List every mounted root. Expected '+config.roots.length+', found '+audits.length);
  for(const requested of config.roots){
    const {selector,style,engine}=requested;
    const target=locator(page,selector);
    check(await target.count()===1&&await target.isVisible(),'Missing, hidden or ambiguous root '+selector);
    const index=await target.evaluate(el=>Array.from(document.querySelectorAll('[data-xg-root]')).indexOf(el));
    check(!used.has(index),'Duplicate root '+selector);
    used.add(index);
    const info=await page.evaluate(s=>window.__glassomVerification.info(s),selector);
    const audit=home?{version:null,style:'prism',render:info.lens?'lens':'solid',engine:info.context,violations:[]}:
      audits[index];
    check(audit&&info.home===home,'Wrong GlassomUI entry point '+selector);
    const errors=[...audit.violations,...info.errors];
    if(!info.canvas||info.lost)errors.push('Missing canvas or lost context');
    if(!info.reduced&&mode!=='live')errors.push('Reduced motion emulation failed');
    if(!home&&audit.engine!=='basic'&&audit.engine!==info.context)errors.push('Reported engine differs from active context');
    if(!home&&mode!=='live'&&audit.motion!=='off')errors.push('Reduced motion is not active');
    if(initial&&audit.requestedStyle&&audit.requestedStyle!==style)
      errors.push('Expected '+style+' but application requested '+audit.requestedStyle);
    let fallback;
    if(forced){
      if(!info.forced||audit.render!=='solid'||info.visible)errors.push('Forced colors did not switch to solid mode');
      fallback='forced colors';
    }else{
      if(initial&&audit.style!==style){
        if(style==='dew'&&audit.style==='prism'&&audit.engine==='canvas2d')fallback='WebGL 2 unavailable';
        else if(['dew','tactile'].includes(style)&&audit.style==='prism')fallback=style==='dew'?'Dew renderer unavailable':'Tactile renderer unavailable';
        if(!fallback||!requested.allowFallback)errors.push('Expected '+style+' but rendered '+audit.style);
      }
      if(!info.visible||!info.width||!info.height||audit.render!=='lens')errors.push('No visible glass rendering');
      if(engine&&engine!==audit.engine||process.env.REQUIRE_WEBGL==='1'&&audit.engine!=='webgl2')
        errors.push('Unexpected engine '+audit.engine);
      if(audit.engine==='canvas2d')fallback='WebGL 2 unavailable';
      if(!['webgl2','canvas2d'].includes(audit.engine))errors.push('No active renderer');
    }
    roots.push({...audit,selector,requestedStyle:audit.requestedStyle??(initial?style:undefined),context:info,fallback,violations:errors});
  }
  return roots;
}

async function exercise(browser,mode,job,capture,recorders){
  const {config,url,expected,settings,timeout}=job;
  const live=mode==='live',forced=mode==='forced',visual=mode==='visual';
  const page=await browser.newPage({...settings,serviceWorkers:'block',reducedMotion:live?'no-preference':'reduce',
    forcedColors:forced?'active':'none'});
  page.setDefaultTimeout(timeout);
  const errors=[],states=[],actions=[];
  const collect=collectAssets(page);
  let assets;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{
    if(r.status()>=400&&['stylesheet','script','image','font'].includes(r.request().resourceType()))
      errors.push('Resource '+r.request().resourceType()+' returned HTTP '+r.status());
  });
  page.on('requestfailed',r=>{
    if(['script','stylesheet','font'].includes(r.resourceType()))errors.push('Failed '+r.resourceType()+' request');
  });
  try{
    if(recorders)await fitSurface(page);
    if(visual)await page.clock.setFixedTime(new Date(config.clock||'2026-01-15T03:21:00Z'));
    await page.addInitScript(installProbe,live);
    const response=await page.goto(url,{waitUntil:'domcontentloaded'});
    check(response?.ok(),'Project returned HTTP '+(response?.status()??'unknown'));
    try{
      await locator(page,config.ready).waitFor({state:'visible'});
    }catch{
      if(await page.locator('input[type=password]:visible').count())throw Error('Login required. Supply a prepared test page');
      throw Error('Ready condition missing, hidden or ambiguous');
    }
    await settle(page,timeout);
    const snapshot=async index=>{
      const roots=await inspect(page,config,mode,index===0);
      states.push(roots);
      for(const root of roots)for(const v of root.violations)errors.push(root.selector+' '+v);
      if(capture)await capture(page,index,roots);
    };
    await snapshot(0);
    if(!errors.length)for(const action of config.actions){
      let result;
      if(forced&&action.type==='range'&&await locator(page,action.target).evaluate(
        el=>el.matches('[data-xg-opacity] > input[type=range]'))){
        const slider=locator(page,action.target);
        check(await slider.isVisible()&&await slider.isDisabled(),'Forced colors must disable glass opacity');
        result={type:'range',status:'pass',disabled:true,reason:'Solid surface in forced colors'};
      }else result=await act(page,action,live,timeout,recorders?.get(actions.length));
      actions.push(result);
      await snapshot(actions.length);
      if(errors.length)break;
    }
    // Some roots consist entirely of an initially closed dialog. Require
    // at least one real, visible component per root across the full scenario.
    if(!forced)for(const {selector,panes=[]} of config.roots){
      for(const pane of panes)if(!states.some(roots=>roots.some(r=>r.selector===selector&&r.matchedPanes.includes(pane))))
        errors.push(selector+' Expected a visible top-level glass pane during the scenario: '+pane);
      if(!states.some(roots=>roots.some(r=>r.selector===selector&&r.context.elements>0)))
        errors.push(selector+' No visible glass components during the scenario');
    }
    const styles=new Set([...config.roots,...states.flat()].map(r=>r.style));
    assets=await collect(expected,styles);
  }catch(error){errors.push(error.message)}
  finally{await page.close()}
  const interaction=!forced&&!actions.length?unfound('No action verified'):{status:'pass'};
  const status=errors.length?'fail':overall([assets,interaction]);
  return {status,assets,states,actions,errors:[...new Set(errors)],reason:errors[0]||interaction.reason||assets?.reason};
}

async function design(browser,job){
  const {config,out,baseline,settings,raster}=job;
  const dir=join(out,'visual');
  mkdirSync(dir);
  const manifest={browser:browser.version(),os:process.platform,device:config.device,kind:config.kind||'web',
    settings,clock:config.clock||'2026-01-15T03:21:00Z',
    flags:raster,scenario:config.scenario,actions:config.actions,captures:[]};
  const images=[],rounds=[];
  for(let round=0;round<3;round++){
    const sample=await exercise(browser,'visual',job,async(page,index,roots)=>{
      const file='state-'+index+'.png';
      const png=await page.screenshot({type:'png',scale:'device',caret:'initial'});
      const metrics=await page.evaluate(()=>({dpr:devicePixelRatio,width:innerWidth,height:innerHeight,
        fonts:Array.from(document.fonts).filter(f=>f.status==='loaded').map(f=>[f.family,f.weight,f.style]).sort()}));
      const entry={file,...metrics,engines:roots.map(r=>[r.selector,r.engine,r.style,r.context.gpu])};
      if(!round){
        manifest.captures.push(entry);
        write(dir,file,png);
      }else{
        check(isDeepStrictEqual(entry,manifest.captures[index]),'Capture environment varied between runs');
        const {diff,...match}=compare(readFileSync(join(dir,file)),png,true);
        images.push({file,round,...match});
        if(match.status==='fail'){
          write(dir,round+'-actual-'+file,png);
          if(diff)write(dir,round+'-diff-'+file,diff);
        }
      }
    });
    rounds.push({status:sample.status,errors:sample.errors});
    if(sample.status==='fail')return {...sample,rounds,images,reason:sample.reason||'Visual exercise failed'};
    if(!rounds[0].assets)rounds[0].assets=sample.assets;
  }
  const stable=images.length===2*(1+config.actions.length)&&images.every(i=>i.status==='pass');
  write(dir,'manifest.json',JSON.stringify({...manifest,stable},null,2));
  if(!stable)return {status:'unverified',reason:'Repeated captures are unstable',rounds,images};
  if(!baseline||!existsSync(join(baseline,'manifest.json')))return {
    status:'unverified',reason:'No approved reference. Stable candidate saved in visual/',rounds,images};
  const previous=JSON.parse(readFileSync(join(baseline,'manifest.json'),'utf8'));
  if(!isDeepStrictEqual(previous,{...manifest,stable}))return {
    status:'unverified',reason:'Capture environment, scenario, actions, engine or fonts differ from reference',rounds,images};
  const comparison=[];
  for(const {file} of manifest.captures){
    const old=join(baseline,file);
    check(existsSync(old),'Missing reference '+file);
    const {diff,...match}=compare(readFileSync(old),readFileSync(join(dir,file)),true);
    if(match.status!=='pass'){
      copyFileSync(old,join(dir,'original-'+file));
      if(diff)write(dir,'diff-'+file,diff);
    }
    comparison.push({file,...match});
  }
  const status=overall([...rounds,...comparison]);
  return {status,reason:status==='fail'?'Pixels differ. Inspect visual/':undefined,rounds,images,comparison};
}

// Record host behavior before the first installation. These images are design
// review material only, never a regression manifest or proof of glass rendering.
async function captureBefore(browser,job){
  const {config,url,out,timeout,settings}=job;
  const page=await browser.newPage({...settings,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(timeout);
  const dir=join(out,'original'),actions=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
    mkdirSync(dir);
    await page.clock.setFixedTime(new Date(config.clock||'2026-01-15T03:21:00Z'));
    const response=await page.goto(url,{waitUntil:'domcontentloaded'});
    check(response?.ok(),'Original returned HTTP '+response?.status());
    await locator(page,config.ready).waitFor({state:'visible'});
    await settle(page,timeout);
    const capture=async()=>write(dir,'state-'+actions.length+'.png',await page.screenshot());
    await capture();
    for(const action of config.actions){
      actions.push(await act(page,action,false,timeout));
      await capture();
    }
    check(!errors.length,errors.join(' / '));
    write(dir,'scenario.json',JSON.stringify({settings,scenario:config.scenario,actions:config.actions},null,2));
    return {original:{status:'pass',actions},pixels:unfound('Pre-integration captures are for design review only')};
  }catch(error){return {original:{...fail(error),actions}}}
  finally{await page.close()}
}

export async function verifyWeb(config,base,out) {
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const {width=1280,height=800,dpr=1,locale='ko-KR',timezoneId='Asia/Seoul',timeout=10000}=config;
  check([width,height].every(v=>Number.isInteger(v)&&v>0)&&Number.isFinite(dpr)&&dpr>0,'Invalid viewport');
  check(Number.isInteger(timeout)&&timeout>0,'Invalid timeout');
  check(config.kind===undefined||['web','home'].includes(config.kind),'Unknown web entry point');
  check(config.ready&&typeof config.target==='string'&&config.target,'Supply target and ready');
  const before=config.mode==='before';
  check(config.mode===undefined||before||config.mode==='regression','Unknown verification mode');
  check(!before||!config.baseline,'Before mode cannot approve or compare a baseline');
  check(before||config.roots?.length&&config.roots.every(r=>typeof r.selector==='string'&&['prism','dew','tactile'].includes(r.style)),'Specify every root selector and requested style');
  check(before||config.roots.every(r=>r.panes===undefined||config.kind!=='home'&&Array.isArray(r.panes)&&
    r.panes.every(s=>typeof s==='string'&&s.trim())),'Use an array of pane selectors on web roots');
  check(Array.isArray(config.actions),'Supply an actions array');
  const requestedComposites=compositeActions(config.actions);
  check(config.fullRaster===undefined||typeof config.fullRaster==='boolean','fullRaster must be true or false');
  // Isolate differences in the browser's incremental backdrop rasterization.
  // Never change the live launch flags, or compare across capture modes.
  const raster=config.fullRaster?
    [...defaultRaster,'--disable-partial-raster','--disable-partial-swap']:defaultRaster;
  const settings={viewport:{width,height},deviceScaleFactor:dpr,locale,timezoneId};
  const expected=before?null:expectedAssets(config,out);
  const path=/^https?:\/\//i.test(config.target)?config.target:resolve(base,config.target);
  const target=await openTarget(path,config.webRoot&&resolve(base,config.webRoot));
  const url=new URL(target.url);
  if(config.fragment)url.hash=config.fragment;
  // Resolve the reference before capturing. An absent path cannot become a
  // reference by pointing at the new output directory, even via an alias.
  const requested=config.baseline&&resolve(base,config.baseline);
  const baseline=requested&&existsSync(join(requested,'manifest.json'))?requested:null;
  const job={config,out,expected,timeout,settings,url:url.href,baseline,raster};
  const launch=args=>chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--disable-background-networking',...args]});
  let live,visual;
  try{
    if(before){
      visual=await launch(raster);
      return await captureBefore(visual,job);
    }
    live=await launch([]);
    const project=await exercise(live,'live',job);
    const submissions=project.actions.map(a=>a.submission).filter(Boolean);
    const motion=submissions.length?{status:overall(submissions),count:submissions.length,
      samples:submissions.reduce((s,r)=>s+r.count,0),lost:submissions.reduce((s,r)=>s+(r.lost||0),0),
      mismatches:submissions.reduce((s,r)=>s+(r.mismatches||0),0),
      reason:submissions.find(s=>s.status==='fail')?.reason||submissions.find(s=>s.reason)?.reason}:
      unfound('No measured glass and foreground pair');
    const accessibility=await exercise(live,'forced',job);
    // Keep capture overhead out of the normal input and submission samples.
    const extra={};
    if(requestedComposites.length){
      extra.composite=project.status==='pass'?
        await verifyComposites(out,requestedComposites,replay=>exercise(live,'live',job,null,replay),config.actions):
        unfound('Complete the live project check before composite replay');
    }
    await live.close();live=null;
    visual=await launch(raster);
    let pixels;
    try{pixels=await design(visual,job)}
    catch(error){pixels=fail(error)}
    return {project,motion,accessibility,pixels,...extra};
  } finally {
    await live?.close();await visual?.close();target.close();
  }
}
