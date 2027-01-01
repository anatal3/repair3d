import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "تحلیل ۱۵ پیاده‌سازی — موتور جستجوی اینترانت زمان قطعی",
  description: "گزارش تحلیل، نتایج آزمون مشترک و برنامهٔ سرهم‌کردن. فقط تحلیل؛ چیزی ادغام نشده است.",
};

const NAV = [
  { href: "/", label: "خلاصه" },
  { href: "/doc/report", label: "گزارش کامل" },
  { href: "/doc/plan", label: "برنامهٔ سرهم‌کردن" },
  { href: "/doc/kit", label: "کیت آزمون" },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link href="/" className="text-sm font-bold text-slate-950 sm:text-base">
              تحلیل پیاده‌سازی‌های «جستجوی اینترانتِ زمان قطعی»
            </Link>
            <nav className="flex flex-wrap gap-1 text-sm">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="rounded-lg px-3 py-1.5 text-slate-700 transition hover:bg-slate-100 hover:text-slate-950">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs leading-6 text-slate-500 sm:px-6">
          این صفحه فقط فایل‌های پوشهٔ <code dir="ltr">analysis/</code> را نشان می‌دهد و هیچ منبع خارجی (فونت، CDN، API) بار نمی‌کند. دادهٔ خام:{" "}
          <a className="underline" href="/api/report" dir="ltr">/api/report</a>
        </footer>
      </body>
    </html>
  );
}
