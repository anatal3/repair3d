import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import "./globals.css";

const vazirmatn = localFont({ src: "./fonts/vazirmatn.woff2", weight: "100 900", variable: "--font-vazirmatn", display: "swap" });

export const metadata: Metadata = {
  title: "گزارش مونتاژ جست‌وجوی اینترانت",
  description: "مقایسه‌ی پانزده پیاده‌سازی با یک کیت آزمون مشترک و برنامه‌ی ساخت نسخه‌ی نهایی",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="bg-paper text-ink antialiased">
        <Nav />
        <main className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
