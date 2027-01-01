#!/bin/bash
# Bundles old-v1, pristine new-v2 (from git HEAD) and the working (fixed) v2 for Node.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mk() { # name srcdir
  cat > "$ROOT/audit/build/entry-$1.ts" <<EOT
export * as draft from "$2/core/draft";
export * as scene from "$2/core/scene";
export * as audit from "$2/core/audit";
export * as fields from "$2/core/fields";
export * as format from "$2/core/format";
export * as seam from "$2/core/seam";
export * as bezier from "$2/core/bezier";
export * as pdf from "$2/export/pdf";
export * as svg from "$2/export/svg";
export * as outline from "$2/export/outline";
EOT
  "$ROOT/node_modules/.bin/esbuild" "$ROOT/audit/build/entry-$1.ts" --bundle --format=esm --platform=node --log-level=warning --outfile="$ROOT/audit/build/$1.mjs"
}
mk v1 "$ROOT/repair3d/olgoo/metric-pattern-maker-custom-print-old-v1/src"
mk v2orig "/tmp/orig/olgoo/metric-pattern-maker-custom-print-new-v2/src"
mk final "$ROOT/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src"
