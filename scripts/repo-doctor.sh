#!/usr/bin/env bash
# Read-only repo preflight; never modifies anything.
# Exit: 0 healthy, 1 problems found, 2 setup error.
set -uo pipefail
command -v git >/dev/null || { echo "git missing" >&2; exit 2; }
top="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "not in a git repo" >&2; exit 2; }
cd "$top" || exit 2
problems=0
problem() { echo "PROBLEM: $*"; problems=$((problems + 1)); }

git fetch origin main -q 2>/dev/null || echo "warn: could not fetch origin/main"
branch="$(git rev-parse --abbrev-ref HEAD)"
counts="$(git rev-list --left-right --count origin/main...HEAD 2>/dev/null || echo '? ?')"
read -r behind ahead <<<"$counts"
echo "root=$top branch=$branch behind_origin_main=$behind ahead=$ahead"
[[ "$behind" =~ ^[0-9]+$ ]] && (( behind > 0 )) && problem "branch is $behind commit(s) behind origin/main"

# Any supabase/ directory other than the root one means a nested copy of the project.
while IFS= read -r d; do
  [[ "$d" == "./supabase" ]] && continue
  parent="${d%/supabase}"; parent="${parent#./}"
  tracked="$(git ls-files -- "$parent" | wc -l | tr -d ' ')"
  ignored=no; git check-ignore -q -- "$parent" 2>/dev/null && ignored=yes
  has_git=no; [[ -e "$parent/.git" ]] && has_git=yes
  problem "nested supabase dir ./$parent/supabase (tracked_files=$tracked ignored=$ignored own_git=$has_git)"
done < <(find . \( -name node_modules -o -name .git \) -prune -o -type d -name supabase -print 2>/dev/null)

if [[ -d dsai/supabase/migrations ]]; then
  only_nested="$(comm -13 <(ls supabase/migrations | sort) <(ls dsai/supabase/migrations | sort) | wc -l | tr -d ' ')"
  echo "migrations only in nested copy: $only_nested (must be 0 before removing it)"
fi

[[ -n "$(git status --porcelain -- supabase/migrations)" ]] && problem "uncommitted changes under supabase/migrations"

(( problems == 0 )) && echo "OK: no problems found" || echo "$problems problem(s) found"
(( problems == 0 ))
