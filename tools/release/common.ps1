# Shared helpers for the Dhanvanth Drawing release scripts. Dot-source: . "$PSScriptRoot\common.ps1"
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path "$PSScriptRoot\..\..").Path
$Sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif (Test-Path "$Root\local.properties") {
  ((Get-Content "$Root\local.properties" | Where-Object { $_ -match '^sdk.dir=' }) -replace '^sdk.dir=', '' -replace '\\:', ':' -replace '\\\\', '\') } else { "E:\Android\Sdk" }
$BuildTools = (Get-ChildItem "$Sdk\build-tools" -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
$AppName = "Dhanvanth-Drawing"
function Get-GradleVersion {
  $g = Get-Content "$Root\app\build.gradle.kts" -Raw
  [pscustomobject]@{
    Name = [regex]::Match($g, 'versionName\s*=\s*"([^"]+)"').Groups[1].Value
    Code = [int][regex]::Match($g, 'versionCode\s*=\s*(\d+)').Groups[1].Value
    AppId = [regex]::Match($g, 'applicationId\s*=\s*"([^"]+)"').Groups[1].Value
  }
}
function Assert-SemVer([string]$v) { if ($v -notmatch '^\d+\.\d+\.\d+$') { throw "Version '$v' is not semantic (X.Y.Z)." } }
function Get-ReleaseDir([string]$v) { Join-Path $Root "releases\v$v" }
