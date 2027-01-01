#!/usr/bin/env bash
# Downloads the pinned engine runtime (Python, packages, dnsx, httpx, katana,
# Chromium) into a folder and checks every SHA-256.
#
#   bundle/fetch-runtime.sh [runtime folder] [download cache]
#
# Used by build-bundle.sh, and by a source checkout that has no runtime yet.
# The offline bundle does not contain this file: an installed copy never
# downloads anything.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
source "$ROOT/bundle/versions.env"
RT=${1:-${ROOZANEH_RUNTIME:-${ROOZANEH_HOME:-$HOME/.local/share/roozaneh}/runtime}}
CACHE=${2:-$RT/.downloads}
mkdir -p "$RT/bin" "$CACHE"
exec 9>"$RT/.lock"
flock -n 9 || { echo "another download is already running"; exit 0; }
[ -e "$RT/.complete" ] && exit 0

get() {  # url file sha256
  [ -f "$CACHE/$2" ] || curl -fsSL --retry 5 -o "$CACHE/$2" "$1"
  echo "$3  $CACHE/$2" | sha256sum -c --quiet || { rm -f "$CACHE/$2"; echo "Checksum mismatch: $2"; exit 1; }
}
listed() { curl -fsSL --retry 5 "$1" | awk -v f="$2" '($2 == f || $2 == "*" f) && !seen {print $1; seen = 1}'; }

echo "== Python and its packages"
PY=$RT/python/bin/python3
if [ ! -x "$PY" ]; then
  py=cpython-$PYTHON_VERSION+$PYTHON_TAG-x86_64-unknown-linux-gnu-install_only_stripped.tar.gz
  base=https://github.com/astral-sh/python-build-standalone/releases/download/$PYTHON_TAG
  get "$base/$py" "$py" "$(listed "$base/SHA256SUMS" "$py")"
  tar -xzf "$CACHE/$py" -C "$RT"
fi
"$PY" -m pip install -q --disable-pip-version-check --no-warn-script-location --require-hashes --only-binary :all: \
  -r "$ROOT/engine/requirements.lock"
touch "$RT/.engine-ok"      # enough for the shutdown detector; the tools follow

echo "== dnsx, httpx, katana"
while read -r tool version sums; do
  [ -x "$RT/bin/$tool" ] && continue
  file=${tool}_${version}_linux_amd64.zip; base=https://github.com/projectdiscovery/$tool/releases/download/v$version
  get "$base/$file" "$file" "$(listed "$base/$sums" "$file")"
  unzip -oq "$CACHE/$file" "$tool" -d "$RT/bin"
done <<EOF
httpx $HTTPX_VERSION httpx_${HTTPX_VERSION}_checksums.txt
dnsx $DNSX_VERSION dnsx_${DNSX_VERSION}_checksums.txt
katana $KATANA_VERSION katana-${KATANA_VERSION}-checksums.txt
EOF

echo "== Chromium"
PLAYWRIGHT_BROWSERS_PATH=$RT/browsers "$PY" -m playwright install --only-shell chromium >/dev/null
rm -rf "$RT/.downloads"
touch "$RT/.complete"
echo "runtime ready in $RT"
