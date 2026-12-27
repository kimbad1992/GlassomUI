import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const require = createRequire(resolve('package.json'));
const {PNG} = require(process.env.PNGJS_MODULE || 'pngjs');

export function encode(image) {
  return PNG.sync.write(image);
}

export function decode(buffer) {
  // Comparing 16-bit inputs after conversion to 8 bits can hide a real change.
  const image = PNG.sync.read(buffer, {checkCRC: true});
  if (image.depth !== 8) throw Error('Use lossless 8-bit PNG captures');
  return image;
}

export function compare(expected, actual, makeDiff = false) {
  const a = decode(expected), b = decode(actual);
  const {width, height} = a;
  if (width !== b.width || height !== b.height)
    return {status: 'fail', reason: 'Image size changed', expected: [width, height], actual: [b.width, b.height]};
  const diff = makeDiff && Buffer.alloc(a.data.length);
  let pixels = 0, maxDelta = 0, first;
  for (let i = 0; i < a.data.length; i += 4) {
    const delta = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i+1] - b.data[i+1]),
      Math.abs(a.data[i+2] - b.data[i+2]), Math.abs(a.data[i+3] - b.data[i+3]));
    if (!delta) continue;
    if (diff) { diff[i] = 255; diff[i+2] = 128; diff[i+3] = 255; }
    pixels++;
    maxDelta = Math.max(delta, maxDelta);
    first ??= [i / 4 % width, Math.floor(i / 4 / width)];
  }
  return {status: pixels ? 'fail' : 'pass', width, height, pixels, maxDelta, first,
    diff: pixels && diff ? encode({width, height, data: diff}) : undefined};
}
