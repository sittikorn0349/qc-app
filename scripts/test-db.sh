#!/usr/bin/env bash
# test-db.sh — a test database on this computer (Docker), with every migration and the sample project.
#   scripts/test-db.sh          start it (first time downloads about 2 GB) and load the sample data
#   scripts/test-db.sh reset    empty it, run the migrations again, load the sample data
#   scripts/test-db.sh stop
# Nothing here touches the live database. Details: docs/TEST-DB.md
set -euo pipefail
cd "$(dirname "$0")/.."; ROOT=$PWD
W=${TEST_DB_DIR:-$HOME/.qc-test-db}; mkdir -p "$W"; cd "$W"
SB=(npx --yes supabase)
[[ "${1:-}" == stop ]] && { "${SB[@]}" stop; exit; }
[[ -f supabase/config.toml || -f supabase/config.jsonc ]] || "${SB[@]}" init </dev/null
rm -rf supabase/migrations; cp -r "$ROOT/supabase/migrations" supabase/migrations
"${SB[@]}" start -x studio,edge-runtime,logflare,vector,imgproxy,supavisor,postgres-meta,mailpit
if [[ "${1:-}" == reset ]]; then "${SB[@]}" db reset --no-seed; else "${SB[@]}" migration up --local; fi
eval "$("${SB[@]}" status -o env | grep -E '^(API_URL|DB_URL|ANON_KEY)=')"
PW=$(head -c 9 /dev/urandom | base64 | tr '+/' 'ab')
psql "$DB_URL" -q -v ON_ERROR_STOP=1 -v pw="$PW" -f "$ROOT/scripts/seed-test.sql" >/dev/null
echo "schema: $(psql "$DB_URL" -Atc 'select public.qc_schema()')"
echo "accounts: pm@qc.test · inspector@qc.test · inspector2@qc.test · foreman@qc.test   password: $PW"
echo "serve the app:  python3 -m http.server 8911 --bind 127.0.0.1   then open"
echo "http://localhost:8911/scripts/test-login.html#url=$API_URL&key=$ANON_KEY&pw=$PW"
