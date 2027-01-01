"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "داشبورد", icon: "▦" },
  { href: "/sites", label: "پایگاه داده سایت‌ها", icon: "◉" },
  { href: "/search", label: "جستجوی عمیق", icon: "⌕" },
  { href: "/verify", label: "بررسی وضعیت", icon: "✓" },
  { href: "/tags", label: "برچسب‌ها و واژه‌نامه", icon: "#" },
  { href: "/connections", label: "گزارش اتصالات", icon: "⇄" },
  { href: "/tests", label: "آزمون‌های پذیرش", icon: "⚗" },
  { href: "/architecture", label: "معماری و ابزارها", icon: "⬡" },
  { href: "/settings", label: "تنظیمات", icon: "⚙" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="w-60 shrink-0 border-l border-zinc-800 bg-zinc-950/80 p-3 space-y-1 sticky top-0 h-screen overflow-y-auto">
      <div className="px-2 py-3">
        <div className="text-lg font-extrabold text-amber-400 leading-tight">
          جستجوی درون‌شبکه
        </div>
        <div className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
          فقط برای دوران قطعی اینترنت بین‌الملل
          <br />
          localhost · آفلاین · فارسی
        </div>
      </div>
      {ITEMS.map((it) => {
        const active =
          it.href === "/"
            ? pathname === "/"
            : pathname.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${
              active
                ? "bg-amber-500/15 text-amber-300 border border-amber-800/60"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent"
            }`}
          >
            <span className="w-5 text-center">{it.icon}</span>
            {it.label}
          </Link>
        );
      })}
      <div className="px-2 pt-4 text-[11px] text-zinc-600 leading-relaxed">
        بدون گوگل، بدون DNS خارجی، بدون CDN و فونت خارجی.
        <br />
        همه اتصالات در «گزارش اتصالات» ثبت می‌شود.
      </div>
    </nav>
  );
}
