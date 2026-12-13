# FIX_AND_BUILD.ps1
# One-command rebuild for DoodleCoach.
# Usage:
#   .\FIX_AND_BUILD.ps1            # build debug APK only
#   .\FIX_AND_BUILD.ps1 -Install   # build, then install + launch on emulator
#   .\FIX_AND_BUILD.ps1 -Clean     # clean, then build
#
# Safe to re-run. Does not upgrade dependencies. Only creates local.properties
# if it is missing and never overwrites an existing one.

param(
    [switch]$Install,
    [switch]$Clean
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $projectRoot

$apkPath = Join-Path $projectRoot "app\build\outputs\apk\debug\app-debug.apk"
$gradlew  = Join-Path $projectRoot "gradlew.bat"

Write-Host "== DoodleCoach build ==" -ForegroundColor Cyan
Write-Host "Project: $projectRoot"

# 1. local.properties (SDK location)
$localProps = Join-Path $projectRoot "local.properties"
if (-not (Test-Path -LiteralPath $localProps)) {
    $sdkDir = $env:ANDROID_SDK_ROOT
    if (-not $sdkDir) { $sdkDir = $env:ANDROID_HOME }
    if (-not $sdkDir) { $sdkDir = "E:\Android\Sdk" }
    if (-not (Test-Path -LiteralPath $sdkDir)) {
        throw "Android SDK not found. Set ANDROID_SDK_ROOT or edit local.properties."
    }
    $escaped = $sdkDir.Replace('\', '\\').Replace(':', '\:')
    "sdk.dir=$escaped" | Set-Content -LiteralPath $localProps -Encoding ASCII
    Write-Host "Created local.properties -> sdk.dir=$sdkDir" -ForegroundColor Yellow
} else {
    Write-Host "local.properties present."
}

# 2. Sanity check: no leftover AppLog references
$appLogHits = Get-ChildItem -Path (Join-Path $projectRoot "app\src") -Recurse -Include *.kt,*.java -ErrorAction SilentlyContinue |
    Select-String -Pattern "AppLog" -SimpleMatch
if ($appLogHits) {
    Write-Warning "Found 'AppLog' references (build may fail):"
    $appLogHits | ForEach-Object { Write-Warning ("  {0}:{1}" -f $_.Path, $_.LineNumber) }
} else {
    Write-Host "No AppLog references. OK."
}

if (-not (Test-Path -LiteralPath $gradlew)) {
    throw "gradlew.bat not found at $gradlew"
}

# 3. Build
if ($Clean) {
    Write-Host "`nRunning clean..." -ForegroundColor Cyan
    & $gradlew clean
    if ($LASTEXITCODE -ne 0) { throw "clean failed with exit code $LASTEXITCODE" }
}

Write-Host "`nRunning assembleDebug..." -ForegroundColor Cyan
& $gradlew assembleDebug
if ($LASTEXITCODE -ne 0) { throw "assembleDebug failed with exit code $LASTEXITCODE" }

if (-not (Test-Path -LiteralPath $apkPath)) {
    throw "Build finished but APK not found at $apkPath"
}

# 4. Report APK
$apk = Get-Item -LiteralPath $apkPath
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $apkPath).Hash
Write-Host "`n== APK ==" -ForegroundColor Green
Write-Host ("Path : {0}" -f $apk.FullName)
Write-Host ("Size : {0:N0} bytes" -f $apk.Length)
Write-Host ("SHA256: {0}" -f $hash)

# 5. Optional install + launch
if ($Install) {
    $adb = "adb"
    $devices = & $adb devices
    $ready = $devices | Select-String -Pattern "device$"
    if (-not $ready) {
        throw "No connected emulator/device. Start the emulator or omit -Install."
    }

    Write-Host "`nInstalling..." -ForegroundColor Cyan
    & $adb install -r $apkPath
    if ($LASTEXITCODE -ne 0) { throw "adb install failed with exit code $LASTEXITCODE" }

    Write-Host "Launching..." -ForegroundColor Cyan
    & $adb shell am start -W -n com.doodlecoach.app/.MainActivity
}

Write-Host "`nDone." -ForegroundColor Green
