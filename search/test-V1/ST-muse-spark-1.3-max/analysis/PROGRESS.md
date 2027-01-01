# فایل پیشرفت تحلیل (قابل رزومه)

- مخزن: `https://github.com/anatal3/repair3d` — کلون کم‌عمق در `/tmp/repair3d`
- پوشه هدف: `search/` — **۱۵ زیرپوشه** (تأیید شد با `ls`)
- وضعیت: ✅ هر ۱۵ پوشه فهرست، خوانده و نمره‌دهی شد. ۷ سوئیت واقعاً اجرا شد. گزارش نهایی صادر شد.
- توقف بعد از گزارش طبق دستور؛ هیچ ادغام/فیکس/بازنویسی انجام نشد.

## فهرست ۱۵ پیاده‌سازی (ترتیب الفبایی سیستمی)

| # | پوشه | اسلاگ | فایل | خط کد | وضعیت اجرا |
|---|------|-------|------|--------|-------------|
| 1 | S-claude-fable-5.1-max | impl-01 | 51 | 4393 | اجرا نشد (نیازمند استارت اپ) |
| 2 | S-claude-fable-5.2-high | impl-02 | 64 | 6733 | ❌ FAIL (seed گمشده + timeout) |
| 3 | S-claude-fable-5.2-max | impl-03 | 17 | 4237 | ✅ ۴۶/۴۶ (با وابستگی اختیاری؛ بدون آن ۳۸/۴۶) |
| 4 | S-claude-opus-5.6-max(2) | impl-04 | 63 | 6409 | اجرا نشد (هم‌خانواده ۰۲) |
| 5 | S-claude-opus-5.6-max(3) | impl-05 | 51 | 7661 | اجرا نشد (بدون سوئیت) |
| 6 | S-claude-opus-5.6-max(4) | impl-06 | 49 | 7606 | ❌ امتناع wheels |
| 7 | S-claude-opus-5.6-max | impl-07 | 51 | 7238 | ❌ خطای SQLite |
| 8 | S-claude-opus-5.6-xhigh | impl-08 | 27 | 3473 | 🟡 ۲۸/۳۱ |
| 9 | S-claude-opus-5.6 | impl-09 | 42 | 3752 | اجرا نشد (بدون سوئیت) |
| 10 | S-claude-sonnet-5.6-high | impl-10 | 42 | 3612 | اجرا نشد (هم‌خانواده ۰۹) |
| 11 | S-gemini-3.8-flash-high | impl-11 | 25 | 4067 | ✅ ۷/۷ |
| 12 | S-gemini-4-carbon-high | impl-12 | 27 | 7380 | 🟡 ۸/۹ |
| 13 | S-inkling-2-small | impl-13 | 40 | 3802 | اجرا نشد (بدون تست) |
| 14 | S-mistral-5-flash-max | impl-14 | 29 | 3141 | ✅ ۶/۶ |
| 15 | S-muse-ember-max | impl-15 | 44 | 5586 | ✅ ۱۵/۱۵ |

## گام‌های انجام‌شده (لاگ)

1. کلون repo + فهرست `search/` (۱۵ مورد تأیید شد)
2. جست‌وجوی `fable-prompt.md` — **پیدا نشد** (یادداشت انحراف در REPORT ثبت شد)
3. استخراج package.json هر ۱۵ مورد (همه Next.js + Drizzle؛ ۹ مورد موتور Python دارند)
4. استخراج درخت src/engine + شمارش LOC و vendored
5. grep مؤلفه‌ای: verify/filter/crawl/bertina/seed/aho/FTS/RTL/offline/aparat/safety/tests/stub/foreign
6. خوانش عمیق: checker/verify/guard/connectivity/normalize/schema/crawler/seed/install
7. اجرای سوئیت‌ها: mistral ✅۶/۶، fable-5.2-max 🟡۳۸/۴۶، gemini-3.8 ✅۷/۷، carbon 🟡۸/۹، xhigh 🟡۲۸/۳۱، muse ✅۱۵/۱۵، opus-max ❌، fable-5.2-high ❌، opus-max(4) ❌
8. نصب وابستگی‌های تحلیلی (فقط سندباکس): dnspython/lxml/certifi/w3lib/courlan/trafilatura/pyahocorasick/httpx/cryptography/aiohttp/tldextract/beautifulsoup4
9. بررسی near-identical با diff -rq (دو خانواده نزدیک + یک جفت نزدیک)
10. نگارش REPORT.md + ASSEMBLY_PLAN.md + components.json + کیت تست + نتایج خام
11. ساخت میزکار Next.js + seed در PostgreSQL

## برای رزومه در فاز بعد

- لاگ‌های خام: `analysis/testkit/results/`
- داده ایستا: `src/data/analysis.ts` (منبع seed)
- اگر اجرا ادامه یافت: اولویت با استارت impl-01 (acceptance route) و impl-07 با SQLite جدید است.
