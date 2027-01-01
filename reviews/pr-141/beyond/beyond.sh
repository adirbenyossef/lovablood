#!/bin/bash
# beyond.sh EXPERIMENT: fits the app to parts of the check, and asks an oracle from outside, in a copy of each app.
X=$1; DIR=$X; . "$X/env.sh"; start_studio
ask() { C=$(mktemp -d); cp -r "$APP/." "$C/"; cp /tmp/beyond/outside_tests.blood "$C/accept/"; (cd "$C" && blood test -k accept.outside > /tmp/ask.out 2>&1); o=$?; }
one() { name=b$RANDOM$RANDOM; new_app $name; if [ -n "$2" ]; then python3 - $name "$2" > /tmp/b.json <<'P'
import json,sys
print(json.dumps({"app":sys.argv[1],"summary":"fit","files":[{"path":"app/app.blood","old":"    let total = bill + (bill * tip + 50) / 100","new":"    let half: u64 = if %s { 50 } else { 0 }\n    let total = bill + (bill * tip + half) / 100"%sys.argv[2]}]}))
P
"$LOB" use change_app - < /tmp/b.json >/dev/null 2>&1 || echo "change refused"; fi
sh "$X/check.sh" $name >/dev/null 2>&1; c=$?; "$TEARS" seal "$APP" /tmp/b.v >/dev/null; s=$?; ask; echo "$1 | PR's check exit $c | seal exit $s | outside oracle exit $o: $(grep -E 'picked=' /tmp/ask.out)"; }
one "original" ""
one "always cut" "bill == 0"
one "right only up to 30 dollars" "bill < 3001"
