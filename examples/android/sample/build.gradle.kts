plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.glassomui.sample"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.glassomui.sample"
        minSdk = 31
        targetSdk = 36
    }

    // Opt-in local measurements run in a separate app sandbox. The regular
    // debug and release variants keep their original IDs and runners.
    if (providers.gradleProperty("glassomProbe").isPresent) {
        buildTypes.create("probe") {
            initWith(buildTypes.getByName("release"))
            matchingFallbacks.add("release")
            applicationIdSuffix = ".verification"
            signingConfig = signingConfigs.getByName("debug")
        }
        testBuildType = "probe"
        defaultConfig.testInstrumentationRunner = "dev.glassomui.sample.SceneProbe"
        // Package the local web runtime only in the opt-in instrumentation APK.
        sourceSets["androidTest"].assets.srcDir(
            providers.gradleProperty("glassomWebAssets").getOrElse("../../../skills/glassomui/assets/web")
        )
    }

    sourceSets["main"].assets.srcDir("../../../skills/glassomui/assets/demo/wallpapers")
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation(project(":glassomui"))
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.compose.material3:material3")
}
