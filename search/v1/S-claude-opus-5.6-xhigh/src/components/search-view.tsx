"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ACTIVE, api, Button, JOB_LABEL, messageOf, Notice, num, Panel, StatusBadge, when, type Result, type SearchData, type State } from "./shared";

function Marked({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/[\s\u200c]+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  return <>{text.split(new RegExp(`(${words.join("|")})`, "gi")).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>;
}

function ResultCard({ item, query, canWrite, act }: { item: Result; query: string; canWrite: boolean; act: (body: object) => void }) {
  const [mode, setMode] = useState<"" | "delete" | "tags">("");
  return (
    <li className="rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <a href={item.exactUrl} target="_blank" rel="noreferrer noopener" className="text-[18px] font-bold text-brand hover:underline"><bdi><Marked text={item.title} query={query} /></bdi></a>
        <StatusBadge status={item.status} flags={item.flags} />
      </div>
      <div className="url mt-1 text-left text-[13px] text-muted">{item.exactUrl}</div>
      {item.heading && <p className="mt-2 text-[14px] text-muted">بخش: <bdi><Marked text={item.heading} query={query} /></bdi></p>}
      {item.snippet && <p dir="auto" className="mt-2"><Marked text={item.snippet} query={query} /></p>}
      {item.kind === "link" && <p className="mt-2 text-[14px] text-muted">این پیوند هنوز باز نشده است. در این صفحه دیده شد: <a className="url text-brand hover:underline" href={item.foundOn} target="_blank" rel="noreferrer noopener">{item.foundOn}</a></p>}
      {item.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {item.tags.map((tag) => mode === "tags"
            ? <button key={tag} type="button" onClick={() => act({ action: "wrong-tag", host: item.host, tag })} className="rounded-md bg-bad-soft px-2 py-0.5 text-[13px] text-bad">✕ #{tag}</button>
            : <span key={tag} className="rounded-md bg-brand-soft px-2 py-0.5 text-[13px] text-brand">#{tag}</span>)}
        </div>
      )}
      {mode === "tags" && <p className="mt-2 text-[13px] text-muted">روی برچسب نادرست بزنید؛ برای همیشه از این سایت برداشته می‌شود.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href={item.exactUrl} target="_blank" rel="noreferrer noopener" className="rounded-lg bg-brand px-3 py-1.5 text-[14px] font-medium text-white">باز کردن</a>
        {item.tags.length > 0 && <Button disabled={!canWrite} onClick={() => setMode(mode === "tags" ? "" : "tags")}>برچسب نادرست</Button>}
        {mode === "delete"
          ? <><Button kind="danger" onClick={() => act({ action: "delete", host: item.host })}>حذف همیشگی <bdi>{item.host}</bdi></Button><Button onClick={() => setMode("")}>انصراف</Button></>
          : <Button disabled={!canWrite} onClick={() => setMode("delete")}>حذف</Button>}
        <span className="ms-auto text-[13px] text-muted">خوانده‌شده: {when(item.fetchedAt)}</span>
      </div>
    </li>
  );
}

export function SearchView({ state, refresh }: { state: State | null; refresh: () => void }) {
  const [text, setText] = useState("");
  const [data, setData] = useState<SearchData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef("");
  const canWrite = Boolean(state?.gate.canWrite);

  const load = useCallback(async (query: string) => {
    const next = await api<SearchData>(`search?q=${encodeURIComponent(query)}`);
    if (current.current === query) setData(next);
    return next;
  }, []);

  const deeper = useCallback(async (query: string) => {
    await api("deep", { q: query });
    await load(query);
    refresh();
  }, [load, refresh]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    if (!query) return;
    current.current = query;
    setBusy(true); setError(""); setData(null);
    try {
      const found = await load(query);
      if (!found.results.length && canWrite) await deeper(query);
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };

  const active = Boolean(data?.job && ACTIVE.has(data.job.status));
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => { load(current.current).catch(() => undefined); }, 2000);
    return () => clearInterval(timer);
  }, [active, load]);

  const act = async (path: string, body: object) => {
    setError("");
    try { await api(path, body); await load(current.current); refresh(); } catch (e) { setError(messageOf(e)); }
  };

  const job = data?.job;
  const pages = data?.results.length ?? 0;
  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="q" className="sr-only">عبارت جستجو</label>
        <input id="q" value={text} onChange={(e) => setText(e.target.value)} dir="auto" autoComplete="off" spellCheck={false} placeholder="عبارت را بنویسید، مثلاً pytorch"
          className="min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-3 text-[17px]" />
        <Button type="submit" kind="main" disabled={busy || !text.trim()} className="px-7 py-3 text-[16px]">{busy ? "…" : "جستجو"}</Button>
      </form>
      {error && <Notice tone="bad">{error}</Notice>}

      {!data && !busy && state && (
        <p className="text-muted">
          {state.stats.pages ? `${num(state.stats.pages)} صفحه از ${num(state.stats.pageHosts)} سایت خوانده و نمایه شده است.` : "هنوز هیچ صفحه‌ای خوانده نشده است."}{" "}
          پایگاه {num(state.stats.total)} سایت دارد.
        </p>
      )}

      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              {pages ? <>«{data.query}» در <b>{num(pages)}</b> نشانی از <b>{num(new Set(data.results.map((r) => r.host)).size)}</b> سایت پیدا شد.</>
                : <>«{data.query}» در {num(data.pagesInIndex)} صفحهٔ بررسی‌شده از {num(data.sitesInIndex)} سایت پیدا نشد.</>}
            </p>
            {!active && <Button disabled={!canWrite} onClick={() => deeper(data.query).catch((e) => setError(messageOf(e)))}>{pages ? "جستجوی بیشتر" : "شروع جستجوی عمیق"}</Button>}
          </div>
          {!pages && <p className="text-[14px] text-muted">این یعنی فقط در صفحه‌های بررسی‌شده نبود، نه این‌که در شبکهٔ داخلی وجود ندارد.</p>}
          {job && (
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <b>{JOB_LABEL[job.status] ?? job.status}</b>
                  <span className="text-muted"> — {num(job.fetched)} صفحهٔ تازه، {num(job.reused)} از نمایه، {num(job.failed)} باز نشد{job.robots ? `، ${num(job.robots)} طبق robots.txt رد شد` : ""}</span>
                  {job.note && <div className="text-[14px] text-muted">{job.note}</div>}
                </div>
                <div className="flex gap-2">
                  {active && <Button onClick={() => act("job", { id: job.id, action: "pause" })}>توقف موقت</Button>}
                  {["paused", "limit"].includes(job.status) && <Button disabled={!canWrite} onClick={() => act("job", { id: job.id, action: "resume" })}>ادامه</Button>}
                </div>
              </div>
            </Panel>
          )}
          {data.sites.length > 0 && (
            <Panel title="سایت‌هایی با این نام">
              <ul className="divide-y divide-line">
                {data.sites.map((site) => (
                  <li key={site.host} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <a href={site.url} target="_blank" rel="noreferrer noopener" className="font-medium text-brand hover:underline"><bdi>{site.title || site.host}</bdi> <span className="url text-[13px] text-muted">{site.host}</span></a>
                    <StatusBadge status={site.status} flags={site.flags} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <ul className="space-y-3">{data.results.map((item) => <ResultCard key={item.kind + item.url} item={item} query={data.query} canWrite={canWrite} act={(body) => act("override", body)} />)}</ul>
        </>
      )}
    </div>
  );
}
