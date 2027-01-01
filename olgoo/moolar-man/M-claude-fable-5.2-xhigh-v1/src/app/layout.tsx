import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "الگوکش پیراهن مردانه (مولر)",
  description: "الگوی پیراهن مردانه به روش M. Müller & Sohn: پشت، یوک، جلوها، آستین، مچ، یقه و جیب؛ خروجی SVG و PDF کاشی‌شدهٔ ۱:۱.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
