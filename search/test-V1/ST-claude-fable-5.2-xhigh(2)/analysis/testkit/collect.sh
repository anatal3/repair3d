#!/bin/bash
# Copy the mock-network log of the latest run of every implementation next to its result file, then aggregate.
KIT="$(cd "$(dirname "$0")" && pwd)"
for f in "$KIT"/results/S-*.json; do
  b=$(basename "$f" .json); case "$b" in *mocknet*|*engine-only*|*default-config*|*no-pd*) continue;; esac
  latest=$(ls -dt "${RUN_ROOT:-/tmp/run}/$b".[0-9]* 2>/dev/null | head -1)
  [ -n "$latest" ] && [ -f "$latest/mocknet.json" ] && cp "$latest/mocknet.json" "$KIT/results/$b.mocknet.json"
done
python3 "$KIT/aggregate.py"
