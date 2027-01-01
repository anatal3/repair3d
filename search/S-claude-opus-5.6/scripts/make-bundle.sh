#!/usr/bin/env bash
# Run BEFORE the shutdown, on a connected x86_64 machine with the SAME Ubuntu
# release as the laptop (e.g. a 24.04 live USB or VM). Produces
# intranet-search-bundle.tar which installs with no network at all.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$PWD/intranet-search-bundle}"
NODE_VERSION=v22.23.1
export NEXT_TELEMETRY_DISABLED=1
[ "$(uname -m)" = x86_64 ] || { echo "x86_64 only"; exit 1; }
. /etc/os-release
mkdir -p "$OUT"/{debs,app}

echo "== tools needed on this build machine"
sudo apt-get update
sudo apt-get install -y curl unzip apt-utils python3 python3-pip xz-utils

echo "== Node.js"
curl -fL -o "$OUT/node.tar.xz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-x64.tar.xz"
curl -fL "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt" | grep "linux-x64.tar.xz" | awk -v f="$OUT/node.tar.xz" '{print $1"  "f}' | sha256sum -c -
mkdir -p "$OUT/.node" && tar -xJf "$OUT/node.tar.xz" -C "$OUT/.node" --strip-components=1
export PATH="$OUT/.node/bin:$PATH"

echo "== application, npm packages, production build"
tar -C "$SRC" --exclude=node_modules --exclude=.next --exclude=vendor --exclude=data/cache --exclude=.env -cf - . | tar -C "$OUT/app" -xf -
cd "$OUT/app"
npm ci
DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npm run build

echo "== initial database and dictionary"
mkdir -p vendor/bin vendor/browsers
pip3 install --target vendor/python pyahocorasick
python3 tools/build_dictionary.py
npx tsx scripts/build-seed.ts

echo "== ProjectDiscovery binaries (checksum verified)"
for pair in httpx:1.13.1 dnsx:1.3.1 katana:1.9.0; do
  name=${pair%:*}; ver=${pair#*:}; zip="${name}_${ver}_linux_amd64.zip"
  base="https://github.com/projectdiscovery/$name/releases/download/v$ver"
  curl -fL -o "/tmp/$zip" "$base/$zip"
  sums="${name}_${ver}_checksums.txt"; [ "$name" = katana ] && sums="katana-${ver}-checksums.txt"
  sum=$(curl -fL "$base/$sums" | grep " $zip\$" | awk '{print $1}')
  echo "$sum  /tmp/$zip" | sha256sum -c -
  unzip -o "/tmp/$zip" "$name" -d vendor/bin
done

echo "== headless Chromium"
PLAYWRIGHT_BROWSERS_PATH="$PWD/vendor/browsers" npx playwright-core install chromium

echo "== Ubuntu packages (a small local apt repository)"
wanted="postgresql python3 libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libcups2 libdrm2 libgbm1
  libasound2 libglib2.0-0 libdbus-1-3 libx11-6 libxcb1 libxext6 libxcomposite1 libxdamage1 libxfixes3 libxrandr2
  libxkbcommon0 libpango-1.0-0 libcairo2 fonts-noto-core fonts-liberation"
packages=""
for p in $wanted; do
  # Ubuntu 24.04 renamed several libraries with a t64 suffix.
  if apt-cache show "${p}t64" >/dev/null 2>&1; then p="${p}t64"; fi
  packages="$packages $p"
done
echo "$packages" > "$OUT/packages.txt"
# Full dependency closure, so nothing is missing on a fresh laptop.
closure=$(apt-cache depends --recurse --no-recommends --no-suggests --no-conflicts --no-breaks --no-replaces --no-enhances \
  $packages | grep '^[a-z0-9]' | sort -u)
cd "$OUT/debs"
for p in $closure; do apt-get download "$p" 2>/dev/null || echo "skip virtual package $p"; done
apt-ftparchive packages . > Packages

cp "$SRC/scripts/install.sh" "$OUT/install.sh"
chmod +x "$OUT/install.sh"
echo "$VERSION_ID" > "$OUT/ubuntu-version"
rm -rf "$OUT/.node"
tar -C "$(dirname "$OUT")" -cf "$OUT.tar" "$(basename "$OUT")"
sha256sum "$OUT.tar" | tee "$OUT.tar.sha256"
echo "Done: $OUT.tar"
