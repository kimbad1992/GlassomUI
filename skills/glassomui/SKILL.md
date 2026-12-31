---
name: glassomui
description: 'GlassomUI(글래썸UI, 글래썸 UI) 시연 재현, 새 앱 제작, 기존 앱에 프리즘·듀·택타일 적용, 실제 연동 및 디자인 검증에 사용한다. Use for GlassomUI demo reproduction, web, React, Vue, Android Compose, SwiftUI and GLSL integration, accessibility and visual regression checks.'
---

# GlassomUI 4.3.0

앱의 기능·문구·데이터·접근성 이름을 유지한다. [공식 토큰](tokens.json)과 [화면 구성 규칙](references/design.md)을 사용한다. 글자, 아이콘, 포커스, 입력은 유리와 같은 요소 안의 평평한 전경에 둔다.

## 요청부터 구분하기

스킬 폴더 전체가 필요하다. `KIT`에 이 파일이 있는 폴더의 절대 경로를 지정하고 **사용자의 작업 폴더에서** 실행한다. 저장소, 완성된 시연 ZIP, 네트워크 없이 Python 3.9 이상으로 내보낼 수 있다. Windows에서는 Python 실행 경로를 맞춘다. 브라우저 검사는 별도 [준비](references/verification.md#준비)가 필요하다.

| 목적 | 출발점 | 완료 확인 |
| --- | --- | --- |
| 시연 그대로 | 아래 표에서 장면을 먼저 고른다. 단일 HTML은 열람용, `project --preset`은 수정용이다. | 같은 사진·크롭, 장면 CSS, 글꼴, 테마, 마감, 불투명도, 뷰포트와 엔진에서 비교한다. |
| 새 앱 | `project`의 여울과 템플릿 또는 `minimal`·`dashboard`에서 시작한다. | 실제 데이터와 화면 흐름을 연결하고 주요 버튼·키보드·좁은 화면을 시험한다. |
| 기존 앱 | 앱에서 실제로 쓰는 진입점과 설정 복원 코드를 찾는다. 첫 도입이면 [적용 전 기록](references/verification.md#처음-도입할-때)을 남기고 `web`을 빈 경로에 내보낸다. | 원본의 동작과 문구를 보존하고 지정한 각 판과 입력을 검사한다. 앱 파일을 통째로 교체하지 않는다. |
| 연동 점검 | 실제 로드한 CSS·JS와 키트 버전, 커밋 또는 파일 해시를 기록한다. | [검증 절차](references/verification.md)대로 요청값·실제값과 대체 경로를 구분한다. 검사만 요청받으면 앱을 수정하지 않는다. |

이미 적용한 화면의 회귀 검사에서는 승인한 기준을 교체하거나 픽셀 허용치를 추가하지 않는다. 성능 작업에서 색, 반경, 광학식, 글꼴, 렌더링 배율과 모션을 유지한다.

## 스타일 선택

사용자가 지정한 이름을 아래 한 값으로 정규화한다. 예를 들어 `$glassomui 기존 앱의 설정 화면에 택타일을 적용해 줘`는 `tactile`을 뜻한다. 밝기 설정 `theme: 'light' | 'dark' | 'auto'`와 재질 설정 `style`을 구분한다.

| 요청 | 내보내기와 웹 `style` | Android | Apple | 확인할 특징 |
| --- | --- | --- | --- | --- |
| Prism · 프리즘 | `prism` | `GlassStyle.Prism` | `GlassomStyle.prism` | 맑고 볼록한 렌즈 |
| Dew · 듀 | `dew` | `GlassStyle.Dew` | `GlassomStyle.dew` | 부드러운 흐림, 색 분산 없는 곡면 |
| Tactile · 택타일 | `tactile` | `GlassStyle.Tactile` | 없음 | [마감, 물결과 3D 미디어](references/tactile.md) |

- 선택을 생략한 새 앱은 Prism이다. 기존 앱에서는 앱의 명시적 설정과 저장된 선택을 유지한다. 여러 스타일을 비교해 달라는 요청이면 같은 콘텐츠로 스타일별로 내보낸다. 알 수 없는 이름을 Prism으로 치환하지 않는다.
- 요청한 스타일로 내보내고 앱의 마운트 옵션, 상태 복원, 초기 선택 버튼과 검증 설정을 함께 확인한다. 저장된 사용자 값을 지우지 않는다. **요청한 스타일과 실제 스타일, 엔진, 대체 경로**를 결과에 적는다. Apple은 Prism과 Dew를, GLSL은 Prism만 지원한다. 지원하지 않는 조합은 내보내기 전에 알리고 해당 플랫폼에서 다른 재질이 적용됐다고 보고하지 않는다.

## 웹

[웹 적용법](references/web.md)을 읽고 다음 중 하나를 선택한다. 예시는 POSIX 셸이다. `KIT`에는 실행 중인 이 스킬의 실제 경로를 넣는다.

```sh
KIT="/absolute/path/to/glassomui"
python3 "$KIT/scripts/export.py" project my-app --preset home --style tactile
python3 -m http.server 8000 --bind 127.0.0.1 --directory my-app
```

사진과 영상이 있는 편집본은 위처럼 로컬 HTTP로 열고, 단일 HTML은 직접 연다. 아래 표의 명령 앞에는 `python3 "$KIT/scripts/export.py"`를 붙인다.

| 보여 줄 화면 | 단일 파일 | 편집할 앱 폴더 |
| --- | --- | --- |
| 우리 집 | `demo home.html --style dew` | `project house --preset home --style dew` |
| 빛의 물결 | `tactile wave.html` | `project wave --preset tactile-wave` |
| 3D 사진·영상 벽 | `tactile wall.html --view gallery` | `project wall --preset tactile-gallery` |
| 빛의 산책 | `tactile scroll.html --view scroll` | `project walk --preset tactile-scroll` |
| 여울과 예제 4종 | 폴더에서 `index.html` 열기 | `project app --style prism` |
| 기본 화면 또는 대시보드 | 폴더에서 `index.html` 열기 | `project app --preset minimal` 또는 `--preset dashboard` |

3D 벽은 `node "$KIT/scripts/check-tactile.mjs" wall --gallery-only`로 검사한다. 이 장면은 일반 캔버스를 숨기고 전용 렌더러를 쓴다. 동작 줄이기에서는 정적인 사진 목록으로 바뀐다.

`gallery still.html`은 평면 사진 렌즈 STILL이다. 디자인 카탈로그는 `catalog catalog.html`, 광학 홈랩은 `prism prism.html`이다. 기존 웹 앱용 `web my-kit --style tactile`에는 시연의 HTML·사진·영상·글꼴·장면 CSS가 포함되지 않는다.

- 지정한 카드에는 `data-xg-pane`을 붙이고 글자와 입력을 그 안에 둔다. 실제 사진은 디코딩 후 `background`로 넘긴다. CSS 배경, 필터를 적용한 DOM이나 일반 이미지를 엔진이 자동으로 읽지 않는다. [사진·캔버스 연결](references/web.md#실제-사진과-필터-연결)을 따른다.
- 기존 코드에 `style`이 있으면 그 값이 내보낸 기본값에 우선한다. 새 루트의 예는 `GlassomUI.mount(root, {style:'tactile'})`이다. 사용 중인 루트에서는 `ui.update({style:'tactile'})`을 호출한다. 설정을 읽어 다시 덮어쓰는 경로도 확인한다.
- `glassomui-all.css`와 `glassomui.js` 또는 `glassomui.mjs`를 같은 내보내기에서 사용한다. ES 모듈은 TypeScript 선언을 포함한다. React·Vue·SSR에서는 브라우저에서 DOM 연결 후 한 번 마운트하고 해당 루트를 제거할 때 `destroy()`한다.
- 구형 Android WebView가 `@layer`를 무시해 버전 토큰과 조작부가 사라지면 [보조 CSS](references/web.md#구형-android-webview)를 검토한다. 실제 호스트의 캔버스 크기와 스위치 양쪽 위치를 확인한다.
- 웹 API의 기본 불투명도는 50이다. 프로젝트·데모·카탈로그는 처음 여는 스타일에 22를 지정한다. 다른 스타일로 처음 전환하면 50부터 시작하고 각 값을 따로 기억한다. Canvas 2D에서는 Dew가 Prism으로 대체되고 Tactile은 정적 굴절을 쓴다. `ui.requestedStyle`, `ui.style`, `ui.engine`, `data-xg-render`를 확인한다.
- 한 화면에 별개 루트가 여러 개면 서로 형제 관계로 둔다. 겹칠 카드는 실제 그릴 순서로 배치한다. CSS로 형제 카드의 앞뒤를 바꾸는 앱에는 필요할 때만 부모에 `data-xg-stack="z-index"`를 지정한다. 독립적인 시트는 루트 안에서 카드 옆에 `data-xg-float`로 둔다. 같은 카드 안에 유리와 흰 테두리를 반복해서 쌓지 않는다.
- 드래그할 때 판과 글자를 담은 노드의 위치를 함께 갱신한다. DOM 변경, 스크롤, CSS 전환은 자동 감지한다. 앱이 제어하는 Web Animations는 시작·재생 재개·키프레임 교체 직후 `refresh()`로 알린다. `refresh()`는 다음 프레임, `render()`는 즉시 그리기, `invalidate()`는 배경 내용이 바뀔 때 쓴다. 복사 직전에만 필요한 즉시 그리기를 매 프레임 중복 호출하지 않는다.
- 스크롤할 때만 글자와 유리가 어긋나면 [스크롤되는 영역](references/web.md#문서와-내부-목록을-스크롤할-때)을 먼저 확인한다. 고정 캔버스를 둔 루트는 `data-xg-scroll="viewport"`, 내부 스크롤 요소는 `data-xg-scroll="self"`로 지정한다. 적용 전후를 [휠 검사](references/verification.md#휠-입력으로-확인하기)와 기기별 표시 간격으로 비교한다.

### Tactile 시안

[마감과 입력](references/tactile.md)을 확인한다. **대표 사진 전체가 휘고 포인터를 멈춘 자리에도 굴곡이 남아야 하면 `data-xg-finish="spectrum"`**을 쓴다. 색 번짐을 줄이는 작은 사진 타일은 `clear`, 목록과 조작부는 `soft`다. 포인터 이동·정지·이탈과 누른 곳에서 퍼지는 파동을 확인한다. 3D 벽은 전용 렌더러와 미디어까지 함께 내보낸다.

## 네이티브와 독립 렌더러

[네이티브 적용법](references/native.md)에서 플랫폼에 맞는 예제, 좌표와 입력 텍스처를 확인한다. `python3 "$KIT/scripts/export.py" android android-kit --style tactile`처럼 대상 하나와 새 경로를 지정한다.

| 내보내기 | 앱에 연결할 항목 | 실제 경로 확인 |
| --- | --- | --- |
| `android` | `GlassomBackdrop`과 Compose 키트 또는 `GlassomScene.bindTo(GlassOptics)`를 사용하는 Views. 기본 Prism 22, Dew와 Tactile 50 | 그리기 후 `getLastSurfacePath()`. API 31·32는 비트맵, 33 이상은 지원되는 가속 캔버스에서 AGSL |
| `apple` | Swift 파일 다섯 개와 `GlassomUI.metal`을 같은 앱 타깃에 추가하고 `GlassomBackdrop` 안에서 `.glassomPane(...)`을 붙인다. iOS 17·macOS 14 이상. 기본 Prism 22, Dew 50 | 실제 빌드와 실행 화면. 좌표로 그리는 `.glassomUI(...)`는 배경 좌표까지 확인 |
| `glsl` | Prism용 `glass.frag`, 동일 좌표의 `sharp`, `mist`, `illumination` | 실제 호스트 프로그램의 컴파일, 링크, 텍스처와 출력 확인 |

## 디자인과 검증

- 브랜드 색과 글꼴은 공식 슬롯을 사용한다. 조작 영역은 44px·dp·pt 이상으로 유지한다. [아이콘](assets/web/glassomui-icons.svg)은 24×24, 선 두께 1.85 기준이다. 고대비, 동작 줄이기, 투명도 줄이기와 강제 색상을 우선한다.
- [광학 규격](references/optics.md)의 네 도형, 윤곽선 반사, 색 분산과 겹침 방식을 유지한다. 라이트 테마의 유리 밖 사진을 보정하거나 유리 위에 불투명 채움, 흰 선, 추가 `backdrop-filter`를 덧대지 않는다. Dew의 곡선 보정은 렌더러에서 처리한다.
- 실제 앱에서 [검증 설정](references/verification.md)을 만들고 `node "$KIT/scripts/verify-project.mjs" --config <설정.json>`을 실행한다. 재현 가능한 테스트 데이터와 안전한 조작을 선택한다. 웹에서는 모든 마운트 루트와 예상 상태, 이동하는 판·글자 쌍을 지정한다. 원본과 같은 상태에서 PNG 전체를 비교하고 겹침 순서 변경, 빠른 반전, 최종 위치, 정지 상태도 확인한다. 각 이동 단계가 고정되고 다른 부분이 움직이지 않으면 `motion.composite`로 [브라우저 합성 화면](references/verification.md#드래그-중-합성-화면)까지 대조한다.
- 웹의 빠른 점검은 `node "$KIT/scripts/check-ui.mjs" wave/index.html --style tactile --expect-pane '#wave' --live`처럼 실제 카드 선택자로 실행한다. 닫힌 대화상자는 `verify-project.mjs`에서 여는 조작과 `roots[].panes`를 지정한다. 시연 재현은 `node "$KIT/scripts/check-presets.mjs" comparison`, Tactile 입력은 `node "$KIT/scripts/check-tactile.mjs" wave`로 확인한다.
- 네이티브 소스 점검은 `node "$KIT/scripts/check-native.mjs" --platform android <앱 소스 경로>` 또는 `--platform apple`이다.
- 세 스타일을 내보내 검사하려면 `node "$KIT/scripts/check-styles.mjs" style-results --examples`를 쓴다. [검사 준비와 기준 비교](references/verification.md)를 따른다. 키트 자체의 회귀 검사에는 `python3 "$KIT/scripts/sync_tokens.py" --check`와 `node "$KIT/scripts/check.mjs"`를 쓴다.
- 종료 코드 0은 통과, 1은 실패, 2는 미검증이다(`verify-project.mjs` 기준). 보고서와 실패한 상태, 기준·결과·차이 이미지 경로를 함께 전달한다. 소스 확인, 실구동, 렌더링 10ms, 물리 입력부터 첫 화면 변화까지 10ms, 기기 최대 주사율은 각각 판정한다. 측정하지 못한 항목과 이유를 명시한다.
