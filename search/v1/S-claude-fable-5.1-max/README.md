# جستجوگر اینترانت – فقط در زمان قطعی اینترنت بین‌الملل

برنامهٔ محلی (localhost، فارسی، راست‌به‌چپ) برای **یافتن، راستی‌آزمایی، برچسب‌گذاری و جستجوی سایت‌هایی که در زمان قطعی واقعاً کار می‌کنند**.
Next.js (App Router) + PostgreSQL (Drizzle) + TypeScript؛ هیچ سرویس، DNS، CDN، فونت یا به‌روزرسانی خارجی استفاده نمی‌شود.

```
npm run start          # http://localhost:3000   (یا scripts/install-offline.sh روی لپ‌تاپ)
```

## چه چیزی از پروژه‌های موجود استفاده شده (Reuse report)

| نیاز | استفاده‌شده | چگونه | استفاده‌نشده و چرا |
|---|---|---|---|
| زنده/فیلتر/مسدود | **projectdiscovery httpx + dnsx** (باینری در باندل آفلاین، `src/lib/net/tools.ts`)؛ اثرانگشت صفحهٔ فیلترینگ از **hatamiarash7/CheckFiltering** (`iframe → 10.10.34.3x/?type=Invalid Site&policy=MainPolicy`)، پاسخ DNS در `10.10.34.0/24` از **netcheck / IR-Dns-Scanner**؛ فهرست DNS داخلی از **MiravaOrg/Mirava** و صفحهٔ چابکان | `httpx -r resolvers.txt -timeout 60 -retries 2 -follow-redirects -json` و `dnsx -r resolvers.txt -a -resp -json` به‌عنوان نظر دوم؛ پیاده‌سازی Node (همان معناشناسی) همیشه در دسترس است | **uptime-kuma / changedetection.io**: برنامه‌های کامل با DB و UI خودشان؛ فقط ایدهٔ «بازبینی زمان‌بندی‌شده با فاصلهٔ کوتاه‌تر برای خراب‌ها» و «هش محتوا» برداشته شد |
| خزش عمیق | **katana** (`-d -jc -jsonl -r resolvers -rl -timeout`) به‌عنوان آداپتور اختیاری؛ BFS خودِ برنامه با صفِ ذخیره‌شده در PostgreSQL (توقف/ادامه) | خروجی katana به همان خط لولهٔ صفحه می‌رود | **YaCy**: جاوا، P2P، >۱۰۰MB، فرض اینترنت؛ **Scrapy / scrapy-playwright / crawl4ai / trafilatura / PersianCrawler**: پشتهٔ پایتون؛ این برنامه Node/TypeScript است (ایدهٔ بخش‌بندی با سرتیترها از trafilatura/PersianCrawler گرفته شد) |
| مرورگر headless | **Chromium سیستم** با `--headless --dump-dom --host-resolver-rules="MAP host IP"` (DNS به پاسخ داخلی سنجاق می‌شود) | قدم آخر راستی‌آزمایی و رندر صفحات JS-only (برتینا، 9craft) | Playwright: دانلود مرورگر از CDN خارجی لازم دارد |
| استخراج متن/پیوند/بخش | **cheerio** (npm, MIT) | `src/lib/crawl/extract.ts` | — |
| برچسب‌گذاری | **Aho-Corasick**: پورت TypeScript الگوریتم **pyahocorasick** با همان API (`addWord / makeAutomaton / iter`) و ذخیره روی دیسک (`data/automaton.json`) | `src/lib/text/ahocorasick.ts`، `tagger.ts` | pyahocorasick افزونهٔ C برای CPython است و در Node بارگذاری نمی‌شود |
| نرمال‌سازی فارسی | قواعد **hazm** Normalizer (ی/ي، ک/ك، نیم‌فاصله، ارقام عربی، اعراب) | `src/lib/text/normalize.ts` | خود hazm پایتونی است |
| ایندکس تمام‌متن | **PostgreSQL FTS** (`to_tsvector('simple')` + GIN) و pg_trgm برای زیررشتهٔ دقیق | همان نقش SQLite FTS5 | SQLite FTS5: قالب پروژه PostgreSQL است |
| پایگاه اولیه | **bootmortis/iran-hosted-domains** (۱۲۷٬۰۶۸ دامنه)، **chocolate4u/Iran-v2ray-rules** `release/ir.txt` (۵۷٬۵۵۹)، **Mirava** (۸۶ آدرس میرور + DNS)، **iran.chabokan.net** و **radio.9craft.ir** به‌عنوان صفحهٔ فهرست | `data/seed/*`، `src/lib/seed.ts` | IrWatch / awesome-iran: می‌توان به‌عنوان «صفحهٔ فهرست» اضافه کرد |
| جستجو | فقط **https://search.bertina.ir/search?q={query}** | `src/lib/sources/index.ts` | **jev-search**: به سرویس خارجی وابسته است (فقط ایده) |

## معماری

- `src/lib/verify/` موتور راستی‌آزمایی: DNS از همهٔ resolverهای داخلی → `https/http × با/بدون www` روی هر IP → تلاش مجدد با زمان طولانی → `httpx` (اختیاری) → Chromium headless (اختیاری). اولویت: **هرگز سایت قابل‌باز شدن «مرده» گزارش نشود**.
  - Working: محتوای خود سایت باز شد (حتی کند/ناقص → برچسب `slow` / `incomplete`؛ خطای گواهی → `insecure-tls`؛ 404 ریشه → working+incomplete).
  - Unknown: سرور پاسخ داد ولی محتوا خوانا نیست (anti-bot، CAPTCHA، login، 401/403/429، 5xx).
  - Unreachable: پس از همهٔ تلاش‌ها پاسخی نیامد؛ نگه داشته می‌شود، زودتر بازبینی می‌شود، دکمهٔ «بررسی همین حالا».
  - Filtered: آدرس/صفحهٔ فیلترینگ (`10.10.34.0/24`، iframe تزریق‌شده، peyvandha) حتی با HTTP 200؛ هرگز Working شمرده نمی‌شود. اگر resolver دیگری محتوای واقعی را برگرداند → Working (با ذکر resolver).
  - هر تلاش با دلیل، زمان بارگذاری، IP، resolver و زمان در `check_history` ذخیره می‌شود.
- `src/lib/crawl/` جستجوی عمیق: پایگاه → برتینا → صفحات فهرست/پیوندهای اولیه → دنبال‌کردن پیوندها (اولویت: پیوندهایی که واژه در متن/مسیرشان است، سپس هم‌دامنه، سپس بقیه) تا یافتن؛ عمق و تعداد صفحه قابل تنظیم؛ صف در جدول `crawl_frontier` (ضد حلقه، توقف/ادامه). نتیجه: **صفحه یا بخش دقیق** (`url#id` یا پوشه/پیوند دقیق). هر صفحهٔ دیده‌شده (متن، واژه‌ها، پیوندها، برچسب‌ها) ذخیره می‌شود؛ پاسخ بعدی فوری است و همیشه با «در N صفحهٔ اسکن‌شده» گزارش می‌شود.
- `src/lib/text/` نرمال‌سازی + Aho-Corasick روی واژه‌نامهٔ `data/dictionary/*.txt` (`term<TAB>tag`). غنی‌سازی پیش از باندل: `scripts/enrich-dictionary.mjs` (Hugging Face، بدون مدل در زمان اجرا).
- جداول: `sites, pages, links, check_history, tags, user_overrides, sources, dictionary, search_jobs, crawl_frontier, search_hits, settings, connection_log`.
- بازنویسی‌های دائمی: «حذف» (هرگز برنمی‌گردد، حتی از seed/لینک)، «برچسب اشتباه» (برای آن دامنه سرکوب می‌شود)، «علامت‌گذاری کار می‌کند» (بر موتور غلبه دارد).

## حالت قطعی و اتصال‌های خروجی (گزارش صادقانه)

- **تشخیص قطعی**: TCP connect به `1.1.1.1:443`, `9.9.9.9:443`, `208.67.222.222:443` (قابل تغییر در تنظیمات؛ بدون Google، بدون DNS query). این **تنها اتصال خارجی عمدی** برنامه است و هر بار در `connection_log` ثبت می‌شود. اگر هر کدام پاسخ دهد → بنر هشدار و **همهٔ مسیرهای نوشتن قفل (HTTP 423)**؛ فقط نتایج قبلی قابل مشاهده‌اند. حالت عادی/آزمایشی وجود ندارد.
- DNS: فقط resolverهای داخلی فهرست‌شده + DNS سیستم؛ اتصال HTTP به IP حاصل از همان resolver سنجاق می‌شود (`src/lib/net/http.ts`).
- دارایی‌های CDN خارجی (googleapis, jsdelivr, …) **هرگز دانلود نمی‌شوند**؛ فقط به‌صورت ایستا تشخیص داده می‌شوند و باعث برچسب `incomplete` می‌شوند.
- ریدایرکت‌ها دنبال می‌شوند (تا ۸ بار) و هر هاپ ثبت می‌شود؛ هاپ به آدرس فیلترینگ → Filtered.
- robots.txt رعایت می‌شود، بین درخواست‌های یک میزبان فاصله هست (پیش‌فرض ۱٫۵ ثانیه)، 429 → عقب‌نشینی. هیچ لاگین/کپچا/anti-bot دور زده نمی‌شود، نامی حدس زده نمی‌شود، فایلی اجرا نمی‌شود.
- صفحهٔ «تنظیمات و آزمون‌ها» همهٔ اتصال‌های خروجی (host, ip, port, resolver, purpose, outcome, ms) را نشان می‌دهد.

## آزمون‌های پذیرش

`/api/tests/acceptance` (دکمه در صفحهٔ تنظیمات) روی صفحات ساختگی محلی `/api/mock/*` اجرا می‌شود، با `MemorySink` و `persistLog=false` → **هیچ داده‌ای وارد پایگاه واقعی نمی‌شود**:
سالم → Working؛ خیلی کند → Working+slow؛ فایل‌های شکسته → Working+incomplete؛ CAPTCHA → Unknown؛ صفحهٔ فیلترینگ با HTTP 200 → Filtered؛ `pytorch` چهار پیوند عمیق‌تر → با نشانی دقیق (`…/deep?n=4#ml-frameworks`) برگردانده می‌شود؛ نرمال‌سازی/برچسب؛ جداسازی.

## محدودیت‌های شناخته‌شده (صادقانه)

1. **برتینا**: ساختار نتایج آن یک اپ React استریمی است و از خارج ایران قابل دسترسی نبود؛ پارسر همهٔ `<a href>` و رشته‌های `"url":"…"` را می‌خواند و در صورت خالی بودن به Chromium headless می‌افتد. تا اولین اجرای واقعی «آزمایش‌نشده» تلقی شود.
2. **radio.9craft.ir** فقط با JavaScript رندر می‌شود؛ بدون Chromium فقط به‌عنوان یک سایت (نه فهرست) ثبت می‌شود.
3. httpx/dnsx/katana/Chromium در این محیط توسعه نصب نبودند؛ مسیر Node کامل آزمایش شد، آداپتورها با پرچم‌های مستند نوشته شده‌اند ولی در این محیط اجرا نشده‌اند.
4. واژه‌نامهٔ همراه (~۵۰۰ مدخل فارسی/انگلیسی) «بسیار بزرگ» نیست؛ `scripts/enrich-dictionary.mjs` پیش از باندل آن را از Hugging Face گسترش می‌دهد.
5. اثرانگشت‌های anti-bot/CAPTCHA عمومی‌اند (Cloudflare, ArvanCloud, reCAPTCHA, hCaptcha, متن فارسی)؛ هر مورد جدید را به `src/lib/verify/classify.ts` اضافه کنید.
6. بررسی خودکار ۱۲۷ هزار دامنهٔ اولیه با هم‌زمانی ۴ روزها طول می‌کشد؛ زمان‌بند، سایت‌های کاربر/فهرست/لینک‌ها/میرورها را جلوتر می‌اندازد. «بررسی همین حالا» همیشه در دسترس است.
7. کاوش قطعی، خودِ یک اتصال TCP به IP خارجی است (برای تشخیص لازم است). اگر نمی‌خواهید، هدف‌ها را در تنظیمات خالی نکنید بلکه به IP داخلی‌ای که «فقط در حالت عادی» پاسخ می‌دهد تغییر دهید.
8. تست‌ها و توسعه در sandbox با اتصال بین‌الملل انجام شد؛ بنابراین مسیرهای نوشتن در این محیط قفل بودند و فقط از طریق آزمون‌های MemorySink و اسکریپت‌های مستقیم بررسی شدند.

---

# Intranet Search (shutdown-only) — English summary

Local Persian/RTL web app for Ubuntu that finds, verifies, tags and searches the sites that still work during an international shutdown in Iran. See the Persian sections above for the full reuse table, architecture, outgoing-connection report, acceptance tests and limitations.

- **Reused**: projectdiscovery httpx/dnsx/katana (optional binaries, explicit domestic resolvers), system Chromium headless (`--host-resolver-rules` pinning), cheerio, PostgreSQL FTS (role of SQLite FTS5), a TypeScript port of pyahocorasick's automaton persisted to disk, hazm's normalization rules, CheckFiltering/netcheck/IR-Dns-Scanner filtering fingerprints, Mirava's DNS/mirror list, bootmortis + chocolate4u domain lists.
- **Not reused and why**: YaCy (Java/P2P/internet-assuming), Scrapy/crawl4ai/trafilatura/PersianCrawler/hazm/pyahocorasick (Python runtime; algorithms/rules were ported instead), Playwright (needs foreign CDN), uptime-kuma/changedetection.io (standalone apps; ideas only), jev-search (external services).
- **Install offline**: `scripts/make-offline-bundle.sh` (before the shutdown) → `scripts/install-offline.sh bundle.tar.gz` on the laptop (needs nodejs ≥ 20, postgresql, optional chromium from local .deb/ISO).
- **Only foreign connection**: the shutdown-detection TCP probe (configurable IPs, logged). Everything else uses domestic/system DNS, pinned connections, no CDN/API/font/update checks.
