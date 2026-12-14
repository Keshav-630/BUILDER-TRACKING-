# Backups — how we make sure data is never lost

**Rule: three copies, in three places, and we test restoring them.**

| Copy | Where | How often | Kept |
|---|---|---|---|
| 1. Live database | PostgreSQL (cloud, Mumbai) | always | — |
| 2. Database + photos backup | A *different* provider/account (e.g. Cloudflare R2, Google Drive) | every night | 90 days |
| 3. Excel copy | Company owner's Google Drive / email | every week (or any time from Reports) | forever |

Plus, inside the app:
- The database refuses hard deletes; deletes go to the recycle bin.
- An append-only change history records every change with before/after values.

## On this computer (now)

Run a backup any time:

```powershell
npm run backup
```

It writes to `backups\`: `db_*.dump` (full database), `uploads_*.zip` (photos/bills) and `excel_*.xlsx`.
Files older than 90 days are removed. **Copy the `backups` folder to Google Drive or a USB drive.**

Schedule it daily (Windows Task Scheduler, runs at 9 PM):

```powershell
schtasks /Create /SC DAILY /ST 21:00 /TN "BuildTrack backup" /TR "powershell -ExecutionPolicy Bypass -File C:\projects\construction-app\scripts\backup.ps1"
```

## Test that a backup really restores (do this monthly)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 backups\db_YYYY-MM-DD_HHMM.dump
```

It restores into a separate test database (`buildtrack_restore_test`), never the live one, and prints
row counts for both so you can compare.

## In production (when the app is online)

1. **Provider backups**: turn on daily backups and point-in-time recovery on the database host.
2. **Nightly off-site dump** with `pg_dump` to a second provider. The workflow in
   `.github/workflows/backup.yml` does this from GitHub every night once these repository secrets are set:
   `DATABASE_URL`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_KEY`, `BACKUP_S3_SECRET`.
3. **Weekly Excel** to the owner: run `npm run export-excel` on a schedule and upload/email the file.
4. **Monthly restore test** into a throwaway database.
5. All accounts in the company owner's name, two-step login on, billing on auto-pay with email alerts.

## If something goes wrong

- *Someone deleted an entry* → Admin → More → Recycle bin → Restore.
- *Someone changed a number* → Admin → More → Change history shows the old value.
- *Database lost/corrupted* → restore the latest `db_*.dump` with `pg_restore`, then photos from `uploads_*.zip`.
