"use client";
import { useCallback, useEffect, useState } from "react";
import { api, fmtTime, STATUS_FA } from "./api";
import { ResultActions, StatusBadge, TagChips } from "./ResultActions";

interface Site {
  id: number;
  host: string;
  status: string;
  manualStatus: string | null;
  bestUrl: string | null;
  title: string | null;
  source: string;
  flags: string[];
  lastReason: string | null;
  lastLoadMs: number | null;
  lastCheckedAt: string | null;
  nextCheckAt: string | null;
  checkCount: number;
  tags: string[];
}

interface History {
  host: string;
  history: { id: number; result: string; reason: string; urlTried: string | null; method: string; resolver: string | null; httpStatus: number | null; loadMs: number | null; checkedAt: string; attempts: { url: string; status: number; ms: number; verdict: string; reason: string; resolver?: string; ip?: string; method: string }[] }[];
  pages: { id: number; url: string; title: string | null; wordCount: number; fetchedAt: string }[];
  tags: { tag: string; hits: number }[];
}

export default function SitesView() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; sites: Site[] } | null>(null);
  const [addUrl, setAddUrl] = useState("");
  const [dirUrl, setDirUrl] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<History | null>(null);

  const load = useCallback(async () => {
    const d = await api<{ total: number; sites: Site[] }>(`/api/sites?status=${status}&q=${encodeURIComponent(q)}&page=${page}`);
    setData(d);
  }, [status, q, page]);

  useEffect(() => {
    void load().catch((e) => setMsg(String(e.message)));
  }, [load]);

  const submit = async (kind: "site" | "dir") => {
    setBusy(true);
    setMsg(null);
    try {
      if (kind === "site") {
        const r = await api<{ outcome: { verdict: string; reason: string } }>("/api/sites", { method: "POST", body: JSON.stringify({ url: addUrl }) });
        setMsg(`نتیجه: ${STATUS_FA[r.outcome.verdict] ?? r.outcome.verdict} — ${r.outcome.reason}`);
        setAddUrl("");
      } else {
        const r = await api<{ links: number; note: string }>("/api/sources", { method: "POST", body: JSON.stringify({ url: dirUrl }) });
        setMsg(`صفحهٔ فهرست استخراج شد: ${r.links} پیوند — ${r.note}`);
        setDirUrl("");
      }
      await load();
    } catch (e) {
      setMsg((e as { message: string }).message);
    } finally {
      setBusy(false);
    }
  };

  const showHistory = async (host: string) => {
    setHist(await api<History>(`/api/history?host=${encodeURIComponent(host)}`));
  };

  const pages = data ? Math.ceil(data.total / 50) : 0;
  return (
    <div className="space-y-4">
      <section className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm md:grid-cols-2">
        <div>
          <label className="text-sm font-semibold">افزودن نشانی سایت (بلافاصله راستی‌آزمایی می‌شود)</label>
          <div className="mt-1 flex gap-2">
            <input value={addUrl} onChange={(e) => setAddUrl(e.target.value)} placeholder="https://example.ir یا example.ir" className="ltr flex-1 rounded-lg border px-3 py-2" />
            <button disabled={busy || !addUrl} onClick={() => submit("site")} className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">افزودن</button>
          </div>
        </div>
        <div>
          <label className="text-sm font-semibold">افزودن صفحهٔ فهرست/دایرکتوری (پیوندها خودکار استخراج می‌شوند)</label>
          <div className="mt-1 flex gap-2">
            <input value={dirUrl} onChange={(e) => setDirUrl(e.target.value)} placeholder="https://iran.chabokan.net/" className="ltr flex-1 rounded-lg border px-3 py-2" />
            <button disabled={busy || !dirUrl} onClick={() => submit("dir")} className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">استخراج</button>
          </div>
        </div>
        {msg && <div className="md:col-span-2 rounded-lg bg-slate-50 p-2 text-sm">{msg}</div>}
      </section>

      <section className="flex flex-wrap items-center gap-2 text-sm">
        {["", "working", "unknown", "unreachable", "filtered", "unverified"].map((s) => (
          <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={`rounded-full px-3 py-1 ${status === s ? "bg-slate-900 text-white" : "bg-white"}`}>
            {s ? STATUS_FA[s] : "همه"}
          </button>
        ))}
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="فیلتر بر اساس دامنه/عنوان" className="rounded-lg border px-3 py-1" />
        {data && <span className="text-slate-500">{data.total} سایت</span>}
      </section>

      <section className="space-y-2">
        {data?.sites.map((s) => (
          <article key={s.id} className="rounded-xl bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={s.status} flags={s.flags} />
              <a href={s.bestUrl ?? `https://${s.host}/`} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-800 hover:underline">{s.title || s.host}</a>
              <span className="ltr text-xs text-slate-500">{s.bestUrl ?? s.host}</span>
              <span className="text-[11px] text-slate-400">منبع: {s.source}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {s.lastReason ?? "هنوز بررسی نشده"} {s.lastLoadMs != null && `· ${s.lastLoadMs} ms`} · آخرین بررسی {fmtTime(s.lastCheckedAt)} · بررسی بعدی {fmtTime(s.nextCheckAt)} · {s.checkCount} بار
              <button onClick={() => showHistory(s.host)} className="mr-2 underline">تاریخچه</button>
            </div>
            <div className="mt-1"><TagChips host={s.host} tags={s.tags} onChange={load} /></div>
            <div className="mt-2"><ResultActions host={s.host} url={s.bestUrl ?? `https://${s.host}/`} siteId={s.id} manualWorking={s.manualStatus === "working"} onChange={load} /></div>
          </article>
        ))}
      </section>

      {pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border bg-white px-2 py-1 disabled:opacity-40">قبلی</button>
          <span>صفحه {page} از {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded border bg-white px-2 py-1 disabled:opacity-40">بعدی</button>
        </div>
      )}

      {hist && (
        <div className="fixed inset-0 z-20 flex items-start justify-center bg-black/40 p-4" onClick={() => setHist(null)}>
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold">تاریخچهٔ بررسی {hist.host}</h3>
              <button onClick={() => setHist(null)} className="text-slate-500">بستن ✕</button>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              {hist.history.map((h) => (
                <div key={h.id} className="rounded-lg border p-2">
                  <div className="flex flex-wrap gap-2"><StatusBadge status={h.result} /><span className="text-xs text-slate-500">{fmtTime(h.checkedAt)} · {h.method} · {h.resolver ?? "—"} · HTTP {h.httpStatus ?? "—"} · {h.loadMs ?? "—"} ms</span></div>
                  <div className="text-xs">{h.reason}</div>
                  {h.attempts?.length > 0 && (
                    <details className="mt-1 text-[11px] text-slate-600">
                      <summary>{h.attempts.length} تلاش</summary>
                      {h.attempts.map((a, i) => (
                        <div key={i} className="ltr truncate">{a.method} {a.url} via {a.resolver ?? "system"} {a.ip ?? ""} → {a.status} {a.verdict} ({a.ms} ms) {a.reason}</div>
                      ))}
                    </details>
                  )}
                </div>
              ))}
              {hist.history.length === 0 && <div className="text-slate-500">هنوز بررسی نشده است.</div>}
            </div>
            {hist.tags.length > 0 && <div className="mt-3 text-xs">برچسب‌ها: {hist.tags.map((t) => `#${t.tag}(${t.hits})`).join(" ")}</div>}
            {hist.pages.length > 0 && (
              <div className="mt-3 text-xs">
                <div className="font-semibold">صفحات اسکن‌شده ({hist.pages.length})</div>
                {hist.pages.map((p) => (
                  <div key={p.id} className="ltr truncate"><a className="text-sky-800" href={p.url} target="_blank" rel="noopener noreferrer">{p.url}</a> — {p.wordCount} words</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
