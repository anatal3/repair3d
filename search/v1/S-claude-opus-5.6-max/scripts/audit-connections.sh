#!/usr/bin/env bash
# Lists every address the program really connects to, by tracing system calls.
# It trusts nothing the program says about itself.
#
#   scripts/audit-connections.sh tests        all acceptance tests; anything but loopback is a failure
#   scripts/audit-connections.sh live 60      the real engine for 60 seconds, exactly as installed
#
# Needs strace (sudo apt-get install strace).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -d "$ROOT/engine" ] || ROOT="${PEYDA_HOME:-$HOME/.local/share/peyda}"
RUNTIME="${PEYDA_RUNTIME:-$HOME/.local/share/peyda/runtime}"
PY="$RUNTIME/python/bin/python3"
TRACE="$(mktemp)"
trap 'rm -f "$TRACE"' EXIT
command -v strace >/dev/null || { echo "strace is not installed" >&2; exit 2; }

cd "$ROOT/engine"
export PYTHONPATH="$PWD" PLAYWRIGHT_BROWSERS_PATH="$RUNTIME/browsers"
run() { strace -f -qq -yy -s 0 -e trace=connect,sendto,sendmsg,sendmmsg,write -o "$TRACE" "$@"; }

case "${1:-tests}" in
  tests) run "$PY" -W ignore -m unittest ${2:-tests.test_acceptance} || echo "(some tests failed; the list below is still complete)" ;;
  live) run timeout "${2:-60}" "$PY" -W ignore -m peyda serve --port "${PORT:-7799}" || true ;;
  *) echo "usage: $0 tests | live SECONDS" >&2; exit 2 ;;
esac

"$PY" - "$TRACE" "${1:-tests}" <<'PYTHON'
import collections, ipaddress, re, sys

CALL = re.compile(r"^\d+\s+(connect|sendto|sendmsg|sendmmsg|write)\(\d+<(TCP|UDP)(?:v6)?:\[(.*?)\]>")
GIVEN = re.compile(r'sin6?_port=htons\((\d+)\).*?"([0-9a-fA-F.:]+)"')  # address passed to the call
BOUND = re.compile(r"->\[?([0-9a-fA-F.:]+?)\]?:(\d+)$")  # address the socket is already tied to
sent, prepared, local = collections.Counter(), collections.Counter(), 0
for line in open(sys.argv[1], errors="replace"):
    call = CALL.match(line)
    if not call:
        continue
    name, kind, socket = call.groups()
    given, bound = GIVEN.search(line), BOUND.search(socket)
    if given:
        address, port = given[2], given[1]
    elif bound:
        address, port = bound[1], bound[2]
    else:
        continue
    if ipaddress.ip_address(address.removeprefix("::ffff:")).is_loopback or int(ipaddress.ip_address(address)) == 0:
        local += 1
    elif name == "connect" and kind == "UDP":  # asks the kernel for a route; no packet exists yet
        prepared[(address, port)] += 1
    else:
        sent[(address, port, kind)] += 1

print(f"\n{local:,} network calls stayed on this computer")
for (address, port), count in prepared.items():
    print(f"  prepared, nothing sent: {address} port {port} (UDP) x{count}")
for (address, port, kind), count in sent.most_common():
    print(f"  SENT: {address} port {port} ({kind}) x{count}")
if not sent:
    print("No packet left this computer.")
sys.exit(1 if sent and sys.argv[2] == "tests" else 0)
PYTHON
