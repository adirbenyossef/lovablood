#!/bin/sh
# sh compile.sh APP RUNTIME [flags]: milliseconds of three builds from nothing, and of three after one more line in the app.
cd "$(dirname "$0")/.."; A=$1; R=$2; shift 2; now() { date +%s%N; }
for i in 1 2 3; do
  D=$(mktemp -d); t=$(now); STAGE=$D sh build.sh "$A" "$R" "$@" >/dev/null 2>&1; u=$(now)
  echo "// $i" >> "$D/$A-$R/app/app.blood"
  a=$(now); (cd "$D/$A-$R" && BLOOD_TOOLCHAIN=local "$HOME/.blood/toolchains/v0.0.30/blood" build web --cdylib --target wasm32-unknown-unknown "$@" -o "$D/x.wasm" >/dev/null 2>&1); b=$(now)
  printf '%s/%s ' $(((u - t) / 1000000)) $(((b - a) / 1000000))
done; echo "$A $R $*"
