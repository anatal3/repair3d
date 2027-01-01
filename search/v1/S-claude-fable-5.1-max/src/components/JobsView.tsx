"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtTime } from "./api";

interface Job {
  id: number;
  term: string;
  status: string;
  maxDepth: number;
  maxPages: number;
  pagesScanned: number;
  pagesQueued: number;
  hitsCount: number;
  lastMessage: string | null;
  createdAt: string;
  updatedAt: string;
  runnerActive: boolean;
}

const JOB_FA: Record<string, string> = { queued: "در صف", running: "در حال اجرا", paused: "متوقف", done: "تمام شد", stopped: "لغو شد", error: "خطا" };

export default function JobsView() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => api<{ jobs: Job[] }>("/api/jobs").then((d) => setJobs(d.jobs)).catch((e) => setMsg(String(e.message))), []);
  useEffect(() => {
    void load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);
  const act = async (id: number, action: string) => {
    try {
      await api(`/api/jobs/${id}`, { method: "POST", body: JSON.stringify({ action }) });
      await load();
    } catch (e) {
      setMsg((e as { message: string }).message);
    }
  };
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">جستجوهای عمیق</h1>
      <p className="text-sm text-slate-600">هر جستجو صفحه‌به‌صفحه پیوندها را دنبال می‌کند تا واژه پیدا شود؛ صف آن در پایگاه ذخیره می‌شود و قابل توقف/ادامه است. هر صفحهٔ دیده‌شده (متن، واژه‌ها، پیوندها و برچسب‌ها) ذخیره می‌شود تا جستجوهای بعدی فوری پاسخ بگیرند.</p>
      {msg && <div className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{msg}</div>}
      {jobs.map((j) => (
        <article key={j.id} className="rounded-xl bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Link href={`/?q=${encodeURIComponent(j.term)}`} className="font-bold text-sky-800">«{j.term}»</Link>
              <span className="mr-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{JOB_FA[j.status] ?? j.status}{j.runnerActive ? " ●" : ""}</span>
              <div className="text-xs text-slate-500">#{j.id} · اسکن {j.pagesScanned}/{j.maxPages} · در صف {j.pagesQueued} · یافته‌ها {j.hitsCount} · عمق {j.maxDepth} · {fmtTime(j.createdAt)}</div>
              <div className="text-xs text-slate-600">{j.lastMessage}</div>
            </div>
            <div className="flex gap-1">
              {j.status === "running" && <button onClick={() => act(j.id, "pause")} className="rounded border px-2 py-1 text-xs">توقف</button>}
              {["paused", "stopped", "error"].includes(j.status) && <button onClick={() => act(j.id, "resume")} className="rounded border px-2 py-1 text-xs">ادامه</button>}
              {!["done", "stopped"].includes(j.status) && <button onClick={() => act(j.id, "stop")} className="rounded border px-2 py-1 text-xs">لغو</button>}
            </div>
          </div>
        </article>
      ))}
      {jobs.length === 0 && <div className="text-sm text-slate-500">هنوز جستجوی عمیقی انجام نشده است.</div>}
    </div>
  );
}
