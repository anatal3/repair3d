import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "گزارش تحلیل ۱۵ پیاده‌سازی — موتور جستجوی اینترانت",
  description: "گزارش تحلیل، نقشهٔ مونتاژ و نتایج خام کیت آزمون مشترک برای ۱۵ پیاده‌سازی پوشهٔ search/",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body
        className="min-h-screen bg-slate-100 text-slate-900 antialiased"
        style={{ fontFamily: "Vazirmatn, 'Vazir', 'IRANSans', Tahoma, 'Segoe UI', 'Noto Sans Arabic', sans-serif" }}
      >
        {children}
      </body>
    </html>
  );
}
