"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Search, ExternalLink, Trash2, Ban, Play, Pause, Loader2, Database, Radar,
  FileSearch, ChevronDown, ChevronUp, Globe2, ArrowLeft, ListTree,
} from "lucide-react";

interface Hit {
  kind: "page" | "tag";
  siteId: number; siteUrl: string; siteName: string | null; siteStatus: string; slow: boolean;
  pageUrl?: string; pageTitle?: string | null; snippet?: string | null; matchedTag?: string | null;
  effectiveStatus: string; manualOverride: boolean;
}
interface LocalResp { term: string; hits: Hit[]; scannedPages: number; message: string }
interface JobMatch { id: number; snippet: string | null; pageUrl: string; pageTitle: string | null; pageDepth: number; siteId: number; siteUrl: string; siteName: string | null; siteStatus: string }
interface Job { id: number; term: string; status: string; maxDepth: number; maxPages: number; pagesCrawled: number; pagesMatched: number; message: string | null; log: string[]; startedAt: string | null; finishedAt: string | null }

const normClient = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200C/g, " ").replace(/[ً-ٰٟ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function Highlight({ text, term }: { text: string; term: string }) {
  const t = normClient(term);
  const low = text.toLowerCase();
  const parts: { s: string; mark: boolean }[] = [];
  let i = 0;
  for (;;) {
    const idx = low.indexOf(t, i);
    if (idx < 0 || !t) { parts.push({ s: text.slice(i), mark: false }); break; }
    if (idx > i) parts.push({ s: text.slice(i, idx), mark: false });
    parts.push({ s: text.slice(idx, idx + t.length), mark: true });
    i = idx + t.length;
  }
  return <>{parts.map((p, j) => (p.mark ? <mark key={j} className="hl">{p.s}</mark> : <span key={j}>{p.s}</span>))}</>;
}

export default function SearchClient({ initialTerm }: { initialTerm: string }) {
  const [term, setTerm] = useState(initialTerm);
  const [resp, setResp] = useState<LocalResp | null>(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [job, setJob] = useState<Job | null>(null);
  const [jobMatches, setJobMatches] = useState<JobMatch[]>([]);
  const [frontier, setFrontier] = useState<Record<string, number>>({});
  const [crawlBusy, setCrawlBusy] = useState(false);
  const [crawlErr, setCrawlErr] = useState<string | null>(null);
  const [showAdv, setShowAdv] = useState(false);
  const [maxDepth, setMaxDepth] = useState(4);
  const [maxPages, setMaxPages] = useState(120);
  const [extraSeeds, setExtraSeeds] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const runLocal = useCallback(async (t: string) => {
    if (!t.trim()) return;
    setSearching(true);
    setErr(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(t.trim())}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "خطا");
      setResp(json);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => { if (initialTerm) runLocal(initialTerm); }, [initialTerm, runLocal]);

  const pollJob = useCallback(async (id: number) => {
    const res = await fetch(`/api/crawl/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    setJob(json.job);
    setJobMatches(json.matches ?? []);
    setFrontier(json.frontier ?? {});
    if (json.job.status === "done" || json.job.status === "error") {
      if (pollRef.current) clearInterval(pollRef.current);
    }
  }, []);

  const startCrawl = async () => {
    if (!term.trim()) return;
    setCrawlBusy(true);
    setCrawlErr(null);
    setJob(null);
    setJobMatches([]);
    try {
      const seeds = extraSeeds.split(/[\n,]/).map((s) => s.trim()).filter(Boolean).slice(0, 20);
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ term: term.trim(), maxDepth, maxPages, extraSeeds: seeds }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "راه‌اندازی خزش ناموفق بود");
      const jobId = Number(json.jobId);
      pollRef.current && clearInterval(pollRef.current);
      pollRef.current = setInterval(() => pollJob(jobId), 1500);
      await pollJob(jobId);
    } catch (e) {
      setCrawlErr(e instanceof Error ? e.message : "خطا");
    } finally {
      setCrawlBusy(false);
    }
  };

  const patchJob = async (action: "pause" | "resume") => {
    if (!job) return;
    const res = await fetch(`/api/crawl/${job.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    if (res.ok) {
      if (action === "resume" && !pollRef.current) pollRef.current = setInterval(() => pollJob(job.id), 1500);
      await pollJob(job.id);
      if (action === "pause" && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    } else {
      const j = await res.json();
      setCrawlErr(j?.error ?? "خطا");
    }
  };

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const removeSite = async (siteId: number) => {
    if (!confirm("این سایت برای همیشه حذف شود؟ هرگز برنمی‌گردد.")) return;
    const res = await fetch(`/api/sites/${siteId}`, { method: "DELETE" });
    if (res.ok) {
      setResp((r) => (r ? { ...r, hits: r.hits.filter((h) => h.siteId !== siteId) } : r));
      setJobMatches((m) => m.filter((x) => x.siteId !== siteId));
    } else {
      const j = await res.json();
      alert(j?.error ?? "حذف انجام نشد");
    }
  };
  const wrongTag = async (siteId: number, siteUrl: string) => {
    const res = await fetch(`/api/sites/${siteId}/override`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "wrong_tag", tagNorm: normClient(term), scope: "url" }),
    });
    const j = await res.json();
    alert(res.ok ? `برچسب «${normClient(term)}» برای این آدرس برای همیشه سرکوب شد.` : (j?.error ?? "خطا"));
  };

  const renderHit = (h: Hit, i: number) => (
    <div key={`${h.kind}-${h.siteId}-${h.pageUrl ?? i}`} className="card p-4 transition-all hover:border-amber-500/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/sites/${h.siteId}`} className="font-bold text-[#f0e9d8] hover:text-amber-300">{h.siteName ?? new URL(h.siteUrl).hostname}</Link>
          <div className="mono truncate text-[.68rem] text-[#7d7a6e]" dir="ltr">{h.pageUrl ?? h.siteUrl}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={h.effectiveStatus} manual={h.manualOverride} slow={h.slow} />
            {h.kind === "tag" ? <span className="chip border-teal-600/40 text-teal-300">برچسب</span> : <span className="chip border-sky-600/40 text-sky-300">صفحه</span>}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <a href={h.pageUrl ?? h.siteUrl} target="_blank" rel="noreferrer noopener" className="btn btn-xs btn-primary"><ExternalLink size={12} /> باز کردن</a>
          <button onClick={() => wrongTag(h.siteId, h.siteUrl)} className="btn btn-xs" title="این برچسب برای این آدرس اشتباه است — برای همیشه سرکوب کن"><Ban size={12} /> برچسب اشتباه</button>
          <button onClick={() => removeSite(h.siteId)} className="btn btn-xs btn-danger" title="حذف برای همیشه"><Trash2 size={12} /> حذف</button>
        </div>
      </div>
      {h.snippet && <p className="mt-3 rounded-lg bg-black/30 px-3 py-2 text-[.8rem] leading-6 text-[#d6d2c2]" dir="auto"><Highlight text={h.snippet} term={term} /></p>}
    </div>
  );

  const crawlDone = job?.status === "done" || job?.status === "error";

  return (
    <div className="space-y-5">
      {/* Query bar */}
      <form onSubmit={(e) => { e.preventDefault(); runLocal(term); }} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-amber-500" />
          <input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="فقط عبارت را بنویسید… مثلاً pytorch" className="input h-13 py-3 pr-11 text-lg" aria-label="عبارت جستجو" />
        </div>
        <button type="submit" disabled={searching} className="btn btn-primary h-13 px-6">{searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} جستجوی نمایه</button>
        <button type="button" onClick={startCrawl} disabled={crawlBusy || !term.trim()} className="btn h-13 border-amber-600/50 px-5 text-amber-300 hover:border-amber-400">{crawlBusy ? <Loader2 size={16} className="animate-spin" /> : <Radar size={16} />} خزش عمیق تازه</button>
      </form>

      {err && <div className="rounded-lg border border-red-500/40 bg-red-950/60 px-4 py-2 text-[.82rem] text-red-300">{err}</div>}

      {/* Local results */}
      {resp && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-[.95rem] font-bold text-[#d6d2c2]"><Database size={15} className="text-teal-300" /> پاسخ نمایهٔ محلی</h2>
            <span className="text-[.75rem] text-[#a8a698]">{resp.message}</span>
          </div>
          {resp.hits.map(renderHit)}
          {resp.hits.length === 0 && (
            <div className="card border-dashed border-amber-600/40 p-6 text-center">
              <FileSearch className="mx-auto mb-2 text-amber-500" size={26} />
              <p className="font-bold text-amber-200">در {resp.scannedPages.toLocaleString("fa-IR")} صفحهٔ اسکن‌شده یافت نشد.</p>
              <p className="mx-auto mt-1 max-w-lg text-[.8rem] text-[#a8a698]">این یعنی «هنوز در نمایه نیست» — نه اینکه «در کار نیست». «خزش عمیق تازه» را بزنید تا کویر خودش سایت‌به‌سایت دنبالش بگردد (مکث/ادامه دارد).</p>
              <button onClick={startCrawl} disabled={crawlBusy} className="btn btn-primary mx-auto mt-4"><Radar size={15} /> شروع خزش عمیق «{term}»</button>
            </div>
          )}
        </section>
      )}

      {/* Crawl panel */}
      <section className="card overflow-hidden">
        <button onClick={() => setShowAdv((v) => !v)} className="flex w-full items-center justify-between px-5 py-3 text-right text-[.88rem] font-bold text-[#d6d2c2] hover:bg-white/[.02]">
          <span className="inline-flex items-center gap-2"><ListTree size={15} className="text-amber-400" /> تنظیمات خزش عمیق (عمق، سقف صفحات، مبدأها)</span>
          {showAdv ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {showAdv && (
          <div className="border-t hairline px-5 py-4">
            <div className="flex flex-wrap items-end gap-4">
              <label className="text-[.75rem] text-[#c9c6b8]">عمق بیشینه (پیش‌فرض {maxDepth})<input type="number" min={0} max={8} value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value))} className="input mono mt-1 w-28" dir="ltr" /></label>
              <label className="text-[.75rem] text-[#c9c6b8]">سقف صفحات (پیش‌فرض {maxPages})<input type="number" min={1} max={500} value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))} className="input mono mt-1 w-28" dir="ltr" /></label>
              <label className="min-w-[260px] flex-1 text-[.75rem] text-[#c9c6b8]">مبدأهای اضافی (اختیاری، هر خط یک آدرس — فقط http/https)<textarea value={extraSeeds} onChange={(e) => setExtraSeeds(e.target.value)} rows={2} className="input mono mt-1 w-full text-[.75rem]" dir="ltr" placeholder="https://example.ir/docs/" /></label>
            </div>
            <p className="mt-2 text-[.68rem] text-[#8b887a]">مبدأهای خودکار طبق قانون: نتایج Bertina + سایت‌های تطبیق‌یافته در نمایهٔ محلی + سایت‌های تأییدشدهٔ اخیر + آینه‌های مخزن + دایرکتوری‌های شما. صفحات باینری هرگز دانلود نمی‌شوند؛ robots.txt و rate-limit رعایت می‌شود.</p>
          </div>
        )}
      </section>

      {crawlErr && <div className="rounded-lg border border-red-500/40 bg-red-950/60 px-4 py-2 text-[.82rem] text-red-300">{crawlErr}</div>}

      {job && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline px-5 py-3.5">
            <div>
              <h3 className="inline-flex items-center gap-2 font-bold"><Radar size={15} className="text-amber-400" /> خزش #{job.id} — «{job.term}»</h3>
              <p className="mt-0.5 text-[.72rem] text-[#a8a698]">{job.message ?? "در حال اجرا…"}</p>
            </div>
            <div className="flex items-center gap-2">
              {job.status === "running" && <button onClick={() => patchJob("pause")} className="btn btn-xs"><Pause size={13} /> مکث</button>}
              {job.status === "paused" && <button onClick={() => patchJob("resume")} className="btn btn-xs btn-primary"><Play size={13} /> ادامه</button>}
              <span className={`chip ${job.status === "done" ? "border-emerald-500/40 text-emerald-300" : job.status === "error" ? "border-red-500/40 text-red-300" : "border-amber-500/40 text-amber-300"}`}>{job.status === "running" ? "در حال اجرا" : job.status === "paused" ? "مکث‌شده" : job.status === "done" ? "تمام شد" : job.status}</span>
            </div>
          </div>
          <div className="px-5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[.78rem] text-[#a8a698]">
              <span>{job.pagesCrawled.toLocaleString("fa-IR")} / {job.maxPages.toLocaleString("fa-IR")} صفحه · {job.pagesMatched.toLocaleString("fa-IR")} تطبیق · عمق تا {job.maxDepth}</span>
              <span>{Object.entries(frontier).map(([k, v]) => `${k}: ${v}`).join(" · ")}</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-black/40">
              <div className="h-full rounded-full bg-gradient-to-l from-amber-400 to-amber-600 transition-all duration-500" style={{ width: `${Math.min(100, (job.pagesCrawled / Math.max(1, job.maxPages)) * 100)}%` }} />
            </div>
          </div>
          <div className="space-y-3 px-5 py-4">
            {jobMatches.map((m) => (
              <div key={m.id} className="card-inset p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a href={m.pageUrl} target="_blank" rel="noreferrer noopener" dir="ltr" className="mono block truncate text-[.75rem] text-amber-200/90 hover:underline">{m.pageUrl}</a>
                    <div className="mt-1 flex items-center gap-2 text-[.72rem] text-[#a8a698]">
                      <StatusBadge status={m.siteStatus} /> عمق {m.pageDepth} · <Link href={`/sites/${m.siteId}`} className="hover:text-amber-300">{m.siteName ?? m.siteUrl}</Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a href={m.pageUrl} target="_blank" rel="noreferrer noopener" className="btn btn-xs btn-primary"><ExternalLink size={11} /> باز کردن</a>
                    <button onClick={() => wrongTag(m.siteId, m.siteUrl)} className="btn btn-xs"><Ban size={11} /> برچسب اشتباه</button>
                    <button onClick={() => removeSite(m.siteId)} className="btn btn-xs btn-danger"><Trash2 size={11} /> حذف</button>
                  </div>
                </div>
                {m.snippet && <p className="mt-2 text-[.78rem] leading-6 text-[#d6d2c2]" dir="auto"><Highlight text={m.snippet} term={term} /></p>}
              </div>
            ))}
            {crawlDone && jobMatches.length === 0 && <p className="py-3 text-center text-[.85rem] text-amber-200/80">«{job.term}» در {job.pagesCrawled.toLocaleString("fa-IR")} صفحهٔ اسکن‌شده یافت نشد — بیش از این هم ادعا نمی‌کنیم.</p>}
            {crawlDone && jobMatches.length > 0 && <p className="text-[.78rem] text-emerald-300">✓ {jobMatches.length.toLocaleString("fa-IR")} تطبیق در {job.pagesCrawled.toLocaleString("fa-IR")} صفحهٔ اسکن‌شده. نمایه برای جستجوی بعدی به‌روز است.</p>}
          </div>
          {Array.isArray(job.log) && job.log.length > 0 && (
            <details className="border-t hairline">
              <summary className="cursor-pointer px-5 py-2.5 text-[.75rem] text-[#a8a698] hover:text-amber-300">وقایع خزش ({job.log.length})</summary>
              <pre className="mono max-h-64 overflow-auto px-5 pb-4 text-left text-[.68rem] leading-5 text-[#9fd0c9]" dir="ltr">{job.log.join("\n")}</pre>
            </details>
          )}
        </section>
      )}

      {!resp && !job && !err && (
        <div className="card p-8 text-center text-[#8b887a]">
          <Globe2 className="mx-auto mb-2" size={30} />
          <p className="text-[.95rem]">یک عبارت بنویسید و «جستجوی نمایه» را بزنید — یا مستقیم «خزش عمیق تازه».</p>
          <p className="mt-1 text-[.75rem]">نیست؟ نه. «در صفحات اسکن‌شده یافت نشد»؛ بیش از این ادعا نمی‌شود.</p>
          <Link href="/settings" className="mt-3 inline-flex items-center gap-1 text-[.78rem] text-amber-300 hover:underline">تنظیم عمق و سقف صفحات <ArrowLeft size={12} /></Link>
        </div>
      )}
    </div>
  );
}
