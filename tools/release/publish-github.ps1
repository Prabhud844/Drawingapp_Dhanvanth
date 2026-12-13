<# Tag the current commit and publish releases\vX.Y.Z as a GitHub Release with the APK and checksum.
   Uses the GitHub credential already stored for 'git push' (Git Credential Manager); the token is never printed.
   Refuses if the tag or release already exists. Never force-pushes.
   Usage: .\tools\release\publish-github.ps1 [-Version 1.2.1] [-Repo Prabhud844/Drawingapp_Dhanvanth] #>
param([string]$Version, [string]$Repo = "Prabhud844/Drawingapp_Dhanvanth")
. "$PSScriptRoot\common.ps1"
$ErrorActionPreference = "Continue"  # git writes progress to stderr; failures are checked via $LASTEXITCODE
Set-Location $Root
if (-not $Version) { $Version = (Get-GradleVersion).Name }; Assert-SemVer $Version
$dir = Get-ReleaseDir $Version; $tag = "v$Version"; $apk = "$dir\APK\$AppName-v$Version.apk"; $sum = "$dir\CHECKSUM\SHA256SUM.txt"
if (-not (Test-Path $apk)) { throw "Missing $apk (run package-release.ps1)." }
if (git status --porcelain) { throw "Working tree not clean: commit the release files first." }
git fetch origin --tags; if ($LASTEXITCODE) { throw "fetch failed" }
if (git rev-list HEAD..origin/main) { throw "origin/main has commits you do not have: pull/merge first." }
if (git tag -l $tag) { throw "Tag $tag already exists." }
git push origin HEAD:main; if ($LASTEXITCODE) { throw "push failed" }
git tag -a $tag -m "Dhanvanth Drawing $tag"; git push origin $tag; if ($LASTEXITCODE) { throw "tag push failed" }
$credIn = Join-Path $env:TEMP "dd-cred-$PID.txt"; [IO.File]::WriteAllText($credIn, "protocol=https`nhost=github.com`n`n")  # LF only (PS 5.1 pipes CRLF)
$cred = cmd /c "git credential fill < `"$credIn`""; Remove-Item $credIn
if ($env:GITHUB_TOKEN) { $cred = @("password=$env:GITHUB_TOKEN") }
$token = ($cred | Where-Object { $_ -like "password=*" }) -replace '^password=', ''
if (-not $token) { throw "No stored GitHub credential. Sign in once with 'git push' or set GITHUB_TOKEN." }
$h = @{ Authorization = "Bearer $token"; Accept = "application/vnd.github+json"; "X-GitHub-Api-Version" = "2022-11-28" }
$notes = Get-Content "$dir\RELEASE_NOTES.md" -Raw
$title = "Dhanvanth Drawing $tag"; if ((Get-Content "$dir\BUILD_INFORMATION.md" -Raw) -match "DEBUG") { $title += " (debug-signed APK)" }
$body = @{ tag_name = $tag; name = $title; body = $notes; draft = $false; prerelease = $false } | ConvertTo-Json
$rel = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$Repo/releases" -Headers $h -Body $body -ContentType "application/json"
foreach ($f in @($apk, $sum)) {
  $ct = if ($f -like "*.apk") { "application/vnd.android.package-archive" } else { "text/plain" }
  $up = $rel.upload_url -replace '\{.*\}', ''
  Invoke-RestMethod -Method Post -Uri "$up?name=$(Split-Path $f -Leaf)" -Headers $h -InFile $f -ContentType $ct | Out-Null
}
$dl = "https://github.com/$Repo/releases/download/$tag/$AppName-v$Version.apk"
$tmp = Join-Path $env:TEMP "dd-verify-$Version.apk"; Invoke-WebRequest $dl -OutFile $tmp
$want = (Get-FileHash $apk -Algorithm SHA256).Hash; $got = (Get-FileHash $tmp -Algorithm SHA256).Hash; Remove-Item $tmp
if ($want -ne $got) { throw "Downloaded APK hash mismatch!" }
Write-Host "Published $($rel.html_url)`nDownload verified: $dl`nSHA-256 $got"
