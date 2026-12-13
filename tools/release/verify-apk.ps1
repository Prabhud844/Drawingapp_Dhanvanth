<# Check an APK's package, version, label, permissions and signature.
   Usage: .\tools\release\verify-apk.ps1 -Apk <path> [-Version 1.2.1] #>
param([Parameter(Mandatory)][string]$Apk, [string]$Version)
. "$PSScriptRoot\common.ps1"
$v = Get-GradleVersion; if (-not $Version) { $Version = $v.Name }
$badging = & "$BuildTools\aapt2.exe" dump badging $Apk
$pkg = ($badging | Select-String "^package:").Line
$label = ($badging | Select-String "^application-label:").Line
$perms = $badging | Select-String "uses-permission" | ForEach-Object { $_.Line }
$ok = $true
if ($pkg -notmatch "name='$([regex]::Escape($v.AppId))'") { Write-Warning "Unexpected package: $pkg"; $ok = $false }
if ($pkg -notmatch "versionName='$([regex]::Escape($Version))'") { Write-Warning "versionName mismatch: $pkg"; $ok = $false }
if ($label -notmatch "Dhanvanth Drawing") { Write-Warning "Label is not Dhanvanth Drawing: $label"; $ok = $false }
if ($perms -match "android.permission.INTERNET") { Write-Warning "INTERNET permission present!"; $ok = $false }
Write-Host $pkg; Write-Host $label; Write-Host ("Permissions: " + ($(if ($perms) { $perms -join "; " } else { "none" })))
$cert = & "$BuildTools\apksigner.bat" verify --print-certs $Apk 2>&1 | Select-String "Signer #1 certificate DN"
Write-Host "Signer: $cert"
if ($cert -match "CN=Android Debug") { Write-Host "Signature: DEBUG key (fine for sideloading; not for Play Store)" }
if (-not $ok) { throw "APK verification failed" } else { Write-Host "APK verification PASSED" }
