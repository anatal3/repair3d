#!/usr/bin/env bash
# Installs Jostar from this folder only. Makes no network connection and needs no root access.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
[ "$(uname -m)" = x86_64 ] || { echo "This bundle is for 64-bit Intel/AMD Linux."; exit 1; }
PY="${JOSTAR_PYTHON:-python3}"
"$PY" -c 'import sys; sys.exit(not (3,10) <= sys.version_info[:2] <= (3,14))' || { echo "Python 3.10 to 3.14 is required."; exit 1; }
echo "1/4 checking files";        sha256sum --quiet -c offline_bundle/SHA256SUMS
echo "2/4 unpacking Node.js";     mkdir -p var/node && tar --no-same-owner -xJf offline_bundle/node/node.tar.xz -C var/node --strip-components=1
echo "3/4 installing Python packages from the bundle"
rm -rf var/python
PYTHONPATH="$(ls "$PWD"/offline_bundle/wheels/pip-*.whl)" "$PY" -m pip install --quiet --no-index --no-cache-dir --disable-pip-version-check --no-warn-script-location \
  --find-links offline_bundle/wheels --target var/python -r engine/requirements.txt
echo "4/4 building the tag index and the initial database"
export PYTHONPATH="$PWD/var/python"
"$PY" -c 'import sys; sys.path.insert(0,"engine"); from tagger import Tagger; print("   tags:", len(Tagger().ready()))'
[ -f var/jostar.sqlite3 ] && echo "   existing database kept" || "$PY" engine/build_db.py | head -2 | tail -1
mkdir -p "$HOME/.local/share/applications"
printf '[Desktop Entry]\nType=Application\nName=Jostar (جُستار)\nExec="%s/start.sh"\nTerminal=true\nCategories=Network;\n' "$PWD" > "$HOME/.local/share/applications/jostar.desktop"
echo "Done. Start with ./start.sh and open http://localhost:3000"
