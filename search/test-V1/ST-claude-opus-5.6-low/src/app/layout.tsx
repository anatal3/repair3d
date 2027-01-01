import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "گزارش تحلیل ۱۵ پیاده‌سازی",
  description: "مقایسه‌ی موتورهای جستجوی زمان قطعی و برنامه‌ی مونتاژ",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
