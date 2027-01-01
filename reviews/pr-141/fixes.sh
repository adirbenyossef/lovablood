#!/bin/bash
# Do the fixes we suggest work? On a copy of the PR's folder.
rm -rf /tmp/fx /tmp/fb; cp -r "$1" /tmp/fx; cd /tmp/fx; rm -rf work; ln -s "$1/work" work
python3 - <<'P'
p='check.sh';s=open(p).read()
s=s.replace('''if "$LOB" use app_status "{\\"app\\":\\"$1\\"}" | grep -q '"unfinished_change":true'; then''','''now=$("$LOB" use app_status "{\\"app\\":\\"$1\\"}") || { echo "Lovablood did not answer."; exit 1; }
if ! echo "$now" | grep -q '"unfinished_change":false'; then''');open(p,'w').write(s)
p='repair.sh';s=open(p).read()
s=s.replace('''  [ "$status" = sealed ] ||''','''  tries=$(cat "$run/claude-ms" 2>/dev/null | wc -l)
  [ "$status" != sealed ] || [ "$tries" -gt 0 ] || status=bug-not-planted
  [ "$status" = sealed ] ||''');open(p,'w').write(s)
P
diff -r "$1/check.sh" check.sh; diff "$1/repair.sh" repair.sh
cat >> project/accept/accept_tests.blood <<'B'

test "every small bill, each tip, 1 to 7 people" {
    for bill in 1..3001u64 {
        for tip in [15u64, 18, 20, 25] {
            let exact = bill * (100 + tip)
            let total = exact / 100
            if exact % 100 >= 50 { total += 1 }
            for people in 1..8u64 { assert (app.share(bill, tip, people) - 1) * people < total && app.share(bill, tip, people) * people >= total }
        }
    }
}
B
sed -i 's/^  "requirements": \[/&\n    { "id": "sweep", "test": "every small bill, each tip, 1 to 7 people" },/' project/tears.oath.json
DIR=/tmp/fx; . ./env.sh; (
start_studio; name=fx$RANDOM; new_app $name
t=$(date +%s); "$TEARS" seal "$APP" /tmp/fx.json | tail -3; echo "original, oath with sweep: $(grep -o '"result":"[a-z]*"' /tmp/fx.json) $(($(date +%s)-t)) s"
change $name compile >/dev/null 2>&1; sh ./check.sh $name >/dev/null 2>&1; echo "waiting change: check exit $?"; chmod -x "$LOB"; sh ./check.sh $name; echo "no answer: check exit $?"; chmod +x "$LOB"
sed "s/\"atkb\"/\"$name\"/; s/\"summary\"/\"start_over\": true, \"summary\"/" /tmp/b.json | "$LOB" use change_app - | head -c 60; echo
sh ./check.sh $name >/dev/null 2>&1; echo "hard-coded app: check exit $?"; "$TEARS" seal "$APP" /tmp/fx2.json >/dev/null; echo "hard-coded app: seal exit $?" )
mkdir -p /tmp/fb && printf '#!/bin/sh\n[ "$1" = --version ] && echo "2.1.358 (stand-in)" && exit\n' > /tmp/fb/claude && chmod +x /tmp/fb/claude
sed -i 's/bill \* tip + 50/bill * tip + 51/' bugs/rounding.json; sleep 1
PATH=/tmp/fb:$PATH ./repair.sh rounding | tail -2; echo "repair.sh exit ${PIPESTATUS[0]}"
