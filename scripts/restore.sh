#!/usr/bin/env bash
# restore.sh — W9: put one backup into a TEST Supabase project (never the live one) to prove it can be restored.
#   scripts/restore.sh <YYYY-MM-DD> <test-db-url> [age-identity-file]
# Needs: pg_restore (same major version as the server), age, rclone with remotes "dest" and "sbs3test" (the test
# project's Storage S3 endpoint). Then point the beta app at the test project, open the test project and compare the
# five numbers in docs/restore-log.md. Write the result there.
set -euo pipefail
D=${1:?date YYYY-MM-DD}; DB=${2:?test database url}; KEY=${3:-$HOME/.config/qc-backup/age.key}; ROOT=${ROOT:-qc-backup}
case "$DB" in *"${LIVE_REF:-__never__}"*) echo "refusing: that is the live project"; exit 1;; esac
read -r -p "restore $D into $DB — this REPLACES its data. type TEST: " ok; [[ "$ok" == TEST ]] || exit 1
T0=$(date +%s); TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
F=$(rclone lsf "dest:$ROOT/db/daily" | grep "^$D" || rclone lsf "dest:$ROOT/db/weekly" | grep "^$D" || rclone lsf "dest:$ROOT/db/monthly" | grep "^$D" || true)
[[ -n "$F" ]] || { echo "no backup for $D"; exit 1; }
for k in daily weekly monthly; do rclone copyto "dest:$ROOT/db/$k/$F" "$TMP/db.age" 2>/dev/null && break; done
age -d -i "$KEY" -o "$TMP/db.dump" "$TMP/db.age"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DB" "$TMP/db.dump" || echo "   (pg_restore warnings above are expected for objects Supabase manages)"
for b in $(rclone lsf --dirs-only "dest:$ROOT/files/current" | tr -d '/'); do rclone sync "dest:$ROOT/files/current/$b" "sbs3test:$b" --transfers 8 --stats-one-line; done
echo "restored $F in $(( ($(date +%s)-T0)/60 )) min — now check the numbers and fill docs/restore-log.md"
