"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, fmtTime } from "./api";
import { ResultActions, StatusBadge, TagChips } from "./ResultActions";

interface SearchResponse {
  term: string;
  normalized: string;
  scannedPages: number;
  sites: { id: number; host: string; status: string; manualStatus: string | null; bestUrl: string | null; title: string | null; flags: string[]; lastReason: string | null; lastLoadMs: number | null; lastCheckedAt: string | null; tags: string[] }[];
  pages: { id: number; url: string; host: string; title: string | null; snippet: string; siteStatus: string; fetchedAt: string }[];
  hits: { url: string; host: string; kind: string; snippet: string | null; jobId: number; jobStatus: string }[];
  previousJobs: { id: number; status: string; pagesScanned: number; hitsCount: number; lastMessage: string | null; createdAt: string }[];
}

interface JobDetail {
  job: { id: number; term: string; status: string; pagesScanned: number; pagesQueued: number; hitsCount: number; lastMessage: string | null; maxDepth: number; maxPages: number; runnerActive: boolean };
  hits: { id: number; url: string; host: string; kind: string; snippet: string | null; depth: number }[];
  frontier: Record<string, number>;
  recent: { url: string; depth: number; state: string; note: string | null }[];
}

const KIND_FA: Record<string, string> = { text: "متن صفحه", section: "بخش دقیق", link: "پیوند/پوشه" };
const JOB_FA: Record<string, string> = { queued: "در صف", running: "در حال اجرا", paused: "متوقف", done: "تمام شد", stopped: "لغو شد", error: "خطا" };

export default function SearchView() {
  const [term, setTerm] = useState("");
  const [res, setRes] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [locked, setLocked] = useState<string | null>(null);
  const [job, setJob] = useState<JobDetail | null>(null);
  const [maxDepth, setMaxDepth] = useState(5);
  const [maxPages, setMaxPages] = useState(300);
  const [deep, setDeep] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const instant = useCallback(async (q: string) => {
    const r = await api<SearchResponse>(`/api/search?q=${encodeURIComponent(q)}`);
    setRes(r);
    return r;
  }, []);

  const pollJob = useCallback((id: number) => {
    if (pollRef.current) clearInterval(pollRef.current);
    const tick = async () => {
      try {
        const d = await api<JobDetail>(`/api/jobs/${id}`);
        setJob(d);
        if (["done", "stopped", "error", "paused"].includes(d.job.status) && !d.job.runnerActive) {
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          void instant(d.job.term);
        }
      } catch {
        /* keep polling */
      }
    };
    void tick();
    pollRef.current = setInterval(tick, 2500);
  }, [instant]);

  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current);
  }, []);

  // /?q=term (from the jobs page): show the stored answer instantly, no new job
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (q && q.length >= 2) {
      setTerm(q);
      void instant(q).then((r) => {
        const running = r.previousJobs.find((j) => j.status === "running" || j.status === "queued");
        if (running) pollJob(running.id);
      }).catch((e) => setErr(String((e as { message: string }).message)));
    }
  }, [instant, pollJob]);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = term.trim();
    if (q.length < 2) return;
    setLoading(true);
    setErr(null);
    setLocked(null);
    setJob(null);
    try {
      const r = await instant(q);
      const running = r.previousJobs.find((j) => j.status === "running" || j.status === "queued");
      if (running) pollJob(running.id);
      else if (deep) {
        try {
          const j = await api<{ jobId: number }>("/api/search", { method: "POST", body: JSON.stringify({ term: q, maxDepth, maxPages }) });
          pollJob(j.jobId);
        } catch (e2) {
          const er = e2 as { locked?: boolean; message: string };
          if (er.locked) setLocked(er.message);
          else setErr(er.message);
        }
      }
    } catch (e3) {
      setErr((e3 as { message: string }).message);
    } finally {
      setLoading(false);
    }
  };

  const jobAction = async (id: number, action: string) => {
    try {
      await api(`/api/jobs/${id}`, { method: "POST", body: JSON.stringify({ action }) });
      pollJob(id);
    } catch (e) {
      const er = e as { locked?: boolean; message: string };
      if (er.locked) setLocked(er.message);
      else setErr(er.message);
    }
  };

  const refresh = () => res && void instant(res.term);
  const hits = job?.hits ?? [];
  const seenHit = new Set(hits.map((h) => h.url));
  const olderHits = (res?.hits ?? []).filter((h) => !seenHit.has(h.url));

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="فقط عبارت خود را بنویسید، مثلاً: pytorch"
            autoComplete="off"
            autoFocus
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-lg outline-none focus:border-slate-900"
          />
          <button type="submit" disabled={loading} className="rounded-xl bg-slate-900 px-6 py-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
            {loading ? "…" : "جستجو"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} /> جستجوی عمیق (پایگاه ← برتینا ← پیوندهای اولیه ← دنبال‌کردن پیوندها تا یافتن)
          </label>
          <label className="flex items-center gap-1">
            حداکثر عمق <input type="number" min={1} max={12} value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value))} className="w-14 rounded border px-1 py-0.5 ltr" />
          </label>
          <label className="flex items-center gap-1">
            حداکثر صفحه <input type="number" min={5} max={5000} value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))} className="w-20 rounded border px-1 py-0.5 ltr" />
          </label>
          <span>بدون پیشنهاد، بدون «منظور شما…»</span>
        </div>
      </form>

      {err && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{err}</div>}
      {locked && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">⚠️ {locked} — فقط نتایج قبلاً ذخیره‌شده نشان داده می‌شود.</div>}

      {job && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <span className="font-semibold">جستجوی عمیق #{job.job.id}</span> · {JOB_FA[job.job.status] ?? job.job.status} · اسکن‌شده {job.job.pagesScanned}/{job.job.maxPages} · در صف {job.frontier.queued ?? 0} · یافته‌ها {job.job.hitsCount} · عمق {job.job.maxDepth}
              <div className="text-xs text-slate-500">{job.job.lastMessage}</div>
            </div>
            <div className="flex gap-1">
              {job.job.status === "running" && <button onClick={() => jobAction(job.job.id, "pause")} className="rounded-md border px-2 py-1 text-xs">توقف</button>}
              {(job.job.status === "paused" || job.job.status === "stopped" || job.job.status === "error") && <button onClick={() => jobAction(job.job.id, "resume")} className="rounded-md border px-2 py-1 text-xs">ادامه</button>}
              {job.job.status !== "done" && job.job.status !== "stopped" && <button onClick={() => jobAction(job.job.id, "stop")} className="rounded-md border px-2 py-1 text-xs">لغو</button>}
            </div>
          </div>
          {job.recent.length > 0 && job.job.status === "running" && (
            <div className="mt-2 max-h-28 overflow-auto rounded bg-slate-50 p-2 text-[11px] text-slate-600 ltr">
              {job.recent.map((r, i) => (
                <div key={i} className="truncate">
                  d{r.depth} {r.state} {r.url} {r.note ? `— ${r.note}` : ""}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {res && (
        <>
          <div className="text-sm text-slate-600">
            {hits.length + olderHits.length + res.pages.length === 0 && (job ? ["done", "stopped", "error"].includes(job.job.status) : true) ? (
              <>
                «{res.term}» در <b>{res.scannedPages}</b> صفحهٔ اسکن‌شده پیدا نشد{job ? ` (این جستجو ${job.job.pagesScanned} صفحه را دید)` : ""}. این یعنی فقط همین تعداد صفحه بررسی شده، نه این‌که سایت‌ها فاقد آن باشند.
              </>
            ) : (
              <>
                نتایج برای «{res.term}» — تاکنون {res.scannedPages} صفحه در پایگاه اسکن شده است.
              </>
            )}
          </div>

          {(hits.length > 0 || olderHits.length > 0) && (
            <section className="space-y-2">
              <h2 className="font-bold">نشانی‌های دقیق یافت‌شده</h2>
              {[...hits.map((h) => ({ ...h, jobStatus: job?.job.status ?? "" })), ...olderHits.map((h) => ({ ...h, id: 0, depth: -1 }))].map((h, i) => (
                <article key={`${h.url}-${i}`} className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">{KIND_FA[h.kind] ?? h.kind}</span>
                    <span>{h.host}</span>
                    {"depth" in h && h.depth >= 0 && <span>عمق {h.depth}</span>}
                  </div>
                  <a href={h.url} target="_blank" rel="noopener noreferrer" className="ltr block truncate font-semibold text-sky-800 hover:underline">
                    {h.url}
                  </a>
                  {h.snippet && <p className="mt-1 text-sm text-slate-700">{h.snippet}</p>}
                  <div className="mt-2">
                    <ResultActions host={h.host} url={h.url} onChange={refresh} />
                  </div>
                </article>
              ))}
            </section>
          )}

          {res.pages.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-bold">صفحات ذخیره‌شده‌ای که این واژه را دارند</h2>
              {res.pages.map((p) => (
                <article key={p.id} className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={p.siteStatus} />
                    <span className="text-xs text-slate-500">{p.host} · {fmtTime(p.fetchedAt)}</span>
                  </div>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="block font-semibold text-sky-800 hover:underline">
                    {p.title || p.url}
                  </a>
                  <div className="ltr truncate text-xs text-slate-500">{p.url}</div>
                  <p className="mt-1 text-sm text-slate-700">{p.snippet}</p>
                  <div className="mt-2">
                    <ResultActions host={p.host} url={p.url} onChange={refresh} />
                  </div>
                </article>
              ))}
            </section>
          )}

          {res.sites.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-bold">سایت‌های مرتبط (فقط «کار می‌کند» و «نامشخص»)</h2>
              {res.sites.map((s) => (
                <article key={s.id} className="rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={s.status} flags={s.flags} />
                    <a href={s.bestUrl ?? `https://${s.host}/`} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-800 hover:underline">
                      {s.title || s.host}
                    </a>
                    <span className="ltr text-xs text-slate-500">{s.bestUrl ?? s.host}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {s.lastReason} · {s.lastLoadMs != null ? `${s.lastLoadMs} ms` : ""} · آخرین بررسی {fmtTime(s.lastCheckedAt)}
                  </div>
                  <div className="mt-1">
                    <TagChips host={s.host} tags={s.tags} onChange={refresh} />
                  </div>
                  <div className="mt-2">
                    <ResultActions host={s.host} url={s.bestUrl ?? `https://${s.host}/`} siteId={s.id} manualWorking={s.manualStatus === "working"} onChange={refresh} />
                  </div>
                </article>
              ))}
            </section>
          )}

          {res.previousJobs.length > 0 && (
            <section className="text-xs text-slate-500">
              جستجوهای عمیق قبلی برای این واژه:{" "}
              {res.previousJobs.map((j) => (
                <button key={j.id} onClick={() => pollJob(j.id)} className="ml-2 underline">
                  #{j.id} {JOB_FA[j.status] ?? j.status} ({j.pagesScanned} صفحه، {j.hitsCount} یافته)
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
