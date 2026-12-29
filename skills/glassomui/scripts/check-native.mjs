#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {auditNative} from './verify/native.mjs';

try {
  const {values,positionals}=parseArgs({options:{platform:{type:'string',default:'auto'}},allowPositionals:true});
  if(positionals.length!==1||!positionals[0])throw Error('Supply one source directory');
  for(const result of auditNative(resolve(positionals[0]),values.platform)){
    const {status,platform,files,appFiles,violations,warnings}=result;
    console.log(status.toUpperCase(),platform, 'static audit,',appFiles,'app file(s) of',files,
      'components='+result.hasComponentRef,'optics='+result.hasEngineRef,'tokens='+(result.implicitTokens?'component':result.hasTokensRef));
    for(const v of violations)console.error('  -',v);
    for(const warning of warnings)console.warn('  [warn]',warning);
    if(status==='fail')process.exitCode=1;
  }
} catch(error) {
  console.error(error.message);
  console.error('Usage: node check-native.mjs <src-dir> [--platform android|apple|auto]');
  process.exitCode=2;
}
