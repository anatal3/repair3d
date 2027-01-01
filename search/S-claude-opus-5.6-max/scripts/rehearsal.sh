#!/usr/bin/env bash
# See Peyda work before a shutdown, without breaking its rule of never running online.
#
#   sudo scripts/rehearsal.sh BUNDLE-FOLDER [SECONDS]
#
# Creates a network that has no way out and a fake Iranian network inside it,
# installs the bundle there into a temporary folder, and runs it unmodified: real
# connectivity check, real resolver addresses, the real list of sites. Your own
# data and your own network are not touched. Everything is deleted afterwards.
set -euo pipefail

BUNDLE="$(readlink -f "${1:?which bundle folder? (the unpacked peyda-offline)}")"
SECONDS_TO_RUN="${2:-90}"
[ "$(id -u)" = 0 ] || { echo "needs sudo, only to create the isolated network" >&2; exit 1; }
WHO="${SUDO_USER:-root}"
export PYTHONDONTWRITEBYTECODE=1 # leave no root-owned files in the bundle folder

if [ -z "${PEYDA_INSIDE:-}" ]; then
  exec env PEYDA_INSIDE=1 unshare --net --mount-proc --pid --fork "$0" "$BUNDLE" "$SECONDS_TO_RUN"
fi

# From here on, this script is alone in a network that only contains itself.
ip link set lo up
ip addr add 185.143.232.1/24 dev lo
PY="$BUNDLE/runtime/python/bin/python3"
for server in $(cd "$BUNDLE/engine" && "$PY" -c 'from peyda import config; print(*config.DOMESTIC_RESOLVERS)'); do
  ip addr add "$server/32" dev lo
done
TEMP="$(mktemp -d /tmp/peyda-rehearsal-XXXX)"
chown "$WHO" "$TEMP"
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$TEMP"' EXIT
as_user() { sudo -u "$WHO" env HOME="$TEMP" PATH=/usr/bin:/bin "$@"; }

echo "== Installing without any network"
as_user "$BUNDLE/install.sh"

echo "== Starting the fake network, then Peyda"
(cd "$BUNDLE/engine" && exec "$PY" -W ignore -m tests.fake_iran) &
sleep 2
as_user env PEYDA_NO_OPEN=1 "$TEMP/.local/bin/peyda" &
ask() { # ask PATH [JSON-TO-SEND]
  "$PY" -c 'import sys, urllib.request as u
body = sys.argv[2].encode() if len(sys.argv) > 2 else None
print(u.build_opener(u.ProxyHandler({})).open("http://127.0.0.1:7716/api/engine" + sys.argv[1], body, 60).read().decode())' "$@"
}
show() { ask "$1" | "$PY" -c "import json, sys; d = json.load(sys.stdin); $2"; }

for _ in $(seq 60); do
  if show /status 'sys.exit(d["gate"]["state"] != "shutdown")' 2>/dev/null; then break; fi
  sleep 1
done
show /status 'print("connectivity check says:", d["gate"]["state"], "| foreign hosts that answered:", len(d["gate"]["foreign_ok"]), "| domestic:", len(d["gate"]["domestic_ok"]))'

echo "== Searching for pytorch"
started=$(date +%s)
ask /jobs '{"term":"pytorch"}' >/dev/null
for _ in $(seq "$SECONDS_TO_RUN"); do
  if show '/search?q=pytorch' 'sys.exit(0 if d["found"]["pages"] else 1)'; then break; fi
  sleep 1
done
echo "   first page after $(($(date +%s) - started)) seconds"
sleep 4 # the folder it links to is next in line
show '/search?q=pytorch' '
print("found on", d["found"]["sites"], "site(s) after reading", d["scanned"]["pages"], "pages")
[print("  ", p["url"]) for s in d["results"] for p in s["pages"]]'

left=$((SECONDS_TO_RUN - ($(date +%s) - started)))
if [ "$left" -gt 0 ]; then echo "== Letting it check sites for $left more seconds"; sleep "$left"; fi
show /status 'print("sites checked:", d["sites"] - d["counts"]["unverified"], d["counts"], "| pages read:", d["pages"])'
echo "== Problems in the logs"
grep -hE 'Traceback|Error|verify:|jobs:|gate:|sources:' "$TEMP"/.local/share/peyda/*.log | sort | uniq -c | head -20 || echo "none"
(cd "$BUNDLE/engine" && "$PY" -W ignore -m tests.check_rehearsal "$TEMP/.local/share/peyda/peyda.db")
