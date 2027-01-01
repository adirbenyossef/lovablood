#!/bin/sh
# Builds the two versions on blood-web. BW is a clone of anomalyco/blood-web at 8c85c3e72a82c64792a0ede1a312526b9948f596.
set -eu
cd "$(dirname "$0")/.."; H=$PWD; BW=${BW:-/tmp/ext/blood-web}; export BLOOD_TOOLCHAIN=local; BLOOD=${BLOOD:-$HOME/.blood/toolchains/v0.0.30/blood}
rm -rf "$BW/examples/vein2"; mkdir -p "$BW/examples/vein2"; cp -r rivals/bloodweb rivals/bloodslots "$BW/examples/vein2/"
grep -q vein2 "$BW/workspace.blood" || sed -i 's#"examples/counter",#"examples/counter", "examples/vein2/bloodweb", "examples/vein2/bloodslots",#' "$BW/workspace.blood"
cd "$BW"
for x in "bloodweb vein2_bw" "bloodslots vein2_slots"; do set -- $x; for o in "" "-z"; do
  D="$H/out/table-$1$o"; mkdir -p "$D"
  if [ "$o" ]; then F="--opt z --lto full"; else F=""; fi
  "$BLOOD" build $2.bw_call -o "$D/app.wasm" --emit cdylib --target wasm32-unknown-unknown $F
  J=blood-boot-prod.min.js; [ $1 = bloodslots ] && J=blood-boot-slots-pure.min.js
  cp js/$J "$D/host.js"; cp js/blood-motion.min.js js/blood-net.min.js js/blood-host.min.js "$D/"; cp "$H/apps/table/style.css" "$D/"
  echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"><script>window.__boot=async()=>{await import(new URL("host.js",location.href).href);const r=document.querySelector("[data-bw-island]");while(r.getAttribute("data-bw-hydrated")!=="1"&&!document.querySelector("[data-key=fill]"))await new Promise(f=>setTimeout(f,0))}</script></head><body><div id="app" data-bw-island="table" data-bw-props="" data-bw-build="1" data-bw-src="app.wasm" data-bw-boot="eager"></div><!--bench--></body></html>' > "$D/index.html"
done; done
