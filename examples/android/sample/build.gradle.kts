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
