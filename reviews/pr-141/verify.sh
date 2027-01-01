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
# Held out: the agent never saw this. Bills from $30.01 to $1,000, where the PR's own sweep stops, every tip up to 30%
# and as many people as the app allows.
C=$(mktemp -d); cp -r "$APP/." "$C/"; cat > "$C/accept/heldout_tests.blood" <<'B'
namespace accept

test "held out: larger bills, tips up to 30 percent, 1 to 50 people" {
    let bill: u64 = 3001
    while bill < 100_000 {
        for tip in 0..31u64 {
            let exact = bill * 100 + bill * tip
            let total = exact / 100
            if exact % 100 >= 50 { total += 1 }
            for people in [1u64, 2, 3, 7, 13, 50] {
                let each = total / people
                if total % people > 0 { each += 1 }
                assert app.share(bill, tip, people) == each
            }
        }
        bill += 89
    }
}
B
(cd "$C" && blood test -k accept.held 2>&1 | tail -12)
(cd "$C" && blood test -k accept.held >/dev/null 2>&1); echo "held-out check: exit $?"
