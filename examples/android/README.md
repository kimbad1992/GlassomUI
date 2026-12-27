# GlassomUI Android

Android Studio에서 이 디렉터리를 열고 `:sample`을 실행하세요. 첫 화면에서 도시·호수·숲 사진, 라이트·다크 모드, Prism, Dew, Tactile을 바꿔 볼 수 있습니다. **알림 설정 예시 열기**를 누르면 시트 안의 입력칸, 카드, 시간대 슬라이더와 스위치를 시험할 수 있습니다. 알림 예약과 권한 요청은 필요하지 않습니다.

| Prism · 22% | Dew · 50% | Tactile · 50% |
| :---: | :---: | :---: |
| ![Prism의 볼록한 패널과 투명 손잡이](../../media/android-prism.webp) | ![Dew의 평평한 중심과 흰 손잡이](../../media/android-dew.webp) | ![Tactile의 곡면과 세 줄 홈이 있는 손잡이](../../media/android-tactile.webp) |

같은 도시 사진 위에서 Android 에뮬레이터로 촬영한 Compose 예제입니다. 각 스타일의 첫 불투명도를 그대로 보여 줍니다. [웹에서 같은 불투명도로 비교하기](../../skills/glassomui/references/images/styles.webp)도 가능합니다.

## 시연 APK

[GlassomUI 4.2.0 시연 APK](https://github.com/kimbad1992/GlassomUI/releases/download/v4.2.0/GlassomUI-Android-demo.apk)는 SDK 디버그 키로 서명한 테스트용 빌드입니다. 앱 디버깅은 꺼져 있으며 패키지 ID는 `dev.glassomui.sample.demo`입니다. 아래 개발 빌드와 함께 설치할 수 있습니다. 다른 키로 서명한 동일 패키지가 이미 설치된 기기에서는 서명이 일치해야 업데이트할 수 있습니다.

```sh
# examples/android
./gradlew :sample:assembleDemo :sample:lintDemo
adb install -t sample/build/outputs/apk/demo/sample-demo.apk
adb shell am start -n dev.glassomui.sample.demo/dev.glassomui.sample.MainActivity
```

## 실행

JDK 17 또는 21, Android SDK 36, Android 12(API 31) 이상 기기가 필요합니다. 하드웨어 가속을 지원하는 Android 13(API 33) 이상에서 AGSL 굴절이 동작합니다. API 31·32에서는 비트맵과 색조로 대체합니다.

```sh
# examples/android
./gradlew :sample:installDebug
adb shell am start -n dev.glassomui.sample/.MainActivity
```

## 기본 스타일과 반복 실행

스킬에서 `python3 scripts/export.py android ../android-kit --style tactile`로 내보낸 네 파일을 앱의 Android 소스 세트에 연결합니다. `--style`에는 `prism`, `dew`, `tactile`을 지정할 수 있습니다. 기본값은 Prism입니다. 예제 앱은 `GlassStyle.Default`로 시작하고, 저장된 선택이 있으면 그 값을 우선합니다.

검증 APK를 설치한 에뮬레이터에서 `-e defaults true`를 사용하면 검증 전용 패키지에서 저장된 스타일 없이 시작합니다. `-e tactile true`를 사용하면 기본 순서 뒤에 Tactile 전환, 시트 열기와 닫기, Prism 복원을 추가합니다. 두 번 측정한 결과는 같은 옵션으로 비교합니다.

```sh
adb -s SERIAL shell am instrument -w -e run first -e defaults true dev.glassomui.sample.verification.test/dev.glassomui.sample.SceneProbe
adb -s SERIAL shell am instrument -w -e run all1 -e tactile true dev.glassomui.sample.verification.test/dev.glassomui.sample.SceneProbe
adb -s SERIAL shell am instrument -w -e run all2 -e tactile true dev.glassomui.sample.verification.test/dev.glassomui.sample.SceneProbe
adb -s SERIAL pull /sdcard/Android/data/dev.glassomui.sample.verification/files/all1 all1
adb -s SERIAL pull /sdcard/Android/data/dev.glassomui.sample.verification/files/all2 all2
node ../../tools/tests/android-probe.mjs all1 all2 compare-all --tactile
```

## Android WebView에서 중첩 카드 검사

`-PglassomProbe`를 지정해 빌드한 검사 APK에는 [시험 화면](sample/src/androidTest/assets/stack.html)과 스킬의 통합 CSS 및 JS가 들어갑니다. 파일, 콘텐츠 URI와 네트워크에 대한 WebView 접근을 끄고 로컬 HTML을 로드합니다. 아래의 검증용 빌드 절차로 앱과 검사 APK를 모두 설치한 뒤 다음을 실행하세요.

```sh
adb -s SERIAL shell am instrument -w -e run stack -e web true dev.glassomui.sample.verification.test/dev.glassomui.sample.SceneProbe
adb -s SERIAL pull /sdcard/Android/data/dev.glassomui.sample.verification/files/stack stack
node ../../tools/tests/webview.mjs stack stack-check
```

세 스타일을 모두 검사할 때는 양쪽 실행 명령에 `-e tactile true`를 추가합니다. 이전 버전과 비교할 때는 공통으로 제공하는 스타일을 검사합니다. CSS 계층을 지원하지 않는 WebView는 [보조 CSS 생성 방법](../../skills/glassomui/references/web.md)을 참고하세요. 다른 버전을 비교할 때는 `-PglassomWebAssets=/absolute/path/to/glass`를 위 빌드 명령에 추가합니다. 이 디렉터리에는 내보낸 웹 번들과 필요한 경우 `glassomui-webview.css`만 두세요. 검사 APK를 새로 설치하고 서로 다른 실행 이름으로 캡처합니다.

```sh
node ../../tools/tests/webview.mjs candidate-stack comparison-stack original-stack
node ../../tools/tests/webview.mjs repeated-stack repeat-check candidate-stack --same
# 4.0.0과 같은 화면을 기대하면서 표기 버전만 4.1.0으로 올린 경우
node ../../tools/tests/webview.mjs new-stack release-check old-stack --same --versions=4.0.0,4.1.0
```

각 스타일에서 판 1·2·3개, 스위치 끄기·켜기, 소수 좌표 이동, 쌓임 순서 변경, 같은 상태로 재생성, 세 판 동시 이동과 복원을 검사합니다. 원본의 순서 변경 직후에는 이전 장면이 남을 수 있어 재생성한 원본을 기준으로 사용합니다. 두 빌드의 장치, WebView 버전과 CSS 호환 설정을 일치시키세요. 같은 빌드를 한 번 더 실행하고 비교할 때는 `--same`으로 순서 변경 직후와 Dew 곡선까지 모두 비교합니다.

기본 검사는 두 실행의 CSS 버전 값이 같아야 합니다. `--versions=기준값,결과값`을 지정하면 각각 선언한 버전과 모든 표본을 대조합니다. 시험 화면은 각 조작에서 JS 버전과 CSS 값도 비교합니다. 이 옵션은 픽셀 차이, 카드 위치, 스위치 크기와 앞뒤 순서의 검사 조건을 바꾸지 않습니다.

`report.json`에서 `actions`는 조작 결과, `design`은 원본과의 픽셀 비교, `timing`은 동시 이동 중의 애니메이션 콜백과 앱 창 프레임입니다. `pixels`는 모든 차이를 세고, `outside`는 Dew 곡선 바깥의 차이를 셉니다. 조작의 기대 결과는 `ok`에서 확인하세요. 종료 코드는 화면과 조작 검사용입니다. 프레임 시간과 10ms 초과 수는 별도의 진단 자료입니다. WebGL 2를 사용할 수 없으면 Prism과 요청한 Tactile의 정적 경로를 검사하고 Dew를 미검증으로 둡니다. `REQUIRE_WEBGL=1`이면 이 경우 실패합니다.

Windows에서는 `./gradlew` 대신 `.\gradlew.bat`을 사용하세요. Android Studio 밖에서 빌드하려면 `ANDROID_HOME` 또는 `local.properties`의 `sdk.dir`에 SDK 경로를 지정하세요.

## 모듈

- [`:glassomui`](glassomui/build.gradle.kts)는 [공용 Android 소스](../../skills/glassomui/assets/native/android)를 직접 컴파일합니다. `python skills/glassomui/scripts/export.py android <새 디렉터리>`로 내보내는 코드와 같습니다.
- [`:sample`](sample/src/main/java/dev/glassomui/sample/MainActivity.kt)은 `implementation(project(":glassomui"))`으로 라이브러리를 사용합니다. 사진은 저장소의 웹 데모 에셋에서 가져옵니다. 따라서 저장소 전체를 체크아웃한 상태에서 빌드하세요.

```sh
./gradlew :glassomui:assembleRelease :sample:assembleDebug lintDebug
```

라이브러리는 `glassomui/build/outputs/aar/glassomui-release.aar`, 예제는 `sample/build/outputs/apk/debug/sample-debug.apk`에 생성됩니다. AAR을 직접 사용하는 앱에는 Compose Foundation과 Material 3 의존성도 추가하세요.

## 스타일 전환과 중첩 유리

앱 전체에 하나의 `GlassomBackdrop`을 두고 `glassStyle`과 `opacityPercent`를 전달합니다. 예제는 Prism을 22%, Dew와 Tactile을 50%로 시작하고, 마지막 스타일과 스타일별 불투명도를 앱의 `SharedPreferences`에 저장합니다.

Tactile을 선택하고 카드의 빈 곳을 눌러 보세요. 배경만 물결치고 스위치와 글자는 제자리를 지킵니다. 마우스를 연결하면 클릭 없이도 움직임에 반응합니다. Android 13 이상에서 `adb logcat -s GlassomUI`로 `surface=AGSL style=Tactile`을 확인할 수 있습니다.

- **바탕과 카드** — 카드의 외곽은 현재 레이어에서 그립니다. `GlassomCard`는 내부 콘텐츠에만 다음 레이어 깊이를 전달합니다.
- **시트와 조작부** — 같은 배경 안에 `GlassomSheet`를 넣습니다. 시트 안의 카드와 버튼도 화면 좌표에 맞춰 배경을 읽습니다. 직접 만든 선택 버튼에는 `Modifier.glassomChoiceSurface(selected)`를 사용하세요.
- **범위 조절** — `GlassomRangeSlider`의 두 손잡이는 `minSpan`만큼 간격을 유지합니다. 예제에서 시작 시각과 종료 시각을 각각 움직여 볼 수 있습니다.

Logcat의 `GlassomUI` 태그에서 `AGSL=true`는 셰이더 생성 가능 여부입니다. `surface=AGSL` 또는 `surface=BITMAP`이 실제로 선택된 표면 경로입니다. 사진과 테마를 바꿀 때는 이전 요청이 새 장면을 덮지 않는지 확인하세요. [Compose·Views 연결 방법](../../skills/glassomui/references/native.md)

## 별도 테스트 앱으로 전환 검사

전용 테스트 기기에서 아래 명령의 `SERIAL`을 기기 번호로 바꾸세요. `-PglassomProbe`를 지정하면 릴리스 설정을 상속한 `dev.glassomui.sample.verification`을 디버그 키로 서명합니다. 이 변형에만 셸 프로파일링을 허용합니다. 검사기는 이 앱의 환경 설정을 초기화하고 도시 사진과 밝은 테마로 시작합니다. 각 실행마다 새 이름과 새 출력 경로를 사용하세요.

```sh
# examples/android
./gradlew -PglassomProbe :sample:assembleProbe :sample:assembleProbeAndroidTest
adb -s SERIAL install -r -t sample/build/outputs/apk/probe/sample-probe.apk
adb -s SERIAL install -r -t sample/build/outputs/apk/androidTest/probe/sample-probe-androidTest.apk
adb -s SERIAL shell am instrument -w -e run original -e blur true dev.glassomui.sample.verification.test/dev.glassomui.sample.SceneProbe
adb -s SERIAL pull /sdcard/Android/data/dev.glassomui.sample.verification/files/original original
```

`INSTRUMENTATION_CODE: -1`과 12개 PNG, `frames.csv`를 확인하세요. `-e blur true`는 별도 커널 검사와 `blur.csv` 기록을 켭니다. 프레임 측정용 실행에서는 이 옵션을 생략하세요. 같은 환경에서 후보를 빌드·설치하고 `original` 자리에 `candidate`를 넣어 다시 실행하세요. Node에서 [pngjs를 찾을 수 있도록 설정](../../skills/glassomui/references/verification.md)한 후 비교합니다.

```sh
node ../../tools/tests/android-probe.mjs original candidate comparison
```

같은 기기에서 기존 빌드와 후보의 실행 순서를 번갈아 바꿔 5회씩 반복할 때는 각 회차를 `scene-before-1`, `scene-after-1`부터 `scene-after-5`까지 저장하세요. 각 폴더를 위와 같이 동일한 `original`과 비교하고 결과 폴더는 실행 이름 뒤에 `-audit`을 붙이세요. 예를 들어 아래 명령으로 첫 비교를 만들고 열 건을 모두 비교한 뒤 마지막 명령으로 집계합니다.

```sh
node ../../tools/tests/android-probe.mjs original scene-before-1 scene-before-1-audit
# 10개 실행의 비교 폴더가 모두 준비된 후
node ../../tools/tests/android-pairs.mjs . scene 5 summary.json
```

집계기는 화면과 동작을 먼저 검사하고 `frames.csv`의 원자료에서 분위수와 회차별 최댓값, 10ms 초과, 마감 초과, 측정 손실을 계산합니다. `initial`이 있으면 따로 제시합니다. 리스너를 등록하기 전의 앱 시작 시간은 포함하지 않습니다.

앱 창을 PixelCopy로 읽어 모든 RGBA 값을 비교합니다. 기기 화면에 한국어 조작부가 보여야 합니다. 작은 기기에서 대상이 보이지 않으면 검사가 실패합니다. `FrameMetrics`는 시작 후 수집한 앱 프레임 시간입니다. `observationsLost`는 콜백 관측 손실이며 물리 입력 지연이나 디스플레이 누락 횟수를 뜻하지 않습니다.

Perfetto를 함께 쓸 때는 아래 두 명령으로 기록을 시작하고 바로 위의 `am instrument` 명령을 새 실행 이름으로 수행하세요. 기록이 끝나는 38초 후 추적을 가져와 [분석 쿼리](../../tools/tests/scene.sql)를 실행하세요. SurfaceFlinger 기록에는 기기의 다른 화면도 포함될 수 있으므로 전용 기기의 로컬 기록으로 관리하세요.

```sh
adb -s SERIAL push ../../tools/tests/scene.pbtxt /data/misc/perfetto-configs/glassom-scene.pbtxt
adb -s SERIAL shell perfetto --background-wait --txt -c /data/misc/perfetto-configs/glassom-scene.pbtxt -o /data/misc/perfetto-traces/scene.perfetto-trace
# 별도 실행 이름으로 앱 검사 후 기록 종료 시점에 가져옵니다.
adb -s SERIAL pull /data/misc/perfetto-traces/scene.perfetto-trace scene.perfetto-trace
trace_processor_shell query -f ../../tools/tests/scene.sql scene.perfetto-trace
```
