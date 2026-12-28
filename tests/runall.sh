#!/bin/bash
# run from the folder that holds the e2e files (and playwright); the app is served on :8911
T=$(cd "$(dirname "$0")" && pwd); R=${QC_REPO:-/home/claude/qc-app}; [ -f "$R/tests/lint.sh" ] || R=$(cd "$T/.." && pwd)
bash "$R/tests/lint.sh" | head -1
r=$(node "$R/tests/plan-engine.test.js" 2>&1 | tail -1); echo "plan-engine: $r"
r=$(node "$R/tests/plan-calc.test.js" 2>&1 | tail -1); echo "plan-calc: $r"
r=$(node "$R/tests/drawset.unit.js" 2>&1 | tail -1); echo "drawset-unit: $r"
r=$(node "$R/tests/measure.unit.js" 2>&1 | tail -1); echo "measure: $r"
# $1 = path prefix ('' or beta/)
for f in ui2-files ui2-rep plan review-fixes review-fixes2 softdelete handoff ux-field coverage toonline demo sign-page; do r=$(timeout 400 node $f.e2e.js "$1" 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f: $r"; done
for f in boot online-mode online-setup online-workflow online-requests carry library sign-measure plan-zone plan-ui icons worktype worktype-menu workforms matlib docs today trust stability a4a7 a1a2 subitem gaps guard feat ui2-shell devcfg ui2-contractors ui2-today ui2-booking ui2-inspect ui2-notice ui2-recheck ui2-timeline ui2-foreman ui2-set share export drawset phase0-online phase1-online phase1b-online ui2-phase0 plan-pro; do r=$(timeout 400 node $f.e2e.js "$1" 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f: $r"; done
for f in softdelete handoff coverage; do r=$(timeout 400 node $f.e2e.js "$1" online 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f online: $r"; done
for m in offline online no006; do r=$(timeout 400 node app-shell.e2e.js "$1" $m 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "app-shell $m: $r"; done
r=$(timeout 400 node worktype-menu.e2e.js "$1" online 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "worktype-menu online: $r"
for f in a4a7 plan-pro; do r=$(timeout 400 node $f.e2e.js "$1" online 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f online: $r"; done
r=$(timeout 400 node carry.e2e.js "$1" offline 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "carry offline: $r"
