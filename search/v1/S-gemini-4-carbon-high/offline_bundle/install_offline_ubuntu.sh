#!/usr/bin/env bash
# نصب کاملاً آفلاین موتور جستجوی اینترانت ملی (ویژهٔ Ubuntu روی HP ZBook 15 G3)
# هیچ درخواستی به اینترنت، PyPI، npm، گوگل یا سرورهای خارجی ارسال نمی‌شود.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== [۱/۴] بررسی ابزارهای باینری آفلاین (httpx, dnsx, katana) ==="
for tool in httpx dnsx katana; do
  if [ ! -x "offline_bundle/bin/${tool}" ]; then
    echo "خطا: باینری offline_bundle/bin/${tool} یافت نشد!" >&2
    exit 1
  fi
  chmod +x "offline_bundle/bin/${tool}"
done

echo "=== [۲/۴] نصب آفلاین بسته‌های پایتون از چرخ‌ها در offline_bundle/pylibs (--no-index) ==="
rm -rf offline_bundle/pylibs
python3 -m pip install --no-index --find-links="offline_bundle/wheels" --target="offline_bundle/pylibs" \
  pyahocorasick dnspython trafilatura beautifulsoup4 lxml aiohttp playwright pyyaml

echo "=== [۳/۴] بررسی پشتیبانی SQLite FTS5 و مرورگر بدون رابط گرافیکی ==="
PYTHONPATH="offline_bundle/pylibs:." python3 -c "import sqlite3, ahocorasick, trafilatura; c=sqlite3.connect(':memory:'); c.execute('CREATE VIRTUAL TABLE t USING fts5(x)'); print('SQLite FTS5 + pyahocorasick + trafilatura: آماده')"

echo "=== [۴/۴] ساخت اتوماتون Aho-Corasick و پایگاه‌دادهٔ اولیهٔ پیش از قطعی ==="
export NEXT_TELEMETRY_DISABLED=1
PYTHONPATH="offline_bundle/pylibs:." python3 engine/cli.py init-db

echo "=== نصب آفلاین با موفقیت انجام شد. اجرای محلی روی http://127.0.0.1:3000 ==="
