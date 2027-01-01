"use client";

import { useState } from "react";
import { Failure, PageTitle } from "./shell";
import { CheckButton, DeleteButton, StatusMark, TagList, WorkingButton } from "./site-parts";
import { SOURCE_FA, STATUS_FA, ago, fa, moment, seconds, useEngine, type Site, type SiteStatus } from "@/lib/client";

const FILTERS: [string, string][] = [
  ["", "همه"],
  ["working", STATUS_FA.working],
  ["unknown", STATUS_FA.unknown],
  ["unverified", STATUS_FA.unverified],
  ["unreachable", STATUS_FA.unreachable],
  ["filtered", STATUS_FA.filtered],
];

type Listing = { total: number; page: number; size: number; sites: Site[] };

export function SitesView({ initial }: { initial: { q: string; tag: string } }) {
  const [text, setText] = useState(initial.q);
  const [asked, setAsked] = useState(initial.q);
  const [tag, setTag] = useState(initial.tag);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<number>();

  const query = new URLSearchParams({ page: String(page) });
  if (asked) query.set("q", asked);
  if (tag) query.set("tag", tag);
  if (status) query.set("status", status);
  const { data, error, refresh } = useEngine<Listing>(`/sites?${query}`, 6000);

  const narrow = (change: () => void) => {
    change();
    setPage(0);
    setOpen(undefined);
  };

  return (
    <>
      <PageTitle note="سایت بی‌پاسخ پاک نمی‌شود؛ خودکار و با فاصله‌های بیشتر و بیشتر دوباره بررسی می‌شود.">سایت‌ها</PageTitle>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form
          className="flex min-w-60 grow gap-2 sm:max-w-md"
          onSubmit={(event) => {
            event.preventDefault();
            narrow(() => setAsked(text.trim()));
          }}
        >
          <label htmlFor="filter" className="sr-only">
            نام، نشانی یا برچسب سایت
          </label>
          <input id="filter" dir={text ? "auto" : "rtl"} className="field" placeholder="نام، نشانی یا برچسب" value={text} onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="btn min-h-11">
            پیدا کن
          </button>
        </form>
        {tag && (
          <button type="button" className="btn min-h-11" onClick={() => narrow(() => setTag(""))}>
            #{tag} <span className="ms-2 text-ink-2">برداشتن</span>
          </button>
        )}
      </div>

      <div role="group" aria-label="وضعیت" className="-mx-4 mb-2 flex overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => narrow(() => setStatus(value))}
            className={`min-h-11 whitespace-nowrap border-b-[3px] px-3 text-[0.95rem] ${status === value ? "border-firuze font-bold" : "border-transparent text-ink-2 hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && !data && <Failure error={error} />}
      {!data && !error && <p className="py-6 text-ink-2">در حال خواندن فهرست…</p>}
      {data && data.sites.length === 0 && (
        <p className="py-8 text-ink-2">با این شرط‌ها سایتی نیست. وضعیت دیگری را انتخاب کنید یا واژه‌ی کوتاه‌تری بنویسید.</p>
      )}
      {data && data.sites.length > 0 && (
        <>
          <p className="py-2 text-sm text-ink-2">{fa(data.total)} سایت</p>
          <ul>
            {data.sites.map((site) => (
              <SiteRow key={site.id} site={site} open={open === site.id} toggle={() => setOpen(open === site.id ? undefined : site.id)} onChange={refresh} />
            ))}
          </ul>
          {data.total > data.size && (
            <nav aria-label="صفحه‌ها" className="mt-6 flex items-center gap-3">
              <button type="button" className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>
                قبلی
              </button>
              <span className="text-sm">
                {fa(page + 1)} از {fa(Math.ceil(data.total / data.size))}
              </span>
              <button type="button" className="btn" disabled={(page + 1) * data.size >= data.total} onClick={() => setPage(page + 1)}>
                بعدی
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}

function SiteRow({ site, open, toggle, onChange }: { site: Site; open: boolean; toggle: () => void; onChange: () => void }) {
  const facts = [seconds(site.loadMs), site.checkedAt ? `بررسی ${ago(site.checkedAt)}` : ""].filter(Boolean).join("، ");
  return (
    <li className="border-t border-line first:border-t-0">
      <div className="grid gap-x-6 gap-y-1 py-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <a href={site.url} target="_blank" rel="noopener noreferrer" className="block truncate font-bold text-firuze-deep hover:underline">
            {site.title || <span className="ltr">{site.host}</span>}
          </a>
          {site.title && <span className="ltr block truncate text-[0.92rem] text-ink-2">{site.host}</span>}
        </div>
        <div className="min-w-0">
          <StatusMark site={site} />
          <p className="truncate text-sm text-ink-2" title={site.reason}>
            {[site.reason, facts].filter(Boolean).join("، ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CheckButton site={site} onChange={onChange} />
          <button type="button" className="btn" aria-expanded={open} onClick={toggle}>
            {open ? "بستن" : "جزئیات"}
          </button>
        </div>
      </div>
      {open && <Details site={site} onChange={onChange} />}
    </li>
  );
}

type Detail = {
  site: Site;
  pageCount: number;
  pages: { id: number; url: string; title: string }[];
  history: {
    id: number;
    status: SiteStatus;
    slow: boolean;
    incomplete: boolean;
    reason: string;
    loadMs: number | null;
    at: number;
    origin: string;
    attempts: { url: string; via: string; status: SiteStatus; reason: string; ms: number }[];
  }[];
};

const VIA: Record<string, string> = {
  dns: "دی‌ان‌اس",
  httpx: "دور سریع",
  "httpx-patient": "دور صبورانه",
  browser: "مرورگر",
  crawler: "خزنده",
};

function Details({ site, onChange }: { site: Site; onChange: () => void }) {
  const { data, refresh } = useEngine<Detail>(`/sites/${site.id}`, 5000);
  const changed = () => {
    refresh();
    onChange();
  };
  if (!data) return <p className="pb-5 text-ink-2">در حال خواندن…</p>;
  return (
    <div className="grid gap-5 rounded-md bg-sheet p-5 mb-4">
      {data.site.descr && <p className="max-w-[75ch]">{data.site.descr}</p>}
      <TagList tags={data.site.tags} url={site.url} onRemoved={changed} />
      <p className="text-sm text-ink-2">
        از {SOURCE_FA[data.site.source] ?? data.site.source}
        {data.site.foundOn && (
          <>
            ، در <span className="ltr">{data.site.foundOn}</span>
          </>
        )}
        . {data.pageCount ? `${fa(data.pageCount)} صفحه‌اش خوانده شده.` : "هنوز صفحه‌ای از آن خوانده نشده."}
      </p>
      <section>
        <h3 className="font-bold">تاریخچه‌ی بررسی</h3>
        {data.history.length === 0 && <p className="text-ink-2">هنوز بررسی نشده است.</p>}
        <ul>
          {data.history.map((check) => (
            <li key={check.id} className="border-t border-line py-2 first:border-t-0">
              <details>
                <summary>
                  {moment(check.at)}: <b>{STATUS_FA[check.status]}</b>، {check.reason}
                  {check.loadMs ? ` (${seconds(check.loadMs)})` : ""}
                </summary>
                <ul className="mt-2 grid gap-1 text-sm">
                  {check.attempts.map((attempt, index) => (
                    <li key={index} className="grid gap-x-3 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)]">
                      <span className="text-ink-2">{VIA[attempt.via] ?? attempt.via}</span>
                      <span className="ltr truncate" title={attempt.url}>
                        {attempt.url}
                      </span>
                      <span>{attempt.reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>
      {data.pages.length > 0 && (
        <details>
          <summary className="font-bold">صفحه‌های خوانده‌شده</summary>
          <ul className="mt-2 grid gap-1">
            {data.pages.map((page) => (
              <li key={page.id} className="truncate">
                <a href={page.url} target="_blank" rel="noopener noreferrer" className="text-firuze-deep hover:underline">
                  {page.title || page.url}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <WorkingButton site={data.site} onChange={changed} />
        <DeleteButton url={site.url} host={site.host} onDeleted={onChange} />
      </div>
    </div>
  );
}
