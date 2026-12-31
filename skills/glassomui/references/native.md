# 앱과 자체 렌더러에 연결하기

앱의 실제 배경 레이어를 입력으로 연결한다. 배경을 먼저 그리고 유리를 합성한 뒤, 제목·아이콘·접근성 이름과 이벤트는 시스템 UI에 남긴다. 화면 전체를 녹화하거나 제삼자 앱과 다른 창의 픽셀을 가져올 필요가 없다.

```sh
# KIT는 SKILL.md가 있는 폴더의 절대 경로다. 작업 폴더에서 필요한 플랫폼만 고른다.
python3 "$KIT/scripts/export.py" android ./glass-android --style tactile
python3 "$KIT/scripts/export.py" apple ./glass-apple --style dew
python3 "$KIT/scripts/export.py" glsl ./glass-shader
```

## 장면과 좌표계

빛이 모이는 방향은 판의 중심이 전체 장면 어디에 놓이는지에 따라 달라진다. Android에서는 그리는 Canvas 크기와 같은 좌표로 네 셰이더를 준비한다. SwiftUI에서는 `GlassomBackdrop`이 좌표를 맞춘다. `.glassomUI(in:)`를 직접 쓰면 배경 레이어 전체의 경계와 그 안의 판 영역을 전달한다. GLSL의 `uvRect`는 원점과 부호 있는 크기다. 텍스처의 위아래가 뒤집혔으면 세로 크기에도 그 부호를 적용한다. 판 너머를 읽는 원형에 잘린 사진 한 조각을 넘기면 외부 풍경이 휘어 들어오지 않는다.

[4도형 차별화 풀바디 곡면(`prismRay`)과 윤곽선 추적 TIR 광도파관](optics.md)은 `PANE`과 `DOCK`에 적용된다. 모서리 반경과 종횡비에 따라 사각형 카드(`slab`) · 둥근 정사각(`squircle`) · 캡슐(`capsule`) · 원형(`disk`)의 가중치가 연속 연결된다. 선택 렌즈와 손잡이는 이미 완성된 바탕을 사용하므로 별도 유백색을 더하지 않는다. 모든 예시에서 곡면은 배경에만 적용한다.

## 공통 계약

| 역할 | Java / Swift | 배경 입력 |
| --- | --- | --- |
| 0 | `PANE` / `.pane` | 실제 장면. 원과 캡슐, 사각형 모두 바깥까지 담긴 장면이 필요하다. |
| 1 | `SELECTION` / `.selection` | 이미 완성된 메뉴 또는 탭 바탕, 텍스트를 올리기 전 |
| 2 | `KNOB` / `.knob` | 현재 값이 반영된 진행선 또는 스위치가 그려진 부모 |
| 3 | `DOCK` / `.dock` | 메뉴나 시트 바로 뒤의 장면 |

`sharp`는 선명한 장면, `mist`는 약 `2.35px` 반경의 맑은 리퀴드 글래스 흐림 장면, `frosted`는 이중 겹침 최상단 시트·중첩 버튼(Layer 2) 전용 `9.5px` 프로스티드 흐림 장면, `illumination`은 명암을 보정하기 전의 넓은 저주파 흐림(`~5.2px`, 윤곽선 추적 TIR 테두리 광도파관 입력)이다. 마지막 입력이 없으면 `mist`로 대체한다. 세(Android 4) 입력은 크기와 변환이 일치하는 불투명 장면이어야 하며, 광도파관이 도형 윤곽 주변을 읽을 수 있도록 판 바깥 배경까지 포함해야 한다. 좌표는 왼쪽 위를 기준으로 한다. 반경 0은 캡슐이다. 키보드·터치 영역은 렌더링과 별개로 둔다. 셰이더는 유백색(`veil`, 가장자리 `d = 0`까지 균일), Layer 2 `frostLevel`, 틴트 리퀴드 글래스(`tintRgba`), TIR 반사·색수차까지 계산한다. 앱에서 테마에 맞게 [글자 아래의 연속된 명암 보정](optics.md)을 적용한다. 불투명도 입력값으로 전경색이나 테마를 바꾸지 않는다.

## Android (Jetpack Compose 공식 키트 & Views)

`python3 "$KIT/scripts/export.py" android <dest>`는 패키지 `dev.glassomui` 아래에 4개 공식 파일을 복사한다:
- [GlassomTokens.java](../assets/native/android/GlassomTokens.java): `tokens.json`과 1:1 자동 동기화된 컬러·반경(`CARD = 28f`, `CARD_COMPACT = 24f`, `SHEET = 32f`, `PILL = 999f`)·여백(`TOUCH_MIN = 44f`)·광학 2단 레이어링(`FROSTED_BLUR_DP = 9.5f`, `LAYER2_OPACITY_BOOST = 22`, `LAYER2_NESTED_BOOST = 10`, `SLIDER_TRACK_DP = 6.2f`)·엘리베이션·스크림 상수.
- [GlassOptics.java](../assets/native/android/GlassOptics.java): API 33+ 하드웨어 가속 AGSL `RuntimeShader` 광학 엔진(`draw` 4도형 + Layer 2 프로스티드 + 틴트 CTA + Prism `Role.SELECTION` 렌즈, `drawPrismSlider` 0-할당 해석적 벡터 슬라이더, `drawPrismSwitch` Prism Eclipse 탄성 크리스털 스위치, `getLastError()` 진단 포함).
- [GlassomScene.java](../assets/native/android/GlassomScene.java): 배경 사진(`buildFromBitmap`) 또는 내장 광학 프리셋(`Preset.AZURE` · `GRAPHITE` · `CRYSTAL` · `PASTEL`)에서 `sharp` · `mist(2.35dp)` · `frosted(9.5dp)` · `illumination(5.2dp)` 4장 `BitmapShader`(`FILTER_MODE_LINEAR`)를 25ms 내에 자동 생성·바인딩하는 씬 빌더.
- [GlassomComposeKit.kt](../assets/native/android/GlassomComposeKit.kt): Jetpack Compose 공식 컴포넌트 키트(`GlassomBackdrop`, `LocalGlassomLayerDepth` 자동 2단 프로스티드 승격, `Modifier.glassomPane`, `GlassomTopBar`, `GlassomCard`, `GlassomHeroBanner`, `GlassomPillNav`[Prism `Role.SELECTION` 렌즈], `GlassomButton`[Primary 틴트 리퀴드 글래스 / 카드 내 중첩 버튼 Layer 2 프로스티드], `GlassomIconButton`, `GlassomSegment`, `GlassomChoicePill`, `GlassomQuickTile`, `GlassomSlider`와 `GlassomRangeSlider`[한 손잡이와 두 손잡이], `GlassomSwitch`[Prism Eclipse 탄성 크리스털 토글], `GlassomInputPill`, `GlassomSheet`[Layer 2 최상단 `+22%` 프로스티드 시트], `GlassomRow`, `GlassomMeter`, `GlassomBadge`).

### Prism, Dew, Tactile 전환

선택 없이 내보내면 기존 `GlassomBackdrop { … }` 호출은 Prism으로 시작한다. `android --style prism`, `--style dew` 또는 `--style tactile`은 `GlassOptics.DEFAULT_MATERIAL`을 설정한다. Compose의 `GlassStyle.Default`와 재질 인수가 없는 Views의 `draw`가 이 값을 읽는다. 직접 지정한 `glassStyle`, `Material`과 이전 코드의 `boolean dew` 인수는 계속 우선한다. Apple 내보내기는 Prism과 Dew를, GLSL은 Prism만 지원한다. 스타일을 바꿀 때는 루트에서 `glassStyle`을 지정한다. `opacityPercent`를 생략하면 Prism은 22%, Dew와 Tactile은 50%다. 사용자가 조정한 값은 각 스타일의 이름을 키로 저장한다.

```kotlin
var style by rememberSaveable { mutableStateOf(GlassStyle.Default) }
GlassomBackdrop(glassStyle = style) {
    GlassomCard {
        GlassomSegment(
            options = GlassStyle.entries.map { it.name },
            selectedIndex = style.ordinal,
            onSelect = { style = GlassStyle.entries[it] },
            onGlassSurface = true,
        )
    }
}
```

카드와 시트의 자식도 각자의 위치에서 장면을 읽는다. 직접 만든 섹션에는 `Modifier.glassomPane(radiusDp = GlassomTokens.RadiusDp.CONTROL.dp)`를, 선택형 버튼에는 `Modifier.glassomChoiceSurface(selected)`를 적용한다. Dew의 기본 선택 표시는 이미 렌더링된 바탕 위에 얹는다. 굴절을 지원하지 않는 기기에서는 비트맵과 색조를 사용한다.

`GlassStyle.Tactile`은 바깥 유리판에서 누르기와 이동을 관찰한다. 입력을 소비하지 않으므로 스크롤, 탭, 슬라이더는 앱이 처리한다. Android 13 이상의 하드웨어 가속 환경에서 AGSL을 지연 컴파일한다. 시스템 애니메이션 배율을 따르며 고대비와 투명도 줄이기에서는 새 파동을 만들지 않는다. `optics.lastSurfacePath`에서 실제 그리기 경로를 확인한다.

### Jetpack Compose 권장 사용법 (가짜 글래스 금지)

Compose 앱에서는 **임의로 `Brush.linearGradient`, `Color.White.copy(0.9f)`, 흰색 `.border(...)`, 불투명 `Dialog()`, 44dp 미만 칩을 작성하지 말고** `GlassomBackdrop` 안에서 `GlassomComposeKit` 컴포넌트를 조립한다:

```kotlin
GlassomBackdrop(
    darkTheme = isDark,
    opacityPercent = 22,
    preset = GlassomScene.Preset.AZURE, // 또는 wallpaper = myBitmap
    brand = GlassomBrandSlots(),        // 브랜드 컬러 필요 시에만 지정
) {
    Column(Modifier.fillMaxSize()) {
        GlassomTopBar(title = "타이머", actions = {
            GlassomIconButton("설정", onClick = { showSheet = true }) { /* 24dp 아이콘 */ }
        })
        Column(Modifier.weight(1f).padding(horizontal = GlassomTokens.SpacingDp.PAGE_PAD.dp),
               verticalArrangement = Arrangement.spacedBy(16.dp)) {
            GlassomCard {
                GlassomSlider(label = "진동 세기", value = power, onValueChange = { power = it })
            }
            GlassomButton(text = "타이머 시작", onClick = { startTimer() },
                variant = GlassomButtonVariant.Primary, fullWidth = true)
        }
        GlassomPillNav(items = tabs, selectedIndex = tab, onSelect = { tab = it })
    }
    GlassomSheet(visible = showSheet, title = "새 알람 추가", onDismiss = { showSheet = false }) {
        GlassomInputPill(value = name, onValueChange = { name = it }, placeholder = "알람 이름", onGlassSurface = true)
        GlassomButton(text = "알람 저장", onClick = { saveAlarm() },
            variant = GlassomButtonVariant.Primary, fullWidth = true)
    }
}
```

`startTimer`, `saveAlarm`과 탭·입력 상태는 앱이 제공한다. `GlassomButton`의 마지막 람다는 `leadingIcon`이다. 클릭 동작은 `onClick`에 연결한다.

### 장면 갱신과 진단

- Compose의 `GlassomBackdrop`은 크기·테마·배경이 바뀌면 백그라운드에서 루트당 한 장면씩 준비한다. 완료된 최신 장면과 팔레트를 함께 적용한다. 매 프레임 새 비트맵을 만들지 말고 디코딩한 사진을 재사용한다. 사용 중인 사진은 수정하거나 직접 `recycle()`하지 않는다.
- `sceneRevision`은 새 장면을 연결한 횟수다. `supportsRefraction()`은 AGSL 엔진 생성 가능 여부다. 첫 그리기 이후 `getLastSurfacePath()`로 마지막 유리 표면의 실제 경로를 확인한다. `NONE`은 연결 후 아직 그리지 않은 상태다. `AGSL`은 하드웨어 굴절, `BITMAP`은 API 31·32 또는 소프트웨어 캔버스 등의 대체 경로다. `SOLID_UNREADY`와 `SOLID_REDUCED`는 각각 장면 준비 중과 투명도 줄이기를 뜻한다. 초기화 오류는 `getLastError()`에서 확인한다.
- [적용 프로젝트 검사](verification.md)에서 플랫폼별 소스, 빌드, 화면과 시간을 따로 확인한다. 설치한 스킬 경로와 빌드한 소스의 커밋을 기록한다. 화면 캡처는 같은 기기·배율·엔진에서 대조한다.

### Android Views 직접 사용법 (`GlassomScene` + `GlassOptics`)

Java 17 문법을 쓰며 compileSdk 33 이상이 필요하다. [Android RuntimeShader](https://developer.android.com/reference/android/graphics/RuntimeShader)는 API 33부터 제공된다.

```java
// View가 초기화될 때 한 번 생성한다.
float density = getResources().getDisplayMetrics().density;
GlassOptics glass = new GlassOptics(density);

// 사진·크기·테마가 바뀔 때 전용 작업 스레드에서 새 장면을 준비한다.
GlassomScene scene = new GlassomScene(density);
scene.buildFromBitmap(w, h, wallpaperBitmap, lightMode); // 또는 scene.buildPreset(w, h, GlassomScene.Preset.AZURE, lightMode);
// UI 스레드에서 최신 요청인지 확인하고 소유권을 넘긴 다음 View를 다시 그린다.
scene.bindTo(glass);

// onDraw에서 배경을 먼저 그린 뒤 호출한다. bounds와 radius는 실제 px이다.
scene.drawBackdrop(canvas);
RectF bounds = new RectF(16*density, 32*density, getWidth()-16*density, 124*density);
boolean dew = true;
int opacity = dew ? GlassomTokens.Optics.DEFAULT_OPACITY : GlassomTokens.Optics.APP_OPACITY;
glass.draw(canvas, bounds, 0, opacity, 0f, 0, 0f, GlassOptics.Role.PANE,
           highContrast, reduceTransparency, lightMode, dew);
if (!dew) scene.drawReadabilityTint(canvas, bounds, 0, opacity, highContrast);
// 이후 라벨과 포커스 표시를 그린다.
```

Views에서 Tactile을 쓸 때는 마지막 `dew` 인수를 `GlassOptics.Material.TACTILE, press, wake`로 바꾼다. 입력이 없으면 두 효과 모두 `null`을 넘긴다. `GlassOptics.Ripple`의 `x`, `y`에는 판 안의 상대 좌표를 넣는다. `press.progress`는 한 번 누른 뒤 흐른 시간의 비율(0~1)이다. 이동할 때는 `wake`의 좌표를 부드럽게 갱신하고 `wake.progress`에 1에서 움직임의 세기(0~1)를 뺀 값을 넣는다. 동작을 줄일 때는 두 값 모두 1로 둔다. Tactile의 셰이더가 표면색을 계산하므로 별도의 `drawReadabilityTint` 호출은 생략한다.

- **자동 정합성 검사:** Android 소스 반영 후 반드시 `node "$KIT/scripts/check-native.mjs" <android-src-dir>`를 실행해 가짜 그라데이션·불투명 흰 시트·흰 테두리 링·44dp 미만 칩이 0건인지 확인한다.
- **`GlassomTokens.java` 토큰 이름:** 카드 반경은 `RadiusDp.CARD = 28f` / `RadiusDp.CARD_COMPACT = 24f`(모바일), 시트 `RadiusDp.SHEET = 32f`, 타이포는 `TypographySp.DISPLAY` · `TITLE` · `SUBTITLE` · `BODY` · `CAPTION` · `KPI`, 팔레트는 `Dark.*` / `Light.*`를 사용한다.

## Apple 플랫폼

`python3 "$KIT/scripts/export.py" apple <dest>`는 같은 앱 타깃에 넣을 여섯 파일을 복사한다. iOS 17·macOS 14 이상에서 Prism과 Dew를 그린다.

- [GlassomScene.swift](../assets/native/apple/GlassomScene.swift): 배경을 한 번 준비하는 `GlassomBackdrop`, 뷰에 유리를 붙이는 `.glassomPane(...)`
- [GlassomUI.swift](../assets/native/apple/GlassomUI.swift): 배경 레이어에 좌표로 그리는 `.glassomUI(in:)`, `.glassomSlider(in:)`, `.glassomSwitch(in:)`와 스타일 선택 `GlassomStyle`
- [GlassomDew.swift](../assets/native/apple/GlassomDew.swift): Dew의 판, 손잡이와 막대
- [GlassomSwiftUIKit.swift](../assets/native/apple/GlassomSwiftUIKit.swift): `GlassomButton`, `GlassomChoicePill`, `GlassomSwitch`, `GlassomRow`, `GlassomMeter`, `GlassomBadge`, `GlassomPresetBackdrop`와 `.glassomTheme(...)`
- [GlassomTokens.swift](../assets/native/apple/GlassomTokens.swift): `tokens.json`에서 만든 색, 반경과 여백. Dew의 색은 `dewLight`와 `dewDark`
- [GlassomUI.metal](../assets/native/apple/GlassomUI.metal): `glassomUI`, `glassomSlider`, `glassomSwitch`와 Dew의 `glassomDew`, `glassomDewScene`, `glassomDewLens`

### 화면에 붙이기

루트를 `GlassomBackdrop`으로 감싸고 카드, 버튼, 시트마다 `.glassomPane(...)`을 붙인다. 판은 자기 위치를 스스로 찾으므로 스크롤되는 카드나 다른 내용 위에 뜨는 시트에도 좌표를 넘기지 않는다. 반경 0은 캡슐이다.

```swift
import SwiftUI

struct ReadingScreen: View {
    @Environment(\.colorScheme) private var scheme
    @State private var style = GlassomStyle.default
    @State private var reminder = true

    var body: some View {
        GlassomBackdrop(id: "Alpine") {
            Image("Alpine").resizable().scaledToFill()
        } content: {
            ScrollView {
                VStack(spacing: GlassomTokens.Spacing.s4) {
                    GlassomRow("알림", subtitle: "매일 저녁 8시") { GlassomSwitch(isOn: $reminder) }
                        .padding(GlassomTokens.Spacing.cardPad)
                        .glassomPane(radius: GlassomTokens.Radius.card)
                    Button("읽기 시작") {}
                        .buttonStyle(.plain)
                        .frame(maxWidth: .infinity, minHeight: GlassomTokens.Spacing.touchMin)
                        .glassomPane()
                }
                .padding(GlassomTokens.Spacing.pagePad)
            }
        }
        .glassomTheme(isDark: scheme == .dark, style: style)
    }
}
```

- 배경은 정지된 그림이어야 한다. 크기, 화면 배율, 밝기 모드 또는 `id`가 바뀌면 다시 준비한다. 사진을 바꿀 때는 `id`에 사진의 이름을 넣는다. 새 유리가 준비될 때까지 이전 배경을 유지한다. 처음 켤 때는 준비가 끝날 때까지 판이 단색으로 보인다.
- `style`은 `.glassomTheme(...)`에서 정한다. `glassomUI(in:style:)`처럼 직접 지정한 값이 우선한다. 지정하지 않으면 `GlassomStyle.default`이고 `apple --style dew`가 이 값을 바꾼다. `opacityPercent`를 생략하면 Prism은 22%, Dew는 50%다. 사용자가 조정한 값은 스타일마다 따로 저장한다.
- 시트처럼 가장 위에 뜨는 판에는 `role: .dock, frostLevel: 0.9`를 지정한다. 판 안의 판은 Prism에서 서리 유리, Dew에서 옅게 채운 면이 된다.
- `.sheet`나 `.popover`로 띄운 화면은 별도의 계층이라 배경 좌표가 이어지지 않는다. 같은 `GlassomBackdrop` 안에 겹쳐 놓거나 그 화면에 새 `GlassomBackdrop`을 둔다.
- 판은 준비한 배경만 비춘다. 막대 아래로 지나가는 글자나 다른 판은 비추지 않는다.

### Dew의 조작부

`GlassomSwitch`는 스타일을 따라 바뀐다. 슬라이더는 `Color.clear.glassomSlider(in:..., style: .dew, lift:)`로 그린다. 누르는 동안 `lift`를 0에서 1로 올리면 흰 손잡이가 유리로 떠오른다. Prism의 슬라이더는 불투명한 배경 레이어에 그려야 한다. 두 스타일의 손잡이는 같은 폭을 움직이므로 끌기 계산을 함께 쓴다.

선택한 탭에는 `.glassomPane(role: .selection)`을 놓고, 옮기는 동안에는 막대 전체에 `.glassomUI(in: 렌즈의 위치, role: .knob, style: .dew)`를 적용한다. 렌즈가 막대와 그 위의 글자를 함께 굴절시킨다.

Dew는 글자 뒤의 명암을 유리의 톤으로 맞춘다. 밝은 화면의 50%에서는 어떤 배경에서도 `ink`가 5.7:1 이상이다. 어두운 화면에서는 흰 배경 위의 작은 판이 2:1까지 내려간다. 밝은 사진을 쓰면 배경을 어둡게 하거나 불투명도를 75% 이상으로 올리고 실제 화면에서 다시 잰다.

### 좌표로 그리기

움직이는 배경이나 SwiftUI 밖에서 좌표를 관리하는 화면에는 배경 레이어에 직접 적용한다. iOS 17·macOS 14 이상에서 [layerEffect](https://developer.apple.com/documentation/swiftui/view/layereffect%28_%3Amaxsampleoffset%3Aisenabled%3A%29)와 [Shader.Argument](https://developer.apple.com/documentation/swiftui/shader/argument)를 사용한다. Prism은 레이어 범위, 판의 위치와 크기, 반경, 베일, 역할, 대비, 화면 배율, `frostLevel`, `tintRgba`, `darkMode` 순서가 Swift와 Metal에서 같아야 한다.

```swift
struct ReadingPanel: View {
    var body: some View {
        GeometryReader { proxy in
            let inset = GlassomTokens.Spacing.s4
            let pane = CGRect(x: inset, y: GlassomTokens.Spacing.s6,
                              width: max(0, proxy.size.width - 2 * inset), height: 96)
            Image("Alpine")
                .resizable().scaledToFill()
                .frame(width: proxy.size.width, height: proxy.size.height)
                .clipped().drawingGroup(opaque: true)
                .glassomUI(in: pane, opacityPercent: 50, role: .pane, darkInk: true)
                .overlay(alignment: .topLeading) {
                    Text("읽는 중 3권").font(.headline).foregroundStyle(.black)
                        .frame(width: pane.width, height: pane.height)
                        .offset(x: pane.minX, y: pane.minY)
                }
        }
    }
}
```

SwiftUI는 `maxSampleOffset`을 계산할 때 2단 TIR 윤곽선 광도파관의 최대 탐색 폭(`164pt`)과 모서리·사각형 광학 반경 중 더 큰 값을 사용한다. 반경이 작은 카드도 넓게 휘고 윤곽선을 따라 빛을 모으므로 레이어를 미리 자르면 가장자리에 복제된 선이나 광원 끊김이 생긴다.

`Alpine`에는 앱이 관리하는 불투명 이미지를 지정한다. 보이는 전체 배경에 효과를 적용하고 위치와 반경을 로컬 포인트로 전달한다. `darkInk`는 투명도 줄이기에서 전경색에 어울리는 바탕을 선택한다. 모션은 호스트의 `accessibilityReduceMotion`을 따른다. 이 방식은 별도 흐림 텍스처가 없다. Prism은 `diffuse(..., 2.35f)` 9-tap 커널로 흐림을 근사하고, Dew는 판마다 44곳을 읽는다. M5 맥에서 잰 Dew의 GPU 비용은 Prism의 두 배쯤이고 `GlassomBackdrop`을 쓰면 절반쯤이다. 플랫폼 뷰를 포함한 레이어와 구형 OS에서는 지원 여부를 확인하고 단색 표면을 준비한다.

Prism의 `.glassomUI(in:)`를 여러 번 이어 쓰면 한 번마다 읽을 레이어가 사방으로 164pt씩 커진다. 3배 화면의 시뮬레이터에서는 여섯 번째부터 배경까지 사라졌다. 호출마다 뒤에 `.clipped()`를 붙이면 열두 번까지 정상으로 그려졌다. Dew에는 이 처리가 들어 있다.

적용 후 `node "$KIT/scripts/check-native.mjs" --platform apple <앱 소스 경로>`로 정합성을 확인한다.

## OpenGL ES 3.0과 WebGL 2

[glass.frag](../assets/native/glsl/glass.frag)는 화면 공간의 `gl_FragCoord`를 읽는다. 전체 화면 삼각형 또는 안티앨리어싱 여백 1px를 포함한 사각형에 그린다.

- `viewport`는 프레임버퍼 왼쪽 **아래**를 원점으로 한 `(x, y, width, height)`, 단위는 물리 픽셀이다. `unit`은 논리 픽셀당 물리 픽셀 수, `radius`는 물리 픽셀이다.
- `uvRect`는 판 왼쪽 **위**에 대응하는 UV와 부호 있는 UV 길이다. 위가 `v=0`인 전체 장면 `W×H`에서 판의 왼쪽 위가 `(x,y)`라면 `(x/W,y/H,w/W,h/H)`다. 위가 `v=1`이면 `(x/W,1-y/H,w/W,-h/H)`다.
- `opacity`는 0~1, `contrast`는 0 또는 1, `role`은 표의 번호다. 세 텍스처를 선형 보간과 `CLAMP_TO_EDGE`로 바인딩한다. 읽는 텍스처와 쓰는 프레임버퍼는 분리한다.
- 출력은 피복률을 알파에 넣은 일반 RGBA다. 불투명한 배경에 `SRC_ALPHA, ONE_MINUS_SRC_ALPHA`를 적용하고 뒤에 전경을 그린다. `glass.frag`는 별도의 `theme` 유니폼이나 그림자·명암 보정 워시를 내장하지 않으므로, 호스트에서 [광학 규격](optics.md)의 다크/라이트 배경 노출 보정과 `tokens.json`의 그림자(`elevation.*`)를 함께 적용한다. 렌더러가 요구하는 색공간과 알파 규약을 점검한다.

## 검증 범위

앱 코드가 있는 디렉터리에서 플랫폼을 하나씩 검사한다. 키트 자체와 함께 배포된 런타임 파일만 있는 경로는 연동을 확인할 수 없다. Android와 Apple이 섞여 있으면 각 대상의 소스와 기기 기록을 분리한다.

소스 검사는 앱 코드에서 공식 컴포넌트, 광학 호출, 토큰 참조를 나눠 보고한다. Compose는 `GlassomBackdrop`과 판을 그리는 컴포넌트 또는 `glassomPane`을 함께 찾는다. Views는 같은 파일에서 `GlassomScene`, `GlassOptics`, `bindTo`와 그리기 호출을 찾는다. SwiftUI의 배경 그라데이션과 버튼만으로는 광학 경로를 확인할 수 없다. `GlassomBackdrop`과 `.glassomPane(...)`을 함께 쓰거나 `.glassomUI(...)`, `.glassomSlider(...)`, `.glassomSwitch(...)` 중 하나가 필요하다. 이 검사는 호출 관계나 실행 여부를 보장하지 않는다. 래퍼와 별칭을 쓴 앱은 실제 호출과 빌드 결과를 함께 확인한다.

```sh
node "$KIT/scripts/check-native.mjs" --platform android path/to/android-app
node "$KIT/scripts/check-native.mjs" --platform apple path/to/apple-app
node "$KIT/scripts/verify-project.mjs" --config project.json
```

[프로젝트 검증 설정](verification.md)으로 기준·후보 PNG 폴더를 비교한다. [빌드·실행과 기기 측정](measurements.md)은 같은 플랫폼, 기기, 빌드, 시나리오 식별자를 사용한다. Apple의 Metal 출력은 Apple 기기에서, GLSL의 재질은 실제 호스트 텍스처와 배경 좌표에서 별도로 확인한다.

### Apple 실행 기록

- **확인한 환경:** Xcode 27.3. iPhone 18 Pro 시뮬레이터(iOS 27.2, 3배 화면)와 macOS 27.4(Apple M5, 2배 화면)에서 카드, 버튼, 탭, 슬라이더, 스위치, 시트를 밝은 화면과 어두운 화면, 불투명도 0~100%로 실행했다. 대비 증가와 투명도 줄이기도 켜서 확인했다.
- **빌드만 확인한 환경:** 최소 버전 iOS 17·macOS 14의 앱 빌드, iPhone용 서명 없는 빌드, tvOS 17·visionOS 1의 타입 검사.
- **확인하지 않은 것:** 실제 iPhone과 iPad의 화면과 속도, iOS 17·18·26과 macOS 14·15·26에서의 실행.

### 이전 기록 (3.5)
- **웹 (Vanilla 1-Link · Tailwind Preset · Catalog · Demo · Prism):** Windows Chrome 159 WebGL 2 / Canvas 2D (`sync_tokens.py --check`, `check.mjs`, `prism.mjs`, `check-ui.mjs`) 실측 통과 — `.xg-sheet` Layer 2 `+22%` 프로스티드 밉맵 블러 및 Prism Eclipse 크리스털 스위치 검증.
- **독립 GLSL (`glass.frag` + `tokens.json`):** Windows Chrome 159 WebGL 2에서 원본 셰이더 무수정 컴파일(`glErr: 0`), `frostLevel` / `tintRgba` / Prism `selection()` 렌더링 확인.
- **Android 네이티브 (`GlassomTokens.java` + `GlassOptics.java` + `GlassomScene.java` + `GlassomComposeKit.kt`):** JDK 21(`--release 17`) + Android SDK 36(`aapt2`/`d8`/`apksigner`) 무오류 컴파일, 실구동 Android API 36 에뮬레이터(`1440×3120 @ 560dpi`)에서 4-셰이더 AGSL(`sharp`/`mist`/`frosted`/`illumination`) + `drawPrismSwitch` + `drawPrismSlider` + Layer 2 프로스티드 시트 + 틴트 리퀴드 글래스 CTA 실렌더링 확인 및 `check-native.mjs` 통과.
- **Apple (SwiftUI / Metal):** `GlassomTokens.swift` · `GlassomUI.swift` · `GlassomUI.metal`(`glassomUI`/`glassomSlider`/`glassomSwitch`) · `GlassomSwiftUIKit.swift` 10개 `glassomUI` 인자 순서·타입, 토큰 1:1 정적 일치 및 `check-native.mjs` 검사 완료. 실물 Xcode 빌드 및 iPhone/macOS 렌더링은 Apple 기기 환경에서 추후 확인한다.
