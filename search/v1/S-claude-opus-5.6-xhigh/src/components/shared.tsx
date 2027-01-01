"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type Status = "working" | "unknown" | "unreachable" | "filtered" | "unverified";
export type Probe = { role: string; host: string; address: string; result: string };
export type Gate = { state: "checking" | "international" | "shutdown" | "offline"; message: string; canWrite: boolean; checkedAt: number | null; probes: Probe[] };
export type Job = {
  id: number; query: string; status: string; note: string; fetched: number; reused: number; failed: number; robots: number;
  found: number; queued?: number; depth: number; max_pages: number; updated_at: number;
};
export type Settings = Record<string, number | string>;
export type State = {
  gate: Gate; stats: Record<Status | "total" | "pages" | "pageHosts", number>; jobs: Job[]; checking: string[]; settings: Settings; resolvers: string[];
};
export type Site = {
  host: string; url: string; title: string | null; status: Status; reason: string | null; flags: string[]; loadMs: number | null;
  checkedAt: number | null; nextCheck: number | null; source: string; manual: boolean; tags: string[];
};
export type Result = {
  kind: "page" | "link"; url: string; exactUrl: string; title: string; host: string; heading: string; snippet: string; foundOn?: string;
  fetchedAt: number; loadMs: number | null; more: number; phrase: boolean; status: Status; flags: string[]; tags: string[];
};
export type SearchData = { query: string; results: Result[]; sites: Site[]; pagesInIndex: number; sitesInIndex: number; job: Job | null };

export class ApiError extends Error {}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/engine/${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({ error: "پاسخ نامعتبر از موتور" }));
  if (!response.ok) throw new ApiError(data.error || `HTTP ${response.status}`);
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const num = (value: number) => value.toLocaleString("fa-IR");
export const when = (seconds: number | null) =>
  seconds ? new Date(seconds * 1000).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }) : "—";
export const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} ثانیه`);

export const ACTIVE = new Set(["queued", "running", "waiting"]);
export const JOB_LABEL: Record<string, string> = {
  queued: "در صف", running: "در حال خزش", paused: "متوقف موقت", waiting: "منتظر قطعی بین‌المللی", found: "پیدا شد",
  done: "همهٔ صف بررسی شد", limit: "به سقف صفحه رسید", stopped: "پایان داده شد",
};
const STATUS: Record<Status, [string, string]> = {
  working: ["فعال", "bg-good-soft text-good"], unknown: ["نامشخص", "bg-warn-soft text-warn"], filtered: ["فیلترشده", "bg-bad-soft text-bad"],
  unreachable: ["بی‌پاسخ", "bg-line text-muted"], unverified: ["بررسی‌نشده", "bg-line text-muted"],
};
const FLAG: Record<string, string> = { slow: "کند", incomplete: "ناقص" };

export function StatusBadge({ status, flags = [] }: { status: Status; flags?: string[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`rounded-md px-2 py-0.5 text-[13px] font-medium ${STATUS[status][1]}`}>{STATUS[status][0]}</span>
      {flags.map((flag) => <span key={flag} className="rounded-md bg-warn-soft px-2 py-0.5 text-[13px] text-warn">{FLAG[flag] ?? flag}</span>)}
    </span>
  );
}

export function Button({ kind = "plain", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "plain" | "main" | "danger" }) {
  const look = { plain: "border border-line bg-white hover:bg-brand-soft", main: "bg-brand font-medium text-white hover:bg-ink", danger: "bg-bad font-medium text-white" }[kind];
  return <button type="button" {...props} className={`rounded-lg px-3 py-1.5 text-[14px] ${look} ${className}`} />;
}

export function Notice({ tone, children }: { tone: "good" | "warn" | "bad"; children: ReactNode }) {
  const look = { good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" }[tone];
  return <div role={tone === "bad" ? "alert" : "status"} className={`rounded-xl px-4 py-3 ${look}`}>{children}</div>;
}

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      {(title || action) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h2 className="text-[17px] font-bold">{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}
