# گزارش تحلیل ۱۵ پیاده‌سازی جستجوی اینترانت

منبع: `https://github.com/anatal3/repair3d` در کامیت `fcbb80b45457632eab8fe743f249dba37b71d338`، پوشه `search/`.
مشخصات: متن پیوست‌شده در درخواست (فایل `fable-prompt.md` داخل مخزن نبود).
این مرحله فقط تحلیل است. هیچ پیاده‌سازی ادغام، اصلاح یا بازنویسی نشده است.

سطح شواهد:

- **VERIFIED**: همین کیت آزمون، کد آن پیاده‌سازی را اجرا کرده است.
- **READ**: فقط کد خوانده شده است.
- **CLAIMED**: فقط README یا ادعای خود مدل؛ به‌عنوان اثبات استفاده نشده است.

کیت و خروجی خام: `analysis/testkit/run_blackbox.py`، `analysis/results/blackbox.json`، `analysis/results/blackbox.md`.

## روش و محدودیت‌های صادقانه

یک سرور HTTP فقط روی `127.0.0.1` صفحه‌های ساختگی را سرو کرد: صفحه سالم، صفحه با تأخیر ۳٫۲ ثانیه، صفحه با دارایی ۴۰۴، کپچا، HTTP 403، صفحه فیلتر با iframe به `10.10.34.36` و HTTP 200، مقالهٔ بلند که فقط از فیلترینگ نقل می‌کند، زنجیرهٔ چهار لینک تا `/pkg/pytorch`، و صفحهٔ فارسی با نیم‌فاصله. پورت جداگانه‌ای اتصال را می‌پذیرفت و هیچ بایتی برنمی‌گرداند (غیرقابل‌دسترس).

در فرایند آزمون، `connect` و `getaddrinfo` به هر میزبانی جز `127.0.0.1` / `localhost` ثبت و رد شد. در اجرای نهایی **هیچ اتصال غیر از loopback ثبت نشد** و سرور ساختگی فقط میزبان `127.0.0.1` را دید. بنابراین این آزمون ثابت نمی‌کند که در حالت تولید، وقتی گارد خاموش است، به گوگل وصل نمی‌شوند؛ فقط ثابت می‌کند مسیرهایی که اجرا شدند در این اجرا خارج نشدند.

اجرا نشد، و نباید از روی README حدس زده شود:

- سرور Next.js هیچ‌کدام از ۱۵ پوشه بالا نیامد. `node_modules` ندارند. چندتایی فونت `woff2` را import می‌کنند که فایلش در درخت نیست؛ `next build` آن‌ها احتمالاً می‌شکند.
- باینری `httpx` / `dnsx` / `katana` و خودِ `headless_shell` در هیچ بسته‌ای نیست. پوشهٔ کرومیوم فقط یک `vk_swiftshader_icd.json` حدود ۱۰۰ بایت است.
- مسیر ProjectDiscovery و مرورگر هدلس اجرا نشد. مسیر آزمون‌شده برای دو موتور، fallback پایتون است.
- برتینای واقعی باز نشد. طبق قاعده، درخواست خارجی به آن زده نشد.
- آزمون‌های خودِ مدل‌ها اجرا نشدند و اثبات حساب نمی‌شوند.
- دادهٔ آزمون در `var/` پیاده‌سازی‌ها یا پایگاه `app_db` نوشته نشد. پایگاه موقت: `/tmp/ana-dbs/`.

حافظه و زمان، فقط برای فرایند پایتونی که کیت اجرا کرد (نه Next و نه مرورگر):

| پیاده‌سازی | چه چیزی بالا آمد | زمان کل کیت | RSS فرزند |
|---|---|---|---|
| fable-5.2-max | موتور پایتون، مسیر E2E | ۲۳٫۷ ثانیه | حدود ۴۷ مگابایت |
| mistral-5-flash-max | موتور پایتون، مسیر E2E | ۱۹٫۷ ثانیه | حدود ۵۹ مگابایت |
| بقیهٔ موتورهای پایتون | فقط تابع طبقه‌بندی | حدود ۳٫۲ ثانیه | ۲۳ تا ۴۷ مگابایت |
| رابط Next | بالا نیامد | — | اندازه‌گیری نشد |

اولین نتیجهٔ سالم روی loopback: fable-5.2-max در ۰٫۱۱ ثانیه، mistral در ۰٫۰۶ ثانیه. یافتن URL دقیق pytorch چهار لینک عمیق: ۱۲٫۱ و ۷٫۷ ثانیه. جستجوی دوباره از شاخص محلی: حدود ۰ ثانیه. این اعداد روی لپ‌تاپ خاموش‌ازاینترنت و با DNS داخلی تکرار نشده‌اند.

## فهرست و شباهت

۱۵ پوشه، همه جدا بررسی شدند:

1. `S-claude-fable-5.1-max`
2. `S-claude-fable-5.2-high`
3. `S-claude-fable-5.2-max`
4. `S-claude-opus-5.6`
5. `S-claude-opus-5.6-max`
6. `S-claude-opus-5.6-max(2)`
7. `S-claude-opus-5.6-max(3)`
8. `S-claude-opus-5.6-max(4)`
9. `S-claude-opus-5.6-xhigh`
10. `S-claude-sonnet-5.6-high`
11. `S-gemini-3.8-flash-high`
12. `S-gemini-4-carbon-high`
13. `S-inkling-2-small`
14. `S-mistral-5-flash-max`
15. `S-muse-ember-max`

نزدیک به هم، نه کپی بایت‌به‌بایت:

- `S-claude-fable-5.2-high` و `S-claude-opus-5.6-max(2)`: ۶۴ فایل یکسان، ۲۲ فایل متفاوت. `engine/roozaneh/verify.py` و `spider.py` یکسان‌اند. تفاوت مهم در `discover.py` و `text.py` است؛ نسخهٔ high استخراج لینک فهرست و چسباندن واژه‌های فارسی را دارد و نسخهٔ (2) آن را حذف کرده است. فقط high فایل‌های `src/proxy.ts`، `bundle/fetch-runtime.sh` و `engine/seed/extra-sites.tsv` را دارد.
- `S-claude-opus-5.6` و `S-claude-sonnet-5.6-high`: همان مجموعهٔ فایل، ۱۴ فایل متفاوت. `src/engine/classify.ts` یکسان است (۰ خط diff). sonnet در `verify.ts` و `search.ts` و `net.ts` منطق «شبکهٔ خودمان قطع است، دوباره تلاش کن» و صف بر اساس میزبان را برداشته است. opus-5.6 از این جفت بهتر است؛ sonnet را جدا نمره‌گذاری کردم ولی منبع جداگانه‌ای برای مونتاژ نیست.

بقیه اشتراک معنادار کد ندارند. پنج فایل یکسان بین خیلی از پوشه‌ها قالب Next (`health`، `db/index.ts` و مانند آن) است، نه موتور جستجو.

## جدول امتیاز

۰ غایب، ۵ رفتار مشخصات روی کیت مشترک واقعاً درست بود. امتیاز ۴ یعنی کد واقعی است و تابع خالص آزمون را رد کرد، ولی مسیر کامل (DNS داخلی، ابزار PD، مرورگر، خزش زنده) اجرا نشد. نام پوشه در نمره دخالت داده نشده است.

ستون‌ها: A تأیید زنده بودن، B فیلتر و تشخیص قطعی، C خزش عمیق و ادامه، D برتینا، E پایگاه اولیه و منابع، F برچسب و نرمال‌سازی فارسی، G طرح پایگاه و FTS5 و override، H جستجو و رتبه، I رابط فارسی RTL، J بستهٔ آفلاین، K آپارات و بله، L ایمنی، M آزمون و کیفیت کد. ستون «اجرا» یعنی موتور یا تابع در کیت ما بالا آمد، نه اینکه `next start` شده باشد.

| پیاده‌سازی | اجرا | A | B | C | D | E | F | G | H | I | J | K | L | M |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| fable-5.1-max | تابع TS | 3 | 3 | 3 | 3 | 4 | 3 | 2 | 3 | 3 | 2 | 0 | 3 | 2 |
| fable-5.2-high | تابع پایتون | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 4 | 3 | 3 | 1 | 4 | 3 |
| fable-5.2-max | موتور E2E | 5 | 4 | 4 | 2 | 4 | 3 | 5 | 4 | 4 | 2 | 0 | 4 | 4 |
| opus-5.6 | تابع TS | 4 | 3 | 3 | 3 | 3 | 3 | 2 | 3 | 2 | 2 | 0 | 3 | 2 |
| opus-5.6-max | تابع پایتون | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 2 | 3 | 1 | 4 | 3 |
| opus-5.6-max(2) | تابع پایتون | 4 | 4 | 3 | 2 | 3 | 3 | 4 | 3 | 3 | 3 | 1 | 4 | 2 |
| opus-5.6-max(3) | تابع پایتون | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 4 | 3 | 3 | 1 | 4 | 3 |
| opus-5.6-max(4) | تابع پایتون | 3 | 4 | 4 | 3 | 3 | 3 | 4 | 3 | 2 | 3 | 1 | 4 | 3 |
| opus-5.6-xhigh | تابع پایتون | 4 | 4 | 3 | 3 | 5 | 4 | 4 | 3 | 1 | 3 | 1 | 3 | 3 |
| sonnet-5.6-high | تابع TS | 3 | 3 | 2 | 3 | 3 | 3 | 2 | 3 | 2 | 2 | 0 | 3 | 2 |
| gemini-3.8-flash-high | تابع پایتون | 2 | 2 | 2 | 2 | 2 | 2 | 3 | 2 | 3 | 1 | 0 | 2 | 1 |
| gemini-4-carbon-high | تابع پایتون | 3 | 3 | 3 | 2 | 3 | 3 | 4 | 2 | 2 | 3 | 0 | 3 | 2 |
| inkling-2-small | تابع جزئی | 3 | 3 | 3 | 2 | 2 | 3 | 2 | 2 | 3 | 1 | 0 | 3 | 2 |
| mistral-5-flash-max | موتور E2E | 3 | 3 | 4 | 2 | 2 | 2 | 4 | 3 | 3 | 2 | 0 | 3 | 2 |
| muse-ember-max | تابع TS | 2 | 2 | 2 | 2 | 2 | 2 | 3 | 2 | 3 | 1 | 0 | 2 | 2 |

## نتیجهٔ کیت مشترک

انتظار مشخصات در برابر خروجی واقعی:

| سناریو | چه کسی رد کرد |
|---|---|
| صفحه سالم = Working | همهٔ طبقه‌بندهایی که اجرا شدند، بعد از حذف عبارت تصادفی «block page» از فیکسچر |
| کند = Working + slow | fable-5.2-max (E2E، پرچم `slow`)، mistral (E2E، متن دلیل شامل slow)، peyda و xhigh و gemini-3.8 و opus/sonnet و fable-5.1 اگر زمان تزریق شود. `judge()` در fable-5.2-high و opus-max(4) خودش پرچم slow ندارد |
| دارایی خراب = Working + incomplete | fable-5.2-max با واکشی واقعی CSS/JS/PNG ناقص. mistral در دلیل برگشتی «incomplete assets» نوشت. بقیه فقط اگر فراخوان پرچم را تزریق کند |
| کپچا = Unknown | همهٔ طبقه‌بندهای اجراشده |
| 403 = Unknown | همهٔ طبقه‌بندهای اجراشده |
| iframe به 10.10.34.36 با HTTP 200 = Filtered، نه Working | همهٔ طبقه‌بندهای اجراشده |
| مقالهٔ بلند که فقط 10.10.34 را نقل می‌کند نباید Filtered شود | رد شد در fable-5.1، gemini-3.8، gemini-4، mistral، muse. قبول شد در fable-5.2-max (E2E)، fable-5.2-high، peyda، opus-max(3)، opus-max(4)، xhigh، opus-5.6، sonnet |
| سرور بی‌پاسخ = Unreachable و قابل بررسی دوباره | fable-5.2-max و mistral روی پورت سیاه‌چاله (E2E). muse وضعیت ۰ را Unknown برگرداند |
| pytorch چهار لینک عمیق، URL دقیق | فقط fable-5.2-max و mistral اجرا شدند؛ هر دو URL دقیق `.../pkg/pytorch` را برگرداندند، نه فقط خانه |
| جستجوی دوباره از پایگاه محلی | هر دو، حدود ۰ ثانیه، بدون درخواست تازه به زنجیره |
| توقف و ادامه | فقط mistral، با فایل pause، VERIFIED. روی پایهٔ پیشنهادی اجرا نشد |
| حذف / برچسب غلط / علامت سالم بعد از بررسی دوباره | fable-5.2-max و mistral ذخیره کردند. حذف در fable-5.2-max دامنه‌ای است (`deleted_sets` میزبان `127.0.0.1` را گرفت). mistral با `manual-working` روی یک URL، به‌خاطر `WHERE url=? OR domain=?` همهٔ URLهای همان دامنه را healthy کرد؛ این باگ است |
| ی/ي و ک/ك و نیم‌فاصله | هیچ‌کدام هر سه شکل را با هم یکی نکردند. جزئیات در بخش F |
| بدون خروج به گوگل/DNS خارجی/CDN | در مسیرهای اجراشده، ۰ اتصال غیر loopback. سیاست fable-5.2-max درخواست `https://www.google.com/` را قبل از اتصال با `google-family-blocked` رد کرد |

باگ فیکسچر که اصلاح و دوباره اجرا شد: صفحهٔ سالم اولیه جملهٔ «not a block page» داشت و mistral به‌خاطر زیررشتهٔ `block page` در `FILTER_MARKERS` (`engine/engine.py:62-64`) آن را Filtered کرد. این هم ضعف واقعی زیررشته است و هم نباید نمرهٔ صفحهٔ سالم را خراب کند. بعد از حذف آن جمله، healthy در E2E برابر Working شد. مقالهٔ نقل‌کنندهٔ `10.10.34` هنوز در mistral Filtered است؛ آن یکی باگ واقعی است.

## بهترین منبع هر جزء

ترکیب «بالاترین نمرهٔ هر ستون از یک پوشهٔ متفاوت» توصیه نمی‌شود. تفاوت پایتون/اسکرپی/پلی‌رایت با تایپ‌اسکریپت/پوستگرس ریسک ادغام را از سود نمره بیشتر می‌کند. منبع اول یعنی بهترین قطعهٔ قابل‌برداشتن؛ منبع دوم یعنی اگر اول به پایه نچسبید.

| جزء | اول | دوم | چرا |
|---|---|---|---|
| A تأیید | `S-claude-fable-5.2-max` `engine/engine.py` `classify` خط ۸۱۱ و `verify` خط ۹۰۹ | `S-claude-opus-5.6-max` `engine/peyda/classify.py` `judge` خط ۱۲۶ | فقط اول روی سرور ساختگی، با واکشی خودش، هر هشت حکم سخت را درست داد از جمله مقالهٔ نقل‌کننده. peyda همان احکام را روی HTML داد ولی خزش و retry زنده‌اش اجرا نشد |
| B فیلتر و قطعی | همان `classify` به‌اضافهٔ `evaluate_gate` خط ۷۵۵ | `S-claude-fable-5.2-high` `engine/roozaneh/guard.py` و `classify.py` `filtering_sign` خط ۶۳ | گیت fable-5.2-max در حالت harness واقعاً `shutdown` و `canWrite: true` داد وقتی قناری loopback بسته بود و کنترل، سرور ساختگی بود. guard نسخهٔ high دقیق‌تر به نظر می‌رسد (READ) ولی اجرا نشد و به اسکرپی/درگاه وصل است |
| C خزش | `S-claude-fable-5.2-max` `crawl_start` خط ۱۱۷۰ و `run_job` | `S-mistral-5-flash-max` `Engine.search` خط ۶۷۹ | هر دو URL دقیق را پیدا کردند. mistral تنها توقف/ادامهٔ اجراشده است. اسکرپیِ fable-5.2-high (`spider.py` ۵۴۱ خط) خوانده شد و به‌خاطر نبود Scrapy اجرا نشد |
| D برتینا | هیچ‌کدام VERIFIED نیست. کد قابل‌استفاده: `S-claude-fable-5.2-high` `engine/roozaneh/discover.py` `ask` | `S-claude-fable-5.1-max` `src/lib/sources/index.ts` خط ۲۵ | پایه خودش URL را دارد (`engine/config.py:19`) و در UI نوشته برتینای واقعی آزمون نشده (`jostar-app.tsx:569`). ادغام پارسر جداگانۀ برتینا قبل از یک فیکسچر HTML محلی ارزش ریسک ندارد |
| E دادهٔ اولیه | فایل‌های `S-claude-opus-5.6-xhigh/offline_bundle/initial/` | `S-claude-fable-5.1-max/data/seed/` و `iran-hosted-domains.txt` داخل پایه | داده است، نه موتور. xhigh علاوه بر فهرست دامنه‌ها، JSONهای IrWatch را دارد. کد واردات را از پایه بردارید، نه از xhigh |
| F برچسب | داده: `S-claude-opus-5.6-xhigh/offline_bundle/dictionary.tsv` (۲۳۲۸۱۱ خط) | کد: `S-claude-fable-5.2-high/engine/roozaneh/text.py` حدود خط ۶۷ و `tagger.py` | فرهنگ پایه فقط ۵۴۸ خط است. نرمال‌سازی هیچ پیاده‌سازی‌ای هر سه شکل فارسی را یکی نکرد. ایدهٔ چسباندن ۲–۳ توکن فارسی در text.py نسخهٔ high هست و در نسخهٔ (2) حذف شده (READ، diff) |
| G پایگاه | `S-claude-fable-5.2-max/engine/store.py` | `S-mistral-5-flash-max/engine/store.py` | هر دو SQLite و FTS5. جستجوی دوباره در هر دو از شاخص محلی جواب داد. طرح Drizzle/Postgres بقیه با مشخصات FTS5 نمی‌خواند |
| H رتبه | همان پایه؛ URL دقیق را برگرداند نه خانه | mistral، که URL دقیق را هم برگرداند ولی مقاله را غلط فیلتر کرد | رتبهٔ متنی عمیق مقایسه نشد. «دقیق بودن URL» آزمون پذیرش بود و فقط این دو اجرا شدند |
| I رابط | `S-claude-fable-5.2-max/src/components/jostar-app.tsx` | `S-claude-fable-5.2-high/src/components/` | اول فونت گم‌شده import نمی‌کند (`layout.tsx:12` فقط `dir=rtl`، فونت Tahoma در `globals.css:4`) و دکمه‌های حذف، برچسب نادرست و تأیید دستی را دارد (خط ۳۶۱–۳۷۲). دومی زیباتر است ولی `vazirmatn.woff2` را import می‌کند و فایل نیست |
| J نصب آفلاین | هیچ‌کدام بستهٔ کامل قابل‌نصب نیستند. کم‌دروغ‌ترین اسکریپت: `S-claude-fable-5.2-max/offline_bundle/install.sh` | اسکریپت `S-claude-opus-5.6-xhigh/install.sh` (READ، اجرا نشد) | install.sh پایه صریحاً curl/apt ندارد، ولی `wheels/` و `bin/httpx` و tarball نود در درخت نیستند. نصب آفلاین از همین کامیت انجام نمی‌شود |
| K آپارات و بله | هیچ | هیچ | فقط نام دامنه در بذر یا کنترل. هیچ دانلود، yt-dlp یا ربات بلهٔ واقعی نیست. نسازید |
| L ایمنی | سیاست `S-claude-fable-5.2-max/engine/config.py` `Policy.allow` خط ۱۶۰ | درگاه `S-claude-fable-5.2-high/engine/roozaneh/gateway.py` | گوگل در E2E قبل از سوکت رد شد. درگاه high قشنگ‌تر است ولی به پروکسی محلی ابزارها گره خورده. `test_e2e.py` در xhigh `shell=True` دارد؛ آن فایل را برندارید |
| M کیفیت | پایه، چون تنها E2E کامل است | `S-claude-opus-5.6-max(3)/engine/rozaneh/` ماژولارتر است ولی E2E نشد | آزمون‌های خود مدل‌ها نادیده گرفته شدند |

## کد vendored و تولیدشده

از منطق نمره کنار گذاشته شد. اندازه با `du` روی درخت کلون‌شده:

| مسیر | اندازه | مجوز دیده‌شده | آیا برنامه به آن نیاز دارد |
|---|---|---|---|
| `S-claude-fable-5.2-max/var` | ۲۷ مگابایت، ۱۴۳۱ فایل | playwright Apache-2.0، lxml BSD-3-Clause، trafilatura Apache-2.0، pyahocorasick BSD-3 و Public Domain، dnspython ISC. Scrapy داخل این `var/python` نبود | بله، اگر بستهٔ سیستمی نصب نباشد `engine-adapter.ts` همین `var/python` را روی `PYTHONPATH` می‌گذارد. خودش یک wheelhouse قابل‌نصب نیست |
| `S-claude-fable-5.2-max/offline_bundle` | ۱٫۸ مگابایت | ffmpeg فقط `COPYING.LGPLv2.1`؛ باینری ffmpeg نیست | فهرست دامنه و `dictionary.automaton` لازم است. پوشهٔ کرومیوم لازم نیست؛ اجرا نمی‌شود |
| `S-claude-opus-5.6-xhigh/offline_bundle` | ۱۴ مگابایت | همان استاب مرورگر به‌اضافهٔ داده | `dictionary.tsv` و `initial/` برای داده لازم‌اند، نه استاب مرورگر |
| `S-gemini-4-carbon-high/offline_bundle` | ۳۳ مگابایت، عمدتاً `pylibs` | playwright و وابسته‌ها؛ مشابه بالا | فقط اگر موتور gemini-4 پایه شود، که توصیه نمی‌شود |
| `S-mistral-5-flash-max/var` | ۲۵ مگابایت | مشابه site-packages | فقط برای همان موتور |
| `S-mistral-5-flash-max/offline_bundle` | ۱٫۷ مگابایت | README خودش | باینری PD داخلش دیده نشد |
| `S-claude-opus-5.6/vendor` و sonnet | ۰٫۰۲ مگابایت | فقط METADATA چرخ pyahocorasick، بدون `.so` | برنامه به خود کتابخانه نیاز دارد؛ این پوشه کافی نیست |
| هیچ `node_modules` داخل پیاده‌سازی‌ها نبود | — | — | برای بالا آوردن Next لازم است و در مخزن نیست |

هیچ پیاده‌سازی `LICENSE` برای کد خودش ندارد. اگر کدی از crawl4ai یا blocking-fingerprints اقتباس شده، باید در مونتاژ سرخط مجوز حفظ شود. fable-5.2-high در `classify.py:6-9` اقتباس از crawl4ai (Apache-2.0) را نوشته است.

## هر پیاده‌سازی

### S-claude-fable-5.1-max

قوت: موتور کامل تایپ‌اسکریپت بدون پایتون. `src/lib/verify/classify.ts:90-119` کند و ناقص را رد نمی‌کند، 403 را Unknown می‌کند، iframe فیلتر را Filtered می‌کند. Aho-Corasick واقعی در `src/lib/text/ahocorasick.ts:1-40` (پورت، نه بستهٔ C). بذر بزرگ: `data/seed/bootmortis-domains.txt` (۱۲۷۰۶۸ خط) و chocolate4u. فونت وب لود نمی‌کند (`globals.css:3-5`). رابط RTL (`layout.tsx:14`).

ضعف: مقالهٔ نقل‌کننده Filtered شد چون `FILTER_MARKERS` شامل `"10.10.34."` است و روی کل HTML اعمال می‌شود (`classify.ts:19-20` و `75-78`). VERIFIED. پایگاه Postgres و `to_tsvector` است نه SQLite FTS5 (`seed.ts:61`). پروب قطعی به `1.1.1.1:443` است (`connectivity.ts:21`) که CDN کلاودفلر است، خلاف روح «بدون CDN». آپارات/بله نیست. سرور بالا نیامد.

قابل‌برداشتن: فایل‌های بذر. منطق طبقه‌بندی را برندارید؛ پایه محافظه‌کارتر است. سختی استخراج بذر: standalone.

### S-claude-fable-5.2-high

قوت: ماژولارترین موتور پایتون (`engine/roozaneh/`). `filtering_sign` (خط ۶۳–۷۶) مقالهٔ پرمتن را فیلتر حساب نمی‌کند؛ VERIFIED روی HTML ساختگی. درگاه خروجی، محدودیت نرخ، و اسپایدر Scrapy خوانده شد. FTS5 در `schema.sql`. UI فارسی چندصفحه‌ای است.

ضعف: Scrapy و Playwright و dnspython برای اجرای خزش لازم است و خزش اجرا نشد. `judge` برای status صفر Unknown می‌دهد نه Unreachable (`classify.py:118-124`)؛ Unreachable باید در `verify.py` باشد که اجرا نشد. فونت `src/app/fonts/vazirmatn.woff2` import شده و فایل نیست؛ Next این پوشه بالا نمی‌آید. برتینا و آپارات فقط در کد/پیش‌فرض‌اند، اجرا نشدند.

نزدیک به opus-5.6-max(2) است؛ این نسخه را نگه دارید اگر روزی قطعه‌ای از این خانواده لازم شد.

قابل‌برداشتن با احتیاط: `text.py` برای تنوع پرس‌وجوی فارسی، و ایدهٔ `filtering_sign`. کل درگاه را به پایه نچسبانید (tightly coupled به اسکرپی و پروکسی ۱۲۷٫۰٫۰٫۱).

### S-claude-fable-5.2-max

قوت، VERIFIED-E2E: تنها پیاده‌سازی که صفحهٔ سالم، کند (`slow`)، ناقص (`incomplete` با واکشی دارایی)، کپچا، 403، فیلتر HTTP 200، مقالهٔ نقل‌کننده، سیاه‌چاله، URL دقیق pytorch، و جستجوی دوباره از FTS5 را با کد خودش درست انجام داد. گیت در harness وضعیت shutdown داد. گوگل قبل از سوکت بلوکه شد (`config.py:123-146` و `Policy.allow`). UI فارسی RTL بدون فونت گم‌شده، با دکمه‌های باز/حذف/برچسب نادرست/تأیید دستی (`jostar-app.tsx:361-372`). طرح SQLite در `store.py:31-80` شامل sites، pages، links، check_history، tags، user_overrides، outgoing_connections، crawl_jobs، crawl_queue است. FTS5 با trigram و fallback یونیکد (`store.py:112-115`).

ضعف: مسیر آزمون‌شده fallback پایتون است نه httpx/dnsx/katana. `use_pd_tools` در کیت خاموش بود. مرورگر هدلس در بسته نیست. توقف/ادامه در این موتور READ است (`pause` حدود خط ۱۳۵۷) و اجرا نشد. فرهنگ فقط ۵۴۸ خط است. برتینا CLAIMED/ناتمام؛ خود UI می‌گوید آزمون نشده. حذف، دامنه‌ای است (VERIFIED: `deleted_sets` میزبان را گرفت). `install.sh` به wheel و باینری‌ای اشاره می‌کند که در کامیت نیست. حالت harness برای آزمون loopback لازم بود؛ بدون آن loopback بسته است (`config.py:172-173`). این دور زدن مشخصات نیست، ولی یعنی E2E تولید روی اینترنت واقعی انجام نشده است.

قابل‌برداشتن: تقریباً کل پوشه به‌عنوان پایه. سختی: standalone نسبت به بقیه، ولی UI با `engine-adapter.ts` به `engine/engine.py` و Postgres فقط برای تنظیمات UI گره خورده است.

### S-claude-opus-5.6

قوت: `classify.ts:15-45` هشت حکم کیت را درست داد (VERIFIED، با cheerio). صف خزش، robots، و جداول Postgres کامل‌اند (READ، `schema.ts:18-165`). `verify.ts` اگر شبکهٔ خودمان قطع باشد دوباره تلاش می‌کند (diff با sonnet).

ضعف: FTS5 نیست. سرور و خزش اجرا نشد (`undici` و Postgres). فونت `vazirmatn/Vazirmatn-font-face.css` بستهٔ npm است و نصب نیست. vendor فقط متادیتای pyahocorasick است. پروب قطعی شامل `1.1.1.1` و ویکی‌پدیا است (`guard.ts:8`).

نسبت به sonnet منبع بهتری از همین طرح است، ولی برای مونتاژ با پایهٔ پایتون tightly coupled است. برندارید.

### S-claude-opus-5.6-max

قوت: `peyda/classify.py:126-185` هر هشت حکم را درست داد، از جمله مقاله و Unreachable وقتی status صفر است (VERIFIED-CLASSIFY). معماری درگاه و «بهترین حکم بین چند تلاش» جدی است (READ). UI فونت محلی می‌خواهد.

ضعف: خزش Scrapy اجرا نشد. پرچم slow/incomplete را خود `judge` نمی‌سازد مگر فراخوان `load_ms` و `failed_assets` بدهد. فونت `src/fonts/Vazirmatn.woff2` نیست (فقط `Vazirmatn-OFL.txt`). سرور Next بالا نیامد.

قابل‌برداشتن: تابع `judge` اگر روزی پایه اشتباه فیلتر کرد. امروز پایه آن اشتباه را ندارد؛ ادغام لازم نیست. سختی: needs adapter (نوع `Attempt` و `Doc`).

### S-claude-opus-5.6-max(2)

نزدیک به fable-5.2-high. همان احکام طبقه‌بندی. `discover.py` ضعیف‌تر است (لینک‌های داخل فهرست و URLهای متنی را کمتر برمی‌دارد؛ diff خوانده شد). `text.py` چسباندن واژه‌های فارسی را ندارد. منبع جدا نگیرید.

### S-claude-opus-5.6-max(3)

قوت: `rozaneh/classify.py:91-159` احکام را درست داد (VERIFIED). خزش، صف، برتینا و egress در فایل‌های جدا هستند (READ، `crawl.py` خیلی بزرگ). `bundle/install.sh` از sudo و apparmor استفاده می‌کند؛ قبل از هر اجرا باید خوانده شود. من آن را اجرا نکردم.

ضعف: E2E نشد. استخراج به trafilatura وابسته است. آپارات واقعی نیست.

اگر پایه شکست بخورد، این خانوادهٔ `rozaneh` نامزد جایگزین ماژولار است، نه وصلهٔ روی پایه.

### S-claude-opus-5.6-max(4)

قوت: `judge` در `classify.py:106-155` فیلتر، کپچا، 403 و مقاله را درست جدا کرد (VERIFIED). خزش و ابزار httpx در `tools.py:167` خوانده شد.

ضعف: پرچم slow در خود `judge` نیست (کیت FAIL داد). مرورگر و فونت گم‌اند. E2E نشد.

### S-claude-opus-5.6-xhigh

قوت: `classify.py:51-91` هشت حکم را درست داد. بزرگ‌ترین فرهنگ (`offline_bundle/dictionary.tsv`، ۲۳۲۸۱۱ خط) و غنی‌ترین بذر اولیه از جمله IrWatch. این‌ها دادهٔ قابل‌حمل‌اند.

ضعف: UI به `fonts/Vazirmatn.woff2` گم‌شده وابسته است. `engine/test_e2e.py:87` دستور `ip link` را با `shell=True` اجرا می‌کند؛ اسکریپت آزمون را در محصول نگذارید. خزش `crawler.py` اجرا نشد. فرهنگ داخل `engine/dictionary.txt` فقط ۳۱۲ خط است؛ فایل بزرگ در offline_bundle است و باید دید کد واقعاً همان را بار می‌کند (READ کامل این اتصال انجام نشد؛ نمرهٔ F را برای «داده موجود است» دادم نه برای «بارگذاری زنده تأیید شد»).

### S-claude-sonnet-5.6-high

همان opus-5.6 با طبقه‌بندی یکسان (VERIFIED، ۸/۸) و تأیید/خزش ضعیف‌تر (diff در `verify.ts` و `search.ts`). منبع مونتاژ نباشد.

### S-gemini-3.8-flash-high

ضعف غالب، VERIFIED: `detector.py` مقالهٔ نقل‌کننده را Filtered کرد. برچسب incomplete به رشته‌های جادویی `broken-asset` وابسته است (`detector.py` حدود خط ۱۳۰). `verify_site_sync` قبل از هر واکشی به DNSهای داخلی واقعی (`dns.resolver` به IPهای Shecan و مانند آن، `verifier.py:29-55`) می‌زند؛ برای همین E2Eاش را عمداً اجرا نکردم تا از این سندباکس به DNS خارجی/داخلی وصل نشود. صفحهٔ ۱۴۲۵ خطی UI وجود دارد (READ سطحی) ولی موتور تأیید غلط است. سرور بالا نیامد.

قابل‌برداشتن: هیچ، مگر به‌عنوان مثال منفی.

### S-gemini-4-carbon-high

`detect_filtering_in_content` (`verifier.py:131-153`) iframe را درست می‌گیرد و مقاله را غلط Filtered می‌کند (VERIFIED). `detect_unknown_gate` کپچا را فقط اگر متن کوتاه باشد Unknown می‌کند؛ این بخش درست است. بستهٔ `offline_bundle/pylibs` بزرگ است و فونت‌هایی که CSS به `/fonts/vazirmatn/*.woff2` اشاره می‌کند در درخت نیستند، در حالی که UI می‌گوید فونت موجود است (`ReuseAndBundleView.tsx:106`). این ادعا CLAIMED و خلاف فهرست فایل است. خزش کامل اجرا نشد.

### S-inkling-2-small

`verify.ts:184-232` طراحی جدی دارد: DNS صریح، عدم ساخت www برای IP، 403 برابر Unknown، iframe فیلتر (READ). خود `verifyUrl` اجرا نشد چون `undici` و Drizzle/Postgres می‌خواهد. فقط `html.detectBlocking` و `normalizePersian` اجرا شد. detectBlocking صفحهٔ 403 را captcha برگرداند (VERIFIED روی آن تابع، نه روی verifyUrl). نرمال‌سازی نیم‌فاصله را به فاصله بدل نمی‌کند طوری که با «کتابخانه» یکی شود (VERIFIED: `کتاب خانه | کتابخانه | کتاب خانه`). FTS5 در طرح Drizzle دیده نشد. سرور بالا نیامد.

### S-mistral-5-flash-max

قوت، VERIFIED-E2E: سالم، کند، ناقص، کپچا، 403، فیلتر، سیاه‌چاله، URL دقیق pytorch، کش جستجو، و pause/resume. گیت پیش‌فرض بدون قناری هیچ چیز نمی‌نویسد (`ensure_shutdown` خط ۵۲۴–۵۳۱؛ پیام «Shutdown gate is unconfigured» واقعاً گرفته شد). گوگل وصل نشد.

ضعف، VERIFIED: مقالهٔ حاوی `10.10.34.` Filtered می‌شود (`FILTER_MARKERS` در `engine.py:62-64` و شرط خط ۴۱۳). زیررشتهٔ `block page` هم مثبت کاذب می‌سازد. `كتابخانه` صفحهٔ `/fa` را پیدا نکرد و به `/healthy` که کلمهٔ «کتابخانه» بدون فاصله داشت چسبید. `override` با `OR domain` یک URL را به کل دامنه تعمیم می‌دهد (`store.py:188-196`)؛ بعد از «علامت سالم» روی `/forbidden`، حتی سیاه‌چاله در پایگاه `manual_working` شد. این بدترین نوع باگ نزدیک به «زنده را مرده نگو» نیست، ولی override را خراب می‌کند. فرهنگ ۳۱۲ خط. مسیر PD اجرا نشد؛ transport آزمون `python-httpx-loopback` بود (READ از `engine.py:271`). `test_harness=True` گیت را دور می‌زند (`engine.py:526-527`)؛ در محصول نباید از محیط قابل روشن‌کردن باشد. امروز `from_env` آن را از `JOSTAR_TEST_HARNESS` می‌خواند (`config.py:160`). این یک حالت پنهان است و با «حالت آزمایشی نداریم» نمی‌خواند.

قابل‌برداشتن: ایدهٔ فایل pause، نه کل موتور. سختی: tightly coupled.

### S-muse-ember-max

`classifyResponse` (`src/lib/verifier.ts:104-132`) اجرا شد، با stub برای db تا Postgres باز نشود. کپچا و 403 و iframe درست بودند. مقاله Filtered شد چون `FILTER_FINGERPRINTS` رشتهٔ `"filtering"` را دارد (خط ۴۵–۴۸ و ۹۷). incomplete هرگز ست نمی‌شود. status صفر Unknown است نه Unreachable. هر صفحهٔ حاوی کلمهٔ login هم Unknown می‌شود (خط ۶۳–۷۱ و ۱۲۱–۱۲۶)، حتی اگر فروشگاه سالم باشد. سرور بالا نیامد. برای مونتاژ مناسب نیست.

## ویژگی‌هایی که در هیچ‌کدام کامل نیست

- باینری واقعی کرومیوم هدلس، httpx، dnsx، katana داخل کامیت.
- بستهٔ آفلاین که `install.sh` بدون فایل گم‌شده تمام شود.
- نرمال‌سازی که هم‌زمان ی/ي، ک/ك، نیم‌فاصله، فاصله، و شکل چسبیده را به یک کلید برساند و جستجو را با همان کلید جواب دهد.
- پارسر برتینا که روی HTML واقعی یا حتی فیکسچر ذخیره‌شدهٔ برتینا VERIFIED باشد.
- آپارات و بله به‌عنوان آرشیو یا دانلود. فقط اسم دامنه.
- توقف/ادامه روی همان موتوری که بقیهٔ E2E را پاس کرده است.
- فونت وزیرمتن واقعاً داخل درخت، برای پوشه‌هایی که import می‌کنند.
- مجوز کد خود برنامه.

## جمع‌بندی برای مرحلهٔ بعد

پایه باید `S-claude-fable-5.2-max` باشد، نه موزاییک بالاترین خانه‌های جدول. جزئیات فایل‌ها در `ASSEMBLY_PLAN.md` است. تا تأیید شما هیچ ادغامی انجام نمی‌شود.
