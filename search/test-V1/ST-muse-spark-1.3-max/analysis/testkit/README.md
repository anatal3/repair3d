# کیت تست مشترک (Shared black-box test kit)

> خارج از پیاده‌سازی‌ها. mock محلی، loopback-only. داده تست هرگز وارد DB واقعی نمی‌شود.

## اجزا

| فایل | نقش |
|------|-----|
| `mock-server.mjs` | سرور mock روی `127.0.0.1` با ۱۱ مسیر؛ هر درخواست در `results/outgoing.log` ثبت می‌شود |
| `run.mjs` | رانر خودآزمایی کیت (۱۲ سناریو)؛ خروجی `results/selfcheck.json` |
| `results/results.json` | نتایج خام نگاشت‌شده هر پیاده‌سازی + محیط + محدودیت‌ها |
| `results/*.log` | لاگ‌های خام اجراهای واقعی سوئیت‌ها |

## مسیرهای mock

- `/healthy` — صفحه سالم فارسی (۲۰۰)
- `/slow` — تأخیر ~۶ ثانیه (`MOCK_SLOW_MS`) سپس ۲۰۰
- `/broken-assets` — متن خوانا + asset به `127.0.0.1:9` (ناموجود)
- `/captcha` — چالش CAPTCHA (۲۰۰) و `/forbidden` (۴۰۳)
- `/filtered` — ۲۰۰ + متن پیوندها + `<iframe src="http://10.10.34.5/...">`
- `/blackhole` — هرگز پاسخ نمی‌دهد (تست timeout)
- `/depth/0` تا `/depth/3` و `/depth/4/packages/pytorch/index.html` — زنجیره ۴لینکی pytorch
- `/bertina-fixture?q=` — فیکسچر HTML+payload برای تست پارسر (جایگزین شبکه واقعی برتینا)

## اجرای خودآزمایی کیت

```bash
cd analysis/testkit
node run.mjs
# PASS  T1 ... T12 — خروجی در results/selfcheck.json
```

## اتصال یک پیاده‌سازی به کیت (black-box دستی)

```bash
node mock-server.mjs 18080   # در ترمینال ۱
# MOCK_BASE=http://127.0.0.1:18080
```

سپس در پیاده‌سازی تحت تست، URLهای mock را به‌عنوان سایت/منبع بدهید و جدول T1..T12 را پر کنید:

1. T1 سالم → باید Working
2. T2 کند → باید Working+slow
3. T3 خراب‌دار → باید Working+incomplete
4. T4 کپچا/۴۰۳ → باید Unknown
5. T5 فیلترینگ ۲۰۰ → باید Filtered (نه Working!)
6. T6 پورت بسته/ blackhole → باید Unreachable + دکمه بررسی مجدد
7. T7 از `/depth/0` شروع کنید → باید URL دقیق `.../pytorch/index.html` برگردد
8. T8 همان T7 را تکرار کنید → باید از DB محلی بیاید (بدون درخواست جدید در outgoing.log)
9. T9 خزش را pause و resume کنید → باید ادامه دهد نه از نو
10. T10 روی یک نتیجه Delete/Wrong-tag/Mark-working بزنید و re-check کنید → باید بماند
11. T11 عبارت فارسی با ي/ي، ک/ك و نیم‌فاصله را با هر سه واریانت جست‌وجو کنید → هر سه باید match شوند
12. T12 حین همه موارد، `results/outgoing.log` و شنود سیستم نباید هیچ هاست خارجی (گوگل/DNS خارجی/CDN/فونت) نشان دهد

## ثبت RAM و زمان

```bash
/usr/bin/time -v node run.mjs   # Maximum resident + Elapsed
```

## محدودیت‌های اعلام‌شده

- کیت، رفتار برتینای واقعی را شبیه‌سازی نمی‌کند (فقط فیکسچر پارسر).
- سناریوهای T8/T9/T10 سمت پیاده‌سازی‌اند؛ کیت فقط URL پایدار می‌دهد.
- در فاز تحلیل، اجرای black-box کامل روی هر ۱۵ اپ انجام نشد (به REPORT فصل ۰)؛ `results.json` نگاشت صادقانه از سوئیت‌های اجراشده خودشان است.
