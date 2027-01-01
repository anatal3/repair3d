#!/usr/bin/env bash
# Installs Rozaneh for the current user. Needs no internet and no root.
#
#   tar xzf rozaneh-offline.tar.gz && ./rozaneh/install.sh
#
# Running it again upgrades the program and keeps your database.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
home="$HOME/.local/share/rozaneh"

[ "$(uname -m)" = "x86_64" ] || { echo "This bundle is for x86-64 only." >&2; exit 1; }

echo "Checking files..."
(cd "$here" && sha256sum --check --quiet SHA256SUMS)

"$here/rozaneh" stop >/dev/null 2>&1 || true
echo "Copying to $home ..."
mkdir -p "$home/data" "$HOME/.local/bin" "$HOME/.local/share/applications"
rm -rf "$home/app.new" "$home/runtime.new"
cp -r "$here/app" "$home/app.new"
cp -r "$here/runtime" "$home/runtime.new"
cp "$here/apparmor-rozaneh" "$home/app.new/"
rm -rf "$home/app" "$home/runtime"
mv "$home/app.new" "$home/app"
mv "$home/runtime.new" "$home/runtime"
install -m 755 "$here/rozaneh" "$HOME/.local/bin/rozaneh"

echo "Creating the initial database and the tag dictionary..."
ROZANEH_RUNTIME="$home/runtime" ROZANEH_DATA="$home/data" PYTHONDONTWRITEBYTECODE=1 \
  bash -c "cd '$home/app/engine' && '$home/runtime/python/bin/python3' -W ignore -m rozaneh init"

cat > "$HOME/.local/share/applications/rozaneh.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Rozaneh
Name[fa]=روزنه
Comment[fa]=جست‌وجوی سایت‌های در دسترس هنگام قطع اینترنت بین‌الملل
Exec=$HOME/.local/bin/rozaneh start
Icon=$home/app/engine/icon.svg
Terminal=false
Categories=Network;
EOF

if [ "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = "1" ]; then
  cat <<EOF

Your Ubuntu blocks the browser's own safety sandbox. Rozaneh works without it,
but opening unknown pages is safer with it. To allow it (optional, needs sudo):

  sed "s|@HOME@|$HOME|" "$home/app/apparmor-rozaneh" | sudo tee /etc/apparmor.d/rozaneh >/dev/null
  sudo apparmor_parser -r /etc/apparmor.d/rozaneh
EOF
fi

echo
echo "Installed. Open it from the applications menu, or run:  ~/.local/bin/rozaneh"
echo "To run the acceptance tests on this laptop:             ~/.local/bin/rozaneh test"
