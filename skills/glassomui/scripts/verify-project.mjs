#!/usr/bin/env node
// A local project check. The JSON file selects a test app and declarative
// interactions. It never supplies executable build or shell commands.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {physicalEvidence,overall} from './verify/evidence.mjs';
import {auditNative} from './verify/native.mjs';
import {digest,version} from './verify/bundles.mjs';

const read=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const missing=reason=>({status:'unverified',reason});
const usage='node scripts/verify-project.mjs --config <project.json>\n'+
  'node scripts/verify-project.mjs --assets <reviewed.js> <reviewed.css> [...]';
const fields=['build','device','scenario'];

function hosts(config,base,evidence){
  const path=resolve(base,config.target);
  const results={};
  if(config.platform==='glsl'){
    const source=readFileSync(path,'utf8');
    const reference=readFileSync(fileURLToPath(new URL('../assets/native/glsl/glass.frag',import.meta.url)),'utf8');
    const matches=digest(source)===digest(reference);
    results.shader={status:matches?'pass':'fail',reason:matches?undefined:'Shader differs from installed glass.frag'};
  }else{
    for(const audit of auditNative(path,config.platform))
      results[audit.platform]=audit;
  }
  for(const kind of ['build','runtime']){
    const record=evidence?.native?.[kind];
    const matches=fields.every(key=>evidence?.[key]===config[key])&&config.platform===evidence?.platform;
    const valid=matches&&typeof record?.source==='string'&&record.source.trim()&&
      ['pass','fail'].includes(record.status);
    results[kind]=valid?{status:record.status,source:record.source}:
      missing('Provide a matching '+kind+' observation from the host project');
  }
  return results;
}

async function main(){
  const {values,positionals}=parseArgs({allowPositionals:true,
    options:{config:{type:'string'},assets:{type:'boolean'},help:{type:'boolean'}}});
  if(values.help){console.log(usage+'\nSee references/verification.md. Exit 0 pass, 1 fail, 2 unverified.');return}
  if(values.assets&&!values.config){
    // Pin files from the reviewed build, independently of the live server.
    const assets={js:[],css:[]};
    for(const file of positionals){
      const ext=extname(file).toLowerCase();
      if(!['.mjs','.js','.css'].includes(ext))throw Error('Choose local JS, MJS and CSS build outputs');
      const list=ext==='.css'?assets.css:assets.js;
      const source=readFileSync(file,'utf8');
      if(!source.trim())throw Error('Empty build output');
      const hash=digest(source);
      if(!list.includes(hash))list.push(hash);
    }
    if(!assets.js.length||!assets.css.length)throw Error(usage);
    console.log(JSON.stringify({assets},null,2));
    return;
  }
  if(!values.config||values.assets||positionals.length)throw Error(usage);
  const base=dirname(resolve(values.config)),config=read(values.config);
  if(!config.output||typeof config.output!=='string')throw Error('Choose a new output directory');
  const out=resolve(base,config.output);
  mkdirSync(dirname(out),{recursive:true});
  mkdirSync(out); // Never overwrite a previous run or baseline.
  const checks={};
  const {platform,device,build,scenario}=config;
  const identity={platform,device,build,scenario};
  let evidence;
  try{
    for(const key of fields)if(typeof config[key]!=='string'||!config[key].trim())throw Error('Missing '+key);
    if(!['web','android','apple','glsl'].includes(platform))throw Error('Choose one platform per run');
    if(platform!=='web'&&config.mode!==undefined)throw Error('Verification modes apply to web projects only');
    if(platform==='web'){
      const {verifyWeb}=await import('./verify/browser.mjs');
      Object.assign(checks,await verifyWeb(config,base,out));
    }
    if(config.evidence)evidence=read(resolve(base,config.evidence));
    if(platform!=='web'){
      Object.assign(checks,hosts(config,base,evidence));
      if(config.baseline&&config.captures){
        const {compareCaptures}=await import('./verify/captures.mjs');
        checks.pixels=compareCaptures(config,base,out);
      }else checks.pixels=missing('Supply reference and candidate PNG directories');
    }
  }catch(error){checks.setup={status:'fail',reason:error.message}}
  const observed=physicalEvidence(evidence,identity);
  Object.assign(checks,observed);
  const status=overall(Object.values(checks)),report={status,version,...identity,mode:config.mode||'regression',checks};
  const lines=[status.toUpperCase()+' — GlassomUI '+version,...Object.entries(checks).map(([key,r])=>
    key+' '+r.status+(r.reason?' — '+r.reason:''))];
  writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  writeFileSync(resolve(out,'summary.txt'),lines.join('\n')+'\n',{flag:'wx'});
  console.log(lines.join('\n'));
  console.log(resolve(out,'report.json'));
  process.exitCode=status==='pass'?0:status==='fail'?1:2;
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
