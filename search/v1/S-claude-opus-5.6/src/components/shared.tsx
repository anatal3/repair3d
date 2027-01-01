"use client";

import { useState } from "react";

export async function api<T>(url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, data ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) } : { cache: "no-store" });
  const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as T;
}

export const fa = (n: number) => n.toLocaleString("fa-IR");

export const STATUS: Record<string, { label: string; style: string }> = {
  working: { label: "سالم", style: "bg-emerald-100 text-emerald-800" },
  unknown: { label: "نامشخص", style: "bg-amber-100 text-amber-800" },
  unreachable: { label: "بی‌پاسخ", style: "bg-stone-200 text-stone-700" },
  filtered: { label: "فیلتر", style: "bg-rose-100 text-rose-800" },
  unverified: { label: "بررسی‌نشده", style: "bg-sky-100 text-sky-800" },
};
const FLAGS: Record<string, string> = {
  slow: "کند",
  incomplete: "ناقص",
  "bad-cert": "گواهی نامعتبر",
  "some-dns-filtered": "برخی DNSها فیلتر",
};

export type Entry = {
  url: string;
  openUrl: string;
  host: string;
  title: string;
  status: string;
  reason: string;
  flags: string[];
  loadMs: number | null;
  checkedAt: string | null;
  tags: string[];
  markedWorking: boolean;
  snippet?: string;
  foundOn?: string;
  isSite?: boolean;
};

export function EntryCard({ entry, onChange }: { entry: Entry; onChange: () => void }) {
  const [tagMode, setTagMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const isHome = entry.isSite || /^https?:\/\/[^/]+\/?$/.test(entry.url);
  const status = STATUS[entry.status] ?? STATUS.unverified;

  async function act(data: Record<string, unknown>) {
    setBusy(true);
    setMessage(data.action === "check" ? "در حال بررسی…" : "");
    try {
      const r = await api<{ pending?: boolean; status?: string; reason?: string }>("/api/action", data);
      if (data.action === "check") {
        setMessage(r.pending ? "بررسی ادامه دارد (تلاش‌های طولانی)…" : `نتیجه: ${STATUS[r.status ?? ""]?.label ?? "—"} ${r.reason ?? ""}`);
      }
      onChange();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const remove = (scope: "url" | "domain") => {
    const target = scope === "domain" ? entry.host : entry.url;
    if (window.confirm(`«${target}» برای همیشه حذف شود؟`)) act({ action: "delete", scope, target });
  };

  return (
    <article className="card">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${status.style}`}>{status.label}</span>
        {entry.markedWorking && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-teal-800">دستی</span>}
        {entry.flags.map((f) => (
          <span key={f} className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{FLAGS[f] ?? f}</span>
        ))}
        {entry.loadMs != null && <span className="text-stone-500">{fa(Math.round(entry.loadMs / 100) / 10)} ثانیه</span>}
        {entry.checkedAt && <span className="text-stone-500">{new Date(entry.checkedAt).toLocaleString("fa-IR")}</span>}
      </div>
      <h3 className="mt-2 font-bold" dir="auto">{entry.title}</h3>
      <p dir="ltr" className="truncate text-left text-sm text-teal-700">{entry.openUrl}</p>
      {entry.snippet && <p dir="auto" className="mt-1 line-clamp-2 text-sm text-stone-600">{entry.snippet}</p>}
      {entry.reason && entry.status !== "working" && <p className="mt-1 text-xs text-stone-500">دلیل: <bdi>{entry.reason}</bdi></p>}
      {entry.foundOn && <p className="mt-1 truncate text-xs text-stone-500">دیده‌شده در: <bdi dir="ltr">{entry.foundOn}</bdi></p>}

      {entry.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {entry.tags.map((tag) =>
            tagMode ? (
              <span key={tag} className="inline-flex items-center overflow-hidden rounded-md border border-rose-300 text-xs text-rose-800">
                <button className="cursor-pointer px-2 py-0.5 hover:bg-rose-100" onClick={() => act({ action: "wrong_tag", scope: entry.isSite ? "domain" : "url", target: entry.isSite ? entry.host : entry.url, tag })}>✕ {tag}</button>
                <button className="cursor-pointer border-s border-rose-300 px-2 py-0.5 hover:bg-rose-100" onClick={() => act({ action: "wrong_tag", scope: "domain", target: entry.host, tag })}>کل دامنه</button>
              </span>
            ) : (
              <span key={tag} className="rounded-md bg-teal-50 px-2 py-0.5 text-xs text-teal-800">{tag}</span>
            ),
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <a className="btn btn-primary" href={entry.openUrl} target="_blank" rel="noopener noreferrer">باز کردن</a>
        <button className="btn" disabled={busy} onClick={() => remove(isHome ? "domain" : "url")}>حذف</button>
        <button className="btn" disabled={!entry.tags.length} onClick={() => setTagMode(!tagMode)}>{tagMode ? "انصراف" : "برچسب اشتباه"}</button>
        <button className="btn" disabled={busy} onClick={() => act({ action: "check", url: entry.url })}>بررسی همین حالا</button>
        {!entry.markedWorking && (
          <button className="btn" disabled={busy} onClick={() => act({ action: "mark_working", scope: isHome ? "domain" : "url", target: isHome ? entry.host : entry.url })}>
            علامت‌گذاری سالم
          </button>
        )}
        {!isHome && <button className="btn text-rose-700" disabled={busy} onClick={() => remove("domain")}>حذف کل سایت</button>}
      </div>
      {message && <p role="status" className="mt-2 text-sm text-stone-600">{message}</p>}
    </article>
  );
}
