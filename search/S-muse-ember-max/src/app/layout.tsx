import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Nav } from "@/components/nav";
import { GateBanner } from "@/components/gate-banner";

export const metadata: Metadata = {
  title: "جستجوی درون‌شبکه — فقط دوران قطعی",
  description:
    "موتور جستجوی محلی برای دوران قطعی اینترنت بین‌الملل؛ فارسی، راست‌چین، localhost، کاملاً آفلاین.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="antialiased">
        <div className="flex min-h-screen">
          <Nav />
          <main className="flex-1 min-w-0 p-4 md:p-6 space-y-4 max-w-6xl mx-auto w-full">
            <GateBanner />
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
