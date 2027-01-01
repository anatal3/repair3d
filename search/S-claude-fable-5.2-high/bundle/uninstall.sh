#!/usr/bin/env bash
# Removes the program. Your database stays unless you add --purge.
set -euo pipefail
HOME_DIR=${ROOZANEH_HOME:-$HOME/.local/share/roozaneh}
systemctl --user disable --now roozaneh 2>/dev/null || true
rm -f ~/.config/systemd/user/roozaneh.service ~/.local/share/applications/roozaneh.desktop
rm -rf "$HOME_DIR/app" "$HOME_DIR/runtime" "$HOME_DIR/docs" "$HOME_DIR/run.sh"
[ -e /etc/apparmor.d/roozaneh-chromium ] && sudo rm -f /etc/apparmor.d/roozaneh-chromium
if [ "${1:-}" = --purge ]; then rm -rf "$HOME_DIR"; echo "Program and data removed."; else echo "Program removed. Data kept in $HOME_DIR/data"; fi
