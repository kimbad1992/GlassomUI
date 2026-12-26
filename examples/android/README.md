# GlassomUI Android

Android Studio에서 이 디렉터리를 열고 `:sample`을 실행하세요. 첫 화면에서 도시·호수·숲 사진, 라이트·다크 모드, Prism, Dew, Tactile을 바꿔 볼 수 있습니다. **알림 설정 예시 열기**를 누르면 시트 안의 입력칸, 카드, 시간대 슬라이더와 스위치를 시험할 수 있습니다. 알림 예약과 권한 요청은 필요하지 않습니다.

## 실행

JDK 17 또는 21, Android SDK 36, Android 12(API 31) 이상 기기가 필요합니다. 하드웨어 가속을 지원하는 Android 13(API 33) 이상에서 AGSL 굴절이 동작합니다. API 31·32에서는 비트맵과 색조로 대체합니다.

```sh
# examples/android
./gradlew :sample:installDebug
adb shell am start -n dev.glassomui.sample/.MainActivity
```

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

Logcat에서 `GlassomUI` 태그의 `AGSL=true`를 확인하고, 두 스타일에서 카드와 시트 안쪽의 굴절을 사진의 건물이나 나무 경계와 비교해 보세요. [Compose·Views 연결 방법](../../skills/glassomui/references/native.md)
