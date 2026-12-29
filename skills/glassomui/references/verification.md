# 적용한 프로젝트 검증

앱의 테스트 주소나 내보낸 HTML에서 실제 동작을 검사한다. 변경 전에 원본을 같은 조작으로 촬영한다. 출시 화면을 바꿀 권한을 확인하고 운영 데이터에 영향을 주지 않는 테스트 계정과 데이터를 사용한다. 화면과 오류 메시지가 결과 폴더에 남으므로 공유 범위를 확인한다.

## 준비

- Python 3.9 이상, Node.js, 웹 검사에는 Playwright와 Chromium, PNG 비교에는 `pngjs`를 쓴다. 이 작업은 Node 22, Playwright 1.52, pngjs 7에서 확인했다. 기존 앱의 패키지 관리 방식을 따른다.
- 모듈은 **명령을 실행하는 폴더**부터 찾는다. 별도 설치라면 `PLAYWRIGHT_MODULE`과 `PNGJS_MODULE`에 모듈의 절대 경로를, `CHROMIUM_PATH`와 `PYTHON`에 실행 파일의 절대 경로를 지정한다. `REQUIRE_WEBGL=1`은 일반 화면에 WebGL 2를 요구한다. 미지정 또는 `0`이면 허용한 대체 경로도 검사한다.
- 입력 파일은 UTF-8 JSON이다. 상대 경로는 **설정 파일의 폴더**를 기준으로 해석한다. 공백이 있는 명령 인수는 따옴표로 묶고 Windows의 JSON 경로에는 `/`를 써도 된다. 설정에서 셸 명령을 실행하지 않는다.

새 테스트 폴더에서 시작하는 예시다. `/path/to/glassomui`를 `SKILL.md`가 있는 폴더로 바꾼다. Windows에서 필요하면 `python3`을 `python`으로 바꾼다.

```sh
KIT="/path/to/glassomui"
npm install --no-save --package-lock=false playwright pngjs
npx playwright install chromium
python3 "$KIT/scripts/export.py" project app --style prism
node "$KIT/scripts/check-ui.mjs" app/starter-minimal.html --style prism
```

## 스타일과 내보내기 검사

스킬만 설치한 환경에서 아래 명령을 실행한다. 출력은 새 폴더에 남긴다. WebGL 2가 제공되는 Chromium에서 가속 경로를 확인하고 별도 페이지에서 강제로 Canvas 2D와 강제 색상 경로를 확인한다.

```sh
node "$KIT/scripts/check-presets.mjs" scenes
node "$KIT/scripts/check-styles.mjs" reports --examples --measure
python3 "$KIT/scripts/export.py" tactile gallery.html --view gallery
node "$KIT/scripts/check-tactile.mjs" gallery.html --measure
```

- `check-presets.mjs`는 ‘우리 집’의 독립 HTML과 편집본을 별도로 생성한다. Chromium에서 390×844와 1280×800, DPR 1, 동작 줄이기, WebGL 2로 초기 사진, Pretendard, 테마, 불투명도와 실제 스타일을 확인하고 모든 RGBA 픽셀을 대조한다. 편집본은 다시 열어 안정성도 확인한다. `--reference /path/to/trusted/glassomui`를 주면 해당 키트의 내보내기 스크립트를 실행해 비교용 HTML을 만든다. 신뢰하는 버전만 고른다. 같은 키트끼리의 일치는 내보내기 경로의 일관성만 보여 준다. 동작과 이전 버전의 보존은 별도로 검증한다.
- `check-styles.mjs`는 기본 앱과 세 스타일의 새 프로젝트, 템플릿, 기존 ES 모듈 호스트, 독립적인 두 루트, 판 중첩, 입력, 모드 전환, 복원과 정리를 검사한다. Android 기본값은 내보낸 소스에서 확인하므로 기기 실행 증거는 별도로 확보한다. `--examples`는 데모·카탈로그·STILL까지 검사한다.
- 기존 버전의 스킬 사본이 있으면 `--reference /path/to/v4.1.0/glassomui`로 같은 HTML의 Prism·Dew 화면을 비교한다. 비교할 번들은 `reference`에 내보내고 실패 시 양쪽 PNG를 보관한다.
- `--measure`의 포인터 이동과 시안별 rAF 간격은 프레임 진단용이다. 물리 입력 지연과 표시 주사율은 [별도로 측정](measurements.md)한다.
- `check-ui.mjs <경로> --style tactile`은 모든 루트의 요청값과 결과가 Tactile이어야 통과한다. 여러 스타일을 섞은 앱은 아래 설정처럼 루트별로 지정한다. 후속 전환은 `expect`로 해당 루트의 `data-xg-style`과 컨트롤 상태를 확인한다.
- 번들 검사는 스킬의 공식 파일이나 `--style`로 만든 세 가지 기본값만 인식한다. 같은 페이지에 다른 버전의 렌더러를 중복으로 넣지 않는다. 최종 빌드에서 파일이 합쳐지거나 압축되면 실제 출력의 해시를 지정한다.

### 판과 동작 확인

```sh
python3 "$KIT/scripts/export.py" project wave --preset tactile-wave
node "$KIT/scripts/check-ui.mjs" wave/index.html --style tactile --live --expect-pane '#wave[data-xg-finish="spectrum"]'
```

3D 벽은 기본 캔버스를 숨기고 별도 장면을 그린다. 일반 검사는 이 화면을 미검증으로 분류한다. `node "$KIT/scripts/check-tactile.mjs" wall --gallery-only`로 영상 변화, 사진·영상 굴절, 드래그, 터치와 대체 경로를 확인한다. WebGL 2가 없어 3D 검사를 건너뛰면 종료 코드는 2다.

기본 검사는 동작 줄이기 상태다. `--live`는 일반 모션 설정으로 실행해 활성 상태와 Tactile의 WebGL 2 경로를 확인한다. `--expect-pane`을 여러 번 지정할 수 있다. 각 선택자는 화면에 보이는 최상위 판 하나를 가리켜야 한다. 이 검사는 DOM과 렌더러 상태를 읽으므로 실제 픽셀이나 포인터 반응은 별도로 검사한다. 선택한 판이 누락되면 1, 오류 없이 빈 루트·닫힌 시트만 있거나 단색 대체 상태이면 2다. 시트를 열거나 화면을 스크롤해야 보이는 판은 아래 `roots[].panes`에 넣는다. 각 선택자가 조작 전후 중 적어도 한 상태에서 해당 루트에 보여야 한다. 강제 색상 모드에서는 단색 대체 동작을 평가한다.

## 처음 도입할 때

GlassomUI가 아직 없는 웹 화면은 `"mode": "before"`로 기록한다. 아래 예시의 이름과 기대값을 실제 앱에 맞추고 `node "$KIT/scripts/verify-project.mjs" --config before.json`을 실행한다.

```json
{
  "platform": "web", "mode": "before", "target": "old-app/index.html", "ready": "#save",
  "build": "before-1", "device": "desktop-chromium", "scenario": "save",
  "actions": [{"type": "click", "target": "#save", "expect": {"target": "#status", "text": "저장됨"}}],
  "output": "reports/before"
}
```

`original/state-*.png`와 `original/scenario.json`을 보관한다. 이 모드는 루트, 엔진, 유리 에셋을 요구하지 않는다. 동작 확인은 `checks.original`에 기록하고 픽셀 회귀는 미검증으로 둔다. 적용 후에는 `mode`를 지우고 `roots`, 새 `build`와 `output`을 지정해 같은 동작을 실행한다. 원래 화면과 새 화면의 의도한 차이, 텍스트·입력·레이아웃 보존을 검토한다. 이후 회귀 검사는 검토한 적용본의 `visual/`을 기준으로 한다.

## 웹 설정 예시

위 테스트 폴더의 `project.json`에 저장한다. 실제 앱에서는 `target`, `ready`, `roots`, `actions`와 빌드·기기·시나리오 식별자를 바꾼다.

```json
{
  "platform": "web",
  "build": "starter-1",
  "device": "desktop-chromium",
  "scenario": "starter-theme",
  "target": "app/starter-minimal.html",
  "ready": "#app[data-xg-root]",
  "roots": [{ "selector": "#app", "style": "prism", "engine": "webgl2", "panes": ["#app article"] }],
  "actions": [{
    "type": "click",
    "target": { "role": "button", "name": "테마 전환" },
    "expect": { "target": "#app", "attribute": "data-xg-theme", "equals": "light" }
  }],
  "output": "reports/original"
}
```

```sh
node "$KIT/scripts/verify-project.mjs" --config project.json
```

1. `summary.txt`와 `report.json`에서 `project`, `accessibility`, `pixels`와 `motion`을 각각 확인한다. 처음에는 기준이 없어서 `pixels`가 미검증이다. 위 예제는 카드를 옮기지 않으므로 `motion`도 미검증이다.
2. 원본에서 세 번의 독립 촬영 결과가 같고 `visual/manifest.json`의 `stable`이 참인지 확인한다. 원본 이미지와 조작 결과를 검토한 뒤 승인한 폴더만 기준으로 보존한다.
3. 후보를 설치해 같은 경로에서 열거나 `target`을 바꾼다. `build`를 후보로 바꾸고 `"baseline": "reports/original/visual"`을 추가한다. `output`을 `reports/candidate`로 바꿔 다시 실행한다. 기존 출력 폴더는 덮어쓰지 않는다.
4. 기기·브라우저·뷰포트·폰트·엔진·동작 이력이 같을 때만 온전한 8비트 PNG의 모든 RGBA 값을 비교한다. 다른 픽셀이 하나라도 있으면 실패다. `visual/`의 `state-*.png`, `original-state-*.png`와 `diff-state-*.png`를 확인한다. 크기가 다르면 원본과 결과를 대조한다. 기준을 자동 갱신하지 않는다.

| 입력 | 선택 방법 |
| --- | --- |
| `target` | 로컬 HTML 또는 테스트용 HTTP(S) 주소. 로컬 파일은 해당 폴더만 임시 루프백 서버로 연다. 공통 리소스가 상위에 있으면 필요한 정적 파일만 포함하는 `webRoot`를 지정한다. 해시는 `fragment`에 넣는다. |
| `ready`, `target`(조작) | 보이는 요소 하나를 가리키는 CSS 선택자 또는 `{"role":"button","name":"열기"}`. 로그인이 필요하면 테스트용 진입점을 준비한다. 새 브라우저 컨텍스트에서 서비스 워커를 차단한다. |
| `roots` | 마운트된 루트를 빠짐없이 CSS 선택자로 지정한다. 초기 `style`은 `prism`, `dew`, `tactile` 중 하나다. 앱 자체가 잘못된 스타일을 요청하면 대체 경로로 인정하지 않는다. `engine`은 선택 사항이다. 실제 대체 경로를 허용하려면 `allowFallback: true`를 명시하고 엔진 요구와 충돌하지 않는지 확인한다. Dew가 Prism으로 대체된 결과는 별도 기록한다. |
| 화면 | 기본 `width` 1280, `height` 800, `dpr` 1, `locale` ko-KR, `timezoneId` Asia/Seoul, `timeout` 10000ms. 정지 촬영은 `clock` 기본값 `2026-01-15T03:21:00Z`를 사용한다. 작은 화면과 소수 배율은 각기 새 설정과 출력 경로로 돌린다. |
| `evidence` | 선택 입력이다. [기기 측정 형식](measurements.md)에 맞는 JSON 파일 경로다. |
| `fullRaster` | 선택 입력이며 기본값은 `false`다. Chrome에서 흐림 효과 주변의 차이가 같은 빌드에서도 나타나면, 원본과 후보에 모두 `true`를 지정해 브라우저의 부분 갱신을 끄고 따로 확인한다. |

부분 갱신의 영향은 기존 결과를 보존하고 원본부터 **새 출력 경로**에 촬영해 확인한다. 이 옵션은 정지 화면을 촬영하는 브라우저에만 적용한다. 서로 다른 설정으로 찍은 두 화면은 미검증으로 남긴다. 별도 촬영에서 픽셀이 일치해도 기본 설정에서 나온 차이의 위치, 재현 조건과 원본 재현 여부를 함께 기록한다.

### 조작과 전경 추적

`click`, `press`, `range`는 조작 전에는 거짓이고 조작 후에도 유지되는 `expect`가 필요하다. 한 번에 `visible`, `text`, `attribute`와 `equals`의 조합, `value` 중 한 조건만 고른다. 슬라이더는 앱에서 바뀐 출력이나 `aria-valuetext`를 확인한다. `scroll`에는 실제 스크롤되는 요소와 수직 거리 `dy`를 쓴다. `drag`는 기본 12단계로 이동한 뒤 역방향으로 돌아온다. `reverse: false`이면 이동한 위치에서 손을 뗀다.

홈랩은 `python3 "$KIT/scripts/export.py" prism home.html`로 만든다. 작은 화면에서 수평 여유가 적으면 `delta`를 세로 이동으로 바꾼다.

```json
{
  "platform": "web",
  "build": "home-1",
  "device": "desktop-chromium",
  "scenario": "home-reverse",
  "kind": "home",
  "target": "home.html",
  "fragment": "home",
  "ready": "#prism-glassom[data-ready]",
  "roots": [{ "selector": "#prism-glassom", "style": "prism", "engine": "webgl2" }],
  "actions": [{
    "type": "drag",
    "target": ".pg-grip",
    "delta": [128, 0],
    "steps": 12,
    "motion": { "pane": ".pg-deck", "foreground": ".pg-copy strong", "composite": true }
  }],
  "output": "reports/home"
}
```

- 일반 앱에서 `motion.pane`은 최상위 `[data-xg-pane]` 하나, `motion.foreground`는 그 안의 글자나 아이콘 하나를 가리킨다. 두 값은 CSS 선택자다. 드래그하려는 요소가 다른 판에 가리거나 화면 밖으로 나가지 않게 한다.
- 일반 모션에서 셰이더로 보낸 사각형과 DOM 전경의 이동량을 추적한다. 같은 크기의 판이 여럿이면 정지한 나머지 판을 먼저 하나씩 대조한다. 남은 사각형이 하나일 때 그 위치를 검사한다. 위치까지 겹치거나 다른 판도 움직여 구별할 수 없는 경우, 중첩된 강조, Canvas 2D 등은 미검증으로 남긴다. 좌표 반올림 한계는 제출 위치에만 적용한다. 실제 표시 동기화는 `sync`로 따로 검사한다.
- 동작 줄이기 상태에서 정지 화면을 촬영하고 강제 색상에서 단색 대체와 입력 동작을 점검한다. 강제 색상에서 유리 투명도 조작부가 비활성화되는지 확인한다. 키보드 포커스와 스크린 리더의 읽기 순서도 실제 앱에서 점검한다.

### 드래그 중 합성 화면

각 단계에서 판이 곧바로 한 위치로 이동하고 나머지 화면이 고정되는 앱에는 위 예시처럼 `motion.composite`를 켠다. 원본과 후보에 같은 설정을 쓴다. 검사기는 일반 입력 측정을 마친 다음 별도의 두 브라우저 컨텍스트에서 **설정한 조작 전체를 두 번 더 실행**한다. 반복해도 안전한 테스트 데이터만 사용한다. 기본값은 꺼짐이다.

1. 버튼을 누른 상태에서 출발 위치, 각 이동 지점, 되돌아오는 지점의 전체 화면을 두 번씩 촬영한다. 위치마다 두 이미지의 모든 RGBA 값이 일치해야 한다.
2. 같은 조작을 반복하며 Chromium이 전송한 합성 화면을 수집한다. 연속으로 중복된 장면을 제외한 순서가 첫 촬영과 일치해야 한다. 조건이 같은데 어느 정지 화면과도 일치하지 않는 픽셀이 있으면 실패다.
3. `checks.composite.drags`의 `expected`, `observed`, `mismatches`와 `frames`를 확인한다. `composites/<조작 번호>/`의 `pose-*.png`와 `unexpected-*.png`를 대조한다. 조작 번호는 0부터 시작한다. 최초 오류는 `difference`에 가장 가까운 정지 화면, 다른 픽셀 수, 첫 좌표와 최대 채널 차이를 기록하고 `diff.png`에 표시한다. 가장 가까운 장면은 원인을 파악하는 용도로만 쓴다.
4. 같은 위치에서 두 번 찍은 사진이 다르거나 재실행한 양 끝이 달라지면 `instability`를 확인한다. 처음 흔들린 정지 화면과 달라진 시작·종료 화면마다 원래 위치의 `pose`, 실제 `file`, 단계 번호 `step`, 픽셀 수 `pixels`, 첫 좌표 `first`, 최대 채널 차이 `maxDelta`와 `diff-*.png`를 남긴다. 크기가 바뀌면 두 크기만 기록한다. 한 픽셀만 달라도 미검증으로 유지한다.

네 위치 이상을 구분할 수 없거나 한 단계에서 움직임이 보이지 않으면 미검증이다. 정지 화면이나 재실행한 양 끝의 상태가 다를 때, 전송에서 장면이 빠졌을 때도 미검증이다. 수집 한도는 조작마다 2,400장 또는 Base64 128MiB다. 시계, 영상, 관성 이동, 연속 보간이 있는 장면은 독립된 고정 테스트 화면에서 재현하거나 별도의 영상으로 검사한다. 화면이 바뀌는 실제 앱을 가리거나 기준 이미지를 덮어쓰지 않는다.

이 검사는 브라우저가 보낸 장면의 일부를 대조한다. 미수집 프레임의 일치, 물리 입력 지연, 최종 디스플레이의 표시 주기와 동기화는 [기기 측정](measurements.md)에서 따로 확인한다.

### 휠 입력으로 확인하기

`scroll`은 앱에서 즉시 이동한 결과만 확인한다. 휠을 움직이는 순간에 글자와 유리가 벌어지는지 확인할 때는 `wheel`을 사용한다. 예를 들어 내보낸 `list-filter.html`을 너비 390, 높이 500, 배율 1로 열고 다음 조작을 `actions`에 넣는다.

```json
{
  "type": "wheel",
  "target": "html",
  "at": [4, 160],
  "delta": [0, 36],
  "steps": 6,
  "reverse": true,
  "motion": { "pane": "article", "foreground": "article h2", "composite": true }
}
```

- `target`은 문서 또는 내부 스크롤 요소다. `at`은 브라우저 내용 영역의 왼쪽 위에서 잰 CSS 픽셀 좌표다. 첫 이동 전에 그 위치로 포인터를 옮긴다. 팝업과 중첩 목록이 휠을 먼저 받는지 확인한다.
- `delta`는 한 축에만 지정한 **전체 거리**다. 위 설정에서는 6px씩 6번 내리고 역방향으로 되돌린다. 가로로 36px 이동하려면 `[36, 0]`을 쓴다. 단계 수는 3~120, 기본 6이다. 한 단계가 정수 픽셀이어야 한다. `reverse`의 기본값은 `true`다.
- 검사기는 선택한 스크롤 요소가 매 단계 지정한 좌표에 도달했는지 확인한다. 실제 범위가 짧거나 스크롤 스냅 때문에 해당 위치로 갈 수 없으면 경로를 조정한다. 이동하는 판과 그 안의 글자를 지정한다. 포인터가 머문 곳의 호버 효과나 가려진 글자에도 유의한다.
- 합성 화면 대조는 [드래그 검사](#드래그-중-합성-화면)와 같은 방식으로 조작 전체를 다시 실행한다. 결과는 `checks.composite.wheels`에 남는다. 프로그램이 이동을 완료한 뒤에만 검사해서 건너뛴 중간 프레임도 여기서 찾을 수 있다. `submissionWaitMs`의 시작은 해당 요소의 스크롤 이벤트다. 휠 장치를 움직인 시각과 구분한다. 관성·부드러운 이동은 중간 위치가 더 많으므로 고정 지점 비교 대상에서 뺀 뒤 연속 이동을 별도로 관찰한다.

### 겹침과 순서

일반 웹 화면에서 각 루트의 `overlap.pairs`는 화면 안에 있는 형제 카드의 경계 상자가 교차하는 쌍의 수다. 세 장이 전부 맞물리면 세 쌍이다. `overlap.inversions`는 CSS의 `z-index`나 flex·grid의 `order`가 DOM과 반대인 쌍의 수다. 두 값은 위치를 바꿔야 하는 지점의 단서다. 둥근 모서리와 잘린 부분의 실제 교차 면적은 화면 비교로 확인한다.

순서가 다른데 [CSS 순서 옵션](web.md#두-장-이상-겹치는-화면)이 꺼져 있으면 `warnings`에 최대 여덟 쌍을 남긴다. 이 경고만으로 검사를 실패 처리하지 않는다. 각 층을 앞으로 가져온 직후, 뒤로 돌린 직후와 스위치를 바꾼 뒤를 캡처해 유리, 글자, 조작부를 함께 비교한다. 별도 캔버스를 사용하는 시트는 직접 열고 닫아서 검사한다.

### 번들 확인

직접 내보낸 JS, ES 모듈과 통합 CSS 또는 분리 CSS의 내용을 확인한다. 분리 CSS는 토큰, 기본, 키트 순서로 로드하고 Dew 사용 시 마지막에 Dew를 추가한다. 같은 버전이어도 내용이 달라지면 원본을 확인한다. 이전 빌드의 기준 화면을 만들 때는 그 빌드에 해당하는 파일을 사용한다.

통합 CSS 또는 분리한 원본 CSS 묶음을 검사한다. 앱에서 구형 WebView용 `glassomui-webview.css`도 로드하면 현재 스킬로 생성한 보조 파일과 일치하는지 확인한다. 보조 파일만 로드하면 실패한다.

번들러가 파일을 합치거나 변환한 경우 검토한 빌드 산출물의 해시를 `assets.js`와 `assets.css`에 각각 문자열 배열로 지정한다. UTF-8 텍스트의 줄 끝을 LF로 통일하고 양 끝 공백을 제거한 SHA-256 소문자 64자리 값이다. 각 항목은 로드된 파일과 대응해야 한다. 비활성 스타일과 인쇄 전용 스타일을 구분한다. 검증 실패를 없애기 위해 현재 응답의 값을 그대로 승인하지 않는다.

```sh
node "$KIT/scripts/verify-project.mjs" --assets dist/app.js dist/app.css
```

출력된 `assets` 항목을 프로젝트 검증 설정에 복사한다. 실제로 불러올 파일이 여러 개라면 명령에 공백으로 구분해 함께 적는다. 예를 들어 지연 로드하는 패널을 포함한 경우 패널을 여는 동작까지 설정한다. 이 명령은 선택한 파일을 읽고 JSON을 출력하며 설정이나 기준 화면을 수정하지 않는다.

## Android, Apple, GLSL

호스트에서 기존 빌드와 테스트를 실행하고 필요하면 [네이티브 연결 방식](native.md)을 먼저 확인한다. 아래 설정의 `target`은 Android·Apple 앱 소스 폴더 또는 GLSL의 `glass.frag` 파일이다. 혼합 프로젝트는 플랫폼마다 별도 실행한다.

```json
{
  "platform": "android",
  "build": "sample-1",
  "device": "api37-1080x2400",
  "scenario": "scene-switch",
  "target": "examples/android",
  "baseline": "captures/original",
  "captures": "captures/candidate",
  "evidence": "observations.json",
  "output": "reports/android"
}
```

- 앱 소스에서 연동 흔적을 찾고, 독립 GLSL에서는 제공된 셰이더와 비교한다. 실제 호스트의 빌드와 실구동은 `evidence`에 별도로 기록한다. 입력 자료가 없으면 해당 필드를 생략한다.
- `baseline`과 `captures`에는 같은 기기·설정·상태에서 얻은 PNG를 각각 별도 폴더에 저장한다. 바로 아래의 파일명을 상태별로 맞춘다. 파일명 목록, 크기, 픽셀을 비교한다. 같은 파일을 두 번 가리키거나 비어 있으면 미검증이다.

## 결과 해석

`verify-project.mjs`의 종료 코드 0은 전체 통과, 1은 하나 이상 실패 또는 잘못된 설정, 2는 실패 없이 남은 미검증이다. 개별 항목을 명시하고 실패한 조작과 파일을 함께 보고한다. 예를 들어 화면 비교가 모두 일치하더라도 물리 입력이나 표시 추적이 없다면 종료 코드 2가 정상이다. 진단용 스크립트가 주입된 실행의 처리 시간은 기기 성능 판정에 사용하지 않는다.
