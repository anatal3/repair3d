import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "کاوشگر اینترانت ویژهٔ قطعی بین‌الملل | Ubuntu Localhost",
  description:
    "موتور جستجو، راستی‌آزمایی، برچسب‌زنی و خزش عمیق سایت‌های فعال در زمان قطعی اینترنت بین‌الملل (کاملاً آفلاین و محلی — HP ZBook 15 G3).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-[#090d16] text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-100">
        {children}
      </body>
    </html>
  );
}
