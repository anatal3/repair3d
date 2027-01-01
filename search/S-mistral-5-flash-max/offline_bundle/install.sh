#!/usr/bin/env bash
# Trusted, connected-preparation bundle -> isolated Ubuntu installation.
# This script deliberately contains no curl/wget/apt/go/playwright-install path.
set -euo pipefail
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$ROOT"
sha256sum -c offline_bundle/SHA256SUMS
rm -rf var/python
python3 -m pip install --no-index --find-links="$ROOT/offline_bundle/wheels" --target "$ROOT/var/python" -r "$ROOT/engine/requirements.txt"
export PYTHONPATH="$ROOT/var/python${PYTHONPATH:+:$PYTHONPATH}"
export JOSTAR_PD_BIN_DIR="$ROOT/offline_bundle/bin"
export DOMESTIC_DNS_RESOLVERS="${DOMESTIC_DNS_RESOLVERS:-127.0.0.53}"
if [[ ! -f offline_bundle/dictionary.automaton ]]; then
  python3 engine/engine.py --db "$ROOT/var/jostar.sqlite3" --automaton "$ROOT/offline_bundle/dictionary.automaton" init
else
  python3 engine/engine.py --db "$ROOT/var/jostar.sqlite3" --automaton "$ROOT/offline_bundle/dictionary.automaton" report >/dev/null
fi
if [[ -n "${JOSTAR_BROWSER_PATH:-}" ]]; then
  echo "Headless browser: $JOSTAR_BROWSER_PATH"
else
  echo "WARNING: no Chromium executable was provisioned; HTTP retries remain authoritative and headless attempts will be reported unavailable."
fi
echo "Offline installation complete. Start Next.js bound to 127.0.0.1 only."
