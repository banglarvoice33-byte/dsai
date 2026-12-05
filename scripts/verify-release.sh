#!/usr/bin/env bash
# Verify health probes and that the live commit matches origin/<branch>.
# Usage: [WAIT_MIN=10] [POLL_SEC=20] [STRICT=1] bash scripts/verify-release.sh [BASE_URL] [BRANCH]
# Exit: 0 ok, 1 probe failure/drift/timeout, 2 setup error.
set -uo pipefail

BASE_URL="${1:-https://dsai-one.vercel.app}"
BRANCH="${2:-main}"
WAIT_MIN="${WAIT_MIN:-0}"
POLL_SEC="${POLL_SEC:-20}"
STRICT="${STRICT:-0}"

[[ "$BASE_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?(/.*)?$ ]] || { echo "BASE_URL must be https" >&2; exit 2; }
[[ "$WAIT_MIN" =~ ^[0-9]+$ && "$POLL_SEC" =~ ^[0-9]+$ ]] || { echo "WAIT_MIN/POLL_SEC must be integers" >&2; exit 2; }
for t in curl jq git; do command -v "$t" >/dev/null || { echo "missing tool: $t" >&2; exit 2; }; done
BASE_URL="${BASE_URL%/}"

git fetch origin "$BRANCH" -q 2>/dev/null || echo "warn: could not fetch origin/$BRANCH" >&2
want=$(git rev-parse --short=12 "origin/$BRANCH" 2>/dev/null || true)
deadline=$(( $(date +%s) + WAIT_MIN * 60 ))

live_commit() {
  curl -sSL --connect-timeout 10 --max-time 20 "$BASE_URL/api/health" 2>/dev/null \
    | jq -r '.commit // empty' 2>/dev/null | cut -c1-12 || true
}

while :; do
  live=$(live_commit)
  [ -n "$live" ] && [ "$live" = "$want" ] && break
  [ "$(date +%s)" -ge "$deadline" ] && break
  echo "waiting for deploy... live=${live:-<none>} want=${want:-<unknown>}"
  sleep "$POLL_SEC"
done

fail=0
for p in /healthz /readyz /api/health; do
  code=$(curl -sSL --connect-timeout 10 --max-time 20 -o /dev/null -w '%{http_code}' "$BASE_URL$p" 2>/dev/null || true)
  printf '%-12s %s\n' "$p" "${code:-000}"
  [ "${code:-000}" = 200 ] || fail=1
done

printf 'live commit  %s\norigin/%s  %s\n' "${live:-<none>}" "$BRANCH" "${want:-<unknown>}"
if [ -z "$live" ]; then
  echo "WARN: deployment does not report a commit yet"
  [ "$STRICT" = 1 ] && fail=1
elif [ -z "$want" ]; then
  echo "WARN: cannot read origin/$BRANCH"; fail=1
elif [ "$live" != "$want" ]; then
  echo "DRIFT: live differs from origin/$BRANCH"; fail=1
else
  echo "OK: live matches origin/$BRANCH"
fi
exit "$fail"
