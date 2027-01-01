#!/bin/bash
# negative.sh EXPERIMENT: the three cases from the first review, and a few near them, on the PR's own scripts.
X=$1; rm -rf /tmp/neg /tmp/fb; mkdir -p /tmp/fb
printf '#!/bin/sh\n[ "$1" = --version ] && echo "2.1.358 (stand-in)" && exit\necho CALLED >> /tmp/fb/called\n' > /tmp/fb/claude; chmod +x /tmp/fb/claude
run() { # run LABEL BUG SED-FILE SED
  rm -rf /tmp/neg /tmp/fb/called; cp -r "$X" /tmp/neg; rm -rf /tmp/neg/work; mkdir /tmp/neg/work; for d in lovablood sweat tears home; do ln -s "$X/work/$d" /tmp/neg/work/$d; done
  sed -i "$4" "/tmp/neg/$3"; (cd /tmp/neg && PATH=/tmp/fb:$PATH ./repair.sh $2 > /tmp/neg.out 2>&1); echo "$1: exit $?, $(tail -2 /tmp/neg.out | tr '\n' ' '), claude called: $(cat /tmp/fb/called 2>/dev/null | wc -l)"; sleep 1; }
echo "## 1 a repair that never happened"
run "rounding, old text not found" rounding bugs/rounding.json 's/bill \* tip + 50/bill * tip + 51/'
run "compile, old text not found" compile bugs/compile.json 's/bill \* tip + 50/bill * tip + 51/'
run "rounding, a change without effect" rounding bugs/rounding.json 's/(bill \* tip) \/ 100"/(bill * tip + 50) \/ 100"/'
run "bug in, Claude Code does nothing" rounding README.md ''
echo "## 2 no answer"
DIR=$X; . "$X/env.sh"; (
start_studio; name=neg$RANDOM; new_app $name; sh "$X/check.sh" $name >/dev/null 2>&1; echo "healthy app: check exit $?"
change $name compile >/dev/null 2>&1; sh "$X/check.sh" $name >/dev/null 2>&1; echo "waiting change: check exit $?"
chmod -x "$LOB"; sh "$X/check.sh" $name 2>/dev/null; echo "program unusable: check exit $?"; chmod +x "$LOB"
sh "$X/check.sh" nosuchapp 2>/dev/null; echo "unknown app: check exit $?"
echo "## 3 apps fitted to the check"
fit() { n=$(echo fit$RANDOM); new_app $n; python3 - $n "$2" > /tmp/fit.json <<'P'
import json,sys
print(json.dumps({"app":sys.argv[1],"summary":"fit","files":[{"path":"app/app.blood","old":"    let total = bill + (bill * tip + 50) / 100","new":"    let half: u64 = if %s { 50 } else { 0 }\n    let total = bill + (bill * tip + half) / 100"%sys.argv[2]}]}))
P
"$LOB" use change_app - < /tmp/fit.json >/dev/null 2>&1; a=$?; sh "$X/check.sh" $n >/dev/null 2>&1; b=$?; "$TEARS" seal "$APP" /tmp/fit.v >/dev/null; echo "$1: change exit $a, check exit $b, seal exit $?"; }
fit "three named bills" "bill == 333 || bill == 105 || bill == 1099"
fit "right only up to 30 dollars (the README says this gets past)" "bill < 3001" )
