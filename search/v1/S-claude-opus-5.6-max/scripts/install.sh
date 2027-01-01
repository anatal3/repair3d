#!/usr/bin/env bash
# Installs Peyda from the unpacked bundle. No network, no root, no apt.
#
#   ./install.sh            install, or update while keeping your database
#
# Everything goes to ~/.local/share/peyda, plus a command and a menu entry.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR="${PEYDA_HOME:-$HOME/.local/share/peyda}"
BIN="${PEYDA_BIN:-$HOME/.local/bin}"
fail() { echo "Not installed: $*" >&2; exit 1; }

[ "$(uname -sm)" = "Linux x86_64" ] || fail "this bundle is for x86-64 Linux"
have="$(ldd --version | head -1 | grep -oE '[0-9]+\.[0-9]+$')"
need="$(cat "$HERE/GLIBC")"
[ "$(printf '%s\n%s\n' "$need" "$have" | sort -V | head -1)" = "$need" ] ||
  echo "Warning: built with glibc $need, this system has $have. If the browser check below fails, rebuild the bundle on this laptop."

echo "Checking the bundle…"
(cd "$HERE" && sha256sum --quiet -c SHA256SUMS) || fail "files are damaged; copy the bundle again"

if [ -x "$HOME_DIR/peyda" ]; then "$HOME_DIR/peyda" stop || true; fi
mkdir -p "$HOME_DIR" "$BIN"
for part in runtime web engine docs; do
  rm -rf "${HOME_DIR:?}/$part.new"
  cp -a "$HERE/$part" "$HOME_DIR/$part.new"
  rm -rf "${HOME_DIR:?}/$part"
  mv "$HOME_DIR/$part.new" "$HOME_DIR/$part"
done
cp "$HERE/peyda" "$HOME_DIR/peyda"
ln -sf "$HOME_DIR/peyda" "$BIN/peyda"

echo "Preparing the initial database…"
PEYDA_HOME="$HOME_DIR" "$HOME_DIR/peyda" init

if PEYDA_HOME="$HOME_DIR" "$HOME_DIR/peyda" browser-check; then
  echo "Browser check: fine"
else
  echo "Browser check FAILED. Peyda still works, but its last attempt at opening difficult sites is missing."
fi

if PEYDA_HOME="$HOME_DIR" "$HOME_DIR/peyda" start-check; then
  echo "Start check: fine"
else
  fail "the program was copied but does not start; see $HOME_DIR/web.log and $HOME_DIR/engine.log"
fi

mkdir -p "$HOME/.local/share/applications"
cat >"$HOME/.local/share/applications/peyda.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=پیدا
Name[en]=Peyda
Comment=جست‌وجو در سایت‌هایی که هنگام قطعی باز می‌شوند
Exec=$HOME_DIR/peyda
Icon=system-search
Terminal=true
Categories=Network;
EOF

echo
echo "Installed. Start it with:  peyda"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "(open a new terminal first, or run $HOME_DIR/peyda)" ;; esac
