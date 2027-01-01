"use client";

import { ChevronDown, ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { EngineError, postJson, useEngine } from "@/lib/client";
import { ago, dateTime, num, seconds, statusLabel } from "@/lib/format";
import type { Site, SiteDetail, SiteStatus, Source } from "@/lib/types";
import { Address, Flags, StatusBadge } from "./badges";
import { useStatus } from "./status-provider";

const PAGE = 50;
const order: (SiteStatus | "")[] = ["", "working", "unknown", "unverified", "unreachable", "filtered"];

const message = (cause: unknown) => (cause instanceof EngineError ? cause.message : "انجام نشد.");

function AddSites({ onChange }: { onChange: () => void }) {
  const { recording } = useStatus();
  const [text, setText] = useState("");
  const [directory, setDirectory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const { data, refresh } = useEngine<{ sources: Source[] }>("/sources", recording ? 6000 : 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const urls = text.split(/\s+/).filter(Boolean);
      const answer = await postJson<{ added: string[]; skipped: { url: string; why: string }[] }>("/sources", {
        urls,
        directory,
      });
      setNote({
        ok: answer.added.length > 0,
        lines: [
          ...(answer.added.length ? [`${num(answer.added.length)} نشانی اضافه شد و زودتر از بقیه بررسی می‌شود.`] : []),
          ...answer.skipped.map((s) => `${s.url}: ${s.why}`),
        ],
      });
      if (answer.added.length) setText("");
      await refresh();
      onChange();
    } catch (cause) {
      setNote({ ok: false, lines: [message(cause)] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel p-5">
      <h2 className="font-bold">افزودن سایت یا صفحه‌ی فهرست</h2>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="block text-sm">
          <span className="text-muted">نشانی‌ها، هر خط یکی</span>
          <textarea
            className="field mt-1 min-h-24 font-mono text-sm"
            dir="ltr"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={"https://example.ir\nhttps://example.ir/links"}
            disabled={!recording}
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1.5 accent-accent"
            checked={directory}
            onChange={(event) => setDirectory(event.target.checked)}
            disabled={!recording}
          />
          این‌ها صفحه‌ی فهرست‌اند؛ سایت‌هایی را که معرفی کرده‌اند هم اضافه کن.
        </label>
        <button className="btn btn-main" disabled={!recording || busy || !text.trim()}>
          {busy ? "در حال افزودن…" : "افزودن"}
        </button>
        {!recording && (
          <p className="text-sm text-muted">
            تا بین‌الملل وصل است افزودن بسته است. قبل از قطعی، نشانی‌ها را در فایل{" "}
            <bdi dir="ltr" className="font-mono text-xs">
              engine/seed/extra_urls.txt
            </bdi>{" "}
            بنویسید تا در بسته‌ی نصب قرار بگیرد.
          </p>
        )}
        {note && (
          <div role="status" className={`text-sm ${note.ok ? "text-ok" : "text-bad"}`}>
            {note.lines.map((line) => (
              <p key={line} className="break-words">
                {line}
              </p>
            ))}
          </div>
        )}
      </form>
      {data && data.sources.some((s) => s.kind === "directory") && (
        <ul className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
          {data.sources
            .filter((s) => s.kind === "directory")
            .map((source) => (
              <li key={source.url}>
                <Address url={source.url} />
                <span className="block text-muted">
                  {source.note || (source.read_at ? `${num(source.found)} پیوند از آن اضافه شد` : "در حال خواندن…")}
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function WrongTags({ site, onRemove }: { site: SiteDetail; onRemove: (tag: string) => void }) {
  const { recording } = useStatus();
  if (site.tags.length === 0) return null;
  return (
    <section className="md:col-span-2">
      <h4 className="font-bold">برچسب اشتباه</h4>
      <p className="text-muted">برچسبی را که به این سایت نمی‌خورد بزنید تا برای همیشه برداشته شود.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {site.tags.map((tag) => (
          <button key={tag} className="btn btn-bad" disabled={!recording} onClick={() => onRemove(tag)}>
            <bdi>#{tag}</bdi>
          </button>
        ))}
      </div>
    </section>
  );
}

function Details({ id, onChange }: { id: number; onChange: (path: string, body: unknown) => Promise<void> }) {
  const { data, error, refresh } = useEngine<SiteDetail>(`/sites/${id}`, 5000);
  if (error) return <p className="mt-3 text-sm text-bad">{error.message}</p>;
  if (!data) return <p className="mt-3 text-sm text-muted">در حال خواندن…</p>;
  return (
    <div className="mt-4 grid gap-6 border-t border-line pt-4 text-sm md:grid-cols-2">
      <WrongTags
        site={data}
        onRemove={async (tag) => {
          await onChange("/wrong-tag", { scope: "domain", target: data.host, tag });
          await refresh();
        }}
      />
      <section>
        <h4 className="font-bold">بررسی‌های قبلی</h4>
        {data.history.length === 0 && <p className="text-muted">هنوز بررسی نشده است.</p>}
        <ol className="mt-1 space-y-2">
          {data.history.map((check, index) => (
            <li key={`${check.checked_at}-${index}`}>
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge status={check.status} />
                <Flags flags={check.flags.split(",")} />
                <span className="text-muted">{dateTime(check.checked_at)}</span>
                {check.load_ms !== null && <span className="text-muted">{seconds(check.load_ms)}</span>}
              </span>
              <span className="block text-muted">{check.reason}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h4 className="font-bold">صفحه‌های خوانده‌شده: {num(data.pages_total)}</h4>
        <ul className="mt-1 space-y-1">
          {data.pages.map((page) => (
            <li key={page.id}>
              <Link href={`/pages/${page.id}`} className="text-accent underline underline-offset-4" dir="auto">
                {page.title || page.url}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-muted">منبع: {data.source || "نامشخص"}</p>
      </section>
    </div>
  );
}

function SiteRow({ site, onChange }: { site: Site; onChange: () => Promise<void> | void }) {
  const { recording } = useStatus();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  const send = async (path: string, body: unknown = {}) => {
    setBusy(true);
    setFailure("");
    try {
      await postJson(path, body);
      await onChange();
    } catch (cause) {
      setFailure(message(cause));
    } finally {
      setBusy(false);
    }
  };

  let when = site.last_check_at ? `بررسی ${ago(site.last_check_at)}` : "هنوز بررسی نشده";
  if (site.checking) when = site.checking === "long" ? "در حال تلاش طولانی با همه‌ی روش‌ها…" : "در حال بررسی…";
  else if (site.waiting_long) when = "در صف تلاش طولانی";

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={site.status} manual={site.manual} />
            <Flags flags={site.flags} />
            <h3 className="font-bold" dir="auto">
              {site.title || site.host}
            </h3>
          </div>
          <Address url={site.url} className="mt-1 block text-right text-muted" />
          {site.description && (
            <p className="mt-1 line-clamp-2 text-right text-sm" dir="auto">
              {site.description}
            </p>
          )}
          {site.tags.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-accent">
              {site.tags.map((tag) => (
                <bdi key={tag}>#{tag}</bdi>
              ))}
            </p>
          )}
          <p className="mt-1 text-sm text-muted">
            {when}
            {site.load_ms !== null && !site.checking && <> · {seconds(site.load_ms)}</>}
            {site.last_check_at && !site.checking && site.reason && <> · {site.reason}</>}
            {site.status === "unreachable" && !site.checking && <> · نوبت بعدی {ago(site.next_check_at)}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={!recording || busy || Boolean(site.checking)} onClick={() => send(`/sites/${site.id}/check`)}>
            <RefreshCw className="size-4" aria-hidden /> الان بررسی کن
          </button>
          <button className="btn" disabled={!recording || busy} onClick={() => send(`/sites/${site.id}/working`, { value: !site.manual })}>
            {site.manual ? "برگرداندن به نظر موتور" : "سالم است"}
          </button>
          <a className="btn" href={site.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden /> باز کردن
          </a>
          <button className="btn btn-bad" disabled={!recording || busy} onClick={() => setConfirming(true)}>
            حذف
          </button>
          <button className="btn px-2.5" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`جزئیات ${site.host}`}>
            <ChevronDown className={`size-4 ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        </div>
      </div>
      {confirming && (
        <div className="panel mt-3 flex flex-wrap items-center gap-3 p-4 text-sm">
          <p className="flex-1 basis-64">
            <bdi dir="ltr">{site.host}</bdi> و همه‌ی صفحه‌هایش برای همیشه حذف می‌شود و دیگر برنمی‌گردد.
          </p>
          <button className="btn btn-bad" disabled={busy} onClick={() => send("/delete", { scope: "domain", target: site.host })}>
            حذف برای همیشه
          </button>
          <button className="btn" onClick={() => setConfirming(false)}>
            انصراف
          </button>
        </div>
      )}
      {failure && (
        <p className="mt-2 text-sm text-bad" role="alert">
          {failure}
        </p>
      )}
      {open && <Details id={site.id} onChange={send} />}
    </li>
  );
}

export function SitesView({ initialQuery, initialStatus }: { initialQuery: string; initialStatus: SiteStatus | "" }) {
  const { status: engine, recording } = useStatus();
  const [status, setStatus] = useState<SiteStatus | "">(initialStatus);
  const [draft, setDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [offset, setOffset] = useState(0);
  const path = `/sites?${new URLSearchParams({ status, q: query, offset: String(offset) })}`;
  const { data, error, loading, refresh } = useEngine<{ total: number; sites: Site[] }>(path, recording ? 4000 : 0);
  const counts = engine?.counts;
  const all = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : null;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <h1 className="text-2xl font-black">سایت‌ها</h1>
      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2" role="group" aria-label="وضعیت">
            {order.map((item) => {
              const count = item ? counts?.[item] : all;
              return (
                <button
                  key={item || "all"}
                  className={`btn ${status === item ? "btn-main" : ""}`}
                  aria-pressed={status === item}
                  onClick={() => {
                    setStatus(item);
                    setOffset(0);
                  }}
                >
                  {item ? statusLabel[item] : "همه"}
                  {typeof count === "number" && <span className="font-normal opacity-80">{num(count)}</span>}
                </button>
              );
            })}
          </div>
          <form
            role="search"
            className="mt-4 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(draft.trim());
              setOffset(0);
            }}
          >
            <label className="flex-1">
              <span className="sr-only">نام یا دامنه‌ی سایت</span>
              <input className="field h-10 text-right" dir={draft ? "auto" : "rtl"} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="نام یا دامنه، مثلاً mirror" />
            </label>
            <button className="btn">پیدا کن</button>
          </form>
          {error && !data && (
            <p className="mt-6 text-bad" role="alert">
              {error.message}
            </p>
          )}
          {loading && <p className="mt-6 text-muted">در حال خواندن…</p>}
          {data && data.total === 0 && <p className="mt-6 text-muted">سایتی با این مشخصات در پایگاه نیست.</p>}
          {data && data.total > 0 && (
            <>
              <ul className="mt-2 divide-y divide-line">
                {data.sites.map((site) => (
                  <SiteRow key={site.id} site={site} onChange={refresh} />
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-4 text-sm">
                <button className="btn" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
                  قبلی
                </button>
                <span className="text-muted">
                  {num(offset + 1)} تا {num(Math.min(offset + PAGE, data.total))} از {num(data.total)}
                </span>
                <button className="btn" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>
                  بعدی
                </button>
              </div>
            </>
          )}
        </div>
        <aside>
          <AddSites onChange={() => void refresh()} />
        </aside>
      </div>
    </main>
  );
}
