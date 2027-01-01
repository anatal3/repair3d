import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "الگوکش پیراهن مردانه مولر و زون (M. Müller & Sohn)",
  description: "برنامهٔ کامل الگوکشی پیراهن مردانه به روش مولر و زون با خروجی SVG و PDF ۱:۱ و تک‌فایل آفلاین.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="m-0 bg-[#e6ebed] text-[#17202e] antialiased">{children}</body>
    </html>
  );
}
