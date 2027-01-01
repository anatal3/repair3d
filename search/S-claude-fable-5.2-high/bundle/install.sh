#!/usr/bin/env bash
# Installs Roozaneh from the unpacked offline bundle. Uses no network.
#   ./install.sh [--port 3737] [--no-service]
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PORT=3737; SERVICE=1
while [ $# -gt 0 ]; do case $1 in --port) PORT=$2; shift 2;; --no-service) SERVICE=0; shift;; *) echo "Unknown option $1"; exit 1;; esac; done
HOME_DIR=${ROOZANEH_HOME:-$HOME/.local/share/roozaneh}
[ "$(id -u)" != 0 ] || { echo "Run this as your normal user, not root."; exit 1; }

echo "Checking the bundle..."
( cd "$HERE" && sha256sum -c --quiet SHA256SUMS ) || { echo "Some files are damaged. Copy the bundle again."; exit 1; }

echo "Installing into $HOME_DIR"
systemctl --user stop roozaneh 2>/dev/null || true
mkdir -p "$HOME_DIR"
for part in app runtime docs; do
  rm -rf "$HOME_DIR/$part.new"; cp -r "$HERE/$part" "$HOME_DIR/$part.new"
  rm -rf "$HOME_DIR/$part"; mv "$HOME_DIR/$part.new" "$HOME_DIR/$part"
done   # data/ (your database and decisions) is never touched
cp "$HERE/uninstall.sh" "$HOME_DIR/"

shell=$(ls "$HOME_DIR"/runtime/browsers/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)
if ldd "$shell" | grep -q 'not found'; then
  echo "Chromium needs a few system libraries; installing them from the bundle (sudo):"
  ldd "$shell" | awk '/not found/ {print "  " $1}'
  list=$(mktemp); repo=/tmp/roozaneh-debs; rm -rf $repo; cp -r "$HERE/debs" $repo; chmod -R a+rX $repo
  echo "deb [trusted=yes] file:$repo ./" > "$list"; chmod a+r "$list"
  only=(-o "Dir::Etc::sourcelist=$list" -o "Dir::Etc::sourceparts=-" -o "APT::Get::List-Cleanup=0")
  sudo apt-get "${only[@]}" update -qq
  sudo apt-get "${only[@]}" install -y --no-install-recommends $(cat "$HERE/debs/needed.txt") ||
    echo "Could not install them. Everything works except the headless-browser step."
  rm -rf $repo "$list"
fi

# Ubuntu 23.10+ forbids unprivileged user namespaces, which Chromium's sandbox needs.
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = 1 ]; then
  echo "Allowing the bundled Chromium to use its sandbox (sudo, one AppArmor profile):"
  sudo tee /etc/apparmor.d/roozaneh-chromium >/dev/null <<EOF || true
abi <abi/4.0>,
include <tunables/global>
profile roozaneh-chromium "$HOME_DIR/runtime/browsers/**/chrome-headless-shell" flags=(unconfined) {
  userns,
}
EOF
  sudo apparmor_parser -r /etc/apparmor.d/roozaneh-chromium || echo "Skipped; Chromium will run without its sandbox."
fi

cat > "$HOME_DIR/run.sh" <<EOF
#!/usr/bin/env bash
export ROOZANEH_HOME="$HOME_DIR" ROOZANEH_ENGINE="$HOME_DIR/app/engine" NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
export HOSTNAME=127.0.0.1 PORT=$PORT    # reachable from this laptop only
export ROOZANEH_STRICT_HOST=1           # and only under its own name (see src/proxy.ts)
cd "$HOME_DIR/app" && exec "$HOME_DIR/runtime/node/bin/node" --no-warnings server.js
EOF
chmod +x "$HOME_DIR/run.sh"

if [ $SERVICE = 1 ]; then
  mkdir -p ~/.config/systemd/user ~/.local/share/applications
  cat > ~/.config/systemd/user/roozaneh.service <<EOF
[Unit]
Description=Roozaneh, search during an internet shutdown

[Service]
ExecStart="$HOME_DIR/run.sh"
Restart=always
RestartSec=3
Nice=5

[Install]
WantedBy=default.target
EOF
  cat > ~/.local/share/applications/roozaneh.desktop <<EOF
[Desktop Entry]
Type=Application
Name=روزنه
Comment=جستجو هنگام قطعی اینترنت
Exec=xdg-open http://localhost:$PORT
Icon=system-search
Categories=Network;
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now roozaneh
  echo "Done. Open http://localhost:$PORT or «روزنه» in the applications menu."
else
  echo "Done. Start it with: $HOME_DIR/run.sh   then open http://localhost:$PORT"
fi
