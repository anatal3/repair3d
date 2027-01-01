import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

const vazirmatn = localFont({ src: "./fonts/Vazirmatn.woff2", weight: "100 900", variable: "--font-vazirmatn", display: "swap" });

export const metadata: Metadata = {
  title: "جُستار | جستجوی شبکهٔ داخلی",
  description: "موتور جستجوی محلی برای زمان قطعی اینترنت بین‌المللی",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body>{children}</body>
    </html>
  );
}
