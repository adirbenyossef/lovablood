#!/bin/sh
# Puts the `tape` runtime into a copy of the whole repository, so that its own tests can run on it: sh whole.sh COPY
set -eu
cd "$(dirname "$0")"; TO=$1
cp runtimes/tape/vein/* "$TO/vein/"; cp runtimes/tape/web/web.blood "$TO/starter/web/"
# The server draws the same text as the browser, or the browser could not tell that nothing is new.
sed -i 's/vein\.View\.new</vein.View.live</' "$TO/starter/server/main.blood" "$TO/cli/server.blood"
cd "$TO" && sh scripts/build.sh
