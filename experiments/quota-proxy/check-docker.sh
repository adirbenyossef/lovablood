#!/usr/bin/env sh
# Optional Docker E2E check: runs ONE exported Lovablood app from its UNCHANGED Dockerfile
# inside an isolated Docker network (--memory=256m --cpus=1, no published host port) behind
# experiments/quota-proxy/Dockerfile, proving real app traffic + SIGKILL restart persistence.
#
# Usage:
#   ./experiments/quota-proxy/check-docker.sh <exported-app-dir>
set -eu

if [ "$#" -lt 1 ]; then
    echo "Usage: $0 <exported-app-dir>" >&2
    exit 1
fi

APP_DIR=$(CDPATH= cd -- "$1" && pwd)
if [ ! -f "$APP_DIR/Dockerfile" ]; then
    echo "FAIL: $APP_DIR/Dockerfile not found. Export a Lovablood app first." >&2
    exit 1
fi

PROXY_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
RUN_ID="qproxy-$$"
NET="net-${RUN_ID}"
APP_IMG="lovablood-app-${RUN_ID}:test"
PROXY_IMG="lovablood-proxy-${RUN_ID}:test"
APP_CTR="app-${RUN_ID}"
PROXY_CTR="proxy-${RUN_ID}"
STATE_DIR=$(mktemp -d)
DATA_DIR=$(mktemp -d)
chmod 0777 "$STATE_DIR" "$DATA_DIR"
ADMIN="docker-admin-secret-$$"
PROXY_PORT=18980

cleanup() {
    docker rm -f "$PROXY_CTR" "$APP_CTR" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
    docker rmi -f "$PROXY_IMG" "$APP_IMG" >/dev/null 2>&1 || true
    rm -rf "$STATE_DIR" "$DATA_DIR"
}
trap cleanup EXIT INT TERM

echo "==> 1. Building unchanged exported app Dockerfile ($APP_DIR)"
docker build -q -t "$APP_IMG" "$APP_DIR" >/dev/null

echo "==> 2. Building quota-proxy Dockerfile ($PROXY_DIR)"
docker build -q -t "$PROXY_IMG" "$PROXY_DIR" >/dev/null

echo "==> 3. Starting private app container (--memory=256m --cpus=1, NO host port)"
docker network create "$NET" >/dev/null
docker run -d --name "$APP_CTR" \
    --network "$NET" \
    --memory=256m --cpus=1 \
    -v "$DATA_DIR:/data" \
    -e HEART_DIR=/data \
    -e PORT=8080 \
    "$APP_IMG" >/dev/null

start_proxy_ctr() {
    docker run -d --name "$PROXY_CTR" \
        --network "$NET" \
        --memory=512m --cpus=1 \
        -p "127.0.0.1:${PROXY_PORT}:8080" \
        -v "$STATE_DIR:/state" \
        -e PORT=8080 \
        -e "UPSTREAM_URL=http://${APP_CTR}:8080" \
        -e PROXY_AUTH_MODE=none \
        -e QUOTA_STATE_DIR=/state \
        -e QUOTA_PREFIX=dockerapp \
        -e QUOTA_FLUSH_EVERY_REQS=1 \
        -e "ADMIN_TOKEN=${ADMIN}" \
        -e MAX_REQUESTS_PER_DAY=5 \
        -e MAX_EGRESS_BYTES_PER_DAY=52428800 \
        -e RATE_LIMIT_PER_IP_PER_MIN=100 \
        "$PROXY_IMG" >/dev/null
    i=0
    while [ "$i" -lt 50 ]; do
        if curl -fsS -o /dev/null "http://127.0.0.1:${PROXY_PORT}/healthz" 2>/dev/null; then
            return 0
        fi
        i=$((i + 1))
        sleep 0.1
    done
    echo "FAIL: proxy container did not become healthy" >&2
    docker logs "$PROXY_CTR" >&2 || true
    exit 1
}

echo "==> 4. Starting quota-proxy container in front of $APP_CTR (cap=5 req/day)"
start_proxy_ctr

# Verify app container has NO host port mapping
PORTS=$(docker port "$APP_CTR")
[ -z "$PORTS" ] || { echo "FAIL: app container exposed host ports: $PORTS" >&2; exit 1; }
echo "  ok: private app container has zero host-exposed ports"

# Wait briefly for the app container to finish listening (avoids startup race on slow hosts).
HOME_HTML=""
i=0
while [ "$i" -lt 40 ]; do
    if HOME_HTML=$(curl -fsS "http://127.0.0.1:${PROXY_PORT}/" 2>/dev/null); then
        break
    fi
    i=$((i + 1))
    sleep 0.15
done
echo "$HOME_HTML" | grep -q 'content="lovablood"' || { echo "FAIL: missing lovablood meta tag" >&2; exit 1; }
echo "  ok: real exported app HTML served via proxy (req #1)"

WASM_CODE=$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PROXY_PORT}/app.wasm")
[ "$WASM_CODE" = "200" ] || { echo "FAIL: /app.wasm returned $WASM_CODE" >&2; exit 1; }
echo "  ok: /app.wasm served via proxy (req #2)"

JOBS_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X POST "http://127.0.0.1:${PROXY_PORT}/_jobs")
[ "$JOBS_CODE" = "200" ] || { echo "FAIL: POST /_jobs returned $JOBS_CODE" >&2; exit 1; }
echo "  ok: POST /_jobs counted via proxy (req #3)"

echo "==> 5. Hard-killing proxy container (SIGKILL) and restarting on same /state volume"
docker kill -s KILL "$PROXY_CTR" >/dev/null
docker rm -f "$PROXY_CTR" >/dev/null
start_proxy_ctr

STATUS_JSON=$(curl -fsS -H "X-Quota-Admin: $ADMIN" "http://127.0.0.1:${PROXY_PORT}/_quota")
echo "$STATUS_JSON" | grep -q '"requests_today":3' || { echo "FAIL: counts did not survive SIGKILL ($STATUS_JSON)" >&2; exit 1; }
echo "  ok: counts survived container SIGKILL (requests_today=3)"

R4=$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PROXY_PORT}/")
R5=$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PROXY_PORT}/")
R6=$(curl -sS -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PROXY_PORT}/")
[ "$R4" = "200" ] && [ "$R5" = "200" ] && [ "$R6" = "429" ] || { echo "FAIL: expected 200,200,429 got $R4,$R5,$R6" >&2; exit 1; }
echo "  ok: cap enforced after restart (req #4=200, req #5=200, req #6=429)"

APP_MEM=$(docker stats --no-stream --format '{{.MemUsage}}' "$APP_CTR")
PROXY_MEM=$(docker stats --no-stream --format '{{.MemUsage}}' "$PROXY_CTR")
echo "  ok: container memory — app: $APP_MEM, proxy: $PROXY_MEM"
echo "ALL DOCKER APP CHECKS PASSED."
