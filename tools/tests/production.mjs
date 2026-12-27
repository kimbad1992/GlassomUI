// Optional Vite and webpack checks used by web-modules.mjs. Dependencies
// belong to the isolated consumer, exactly like the exported web directory.
import {writeFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export async function production(require,root,entry,source){
  const vitePackage=require('vite/package.json');
  const entryPoint=vitePackage.exports['.'];
  const vite=await import(pathToFileURL(join(dirname(require.resolve('vite/package.json')),
    typeof entryPoint==='string'?entryPoint:entryPoint.import)));
  const webpack=require('webpack'),extract=require('mini-css-extract-plugin');
  const input=join(root,entry+'-entry.mjs');
  writeFileSync(input,"import './glass/glassomui-all.css';\n"+source,{flag:'wx'});
  const paths={};
  for(const kind of ['vite','webpack']){
    const name=kind+'-'+entry,dest=join(root,name);
    if(kind==='vite'){
      await vite.build({root,base:'./',logLevel:'error',configFile:false,publicDir:false,
        build:{outDir:dest,emptyOutDir:false,cssCodeSplit:false,
          rollupOptions:{input,output:{entryFileNames:'bundle.js'}}}});
    }else{
      const compiler=webpack({context:root,mode:'production',entry:input,devtool:false,
        output:{path:dest,filename:'bundle.js'},
        module:{rules:[{test:/\.css$/,use:[extract.loader,require.resolve('css-loader')]}]},
        plugins:[new extract({filename:'style.css'})],performance:{hints:false}});
      try{
        const stats=await new Promise((ok,fail)=>compiler.run((error,data)=>error?fail(error):ok(data)));
        assert.ok(!stats.hasErrors(),stats.toString({all:false,errors:true}));
      }finally{await new Promise((ok,fail)=>compiler.close(error=>error?fail(error):ok()))}
    }
    const styles=readdirSync(dest,{recursive:true}).filter(file=>file.endsWith('.css'));
    assert.equal(styles.length,1,name+' must include the imported CSS');
    paths[name]={css:'./'+name+'/'+styles[0].replaceAll('\\','/'),js:'./'+name+'/bundle.js'};
    console.log(kind,kind==='vite'?vitePackage.version:webpack.version,entry,paths[name].css);
  }
  return paths;
}
