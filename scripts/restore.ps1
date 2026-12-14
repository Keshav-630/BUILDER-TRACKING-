# Restore a database backup into a SEPARATE test database to prove backups work.
#   powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 backups\db_2026-12-06_0200.dump
# It never touches the live database. It prints row counts so you can compare.

param([Parameter(Mandatory = $true)][string]$DumpFile)
$ErrorActionPreference = "Stop"
if (-not (Test-Path $DumpFile)) { throw "File not found: $DumpFile" }

docker cp $DumpFile buildtrack-db:/tmp/restore.dump
docker exec buildtrack-db dropdb -U buildtrack --if-exists buildtrack_restore_test
docker exec buildtrack-db createdb -U buildtrack buildtrack_restore_test
docker exec buildtrack-db pg_restore -U buildtrack -d buildtrack_restore_test --no-owner /tmp/restore.dump
docker exec buildtrack-db rm /tmp/restore.dump

$q = 'SELECT (SELECT count(*) FROM "Site") sites, (SELECT count(*) FROM "ClientPayment") owner_payments, (SELECT count(*) FROM "Expense") expenses, (SELECT count(*) FROM "AuditLog") audit_rows;'
# (SQL goes through stdin: Windows PowerShell strips the inner quotes from native arguments)
Write-Host "Restored copy:"
$q | docker exec -i buildtrack-db psql -U buildtrack -d buildtrack_restore_test
Write-Host "Live database:"
$q | docker exec -i buildtrack-db psql -U buildtrack -d buildtrack
Write-Host "If the numbers match (or restored is slightly older), the backup is good."
