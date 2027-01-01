import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "جُستار | جستجوی داخلی در زمان قطعی",
  description: "موتور جستجوی محلی، فارسی و فقط برای حالت قطعی اینترنت بین‌المللی",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-[#f4f6f2] text-[#1d2a26] antialiased">{children}</body>
    </html>
  );
}
