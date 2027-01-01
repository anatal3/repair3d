#!/usr/bin/env bash
# Builds the offline bundle. Run this BEFORE the shutdown, on any x86-64 Linux
# machine with internet, git, curl, unzip, Node.js 22+ and npm.
#
#   bundle/make-bundle.sh            uses the packaged site list
#   bundle/make-bundle.sh --refresh  downloads the newest site lists first
#
# Result: dist/rozaneh-offline.tar.gz. Copy it to the laptop and run install.sh.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
dist="$root/dist"
cache="${ROZANEH_CACHE:-$dist/cache}"
work="$(mktemp -d)"
stage="$work/rozaneh"
trap 'rm -rf "$work"' EXIT
mkdir -p "$dist" "$cache" "$stage/runtime/bin" "$stage/app"

say() { printf '\n== %s\n' "$1"; }

# name  sha256  address      (pinned: the same bundle can be rebuilt later)
fetch() {
  local file="$cache/$1"
  if [ ! -f "$file" ] || ! echo "$2  $file" | sha256sum --check --quiet - 2>/dev/null; then
    curl --fail --location --silent --show-error --retry 3 --output "$file.part" "$3"
    echo "$2  $file.part" | sha256sum --check --quiet - || { echo "Checksum mismatch: $3" >&2; exit 1; }
    mv "$file.part" "$file"
  fi
}

say "Tools"
while read -r name sum address; do
  case "$name" in ''|\#*) continue ;; esac
  fetch "$name" "$sum" "$address"
done < "$root/bundle/pins.txt"
for tool in httpx dnsx katana; do
  unzip -o -q "$cache/$tool.zip" "$tool" -d "$stage/runtime/bin"
done
tar xzf "$cache/python.tar.gz" -C "$stage/runtime"
tar xJf "$cache/node.tar.xz" -C "$work"
mkdir -p "$stage/runtime/node/bin"
cp "$work"/node-v*/bin/node "$stage/runtime/node/bin/"
cp "$work"/node-v*/LICENSE "$stage/runtime/node/"

say "Python packages"
python="$stage/runtime/python/bin/python3"
"$python" -m pip install --quiet --disable-pip-version-check --only-binary=:all: \
  --cache-dir "$cache/pip" --requirement "$root/engine/requirements.txt"

say "Chromium"
PLAYWRIGHT_BROWSERS_PATH="$cache/chromium" "$python" -m playwright install --only-shell chromium >/dev/null
shell="$(find "$cache/chromium" -type f -name chrome-headless-shell | sort | tail -1)"
cp -r "$(dirname "$shell")" "$stage/runtime/chromium"
# Copies of the libraries Chromium needs, used only if the laptop lacks them.
mkdir -p "$stage/runtime/lib"
ldd "$shell" | awk '$3 ~ /^\// {print $3}' \
  | grep -vE '/(libc|libm|libdl|librt|libpthread|libgcc_s|libstdc\+\+|ld-linux[^/]*)\.so' \
  | xargs -r cp -L -t "$stage/runtime/lib"
if ldd "$shell" | grep -q 'not found'; then
  echo "Note: this machine lacks some Chromium libraries, so they are not in the bundle:" >&2
  ldd "$shell" | grep 'not found' >&2
fi

if [ "${1:-}" = "--refresh" ]; then
  say "Newest site lists"
  "$python" -m pip install --quiet --disable-pip-version-check --cache-dir "$cache/pip" --target "$work/build" pyyaml
  PYTHONPATH="$work/build" "$python" -W ignore "$root/engine/tools/build_seed.py" --cache "$work/lists"
fi

say "Web interface"
mkdir -p "$work/web"
tar -C "$root" --exclude=./node_modules --exclude=./.next --exclude=./dist --exclude=./.env -cf - . | tar -C "$work/web" -xf -
(
  cd "$work/web"
  export NEXT_TELEMETRY_DISABLED=1 ROZANEH_BUNDLE=1
  npm ci --no-audit --no-fund --silent
  npm run build --silent >"$work/build.log" 2>&1 || { tail -40 "$work/build.log" >&2; exit 1; }
)
cp -r "$work/web/.next/standalone" "$stage/app/web"
cp -r "$work/web/.next/static" "$stage/app/web/.next/static"
rm -rf "$stage/app/web/engine" "$stage/app/web/bundle" "$stage/app/web/docs"

say "Packing"
tar -C "$root" --exclude=__pycache__ -cf - engine docs README.md | tar -C "$stage/app" -xf -
cp "$root/bundle/install.sh" "$root/bundle/rozaneh" "$root/bundle/apparmor-rozaneh" "$stage/"
find "$stage" -name __pycache__ -type d -prune -exec rm -rf {} +
(cd "$stage" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
tar -C "$work" -czf "$dist/rozaneh-offline.tar.gz" rozaneh
(cd "$dist" && sha256sum rozaneh-offline.tar.gz | tee rozaneh-offline.tar.gz.sha256)
du -h "$dist/rozaneh-offline.tar.gz"
