#!/usr/bin/env bash
# Reproduce the historical three-minute case; leave logs and the isolated tree for inspection.
set -euo pipefail
kit=$(cd -- "$(dirname -- "$0")" && pwd -P)
repo=$(git -C "$kit" rev-parse --show-toplevel)
scratch=$(mktemp -d)
tree="$scratch/game"
sha=4a563b0f880d04b0443ddbb35d60ca769618b6e7
printf 'Worktree: %s\nResults: %s\n' "$tree" "$scratch/result"
git -C "$repo" worktree add --detach "$tree" "$sha"
(cd "$tree" && npm ci)
if [[ -z "${WEBKIT_BINARY:-}" ]]; then
  (cd "$tree" && npx --no-install playwright install webkit)
fi
WEBKIT_FORCE_COMPLEX_TEXT=1 python3 "$kit/webkit-followup/run.py" "$tree" "$scratch/result" synthetic
