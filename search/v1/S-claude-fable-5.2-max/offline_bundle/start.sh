#!/usr/bin/env bash
# Start the already-built app, bound to localhost only.
# Never run "next dev" or "next build" on the shutdown machine: those are the
# commands that may contact telemetry / version endpoints. The build ships with the project.
set -euo pipefail
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$ROOT"
if [ -x var/node/bin/node ]; then export PATH="$ROOT/var/node/bin:$PATH"; fi
export NEXT_TELEMETRY_DISABLED=1
export NODE_ENV=production
exec node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "${PORT:-3000}"
