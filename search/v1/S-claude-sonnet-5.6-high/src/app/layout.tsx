import type { Metadata } from "next";
import type { ReactNode } from "react";
import "vazirmatn/Vazirmatn-font-face.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "جستجوی اینترانت",
  description: "موتور جستجوی محلی برای زمان قطع اینترنت بین‌الملل",
  icons: { icon: "data:," },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-stone-50 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
