#!/usr/bin/env bash
set -Eeuo pipefail
: "${SCANNER_URL:?Set SCANNER_URL}"
: "${MALWARE_SCANNER_API_KEY:?Set MALWARE_SCANNER_API_KEY}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl --fail --silent --show-error "$SCANNER_URL/readyz" > "$tmp/health.json"
python - "$tmp/health.json" <<'PY'
import json, sys
p=json.load(open(sys.argv[1], encoding="utf-8"))
assert p["ready"] is True and p["engine"] == "yara" and p["scannerVersion"] == "dsai-yara/1"
assert p["rulesCount"] >= 100
print("PASS: YARA readiness and compiled rule manifest")
PY

printf '%s' 'ordinary DSAI benign test content' > "$tmp/clean.bin"
code="$(curl --silent --output "$tmp/clean.json" --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H 'X-Request-ID: dsai-smoke-clean-001' \
  --data-binary @"$tmp/clean.bin" \
  "$SCANNER_URL/scan")"
test "$code" = "200"
python - "$tmp/clean.json" <<'PY'
import json, sys
p=json.load(open(sys.argv[1], encoding="utf-8"))
assert p["clean"] is True and p["engine"] == "yara" and p["verdict"] == "no_match" and p["scannerVersion"] == "dsai-yara/1" and p["requestId"] == "dsai-smoke-clean-001"
assert len(p["sha256"]) == 64
assert p["peakRssBytes"] > 0
print("PASS: no-match verdict, SHA-256 and peak RSS measurement")
PY

# Exercise a near-limit real scan (not just the 413 size guard).
python - "$tmp/large.bin" <<'PY'
import sys

payload = b"DSAI neutral large-file memory test payload.\\n"
remaining = 9 * 1024 * 1024
with open(sys.argv[1], "wb") as output:
    while remaining:
        chunk = payload[:remaining]
        output.write(chunk)
        remaining -= len(chunk)
PY
code="$(curl --silent --output "$tmp/large.json" --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H 'X-Request-ID: dsai-smoke-large-001' \
  --data-binary @"$tmp/large.bin" \
  "$SCANNER_URL/scan")"
test "$code" = "200"
python - "$tmp/large.json" <<'PY'
import json, sys
p=json.load(open(sys.argv[1], encoding="utf-8"))
assert p["clean"] is True and p["engine"] == "yara" and p["verdict"] == "no_match"
assert p["requestId"] == "dsai-smoke-large-001"
assert p["peakRssBytes"] > 0
print(f"PASS: 9 MiB real scan; peak process RSS={p['peakRssBytes']} bytes; duration={p['durationMs']} ms")
PY

# Hold the single scan slot while a second authenticated request arrives.
busy_first_id="dsai-smoke-busy-first-001"
busy_second_id="dsai-smoke-busy-second-001"
curl --silent --output "$tmp/busy-first.json" --write-out '%{http_code}' --limit-rate 1M \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H "X-Request-ID: $busy_first_id" \
  --data-binary @"$tmp/large.bin" "$SCANNER_URL/scan" > "$tmp/busy-first.status" &
busy_pid=$!
sleep 0.25
busy_code="$(curl --silent --output "$tmp/busy-second.json" --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H "X-Request-ID: $busy_second_id" \
  --data-binary @"$tmp/clean.bin" "$SCANNER_URL/scan")"
test "$busy_code" = "429"
python - "$tmp/busy-second.json" <<'PY'
import json, sys
p=json.load(open(sys.argv[1], encoding="utf-8"))
assert p["error"] == "scanner_busy" and p["retryable"] is True
assert p["requestId"] == "dsai-smoke-busy-second-001"
print("PASS: concurrent scan rejected with retryable 429 and correlated request ID")
PY
wait "$busy_pid"
test "$(cat "$tmp/busy-first.status")" = "200"

printf '%s' 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE' > "$tmp/eicar.bin"
code="$(curl --silent --output "$tmp/eicar.json" --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H 'X-Request-ID: dsai-smoke-match-001' \
  --data-binary @"$tmp/eicar.bin" \
  "$SCANNER_URL/scan")"
test "$code" = "422"
python - "$tmp/eicar.json" <<'PY'
import json, sys
p=json.load(open(sys.argv[1], encoding="utf-8"))
assert p["clean"] is False and p["engine"] == "yara" and p["requestId"] == "dsai-smoke-match-001"
match = next((rule for rule in p["rules"] if rule.get("rule") == "DSAI_EICAR_Test_Signature"), None)
assert match is not None
assert match["author"] == "DSAI Engineering"
assert match["sourceUrl"].startswith("https://github.com/")
assert match["license"]
print("PASS: EICAR test signature rejected with rule source and license attribution")
PY

invalid_token="wrong-token"
auth_header_name="Authorization"
auth_header_value="Bearer $invalid_token"
code="$(curl --silent --output /dev/null --write-out '%{http_code}' \
  -H "$auth_header_name: $auth_header_value" -H 'Content-Type: application/octet-stream' \
  --data-binary @"$tmp/clean.bin" "$SCANNER_URL/scan")"
test "$code" = "401"
echo "PASS: invalid bearer token rejected"

dd if=/dev/zero of="$tmp/oversize.bin" bs=1048576 count=10 status=none
printf 'x' >> "$tmp/oversize.bin"
code="$(curl --silent --output /dev/null --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' --data-binary @"$tmp/oversize.bin" \
  "$SCANNER_URL/scan")"
test "$code" = "413"
echo "PASS: 10 MiB upload limit enforced"
