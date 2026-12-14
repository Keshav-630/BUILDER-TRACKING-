# BuildTrack local backup: database dump + photos + Excel copy.
# Run any time:   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
# Schedule daily with Windows Task Scheduler (see BACKUP.md).
# Keeps the last 90 days of backups in .\backups (copy that folder to Google Drive / USB too).

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$dir = Join-Path $root "backups"
New-Item -ItemType Directory -Force $dir | Out-Null

# 1) Database (full SQL dump, compressed by pg_dump custom format)
$dbFile = Join-Path $dir "db_$stamp.dump"
docker exec buildtrack-db pg_dump -U buildtrack -d buildtrack -Fc -f /tmp/backup.dump
docker cp buildtrack-db:/tmp/backup.dump $dbFile
docker exec buildtrack-db rm /tmp/backup.dump
if ((Get-Item $dbFile).Length -lt 1000) { throw "Database backup looks empty: $dbFile" }
Write-Host "Database  -> $dbFile"

# 2) Photos and bills
if (Test-Path (Join-Path $root "uploads")) {
  $zip = Join-Path $dir "uploads_$stamp.zip"
  Compress-Archive -Path (Join-Path $root "uploads\*") -DestinationPath $zip -Force
  Write-Host "Photos    -> $zip"
}

# 3) Excel copy you can open anywhere
npx tsx scripts/export-excel.ts "backups/excel_$stamp.xlsx"

# 4) Remove backups older than 90 days
Get-ChildItem $dir -File | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-90) } | Remove-Item
Write-Host "Backup complete."
