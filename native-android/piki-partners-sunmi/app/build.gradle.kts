import java.io.File
import java.util.Properties

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
}

android {
  namespace = "com.pikidelivery.partners"
  compileSdk = 35

  defaultConfig {
    applicationId = "com.pikidelivery.partners"
    minSdk = 26
    targetSdk = 35
    versionCode = 2
    versionName = "1.0.0"
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  kotlinOptions {
    jvmTarget = "17"
  }

  buildTypes {
    getByName("release") {
      isMinifyEnabled = false
    }
  }
}

// The private AAR is optional. The shipped implementation deliberately uses
// UnsupportedVendorSunmiPrinterAdapter until an approved vendor adapter exists.
// If CI supplies the AAR, it is available for future adapter sources without
// making a build depend on a private file that is absent from the repository.
val optionalSunmiAar = layout.projectDirectory.file("libs/sunmi-printer-sdk.aar").asFile
if (optionalSunmiAar.isFile) {
  dependencies {
    compileOnly(files(optionalSunmiAar))
  }
} else {
  logger.lifecycle("Sunmi SDK AAR not found; using UnsupportedVendorSunmiPrinterAdapter")
}

dependencies {
  implementation("androidx.core:core-ktx:1.15.0")
  implementation("androidx.activity:activity-ktx:1.9.3")
  implementation("androidx.webkit:webkit:1.12.1")
  implementation("com.google.firebase:firebase-messaging-ktx:24.1.0")
  implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}

// Google Services is needed for FCM, but local validation and non-FCM builds
// must remain possible without committing google-services.json.
if (file("google-services.json").isFile) {
  apply(plugin = "com.google.gms.google-services")
} else {
  logger.lifecycle("google-services.json not found; Google Services plugin not applied")
}

val keyProperties = Properties()
val keyPropertiesFile = rootProject.file("key.properties")
if (keyPropertiesFile.isFile) {
  keyPropertiesFile.inputStream().use(keyProperties::load)
}

fun signingValue(property: String, environment: String): String? =
  keyProperties.getProperty(property)?.trim()?.takeIf { it.isNotEmpty() }
    ?: providers.environmentVariable(environment).orNull?.trim()?.takeIf { it.isNotEmpty() }

val signingStoreFile = signingValue("storeFile", "PIKI_SIGNING_STORE_FILE")?.let(::File)
val signingStorePassword = signingValue("storePassword", "PIKI_SIGNING_STORE_PASSWORD")
val signingKeyAlias = signingValue("keyAlias", "PIKI_SIGNING_KEY_ALIAS")
val signingKeyPassword = signingValue("keyPassword", "PIKI_SIGNING_KEY_PASSWORD")

if (signingStoreFile != null && signingStoreFile.isFile &&
  signingStorePassword != null && signingKeyAlias != null && signingKeyPassword != null
) {
  android.signingConfigs.create("release") {
    storeFile = signingStoreFile
    storePassword = signingStorePassword
    keyAlias = signingKeyAlias
    keyPassword = signingKeyPassword
  }
  android.buildTypes.getByName("release") {
    signingConfig = android.signingConfigs.getByName("release")
  }
}

val releaseRequested = gradle.startParameter.taskNames.any { it.contains("release", ignoreCase = true) }
if (releaseRequested && android.buildTypes.getByName("release").signingConfig == null) {
  throw GradleException(
    "Release bloqueada: falta una keystore/firma válida (key.properties o PIKI_SIGNING_*)."
  )
}
