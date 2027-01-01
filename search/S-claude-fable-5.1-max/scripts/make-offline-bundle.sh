#!/usr/bin/env bash
# Build the offline bundle BEFORE the shutdown (needs internet once).
# Result: dist/intranet-search-offline.tar.gz — copy it to the ZBook and run scripts/install-offline.sh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist tools data/seed data/dictionary

echo "[1/5] refresh initial database lists (public GitHub lists)"
curl -fsSL -o data/seed/bootmortis-domains.txt https://github.com/bootmortis/iran-hosted-domains/releases/latest/download/domains.txt
curl -fsSL -o data/seed/chocolate4u-ir.txt https://raw.githubusercontent.com/chocolate4u/Iran-v2ray-rules/release/ir.txt
curl -fsSL -o data/seed/mirava-mirrors_list.yaml https://raw.githubusercontent.com/MiravaOrg/Mirava/main/mirrors_list.yaml

echo "[2/5] external tools (linux amd64) into ./tools — httpx, dnsx, katana (projectdiscovery, MIT)"
for t in httpx dnsx katana; do
  if [ ! -x "tools/$t" ]; then
    url=$(curl -fsSL "https://api.github.com/repos/projectdiscovery/$t/releases/latest" | grep browser_download_url | grep linux_amd64.zip | head -1 | cut -d '"' -f4)
    curl -fsSL -o "tools/$t.zip" "$url" && (cd tools && unzip -o -q "$t.zip" "$t" && rm "$t.zip" && chmod +x "$t")
  fi
done
echo "    headless browser: install the Ubuntu package offline too: apt-get download chromium-browser (or use snap download chromium)"

echo "[3/5] optional dictionary enrichment from Hugging Face (see scripts/enrich-dictionary.mjs)"
node scripts/enrich-dictionary.mjs || echo "    enrichment skipped"

echo "[4/5] production build + prefetched node_modules"
npm ci
npm run build
npm cache verify

echo "[5/5] pack"
tar --exclude='./dist' --exclude='./.git' -czf dist/intranet-search-offline.tar.gz .
echo "done: dist/intranet-search-offline.tar.gz"
