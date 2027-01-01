# آزمون‌های الگوکش متریک

همهٔ آزمون‌ها بیرون از کد برنامه‌اند و از تابع‌های برنامه فقط برای ساختن خروجی استفاده می‌کنند. خوانندهٔ PDF (`pdfread.mjs`) هیچ کدی از برنامه ندارد.

## ساخت باندل برای Node
```
node audit/build.mjs final "$PWD"
node audit/build.mjs base  /path/to/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print
node audit/build/build.mjs old   /path/to/metric-pattern-maker-custom-print-old-v1   # نام: audit/build.mjs
```

## اندازه‌گیری‌ها (بدون مرورگر)
```
node audit/verify.mjs final      # یا base یا old
node audit/verify.mjs final --only=pagesize,scale
```
pagesize (اندازهٔ هر برگ)، scale (مربع ۱۰۰ و خط‌کش ۵۰)، ink (نوشتهٔ بیرون برگ)، assemble (برگ‌های چسبانده در برابر الگو)، old-equal (A4/A3 در برابر old-v1)، robust (۲۵۰۰ بدن تصادفی)، hints، audit.

## مرورگر واقعی و pdf.js
پیش‌نیاز بیرون از پروژه: `npm i playwright pdfjs-dist` و `npx playwright install chromium` در پوشه‌ای جدا (پیش‌فرض /tmp/pw).
```
npm run build
node audit/browser.mjs                 # حساب، الگو، پنجرهٔ خروجی، دانلود، pdf.js
PDFJS_ONLY=1 node audit/browser.mjs .audit-build/e2e some.pdf   # فقط رندر pdf.js
```

## خطاهای عمدی
```
node audit/mutate.mjs
```
هر خطا را در یک کپی از src می‌کارد و انتظار دارد verify.mjs آن را بگیرد.
