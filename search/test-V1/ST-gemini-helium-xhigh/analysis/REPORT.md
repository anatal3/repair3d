# گزارش جامع تحلیل ۱۵ پیاده‌سازی موتور جست‌وجوی زمان قطعی (Shutdown-only Intranet Search Engine)

- **مخزن بررسی‌شده:** `https://github.com/anatal3/repair3d` — پوشه `search/` (کامیت `fcbb80b45457632eab8fe743f249dba37b71d338`)
- **تعداد کل پیاده‌سازی‌ها:** ۱۵ زیرپوشه (حجم کل بررسی‌شده: ۱۰۳.۳۶ مگابایت، ۵۳۷۹ فایل)
- **روش ارزیابی:** ارزیابی بی‌طرفانه بدون توجه به نام مدل در نام پوشه (تخصیص شناسه‌های ناشناس `IMP-01` تا `IMP-15`)، بر اساس **اجرای واقعی در جعبه‌شنی ایزوله با کیت آزمون مشترک** و **مطالعه مستقیم کد منبع** — نه ادعاهای README.
- **مقیاس شواهد:**
  - `VERIFIED`: در جعبه‌شنی ایزوله با کیت آزمون جعبه‌سیاه مشترک اجرا و تأیید شد.
  - `READ`: فقط کد منبع و پیکربندی خوانده و ممیزی شد (اجرای کامل به دلیل نبود وابستگی‌ها ممکن نبود).
  - `CLAIMED`: صرفاً در README یا گزارش خود پیاده‌سازی ادعا شده و در این ارزیابی تأیید نشده است.
- **محدودیت مهم محیطی:** در هیچ‌کدام از پوشه‌های `var/`، `vendor/` یا `offline_bundle/` در مخزن گیت، فایل باینری `.so` (اکستنشن‌های کامپایل‌شده C مانند `pyahocorasick` و `lxml.etree`)، باینری واقعی `chromium-headless-shell`، یا `node_modules/` موجود نیست. همچنین هیچ اسکریپت نصبی با `sudo` یا روی سیستم میزبان اجرا نشد.

---

## ۱. کشف نسخه‌های نزدیک به هم و دودمان کدها

بر اساس هش SHA-1 محتوای فایل‌ها و همپوشانی مسیر نسبی (با حذف فایل‌های قالب مانند `tsconfig.json` و `eslint.config.mjs`):

| جفت پیاده‌سازی | Jaccard محتوا | همپوشانی نام فایل | فایل‌های متفاوت | نتیجه بررسی Diff (`READ`) |
|---|---:|---:|---:|---|
| `IMP-04` (`S-claude-opus-5.6`) ↔ `IMP-10` (`S-claude-sonnet-5.6-high`) | `0.569` | `1.000` (۵۵/۵۵) | ۱۴ فایل | دو تلاش جدا اما تقریباً یکسان. `IMP-04` نسخه تکامل‌یافته‌تر است: بررسی `networkUp()` در `src/engine/net.ts` و `scheduler.ts` اضافه کرده تا قطع وای‌فای محلی باعث ثبت اشتباه «بی‌پاسخ» نشود، همچنین تازه‌سازی پس‌زمینه `guard.ts` و شمارش `tried` در `frontier` را دارد. |
| `IMP-02` (`S-claude-fable-5.2-high`) ↔ `IMP-06` (`S-claude-opus-5.6-max(2)`) | `0.557` | `0.966` (۸۶/۸۹ در برابر ۸۶) | ۲۵ فایل | هر دو بر پایه معماری `roozaneh` هستند. `IMP-02` نسخه کامل‌تر است: تابع `written()` برای استخراج URL متنی و استثنای هم‌میزبانی برای دایرکتوری‌ها (`discover.py:22-51`)، ۴ DNS داخلی اضافه در `defaults.json`، اسکریپت `bundle/fetch-runtime.sh`، فایل `engine/seed/extra-sites.tsv` و `src/proxy.ts` را دارد. |
| `IMP-03` (`S-claude-fable-5.2-max`) ↔ `IMP-14` (`S-mistral-5-flash-max`) | `0.123` | `0.636` (۲۸/۳۱ در برابر ۴۱) | گسترده | هر دو از نام `jostar` و CLI پایتونی + SQLite FTS5 استفاده می‌کنند، اما معماری داخلی کاملاً متفاوت است (`IMP-03` ۱۵۳۳ خط موتور با صف پایدار و بدون `pickle`؛ `IMP-14` ۸۶۲ خط با صف داخل حافظه و اسکیما دوگانه PG+SQLite). |
| `IMP-07` (`S-claude-opus-5.6-max(3)`) ↔ `IMP-08` (`S-claude-opus-5.6-max(4)`) | `<0.12` | `0.368` (۳۹/۷۷ در برابر ۶۸) | همگی | هر دو نام `rozaneh` دارند و رویکرد دولاینه (سریع/کامل) را به کار می‌برند، اما هیچ فایل کاملاً یکسانی ندارند (`IMP-07` با `dnspython`/`lxml`/`courlan`/`protego`، `IMP-08` با `selectolax` و سوکت یونیکس). |

---

## ۲. موجودی پوشه‌های Vendored / Generated / Offline Bundle و مجوزها

| پیاده‌سازی | پوشه | فایل | حجم | محتوای واقعی و وضعیت نیاز (`READ`) | مجوزهای بسته‌های داخل |
|---|---|---:|---:|---|---|
| `IMP-03` | `var/` | ۱۴۳۱ | ۲۲.۹۹ MB | ۲۰ بسته پایتون (کپی نصب‌شده بدون فایل‌های `.so`؛ `lxml.etree` و `ahocorasick` ناقص‌اند) | MPL-2.0 (`certifi`), MIT, Apache-2.0 (`trafilatura`, `playwright`, `courlan`), BSD-3 (`pyahocorasick`, `lxml`), ISC (`dnspython`) |
| `IMP-03` | `offline_bundle/` | ۱۰ | ۱.۷۴ MB | `iran-hosted-domains.txt` (127,069L)، `mirava-mirrors.yaml` (781L)، `SHA256SUMS`، `install.sh`، `dictionary.automaton.json` (فقط ۹۲ بایت هش/متادیتا) و پوشه `browsers/` که فقط `vk_swiftshader_icd.json` (107B) و `COPYING.LGPLv2.1` دارد — **فاقد باینری Chromium**. | MIT / Apache-2.0 (داده‌ها)، LGPLv2.1 (`ffmpeg` notice) |
| `IMP-04` | `vendor/` | ۷ | ۰.۰۲ MB | فقط `pyahocorasick-2.3.1.dist-info` (متادیتای نصب بدون فایل `.so` یا ماژول!) — برنامه برای تگ‌زنی واقعی به نصب مجدد نیاز دارد. | BSD-3-Clause و Public-Domain |
| `IMP-09` | `offline_bundle/` | ۲۵ | ۱۳.۲۲ MB | کامل‌ترین بسته داده خام: `dictionary.tsv` (۸.۲۵ MB، ۲۳۲,۸۱۱ خط)، `iran-hosted-domains.txt`، `chocolate4u-ir.txt`، `chocolate4u-category-ir.txt`، `mirava-mirrors.yaml`، `awesome-iran.md`، `ir_cidr.txt`، ۱۴ فایل `irwatch/*.json`؛ اما پوشه `browser/` فاقد باینری واقعی Chromium است. | ترکیبی (MIT/GPL-3.0/Apache-2.0؛ منشأ دقیق `dictionary.tsv` نیازمند راستی‌آزمایی پیش از بازتوزیع عمومی است) |
| `IMP-10` | `vendor/` | ۷ | ۰.۰۲ MB | مشابه `IMP-04`: فقط `.dist-info` بدون `.so`. | BSD-3-Clause و Public-Domain |
| `IMP-12` | `offline_bundle/` | ۱۴۰۳ | ۲۹.۲۹ MB | `pylibs/` شامل ۳۰ بسته پایتون بدون فایل‌های `.so` (خطای `ahocorasick` و `lxml.etree`). `seeds/chocolate4u_v2ray_category_ir.txt` فقط ۷۴ خط `include:` است (فهرست خام بسط‌یافته ندارد). | MIT, Apache-2.0, BSD-3, MPL-2.0, ISC |
| `IMP-14` | `var/` | ۱۶۳۴ | ۲۵.۲۸ MB | ۲۷ بسته پایتون (شامل `httpx` و `bs4` و `dnspython` خالص‌پایتون که import می‌شوند، اما فاقد `.so` برای `lxml.etree` و `ahocorasick`). | MIT, Apache-2.0, BSD-3, BSD-2, MPL-2.0, ISC |
| `IMP-14` | `offline_bundle/` | ۶ | ۱.۷۱ MB | `iran-hosted-domains.txt`، `mirava-mirrors.yaml`، `manifest.json`، `SHA256SUMS`، `install.sh`. | MIT / Apache-2.0 |
| `IMP-01` | `data/` | ۶ | ~۳ MB | `chocolate4u-ir.txt` (۵۷,۵۵۹L)، `mirava-mirrors_list.yaml`، `automaton.json` (۹۰ KB)، دیکشنری کوچک `fa.txt` (۳۰۹L) و `en.txt` (۱۸۵L). | GPL-3.0 / Apache-2.0 |
| `IMP-13` | `src/data/` | ۱ | ۱.۳۸ MB | `seed.json` (۷۱,۵۱۴ خط با منبع `seed:tci-adsl` و غیره). | نیازمند بررسی منبع |

*توجه:* هیچ‌کدام از ۱۵ پیاده‌سازی پوشه `node_modules/` یا بسته‌های آفلاین npm (`.tgz`) را در مخزن همراه نداشتند، و هیچ‌کدام باینری `httpx`/`dnsx`/`katana` یا باینری واقعی `chromium` را در مخزن ذخیره نکرده‌اند.

---

## ۳. جدول خلاصه امتیازها (۰ تا ۵) و نتایج اجرا

**راهنمای ستون‌های مؤلفه:**
- **A**: موتور تایید (Verification Engine) — *مهم‌ترین مؤلفه*
- **B**: تشخیص فیلترینگ و دروازه قطعی (Shutdown Gate)
- **C**: خزش عمیق، صف پایدار و توقف/ادامه (Pause/Resume)
- **D**: آداپتور جست‌وجوی برتینا (Bertina)
- **E**: استخراج لینک/دایرکتوری و پایگاه اولیه (Initial DB)
- **F**: برچسب‌زنی، دیکشنری و نرمال‌سازی فارسی
- **G**: اسکیمای پایگاه داده، FTS5 و overrideهای دائمی
- **H**: جست‌وجو و رتبه‌بندی
- **I**: رابط کاربری (فارسی، RTL، کاربردپذیری)
- **J**: بسته آفلاین و نصب‌کننده Ubuntu
- **K**: پشتیبانی آپارات و بله (Aparat / Bale)
- **L**: امنیت (SSRF، تزریق فرمان، XSS، pickle، TLS، خروج خارجی)
- **M**: آزمون‌ها و کیفیت کد

| شناسه | پوشه | پشته فنی | اجرای آفلاین بومی | نتیجه کیت آزمون مشترک | A | B | C | D | E | F | G | H | I | J | K | L | M | میانگین |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `IMP-01` | `S-claude-fable-5.1-max` | TS/Next+PG | خیر (`node_modules`/PG) | ماژول TS: Aho✓, FA نرم✓ | 4 | 4 | 4 | 3 | 3 | 3 | 3 | 3 | 3 | 2 | 0 | 4 | 3 | **3.0** |
| `IMP-02` | `S-claude-fable-5.2-high` | Py(`roozaneh`)+SQLite+Next | خیر (`certifi`/`scrapy`/`lxml`) | ماژول Py: FA دقیق✓ (5/5) | 5 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 5 | 4 | 0 | 5 | 5 | **4.2** |
| `IMP-03` | `S-claude-fable-5.2-max` | Py(`jostar`)+SQLite FTS5+Next | **بله (stdlib)** | **۱۱/۱۲ زنده ✓** (RSS: 66.6MB) | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4 | 3 | 0 | 5 | 5 | **4.0** |
| `IMP-04` | `S-claude-opus-5.6` | TS/Next+PG | خیر (`node_modules`/PG/`.so`) | ماژول TS: `classify` ۱۰/۱۰✓, FA دقیق✓ | 4 | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 4 | 3 | 0 | 4 | 4 | **3.5** |
| `IMP-05` | `S-claude-opus-5.6-max` | Py(`peyda`)+SQLite+Next | خیر (`lxml`/`scrapy`/`dns`) | ماژول Py: FA دقیق✓, DB✓ | 5 | 5 | 5 | 3 | 4 | 4 | 5 | 4 | 4 | 3 | 0 | 4 | 4 | **3.8** |
| `IMP-06` | `S-claude-opus-5.6-max(2)` | Py(`roozaneh`)+SQLite+Next | خیر (`certifi`/`scrapy`/`lxml`) | ماژول Py: FA دقیق✓ (5/5) | 5 | 5 | 4 | 3 | 3 | 4 | 5 | 4 | 4 | 3 | 0 | 5 | 4 | **3.8** |
| `IMP-07` | `S-claude-opus-5.6-max(3)` | Py(`rozaneh`)+SQLite+Next | خیر (`dns`/`courlan`/`lxml`) | ماژول Py: FA دقیق✓, DB✓ | 5 | 4 | 5 | 3 | 3 | 4 | 5 | 4 | 4 | 4 | 0 | 4 | 4 | **3.8** |
| `IMP-08` | `S-claude-opus-5.6-max(4)` | Py(`rozaneh`)+SQLite+Next | خیر (`selectolax`/`ahocorasick`) | ماژول Py: FA دقیق✓, DB✓ | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 4 | 4 | 3 | 0 | 4 | 4 | **3.5** |
| `IMP-09` | `S-claude-opus-5.6-xhigh` | Py(`jostar`)+SQLite+Next | خیر (`lxml`/`dns`/`ahocorasick`) | ماژول Py: FA دقیق✓, فیلتر IP✓ | 4 | 5 | 4 | 3 | 5 | 5 | 5 | 4 | 4 | 3 | 0 | 3 | 4 | **3.8** |
| `IMP-10` | `S-claude-sonnet-5.6-high` | TS/Next+PG | خیر (`node_modules`/PG/`.so`) | ماژول TS: `classify` ۱۰/۱۰✓, FA دقیق✓ | 4 | 3 | 4 | 4 | 4 | 4 | 3 | 4 | 4 | 3 | 0 | 4 | 3 | **3.4** |
| `IMP-11` | `S-gemini-3.8-flash-high` | Py+SQLite FTS5+Next | خیر (`ahocorasick`/`httpx`) | ماژول Py: `detector`✓, FA نرم✓ | 2 | 3 | 1 | 2 | 1 | 2 | 3 | 2 | 2 | 1 | 0 | 1 | 2 | **1.7** |
| `IMP-12` | `S-gemini-4-carbon-high` | Py+SQLite FTS5+Next | خیر (`ahocorasick`/`bs4`/`dns`) | ماژول Py: `guard`✓, FA نرم✓, DB✓ | 4 | 4 | 3 | 3 | 2 | 3 | 4 | 3 | 3 | 2 | 0 | 3 | 3 | **2.8** |
| `IMP-13` | `S-inkling-2-small` | TS/Next+PG | خیر (`node_modules`/PG) | ماژول TS: FA دقیق✓, blocking✓ | 3 | 3 | 3 | 2 | 3 | 3 | 3 | 3 | 3 | 1 | 0 | 4 | 2 | **2.5** |
| `IMP-14` | `S-mistral-5-flash-max` | Py(`jostar`)+SQLite+Next | **بله (stdlib)** | **۱۰/۱۲ زنده ✓** (توقف/ادامه خزش شکست؛ باگ scope در `manual-working`) | 4 | 4 | 2 | 3 | 3 | 2 | 3 | 3 | 3 | 2 | 0 | 3 | 3 | **2.7** |
| `IMP-15` | `S-muse-ember-max` | TS/Next+PG | خیر (`node_modules`/PG) | ماژول TS: FA دقیق✓ | 3 | 3 | 3 | 3 | 2 | 3 | 3 | 3 | 3 | 1 | 0 | 4 | 2 | **2.5** |

*نکته در مورد فونت و RTL:* در بررسی `src/app/layout.tsx` تمام ۱۵ پیاده‌سازی (`READ`) دارای `dir="rtl"` و `lang="fa"` هستند و هیچ‌کدام از `next/font/google` یا CDN گوگل استفاده نکرده‌اند. ۷ پیاده‌سازی (`IMP-02, 04, 05, 06, 07, 08, 09, 10`) از بسته محلی `Vazirmatn`/`Lalezar` استفاده می‌کنند.

---

## ۴. جزئیات نتایج کیت آزمون جعبه‌سیاه مشترک

کیت آزمون مستقل در `analysis/test-kit/` با سرور محلی `mock_sites.py` (محدود به `127.0.0.1`) و تله سوکت خروجی (مسدودکننده و ثبت‌کننده هر تلاش غیر-loopback) اجرا شد. فایل‌های خام در `analysis/raw-results/` ذخیره شده‌اند.

| آزمون جعبه‌سیاه | `IMP-03` (زنده - Python API) | `IMP-14` (زنده - CLI) | زمان/ملاحظات (`VERIFIED`) |
|---|---|---|---|
| ۱. `healthy` → `working` | ✅ PASS (`5.3 ms`) | ✅ PASS (`123.3 ms`) | هر دو محتوای سالم را درست تایید کردند |
| ۲. `slow` → `working` با تگ `slow` | ✅ PASS (`2518.9 ms`) | ✅ PASS (`3306.1 ms`) | هیچ‌کدام سایت کند را رد نکردند |
| ۳. `incomplete` (دارایی خراب ۵۰۰) → `working` + `incomplete` | ✅ PASS (`83.3 ms`) | ✅ PASS (`116.5 ms`) | هر دو دقیق تشخیص دادند |
| ۴. `captcha` و `403` → `unknown` | ✅ PASS (`183.7 ms`) | ✅ PASS (`206.6 ms`) | هر دو وضعیت `unknown` دادند |
| ۵. `filtered` (متن + iframe `10.10.34.x` با HTTP 200) | ✅ PASS | ✅ PASS | هر دو نوع صفحه فیلترینگ را گرفتند |
| ۶. `unreachable` (پورت بسته + پورت معلق hang) | ✅ PASS (`20165 ms`) | ✅ PASS (`5220.8 ms`) | هر دو بازآزمایی‌پذیر باقی ماندند |
| ۷. `pytorch` در عمق ۴ پیوند (`/chain/4/pytorch-wheels`) | ✅ PASS (`204.5 ms`) | ✅ PASS (`296.8 ms`) | هر دو URL دقیق عمق ۴ را برگرداندند |
| ۸. جست‌وجوی دوم از پایگاه محلی (۰ درخواست شبکه) | ✅ PASS | ✅ PASS (`0 hits`, `111.2 ms`) | کش/FTS5 محلی بدون اتصال دوباره |
| ۹. توقف وسط خزش و ادامه (`pause/resume`) | ✅ PASS (صف پایدار SQLite) | ❌ **FAIL** (`TIMEOUT_AFTER_20S`) | در `IMP-14` صف فقط داخل RAM است (`deque`) و حلقه `time.sleep(0.4)` می‌زند؛ دستور `resume` صرفاً `pause.flag` را پاک می‌کند و خارج می‌شود! |
| ۱۰. ماندگاری `Delete`, `Wrong tag`, `Mark as working` پس از بازبررسی | ✅ PASS | ⚠️ جزئی (مشکل طراحی) | در `IMP-14`، ثبت `manual-working` روی `http://127.0.0.1:47999/` کل دامنه `127.0.0.1` (از جمله `/persian` روی پورت دیگر!) را override کرد و برچسب‌های `/persian` هم خالی `[]` برگشتند! |
| ۱۱. نرمال‌سازی فارسی (`ي`/`ك`/نیم‌فاصله) | ✅ PASS (هر ۳ حالت) | ✅ PASS (هر ۳ حالت) | جست‌وجوی `يادگيري`، `كيفيت كتاب` و `برنامه نويسي` هر دو `/persian` را یافتند |
| ۱۲. عدم ارسال درخواست خارجی / Google / CDN / فونت | ⚠️ ۴ تلاش `DNS:` برای canary در تست رد loopback توسط CLI | ✅ PASS (`0` تلاش خارجی) | تلاش‌های مسدودشده در `IMP-03` صرفاً پروب‌های canary پیش‌فرض IP خام ویکی‌پدیا/آرشیو/`192.0.2.1` هنگام تست `CLI` (خارج از harness) بودند — بدون گوگل/CDN/فونت. اما نشان می‌دهد باید از `getaddrinfo` برای رشته‌های IP عددی جلوگیری شود. |
| مصرف حافظه اوج (`Peak RSS`) | `68,168 KB` (~۶۶.۶ MB) | `24,352 KB` (~۲۳.۸ MB) | بسیار سبک برای HP ZBook 15 G3 |
| رفتار دروازه قطعی (Fail-Closed) | `cli_blocks_loopback=True` و `harness` آدرس غیر-loopback را رد می‌کند (`ValueError`) | وقتی `INTERNATIONAL_CANARY_URLS` خالی یا پاسخ‌گو باشد کل نوشتن/کاوش را مسدود می‌کند | هر دو عالی، فقط `IMP-14` متغیر محیطی `JOSTAR_TEST_HARNESS=1` دارد که نباید در تولید فعال شود |

---

## ۵. بررسی تفصیلی هر ۱۵ پیاده‌سازی

### `IMP-01` — `S-claude-fable-5.1-max` (میانگین: ۳.۰)
- **نقاط قوت (`READ`/`VERIFIED`):** پیاده‌سازی تمیز Pure-TS شامل پورت Aho-Corasick با ذخیره JSON (`src/lib/text/ahocorasick.ts:1-127`، قبولی ۳/۳ تست `VERIFIED`)، نگهبان دروازه قطعی (`src/lib/net/connectivity.ts`)، صف خزش پایدار در PostgreSQL (`src/lib/crawl/engine.ts`)، آداپتور برتینا (`src/lib/sources/index.ts:16-60`)، و بسته‌های واقعی `chocolate4u-ir.txt` (۵۷,۵۵۹L) و `mirava-mirrors_list.yaml`.
- **نقاط ضعف:** وابسته به PostgreSQL به جای SQLite FTS5 (بدون `fts5`!)، دیکشنری بسیار کوچک (`fa.txt`: ۳۰۹ خط، `en.txt`: ۱۸۵ خط)، `fa_exact=false` در نیم‌فاصله (`VERIFIED`)، `rejectUnauthorized: false` (`src/lib/net/http.ts:157`)، بدون `node_modules` آفلاین و بدون `sudo`-free installer (`scripts/install-offline.sh`).
- **اجزای قابل استفاده مجدد:** `src/lib/text/ahocorasick.ts` (آداپتور/مستقل، امتیاز ۳) در صورت نیاز به TS خالص.

### `IMP-02` — `S-claude-fable-5.2-high` (`roozaneh`) (میانگین: ۴.۲ — قوی‌ترین معماری تئوری)
- **نقاط قوت (`READ`/`VERIFIED`):**
  - معماری بسیار منسجم: **یک پایگاه داده SQLite واحد** مشترک بین موتور پایتون (`engine/roozaneh/schema.sql:1-180` با `pages_fts`, `links_fts`, `user_overrides`, `frontier`, `hits`) و Next.js Drizzle (`src/db/schema.ts:1-147` با `drizzle-orm/sqlite-core`).
  - `gateway.py:1-219`: **پروکسی تک‌درگاهی محلی** که `httpx`، `katana`، `Scrapy` و `Chromium` همگی از آن عبور می‌کنند، DNS را به ۱۳ resolver داخلی (`defaults.json:2-16`) پین می‌کند، ترافیک را در صورت باز بودن اینترنت بین‌المللی مسدود می‌سازد، و TLS را تونل می‌کند (بدون MITM).
  - `discover.py:22-51`: استثنای هم‌میزبانی برای صفحات دایرکتوری (مثل `iran.chabokan.net`) + تابع `written()` برای استخراج URLهای متنی بدون هایپرلینک + `bertina_url` در `defaults.json:63`.
  - نرمال‌سازی فارسی دقیق ۵/۵ (`VERIFIED`، `engine/roozaneh/text.py` + `chars.json`).
  - `bundle/install.sh:1-87`: بررسی `sha256sum -c SHA256SUMS`، عدم اجرا با root، مخزن apt محلی `file:` برای کتابخانه‌های `.deb` کرومیوم، پروفایل AppArmor اوبونتو 23.10+، حفظ پوشه `data/` حین به‌روزرسانی.
  - `docs/REPORT.md:1-115`: صادقانه‌ترین و دقیق‌ترین ممیزی مجوزها و مخازن بازاستفاده‌شده.
  - رابط کاربری ماژولار فارسی RTL با فونت محلی `Vazirmatn` و `Lalezar` (`src/components/*`).
- **نقاط ضعف:** **در حالت بدون wheel/venv اجرا نمی‌شود** (`ModuleNotFoundError: No module named 'certifi'` و وابستگی سخت به `scrapy`, `twisted`, `scrapy-playwright`, `lxml`, `trafilatura`, `dnspython`, `pyahocorasick`). همچنین فایل‌های خام `iran-hosted-domains.txt` داخل مخزن ذخیره نشده‌اند و `bundle/build-bundle.sh` برای ساخت بسته اولیه نیازمند اینترنت است. هیچ پشتیبانی آپارات/بله ندارد (صادقانه خارج از محدوده اعلام شده).
- **اجزای قابل استفاده مجدد:** `bundle/install.sh`، `engine/roozaneh/gateway.py`، `engine/roozaneh/defaults.json`، `engine/roozaneh/discover.py`، `engine/roozaneh/text.py`، `engine/roozaneh/schema.sql`، `engine/seed/extra-sites.tsv`، `src/components/*`، `docs/REPORT.md`.

### `IMP-03` — `S-claude-fable-5.2-max` (`jostar`) (میانگین: ۴.۰ — بهترین پایه عملی)
- **نقاط قوت (`VERIFIED`/`READ`):**
  - **قبولی ۱۱/۱۲ در اجرای واقعی و زنده با Python 3.11 stdlib** بدون نیاز به هیچ wheel یا باینری خارجی!
  - `engine/engine.py:381-382`: ذخیره فقط شناسه‌های عددی در `pyahocorasick` + ثبت تابع `_no_pickle` که صراحتاً `unpickle` را رد می‌کند (**امن‌ترین طراحی تگ‌زن در بین هر ۱۵ پیاده‌سازی**).
  - صف خزش پایدار واقعی در SQLite (`crawl_queue`) با توقف/ادامه زنده تأییدشده (`pause_resume: PASS`) و یافتن `/chain/4/pytorch-wheels` در `204.5 ms`.
  - مهار سخت‌گیرانه امنیتی (`config.py:369-373`): CLI آدرس loopback را رد می‌کند (`cli_blocks_loopback=True`) و حالت `harness` اجازه هیچ هدف غیر-loopback را نمی‌دهد (`ValueError`).
  - ادغام `dnsx`، `httpx` و `katana` با fallback شفاف stdlib و بدون `shell=True`، بدون `pickle`، بدون `dangerouslySetInnerHTML`.
  - بسته اولیه `offline_bundle/initial/` شامل `iran-hosted-domains.txt` (۱۲۷,۰۶۹L) و `mirava-mirrors.yaml` (۷۸۱L).
  - سطح استخراج بسیار کوچک و تمیز (کل پروژه فقط ۳۱ فایل کد).
- **نقاط ضعف:** دیکشنری داخلی کوچک است (`engine/dictionary.txt`: ۵۴۸ خط)، `offline_bundle/browsers/` فاقد باینری واقعی Chromium است، `var/python` فاقد `.so` است، و لیست canaryهای IP خام در CLI هنگام تست بدون harness موجب ۴ تلاش `getaddrinfo` روی رشته‌های IP عددی شد (نیازمند بررسی `ipaddress` یا `AF_NUMERICHOST` قبل از اتصال). также `src/db/schema.ts` یک فایل stub کوچک کنار SQLite است. فاقد پشتیبانی آپارات/بله.
- **اجزای قابل استفاده مجدد:** **کل `engine/` (`config.py`, `store.py`, `engine.py`) به عنوان پایه اصلی!**

### `IMP-04` — `S-claude-opus-5.6` (میانگین: ۳.۵)
- **نقاط قوت (`VERIFIED`/`READ`):** در آزمون `Node 22 --experimental-strip-types` ماژول `src/engine/classify.ts:1-50` **۱۰/۱۰ سناریو** (`healthy`, `slow`, `incomplete`, `captcha`, `403`, `filtered_text`, `filtered_iframe`, `filtered_ip`, `unreachable_closed`, `connected_no_body`) و `normalize.ts` **۵/۵ دقیق** (`VERIFIED`) قبول شدند! نسبت به `IMP-10` دارای کنترل `networkUp()` در `net.ts` و `scheduler.ts` برای جلوگیری از «مرده» خواندن سایت‌ها هنگام قطع وای‌فای محلی، تازه‌سازی پس‌زمینه `guard.ts` و دیکشنری `data/dictionary.tsv` (۷,۵۵۸ خط: ۳,۵۳۶ فارسی / ۴,۰۲۲ انگلیسی). آداپتور برتینا تمیز (`src/engine/search.ts:172-200`).
- **نقاط ضعف:** وابستگی به PostgreSQL (بدون SQLite FTS5!)، فراخوانی `python3 tools/tagger.py` با `pickle.loads` (`tools/tagger.py:54`) که `vendor/python` آن فقط `.dist-info` بدون `.so` دارد، `rejectUnauthorized: false` (`src/engine/net.ts:262`)، و `node_modules` ندارد.
- **اجزای قابل استفاده مجدد:** `src/engine/classify.ts` (مستقل، مرجع عالی برای TypeScript)، `src/engine/search.ts:bertinaLinks`، `data/dictionary.tsv` (کمکی).

### `IMP-05` — `S-claude-opus-5.6-max` (`peyda`) (میانگین: ۳.۸)
- **نقاط قوت (`READ`/`VERIFIED`):**
  - **بهترین طراحی اتمیک دروازه نوشتن (Write Gate):** `engine/peyda/db.py:1-160` متد `Database.write()` را پیاده‌سازی می‌کند که دروازه قطعی را هم در شروع تراکنش و هم **دوباره درست قبل از `COMMIT`** چک می‌کند و در صورت تشخیص اینترنت بین‌المللی کل تراکنش را `rollback` می‌کند.
  - سه جدول FTS5 مجزا (`pages_fts`, `links_fts`, `sites_fts`) + `user_overrides` + `queue` پایدار + `egress` log.
  - نرمال‌سازی فارسی دقیق ۵/۵ و راه‌اندازی SQLite FTS5 (`VERIFIED`، `peyda.text`, `peyda.db`).
  - فایل‌های داده `core.tsv`، `chabokan.tsv` و `radio9craft.tsv`.
- **نقاط ضعف:** وابسته به `lxml`/`scrapy`/`twisted`/`dnspython`/`pyahocorasick`/`certifi` (در حالت stdlib اجرا نمی‌شود)، استفاده از `pickle.loads` در `engine/peyda/tagger.py:36`، `sql_fstring` در `spider.py:175` (کلیدهای داخلی کنترل‌شده). دیکشنری پایه کوچک است (`dictionary.json`: ۲۸L).
- **اجزای قابل استفاده مجدد:** الگوی `Database.write()` (`engine/peyda/db.py`) و طرح ۳ جدول FTS5.

### `IMP-06` — `S-claude-opus-5.6-max(2)` (`roozaneh`) (میانگین: ۳.۸)
- **نقاط قوت (`READ`/`VERIFIED`):** نسخه نزدیک به `IMP-02` با همان `gateway.py`، `schema.sql`، `verify.py`، و `text.py` (۵/۵ دقیق `VERIFIED`).
- **نقاط ضعف:** فاقد بهبودهای کلیدی `IMP-02` یعنی `written()` و استثنای هم‌میزبانی دایرکتوری در `discover.py`، فاقد `extra-sites.tsv`، فاقد `fetch-runtime.sh`، و ۴ DNS داخلی کمتر در `defaults.json`. همان وابستگی سنگین `certifi`/`scrapy`/`lxml`.
- **توصیه:** هیچ دلیلی برای استفاده از `IMP-06` به جای `IMP-02` وجود ندارد.

### `IMP-07` — `S-claude-opus-5.6-max(3)` (`rozaneh`) (میانگین: ۳.۸)
- **نقاط قوت (`READ`/`VERIFIED`):**
  - استراتژی **دولاینه سریع/کامل با TCP knock** (`engine/rozaneh/verify.py:1-337`): پیش‌غربالگری سریع روی ۱۳۵هزار دامنه با `dnsx` + TCP knock و انتقال خودکار موارد بی‌پاسخ به صف `long` (ایده PENDING در `uptime-kuma` — هرگز لاین سریع حکم `unreachable` نمی‌دهد!).
  - جدول مجزای `page_html` برای سریع ماندن اسکن متادیتا، پروفایل ۹خطی مینیمال AppArmor (`bundle/apparmor-rozaneh`)، نرمال‌سازی فارسی دقیق ۵/۵ و راه‌اندازی SQLite FTS5 (`VERIFIED`).
  - در `engine/reports/acceptance.json` ادعای ۶۲/۶۲ آزمون (`CLAIMED`) کرده است.
- **نقاط ضعف:** وابسته به `dnspython`, `courlan`, `lxml`, `protego`, `pyahocorasick`, `trafilatura` (فقط `config`/`fa`/`db`/`tagger`/`guard` روی stdlib import می‌شوند)، استفاده از `pickle.loads` (`engine/rozaneh/tagger.py:61`).
- **اجزای قابل استفاده مجدد:** الگوی TCP knock دو لاینه (`engine/rozaneh/verify.py`) و `bundle/apparmor-rozaneh`.

### `IMP-08` — `S-claude-opus-5.6-max(4)` (`rozaneh`) (میانگین: ۳.۵)
- **نقاط قوت (`READ`/`VERIFIED`):** ارتباط بین‌فرآیندی تمیز با **Unix Domain Socket** و `--follow-parent` (`engine/rozaneh/__main__.py:1-61`)، فلگ‌های بولین صریح `slow`/`incomplete` در `store.py` و `check_history`، نرمال‌سازی فارسی دقیق ۵/۵ و SQLite FTS5 (`VERIFIED`)، دو لاین `fast`/`full` و صف `queue` پایدار.
- **نقاط ضعف:** وابستگی سخت به `selectolax` که تقریباً تمام ماژول‌ها (`classify`, `verify`, `extract`, `crawl`) را بدون نصب مسدود می‌کند! استفاده از `pickle.loads` دو بار (`engine/rozaneh/tagger.py:46-47`).
- **اجزای قابل استفاده مجدد:** الگوی Unix socket + `--follow-parent` برای ایزولاسیون IPC موتور.

### `IMP-09` — `S-claude-opus-5.6-xhigh` (`jostar`) (میانگین: ۳.۸ — بهترین داده خام و دیکشنری)
- **نقاط قوت (`VERIFIED`/`READ`):**
  - **بزرگ‌ترین دیکشنری واقعی در کل ۱۵ پروژه (`VERIFIED`):** `offline_bundle/dictionary.tsv` (۸.۲۵ MB، **۲۳۲,۸۱۱ خط**: ۹۴,۴۲۳ فارسی + ۱۳۸,۳۸۸ انگلیسی، دسته‌ها: `p`:22,301، `t`:136,905، `w`:73,312، `k`:293).
  - **کامل‌ترین مجموعه داده اولیه (`offline_bundle/initial/`):** `iran-hosted-domains.txt` (۱۲۷,۰۶۹L)، `chocolate4u-ir.txt` (۵۷,۵۵۹L)، `chocolate4u-category-ir.txt` (۴۰,۹۹۰L)، `mirava-mirrors.yaml` (۷۸۱L)، `awesome-iran.md` (۳۴۱L)، ۱۴ فایل `irwatch/*.json` و `ir_cidr.txt`.
  - **بهترین طراحی canary دروازه قطعی (`engine/gate.py:15-26`):** ۶ لنگر بین‌المللی غیرگوگل/غیرCDN با handshake TLS تاییدشده (بدون HTTP و بدون DNS خارجی) و **حد نصاب `NEEDED=2`** (با اشاره صریح به سفیدلیست‌شدن برخی سایت‌های خارجی در قطعی دی‌ماه ۱۴۰۴ / ژانویه ۲۰۲۶!).
  - جدول‌های `sections` و `sections_fts` + `links_fts` برای بازگرداندن زیربخش دقیق (ایده `PersianCrawler`).
  - نرمال‌سازی فارسی دقیق ۵/۵ و `is_filter_ip('10.10.34.254')=True` (`VERIFIED`).
- **نقاط ضعف:** وابسته به `lxml`/`dnspython`/`pyahocorasick`/`trafilatura`/`httpx` (روی stdlib کامل بالا نمی‌آید)، استفاده از `pickle.loads` (`engine/tagger.py:45`)، **استفاده از `CERT_NONE` روی کنترل‌های داخلی در `engine/gate.py:43` و `net.py:129`**، و پوشه `offline_bundle/browser/` فاقد باینری واقعی Chromium.
- **اجزای قابل استفاده مجدد:** **`offline_bundle/dictionary.tsv`، `offline_bundle/initial/*`، و `engine/gate.py` (مهم‌ترین دارایی‌های مکمل برای ادغام با `IMP-03`)!**

### `IMP-10` — `S-claude-sonnet-5.6-high` (میانگین: ۳.۴)
- **نقاط قوت (`VERIFIED`/`READ`):** مشابه `IMP-04`: `classify.ts` (۱۰/۱۰ `VERIFIED`)، `normalize.ts` (۵/۵ دقیق `VERIFIED`)، دیکشنری `data/dictionary.tsv` (۷,۵۵۸ خط)، آداپتور برتینا.
- **نقاط ضعف:** نسبت به `IMP-04` فاقد تشخیص قطع شبکه محلی (`networkUp()`) و تازه‌سازی پس‌زمینه `guard.ts` است؛ بنابراین در قطعی Wi-Fi کاربر ممکن است سایت‌ها را اشتباهی `unreachable` ثبت کند. همان مشکلات Postgres و `vendor/` ناقص و `pickle.loads` (`tools/tagger.py:54`).

### `IMP-11` — `S-gemini-3.8-flash-high` (میانگین: ۱.۷ — ضعیف‌ترین و دارای آسیب‌پذیری امنیتی بحرانی)
- **نقاط قوت (`VERIFIED`/`READ`):** ماژول `detector.py` خالص‌پایتون است و تست‌های پایه فیلترینگ و کپچا را پاس کرد (`VERIFIED`).
- **نقاط ضعف جدی:**
  - **آسیب‌پذیری واقعی XSS (بحرانی):** در `src/engine/db.py:342` خروجی خام `snippet(pages_fts, ...)` تولید می‌شود و در `src/app/page.tsx:816` مستقیماً با `dangerouslySetInnerHTML={{ __html: hit.snippet }}` رندر می‌شود! هر صفحه خزیده‌شده با `<img onerror=...>` می‌تواند کد JS در مرورگر محلی کاربر اجرا کند.
  - **داده اولیه جعلی/محدود:** `src/engine/initial_data.py` با وجود ادعای مشتق‌شدن از `bootmortis`/`Mirava`/`chocolate4u` فقط **۴۵ دامنه hardcoded** دارد!
  - بدون صف پایدار خزش (بدون `pause/resume`)، `verify=False` در سه محل (`crawler.py:84,185`، `verifier.py:186`)، `pickle.load` (`tagger.py:198`)، فایل یکپارچه غول‌آسای ۱۴۲۵ خطی `src/app/page.tsx`، `fa_exact=false` (`VERIFIED`) و وابستگی به `ahocorasick`/`httpx`.
- **توصیه:** هیچ بخشی استخراج نشود.

### `IMP-12` — `S-gemini-4-carbon-high` (میانگین: ۲.۸)
- **نقاط قوت (`READ`/`VERIFIED`):** اجرای امن `dnsx -duc -auth=false` و `httpx` با لیست آرایه‌ای بدون `shell=True`، جدول‌های `crawl_jobs`/`crawl_queue`/`connection_audit`، `shutdown_guard.py` (تست‌شده `VERIFIED`: مسدودسازی `8.8.8.8`/`1.1.1.1` و تشخیص `10.10.34.254`)، و `db.py` با FTS5 (`VERIFIED`).
- **نقاط ضعف:** باوجود حجم ۲۹.۲۹ MB در `offline_bundle/`، به دلیل نبود فایل‌های `.so` با خطای `ahocorasick` متوقف می‌شود. فایل `offline_bundle/seeds/chocolate4u_v2ray_category_ir.txt` فقط ۷۴ خط `include:` است و لیست واقعی `bootmortis` را ندارد. `pickle.load` (`engine/tagger.py:83`) و `CERT_NONE` (`engine/verifier.py:515`). `fa_exact=false` در نیم‌فاصله (`VERIFIED`).

### `IMP-13` — `S-inkling-2-small` (میانگین: ۲.۵)
- **نقاط قوت (`VERIFIED`/`READ`):** نرمال‌سازی فارسی دقیق ۵/۵ (`VERIFIED`)، `html.ts:detectBlocking` قابل استفاده، `src/data/seed.json` واقعی با ۷۱,۵۱۴ خط.
- **نقاط ضعف:** وابستگی به PostgreSQL بدون FTS5، بدون تگ `slow`/`incomplete` صریح در `src/lib/`، بدون اسکریپت نصب آفلاین/bundle، بدون `node_modules`، خطای امضا/رابط در تست `AhoCorasick` (`count=0` در الگوی ساده)، بدون تست جامع تاییدشده.

### `IMP-14` — `S-mistral-5-flash-max` (میانگین: ۲.۷)
- **نقاط قوت (`VERIFIED`):** یکی از تنها دو پیاده‌سازی که **بدون هیچ wheel خارجی با stdlib اجرا می‌شود** و ۱۰ از ۱۲ تست زنده جعبه‌سیاه را پاس کرد (`healthy`, `slow`, `incomplete`, `captcha_403`, `filtered`, `unreachable`, `pytorch_depth4`, `repeat_search_local`, `persian_variants`, `no_foreign_egress`؛ حافظه فقط ۲۳.۸ MB) و دروازه fail-closed واقعی دارد.
- **نقاط ضعف تاییدشده با اجرای زنده (`VERIFIED`):**
  - **`pause_resume` شکست خورد (`TIMEOUT_AFTER_20S`)**: صف خزش در حافظه RAM (`deque`) است (`engine/engine.py:701-711`)، فقط `time.sleep(0.4)` می‌زند و دستور `resume` صفی را ادامه نمی‌دهد.
  - **باگ scope در `manual-working`**: اعمال روی `http://127.0.0.1:47999/` کل دامنه `127.0.0.1` از جمله پورت دیگر (`/persian`) را به `override: marked working by user` تغییر داد!
  - تگ‌زن هنگام نبود `pyahocorasick` روی صفحه پرمحتوای فارسی `tags: []` برگرداند.
  - استفاده از `pickle.loads` (`engine/engine.py:466`) و اسکیمای دوگانه غیرضروری (PostgreSQL + SQLite).

### `IMP-15` — `S-muse-ember-max` (میانگین: ۲.۵)
- **نقاط قوت (`VERIFIED`/`READ`):** نرمال‌سازی فارسی دقیق ۵/۵ (`VERIFIED`)، ساختار صفحه‌بندی UI تمیز و بدون `dangerouslySetInnerHTML`.
- **نقاط ضعف:** لیست seed hardcoded کوچک (~۳۴۰ دامنه در `seed-sites.ts`)، بدون نگهداری automaton روی دیسک (`src/lib/aho.ts:5-7` صراحتاً در کامنت می‌گوید فقط در حافظه ساخته می‌شود)، بدون مرورگر headless، بدون تگ `slow`/`incomplete` صریح، وابستگی به PostgreSQL بدون FTS5، بدون بسته آفلاین.

---

## ۶. بهترین منبع و نفر دوم (Runner-up) برای هر مؤلفه `A` تا `M`

| مؤلفه | بهترین منبع | نفر دوم | دلیل انتخاب (`VERIFIED`/`READ`) |
|---|---|---|---|
| **A. موتور تایید** | **`IMP-03`** (عملی) / **`IMP-02`** (تئوری) | **`IMP-07`** | `IMP-03` تنها موتوری است که روی stdlib زنده اجرا شد و هر ۶ وضعیت تایید را درست داد (`VERIFIED`)؛ `IMP-07` ایده عالی TCP knock دو لاینه برای ۱۳۵هزار دامنه دارد (`READ`). |
| **B. فیلترینگ و دروازه قطعی** | **`IMP-05`** (write gate) + **`IMP-09`** (6-anchor TLS quorum) | **`IMP-02`** (`gateway.py`) | `IMP-05` چک دوگانه قبل از `COMMIT` با `rollback` دارد (`READ`)؛ `IMP-09` حد نصاب ۲ از ۶ لنگر بدون DNS خارجی را پیاده کرده (`READ`)؛ `IMP-02` پروکسی تک‌درگاهی دارد (`READ`). |
| **C. خزش عمیق، صف، pause/resume** | **`IMP-03`** | **`IMP-02`** (`Scrapy`) | `IMP-03` زنده تست و تایید شد (`pytorch` عمق ۴ در 204ms + `pause/resume` واقعی با SQLite `crawl_queue`)؛ `IMP-02` سنگین‌تر است اما از `Scrapy+robots.txt` بومی بهره می‌برد. |
| **D. آداپتور برتینا** | **`IMP-02`** (`discover.py`) | **`IMP-04`** (`search.ts`) | `IMP-02` علاوه بر پارس HTML، URLهای متنی (`written()`) و استثنای هم‌میزبانی دایرکتوری‌ها را هم پشتیبانی می‌کند (`READ`). |
| **E. استخراج لینک و پایگاه اولیه** | **`IMP-09`** (`offline_bundle/initial/*`) | **`IMP-02`** (`extra-sites.tsv` + `build_seed.py`) | `IMP-09` تنها پیاده‌سازی با snapshot واقعی و کامل تمام منابع (bootmortis, chocolate4u, Mirava, awesome-iran, ۱۴ فایل IrWatch, ir_cidr) است (`READ`). |
| **F. تگ‌زنی، دیکشنری، نرمال‌سازی فارسی** | داده: **`IMP-09`** (`dictionary.tsv`) / کد: **`IMP-03`** (`_no_pickle`) | **`IMP-02`** (`text.py` + `chars.json`) | دیکشنری ۲۳۲,۸۱۱ خطی `IMP-09` (۹۴k فارسی!) بی‌رقیب است (`VERIFIED`)؛ تگ‌زن بدون pickle در `IMP-03` امن‌ترین است (`VERIFIED`). |
| **G. اسکیمای DB، FTS5، overrideها** | **`IMP-02`** (`schema.sql` + Drizzle `sqlite-core`) | **`IMP-09`** (`sections_fts`) / **`IMP-03`** | `IMP-02` یک SQLite واحد مشترک بین Python و Next.js دارد؛ `IMP-09` جست‌وجوی زیربخش (`sections_fts`) اضافه می‌کند (`READ`). |
| **H. جست‌وجو و رتبه‌بندی** | **`IMP-03`** | **`IMP-02`** | URL دقیق عمق ۴، بدون suggestion/did-you-mean، پیام صادقانه «در N صفحه اسکن‌شده یافت نشد» (`VERIFIED`). |
| **I. رابط کاربری فارسی RTL** | **`IMP-02`** | **`IMP-05`** | ماژولار، تمیز، بدون Google font، فونت محلی `Vazirmatn`/`Lalezar`، بدون XSS (`READ`). |
| **J. بسته آفلاین و نصب‌کننده** | **`IMP-02`** (`bundle/install.sh`) | **`IMP-07`** (`apparmor-rozaneh`) | بررسی `sha256sum`، مخزن `file:` برای `.deb`های کرومیوم، پروفایل AppArmor اوبونتو 23.10+، حفظ داده کاربر حین ارتقا (`READ`). |
| **K. پشتیبانی آپارات و بله** | **هیچ‌کدام (۰)** | **هیچ‌کدام (۰)** | هیچ پیاده‌سازی از `yt-dlp PR #18128`، `smart-dl`، `AparatChi`، `python-bale-bot` یا `ArchiveBox` استفاده نکرده است. موارد یافت‌شده صرفاً نام دامنه در لیست seed یا probe هستند. |
| **L. امنیت** | **`IMP-03`** | **`IMP-02`** | بدون `pickle`، بدون `shell=True`، بدون XSS، CLI مسدودکننده loopback و `harness` ایزوله (`VERIFIED`). بدترین: `IMP-11` (XSS در `page.tsx:816` + `verify=False` + `pickle.load`). |
| **M. تست‌ها و کیفیت کد** | **`IMP-03`** و **`IMP-02`** | **`IMP-05`** / **`IMP-07`** | ساختار تمیز، صداقت در گزارش محدودیت‌ها و مجوزها (`docs/REPORT.md` در `IMP-02`؛ قبولی زنده در `IMP-03`). |

---

## ۷. گزارش صادقانه ارتباطات خروجی و محدودیت‌ها

- **ترافیک خروجی در طول این تحلیل:**
  - کلون مخزن `https://github.com/anatal3/repair3d.git` برای دریافت `search/`.
  - **هیچ ارتباط خروجی در زمان اجرای کیت آزمون جعبه‌سیاه** به گوگل، DNS خارجی، CDN یا فونت رخ نداد. تمام درخواست‌های mock روی `127.0.0.1` اجرا شدند.
  - تنها تلاش‌های مسدودشده در تله سوکت (`IMP-03`): ۴ فراخوانی `DNS:` روی IPهای خام canary (`185.15.59.224:443`, `208.80.154.224:443`, `207.241.224.2:443`, `192.0.2.1:443`) هنگام تست جداگانه رد شدن loopback در CLI.
- **محدودیت‌های اصلی که باید در فاز مونتاژ برطرف شوند:**
  1. هیچ‌کدام از ۱۵ مخزن فایل‌های `.so`، باینری واقعی Chromium، یا `node_modules` آفلاین را شامل نمی‌شوند؛ این موارد باید روی یک ماشین آنلاین امن برای ساخت بسته نهایی جمع‌آوری و با SHA-256 پین شوند.
  2. تست‌های واقعی **در قطعی بین‌المللی واقعی ایران** و روی **HP ZBook 15 G3 با اوبونتو** انجام نشده‌اند.
  3. پیاده‌سازی‌های `IMP-02/05/06/07/08/09/11/12` به دلیل نبود `wheel`ها فقط در سطح ماژول‌های stdlib و ممیزی کد ارزیابی شدند، نه اجرای کامل end-to-end.
  4. برای `IMP-01/04/10/13/15` به دلیل نبود `node_modules` و PostgreSQL، فقط ماژول‌های خالص TypeScript با `node --experimental-strip-types` اجرا شدند.
  5. پشتیبانی از **آپارات و بله** و **دوربین/آرشیو آفلاین** (`ArchiveBox` / `yt-dlp`) در تمام ۱۵ پیاده‌سازی غایب است.
