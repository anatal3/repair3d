/**
 * برنامهٔ اصلی یک فایل تکیِ آفلاین است (olgoo/shirt-mueller، ساخته‌شده با Vite) که در public/shirt-mueller.html کپی شده.
 * این صفحه فقط آن را تمام‌صفحه نشان می‌دهد؛ سرور Next تنها برای پشتیبان اختیاری در PostgreSQL به کار می‌رود.
 */
export default function HomePage() {
  return (
    <main className="flex h-dvh flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 bg-[#17202e] px-3 py-1.5 text-[13px] text-white">
        <span className="truncate">الگوکش پیراهن مردانه، روش مولر</span>
        <span className="flex shrink-0 items-center gap-2">
          <a href="/shirt-mueller.html" target="_blank" rel="noreferrer" className="rounded border border-white/40 px-2.5 py-1 hover:bg-white/10">
            باز کردن در زبانهٔ جدا
          </a>
        <a href="/shirt-mueller.html" download="shirt-mueller.html" className="shrink-0 rounded bg-[#ffcb2e] px-2.5 py-1 font-semibold text-[#17202e] hover:bg-[#f3b900]">
          دریافت نسخهٔ تک‌فایل آفلاین
        </a>
        </span>
      </div>
      <iframe src="/shirt-mueller.html" title="الگوکش پیراهن مردانه" className="min-h-0 w-full flex-1 border-0" />
    </main>
  );
}
