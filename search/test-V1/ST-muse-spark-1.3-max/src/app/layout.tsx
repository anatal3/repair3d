import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "گزارش مونتاژ | تحلیل ۱۵ پیاده‌سازی جست‌وجوی اینترانت",
  description: "میزکار تحلیل: جدول امتیازها، کیت تست مشترک، شواهد و طرح مونتاژ — فارسی و راست‌به‌چپ",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-stone-100 text-stone-900 antialiased">
        <header className="border-b border-stone-200 bg-stone-950 text-stone-100">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <a href="/" className="text-lg font-extrabold tracking-tight">
              میزکار تحلیل <span className="text-amber-400">مونتاژ</span>
            </a>
            <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              <a className="hover:text-amber-300" href="/">خلاصه و جدول امتیاز</a>
              <a className="hover:text-amber-300" href="/testkit">کیت تست مشترک</a>
              <a className="hover:text-amber-300" href="/docs/REPORT">گزارش (REPORT.md)</a>
              <a className="hover:text-amber-300" href="/docs/ASSEMBLY_PLAN">طرح مونتاژ</a>
              <a className="hover:text-amber-300" href="/components">components.json</a>
              <a className="hover:text-amber-300" href="/docs/PROGRESS">پیشرفت</a>
            </nav>
            <span className="mr-auto rounded-full bg-amber-400/15 px-3 py-1 text-xs text-amber-300">
              فقط تحلیل — بدون ادغام یا بازنویسی
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 pb-10 pt-4 text-xs leading-6 text-stone-500">
          <p>
            هر ادعا با سطح شواهد مشخص شده است: <b>VERIFIED</b> یعنی اجرا شد، <b>READ</b> یعنی فقط کد خوانده شد،
            <b>CLAIMED</b> یعنی فقط از README نقل شده. مسیر فایل و شماره خط کنار هر یافته آمده است.
          </p>
          <p>فایل fable-prompt.md در مخزن پیدا نشد؛ مبنای داوری متن همین مأموریت است (به بخش «انحراف‌ها» در گزارش مراجعه کنید).</p>
        </footer>
      </body>
    </html>
  );
}
