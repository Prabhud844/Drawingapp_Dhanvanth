<# Create releases\vX.Y.Z from the freshly built APK. Refuses to touch an existing version folder.
   Usage: .\tools\release\package-release.ps1 [-Version 1.2.1] [-Apk app\build\outputs\apk\debug\app-debug.apk] #>
param([string]$Version, [string]$Apk)
. "$PSScriptRoot\common.ps1"
$v = Get-GradleVersion; if (-not $Version) { $Version = $v.Name }; Assert-SemVer $Version
if ($Version -ne $v.Name) { throw "Requested $Version but build.gradle.kts says $($v.Name). Bump the version first." }
$dir = Get-ReleaseDir $Version
if (Test-Path $dir) { throw "releases\v$Version already exists. Never overwrite a release: bump versionName/versionCode instead." }
$prev = Get-ChildItem "$Root\releases" -Directory -ErrorAction SilentlyContinue | Where-Object Name -match '^v\d' | ForEach-Object { Get-Content "$($_.FullName)\BUILD_INFORMATION.md" -Raw -ErrorAction SilentlyContinue } | Select-String -Pattern "versionCode: (\d+)" -AllMatches
foreach ($m in $prev.Matches) { if ([int]$m.Groups[1].Value -ge $v.Code) { throw "versionCode $($v.Code) is not higher than an existing release ($($m.Groups[1].Value))." } }
if (-not $Apk) { $Apk = if (Test-Path "$Root\app\build\outputs\apk\release\app-release.apk") { "$Root\app\build\outputs\apk\release\app-release.apk" } else { "$Root\app\build\outputs\apk\debug\app-debug.apk" } }
& "$PSScriptRoot\verify-apk.ps1" -Apk $Apk -Version $Version
New-Item -ItemType Directory -Path "$dir\APK", "$dir\CHECKSUM", "$dir\screenshots" | Out-Null
$name = "$AppName-v$Version.apk"
Copy-Item $Apk "$dir\APK\$name"
& "$PSScriptRoot\generate-checksum.ps1" -Files "$dir\APK\$name" -Out "$dir\CHECKSUM\SHA256SUM.txt"
$signed = if ($Apk -match "release") { "release key" } else { "Android DEBUG key (sideload build)" }
@"
# Build information — Dhanvanth Drawing v$Version

- versionName: $Version
- versionCode: $($v.Code)
- applicationId: $($v.AppId)
- APK: APK/$name ($((Get-Item "$dir\APK\$name").Length) bytes)
- SHA-256: $((Get-FileHash "$dir\APK\$name" -Algorithm SHA256).Hash)
- Signed with: $signed
- Built: $(Get-Date -Format "yyyy-MM-dd HH:mm zzz")
- Git commit: $(git -C $Root rev-parse --short HEAD)
- Build tools: $(Split-Path $BuildTools -Leaf)
"@ | Set-Content "$dir\BUILD_INFORMATION.md" -Encoding utf8
if (-not (Test-Path "$dir\RELEASE_NOTES.md")) { "# Dhanvanth Drawing v$Version`n`n(Write release notes here.)" | Set-Content "$dir\RELEASE_NOTES.md" -Encoding utf8 }
Write-Host "Packaged $dir. Add TEST_REPORT.html, DEVICE_COMPATIBILITY.html and screenshots, then commit."
