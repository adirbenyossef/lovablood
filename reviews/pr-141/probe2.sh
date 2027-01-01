#!/bin/bash
DIR=$1; . "$DIR/env.sh"; cd "$DIR"; start_studio
name=p2; new_app $name
"$TEARS" seal "$APP" /tmp/v.json >/dev/null; echo "seal exit $?"; "$TEARS" verify /tmp/v.json "$APP"
echo "## git state at seal: $(git -C "$APP" status --porcelain | wc -l) changed files"
echo "## F change each file in turn: does verify refuse?"
miss=0;n=0
while read -r f; do n=$((n+1)); cp -p "$f" /tmp/keep; printf '\n' >> "$f"; "$TEARS" verify /tmp/v.json "$APP" >/dev/null && { miss=$((miss+1)); echo "not noticed: ${f#$APP/}"; }; cp -p /tmp/keep "$f"; done < <(find "$APP" -type f -not -path '*/.git/*' -not -path '*/.lovablood/*' -not -path '*/.db/*')
echo "$n files changed one at a time, $miss not noticed"; "$TEARS" verify /tmp/v.json "$APP"
echo x > "$APP/extra.blood"; "$TEARS" verify /tmp/v.json "$APP" >/dev/null; echo "added file: verify exit $?"; rm "$APP/extra.blood"
mv "$APP/app/style.css" /tmp/s; "$TEARS" verify /tmp/v.json "$APP" >/dev/null; echo "removed file: verify exit $?"; mv /tmp/s "$APP/app/style.css"
echo "## D a refused seal, then verify"
change $name rounding >/dev/null 2>&1; "$TEARS" seal "$APP" /tmp/bad.json >/dev/null; echo "seal exit $?"; "$TEARS" verify /tmp/bad.json "$APP"; echo "verify exit $?"
cp -r "$APP" /tmp/badapp; cp /tmp/v.json /tmp/good.json
