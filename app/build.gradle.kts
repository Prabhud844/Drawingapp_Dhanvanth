import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.doodlecoach.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.doodlecoach.app"   // change before publishing
        minSdk = 26                            // Android 8.0+
        targetSdk = 36                         // verify current Play Console requirement before submission
        versionCode = 3
        versionName = "1.2.0"
    }

    // Release signing: create keystore.properties next to settings.gradle.kts (never commit it)
    val keyFile = rootProject.file("keystore.properties")
    if (keyFile.exists()) {
        val k = Properties().apply { keyFile.inputStream().use { load(it) } }
        signingConfigs {
            create("release") {
                storeFile = rootProject.file(k.getProperty("storeFile"))
                storePassword = k.getProperty("storePassword")
                keyAlias = k.getProperty("keyAlias")
                keyPassword = k.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keyFile.exists()) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    androidResources { noCompress += listOf("js", "css", "html") }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")        // FileProvider, window insets
    implementation("androidx.activity:activity-ktx:1.10.1") // back button, file pickers, edge-to-edge
    implementation("androidx.webkit:webkit:1.14.0")         // WebViewAssetLoader (offline https origin)
}
