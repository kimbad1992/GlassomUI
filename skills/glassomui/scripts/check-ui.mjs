#!/usr/bin/env node
// GlassomUI Design System Conformance Checker
// Usage: node skills/glassomui/scripts/check-ui.mjs <path-to-html-or-url>
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {styles} from './webview-css.mjs';
import {auditRoots} from './verify/ui.mjs';
import {openTarget} from './verify/target.mjs';
import {version} from './verify/bundles.mjs';

const require = createRequire(resolve('package.json'));
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const {positionals,values} = parseArgs({allowPositionals:true,options:{
  style:{type:'string'},'expect-pane':{type:'string',multiple:true,default:[]},live:{type:'boolean'}
}});
const panes=values['expect-pane'];
const target = positionals[0], style = values.style?.toLowerCase();
if (positionals.length !== 1 || style !== undefined && !styles.includes(style)) {
  console.error('Usage: node check-ui.mjs <html-file-or-url> [--style prism|dew|tactile] [--expect-pane <CSS>]... [--live]');
  process.exit(2);
}

const {url, close} = await openTarget(target);
async function auditViewport(browser, label, width, height) {
  const page = await browser.newPage({
    viewport: {width, height},
    deviceScaleFactor: width < 500 ? 2 : 1,
    isMobile: width < 500,
    hasTouch: width < 500,
    reducedMotion: values.live?'no-preference':'reduce',
    locale: 'ko-KR',
    serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  const response = await page.goto(url, {waitUntil: 'domcontentloaded'});
  if (!response?.ok()) errors.push('HTTP ' + (response?.status() ?? 'unknown'));
  // Photo-backed and hydrated apps can mount after DOMContentLoaded.
  await page.locator('[data-xg-root][data-xg-style]').first()
    .waitFor({state:'attached',timeout:5000}).catch(error => {
      if (error.name !== 'TimeoutError') throw error;
    });
  await page.evaluate(() => document.fonts?.ready);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

  const roots = await page.evaluate(auditRoots, {version,panes});
  // The gallery hides the desk canvas and draws its own full-screen wall.
  // Send this case to the checker that verifies media, gestures and fallback.
  const gallery=await page.locator('#desk[data-page=gallery][data-xg-root]').count()===1 &&
    await page.locator('#viewport:not([hidden]) #collection').isVisible();
  for (const pane of panes) if (!roots.some(r=>r.matchedPanes.includes(pane)))
    errors.push('Expected one visible, top-level glass pane matching '+pane);
  await page.close();
  if (!roots.length) errors.push('Missing [data-xg-root]. Check GlassomUI.mount().');
  for (const root of roots) {
    if (style && (root.style !== style || root.requestedStyle && root.requestedStyle !== style))
      errors.push('root ' + (root.id || root.index) + ' expected ' + style + ', requested ' +
        (root.requestedStyle || 'unknown') + ', rendered ' + root.style + ' on ' + root.engine);
    if (gallery && root.id==='desk') {
      console.warn(label,'Dedicated gallery. Run check-tactile.mjs <folder-or-html> --gallery-only.');
    } else if (root.render==='lens'&&!root.surfaceVisible) {
      errors.push('No visible glass rendering on '+(root.id||root.index)+'.');
    }
    if (values.live && (root.motion!=='on'||root.render!=='lens'||
        root.style==='tactile' && (root.engine!=='webgl2'||root.contrast==='more')))
      errors.push('Live effects unavailable on '+(root.id||root.index)+' ('+root.engine+')');
    for (const warning of root.warnings) console.warn(label,root.id||root.index,warning);
    if (process.env.REQUIRE_WEBGL === '1' && root.render === 'lens' && root.engine !== 'webgl2')
      errors.push('root ' + (root.id || root.index) + ' requires WebGL 2 but uses ' + root.engine);
    for (const error of root.violations) errors.push('root ' + (root.id || root.index) + ' ' + error);
  }
  return {label, width, height, roots, gallery, violations: errors};
}

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-background-networking', '--disable-dev-shm-usage'],
  });
  const desktop = await auditViewport(browser, 'desktop', 1280, 800);
  const mobile = await auditViewport(browser, 'mobile', 390, 844);
  const allViolations = [
    ...desktop.violations.map(v => `[desktop 1280x800] ${v}`),
    ...mobile.violations.map(v => `[mobile 390x844] ${v}`),
  ];
  if (allViolations.length) {
    console.error(`FAIL (${allViolations.length} conformance violation(s)) on ${target}:`);
    for (const v of allViolations) console.error('  -', v);
    process.exitCode = 1;
  } else if ([desktop,mobile].some(view=>view.gallery||view.roots.some(r=>!r.active||r.render!=='lens'))) {
    console.warn(desktop.gallery||mobile.gallery?
      'UNVERIFIED. Use the dedicated gallery check for this scene.':
      'UNVERIFIED. Open the intended UI in verify-project.mjs and inspect its visible panes.');
    process.exitCode=2;
  } else {
    for (const {label,roots} of [desktop,mobile])
      console.log('OK.', label, roots.map(r => [r.id || r.index,r.version,r.style,r.engine,r.render].join('/')).join(', '));
  }
} finally {
  await browser?.close();
  close();
}
