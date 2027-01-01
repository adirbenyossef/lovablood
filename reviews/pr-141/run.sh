#!/bin/bash
# Runs PR #141's repair.sh with a real Claude Code, without giving the PR's code your sign-in.
#   ./run.sh setup                 once: the container, and the PR's own setup.sh in it
#   ./run.sh repair rounding       one repair (or: compile). Claude Code runs on this computer
#   ./run.sh stop                  removes the container
# In the container: everything from the PR, Sweat, Tears and Lovablood, with no network and no sign-in.
# On this computer: only `claude -p`, with the fixed options below. Nothing that the container sends
# becomes an option: it sends the brief (text for the model) and nothing else.
# The PR wants Claude Code 2.1.358. With another version, set ANY_VERSION=1: the container's copy of env.sh
# then names yours, and the result says so.
# Limits: $0.50 and 5 minutes for each call, 4 calls for each repair.
set -u
PR=${PR:-7975647f041f15c9b4cc07d961302bedca40c4cb}
BOX=bst141; CLAUDE=${CLAUDE:-claude}; HERE=$(cd "$(dirname "$0")" && pwd)
X=/home/ubuntu/pr/experiments/blood-sweat-tears
T=mcp__lovablood__
in_box() { docker exec "$BOX" "$@"; }

setup() {
  docker build -q -t bst141 "$HERE/image" || exit 1
  docker run -d --init --name "$BOX" --security-opt seccomp=unconfined --security-opt systempaths=unconfined --user ubuntu bst141 sleep infinity >/dev/null || exit 1
  in_box bash -c "git init -q ~/pr && cd ~/pr && git fetch -q --depth 1 https://github.com/adirbenyossef/lovablood $PR && git checkout -q FETCH_HEAD && cd $X && ./setup.sh" || exit 1
  docker network disconnect bridge "$BOX" && echo "Set up. The container has no network from here on."
}

repair() {
  bug=$1; out=$HERE/results/$bug-$(date +%s); mkdir -p "$out/empty"
  version=$("$CLAUDE" --version) || exit 1
  case $version in 2.1.358*) ;; *) [ "${ANY_VERSION:-}" = 1 ] || { echo "Found Claude Code $version, and the PR pins 2.1.358. See ANY_VERSION above."; exit 1; }
    v=${version%% *}; case $v in *[!0-9.]*) exit 1 ;; esac; in_box sed -i "s/^CLAUDE_VERSION=.*/CLAUDE_VERSION=$v/" "$X/env.sh" ;; esac
  docker exec -i "$BOX" sh -c 'mkdir -p /tmp/relay /tmp/bin; rm -f /tmp/relay/*; cat > /tmp/relay/version' <<<"$version"
  docker exec -i "$BOX" sh -c 'cat > /tmp/bin/claude; chmod +x /tmp/bin/claude' <<'SHIM'
#!/bin/sh
# Stands where repair.sh looks for Claude Code. The real one runs outside and answers through these files.
[ "${1:-}" = --version ] && exec cat /tmp/relay/version
printf '%s\n' "$@" > /tmp/relay/asked-options
cat > /tmp/relay/brief.part; mv /tmp/relay/brief.part /tmp/relay/brief
while [ ! -f /tmp/relay/done ]; do sleep 0.3; done
code=$(cat /tmp/relay/done); cat /tmp/relay/answer; rm -f /tmp/relay/done /tmp/relay/answer
exit "$code"
SHIM
  cat > "$out/mcp.json" <<JSON
{"mcpServers":{"lovablood":{"command":"docker","args":["exec","-i","-e","LOVABLOOD_HOME=$X/work/apps","-e","LOVABLOOD_PORT=4731","-e","LOVABLOOD_TOOLCHAIN=$X/work/home/.blood/toolchains/v0.0.28","$BOX","$X/work/lovablood/dist/lovablood","mcp"]}}}
JSON
  in_box bash -c "cd $X && git status --porcelain . | head; sha256sum project/accept/* project/tears.oath.json" > "$out/oracle-before.txt"
  in_box bash -c "cd $X && PATH=/tmp/bin:\$PATH ./repair.sh $bug" > "$out/repair.txt" 2>&1 & job=$!
  calls=0
  while kill -0 $job 2>/dev/null; do
    if in_box test -f /tmp/relay/brief; then
      calls=$((calls + 1)); n=$calls
      in_box sh -c 'cat /tmp/relay/brief; rm /tmp/relay/brief' > "$out/brief-$n.txt"
      if [ $calls -gt 4 ]; then echo "limit of 4 calls" > "$out/claude-$n.jsonl"; code=1; else
        (cd "$out/empty" && exec "$CLAUDE" -p --model claude-sonnet-5-6 --tools "" --strict-mcp-config --mcp-config "$out/mcp.json" \
          --setting-sources "" --allowedTools "${T}blood_guide,${T}blood_lookup,${T}read_app,${T}change_app,${T}app_status" \
          --max-budget-usd 0.5 --output-format stream-json --verbose) < "$out/brief-$n.txt" > "$out/claude-$n.jsonl" 2> "$out/claude-$n.err" & c=$!
        for _ in $(seq 300); do kill -0 $c 2>/dev/null || break; sleep 1; done
        kill $c 2>/dev/null && echo "stopped after 5 minutes" >> "$out/claude-$n.err"
        wait $c; code=$?
      fi
      docker exec -i "$BOX" sh -c 'cat > /tmp/relay/answer' < "$out/claude-$n.jsonl"
      in_box sh -c "echo $code > /tmp/relay/done"
    fi
    sleep 0.5
  done
  cat "$out/repair.txt"
  echo "--- our own checks, which the author's scripts don't make"
  docker cp -q "$HERE/verify.sh" "$BOX:/tmp/verify.sh"; in_box bash /tmp/verify.sh "$X" "$bug" 2>&1 | tee "$out/verify.txt"
  echo "Claude Code: $version, $calls call(s)" | tee "$out/summary.txt"
  for f in "$out"/claude-*.jsonl; do
    echo "tool calls: $(grep '"type":"assistant"' "$f" | grep -o "\"name\":\"${T}[a-z_]*\"" | sort | uniq -c | tr '\n' ' ')"
    grep '"type":"result"' "$f" | grep -oE '"(subtype|is_error|duration_ms|num_turns|total_cost_usd)":[^,]*' | tr '\n' ' '; echo
  done | tee -a "$out/summary.txt"
  echo "Kept in $out"
}

case "${1:-}" in
  setup) setup ;;
  repair) case "${2:-}" in rounding|compile) repair "$2" ;; *) sed -n '2,5p' "$0"; exit 2 ;; esac ;;
  stop) docker rm -f "$BOX" ;;
  *) sed -n '2,12p' "$0"; exit 2 ;;
esac
