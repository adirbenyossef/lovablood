#!/bin/sh
# sh bench/final.sh: every check of the compiled prototype, in parts of about a minute, three at a time. One line per part; the logs are in results/final/.
cd "$(dirname "$0")/.."; mkdir -p results/final; rm -f results/final/*
cat <<'L' | xargs -P 3 -I{} sh -c 'n=$(echo "{}" | sed "s/[ \/=.]/-/g"); if timeout 280 env {} > "results/final/$n.txt" 2>&1; then echo "ok    {}"; else echo "FAIL  {}"; fi'
node bench/fuzz.mjs chromium compiled 300 11
APP=keyed node bench/fuzz.mjs chromium compiled 300 12
node bench/fuzz.mjs firefox compiled 200 13
APP=keyed node bench/fuzz.mjs firefox compiled 200 14
node bench/fuzz.mjs webkit compiled 200 15
APP=keyed node bench/fuzz.mjs webkit compiled 200 16
node bench/same.mjs chromium sun-compiled 100 21
node bench/same.mjs firefox sun-compiled 80 22
node bench/same.mjs webkit sun-compiled 80 23
node bench/same.mjs chromium tip-compiled 150 24
node bench/same.mjs firefox tip-compiled 150 25
node bench/same.mjs webkit tip-compiled 150 26
node bench/same.mjs chromium scroll-compiled 100 27
node bench/same.mjs firefox scroll-compiled 60 28
node bench/same.mjs webkit scroll-compiled 60 29
node bench/same.mjs chromium table-compiled 12 30
node bench/same.mjs chromium ex-motion-compiled 80 31
node bench/same.mjs chromium ex-habits-compiled 80 32
node bench/same.mjs chromium ex-contact-compiled 80 33
node bench/resume.mjs
node bench/caret.mjs now compiled
node bench/early.mjs now compiled
L
