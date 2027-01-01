import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "الگوی پیراهن مردانه — مولر و زون",
  description: "الگوکشی پیراهن مردانه به روش مولر و زون، چاپ ۱:۱ آفلاین",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa">
      <body className="bg-slate-100 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
