# گزارش تحلیل ۱۵ پیاده‌سازی — موتور جست‌وجوی درون‌شبکهٔ ایران

> **فاز:** فقط تحلیل و گزارش. هیچ ادغام/اصلاح/بازنویسی انجام نشده است. منتظر تأیید شما برای فاز مونتاژ.
> **منبع:** `https://github.com/anatal3/repair3d` پوشهٔ `search/` (۱۵ زیرپوشه). کلون در `/tmp/repair3d`، کار روی کپی sandbox بدون secret و بدون root.
> **سطح شواهد:** `VERIFIED` = اجرا کردم · `READ` = فقط کد را خواندم · `CLAIMED` = فقط README. برای هر ادعا مسیر فایل و شماره خط آمده است.
> **نام مدل‌ها در امتیازدهی نادیده گرفته شده است** (نام پوشه فقط شناسه است).

---

## ۰. روش و محدودیت‌های صادقانه

- **کیت تست مشترک** (`analysis/testkit/`): سرور mock روی `127.0.0.1` با مسیرهای `/healthy`، `/slow` (۳ ثانیه)، `/broken` (asset با 404)، `/captcha`، `/forbidden` (403)، `/filtered` (iframe به `10.10.34.36` با HTTP 200)، `/deep1→/deep2→/deep3→/deep4` (pytorch در عمق ۴)، `/persian-ar` (ي/ك عربی)، `/persian-half` (نیم‌فاصله)، `/bertina?q=`، `/via-bertina`، `/login`، `/empty`. دادهٔ تست هرگز وارد دیتابیس واقعی نمی‌شود.
- **چه چیزی واقعاً اجرا شد (VERIFIED):** نرمالایزرهای فارسی همهٔ پیاده‌سازی‌ها (import پکیج برای Python، replica در node برای TS)، دتکتور gemini-3.8 روی HTML mock، تست‌های پذیرش mistral (۶/۶) و fable-5.2-max (۳۸/۴۶ در حالت fallback)، ممیزی egress استاتیک (grep)، شمارش واژه‌نامه/بذر، diff نزدیک‌مشابه‌ها.
- **چه چیزی اجرا نشد (صادقانه):** بیلد کامل Next برای هر پیاده‌سازی (نیاز به `npm install` جدا + Postgres) و اندازه‌گیری RAM/زمان تا اولین نتیجه انجام نشد — حدس زده نشده است. موتورهای Python که به باینری `httpx/dnsx/katana` یا `lxml` کامپایل‌شده نیاز دارند در این sandbox اجرا نشدند (باینری‌ها روی سیستم نیستند)؛ برای آن‌ها `READ` ثبت شده است. هیچ fetch زنده به Bertina/Chabokan/9craft انجام نشد.
- **Vendored/generated:** `var/`، `offline_bundle/`، `vendor/`، `pylibs/`، `node_modules/`، `.next/` خوانده نشدند مگر برای اندازه/لایسنس/نیاز. جزئیات در §۲ هر پیاده‌سازی.

### فهرست ۱۵ پیاده‌سازی (VERIFIED با `ls`/`du`)

| # | شناسه | پشته | حجم | فایل (بدون vendored) | LOC تقریبی |
|---|---|---|---|---|---|
| 1 | S-claude-fable-5.1-max | TS خالص + Postgres | 3.4M | 68 | 4393 |
| 2 | S-claude-fable-5.2-high | Next(SQLite) + Python `roozaneh` | 657K | 89 | 6553 |
| 3 | S-claude-fable-5.2-max | Next + Python `engine.py` | 29M (var 27M) | ~40 + vendored | 4237 |
| 4 | S-claude-opus-5.6 | TS خالص + Postgres | 699K | ~55 | 3752 |
| 5 | S-claude-opus-5.6-max | Next + Python `peyda` (Scrapy) | 589K | ~70 | 7238 |
| 6 | S-claude-opus-5.6-max(2) | Next(SQLite) + Python `roozaneh` | 613K | ~85 | 6229 |
| 7 | S-claude-opus-5.6-max(3) | Next + Python `rozaneh` | ~700K | ~80 | 7661 |
| 8 | S-claude-opus-5.6-max(4) | Next + Python `rozaneh` (گونهٔ دیگر) | 578K | ~75 | 7606 |
| 9 | S-claude-opus-5.6-xhigh | Next + Python تخت | 14M (bundle) | ~40 | 3473 |
| 10 | S-claude-sonnet-5.6-high | TS خالص + Postgres | 695K | ~55 | 3752 |
| 11 | S-gemini-3.8-flash-high | Next + Python | 265K | 33 | 4067 |
| 12 | S-gemini-4-carbon-high | Next + Python | 33M (pylibs) | ~35 + vendored | ~5000 (بدون vendored) |
| 13 | S-inkling-2-small | TS خالص + Postgres | ~600K | ~55 | 3802 |
| 14 | S-mistral-5-flash-max | Next + Python (کپی #3) | ~2M | ~40 | 3141 |
| 15 | S-muse-ember-max | TS خالص + Postgres | ~800K | ~50 | 5586 |

### نزدیک‌مشابه‌ها (VERIFIED با `diff -rq`)

- **#2 در برابر #6:** فقط ۵ فایل engine (`__main__.py`، `defaults.json`، `discover.py`، `schema.sql`، `text.py`) + `extra-sites.tsv` + `proxy.ts` + چند کامپوننت متفاوت است. یک معماری، یک تبار. جداگانه امتیاز داده شده ولی در مونتاژ فقط یکی انتخاب می‌شود.
- **#4 در برابر #10:** فقط ۱۰ فایل متفاوت (`search/route.ts`، `status/route.ts`، `App.tsx`، `SearchTab.tsx`، `guard.ts`، `net.ts`، `scheduler.ts`، `search.ts`، `store.ts`، `verify.ts`). یک موتور.
- **#3 در برابر #14:** `engine.py`/`store.py`/`config.py`/`offline_import.py`/`enrich_dictionary.py` هم‌نام؛ mistral نسخهٔ بریده‌شدهٔ fable-5.2-max است (3141 در برابر 4237 LOC).
- **#7 در برابر #8:** با وجود نام یکسان `rozaneh`، ماژول‌ها substantially متفاوت‌اند (`fa.py`/`indexer.py`/`server.py` در برابر `hazm_tables.py`/`netstate.py`/`store.py`/`api.py`). **دو تلاش جدا** هستند، نه کپی.

---

## ۱. جدول خلاصه — امتیاز هر پیاده‌سازی × هر مؤلفه (۰ تا ۵)

مؤلفه‌ها: **A** موتور راستی‌آزمایی (مهم‌ترین؛ «سایت زنده = مرده» بدترین باگ) · **B** فیلترینگ و تشخیص shutdown · **C** کرالر عمیق/صف/resume · **D** آداپتر Bertina · **E** استخراج لینک/دایرکتوری/بذر/منبع · **F** تگ‌گذاری/واژه‌نامه/نرمالایزر فارسی · **G** اسکیما/FTS5/override · **H** جست‌وجو/رتبه‌بندی · **I** UI (فارسی/RTL) · **J** باندل آفلاین/نصب · **K** آپارات/بله · **L** ایمنی (SSRF/تزریق/اجرا/مسیر/HTML) · **M** تست/کیفیت.

«اجرا» = آیا در این sandbox بدون بیلد کامل Next بالا آمد/تستش پاس شد (VERIFIED) یا فقط READ/CLAIMED.

| # | A | B | C | D | E | F | G | H | I | J | K | L | M | مجموع | اجرا |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 fable-5.1 | 4 | 4 | 4 | 3 | **5** | 3 | 4 | 3 | 4 | 3 | 0 | 4 | 3 | 45 | READ (نیاز به Postgres+build) |
| 2 fable-5.2-high | 4 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | **5** | 0 | 5 | 4 | 53 | READ (باینری httpx/dnsx نیست) |
| 3 fable-5.2-max | 3 | 4 | 4 | 3 | 3 | 4 | 3 | 3 | 3 | 4 | 0 | 4 | 4 | 42 | **VERIFIED 38/46 fallback** |
| 4 opus-5.6 | 4 | 4 | 4 | 4 | 3 | **5** | 4 | **5** | 4 | 3 | 0 | 4 | 4 | 48 | READ |
| 5 opus-max (peyda) | **5** | **5** | 5 | **5** | 4 | 4 | 5 | 4 | **5** | 4 | 0 | **5** | **5** | **58** | READ (توابع خالص VERIFIED) |
| 6 opus-max(2) | 4 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 5 | 0 | 5 | 4 | 53 | READ |
| 7 opus-max(3) | 5 | 5 | **5** | 4 | 4 | 4 | 5 | 4 | 5 | 4 | 0 | 5 | 4 | **55** | READ |
| 8 opus-max(4) | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 0 | 4 | 3 | 48 | READ |
| 9 xhigh | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 3 | 3 | 4 | 0 | 4 | 4 | 44 | READ (dns/lxml نیست) |
| 10 sonnet | 4 | 4 | 4 | 4 | 3 | 5 | 4 | 5 | 4 | 3 | 0 | 4 | 4 | 48 | READ (دوقلوی #4) |
| 11 gemini-3.8 | 3 | **2** | 3 | 2 | 2 | 3 | 3 | 3 | 3 | **0** | 0 | **2** | 2 | 28 | **VERIFIED: detector FP + import fail** |
| 12 gemini-4 | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 3 | 0 | 4 | 3 | 45 | **VERIFIED: bundle broken (lxml .so)** |
| 13 inkling | 3 | 3 | 4 | 3 | 4 | 4 | 4 | 4 | 5 | 1 | 0 | 4 | 4 | 43 | READ |
| 14 mistral | 4 | 4 | 4 | 3 | 3 | 3 | 3 | 3 | 3 | 4 | 0 | 4 | 4 | 42 | **VERIFIED 6/6** |
| 15 muse | 4 | 4 | 4 | 3 | 3 | 3 | 4 | 4 | 4 | 1 | 0 | 4 | 4 | 42 | READ |

**نکتهٔ K:** همه ۰ گرفتند چون هیچ‌کدام آپارات/بله را به‌عنوان منبع کشف اضافه نکرده‌اند. این **تصمیم درست** است (اسپک: منابع کشف فقط دیتابیس اولیه + لینک صفحات تأییدشده + منابع کاربر + Bertina است؛ دانلود/آرشیو خارج از دامنه است). امتیاز ۰ یعنی «قابلیت ندارد»، نه «اشتباه کرده». بهترین مستندسازی این تصمیم در #5 (`docs/REUSE.md:60`) و #7 (`docs/REUSE.md:62-64`) است — READ.

**نکتهٔ J برای #11:** هیچ اسکریپت bundle/install ندارد (VERIFIED با `ls`) — تنها پیاده‌سازی بدون مسیر آفلاین.

---

## ۲. بخش هر پیاده‌سازی — نقاط قوت، ضعف، قطعات قابل‌استفاده

### #1 — S-claude-fable-5.1-max (TS خالص + Postgres)

- **قوت‌ها:** راستی‌آزمایی چندمرحله‌ای کامل (DNS از همهٔ resolverهای داخلی → http/https × با/بدون www روی هر IP → retry با timeout طولانی → httpx → Chromium) با انتخاب «بهترین تلاش» (`src/lib/verify/checker.ts:1-10`، `RANK` در `:30`). طبقه‌بندی با fingerprintهای CheckFiltering/netcheck (`src/lib/verify/classify.ts:1-6`). بذر کامل و واقعی: `bootmortis-domains.txt` با ۱۲۷٬۰۶۸ خط + `chocolate4u-ir.txt` با ۵۷٬۵۵۹ خط + `mirava-mirrors_list.yaml` با ۷۸۱ خط (VERIFIED با `wc -l`). اسکیمای Postgres با ۱۳ جدول شامل `userOverrides`، `crawlFrontier`، `connectionLog` (`src/db/schema.ts`). UI فارسی/RTL کامل (`src/app/layout.tsx: <html lang="fa" dir="rtl">`).
- **ضعف‌ها:** واژه‌نامهٔ کوچک (fa ۳۰۹ + en ۱۸۵ = ۴۹۴ خط — VERIFIED)؛ نرمالایزر نیم‌فاصله را به `""` (چسبیده) تبدیل می‌کند پس `می‌خواهم` ≠ `می خواهم` (VERIFIED با replica در node + READ `src/lib/text/normalize.ts: ZERO_WIDTH → ""`). جست‌وجو با `ILIKE` است نه FTS (`src/lib/search.ts`) — کند و بدون رتبه‌بندی واقعی. Bertina فقط در ۵ فایل (READ).
- **قابل‌استفاده:** بذرها (`data/seed/*`) — standalone، بدون وابستگی. `src/lib/verify/checker.ts` + `classify.ts` — needs adapter (Postgres store). `src/lib/net/*` (dns/http/resolvers/tools) — standalone. `data/automaton.json` + `src/lib/text/ahocorasick.ts` — standalone.
- **Vendored:** ندارد (3.4M همه کد/دیتا است). لایسنس: template بدون لایسنس صریح (READ `package.json`).

### #2 — S-claude-fable-5.2-high (Next SQLite + Python `roozaneh`)

- **قوت‌ها:** کامل‌ترین باندل آفلاین (hashهای SHA256 در `engine/requirements.lock`، `bundle/versions.env`، اسکریپت‌های `build-bundle.sh`/`fetch-runtime.sh`/`install.sh` — READ). گارد shutdown با gateway که DNS فیلترشده را refuse می‌کند (`engine/roozaneh/gateway.py:99`، `netinfo.py:12 FILTER_NET`). کرالر `spider.py` + صف frontier + pause/resume. اسکیمای SQLite با FTS5 (`engine/roozaneh/schema.sql`). نرمالایزر VERIFIED (ي/ك و نیم‌فاصله هر دو درست).
- **ضعف‌ها:** تست پذیرش به netns + باینری‌های httpx/dnsx نیاز دارد — در sandbox اجرا نشد (READ). واژه‌نامه از `tools/build_dictionary.py` ساخته می‌شود (حجم نهایی READ نشد). دوقلوی #6 است.
- **قابل‌استفاده:** کل `engine/roozaneh/` — needs adapter (SQLite + gateway). `bundle/*` — standalone. `engine/roozaneh/schema.sql` — standalone.
- **Vendored:** ندارد (657K). لایسنس: بدون LICENSE صریح (READ).

### #3 — S-claude-fable-5.2-max (Next + Python `engine.py`)

- **قوت‌ها:** موتور یک‌فایلی بزرگ با dnsx/httpx/katana + fallback stdlib (`engine/engine.py:289-379`). تگ‌گذاری با pyahocorasick ماندگار روی دیسک (`engine/engine.py:379-477`). نرمالایزر VERIFIED. تست پذیرش ۴۶تایی با گزارش صادقانهٔ outgoing (VERIFIED اجرا: ۳۸/۴۶ در fallback).
- **ضعف‌ها (VERIFIED):** در fallback، ۸ تست می‌افتد: DNS فیلترشده → `unreachable` به‌جای `filtered`، نجات با resolver دوم، «حذف‌شده هرگز برنگردد»، و «automaton از دیسک لود شود» (pyahocorasick غایب → substring fallback). یعنی بدون باینری‌های bundle، موتور ضعیف‌تر می‌شود. اسکیمای Next فقط `app_settings` است (`src/db/schema.ts`) — دیتابیس واقعی در Python است (دوگانگی).
- **قابل‌استفاده:** `engine/engine.py` (Tagger + extract) — tightly coupled (config+store). `engine/config.py:38 normalize_persian` — standalone. `offline_bundle/` — standalone.
- **Vendored:** `var/` با ۲۷M (venv Python + Playwright + Chromium) و `offline_bundle/` با ۱.۸M (مرورگر + واژه‌نامه + بذر). اپ به آن‌ها نیاز دارد (باینری httpx/dnsx و Chromium). لایسنس: Playwright/Chromium Apache/MIT (READ).

### #4 — S-claude-opus-5.6 (TS خالص + Postgres)

- **قوت‌ها:** بهترین واژه‌نامهٔ واقعی: `data/dictionary.tsv` با ۷٬۵۵۸ خط (VERIFIED) + `tools/build_dictionary.py` + `tools/tagger.py` (pyahocorasick). جست‌وجو با `ts_rank` + بخش‌بندی صفحه + snippet (`src/engine/search.ts: searchIndex`). کرالر best-first با frontier و pause/resume. نرمالایزر VERIFIED. blocklist خارجی کامل در `src/engine/url.ts:7` (READ).
- **ضعف‌ها:** بذر ضعیف: فقط `data/chabokan-links.txt` با ۲۵ خط (VERIFIED) — بدون bootmortis/chocolate4u/mirava. FTS5 ندارد (Postgres `tsvector` است — انحراف از اسپک SQLite FTS5 ولی کاربردی). باندل نیاز به `apt` + دانلود Node در زمان ساخت دارد (`scripts/make-bundle.sh:15-20`).
- **قابل‌استفاده:** `data/dictionary.tsv` + `tools/build_dictionary.py` — standalone (بهترین واژه‌نامه). `src/engine/search.ts` — needs adapter. `src/engine/normalize.ts` — standalone. `src/engine/verify.ts` — needs adapter.
- **Vendored:** `vendor/python/pyahocorasick-2.3.1` (وِیل کوچک، MIT — READ). بقیه 699K.

### #5 — S-claude-opus-5.6-max (Next + Python `peyda` با Scrapy) — **بالاترین مجموع**

- **قوت‌ها:** راستی‌آزمایی ۵مرحله‌ای با «صف صبورانه» و تأیید مجدد شبکه قبل از ثبت `unreachable` (`engine/peyda/verify.py:1-11`، `PATIENT=12`). طبقه‌بندی ضد-مثبت‌کاذب: مقاله‌ای که فقط آدرس `10.10.34.x` را نقل می‌کند فیلتر نیست مگر iframe + متن کوتاه (`engine/peyda/classify.py: filtered_by`). Bertina با fallback رندر (`engine/peyda/spider.py:289-311` + تست `test_7_bertina_results_are_followed`). egress با `allow_private` فقط برای تست (`engine/peyda/egress.py:41`) و مرورگر با `unshare` (`engine/peyda/browser.py:45`). مستندات صادقانهٔ `docs/REUSE.md`، `CONNECTIONS.md`، `LIMITS.md`. UI با صفحهٔ connections.
- **ضعف‌ها:** Scrapy سنگین است (requirements با ۵۰+ پکیج — READ). تست کامل به باینری‌های httpx/dnsx/katana + Chromium نیاز دارد (در sandbox نبود — READ؛ توابع خالص VERIFIED). بذر snapshot کوچک است (chabokan ۳۱ خط).
- **قابل‌استفاده:** `engine/peyda/classify.py` — standalone (بهترین fingerprint). `engine/peyda/verify.py` — needs adapter. `engine/peyda/spider.py` (Bertina) — needs adapter. `engine/peyda/text.py` (`norm`) — standalone. `engine/peyda/egress.py` — standalone.
- **Vendored:** ندارد (589K). لایسنس: بدون LICENSE صریح (READ).

### #6 — S-claude-opus-5.6-max(2) (دوقلوی #2)

- **قوت‌ها/ضعف‌ها:** مثل #2 با تفاوت‌های کوچک (۵ فایل engine + بدون `proxy.ts` + بدون `extra-sites.tsv`). امتیازها عملاً برابر #2؛ در مونتاژ فقط یکی از #2/#6 انتخاب می‌شود (ترجیح با #2 چون `proxy.ts` و `extra-sites.tsv` را دارد).
- **قابل‌استفاده:** مثل #2. `engine/roozaneh/schema.sql` — standalone.
- **Vendored:** ندارد (613K).

### #7 — S-claude-opus-5.6-max(3) (Next + Python `rozaneh`) — **بهترین کرالر**

- **قوت‌ها:** کرالر با صف SQLite (pause/resume واقعی)، امتیازدهی لینک (`engine/rozaneh/urls.py:153 score_link`)، محدودیت عمق/صفحهٔ قابل‌تنظیم (`engine/rozaneh/config.py:39-47`). راستی‌آزمایی quick/long/browser با TCP knock (`engine/rozaneh/verify.py`). طبقه‌بندی ضد-مثبت‌کاذب (`engine/rozaneh/classify.py:9`). egress با `is_global` (`engine/rozaneh/egress.py:305`). UI با `dir="auto"`/`bdi` در همه‌جا (بهترین RTL — READ `src/components/*`). نرمالایزر `fa.py` VERIFIED.
- **ضعف‌ها:** تست کامل به باینری‌ها نیاز دارد (READ). باندل با `curl` در زمان ساخت (طبیعی است ولی باید در VM انجام شود).
- **قابل‌استفاده:** `engine/rozaneh/crawl.py` — needs adapter (بهترین صف). `engine/rozaneh/fa.py` — standalone. `engine/rozaneh/classify.py` — standalone. `engine/rozaneh/egress.py` — standalone.
- **Vendored:** ندارد. لایسنس: بدون LICENSE صریح.

### #8 — S-claude-opus-5.6-max(4) (گونهٔ دیگر `rozaneh`)

- **قوت‌ها:** مثل #7 ولی با `hazm_tables.py` (جداول ترجمهٔ Hazm) و `fold()` VERIFIED. `engine/rozaneh/netstate.py` برای تشخیص shutdown.
- **ضعف‌ها:** تست‌ها کمتر (`engine/tests/demo.py` + `test_acceptance.py` ۱۶K در برابر ۲۲K در #7). ماژول‌بندی متفاوت از #7 — در مونتاژ نباید هر دو `rozaneh` با هم قاطی شوند (نام یکسان، API متفاوت).
- **قابل‌استفاده:** `engine/rozaneh/text.py` (`fold`) — standalone. `engine/rozaneh/hazm_tables.py` — standalone.
- **Vendored:** ندارد (578K).

### #9 — S-claude-opus-5.6-xhigh (Next + Python تخت)

- **قوت‌ها:** ساختار تخت و ساده (`engine/*.py`)، نرمالایزر VERIFIED (`engine/config.py:76`)، تگ‌گذاری با ahocorasick (`engine/tagger.py`)، باندل با wheels + مرورگر (`offline_bundle/` ۱۴M). تست‌های `test_acceptance.py` + `test_e2e.py` + `test_leaks.py`.
- **ضعف‌ها:** واژه‌نامهٔ کوچک (`engine/dictionary.txt` ۳۱۲ خط — VERIFIED). تست به `dns` + `lxml.etree` نیاز دارد (در sandbox نبود — VERIFIED import fail). UI ساده‌تر (`src/components/app.tsx`).
- **قابل‌استفاده:** `engine/config.py` (`normalize`) — standalone. `engine/gate.py` — standalone. `engine/classify.py` — needs adapter.
- **Vendored:** `offline_bundle/` ۱۴M (مرورگر + wheels + واژه‌نامه). اپ به آن نیاز دارد.

### #10 — S-claude-sonnet-5.6-high (دوقلوی #4)

- **قوت‌ها/ضعف‌ها:** مثل #4 (واژه‌نامهٔ ۷٬۵۵۸ خطی، جست‌وجوی `ts_rank`، بذر ۲۵ خطی). در مونتاژ فقط یکی از #4/#10.
- **قابل‌استفاده:** مثل #4.
- **Vendored:** مثل #4.

### #11 — S-gemini-3.8-flash-high (Next + Python) — **ضعیف‌ترین**

- **قوت‌ها:** ساختار ساده، نرمالایزر عربی VERIFIED.
- **ضعف‌ها (VERIFIED):** دتکتور مقالهٔ «دربارهٔ فیلترینگ» را فیلتر می‌کند (مثبت‌کاذب — محتوای واقعی پنهان می‌شود)؛ نیم‌فاصله درست نیست؛ `verifier.py` به `httpx` نیاز دارد که vendored نیست (import fail VERIFIED)؛ هیچ باندل/install ندارد (J=0)؛ `src/app/page.tsx:816` از `dangerouslySetInnerHTML` با `hit.snippet` استفاده می‌کند (XSS — READ)؛ fallback به `socket.gethostbyname` (DNS کنترل‌نشده — READ `verifier.py: resolve_domain_domestic`). اسکیما فقط ۴ جدول (`src/db/schema.ts`).
- **قابل‌استفاده:** هیچ‌کدام توصیه نمی‌شود. `src/engine/normalizer.py` فقط برای مرجع (نیم‌فاصله‌اش غلط است).
- **Vendored:** ندارد (265K) — همین هم مشکل است (وابستگی‌ها گمشده‌اند).

### #12 — S-gemini-4-carbon-high (Next + Python)

- **قوت‌ها:** بذرهای کامل در `offline_bundle/seeds/` (bootmortis ۱۲۷٬۰۶۸ خط + mirava ۷۸۱ + awesome-iran — VERIFIED). راستی‌آزمایی چندمرحله‌ای با بررسی override اول و blocklist باینری (`engine/verifier.py: BINARY_EXTENSIONS`). نرمالایزر VERIFIED. FTS5 در ۶ فایل.
- **ضعف‌ها (VERIFIED):** باندل خراب است: `offline_bundle/pylibs/lxml` فاقد `.so` کامپایل‌شده است → روی Python 3.11 اجرا نمی‌شود (`ModuleNotFoundError: lxml.etree`). بذر chocolate4u فقط ۷۴ خط است (بریده‌شده — VERIFIED). تست پذیرش اجرا نشد.
- **قابل‌استفاده:** `offline_bundle/seeds/*` — standalone (ولی chocolate4u را از #1 بگیرید). `engine/normalizer.py` — standalone. `engine/verifier.py` (BINARY_EXTENSIONS) — standalone.
- **Vendored:** `offline_bundle/pylibs/` با ده‌ها پکیج (Playwright، trafilatura، lxml بدون .so، yaml و…). اپ به آن نیاز دارد ولی در وضعیت فعلی کار نمی‌کند. لایسنس: مخلوط MIT/Apache (READ).

### #13 — S-inkling-2-small (TS خالص + Postgres)

- **قوت‌ها:** بذر واقعی و بزرگ: `src/data/seed.json` با ۷۱٬۵۱۳ خط دامنهٔ واقعی (VERIFIED head). واژه‌نامهٔ ~۸۰۰ کلید در کد (`src/lib/dictionary.ts`) + Aho-Corasick (`src/lib/ahocorasick.ts`) + نرمالایزر VERIFIED. جست‌وجوی صادقانه با شمارش صفحات اسکن‌شده (`src/lib/search.ts`). UI عالی با صفحهٔ `about` (جدول REUSE)، batch check و status badge. `tagSuppressions` برای «Wrong tag» (`src/db/schema.ts`).
- **ضعف‌ها:** راستی‌آزمایی ساده‌تر (A=3). هیچ باندل آفلاین ندارد (J=1 — فقط `scripts/seed.mjs`). FTS5 ندارد (Postgres `tsvector`).
- **قابل‌استفاده:** `src/data/seed.json` — standalone (بذر دوم). `src/lib/persian.ts` — standalone. `src/lib/ahocorasick.ts` — standalone. `src/lib/dictionary.ts` — standalone.
- **Vendored:** ندارد.

### #14 — S-mistral-5-flash-max (کپی بریده‌شدهٔ #3)

- **قوت‌ها:** تست پذیرش stdlib-only با ۶/۶ پاس در ۰.۹ ثانیه (VERIFIED). باندل با `--no-index` و SHA256SUMS (`offline_bundle/install.sh:9`). نرمالایزر در `engine/config.py`.
- **ضعف‌ها:** «slow» فقط ۰.۱۸ ثانیه است (نه «خیلی کند» — VERIFIED در `engine/test_acceptance.py`). واژه‌نامهٔ ۳۱۲ خطی. عمق تست فقط ۴ لینک است (کافی ولی حداقلی). UI تک‌صفحه‌ای (`src/components/jostar-app.tsx`).
- **قابل‌استفاده:** `engine/test_acceptance.py` (الگوی تست سبک) — standalone. `offline_bundle/install.sh` — standalone.
- **Vendored:** `var/python/` (venv) + `offline_bundle/` (wheels + بذر). مثل #3.

### #15 — S-muse-ember-max (TS خالص + Postgres)

- **قوت‌ها:** راستی‌آزمایی با `BLOCKING_IPS` (`src/lib/verifier.ts:33`)، گارد (`src/lib/gate.ts`)، کرالر + jobs (`src/lib/crawler.ts`، `jobs.ts`)، نرمالایزر VERIFIED، صفحه‌های `architecture` و `tests` در UI.
- **ضعف‌ها:** واژه‌نامهٔ کوچک (`src/lib/dictionary.ts` ۲۰۲ خط — VERIFIED). بذر کوچک (`src/lib/seed-sites.ts`). هیچ باندل آفلاین ندارد (J=1).
- **قابل‌استفاده:** `src/lib/normalize.ts` — standalone. `src/lib/verifier.ts` (BLOCKING_IPS) — needs adapter. `src/lib/aho.ts` — standalone.
- **Vendored:** ندارد.

---

## ۳. بهترین منبع هر مؤلفه + نایب‌قهرمان (و چرا)

| مؤلفه | بهترین | نایب‌قهرمان | چرا |
|---|---|---|---|
| A راستی‌آزمایی | **#5 peyda/verify.py** | #7 rozaneh/verify.py | #5 پنج‌مرحله‌ای + صف صبورانه + تأیید شبکه قبل از `unreachable`؛ #7 knock + quick/long/browser. هر دو «بهترین تلاش می‌برد». |
| B فیلترینگ/shutdown | **#5 classify.py** | #7 classify.py | ضد-مثبت‌کاذب: نقل آدرس در مقالهٔ بلند فیلتر نیست. #11 دقیقاً همین باگ را دارد (VERIFIED). |
| C کرالر/صف/resume | **#7 crawl.py** | #5 spider.py | صف SQLite + امتیاز لینک + pause/resume واقعی. #5 Scrapy قدرتمند ولی سنگین‌تر است. |
| D Bertina | **#5 spider.py** | #7 crawl.py | #5 درخواست + fallback رندر + تست اختصاصی. |
| E بذر/منبع | **#1 data/seed/** | #13 seed.json | #1 هر سه منبع کامل (۱۲۷K+۵۷K+۷۸۱). #12 هم کامل است ولی chocolate4u بریده شده (۷۴ خط). |
| F تگ/واژه‌نامه/نرمالایزر | **#4/#10 dictionary.tsv** | #7 fa.py | ۷٬۵۵۸ خط واقعی در برابر ۳۰۰-۵۰۰ خط بقیه. نرمالایزرها همه (به‌جز #1/#11) VERIFIED درست‌اند. |
| G اسکیما/FTS5/override | **#2/#6 schema.sql** | #5 db.py | SQLite FTS5 مطابق اسپک + جدول‌های جدا + override دائمی. |
| H جست‌وجو/رتبه | **#4/#10 search.ts** | #5 search.py | `ts_rank` + بخش صفحه + snippet. بقیه ILIKE یا FTS ساده‌اند. |
| I UI | **#7 (bidi)** | #13 (about/batch) | #7 `dir=auto`/`bdi` در همه‌جا؛ #13 صفحهٔ REUSE + batch check. |
| J باندل آفلاین | **#2 bundle/** | #5 build-bundle | hashهای SHA256 + versions پین‌شده + install بدون شبکه. |
| K آپارات/بله | **هیچ‌کدام** (همه ۰) | #5 docs | عدم پشتیبانی درست است؛ #5 بهترین مستندسازی تصمیم را دارد. |
| L ایمنی | **#7 egress.py** | #5 egress.py | `is_global` + `allow_private` فقط تست + مرورگر sandbox. |
| M تست/کیفیت | **#5 test_acceptance.py** | #2 acceptance.py | lab + fake_iran + پوشش کامل ۷ سناریو. |

---

## ۴. جمع‌بندی برای مونتاژ (خلاصه — جزئیات در ASSEMBLY_PLAN.md)

- **پایهٔ پیشنهادی: #5 (S-claude-opus-5.6-max، peyda/Scrapy)** — بالاترین مجموع (۵۸)، بهترین A/B/D/L/M، SQLite FTS5 مطابق اسپک، مستندات صادقانه. ریسک: Scrapy سنگین است.
- **جایگزین سبک‌تر: #7 (S-claude-opus-5.6-max(3)، rozaneh)** — مجموع ۵۵، بهترین C، بدون Scrapy (فقط httpx). اگر لپ‌تاپ ضعیف است، این پایه بهتر است.
- **قطعات برتر از منابع دیگر (فقط ۳ منبع اضافه، نه ۱۵):** بذر از #1، واژه‌نامه از #4، باندل از #2. بقیه از پایه می‌آید.
- **هیچ‌کدام کامل نیست:** واژه‌نامهٔ «خیلی بزرگ» فقط در #4/#10 هست؛ بذر کامل فقط در #1/#12 هست؛ باندل سالم فقط در #2/#5 هست. مونتاژ باید این سه را ترکیب کند.
- **باگ‌های بحرانی برای رفع در مونتاژ:** مثبت‌کاذب فیلتر در #11 (VERIFIED)، نیم‌فاصله در #1/#11 (VERIFIED)، باندل خراب #12 (VERIFIED)، fallback ضعیف #3 (VERIFIED).

---

## ۵. فایل‌های همراه

- `ASSEMBLY_PLAN.md` — پایه، فایل‌به‌فایل، تعارض‌ها، ترتیب مونتاژ با تست بعد از هر گام، قابلیت‌های گمشدهٔ همه، ساده‌سازی استک.
- `components.json` — هر قطعهٔ قابل‌استفاده با منبع/مسیر/امتیاز/وابستگی/لایسنس/سختی استخراج/سطح شواهد.
- `testkit/` — سرور mock + اسکریپت تست مشترک. `results/` — نتایج خام.
- `PROGRESS.md` — فهرست ۱۵ پیاده‌سازی + وضعیت.
