#!/bin/bash
# usage: run_one.sh <adapter> <implementation folder name> [result name]
# Runs the shared tests for one implementation inside its own private network namespace.
KIT="$(cd "$(dirname "$0")" && pwd)"
SRC="${IMPL_ROOT:-/tmp/work/search}"
NAME="${3:-$2}"
RUN="${RUN_ROOT:-/tmp/run}/$NAME.$$"          # unique per invocation: runs can never share a mock network log
LOG="${RUN_ROOT:-/tmp/run}/$NAME.log"
# never let two runs of the same implementation share a folder
PAT=$(printf "%s" "run_tests.py $1 $SRC/$2 " | sed "s/[()]/./g")
for pid in $(pgrep -f "$PAT" 2>/dev/null); do kill "$pid" 2>/dev/null; done; sleep 1
rm -rf "$RUN"; mkdir -p "$RUN"
export PDBIN="${PDBIN-/tmp/pdbin}"
export PYTHONPATH="${PYLIBS:-/tmp/pylibs}" PYTHONDONTWRITEBYTECODE=1 KIT_PYLIBS="${PYLIBS:-/tmp/pylibs}" MOCK_SLOW_TTFB="${MOCK_SLOW_TTFB:-12}"
"$KIT/netns.sh" "$RUN" python3 "$KIT/run_tests.py" "$1" "$SRC/$2" "$KIT/results/$NAME.json" > "$LOG" 2>&1
cp "$RUN/mocknet.json" "$KIT/results/$NAME.mocknet.json" 2>/dev/null
