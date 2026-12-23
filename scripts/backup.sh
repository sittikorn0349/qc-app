#!/usr/bin/env bash
# backup.sh — W9: one encrypted database dump + an incremental copy of every stored file, kept outside Supabase.
#   database  dest:qc-backup/db/daily/<date>.dump.age    kept 14 days
#             dest:qc-backup/db/weekly/<date>.dump.age   Sundays, kept 8 weeks
#             dest:qc-backup/db/monthly/<date>.dump.age  1st of the month, kept 12 months
#   files     dest:qc-backup/files/current/<bucket>/…     mirror of Supabase Storage
#             dest:qc-backup/files/changed/<date>/…       files deleted or replaced that night (kept 90 days)
# The dump is encrypted with age before it leaves this machine. Files are protected by making "dest" an rclone crypt
# remote (recommended) — the store never sees them in clear.
# Env: SUPABASE_DB_URL, BACKUP_AGE_RECIPIENT (required) · BUCKETS (default: every bucket the S3 key sees) · ROOT (default qc-backup)
# Restore: scripts/restore.sh
set -euo pipefail
: "${SUPABASE_DB_URL:?}" "${BACKUP_AGE_RECIPIENT:?}"
ROOT=${ROOT:-qc-backup}; D=$(TZ=Asia/Bangkok date +%F); DOW=$(TZ=Asia/Bangkok date +%u); DOM=$(TZ=Asia/Bangkok date +%d)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

echo "== database"
# public = the app's tables; auth.users is needed to restore accounts (passwords are stored hashed by Supabase).
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --no-privileges --schema=public --schema=auth --schema=storage \
  --file="$TMP/db.dump"
pg_restore --list "$TMP/db.dump" > /dev/null          # the dump can be read back
age -r "$BACKUP_AGE_RECIPIENT" -o "$TMP/$D.dump.age" "$TMP/db.dump"
rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/daily/$D.dump.age"
[[ "$DOW" == 7 ]] && rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/weekly/$D.dump.age"
[[ "$DOM" == 01 ]] && rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/monthly/$D.dump.age"
echo "   $(du -h "$TMP/$D.dump.age" | cut -f1) → dest:$ROOT/db/daily/$D.dump.age"

echo "== files"
BUCKETS=${BUCKETS:-$(rclone lsf --dirs-only sbs3: | tr -d '/')}
for b in $BUCKETS; do
  rclone sync "sbs3:$b" "dest:$ROOT/files/current/$b" --backup-dir "dest:$ROOT/files/changed/$D/$b" --fast-list --transfers 8 --stats-one-line --stats 60s
done

echo "== keep only what the rules say"
rclone delete "dest:$ROOT/db/daily"   --min-age 15d
rclone delete "dest:$ROOT/db/weekly"  --min-age 57d
rclone delete "dest:$ROOT/db/monthly" --min-age 366d
rclone delete "dest:$ROOT/files/changed" --min-age 91d --rmdirs
echo "backup $D done"
