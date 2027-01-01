#!/bin/sh
# Builds one app with one version of Vein: sh build.sh APP RUNTIME [blood build flags]. Output: out/APP-RUNTIME/.
# A runtime is a folder in runtimes/ whose files replace those of Vein and the starter.
set -eu
cd "$(dirname "$0")"
HERE=$PWD; ROOT=$HERE/../..; APP=$1; RT=$2; shift 2
BLOOD=${BLOOD:-$HOME/.blood/toolchains/v0.0.30/blood}
export BLOOD_TOOLCHAIN=local
STAGE=${STAGE:-/tmp/vein2-stage}/$APP-$RT
mkdir -p "$STAGE/vein" "$STAGE/web" "$STAGE/app" "out/$APP-$RT"
cp "$ROOT"/vein/*.blood "$ROOT/vein/host.js" "$STAGE/vein/"; rm -f "$STAGE"/vein/*_tests.blood
cp "$ROOT/starter/web/web.blood" "$ROOT/starter/web/smoke_tests.blood" "$ROOT/starter/web/package.blood" "$STAGE/web/"
cp "$ROOT/starter/app/package.blood" "$STAGE/app/"
case $APP in
  table|fuzz|window) cp apps/$APP/app.blood apps/$APP/style.css "$STAGE/app/" ;;
  tip) cp "$ROOT"/examples/tip-splitter/app*.blood "$ROOT/examples/style.css" "$STAGE/app/" ;;
  sun) D=${SUN:-/tmp/sun/where-s-the-sun/app}; cp "$D"/*.blood "$D/style.css" "$STAGE/app/"
    # The measured app asks the stand-in next door, never the real weather service.
    sed -i 's#https://\(api\|archive-api\).open-meteo.com/v1/#/meteo/#' "$STAGE/app/weather.blood" ;;
esac
if [ -d "runtimes/$RT" ]; then
  for d in vein web app; do [ -d "runtimes/$RT/$d" ] && cp "runtimes/$RT/$d"/* "$STAGE/$d/"; done
  [ -d "runtimes/$RT/app-$APP" ] && cp "runtimes/$RT/app-$APP"/* "$STAGE/app/"
fi
echo 'Workspace { members: ["vein", "app", "web"], toolchain: "0.0.30" }' > "$STAGE/workspace.blood"
cd "$STAGE"
"$BLOOD" build web --cdylib --target wasm32-unknown-unknown "$@" -o "$HERE/out/$APP-$RT/app.wasm"
cp vein/host.js app/style.css "$HERE/out/$APP-$RT/"
