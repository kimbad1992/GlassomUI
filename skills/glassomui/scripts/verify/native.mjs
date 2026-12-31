import {readdirSync, readFileSync, statSync} from 'node:fs';
import {basename, extname, join, relative} from 'node:path';

const IGNORE_DIRS = new Set(['build', '.gradle', '.idea', 'DerivedData', 'node_modules', '.git', 'test', 'androidTest', 'Tests', '.build', 'buildSrc', 'Pods']);
const SKILL_RUNTIME_FILES = new Set([
  'GlassOptics.java',
  'GlassomTokens.java',
  'GlassomScene.java',
  'GlassomComposeKit.kt',
  'GlassomUI.swift',
  'GlassomDew.swift',
  'GlassomScene.swift',
  'GlassomTokens.swift',
  'GlassomSwiftUIKit.swift',
]);

function walk(dir, out = []) {
  const st = statSync(dir);
  if (st.isFile()) {
    out.push(dir);
    return out;
  }
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) walk(join(dir, entry.name), out);
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (ext === '.kt' || ext === '.java' || ext === '.swift') out.push(join(dir, entry.name));
    }
  }
  return out;
}

// Keep line numbers for diagnostics but exclude strings, comments and
// imports. This is a source check, not proof that the app drew a frame.
function code(file) {
  return readFileSync(file, 'utf8').replace(
    /"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    text => text.replace(/[^\n]/g, ' ')).replace(/^\s*import[ \t]+[^;\n]*;?/gm,
    text => text.replace(/[^\n]/g, ' '));
}

export function auditNative(rootDir, requested='auto') {
  if (!['android','apple','auto'].includes(requested)) throw Error('Unknown platform');
  const files=walk(rootDir);
  const groups={android:files.filter(f=>/\.(kt|java)$/i.test(f)),apple:files.filter(f=>/\.swift$/i.test(f))};
  const platforms=requested==='auto'?Object.keys(groups).filter(k=>groups[k].length):[requested];
  if (!platforms.length)throw Error('No Android or Apple app source files');
  return platforms.map(platform=>inspect(rootDir,platform,groups[platform]));
}

function inspect(rootDir,platform,targetFiles) {
  const appFiles=targetFiles.filter(f=>!SKILL_RUNTIME_FILES.has(basename(f)));
  const violations=[],warnings=[];
  if(!appFiles.length)violations.push('No app source files outside the GlassomUI runtime.');
  let hasComponentRef=false,hasTokensRef=false,hasBackdrop=false,hasPane=false,hasEngineRef=false;
  const rel=f=>relative(rootDir,f)||basename(f);
  const sources=new Map(appFiles.map(file=>[file,code(file)]));
  for(const src of sources.values()){
    if(platform==='android'){
      hasBackdrop ||= /\bGlassomBackdrop\s*[({]/.test(src);
      hasComponentRef ||= /\bGlassom(?:Card|Sheet|Button|ChoicePill|IconButton|HeroBanner|PillNav|Slider|Switch|InputPill|QuickTile|Segment|Row|Badge|Meter|TopBar|RangeSlider)\s*[({]/.test(src);
      hasPane ||= /\b(?:glassomPane|GlassomCard|GlassomSheet|GlassomButton|GlassomIconButton|GlassomHeroBanner|GlassomPillNav|GlassomSlider|GlassomQuickTile|GlassomSegment|GlassomInputPill)\s*[({]/.test(src);
      // A Views host must at least bind its scene and draw with the optics instance.
      hasEngineRef ||= /\bGlassomScene\b/.test(src) && /\bGlassOptics\b/.test(src) &&
        /\.bindTo\s*\(/.test(src) && /\.draw(?:PrismSlider|PrismSwitch)?\s*\(/.test(src);
      if (/\b(GlassomTokens|LocalGlassomPalette|GlassomPalette)\s*[.(]/.test(src)) hasTokensRef=true;
    }else{
      hasComponentRef ||= /\bGlassom(?:PresetBackdrop|Button|ChoicePill|Row|Badge|Switch|Meter)\s*[({]/.test(src);
      hasEngineRef ||= /\.glassom(?:UI|Switch|Slider)\s*\(/.test(src);
      // A pane bends light only inside the container that prepares its backdrop.
      hasBackdrop ||= /\bGlassomBackdrop\s*[({]/.test(src);
      hasPane ||= /\.glassomPane\s*\(/.test(src);
      if (/\b(GlassomTokens|glassomPalette|glassomTheme)\b/.test(src)) hasTokensRef=true;
    }
  }

  // The official components use the palette internally. A gradient or a button alone
  // is not evidence of the underlying optical layer.
  const implicitTokens=!hasTokensRef && hasComponentRef;
  hasTokensRef ||= implicitTokens;
  hasEngineRef ||= hasBackdrop && hasPane;
  if (!hasEngineRef) {
    violations.push(platform === 'android'
      ? 'Missing GlassomUI optical engine — integrate GlassomBackdrop + GlassomComposeKit (or GlassOptics + GlassomScene) via `export.py android`.'
      : 'Missing GlassomUI Metal optics — integrate `GlassomBackdrop` + `.glassomPane(...)`, or `.glassomUI(...)`, via `export.py apple`.');
  }
  if (!hasTokensRef) {
    violations.push(platform === 'android'
      ? 'Missing GlassomTokens / LocalGlassomPalette — do not hand-code colors, radii, or touch sizes.'
      : 'Missing GlassomTokens / glassomPalette — do not hand-code colors, radii, or touch sizes.');
  }

  // Inspect app source files for fake glassmorphism & locked design-system violations
  const hardcodedHexes = new Set();

  for (const file of appFiles) {
    const lines = sources.get(file).split(/\r?\n/);
    const fileLabel = rel(file);
    const fullText = lines.join('\n');

    if (platform === 'android') {
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
        const ctx = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join(' ');

        // 1. Forbidden arbitrary linear/horizontal gradients on buttons, chips, or cards
        if (/\bBrush\.(linearGradient|horizontalGradient|verticalGradient)\s*\(/.test(line) &&
            !/(wallpaper|backdrop|backgroundScene|canvasBg)/i.test(ctx)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden Brush gradient on UI surface/button — GlassomUI CTA buttons use solid GlassomTokens/palette.progress (use GlassomButton or GlassomChoicePill).`);
        }

        // 2. Forbidden opaque white/near-white dialog or card fills that block liquid glass refraction
        if (/Color\s*\.\s*White\s*\.\s*copy\s*\(\s*alpha\s*=\s*(0?\.(8[5-9]|9\d*)|1(\.0*)?)f?\s*\)/.test(line) &&
            !/(activeBg|activeFg|thumb|knob|indicator|contentColor|color\s*=)/i.test(line)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden opaque white fill (${trimmed}) covers glass refraction — use GlassomCard or GlassomSheet (Role.DOCK).`);
        }
        if (/\.background\s*\(\s*Color\s*\.\s*White\s*[,)]/.test(line) &&
            !/(GlassomQuickTile|activeBg)/i.test(ctx)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden solid Color.White surface background — use GlassomCard / GlassomSheet instead.`);
        }

        // 3. Forbidden fake frosted white border rings
        if (/(BorderStroke|\.border)\s*\([^)]*Color\s*\.\s*White/i.test(line)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden white border ring (${trimmed}) — GlassOptics AGSL computes optical TIR rim highlights automatically.`);
        }

        // 4. Opaque system Dialog / ModalBottomSheet instead of translucent GlassomSheet
        if (/\b(AlertDialog|ModalBottomSheet|Dialog)\s*\(/.test(line) && !/GlassomSheet/.test(fullText)) {
          violations.push(`${fileLabel}:${i + 1} Opaque system ${line.match(/\b(AlertDialog|ModalBottomSheet|Dialog)\b/)[1]} blocks live GlassomBackdrop refraction — use GlassomSheet inside GlassomBackdrop.`);
        }

        // 5. Sub-44dp interactive touch targets (26..43dp chips/buttons/rows)
        const hMatch = line.match(/\.(height|size|heightIn|defaultMinSize)\s*\([^)]*(?:minHeight\s*=\s*)?\b(2[6-9]|3\d|4[0-3])(?:\.\d+)?\.dp/);
        if (hMatch && !/(Icon\s*\(|Image\s*\(|Spacer\s*\(|Box\s*\(\s*Modifier\.size\((2[0-4])\b|indicator|badge|thumb|knob)/i.test(ctx)) {
          if (/(clickable|Button|Chip|Tab|Filter|Choice|Pill|Segment|Row|Box|Surface|TextButton)/i.test(ctx)) {
            violations.push(`${fileLabel}:${i + 1} Interactive touch target (${hMatch[2]}dp) is below GlassomUI locked minimum 44dp (GlassomTokens.SpacingDp.TOUCH_MIN) — use GlassomButton / GlassomChoicePill / GlassomIconButton.`);
          }
        }

        // 6. Discourage raw Material Switch/Slider when official Prism crystal GlassomSwitch/GlassomSlider exist
        if (/\b(Switch|Slider)\s*\(/.test(line) && !/\bGlassom(Switch|Slider)\b/.test(line)) {
          warnings.push(`${fileLabel}:${i + 1} Raw Material ${line.match(/\b(Switch|Slider)\b/)[1]} found — prefer Prism crystal GlassomSwitch / GlassomSlider for the kit controls.`);
        }

        // 7. Track unmanaged hardcoded hex colors outside GlassomBrandSlots
        if (!/GlassomBrandSlots/.test(ctx)) {
          for (const m of line.matchAll(/Color\s*\(\s*0x[0-9A-Fa-f]{8}\s*\)/g)) {
            hardcodedHexes.add(m[0]);
          }
        }
      }
    } else {
      // Apple SwiftUI checks
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        if (trimmed.startsWith('//')) continue;
        const ctx = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join(' ');

        if (/\bLinearGradient\s*\(/.test(line) && /(Button|Chip|Pill|Card|Sheet)/i.test(ctx) && !/Backdrop/i.test(ctx)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden LinearGradient on button/card — use solid GlassomTokens palette.progress (GlassomButton / GlassomChoicePill).`);
        }
        if (/\.background\s*\(\s*(Color\.white|\.white)(\.opacity\s*\(\s*(0?\.(8[5-9]|9\d*)|1(\.0*)?)\s*\))?/.test(line)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden opaque white background covering glass — use .glassomUI(...) with GlassomTokens.`);
        }
        if (/\.stroke\s*\(\s*(Color\.white|\.white)/.test(line)) {
          violations.push(`${fileLabel}:${i + 1} Forbidden fake white stroke ring — GlassomUI.metal renders optical TIR rim highlights automatically.`);
        }
        const fMatch = line.match(/\.frame\s*\([^)]*(?:minHeight|height)\s*:\s*(2[6-9]|3\d|4[0-3])(?:\.\d+)?\b/);
        if (fMatch && /(Button|onTapGesture|Chip|Pill|Tab)/i.test(ctx)) {
          violations.push(`${fileLabel}:${i + 1} Interactive touch target (${fMatch[1]}pt) is below GlassomUI minimum 44pt (GlassomTokens.Spacing.touchMin).`);
        }
      }
    }
  }

  if (hardcodedHexes.size > 4) {
    warnings.push(`Found ${hardcodedHexes.size} hardcoded Color(0x...) literals outside GlassomBrandSlots; prefer LocalGlassomPalette / GlassomTokens for cross-app visual unity.`);
  }
  return {status:violations.length?'fail':'pass', platform, files:targetFiles.length,
    appFiles:appFiles.length, hasComponentRef, hasEngineRef, hasTokensRef, implicitTokens, violations, warnings};
}
