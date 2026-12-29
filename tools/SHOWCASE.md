# GlassomUI 시연 제작과 검증

[시연 모음](../media/README.md)과 [오프라인 ZIP](../examples/GlassomUI-Demos.zip?raw=true)은 4.3.0 스킬에서 내보낸 앱을 사용한다. [배포 파일 생성과 검증](RELEASE.md)에서 스킬 ZIP, 시연, APK, 영상과 체크섬을 확인할 수 있다. 공개 v4.1.0 원본을 검증할 때는 해당 태그의 깨끗한 체크아웃에서 [배포 검증 절차](../HANDOFF.md)를 따른다.

## 오프라인 묶음 검사

저장소 루트에서 실행한다. Python 3.9 이상으로 ZIP을 다시 만들 수 있다. 브라우저 검사는 Node.js 22, Playwright, WebGL 2와 H.264를 지원하는 Chromium 계열 브라우저를 사용한다. [환경 변수와 검사 패키지](../skills/glassomui/references/verification.md#준비)를 참고한다.

```sh
mkdir -p artifacts/showcase
python3 tools/pack-previews.py --check examples/GlassomUI-Demos.zip
python3 -m zipfile -e examples/GlassomUI-Demos.zip artifacts/showcase/open
node tools/tests/previews.mjs artifacts/showcase/open artifacts/showcase/pages
node tools/tests/readme.mjs artifacts/showcase/open artifacts/showcase/picker
```

- `pack-previews.py`는 [시작 화면 원본](../examples/showcase/index.html.in)에 연결할 사진·서체·영상을 한 번씩 담는다. 시작 화면은 사용자가 링크를 선택할 때 해당 HTML 조각을 Blob으로 합친다. 저장한 HTML은 별도 파일 없이 다시 열린다. `--check`는 ZIP의 파일 목록과 내용, 재조립한 HTML 13개를 현재 스킬의 내보내기와 대조한다.
- `previews.mjs`는 HTTP 요청을 차단하고 로컬 파일에서 실행한다. 시작 화면 다섯 너비, 예제 17개 경로, 템플릿 12개 경로, HTML 저장 13건, Tactile 영상 재생과 휠 입력을 확인한다. 데스크톱과 모바일 화면을 결과 폴더에 저장한다.
- `readme.mjs`는 루트 README의 HTML을 그대로 복사해 세 프로젝트에 적용한다. WebGL 2와 Canvas 2D에서 키보드 전환, Dew의 대체 표시, 현재 스타일 안내와 작은 화면의 가로 넘침을 검사한다.

기본 검사는 영상의 재생 시간이 실제로 진행되어야 통과한다. `PW_ENGINE=firefox` 또는 `PW_ENGINE=webkit`을 지정하면 설치된 Playwright의 각 브라우저로 실행한다. `--reduced`는 동작 줄이기에서 영상과 물결이 멈추는지 확인한다. 내장 영상을 디코딩할 수 없는 브라우저에서는 별도 폴더에 `--photo-fallback`으로 실행해 재생 버튼이 비활성화되고 3D 사진 탐색이 유지되는지 검사한다. 이 결과는 영상 재생 성공과 구별한다.

## 화면 캡처

아래 명령은 Bash 기준이다. Windows에서는 Git Bash를 쓸 수 있다. 필요하면 `export PYTHON=python`을 설정하고 `python3`을 `python`으로 바꾼다. FFmpeg에는 `libwebp`, `libwebp_anim`과 `libx264`가 필요하다. 원본 프레임 저장 공간을 확보하고 촬영마다 새 출력 폴더를 지정한다.

```sh
set -eu
base=artifacts/recording
dist="$base/dist"
frames="$base/frames"
mkdir -p "$dist" "$frames"
kit=skills/glassomui/scripts/export.py
python3 "$kit" demo "$dist/GlassomUI.html"
python3 "$kit" catalog "$dist/GlassomUI-Catalog.html"
python3 "$kit" prism "$dist/GlassomUI-Prism.html"
python3 "$kit" gallery "$dist/STILL.html"
python3 "$kit" tactile "$dist/GlassomUI-Tactile.html"
python3 "$kit" project "$dist/GlassomUI-Web" --style tactile

node tools/capture.mjs "$frames/photos"
node tools/prism.mjs "$dist/GlassomUI-Prism.html" "$frames/forms"
node tools/capture.mjs "$frames/scenery" skyline alpine forest slider
node tools/gallery.mjs "$dist/STILL.html" "$frames/gallery-photos"
node tools/gallery.mjs "$dist/STILL.html" "$frames/gallery" --motion
node tools/record.mjs "$dist" "$frames/compare"
node tools/record-studies.mjs "$dist" "$frames/studies"
node tools/record-covers.mjs "$frames/covers"
```

`record.mjs`는 우리 집의 세 스타일을 같은 경로로 조절한다. 비교 제목은 앱 화면 바깥에 둔다. `record-studies.mjs`는 브라우저의 시간을 한 프레임에 40ms씩 진행한다. 갤러리에서는 실제 24fps 영상의 재생 위치를 프레임 시점에 맞춰 WebGL 표면을 촬영한다. 앱의 실시간 입력 지연과 주사율은 [별도 측정](../skills/glassomui/references/measurements.md)이 필요하다.

기본 STILL은 4096픽셀 WebP 사진을 사용한다. 원본 JPEG를 넣으려면 `mountain.jpg`, `city.jpg`, `forest.jpg`를 한 폴더에 두고 `gallery` 내보내기 명령에 `--photos 폴더경로`를 추가한다. 이 선택은 메타데이터까지 포함한다. 개인 사진을 시험할 때는 예제 안의 **내 사진**을 사용한다.

## 영상과 미리보기

같은 셸에서 계속 실행한다. 기본 출력은 원래 크기의 무음 MP4 8개와 웹용 미리보기다. 시연 영상은 모두 초당 25프레임이다.

```sh
bash tools/encode.sh "$frames/scenery"
bash tools/encode-gallery.sh "$frames/gallery"
bash tools/encode-comparisons.sh "$frames/compare"
bash tools/encode-studies.sh "$frames/studies"
for scene in scenery gallery compare studies; do
  cp "$frames/$scene/"*.mp4 "$dist/"
done
bash tools/prepare-previews.sh "$frames" "$base/publish"
node tools/tests/movies.mjs "$frames" "$dist" "$base/full"
node tools/tests/movies.mjs "$frames" "$base/publish/media/films" "$base/compact" --compact
```

[Android 예제](../examples/android/README.md)의 사진도 갱신하려면 `prepare-previews.sh`의 세 번째 인수에 `prism-android.png`, `dew-android.png`, `tactile-android.png`가 있는 폴더를 지정한다. 같은 기기와 배경을 사용하고 스타일별로 저장한 설정을 초기화한 뒤 촬영한다.

`movies.mjs`는 각 영상의 처음과 끝을 포함해 일곱 지점을 브라우저에서 다시 디코딩한다. 원래 화면을 합성한 RGB와 비교하고 길이, 비율, 평균 절대 오차와 색상 편향을 확인한다. `--compact`는 원본을 축소해 저장소용 MP4와 비교하고 [영상 재생 화면](../media/films/index.html)의 재생 목록과 장면 이동 13곳을 검사한다. 이 검사의 허용 오차는 손실 압축 영상에만 사용한다. 앱 자체의 픽셀 검사는 [검증 절차](../skills/glassomui/references/verification.md)를 따른다.

## 반영 순서

1. `$base/publish/media`와 `$base/publish/skills/glassomui/references/images`의 결과를 검토하고 같은 상대 경로로 복사한다. `media/README.md`와 과거 측정 자료는 유지한다.
2. `$frames/covers`의 WebP 12장만 `examples/showcase/images`로 복사한다. `sources`는 중간 산출물이다.
3. 아래 명령으로 새 묶음을 만들고 검사한다. 통과한 ZIP을 `examples/GlassomUI-Demos.zip`에 반영하고 첫 절의 `--check`를 실행한다.

```sh
python3 tools/pack-previews.py "$dist/GlassomUI-Demos.zip"
python3 -m zipfile -e "$dist/GlassomUI-Demos.zip" "$base/check"
node tools/tests/previews.mjs "$base/check" "$base/launch"
node tools/tests/readme.mjs "$base/check" "$base/readme"
```
