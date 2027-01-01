import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import "./globals.css";

// Both fonts are files in this project (SIL Open Font License). Nothing is fetched.
const vazirmatn = localFont({
  src: "../fonts/Vazirmatn.woff2",
  weight: "100 900",
  variable: "--font-vazirmatn",
  display: "swap",
});
const lalezar = localFont({ src: "../fonts/Lalezar.woff2", weight: "400", variable: "--font-lalezar", display: "swap" });

export const metadata: Metadata = {
  title: { default: "پیدا", template: "%s | پیدا" },
  description: "جست‌وجو در سایت‌هایی که هنگام قطع اینترنت بین‌الملل واقعاً باز می‌شوند",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#edf1f0" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} ${lalezar.variable}`}>
      <body className="min-h-screen antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
