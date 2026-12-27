// Optional companion for WebViews that discard the entire @layer rule.
// node scripts/webview-css.mjs <directory created by export.py web>
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=fileURLToPath(new URL('../assets/web/',import.meta.url));
const text=(dir,file)=>readFileSync(join(dir,file),'utf8').replace(/\r\n?/g,'\n');
const bundle='glassomui-all.css';
export const companion='glassomui-webview.css';

// Whitelist exact exported builds. The marker is the only permitted difference.
export const styles=['prism','dew','tactile'];
export function webBuilds(){
  const js=text(source,'glassomui.js'), marker="const defaultStyle='prism';";
  if(js.split(marker).length!==2)throw Error('Missing or ambiguous default style');
  return styles.map(name=>[name,js.replace(marker,"const defaultStyle='"+name+"';")]);
}

// Only the kit's five known layers are accepted. Keep @media, @supports,
// keyframes and custom properties intact, including quoted braces.
export function webviewCSS(){
  const css=text(source,bundle).replace(/\/\*[\s\S]*?\*\//g,'');
  const layers={tokens:[],optics:[],kit:[],dew:[],tactile:[]};
  const next=/\s*(?:@layer\s+glassomui\.[\w.,\s]+;|@layer\s+glassomui\.(tokens|optics|kit|dew|tactile)\s*\{)/y;
  const token=/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{}]/g;
  while(next.lastIndex<css.trimEnd().length){
    const match=next.exec(css);
    if(!match)throw Error('Unexpected top-level GlassomUI CSS');
    if(!match[1])continue;
    const start=token.lastIndex=next.lastIndex;
    for(let depth=1;depth;){
      const item=token.exec(css);
      if(!item)throw Error('Unclosed layer');
      if(item[0]==='{')depth++;
      if(item[0]==='}')depth--;
    }
    layers[match[1]].push(css.slice(start,token.lastIndex-1).trim());
    next.lastIndex=token.lastIndex;
  }
  if(Object.values(layers).some(list=>!list.length))throw Error('Incomplete CSS bundle');
  return `/* GlassomUI companion. Load after glassomui-all.css and before app styles. */
@supports not (color:revert-layer) {
`+Object.values(layers).flat().join('\n\n')+`
@supports not (height:100dvh) {
  .xg-sheet {max-height:calc(100vh - 44px)}
}
@supports not (translate:1px 2px) {
  :is([data-xg-style=prism],[data-xg-style=tactile]) [data-xg-switch]::before {transform:translateX(-50%)}
  :is([data-xg-style=prism],[data-xg-style=tactile]) [data-xg-opacity] input:is(:active,:focus-visible,.xg-dragging)~.xg-thumb {transform:scale(1.08)}
  :is([data-xg-style=prism],[data-xg-style=tactile])[data-xg-motion=on] [data-xg-switch]:active>.xg-knob {transform:scale(1.12,1.03)}
  :is([data-xg-style=prism],[data-xg-style=tactile])[data-xg-motion=on] [data-xg-switch][aria-checked=true]:active>.xg-knob {transform:scale(1.12,1.03) translateX(25px)}
  [data-xg-style=tactile] .xg-thumb::after {transform:translate(-50%,-50%)}
  /* Independent translation and lift durations, including interrupted taps. */
  [data-xg-style=dew] [data-xg-switch][aria-checked=true]>.xg-knob {left:24px}
  [data-xg-style=dew] :is(.xg-knob,.xg-thumb)[data-xg-lifted] {transform:scale(1.5)}
  [data-xg-style=dew] [data-xg-switch][aria-checked=true]>.xg-knob[data-xg-lifted] {transform:scale(1.5)}
  @media (prefers-reduced-motion:no-preference) {
    :is([data-xg-style=prism],[data-xg-style=tactile])[data-xg-motion=on] .xg-thumb {transition:transform .2s cubic-bezier(.2,.72,.3,1.3),box-shadow .2s ease}
    [data-xg-style=dew][data-xg-motion=on] .xg-knob {transition:left .32s cubic-bezier(.3,.8,.3,1),transform .22s cubic-bezier(.2,.8,.3,1.3),background-color .16s ease}
    [data-xg-style=dew][data-xg-motion=on] .xg-thumb {transition:transform .22s cubic-bezier(.2,.8,.3,1.3),background-color .16s ease}
  }
}
}
`;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=process.argv[2];
  if(!dir||process.argv.length!==3)throw Error('Usage: node scripts/webview-css.mjs <exported web directory>');
  const js=text(dir,'glassomui.js');
  if(text(dir,bundle)!==text(source,bundle)||!webBuilds().some(([,source])=>js===source))
    throw Error('Export a matching GlassomUI bundle first');
  writeFileSync(join(dir,companion),webviewCSS(),{flag:'wx'});
}
