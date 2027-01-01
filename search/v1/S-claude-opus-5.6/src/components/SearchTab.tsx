"use client";

import { useCallback, useEffect, useState } from "react";
import { api, EntryCard, fa, type Entry } from "./shared";

type Job = { id: number; status: string; scanned: number; tried: number; found: number; maxPages: number; maxDepth: number; message: string };
type Response = { results: (Entry & { type: string })[]; scannedTotal: number; job: Job | null };

export default function SearchTab({ connected }: { connected: boolean }) {
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!term) return;
    try {
      setData(await api<Response>(`/api/search?q=${encodeURIComponent(term)}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [term]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, data?.job?.status === "running" ? 2500 : 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, data?.job?.status]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (!value) return;
    setError("");
    setData(null);
    setTerm(value);
    try {
      // Show what is already indexed first, then start the crawl.
      setData(await api<Response>(`/api/search?q=${encodeURIComponent(value)}`));
      await api("/api/search", { term: value });
      setData(await api<Response>(`/api/search?q=${encodeURIComponent(value)}`));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function control(action: "pause" | "resume") {
    try {
      await api("/api/job", { id: data!.job!.id, action });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const job = data?.job;
  const hosts = new Set(data?.results.map((r) => r.host));

  return (
    <section className="space-y-4">
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="field flex-1 text-lg"
          dir="auto"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="عبارت مورد نظر"
          aria-label="عبارت جستجو"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          name="q-no-history"
        />
        <button className="btn btn-primary px-6 text-base">جستجو</button>
      </form>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {job && (
        <div className="card flex flex-wrap items-center gap-3 text-sm">
          <span className={`font-semibold ${job.status === "running" ? "text-teal-700" : "text-stone-600"}`}>
            {job.status === "running" ? (connected ? "متوقف به‌خاطر اتصال بین‌الملل" : "در حال کاوش…") : job.status === "paused" ? "مکث شده" : "پایان"}
          </span>
          <span>{fa(job.scanned)} از حداکثر {fa(job.maxPages)} صفحه خوانده شد</span>
          <span>{fa(job.tried)} نشانی امتحان شد</span>
          <span>عمق تا {fa(job.maxDepth)}</span>
          <span>{fa(job.found)} صفحه دارای عبارت</span>
          {job.message && <span className="text-stone-500">{job.message}</span>}
          <span className="ms-auto flex gap-2">
            {job.status === "running" ? (
              <button className="btn" onClick={() => control("pause")}>مکث</button>
            ) : (
              <button className="btn" onClick={() => control("resume")}>ادامه</button>
            )}
          </span>
        </div>
      )}
      {data && (
        <p className="text-sm text-stone-700">
          {data.results.length
            ? `«${term}» در ${fa(hosts.size)} سایت و ${fa(data.results.length)} نشانی پیدا شد.`
            : `در ${fa(data.scannedTotal)} صفحه‌ی اسکن‌شده پیدا نشد.`}{" "}
          <span className="text-stone-500">(نمایه: {fa(data.scannedTotal)} صفحه؛ درباره‌ی صفحه‌های اسکن‌نشده چیزی نمی‌دانیم.)</span>
        </p>
      )}
      <div className="space-y-3">
        {data?.results.map((r) => (
          <EntryCard key={r.url} entry={{ ...r, isSite: r.type === "site" }} onChange={load} />
        ))}
      </div>
    </section>
  );
}
