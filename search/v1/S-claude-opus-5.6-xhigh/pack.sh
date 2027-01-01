#!/usr/bin/env bash
# Run on a connected machine before the shutdown: makes dist/jostar-offline.tar.gz to copy to the laptop.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
export NEXT_TELEMETRY_DISABLED=1
npm run build
find offline_bundle -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > offline_bundle/SHA256SUMS
S=dist/stage/jostar; rm -rf dist; mkdir -p "$S"
cp -r engine offline_bundle docs README.md package.json package-lock.json next.config.ts .env install.sh start.sh "$S"/
cp -r node_modules "$S"/ && (cd "$S" && npm prune --omit=dev --offline --no-audit --no-fund --silent)
mkdir "$S/.next" && (cd .next && tar -cf - --exclude=./cache --exclude=./dev .) | tar -xf - -C "$S/.next"
rm -rf "$S/engine/__pycache__"
tar -czf dist/jostar-offline.tar.gz -C dist/stage jostar && rm -rf dist/stage
sha256sum dist/jostar-offline.tar.gz | tee dist/jostar-offline.tar.gz.sha256; du -h dist/jostar-offline.tar.gz
