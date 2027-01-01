#!/usr/bin/env bash
# Offline installer for Ubuntu (x86-64). Needs no internet and no root.
#   ./install.sh             install or upgrade; your database is kept
#   ./install.sh --uninstall remove the program (add --data to remove the database too)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
base=${XDG_DATA_HOME:-$HOME/.local/share}/rozaneh
bin=$HOME/.local/bin
apps=${XDG_DATA_HOME:-$HOME/.local/share}/applications

stop() { if [ -f "$base/rozaneh.pid" ]; then kill "$(cat "$base/rozaneh.pid")" 2>/dev/null || true; rm -f "$base/rozaneh.pid"; sleep 1; fi; }

if [ "${1:-}" = "--uninstall" ]; then
  stop
  rm -rf "$base/app" "$bin/rozaneh" "$apps/rozaneh.desktop"
  [ "${2:-}" = "--data" ] && rm -rf "$base"
  echo "Removed."
  exit 0
fi

[ "$(uname -m)" = "x86_64" ] || { echo "This bundle is for x86-64 only." >&2; exit 1; }
echo "Checking files..."
(cd "$here" && sha256sum -c --quiet SHA256SUMS) || { echo "The bundle is damaged; copy it again." >&2; exit 1; }

stop
mkdir -p "$base/data" "$bin" "$apps"
chmod 700 "$base/data"
echo "Copying the program..."
rm -rf "$base/app.new"
cp -r "$here/app" "$base/app.new"
rm -rf "$base/app"
mv "$base/app.new" "$base/app"
install -m 755 "$here/rozaneh" "$bin/rozaneh"
cat >"$apps/rozaneh.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=روزنه
Comment=جست‌وجو در سایت‌هایی که هنگام قطعی باز می‌شوند
Exec=$bin/rozaneh open
Icon=system-search
Terminal=false
Categories=Network;
EOF

browser=$(find "$base/app/.runtime/browsers" -name chrome-headless-shell -type f | head -1)
missing=$(ldd "$browser" 2>/dev/null | awk '/not found/ {print $1}' | sort -u || true)
if [ -n "$missing" ]; then
  echo
  echo "The last-resort browser check needs system libraries that are missing:"
  echo "$missing"
  release=$(. /etc/os-release && echo "$VERSION_ID")
  if [ -d "$here/debs-$release" ]; then
    echo "They are in this bundle. Install them with:"
    echo "  sudo dpkg -i $here/debs-$release/*.deb"
  else
    echo "Everything else works without them."
  fi
fi

# Ubuntu 23.10 and later block Chromium's sandbox for programs outside /opt or /usr
# unless an AppArmor profile allows it. Optional: without it the check still works.
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = 1 ]; then
  profile=$base/rozaneh-chromium
  cat >"$profile" <<EOF
abi <abi/4.0>,
include <tunables/global>
profile rozaneh-chromium $browser flags=(unconfined) {
  userns,
}
EOF
  echo
  echo "Optional, for a safer browser check (needs root once):"
  echo "  sudo cp $profile /etc/apparmor.d/ && sudo apparmor_parser -r /etc/apparmor.d/rozaneh-chromium"
fi

echo
echo "Installed. Start it with:  $bin/rozaneh open"
echo "or open «روزنه» from the applications menu."
