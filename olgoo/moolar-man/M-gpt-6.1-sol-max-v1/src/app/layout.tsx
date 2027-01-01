import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
export const metadata: Metadata = { title: "اُلگو — کارگاه پیراهن مردانهٔ مولر", description: "الگوکشی فارسی پیراهن مردانه، اندازه‌گیری هندسی و خروجی برداری یک به یک؛ همراه با منشأ فرمول‌ها و فرض‌های قابل ویرایش." };
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="fa" dir="rtl"><body style={{ margin: 0 }}>{children}</body></html>; }
