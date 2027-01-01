import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { StatusProvider } from "@/components/status-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "روزنه", template: "%s | روزنه" },
  description: "جست‌وجوی سایت‌های در دسترس، هنگام قطع اینترنت بین‌الملل",
  // Opened sites must not learn what was searched here.
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#161e47" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen font-sans antialiased">
        <StatusProvider>
          <Header />
          {children}
        </StatusProvider>
      </body>
    </html>
  );
}
