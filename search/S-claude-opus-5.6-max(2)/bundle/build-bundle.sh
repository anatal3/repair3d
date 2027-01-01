#!/usr/bin/env bash
# Run this ONCE, BEFORE a shutdown, on a connected x86-64 Ubuntu of the same
# release as the laptop. It downloads everything and writes one archive:
#
#   bundle/build-bundle.sh [output folder]      ->  roozaneh-offline.tar.xz
#
# Copy that file to the laptop and run install.sh from it; the laptop needs no
# network at all.
#   --refresh-seed   also rebuild the site database and the dictionary from the
#                    public lists (needs about 300 MB of downloads)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/bundle/versions.env"
REFRESH=0; OUT=$ROOT/dist
for arg in "$@"; do [ "$arg" = --refresh-seed ] && REFRESH=1 || OUT=$arg; done
STAGE=$OUT/roozaneh; CACHE=$OUT/cache
[ "$(uname -m)" = x86_64 ] || { echo "Only x86-64 is supported."; exit 1; }
for tool in curl unzip tar xz sha256sum; do command -v $tool >/dev/null || { echo "Missing: $tool"; exit 1; }; done
rm -rf "$STAGE"; mkdir -p "$STAGE"/{app,runtime/bin} "$CACHE"

get() {  # url file sha256
  [ -f "$CACHE/$2" ] || curl -fL --retry 5 -o "$CACHE/$2" "$1"
  echo "$3  $CACHE/$2" | sha256sum -c --quiet || { rm -f "$CACHE/$2"; echo "Checksum mismatch: $2"; exit 1; }
}
listed() { curl -fsSL "$1" | awk -v f="$2" '$2 == f || $2 == "*" f {print $1; exit}'; }

echo "== Node"
node=node-v$NODE_VERSION-linux-x64.tar.xz; base=https://nodejs.org/dist/v$NODE_VERSION
get "$base/$node" "$node" "$(listed "$base/SHASUMS256.txt" "$node")"
mkdir -p "$STAGE/runtime/node"; tar -xJf "$CACHE/$node" -C "$STAGE/runtime/node" --strip-components=1

echo "== The app"
export PATH="$STAGE/runtime/node/bin:$PATH" NEXT_TELEMETRY_DISABLED=1
( cd "$ROOT" && npm ci --no-audit --no-fund && ROOZANEH_BUNDLE=1 npx next build )
cp -r "$ROOT/.next/standalone/." "$STAGE/app/"
mkdir -p "$STAGE/app/.next"; cp -r "$ROOT/.next/static" "$STAGE/app/.next/"
# npm and headers are only needed to build
rm -rf "$STAGE"/runtime/node/{include,share,lib/node_modules} "$STAGE"/runtime/node/bin/{npm,npx,corepack}

echo "== Python, httpx, dnsx, katana"
py=cpython-$PYTHON_VERSION+$PYTHON_TAG-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz
base=https://github.com/astral-sh/python-build-standalone/releases/download/$PYTHON_TAG
get "$base/$py" "$py" "$(listed "$base/SHA256SUMS" "$py")"
tar -xzf "$CACHE/$py" -C "$STAGE/runtime"
while read -r tool version sums; do
  file=${tool}_${version}_linux_amd64.zip; base=https://github.com/projectdiscovery/$tool/releases/download/v$version
  get "$base/$file" "$file" "$(listed "$base/$sums" "$file")"
  unzip -oq "$CACHE/$file" "$tool" -d "$STAGE/runtime/bin"
done <<EOF
httpx $HTTPX_VERSION httpx_${HTTPX_VERSION}_checksums.txt
dnsx $DNSX_VERSION dnsx_${DNSX_VERSION}_checksums.txt
katana $KATANA_VERSION katana-${KATANA_VERSION}-checksums.txt
EOF

echo "== Python packages and Chromium"
PY=$STAGE/runtime/python/bin/python3
"$PY" -m pip install -q --disable-pip-version-check --require-hashes --only-binary :all: -r "$ROOT/engine/requirements.lock"
PLAYWRIGHT_BROWSERS_PATH=$STAGE/runtime/browsers "$PY" -m playwright install --only-shell chromium

echo "== Engine and documents"
if [ $REFRESH = 1 ]; then
  echo "== Site database and dictionary"
  "$ROOT/bundle/fetch-inputs.sh" "$CACHE/inputs"
  "$PY" "$ROOT/tools/build_seed.py" --work "$CACHE/inputs"
  "$PY" "$ROOT/tools/build_dictionary.py" --work "$CACHE/inputs"
fi
rm -rf "$STAGE/app/engine" "$STAGE/app/.env" "$STAGE/app/dist"; cp -r "$ROOT/engine" "$STAGE/app/engine"
find "$STAGE/app/engine" -name __pycache__ -prune -exec rm -rf {} +
cp -r "$ROOT/docs" "$STAGE/docs"
cp "$ROOT/bundle/install.sh" "$ROOT/bundle/uninstall.sh" "$ROOT/README.md" "$STAGE/"

echo "== System libraries Chromium needs (.deb files for $(. /etc/os-release; echo "$PRETTY_NAME"))"
mkdir -p "$STAGE/debs"
shell=$(ls "$STAGE"/runtime/browsers/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)
if ldd "$shell" | grep -q 'not found'; then
  echo "This machine lacks some of them; installing them here first (sudo) to learn their package names"
  sudo env PLAYWRIGHT_BROWSERS_PATH="$STAGE/runtime/browsers" "$PY" -m playwright install-deps chromium
fi
# Playwright lists nothing when this machine is already complete, so ask the binary itself.
needed=$(ldd "$shell" | awk '$3 ~ "^/" {print $3}' | xargs -n1 realpath | xargs -n1 basename | sort -u |
  while read -r lib; do dpkg -S "*/$lib" 2>/dev/null | cut -d: -f1 || true; done | sort -u)
[ -n "$needed" ] || { echo "Could not tell which packages Chromium needs"; exit 1; }
echo "$needed" > "$STAGE/debs/needed.txt"
all=$(apt-cache depends --recurse --no-recommends --no-suggests --no-conflicts --no-breaks --no-replaces --no-enhances $needed | grep -E '^[a-z0-9]' | sed 's/:.*//' | sort -u)
( cd "$STAGE/debs"
  for p in $all; do apt-get download -qq "$p" 2>/dev/null || true; done     # purely virtual names have no file
  if command -v apt-ftparchive >/dev/null; then apt-ftparchive packages . > Packages 2>/dev/null
  elif command -v dpkg-scanpackages >/dev/null; then dpkg-scanpackages . > Packages 2>/dev/null
  else echo "Install apt-utils to index the .deb files"; exit 1; fi )
echo "$(ls "$STAGE"/debs/*.deb | wc -l) packages for: $(echo $needed)"

echo "== Packing"
( cd "$STAGE" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS )
tar -C "$OUT" -I 'xz -T0 -6' -cf "$OUT/roozaneh-offline.tar.xz" roozaneh
( cd "$OUT" && sha256sum roozaneh-offline.tar.xz | tee roozaneh-offline.tar.xz.sha256 )
du -h "$OUT/roozaneh-offline.tar.xz"
