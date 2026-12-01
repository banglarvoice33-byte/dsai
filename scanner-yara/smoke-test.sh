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

# Launch concurrent real scans; one must be admitted and the rest must be rejected as busy.
for i in 1 2 3 4; do
  curl --silent --output "$tmp/busy-$i.json" --write-out '%{http_code}' \
    -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
    -H 'Content-Type: application/octet-stream' -H "X-Request-ID: dsai-smoke-busy-$i" \
    --data-binary @"$tmp/large.bin" "$SCANNER_URL/scan" > "$tmp/busy-$i.status" &
done
wait
python - "$tmp" <<'PY'
import glob, json, os, sys
root = sys.argv[1]
codes = [open(path, encoding="utf-8").read().strip() for path in glob.glob(os.path.join(root, "busy-*.status"))]
assert "200" in codes and "429" in codes, codes
for index in range(1, 5):
    path = os.path.join(root, f"busy-{index}.json")
    payload = json.load(open(path, encoding="utf-8"))
    if payload.get("requestId") != f"dsai-smoke-busy-{index}":
        raise AssertionError("busy request ID mismatch")
    if payload.get("error") == "scanner_busy":
        assert payload.get("retryable") is True
    else:
        assert payload.get("clean") is True and payload.get("verdict") == "no_match"
print("PASS: concurrent scans return a single clean verdict and retryable 429 busy responses")
PY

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
  -H 'X-Request-ID: dsai-smoke-auth-001' --data-binary @"$tmp/clean.bin" "$SCANNER_URL/scan")"
test "$code" = "401"
echo "PASS: invalid bearer token rejected"

dd if=/dev/zero of="$tmp/oversize.bin" bs=1048576 count=10 status=none
printf 'x' >> "$tmp/oversize.bin"
code="$(curl --silent --output /dev/null --write-out '%{http_code}' \
  -H "Authorization: Bearer $MALWARE_SCANNER_API_KEY" \
  -H 'Content-Type: application/octet-stream' -H 'X-Request-ID: dsai-smoke-oversize-001' \
  --data-binary @"$tmp/oversize.bin" \
  "$SCANNER_URL/scan")"
test "$code" = "413"
echo "PASS: 10 MiB upload limit enforced"
