#!/usr/bin/env bash
# Run in an already isolated checkout of the maintainer-designated revision.
set -u
set -o pipefail
audit_dir=$(cd "$(dirname "$0")" && pwd)
tree=$(realpath "${1:?provide a clean integration worktree}")
revision=${2:?provide the released full integration SHA}
out=$(realpath -m "${3:?provide a new evidence directory}")
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || exit 2
[[ "$(git -C "$tree" rev-parse HEAD)" = "$revision" ]] || exit 2
[[ -z "$(git -C "$tree" status --porcelain)" ]] || { echo "Use a separate clean worktree"; exit 2; }
[[ ! -e "$out" ]] || { echo "Use a new evidence directory"; exit 2; }
mkdir -p "$out" || exit 2
cd "$tree" || exit 2
npm ci >"$out/install.log" 2>&1 || exit 2
npm run build >"$out/build.log" 2>&1 || exit 2
python "$audit_dir/provenance.py" "$tree" "$revision" "$out/build.json" || exit 2
failed=0
run() {
  local name=$1
  shift
  "$@" >"$out/$name-run.log" 2>&1
  local rc=$?
  echo "$name $rc" | tee -a "$out/exit-codes.txt"
  if ((rc!=0)); then failed=1; fi
}
run unit npm test
run model python "$audit_dir/audit.py" "$tree" "$revision" "$out/model"
export BENCH_SAMPLE_MS=3000
for engine in webkit chromium; do
  run "matrix-$engine" python "$audit_dir/bench.py" "$tree" "$revision" "$engine" matrix "$out"
done
for engine in webkit chromium; do
  run "presentation-$engine" node "$audit_dir/presentation.mjs" "$revision" "$engine" "$out"
  run "rescue-$engine" node "$audit_dir/rescue-browser.mjs" "$revision" "$engine" "$out/model/occupied-save.json" "$out"
done
for repeat in 1 2; do
  run "webkit-96-high-$repeat" env BENCH_CASE=96-3 BENCH_SAMPLE_MS=9000 python "$audit_dir/bench.py" "$tree" "$revision" webkit matrix "$out/high-repeat-$repeat"
done
for mode in v2 classic; do
  run "webkit-paired-$mode" env BENCH_MODES="$mode" BENCH_MINUTES=3 python "$audit_dir/bench.py" "$tree" "$revision" webkit soak "$out/paired-$mode"
done
run webkit-long15 env BENCH_MODES=v2 BENCH_MINUTES=15 python "$audit_dir/bench.py" "$tree" "$revision" webkit soak "$out/long15"
mkdir -p "$out/ci-local-replay" "$out/ci-explicit-v2"
run ci-local-replay env AUDIT_CI_REPLAY=1 PRESENTATION_UNDER_TEST=v2 python "$audit_dir/browser_suite.py" "$tree" "$out/ci-local-replay"
run ci-explicit-v2 env AUDIT_CI_REPLAY=1 AUDIT_FORCE_MODE=v2 PRESENTATION_UNDER_TEST=v2 python "$audit_dir/browser_suite.py" "$tree" "$out/ci-explicit-v2"
run browser-suite python "$audit_dir/browser_suite.py" "$tree" "$out"
run paired python "$audit_dir/perf_tables.py" "$audit_dir/evidence/reference" "$out" --candidate "$out"
exit "$failed"
