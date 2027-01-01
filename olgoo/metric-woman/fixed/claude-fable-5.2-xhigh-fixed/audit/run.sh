#!/bin/sh
# راستی‌آزمایی پروژهٔ نهایی. از ریشهٔ پروژه اجرا کن:  sh audit/run.sh
# lib-old-v1.mjs و lib-new-v2.mjs از پوشه‌های دست‌نخوردهٔ مخزن (commit 0a88ca8) با esbuild ساخته شده‌اند.
set -e
cd "$(dirname "$0")"
../node_modules/.bin/esbuild entry-final.ts --bundle --format=esm --platform=node --outfile=lib-final.mjs --log-level=warning
node t8.mjs      # اندازهٔ برگ، مقیاس، چیدن، مقایسه با old-v1 و new-v2
node t10.mjs     # حاشیهٔ برگ‌های خلاصه، مسیر بدون CompressionStream
