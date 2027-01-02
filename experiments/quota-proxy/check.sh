#!/usr/bin/env sh
# Reproducible local end-to-end verification (zero Python, zero GCP account needed).
# Covers every requirement in adirbenyossef/lovablood#139:
# 1. Blood check, lint (0 findings), unit tests (--release), and release build.
# 2. Direct call around the gateway is refused (403, 0 upstream hits).
# 3. Daily request limit (incl. POST /_jobs + 25-way concurrent request burst) & 413 body cap block before upstream.
# 4. Slow upstream request cut off by UPSTREAM_TIMEOUT_S -> 502 without stalling concurrent fast requests.
# 5. 20-way concurrent egress burst held with zero overshoot and zero near-cap 502s.
# 6. Daily counts survive SIGKILL + restart with local write-once folder ledger (QUOTA_STATE_DIR).
# 7. Daily counts survive restart AND converge across TWO gateways sharing one write-once GCS bucket (--mock-gcs).
# 8. Lovablood HTTP compat (304, 303 Location rewrite, multi Set-Cookie + Domain= strip, dup XFF + IPv6 /64 rate limit).
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$DIR"

BLOOD_BIN="${BLOOD:-}"
if [ -z "$BLOOD_BIN" ]; then
    if [ -x "$HOME/.blood/toolchains/v0.0.30/blood" ]; then
        BLOOD_BIN="$HOME/.blood/toolchains/v0.0.30/blood"
    else
        BLOOD_BIN="blood"
    fi
fi

echo "==> 1. Blood check, lint, unit tests, and build"
BLOOD_TOOLCHAIN=local "$BLOOD_BIN" check --all-errors
BLOOD_TOOLCHAIN=local "$BLOOD_BIN" lint
BLOOD_TOOLCHAIN=local "$BLOOD_BIN" test --release
mkdir -p dist
BLOOD_TOOLCHAIN=local "$BLOOD_BIN" build quota_proxy.main --release -o dist/quota-proxy

BIN="$DIR/dist/quota-proxy"
MOCK_PORT=19101
GCS_PORT=19102
PROXY_PORT_1=19103
PROXY_PORT_2=19104
PROXY_PORT_3=19105
PROXY_PORT_4=19106
PROXY_PORT_5=19107
PROXY_PORT_6=19108
PROXY_PORT_7=19109
PROXY_PORT_8=19110
PROXY_PORT_9=19111
SECRET="test-iam-proxy-secret-32chars-ok"
ADMIN="test-admin-token-32chars-ok-1234"
STATE_DIR=$(mktemp -d)
TMP_WORK=$(mktemp -d)
MOCK_PID=""
GCS_PID=""
PROXY_PID=""
PROXY_PID_B=""

cleanup() {
    if [ -n "$PROXY_PID_B" ]; then kill "$PROXY_PID_B" 2>/dev/null || true; wait "$PROXY_PID_B" 2>/dev/null || true; fi
    if [ -n "$PROXY_PID" ]; then kill "$PROXY_PID" 2>/dev/null || true; wait "$PROXY_PID" 2>/dev/null || true; fi
    if [ -n "$GCS_PID" ]; then kill "$GCS_PID" 2>/dev/null || true; wait "$GCS_PID" 2>/dev/null || true; fi
    if [ -n "$MOCK_PID" ]; then kill "$MOCK_PID" 2>/dev/null || true; wait "$MOCK_PID" 2>/dev/null || true; fi
    rm -rf "$STATE_DIR" "$TMP_WORK"
}
trap cleanup EXIT INT TERM

wait_http() {
    url="$1"
    i=0
    while [ "$i" -lt 40 ]; do
        if curl -fsS -o /dev/null "$url" 2>/dev/null; then
            return 0
        fi
        i=$((i + 1))
        sleep 0.1
    done
    echo "FAIL: timed out waiting for $url" >&2
    return 1
}

assert_status() {
    desc="$1"
    want="$2"
    got="$3"
    if [ "$got" != "$want" ]; then
        echo "FAIL: $desc (expected HTTP $want, got $got)" >&2
        exit 1
    fi
    echo "  ok: $desc (HTTP $got)"
}

stop_proxy() {
    sig="${1:-TERM}"
    if [ -n "$PROXY_PID" ]; then
        kill "-$sig" "$PROXY_PID" 2>/dev/null || true
        wait "$PROXY_PID" 2>/dev/null || true
        PROXY_PID=""
    fi
}

echo "==> 2. Starting mock private upstream (requires proxy auth, mirrors Cloud Run IAM)"
MOCK_REQUIRED_TOKEN="$SECRET" "$BIN" --mock-upstream "$MOCK_PORT" >/dev/null 2>&1 &
MOCK_PID=$!
wait_http "http://127.0.0.1:$MOCK_PORT/_hits"

DIRECT_CODE=$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$MOCK_PORT/")
assert_status "direct upstream hit without proxy auth is refused" "403" "$DIRECT_CODE"
HITS=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
[ "$HITS" = "0" ] || { echo "FAIL: upstream hits should be 0, got $HITS" >&2; exit 1; }
echo "  ok: upstream hits remained 0 after direct bypass attempt"

echo "==> 3. Testing daily request limit (incl. POST /_jobs + 25-way concurrent burst), 413, /_quota auth"
PORT="$PROXY_PORT_1" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
MAX_REQUESTS_PER_DAY=10 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
MAX_REQ_BODY_BYTES=64 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
ADMIN_TOKEN="$ADMIN" \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_1/healthz"

assert_status "/_quota without admin token refused" "403" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_1/_quota")"
assert_status "/_quota with admin token allowed" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Quota-Admin: $ADMIN" "http://127.0.0.1:$PROXY_PORT_1/_quota")"
assert_status "POST /_quota blocked locally (never reaches upstream)" "405" "$(curl -sS -o /dev/null -w "%{http_code}" -X POST "http://127.0.0.1:$PROXY_PORT_1/_quota")"

BIG_BODY=$(printf 'a%.0s' $(seq 1 100))
assert_status "oversized request body rejected before upstream" "413" "$(curl -sS -o /dev/null -w "%{http_code}" -X POST -d "$BIG_BODY" "http://127.0.0.1:$PROXY_PORT_1/")"
HITS=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
[ "$HITS" = "0" ] || { echo "FAIL: upstream hit on 413/405 ($HITS)" >&2; exit 1; }

assert_status "GET with spoofed Authorization stripped" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "Authorization: Bearer evil" "http://127.0.0.1:$PROXY_PORT_1/")"
assert_status "POST /_jobs counts toward gateway request limit" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -X POST "http://127.0.0.1:$PROXY_PORT_1/_jobs")"
assert_status "HEAD request succeeds without hanging" "200" "$(curl -sS --max-time 3 -I -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_1/")"

# 25 concurrent requests fight for the remaining 7 slots (3 already used of 10): exact 7x200 + 18x429!
REQ_TMP="$TMP_WORK/req.tmp"
: > "$REQ_TMP"
REQ_PIDS=""
i=0
while [ "$i" -lt 25 ]; do
    (curl -sS --max-time 5 -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:$PROXY_PORT_1/" >> "$REQ_TMP") &
    REQ_PIDS="$REQ_PIDS $!"
    i=$((i + 1))
done
for p in $REQ_PIDS; do wait "$p" || true; done
R_OK=$(grep -c '^200$' "$REQ_TMP" || true)
R_429=$(grep -c '^429$' "$REQ_TMP" || true)
rm -f "$REQ_TMP"
HITS=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
if [ "$R_OK" != "7" ] || [ "$R_429" != "18" ] || [ "$HITS" != "10" ]; then
    echo "FAIL: concurrent request cap mismatch (ok=$R_OK, 429=$R_429, hits=$HITS)" >&2
    exit 1
fi
echo "  ok: 25-way concurrent request burst held exact cap (7x200, 18x429, total hits=10)"
assert_status "POST /_jobs blocked once daily cap reached" "429" "$(curl -sS -o /dev/null -w "%{http_code}" -X POST "http://127.0.0.1:$PROXY_PORT_1/_jobs")"
stop_proxy

echo "==> 4. Testing 30 concurrent hanging upstream requests (UPSTREAM_TIMEOUT_S=2) without stalling fast requests"
PORT="$PROXY_PORT_2" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
UPSTREAM_TIMEOUT_S=2 \
MAX_REQUESTS_PER_DAY=100 \
MAX_EGRESS_BYTES_PER_DAY=1000000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_2/healthz"

T0=$(date +%s)
SLOW_TMP="$TMP_WORK/slow.tmp"
: > "$SLOW_TMP"
SLOW_PIDS=""
i=0
while [ "$i" -lt 30 ]; do
    (curl -sS --max-time 6 -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:$PROXY_PORT_2/slow" >> "$SLOW_TMP") &
    SLOW_PIDS="$SLOW_PIDS $!"
    i=$((i + 1))
done
sleep 0.3
# Ordinary fast request MUST finish immediately (<1s) while all 30 /slow requests are stalled!
FAST_CODE=$(curl -sS --max-time 1 -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_2/")
assert_status "fast request completes (<1s) while 30 slow requests are stalled" "200" "$FAST_CODE"
for p in $SLOW_PIDS; do wait "$p" || true; done
T1=$(date +%s)
SLOW_502=$(grep -c '^502$' "$SLOW_TMP" || true)
rm -f "$SLOW_TMP"
if [ "$SLOW_502" != "30" ]; then
    echo "FAIL: expected all 30 hanging requests to time out with 502, got $SLOW_502" >&2
    exit 1
fi
if [ $((T1 - T0)) -gt 5 ]; then
    echo "FAIL: 30 hanging requests took too long to time out ($((T1 - T0))s)" >&2
    exit 1
fi
echo "  ok: 30 concurrent hanging requests cut off with 502 in $((T1 - T0))s without blocking fast request"
stop_proxy

echo "==> 5. Testing 20-way concurrent egress burst (zero overshoot, zero near-cap 502s)"
PORT="$PROXY_PORT_3" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
MAX_REQUESTS_PER_DAY=100 \
MAX_EGRESS_BYTES_PER_DAY=1200 \
MAX_RESPONSE_BYTES=600 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_3/healthz"

HITS_BEFORE=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
BURST_TMP="$TMP_WORK/burst.tmp"
: > "$BURST_TMP"
BURST_PIDS=""
i=0
while [ "$i" -lt 20 ]; do
    (curl -sS --max-time 5 -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:$PROXY_PORT_3/big" >> "$BURST_TMP") &
    BURST_PIDS="$BURST_PIDS $!"
    i=$((i + 1))
done
for p in $BURST_PIDS; do wait "$p" || true; done
OK_BURST=$(grep -c '^200$' "$BURST_TMP" || true)
CAP_BURST=$(grep -c '^429$' "$BURST_TMP" || true)
rm -f "$BURST_TMP"
HITS_AFTER=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
DELTA_HITS=$((HITS_AFTER - HITS_BEFORE))
if [ "$OK_BURST" -lt 1 ] || [ "$DELTA_HITS" -gt 1 ] || [ $((OK_BURST + CAP_BURST)) -ne 20 ]; then
    echo "FAIL: concurrent egress burst mismatch (ok=$OK_BURST, 429=$CAP_BURST, upstream_delta=$DELTA_HITS)" >&2
    exit 1
fi
echo "  ok: 20-way concurrent burst held egress cap cleanly (ok=$OK_BURST, 429=$CAP_BURST, upstream_hits_delta=$DELTA_HITS, 0x502)"
# Near-cap follow-up (remaining bytes < worst-case reply size): MUST return 429 BEFORE waking upstream (never 502).
assert_status "near-cap sequential request refused with 429 before upstream" "429" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_3/big")"
HITS_POST_NEAR=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
[ "$HITS_POST_NEAR" = "$HITS_AFTER" ] || { echo "FAIL: near-cap request woke upstream ($HITS_AFTER -> $HITS_POST_NEAR)" >&2; exit 1; }
echo "  ok: near-cap request returned 429 with 0 upstream hits and 0x502"
stop_proxy

echo "==> 6. Testing SIGKILL + restart persistence with local write-once folder ledger (QUOTA_STATE_DIR)"
PORT="$PROXY_PORT_4" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
QUOTA_STATE_DIR="$STATE_DIR" \
QUOTA_PREFIX="folder-demo" \
ADMIN_TOKEN="$ADMIN" \
MAX_REQUESTS_PER_DAY=3 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_4/healthz"

assert_status "folder-persisted req #1" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_4/")"
assert_status "folder-persisted req #2" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_4/")"
stop_proxy KILL

PORT="$PROXY_PORT_5" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
QUOTA_STATE_DIR="$STATE_DIR" \
QUOTA_PREFIX="folder-demo" \
ADMIN_TOKEN="$ADMIN" \
MAX_REQUESTS_PER_DAY=3 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_5/healthz"

AFTER_JSON=$(curl -fsS -H "X-Quota-Admin: $ADMIN" "http://127.0.0.1:$PROXY_PORT_5/_quota")
echo "$AFTER_JSON" | grep -q '"requests_today":2' || { echo "FAIL: folder counts lost after SIGKILL ($AFTER_JSON)" >&2; exit 1; }
echo "  ok: folder ledger survived SIGKILL (requests_today=2 restored)"
assert_status "folder-persisted req #3 (final slot)" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_5/")"
HITS_PRE4=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
assert_status "folder-persisted req #4 blocked after restart" "429" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_5/")"
HITS_POST4=$(curl -fsS "http://127.0.0.1:$MOCK_PORT/_hits")
[ "$HITS_PRE4" = "$HITS_POST4" ] || { echo "FAIL: req #4 woke upstream after restart" >&2; exit 1; }
echo "  ok: post-restart 429 never woke upstream"
stop_proxy

echo "==> 7. Testing write-once GCS bucket persistence + TWO gateways sharing one count (--mock-gcs)"
"$BIN" --mock-gcs "$GCS_PORT" >/dev/null 2>&1 &
GCS_PID=$!
i=0
GCS_READY=0
while [ "$i" -lt 40 ]; do
    if curl -fsS -H "Metadata-Flavor: Google" -o /dev/null "http://127.0.0.1:$GCS_PORT/computeMetadata/v1/instance/service-accounts/default/token" 2>/dev/null; then
        GCS_READY=1
        break
    fi
    i=$((i + 1))
    sleep 0.1
done
[ "$GCS_READY" = "1" ] || { echo "FAIL: --mock-gcs did not start" >&2; exit 1; }

# Gateway A and Gateway B run simultaneously against the SAME write-once GCS bucket (cap=4 total).
PORT="$PROXY_PORT_6" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
QUOTA_BUCKET="lovablood-quota-test" \
QUOTA_PREFIX="app-demo" \
QUOTA_FLUSH_EVERY_REQS=1 \
QUOTA_SYNC_INTERVAL_S=1 \
QUOTA_GOOGLE="http://127.0.0.1:$GCS_PORT" \
QUOTA_GOOGLE_META="http://127.0.0.1:$GCS_PORT" \
ADMIN_TOKEN="$ADMIN" \
MAX_REQUESTS_PER_DAY=4 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_6/healthz"

PORT="$PROXY_PORT_7" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
QUOTA_BUCKET="lovablood-quota-test" \
QUOTA_PREFIX="app-demo" \
QUOTA_FLUSH_EVERY_REQS=1 \
QUOTA_SYNC_INTERVAL_S=1 \
QUOTA_GOOGLE="http://127.0.0.1:$GCS_PORT" \
QUOTA_GOOGLE_META="http://127.0.0.1:$GCS_PORT" \
ADMIN_TOKEN="$ADMIN" \
MAX_REQUESTS_PER_DAY=4 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID_B=$!
wait_http "http://127.0.0.1:$PROXY_PORT_7/healthz"

# Gateway A serves 2 requests, Gateway B serves 1 request -> combined = 3 (with paginated >2 GCS objects!).
assert_status "GCS Gateway A req #1" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_6/")"
assert_status "GCS Gateway A req #2" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_6/")"
assert_status "GCS Gateway B req #1" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_7/")"
sleep 1.1
# Gateway B syncs A's deltas -> sees 3/4, allows 4th, blocks 5th!
GCS_B=$(curl -fsS -H "X-Quota-Admin: $ADMIN" "http://127.0.0.1:$PROXY_PORT_7/_quota")
echo "$GCS_B" | grep -q '"requests_today":3' || { echo "FAIL: two-gateway GCS sync expected 3, got $GCS_B" >&2; exit 1; }
echo "  ok: two concurrent gateways converged via write-once GCS ledger (requests_today=3)"
kill "$PROXY_PID_B" 2>/dev/null || true; wait "$PROXY_PID_B" 2>/dev/null || true; PROXY_PID_B=""
stop_proxy

# Fresh Gateway C starts after both died -> restores 3/4 (paginated list >2 items!), allows 4th, blocks 5th!
PORT="$PROXY_PORT_8" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
QUOTA_BUCKET="lovablood-quota-test" \
QUOTA_PREFIX="app-demo" \
QUOTA_FLUSH_EVERY_REQS=1 \
QUOTA_GOOGLE="http://127.0.0.1:$GCS_PORT" \
QUOTA_GOOGLE_META="http://127.0.0.1:$GCS_PORT" \
ADMIN_TOKEN="$ADMIN" \
MAX_REQUESTS_PER_DAY=4 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=100 \
"$BIN" >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_8/healthz"

GCS_C=$(curl -fsS -H "X-Quota-Admin: $ADMIN" "http://127.0.0.1:$PROXY_PORT_8/_quota")
echo "$GCS_C" | grep -q '"requests_today":3' || { echo "FAIL: GCS restart expected 3, got $GCS_C" >&2; exit 1; }
echo "  ok: fresh gateway C restored paginated write-once GCS ledger (requests_today=3)"
assert_status "GCS Gateway C req #4 (final slot)" "200" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_8/")"
assert_status "GCS Gateway C req #5 blocked after restart" "429" "$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PROXY_PORT_8/")"
stop_proxy

echo "==> 8. Testing Lovablood HTTP compat (304, 303 Location, multi Set-Cookie, dup XFF + compressed IPv6 /64)"
PORT="$PROXY_PORT_9" \
UPSTREAM_URL="http://127.0.0.1:$MOCK_PORT" \
PROXY_AUTH_MODE="header" \
PROXY_AUTH_HEADER="X-Proxy-Test-Token" \
PROXY_AUTH_TOKEN="$SECRET" \
MAX_REQUESTS_PER_DAY=100 \
MAX_EGRESS_BYTES_PER_DAY=500000 \
MAX_RESPONSE_BYTES=10000 \
RATE_LIMIT_PER_IP_PER_MIN=2 \
"$BIN" --public >/dev/null 2>&1 &
PROXY_PID=$!
wait_http "http://127.0.0.1:$PROXY_PORT_9/healthz"

HDR_304=$(curl -sS -D - -o /dev/null -H "X-Forwarded-For: 198.51.100.1" "http://127.0.0.1:$PROXY_PORT_9/not-modified")
echo "$HDR_304" | grep -qi "304" || { echo "FAIL: expected 304" >&2; exit 1; }
if echo "$HDR_304" | grep -qi "application/octet-stream"; then
    echo "FAIL: 304 leaked bogus application/octet-stream" >&2; exit 1
fi
echo "  ok: 304 Not Modified emits no bogus Content-Type"

HDR_303=$(curl -sS -D - -o /dev/null -H "X-Forwarded-For: 198.51.100.2" "http://127.0.0.1:$PROXY_PORT_9/redir")
echo "$HDR_303" | grep -qi "^location: /after-login" || { echo "FAIL: 303 Location not rewritten: $HDR_303" >&2; exit 1; }
echo "  ok: 303 redirect not followed and upstream Location rewritten to /after-login"

HDR_CK=$(curl -sS -D - -o /dev/null -H "X-Forwarded-For: 198.51.100.3" "http://127.0.0.1:$PROXY_PORT_9/cookies")
CK_COUNT=$(echo "$HDR_CK" | grep -ci "^set-cookie:" || true)
[ "$CK_COUNT" = "2" ] || { echo "FAIL: expected 2 Set-Cookie headers, got $CK_COUNT" >&2; exit 1; }
if echo "$HDR_CK" | grep -qi "evil.example"; then
    echo "FAIL: Set-Cookie Domain= was not stripped" >&2; exit 1
fi
echo "  ok: both Set-Cookie headers preserved with Domain= stripped"

assert_status "dup XFF req #1 allowed" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 192.0.2.1" -H "X-Forwarded-For: 203.0.113.55" "http://127.0.0.1:$PROXY_PORT_9/")"
assert_status "dup XFF req #2 allowed" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 192.0.2.2" -H "X-Forwarded-For: 203.0.113.55" "http://127.0.0.1:$PROXY_PORT_9/")"
assert_status "dup XFF req #3 blocked by per-IP rate limit" "429" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 192.0.2.3" -H "X-Forwarded-For: 203.0.113.55" "http://127.0.0.1:$PROXY_PORT_9/")"

# Compressed IPv6 /64 rotation MUST share one rate-limit bucket (limit=2)
assert_status "IPv6 /64 req #1 allowed" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 2001:db8::1" "http://127.0.0.1:$PROXY_PORT_9/")"
assert_status "IPv6 /64 req #2 allowed" "200" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 2001:db8::2" "http://127.0.0.1:$PROXY_PORT_9/")"
assert_status "IPv6 /64 req #3 blocked across ::3 rotation" "429" "$(curl -sS -o /dev/null -w "%{http_code}" -H "X-Forwarded-For: 2001:db8::3" "http://127.0.0.1:$PROXY_PORT_9/")"

echo "ALL CHECKS PASSED."
