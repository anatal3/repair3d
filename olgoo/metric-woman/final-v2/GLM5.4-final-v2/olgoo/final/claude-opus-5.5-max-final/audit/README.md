# آزمون‌ها (بخشی از برنامه نیستند و در build نمی‌آیند)

ساخت باندل‌ها (از ریشهٔ پروژه):
- `node_modules/.bin/esbuild audit/entry-final.ts --bundle --format=esm --platform=node --outfile=audit/lib-final.mjs`
- `entry-old.ts` به پوشهٔ old-v1 مخزن و `entry-base.ts` به سورس دست‌نخوردهٔ پایه اشاره می‌کنند. مسیرها را با جای مخزن خودت عوض کن و همان دستور را برای `lib-old.mjs` و `lib-base.mjs` اجرا کن.

| فایل | چه چیزی را می‌سنجد |
|---|---|
| `geo.mjs` | NaN، خط باز، خودبُری، جور بودن درزها، کارور با پنس بسته، قلاب حلقه؛ روی بدن‌های تصادفی (`LIB=./lib-final.mjs node audit/geo.mjs`) |
| `repro.mjs` | بازتولید ادعاهای چاپ و صحنه: نام بلند، نقشهٔ چیدن، خط راه‌پارچه، برچسب قد |
| `flip.mjs` | کدام ردیف‌های کنترل نهایی بین پایه و نهایی قرمز می‌شوند |
| `sabcheck.mjs` | خطاهای عمدی (lib-sab1..4 با تغییر یک خط از src ساخته می‌شوند؛ در گزارش آمده است) |
| `common.mjs`، `pdfread.mjs`، `t8.mjs` | از Fable xhigh گرفته و بازبینی شد: PDFخوان مستقل، اندازهٔ برگ، مقیاس، مربع، خط‌کش، چسباندن، مقایسه با old-v1 |
| `browser/e2e.mjs` | Chromium واقعی: پنجرهٔ خروجی و دانلود PDF (به playwright نیاز دارد) |
| `browser/run-dots.mjs` و بقیه | رندر نقطه‌ها با pdf.js در Firefox و Chromium |
