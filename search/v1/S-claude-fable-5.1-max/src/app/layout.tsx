import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import ModeBanner from "@/components/ModeBanner";

export const metadata: Metadata = {
  title: "جستجوگر اینترانت – فقط در زمان قطعی",
  description: "یافتن، راستی‌آزمایی، برچسب‌گذاری و جستجوی سایت‌هایی که در زمان قطعی اینترنت بین‌الملل واقعاً کار می‌کنند.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-slate-900">
              جستجوگر اینترانت <span className="text-xs font-normal text-slate-500">فقط در زمان قطعی · localhost</span>
            </Link>
            <nav className="flex gap-1 text-sm">
              <Link className="rounded-lg px-3 py-1.5 hover:bg-slate-100" href="/">جستجو</Link>
              <Link className="rounded-lg px-3 py-1.5 hover:bg-slate-100" href="/sites">سایت‌ها</Link>
              <Link className="rounded-lg px-3 py-1.5 hover:bg-slate-100" href="/jobs">جستجوهای عمیق</Link>
              <Link className="rounded-lg px-3 py-1.5 hover:bg-slate-100" href="/settings">تنظیمات و آزمون‌ها</Link>
            </nav>
          </div>
        </header>
        <ModeBanner />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
