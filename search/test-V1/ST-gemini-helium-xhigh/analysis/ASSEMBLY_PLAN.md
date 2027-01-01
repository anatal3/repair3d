# برنامه مونتاژ فاز بعد (ASSEMBLY_PLAN)

این سند نقشه راه دقیق و کم‌ریسک برای مونتاژ نسخه نهایی **موتور جست‌وجوی زمان قطعی** (Ubuntu روی HP ZBook 15 G3) از روی تحلیل ۱۵ پیاده‌سازی است. **در این فاز هیچ ادغام یا بازنویسی انجام نشده است** و منتظر تأیید شما می‌ماند.

---

## ۱. انتخاب یک پایه واحد (Base) و دلیل

### پایه اصلی پیشنهادی: **`IMP-03` (`S-claude-fable-5.2-max` — `jostar`)**

**چرا `IMP-03` به جای `IMP-02` (که امتیاز تئوری ۴.۲ در برابر ۴.۰ داشت)؟**
1. **تنها پایه زنده و ثابت‌شده روی stdlib:** `IMP-03` در کیت آزمون جعبه‌سیاه مشترک **۱۱ از ۱۲ آزمون را به صورت زنده و واقعی با Python 3.11 stdlib گذراند** (`healthy`, `slow`, `incomplete`, `captcha_403`, `filtered` متنی و iframe-only, `unreachable` بسته و hang, `pytorch` عمق ۴ در `204.5 ms`, `repeat_search_local`, `pause_resume` واقعی روی SQLite, `overrides_persist`, `persian_variants`). در مقابل، `IMP-02` حتی برای import یک ماژول تایید/دسته‌بندی به `certifi`، `lxml`، `scrapy`، `twisted`، `scrapy-playwright`، `dnspython`، `trafilatura` و `pyahocorasick` نیاز دارد.
2. **امنیت بدون سازش در تگ‌زن و تست:** `IMP-03` تنها موتوری است که هیچ `pickle.loads` ندارد (`engine/engine.py:381-382` با `_no_pickle` و ذخیره شناسه‌های عددی در `pyahocorasick`)، CLI آن loopback را مسدود می‌کند (`cli_blocks_loopback=True`)، و حالت `harness` آن اجرای هر هدف غیر-loopback را با `ValueError` رد می‌کند (`engine/config.py:369-373`).
3. **کوچک‌ترین سطح کد و ساده‌ترین استخراج:** فقط ۳۱ فایل کد (`engine/config.py`, `engine/store.py`, `engine/engine.py`, `src/lib/engine-adapter.ts`). در شرایط اضطراری قطعی اینترنت روی لپ‌تاپ آفلاین، کوچک و قابل‌فهم بودن کد پایه مهم‌تر از معماری‌های پروابستگی است.
4. **روند ارتقای تدریجی:** روی هسته سالم `IMP-03` می‌توانیم بدون شکستن هیچ تستی، فقط **۳ منبع کم‌ریسک** (عمدتاً داده خام و الگوهای کوچک مستقل) اضافه کنیم.

*گزینه جایگزین (Runner-up Base):* اگر تصمیم بگیرید یک بسته ۱.۵ تا ۲ گیگابایتی شامل wheelهای `Scrapy + Twisted + Playwright + Chromium` بسازید، **`IMP-02` (`S-claude-fable-5.2-high`)** به دلیل `gateway.py` و اسکیمای واحد `SQLite + Drizzle sqlite-core` گزینه دوم عالی است؛ اما ریسک نگهداری آفلاین آن روی لپ‌تاپ ZBook بالاتر است.

---

## ۲. دقیقاً کدام فایل‌ها/توابع از کدام پوشه گرفته شوند (حداقل منابع ممکن)

به جای ترکیب قطعات از ۱۰ پروژه مختلف، تنها از **۴ منبع** (۱ پایه + ۳ مکمل عمدتاً داده/اسکریپت مستقل) استفاده می‌کنیم:

| ترتیب | منبع | فایل / تابع دقیق | نقش در نسخه نهایی | نوع ادغام |
|---|---|---|---|---|
| **پایه** | **`IMP-03`** (`S-claude-fable-5.2-max`) | `engine/config.py`، `engine/store.py`، `engine/engine.py`، `src/app/api/engine/[action]/route.ts`، `src/lib/engine-adapter.ts`، `src/components/jostar-app.tsx` | هسته تایید، خزش عمیق، صف پایدار `crawl_queue`، تگ‌زن `_no_pickle`، SQLite FTS5، overrideها، UI پایه | پایه دست‌نخورده |
| **۱ (داده)** | **`IMP-09`** (`S-claude-opus-5.6-xhigh`) | `offline_bundle/dictionary.tsv` (۲۳۲,۸۱۱ خط — ۸.۲۵ MB) | جایگزین دیکشنری کوچک ۵۴۸ خطی `IMP-03` پس از بررسی منشأ مجوزها و تبدیل به فرمت `term<TAB>tag` | داده خام drop-in (بدون کد) |
| **۲ (داده)** | **`IMP-09`** (`S-claude-opus-5.6-xhigh`) | `offline_bundle/initial/*` (`iran-hosted-domains.txt`, `chocolate4u-ir.txt`, `chocolate4u-category-ir.txt`, `mirava-mirrors.yaml`, `awesome-iran.md`, `irwatch/*.json`, `ir_cidr.txt`) | کامل‌کردن پایگاه اولیه (همه با وضعیت اولیه `unverified`) | داده خام drop-in |
| **۳ (داده)** | **`IMP-02`** (`S-claude-fable-5.2-high`) | `engine/seed/extra-sites.tsv` و لیست ۱۳ DNS داخلی در `engine/roozaneh/defaults.json:2-16` | افزودن `iran.chabokan.net` (۲۲ لینک)، `radio.9craft.ir` و لیست کامل resolverهای داخلی | داده خام drop-in |
| **۴ (الگو)** | **`IMP-09`** (`S-claude-opus-5.6-xhigh`) | `engine/gate.py:15-26` (۶ لنگر TLS غیرایرانی با `NEEDED=2` quorum و بدون HTTP/DNS خارجی) | جایگزینی چک canary تک‌نقطه‌ای `IMP-03` تا سفیدلیست‌شدن یک سایت خارجی (مانند الگوی دی‌ماه ۱۴۰۴) دروازه را اشتباهی نبندد | انتقال دستی ~۲۰ خط ثابت/تابع |
| **۵ (الگو)** | **`IMP-05`** (`S-claude-opus-5.6-max`) | الگوی `Database.write()` در `engine/peyda/db.py:1-160` | چک دوگانه دروازه قطعی هنگام شروع تراکنش و بلافاصله پیش از `COMMIT` با `rollback` خودکار | انتقال دستی ~۲۵ خط داخل `IMP-03/engine/store.py` |
| **۶ (نصب)** | **`IMP-02`** (`S-claude-fable-5.2-high`) | `bundle/install.sh` (بازبینی‌شده بدون مسیرهای اختصاصی `roozaneh`) + `bundle/apparmor-rozaneh` از `IMP-07` (یا معادل درون `install.sh` در `IMP-02`) | نصب آفلاین امن روی Ubuntu 23.10+ با `sha256sum -c`، مخزن محلی `file:` برای `.deb`های کرومیوم، حفظ پوشه `data/` | آداپتور اسکریپت شل |
| **اختیاری فاز ۲** | **`IMP-02`** (`S-claude-fable-5.2-high`) | `engine/roozaneh/discover.py:39-51` (`written()` و استثنای هم‌میزبانی دایرکتوری) و `engine/roozaneh/gateway.py` | استخراج URLهای متنی بدون هایپرلینک و پروکسی تک‌درگاهی پین DNS در صورت افزودن Scrapy/Chromium | نیازمند آداپتور |

*قویاً توصیه می‌شود:* از `IMP-11` (XSS و ۴۵ دامنه hardcoded)، `IMP-14` (باگ `pause_resume` و `manual-working` دامنه‌محور و `pickle`)، و کدهای PostgreSQL-محور (`IMP-01/04/10/13/15`) **هیچ کدی وارد مونتاژ نکنید**.

---

## ۳. تعارض‌های رابط و اسکیما و روش حل آن‌ها

| تعارض | جزئیات | راه‌حل قطعی |
|---|---|---|
| **TypeScript/PostgreSQL در برابر Python/SQLite FTS5** | ۵ پیاده‌سازی (`IMP-01, 04, 10, 13, 15`) از PostgreSQL + Drizzle `pg-core` استفاده می‌کنند و ۱۰ پیاده‌سازی از Python + SQLite FTS5. | **PostgreSQL کاملاً حذف شود.** تمام اسکیما در یک فایل SQLite واحد (`FTS5`) با جدول‌های `sites`, `pages`, `links`, `check_history`, `tags`, `user_overrides`, `crawl_jobs`, `crawl_queue`, `outgoing_connections` متمرکز می‌شود (همان‌طور که `IMP-03` و `IMP-02` انجام داده‌اند). |
| **فرمت دیکشنری `IMP-09` در برابر `IMP-03`** | `IMP-09` فرمت سه‌ستونه `cat\tterm\ttag` دارد (`p`/`t`/`w`/`k`)؛ `IMP-03` فرمت دوستونه `term\ttag` می‌خواند (`engine/engine.py:396-403`). | یک اسکریپت تبدیل پیش از bundling (خارج از runtime) بنویسید که ستون اول را حذف یا به پیشوند/فیلتر کیفی تبدیل کرده، متن را با همان تابع `normalize_persian` نرمال کند و تکراری‌ها را ادغام نماید. |
| **پارس `pickle` در برابر `_no_pickle`** | `IMP-05/07/08/09/11/12/14` از `pickle.loads` برای ذخیره automaton استفاده می‌کنند که ریسک اجرای کد دلخواه (RCE) در فایل دستکاری‌شده دارد. | **تنها الگوی `_no_pickle` در `IMP-03` مجاز است** (ذخیره شناسه‌های عددی + فایل متادیتای `.json` با هش `sha256`). |
| **جلوگیری از `getaddrinfo` روی IP خام canary** | در تست زنده `IMP-03`، فراخوانی CLI باعث ۴ تماس `DNS:` با رشته‌های IP عددی (`185.15.59.224` و غیره) شد. | پیش از اتصال به canary، از `ipaddress.ip_address()` و اتصال مستقیم سوکت با `AF_INET`/`AF_INET6` استفاده شود تا هیچ query DNS رخ ندهد. |
| **محدوده `manual-working` و `wrong-tag` (`url` در برابر `domain`)** | در `IMP-14` اعمال `manual-working` روی `127.0.0.1:47999` کل پورت‌های `127.0.0.1` را تحت تأثیر قرار داد. | `IMP-03` پارامتر صریح `--scope url|domain` دارد (`engine/engine.py:1495`)؛ پیش‌فرض رابط کاربری باید **`url` (یا `host:port` دقیق)** باشد و اعمال دامنه‌محور فقط با تأیید صریح کاربر. |
| **UI: Next.js + SQLite در برابر API** | در `IMP-03` رابط Next.js با `execFile` به CLI پایتون وصل می‌شود که در حجم بالای درخواست کندتر از daemon پایدار است. | برای استفاده سبک روی لپ‌تاپ: یا همان CLI ساده نگه داشته شود، یا یک سرور HTTP محلی تک‌پروسه‌ای `127.0.0.1` (مانند الگوی `IMP-09/daemon.py` یا سوکت یونیکس `IMP-08`) اضافه گردد. |

---

## ۴. ترتیب گام‌به‌گام مونتاژ (همراه با آزمون پس از هر گام)

1. **گام ۱ — ایجاد مخزن پایه تمیز از `IMP-03`:**
   - کپی `IMP-03` (`engine/`, `src/`, `package.json`, `docs/`) بدون `var/` و `offline_bundle/browsers/` ناقص.
   - *آزمون:* اجرای `analysis/test-kit/run_native_cli_tests.py`؛ باید ۱۱/۱۲ قبول شود.
2. **گام ۲ — اصلاح ۴ فراخوانی `getaddrinfo` در canary و افزودن `NEEDED=2` quorum (`IMP-09`):**
   - اعمال ۶ لنگر TLS بدون DNS خارجی از `IMP-09/engine/gate.py:15-26` و کنترل `CERT_NONE=False` روی همه لنگرهای بین‌المللی.
   - *آزمون:* تست کیت `no_foreign_egress` باید `0` تلاش `DNS:` و `0` تلاش گوگل/CDN ثبت کند؛ شبیه‌سازی ۱ لنگر باز (Whitelisted) نباید دروازه را ببندد، اما ۲ لنگر باز باید دروازه را فوراً ببندد و پیام هشدار نشان دهد.
3. **گام ۳ — افزودن دروازه نوشتن اتمیک `Database.write()` (`IMP-05`):**
   - بازرسی دوباره وضعیت دروازه درست پیش از `COMMIT` در `engine/store.py` و `rollback` خودکار در صورت تشخیص اتصال بین‌المللی.
   - *آزمون:* تست تزریق تغییر وضعیت دروازه بین `BEGIN` و `COMMIT`؛ تعداد رکوردهای نوشته‌شده در `sites`/`pages`/`check_history` باید دقیقاً `0` باشد.
4. **گام ۴ — ادغام داده اولیه کامل (`IMP-09` + `IMP-02`):**
   - بارگذاری `iran-hosted-domains.txt`, `chocolate4u-ir.txt`, `mirava-mirrors.yaml`, `awesome-iran.md`, `irwatch/*.json`, `extra-sites.tsv` با وضعیت `unverified` و ادغام ۱۳ resolver داخلی از `IMP-02/defaults.json`.
   - *آزمون:* بررسی SQL که ۱۰۰٪ ورودی‌ها `status='unverified'` هستند و هیچ DNS خارجی (`8.8.8.8`, `1.1.1.1`, `9.9.9.9`) در جدول `settings` یا لیست resolverها وجود ندارد.
5. **گام ۵ — تبدیل دیکشنری ۲۳۲هزارتایی `IMP-09` و ساخت automaton امن `_no_pickle`:**
   - پاکسازی و نرمال‌سازی `dictionary.tsv` (پس از بررسی مجوز/منشأ داده‌ها) و ساخت فایل `automaton.bin` + `.json` با هش SHA-256.
   - *آزمون:* اندازه‌گیری زمان بارگذاری automaton روی HP ZBook 15 G3 (<۱ ثانیه)، قبولی `persian_variants` و ثبت برچسب‌های فارسی/انگلیسی روی `/persian`، و رد کردن فایل دستکاری‌شده با `ValueError`.
6. **گام ۶ — افزودن استخراج URLهای متنی (`written()`) و آداپتور دایرکتوری (`IMP-02`):**
   - افزودن منطق `discover.py:22-51` برای صفحات دایرکتوری مانند `iran.chabokan.net`.
   - *آزمون:* تست روی صفحه mock دایرکتوری حاوی هم‌میزبانی (`mirror2.mock.ir`) و URL متنی بدون تگ `<a>`.
7. **گام ۷ — افزودن فونت محلی `Vazirmatn` و بازبینی رابط کاربری RTL:**
   - جایگزینی/تکمیل UI با کامپوننت‌های ماژولار `IMP-02` (بدون هیچ `dangerouslySetInnerHTML`) و کنترل‌های `Open`, `Delete`, `Wrong tag`, `Check now`, `Mark as working`, تنظیم `depth`/`page_limit` و `pause/resume`.
   - *آزمون:* جست‌وجو با payload `<img src=x onerror=alert(1)>` در صفحه mock؛ نباید هیچ کدی اجرا شود، و هیچ درخواستی به خارج از `127.0.0.1` در DevTools مرورگر ثبت نشود.
8. **گام ۸ — ساخت بسته آفلاین واقعی و تست روی ماشین بدون شبکه:**
   - روی یک ماشین Ubuntu آنلاین امن: دانلود wheelهای دقیق `x86_64` (شامل `.so`های `pyahocorasick` و `lxml`، `dnspython`، `trafilatura`، `playwright`)، باینری‌های `dnsx`/`httpx`/`katana` و `chromium-headless-shell`، `.deb`های وابسته کرومیوم، `npm` آفلاین، تولید `SHA256SUMS`، و استفاده از ساختار `IMP-02/bundle/install.sh` + پروفایل AppArmor.
   - *آزمون:* نصب روی Ubuntu کاملاً آفلاین (کابل قطع / `unshare -n`) بدون خطا، و اجرای مجدد کامل کیت جعبه‌سیاه ۱۲گانه روی برنامه نصب‌شده نهایی (نه فقط API).

---

## ۵. قابلیت‌هایی که در هر ۱۵ پیاده‌سازی غایب یا ناقص هستند

1. **پشتیبانی واقعی از آپارات و بله (مؤلفه K):** هیچ‌کدام `yt-dlp PR #18128`، `smart-dl`، `AparatChi`، `python-bale-bot` یا `ArchiveBox` را ادغام نکرده‌اند.
2. **باینری‌های واقعی آفلاین داخل مخزن:** هیچ‌کدام باینری‌های `httpx`, `dnsx`, `katana`, `chromium-headless-shell`, فایل‌های `.so` یا `node_modules` آفلاین را تحویل نداده‌اند.
3. **راستی‌آزمایی مجوز و منشأ دیکشنری بزرگ:** `IMP-09/offline_bundle/dictionary.tsv` (۲۳۲هزار خط) بدون فایل منشأ دقیق و ذکر لایسنس دیتاست‌های Hugging Face قرار دارد و قبل از انتشار باید مستندسازی شود.
4. **به‌روزرسانی و غنی‌سازی آفلاین-محور از فهرست‌های Hugging Face NER:** اسکریپت‌های `enrich` فقط در چند پروژه به‌صورت آنلاین و اختیاری وجود دارند و در بسته نهایی هیچ مدل/داده استخراج‌شده مستندشده برای تولید ندارد.
5. **تست در قطعی واقعی اینترنت بین‌المللی ایران و روی سخت‌افزار هدف (HP ZBook 15 G3).**
6. **تست خودکار مرورگر Headless واقعی در جعبه‌شنی آفلاین** (به‌دلیل نبود باینری Chromium، هیچ‌کدام در این ارزیابی با مرورگر واقعی اجرا نشدند).
7. **بخش‌بندی هوشمند سایت‌های فارسی (الهام از `PersianCrawler`):** تنها `IMP-09` جدول `sections`/`sections_fts` را دارد اما پارس بخش‌های اختصاصی سایت‌های فارسی کامل نیست.

---

## ۶. آیا پشته فنی را برای لپ‌تاپ آفلاین ساده‌تر کنیم؟

**بله — شدیداً توصیه می‌شود!**

| لایه | وضعیت فعلی اکثر پیاده‌سازی‌ها | توصیه برای HP ZBook 15 G3 (آفلاین) |
|---|---|---|
| پایگاه داده | دوگانه (PostgreSQL + SQLite) یا فقط PostgreSQL | **فقط یک فایل SQLite 3 با FTS5** (صفر سرویس اضافی، بکاپ ساده با کپی یک فایل، مصرف RAM ناچیز). |
| موتور بک‌اند | ترکیب سنگین Scrapy + Twisted + Node + PG + Playwright | **Python 3.11+ با stdlib و ماژول‌های اختیاری سبک** (`pyahocorasick`, `dnspython`, `trafilatura`, `playwright` + باینری‌های `dnsx`/`httpx`/`katana` تنها در صورت موجود بودن در bundle). از `Scrapy+Twisted` تنها در صورت نیاز اثبات‌شده به خزش موازی فوق‌سنگین استفاده کنید. |
| رابط کاربری (Frontend) | Next.js dev/prod نیازمند صدها MB `node_modules` | یا **یک سرور HTTP تک‌پروسه‌ای Python روی `127.0.0.1` با HTML/JS ساده و RTL + فونت محلی `Vazirmatn`** (کمترین حجم bundle، نصب ۲ ثانیه‌ای بدون Node.js!)، یا اگر ظاهر غنی Next.js ترجیح داده می‌شود، خروجی `next build` با `output: 'standalone'` (فقط یک بار build روی ماشین آنلاین!). |
| حجم کل بسته آفلاین | ~۱.۸ GB (با Next.js + Node + Chromium + Python + wheels) | با حذف PostgreSQL و Scrapy و استفاده از `standalone` یا UI سبک پایتونی: **حدود ۳۵۰ تا ۶۰۰ MB** (بخش عمده فقط `chromium-headless-shell` و `.deb`هایش است). |
