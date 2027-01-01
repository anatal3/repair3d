#!/usr/bin/env bash
# Offline installation on the target Ubuntu machine.
# This script contains no curl / wget / apt / pip-index / "playwright install" / go install path.
set -euo pipefail
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$ROOT"

echo "[1/6] verifying bundle integrity (SHA-256)"
sha256sum --quiet -c offline_bundle/SHA256SUMS

PYV="$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
case "$PYV" in
  3.10|3.11|3.12|3.13) ;;
  *) echo "Python $PYV is not covered by the bundled wheels (CPython 3.10-3.13, x86_64)."; exit 1 ;;
esac
echo "[2/6] Python packages for CPython $PYV, from the wheelhouse only"
if python3 -m pip --version >/dev/null 2>&1; then PIP=(python3 -m pip); else PIP=(python3 "$(ls offline_bundle/wheels/pip-*.whl | head -1)/pip"); fi
rm -rf var/python
"${PIP[@]}" install --quiet --disable-pip-version-check --no-index --find-links="$ROOT/offline_bundle/wheels" --target "$ROOT/var/python" -r engine/requirements.txt

echo "[3/6] Node.js runtime"
if command -v node >/dev/null 2>&1 && [ "$(node -p 'Number(process.versions.node.split(".")[0])')" -ge 20 ]; then
  echo "  system Node $(node --version) is used"
else
  mkdir -p var/node
  tar -xJf offline_bundle/node/node-*-linux-x64.tar.xz -C var/node --strip-components=1
  echo "  bundled Node extracted to var/node (start.sh puts it on PATH)"
fi

echo "[4/6] ProjectDiscovery tools"
for tool in httpx dnsx katana; do
  if "offline_bundle/bin/$tool" -version -duc >/dev/null 2>&1; then echo "  $tool runs"; else echo "  WARNING: $tool does not run here; the engine will use its reported fallback"; fi
done

echo "[5/6] headless browser"
SHELL_BIN="$(ls offline_bundle/browsers/chromium_headless_shell-*/chrome-linux/headless_shell 2>/dev/null | head -1 || true)"
if [ -z "$SHELL_BIN" ]; then
  echo "  not bundled"
else
  MISSING="$(ldd "$SHELL_BIN" | awk '/not found/{print $1}' | tr '\n' ' ')"
  if [ -z "$MISSING" ]; then
    echo "  runnable"
  else
    echo "  WARNING: cannot run, missing system libraries: $MISSING"
    echo "  Ubuntu packages (collect the .deb files BEFORE the shutdown): libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0"
    echo "  libatspi2.0-0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libasound2 (libasound2t64 on 24.04)"
    echo "  Without it only the headless step is skipped (and reported); every HTTP retry still runs."
  fi
fi

echo "[6/6] tag automaton and local index"
PYTHONPATH="$ROOT/var/python" python3 engine/engine.py init

cat <<'NOTE'

Done. Still required on this machine and NOT in this bundle (collect before the shutdown):
  * a local PostgreSQL server (it stores only the settings); DATABASE_URL in .env must point to it
  * node_modules/ and .next/ of this project: copy the whole project directory as built

Start with:  bash offline_bundle/start.sh      (binds to 127.0.0.1 only)
NOTE
