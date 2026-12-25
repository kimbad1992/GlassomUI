plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.glassomui"
    compileSdk = 36
    defaultConfig { minSdk = 31 }

    // Compile the sources shipped by export.py, keeping both integration paths in sync.
    sourceSets["main"].java.srcDir("../../../skills/glassomui/assets/native/android")
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    api(platform("androidx.compose:compose-bom:2024.12.01"))
    api("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
}
