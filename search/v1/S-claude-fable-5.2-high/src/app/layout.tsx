import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { overview } from "@/lib/queries";
import "./globals.css";

const text = localFont({ src: "./fonts/vazirmatn.woff2", variable: "--font-text", weight: "100 900", display: "swap" });
const title = localFont({ src: "./fonts/lalezar.woff2", variable: "--font-title", weight: "400", display: "swap" });

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "روزنه", template: "%s | روزنه" },
  description: "یافتن و جستجوی سایت‌هایی که هنگام قطعی اینترنت بین‌الملل واقعاً باز می‌شوند",
};
export const viewport: Viewport = { themeColor: "#1f2f74" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={`${text.variable} ${title.variable}`}>
      <body className="antialiased">
        <Shell initial={await overview()}>{children}</Shell>
      </body>
    </html>
  );
}
