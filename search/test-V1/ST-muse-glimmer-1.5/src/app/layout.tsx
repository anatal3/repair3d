import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "تحلیل ۱۵ پیاده‌سازی — جستجوی اینترانت فقط در زمان قطعی",
  description: "گزارش تحلیل و طرح مونتاژ ۱۵ پیاده‌سازی جستجوی اینترانت (search/) — فقط تحلیل، بدون ادغام.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
