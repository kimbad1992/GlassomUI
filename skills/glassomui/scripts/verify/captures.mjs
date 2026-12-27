import {mkdirSync,readFileSync,readdirSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {compare} from './pixels.mjs';

// PixelCopy, XCTest and an external shader host can all supply a directory
// of lossless frames. Keep the producer responsible for state selection.
const names=dir=>readdirSync(dir,{withFileTypes:true})
  .filter(item=>item.isFile()&&/\.png$/i.test(item.name)).map(item=>item.name).sort();
const missing=reason=>({status:'unverified',reason});

export function compareCaptures({baseline,captures},base,out) {
  if(!baseline||!captures)return missing('Supply reference and candidate PNG directories');
  const a=realpathSync(resolve(base,baseline)),b=realpathSync(resolve(base,captures));
  if(a===b)return missing('Reference and candidate directory must differ');
  const ref=names(a),actual=names(b);
  if(!ref.length||!actual.length)return missing('No reference or candidate PNGs');
  const absent=ref.filter(name=>!actual.includes(name)),unexpected=actual.filter(name=>!ref.includes(name));
  const images=[],aliases=[];
  for(const file of ref){
    if(absent.includes(file))continue;
    const old=join(a,file),next=join(b,file);
    const source=statSync(old,{bigint:true}),target=statSync(next,{bigint:true});
    if(source.ino!==0n&&source.ino===target.ino&&source.dev===target.dev){
      aliases.push(file);
      continue;
    }
    const before=readFileSync(old),after=readFileSync(next);
    const {diff,...result}=compare(before,after,true);
    images.push({file,...result});
    if(result.status==='fail'){
      const dir=join(out,'visual');
      mkdirSync(dir,{recursive:true});
      const save=(prefix,data)=>writeFileSync(join(dir,prefix+'-'+file),data,{flag:'wx'});
      save('original',before);
      save('actual',after);
      if(diff)save('diff',diff);
    }
  }
  const mismatch=absent.length||unexpected.length;
  const bad=images.some(r=>r.status==='fail');
  const status=mismatch||bad?'fail':aliases.length?'unverified':'pass';
  const reason=mismatch?'Capture state names differ':bad?'Pixels differ. Inspect visual/':
    aliases.length?'A candidate points to a reference file':undefined;
  return {status,reason,images,absent,unexpected,aliases};
}
