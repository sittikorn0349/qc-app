#!/usr/bin/env bash
# restore.sh — W9: put one backup into a TEST Supabase project (never the live one) to prove it can be restored.
#   scripts/restore.sh <YYYY-MM-DD> <test-db-url> [age-identity-file]
# Needs: psql + pg_restore (same major version as the server or newer), age, rclone with remotes "dest" and "sbs3test"
# (the test project's Storage S3 endpoint). It empties the test project's app tables and accounts, then loads the backup.
# Then point the app at the test project and compare it with the numbers printed at the end (docs/restore-log.md).
# The age key may be either holder's; the files password comes out of the backup itself (see backup.sh).
# Files are the latest mirror, not the state of that date (older versions: changed/<date>/ in the backup store).
# Not restored, on purpose: scheduled jobs (pg_cron) and the LINE notify address, so a test copy never messages anyone.
set -euo pipefail
D=${1:?date YYYY-MM-DD}; DB=${2:?test database url}; KEY=${3:-$HOME/.config/qc-backup/age.key}; ROOT=${ROOT:-qc-backup}
[[ -r "$KEY" ]] || { echo "cannot read the age key: $KEY"; exit 1; }
KEY=$(realpath "$KEY"); cd "$(dirname "$0")/.."
[[ "$D" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "date must be YYYY-MM-DD"; exit 1; }

# the live project = the one the app itself points at; both the database and the file store are checked against it
LIVE_REF=${LIVE_REF:-$(grep -o "url:'https://[a-z0-9]*\.supabase\.co'" pwa-shell-online.js | head -1 | sed -E "s#.*//([a-z0-9]+)\..*#\1#" || true)}
[[ -n "$LIVE_REF" ]] || { echo "refusing: cannot tell which project is live (set LIVE_REF)"; exit 1; }
[[ "$DB" != *"$LIVE_REF"* ]] || { echo "refusing: that is the live project's database"; exit 1; }
S3=$(rclone config show sbs3test) || { echo "rclone has no remote called sbs3test"; exit 1; }
[[ "$S3" != *"$LIVE_REF"* ]] || { echo "refusing: sbs3test points at the live project's files"; exit 1; }

SHOWN=$(sed -E 's#(://[^:/@]+):[^@]*@#\1:***@#' <<<"$DB")
read -r -p "restore $D into $SHOWN — this REPLACES its data and accounts. type TEST: " ok; [[ "$ok" == TEST ]] || exit 1
T0=$(date +%s); TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
for k in daily weekly monthly; do rclone copyto "dest:$ROOT/db/$k/$D.dump.age" "$TMP/db.age" 2>/dev/null || true; [[ -s "$TMP/db.age" ]] && break; done
[[ -s "$TMP/db.age" ]] || { echo "no backup for $D"; exit 1; }
age -d -i "$KEY" -o "$TMP/db.dump" "$TMP/db.age"
rclone copyto "dest:$ROOT/key/files-password.age" "$TMP/pw.age"; rclone copyto "dest:$ROOT/key/realtime-tables.txt" "$TMP/realtime"
export RCLONE_CONFIG_DESTFILES_TYPE=crypt RCLONE_CONFIG_DESTFILES_REMOTE="dest:$ROOT/files"
RCLONE_CONFIG_DESTFILES_PASSWORD=$(age -d -i "$KEY" "$TMP/pw.age" | rclone obscure -); export RCLONE_CONFIG_DESTFILES_PASSWORD
[[ "$(rclone cat destfiles:key-check)" == ok ]] || { echo "the stored files password does not open the files"; exit 1; }
Q=(psql "$DB" -X -q -v ON_ERROR_STOP=1)
pg_restore --list "$TMP/db.dump" > "$TMP/list"
part(){ grep -E "$1" "$TMP/list" > "$TMP/part" || { echo "the backup has no: $1"; exit 1; }; pg_restore -L "$TMP/part" --no-owner "${@:2}" "$TMP/db.dump"; }

echo "== empty the test project"
"${Q[@]}" -c "set client_min_messages = warning; drop schema if exists public cascade; create schema public;
  grant usage on schema public to anon, authenticated, service_role; delete from auth.users;"
echo "== accounts, then the app's tables, functions, rules and grants"
{ echo "set session_replication_role = replica;"; part ' TABLE DATA auth (users|identities) ' --data-only -f -; } | "${Q[@]}" >/dev/null
# (left out: the schema itself, made above, and default grants that belong to Supabase's own admin user)
grep -E ' public ' "$TMP/list" | grep -vE ' SCHEMA - public | COMMENT - SCHEMA public ' | grep -vE ' DEFAULT ACL public .* (supabase_[a-z_]+)$' > "$TMP/public"
pg_restore -L "$TMP/public" --no-owner --exit-on-error --dbname="$DB" "$TMP/db.dump"
echo "== what the app adds outside its own schema: sign-up trigger, file rules, buckets, live updates"
part ' (TRIGGER auth users on_auth_user_created|POLICY storage objects) ' --clean --if-exists -f - | "${Q[@]}" >/dev/null
{ echo 'create temp table qc_buckets (like storage.buckets);'
  part ' TABLE DATA storage buckets ' --data-only -f - | sed 's/^COPY storage\.buckets /COPY pg_temp.qc_buckets /'
  echo 'insert into storage.buckets(id, name, public) select id, name, public from pg_temp.qc_buckets on conflict (id) do nothing;'; } | "${Q[@]}" >/dev/null
{ echo "do \$\$ declare t text; begin if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then foreach t in array string_to_array('$(
    sed 's/^/public./' "$TMP/realtime" | paste -sd,)', ',') loop
    if to_regclass(t) is not null then begin execute 'alter publication supabase_realtime add table ' || t; exception when duplicate_object then null; end; end if; end loop; end if; end \$\$;"
  echo "update public.app_settings set value = '' where key in ('notify_url', 'line_notify_cron_secret');"; } | "${Q[@]}"
echo "== files"
BK=$(rclone lsf --dirs-only destfiles:current | tr -d '/'); [[ -n "$BK" ]] || { echo "the backup has no files"; exit 1; }
for b in $BK; do rclone sync "destfiles:current/$b" "sbs3test:$b" --transfers 8 --stats-one-line; done

echo "restored $D in $(( ($(date +%s)-T0+59)/60 )) min — compare with the live app and fill docs/restore-log.md:"
psql "$DB" -X -At -F ': ' -c "select 'projects', count(*) from public.projects union all select 'reports', count(*) from public.inspections
  union all select 'checked items', count(*) from public.inspection_items where res <> '' union all select 'accounts', count(*) from auth.users
  union all select 'photos named in reports', coalesce(sum(cardinality(before) + cardinality(after)), 0) from public.inspection_items
  union all select 'database version (qc_schema)', public.qc_schema()"
