import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/vazirmatn/arabic-400.css";
import "@fontsource/vazirmatn/arabic-500.css";
import "@fontsource/vazirmatn/arabic-700.css";
import "./globals.css";
import "../css/style.css";
import "../css/subtitles.css";

export const metadata: Metadata = {
  title: "باغچه‌ی اطفال — فیلم سه‌بعدی زندگی جبار باغچه‌بان",
  description: "A cinematic Three.js film about Jabbar Baghcheban and Baghcheh-ye Atfal, the first kindergarten in Iran.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa">
      <body>{children}</body>
    </html>
  );
}
