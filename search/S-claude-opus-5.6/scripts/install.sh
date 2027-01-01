#!/usr/bin/env bash
# Offline installer. Uses only files inside the bundle. Run as your normal user.
set -euo pipefail
BUNDLE="$(cd "$(dirname "$0")" && pwd)"
DEST="${1:-$HOME/intranet-search}"
PORT="${PORT:-3000}"
[ "$(id -u)" -ne 0 ] || { echo "run as your user, not root (sudo is asked when needed)"; exit 1; }
. /etc/os-release
[ "$VERSION_ID" = "$(cat "$BUNDLE/ubuntu-version")" ] || { echo "bundle was built for Ubuntu $(cat "$BUNDLE/ubuntu-version")"; exit 1; }

echo "== system packages from the bundle only"
list=$(mktemp); echo "deb [trusted=yes] file:$BUNDLE/debs ./" > "$list"
APT=(sudo apt-get -o "Dir::Etc::sourcelist=$list" -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0 -o APT::Sandbox::User=root)
"${APT[@]}" update
"${APT[@]}" install -y --no-install-recommends $(cat "$BUNDLE/packages.txt")
rm -f "$list"
sudo systemctl enable --now postgresql

echo "== application"
mkdir -p "$DEST/node"
cp -a "$BUNDLE/app/." "$DEST/"
tar -xJf "$BUNDLE/node.tar.xz" -C "$DEST/node" --strip-components=1
export PATH="$DEST/node/bin:$PATH" NEXT_TELEMETRY_DISABLED=1
cd "$DEST"

if [ ! -f .env ]; then
  pass=$(head -c 18 /dev/urandom | od -An -tx1 | tr -d ' \n')
  if sudo -u postgres psql -tAc "select 1 from pg_roles where rolname='intranet'" | grep -q 1; then
    sudo -u postgres psql -c "alter role intranet password '$pass'"
  else
    sudo -u postgres psql -c "create role intranet login password '$pass'"
  fi
  sudo -u postgres psql -tAc "select 1 from pg_database where datname='intranet'" | grep -q 1 || sudo -u postgres createdb -O intranet intranet
  umask 077; echo "DATABASE_URL=postgresql://intranet:$pass@127.0.0.1:5432/intranet" > .env; umask 022
fi
set -a; . ./.env; set +a
node_modules/.bin/drizzle-kit push --force --dialect=postgresql --schema=./src/db/schema.ts --url="$DATABASE_URL"

echo "== background service (localhost only)"
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/intranet-search.service" <<UNIT
[Unit]
Description=Shutdown-only intranet search (http://127.0.0.1:$PORT)
[Service]
WorkingDirectory=$DEST
Environment=NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ExecStart=$DEST/node/bin/node $DEST/node_modules/next/dist/bin/next start -H 127.0.0.1 -p $PORT
Restart=on-failure
[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now intranet-search
echo "Ready: http://127.0.0.1:$PORT"
