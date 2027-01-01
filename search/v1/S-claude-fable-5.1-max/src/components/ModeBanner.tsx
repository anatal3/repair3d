"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

export interface StatusPayload {
  connectivity: { mode: "shutdown" | "international" | "unknown"; checkedAt: string; details: { target: string; reachable: boolean; ms: number }[] };
  counts: Record<string, number>;
  pages: number;
  links: number;
  tagsDistinct: number;
  activeJobs: number;
  seed: { running: boolean; done: boolean; inserted: number; total: number; message: string };
  scheduler: { running: boolean; busy: boolean; enabled: boolean; lastRun: string | null; lastBatch: string[]; checking: string[] };
  tools: Record<string, string | null>;
  dictionarySize: number;
  resolvers: string[];
}

export default function ModeBanner() {
  const [s, setS] = useState<StatusPayload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => api<StatusPayload>("/api/status").then((d) => alive && setS(d)).catch((e) => alive && setErr(String(e.message ?? e)));
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (err) return <div className="bg-rose-600 px-4 py-2 text-center text-sm text-white">خطا در وضعیت: {err}</div>;
  if (!s) return <div className="bg-slate-200 px-4 py-1 text-center text-xs text-slate-600">در حال بررسی وضعیت اتصال…</div>;
  const intl = s.connectivity.mode !== "shutdown";
  return (
    <div className={intl ? "bg-amber-500 text-amber-950" : "bg-emerald-700 text-white"}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
        <div className="font-semibold">
          {intl ? (
            <>
              ⚠️ اتصال بین‌الملل شناسایی شد ({s.connectivity.details.filter((d) => d.reachable).map((d) => d.target).join("، ")}). این برنامه فقط در زمان قطعی اینترنت بین‌الملل کار می‌کند و اکنون <u>هیچ چیزی ثبت نمی‌کند</u>؛ فقط نتایج قبلی قابل مشاهده‌اند.
            </>
          ) : (
            <>✅ حالت قطعی: ثبت و راستی‌آزمایی فعال است.</>
          )}
        </div>
        <div className="flex flex-wrap gap-3 text-xs opacity-90">
          <span>کار می‌کند: {s.counts.working ?? 0}</span>
          <span>نامشخص: {s.counts.unknown ?? 0}</span>
          <span>در دسترس نیست: {s.counts.unreachable ?? 0}</span>
          <span>فیلتر: {s.counts.filtered ?? 0}</span>
          <span>بررسی‌نشده: {s.counts.unverified ?? 0}</span>
          <span>صفحات اسکن‌شده: {s.pages}</span>
          {s.seed.running && <span>بارگذاری پایگاه اولیه: {s.seed.inserted}/{s.seed.total}</span>}
          {s.scheduler.checking.length > 0 && <span>در حال بررسی: {s.scheduler.checking.slice(0, 3).join("، ")}</span>}
        </div>
      </div>
    </div>
  );
}
