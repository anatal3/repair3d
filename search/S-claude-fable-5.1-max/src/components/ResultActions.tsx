"use client";
import { useState } from "react";
import { api, FLAG_FA, STATUS_CLASS, STATUS_FA } from "./api";

export function StatusBadge({ status, flags }: { status: string; flags?: string[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[status] ?? STATUS_CLASS.unverified}`}>{STATUS_FA[status] ?? status}</span>
      {(flags ?? []).map((f) => (
        <span key={f} className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-700">
          {FLAG_FA[f] ?? f}
        </span>
      ))}
    </span>
  );
}

export function TagChips({ host, tags, onChange }: { host: string; tags: string[]; onChange?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const wrong = async (tag: string) => {
    setBusy(tag);
    try {
      await api("/api/overrides", { method: "POST", body: JSON.stringify({ kind: "wrong_tag", target: host, value: tag }) });
      onChange?.();
    } catch (e) {
      setMsg((e as { message: string }).message);
    } finally {
      setBusy(null);
    }
  };
  if (!tags.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-xs text-sky-800">
          #{t}
          <button title="برچسب اشتباه" disabled={busy === t} onClick={() => wrong(t)} className="text-sky-500 hover:text-rose-600">
            ✕
          </button>
        </span>
      ))}
      {msg && <span className="text-xs text-rose-600">{msg}</span>}
    </span>
  );
}

/** Open / Delete / Wrong-tag / Mark-as-working / Check-now buttons for one result. */
export function ResultActions({ host, url, siteId, manualWorking, onChange }: { host: string; url: string; siteId?: number; manualWorking?: boolean; onChange?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setMsg(null);
    try {
      await fn();
      onChange?.();
    } catch (e) {
      setMsg((e as { message: string }).message);
    } finally {
      setBusy(null);
    }
  };
  const btn = "rounded-md border border-slate-300 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50";
  return (
    <div className="flex flex-wrap items-center gap-1">
      <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-700">
        باز کردن
      </a>
      <button className={btn} disabled={!!busy} onClick={() => confirm(`سایت ${host} برای همیشه حذف شود؟`) && run("delete", () => api("/api/overrides", { method: "POST", body: JSON.stringify({ kind: "delete", target: host }) }))}>
        حذف
      </button>
      <button
        className={btn}
        disabled={!!busy}
        onClick={() => {
          const tag = prompt("کدام برچسب اشتباه است؟ (بدون #)");
          if (tag) void run("wrong", () => api("/api/overrides", { method: "POST", body: JSON.stringify({ kind: "wrong_tag", target: host, value: tag.replace(/^#/, "") }) }));
        }}
      >
        برچسب اشتباه
      </button>
      {manualWorking ? (
        <button className={btn} disabled={!!busy} onClick={() => run("unmark", () => api("/api/overrides", { method: "POST", body: JSON.stringify({ kind: "unmark_working", target: host }) }))}>
          لغو «کار می‌کند» دستی
        </button>
      ) : (
        <button className={btn} disabled={!!busy} onClick={() => run("mark", () => api("/api/overrides", { method: "POST", body: JSON.stringify({ kind: "mark_working", target: host }) }))}>
          علامت‌گذاری «کار می‌کند»
        </button>
      )}
      {siteId && (
        <button className={btn} disabled={!!busy} onClick={() => run("check", () => api(`/api/sites/${siteId}/check`, { method: "POST" }))}>
          {busy === "check" ? "در حال بررسی…" : "بررسی همین حالا"}
        </button>
      )}
      {msg && <span className="text-xs text-rose-600">{msg}</span>}
    </div>
  );
}
