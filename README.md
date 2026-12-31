# GlassomUI 4.3.0

유리 카드를 끌면 뒤에 있는 건물의 창틀이 휘고, 글자와 아이콘은 카드에 붙어 함께 움직입니다. GlassomUI는 앱이 제공하는 사진이나 캔버스로 카드, 탭, 스위치, 슬라이더의 굴절과 반사를 그리는 UI 키트입니다.

**[오프라인 시연 ZIP](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Demos.zip)**　·　[Codex 스킬](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/glassomui.zip)　·　[웹 시작 파일](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Web.zip)　·　[영상 8편](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Videos.zip)　·　[전체 릴리스](https://github.com/kimbad1992/GlassomUI/releases/tag/v4.3.0)

[![같은 도시 사진 위에서 Prism, Dew, Tactile의 불투명도를 같은 속도로 바꾸는 모습](media/glass-styles.webp)](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Styles.mp4)

ZIP을 모두 풀고 `index.html`을 여세요. 설치나 서버 없이 Tactile의 세 장면을 실행할 수 있습니다. **스타일별 예제**에서 Prism, Dew, Tactile 중 하나를 고르면 여울, 우리 집, Catalog, STILL의 미리보기와 시작 스타일이 함께 바뀝니다. 기본 선택은 Prism입니다.

**4.3.0에서는 스킬만으로 시연을 편집 가능한 프로젝트로 만들 수 있습니다.** [프리셋 6종](#시연과-같은-화면에서-시작하기)에서 시작 화면을 고르고, 원본 시연과 픽셀을 비교해 보세요. 기존 `project` 명령은 여울과 예제 네 가지를 그대로 내보냅니다. [세 스타일 비교](#같은-화면에-세-가지-유리)　·　[개별 시연 받기](#직접-움직여-보기)　·　[웹 적용](#내-웹-앱에-붙이기)　·　[스킬 설치](#codex에서-사용하기)

## Tactile 미리보기

[![휘어진 3D 벽에서 노을 바다 영상과 양옆의 사진이 회전하고 반사광이 유리 위를 지나는 장면](media/tactile-gallery.webp)](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Tactile.mp4)

**3D 갤러리**를 가로와 세로로 끌어 보세요. 가운데 *Afterglow*에서는 무음 영상이 반복됩니다. 내장 영상을 재생할 수 없는 브라우저에서는 사진을 표시합니다. 사진과 영상에 같은 곡면을 적용해 시점이 바뀌면 유리 전체의 반사광도 움직입니다. **영상 열기**로 내 영상을 시험하거나 카드를 눌러 현재 장면을 모듈 배경으로 쓸 수 있습니다.

| [모듈 · 빛의 물결](media/tactile-wave.webp) | [스크롤 · 빛의 산책](media/tactile-scroll.webp) |
| :--- | :--- |
| [![빛의 물결과 유리 마감 조작부](skills/glassomui/references/images/tactile.webp)](media/tactile-wave.webp) | [![도시 사진 위의 반투명 카드와 자동 스크롤 조작부](skills/glassomui/references/images/tactile-scroll.webp)](media/tactile-scroll.webp) |
| 포인터를 천천히 움직이면 빛줄기와 스펙트럼이 유리 안쪽에서 휘어집니다. 누른 자리에서는 물결이 한 번 퍼집니다. | 휠이나 손가락으로 카드를 움직여 보세요. 자동 스크롤은 1·2·4배속으로 조절할 수 있고, 직접 움직이면 멈춥니다. |

[20초 영상](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Tactile.mp4)은 0초에 모듈, 6초에 갤러리, 12초에 스크롤을 보여 줍니다. [마감과 입력 반응 설정](skills/glassomui/references/tactile.md)에서 내 앱에 적용하는 방법을 확인하세요.

## 같은 화면에 세 가지 유리

| | Prism · 기본값 | Dew | Tactile |
| --- | --- | --- | --- |
| 배경 | 가운데까지 볼록하게 확대하고 색을 분산합니다. | 가운데를 평평하게 유지하고 가장자리를 접습니다. | 포인터를 따라 표면이 휘고 빛이 유리 안쪽까지 갈라집니다. |
| 손잡이 | 투명한 손잡이 안에서 레일을 확대합니다. | 흰색으로 표시하고 웹에서는 누르거나 움직일 때 유리로 바뀝니다. | 슬라이더에 세 줄 홈을 넣고 조작부를 볼록하게 그립니다. |
| 권장 화면 | 사진, 대시보드, 렌즈 | 긴 목록, 읽기 중심의 카드, 설정 | 갤러리, 조절 패널, 움직이는 시각화 |

[![도시의 다크 모드에서 Prism, Dew, Tactile을 모두 불투명도 50%로 맞춘 화면](skills/glassomui/references/images/styles.webp)](skills/glassomui/references/images/styles.webp)

[밝은 숲에서 비교](media/styles-forest.webp)　·　[화면 설정 시트 비교](media/styles-sheet.webp)　·　[Android에서 비교](examples/android/README.md)

도시·숲·설정 시트의 웹 비교 화면은 모두 불투명도를 50%로 맞췄습니다. 우리 집에서 **화면 설정 → 유리 스타일**을 열어 바꿔 보세요. 시작 스타일은 22%, 처음 전환한 다른 스타일은 50%로 표시됩니다. 이후에는 창을 열어 둔 동안 스타일별로 마지막 불투명도를 기억합니다.

## 직접 움직여 보기

[시연 모음](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Demos.zip)에서 각 예제를 열거나 저장 아이콘을 눌러 독립 HTML로 보관하세요. 여울은 `web` 안에 스타일별 프로젝트 폴더로 들어 있습니다. 아래 영상은 실제 예제를 초당 25장으로 촬영한 무음 MP4입니다.

| 예제 | 해 볼 일 | 영상 |
| --- | --- | --- |
| Tactile | 유리 마감 바꾸기, 3D 벽 끌기, 긴 화면 스크롤하기 | [세 장면 · 20초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Tactile.mp4) |
| 여울 | 풍경과 스타일을 전환하고 화면 설정에서 네 가지 예제 열기 | [세 풍경 · 10초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Web.mp4) |
| 우리 집 | 화면 설정에서 불투명도를 조절하고 빛 실험에서 로고 끌기 | [세 스타일 · 10초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Styles.mp4) · [풍경 실험 · 25초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI.mp4) |
| Catalog | 배경, 스타일, 밝기 모드를 바꾸고 설정 시트 열기 | [테마 전환 · 12초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Catalog.mp4) |
| STILL | 사진 위에서 렌즈를 끌고 눌러 모양 바꾸기 | [사진 세 장 · 18초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/STILL.mp4) |
| Prism 렌즈 실험 | 같은 위치에서 유리판·캡슐·원형의 굴절과 색 분산 비교하기 | [모양 세 가지 · 12초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Prism.mp4) |
| Prism 홈랩 | 위쪽 손잡이를 끌며 유리판과 글자·아이콘이 함께 움직이는지 확인하기 | [방향 전환 · 5초](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Home.mp4) |

**독립 HTML**은 하나만 받아 브라우저로 열 수 있습니다. [Tactile 모듈](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Tactile.html)　·　[3D 갤러리](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Gallery.html)　·　[스크롤](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Scroll.html)　·　[우리 집](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI.html)　·　[Catalog](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Catalog.html)　·　[Prism과 홈랩](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Prism.html)　·　[STILL 원본 사진](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/STILL.html)

[수정 가능한 Tactile 예제](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Tactile-Study.zip)는 압축을 풀고 동봉된 `README.md`를 따라 로컬 서버에서 실행하세요. [영상 모음](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Videos.zip)은 압축을 풀고 `index.html`을 열면 8편의 영상에서 원하는 장면을 고를 수 있습니다.

[모든 움직임과 정지 화면 보기](media/README.md)　·　[화면 캡처와 영상 재생 검사](tools/SHOWCASE.md)

<details>
<summary><strong>명령 한 줄로 원하는 시연만 만들기</strong></summary>

저장소 루트에서 Python 3.9 이상으로 실행하세요. Windows 환경에서는 설치에 따라 `python3`을 `python`으로 바꾸세요. 이미 있는 파일이나 폴더를 덮어쓰지 않으므로 새 경로를 지정합니다.

```sh
python3 skills/glassomui/scripts/export.py tactile GlassomUI-Tactile.html
python3 skills/glassomui/scripts/export.py tactile GlassomUI-Gallery.html --view gallery
python3 skills/glassomui/scripts/export.py tactile GlassomUI-Scroll.html --view scroll
python3 skills/glassomui/scripts/export.py demo GlassomUI.html --style tactile
python3 skills/glassomui/scripts/export.py catalog GlassomUI-Catalog.html --style dew
python3 skills/glassomui/scripts/export.py gallery STILL.html --style tactile
python3 skills/glassomui/scripts/export.py prism GlassomUI-Prism.html
```

Prism 홈랩은 `GlassomUI-Prism.html#home`으로 열 수 있습니다. 사진을 추가할 때는 STILL의 **내 사진**을 사용하세요. Tactile 전용 장면은 `--view modules`, `--view gallery`, `--view scroll` 중에서 고를 수 있습니다.

</details>

## 시연과 같은 화면에서 시작하기

[스킬 ZIP](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/glassomui.zip)을 풀면 저장소를 따로 받지 않고도 아래 명령을 실행할 수 있습니다. 압축을 푼 위치에서 `skills/glassomui/scripts/export.py`를 `glassomui/scripts/export.py`로 바꾸세요. 저장소 루트에서는 아래 명령을 그대로 사용합니다.

```sh
python3 skills/glassomui/scripts/export.py project house --preset home --style tactile
python3 skills/glassomui/scripts/export.py project gallery --preset tactile-gallery
python3 -m http.server 8000 --bind 127.0.0.1 --directory house
```

[로컬에서 우리 집 열기](http://127.0.0.1:8000/)로 사진과 글꼴까지 확인하세요. `home`은 장면 전용 CSS와 동작, 사진과 Pretendard를 포함합니다. `tactile-wave`, `tactile-gallery`, `tactile-scroll`은 미디어와 3D 렌더러까지 포함합니다. 기본 화면과 대시보드는 `minimal`과 `dashboard`입니다. 프리셋을 생략하면 여울과 예제 네 가지가 들어갑니다.

공용 웹 키트를 기존 앱에 넣을 때는 [실제 배경](skills/glassomui/references/web.md#실제-사진과-필터-연결)을 전달하고 굴절할 요소에 `data-xg-pane`을 붙이세요. 대표 사진 전체가 휘어야 하는 Tactile 화면에는 `data-xg-finish="spectrum"`을 사용합니다. 시연의 배치, 장면 CSS, 사진과 글꼴은 공용 키트에 들어 있지 않습니다.

## 내 웹 앱에 붙이기

[시연 ZIP](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Demos.zip)의 `web/prism`, `web/dew`, `web/tactile`은 각각 수정해서 사용할 수 있는 웹 프로젝트입니다. 원하는 폴더의 `index.html`을 열면 여울이 실행됩니다. 사진과 동영상을 포함하는 Tactile 시연은 일반 웹 프로젝트에 들어가지 않습니다.

소스에서 시작한다면 저장소 루트에서 첫 명령으로 새 앱을 만들거나, 두 번째 명령으로 기존 앱에 넣을 웹 파일만 내보내세요.

```sh
python3 skills/glassomui/scripts/export.py project my-app --style tactile
python3 skills/glassomui/scripts/export.py web my-kit --style dew
```

`--style`에는 `prism`, `dew`, `tactile`을 사용할 수 있습니다. 옵션을 생략한 새 앱은 Prism입니다. 기존 앱에서는 명시한 `style`과 복원한 사용자 설정이 내보낸 기본값에 우선합니다. 실행 중에는 같은 루트를 재사용합니다.

```js
ui.update({style:'tactile'});
console.log(ui.requestedStyle, ui.style, ui.engine);
```

먼저 [starter-minimal.html](skills/glassomui/templates/starter-minimal.html)을 내보낸 `my-app` 폴더에서 열어 보세요. [대시보드](skills/glassomui/templates/dashboard.html), [목록 필터](skills/glassomui/templates/list-filter.html), [설정 시트](skills/glassomui/templates/settings-sheet.html)도 같은 번들을 읽습니다.

모듈을 쓰는 프로젝트에서는 `import {mount} from './glass/glassomui.mjs'`로 가져옵니다. CSS는 한 번만 로드하고 `glassomui.js`, `glassomui.d.mts`, `package.json`을 함께 유지하세요. 브라우저에 DOM이 연결되면 마운트하고 루트가 사라질 때 `destroy()`를 호출합니다. [React·Vue와 TypeScript 예제](skills/glassomui/references/web.md#es-모듈-react-vue-typescript)에서 연동과 해제 순서를 확인하세요.

카드를 이동할 때 글자와 아이콘을 담은 판을 한 번에 옮기세요. 독립 시트는 카드와 같은 루트의 형제 요소로 두세요. 위치·순서 변경은 렌더러가 관찰합니다. [여러 장을 움직일 때의 규칙](skills/glassomui/references/web.md#두-장-이상-겹치는-화면)도 확인하세요.

문서 스크롤에서 유리와 글자가 어긋나면 고정 캔버스의 루트에 `data-xg-scroll="viewport"`를, 내부에서 스크롤되는 목록에는 `data-xg-scroll="self"`를 지정하세요. [스크롤 연동](skills/glassomui/references/web.md#문서와-내부-목록을-스크롤할-때) 후 [실제 휠 입력으로 비교](skills/glassomui/references/verification.md#휠-입력으로-확인하기)할 수 있습니다. 브라우저와 기기에 따라 동작이 달라질 수 있습니다.

아래 코드를 `my-app/style-picker.html`에 저장하면 내보낸 기본 스타일로 시작합니다. `ui.requestedStyle`은 선택한 값, `ui.style`은 현재 표시하는 재질입니다. WebGL 2를 쓸 수 없을 때는 Dew 버튼을 비활성화하고 실제 표시 결과를 알려 줍니다.

```html
<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>유리 스타일 고르기</title>
<link rel="stylesheet" href="./glass/glassomui-all.css">
<body style="margin:0">
  <main id="app" class="xg-shell">
    <div class="xg-container" style="padding-block:8vh">
      <section class="xg-card xg-stack" data-xg-pane>
        <h1>유리 스타일</h1>
        <div class="xg-segment" data-xg-tabs role="group" aria-label="유리 스타일">
          <button data-style="prism" aria-pressed="false">Prism</button>
          <button data-style="dew" aria-pressed="false">Dew</button>
          <button data-style="tactile" aria-pressed="false">Tactile</button>
        </div>
        <p id="current" role="status"></p>
      </section>
    </div>
  </main>
  <script src="./glass/glassomui.js"></script>
  <script>
    const root = document.querySelector('#app');
    const buttons = root.querySelectorAll('button[data-style]');
    const ui = GlassomUI.mount(root, {theme: 'auto', background: 'azure', opacity: 50});
    function sync() {
      for (const button of buttons) {
        button.disabled = button.dataset.style === 'dew' && ui.engine !== 'webgl2';
        button.setAttribute('aria-pressed', String(button.dataset.style === ui.style));
      }
      const style = ui.requestedStyle === ui.style
        ? ui.style : ui.requestedStyle + ' → ' + ui.style;
      document.querySelector('#current').textContent = style + ' · ' + ui.engine;
    }
    for (const button of buttons) {
      button.onclick = () => {
        if (ui.requestedStyle !== button.dataset.style) {
          ui.transition({style: button.dataset.style}, button);
        }
        sync();
      };
    }
    sync();
  </script>
</body>
</html>
```

- **사진을 연결할 때** 이미지가 `decode()`를 마치면 `ui.update({background: photo})`로 전달하세요. 사진은 중앙을 기준으로 화면을 채웁니다. 같은 캔버스의 픽셀을 다시 그렸다면 `ui.invalidate()`를 호출합니다.
- **설정을 바꿀 때** `ui.transition(options, button)`은 버튼에서 시작하는 물결을 보여 줍니다. 즉시 바꿀 때는 `ui.update(options)`를 씁니다. 앱이 설정을 저장한다면 `ui.opacity`도 스타일별로 보관하세요.
- **화면을 갱신할 때** 시트를 열거나 닫은 뒤 `ui.refresh()`로 배치를 다시 읽습니다. 렌더링 결과를 다른 캔버스로 복사한다면 복사 직전에 `ui.render()`를 호출하세요. 화면을 제거할 때는 `ui.destroy()`로 정리합니다.

[웹 API와 배경 연결](skills/glassomui/references/web.md)　·　[화면 설계와 접근성](skills/glassomui/references/design.md)　·　[굴절 계산](skills/glassomui/references/optics.md)　·　[공통 디자인 토큰](skills/glassomui/tokens.json)

## Android 예제

[Android 시연 APK](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Android-demo.apk)는 Android 12 이상에서 사용할 수 있는 테스트용 앱입니다. SDK 디버그 키로 서명했으며 앱 디버깅은 꺼져 있습니다.

직접 빌드하려면 Android Studio에서 [examples/android](examples/android)를 열고 `:sample`을 실행하세요. 도시·호수·숲 사진 위에서 Prism, Dew, Tactile을 전환하고 각 스타일의 불투명도를 조절할 수 있습니다. **알림 설정 예시 열기**를 누르면 시트 안의 카드, 입력칸, 시간대 슬라이더에도 선택한 스타일이 적용됩니다.

[Android의 세 스타일 비교와 빌드 방법](examples/android/README.md)　·　[Compose 예제 소스](examples/android/sample/src/main/java/dev/glassomui/sample/MainActivity.kt)

## 지원 환경

| 환경 | 구현과 범위 |
| --- | --- |
| 웹 · WebGL 2 | Prism, Dew, Tactile을 지원합니다. Dew의 하단 메뉴는 Chromium에서 뒤의 내용을 굴절시킵니다. SVG 배경 필터를 지원하지 않는 브라우저에서는 흐림과 색조를 적용합니다. |
| 웹 · 대체 렌더링 | WebGL 2를 쓸 수 없으면 Canvas 2D에서 Tactile의 고정 굴절과 반사를 그립니다. Dew는 Prism으로 전환됩니다. 3D 영상 갤러리는 사진 목록으로 바뀝니다. 캔버스도 쓸 수 없으면 기본 화면을 유지합니다. 시스템의 동작 줄이기와 강제 색상 설정을 우선합니다. |
| [Android](skills/glassomui/assets/native/android) | Compose와 Views에서 Prism, Dew, Tactile을 지원합니다. API 33 이상에서 하드웨어 가속과 AGSL로 굴절을 구현합니다. |
| [Apple](skills/glassomui/assets/native/apple) | iOS 17 또는 macOS 14 이상에서 SwiftUI와 Metal로 Prism과 Dew를 그립니다. |
| [GLSL](skills/glassomui/assets/native/glsl/glass.frag) | 직접 만든 렌더러에 장면 텍스처와 유리 영역을 전달해 Prism을 그립니다. |

네이티브 앱에서는 `export.py`의 첫 번째 인수로 `android`, `apple`, `glsl` 중 하나를 지정합니다. [플랫폼별 연결 예제](skills/glassomui/references/native.md)에서 장면 좌표와 레이어 순서를 확인하세요.

## 호환성과 이전

3.x의 `GlassomUI.mount`와 `data-xg-*` 마크업을 그대로 사용할 수 있습니다. 스타일을 지정하지 않으면 Prism으로 시작합니다. 웹 프로젝트에서는 CSS와 JS를 **같은 버전**으로 교체하세요. `glassomui-all.css`에는 세 스타일이 들어 있습니다. 분리해서 쓴다면 [Dew](skills/glassomui/assets/web/glassomui-dew.css)와 [Tactile](skills/glassomui/assets/web/glassomui-tactile.css) 중 사용하는 스타일의 CSS도 불러옵니다.

라이트 테마의 사진 위에 직접 배치한 글자는 밝은 영역과 어두운 영역 양쪽에서 확인하세요. 기본 키트가 제공하는 제목과 빠른 제어에는 그림자가 적용됩니다. 앱에서 별도로 만든 긴 텍스트는 유리판 안에 두는 편이 읽기 쉽습니다.

2.x에서 옮길 때는 스킬 이름을 `$glassomui`로 바꾸고 웹의 `window.GlassomUI`, Android의 `dev.glassomui`, SwiftUI의 `.glassomUI`에 맞춰 진입점을 갱신하세요.

### 스크롤과 조작이 달라진 이유

웹 렌더러는 유리판에 가려지는 배경을 건너뛰고 평평한 면과 굴곡진 가장자리를 각각 모아서 그립니다. 손잡이와 탭은 이미 그린 화면에서 필요한 영역을 가져옵니다. 불투명도를 끌어 바꾸는 동안에는 기본 카드의 명암 보정을 별도 레이어로 분리해 글자를 다시 그리는 일을 줄였습니다.

렌더링과 물리 입력부터 첫 화면 변화까지의 목표는 각각 10ms 이내입니다. 일부 측정 구간은 이 시간을 넘었고, 실물 기기에서 두 지표와 최고 주사율 충족 여부는 확인하지 못했습니다. 브라우저가 화면을 갱신할 기회에 맞춰 그리며 120fps 상한을 두지 않습니다.

[4.1.0 측정 기록](FRAME-VALIDATION.md)에서 홈랩 입력과 겹침 성능, 픽셀 차이를 확인하세요. [렌더러 변경 내역](OPTIMIZATION.md)은 개선 원리와 제약을, [버전별 측정값](MEASUREMENTS.md)은 실행 환경과 결과를 설명합니다. 4.3.0의 [SHA-256 목록](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/SHA256SUMS)과 [배포 검증 절차](tools/RELEASE.md)를 확인하세요. [4.1.0 복구 절차](HANDOFF.md)도 보존했습니다.

### 내 화면의 성능 재기

Chromium 창을 열 수 있는 환경에서 Playwright를 준비하고, 데모 HTML과 시험할 JPEG의 경로를 [측정 도구](tools/measure.mjs)에 넘기세요.

```sh
node tools/measure.mjs GlassomUI.html city.jpg
```

창을 전면에 두면 휴대폰 크기와 데스크톱 크기에서 스크롤, 불투명도 조절, 테마 전환을 차례로 실행합니다. 작은 사각형만 움직인 `baseline`과 각 동작의 실제 표시 간격을 함께 보세요. 명령 끝에 `--steady`를 붙이면 입력값을 매번 바꾸고 테마 전환은 건너뜁니다.

## Codex에서 사용하기

[스킬 ZIP](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/glassomui.zip)을 풀고 [glassomui](skills/glassomui) 폴더를 통째로 개인 설정 `$CODEX_HOME/skills/` 또는 프로젝트 `.agents/skills/` 아래에 두세요. 개인 기본 경로는 `~/.codex/skills/`입니다. 기존 설치와 직접 수정한 파일은 별도로 보관하세요. [스킬 사용 지침](skills/glassomui/SKILL.md)에서 스타일 선택과 내보내기 규칙을 확인할 수 있습니다.

스킬 ZIP에는 렌더러와 내보내기 도구, 시연을 만드는 데 쓰는 사진·영상이 들어 있습니다. 완성된 시연 ZIP과 녹화한 MP4는 별도입니다. 저장소에서 직접 묶을 때만 첫 줄을 실행하세요. 검사 도구는 [준비 방법](skills/glassomui/references/verification.md#준비)을 따르세요.

```sh
git archive --format=zip --prefix=glassomui/ --output=glassomui.zip HEAD:skills/glassomui
python3 -m zipfile -e glassomui.zip installed
python3 installed/glassomui/scripts/export.py project app --style tactile
node installed/glassomui/scripts/check-styles.mjs results --examples
node installed/glassomui/scripts/check-presets.mjs comparison
```

새 대화에서 재현할 장면이나 적용할 화면과 지켜야 할 동작을 함께 알려 주세요.

> $glassomui로 시연의 우리 집을 Dew로 시작하게 만들어 줘. 문구와 스타일을 바꿀 수 있게 내보내고, 모바일과 데스크톱에서 원본 시연과 비교해 줘.

> $glassomui로 사진 앱에 Tactile을 적용해 줘. 포인터를 움직이면 대표 사진 전체가 부드럽게 굴절되게 하고, 기존 필터와 키보드 조작을 유지해 줘. Prism, Dew로 바꾼 뒤에도 글자와 유리가 함께 움직이는지 확인해 줘.

### 실제 앱 검증

[검증 설정과 실행 예제](skills/glassomui/references/verification.md)를 따라 앱의 실제 진입점, 모든 루트, 입력과 기대 상태를 지정합니다. 웹에서는 Playwright와 Chromium을 준비하고, 픽셀 비교에는 `pngjs`를 사용합니다. 처음 도입할 때는 [적용 전 기록](skills/glassomui/references/verification.md#처음-도입할-때)으로 기존 동작을 먼저 확인하세요. 변경 전후의 출력은 별도 폴더로 남기세요.

```sh
node skills/glassomui/scripts/verify-project.mjs --config project.json
```

종료 코드 0은 전체 통과, 1은 실패, 2는 미검증입니다. `report.json`에 화면과 입력, 접근성, 유리와 전경의 좌표, 실제 기기 측정이 각각 기록됩니다. [기기 측정 자료](skills/glassomui/references/measurements.md)가 없으면 물리 입력 지연과 표시 속도는 미검증으로 남습니다. 같은 앱에서 관측한 렌더링 완료 시각과 물리 입력부터 첫 화면 변화까지의 지연을 각각 10ms 기준으로 봅니다. 화면 주사율은 기기와 운영체제에서 허용하는 범위로 기록합니다.

## 이전 버전

[4.2.0 배포본](https://github.com/kimbad1992/GlassomUI/releases/tag/v4.2.0)에서 사용하던 앱은 기존 스타일 설정을 유지할 수 있습니다. 4.3.0에서 추가된 `--preset`과 시연 비교 도구를 쓰려면 스킬 폴더 전체를 교체하세요. 시연 영상 8편은 4.2.0의 원본 녹화본을 그대로 제공합니다.

### 기존 v4.1.0 배포본

[공개 릴리스](https://github.com/kimbad1992/GlassomUI/releases/tag/v4.1.0)의 파일은 Prism과 Dew를 사용하는 기존 앱용입니다. Tactile 시연과 웹 시작 파일은 위의 [새 시연 모음](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Demos.zip)에 들어 있습니다.

<details>
<summary><strong>v4.1.0 원본 다운로드와 체크섬</strong></summary>

- [웹 시작 파일](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Web.zip)　·　[Codex 스킬](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/glassomui.zip)　·　[SHA-256](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/SHA256SUMS)
- [우리 집 HTML](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI.html)　·　[세 풍경](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI.mp4)　·　[Prism과 Dew 비교](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Styles.mp4)
- [Catalog HTML](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Catalog.html)　·　[Catalog 영상](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Catalog.mp4)
- [Prism HTML](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Prism.html)　·　[렌즈 영상](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/GlassomUI-Prism.mp4)
- [STILL HTML](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/STILL.html)　·　[사진 갤러리 영상](https://github.com/kimbad1992/GlassomUI/releases/download/v4.1.0/STILL.mp4)

</details>

## 사진과 글꼴

| 배경 | 촬영자와 원본 | 이용 조건 |
| --- | --- | --- |
| 도시 | [Luca Bravo · Manhattan Bridge](https://commons.wikimedia.org/wiki/File%3AManhattan_Bridge_sunset._%28Unsplash%29.jpg) | CC0 |
| 설산 | [Farwestern · Moraine Lake](https://commons.wikimedia.org/wiki/File%3AMoraine_Lake_Panorama.jpg) | 퍼블릭 도메인 |
| 숲 | [Shawn Miller · 미국 의회도서관 · Redwoods](https://commons.wikimedia.org/wiki/File%3AGrove_of_redwood_trees_in_Redwood_National_and_State_Parks%2C_June_24%2C_2024.jpg) | CC0 |

Tactile의 추가 이미지 9장은 생성형 이미지 도구로 만들었습니다. *Afterglow*는 물결의 높이와 반사광을 계산해 만든 6초 무음 영상입니다. [갤러리 자산과 제작 방법](skills/glassomui/references/tactile.md#갤러리-영상과-사진)에서 원본과 구성을 확인할 수 있습니다.

예제의 Pretendard Variable은 [SIL Open Font License 1.1](skills/glassomui/assets/demo/fonts/OFL.txt)을 따릅니다. GlassomUI 코드의 라이선스는 지정되어 있지 않습니다.
