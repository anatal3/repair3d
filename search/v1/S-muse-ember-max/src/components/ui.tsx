"use client";

import type { ReactNode } from "react";

export async function api(path: string, opts?: RequestInit) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? `http-${res.status}`);
  }
  return data;
}

/** Persian digits. */
export function faNum(n: number | string | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return Number(n).toLocaleString("fa-IR");
}

export function faDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return "—";
  }
}

export const STATUS_FA: Record<string, string> = {
  unverified: "تأییدنشده",
  working: "فعال",
  unknown: "ناشناخته",
  unreachable: "دسترس‌ناپذیر",
  filtered: "فیلترشده",
};

const STATUS_COLOR: Record<string, string> = {
  unverified: "bg-zinc-700 text-zinc-200 border-zinc-600",
  working: "bg-emerald-900/60 text-emerald-300 border-emerald-700",
  unknown: "bg-amber-900/60 text-amber-300 border-amber-700",
  unreachable: "bg-red-900/60 text-red-300 border-red-700",
  filtered: "bg-purple-900/60 text-purple-300 border-purple-700",
};

export function StatusBadge({
  status,
  slow,
  incomplete,
  manual,
}: {
  status: string;
  slow?: boolean;
  incomplete?: boolean;
  manual?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      <span
        className={`px-2 py-0.5 rounded-full text-xs border ${STATUS_COLOR[status] ?? STATUS_COLOR.unverified}`}
      >
        {STATUS_FA[status] ?? status}
      </span>
      {slow && (
        <span className="px-2 py-0.5 rounded-full text-xs border bg-sky-900/60 text-sky-300 border-sky-700">
          کند
        </span>
      )}
      {incomplete && (
        <span className="px-2 py-0.5 rounded-full text-xs border bg-orange-900/60 text-orange-300 border-orange-700">
          ناقص
        </span>
      )}
      {manual && (
        <span className="px-2 py-0.5 rounded-full text-xs border bg-teal-900/60 text-teal-300 border-teal-700">
          دستی
        </span>
      )}
    </span>
  );
}

export function Btn({
  children,
  onClick,
  variant = "default",
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "danger" | "ghost" | "success";
  disabled?: boolean;
  title?: string;
}) {
  const styles: Record<string, string> = {
    default:
      "bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700",
    primary:
      "bg-amber-500 hover:bg-amber-400 text-zinc-950 border-amber-600 font-bold",
    danger:
      "bg-red-900/50 hover:bg-red-800/60 text-red-200 border-red-800",
    ghost: "bg-transparent hover:bg-zinc-800 text-zinc-300 border-zinc-800",
    success:
      "bg-emerald-800/60 hover:bg-emerald-700/60 text-emerald-200 border-emerald-700",
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`px-3 py-1.5 rounded-lg text-sm border transition disabled:opacity-40 disabled:cursor-not-allowed ${styles[variant]}`}
    >
      {children}
    </button>
  );
}

export function Card({
  title,
  children,
  action,
}: {
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
      {(title || action) && (
        <header className="flex items-center justify-between mb-3">
          {title && <h2 className="text-base font-bold text-zinc-100">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: string;
}) {
  return (
    <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
      <div className={`text-3xl font-extrabold ${accent ?? "text-zinc-50"}`}>
        {typeof value === "number" ? faNum(value) : value}
      </div>
      <div className="text-xs text-zinc-400 mt-1">{label}</div>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="text-center text-zinc-500 text-sm py-8 border border-dashed border-zinc-800 rounded-xl">
      {text}
    </div>
  );
}
