import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import {collectAssets,digest,expectedAssets} from '../../skills/glassomui/scripts/verify/bundles.mjs';
import {webBuilds} from '../../skills/glassomui/scripts/webview-css.mjs';

const asset=part=>readFileSync(new URL('../../skills/glassomui/assets/web/glassomui'+part,import.meta.url),'utf8');
const builds=Object.fromEntries(webBuilds());
const full=asset('-all.css');
const split=['-tokens.css','.css','-kit.css'].map(asset);

// Feed the same resource shapes as the document and response probes. Real
// browser and export coverage lives in the standalone check-styles.mjs.
async function audit(js,styles=['tactile'],css=[full],config={},extra){
  const page=new EventEmitter();
  page.evaluate=async()=>({inline:css.map(text=>({type:'css',text})),styles:[]});
  const collect=collectAssets(page);
  for(const source of [js,extra].filter(Boolean)){
    page.emit('response',{ok:()=>true,url:()=>'https://example.invalid/glassomui.js',
      request:()=>({resourceType:()=>'script'}),text:async()=>source});
  }
  return collect(expectedAssets(config),new Set(styles));
}

test('Only the exported default may differ from the canonical runtime',async()=>{
  assert.deepEqual(Object.keys(builds),['prism','dew','tactile']);
  for(const [name,js] of Object.entries(builds)){
    const result=await audit(js);
    assert.equal(result.status,'pass');
    assert.equal(result.expected.defaultStyle,name);
    assert.equal((await audit(js+'\n// edited')).status,'fail');
  }
  assert.equal((await audit(builds.dew,['dew'],[full],{},builds.prism)).status,'fail');
});

test('Explicitly pinned apps cannot substitute another valid style build',async()=>{
  const pin={assets:{js:[digest(builds.tactile)],css:[digest(full)]}};
  assert.equal((await audit(builds.tactile,['tactile'],[full],pin)).status,'pass');
  assert.equal((await audit(builds.prism,['tactile'],[full],pin)).status,'fail');
});

test('Split CSS must include all styles used across roots and actions',async()=>{
  const tactile=[...split,asset('-tactile.css')];
  const both=[...tactile,asset('-dew.css')];
  const check=async(styles,css)=>(await audit(builds.prism,styles,css)).css;
  assert.equal(await check(['prism'],split),true);
  assert.equal(await check(['tactile'],split),false);
  assert.equal(await check(['tactile'],tactile),true);
  assert.equal(await check(['tactile','dew'],tactile),false);
  assert.equal(await check(['prism','dew','tactile'],both),true);
});
