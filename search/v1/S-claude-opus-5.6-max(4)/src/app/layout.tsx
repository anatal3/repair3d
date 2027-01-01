import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import "./globals.css";

const vazirmatn = localFont({
  src: "./fonts/Vazirmatn.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-vazirmatn",
});

export const metadata: Metadata = {
  title: { default: "روزنه | جست‌وجو در روزهای قطعی", template: "%s | روزنه" },
  description: "سایت‌هایی را که هنگام قطعی اینترنت بین‌الملل واقعاً باز می‌شوند پیدا می‌کند و در آن‌ها می‌گردد.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="font-sans antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
