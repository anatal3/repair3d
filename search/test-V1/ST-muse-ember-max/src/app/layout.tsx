import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "گزارش تحلیل ۱۵ پیاده‌سازی — موتور جست‌وجوی درون‌شبکه",
  description: "گزارش فارسی تحلیل ۱۵ تلاش برای موتور جست‌وجوی آفلاین ایران + طرح مونتاژ",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
