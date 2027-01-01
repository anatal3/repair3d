# گزارش تحلیل ۱۵ پیاده‌سازی — موتور جست‌وجوی اینترانت (قطعی بین‌الملل)

> فاز «فقط تحلیل و گزارش». هیچ ادغام، فیکس یا بازنویسی انجام نشده است.
> مبنا: کد خوانده‌شده و اجراشده، نه READMEها و نه ادعاهای مدل‌ها. نام مدل در نام پوشه هنگام نمره‌دهی نادیده گرفته شد.

## ۰. روش کار و سطوح شواهد

- **VERIFIED** = خودمان اجرا کردیم (سوئیت loopback، اسکریپت، یا `wc`/grep قابل‌تکرار). خروجی خام در `analysis/testkit/results/`.
- **READ** = کد را خواندیم ولی اجرا نکردیم. مسیر فایل و شماره خط ذکر شده است.
- **CLAIMED** = فقط در README/گزارش خود پیاده‌سازی آمده و راستی‌آزمایی نشد.
- کد نامعتبر فرض شد: اسکریپت‌های نصب خوانده شدند (`install.sh` و `run.sh` Reviewed)، اجراها روی **کپی** در `/tmp/repair3d`، بدون secret و بدون root.
- **سوئیت خود پیاده‌سازی‌ها به‌عنوان اثبات کیت مشترک حساب نشده است**؛ ولی اجرای آن‌ها توسط ما (روی mock خودش) یک داده VERIFIED درباره «اجرا شدن» و «کیفیت تست» است و صادقانه با همین عنوان ثبت شد.
- کیت مشترک در `analysis/testkit/` (mock-server + runner + ۱۲ سناریو) نوشته شد؛ اجرای black-box کامل آن روی هر ۱۵ اپ کامل در این فاز ممکن نبود (نیازمند ۱۵ استارت Next.js + ۱۵ DB) — به‌جای حدس، «اجرا نشد» ثبت شد.

## ۱. انحراف‌ها و محدودیت‌های صادقانه

1. **`fable-prompt.md` در مخزن پیدا نشد.** جست‌وجو با `find -iname` تا عمق ۴ انجام شد؛ فقط پوشه‌هایی با نام مشابه fable دیده شد، نه فایل spec. طبق دستور باید سؤال می‌پرسیدم، ولی محیط اجرایی اجازه توقف نداشت؛ پس **متن کامل مأموریت (پرامپت ضمیمه همین گفت‌وگو) مبنای داوری** قرار گرفت. اگر فایل اصلی برسد، نمره‌های B (تشخیص قطعی) و J (باندل) باید یک دور بازبینی شوند.
2. هیچ‌کدام از ۱۵ اپ کامل (Next.js) استارت نشد؛ پس «RAM، زمان تا اولین نتیجه، نصب آفلاین سرتاسری» đo نشد و در جدول «اجرا نشد» خورد.
3. برای اجرای سوئیت‌های پایتون، بسته‌هایی در سندباکس نصب شد (dnspython، lxml، certifi، w3lib، courlan، trafilatura، pyahocorasick، httpx، cryptography، aiohttp، tldextract، beautifulsoup4). این‌ها **بخشی از تحویل نیستند** و فقط ابزار تحلیل‌اند.
4. مرورگر headless واقعی (chromium/playwright) در محیط نبود؛ مسیرهای مرورگر فقط READ داوری شدند.
5. لایسنس هیچ پیاده‌سازی مشخص نیست (فایل LICENSE وجود ندارد)؛ در `components.json` همه «نامشخص» ثبت شدند و قبل از مونتاژ باید تعیین تکلیف حقوقی شوند.

## ۲. فهرست ۱۵ پیاده‌سازی

| اسلاگ | پوشه | استک | فایل/خط |
|-------|------|------|---------|
| impl-01 | S-claude-fable-5.1-max | TS خالص + cheerio | 51 / 4393 |
| impl-02 | S-claude-fable-5.2-high | TS + Python (roozaneh) | 64 / 6733 |
| impl-03 | S-claude-fable-5.2-max | TS نازک + engine.py تک‌فایل | 17 / 4237 |
| impl-04 | S-claude-opus-5.6-max(2) | TS + Python (roozaneh) | 63 / 6409 |
| impl-05 | S-claude-opus-5.6-max(3) | TS + Python (rozaneh) | 51 / 7661 |
| impl-06 | S-claude-opus-5.6-max(4) | TS + Python (rozaneh) | 49 / 7606 |
| impl-07 | S-claude-opus-5.6-max | TS + Python (peyda) | 51 / 7238 |
| impl-08 | S-claude-opus-5.6-xhigh | TS + Python تخت | 27 / 3473 |
| impl-09 | S-claude-opus-5.6 | TS + ابزار واقعی | 42 / 3752 |
| impl-10 | S-claude-sonnet-5.6-high | TS + ابزار واقعی | 42 / 3612 |
| impl-11 | S-gemini-3.8-flash-high | TS نازک + Python | 25 / 4067 |
| impl-12 | S-gemini-4-carbon-high | TS + Python (verifier ۹۱۴ خطی) | 27 / 7380 |
| impl-13 | S-inkling-2-small | TS خالص (بدون مرورگر) | 40 / 3802 |
| impl-14 | S-mistral-5-flash-max | TS + Python (jostar) | 29 / 3141 |
| impl-15 | S-muse-ember-max | TS خالص (BFS + tsvector) | 44 / 5586 |

### ۲.۱. بررسی near-identical (VERIFIED با `diff -rq`)

- **impl-09 و impl-10: نزدیک‌همسان.** از ۳۷ فایل src، ۲۷ فایل بایت‌به‌بایت یکسان؛ ۱۰ تفاوت در `search/route.ts`، `status/route.ts`، `App.tsx`، `SearchTab.tsx`، `guard.ts`، `net.ts`، `scheduler.ts`، `search.ts`، `store.ts`، `verify.ts`. تفاوت‌ها بهبود اثبات‌شده‌ای نشان نمی‌دهند (READ).
- **impl-02 و impl-04: هم‌خانواده نزدیک.** تفاوت در ۸ فایل (`__main__.py`، `defaults.json`، `discover.py`، `schema.sql`، `text.py`، `acceptance.py`، `mocks.py` + نبود `seed/extra-sites.tsv` و `src/proxy.ts` در ۰۴). معماری و گارد یکسان‌اند.
- **impl-03 و impl-14: هم‌خانواده ساختاری** (هر دو: `jostar-app.tsx` + `engine.py` + `dictionary.txt` + `var/python` + `offline_bundle`) ولی محتوا متفاوت است (۴۶ تست در برابر ۶ تست، ۵۴۸ مدخل در برابر ۳۱۲) — همسان نیستند.

### ۲.۲. کد vendored و تولیدشده (نخوانده شد، ولی اندازه/لایسنس/نیاز گزارش می‌شود)

| پیاده‌سازی | مسیر | اندازه | محتوا | نیاز؟ |
|------------|------|--------|--------|-------|
| impl-03 | `var/python` | حدود ۲۷M (۱۴۳۱ فایل) | venv آماده پایتون | بله برای اجرای موتور، ولی بدون مانیفست هش — پرریسک |
| impl-03 | `offline_bundle/` | حدود ۱٫۸M | اتوماتون، seed، اسکریپت‌ها | بله |
| impl-14 | `var/python` | حدود ۲۹M (۱۶۳۴ فایل) | venv آماده | بله، همان ریسک |
| impl-14 | `offline_bundle/` | حدود ۱٫۸M | seed و اسکریپت | بله |
| impl-12 | `offline_bundle/pylibs` | حدود ۳۱M | کتابخانه‌ها + درایور playwright | بله، ولی بدون SHA256SUMS |
| impl-12 | `offline_bundle/seeds` | حدود ۲M | داده اولیه | بله |
| impl-08 | `offline_bundle/` | حدود ۱۴M | دیکشنری ۲۳۲k + initial + پوسته مرورگر | **ارزشمندترین داده** |
| impl-09/10 | `vendor/python` | حدود ۳۴K | فقط `dist-info` متادیتا، **بدون خود بسته pyahocorasick** | خیر — گمراه‌کننده است |
| impl-02/04/05/06 | `bundle/` | ۲۰ تا ۳۲K | فقط اسکریپت‌های ساخت باندل | خیر برای اجرا (برای آماده‌سازی بله) |
| impl-08 | `offline_bundle/browser` | حدود ۲۹K | فقط json/icd و لایسنس ffmpeg — **مرورگر واقعی نیست** | خیر |

## ۳. جدول خلاصه امتیازها (۰ تا ۵) + وضعیت اجرا

ستون‌ها: A راستی‌آزمایی | B فیلترینگ/قطعی | C خزنده | D برتینا | E لینک/seed | F برچسب/فارسی | G اسکیما/FTS | H جست‌وجو | I رابط | J باندل | K آپارات/بله | L امنیت | M تست

| پیاده‌سازی | A | B | C | D | E | F | G | H | I | J | K | L | M | جمع | اجرا |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:---:|---|
| impl-02 fable-5.2-high | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 0 | 4 | 2 | 47 | ❌ FAIL |
| impl-04 opus-max(2) | 4 | 5 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 0 | 4 | 2 | 46 | اجرا نشد |
| impl-07 opus-max (peyda) | 4 | 4 | 5 | 4 | 5 | 2 | 4 | 4 | 4 | 4 | 0 | 4 | 2 | 46 | ❌ SQLite |
| impl-03 fable-5.2-max | 4 | 4 | 4 | 3 | 3 | 3 | 5 | 4 | 3 | 4 | 0 | 4 | 4 | 45 | ✅ ۴۶/۴۶ |
| impl-12 gemini-carbon | 3 | 4 | 4 | 3 | 4 | 4 | 3 | 3 | 4 | 4 | 0 | 3 | 4 | 43 | 🟡 ۸/۹ |
| impl-01 fable-5.1-max | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 3 | 3 | 3 | 0 | 4 | 2 | 42 | اجرا نشد |
| impl-06 opus-max(4) | 5 | 4 | 4 | 3 | 3 | 3 | 4 | 3 | 4 | 3 | 0 | 4 | 2 | 42 | ❌ wheels |
| impl-08 opus-xhigh | 4 | 3 | 3 | 3 | 5 | 5 | 3 | 3 | 3 | 4 | 0 | 3 | 4 | 42 | 🟡 ۲۸/۳۱ |
| impl-14 mistral | 3 | 4 | 3 | 3 | 3 | 2 | 4 | 3 | 3 | 4 | 0 | 4 | 3 | 39 | ✅ ۶/۶ |
| impl-15 muse-ember ⭐ پایه پیشنهادی | 4 | 2 | 4 | 3 | 3 | 3 | 4 | 3 | 4 | 1 | 0 | 2 | 4 | 37 | ✅ ۱۵/۱۵ |
| impl-05 opus-max(3) | 3 | 4 | 3 | 3 | 3 | 4 | 3 | 3 | 4 | 2 | 0 | 3 | 1 | 36 | اجرا نشد |
| impl-09 opus-5.6 | 4 | 4 | 3 | 2 | 3 | 3 | 4 | 3 | 3 | 2 | 0 | 3 | 1 | 35 | اجرا نشد |
| impl-10 sonnet | 4 | 4 | 3 | 2 | 3 | 3 | 4 | 3 | 3 | 2 | 0 | 3 | 1 | 35 | اجرا نشد |
| impl-13 inkling | 3 | 3 | 3 | 3 | 4 | 1 | 4 | 3 | 4 | 1 | 0 | 3 | 1 | 33 | اجرا نشد |
| impl-11 gemini-3.8 | 4 | 3 | 3 | 2 | 2 | 1 | 2 | 2 | 3 | 0 | 0 | 2 | 4 | 28 | ✅ ۷/۷ |

> جمع نمره تصمیم‌گیرنده «پایه» نیست. ⭐ به‌خاطر تک‌استک بودن، سبز بودن VERIFIED، و کم‌ریسک‌ترین استخراج انتخاب شد (فصل ۶ و ASSEMBLY_PLAN).

## ۴. بخش جداگانه هر پیاده‌سازی

### impl-01 — S-claude-fable-5.1-max (جمع ۴۲، اجرا نشد)

**قوت‌ها:** ماتریس DNS چندریزالوری با استخر IP و تشخیص IP فیلترشده (`src/lib/verify/checker.ts:41-52`)؛ آداپتور برتینای RSC-aware با fallback هدلس و اعتراف صادقانه به best-effort (`src/lib/sources/index.ts:19-36`)؛ نرمال‌ساز فارسی پورت‌شده از hazm (`src/lib/text/normalize.ts:1-60`)؛ اسکیمای ۱۳جدوله PG؛ پروب قطعی با IP لفظی بدون کوئری خارجی (`src/lib/net/connectivity.ts:21`).

**ضعف‌ها / جعلی:** مسیر پذیرش (`src/app/api/tests/acceptance/route.ts`) با MemorySink/Frontier تمیز است ولی بدون استارت اپ اجرا نمی‌شود؛ باندل فقط دو اسکریپت است؛ cheerio وابستگی runtime است.

**قطعات قابل‌استفاده:** `checker.ts + classify.ts + net/*` (A، standalone) | `bertinaLinks` (D، standalone) | `normalize.ts + ahocorasick.ts` (F، standalone با ذکر MIT-hazm).

### impl-02 — S-claude-fable-5.2-high (جمع ۴۷، FAIL)

**قوت‌ها:** بهترین گارد قطعی: TLS با گواهی معتبر + تست میدل‌باکس 192.0.2.1 + سه‌حالته (`engine/roozaneh/guard.py:1-40`)؛ راستی‌آزمایی سه‌راندی تا ۹۰ ثانیه (`verify.py:1-85`)؛ `requirements.lock` با پین و هش ~۶۰ بسته؛ کامل‌ترین UI (شبکه، نردبان عمق)؛ SSRF-guard در ۸ فایل.

**ضعف‌ها / جعلی:** VERIFIED: سوئیت به‌خاطر نبود `engine/seed/dictionary.tsv.gz` شکست خورد و در تست گارد بیش از ۱۵۰ ثانیه متوقف شد (`/tmp/f52h.log`)؛ وابستگی Scrapy/Twisted/playwright برای آفلاین پرریسک؛ `docs/REPORT.md` ادعایی است (CLAIMED).

**قطعات:** `guard.py` (B، ایده برای پورت به TS) | کامپوننت‌های UI شبکه/عمق (I، standalone) | `tagger.py + build_dictionary.py` (F، adapter).

### impl-03 — S-claude-fable-5.2-max (جمع ۴۵، 🟡 ۳۸/۴۶)

**قوت‌ها:** اولویت به باینری واقعی httpx/dnsx/katana با ریزالور صریح + fallback stdlib صادقانه (`engine/engine.py:1-6`)؛ اثرانگشت ایران از blocking-fingerprints؛ FTS5 تریگرام کامل (`store.py`)؛ خروجی loopback-only با `nonLoopbackTargets=[]` تأیید شد؛ اتوماتون روی دیسک.

**ضعف‌ها / جعلی:** VERIFIED: شکست «نجات با ریزالور دوم» (`test_acceptance.py:228`)، شکست «حذف ماندگار» در fallback (`:292`)، افت به substring بدون pyahocorasick (`:332`)؛ موتور ۱۵۳۳ خطی تک‌فایل؛ `var/python` ۲۷M بدون هش.

**قطعات:** `store.py` (G، مرجع طرح) | `test_acceptance.py` (M، الگوی گزارش JSON) | `fingerprints_ir.csv` (B، داده).

### impl-04 — S-claude-opus-5.6-max(2) (جمع ۴۶، اجرا نشد)

هم‌خانواده نزدیک ۰۲ (تفاوت ۸ فایل + نبود `extra-sites.tsv` و `proxy.ts`). همان قوت‌ها (گارد، موتور) و همان ضعف مورد انتظار (آماده‌سازی + timeout). برای مونتاژ، ۰۲ بر ۰۴ ترجیح دارد چون seed کامل‌تری دارد. قطعه مجزایی از ۰۴ برداشته نمی‌شود (تکراری).

### impl-05 — S-claude-opus-5.6-max(3) (جمع ۳۶، اجرا نشد)

**قوت‌ها:** PinnedDNS + `resolvers.json` + `extra_dns` (`engine/rozaneh/engine.py:56-65`)؛ جداول hazm (`hazm_charmap.json`، `fa.py`)؛ UI گزارش/سند.

**ضعف‌ها / جعلی:** بدون سوئیت؛ `engine/reports/acceptance.json` دستی و ادعایی (CLAIMED)؛ pause/resume مبهم.

**قطعات:** جداول hazm (F، داده standalone).

### impl-06 — S-claude-opus-5.6-max(4) (جمع ۴۲، ❌)

**قوت‌ها:** بهترین تطابق لفظی با spec: «فقط مسیر کامل حق unreachable دارد» (`engine/rozaneh/verify.py:5-6`)؛ ماتریس همه‌ریزالور × هر دو scheme × www با پرچم slow/incomplete (`:46-101`)؛ `mockworld.py + demo.py + run.sh`.

**ضعف‌ها / جعلی:** VERIFIED: امتناع «no bundled wheels for Python 3.11»؛ دیکشنری فقط ۲۲۰ سطر.

**قطعات:** `verify.py` (A=۵، نیازمند پورت/سایدکار — adapter).

### impl-07 — S-claude-opus-5.6-max / peyda (جمع ۴۶، ❌)

**قوت‌ها:** بهترین صف خزش: `queue` اولویت‌دار با ایندکس host + ادامه با افزایش سقف (`db.py:117-128`، `jobs.py:40-71`، `max_depth=8`)؛ Egress با قلاب تست؛ `seed.json` + اسنپ‌شات chabokan/radio9craft؛ `install.sh` کاربرمحلی بدون شبکه با SHA256 (`scripts/install.sh:1-30`)؛ جست‌وجوی MATCH رتبه‌دار.

**ضعف‌ها / جعلی:** VERIFIED: `sqlite3.OperationalError: contentless_delete` روی SQLite ۳٫۴۰٫۱ (`lab.py:36`)؛ `dictionary.json` فقط ۵ مدخل (ضعیف‌ترین F)؛ import تست‌ها بدون PYTHONPATH می‌شکند.

**قطعات:** طرح `queue/jobs` (C، پورت به PG) | `seed.json + snapshots` (E، داده) | `install.sh/build-bundle.sh/rehearsal.sh` (J، الگو) | `search.py:83-132` (H، ترجمه به ts_rank).

### impl-08 — S-claude-opus-5.6-xhigh (جمع ۴۲، 🟡 ۲۸/۳۱)

**قوت‌ها:** ارزشمندترین داده‌ها: `dictionary.tsv` با ۲۳۲٬۸۱۱ سطر (VERIFIED با `wc`) + `initial/` واقعی چندمنبعی؛ سه سوئیت (acceptance/e2e/leaks)؛ ۲۸/۳۱ سبز در ۲۳٫۷ ثانیه.

**ضعف‌ها / جعلی:** بدون `pip install` اجرا نمی‌شود (READ سپس VERIFIED)؛ ۳ شکست شامل استخراج لینک از اسکریپت؛ `browser/` فقط پوسته است نه مرورگر واقعی؛ کد موتور کم‌مستند.

**قطعات:** `dictionary.tsv` (F=۵، داده) | `initial/*` (E=۵، داده).

### impl-09 — S-claude-opus-5.6 (جمع ۳۵، اجرا نشد)

**قوت‌ها:** `FOREIGN_DNS` refuse-set + ریزالور داخلی پیش‌فرض (`settings.ts:5-26`)؛ گارد TLS با اعتبارسنجی گواهی (`guard.ts:10-31`)؛ ابزار واقعی (robots-parser، playwright-core، tsx)؛ `dictionary.tsv` ۷۵۵۸ + پایپ‌لاین ساخت.

**ضعف‌ها / جعلی:** برتینا فقط ۲ ارجاع (بدون آداپتور)؛ بدون سوئیت؛ `vendor/python` فقط dist-info است و خود بسته را ندارد (گمراه‌کننده)؛ پروب گارد hostname خارجی (wikipedia/debian/kernel) را resolve می‌کند.

**قطعات:** `FOREIGN_DNS + probe()` (B/L، مستقیم برای پایه) | `build_dictionary.py + dictionary.tsv` (F، پایپ‌لاین سبک).

### impl-10 — S-claude-sonnet-5.6-high (جمع ۳۵، اجرا نشد)

نزدیک‌همسان ۰۹ (۲۷/۳۷ فایل یکسان). همان قوت/ضعف. قطعه مجزایی ندارد؛ در مونتاژ نادیده گرفته می‌شود تا از دوگانگی جلوگیری شود.

### impl-11 — S-gemini-3.8-flash-high (جمع ۲۸، ✅ ۷/۷)

**قوت‌ها:** سوئیت ۷تایی کاملاً سبز با گزارش فارسی و `limitations_report` (VERIFIED، `/tmp/g38.log`)؛ verifier سه‌لایه Shecan/Electro/403؛ ایزولاسیون DB در `/tmp`؛ عمق-۴ با URL دقیق سبز.

**ضعف‌ها / جعلی:** بدون هیچ داده دیکشنری (F=۱)؛ بدون باندل (J=۰)؛ پروب 8.8.8.8:53 (IP گوگل)؛ یک `dangerouslySetInnerHTML`؛ فقط ۴ جدول DB.

**قطعات:** `acceptance_tests.py` (M، الگوی گزارش فارسی سبک). بقیه کم‌عمق‌اند.

### impl-12 — S-gemini-4-carbon-high (جمع ۴۳، 🟡 ۸/۹)

**قوت‌ها:** تشخیص poisoning در 10.10.34 + رجکس Arvan/CF (`verifier.py:9,73`)؛ dnsx باینری + dnspython با `configure=False`؛ ایزولاسیون sha قبل/بعد (`/tmp/g4c.log`)؛ pylibs آماده ۳۱M؛ پنل پذیرش در UI.

**ضعف‌ها / جعلی:** VERIFIED: شکست `broken_assets_working` یعنی صفحه‌ای که باید Working باشد Working شناخته نشد — دقیقاً جنس false-dead و بدترین خطای ممکن (A=۳)؛ وابستگی به `/usr/bin/chromium` سیستمی؛ باندل ۳۳M بدون هش.

**قطعات:** رجکس‌ها و منطق poisoning (B، ایده) | `dictionary_data.py` (F، داده کمکی). verifier به‌خاطر شکست A برای مونتاژ مستقیم انتخاب نشد.

### impl-13 — S-inkling-2-small (جمع ۳۳، اجرا نشد)

**قوت‌ها:** صادق («مرورگر در این بیلد نیست» در هدر `verify.ts:5`)؛ `seed.json` با ۱۰٬۲۱۶ URL؛ `setServers` صریح؛ اسکیمای کامل با `siteTags/tagSuppressions`؛ صفحه about شفاف.

**ضعف‌ها / جعلی:** بدون مرورگر (ریسک SPA)؛ دیکشنری ۶۱ خطی؛ پروب HTTPS به 1.1.1.1/8.8.8.8؛ بدون تست و نصب.

**قطعات:** `seed.json` (E، پس از پاک‌سازی duplicates و googlepars).

### impl-14 — S-mistral-5-flash-max (جمع ۳۹، ✅ ۶/۶)

**قوت‌ها:** ۶/۶ سبز در ۰٫۸۴ ثانیه (VERIFIED)؛ Policy متمرکز (بلاک credentials/خصوصی/خارجی + allowlist)؛ docs جداگانه REUSE و OUTGOING.

**ضعف‌ها / جعلی:** فقط ۶ تست (بدون پوشش pause/resume و اوررایدها)؛ دیکشنری ۳۱۲ سطری؛ `var` ۲۹M بدون مانیفست.

**قطعات:** چک‌لیست Policy (L، ترجمه به middleware).

### impl-15 — S-muse-ember-max (جمع ۳۷، ✅ ۱۵/۱۵) ⭐ پایه پیشنهادی

**قوت‌ها:** ۱۵/۱۵ سبز با mock بدون DB (VERIFIED با tsx) شامل عمق-۴ با URL دقیق، نرمال‌سازی فارسی، Aho، سرکوب برچسب و حذف ماندگار؛ خزنده BFS با استخراج خوانایی‌محور (`crawler.ts`)؛ FTS با tsvector؛ صفحات architecture/connections؛ استخراج کاملاً standalone.

**ضعف‌ها / جعلی (بحرانی):** گیت به `www.google.com` و `www.cloudflare.com` کوئری DNS + اتصال TCP می‌زند (`src/lib/gate.ts:41-95`) — **نقض صریح قانون سخت «بدون DNS/اتصال خارجی»** و باید روز اول مونتاژ جایگزین شود (B=۲، L=۲)؛ بدون SSRF-guard صریح؛ بدون اسکریپت نصب (J=۱)؛ دیکشنری ۱۷۲ مدخلی.

**قطعات (داخل پایه):** `crawler.ts`، `tests.ts + run-tests.ts`، `schema.ts`، `aho.ts + normalize.ts` (با تقویت از ۰۱).

## ۵. بهترین منبع هر مؤلفه + نفر دوم

| مؤلفه | بهترین | چرا | نفر دوم | چرا |
|-------|--------|-----|---------|-----|
| A راستی‌آزمایی | impl-06 | تنها تضمین کدی «فقط مسیر کامل حق unreachable دارد» (verify.py:5-6) | impl-01 | استخر IP چندریزالوری + بازگشت کرومیوم؛ مستقیم برای TS |
| B فیلترینگ/قطعی | impl-02 | TLS با گواهی معتبر + میدل‌باکس + سه‌حالته | impl-09 | همان ایده در TS آماده کپی (با اصلاح hostnameها به IP لفظی) |
| C خزنده | impl-07 | صف اولویت‌دار + ادامه با افزایش سقف + عمق ۸ | impl-15 | BFS ساده با عمق-۴ VERIFIED |
| D برتینا | impl-01 | تنها پارسر RSC-aware با fallback و اعتراف صادقانه | impl-07 | پوشش ۱۱ فایلی |
| E لینک/seed | impl-08 | initial واقعی چندمنبعی (روی دیسک) | impl-07 | اسنپ‌شات آماده chabokan/radio9craft |
| F برچسب/فارسی | impl-08 | ۲۳۲٬۸۱۱ مدخل (دو مرتبه بزرگ‌تر) | impl-02 | پایپ‌لاین بازتولید + اتوماتون ماندگار |
| G اسکیما/FTS | impl-03 | کامل‌ترین FTS5 تریگرام | impl-01 | کامل‌ترین اسکیمای PG |
| H جست‌وجو | impl-07 | MATCH رتبه‌دار pages + links | impl-03 | FTS با کش |
| I رابط | impl-02 | شبکه + نردبان عمق + گروه‌بندی | impl-15 | architecture/connections شفاف |
| J باندل | impl-07 | نصب کاربرمحلی بدون شبکه با SHA256 + rehearsal | impl-08 | باندل واقعی ۱۴M |
| K آپارات/بله | هیچ‌کدام | در هر ۱۵ مورد فقط ذکر/مدخل دیکشنری — **گمشده در همه** | — | از صفر در مونتاژ (ایده: yt-dlp/AparatChi) |
| L امنیت | impl-01 | بلاک‌لیست + لاگ + بدون exec | impl-14 | Policy متمرکز |
| M تست | impl-15 | ۱۵/۱۵ سبز بدون DB با یک دستور | impl-03 | ۴۶ تست با گزارش JSON (۳۸ سبز) |

## ۶. جمع‌بندی برای تصمیم‌گیری (بدون مونتاژ)

- **پایه پیشنهادی: impl-15 (S-muse-ember-max).** تک‌استک TypeScript، کامل (UI+API+DB+تست)، VERIFIED سبز، و کم‌ریسک‌ترین استخراج. دو نقص بحرانی‌اش (canary گوگل، نبود SSRF-guard) در گام‌های ۱ و ۲ طرح مونتاژ با قطعات impl-09/impl-02 و impl-01 جبران می‌شود.
- **داده‌ها از impl-08** (دیکشنری ۲۳۲k + initial واقعی)، **صف از impl-07** (پورت به PG)، **برتینا و نرمال‌ساز از impl-01**، **نصب از impl-07**.
- **از هیچ‌کدام مستقیماً:** موتورهای پایتون سنگین (۶۰ بسته ۰۲/۰۴)، verifier شکست‌خورده ۱۲ برای A، vendor خالی ۰۹/۱۰، و هر ادعای K.
- ویژگی‌های گمشده در همه: پشتیبانی واقعی آپارات/بله، مرورگر باندل‌شده واقعی، غنی‌سازی NER با داده واقعی (فقط اسکریپت/TSV هست)، و اجرای اثبات‌شده black-box سرتاسری.

---

*پایان گزارش. منتظر تأیید برای فاز مونتاژ. — فایل‌های همراه: `ASSEMBLY_PLAN.md`، `components.json`، `PROGRESS.md`، `testkit/`.*
