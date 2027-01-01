#!/usr/bin/env bash
# Starts the engine and the web app, both reachable from this computer only.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
export PYTHONPATH="$PWD/var/python" PYTHONWARNINGS=ignore NEXT_TELEMETRY_DISABLED=1 JOSTAR_ROOT="$PWD"
"${JOSTAR_PYTHON:-python3}" engine/daemon.py >> var/engine.log 2>&1 &
ENGINE=$!
trap 'kill $ENGINE 2>/dev/null || true' EXIT
echo "http://localhost:${PORT:-3000}"
var/node/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "${PORT:-3000}"
