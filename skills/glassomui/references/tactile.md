# Tactile

마우스로 **빛의 물결**을 천천히 가로질러 보세요. 유리 안쪽의 굴곡과 색 분산이 포인터를 따라갑니다. 잠시 멈추면 그 자리에 빛이 맺히고, 판을 벗어나면 원래 곡면으로 돌아갑니다. 클릭하거나 손가락으로 누르면 그 자리에서 파동이 한 번 퍼집니다. 키보드로 버튼에 초점을 맞춘 뒤 Enter나 스페이스를 누르면 중앙에서 시작합니다. 글자와 아이콘은 제자리에 남습니다.

![스펙트럼 마감의 파동과 오른쪽 마감 설정](images/tactile.webp)

## 오프라인에서 열기

`SKILL.md`가 있는 폴더에서 실행합니다. 파일마다 아직 쓰지 않은 출력 경로를 지정하세요. 사진, 아이콘, 글꼴, 스크립트가 각각의 HTML 안에 들어갑니다.

```sh
python3 scripts/export.py tactile ../GlassomUI-Tactile.html
python3 scripts/export.py tactile ../GlassomUI-Scroll.html --view scroll
python3 scripts/export.py catalog ../Tactile-Catalog.html --style tactile
python3 scripts/export.py demo ../Tactile-Demo.html --style tactile
```

- **모듈**에서 마감, 불투명도, 대비와 포인터 반응을 바꿉니다. 투과율 수치는 설정한 불투명도를 100에서 뺀 예시 값입니다. 그래프는 현재 값을 끝점으로 쓰는 예시 곡선입니다.
- **갤러리**에서 마우스로 끌거나 손가락으로 밀어 12장 중 하나를 고릅니다. 방향키로도 이동할 수 있습니다. 사진을 고르면 모듈로 돌아오며 새 배경 위에서 같은 파동을 확인할 수 있습니다. 설정에서 **사진 지우기**를 누르면 기본 배경으로 돌아갑니다.
- **아이콘 → 모두 보기**에서 이름을 한글이나 영문으로 검색합니다. 아이콘을 고르면 빛의 물결 왼쪽 위의 표시가 바뀝니다.
- **카탈로그**에는 모듈별 변형과 예제가 있습니다. **데모**에서 같은 화면의 Prism, Dew, Tactile을 비교할 수 있습니다. 각 스타일의 불투명도는 탭을 열어 둔 동안 따로 기억합니다.

![가로세로로 이동하며 배경을 고르는 갤러리](images/tactile-gallery.webp)

## 스크롤을 확인하는 방법

**스크롤** 탭이나 `--view scroll`로 내보낸 파일을 엽니다. 12장의 사진을 휠, 트랙패드, 터치, 키보드로 넘겨 보세요. 큰 화면에서는 **빛의 산책**이 고정되고 옆의 카드만 움직입니다. 휴대폰에서는 한 열로 배치되며 재생 도구가 아래에 남습니다. 사진을 누르면 배경이 바뀌며 **모듈**에서도 같은 사진을 볼 수 있습니다.

화면 너비가 850 CSS 픽셀을 넘으면 재생 도구와 목록을 같은 캔버스에 그립니다. 재생 도구가 사진을 가리는 좁은 화면에서만 `data-xg-float`로 레이어를 분리합니다. 이때도 페이지 자체가 스크롤되므로 스크롤바와 키보드 탐색이 그대로 동작합니다.

**자동 스크롤**을 누른 뒤 속도 버튼을 누르면 1×, 2×, 4× 순서로 바뀝니다. 기본 속도는 초당 130 CSS 픽셀입니다. 재생 중 포인터를 유리 위에서 움직일 수 있습니다. 휠이나 터치, 스크롤 키로 직접 조작하거나 다른 탭으로 나가면 재생이 멈춥니다. 아래까지 도착한 뒤 다시 재생하면 처음부터 시작합니다. 시스템에서 동작 줄이기를 켰을 때는 직접 스크롤할 수 있습니다.

![고정된 유리판, 재생 도구와 스크롤 가능한 사진 목록](images/tactile-scroll.webp)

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
| `spectrum` | 넓은 강조 판. 포인터 위치에 따라 판 전체의 굴곡과 색 분산이 바뀝니다. |
| `clear` | 사진 타일. 투명한 곡면과 좁은 반사광으로 사진에 색이 번지는 범위를 줄입니다. |

판의 형태는 [공식 카탈로그](design.md)의 카드, 스쿼클, 캡슐, 원형을 그대로 씁니다. 배경은 `background`로 넘긴 사진, 캔버스 또는 그리기 함수에서 읽습니다. 사진을 넘기면 라이트 모드에서 유리 밖 원본 색을 유지합니다. 일반 DOM을 캡처하지 않습니다. 웹의 [광학 계산](optics.md#tactile에서-물결이-퍼지는-방식)은 판마다 마지막 누르기 위치와 부드럽게 보간한 포인터 위치 및 속도만 사용합니다.

WebGL 2에서는 위치에 따라 굴절이 움직입니다. Canvas 2D는 고정 굴절과 반사를 그립니다. 물결을 끄려면 `ui.update({motion: false})`를 사용합니다. 동작 줄이기나 고대비에서는 파동을 멈추며 강제 색상과 투명도 줄이기에서는 단색 표면을 사용합니다. 그 상태에서도 사진 선택과 키보드 조작은 가능합니다. 갤러리의 타일은 `local: true, motion: false`로 한 번 그려서 탐색할 때 브라우저가 장면 전체를 스크롤합니다.

[Android](native.md)에서는 `GlassStyle.Tactile`을 선택합니다. Android 13 이상에서 하드웨어 가속과 AGSL이 활성화되면 탭과 이동이 유리 아래 배경을 굴절시킵니다. 웹의 마감 세 가지는 웹 전용입니다.

## 공식 모듈 확인

| 분류 | 시안에서 확인할 곳 |
| --- | --- |
| 앱 셸·컨테이너 | 화면 너비에 맞춰 1열과 2열로 바뀌는 모듈 화면 |
| 헤더 | Tactile 워드마크, 밝기와 설정 버튼 |
| 플로팅 메뉴 | 모듈·갤러리·스크롤 전환과 좁은 화면의 고정 재생 도구 |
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

Playwright와 Chromium이 준비된 환경에서 첫 명령으로 공용 렌더러를 검사합니다. 두 번째 명령은 전체 저장소에서 실행하는 시안 전용 검사입니다. `CHROMIUM_PATH`를 지정하면 해당 브라우저를 GPU 사용 옵션으로 실행합니다. 실제 경로는 출력되는 렌더러 이름으로 확인합니다.

```sh
node scripts/check.mjs
node ../../tools/tests/tactile.mjs ../GlassomUI-Tactile.html --measure
```

검사는 1280×800, 393×851, 320×680에서 모듈, 설정, 아이콘, 사진 선택, 강제 색상 및 대체 렌더링을 확인합니다. 스크롤 탭에서는 속도 전환, 직접 조작 시 정지, 끝에서 다시 재생, 맨 위로 복귀를 확인합니다. 공용 렌더러 검사는 클릭 80ms와 240ms 후 줄무늬가 굴절되는 위치를 비교합니다. 여섯 구역에서 포인터 위치에 따른 굴절 변화를 확인하고, 일정한 속도로 움직일 때 밝기가 튀거나 판 밖으로 나간 뒤 잔상이 남는지도 검사합니다.

`--measure`는 1280×800에서 각 동작을 2.4초간 반복합니다. `p50`과 `p95`는 밀리초 단위의 `requestAnimationFrame` 호출 간격으로, 실제 화면 표시 지연이나 GPU 실행 시간과는 다릅니다. 멈춘 뒤와 갤러리 스크롤 중에는 `drawArraysInstanced` 호출 수가 0이어야 합니다. `bytes`는 갤러리 캔버스의 WebGL 2 텍스처만 합산한 추정치입니다. 브라우저, 디코딩한 사진, 캔버스의 전체 메모리는 포함하지 않습니다.

### Windows에서 시안을 연 측정 예시

같은 HTML을 1280×800, 화면 배율 1로 열어 측정한 한 차례의 결과입니다. 브라우저의 주사율과 다른 작업에 따라 달라질 수 있습니다.

| 실행 환경 | 포인터 이동 p95 | 불투명도 변경 p95 | 4배속 스크롤 p95 | 대기·정지 후·갤러리 이동 중 추가 그리기 |
| --- | --- | --- | --- | --- |
| Chrome 159, GeForce RTX 4090, D3D11 | 5.8ms | 5.8ms | 5.8ms | 각각 0회 |
| Chromium 136, SwiftShader | 33.3ms | 33.3ms | 33.3ms | 각각 0회 |

4배속 스크롤의 프레임 간격 중앙값은 하드웨어 가속에서 5.7ms, 소프트웨어 렌더링에서 16.7ms였습니다. 소프트웨어 렌더링에서는 일부 프레임이 33.4ms까지 늘어났습니다. 393×851, 화면 배율 3의 갤러리 텍스처 추정치는 32.1MB였습니다. 1240×810, 배율 1로 사진을 다섯 번 교체할 때 모듈 화면의 텍스처 추정치는 매번 30.9MB였습니다.

## 갤러리 이미지와 생성 프롬프트

[atlas.webp](../assets/tactile/atlas.webp)는 내장 imagegen으로 생성한 3×3 사진 모음입니다. 아래 프롬프트로 생성된 실제 결과는 1448×1086이며 WebP로 변환했습니다. 나머지 도시·설산·숲 세 장은 [기존 사진과 출처](design.md#배경-사진)를 참고하세요. 기본 배경의 빛줄기는 [시안 코드](../assets/tactile/tactile.js)에서 직접 그립니다.

```text
One single 4:3 landscape photographic texture atlas, high resolution 2400 x 1800. Precisely aligned three columns by three rows of different full-bleed independent rectangular photographs, all nine cells EXACTLY the same size, no gutters whatsoever. The seams fall at 1/3 and 2/3. No dividers, no frames, no lettering, no labels, no graphic overlays, no rounded corners, no vignetting, no people or logos. A fine-art documentary photography collection of light and the elements. Crisp, rich natural colors, analog film sensibility. Each tile is a landscape photo with one visually clear scene and enough contrast.
Top row, left to right: 1 macro closeup of a translucent surf wave spilling white spray in dark navy ocean at twilight with a blush of sun, 2 pure cumulus clouds sunlit against a rich cobalt sky from above, 3 wide angle of aerial yellow lights of cars streaking through a dark city interchange at night.
Middle row: 4 tactile polished chrome twisted metal sculpture macro, rippling silver reflections in charcoal studio, 5 majestic icy snowy alpine peaks in fragile pink dawn light with a centered summit, 6 Milky Way rising in an ultramarine night sky with a thin golden horizon above distant black islands.
Bottom row: 7 blue-green choppy ocean foam seen from very low on the water, distant blue horizon near upper third, 8 aerial airplane window view over clouds, elegant white wing tip going into the left upper half of tile, 9 abstract macro of the fiery orange and gold folded sandstone walls of a slot canyon. Equal rectangular tile widths and heights are essential.
```
