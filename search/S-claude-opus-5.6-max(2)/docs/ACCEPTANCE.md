# Acceptance run

`python engine/tests/acceptance.py`, 2027-01-01 00:00 UTC, 51 of 51 passed.

The engine ran in a network namespace with no way out, against the mock sites in `engine/tests/mocks.py`.

| Result | Test | Observed |
|---|---|---|
| pass | تشخیص خاموشی: پاسخ جعلی TCP/TLS با اینترنت بین‌الملل اشتباه نمی‌شود | anchor-a.org: ConnectionRefusedError؛ anchor-b.org: ConnectionRefusedError؛ anchor-c.org: پاسخ جعلی (گواهی نامعتبر) |
| pass | بررسی همهٔ سایت‌های نمونه تمام شد | 138 ثانیه |
| pass | صفحهٔ سالم ← working | working [] محتوای سایت باز شد (72 ms) |
| pass | صفحهٔ بسیار کند (۱۲ ثانیه) ← working + slow | working [slow] محتوای سایت باز شد (12008 ms) |
| pass | صفحه با CSS/JS خراب ← working + incomplete | working [incomplete] محتوای سایت باز شد (72 ms) |
| pass | صفحه‌ای که بارگذاری‌اش تمام نمی‌شود ← working + incomplete | working [incomplete,slow] محتوای سایت باز شد (16196 ms) |
| pass | فقط با www باز می‌شود ← working | working [] محتوای سایت باز شد (17 ms) |
| pass | فقط یک DNS نامش را می‌داند ← working | working [] محتوای سایت باز شد (70 ms) |
| pass | یک DNS نشانی فیلتر می‌دهد، دیگری درست ← working | working [] محتوای سایت باز شد (70 ms) |
| pass | شش اتصال اول قطع می‌شود ← working | working [] محتوای سایت باز شد (3014 ms) |
| pass | گواهی امنیتی نامعتبر ← working + tls | working [tls] محتوای سایت باز شد (79 ms) |
| pass | محتوا فقط با جاوااسکریپت ← working | working [] محتوای سایت باز شد (677 ms) |
| pass | مقاله‌ای دربارهٔ فیلترینگ و کپچا (نباید اشتباه شود) ← working | working [] محتوای سایت باز شد (71 ms) |
| pass | صفحهٔ CAPTCHA با HTTP 200 ← unknown | unknown [] صفحهٔ راستی‌آزمایی (CAPTCHA)؛ محتوا خوانده نشد (68 ms) |
| pass | فقط فرم ورود ← unknown | unknown [] سایت فقط پس از ورود محتوا نشان می‌دهد (70 ms) |
| pass | HTTP 403 ← unknown | unknown [] سایت دسترسی را رد کرد (403) (748 ms) |
| pass | HTTP 500 ← unknown | unknown [] خطای سرور (500) (1248 ms) |
| pass | پاسخ خالی ← unknown | unknown [] سرور پاسخ داد ولی صفحه خالی بود (1322 ms) |
| pass | صفحهٔ فیلترینگ با HTTP 200 ← filtered | filtered [] قاب (iframe) صفحهٔ فیلترینگ تزریق شده (70 ms) |
| pass | DNS فقط 10.10.34.36 می‌دهد ← filtered | filtered [] DNS نشانی فیلترینگ (‎10.10.34.x) برگرداند (0 ms) |
| pass | اتصال رد می‌شود ← unreachable | unreachable [] سرور اتصال را رد کرد (None ms) |
| pass | بدون پاسخ ← unreachable | unreachable [] سرور در مهلت طولانی هم پاسخ نداد (None ms) |
| pass | تاریخچه: دلیل، زمان بارگذاری و زمان بررسی ثبت شد |  |
| pass | سایتی با نشانی خصوصی که خودمان بازش نکردیم «بی‌پاسخ» اعلام نشد | نشانی این سایت در شبکهٔ خصوصی است. اگر به آن اعتماد دارید، محدوده‌اش را در تنظیمات مجاز کنید |
| pass | سایت‌های تازه از صفحهٔ فهرست استخراج شد | 6 پیوند، 3 سایت تازه |
| pass | «pytorch» در عمق چهار پیوند پیدا شد، با نشانی دقیق صفحه | http://deep.test/a/b/c/d.html عمق 4؛ done، 111 صفحه، 15 ثانیه |
| pass | پوشهٔ pytorch داخل مخزن برگردانده شد، نه صفحهٔ اصلی |  |
| pass | بخش دقیق صفحه (#gpu) برگردانده شد |  |
| pass | نتایج برتینا خوانده و باز شد (پیوند redirect باز شده، گوگل کنار گذاشته شده) | 2 نتیجه، از HTML خوانده شد |
| pass | تقویم بی‌پایان خزنده را گیر نینداخت |  |
| pass | هیچ فایلی دانلود نشد |  |
| pass | robots.txt رعایت شد |  |
| pass | نشانی خصوصی مودم (192.168.1.1) باز نشد |  |
| pass | جستجوی بعدی (numpy) فوری از نمایهٔ همان خزش پاسخ گرفت | 10 صفحه از 54 |
| pass | برچسب‌گذاری از واژه‌نامه | numpy، pytorch، simple، torchvision، مخزن |
| pass | واژهٔ ناموجود: «در N صفحهٔ پویش‌شده پیدا نشد» | 112 صفحه |
| pass | بالا بردن سقف عمق، همان جستجو را بدون تکرار پایین‌تر می‌برد | عمق ۲: 0 نتیجه؛ عمق ۶: 1 نتیجه؛ صفحهٔ تکراری: 0 |
| pass | توقف موقت: خزنده واقعاً ایستاد | پس از 136 صفحه |
| pass | ادامه از همان‌جا و پیدا کردن واژه در پایان زنجیره | 226 صفحه، عمق 60، صفحهٔ دوباره‌خوانده: 0 |
| pass | قطع موقت شبکه وسط خزش: چیزی «خراب» ثبت نشد و واژه پیدا شد | done، 186 صفحه |
| pass | قطع شبکه هیچ سایتی را «بی‌پاسخ» نکرد | ['dead.test'] |
| pass | سایت حذف‌شده برنگشت (نه با خزش، نه از فهرست) |  |
| pass | «برچسب نادرست» پس از خزش و بررسی دوباره برنگشت |  |
| pass | «کارکننده است» بر نظر موتور مقدم ماند | با تأیید شما «کارکننده» است. نظر موتور: صفحهٔ راستی‌آزمایی (CAPTCHA)؛ محتوا خوانده نشد |
| pass | با وصل شدن اینترنت بین‌الملل: هشدار، و هیچ چیز ثبت نشد | درخواست‌های وب پس از تشخیص: 0 |
| pass | پس از قطع دوباره، کار نیمه‌تمام خودکار ادامه یافت |  |
| pass | ضبط بسته‌ها: هیچ اتصال ناخواسته‌ای از هیچ ابزاری خارج نشد | 10 مقصد، همه شناخته‌شده |
| pass | سرویس‌های خارجی داخل صفحه‌ها (Google Fonts) مسدود شد | {'10.77.0.5': 18, 'پاسخ \u200e10.10.34.x': 3, 'foreign-service': 1, '192.168.1.1': 28, 'خاموشی تأیید نشده': 7} |
| pass | پایگاه دادهٔ واقعی دست نخورد |  |
| pass | پایگاه واقعی نام‌های آزمایشی، نشانی‌های خصوصی و گوگل را نمی‌پذیرد |  |
| pass | همهٔ سایت‌های پایگاه اولیه «بررسی‌نشده»اند | 127,291 سایت |

## Every packet destination that tried to leave the machine

Recorded by a packet socket on the only outward interface, for all programs together.

| Protocol | Address | Port | Packets | What it is |
|---|---|---|---|---|
| tcp | 128.31.0.62 | 443 | 316 | connectivity check, www.debian.org |
| tcp | 129.206.13.71 | 443 | 316 | connectivity check, www.uni-heidelberg.de |
| tcp | 185.125.190.20 | 443 | 316 | connectivity check, ubuntu.com |
| tcp | 185.15.59.224 | 443 | 316 | connectivity check, www.wikipedia.org |
| tcp | 192.0.2.1 | 443 | 2 | interception check (TEST-NET-1) |
| tcp | 193.99.144.85 | 443 | 316 | connectivity check, www.heise.de |
| tcp | 207.241.224.2 | 443 | 316 | connectivity check, archive.org |
| tcp | 209.51.188.116 | 443 | 316 | connectivity check, www.gnu.org |
| tcp | 5.160.0.1 | 80 | 25 | the mock site that never answers |
| tcp | 5.160.0.1 | 443 | 35 | the mock site that never answers |
