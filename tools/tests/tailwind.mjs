// Compile each token in an exported preset using the consumer's own tools.
// Point TAILWIND_V4_MODULE to an independent Tailwind 4 package directory.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

export async function utilities(out) {
  const require=createRequire(join(out,'package.json'));
  const postcss=require('postcss'),tailwind=require('tailwindcss');
  const entry='./glass/glassomui-tailwind.preset.js',preset=require(entry);
  const theme=preset.theme.extend;
  const styles=readFileSync(join(out,'glass/glassomui-all.css'),'utf8');
  const cases=new Map();
  function add(group,prefix,property){
    assert.ok(Object.keys(group).length,prefix);
    for(const [key,value] of Object.entries(group)){
      const token=String(value).match(/^var\((--xg-[\w-]+)\)$/)?.[1];
      assert.ok(token&&styles.includes(token+':'),'Missing variable for '+prefix+key);
      cases.set(prefix+key,{property,token});
    }
  }
  add(theme.fontFamily,'font-','font-family');
  add(theme.colors.xg,'text-xg-','color');
  add(theme.borderRadius,'rounded-','border-radius');
  add(theme.spacing,'p-','padding');
  add(theme.boxShadow,'shadow-','--tw-shadow');
  add(theme.maxWidth,'max-w-','max-width');
  const names=[...cases.keys()];
  function verify(file,css,version){
    const root=postcss.parse(css);
    for(const [name,{property,token}] of cases){
      let count=0;
      root.walkRules('.'+name,rule=>rule.walkDecls(property,decl=>{
        assert.ok(decl.value.includes('var('+token+')'),name+' linked to '+token);
        count++;
      }));
      assert.equal(count,1,name+' must resolve to one utility');
    }
    writeFileSync(join(out,file),css,{flag:'wx'});
    console.log('Tailwind',version,names.length,'utilities in six token groups OK');
  }
  const sheet=await postcss([tailwind({
    presets:[preset],corePlugins:{preflight:false},
    content:[{raw:'<article class="'+names.join(' ')+'"></article>'}]
  })]).process('@tailwind utilities;', {from:undefined});
  verify('tailwind.css',sheet.css,require('tailwindcss/package.json').version);
  if(!process.env.TAILWIND_V4_MODULE)return;
  const home=resolve(process.env.TAILWIND_V4_MODULE);
  const manifest=join(home,'package.json'),version=require(manifest).version;
  const {compile}=createRequire(manifest)('tailwindcss');
  assert.match(version,/^4\./);
  let loaded=0;
  const compiler=await compile(`
    @layer theme, base, glassomui.tokens, glassomui.optics, glassomui.kit, glassomui.dew, glassomui.tactile, components, utilities;
    @import "tailwindcss/theme.css" layer(theme);
    @import "tailwindcss/utilities.css" layer(utilities);
    @config "${entry}";
  `,{base:out,loadModule:async (id,base,hint)=>{
    assert.equal(hint,'config');assert.equal(id,entry);
    const path=resolve(base,id);
    loaded++;
    return {module:require(path),base,path};
  },loadStylesheet:async id=>{
    assert.ok(['tailwindcss/theme.css','tailwindcss/utilities.css'].includes(id));
    const path=join(home,id.split('/')[1]);
    return {content:readFileSync(path,'utf8'),base:home,path};
  }});
  assert.equal(loaded,1);
  verify('tailwind-v4.css',compiler.build(names),version);
}
