# Build Guide

Requirements: JDK 17+ (JDK 21 used), Android SDK (compileSdk 36, build-tools 36), Node.js 18+ (for validators/tests), Windows PowerShell or any shell.

```powershell
# one-time: tell Gradle where the SDK is
"sdk.dir=E\:\\Android\\Sdk" | Set-Content local.properties
# validate + clean build + lint (+ release if keystore.properties exists)
.\tools\release\build-release.ps1
# or manually
node tools\validate.js
.\gradlew.bat clean assembleDebug lintDebug
```
Output: `app\build\outputs\apk\debug\app-debug.apk` (never ship from here — package it with `tools\release\package-release.ps1`).

Versions: Gradle 8.14.3 wrapper · AGP 8.11.1 · Kotlin plugin 2.1.21 · Java target 17 · androidx core-ktx 1.16.0 / activity-ktx 1.10.1 / webkit 1.14.0.
