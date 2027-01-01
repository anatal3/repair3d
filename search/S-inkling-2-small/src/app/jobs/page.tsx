"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ListTree, Pause, Play, Loader2, ChevronDown, ChevronUp, ExternalLink, Search } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

interface Job {
  id: number; term: string; status: string; maxDepth: number; maxPages: number;
  pagesCrawled: number; pagesMatched: number; message: string | null;
  createdAt: string; finishedAt: string | null;
}
interface MatchRow { id: number; pageUrl: string; siteStatus: string; pageDepth: number; siteId: number; siteName: string | null }

const STATUS_FA: Record<string, { label: string; cls: string }> = {
  running: { label: "در حال اجرا", cls: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
  paused: { label: "مکث‌شده", cls: "border-slate-500/40 bg-slate-500/10 text-slate-300" },
  done: { label: "تمام‌شده", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  error: { label: "خطا", cls: "border-red-500/40 bg-red-500/10 text-red-300" },
  queued: { label: "در صف", cls: "border-sky-500/40 bg-sky-500/10 text-sky-300" },
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<number | null>(null);
  const [matches, setMatches] = useState<Record<number, MatchRow[]>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/crawl", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setJobs(json.jobs ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [load]);

  const toggle = async (job: Job) => {
    setBusy(job.id);
    try {
      await fetch(`/api/crawl/${job.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: job.status === "paused" ? "resume" : "pause" }) });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const expand = async (job: Job) => {
    if (openId === job.id) { setOpenId(null); return; }
    setOpenId(job.id);
    if (!matches[job.id]) {
      const res = await fetch(`/api/crawl/${job.id}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setMatches((m) => ({ ...m, [job.id]: json.matches ?? [] }));
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black"><ListTree className="text-amber-400" /> خزش‌های عمیق</h1>
          <p className="mt-1 text-[.8rem] text-[#a8a698]">هر خزش قابل مکث و ادامه است و هرگز از سقف صفحه/عمق فراتر نمی‌رود.</p>
        </div>
        <Link href="/search" className="btn btn-primary"><Search size={14} /> جستجوی تازه</Link>
      </div>

      {loading && <p className="flex items-center gap-2 text-[#8b887a]"><Loader2 className="animate-spin" size={16} /> …</p>}
      {!loading && jobs.length === 0 && <p className="card p-8 text-center text-[#8b887a]">هنوز خزشی اجرا نشده است. از صفحه‌ی «جستجو» یک «خزش عمیق تازه» بسازید.</p>}

      <div className="space-y-3">
        {jobs.map((j) => {
          const st = STATUS_FA[j.status] ?? STATUS_FA.queued;
          const pct = Math.min(100, Math.round((j.pagesCrawled / Math.max(1, j.maxPages)) * 100));
          return (
            <div key={j.id} className="card">
              <div className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className={`chip border ${st.cls}`}>{st.label}</span>
                <div className="min-w-[200px] flex-1">
                  <p className="font-bold text-[#f0e9d8]">«{j.term}» <span className="mono text-[.68rem] font-normal text-[#7d7a6e]">#{j.id}</span></p>
                  <p className="mt-0.5 text-[.7rem] text-[#a8a698]">{j.message ?? ""}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/40"><div className="h-full bg-gradient-to-l from-amber-400 to-amber-600" style={{ width: `${pct}%` }} /></div>
                </div>
                <div className="text-center">
                  <div className="mono text-lg font-black text-amber-300">{j.pagesMatched}</div>
                  <div className="text-[.62rem] text-[#8b887a]">تطبیق</div>
                </div>
                <div className="text-center">
                  <div className="mono text-lg font-black text-slate-300">{j.pagesCrawled}</div>
                  <div className="text-[.62rem] text-[#8b887a]">از {j.maxPages} صفحه</div>
                </div>
                {(j.status === "running" || j.status === "paused") && (
                  <button onClick={() => toggle(j)} disabled={busy === j.id} className="btn btn-xs">{busy === j.id ? <Loader2 size={12} className="animate-spin" /> : j.status === "paused" ? <Play size={12} /> : <Pause size={12} />}{j.status === "paused" ? "ادامه" : "مکث"}</button>
                )}
                <button onClick={() => expand(j)} className="btn btn-xs btn-ghost">{openId === j.id ? <ChevronUp size={13} /> : <ChevronDown size={13} />} نتایج</button>
              </div>
              {openId === j.id && (
                <div className="border-t hairline px-5 py-3">
                  {(matches[j.id] ?? []).length === 0 ? (
                    <p className="py-2 text-[.8rem] text-[#8b887a]">تطبیقی ثبت نشده است.</p>
                  ) : (
                    <ul className="divide-y divide-[#2a3448]">
                      {(matches[j.id] ?? []).map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <StatusBadge status={m.siteStatus} />
                            <a href={m.pageUrl} target="_blank" rel="noreferrer noopener" dir="ltr" className="mono truncate text-[.73rem] text-amber-200/85 hover:underline">{m.pageUrl}</a>
                            <span className="chip">عمق {m.pageDepth}</span>
                          </span>
                          <a href={m.pageUrl} target="_blank" rel="noreferrer noopener" className="btn btn-xs"><ExternalLink size={11} /></a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
