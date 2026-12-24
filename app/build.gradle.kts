plugins { id("com.android.application") }
android {
 namespace = "org.mariktech.client"
 compileSdk = 35
 defaultConfig { applicationId = "org.mariktech.client"; minSdk = 23; targetSdk = 35; versionCode = 14; versionName = "0.14" }
 buildFeatures { buildConfig = true }
 flavorDimensions += "mode"
 productFlavors {
  create("owner") { dimension = "mode"; buildConfigField("boolean","USER_ONLY","false") }
  create("user") { dimension = "mode"; applicationIdSuffix = ".user"; buildConfigField("boolean","USER_ONLY","true") }
 }
}