#!/usr/bin/env node
// Compare seven points in each demonstration movie with the original browser captures.
// The optional encoder check below is for lossy H.264 only. Application tests
// still compare every RGBA byte without a tolerance.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [frames, movies, output, option] = process.argv.slice(2);
const compact = option === '--compact';
if (!frames || !movies || !output || (option && !compact)) {
  throw Error('Usage: node tools/tests/movies.mjs FRAME_ROOT MOVIE_DIR FRESH_OUTPUT [--compact]');
}
const {chromium} = createRequire(resolve('package.json'))(process.env.PLAYWRIGHT_MODULE || 'playwright');
const films = [
  ['GlassomUI', 630], ['GlassomUI-Prism', 300], ['GlassomUI-Styles', 250],
  ['GlassomUI-Catalog', 312], ['STILL', 450],
  ['GlassomUI-Tactile', 500], ['GlassomUI-Web', 250], ['GlassomUI-Home', 125]
];

// Reconstruct the intended layout in RGB. Do not read a reference back from
// the encoded movie, which can already have the wrong luma range.
function parts(name, i) {
  const key = n => String(n).padStart(4, '0');
  const shot = (scene, x = 0, y = 0, ...size) =>
    ['compare/' + scene + '-frames/' + key(i) + '.jpg', x, y, ...size];
  const study = (scene, start = 0) => [['studies/' + scene + '-frames/' + key(i - start) + '.jpg', 0, 0]];
  switch (name) {
    case 'GlassomUI-Tactile':
      return i < 150 ? study('modules') : i < 300 ? study('gallery', 150) : study('scroll', 300);
    case 'GlassomUI-Web': return study('web');
    case 'GlassomUI-Home': return study('home');
    case 'GlassomUI': {
      const scene = ['skyline', 'alpine', 'forest'][Math.floor(i / 210)];
      return [['scenery/' + scene + '-frames/' + key(i % 210) + '.png', 0, 0]];
    }
    case 'GlassomUI-Catalog': return [shot('catalog')];
    case 'GlassomUI-Styles':
      return [['compare/styles-frame.png', 0, 0], shot('prism', 30, 106), shot('dew', 660, 106), shot('tactile', 1290, 106)];
    case 'GlassomUI-Prism':
      return [['compare/split-' + (i >= 150 ? 'off' : 'on') + '.png', 0, 0],
        ...['pane', 'pill', 'disk'].map((s, j) => shot(s, 30 + j * 630, 96, 600, 570))];
    case 'STILL': {
      const scene = ['city', 'mountain', 'forest'][Math.floor(i / 150)];
      return [['gallery/' + scene + '-frames/' + key(i % 150) + '.png', 0, 0]];
    }
    default: throw Error('Unknown film');
  }
}

// Intercept the whole origin in Playwright. Only serve the known captures and
// films. Seek requests may ask for a range within the current MP4.
async function serve(route, files) {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== 'http://film.test') return route.abort();
  if (url.pathname === '/') return route.fulfill({body: '<body></body>', contentType: 'text/html'});
  const file = files.get(url.pathname);
  if (!file) return route.abort();
  if (!file.endsWith('.mp4')) return route.fulfill({path: file});
  const size = statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || '');
  const start = range ? Number(range[1]) : 0;
  const last = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (start > last) return route.fulfill({status: 416});
  const headers = {'accept-ranges': 'bytes', 'content-length': String(last - start + 1)};
  if (range) headers['content-range'] = 'bytes ' + start + '-' + last + '/' + size;
  return route.fulfill({status: range ? 206 : 200, contentType: 'video/mp4', headers,
    body: readFileSync(file).subarray(start, last + 1)});
}

async function sample({url, stages, compact}) {
  const video = document.createElement('video');
  video.muted = true;
  const wait = event => new Promise((resolve, reject) => {
    const fail = () => reject(Error(url + ' ' + event + ' ' + (video.error?.message || 'timed out')));
    const timer = setTimeout(fail, 16000);
    video.addEventListener(event, () => {
      clearTimeout(timer);
      video.removeEventListener('error', fail);
      resolve();
    }, {once: true});
    video.addEventListener('error', fail, {once: true});
  });
  const loaded = wait('loadeddata');
  video.preload = 'auto';
  video.src = url;
  document.body.replaceChildren(video);
  await loaded;
  video.pause();
  const {videoWidth: width, videoHeight: height, duration} = video;
  const context = () => Object.assign(document.createElement('canvas'), {width, height})
    .getContext('2d', {willReadFrequently: true});
  const expected = context(), actual = context(), rows = [];
  expected.imageSmoothingQuality = 'high';
  let source = expected;
  for (const [i, layers] of stages) {
    const seek = wait('seeked');
    video.currentTime = (i + 0.25) / 25;
    await seek;
    for (const [path, ...coords] of layers) {
      const image = new Image();
      image.src = '/' + path;
      await image.decode();
      if (coords.length === 2 && coords[0] === 0 && coords[1] === 0) {
        const w = image.naturalWidth, h = image.naturalHeight;
        if (compact && source === expected) {
          if (w <= width || w * height !== h * width) throw Error('Bad preview dimensions ' + path);
          source = Object.assign(document.createElement('canvas'), {width:w, height:h}).getContext('2d');
        }
        if (w !== source.canvas.width || h !== source.canvas.height) throw Error('Unexpected capture size ' + path);
      }
      source.drawImage(image, ...coords);
    }
    if (compact) expected.drawImage(source.canvas, 0, 0, width, height);
    actual.drawImage(video, 0, 0);
    const a = expected.getImageData(0, 0, width, height).data;
    const b = actual.getImageData(0, 0, width, height).data;
    let delta = 0, bias = 0, peak = 0;
    for (let j = 0; j < a.length; j++) {
      if (j % 4 === 3) continue;
      const difference = b[j] - a[j];
      delta += Math.abs(difference);
      bias += difference;
      peak = Math.max(peak, Math.abs(difference));
    }
    const count = width * height * 3;
    rows.push({frame: i, meanAbsoluteError: delta / count, meanError: bias / count, peak});
  }
  video.removeAttribute('src');
  video.load();
  return {width, height, duration, rows};
}

async function playlist(page, files) {
  files.set('/index.html', fileURLToPath(new URL('../../media/films/index.html', import.meta.url)));
  await page.goto('http://film.test/index.html');
  const remaining = new Map(films);
  const choices = page.locator('nav button');
  assert.equal(await choices.count(), films.length);
  let jumps = 0;
  for (const button of await choices.all()) {
    await button.click();
    const name = await page.locator('#save').getAttribute('href');
    const count = remaining.get(name.replace(/\.mp4$/, ''));
    assert.ok(count, 'Missing or duplicate movie: ' + name);
    remaining.delete(name.replace(/\.mp4$/, ''));
    await page.waitForFunction(count => {
      const video = document.querySelector('#player');
      return video.currentSrc === document.querySelector('#save').href && video.muted &&
        video.currentTime > 0 && Math.round(video.duration * 25) === count;
    }, count);
    for (const chapter of await page.locator('#chapters button').all()) {
      await chapter.click();
      await page.waitForFunction(() => {
        const video = document.querySelector('#player');
        return !video.seeking && video.readyState >= 2 && !video.paused;
      });
      jumps++;
    }
  }
  assert.equal(jumps, 13);
  console.log('Playlist', films.length, 'movies,', jumps, 'chapters');
}

mkdirSync(output);
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']});
const report = {browser: browser.version(), files: {}, errors: []};
try {
  const page = await browser.newPage();
  const files = new Map();
  await page.route('**/*', route => serve(route, files));
  await page.goto('http://film.test/');
  for (const [name, count] of films) {
    const url = '/' + name + '.mp4';
    files.set(url, join(movies, name + '.mp4'));
    const stages = [0, 0.17, 0.38, 0.53, 0.72, 0.89, 1].map(fraction => {
      const i = Math.min(count - 1, Math.floor(count * fraction));
      const layers = parts(name, i);
      for (const [path] of layers) files.set('/' + path, join(frames, path));
      return [i, layers];
    });
    const result = await page.evaluate(sample, {url, stages, compact});
    report.files[name] = result;
    assert.equal(Math.round(result.duration * 25), count);
    const max = Math.max(...result.rows.map(r => r.meanAbsoluteError));
    console.log(name, result.rows.length, max.toFixed(3));
    // Flag large systematic shifts in the 8-bit RGB channels of these clips.
    for (const r of result.rows) {
      if (r.meanAbsoluteError > 5 || Math.abs(r.meanError) > 3) {
        report.errors.push({name, ...r});
      }
    }
  }
  assert.equal(report.errors.length, 0, 'Check video range and frame order');
  if (compact) await playlist(page, files);
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 2), {flag: 'wx'});
  await browser.close();
}
