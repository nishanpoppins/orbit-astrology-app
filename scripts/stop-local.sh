#!/usr/bin/env bash
# Stop Orbit local voice services started by start-local.sh.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUN="$ROOT/.orbit-run"
for pidfile in "$RUN"/*.pid; do
  [ -f "$pidfile" ] || continue
  pid="$(cat "$pidfile")"
  if kill "$pid" 2>/dev/null; then echo "stopped $(basename "$pidfile" .pid) (pid $pid)"; fi
  rm -f "$pidfile"
done
echo "Done."
