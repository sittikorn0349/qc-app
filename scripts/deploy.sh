#!/usr/bin/env bash
# deploy.sh — ship the app only when the database is ready for it (code-structure plan, item 1).
#
#   scripts/deploy.sh beta            checks, then publish to /beta/ (test version)
#   scripts/deploy.sh main            checks, then publish to the main app (asks to type YES)
#
# Steps, each must pass or nothing is published:
#   1. lint + type check (tests/lint.sh)
#   2. database tests: every migration in supabase/migrations applied to a throw-away Postgres (PGlite) + RLS tests
#   3. the live database is at the latest migration: qc_schema() (migration 012+) must return the newest number
#      in supabase/migrations. If not, it lists the migrations still to run and stops — run them first
#      (Supabase → SQL Editor), then deploy again. No database password or service key is used or needed here:
#      the check uses the public (publishable) key that the app itself ships with.
#   4. browser tests (tests/runall.sh)
#   5. copy to the target, bump the service-worker version, stamp build date + commit, push
#
# Env: LINT_DIR (eslint/tsc, default /tmp/lint) · PGTEST_DIR (PGlite test runner dir, default /tmp/pgtest)
#      MAIN_WT (worktree of branch main, default /tmp/mainwt) · SKIP_E2E=1 to skip step 4 (not for main)
set -euo pipefail
cd "$(dirname "$0")/.."
TARGET=${1:-}
[[ "$TARGET" == beta || "$TARGET" == main ]] || { echo "usage: scripts/deploy.sh beta|main"; exit 2; }
MAIN_WT=${MAIN_WT:-/tmp/mainwt}; PGTEST_DIR=${PGTEST_DIR:-/tmp/pgtest}
URL=$(grep -o "url:'https://[a-z0-9]*\.supabase\.co'" pwa-shell-online.js | head -1 | cut -d"'" -f2)
KEY=$(grep -o "key:'sb_publishable_[A-Za-z0-9_-]*'" pwa-shell-online.js | head -1 | cut -d"'" -f2)

echo "== 1) lint + types"; bash tests/lint.sh

echo "== 2) database tests (all migrations, throw-away database)"
ROOT=$(pwd); cp supabase/tests/rls.test.mjs "$PGTEST_DIR/"
(cd "$PGTEST_DIR" && MIG_DIR="$ROOT/supabase/migrations" node rls.test.mjs | tail -1)

echo "== 3) live database is at the latest migration"
LATEST=$(ls supabase/migrations/*.sql | sed -E 's#.*/[0-9]{8}0*([0-9]+)_.*#\1#' | sort -n | tail -1)
LIVE=$(curl -s -m 15 -X POST "$URL/rest/v1/rpc/qc_schema" -H "apikey: $KEY" -H "Content-Type: application/json" -d '{}' || true)
if ! [[ "$LIVE" =~ ^[0-9]+$ ]]; then
  echo "   cannot read qc_schema() (got: ${LIVE:0:120}) — the database is older than migration 012 or unreachable."
  echo "   Run the pending migrations in Supabase → SQL Editor, then deploy again."; exit 1
fi
if (( LIVE < LATEST )); then
  echo "   live database is at $LIVE, the code needs $LATEST. Still to run:"
  ls supabase/migrations/*.sql | while read f; do n=$(basename "$f" | sed -E 's/^[0-9]{8}0*([0-9]+)_.*/\1/'); (( n > LIVE )) && echo "     - $(basename "$f")"; done
  exit 1
fi
echo "   ok: live $LIVE = code $LATEST"

if [[ "${SKIP_E2E:-}" != 1 || "$TARGET" == main ]]; then echo "== 4) browser tests"; bash tests/runall.sh ""; fi

echo "== 5) publish to $TARGET"
H=$(git rev-parse --short HEAD); D=$(TZ=Asia/Bangkok date +%F)
git diff --quiet || { echo "   commit your changes first"; exit 1; }
if [[ "$TARGET" == beta ]]; then DST="$MAIN_WT/beta"; PFX=qc-beta-v; else DST="$MAIN_WT"; PFX=qc-v
  read -r -p "   publish to the MAIN app used by everyone? type YES: " ok; [[ "$ok" == YES ]] || exit 1; fi
CUR=$(grep -o "$PFX[0-9]*" "$DST/sw.js" | head -1 | grep -o '[0-9]*$'); V="$PFX$((CUR+1))"
for f in $(git ls-files | grep -E '^pwa-[a-z0-9-]+\.js$|^pwa-app\.css$|^(libs|forms)/'); do mkdir -p "$DST/$(dirname "$f")"; cp "$f" "$DST/$f"; done
SEDS=(-e "s/qc-v[0-9]+/$V/" -e "s/<meta name=\"qc-build\" content=\"[^\"]*\">/<meta name=\"qc-build\" content=\"$D · $H\">/")
[[ "$TARGET" == beta ]] && SEDS+=(-e "s#<title>แบบฟอร์มตรวจงานก่อสร้าง</title>#<title>แบบฟอร์มตรวจงานก่อสร้าง (ทดสอบ)</title>#" -e "s/apple-mobile-web-app-title\" content=\"ตรวจงาน\"/apple-mobile-web-app-title\" content=\"ตรวจงาน β\"/")
for f in "$DST"/pwa-*.js; do b=$(basename "$f"); [[ -e "$b" ]] || rm -f "$f"; done   # files that this version no longer has
sed -E "${SEDS[@]}" index.html > "$DST/index.html"
cp manifest.webmanifest sign.html verify.html "$DST/"
mkdir -p "$DST/icons"; cp icons/favicon-32.png "$DST/icons/"
if [[ "$TARGET" == beta ]]; then cp icons/beta/*.png "$DST/icons/"; python3 -c "import json;p='$DST/manifest.webmanifest';m=json.load(open(p));m['name']+=' (ทดสอบ)';m['short_name']='ตรวจงาน β';open(p,'w').write(json.dumps(m,ensure_ascii=False))"; else cp icons/icon-*.png icons/apple-touch-icon.png "$DST/icons/"; fi   # I4: BETA band on the test version
sed -E "s/qc-v[0-9]+/$V/" sw.js > "$DST/sw.js"
(cd "$MAIN_WT" && git add -A && git commit -qm "$TARGET: $V ($D · $H)" && git push -q origin main)
echo "   published $V ($D · $H)"
