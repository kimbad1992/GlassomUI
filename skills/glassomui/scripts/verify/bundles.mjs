import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,unlinkSync} from 'node:fs';
import {basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {companion,webBuilds,webviewCSS} from '../webview-css.mjs';

const kit=fileURLToPath(new URL('../../',import.meta.url));
export const version=JSON.parse(readFileSync(join(kit,'tokens.json'))).meta.version;
export const digest=text=>createHash('sha256').update(text.replace(/\r\n?/g,'\n').trim()).digest('hex');
const asset=name=>digest(readFileSync(join(kit,'assets/web',name),'utf8'));
const selected=(files,hashes,kind)=>hashes.every(hash=>
  files.some(f=>f.type===kind&&f.active!==false&&f.sha256===hash));

export function expectedAssets(config,out) {
  if(config.assets){
    const {js,css}=config.assets;
    for(const list of [js,css])if(!Array.isArray(list)||!list.length||
      list.some(hash=>typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash)))
      throw Error('assets.js and assets.css must contain known SHA-256 digests');
    return {js,css,source:'pinned'};
  }
  if(config.kind==='home'){
    const path=join(out,'expected-prism.html');
    execFileSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),
      [join(kit,'scripts/export.py'),'prism',path]);
    const html=readFileSync(path,'utf8');
    unlinkSync(path);
    const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
    const styles=[...html.matchAll(/<style>([\s\S]*?)<\/style>/gi)];
    if(!scripts.length||!styles.length)throw Error('Missing single-file Prism assets');
    return {js:scripts.map(m=>digest(m[1])),css:styles.map(m=>digest(m[1])),source:'prism'};
  }
  const builds=Object.fromEntries(webBuilds().map(([name,js])=>[digest(js),name]));
  return {builds,js:[asset('glassomui.js')],module:asset('glassomui.mjs'),css:[asset('glassomui-all.css')],
    split:['tokens','','kit','dew','tactile'].map(name=>asset('glassomui'+(name?'-'+name:'')+'.css')),source:'skill'};
}

// Capture resources the browser actually loaded. Keep hashes, never remote
// query strings, script bodies, credentials or inline application state.
export function collectAssets(page) {
  const files=[],pending=[],locations=new WeakMap();
  page.on('response',response=>{
    const type={script:'js',stylesheet:'css'}[response.request().resourceType()];
    if(!type||!response.ok())return;
    const url=new URL(response.url());
    const name=['http:','https:'].includes(url.protocol)?basename(url.pathname):url.protocol;
    const file={name,type};
    files.push(file);
    url.hash='';
    locations.set(file,url.href);
    pending.push(response.text().then(text=>{file.sha256=digest(text)},
      ()=>{file.unreadable=true}));
  });
  return async (expected,used)=>{
    const {inline,styles}=await page.evaluate(()=>{
      const sheets=new Set(),styles=[];
      const matches=media=>!media?.mediaText||matchMedia(media.mediaText).matches;
      const visit=sheet=>{
        if(!sheet||sheet.disabled||!matches(sheet.media)||sheets.has(sheet))return;
        sheets.add(sheet);
        if(sheet.href){
          const url=new URL(sheet.href);
          url.hash='';
          styles.push(url.href);
        }
        // List active @imports only where the CSSOM permits inspection.
        try{
          for(const rule of sheet.cssRules){
            if(rule.type===CSSRule.IMPORT_RULE&&matches(rule.media))visit(rule.styleSheet);
          }
        }catch{}
      };
      for(const sheet of document.styleSheets)visit(sheet);
      const inline=Array.from(document.querySelectorAll('style,script:not([src])'))
        .filter(el=>el.tagName==='STYLE'?sheets.has(el.sheet):!el.type||/javascript|module/.test(el.type))
        .map(el=>({type:el.tagName==='STYLE'?'css':'js',text:el.textContent}));
      return {inline,styles};
    });
    await Promise.all(pending);
    for(const file of files)if(file.type==='css')file.active=styles.includes(locations.get(file));
    for(const {text,type} of inline)if(text.trim())files.push({name:'inline',type,sha256:digest(text)});
    const mismatchIn=(name,hash)=>expected.source==='skill'&&files.some(f=>
      f.active!==false&&f.name===name&&f.sha256!==hash);
    if(expected.source==='skill'){
      const loaded=Object.keys(expected.builds).filter(hash=>selected(files,[hash],'js'));
      // A single page must not load two different defaults, even as inline scripts.
      expected={...expected,js:loaded,defaultStyle:expected.builds[loaded[0]]};
    }
    const js=(expected.source!=='skill'||expected.js.length===1)&&
      selected(files,expected.js,'js')&&!mismatchIn('glassomui.js',expected.js[0])&&
      !mismatchIn('glassomui.mjs',expected.module);
    const parts=expected.split?.slice(0,3);
    if(parts&&used.has('dew'))parts.push(expected.split[3]);
    if(parts&&used.has('tactile'))parts.push(expected.split[4]);
    const extra=expected.split&&files.some(f=>f.type==='css'&&f.active&&f.name===companion);
    if(extra)expected.companion=digest(webviewCSS());
    const conflict=expected.split&&(extra&&mismatchIn(companion,expected.companion)||
      ['-all','-tokens','','-kit','-dew','-tactile'].some((part,i)=>
        mismatchIn('glassomui'+part+'.css',i===0?expected.css[0]:expected.split[i-1])));
    const css=!conflict&&(selected(files,expected.css,'css')||!!parts&&selected(files,parts,'css'));
    const mismatch=expected.source!=='skill'||
      !js&&files.some(f=>/^glassomui\.m?js$/.test(f.name)&&f.sha256)||
      !css&&files.some(f=>/^glassomui(?:-(?:all|tokens|kit|dew|tactile|webview))?\.css$/.test(f.name)&&f.sha256);
    const status=js&&css?'pass':mismatch?'fail':'unverified';
    return {status,js,css,expected,files,reason:status==='pass'?undefined:
      mismatch?'Missing, inactive or conflicting asset for the selected build':'Pin the emitted JS and CSS for a bundled app'};
  };
}
