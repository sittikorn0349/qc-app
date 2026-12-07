#!/bin/bash
# Static checks before the browser tests: ESLint (duplicate names, undefined names, ...) and the TypeScript check
# of the files that carry JSDoc types. Tools live in $LINT_DIR (default /tmp/lint) so the repo stays build-free.
cd "$(dirname "$0")/.." || exit 1
L=${LINT_DIR:-/tmp/lint}/node_modules/.bin
e=$("$L/eslint" -c eslint.config.mjs *.js index.html 2>&1); en=$(echo "$e" | grep -cE '^\s+[0-9]+:[0-9]+\s+error')
t=$("$L/tsc" -p tsconfig.json 2>&1); tn=$(echo "$t" | grep -c 'error TS')
echo "lint: eslint $en errors, tsc $tn errors"
[ "$en" = 0 ] || echo "$e" | head -30
[ "$tn" = 0 ] || echo "$t" | head -30
[ "$en" = 0 ] && [ "$tn" = 0 ]
