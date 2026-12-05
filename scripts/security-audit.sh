#!/usr/bin/env bash
# Fails on any FAIL finding; WARN only annotates. Needs AUDIT_DATABASE_URL (read-only role) and psql.
set -euo pipefail
: "${AUDIT_DATABASE_URL:?AUDIT_DATABASE_URL is not set}"
command -v psql >/dev/null || { echo "psql not found" >&2; exit 2; }
sql="supabase/tests/security_audit.sql"
[[ -f "$sql" ]] || { echo "missing $sql" >&2; exit 2; }
out="$(psql "$AUDIT_DATABASE_URL" -X -q -A -t -F $'\t' -v ON_ERROR_STOP=1 -f "$sql")"
fails=0
while IFS=$'\t' read -r sev code obj; do
  [[ -z "${sev:-}" ]] && continue
  if [[ "$sev" == "FAIL" ]]; then echo "::error title=$code::$obj"; fails=$((fails+1))
  else echo "::warning title=$code::$obj"; fi
done <<< "$out"
(( fails > 0 )) && { echo "security audit: $fails failing finding(s)" >&2; exit 1; }
echo "security audit: no failing findings"
