# GlassomUI 4.3.0 시연 모음

**[오프라인 예제 받기](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Demos.zip)**　·　[원본 영상 8편과 재생 화면](https://github.com/kimbad1992/GlassomUI/releases/download/v4.3.0/GlassomUI-Videos.zip)　·　[웹 앱에 적용하기](../README.md#내-웹-앱에-붙이기)　·　[촬영 방법](../tools/SHOWCASE.md)

압축을 모두 풀고 `index.html`을 여세요. 아래 미리보기와 영상은 4.2.0에서 촬영한 원본입니다. 4.3.0의 새 프리셋과 조작부 변경은 오프라인 예제에서 확인하세요. 동작을 천천히 확인하려면 MP4를 내려받아 재생 속도를 조절하세요. 정지 화면 링크로도 재질과 조작부를 비교할 수 있습니다.

원본 영상 ZIP은 압축을 풀고 `glassomui-videos/index.html`을 여세요. 아래 개별 MP4 링크는 크기를 줄인 저장소용 영상입니다. 저장소를 내려받았다면 [영상 재생 화면](films/index.html)을 로컬 브라우저에서 여세요. `media/films` 폴더의 MP4 8편을 한 화면에서 고르고, 영상 아래 버튼으로 원하는 장면까지 바로 이동할 수 있습니다. 오프라인 예제 ZIP에는 실행에 필요한 자산만 들어 있습니다.

## Tactile

[![포인터와 한 번의 클릭에 따라 움직이는 빛줄기](tactile-wave.webp)](films/GlassomUI-Tactile.mp4?raw=true)

| [전체 영상 · 20초](films/GlassomUI-Tactile.mp4?raw=true) | 살펴볼 동작 | 정지 화면 |
| --- | --- | --- |
| [0–6초 · 빛의 물결](tactile-wave.webp) | 포인터를 천천히 움직이다 한 번 누릅니다. 표면 전체가 휘어지고 눌린 곳에서 물결이 가라앉습니다. | [모듈](../skills/glassomui/references/images/tactile.webp) |
| [6–12초 · 3D 갤러리](tactile-gallery.webp) | 유리 벽을 끌면 카드가 기울어집니다. 노을 영상과 양옆 사진에 비치는 하이라이트를 비교해 보세요. | [Afterglow](../skills/glassomui/references/images/tactile-gallery.webp) |
| [12–20초 · 빛의 산책](tactile-scroll.webp) | 첫 카드에서 마지막 카드까지 내려갔다 돌아옵니다. 다리와 건물 윤곽이 휘는 동안 글자가 카드를 따라가는지 보세요. | [스크롤](../skills/glassomui/references/images/tactile-scroll.webp) |

갤러리에서는 **영상 열기**로 내 영상도 볼 수 있습니다. 영상을 표시하는 카드를 누르면 현재 프레임을 모듈의 배경으로 씁니다. WebGL 2 또는 동작 효과를 사용할 수 없는 환경에서는 사진 목록이 열립니다. 내장 영상을 재생하지 못하는 브라우저에서는 3D 갤러리의 영상 카드가 사진으로 바뀝니다.

## 여울과 네 가지 예제

[![여울에서 세 스타일과 노을, 물안개, 달빛 풍경을 전환하는 장면](yeoul.webp)](films/GlassomUI-Web.mp4?raw=true)

[여울 영상 · 10초](films/GlassomUI-Web.mp4?raw=true)　·　[노을의 잔상 정지 화면](web.webp)

**화면 설정**에서 시작 화면, 대시보드, 목록, 설정 시트를 열 수 있습니다. 압축을 푼 `web` 안에서 `prism`, `dew`, `tactile` 중 원하는 폴더를 통째로 복사하면 앱을 수정해 사용할 수 있습니다.

## 우리 집

[![도시 배경의 세 스타일에서 불투명도 조절](glass-styles.webp)](films/GlassomUI-Styles.mp4?raw=true)

[세 스타일 영상 · 10초](films/GlassomUI-Styles.mp4?raw=true)　·　[도시](../skills/glassomui/references/images/styles.webp)　·　[숲](styles-forest.webp)　·　[설정 시트](styles-sheet.webp)　·　[Android 예제](../examples/android/README.md)

| 도시의 홈 | 설산의 할 일 |
| :---: | :---: |
| ![기기 상태와 실내 온도를 표시하는 홈](../skills/glassomui/references/images/home.webp) | ![밝은 테마의 오늘 할 일](../skills/glassomui/references/images/today.webp) |

![레일 위를 움직이는 Prism 손잡이](slider.webp)

[22%에서 멈춘 손잡이](slider-idle.webp)　·　[47%를 가리키는 손잡이](../skills/glassomui/references/images/slider.webp)

### 빛과 사진

도시와 숲은 **4096 × 2730**, 설산은 **4096 × 2594**입니다. 라이트 테마에서는 유리 밖의 사진에 흰색을 덧입히지 않습니다. 카드 안에서는 짙은 그늘을 밝혀 어두운 글자가 묻히지 않게 하고, 사진 위에 바로 놓인 제목에는 그림자를 줍니다.

| 맨해튼 브리지 | 모레인 호수 | 레드우드 숲 |
| :---: | :---: | :---: |
| ![해 질 무렵 도시 위의 라이트 테마](skyline-light.webp) | ![호수와 설산 위의 라이트 테마](alpine-light.webp) | ![햇빛이 비치는 숲 위의 라이트 테마](forest-light.webp) |

[숲에서 다크 테마 보기](forest-dark.webp)　·　[설산에서 넓은 화면 보기](../skills/glassomui/references/images/desktop.webp)

**빛 실험 → 풍경 위에서 굴절 보기**에서 로고를 끌어 보세요. 건물의 수직선, 산 능선, 나무줄기를 지날 때 윤곽이 휘는 정도를 비교할 수 있습니다.

[풍경 세 장 영상 · 25초](films/GlassomUI.mp4?raw=true)　·　[도시에서 반복 재생](skyline.webp)　·　[풍경 실험 정지 화면](../skills/glassomui/references/images/showcase.webp)

## Catalog

| Prism · 도시 | Dew · 파스텔 |
| :---: | :---: |
| [![도시 위에서 본 색상과 구성 요소](catalog.webp)](catalog.webp) | [![파스텔 배경의 밝은 화면](catalog-dew.webp)](catalog-dew.webp) |
| **Tactile · 설산** | **Tactile · 설정 시트** |
| [![호수 위의 Tactile 모듈](catalog-tactile.webp)](catalog-tactile.webp) | [![카드 위로 열린 공용 설정 시트](catalog-sheet.webp)](catalog-sheet.webp) |

[Catalog 영상 · 12초](films/GlassomUI-Catalog.mp4?raw=true)에서 스타일, 풍경과 밝기 모드를 바꾸고 Tactile 설정 시트를 여는 과정을 볼 수 있습니다.

## STILL

[![맨해튼 브리지 위를 지나는 렌즈](city.webp)](films/STILL.mp4?raw=true)

렌즈를 끌고 눌러 모양을 바꿔 보세요. 방향키로 미세하게, Shift와 방향키로 크게 옮길 수 있습니다. **내 사진**은 현재 탭에서만 사용합니다.

| 도시 | 설산 | 숲 |
| :---: | :---: | :---: |
| ![도시 사진과 렌즈](photo-city.webp) | ![설산 사진과 렌즈](photo-mountain.webp) | ![숲 사진과 렌즈](photo-forest.webp) |

[사진 세 장 영상 · 18초](films/STILL.mp4?raw=true)　·　[넓은 화면으로 도시 사진 보기](photo-city-desktop.webp)

## Prism 실험실

### 렌즈 실험

유리판의 긴 변, 캡슐의 양 끝, 원형 렌즈의 중심을 차례로 보세요. 세 모양이 같은 경로를 움직입니다. 앞 6초는 색수차를 켰고 뒤 6초는 껐습니다. 직접 실행할 때는 손잡이에 초점을 두고 방향키로 옮기거나 Home 키로 중앙에 돌려놓을 수 있습니다.

[![세 모양의 굴절을 같은 건물 위에서 비교](../skills/glassomui/references/images/prism.webp)](shapes.webp)

[세 모양 영상 · 12초](films/GlassomUI-Prism.mp4?raw=true)　·　[색수차를 켠 채 반복 재생](shapes.webp)　·　[격자에서 곡률 확인](../skills/glassomui/references/images/grid.webp)

### 홈랩

[![카드의 손잡이를 좌우와 위아래로 끌 때 패널과 글자가 함께 움직이는 모습](home-lab.webp)](films/GlassomUI-Home.mp4?raw=true)

시연 모음에서 **홈랩**을 누르거나 저장한 Prism 파일의 주소 끝에 `#home`을 붙이고 새로고침하세요. 손잡이를 끌다 방향을 바꿀 때 패널, 그래프와 아이콘을 함께 보세요.

[홈랩 영상 · 5초](films/GlassomUI-Home.mp4?raw=true)　·　[홈랩 정지 화면](home.webp)　·　[사진과 글꼴 출처](../README.md#사진과-글꼴)
