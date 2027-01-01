import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "موتور جستجوی اینترانت (ویژه قطعی اینترنت بین‌الملل)",
  description: "سامانه بومی کشف، راستی‌آزمایی، برچسب‌گذاری و جستجوی عمیق وب‌گاه‌های فعال اینترانت ملی روی اوبونتو (HP ZBook 15 G3)",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-stone-900 text-stone-100 antialiased min-h-screen selection:bg-amber-500 selection:text-stone-950">
        {children}
      </body>
    </html>
  );
}
