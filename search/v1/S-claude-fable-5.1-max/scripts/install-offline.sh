#!/usr/bin/env bash
# Install on the Ubuntu laptop WITHOUT internet.
# Prerequisites on the laptop (install from the Ubuntu ISO / local .deb cache): nodejs >= 20, postgresql >= 14, chromium (optional).
set -euo pipefail
TARBALL=${1:-intranet-search-offline.tar.gz}
DEST=${2:-$HOME/intranet-search}
mkdir -p "$DEST" && tar -xzf "$TARBALL" -C "$DEST"
cd "$DEST"
# database
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='app_db'" | grep -q 1 || sudo -u postgres psql -c "CREATE DATABASE app_db"
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres'" >/dev/null
echo "DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db" > .env
# node_modules are inside the tarball; no npm install needed (no registry access)
npx drizzle-kit push
echo "Start with:  cd $DEST && npm run start   (then open http://localhost:3000)"
echo "The app only records data while international connectivity is absent."
