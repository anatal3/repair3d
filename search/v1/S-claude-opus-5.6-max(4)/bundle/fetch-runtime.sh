#!/usr/bin/env bash
# Downloads every runtime part, pinned and checksum-verified, into .runtime/.
# Needs internet: run it before a shutdown (build-bundle.sh calls it for you).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cache=${ROZANEH_CACHE:-$root/offline-bundle/cache}
out=$root/.runtime
mkdir -p "$cache" "$out/bin" "$out/browsers"

pd=https://github.com/projectdiscovery
pbs=https://github.com/astral-sh/python-build-standalone/releases/download/20261215
# name | sha256 | address
# katana publishes no checksum file for this release; its hash was taken from
# the official download on 31 Dec 2026. The other hashes match upstream's lists.
parts="
httpx.zip|04c90929d8b20afec1ba859036beb86277cefa91e48adeff770137c9b37a9866|$pd/httpx/releases/download/v1.13.1/httpx_1.13.1_linux_amd64.zip
dnsx.zip|438b964653056dd51dcfe614b1a16f8bced3cc48a1d27bc07cc6fdf2ef2a9533|$pd/dnsx/releases/download/v1.3.1/dnsx_1.3.1_linux_amd64.zip
katana.zip|143281b738bfc745469447930529c085ac84122cf5c94ed25ed54542f1a8f59f|$pd/katana/releases/download/v1.9.0/katana_1.9.0_linux_amd64.zip
python.tar.gz|482ab7e324d42b0701f9ae88a8a86e9591b84a9a89d69e91d760796474609aad|$pbs/cpython-3.12.16+20261215-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz
node.tar.xz|d97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2|https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz
chromium.zip|5a72bbd73f9031eaca95a604d8e0c2a88286bf35109f2036928ca28c0152a430|https://cdn.playwright.dev/builds/cft/161.0.8219.4/linux64/chrome-headless-shell-linux64.zip
playwright-1.66.1-py3-none-manylinux1_x86_64.whl|e7914239af3b60589b8f6c19ee6fb04a9d65ee094d1be30e7e839f5e71440aa7|pypi:playwright
greenlet-3.5.6-cp312-cp312-manylinux_2_24_x86_64.manylinux_2_28_x86_64.whl|975736b002ed080d124cf81a79cb7e05cb26d6b3f5c7a7b651c0fcce70353aa1|pypi:greenlet
"

stamp=$(echo "$parts" | sha256sum | cut -d' ' -f1)
if [ "$(cat "$out/.complete" 2>/dev/null)" = "$stamp" ]; then echo "runtime is complete"; exit 0; fi

pypi_url() { # package file
  curl -fsSL --retry 3 "https://pypi.org/pypi/$1/json" | tr ',' '\n' | grep -o "https://files.pythonhosted.org[^\"]*/$2" | head -1
}

while IFS='|' read -r name sum url; do
  [ -n "$name" ] || continue
  file=$cache/$name
  if ! { [ -f "$file" ] && echo "$sum  $file" | sha256sum -c --status; }; then
    echo "download $name"
    case $url in pypi:*) url=$(pypi_url "${url#pypi:}" "$name") ;; esac
    curl -fL --retry 3 --progress-bar -o "$file.part" "$url"
    echo "$sum  $file.part" | sha256sum -c --status || { echo "checksum mismatch: $name" >&2; exit 1; }
    mv "$file.part" "$file"
  fi
done <<<"$parts"

echo "unpack"
unzip3() { python3 -c 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$1" "$2"; }
for tool in httpx dnsx katana; do
  unzip3 "$cache/$tool.zip" "$cache/$tool"
  install -m 755 "$cache/$tool/$tool" "$out/bin/$tool"
  cp "$cache/$tool/LICENSE.md" "$out/bin/$tool.LICENSE.md"
done
rm -rf "$out/python" "$out/node" "$out/browsers/chromium"
tar -xzf "$cache/python.tar.gz" -C "$out"
site=$out/python/lib/python3.12/site-packages
for wheel in "$cache"/*.whl "$root"/engine/wheels/*-cp312-*.whl; do unzip3 "$wheel" "$site"; done
chmod +x "$site/playwright/driver/node"
mkdir -p "$out/node/bin"
tar -xJf "$cache/node.tar.xz" -C "$out/node" --strip-components=1 --wildcards '*/bin/node' '*/LICENSE'
unzip3 "$cache/chromium.zip" "$out/browsers/chromium"
find "$out/browsers/chromium" -name chrome-headless-shell -type f -exec chmod +x {} +

"$out/python/bin/python3" -c "import ahocorasick, selectolax, sqlite3, playwright.async_api
c = sqlite3.connect(':memory:'); c.execute('create virtual table t using fts5(x)'); print('python parts ok, sqlite', sqlite3.sqlite_version)"
"$out/node/bin/node" -e "console.log('node ok', process.version)"
echo "$stamp" >"$out/.complete"
du -sh "$out"
