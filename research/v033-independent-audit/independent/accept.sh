#!/bin/bash
# Run from a fresh, detached worktree. Write new evidence outside that tree.
set -euo pipefail
kit=$(cd "$(dirname "$0")" && pwd)
tree=$(cd "$1" && pwd)
out=$(realpath -m "$2")
revision=4a563b0f880d04b0443ddbb35d60ca769618b6e7
test "$(git -C "$tree" rev-parse HEAD)" = "$revision"
test -z "$(git -C "$tree" status --porcelain)"
if test -e "$out"; then echo "Use a new evidence directory" >&2; exit 2; fi
mkdir -p "$out/parity-replay"
cd "$tree"
npm ci
python "$kit/archive_check.py" "$tree" --extract "$tree/dist" >"$out/package-checks.json"
python "$kit/provenance.py" "$tree" "$revision" "$out/build.json"
npm test >"$out/unit.log"
python "$kit/audit.py" "$tree" "$revision" "$out/model"
python "$kit/fixture96.py" "$tree" "$out/large96-save.json"
AUDIT_FINAL_PARITY=1 PRESENTATION_UNDER_TEST=classic python "$kit/browser_suite.py" "$tree" "$out/parity-replay" >"$out/parity-replay/local.log"
for engine in webkit chromium; do
  node "$kit/presentation.mjs" "$revision" "$engine" "$out"
  node "$kit/rescue-browser.mjs" "$revision" "$engine" "$out/model/occupied-save.json" "$out"
done
for engine in webkit chromium; do
  BENCH_SAMPLE_MS=3000 python "$kit/bench.py" "$tree" "$revision" "$engine" matrix "$out"
done
for repeat in 1 2; do
  BENCH_CASE=96-3 BENCH_SAMPLE_MS=9000 python "$kit/bench.py" "$tree" "$revision" webkit matrix "$out/high-repeat-$repeat"
done
AUDIT_WAKE=1 BENCH_CASE=96-2 BENCH_SAMPLE_MS=3000 python "$kit/bench.py" "$tree" "$revision" webkit matrix "$out/wake"
BENCH_MINUTES=3 BENCH_MODES=v2 python "$kit/bench.py" "$tree" "$revision" webkit soak "$out/paired-v2"
