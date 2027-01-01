import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Compass, Search, Globe2, ListTree, Settings, Info, LayoutDashboard, Mountain } from "lucide-react";
import { probeInternational } from "@/lib/connectivity";
import ConnectivityBanner from "@/components/ConnectivityBanner";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "کویر — موتور جستجوی اینترانت ملی",
  description: "موتور جستجوی محلی برای یافتن، راستی‌آزمایی و برچسب‌گذاری سایت‌هایی که در قطعی اینترنت بین‌المللی کار می‌کنند. localhost-only.",
};

const nav = [
  { href: "/", label: "داشبورد", icon: LayoutDashboard },
  { href: "/search", label: "جستجو", icon: Search },
  { href: "/sites", label: "سایت‌ها", icon: Globe2 },
  { href: "/jobs", label: "خزش‌ها", icon: ListTree },
  { href: "/settings", label: "تنظیمات", icon: Settings },
  { href: "/about", label: "بازاستفاده و محدودیت‌ها", icon: Info },
];

export default async function RootLayout({ children }: { children: ReactNode }) {
  const conn = await probeInternational().catch(() => null);
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen antialiased">
        <ConnectivityBanner international={conn?.international ?? false} checkedAt={conn?.checkedAt ?? new Date().toISOString()} />
        <header className="sticky top-0 z-40 border-b hairline bg-[#0f131aee] backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center gap-5 px-4 py-2.5">
            <Link href="/" className="flex items-center gap-2.5 group">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-[#241a08] shadow-[0_2px_14px_rgba(224,164,88,.35)] transition-transform group-hover:scale-105">
                <Mountain size={19} strokeWidth={2.2} />
              </span>
              <span className="leading-tight">
                <span className="block text-[1.05rem] font-black tracking-tight text-[#f0e9d8]">کویر</span>
                <span className="block text-[.62rem] text-[#a8a698]">موتور جستجوی اینترانت ملی · localhost</span>
              </span>
            </Link>
            <nav className="ms-auto flex flex-wrap items-center gap-1 text-[.82rem]">
              {nav.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[#c9c6b8] transition-colors hover:bg-white/5 hover:text-amber-300">
                  <Icon size={14} /> {label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>
        <footer className="mt-10 border-t hairline">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-[.7rem] text-[#7d7a6e]">
            <span className="inline-flex items-center gap-2"><Compass size={13} /> کویر v1.0 — فقط محتوای عمومی · فقط شبکهٔ ملی · بدون گذر از لاگین/کپچا/آنتی‌بات · احترام به rate-limit و robots.txt</span>
            <span className="mono" dir="ltr">127.0.0.1 · Iran National Intranet Edition</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
