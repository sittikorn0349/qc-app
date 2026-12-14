#!/bin/bash
bash /home/claude/qc-app/tests/lint.sh | head -1
r=$(node /home/claude/qc-app/tests/plan-engine.test.js 2>&1 | tail -1); echo "plan-engine: $r"
# $1 = path prefix ('' or beta/)
for f in features forms annotate plan review-fixes review-fixes2 softdelete handoff ux-field coverage toonline demo sign-page; do r=$(timeout 400 node $f.e2e.js "$1" 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f: $r"; done
for f in online-mode online-setup online-workflow online-requests carry library sign-measure plan-zone plan-ui icons worktype worktype-menu catview docs stability; do r=$(timeout 400 node $f.e2e.js "$1" 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f: $r"; done
for f in softdelete handoff coverage; do r=$(timeout 400 node $f.e2e.js "$1" online 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "$f online: $r"; done
for m in offline online no006; do r=$(timeout 400 node app-shell.e2e.js "$1" $m 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "app-shell $m: $r"; done
r=$(timeout 400 node worktype-menu.e2e.js "$1" online 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "worktype-menu online: $r"
r=$(timeout 400 node carry.e2e.js "$1" offline 2>&1 | grep -E "passed|failed|Error" | tail -1); echo "carry offline: $r"
