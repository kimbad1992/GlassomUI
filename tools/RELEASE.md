# GlassomUI 4.3.0 배포 검증

[공개 릴리스](https://github.com/kimbad1992/GlassomUI/releases/tag/v4.3.0)에는 ZIP 5개, 단독 HTML 7개, 무음 MP4 8개, Android 시연 APK, `SHA256SUMS`가 있다. GitHub에서 별도로 제공하는 소스 아카이브는 이 목록에 들어가지 않는다.

## 받은 파일 확인

Git, GitHub CLI, Python 3.9 이상, Node.js 22를 준비한다. 아래 명령은 빈 경로에 태그와 첨부 파일을 받아 검사한다. 검증에는 다운로드한 코드 대신 체크아웃의 검사기와 내보내기 도구를 사용한다. Windows에서는 환경에 따라 `python3`을 `python`으로 바꾼다.

```sh
git clone --branch v4.3.0 --depth 1 https://github.com/kimbad1992/GlassomUI.git glassomui-430
cd glassomui-430
gh release download v4.3.0 --dir artifacts/download
python3 tools/tests/release.py artifacts/download
```

검사기는 README 다운로드 이름과 체크섬 21개, ZIP 안의 경로와 파일, 시연의 HTML 재조립, MP4별 재생 목록과 원본, APK 구조를 확인한다. STILL은 내장 JPEG 세 장을 각각 고정 SHA-256과 대조한다. 내보낸 HTML 7개 모두 본문을 다시 생성해 비교한다. 체크섬은 받은 파일의 무결성 확인에 사용한다. Android 서명과 영상 재생은 아래 단계에서 따로 확인한다.

## 스킬과 앱 열기

[브라우저 검사 환경](../skills/glassomui/references/verification.md#준비)을 준비한 뒤 압축을 푼 스킬로 실행한다. 명령마다 새 출력 경로를 사용한다.

```sh
python3 -m zipfile -e artifacts/download/glassomui.zip artifacts/installed
python3 artifacts/installed/glassomui/scripts/export.py project artifacts/my-app --style tactile
node artifacts/installed/glassomui/scripts/check-presets.mjs artifacts/compare
node artifacts/installed/glassomui/scripts/check-styles.mjs artifacts/styles --examples --measure
node artifacts/installed/glassomui/scripts/check-tactile.mjs artifacts/download/GlassomUI-Tactile.html
python3 -m zipfile -e artifacts/download/GlassomUI-Demos.zip artifacts/open
node tools/tests/previews.mjs artifacts/open artifacts/pages
node tools/tests/readme.mjs artifacts/open artifacts/picker
```

| 파일 | 압축을 푼 뒤 열 위치 |
| --- | --- |
| `GlassomUI-Demos.zip` | `index.html`에서 세 스타일과 시연을 고른다. 개별 HTML 저장도 가능하다. |
| `GlassomUI-Web.zip` | `glassomui-web/index.html`과 같은 폴더의 네 가지 템플릿을 연다. |
| `GlassomUI-Tactile-Study.zip` | `glassomui-tactile`에서 `python3 -m http.server 8000 --bind 127.0.0.1` 실행 후 [로컬 페이지](http://127.0.0.1:8000/)를 연다. |
| `GlassomUI-Videos.zip` | `glassomui-videos/index.html`에서 영상 8편과 구간별 이동을 확인한다. |

[시연 제작과 검증](SHOWCASE.md)에서 브라우저별 차이, 영상별 프레임 비교와 예제 ZIP의 재생성 절차를 확인한다. 렌더러와 겹침을 바꾼 경우 `tools/tests/frame-sync.mjs`, `tools/tests/scroll-motion.mjs`, `tools/tests/overlap.mjs`에 스킬 경로와 새 출력 경로를 순서대로 넘긴다. 브라우저 시간 측정과 실제 기기의 물리 입력 지연은 구분한다.

## Android 시연 APK

Android SDK Build Tools와 플랫폼 도구가 필요하다. [샘플 빌드](../examples/android/README.md#시연-apk)는 SDK 디버그 키로 서명한 테스트용 앱이다. 패키지는 `dev.glassomui.sample.demo`, 버전은 `4.3.0`과 코드 `40300`이다. 설치할 테스트 기기를 선택하고 서명과 패키지를 확인한 뒤 실행한다.

```sh
apksigner verify --verbose --print-certs artifacts/download/GlassomUI-Android-demo.apk
aapt dump badging artifacts/download/GlassomUI-Android-demo.apk
adb install -t artifacts/download/GlassomUI-Android-demo.apk
adb shell am start -n dev.glassomui.sample.demo/dev.glassomui.sample.MainActivity
```

## 배포 파일 만들기

1. 버전과 토큰을 맞추고 [시연 제작 절차](SHOWCASE.md)에 따라 시연 ZIP과 미리보기를 갱신해 커밋한다.
2. `artifacts/photos`에 출처가 확인된 원본 `mountain.jpg`, `city.jpg`, `forest.jpg`를 둔다. 스킬의 `export.py`에 있는 SHA-256과 일치해야 한다.
3. 4.3.0은 4.2.0의 무음 원본 영상 8편을 재사용한다. 이전 `GlassomUI-Videos.zip`의 MP4를 이전 `SHA256SUMS`와 대조한다. 새로 촬영할 때는 원본 크기로 인코딩하고 검사한 MP4 8편을 `artifacts/movies`에 모은다. 저장소의 `media/films`는 크기를 줄인 미리보기용이다.
4. Android의 `:sample:assembleDemo :sample:lintDemo`를 실행하고 서명과 설치를 확인한다. 서명 키는 배포하지 않는다.
5. 깨끗한 체크아웃의 루트에서 아래 명령을 실행한다. 출력 경로가 있으면 중단한다.

```sh
python3 tools/package-release.py artifacts/release --photos artifacts/photos --movies artifacts/movies --apk examples/android/sample/build/outputs/apk/demo/sample-demo.apk
```

생성 후 자동으로 검증한다. 업로드한 자산은 새 경로로 다시 받아 같은 검사를 실행한다. APK는 빌드 환경의 서명 키, MP4는 촬영 환경과 인코더에 따라 바이트가 달라질 수 있으므로 배포된 파일은 해당 릴리스의 체크섬과 대조한다.
