# کویر — Shutdown-only Intranet Search Engine (Iran National Internet)

یک موتور جستجوی محلی (localhost-only) برای زمانی که اینترنت بین‌المللی در ایران قطع است:
سایت‌هایی که واقعاً روی شبکهٔ ملی کار می‌کنند را پیدا، راستی‌آزمایی، برچسب‌گذاری و نمایه می‌کند.
رابط فارسی و راست‌چین است؛ هیچ فونت/CDN/API/DNS خارجی استفاده نمی‌شود.

## اجرا

```bash
cp .env.example .env            # DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
npm install
npx drizzle-kit push            # ساخت جدول‌ها
psql "$DATABASE_URL" -f - <<'SQL' # ایندکس FTS
CREATE INDEX IF NOT EXISTS pages_fts_idx ON pages USING gin (to_tsvector('simple', coalesce(norm_text,'')));
SQL
node scripts/seed.mjs           # بارگذاری پایگاه اولیه (~۱۰۲۰۰ دامنه، همه «بررسی‌نشده»)
npm run build && npm start      # http://localhost:3000
```

## آزمون‌های پذیرش (mock محلی — هرگز DB واقعی)

```bash
psql postgresql://postgres:postgres@127.0.0.1:5432/postgres -c "CREATE DATABASE app_db_test" # یک‌بار
npx drizzle-kit push --config=<test-config>   # همان اسکیما روی app_db_test
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db_test npx tsx scripts/acceptance.ts
```

خروجی ۲۲ بررسی شامل: صفحةٔ سالم/کند/دارایی‌شکسته → working · کپچا/ورود/403 → unknown ·
صفحةٔ فیلترینگ با HTTP 200 → filtered · یافتن عبارت آرام در عمق ۴ لینک و بازگرداندن URL دقیق ·
overrideهای دائمی (Wrong tag / Delete / Mark-as-working). کد خروج ≠۰ در صورت شکست.

## نگاشت SQLite FTS5 (هدف باندل آفلاین) ↔ این نسخه

| Spec اصلی | این پیاده‌سازی |
|---|---|
| SQLite + FTS5 virtual table + MATCH | Postgres + `to_tsvector('simple', norm_text)` + GIN + `plainto_tsquery` + fallback ILIKE |
| pyahocorasick (اتوماتأ روی دیسک) | اتوماتأ Aho-Corasick مستقل در `src/lib/ahocorasick.ts` + pickle روی دیسک (`.cache/tagger-automaton.v1.json`) |
| httpx / dnsx (تلاش https/http×host/www×resolverها) | undici + `dns.Resolver.setServers([...])` صریح، long timeout، ماتریس تلاش کامل |
| katana (کرال BFS، robots.txt، depth/page limit) | `src/lib/crawl.ts` — صف frontier در دیتابیس، pause/resume، per-host delay |
| trafilatura (استخراج متن) | `src/lib/html.ts` |
| CheckFiltering / blocking-fingerprints | `filteringHitCheck` — fingerprintهای محتوایی + بازهٔ ۱۰.۱۰.۳۴.۰/۲۴ + iframe تزریق‌شده (قابل تنظیم) |
| hazm (نرمال‌سازی فارسی) | `src/lib/persian.ts` — ی/ي، ک/ك، نیم‌فاصله→فاصله، ارقام یکسان، حذف اعراب |

جزئیات کامل بازاستفاده و محدودیت‌ها در **REUSE.md** و صفحهٔ «بازاستفاده و محدودیت‌ها» داخل اپ است.

## قوانین سخت

- هیچ DNS/CDN/API/فونت خارجی؛ همهٔ lookupها با resolverهای داخلی صریح انجام می‌شوند.
- منابع کشف فقط: پایگاه اولیه، لینک‌های صفحات تأییدشده، منابع شما، Bertina.
- صفحهٔ فیلترینگ حتی با HTTP 200 → `filtered` (هرگز working).
- کند/ناقص = working با پرچم؛ «مرده» فقط وقتی هیچ ندایی جواب نداده.
- اگر اینترنت بین‌المللی شناسایی شود: بنر قرمز + ۴۲۳ روی همهٔ نوشتن‌ها + هیچ‌چیز ثبت نمی‌شود.
- محتوای عمومی فقط؛ لاگین/کپچا/آنتی‌بات هرگز دور زده نمی‌شود.
