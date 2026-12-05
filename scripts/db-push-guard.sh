#!/usr/bin/env bash
# Guarded production migration push.
# Usage: EXPECT=1 bash scripts/db-push-guard.sh
# Env:   EXPECT       required; number of migrations you expect to apply
#        ALLOW_BRANCH=1  permit running off main (default: refuse)
#        ALLOW_DIRTY=1   permit uncommitted changes under supabase/
# Exit:  0 ok, 1 guard or verification failure, 2 setup error
set -euo pipefail

die()   { echo "error: $*" >&2; exit 1; }
setup() { echo "setup error: $*" >&2; exit 2; }
strip() { sed -E 's/\x1B\[[0-9;]*[A-Za-z]//g'; }

: "${EXPECT:?set EXPECT to the number of migrations you expect to apply}"
[[ "$EXPECT" =~ ^[0-9]+$ ]] || setup "EXPECT must be a non-negative integer"
for t in git supabase awk sed grep find; do command -v "$t" >/dev/null || setup "missing tool: $t"; done

top="$(git rev-parse --show-toplevel 2>/dev/null)" || setup "not inside a git repository"
[[ "$(pwd -P)" == "$(cd "$top" && pwd -P)" ]] || die "run from the repo root ($top), not $(pwd)"
[[ -d supabase/migrations ]] || setup "supabase/migrations not found"
[[ ! -d dsai/supabase ]] || die "nested copy at ./dsai/supabase; remove it first"

branch="$(git rev-parse --abbrev-ref HEAD)"
git fetch origin main -q 2>/dev/null || die "cannot fetch origin/main"
behind="$(git rev-list --count HEAD..origin/main)"
[[ "$behind" == 0 ]] || die "behind origin/main by $behind commit(s); pull first"
[[ "$branch" == "main" || "${ALLOW_BRANCH:-0}" == 1 ]] || die "on '$branch', not main (ALLOW_BRANCH=1 to override)"
[[ -z "$(git status --porcelain -- supabase/migrations)" || "${ALLOW_DIRTY:-0}" == 1 ]] \
  || die "uncommitted or untracked changes under supabase/"

dry="$(supabase db push --remote --dry-run 2>&1 | strip)" || { echo "$dry" >&2; die "dry run failed"; }
if grep -qi 'up to date' <<<"$dry"; then pending=0
else pending="$(grep -cE '^[[:space:]]*•' <<<"$dry" || true)"; fi
[[ "$pending" == "$EXPECT" ]] || { echo "$dry" >&2; die "pending=$pending but EXPECT=$EXPECT"; }

if (( pending > 0 )); then
  echo "$dry"
  read -r -p "Apply $pending migration(s) to PRODUCTION? Type 'apply': " ans   # fails without a TTY
  [[ "$ans" == "apply" ]] || die "aborted"
  supabase db push --remote
fi

local_n="$(find supabase/migrations -maxdepth 1 -name '*.sql' | wc -l | tr -d ' ')"
list="$(supabase migration list --remote 2>&1 | strip)"
rows="$(awk -F'|' 'NF>=2 {l=$1; r=$2; gsub(/[ `]/,"",l); gsub(/[ `]/,"",r);
        if (l ~ /^[0-9]+$/ || r ~ /^[0-9]+$/) print l ":" r}' <<<"$list")"
rows_n="$(grep -c . <<<"$rows" || true)"
bad="$(awk -F: '$1 != $2' <<<"$rows")"
[[ -z "$bad" ]] || { echo "$bad" >&2; die "local/remote migration mismatch"; }
[[ "$rows_n" == "$local_n" ]] || die "remote rows=$rows_n, local files=$local_n"
echo "OK: $local_n migrations, local and remote in sync"
