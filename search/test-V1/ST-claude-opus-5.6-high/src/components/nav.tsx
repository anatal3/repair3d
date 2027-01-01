"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "نتیجه" },
  { href: "/report", label: "گزارش کامل" },
  { href: "/plan", label: "برنامه‌ی مونتاژ" },
  { href: "/parts", label: "قطعه‌ها" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="بخش‌ها" className="sticky top-0 z-10 border-b border-line bg-paper">
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 sm:px-4">
        {LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            className="whitespace-nowrap border-b-2 border-transparent px-3 py-3.5 text-sm text-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-[current=page]:border-accent aria-[current=page]:font-bold aria-[current=page]:text-ink"
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
