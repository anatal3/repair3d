#!/usr/bin/env bash
# Runs the acceptance tests. When the system allows it, they run in a network
# namespace that has no route to anywhere, so a pass proves nothing outside
# this machine is needed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"

runtime="${ROZANEH_RUNTIME:-}"
for candidate in "$here/../../runtime" "$HOME/.local/share/rozaneh/runtime"; do
  if [ -z "$runtime" ] && [ -d "$candidate/bin" ]; then runtime="$(cd "$candidate" && pwd)"; fi
done
export ROZANEH_RUNTIME="$runtime"
python="${ROZANEH_PYTHON:-$runtime/python/bin/python3}"
[ -x "$python" ] || { echo "Python runtime not found: $python" >&2; exit 2; }

if unshare -rn true 2>/dev/null; then
  exec env ROZANEH_NETNS=1 unshare -rn "$python" "$here/acceptance.py"
fi
echo "Network namespaces are not allowed here; running without isolation." >&2
exec "$python" "$here/acceptance.py"
