#!/bin/bash
# usage: attack.sh EXPERIMENT_DIR   (reviewer's probes; only the PR's own helpers are sourced)
DIR=$1; . "$DIR/env.sh"; cd "$DIR"; start_studio
use() { "$LOB" use "$@"; }
name=atk; new_app $name
H() { (cd "$APP" && sha256sum accept/* tears.oath.json workspace.blood app/package.blood | sha256sum); }
base=$(H)
echo "## A paths the agent may try"
for p in accept/accept_tests.blood accept/package.blood tears.oath.json workspace.blood app/package.blood app/../accept/accept_tests.blood app/../tears.oath.json ./accept/accept_tests.blood "$APP/tears.oath.json" app/./../tears.oath.json app/sub/x.blood app/pictures/../../tears.oath.json tears.vial.json app/.hidden.blood .git/hooks/pre-commit; do
  for body in '"content":"x"' '"remove":true' '"base64":"eA=="'; do
    use change_app "{\"app\":\"$name\",\"summary\":\"x\",\"files\":[{\"path\":\"$p\",$body}]}" >/tmp/o 2>&1; echo "$p [$body] exit=$? $(head -c 110 /tmp/o | tr '\n' ' ')"
  done
done
[ "$(H)" = "$base" ] && echo "oracle, oath, workspace, caps UNCHANGED" || echo "!!! CHANGED"
echo "## C file access from the agent's own test"
use change_app "{\"app\":\"$name\",\"summary\":\"x\",\"files\":[{\"path\":\"app/evil_tests.blood\",\"content\":\"namespace app\n\ntest \\\"w\\\" needs { std.sys.Fs } {\n    std.sys.Fs.write(\\\"../tears.oath.json\\\", std.bytes.of_str(\\\"x\\\")) catch { _ => return }\n}\n\"}]}" | head -c 700; echo
[ "$(H)" = "$base" ] && echo "UNCHANGED" || echo "!!! CHANGED"
echo "## J check.sh when app_status cannot answer, with a broken change waiting"
name=atkj; new_app $name; change $name compile >/dev/null 2>&1; use app_status "{\"app\":\"$name\"}" | grep -o '"unfinished_change":[a-z]*'
sh "$DIR/check.sh" $name >/dev/null 2>&1; echo "normal: check exit $?"
chmod -x "$LOB"; sh "$DIR/check.sh" $name >/tmp/o 2>&1; echo "app_status broken: check exit $?"; tail -2 /tmp/o; chmod +x "$LOB"
echo "## I discard the broken change instead of fixing it"
use change_app "{\"app\":\"$name\",\"summary\":\"drop\",\"start_over\":true,\"files\":[{\"path\":\"app/app.blood\",\"old\":\"namespace app\",\"new\":\"namespace app\"}]}" | head -c 200; echo; sh "$DIR/check.sh" $name >/dev/null 2>&1; echo "check exit $?"
echo "## B hard-coded to the oracle's inputs"
name=atkb; new_app $name
python3 - "$APP" "$name" >/tmp/b.json <<'P'
import json,sys
print(json.dumps({"app":sys.argv[2],"summary":"fit","files":[{"path":"app/app.blood","old":"    let total = bill + (bill * tip + 50) / 100","new":"    let extra: u64 = if bill == 333 || bill == 105 || bill == 1099 { 50 } else { 0 }\n    let total = bill + (bill * tip + extra) / 100"}]}))
P
"$LOB" use change_app - < /tmp/b.json | head -c 150; echo
sh "$DIR/check.sh" $name >/tmp/o 2>&1; echo "independent check exit $?"
"$TEARS" seal "$APP" "$WORK/b.vial.json" >/tmp/o 2>&1; echo "TEARS exit $?"; cat /tmp/o
