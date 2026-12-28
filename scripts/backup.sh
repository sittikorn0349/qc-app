#!/usr/bin/env bash
# backup.sh — W9: one encrypted database dump + an incremental copy of every stored file, kept outside Supabase.
#   database  dest:qc-backup/db/daily/<date>.dump.age    kept 14 days
#             dest:qc-backup/db/weekly/<date>.dump.age   Sundays, kept 8 weeks
#             dest:qc-backup/db/monthly/<date>.dump.age  1st of the month, kept 12 months
#   files     dest:qc-backup/files/current/<bucket>/…     mirror of Supabase Storage
#             dest:qc-backup/files/changed/<date>/…       files deleted or replaced that night (kept 90 days)
#   to restore dest:qc-backup/key/…                       the files password, encrypted like the dump; list of live tables
# So a dump older than 90 days can name photos that were deleted since and are no longer kept.
# Nothing readable leaves this machine: the dump is encrypted with age to every public key in BACKUP_AGE_RECIPIENT (one per
# line; any ONE of the private keys opens it), files and their names with BACKUP_FILES_PASSWORD (rclone crypt). That password
# is stored next to the backup, encrypted to the same keys, so a private key + access to the store is all a restore needs.
# Env, required: SUPABASE_DB_URL, BACKUP_AGE_RECIPIENT, BACKUP_FILES_PASSWORD (must never change once files are stored)
# Env, optional: BUCKETS (default: every bucket the S3 key sees) · ROOT (default qc-backup = the bucket on an S3 store)
# weekly/ and monthly/ are never overwritten, so the store may lock them against deletion (docs/backup-setup.md).
# The database user must be able to read past row-level security (Supabase's "postgres" can); otherwise pg_dump stops.
# Restore: scripts/restore.sh
set -euo pipefail
: "${SUPABASE_DB_URL:?}" "${BACKUP_AGE_RECIPIENT:?}" "${BACKUP_FILES_PASSWORD:?}"
ROOT=${ROOT:-qc-backup}; D=$(TZ=Asia/Bangkok date +%F); DOW=$(TZ=Asia/Bangkok date +%u); DOM=$(TZ=Asia/Bangkok date +%d)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
tr -d '\r' <<<"$BACKUP_AGE_RECIPIENT" > "$TMP/recipients"
seal(){ age -R "$TMP/recipients" -o "$2" "$1"; }
# "destfiles" = the encrypted view of dest:$ROOT/files
export RCLONE_CONFIG_DESTFILES_TYPE=crypt RCLONE_CONFIG_DESTFILES_REMOTE="dest:$ROOT/files"
RCLONE_CONFIG_DESTFILES_PASSWORD=$(rclone obscure - <<<"$BACKUP_FILES_PASSWORD"); export RCLONE_CONFIG_DESTFILES_PASSWORD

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
seal "$TMP/db.dump" "$TMP/$D.dump.age"
rclone copyto "$TMP/$D.dump.age" "dest:$ROOT/db/daily/$D.dump.age"
if [[ "$DOW" == 7 ]]; then rclone copyto --ignore-existing "$TMP/$D.dump.age" "dest:$ROOT/db/weekly/$D.dump.age"; fi
if [[ "$DOM" == 01 ]]; then rclone copyto --ignore-existing "$TMP/$D.dump.age" "dest:$ROOT/db/monthly/$D.dump.age"; fi
echo "   $(du -h "$TMP/$D.dump.age" | cut -f1) → dest:$ROOT/db/daily/$D.dump.age"

echo "== files"
# A different password would store everything a second time and leave the old copies unreadable by the new one: stop instead.
rclone -q mkdir "dest:$ROOT/files"
if [[ -z "$(rclone lsf "dest:$ROOT/files")" ]]; then rclone rcat destfiles:key-check <<<ok
elif [[ "$(rclone cat destfiles:key-check || true)" != ok ]]; then
  echo "BACKUP_FILES_PASSWORD does not open the files already stored (or the store cannot be read) — photos were NOT backed up"; exit 1
fi
printf '%s\n' "$BACKUP_FILES_PASSWORD" > "$TMP/pw"; seal "$TMP/pw" "$TMP/pw.age"
rclone copyto "$TMP/pw.age" "dest:$ROOT/key/files-password.age"
psql "$SUPABASE_DB_URL" -X -At -v ON_ERROR_STOP=1 -c "select tablename from pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public' order by 1" > "$TMP/realtime"
rclone copyto "$TMP/realtime" "dest:$ROOT/key/realtime-tables.txt"
BUCKETS=${BUCKETS:-$(rclone lsf --dirs-only sbs3: | tr -d '/')}
[[ -n "$BUCKETS" ]] || { echo "no storage buckets seen — check the sbs3 remote; photos were NOT backed up"; exit 1; }
for b in $BUCKETS; do
  rclone sync "sbs3:$b" "destfiles:current/$b" --backup-dir "destfiles:changed/$D/$b" --fast-list --transfers 8 --stats-one-line --stats 60s
done

echo "== keep only what the rules say"
prune(){ rclone -q mkdir "dest:$ROOT/$1"; rclone delete "dest:$ROOT/$1" --min-age "$2"; }   # mkdir: the first weeks have no weekly/monthly folder yet
prune db/daily 15d; prune db/weekly 57d; prune db/monthly 366d
# by the date in the folder name: a file's own age is the day it was uploaded, not the day it was deleted
CUT=$(TZ=Asia/Bangkok date -d '91 days ago' +%F); rclone -q mkdir destfiles:changed
for d in $(rclone lsf --dirs-only destfiles:changed | tr -d '/'); do if [[ "$d" < "$CUT" ]]; then rclone purge "destfiles:changed/$d"; fi; done
echo "backup $D done"
