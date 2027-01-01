import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "گزارش تحلیل ۱۵ پیاده‌سازی موتور جست‌وجوی زمان قطعی",
  description: "گزارش ارزیابی بی‌طرفانه، ماتریس امتیازها و برنامه مونتاژ فاز بعد — بدون تغییر یا ادغام هیچ پیاده‌سازی.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}
