# طرح مونتاژ نهایی — از گزارش به برنامه

> **وضعیت:** طرح فقط. هیچ ادغامی در این فاز انجام نشده و منتظر تأیید کاربر است.

## ۱. پایگاه: کدام پیاده‌سازی و چرا

**پایه: `S-claude-fable-5.2-max` (موتور Python «جُستار» + SQLite + Next.js).**

دلایل: (۱) تنها موتور با **۴۶/۴۶ تست پذیرش VERIFIED** در sandbox واقعی (شامل کند، دارایی خراب، CAPTCHA، فیلتر ۲۰۰، pytorch چهار عمقی، حذف، mark-working، wrong-tag، توقف/ادامه، حد صفحه)؛ (۲) دسته‌بندی «فیلتر اول» و گیت TLS گواهی‌دار با `inconclusive` قفل‌کننده — دقیقاً اصل «به‌هیچ‌وجه سایت زنده را مرده نگو»؛ (۳) `store.py` دقیقاً مطابق مشخصات (FTS5 + صفحات/لینک‌ها/check_history/tags/user_overrides + حسابرسی اتصالات خروجی)؛ (۴) بدون `pickle.loads` (`_no_pickle` + `STORE_INTS`)؛ (۵) معماری یک‌موتوری Python+SQLite که با مشخصات سازگار است و نیازی به PostgreSQL ندارد.

دوم: `S-claude-fable-5.2-high` (موتور roozaneh) — اگر بعداً خواسته شد، طبقه‌بندی و تگ آن بهتر است، اما ۴۹ فایل از آن در (2) تکراری است و انتخاب fable-high به‌عنوان پایگاه، مونتاژ را به دو موتور Python تبدیل می‌کند (ریسک بالا).

## ۲. دقیقاً چه فایل‌هایی از کجا

| هدف | فایل مبدأ | مقصد در پایه | یادداشت |
|---|---|---|---|
| پایه کامل (موتور + UI + باندل) | `S-claude-fable-5.2-max/engine/*`, `src/*`, `offline_bundle/*` | — | بدون تغییر ساختار |
| گیت/بررسی: تأیید ثانویه | `S-claude-fable-5.2-high/engine/roozaneh/classify.py`, `guard.py` | مرجع/زیرمجموعهٔ `engine/` | فقط اگر تست مقایسه‌ای نشان دهد قوانین اندازه‌محور دقیق‌تر است؛ **ادغام کورکورانه ممنوع** |
| پارسر برتینا (جریان React) | `S-claude-fable-5.1-max/src/lib/sources/index.ts:25-67` | آداپتور در `engine/` | منطق TS را به Python بازنویسی کن؛ API فعلی پایه را نگه دار |
| دادهٔ اولیهٔ کامل | `S-claude-fable-5.1-max/data/seed/bootmortis-domains.txt` (۱۲۷k)، `chocolate4u-ir.txt` (۵۷k)، `mirava-mirrors_list.yaml` | `offline_bundle/initial/` | جایگزین فایل‌های کوچک پایه؛ با `offline_import.py` وارد کن |
| دیکشنری بزرگ | `S-claude-opus-5.6/data/dictionary.tsv` (۷۵۵۸ واژه) | `engine/dictionary.txt` (الحاق) | ⚠️ مجوز نامشخص — قبل از استفاده، منشأ را بررسی و در README ذکر کن؛ اگر نامشخص بود، فقط قالب (category/weight) را بگیر |
| نصب‌کننده | `S-claude-opus-5.6-xhigh/install.sh`, `pack.sh` | جایگزین نصب پایه | الگوی `--no-index` + SHA256 + بدون root؛ باینری‌های Chromium پایه را نگه دار |
| کیت تست | `S-claude-opus-5.6-max(3)/engine/tests/mocknet.py` | `engine/tests/` (مرجع) | گواهی TLS و windows-1256 را به کیت اشتراکی اضافه کن |
| ایدهٔ رتبه‌بندی بخش | `S-claude-opus-5.6/src/engine/search.ts:43-80` | ایده فقط | در SQLite با `pages_fts` + ستون بخش پیاده کن؛ کد TS نیاور |

**نمی‌گیر:** هیچ‌چیز از `S-claude-opus-5.6-max(2)` (دوقلو)، `S-claude-sonnet-5.6-high` (گارد ضعیف‌تر)، `S-mistral-5-flash-max` (زیرمجموعه)، `S-gemini-3.8-flash-high` (bypass شات‌داون + XSS) و `S-muse-ember-max` (بدون مرورگر هدلس).

## ۳. تعارض‌های رابط و طرح و راه‌حل

| تعارض | راه‌حل |
|---|---|
| TypeScript/Next + PostgreSQL (۵ پوشه) در برابر Python + SQLite (بقیه) | پایهٔ Python+SQLite را نگه دار. هیچ فایل PG نیاور. UI فعلی پایه (یک کامپوننت `jostar-app.tsx`) را به صفحات جدا تبدیل کن، اما **آپنینگ با API موتور** (`engine-adapter.ts`) حفظ شود. |
| FTS5 در SQLite در برابر `tsvector` در PG | FTS5 پایه (با fallback trigram→unicode61 در `store.py:107-115`) را نگه دار؛ رتبه‌بندی بخش را با ستون `section` در `pages` و `MATCH` پیاده کن. |
| اتوماتون pyahocorasick با `pickle.loads` در چند موتور | فقط مسیر `_no_pickle`/`STORE_INTS` پایه؛ هیچ اتوماتون pickle‌دار وارد نشود. |
| باینری‌های Go (httpx/dnsx/katana) در برخی، stdlib در پایه | پایه هر دو مسیر را دارد (`Tools` با fallback stdlib/dnspython). باندل نهایی حتماً هر دو را داشته باشد و تست با و بدون باینری اجرا شود (مثل `AcceptanceTests`/`FallbackTransportTests`). |
| گیت‌های متنوع (TCP خام در برابر TLS گواهی‌دار) | فقط گیت TLS گواهی‌دار پایه + guard `192.0.2.1`؛ گیت TCP خام gemini-4/xhigh نیاید. |
| دیکشنری ۵۴۸ واژه در برابر «دیکشنری بسیار بزرگ» | ابتدا الحاق dictionary.tsvِ opus-5.6 (بعد از بررسی مجوز)، سپس غنی‌سازی آفلاین با دیتاست‌های فارسی Hugging Face (بدون مدل سنگین در runtime). |

## ۴. ترتیب مونتاژ + تست بعد از هر گام

1. **گام ۱ — قفل پایه:** کپی `S-claude-fable-5.2-max` به شاخهٔ کاری؛ سوئیت ۴۶تستی را با و بدون باینری‌ها اجرا کن. ✅ باید ۴۶/۴۶ بماند.
2. **گام ۲ — دادهٔ اولیه:** seedهای fable-5.1 را وارد `offline_bundle/initial/` کن؛ تست: import بدون شبکه و شمارش رکوردهای `unverified`.
3. **گام ۳ — پارسر برتینا:** آداپتور جریان React را اضافه کن؛ تست: mock برتینا (مثل `mock_server.py`) با لینک‌های چسبیده و Chromium fallback.
4. **گام ۴ — دیکشنری:** الحاق dictionary.tsv + تست whole-word و wrong-tag دائمی (test_17).
5. **گام ۵ — نصب‌کنندهٔ xhigh:** `install.sh` جدید + SHA256؛ تست: نصب در ماشین تمیزِ بدون شبکه (network namespace) و استارت.
6. **گام ۶ — رتبه‌بندی بخش:** `section` در pages + تست pytorch چهار عمقی با URL دقیق.
7. **گام ۷ — مرورگر هدلس:** اگر Chromium در باندل نیست، `headless()` را با fallback stdlib تست کن (مثل test_16 در xhigh).

## ۵. ویژگی‌های غایب در همهٔ ۱۵

1. **آپارات و باله:** ۰ از ۱۵ (فقط اشاره در دیکشنری). تصمیم لازم: ساخت آداپتور جدید (yt-dlp/AparatChi/smart-dl فقط برای «یافتن و راستی‌آزمایی»، بدون اجرا کردن فایل دانلودی) یا حذف آگاهانه از دامنه.
2. **باندل آفلاین کاملِ اثبات‌شدهٔ استارت:** فقط fable-5.2-max و xhigh باینری واقعی همراه دارند؛ هیچ‌کدام در این فاز استارت نشد.
3. **دیکشنری «بسیار بزرگ» آماده:** بزرگ‌ترین دیکشنری ۷۵۵۸ واژه است و مجوزش نامشخص است.
4. **Jev:** در هیچ‌کدام استفاده نشده (مطابق مشخصات — فقط ایده).

## ۶. آیا استک را ساده کنیم؟

**بله — و پایهٔ انتخاب‌شده همین را می‌کند:** Python (stdlib + pyahocorasick/dnspython) + SQLite + Chromium/Go binaries اختیاری، Next.js فقط برای UI. PostgreSQL حذف شود (۵ پوشهٔ PG کنار گذاشته شدند). مرورگر هدلس و باینری‌های Go اختیاری با fallback stdlib بمانند تا لپ‌تاپ HP ZBook 15 G3 با RAM محدود بتواند فقط با Python+SQLite کار کند. هیچ مدل AI سنگین، هیچ CDN/فونت خارجی (فونت‌های محلی از `next/font/local` در چند پوشه الگوست).
