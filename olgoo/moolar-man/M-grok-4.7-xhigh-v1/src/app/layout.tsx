import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "پیراهن مردانه مولر",
  description: "الگوکشی پیراهن مردانه به روش مولر و زون، آفلاین در مرورگر و با ذخیرهٔ سرور.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="antialiased">{children}</body>
    </html>
  );
}
