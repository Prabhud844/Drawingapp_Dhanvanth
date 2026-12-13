<# Write a sha256sum-compatible SHA256SUM.txt for one or more files.
   Usage: .\tools\release\generate-checksum.ps1 -Files a.apk -Out SHA256SUM.txt #>
param([Parameter(Mandatory)][string[]]$Files, [Parameter(Mandatory)][string]$Out)
$lines = foreach ($f in $Files) { $h = (Get-FileHash $f -Algorithm SHA256).Hash.ToLower(); "$h *$(Split-Path $f -Leaf)" }
$lines | Set-Content -Path $Out -Encoding ascii
$lines | ForEach-Object { Write-Host $_ }
