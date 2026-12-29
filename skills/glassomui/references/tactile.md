# Tactile

마우스로 **빛의 물결**을 천천히 가로질러 보세요. 유리 안쪽의 굴곡과 색 분산이 포인터를 따라갑니다. 잠시 멈추면 그 자리에 빛이 맺히고, 판을 벗어나면 원래 곡면으로 돌아갑니다. 클릭하거나 손가락으로 누르면 그 자리에서 파동이 한 번 퍼집니다. 키보드로 버튼에 초점을 맞춘 뒤 Enter나 스페이스를 누르면 중앙에서 시작합니다. 글자와 아이콘은 제자리에 남습니다.

![스펙트럼 마감의 파동과 오른쪽 마감 설정](images/tactile.webp)

## 앱에 필요한 모듈

`KIT`에 `SKILL.md` 폴더의 절대 경로를 지정하고 작업 폴더에서 목적에 맞는 명령을 실행합니다. 앱마다 하나의 `style`을 고르고, 같은 화면에서 여러 스타일을 비교하려면 기존 루트의 `update`를 사용합니다.

| 목적 | 명령 | 포함하는 것 |
| --- | --- | --- |
| 새 웹 앱 | `python3 "$KIT/scripts/export.py" project ./app --style tactile` | 여울, 템플릿 4개, 웹 키트 |
| 기존 웹 앱 | `python3 "$KIT/scripts/export.py" web ./kit --style tactile` | [렌더러](../assets/web/glassomui.js), [Tactile 스타일](../assets/web/glassomui-tactile.css), 통합 CSS, 아이콘, ES 모듈과 타입 |
| Compose·Views | `python3 "$KIT/scripts/export.py" android ./android-kit --style tactile` | [광학 엔진](../assets/native/android/GlassOptics.java), 장면, 토큰, [Compose 부품](../assets/native/android/GlassomComposeKit.kt) |
| 시연 그대로 시작 | `python3 "$KIT/scripts/export.py" project wave --preset tactile-wave` | 같은 구성에서 `tactile-gallery`, `tactile-scroll`로 첫 화면 선택 |
| 3D 갤러리와 스크롤 소스 | `python3 "$KIT/scripts/export.py" tactile ./study --source --view gallery` | `index.html`, `glass/`, 글꼴, 사진, 영상, 시안 전용 렌더러와 조작 코드 |

웹 앱에는 `glassomui-all.css`와 `glassomui.js`를 연결합니다. 프레임워크를 쓰면 [ES 모듈](web.md#유리-스타일-고르기)로 가져옵니다. 이미 `style`을 명시한 앱에서는 그 값을 바꾸거나 설정 UI로 전환해야 합니다. 앱의 요청값은 `ui.requestedStyle`, 실제 결과는 `ui.style`, `ui.engine`, `root.dataset.xgRender`로 확인합니다.

## 오프라인에서 열기

작업 폴더에서 실행합니다. 파일마다 아직 쓰지 않은 출력 경로를 지정하세요. Tactile 시안은 사진과 영상, 아이콘, 글꼴, 스크립트를 하나의 HTML에 담습니다.

```sh
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Tactile.html
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Gallery.html --view gallery
python3 "$KIT/scripts/export.py" tactile ./GlassomUI-Scroll.html --view scroll
python3 "$KIT/scripts/export.py" catalog ./Tactile-Catalog.html --style tactile
python3 "$KIT/scripts/export.py" demo ./Tactile-Demo.html --style tactile
```

- **모듈**에서 마감, 불투명도, 대비와 포인터 반응을 바꿉니다. 투과율 수치는 설정한 불투명도를 100에서 뺀 예시 값입니다. 그래프는 현재 값을 끝점으로 쓰는 예시 곡선입니다.
- **아이콘 → 모두 보기**에서 이름을 한글이나 영문으로 검색합니다. 아이콘을 고르면 빛의 물결 왼쪽 위의 표시가 바뀝니다.
- **카탈로그**에는 모듈별 변형과 예제가 있습니다. **데모**에서 같은 화면의 Prism, Dew, Tactile을 비교할 수 있습니다. 각 스타일의 불투명도는 탭을 열어 둔 동안 따로 기억합니다.

## 편집용 갤러리 띄우기

같은 출처에서 사진과 영상을 디코딩하도록 `python3 -m http.server 8000 --bind 127.0.0.1 --directory ./study`로 편집용 폴더만 서빙하고 [시안](http://127.0.0.1:8000/)을 엽니다. 서버 없이 파일을 바로 열려면 단일 HTML을 사용합니다.

- [tactile.js](../assets/tactile/tactile.js)의 `studies`가 제목과 이미지 순서를, `drawPhoto`가 크롭을 정합니다. `atlas.webp`는 3×3 패널이고 `wallpapers/`에는 나머지 세 사진이 들어 있습니다.
- `index.html`의 `#film`은 `data-src="afterglow.webm"`을 필요할 때만 읽습니다. 소유한 영상을 같은 폴더에 놓고 파일명을 바꾸거나 화면의 **영상 열기**를 씁니다. 브라우저 디코더, 자동 재생과 교차 출처 정책이 적용됩니다.
- [glass-wall.js](../assets/tactile/glass-wall.js)와 [tactile.css](../assets/tactile/tactile.css)는 3D 시안 전용입니다. 통합할 때 `createTactileWall` 호출부와 DOM, 비디오 정리 코드를 함께 옮깁니다. 화면 전환에는 `hide()`, 제거에는 `release()`를 씁니다. 공용 `mount`의 `background`에는 동영상 요소를 직접 넘기지 않습니다.

## 3D 갤러리

**갤러리** 탭이나 `--view gallery`로 내보낸 파일을 엽니다. 카드 사이를 가로세로로 끌어 보세요. 유리의 옆면이 보이는 각도와 앞면에 맺히는 빛이 달라집니다. 드래그를 멈추고 포인터만 움직여도 반사광이 표면을 가로지릅니다. 터치, 트랙패드와 방향키도 사용할 수 있습니다.

- 첫 화면의 **Afterglow**는 6초짜리 무음 반복 영상입니다. **일시 정지**를 누르면 멈춘 프레임 위에서도 그대로 굴절과 반사를 시험할 수 있습니다. 카드가 화면 밖으로 나가면 재생이 멈춥니다. **영상 보기**를 누르면 해당 카드로 돌아갑니다.
- **영상 열기**로 브라우저가 재생할 수 있는 파일을 고릅니다. 파일은 로컬에서만 사용합니다. 가로세로 비율을 유지하며 중앙을 4:3으로 잘라 유리 안을 채웁니다. 닫기 버튼으로 기본 영상으로 돌아갑니다.
- 사진이나 영상 카드를 선택하면 모듈로 돌아갑니다. 영상은 선택한 순간의 정지 화면이 배경이 됩니다. 설정에서 **사진 지우기**를 누르면 기본 배경으로 돌아갑니다.

![사진 사이에서 일몰 영상이 재생되는 유리 카드](images/tactile-gallery.webp)

[갤러리 렌더러](../assets/tactile/glass-wall.js)는 WebGL 2에서 한 가지 입체 유리 모형을 여러 위치에 그립니다. 사진과 영상에 앞면 굴곡, 광선이 내부 영상면과 만나는 위치, 모서리 색 분산과 반사를 똑같이 계산합니다. 각도를 바꾸는 동안에는 보이는 카드를 한 번에 그립니다. 여러 프레임이 계속 느리면 움직이는 동안에만 캔버스 해상도를 조절합니다. 글자는 별도 HTML로 선명하게 유지합니다.

사진을 한 번 올린 뒤 영상은 별도의 텍스처만 갱신합니다. `requestVideoFrameCallback`을 지원하는 환경에서는 프레임이 도착할 때 처리합니다. 벽이 멈춰 있으면 깊이 버퍼를 유지하고 영상 카드만 다시 그립니다. 영상 카드 전체가 화면을 벗어나거나 탭을 숨기면 영상 처리도 멈춥니다. 갤러리 코드와 영상은 전용 시안에서만 사용하므로 공용 웹 키트에 추가할 필요가 없습니다.

## 스크롤을 확인하는 방법

**스크롤** 탭이나 `--view scroll`로 내보낸 파일을 엽니다. **빛의 산책**과 아래쪽의 투명 카드 여섯 장이 배경 위를 함께 지나갑니다. 휠, 트랙패드, 터치나 키보드로 움직이면서 건물이나 수평선이 유리 안에서 휘는 모습을 확인하세요. 재생 도구는 아래쪽에 남습니다. 넓은 화면에서는 두 열, 좁은 화면에서는 한 열로 보입니다.

사진 12장 중 하나를 누르면 배경이 바뀝니다. **모듈**에서 마감을 바꾸면 빛의 산책과 여섯 장의 투명 카드에도 적용됩니다. 각 카드의 사진과 글자는 고정된 배경이 굴절되는 부분 위에 그립니다.

**자동 스크롤**을 누른 뒤 속도 버튼을 누르면 1×, 2×, 4× 순서로 바뀝니다. 기본 속도는 초당 130 CSS 픽셀입니다. 재생 중 포인터를 유리 위에서 움직일 수 있습니다. 휠이나 터치, 스크롤 키로 직접 조작하거나 다른 탭으로 나가면 재생이 멈춥니다. 아래까지 도착한 뒤 다시 재생하면 처음부터 시작합니다. 시스템에서 동작 줄이기를 켰을 때는 직접 스크롤할 수 있습니다.

![고정 배경 위를 움직이는 빛의 산책과 투명 카드](images/tactile-scroll.webp)

## 같은 앱에 적용하기

[웹 키트](web.md)를 연결한 다음 기존 루트에 `style: 'tactile'`을 지정합니다. 이미 마운트한 루트는 `ui.update({style: 'tactile'})`로 전환합니다. 스타일과 밝기 설정은 독립적입니다. 아래 예시는 시안과 같이 불투명도 22%로 시작합니다. 웹 API의 기본값은 50%입니다.

```html
<div class="xg-shell" id="app">
  <button type="button" class="xg-card" data-xg-pane data-xg-finish="spectrum">
    빛의 물결
  </button>
</div>
<script>
  const ui = GlassomUI.mount(document.querySelector('#app'), {
    style: 'tactile', theme: 'dark', opacity: 22, background: 'graphite'
  });
</script>
```

| `data-xg-finish` | 쓰임 |
| --- | --- |
| `soft` 또는 생략 | 목록과 조작부. 평소에는 중앙이 평평하고 가장자리에 반사가 맺힙니다. |
| `spectrum` | 대표 사진을 포함한 넓은 강조 판. 포인터를 멈춘 자리에도 굴곡이 남고 판을 벗어나면 복원됩니다. |
| `clear` | 작은 사진 타일. 투명한 곡면과 좁은 반사광으로 사진에 색이 번지는 범위를 줄입니다. |

판의 형태는 [공식 카탈로그](design.md)의 카드, 스쿼클, 캡슐, 원형을 그대로 씁니다. 배경은 `background`로 넘긴 사진, 캔버스 또는 그리기 함수에서 읽습니다. 사진을 넘기면 라이트 모드에서 유리 밖 원본 색을 유지합니다. 일반 DOM을 캡처하지 않습니다. [실제 사진과 필터 연결](web.md#실제-사진과-필터-연결)에서 기존 앱의 장면을 전달하는 방법을 확인하세요. 웹의 [광학 계산](optics.md#tactile에서-물결이-퍼지는-방식)은 판마다 마지막 누르기 위치와 부드럽게 보간한 포인터 위치 및 속도만 사용합니다.

WebGL 2에서는 위치에 따라 굴절이 움직입니다. Canvas 2D는 고정 굴절과 반사를 그립니다. 물결을 끄려면 `ui.update({motion: false})`를 사용합니다. 동작 줄이기나 고대비에서는 파동을 멈추며 강제 색상과 투명도 줄이기에서는 단색 표면을 사용합니다. 그 상태에서도 사진 선택과 키보드 조작은 가능합니다. WebGL 2가 없거나 동작을 줄인 환경에서는 `local: true, motion: false`로 사진 12장을 표시합니다. 영상 형식을 지원하지 않으면 사진으로 대체합니다.

[Android](native.md)에서는 `GlassStyle.Tactile`을 선택합니다. Android 13 이상에서 하드웨어 가속과 AGSL이 활성화되면 탭과 이동이 유리 아래 배경을 굴절시킵니다. 웹의 마감 세 가지는 웹 전용입니다.

## 공식 모듈 확인

| 분류 | 시안에서 확인할 곳 |
| --- | --- |
| 앱 셸·컨테이너 | 화면 너비에 맞춰 1열과 2열로 바뀌는 모듈 화면 |
| 헤더 | Tactile 워드마크, 밝기와 설정 버튼 |
| 플로팅 메뉴 | 모듈·갤러리·스크롤 전환과 화면 아래 재생 도구 |
| 상태 배너 | 아이콘 개수와 모두 보기 |
| 카드·스쿼클 | 빛의 물결, 지표 카드, 아이콘 선택 칸 |
| 빠른 제어 | 물결, 대비 높이기, 다크 모드 |
| 버튼 | 배경 선택, 초기화, 모두 보기, 완료 |
| 세그먼트·입력 | 마감 선택, 아이콘 검색 |
| 불투명도 슬라이더 | 모듈과 설정에서 동기화되는 값 |
| 토글 스위치 | 포인터에 반응, 대비 높이기 |
| 목록·지표 | 설정 행, 빛 투과율, 그래프, 미터와 실시간 배지 |
| 모달·시트·토스트 | 표면 설정, 아이콘 목록, 초기화 알림 |
| 아이콘 | 24개 SVG 심벌과 검색 결과 |

## 검증과 성능

[테스트 환경](verification.md#준비)에 Playwright, Chromium과 pngjs를 설치합니다. 스킬 폴더 안에 공용 검사와 시안 전용 검사가 모두 있습니다. 단일 HTML이나 편집용 폴더를 인수로 전달합니다. `CHROMIUM_PATH`를 지정하면 해당 브라우저를 GPU 사용 옵션으로 실행합니다. 실제 경로는 출력되는 렌더러 이름으로 확인합니다.

```sh
node "$KIT/scripts/check.mjs"
node "$KIT/scripts/check-tactile.mjs" ./GlassomUI-Tactile.html --measure
node "$KIT/scripts/check-tactile.mjs" ./study
node "$KIT/scripts/check-tactile.mjs" ./study --gallery-only
node "$KIT/scripts/check-styles.mjs" ./style-results --examples
```

검사는 1280×800, 393×851, 320×680에서 모듈, 설정, 아이콘, 사진 선택, 강제 색상 및 대체 렌더링을 확인합니다. 스크롤 탭에서는 속도 전환, 직접 조작 시 정지, 끝에서 다시 재생, 맨 위로 복귀를 확인합니다. 공용 렌더러 검사는 클릭 80ms와 240ms 후 줄무늬가 굴절되는 위치를 비교합니다. 여섯 구역에서 포인터 위치에 따른 굴절 변화를 확인하고, 일정한 속도로 움직일 때 밝기가 튀거나 판 밖으로 나간 뒤 잔상이 남는지도 검사합니다.

갤러리 검사는 영상의 실제 픽셀 변화와 포인터에 반응하는 반사를 확인합니다. 사진과 영상에 같은 격자를 넣어 굴절 결과를 비교하고, 단색 영상 위에서 가로 여섯 구역의 밝기 변화를 측정합니다. 카드가 사라졌을 때 재생이 멈추는지, 모바일에서 밀기와 탭이 구분되는지, WebGL 컨텍스트를 잃었을 때 사진 선택으로 복귀하는지도 확인합니다.

`--measure`는 1280×800에서 각 동작을 2.4초간 반복합니다. `p50`과 `p95`는 밀리초 단위의 `requestAnimationFrame` 호출 간격입니다. 화면 표시 지연이나 GPU 실행 시간과는 차이가 있습니다. `drawCalls`는 공용 렌더러의 호출 수, `meshes`는 3D 갤러리의 호출 수입니다. `bytes`는 동작 줄이기에서 정적 갤러리가 쓰는 2D WebGL 텍스처만 합산한 추정치입니다.

### Windows에서 시안을 연 측정 예시

같은 HTML을 1280×800, 화면 배율 1로 연 한 차례의 결과입니다. 브라우저 주사율과 다른 작업에 따라 달라질 수 있습니다.

| 실행 환경 | 포인터 이동 p95 | 영상 재생 중 갤러리 이동 p95 | 불투명도 변경 p95 | 4배속 스크롤 p95 | 일시정지 후 추가 그리기 |
| --- | --- | --- | --- | --- | --- |
| Chrome 159, GeForce RTX 4090, D3D11 | 5.8ms | 5.9ms | 6.0ms | 5.8ms | 0회 |
| Chromium 136, SwiftShader | 16.7ms | 33.4ms | 16.8ms | 33.3ms | 0회 |

## 갤러리 영상과 사진

[Afterglow](../assets/tactile/afterglow.webm)는 이 시안을 위해 만든 576×432, 24fps 무음 영상입니다. 주기가 맞는 파도 높이와 표면 법선을 계산하고 구름, 노을과 수면 반사광을 그린 뒤 VP9 WebM으로 인코딩했습니다.

[atlas.webp](../assets/tactile/atlas.webp)는 내장 imagegen으로 생성한 3×3 사진 모음입니다. 아래 프롬프트로 생성된 실제 결과는 1448×1086이며 WebP로 변환했습니다. 나머지 도시·설산·숲 세 장은 [기존 사진과 출처](design.md#배경-사진)를 참고하세요. 기본 배경의 빛줄기는 [시안 코드](../assets/tactile/tactile.js)에서 직접 그립니다.

```text
One single 4:3 landscape photographic texture atlas, high resolution 2400 x 1800. Precisely aligned three columns by three rows of different full-bleed independent rectangular photographs, all nine cells EXACTLY the same size, no gutters whatsoever. The seams fall at 1/3 and 2/3. No dividers, no frames, no lettering, no labels, no graphic overlays, no rounded corners, no vignetting, no people or logos. A fine-art documentary photography collection of light and the elements. Crisp, rich natural colors, analog film sensibility. Each tile is a landscape photo with one visually clear scene and enough contrast.
Top row, left to right: 1 macro closeup of a translucent surf wave spilling white spray in dark navy ocean at twilight with a blush of sun, 2 pure cumulus clouds sunlit against a rich cobalt sky from above, 3 wide angle of aerial yellow lights of cars streaking through a dark city interchange at night.
Middle row: 4 tactile polished chrome twisted metal sculpture macro, rippling silver reflections in charcoal studio, 5 majestic icy snowy alpine peaks in fragile pink dawn light with a centered summit, 6 Milky Way rising in an ultramarine night sky with a thin golden horizon above distant black islands.
Bottom row: 7 blue-green choppy ocean foam seen from very low on the water, distant blue horizon near upper third, 8 aerial airplane window view over clouds, elegant white wing tip going into the left upper half of tile, 9 abstract macro of the fiery orange and gold folded sandstone walls of a slot canyon. Equal rectangular tile widths and heights are essential.
```
