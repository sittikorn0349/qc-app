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
[ "$en" = 0 ] && [ "$tn" = 0 ]; ok=$?
# inline <script> blocks of the pages: a syntax error there stops the whole app, and eslint does not read them
ih=$(python3 - <<'PY'
import re,subprocess,tempfile,os
bad=0
for page in ['index.html','sign.html','verify.html']:
    if not os.path.exists(page): continue
    s=open(page,encoding='utf8').read()
    for m in re.finditer(r'<script>(.*?)</script>',s,re.S):
        f=tempfile.NamedTemporaryFile('w',suffix='.js',delete=False);f.write(m.group(1));f.close()
        r=subprocess.run(['node','--check',f.name],capture_output=True,text=True)
        if r.returncode: bad+=1;print(page+': '+r.stderr.split('\n')[4][:200] if len(r.stderr.split('\n'))>4 else r.stderr[:200])
        os.unlink(f.name)
print('inline-errors',bad)
PY
)
echo "$ih" | grep -v '^inline-errors' ; echo "inline scripts: $(echo "$ih" | grep -o 'inline-errors [0-9]*' | cut -d' ' -f2) errors"
in=$(echo "$ih" | grep -o 'inline-errors [0-9]*' | cut -d' ' -f2); [ "$ok" = 0 ] && [ "$in" = 0 ]; ok=$?
# the version shown in the app (index.html qc-ver) must be the service worker's (sw.js V)
sv=$(sed -n "1s/.*V='\([^']*\)'.*/\1/p" "$(dirname "$0")/../sw.js"); iv=$(grep -o 'name="qc-ver" content="[^"]*"' "$(dirname "$0")/../index.html" | sed 's/.*content="//;s/"//')
[ "$sv" = "$iv" ] || { echo "version mismatch: sw.js $sv, index.html qc-ver $iv"; ok=1; }
[ "$ok" = 0 ]
