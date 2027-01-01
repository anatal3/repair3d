"use client";

import { useCallback, useEffect, useState } from "react";
import { api, EntryCard, fa, STATUS, type Entry } from "./shared";

type Site = {
  id: number; host: string; url: string; title: string; status: string; reason: string; flags: string[];
  loadMs: number | null; lastChecked: string | null; tags: string[]; markedWorking: boolean; source: string;
};

export default function SitesTab() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; sites: Site[] } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api(`/api/sites?q=${encodeURIComponent(q)}&status=${status}&page=${page}`));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [q, status, page]);

  useEffect(() => {
    const first = setTimeout(load, 250);
    const timer = setInterval(load, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input className="field flex-1" dir="auto" placeholder="دامنه، عنوان یا #برچسب" aria-label="صافی سایت‌ها" value={q} autoComplete="off" onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <select className="field" aria-label="وضعیت" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <p className="text-sm text-stone-600">{data ? `${fa(data.total)} سایت` : "در حال بارگذاری…"}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {data?.sites.map((s) => {
          const entry: Entry = {
            url: s.url, openUrl: s.url, host: s.host, title: s.title || s.host, status: s.status, reason: s.reason, flags: s.flags,
            loadMs: s.loadMs, checkedAt: s.lastChecked, tags: s.tags, markedWorking: s.markedWorking, snippet: `منبع: ${s.source}`, isSite: true,
          };
          return <div key={s.id} className="min-w-0"><EntryCard entry={entry} onChange={load} /></div>;
        })}
      </div>
      <div className="flex items-center justify-center gap-3">
        <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>قبلی</button>
        <span className="text-sm">صفحه {fa(page + 1)}</span>
        <button className="btn" disabled={!data || (page + 1) * 40 >= data.total} onClick={() => setPage(page + 1)}>بعدی</button>
      </div>
    </section>
  );
}
