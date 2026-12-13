<# Validate content, then clean-build debug (+ release when keystore.properties exists) and lint.
   Usage: .\tools\release\build-release.ps1 #>
. "$PSScriptRoot\common.ps1"
Set-Location $Root
$v = Get-GradleVersion; Assert-SemVer $v.Name
Write-Host "Building $AppName $($v.Name) (versionCode $($v.Code), $($v.AppId))"
node tools/validate.js; if ($LASTEXITCODE) { throw "Lesson validation failed" }
Get-ChildItem app\src\main\assets\www\*.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE) { throw "Syntax error in $($_.Name)" } }
$tasks = @("clean", "assembleDebug", "lintDebug")
if (Test-Path "$Root\keystore.properties") { $tasks += "assembleRelease" } else { Write-Warning "keystore.properties not found: building DEBUG-signed APK only (see docs/RELEASE_PROCESS.md)." }
& .\gradlew.bat @tasks --console=plain; if ($LASTEXITCODE) { throw "Gradle build failed" }
Select-String -Path app\build\reports\lint-results-debug.txt -Pattern "errors," | ForEach-Object { Write-Host "Lint: $($_.Line)" }
$apk = if (Test-Path app\build\outputs\apk\release\app-release.apk) { "app\build\outputs\apk\release\app-release.apk" } else { "app\build\outputs\apk\debug\app-debug.apk" }
Write-Host "APK: $apk"
