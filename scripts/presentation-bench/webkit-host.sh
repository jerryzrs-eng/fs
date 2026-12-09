#!/usr/bin/env bash
# GitHub Linux runner only. Record fatal signals and OOM notifications without
# uploading core dumps, browser memory, or environment variables.
set -eu
action=$1
out=$2
mkdir -p "$out"
trace="/sys/kernel/tracing/instances/ridgepost-${GITHUB_RUN_ID}-${GITHUB_JOB}"
if [ "$action" = start ]; then
  date --iso-8601=seconds > "$out/start"
  if sudo mkdir "$trace" 2>/dev/null; then
    sudo tee "$trace/events/signal/signal_generate/filter" >/dev/null <<'FILTER'
sig == 4 || sig == 5 || sig == 6 || sig == 7 || sig == 8 || sig == 9 || sig == 11
FILTER
    echo 1 | sudo tee "$trace/events/signal/signal_generate/enable" >/dev/null
    if sudo test -e "$trace/events/oom/mark_victim/enable"; then
      echo 1 | sudo tee "$trace/events/oom/mark_victim/enable" >/dev/null
    fi
  else
    echo 'Per-job kernel trace unavailable. Retaining the runner journal.' > "$out/trace-unavailable.txt"
  fi
elif [ "$action" = finish ]; then
  if sudo test -d "$trace"; then
    echo 0 | sudo tee "$trace/tracing_on" >/dev/null
    sudo cat "$trace/trace" > "$out/kernel-signals.txt"
    sudo rmdir "$trace"
  fi
  sudo journalctl -k --since "$(cat "$out/start")" --no-pager |
    awk 'BEGIN{IGNORECASE=1} /segfault|trap |out of memory|killed process|oom.kill|core.dump|page.fault/' > "$out/kernel-faults.txt"
  cat /sys/fs/cgroup/memory.events > "$out/memory-events.txt" || true
else
  exit 2
fi
