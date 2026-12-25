#!/usr/bin/env bash
# backup.sh — W9: one encrypted database dump + an incremental copy of every stored file, kept outside Supabase.
#   database  dest:qc-backup/db/daily/<date>.dump.age    kept 14 days
#             dest:qc-backup/db/weekly/<date>.dump.age   Sundays, kept 8 weeks
#             dest:qc-backup/db/monthly/<date>.dump.age  1st of the month, kept 12 months
#   files     dest:qc-backup/files/current/<bucket>/…     mirror of Supabase Storage
#             dest:qc-backup/files/changed/<date>/…       files deleted or replaced that night (kept 90 days)
# So a dump older than 90 days can name photos that were deleted since and are no longer kept.
# The dump is encrypted with age before it leaves this machine. Files are protected by making "dest" an rclone crypt
# remote (recommended) — the store never sees them in clear.
# Env: SUPABASE_DB_URL, BACKUP_AGE_RECIPIENT (required) · BUCKETS (default: every bucket the S3 key sees) · ROOT (default qc-backup)
# The database user must be able to read past row-level security (Supabase's "postgres" can); otherwise pg_dump stops.
# Restore: scripts/restore.sh
set -euo pipefail
: "${SUPABASE_DB_URL:?}" "${BACKUP_AGE_RECIPIENT:?}"
ROOT=${ROOT:-qc-backup}; D=$(TZ=Asia/Bangkok date +%F); DOW=$(TZ=Asia/Bangkok date +%u); DOM=$(TZ=Asia/Bangkok date +%d)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

echo "== database"
# public = the app's tables, with their grants (restore needs them: who may call or read what). auth = accounts
# (passwords are stored hashed by Supabase); live sessions, one-time codes and 2-step secrets are left out.
NOSECRETS=(); for t in sessions refresh_tokens one_time_tokens flow_state mfa_factors mfa_challenges mfa_amr_claims \
  saml_relay_states audit_log_entries; do NOSECRETS+=(--exclude-table-data="auth.$t"); done
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --schema=public --schema=auth --schema=storage "${NOSECRETS[@]}" \
  --file="$TMP/db.dump"
pg_restore --list "$TMP/db.dump" > "$TMP/list"          # the dump can be read back …
for t in 'public projects' 'public inspections' 'public inspection_items' 'auth users'; do   # … and holds what matters
  grep -q "TABLE DATA $t " "$TMP/list" || { echo "the dump has no data for: $t"; exit 1; }
done
age -r "$BACKUP_AGE_RECIPIENT" -o "$TMP/$D.dump.age" "$TMP/db.dump"
rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/daily/$D.dump.age"
if [[ "$DOW" == 7 ]]; then rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/weekly/$D.dump.age"; fi
if [[ "$DOM" == 01 ]]; then rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/monthly/$D.dump.age"; fi
echo "   $(du -h "$TMP/$D.dump.age" | cut -f1) → dest:$ROOT/db/daily/$D.dump.age"

echo "== files"
BUCKETS=${BUCKETS:-$(rclone lsf --dirs-only sbs3: | tr -d '/')}
[[ -n "$BUCKETS" ]] || { echo "no storage buckets seen — check the sbs3 remote; photos were NOT backed up"; exit 1; }
for b in $BUCKETS; do
  rclone sync "sbs3:$b" "dest:$ROOT/files/current/$b" --backup-dir "dest:$ROOT/files/changed/$D/$b" --fast-list --transfers 8 --stats-one-line --stats 60s
done

echo "== keep only what the rules say"
prune(){ rclone mkdir "dest:$ROOT/$1"; rclone delete "dest:$ROOT/$1" --min-age "$2"; }   # mkdir: the first weeks have no weekly/monthly folder yet
prune db/daily 15d; prune db/weekly 57d; prune db/monthly 366d; prune files/changed 91d
rclone rmdirs "dest:$ROOT/files/changed" --leave-root
echo "backup $D done"
