"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { STATUS, loadTime } from "@/lib/format";
import type { SiteStatus } from "@/lib/types";

type Look = "primary" | "plain" | "quiet" | "danger";

const LOOKS: Record<Look, string> = {
  primary: "bg-lapis text-white hover:bg-lapis-deep disabled:bg-lapis/45",
  plain: "border border-line bg-card text-ink hover:border-ink/40 disabled:text-soft/60",
  quiet: "text-lapis hover:bg-lapis-tint disabled:text-soft/60",
  danger: "border border-bad/40 bg-card text-bad hover:bg-bad-tint disabled:text-soft/60",
};

export function Button({
  look = "plain",
  small = false,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; small?: boolean }) {
  const size = small ? "min-h-9 px-3 text-sm" : "min-h-11 px-5";
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors ${size} ${LOOKS[look]} ${className}`}
      {...rest}
    />
  );
}

const TONES: Record<SiteStatus, string> = {
  working: "bg-ok-tint text-ok",
  unknown: "bg-warn-tint text-warn",
  unreachable: "bg-mute-tint text-soft",
  filtered: "bg-bad-tint text-bad",
  unverified: "bg-mute-tint text-soft",
};

type Quality = { status: SiteStatus; slow?: number; incomplete?: number; manual?: number };

export function StatusMark({ status, slow, incomplete, manual }: Quality) {
  const extra = [slow ? "کند" : "", incomplete ? "ناقص" : "", manual ? "با تصمیم شما" : ""].filter(Boolean);
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 text-sm font-medium ${TONES[status]}`}>
      {[STATUS[status], ...extra].join("، ")}
    </span>
  );
}

export function LoadTime({ ms }: { ms: number | null }) {
  const text = loadTime(ms);
  return text ? <span>باز شدن: {text}</span> : null;
}

export function Tags({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {tags.map((tag) => (
        <li key={tag}>
          <Link href={`/?tag=${encodeURIComponent(tag)}`} className="text-lapis hover:underline">
            <bdi>#{tag}</bdi>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 max-w-[68ch]">
      <h1 className="text-2xl font-bold leading-relaxed">{title}</h1>
      {children ? <p className="mt-1 text-soft">{children}</p> : null}
    </header>
  );
}

export function Notice({ tone = "mute", children }: { tone?: "mute" | "warn" | "bad" | "ok"; children: ReactNode }) {
  const tones = {
    mute: "bg-mute-tint text-ink",
    warn: "bg-warn-tint text-warn",
    bad: "bg-bad-tint text-bad",
    ok: "bg-ok-tint text-ok",
  };
  return (
    <p role="status" className={`rounded-lg px-4 py-2.5 ${tones[tone]}`}>
      {children}
    </p>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-16 rounded-xl bg-mute-tint pulse" />
      ))}
    </div>
  );
}
