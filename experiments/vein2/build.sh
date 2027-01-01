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
  table|fuzz|keyed|window|static|scroll) cp apps/$APP/app.blood apps/$APP/style.css "$STAGE/app/" ;;
  tip) cp "$ROOT"/examples/tip-splitter/app*.blood "$ROOT/examples/style.css" "$STAGE/app/" ;;
  ex-*) cp "$ROOT/examples/${APP#ex-}"/*.blood "$STAGE/app/"; cp "$ROOT/examples/style.css" "$STAGE/app/"; [ -f "$ROOT/examples/${APP#ex-}/style.css" ] && cp "$ROOT/examples/${APP#ex-}/style.css" "$STAGE/app/" || true ;;
  sun) D=${SUN:-/tmp/sun/where-s-the-sun/app}; cp "$D"/*.blood "$D/style.css" "$STAGE/app/"
    # The measured app asks the stand-in next door, never the real weather service.
    sed -i 's#https://\(api\|archive-api\).open-meteo.com/v1/#/meteo/#' "$STAGE/app/weather.blood" ;;
esac
if [ -d "runtimes/$RT" ]; then
  for d in vein web app; do [ -d "runtimes/$RT/$d" ] && cp "runtimes/$RT/$d"/* "$STAGE/$d/"; done
  [ -d "runtimes/$RT/app-$APP" ] && cp "runtimes/$RT/app-$APP"/* "$STAGE/app/"
fi
# The compiled version: veinc reads the app and writes down what depends on what. Everything else is ordinary Blood.
if [ -f "runtimes/$RT/veinc" ]; then
  mkdir -p "$STAGE/plain"; rm -f "$STAGE"/plain/*.blood
  for f in "$STAGE"/app/*.blood; do case $f in *_tests.blood|*/package.blood) ;; *) cp "$f" "$STAGE/plain/" ;; esac; done
  (cd "$STAGE/plain"; "${VEINC:-/tmp/veinc}" "$STAGE/app" app.blood $(ls | grep -v '^app.blood$'))
fi
echo 'Workspace { members: ["vein", "app", "web"], toolchain: "0.0.30" }' > "$STAGE/workspace.blood"
cd "$STAGE"
"$BLOOD" build web --cdylib --target wasm32-unknown-unknown "$@" -o "$HERE/out/$APP-$RT/app.wasm"
cp vein/*.js app/style.css "$HERE/out/$APP-$RT/"
