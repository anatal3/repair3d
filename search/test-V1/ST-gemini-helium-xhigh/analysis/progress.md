# پیشرفت تحلیل ۱۵ پیاده‌سازی موتور جست‌وجوی زمان قطعی

**وضعیت نهایی: تکمیل‌شده (۱۵ از ۱۵ پیاده‌سازی تحلیل و گزارش شدند).**
در انتظار تأیید کاربر پیش از شروع فاز مونتاژ.

| شناسه | پوشه | ساختار | اجرای آفلاین بومی | آزمون جعبه‌سیاه | ممیزی کد و امنیت | میانگین |
|---|---|---|---|---|---|---:|
| IMP-01 | `S-claude-fable-5.1-max` | TS/Next+PG | خیر | ماژول TS (`VERIFIED`) | کامل (`READ`) | 3.0 |
| IMP-02 | `S-claude-fable-5.2-high` | Py(`roozaneh`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 4.2 |
| IMP-03 | `S-claude-fable-5.2-max` | Py(`jostar`)+SQLite FTS5+Next | بله (stdlib) | **۱۱/۱۲ زنده (`VERIFIED`)** | کامل (`READ`) | 4.0 |
| IMP-04 | `S-claude-opus-5.6` | TS/Next+PG | خیر | ماژول TS ۱۰/۱۰ (`VERIFIED`) | کامل (`READ`) | 3.5 |
| IMP-05 | `S-claude-opus-5.6-max` | Py(`peyda`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 3.8 |
| IMP-06 | `S-claude-opus-5.6-max(2)` | Py(`roozaneh`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 3.8 |
| IMP-07 | `S-claude-opus-5.6-max(3)` | Py(`rozaneh`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 3.8 |
| IMP-08 | `S-claude-opus-5.6-max(4)` | Py(`rozaneh`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 3.5 |
| IMP-09 | `S-claude-opus-5.6-xhigh` | Py(`jostar`)+SQLite+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 3.8 |
| IMP-10 | `S-claude-sonnet-5.6-high` | TS/Next+PG | خیر | ماژول TS ۱۰/۱۰ (`VERIFIED`) | کامل (`READ`) | 3.4 |
| IMP-11 | `S-gemini-3.8-flash-high` | Py+SQLite FTS5+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`, **XSS بحرانی**) | 1.7 |
| IMP-12 | `S-gemini-4-carbon-high` | Py+SQLite FTS5+Next | خیر | ماژول Py (`VERIFIED`) | کامل (`READ`) | 2.8 |
| IMP-13 | `S-inkling-2-small` | TS/Next+PG | خیر | ماژول TS (`VERIFIED`) | کامل (`READ`) | 2.5 |
| IMP-14 | `S-mistral-5-flash-max` | Py(`jostar`)+SQLite+Next | بله (stdlib) | **۱۰/۱۲ زنده (`VERIFIED`)** | کامل (`READ`) | 2.7 |
| IMP-15 | `S-muse-ember-max` | TS/Next+PG | خیر | ماژول TS (`VERIFIED`) | کامل (`READ`) | 2.5 |

## فایل‌های تحویل‌شده در `analysis/`
- `analysis/REPORT.md` — گزارش کامل به زبان فارسی با جدول مقایسه، بخش اختصاصی هر ۱۵ پیاده‌سازی و بهترین/نفر دوم هر مؤلفه.
- `analysis/ASSEMBLY_PLAN.md` — برنامه مونتاژ فاز بعد (`IMP-03` به عنوان پایه + فقط ۳ منبع مکمل کم‌ریسک).
- `analysis/components.json` — کاتالوگ ساخت‌یافته اجزای قابل استفاده مجدد.
- `analysis/test-kit/` — سرور محلی `mock_sites.py` و اجراکننده‌های `run_native_cli_tests.py`، `run_py_modules.py`، `run_ts_modules.mjs`.
- `analysis/raw-results/` — خروجی‌های خام JSON تمام آزمون‌های جعبه‌سیاه.
