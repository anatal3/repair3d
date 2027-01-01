#!/usr/bin/env bash
# Acceptance tests in an isolated network. Needs root for the namespace only.
#   sudo engine/tests/run.sh [python] [test names...]
# Every packet that tries to leave is dropped by a dummy interface and recorded.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
installed=${XDG_DATA_HOME:-$(eval echo "~${SUDO_USER:-$USER}")/.local/share}/rozaneh/app/.runtime
if [ -z "${ROZANEH_RUNTIME:-}" ] && [ ! -d "$root/.runtime" ] && [ -d "$installed" ]; then ROZANEH_RUNTIME=$installed; fi
export ROZANEH_RUNTIME=${ROZANEH_RUNTIME:-$root/.runtime}
python=${1:-$ROZANEH_RUNTIME/python/bin/python3}
[ -x "$python" ] || python=$(command -v python3)
report=${ROZANEH_REPORT:-/tmp/rozaneh-acceptance.json}
capture=${ROZANEH_CAPTURE:-/tmp/rozaneh-packets.txt}

shift || true
exec unshare --net bash -c '
  set -e
  ip link set lo up
  ip link add dummy0 type dummy
  ip addr add 10.99.0.2/24 dev dummy0
  ip link set dummy0 up
  ip route add default via 10.99.0.1
  ip neigh add 10.99.0.1 lladdr 02:00:00:00:00:01 dev dummy0
  for host in 77 53; do ip neigh add 10.99.0.$host lladdr 02:00:00:00:00:02 dev dummy0; done
  if command -v tcpdump >/dev/null; then
    tcpdump -i dummy0 -nn -l ip 2>/dev/null >"$3" & dump=$!
    sleep 1
  fi
  status=0
  ROZANEH_REPORT="$2" PYTHONDONTWRITEBYTECODE=1 "$0" "$1" -v "${@:4}" || status=$?
  if [ -n "${dump:-}" ]; then
    sleep 1; kill $dump 2>/dev/null || true
    echo; echo "Outgoing destinations during the tests (all dropped):"
    sed -nE "s/.* > ([0-9.]+)\.([0-9]+): .*/\1 port \2/p" "$3" | sort | uniq -c | sort -rn
  fi
  exit $status
' "$python" "$here/test_acceptance.py" "$report" "$capture" "$@"
