#!/usr/bin/env bash
# Builds the offline bundle. RUN THIS BEFORE A SHUTDOWN, on x86-64 Linux with internet.
#
#   scripts/build-bundle.sh [--keep-lists] [--refresh-dictionary]
#
# Best run on the laptop that will use it: the bundle then matches its system
# libraries exactly. Needs only bash, curl, tar and python3. The result installs
# without any network, without root and without apt.
set -euo pipefail

NODE_VERSION=22.23.4
PYTHON_VERSION=3.12.16
PYTHON_RELEASE=20261215
HTTPX=1.13.1
DNSX=1.3.1
KATANA=1.9.0

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${PEYDA_BUILD_DIR:-$HOME/.cache/peyda-bundle}"
CACHE="$WORK/downloads"
STAGE="$WORK/peyda-offline"
OUT="${PEYDA_OUT:-$ROOT/..}/peyda-offline-$(date +%Y%m%d).tar.gz"
LISTS=1
DICTIONARY=0
for option in "$@"; do
  case "$option" in
    --keep-lists) LISTS=0 ;;
    --refresh-dictionary) DICTIONARY=1 ;;
    *) echo "unknown option: $option" >&2; exit 2 ;;
  esac
done
[ "$(uname -sm)" = "Linux x86_64" ] || { echo "x86-64 Linux only" >&2; exit 1; }
export NEXT_TELEMETRY_DISABLED=1 PIP_DISABLE_PIP_VERSION_CHECK=1

say() { printf '\n== %s\n' "$*"; }
get() { # get FILE URL
  [ -s "$CACHE/$1" ] || curl -fL --retry 5 --retry-delay 3 -sS -o "$CACHE/$1.part" "$2"
  [ -s "$CACHE/$1" ] || mv "$CACHE/$1.part" "$CACHE/$1"
}
verify() { # verify FILE SUMS-FILE NAME-IN-SUMS
  local want have
  want="$(awk -v n="$3" '$2 == n || $2 == "*" n {print $1; exit}' "$CACHE/$2")"
  have="$(sha256sum "$CACHE/$1" | cut -d' ' -f1)"
  [ -n "$want" ] && [ "$want" = "$have" ] || { echo "checksum mismatch: $1" >&2; rm -f "$CACHE/$1"; exit 1; }
}

mkdir -p "$CACHE"
rm -rf "$STAGE"
mkdir -p "$STAGE/runtime/bin" "$STAGE/runtime/lib"

say "Python $PYTHON_VERSION"
name="cpython-$PYTHON_VERSION+$PYTHON_RELEASE-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz"
base="https://github.com/astral-sh/python-build-standalone/releases/download/$PYTHON_RELEASE"
get python.tar.gz "$base/${name/+/%2B}"
get python.sums "$base/SHA256SUMS"
verify python.tar.gz python.sums "$name"
tar xzf "$CACHE/python.tar.gz" -C "$STAGE/runtime"
PY="$STAGE/runtime/python/bin/python3"

say "Python packages"
"$PY" -m pip install -q --no-warn-script-location -r "$ROOT/engine/requirements.txt"

say "dnsx, httpx, katana"
for item in "httpx $HTTPX" "dnsx $DNSX" "katana $KATANA"; do
  read -r tool version <<<"$item"
  file="${tool}_${version}_linux_amd64.zip"
  base="https://github.com/projectdiscovery/$tool/releases/download/v$version"
  get "$file" "$base/$file"
  sums="${tool}_${version}_checksums.txt"
  if [ "$tool" = katana ]; then sums="katana-$version-checksums.txt"; fi
  get "$tool.sums" "$base/$sums"
  verify "$file" "$tool.sums" "$file"
  "$PY" -c "import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extract(sys.argv[2], sys.argv[3])" \
    "$CACHE/$file" "$tool" "$STAGE/runtime/bin"
  chmod +x "$STAGE/runtime/bin/$tool"
done

say "Chromium"
PLAYWRIGHT_BROWSERS_PATH="$STAGE/runtime/browsers" "$PY" -m playwright install chromium-headless-shell >/dev/null
rm -rf "$STAGE"/runtime/browsers/ffmpeg-*
shell="$(find "$STAGE/runtime/browsers" -type f -name chrome-headless-shell | head -1)"
if ldd "$shell" | grep -q 'not found'; then
  echo "This machine lacks libraries Chromium needs. Install them once, then run this script again:" >&2
  echo "  sudo $PY -m playwright install-deps chromium-headless-shell" >&2
  exit 1
fi
# Carry Chromium's libraries, but never glibc itself: mixing two glibc versions crashes.
ldd "$shell" | awk '$3 ~ /^\// {print $3}' | grep -vE '/(libc|libm|libdl|librt|libpthread|libresolv|ld-linux[^/]*)\.so' |
  xargs -I{} cp -L {} "$STAGE/runtime/lib/"
nss="$(dirname "$(ldd "$shell" | awk '/libnss3/ {print $3}')")"
for extra in libsoftokn3.so libfreebl3.so libfreeblpriv3.so libnssckbi.so; do # opened by name at run time
  for folder in "$nss" "$nss/nss"; do
    if [ -e "$folder/$extra" ]; then cp -L "$folder/$extra" "$STAGE/runtime/lib/"; fi
  done
done

if [ "$LISTS$DICTIONARY" != 00 ]; then
  say "Public lists"
  extra=(pyyaml)
  if [ "$DICTIONARY" = 1 ]; then extra+=(pyarrow); fi
  "$PY" -m pip install -q --upgrade --target "$WORK/build-only" "${extra[@]}"
  rm -rf "$WORK/lists"
  if [ "$LISTS" = 1 ]; then
    PYTHONPATH="$WORK/build-only" "$PY" -W ignore "$ROOT/engine/tools/build_seed.py" --cache "$WORK/lists"
  fi
  if [ "$DICTIONARY" = 1 ]; then
    PYTHONPATH="$WORK/build-only" "$PY" "$ROOT/engine/tools/build_dictionary.py" --cache "$WORK/lists"
  fi
fi

say "Interface (Node $NODE_VERSION)"
file="node-v$NODE_VERSION-linux-x64.tar.xz"
get "$file" "https://nodejs.org/dist/v$NODE_VERSION/$file"
get node.sums "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
verify "$file" node.sums "$file"
rm -rf "$WORK/node" "$WORK/web-src"
mkdir -p "$WORK/node" "$WORK/web-src" "$STAGE/web"
tar xJf "$CACHE/$file" -C "$WORK/node" --strip-components=1
cp "$WORK/node/bin/node" "$STAGE/runtime/bin/node"
# Anchored: an unanchored "engine" would also drop src/app/api/engine.
tar -C "$ROOT" --anchored --exclude=./node_modules --exclude=./.next --exclude=./.git --exclude=./engine --exclude=./.qa \
  --exclude='./.env*' -cf - . |
  tar -C "$WORK/web-src" -xf -
(
  cd "$WORK/web-src"
  export PATH="$WORK/node/bin:$PATH" PEYDA_BUNDLE=1
  npm ci --no-audit --no-fund --loglevel=error
  npm run build >"$WORK/web-build.log" 2>&1 || { tail -40 "$WORK/web-build.log" >&2; exit 1; }
)
cp -a "$WORK/web-src/.next/standalone/." "$STAGE/web/"
cp -a "$WORK/web-src/.next/static" "$STAGE/web/.next/static"
rm -f "$STAGE"/web/.env*
[ -d "$STAGE/web/.next/server/app/api/engine" ] || { echo "the interface was built without its engine route" >&2; exit 1; }

say "Packing"
tar -C "$ROOT" --exclude='__pycache__' -cf - engine | tar -C "$STAGE" -xf -
cp "$ROOT/scripts/install.sh" "$ROOT/scripts/peyda" "$ROOT/README.md" "$STAGE/"
cp -r "$ROOT/docs" "$STAGE/docs"
chmod +x "$STAGE/install.sh" "$STAGE/peyda"
find "$STAGE" -name '__pycache__' -type d -prune -exec rm -rf {} +
ldd --version | head -1 | grep -oE '[0-9]+\.[0-9]+$' >"$STAGE/GLIBC"
(cd "$STAGE" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum >SHA256SUMS)
tar -C "$WORK" -czf "$OUT" peyda-offline
say "Done: $OUT ($(du -h "$OUT" | cut -f1))"
echo "Copy it to the laptop, then:  tar xzf $(basename "$OUT") && peyda-offline/install.sh"
