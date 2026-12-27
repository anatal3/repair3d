#!/bin/bash
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src"
sed "s#SRC/#$SRC/#g" "$ROOT/audit/t5_dialog.tsx" > "$ROOT/audit/build/t5.tsx"
"$ROOT/node_modules/.bin/esbuild" "$ROOT/audit/build/t5.tsx" --bundle --format=cjs --platform=node --jsx=automatic --log-level=warning --outfile="$ROOT/audit/build/t5.cjs"
node "$ROOT/audit/build/t5.cjs"
