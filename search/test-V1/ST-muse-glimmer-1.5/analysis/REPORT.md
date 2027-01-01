# گزارش تحلیل ۱۵ پیاده‌سازی — موتور جستجوی اینترانت فقط در زمان قطعی

> **دامنهٔ این فاز:** فقط تحلیل و گزارش. هیچ پیاده‌سازی‌ای ادغام، اصلاح یا بازنویسی نشده است.
> مخزن: `https://github.com/anatal3/repair3d`، commit `fcbb80b` (`search-v1`)، پوشهٔ `search/` با ۱۵ زیرپوشه.
> نام پوشه‌ها (مدل) در امتیازدهی نادیده گرفته شده است؛ امتیازها فقط بر اساس کد خوانده‌شده و تست اجراشده داده شده‌اند.
> سطوح شواهد: **VERIFIED** = اجرا شد (کپی ایزوله در `/tmp/work/sandbox`، بدون root و بدون secret)؛ **READ** = فقط بازبینی کد؛ **CLAIMED** = فقط ادعای README/گزارش خود مدل.
> **هشدار کلی:** هیچ‌یک از ۱۵ برنامهٔ کامل Next.js نصب/بیلد/استارت نشد (نیازمند `npm install` + PostgreSQL + باینری‌های Go و Chromium). آنچه اجرا شد، موتورهای Python و توابع خالص دسته‌بندی است. جدول «اجرا می‌شود؟» صادقانه این را نشان می‌دهد.

---

## ۱. جدول خلاصه امتیازها

امتیاز هر جزء ۰ تا ۵ است (۵ = کامل و اثبات‌شده، ۰ = غایب/جعلی). جزء A مهم‌ترین است.

| پیاده‌سازی | A راستی‌آزمایی | B فیلتر/شات‌داون | C کراول | D برتینا | E دیتابیس اولیه | F برچسب/نرمال‌سازی | G پایگاه داده | H جستجو | I رابط | J باندل آفلاین | K آپارات/باله | L امنیت | M تست/کیفیت | اجرا (کامل) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| S-claude-fable-5.1-max | 4 | 4 | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 2 | 0 | 4 | 3 | **نامعلوم** |
| S-claude-fable-5.2-high | 5 | 5 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 3 | 0 | 4 | 4 | **نامعلوم** |
| S-claude-fable-5.2-max | 5 | 5 | 5 | 5 | 4 | 4 | 5 | 4 | 3 | 4 | 0 | 5 | 5 | **نامعلوم** (موتور: VERIFIED) |
| S-claude-opus-5.6 | 5 | 4 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 0 | 5 | 4 | **نامعلوم** |
| S-claude-opus-5.6-max | 4 | 4 | 4 | 3 | 4 | 4 | 5 | 4 | 4 | 3 | 0 | 4 | 4 | **نامعلوم** (دسته‌بندی: VERIFIED) |
| S-claude-opus-5.6-max(2) | 5 | 5 | 4 | 3 | 3 | 4 | 5 | 4 | 4 | 3 | 0 | 4 | 4 | **نامعلوم** (دسته‌بندی: VERIFIED) |
| S-claude-opus-5.6-max(3) | 4 | 5 | 5 | 4 | 4 | 5 | 5 | 4 | 4 | 4 | 0 | 4 | 4 | **نامعلوم** (بدون runtime: خراب) |
| S-claude-opus-5.6-max(4) | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 3 | 4 | 3 | 0 | 4 | 3 | **نامعلوم** |
| S-claude-opus-5.6-xhigh | 5 | 5 | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 5 | 0 | 3 | 5 | **نامعلوم** (موتور: VERIFIED) |
| S-claude-sonnet-5.6-high | 4 | 3 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 0 | 4 | 4 | **نامعلوم** |
| S-gemini-3.8-flash-high | 4 | 1 | 3 | 4 | 3 | 3 | 4 | 3 | 3 | 2 | 0 | 2 | 4 | **نامعلوم** (موتور: VERIFIED) |
| S-gemini-4-carbon-high | 4 | 4 | 5 | 4 | 4 | 3 | 5 | 4 | 3 | 3 | 0 | 3 | 3 | **نامعلوم** |
| S-inkling-2-small | 4 | 3 | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 2 | 0 | 4 | 3 | **نامعلوم** |
| S-mistral-5-flash-max | 4 | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 3 | 4 | 0 | 3 | 3 | **نامعلوم** (موتور: VERIFIED) |
| S-muse-ember-max | 3 | 3 | 4 | 4 | 3 | 3 | 3 | 3 | 4 | 1 | 0 | 4 | 3 | **نامعلوم** |

**دو جفت نزدیک به هم (اثبات‌شده با هش فایل):**

- `S-claude-fable-5.2-high` ↔ `S-claude-opus-5.6-max(2)`: ۴۹ فایل کاملاً یکسان (Jaccard=۷۶٫۶٪)، پوشش مسیر ۹۸٫۴٪. موتور `roozaneh` یکی است؛ `fable-5.2-high` بهتر است (کشف آدرس‌های متنی `written()` و رفتار دایرکتوری در `discover.py` که در (2) حذف شده).
- `S-claude-opus-5.6` ↔ `S-claude-sonnet-5.6-high`: پوشش مسیر ۱۰۰٪، ۳۱ فایل یکسان (Jaccard=۷۳٫۸٪). `opus-5.6` بهتر است: گارد `networkDown` و رد ضبط هنگام `inconclusive` در sonnet حذف شده.
- `S-claude-fable-5.2-max` و `S-mistral-5-flash-max` یک خانواده‌اند (موتور ۸۶KB در برابر ۴۷KB)؛ نسخهٔ fable ابرمجموعه است.
- خط `opus-5.6-max` → `(3)` → `(4)`: خانوادهٔ peyda → rozaneh؛ (3) و (4) از نظر ماژول‌ها کاملاً متفاوت‌اند.

**کد vendored/تولیدشده (حذف‌شده از تحلیل، اما گزارش‌شده):** `var/` در fable-5.2-max (۲۷MB، Python محیطی + Chromium headless-shell) و mistral (۲۹MB)؛ `offline_bundle/` در gemini-4 (۳۳MB pylibs)، fable-5.2-max (۱٫۸MB) و xhigh (۱۴MB، Node+Chromium)؛ `vendor/python` در opus-5.6 و sonnet (۳۴KB، فقط dist-infoِ pyahocorasick 2.3.1، MIT). هیچ پوشه‌ای فایل LICENSE ندارد جز همان dist-infoها — مجوز «فایل‌های خود مدل» در هیچ‌کدام مشخص نیست.

---

## ۲. نتایج تست اشتراکی (VERIFIED)

کیت تست در `analysis/testkit/` است (سرور mock فقط loopback + harness دسته‌بندی). اجرا روی **کپی** در `/tmp/work/sandbox` با وابستگی‌ها فقط در `/tmp/work/sandbox/pylibs`؛ هیچ برنامه‌ای به شبکهٔ واقعی وصل نشد.

### الف) harness دسته‌بندی (`results-classify.txt`)
| موتور | سالم | CAPTCHA | فیلتر iframe | 403 | خالی | دیوار ورود |
|---|---|---|---|---|---|---|
| roozaneh (fable-5.2-high = max(2)) | ✅ working | ✅ unknown | ✅ filtered | ✅ unknown | ✅ unknown | ✅ unknown |
| xhigh | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| peyda (opus-5.6-max) | ✅ | ✅ | ✅ | ✅ | ❌ **working** | ✅ |
| detector gemini-3.8 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**باگ VERIFIED در peyda:** `engine/peyda/classify.py` تابع `judge` — صفحهٔ خالی HTTP 200 با `via != "browser"` به working می‌رسد (شرط خالی‌بودن فقط برای مرورگر/بدنهٔ خالص بررسی می‌شود). نرمال‌سازی نیم‌فاصله در هر سه موتور Python «مساوی» نمی‌شود (`کتاب‌خانه` → `کتاب خانه` ≠ `کتابخانه`)؛ هر سه به متغیرهای جانبی (`joined()`/`joined_forms`/`Term.variants`) تکیه می‌کنند — نه یک اشتباه، بلکه معماری.

### ب) سوئیت‌های پذیرش خود مدل‌ها (فقط موتور Python، با وابستگی‌های نصب‌شده در sandbox)
- **fable-5.2-max:** ۴۶/۴۶ OK (دومین اجرا، درخت کامل). اجرای اول ۳۶/۴۶ بود چون فقط `engine/` کپی شده بود و `ROOT` اشتباه افتاد (آثار `empty dictionary` و `dns-no-answer`) — مصنوع harness، نه باگ کد. تست‌ها: کند ۱۲ثانیه‌ای، دارایی خراب، CAPTCHA، فیلتر ۲۰۰، pytorch چهار لینک عمیق، حذف دائمی، mark-working، wrong-tag، توقف/ادامه، حد صفحه.
- **xhigh:** ۲۸/۳۱. سه شکست (`test_16` مرورگر، `test_21` dnsx/httpx واقعی، `test_22` لینک اسکریپتی) فقط به نبود باینری Chromium/dnsx/httpx در sandbox مربوط است؛ منطق هسته سالم است.
- **gemini-3.8:** ۷/۷ `all_passed: true` (صفحه سالم/کند/دارایی خراب/CAPTCHA/فیلتر/pytorch چهارعمقی/ایزولاسیون DB).
- **mistral:** ۶/۶ (سوئیت کوچک).
- **(3):** **VERIFIED نشد.** بدون runtime همراه (باینری‌های httpx/dnsx) همهٔ سایت‌ها `unreachable` شدند و سوئیت در `load_ms=None` کرش کرد. `engine/reports/acceptance.json` (ادعای ۶۲/۶۲) فقط **CLAIMED** است.
- **روند اجرا برای همهٔ ۱۵:** هیچ‌یک از برنامه‌های کامل Next.js نصب/استارت نشد (نیازمند `npm install` + PostgreSQL + باینری‌ها). اسکریپت‌های نصب فقط خوانده شد (READ).

---

## ۳. بخش هر پیاده‌سازی

### ۳.۱ S-claude-fable-5.1-max — TypeScript خالص + PostgreSQL
- **نقاط قوت:** بررسی چندمرحله‌ای با سنجش DNS از همهٔ رزولورهای داخلی و سنج (IP pinning) در `src/lib/verify/checker.ts`؛ بهترین نتیجه می‌برد (`RANK`)؛ تشخیص فیلتر با iframe/متن فارسی در `classify.ts` (READ)؛ برتینا با parse جریان React و fallback مرورگر در `src/lib/sources/index.ts:25`؛ جبههٔ DB با توقف/ادامه و hit سطح بخش در `src/lib/crawl/engine.ts`؛ اسکریپت‌های `tools.ts` با `execFile` آرگومانی (بدون shell).
- **نقاط ضعف:** پایگاه داده PostgreSQL است، نه SQLite/FTS5 (مشخصات)؛ دیکشنری فقط ۴۹۴ واژه (`data/dictionary/fa.txt` ۳۰۹ + `en.txt` ۱۸۵)؛ نصب نیازمند `sudo -u postgres` و tarball با `node_modules` (بدون باینری‌های Go).
- **قابل استفاده:** `src/lib/verify/classify.ts` و `checker.ts` (مستقل)، `src/lib/crawl/engine.ts` (نیازمند adapter به SQLite)، `src/lib/text/ahocorasick.ts` (TS).

### ۳.۲ S-claude-fable-5.2-high — موتور Python `roozaneh` + SQLite (بهترین نسخه از دوقلو)
- **نقاط قوت:** دسته‌بندی VERIFIED ۷/۷ با قوانین حساس به اندازهٔ صفحه (مقالهٔ دربارهٔ فیلترینگ ≠ فیلتر) در `engine/roozaneh/classify.py`؛ گارد TLS با گواهی معتبر + تشخیص انترسپت 192.0.2.1 و تازگی ۹۰ ثانیه در `guard.py`؛ `schema.sql` با `pages_fts`+`links_fts` و ستون `joined` نیم‌فاصله؛ تگ `Tagger` با `ahocorasick.save` و جدول hazm مشترک TS/Python در `chars.json`؛ `discover.py` با `written()` برای آدرس‌های متنی.
- **نقاط ضعف:** `engine/seed/dictionary.tsv.gz` در پوشه نیست (باید با `tools/build_dictionary.py` ساخته شود)؛ باینری‌های httpx/dnsx و Chromium همراه نیستند (باندل فقط اسکریپت fetch دارد)؛ `marshal.loads` برای متای اتوماتون (فقط فایل محلی، ریسک کم).
- **قابل استفاده:** `engine/roozaneh/classify.py`، `guard.py`، `tagger.py`، `schema.sql`، `text.py` — همگی مستقل.

### ۳.۳ S-claude-fable-5.2-max — موتور Python «جُستار» (پیشنهاد پایه)
- **نقاط قوت:** تنها موتور با **۴۶/۴۶ تست پذیرش VERIFIED** در sandbox؛ ترتیب دسته‌بندی «فیلتر اول» و `visible < 1500` برای الگوهای ضعیف (`engine/engine.py:97-862`)؛ گیت با canary TLS + guard `192.0.2.1` + حالت `inconclusive` قفل‌کننده (`engine.py:714-895`)؛ `store.py` دقیقاً مطابق مشخصات (جداول + FTS5 با fallback trigram→unicode61 + `user_overrides` + حسابرسی `outgoing_connections`)؛ تگ با `_no_pickle` و اتوماتون ذخیره‌شده با sha256 (`engine.py:381-478`)؛ بلاک‌لیست رزولورهای خارجی در `config.py:195-203`.
- **نقاط ضعف:** دیکشنری فقط ۵۴۸ واژه؛ رابط کاربری یک فایل بزرگ `src/components/jostar-app.tsx` (کم‌پولیش‌تر)؛ Next فقط یک route `[action]` دارد (UI در یک کامپوننت).
- **قابل استفاده:** کل `engine/` به‌عنوان پایه؛ `offline_bundle/` (Chromium + SHA256SUMS).

### ۳.۴ S-claude-opus-5.6 — TypeScript + PostgreSQL (بهترین رابط TypeScript)
- **نقاط قوت:** `verify.ts` با دورهای کامل/بلند، `brokenAssets`، گارد `networkDown` (اگر شبکهٔ خودمان قطع است، هیچ‌کدام ثبت نمی‌شود)؛ جستجو با `phraseto_tsquery` + `ts_rank` و hit سطح بخش در `search.ts`؛ برتینا با render fallback؛ `net.ts` تنها خروجی HTTP/DNS با لاگ همهٔ اتصالات و `hooks` فقط برای تست.
- **نقاط ضعف:** PostgreSQL/tsvector به‌جای SQLite/FTS5؛ بدون باندل کامل (نصب‌کنندهٔ .deb واقعی دارد اما اینجا اجرا نشد)؛ `tools/tagger.py` از `pickle.loads` استفاده می‌کند.
- **قابل استفاده:** `src/engine/search.ts` (ایدهٔ رتبه‌بندی بخش)، `src/engine/net.ts` (مدل لاگ اتصال)، `data/dictionary.tsv` (۷۵۵۸ واژه — بزرگ‌ترین دیکشنری).

### ۳.۵ S-claude-opus-5.6-max — موتور Python `peyda`
- **نقاط قوت:** `db.py` با سه FTS5 (`pages/links/sites`) + صف و حسابرسی egress؛ `classify.py` با تمایز «صفحهٔ دربارهٔ فیلترینگ» از فیلتر واقعی؛ اسکن snapshotهای chabokan/9craft در `engine/data/snapshots/`.
- **نقاط ضعف:** **باگ VERIFIED:** صفحهٔ خالی ۲۰۰ → working (`classify.py:judge`، شرط خالی فقط وقتی `via == "browser"`). دیکشنری فقط ۲۱۳ واژه (`core.tsv`).
- **قابل استفاده:** `engine/peyda/db.py` (طرح FTS5)، `engine/peyda/classify.py` (بعد از اصلاح باگ).

### ۳.۶ S-claude-opus-5.6-max(2) — دوقلوی fable-5.2-high
- همان موتور `roozaneh`؛ `discover.py` فاقد `written()` و `text.py` فاقد متغیر چسبیدهٔ `کتاب خانه`→`کتابخانه` است. برای مونتاژ استفاده نشود — نسخهٔ بهتر fable-5.2-high موجود است.

### ۳.۷ S-claude-opus-5.6-max(3) — موتور `rozaneh` با `server.py` و `acceptance.json`
- **نقاط قوت:** سوئیت ۶۲تستی (CLAIMED) با mocknet کامل (گواهی TLS، windows-1256)؛ `egress.py`/`guard.py` جدا؛ گزارش JSON همراه.
- **نقاط ضعف:** در sandbox بدون runtime همراه همهٔ بررسی‌ها `unreachable` شد — وابستگی سخت به باینری‌های bundled؛ `pickle.loads` در `tagger.py:61`. قابل VERIFIED نیست.
- **قابل استفاده:** `engine/tests/mocknet.py` (به‌عنوان مرجع کیت تست)، `engine/rozaneh/classify.py` (READ).

### ۳.۸ S-claude-opus-5.6-max(4) — بازآرایی (4) به `api.py` سوکت یونیکس
- **نقاط قوت:** `store.py` ۷۲۳ خطی؛ `hazm_tables.py` با ذکر مجوز MIT؛ `netstate.py` با منطق «دو کشور» برای canary.
- **نقاط ضعف:** ماژول‌ها نسبت به (3) تقریباً بازنویسی شده‌اند (مقایسه دشوار)؛ بدون سوئیت پذیرش کامل همراه (فقط `test_acceptance.py` + `mockworld.py`)؛ `pickle.loads` در `tagger.py:46-47`.

### ۳.۹ S-claude-opus-5.6-xhigh — «جُستار» سبک + بهترین نصب‌کننده
- **نقاط قوت:** `gate.py` با شش IP ثابت و نیاز به ۲ موفقیت (ضد whitelist)؛ دسته‌بندی VERIFIED ۷/۷ و سوئیت ۲۸/۳۱؛ `install.sh` آفلاینِ بدون root با SHA256 و `pip --no-index` (بهترین J)؛ `test_leaks.py` برای نشت دادهٔ تست.
- **نقاط ضعف:** دیکشنری فقط ۳۱۲ واژه؛ `test_e2e.py:87` از `subprocess.run(..., shell=True)` استفاده می‌کند (فقط تست، اما الگوی خطرناک)؛ `tagger.py` از `pickle.loads` استفاده می‌کند.

### ۳.۱۰ S-claude-sonnet-5.6-high — دوقلوی opus-5.6 با گارد ضعیف‌تر
- همان ساختار؛ در `verify.ts` گارد `networkDown` حذف و در `store.ts:110` ضبط نتایج `inconclusive` مجاز شد — خلاف اصل «اگر اتصال بین‌المللی باشد، چیزی ثبت نکن». دیکشنری ۷۵۵۸ واژه مشترک. برای مونتاژ استفاده نشود.

### ۳.۱۱ S-gemini-3.8-flash-high — موتور Python کوچک + UI تک‌فایلی
- **نقاط قوت:** `detector.py` VERIFIED ۷/۷ و سوئیت پذیرش ۷/۷؛ `db.py` کامل FTS5 + overrides؛ رزولورهای داخلی صریح در `connectivity.py`.
- **نقاط ضعف بحرانی:** `connectivity.py:35,72` — `force_shutdown_mode: True` به‌صورت پیش‌فرض، یعنی «حالت شات‌داون» حتی وقتی پروب خارجی جواب می‌دهد، ضبط را آزاد می‌کند؛ خلاف «بدون حالت عادی/آزمایشی». `src/app/page.tsx:816` از `dangerouslySetInnerHTML` روی `hit.snippet` استفاده می‌کند (XSS از محتوای خزش‌شده). UI در یک فایل ۸۰۰+ خطی.
- **قابل استفاده:** `src/engine/detector.py`، `src/engine/db.py` (فقط با رفع bypass).

### ۳.۱۲ S-gemini-4-carbon-high — بزرگ‌ترین موتور Python
- **نقاط قوت:** `verifier.py` ۹۱۴ خطی و `db.py` ۱۲۵۸ خطی؛ کراول با `step_budget` و توقف/ادامه واقعی؛ `shutdown_guard.py` با بلاک‌لیست کامل رزولورهای خارجی؛ `offline_bundle/pylibs` ۳۳MB.
- **نقاط ضعف:** گیت فقط TCP خام (نه TLS گواهی‌دار)؛ دیکشنری کوچک (`dictionary_data.py` ۱۴۶ خط)؛ اجرا نشد (READ).

### ۳.۱۳ S-inkling-2-small — TypeScript + PostgreSQL، رابط غنی
- **نقاط قوت:** `effective.ts` سندیزهٔ دقیق اولویت `mark_working`؛ seed.json با ۷۱٬۵۱۳ خط؛ Aho-Corasick TS با ذخیره‌سازی اتوماتون؛ Bertina در `crawl.ts:408` با seed از سایت‌های working.
- **نقاط ضعف:** گیت فقط `fetch` HTTP به کاناری‌هاست (بدون TLS گواهی‌دار)؛ PostgreSQL، نه SQLite/FTS5؛ دیکشنری کوچک (۹KB). صریحاً آپارات/باله را رد می‌کند (`about/page.tsx:29`).

### ۳.۱۴ S-mistral-5-flash-max — زیرمجموعهٔ fable-5.2-max
- موتور کوچک‌تر (۴۶KB) با سوئیت ۶تستی که همه گذشت (VERIFIED). باندل آفلاین + SHA256 دارد. برای مونتاژ استفاده نشود — ابرمجموعهٔ fable-5.2-max موجود است.

### ۳.۱۵ S-muse-ember-max — TypeScript + PostgreSQL، بدون مرورگر هدلس
- **نقاط قوت:** گیت با کاناری Google/Cloudflare و لاگ `connections`؛ `verifier.ts` با فهرست IP فیلتر 10.10.34.34–36؛ Aho TS.
- **نقاط ضعف:** مرورگر هدلس ندارد (`headless_browser: 0`) — سایت‌های JS-only پوشش داده نمی‌شوند؛ گیت TCP فقط و `strictGate` قابل‌تغییر (bypass)؛ بدون اسکریپت نصب/باندل (J=1).

---

## ۴. بهترین منبع هر جزء (و دوم)

| جزء | بهترین | دوم | چرا |
|---|---|---|---|
| A راستی‌آزمایی | **fable-5.2-max** `engine/engine.py:classify` | roozaneh (fable-5.2-high) `classify.judge` | هر دو VERIFIED؛ fable در یک فایل کامل با ترتیب «فیلتر اول» و تست ۴۶/۴۶. roozaneh قوانین حساس به اندازه دارد اما نیازمند باینری‌های خارجی است. |
| B فیلتر/شات‌داون | **fable-5.2-max** `evaluate_gate` | xhigh `gate.py` | TLS گواهی‌دار + `192.0.2.1` + قفل `inconclusive`؛ xhigh با NEEDED=2 ضد whitelist است اما بدون re-probe تأییدی. |
| C کراول | **fable-5.2-max** (صف DB + pause/resume) | gemini-4 `crawler.py` | صف در SQLite با تست واقعی؛ gemini-4 با step_budget خوب است اما اجرا نشد. |
| D برتینا | **fable-5.1** `sources/index.ts` (parse جریان + Chromium) | fable-5.2-max `engine.py` | fable-5.1 دقیق‌ترین پارسر صفحهٔ برتینا را دارد؛ موتور fable-max هم VERIFIED است. |
| E دیتابیس اولیه | **fable-5.1** `data/seed/` (bootmortis ۱۲۷k + chocolate4u ۵۷k + Mirava) | fable-5.2-max `offline_bundle/initial/` | دادهٔ واقعیِ همراه، نه فقط اسکریپت دانلود. |
| F برچسب/نرمال‌سازی | **fable-5.2-high** `tagger.py`+`chars.json` | opus-5.6 `data/dictionary.tsv` | اتوماتون ذخیره‌شده + hazm مشترک؛ opus دیکشنری ۷۵۵۸ واژه‌ای دارد (فقط داده، نه کد). |
| G پایگاه داده | **fable-5.2-max** `engine/store.py` | fable-5.2-high `schema.sql` | هر دو FTS5 + overrides؛ store.py شامل صف کراول و حسابرسی است. |
| H جستجو | **opus-5.6** `src/engine/search.ts` (ts_rank + بخش) | fable-5.2-max `store.py` (MATCH) | رتبه‌بندی بخش فقط در PostgreSQL؛ در SQLite با FTS5 باید بازطراحی شود. |
| I رابط | **inkling** (رابط فارسی غنی) | fable-5.1 `SearchView.tsx` | inkling از نظر صفحه‌بندی کامل‌تر است؛ اما هر دو PG. |
| J باندل آفلاین | **xhigh** `install.sh` | fable-5.2-max `offline_bundle/` | نصب بدون root/شبکه با checksum؛ fable-max Chromium واقعی همراه دارد. |
| K آپارات/باله | **هیچ‌کدام** | — | ۰ از ۱۵. باید از صفر ساخته شود (یا آگاهانه حذف شود). |
| L امنیت | **fable-5.2-max** (بدون pickle بارگیری، execFile آرگومانی) | opus-5.6 `net.ts` (تنها خروجی) | هر دو از pickle و shell پرهیز می‌کنند؛ بقیه حداقل یکی از این دو را دارند. |
| M تست/کیفیت | **fable-5.2-max** `test_acceptance.py` ۴۶/۴۶ | xhigh `test_acceptance.py` ۲۸/۳۱ | تنها دو سوئیت با پوشش کامل و اجرا در sandbox. |

---

## ۵. محدودیت‌ها و صادقانه‌نگاری

1. **اجرا نشد:** هیچ برنامهٔ کامل Next.js نصب/بیلد/استارت نشد (نیازمند `npm install` + PostgreSQL + باینری‌های Go/Chromium). امتیازهای UI/باندل از بازبینی کد است (READ)، نه اجرا.
2. **آزمایش‌های (3) و roozaneh بدون runtime:** بدون باینری‌های bundled، همهٔ بررسی‌ها `unreachable` شد؛ ادعای ۶۲/۶۲ در `acceptance.json` فقط CLAIMED است.
3. **اتصالات خروجی در این فاز:** فقط کلون GitHub + نصب بسته‌های Python در `/tmp/work/sandbox/pylibs` (lxml, w3lib, dnspython, httpx, trafilatura, pyahocorasick, beautifulsoup4). هیچ پیاده‌سازی به شبکهٔ واقعی وصل نشد.
4. **مجوزها:** در هیچ پوشه‌ای LICENSE وجود ندارد (جز dist-infoِ pyahocorasick). مجوزهای نقل‌شده در کامنت‌ها (crawl4ai Apache-2.0، hazm MIT، ProjectDiscovery MIT) خوانده شد ولی از upstream راستی‌آزمایی نشد.
5. **نام مدل‌ها نادیده گرفته شد؛** امتیازها فقط از کد/اجرا آمده‌اند. سه دوقلو/خانواده در بخش ۱ مشخص است.
