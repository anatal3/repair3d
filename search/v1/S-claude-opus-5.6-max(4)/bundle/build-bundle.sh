#!/usr/bin/env bash
# Makes the offline bundle. Run once while the internet works, on any x86-64 Linux
# with node 22, npm, python3 and curl:
#   bundle/build-bundle.sh            use the site lists stored in this project
#   bundle/build-bundle.sh --refresh  download the public site lists again first
# Your own sites can go into data/seed/my-sources.txt (one per line; add the word
# "directory" after the address of a page that is itself a list of links).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
export NEXT_TELEMETRY_DISABLED=1

if [ "${1:-}" = "--refresh" ] || [ -f data/seed/my-sources.txt ]; then
  lists=$root/offline-bundle/lists
  mkdir -p "$lists"
  raw=https://raw.githubusercontent.com
  curl -fsSL -o "$lists/bootmortis-domains.txt" https://github.com/bootmortis/iran-hosted-domains/releases/latest/download/domains.txt
  curl -fsSL -o "$lists/chocolate4u-ir.txt" $raw/Chocolate4U/Iran-v2ray-rules/release/ir.txt
  curl -fsSL -o "$lists/mirrors_list.yaml" $raw/MiravaOrg/Mirava/main/mirrors_list.yaml
  for name in sites tags; do curl -fsSL -o "$lists/$name.json" "$raw/Ali-F-Harandi/awesome-iran/main/data/$name.json"; done
  python3 tools/build_seed.py --src "$lists"
fi

bundle/fetch-runtime.sh
[ -d node_modules ] || npm ci --no-audit --no-fund
ROZANEH_STANDALONE=1 npm run build

name=rozaneh-offline-$(date +%Y%m%d)
stage=$root/offline-bundle/$name
rm -rf "$stage"
mkdir -p "$stage/app"
cp -r .next/standalone/. "$stage/app/"
# Next's file tracing may leave parts of these folders behind; they are copied whole below.
for extra in .env .data .runtime .shots data offline-bundle engine tools bundle docs src README.md; do rm -rf "${stage:?}/app/$extra"; done
mkdir -p "$stage/app/.next"
cp -r .next/static "$stage/app/.next/static"
[ -d public ] && cp -r public "$stage/app/public"
cp -r .runtime "$stage/app/.runtime"
mkdir -p "$stage/app/engine"
cp -r engine/rozaneh engine/tests "$stage/app/engine/"
cp -r data "$stage/app/data"
rm -f "$stage/app/data/seed/my-sources.txt"
find "$stage/app/engine" -name __pycache__ -prune -exec rm -rf {} +
cp bundle/install.sh bundle/rozaneh "$stage/"
cp -r docs README.md "$stage/" 2>/dev/null || true
chmod +x "$stage/install.sh" "$stage/rozaneh"

# Libraries that Chromium needs. Ubuntu Desktop already has them; the packages
# are added only when this machine runs Ubuntu, for the same Ubuntu release.
if grep -q '^ID=ubuntu' /etc/os-release && command -v apt-get >/dev/null; then
  . /etc/os-release
  mkdir -p "$stage/debs-$VERSION_ID"
  (cd "$stage/debs-$VERSION_ID" && for lib in libnss3 libnspr4 libatk1.0-0t64 libatk1.0-0 libatk-bridge2.0-0t64 libatk-bridge2.0-0 \
    libdbus-1-3 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 libasound2; do
    apt-get download "$lib" >/dev/null 2>&1 || true; done)
fi

for needed in server.js .next/static .runtime/bin/httpx .runtime/bin/dnsx .runtime/bin/katana .runtime/node/bin/node \
  .runtime/python/bin/python3 .runtime/browsers/chromium engine/rozaneh/engine.py data/seed/seed.tsv.gz data/dictionary/terms.tsv.gz; do
  [ -e "$stage/app/$needed" ] || { echo "missing in bundle: $needed" >&2; exit 1; }
done
# The packaged server must really answer before it is worth copying to a USB stick.
smoke=$(mktemp -d)
env -u DATABASE_URL ROZANEH_HOME="$stage/app" ROZANEH_DATA="$smoke/data" XDG_RUNTIME_DIR="$smoke" HOSTNAME=127.0.0.1 PORT=7199 \
  NODE_ENV=production PYTHONDONTWRITEBYTECODE=1 "$stage/app/.runtime/node/bin/node" "$stage/app/server.js" >"$smoke/log" 2>&1 &
server=$!
answer=""
for _ in $(seq 1 60); do
  answer=$(curl -s --noproxy '*' "http://127.0.0.1:7199/api/engine?path=/status" || true)
  case $answer in *'"phase": "ready"'*) break ;; esac
  sleep 1
done
kill $server 2>/dev/null || true
case $answer in
  *'"phase": "ready"'*) echo "smoke test passed" ;;
  *) echo "the packaged app does not answer:" >&2; tail -20 "$smoke/log" >&2; exit 1 ;;
esac
rm -rf "$smoke"

(cd "$stage" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum >SHA256SUMS)
tar -C offline-bundle -czf "offline-bundle/$name.tar.gz" "$name"
rm -rf "$stage"
ls -lh "offline-bundle/$name.tar.gz"
echo "Copy this file to the laptop, then: tar xzf $name.tar.gz && $name/install.sh"
