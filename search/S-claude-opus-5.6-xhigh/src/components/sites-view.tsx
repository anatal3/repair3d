"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, Button, messageOf, Notice, num, Panel, seconds, StatusBadge, when, type Site, type State, type Status } from "./shared";

type Attempt = { url: string; tool: string; ip: string; http: number; seconds?: number; result: string; reason: string };
type History = { status: Status; reason: string; load_ms: number | null; at: number; attempts: Attempt[] };
type Added = { input: string; host: string; error: string };

const FILTERS: [string, string][] = [["all", "همه"], ["working", "فعال"], ["unknown", "نامشخص"], ["filtered", "فیلترشده"], ["unreachable", "بی‌پاسخ"], ["unverified", "بررسی‌نشده"]];

function HistoryList({ host }: { host: string }) {
  const [rows, setRows] = useState<History[] | null>(null);
  useEffect(() => { api<{ history: History[] }>(`history?host=${encodeURIComponent(host)}`).then((d) => setRows(d.history)).catch(() => setRows([])); }, [host]);
  if (!rows) return <p className="text-muted">…</p>;
  if (!rows.length) return <p className="text-muted">هنوز بررسی نشده است.</p>;
  return (
    <ul className="space-y-3 text-[14px]">
      {rows.map((row) => (
        <li key={row.at}>
          <StatusBadge status={row.status} /> {when(row.at)} — {row.reason} ({seconds(row.load_ms)})
          <details className="text-muted"><summary className="cursor-pointer">{num(row.attempts.length)} تلاش</summary>
            <ul>{row.attempts.map((a, i) => <li key={i} className="url text-left text-[13px]">{a.url} · {a.tool} · {a.ip || "no IP"} · {a.http || "no answer"}</li>)}</ul>
          </details>
        </li>
      ))}
    </ul>
  );
}

export function SitesView({ state, refresh }: { state: State | null; refresh: () => void }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<{ total: number; sites: Site[] } | null>(null);
  const [urls, setUrls] = useState("");
  const [added, setAdded] = useState<Added[]>([]);
  const [open, setOpen] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const canWrite = Boolean(state?.gate.canWrite);
  const checking = state?.checking.join() ?? "";

  const load = useCallback(() => {
    api<{ total: number; sites: Site[] }>(`sites?status=${filter}&offset=${offset}&q=${encodeURIComponent(query)}`).then(setList).catch((e) => setError(messageOf(e)));
  }, [filter, offset, query]);
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [load, checking]);

  const act = async (path: string, body: object) => {
    setError("");
    try { await api(path, body); setConfirm(""); load(); refresh(); } catch (e) { setError(messageOf(e)); }
  };
  const add = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    try { setAdded((await api<{ added: Added[] }>("sites", { urls })).added); setUrls(""); load(); refresh(); } catch (e) { setError(messageOf(e)); }
  };

  return (
    <div className="space-y-5">
      <Panel title="افزودن سایت یا صفحهٔ فهرست">
        <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <textarea value={urls} onChange={(e) => setUrls(e.target.value)} rows={2} dir="ltr" aria-label="نشانی‌ها" placeholder="https://example.ir/links" className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2" />
          <Button type="submit" kind="main" disabled={!canWrite || !urls.trim()} className="py-2.5">افزودن و بررسی</Button>
        </form>
        <p className="mt-2 text-[14px] text-muted">هر نشانی در یک خط. پیوندهای صفحهٔ بازشده خودکار به پایگاه اضافه می‌شوند.</p>
        {added.map((a) => <p key={a.input} className={`text-[14px] ${a.error ? "text-bad" : "text-good"}`}><bdi>{a.input}</bdi>: {a.error || "اضافه شد و در حال بررسی است"}</p>)}
      </Panel>
      {error && <Notice tone="bad">{error}</Notice>}
      <Panel>
        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map(([id, label]) => (
            <Button key={id} aria-pressed={filter === id} className={filter === id ? "border-brand bg-brand-soft font-bold text-brand" : ""} onClick={() => { setFilter(id); setOffset(0); }}>
              {label} {state && <span className="text-[13px] text-muted">{num(state.stats[(id === "all" ? "total" : id) as Status])}</span>}
            </Button>
          ))}
          <input value={query} onChange={(e) => { setQuery(e.target.value); setOffset(0); }} dir="auto" aria-label="جستجو در نام سایت‌ها" placeholder="نام یا دامنه" className="min-w-40 flex-1 rounded-lg border border-line px-3 py-1.5" />
        </div>
        <ul className="divide-y divide-line">
          {list?.sites.map((site) => {
            const busy = state?.checking.includes(site.host);
            return (
              <li key={site.host} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a href={site.url} target="_blank" rel="noreferrer noopener" className="font-bold text-brand hover:underline"><bdi>{site.title || site.host}</bdi></a>
                    <div className="url text-[13px] text-muted">{site.host}</div>
                  </div>
                  <StatusBadge status={site.status} flags={site.flags} />
                </div>
                <p className="text-[14px] text-muted">
                  {site.checkedAt ? <>{site.reason} · زمان بارگذاری {seconds(site.loadMs)} · بررسی {when(site.checkedAt)}{site.nextCheck ? <> · بررسی بعدی {when(site.nextCheck)}</> : null}</> : <>منبع: <bdi>{site.source}</bdi></>}
                </p>
                {site.tags.length > 0 && <p className="text-[13px] text-brand">{site.tags.map((t) => <bdi key={t} className="me-3">#{t}</bdi>)}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button disabled={!canWrite || busy} onClick={() => act("check", { host: site.host })}>{busy ? "در حال بررسی…" : "بررسی اکنون"}</Button>
                  {!site.manual && <Button disabled={!canWrite} onClick={() => act("override", { action: "working", host: site.host })}>علامت «فعال»</Button>}
                  <Button onClick={() => setOpen(open === site.host ? "" : site.host)}>سابقه</Button>
                  {confirm === site.host
                    ? <><Button kind="danger" onClick={() => act("override", { action: "delete", host: site.host })}>حذف همیشگی</Button><Button onClick={() => setConfirm("")}>انصراف</Button></>
                    : <Button disabled={!canWrite} onClick={() => setConfirm(site.host)}>حذف</Button>}
                </div>
                {open === site.host && <div className="mt-3 rounded-xl bg-paper p-4"><HistoryList key={site.checkedAt ?? 0} host={site.host} /></div>}
              </li>
            );
          })}
        </ul>
        {list && !list.sites.length && <p className="py-6 text-center text-muted">سایتی با این شرایط نیست.</p>}
        {list && list.total > 50 && (
          <div className="mt-4 flex items-center justify-between">
            <Button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 50))}>قبلی</Button>
            <span className="text-[14px] text-muted">{num(offset + 1)} تا {num(Math.min(offset + 50, list.total))} از {num(list.total)}</span>
            <Button disabled={offset + 50 >= list.total} onClick={() => setOffset(offset + 50)}>بعدی</Button>
          </div>
        )}
      </Panel>
    </div>
  );
}
