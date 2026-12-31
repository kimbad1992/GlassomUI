# 웹에서 시작하기 (GlassomUI 4.3.0 디자인 시스템)

[디자인 시스템 카탈로그](../assets/catalog/index.html)에서 모든 공식 토큰과 `.xg-*` 컴포넌트를 실시간으로 확인할 수 있고, [독립 앱 예제](../assets/demo/index.html)는 홈·할 일·빛 실험·설정·풍경 화면을 포함한다. [웹 번들](../assets/web/)은 외부 패키지와 네트워크 없이 동작한다.

## 실행 및 파일 선택

`KIT`에 `SKILL.md`가 있는 폴더의 절대 경로를 지정한다. 작업 폴더에서 Python 3.9 이상으로 실행한다. 대상 파일이나 기존 프로젝트의 폴더를 덮어쓰지 않는다.

```sh
python3 "$KIT/scripts/export.py" project ./my-app --style tactile
python3 "$KIT/scripts/export.py" project ./house --preset home --style dew
python3 "$KIT/scripts/export.py" project ./wave --preset tactile-wave
python3 "$KIT/scripts/export.py" web ./existing-kit --style dew
python3 "$KIT/scripts/export.py" catalog ./GlassomUI-Catalog.html
python3 "$KIT/scripts/export.py" demo ./glassomui-demo.html
python3 "$KIT/scripts/export.py" prism ./GlassomUI-Prism.html
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Tactile.html
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Gallery.html --view gallery
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Scroll.html --view scroll
python3 "$KIT/scripts/export.py" catalog ./Tactile-Catalog.html --style tactile
python3 "$KIT/scripts/export.py" templates ./glass-example
python3 "$KIT/scripts/export.py" web ./glass-example/glass
python3 "$KIT/scripts/export.py" fonts ./glass-example/fonts
```

`--preset` 없이 `project`를 실행하면 여울로 시작한다. `index.html`에서 풍경을 바꿔 가며 세 가지 스타일과 불투명도를 비교할 수 있다. 화면 설정에서 스타일, 엔진과 마운트된 상태를 읽고 네 개의 앱 템플릿을 연다. 공용 키트는 `glass/`에 있다. 글꼴·영상·3D 갤러리는 이 앱에 필요하지 않다.

### 시연을 편집할 때

- `project house --preset home --style dew`는 ‘우리 집’의 마크업, `demo.css`, `demo.js`, Pretendard와 라이선스, 도시·설산·숲 사진, `glass/`를 함께 내보낸다. 다크 테마, 도시, 지정한 재질과 불투명도 22%로 시작하고 초기화하면 처음 설정으로 돌아간다. 비교 이미지의 50%는 별도 상태다.
- `project app --preset minimal` 또는 `--preset dashboard`는 선택한 화면을 `index.html`로 만들고 공용 키트를 넣는다. 기본 여울 프로젝트의 네 가지 예제는 메모리 안의 예시 데이터를 사용한다. 실제 앱에서는 저장과 라우팅을 앱에 연결한다.
- `tactile-wave`, `tactile-gallery`, `tactile-scroll`은 각각 모듈, 3D 벽, 스크롤에서 시작한다. Tactile 전용이며 `tactile --source --view modules|gallery|scroll`과 같은 소스를 쓴다. `--view`와 `--source`는 `tactile` 명령에만 사용한다.
- 편집본은 `python3 -m http.server 8000 --bind 127.0.0.1 --directory house`로 해당 폴더만 연다. `file:`에서 사진이 차단되어 단색 배경이 나올 수 있다. 오프라인 배포용 단일 HTML에는 필요한 파일이 내장된다.
- `node "$KIT/scripts/check-presets.mjs" comparison`으로 ‘우리 집’의 단일 HTML과 편집본을 비교한다. 동일한 장면을 검증하려면 배경과 크롭, 글꼴 로드, 반응형 배치, 초기 상태, 전용 CSS와 JS, 마감, 뷰포트와 DPR까지 맞춘다.

| 대상 | `--style prism\|dew\|tactile`의 효과 |
| --- | --- |
| `web` | 브라우저 스크립트와 ES 모듈이 공유하는 기본값을 정한다. CSS·토큰과 나머지 파일은 동일하다. |
| `templates` | 네 화면의 `mount` 호출에 명시한다. 생략하면 연결한 웹 번들의 기본값을 따른다. |
| `project` | 선택한 웹 번들과 템플릿을 함께 만든다. 메인 화면은 번들의 기본값을 직접 사용한다. |
| `demo`, `catalog`, `gallery` | HTML의 첫 스타일을 정한다. `gallery`는 STILL 사진 예제다. |
| `prism`, `tactile` | 각각 전용 실험 화면이다. 다른 스타일은 거절한다. 3D 영상은 `tactile --view gallery`에서 연다. |

`export.py web`은 아래 파일을 복사한다.
- 권장 통합 번들 `glassomui-all.css`에는 토큰, 광학 엔진, 공식 컴포넌트 키트와 세 스타일이 들어 있다.
- 분리해서 쓰면 `glassomui-tokens.css`, `glassomui.css`, `glassomui-kit.css`, `glassomui-dew.css`, `glassomui-tactile.css` 순서로 읽는다. Dew와 Tactile 중 사용하지 않는 스타일의 CSS는 생략할 수 있다.
- `glassomui.js` (WebGL 2 · Canvas 2D 렌더러), `glassomui-icons.svg` (24종 공식 SVG 스프라이트), `glassomui-tailwind.preset.js` (Tailwind 토큰 프리셋)
- ES 모듈 `glassomui.mjs`, 타입 선언 `glassomui.d.mts`, 패키지 설정 `package.json`

`glassomui-all.css`와 렌더러는 공용 스타일과 광학 효과를 제공한다. 기존 DOM에 판과 조작부를 지정하고 마운트해야 한다. 시연 고유의 화면 배치와 동작은 위 프리셋에서 가져온다. 아래를 `./glass-example/index.html`에 저장하거나 `./glass-example/dashboard.html`을 그대로 출발점으로 삼는다.

```html
<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>책장</title>
<link rel="stylesheet" href="./fonts/pretendard.css">
<link rel="stylesheet" href="./glass/glassomui-all.css">
<body style="margin:0;background:var(--xg-backdrop)">
<main id="shelf" class="xg-shell">
  <div class="xg-container xg-stack" style="max-width:460px;margin-top:8vh">
    <article class="xg-card xg-stack xg-stack--sm" data-xg-pane>
      <h1>책장</h1>
      <div class="xg-segment" role="group" data-xg-tabs aria-label="책 분류">
        <button type="button" data-xg-action aria-pressed="true">읽는 중</button>
        <button type="button" data-xg-action aria-pressed="false">완독</button>
      </div>
      <p id="result" aria-live="polite">읽는 중 3권</p>
      <div class="xg-opacity-bar">
        <label for="veil">유리 불투명도</label>
        <span data-xg-opacity><input id="veil" type="range" min="0" max="100" value="50"></span>
        <output for="veil" data-xg-output aria-hidden="true">50%</output>
      </div>
    </article>
  </div>
</main>
<script src="./glass/glassomui.js"></script>
<script>
  const root = document.querySelector('#shelf');
  const ui = GlassomUI.mount(root, {theme: 'dark', opacity: 50, background: 'azure'});
  const buttons = [...root.querySelectorAll('[data-xg-tabs] > button')];
  buttons.forEach((button, index) => {
    button.onclick = () => {
      for (const peer of buttons) peer.setAttribute('aria-pressed', String(peer === button));
      root.querySelector('#result').textContent = ['읽는 중 3권', '완독 8권'][index];
    };
  });
</script>
</body>
</html>
```

### 유리 스타일 고르기

명령행의 스타일 이름은 대소문자를 구분하지 않는다. 웹 API에는 소문자를 전달한다. 선택 우선순위는 현재 루트의 `update`·`transition`, 최초 `mount` 옵션, 내보낸 기본값, `prism` 순이다. 스타일이 빠진 업데이트는 현재 값을 유지한다. `theme`은 밝기만 바꾼다.

기존 앱에서는 요청한 스타일이 있으면 해당 화면을 마운트하는 코드와 저장된 설정을 읽는 경로를 함께 확인한다. 새 파일을 기존 번들 위에 덮어쓰지 않는다. 예를 들어 ES 모듈을 쓰는 앱에서 다음과 같이 연결한다.

```js
import {mount} from './glass/glassomui.mjs';
// 같은 내보내기의 glassomui-all.css를 호스트에서 한 번 읽는다.
const ui = mount(document.querySelector('#app'), {style:'tactile', theme:'auto'});
console.log(ui.requestedStyle, ui.style, ui.engine); // 예: tactile tactile webgl2
// 설정 변경 시 ui.update({style: value}), 컴포넌트 해제 시 ui.destroy()
```

루트의 `data-xg-requested-style`은 앱이 요청한 값이다. `data-xg-style`은 적용된 재질이고 `data-xg-engine`은 엔진이다. 강제 색상 또는 투명도 줄이기에서 `data-xg-render="solid"`이면 굴절을 표시하지 않는다. 캔버스가 없으면 `basic`으로 표시한다. WebGL 셰이더 오류로 재질이 변경되면 `xg-error`와 실제 속성을 확인한다.

![같은 도시 사진 위에서 불투명도를 50%로 맞춘 Prism, Dew, Tactile 카드와 조작부](images/styles.webp)

| | Prism (기본) | Dew | Tactile |
| --- | --- | --- | --- |
| 굴절 | 안쪽까지 볼록하게 휘고 주변의 빛이 테두리를 타고 흐른다 | 가운데는 평평하고 가장자리에서만 배경을 접는다. 색 번짐이 없다 | 포인터의 이동과 누른 위치에 따라 배경이 물결친다 |
| 흐림 | 배경이 맑게 비친다 | 기본값에서는 배경의 색만 남을 만큼 크게 흐리다 | 불투명도를 올리면 배경이 부드러워지고 잉크색 또는 종이색이 짙어진다 |
| 손잡이 | 크리스털 | 흰색. 누르거나 움직이는 동안에만 유리가 된다 | 볼록한 크리스털과 슬라이더의 손잡이 홈 |
| 하단 메뉴 | 배경만 굴절시킨다 | 아래로 스크롤되는 내용까지 비춘다 | 배경을 굴절시키고 탭을 누르면 짧은 반사광이 번진다 |
| 그리는 곳 | WebGL 2, Canvas 2D, Android, Apple, GLSL | WebGL 2, Android, Apple | WebGL 2, Android, 정적 Canvas 2D |

```js
const ui = GlassomUI.mount(root, {style: 'dew'});
ui.transition({style: 'prism'}, button); // 누른 곳에서부터 바뀐다
ui.update({style: 'tactile'});               // 곧바로 바꾼다
```

- 같은 숫자라도 스타일별 진하기가 다르다. 불투명도 없이 스타일만 바꾸면 그 스타일에서 마지막으로 쓴 값으로 돌아가고, 처음이면 50이다. 앱이 설정을 저장한다면 스타일마다 따로 저장한다.
- `ui.style`은 지금 그리는 스타일이다. `ui.motion`과 `ui.contrast`는 시스템 설정을 반영한다. 고대비에서는 Tactile 파동이 꺼지므로 `ui.motion`만으로 판정하지 않는다. WebGL 2를 쓸 수 없으면 `dew`를 골라도 `prism`이다. 선택 버튼은 이 값에 맞춰 표시한다.
- 앱의 CSS를 스타일에 맞춰 달리하려면 루트의 `data-xg-style`을 읽는다. 하단 메뉴는 Dew에서 내용의 너비에 맞춰 좁아진다.
- Dew의 하단 메뉴와 떠 있는 판은 브라우저의 배경 필터를 쓴다. Chromium에서는 굴절까지 하고, Safari를 비롯한 다른 브라우저에서는 흐림과 톤만 입힌다. 모달과 `.xg-sheet`는 Prism처럼 배경만 비춘다.
- 스타일은 루트마다 하나다. 한 페이지의 루트끼리는 다를 수 있다.
- [Tactile 시안](tactile.md)의 강조 판에는 `data-xg-finish="spectrum"`, 반사광 위주 사진에는 `data-xg-finish="clear"`를 붙인다. 나머지 판은 `soft`가 기본이다. `motion: false` 또는 `contrast: true`일 때도 클릭과 키보드 입력은 평소대로 처리한다.
- 사진과 영상을 같은 곡면에 굴절시키는 예제는 [3D 갤러리](tactile.md#3d-갤러리)를 참고한다. `glass-wall.js`와 반복 영상은 전용 시안에서만 사용한다. 웹 키트의 `background`에 영상 요소를 직접 넘기는 기능은 제공하지 않는다.

- 웹의 Dew는 노출된 곡선에서 한 픽셀이 덮는 그림자 양을 계산한다. 모서리를 매끄럽게 하려고 카드 전체를 흐리거나 배율·반경·테두리 두께를 조정하지 않는다. 배경 필터가 이미 덮는 모서리에는 중복 적용하지 않는다.

### ES 모듈, React, Vue, TypeScript

브라우저에서는 HTTP(S)로 열고 HTML의 `<link rel="stylesheet" href="./glass/glassomui-all.css">`는 유지한다. 기존 전역 스크립트와 ES 모듈 중 한 방식만 선택한다. `glassomui.mjs`가 같은 폴더의 `glassomui.js`를 불러온다. 번들러를 사용한다면 CSS를 앱의 진입점에서 한 번 가져와도 된다. `package.json`까지 복사해 최적화 빌드에서 렌더러 초기화가 제거되지 않도록 한다.

```js
import {mount} from './glass/glassomui.mjs';

const panel = document.querySelector('#panel');
const ui = mount(panel, {local: true, style: 'dew'});
ui.update({opacity: 50});
// 패널을 제거할 때 ui.destroy() 호출
```

서버에서 모듈을 가져올 수 있다. `mount()`는 클라이언트의 연결된 HTML 요소를 받는다. `local: true`에는 실제 크기가 있는 컨테이너를 사용한다. TypeScript는 `GlassomOptions`, `GlassomUpdate`, `GlassomInstance` 등을 `import type`으로 가져온다.

**React**에서는 설정을 한 번 읽어 마운트하고 이후 변경을 전달한다. `material`은 HTML의 `style` 속성과 구분하기 위한 컴포넌트 속성이다. `undefined`인 값은 보내지 않는다. 첫 렌더 전에 복원한 사용자 설정을 우선하고, 지정하지 않은 재질은 내보내기 기본값을 따른다.

```jsx
'use client';
import {useEffect, useRef} from 'react';
import {mount} from './glass/glassomui.mjs';

function options(style, theme, opacity, background) {
  return Object.fromEntries(Object.entries({style, theme, opacity, background})
    .filter(([, value]) => value !== undefined));
}

export function GlassScreen({children, material, theme, opacity, background, finish = 'soft'}) {
  const node = useRef(null);
  const glass = useRef(null);
  const initial = useRef(options(material, theme, opacity, background));
  useEffect(() => {
    const ui = mount(node.current, initial.current);
    glass.current = ui;
    return () => { ui.destroy(); glass.current = null; };
  }, []);
  useEffect(() => {
    glass.current?.update(options(material, theme, opacity, background));
  }, [material, theme, opacity, background]);
  return <main ref={node} className="xg-shell" data-xg-scroll="viewport">
    <article className="xg-card" data-xg-pane="" data-xg-finish={finish}>{children}</article>
  </main>;
}
```

**Vue 3**에서는 마운트된 인스턴스에 변경을 전달하고 루트를 제거하기 전에 정리한다.

```vue
<script setup>
import {ref, onMounted, onBeforeUnmount, watch} from 'vue';
import {mount} from './glass/glassomui.mjs';
const props = defineProps({
  material: String, theme: String, opacity: Number, background: null,
  finish: {type: String, default: 'soft'}
});
const node = ref(null);
let ui;
function options() {
  const {material: style, theme, opacity, background} = props;
  return Object.fromEntries(Object.entries({style, theme, opacity, background})
    .filter(([, value]) => value !== undefined));
}
onMounted(() => { ui = mount(node.value, options()); });
watch(options, patch => ui?.update(patch), {flush: 'post'});
onBeforeUnmount(() => ui?.destroy());
</script>
<template>
  <main ref="node" class="xg-shell" data-xg-scroll="viewport">
    <article class="xg-card" data-xg-pane :data-xg-finish="finish"><slot /></article>
  </main>
</template>
```

두 예제 모두 대표 사진에는 `material="tactile"`, `finish="spectrum"`과 디코딩한 사진 객체를 전달한다. 불투명도 22는 숫자로 전달한다. 선택한 스타일의 마지막 값을 앱이 저장한다면 해당 스타일의 값만 복원한다. `opacity`를 생략하면 엔진이 스타일별 값을 기억한다. 같은 캔버스 안에서만 픽셀이 바뀌면 아래처럼 그리기 직후 `invalidate()`를 호출한다.

목록의 키, 클릭, 라우팅과 상태는 앱에서 관리한다. 렌더러가 넣은 캔버스와 장식 노드를 프레임워크의 반복 렌더링으로 지우지 않는다. Strict Mode 재마운트 후에도 루트마다 활성 캔버스가 한 개이고, 해제 후 생성 노드와 관찰자가 남지 않는지 확인한다. [실제 적용 프로젝트 검사](verification.md)에서 번들 파일, 모든 루트, 입력과 화면을 함께 검증한다.

### 브랜드 슬롯 커스터마이징 (허용 범위)
유리 질감·반경·패딩·타이포 스케일은 잠그고, 브랜드 포인트가 필요할 때만 `:root` 또는 마운트 루트에 아래 변수만 지정한다:
```css
:root {
  --xg-brand-accent: #5b21b6;
  --xg-brand-accent-dark: #e2c4ff;
  --xg-brand-progress: #7c3aed;
  --xg-brand-progress-dark: #c084fc;
}
```
브랜드 슬롯을 바꾸면 강조 버튼(`.xg-btn--primary`), 진행선(`.xg-meter`, `.xg-spark`, 슬라이더), 활성 스위치(`[data-xg-switch][aria-checked=true]`), 활성 빠른 제어 타일, 활성 탭 텍스트가 일괄 연동된다.

### 구형 Android WebView

WebView가 `@layer` 규칙 전체를 무시하면 `--xg-ds-version`이 비고 스위치가 사라지거나 캔버스가 화면보다 크게 확장될 수 있다. 브라우저 버전과 실제 계산 스타일을 함께 확인한다. 업데이트가 어려운 내장 WebView에서만 아래 보조 파일을 선택한다.

```sh
node "$KIT/scripts/webview-css.mjs" ./glass-example/glass
```

이 명령은 현재 스킬에서 내보낸 통합 CSS와 JS를 대조한 뒤 `glassomui-webview.css`를 새로 만든다. 통합 CSS 바로 뒤, 앱 CSS 앞에 아래 링크를 한 줄 추가한다.

```html
<link rel="stylesheet" href="./glass/glassomui-webview.css">
```

`revert-layer`를 지원하지 않는 환경에서 토큰, 광학, 키트, Dew, Tactile 순으로 계층을 풀어 적용한다. 개별 이동 속성이 없으면 스위치의 이동과 확대를 분리한다. WebView 91에서 카드 세 개와 스위치를 시험했다. 구형 브라우저에서는 계층 우선순위, `color-mix()`, 브랜드 색, 시트와 사용자 CSS에 따라 차이가 생길 수 있다. 실제 호스트에서 글자와 조작부, 양쪽 테마를 캡처해 확인한다. 이 파일은 WebGL 2나 누락된 자바스크립트 API를 제공하지 않는다. 최신 브라우저와 일반 번들에는 추가할 필요가 없다.

### Tailwind CSS 연동 시 `@layer` 순서 규칙
`glassomui-all.css`를 한 번만 로드한다. Tailwind의 Preflight가 키트를 덮어쓰지 않도록 Tailwind와 GlassomUI를 불러오기 전에 계층 순서를 선언한다.

```css
@layer theme, base, glassomui.tokens, glassomui.optics, glassomui.kit, glassomui.dew, glassomui.tactile, components, utilities;
```

Tailwind v3는 기본적으로 레이어가 없는 Preflight를 출력하므로, `tailwind.config.js`에 `presets: [require('./glass/glassomui-tailwind.preset.js')]`와 `corePlugins: { preflight: false }`를 두거나 `@tailwind base`를 `@layer base { ... }`로 감싼다.

Tailwind 4에서 새 진입 CSS를 만들 때는 위 선언 다음에 필요한 모듈과 프리셋을 가져온다. 아래 예시는 Preflight를 추가하지 않는다. 이미 앱에서 테마와 유틸리티를 가져온다면 `@config` 또는 기존 설정의 `presets`에 키트를 한 번만 연결한다.

```css
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);
@config "./glass/glassomui-tailwind.preset.js";
```

GlassomUI의 CSS 변수는 키트 스타일시트를 통해 제공된다. 프리셋은 그 변수를 읽는 유틸리티를 만든다. 빌드 후 `font-xg`, `text-xg-ink`, `rounded-xg-card`, `p-xg-pad`, `shadow-xg-float`, `max-w-xg-shell`처럼 실제 사용한 클래스의 생성 여부를 확인한다. 기존 판에 유틸리티를 일괄 추가하면 원래 스타일을 덮어쓸 수 있다.

### 모달 시트 & 초기 사진 배경 연결 패턴
- `<dialog class="xg-sheet" data-xg-float>`는 마운트 루트(`#app`)의 직계 자식으로 두고 `sheet.showModal()` / `sheet.close()` 직후 `ui.refresh()`로 다음 프레임에 좌표를 갱신한다. `3.5`부터 `.xg-sheet`와 `[data-xg-layer="frosted"]`는 WebGL 2의 기존 `SOFT` 밉맵(`lod 2.15`)을 재사용해 추가 GPU 패스 없이 자동으로 Layer 2 최상단 겹침 프로스티드(`+22%` 불투명도 · `9.5px` 서리)로 승격된다. 시트 내부의 닫기 버튼·불투명도 바에는 `data-xg-pane`을 중복 지정하지 않는다.
- 초기 사진 배경은 먼저 `GlassomUI.mount(root, {theme: 'dark', opacity: 22, background: 'azure'})`로 즉시 마운트한 뒤 `photo.decode().then(() => ui.update({background: photo}))`로 교체한다(네트워크/로컬 로딩 지연을 차단하지 않음).
- `node "$KIT/scripts/check-ui.mjs" <page.html>`는 로컬 HTML 경로를 자동으로 임시 `http://127.0.0.1` 서버로 열어 검증하므로, 로컬 이미지 배경과 외부 `glassomui-icons.svg` 참조도 `file://` CORS 제약 없이 그대로 검사된다.

이것은 파일 한 장으로 따라 할 수 있는 예시다. 콘텐츠 보안 정책이 인라인 코드를 제한하는 사이트는 CSS와 초기화 코드를 각자의 정적 파일로 옮긴다. WebGL 2를 쓸 수 없는 브라우저에서는 재질의 변위 이미지에 `data:` 이미지 허용이 필요하다. 사진 선택 기능은 `blob:` 이미지, 예제의 내장 글꼴은 `data:` 글꼴을 쓴다. 사이트 정책을 일괄 완화하지 않는다.

## Prism으로 곡률과 동작 비교하기

`GlassomUI-Prism.html`은 별도 서버나 외부 스크립트 없이 열 수 있다. 처음에는 모서리가 둥근 유리판을 보여 준다. 주소 끝에 `#capsule`, `#circle` 또는 `#home`을 붙여 다른 장면을 바로 연다. 손잡이에서 방향키와 Home을 쓰거나 유리를 끌어 위치를 바꾼다. 화면 탭의 불투명도와 사진 선택으로 같은 모양을 다른 배경에서 시험한다. 내 사진과 조작 상태는 현재 페이지 안에서만 다룬다.

[Prism 시안 소스](../assets/prism/)는 일식 전환, 4도형 곡률 비교, 위치 고정, 윤곽선 추적 TIR 테두리 전도, 가장자리(`d = 0`)까지 균일한 불투명도와 색수차 분리 시험을 위한 독립 예제다. 앱에 붙일 파일은 `export.py web`으로 내보낸다. `GlassomUI.mount`가 호스트의 레이아웃과 배경에 같은 4도형 주 광선과 광도파관 규칙을 적용한다. 밝은 테마에서도 배경이 탁하게 흐려지지 않도록 `SOFT 2.35px`의 절제된 흐림 곡선을 쓰며 무채색 선의 과도한 색 분리를 제한한다.

## 사진 위의 유리

[STILL](../assets/gallery/index.html)은 유리를 끌고 눌러 모양을 바꾸는 반응형 갤러리다. 키보드로 초점을 맞추고 방향키로 이동한다. Shift를 함께 누르면 네 배씩 움직인다. Enter나 스페이스바로 모양을 바꾼다. 불투명도는 사진 속 윤곽이 잘 보이도록 28%에서 시작한다.

```sh
python3 "$KIT/scripts/export.py" gallery ./STILL.html
python3 "$KIT/scripts/export.py" gallery ./STILL-photos.html --photos ./photos
```

첫 명령은 [기본 사진](design.md#배경-사진) 세 장을 가로 4096픽셀 WebP로 담는다. **내 사진**은 현재 탭에서만 유지된다. 두 번째 명령은 `mountain.jpg`, `city.jpg`, `forest.jpg` 세 파일의 원본과 메타데이터를 HTML에 포함한다. 배포할 때는 공유할 수 있는 자료만 쓴다. 릴리스와 같은 원본이면 파일의 SHA-256을 대조해 촬영자와 링크를 붙인다. 다른 원본의 출처는 배포자가 표시한다.

## 연결 규약

| 표시할 요소 | 연결 방법 |
| --- | --- |
| 카드 | `data-xg-pane`과 동일한 네 모서리 반경. 캡슐은 `data-xg-pane="pill"`, 정사각 원은 `data-xg-pane="circle"`. 판에 별도 불투명 배경을 덮으면 굴절이 가려진다. 글자가 많은 판의 명암 보정을 더 진하게 하려면 `--xg-shade`에 0~1의 최소 농도를 준다. |
| 하단 메뉴, 모달 | `data-xg-float` 또는 `data-xg-float="pill"`. 평소 위치를 CSS로 정하고 콘텐츠만 스크롤하게 한다. `dialog`의 바깥 레이어는 `overflow:clip`, 내부 본문은 `overflow:auto`가 적합하다. |
| 선택 렌즈 | `data-xg-tabs`의 직계 자식 하나에 `aria-current="page"`, `aria-pressed="true"` 또는 `aria-selected="true"`를 둔다. 실제 선택, URL, 방향키, 패널 교체는 앱이 처리한다. 렌즈는 상태를 읽기만 한다. WebGL 2에서는 라이브러리의 배경과 유리만 굴절시킨다. 렌즈 뒤에 앱이 따로 그린 그림은 휘지 않는다. |
| 스위치 | `<button type="button" data-xg-switch role="switch" aria-checked="false" aria-label="알림"></button>`. 앱의 성공한 상태에 맞춰 `aria-checked`를 갱신한다. 긴 이름은 외부에 두고 `aria-labelledby`로 연결한다. |
| 불투명도 | `data-xg-opacity`의 직계 자식으로 0~100, 간격 1인 입력 하나. `data-xg-output`을 백분율에 붙인다. 같은 루트의 모든 입력이 동기화된다. 설정은 앱이 저장한다. |
| 강조 | `data-xg-action`을 누르는 요소 자체에 붙인다. `::after`가 비어 있어야 한다. 콘텐츠를 별도 포인터 영역으로 만들지 않는다. |

`GlassomUI.mount(root, options)`는 연결된 HTML 요소마다 한 번 호출한다. 기본 내보내기의 값은 `{style:'prism', opacity:50, theme:'auto', background:'azure', motion:true, contrast:false, local:false}`다. `style`은 `prism`, `dew`, `tactile` 중 하나이며 `theme`은 `auto`, `light`, `dark` 중 하나다. `local`은 마운트할 때만 정한다.

- `ui.update({opacity:35})`는 다음 프레임을 예약한다. `ui.transition({theme:'light'}, button)`은 버튼이나 포인터 위치에서 새 배경을 펼친다. 밝기만 바꿀 때는 `theme`만 전달한다. `background`를 다시 넘기면 배경이 바뀐 것으로 처리해 준비된 장면을 폐기한다. 중간에 스크롤하거나 다시 전환하면 이전 화면을 정리한다.
- `ui.refresh()`는 다음 프레임에 DOM과 좌표를 다시 읽는다. 글자만 있는 판, 손잡이, 외부·내부 스크롤, DOM 스타일 변경, CSS 전환과 애니메이션은 자동으로 추적한다. `Element.animate()`를 직접 시작하거나 스타일시트를 교체했을 때는 `refresh()`를 한 번 호출한다. 별도 타이머로 글자를 뒤따라 옮기거나 매 프레임 전체를 다시 등록하지 않는다.
- `ui.render()`는 즉시 그린다. 앱이 같은 콜백 안에서 좌표를 직접 바꾸고 캔버스를 복사해야 한다면 스타일 변경을 마친 직후에 한 번 호출한다. 표시 후의 WebGL 버퍼는 비어 있을 수 있다.
- `ui.invalidate()`는 원본 사진, 캔버스 또는 그리기 콜백의 콘텐츠가 바뀌었을 때 쓴다. 정지 배경은 다시 그릴 필요가 없다. 위치만 바뀌면 배경을 다시 준비할 필요가 없다.
- `ui.style`은 지금 그리는 스타일, `ui.opacity`는 현재 값, `ui.engine`은 `webgl2`, `canvas2d` 또는 `basic`, `ui.motion`은 시스템 설정을 반영한 동작 허용 여부다. 최종 표시 상태는 루트의 `data-xg-render`에서 `lens` 또는 `solid`로 구분한다.
- `ui.destroy()`는 이벤트와 관찰자, 생성 레이어, 전환, 공유 필터 참조와 렌더링 자원을 정리한다. 마운트한 컴포넌트가 해제될 때 부른다. 기존 애플리케이션의 데이터와 이벤트는 호스트가 관리한다.

### 유리판과 글자를 함께 움직이기

문구, 아이콘, 조작부를 이동할 판 안에 두고 판이나 공통 부모의 위치를 한 번만 바꾼다. 프레임워크가 레이아웃을 마친 뒤 CSS를 바꾸면 기본 감지가 작동한다. 여러 판을 스크립트로 옮길 때는 한 콜백 안에서 좌표를 모두 쓰고, 그 자리에서 결과가 필요할 때만 마지막에 `ui.render()`를 호출한다.

Chrome의 Canvas 2D 대체 경로에서 스위치 손잡이에 SVG 배경 필터가 적용될 수 있다. 위치가 정해진 화면은 초기 좌표를 지정한 뒤 마운트한다. 드래그는 가능한 경우 기준 위치를 고정하고 공통 판에 `translate`를 적용한다. 마운트 후 `left`와 `top`을 바꾸면 같은 위치에 새로 마운트했을 때와 손잡이의 서브픽셀 처리가 달라질 수 있다. `translate`도 소수 배율에서는 복귀 직후의 픽셀을 확인한다. 기존 앱은 먼저 동일한 위치와 조작 순서로 비교하고 차이가 있으면 원본에서도 재현되는지 확인한다.

`Element.animate()`는 DOM 속성을 바꾸지 않고 시작할 수 있다. 시작·재생 재개나 외부에서 키프레임을 바꾼 직후 해당 루트에 `ui.refresh()`를 호출한다. 보간 중인 위치를 프레임마다 다시 지정할 필요가 없다.

```js
const slide = card.animate(keyframes, timing);
ui.refresh();
// 앱에서 일시정지한 동작을 다시 시작할 때
function resume() {
  slide.play();
  ui.refresh();
}
```

일부 브라우저는 `transform`, `translate`, `rotate`, `scale`을 별도 스레드에서 먼저 표시한다. 엔진은 지원되는 문서 시간축의 이동에 한해 판과 전경이 같은 화면에서 갱신되게 한다. 앱의 키프레임과 실행 시간은 그대로다. 메인 스레드가 바쁘면 둘이 함께 멈출 수 있다. 스크롤 시간축, 다른 문서, 부분적으로만 지원하는 WebView와 실제 기기는 별도 확인한다. [프로젝트 검사](verification.md)로 제출 좌표를 확인한다. 각 이동 단계가 고정된 드래그는 [합성 화면 검사](verification.md#드래그-중-합성-화면)로 전경과 곡선이 같이 움직이는지 대조한다. 연속 애니메이션은 실시간 화면에서 급반전·취소·재시작·카드 제거까지 확인한다.

## 실제 사진과 필터 연결

`background`는 CSS의 `background-image`, DOM 위의 `filter`나 앞에 겹쳐 둔 `<img>`를 읽지 않는다. 배경과 전경을 분리해 앱이 실제로 표시하는 장면을 넘긴다. 먼저 작은 기본 배경을 표시하고, 사용자가 사진을 빠르게 바꿀 때는 마지막 요청만 반영한다.

```js
// 루트 하나당 하나씩 만든다. background에 URL 문자열을 직접 넣지 않는다.
function photoLoader(ui, onError) {
  let revision = 0;
  return {
    async select(url) {
      const ticket = ++revision;
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = url;
      try {
        await image.decode();
        if (ticket === revision) ui.update({background: image});
      } catch (error) {
        if (ticket === revision) onError(error);
      }
    },
    cancel() { revision++; }
  };
}
```

해제 직전에 `cancel()`을 호출한다. 오류가 나면 이전 배경을 유지하고 사용자에게 알린다. 필터가 있는 앱은 필터·크롭 결과를 같은 출처의 캔버스에 그리고 처음에 `ui.update({background: filteredCanvas})`를 호출한다. 같은 캔버스를 다시 그린 뒤에는 `ui.invalidate()`를 호출한다. 강조 카드에 `data-xg-pane data-xg-finish="spectrum"`을 붙이고, 덮는 불투명 배경과 두 번째 필터를 제거한다. 카드 내용 자체가 사진이면 강제 색상이나 단색 대체 모드에서도 원본과 대체 텍스트를 볼 수 있게 한다.

### 배경 연결

```js
// 같은 출처의 사진을 쓰는 예
const photo = new Image();
photo.src = '/assets/skyline.webp';
await photo.decode();
ui.transition({background:photo}, document.querySelector('#choosePhoto'));

// 호스트가 그리는 장면을 공유하는 예
ui.update({
  background(g, width, height, light) {
    g.fillStyle = light ? '#e9f3ff' : '#10254c';
    g.fillRect(0, 0, width, height);
    g.drawImage(sceneCanvas, 0, 0, width, height);
  }
});
// 원본을 새로 그린 직후에만 호출
ui.invalidate();
```

라이트 테마에서 유리 밖의 사진은 원래 명암을 유지한다. 유리판은 짙은 그늘을 먼저 밝히고 선택한 스타일의 굴절과 불투명도를 적용한다. 키트는 `data-xg-background="photo"`인 루트에서 사진 위에 직접 놓이는 제목과 빠른 제어에 그림자를 준다. 별도로 만든 글자는 어두운 숲과 밝은 하늘 위에서 각각 점검한다.

사진과 캔버스는 중앙에 맞춰 채운다. `HTMLImageElement`, `HTMLCanvasElement`, `ImageBitmap`을 받을 수 있다. 다른 출처의 영상은 정식으로 교차 출처 읽기가 허용되는 경우에만 연결한다. 오류가 나면 기존 배경을 유지하거나 `ui.update({background:'graphite'})`로 복원한다. 루트의 `xg-error` 이벤트에서 그리기 오류를 확인할 수 있다. 콜백은 CSS 픽셀을 사용하며 비동기 처리를 끝낸 뒤 동기적으로 그린다.

고정 UI 전체는 기본 모드가 적합하다. 페이지 일부만 쓰면 크기가 제한된 컨테이너에 `local:true`를 지정한다. 고정 캔버스의 조상에 별도의 transform, filter 또는 격리된 스크롤을 두는 경우 이 모드를 검토한다. 루트를 서로 중첩하지 않는다. 카드 안의 카드는 반투명 강조만 받는다. 떠 있는 시트는 같은 루트의 별도 형제로 둔다.

React와 Vue 등에서는 클라이언트의 DOM 배치가 끝난 뒤 마운트하고, 라이브러리가 추가한 캔버스와 장식 노드를 재조정하지 않는 안정적인 래퍼를 사용한다. 목록의 키는 앱에서 관리한다. Shadow DOM, 다른 문서, 임의 웹뷰 또는 외부 iframe의 픽셀은 자동으로 읽지 않는다. 배경을 소유할 수 없으면 표준 브라우저 재질로 동작을 유지한다.

## 두 장 이상 겹치는 화면

- 독립된 카드는 기본적으로 DOM에서 뒤에 올수록 나중에 그려진다. 겹친 카드의 앞뒤를 CSS로 교환하는 앱은 공통 부모에 `data-xg-stack="z-index"`를 지정할 수 있다. 이때 형제 `data-xg-pane`끼리는 계산된 `z-index`를 따른다. `auto`는 0으로 취급한다. 드래그로 카드를 맨 앞으로 가져와도 DOM과 키보드 탐색 순서는 그대로다.
- 같은 높이의 flex·grid 항목은 브라우저가 `order`를 그리기 순서에 반영하는지 겹치는 지점에서 확인한다. 확인할 수 없으면 `order` 다음에 DOM 순서를 적용한다. 화면 밖에서 시작하거나 `pointer-events: none` 등으로 판을 찾을 수 없으면 각 판에 서로 다른 `z-index`를 주는 편이 안전하다.
- CSS 순서 옵션은 같은 부모의 일반 카드 묶음에만 쓴다. 위치를 지정한 카드의 0 이상 `z-index`를 권장한다. 서로 다른 부모의 쌓임 맥락, 음수로 캔버스 뒤에 배치한 요소, 모달의 최상위 계층이나 별도 루트를 하나의 순서로 합치지 않는다. 떠 있는 시트에는 `data-xg-float`를 사용한다. 앱과 키트를 함께 갱신하고 새 옵션을 켠 경우에만 해당 화면을 다시 검증한다.
- 안쪽 `data-xg-pane`은 강조용이다. 카드와 다른 레이어에서 움직이는 독립 시트는 같은 루트 안의 형제 `data-xg-float`로 선언한다. 시트 안에서 또 다른 시트를 열 때도 최상위에 각각 두고 포커스를 관리한다.
- 형제 카드의 전경은 앱의 DOM 순서와 쌓임 맥락을 따른다. 두 문구가 같은 자리에 오면 유리를 통해 아래 문구도 보일 수 있다. 아래 내용을 가려야 하는 화면에서는 기존 시트가 담당할 범위와 `data-xg-float` 위치를 점검한다. 스킬이 임의로 아래 문구를 숨기거나 배경을 불투명하게 만들지 않는다.
- Canvas 2D에서는 고정된 아래 카드 위로 맨 위 카드만 움직일 때 아래 그림을 임시 보관한다. 장면, 순서, 크기나 앞쪽 이외의 위치가 바뀌면 이전 그림을 사용하지 않는다. 여러 장이 동시에 움직일 때와 한 장만 움직일 때를 나눠 측정한다.
- 같은 카드를 이동·반전·정지한 순간, 목록 재정렬과 삽입·삭제, 안쪽 스크롤, 가려진 판의 재등장과 시트 전환을 확인한다. 새로 마운트한 화면과 같은 입력을 재생하고 모든 RGBA 값을 비교한다. 처음부터 꺼진 스위치와 색상 전환으로 꺼진 스위치 사이의 차이는 두 경로를 각각 보관해 확인한다.
- WebKit은 한 번만 그린 뒤 이전 화면이 남는 문제를 피하려고 WebGL 색상 버퍼를 유지한다. 전용 홈랩은 소수 배율에서 물리 너비나 높이가 정수가 되지 않고 저지연 컨텍스트가 지원될 때 두 캔버스를 교대한다. 두 경로 모두 추가 그래픽 메모리를 사용할 수 있으므로 실제 기기에서 해제와 컨텍스트 복구를 검사한다.
- 홈랩은 두 캔버스의 크기와 사진을 첫 이동 전에 준비한다. 함께 배포한 불투명한 사진 세 장에만 `ImageBitmap`을 공유한다. 직접 올린 사진은 기존 이미지 경로로 색상과 투명도를 유지한다. 사진을 바꾸거나 다시 선택했을 때 늦게 끝난 작업이 최근 선택을 덮어쓰지 않는지 확인한다.

### 문서와 내부 목록을 스크롤할 때

글자와 캔버스가 휠을 움직이는 동안에만 벌어지면 실제로 스크롤되는 요소를 확인한다. 페이지가 스크롤되고 유리 캔버스가 뷰포트에 고정되면 마운트 루트에 `data-xg-scroll="viewport"`를 붙인다. `overflow: auto`인 목록은 목록 자체에 `data-xg-scroll="self"` 또는 값 없는 `data-xg-scroll`을 붙인다. 두 조건을 함께 사용할 수 있다. 같은 목록의 카드마다 붙이지 않는다.

```html
<main id="app" data-xg-scroll="viewport">
  <section class="inbox" data-xg-scroll="self" style="overflow:auto;max-height:18rem">
    <article data-xg-pane><strong>받은 알림</strong></article>
  </section>
</main>
```

- 속성은 선택 사항이다. `ScrollTimeline`이 있으면 두 축의 변화를 숨겨진 요소로 관찰한다. 브라우저의 스크롤 이벤트 뒤에 앱이 `scrollTop`을 바꿔도 그리기 전에 한 번 더 좌표를 확인한다. Chrome에서 높은 배율에서도 별도 합성으로 인한 어긋남을 줄이도록 투명한 고정 배경을 사용한다. 브라우저별 동작은 다르다. 입력 이벤트나 스크롤 속도는 변경하지 않는다.
- 표시 영역이 없는 `[data-xg-own]` 자식이 추가된다. 자식 순서에 의존하는 스타일과 프레임워크가 생성 요소를 교체하는지 확인한다. 속성을 제거하거나 `ui.destroy()`를 호출하면 관찰과 보조 애니메이션을 정리한다. 마운트마다 하나의 문서 스크롤만 지정한다.
- 스크롤과 그리기를 함께 처리하면 메인 스레드가 바쁜 동안 둘 다 늦어질 수 있다. 적용 전후에 휠 급반전과 실제 표시 간격을 함께 잰다. API를 사용할 수 없으면 기존 스크롤 이벤트로 동작한다. 앱 코드가 직접 좌표를 바꾸는 경우에는 같은 콜백에서 변경 직후 `ui.render()`를 호출할 수 있다. 관측하지 않은 브라우저에서 중간 프레임의 일치를 보장하지 않는다.

## 스크롤과 테마 전환

- WebGL 2는 화면 화소에서 직접 4도형(`slab`·`squircle`·`capsule`·`disk`) 광선의 출발점을 구하고, 카드의 평면 중앙은 2-tap `flat` 셰이더로 분리해 그린다. `SOFT`·`LIGHT` 텍스처에는 4레벨 하드웨어 밉맵을 1회 생성해 삼각함수 없는 `contourAt()` TIR 테두리 광도파관을 저비용으로 계산한다. 배경, 판의 평면, 곡면을 각각 한 번에 묶어 그리고 손잡이와 선택 렌즈의 굴절도 함께 그린다. 위치나 장면, 농도가 달라질 때만 장면 전체를 다시 그리고 정지한 화면에서는 멈춘다. Canvas 2D 대체 경로(`RasterLens`)도 동일한 4도형 `tracePane`과 `probeRim`으로 픽셀 정합을 맞춘다.
- **프레임당 한 번의 스타일 계산과 범위를 좁힌 CSS 변수:** 한 프레임에 바꿀 스타일을 모두 쓴 뒤 좌표를 한 번에 읽는다. 등록 요소별 반경과 가시성은 스타일이나 크기 변경 시 다시 확인한다. 불투명도가 이어서 바뀌는 동안에는 `--xg-veil`, `--xg-frost`, `--xg-legibility`를 등록된 유리 요소에만 쓰고 루트에는 멈춘 뒤 한 번 쓴다. 손잡이를 누른 채 멈춰도 쓴다. `[data-xg-opacity]`에는 `contain: style`을 적용한다.
- **명암 보정은 판의 CSS 배경으로 입힌다.** 손잡이를 누르고 있거나 불투명도가 이어서 바뀌는 동안에는 기본 판의 보정만 `::before` 레이어로 나누고 투명도를 바꿔 글자를 다시 칠하지 않게 한다. 그동안 판의 `--xg-legibility`는 그대로 두었다가 손을 떼고 멈추면 CSS 배경으로 되돌린다. 배경이나 `::before`를 직접 정한 판, 배경색에 전환을 건 판, 테두리나 안쪽 그림자가 있는 판, 기울였거나 안에서 스크롤되는 판은 계속 CSS 배경으로 칠한다. 판이 아닌 `.xg-card`·`.xg-hero`·`.xg-opacity-bar`·`.xg-input-pill`이나 `.xg-nav`의 `.xg-bed`를 담은 판도 그렇다. 이 키트 요소들이 같은 보정을 직접 칠하기 때문이다. `transition: all`도 배경색에 전환을 거는 것이므로 `transform`처럼 필요한 속성만 적는 편이 가볍다. 보정만 진하게 할 때는 배경을 바꾸지 말고 `--xg-shade`를 쓰는 편이 가볍다.
- 판 안에서 스크롤되는 조작부(시트의 본문, 스크롤되는 상자)와 판 없이 배경에 바로 놓은 조작부는 빠르게 스크롤하는 동안 굴절이 옅어졌다가 멈추면 돌아온다. 캔버스가 스크롤보다 한 프레임 늦어 어긋나 보이는 것을 막기 위한 동작이다. 판과 함께 움직이거나 화면에 고정된 조작부는 옅어지지 않는다. `local:true`인 영역은 캔버스가 페이지와 함께 움직이므로 페이지를 스크롤해도 옅어지지 않는다.
- **이중 테마 GPU 캐시 & 순수 WebGL 리플 전환:** `HTMLImageElement`는 디코딩한 뒤 전달한다. WebGL 2에서는 원본을 GPU에 한 번 올리고 `themeSlots[0..1]`에 라이트/다크 텍스처를 캐시(4.5MP 이하 화면은 유휴 시간에 반대 테마 1회 사전 준비)하며 `lightKey`를 분리해 테마 전환 시 `RAW → LIGHT` 재블러를 건너뛴다. `transition()`은 2D `ghost` 캔버스와 동기 `drawImage(webgl)` 리드백 대신 `gl.copyTexSubImage2D`와 GPU `rippleFrag` 셰이더로 0-readback 리플 전환을 수행한다. 전환 중에 조작부가 움직이면 새 장면을 다시 그려 렌즈가 따라가게 한다. 같은 이미지 요소나 캔버스 픽셀을 직접 바꾼 뒤에는 `ui.invalidate()`를 부른다. `ImageBitmap`은 배경으로 쓰는 동안 `close()`하지 않으며, 그래픽 컨텍스트가 복구되면 원본을 다시 읽는다.
- 스크롤과 드래그 중에도 원본 사진과 반사, 손잡이를 같은 배율로 유지한다. 앱이 제공한 움직이는 배경을 매 프레임 다시 읽어야 한다면 매번 `invalidate()`하고 실제 표시 간격을 측정한다. 정적 사진과 동영상은 처리 비용이 다르다.
- 탭을 숨길 때 선택 렌즈의 `hidden`을 반복해서 쓰지 않는다. 렌더러가 만든 자식의 속성 변경은 앱 레이아웃 변경으로 세지 않는다. 애니메이션이 끝나고 화면이 정지하면 렌더링도 멈춰야 한다.
- 모달이 열릴 때 스크롤바가 사라지면 캔버스의 너비까지 바뀔 수 있다. 기존 세로 스크롤바가 차지하던 폭을 유지할 때만 `scrollbar-gutter: stable`을 적용한다. [예제 코드](../assets/demo/demo.js)의 `open` 함수와 [예제 CSS](../assets/demo/demo.css)를 참고한다.

## 검사

[실제 앱 검증](verification.md)에서 진입점과 입력 시나리오, 적용한 JS·CSS, 여러 루트와 판의 위치, 접근성 모드, 기준 화면을 확인한다. 아래는 빠른 점검과 키트 자체의 회귀 검사다.

```sh
# 1) 디자인 토큰 동기화 검사
python3 "$KIT/scripts/sync_tokens.py" --check
# 2) 디자인 시스템 UI 정합성 검사 (토큰, 금지 스타일, 44px 터치 영역, 반경, 오버플로)
node "$KIT/scripts/check-ui.mjs" /path/to/your-page.html
# 3) 광학·증분 갱신·접근성 회귀 검사
REQUIRE_WEBGL=1 node "$KIT/scripts/check.mjs" /path/to/glassomui-demo.html
```

`PLAYWRIGHT_MODULE`로 Playwright 또는 playwright-core 모듈 경로를, `CHROMIUM_PATH`로 Chromium 실행 파일을 지정할 수 있다. `REQUIRE_WEBGL=1`이면 기본 경로가 WebGL 2를 쓰지 못할 때 실패한다. 최종 점검은 제품의 실제 브라우저에서 [광학 검사](optics.md)를 반복한다.
