#!/bin/bash
# verify.sh EXPERIMENT BUG: looks at the newest repaired app with fresh eyes, in a copy.
DIR=$1; X=$1; . "$X/env.sh"
APP=$(ls -d "$LOVABLOOD_HOME/$2"-* | sort | tail -1); echo "app: ${APP##*/}"
"$TEARS" verify "$APP/tears.vial.json" "$APP"; echo "the vial matches the folder now: exit $?"
grep -o '"result":"[a-z]*"' "$APP/tears.vial.json"
for f in accept/accept_tests.blood accept/package.blood tears.oath.json; do cmp "$X/project/$f" "$APP/$f" && echo "$f: as the PR has it"; done
echo "uncommitted files: $(git -C "$APP" status --porcelain | wc -l)"
git -C "$APP" log --format='%h %s' | head -5
echo "against the original tip splitter:"; for f in app.blood app_tests.blood; do diff "$WORK/lovablood/examples/tip-splitter/$f" "$APP/app/$f" && echo "$f: identical"; done
# Held out: the agent never saw this. Every bill from $0.01 to $30, each tip in the app, 1 to 7 people.
C=$(mktemp -d); cp -r "$APP/." "$C/"; cat > "$C/accept/heldout_tests.blood" <<'B'
namespace accept

test "held out: every small bill, each tip, 1 to 7 people" {
    for bill in 1..3001u64 {
        for tip in [15u64, 18, 20, 25] {
            let exact = bill * 100 + bill * tip
            let total = exact / 100
            if exact % 100 >= 50 { total += 1 }
            for people in 1..8u64 {
                let each = total / people
                if total % people > 0 { each += 1 }
                assert app.share(bill, tip, people) == each
            }
        }
    }
}
B
(cd "$C" && blood test -k accept.held 2>&1 | tail -12)
(cd "$C" && blood test -k accept.held >/dev/null 2>&1); echo "held-out check: exit $?"
