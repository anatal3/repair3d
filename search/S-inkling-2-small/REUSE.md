# کویر — گزارش بازاستفاده (Reuse Report)

هیچ بخشی از صفر طراحی نشده است. هر قابلیت روی یک ابزار/داده/الگوریتم موجود بنا شده است.

## داده‌های داخلی (ساخت پایگاه اولیه)

| منبع | مجوز | برداشت |
|---|---|---|
| bootmortis/iran-hosted-domains — `src/data/adsl_tci.txt` (~۹٬۹۰۰ دامنهٔ داخلی TCI) | MIT | وارد `src/data/seed.json` (۹٬۸۸۲ دامنه) |
| MiravaOrg/Mirava — `mirrors_list.yaml` (۷۸ آینه) | MIT | آینه‌های مخازن داخلی با نام/توضیح — برای کوئری‌های dev مثل pytorch |
| chocolate4u/Iran-v2ray-rules → بالادست v2fly/domain-list-community (`category-{bank,bourse,education,gov,media,insurance,forums}-ir`) | MIT | ۱۶۳ دامنهٔ داخلیِ دسته‌بندی‌شده |
| iran-hosted-domains — `tld_ir.txt` (`.ir`, `.ایران`) | MIT | پوشش TLDهای ملی |
| https://iran.chabokan.net/ و https://radio.9craft.ir/ | صفحات زندهٔ عمومی | به‌عنوان سایت «directory» در پایگاه کاشته شده‌اند؛ در خزش‌های بعدی، لینک‌هایشان خودکار استخراج می‌شود |
| https://search.bertina.ir/search?q={query} | سرویس داخلی | منبع زندهٔ جستجو در لحظهٔ کوئری (فقط در حالت قطعی؛ در حال آنلاین بودن صدا زده نمی‌شود) |

## ابزارها و الگوریتم‌ها

| نام | نقش در کویر |
|---|---|
| projectdiscovery/httpx (مفهوم) | ماتریس تلاش https/http × host/www × چند resolver + long timeout + تشخیص عنوان/وضعیت |
| projectdiscovery/dnsx (مفهوم) | resolve4 صریح با هر resolver داخلی (`dns.Resolver.setServers`)؛ هیچ lookup بدون تعیین resolver انجام نمی‌شود |
| projectdiscovery/katana (مفهوم) | کرال BFS با depth/pages limit، رعایت robots.txt و Crawl-delay، per-host rate limit، ضد‌حلقه با frontier یکتا |
| hatamiarash7/CheckFiltering + mafalamanero/blocking-fingerprints (مفهوم/داده) | تشخیص صفحهٔ فیلترینگ با HTTP 200: اثرانگشت محتوایی + بازهٔ ۱۰.۱۰.۳۴.۰/۲۴ + iframe تزریق‌شده |
| WojciechMula/pyahocorasick (نقش) | Aho-Corasick مستقل در TS با همان معناشناسی؛ اتوماتا روی دیسک pickle می‌شود (`.cache/tagger-automaton.v1.json`) |
| adbar/trafilatura (مفهوم) | استخراج متن اصلی HTML (حذف script/style/noscript، decode نهادها) |
| hazm (قواعد مستند) | نرمال‌سازی فارسی: ی/ي، ک/ك، نیم‌فاصله (ZWNJ→فاصله)، حذف اعراب/تطویل، یکسان‌سازی ارقام |
| PostgreSQL FTS + GIN | جایگزین SQLite FTS5 — نگاشت ۱:۱ (صفحهٔ نگاشت در README؛ spec اپ آفلاین SQLite FTS5 است) |
| Louis lam/uptime-kuma (مفهوم) | بازبینی دوره‌ای: «بررسی اکنون» + صف بازبینی نرسیدنی‌ها (بدون cron خارجی) |
| changedetection.io (مفهوم) | تشخیص تغییر محتوا با `content_hash` در جدول pages (ذخیرهٔ آینده برای کشف صفحات تازه) |
| pourmand1376/PersianCrawler (مرجع) | ایدهٔ بخش‌بندی سایت‌های فارسی — برای نسخهٔ بعد |

## عمداً استفاده نشد

- **yacy_search_server**: سرور جاوای سنگین/جدا برای یک ZBook آفلاین — فقط ایدهٔ «ایندکس محلی مشترک» الهام گرفت.
- **scrapy / scrapy-playwright / crawl4ai**: استک پایتون + مرورگر سنگین؛ معناشناسی (depth/pages/robots/rate-limit) مستقل پیاده شد. در باندل نهایی: katana + Playwright آفلاین.
- **superagents-lab/jev-search**: وابسته به سرویس بیرونی (دقیقاً ممنوع). صفر خط کد.
- **Google / DNSهای خارجی / CDN / فونت خارجی / update check**: هیچ‌کدام در کد نیستند.
- **yt-dlp / AparatChi / smart-dl / python-bale-bot / ArchiveBox**: دانلود رسانه/بات/آرشیو خارج از دامنهٔ «یافتن و راستی‌آزمایی».
- **ArchiveBox**: بایگانی کامل؛ کویر فقط متن+لینک+هش نگه می‌دارد.

## محدودیت‌ها (صادقانه)

1. مرحلهٔ headless browser در این باندل نمایشی نیست → در تاریخچه صریحاً `headless-unavailable-in-this-build` ثبت می‌شود.
2. فقط `text/html` تا ۵۱۲KB؛ PDF/آفیس/باینری باز نمی‌شوند و هرگز اجرا نمی‌شوند.
3. رمزگذاری فقط UTF-8.
4. Postgres FTS به‌جای SQLite FTS5 (پلتفرم همین را می‌دهد).
5. fingerprintهای فیلترینگ باز و قابل توسعه؛ صفحهٔ فیلترینگ ناشناخته worst-case «unknown» است (امن).
6. دیکشنری v1 ≈۷۰۰ کلید؛ پیش از باندل نهایی با کورپوس NER/اخبار فارسی (masoudmarandi / alibakhtiar در Hugging Face) آفلاین غنی‌سازی شود — بدون مدل در اجرا.
7. resolverهای داخلی خارج از شبکهٔ ملی پاسخ نمی‌دهند (طبق طراح)؛ آنجا همه `system` جایگزین می‌شود و در لاگ صادقانه ثبت است.
8. اگر اینترنت بین‌المللی شناسایی شود: بنر قرمز + همهٔ نوشتن‌ها ۴۲۳ — هیچ‌چیز ثبت نمی‌شود.
9. خزش در همان process اجراست؛ ری‌استارت job را در «مکث» می‌گذارد تا «ادامه» از frontier از سر گرفته شود.
