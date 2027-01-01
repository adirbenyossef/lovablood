#!/bin/sh
# Bytes of a file: raw, gzip -9 and Brotli 11.
for f in "$@"; do printf '%-34s %8s %8s %8s\n' "$f" "$(wc -c <"$f")" "$(gzip -9nc "$f" | wc -c)" "$(brotli -q 11 -c "$f" | wc -c)"; done
