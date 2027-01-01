"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { usePolled } from "@/lib/client";
import { STATUS, ago, fa, loadTime, shortUrl, sourceName } from "@/lib/format";
import type { ManualCheck, Site, SiteDetail, SiteStatus, SitesAnswer } from "@/lib/types";
import { Actions } from "./result";
import { useEngine } from "./shell";
import { Button, LoadTime, Notice, PageTitle, Skeleton, StatusMark, Tags } from "./ui";

const ORDER: SiteStatus[] = ["working", "unknown", "unreachable", "filtered", "unverified"];

export function SitesView({ q, status, tag, page }: { q: string; status: string; tag: string; page: number }) {
  const { status: engine } = useEngine();
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(q);
  const { data, error, refresh } = usePolled<SitesAnswer>("/sites", { q, status, tag, page }, 4000);

  const go = (changes: Record<string, string | number>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ q, status, tag, page: 1, ...changes })) {
      if (value && !(key === "page" && value === 1)) next.set(key, String(value));
    }
    router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: "page" in changes });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    go({ q: text.trim() });
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <>
      <PageTitle title="سایت‌ها">
        هر سایت با نتیجهٔ آخرین بررسی. سایتی که پاسخ نداده حذف نمی‌شود و باز هم خودکار بررسی می‌شود.
      </PageTitle>

      <div role="group" aria-label="وضعیت" className="flex flex-wrap gap-2">
        <Filter on={!status} onClick={() => go({ status: "" })} label="همه" />
        {ORDER.map((name) => (
          <Filter key={name} on={status === name} onClick={() => go({ status: name })} label={STATUS[name]} count={engine?.counts[name]} />
        ))}
      </div>

      <form onSubmit={submit} role="search" className="mt-4 flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">نام یا نشانی سایت</span>
          <input
            type="search"
            dir={text ? "auto" : "rtl"}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="نام یا نشانی سایت"
            className="min-h-11 w-full rounded-lg border border-line bg-card px-3"
          />
        </label>
        <Button type="submit">نمایش</Button>
      </form>

      {tag ? (
        <p className="mt-4">
          فقط برچسب <bdi className="font-semibold">#{tag}</bdi>{" "}
          <Button small look="quiet" onClick={() => go({ tag: "" })}>
            برداشتن
          </Button>
        </p>
      ) : data?.tags.length ? (
        <details className="mt-4">
          <summary className="w-fit text-lapis">برچسب‌های پرکاربرد</summary>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {data.tags.map((item) => (
              <li key={item.tag}>
                <button type="button" onClick={() => go({ tag: item.tag })} className="text-lapis hover:underline">
                  <bdi>#{item.tag}</bdi> <span className="text-soft">{fa(item.n)}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-6">
        {error && !data ? <Notice tone="bad">{error.message}</Notice> : null}
        {!data && !error ? <Skeleton /> : null}
        {data && !data.total ? <Notice>سایتی با این شرط‌ها در پایگاه نیست.</Notice> : null}
        {data?.total ? (
          <>
            <p className="mb-3 text-sm text-soft">{fa(data.total)} سایت</p>
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
              {data.rows.map((site) => (
                <Row key={site.id} site={site} manual={data.manual[site.id]} onDone={() => void refresh()} />
              ))}
            </ul>
            <nav aria-label="صفحه‌ها" className="mt-4 flex items-center justify-between">
              <Button small disabled={page <= 1} onClick={() => go({ page: page - 1 })}>
                قبلی
              </Button>
              <span className="text-sm text-soft">
                صفحهٔ {fa(page)} از {fa(pages)}
              </span>
              <Button small disabled={page >= pages} onClick={() => go({ page: page + 1 })}>
                بعدی
              </Button>
            </nav>
          </>
        ) : null}
      </div>
    </>
  );
}

function Filter({ on, label, count, onClick }: { on: boolean; label: string; count?: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-10 rounded-lg px-3 text-sm ${on ? "bg-ink text-white" : "border border-line bg-card hover:border-ink/40"}`}
    >
      {label}
      {count !== undefined ? <span className={`ms-2 tabular-nums ${on ? "text-white/80" : "text-soft"}`}>{fa(count)}</span> : null}
    </button>
  );
}

function Row({ site, manual, onDone }: { site: Site; manual?: ManualCheck; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <a href={site.url} target="_blank" rel="noreferrer noopener" className="url font-semibold text-lapis hover:underline">
          {site.host}
        </a>
        <StatusMark {...site} />
        <Button small look="quiet" className="ms-auto" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "بستن" : "جزئیات"}
        </Button>
      </div>
      {site.title || site.note ? (
        <p dir="auto" className="line-clamp-2 max-w-[75ch] text-sm">
          {site.title || site.note}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-x-4 text-sm text-soft">
        {site.last_check ? <span>آخرین بررسی: {ago(site.last_check)}</span> : null}
        {!site.last_check && site.stage === 1 ? <span>در تلاش سریع پاسخ نداد؛ بررسی کامل در نوبت است</span> : null}
        {!site.last_check && site.stage !== 1 ? <span>هنوز بررسی نشده</span> : null}
        <LoadTime ms={site.load_ms} />
        {site.reason ? <span>{site.reason}</span> : null}
      </p>
      <Tags tags={site.tags} />
      {open ? (
        <>
          <Actions url={site.url} host={site.host} tags={site.tags} siteId={site.id} status={site.status} manual={manual} whole onDone={onDone} />
          <Details id={site.id} />
        </>
      ) : null}
    </li>
  );
}

function Details({ id }: { id: number }) {
  const { data, error } = usePolled<SiteDetail>(`/sites/${id}`, {}, 5000);
  if (error && !data) return <p className="mt-3 text-sm text-bad">{error.message}</p>;
  if (!data) return <p className="mt-3 text-sm text-soft">در حال خواندن…</p>;
  const latest = data.history[0]?.detail;
  return (
    <div className="mt-5 space-y-5 text-sm">
      <p className="text-soft">
        منبع: {data.site.sources.split(",").map(sourceName).join("، ")}
        {data.site.last_ok ? `. آخرین بار که باز شد: ${ago(data.site.last_ok)}` : ""}
        {data.site.next_check > 0 ? `. بررسی بعدی: ${new Date(data.site.next_check * 1000).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })}` : ""}
      </p>
      <section>
        <h3 className="font-semibold">سابقهٔ بررسی</h3>
        {data.history.length ? (
          <ul className="mt-1 divide-y divide-line">
            {data.history.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                <StatusMark {...item} />
                <span className="text-soft">{ago(item.at)}</span>
                {item.load_ms !== null ? <span className="text-soft">{loadTime(item.load_ms)}</span> : null}
                <span>{item.reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">هنوز بررسی نشده است.</p>
        )}
      </section>
      {latest?.tries?.length ? (
        <details>
          <summary className="w-fit text-lapis">همهٔ تلاش‌های آخرین بررسی کامل</summary>
          <ul className="mt-1 space-y-1">
            {latest.tries.map((item, index) => (
              <li key={index} className="flex flex-wrap gap-x-3">
                <span className="url text-soft">{item.url}</span>
                <span>{item.http ? `HTTP ${item.http}` : ""}</span>
                <span>{item.result}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {data.pages.length ? (
        <section>
          <h3 className="font-semibold">صفحه‌های خوانده‌شده</h3>
          <ul className="mt-1">
            {data.pages.slice(0, 15).map((page) => (
              <li key={page.id} className="flex flex-wrap gap-x-3">
                <a href={`/saved/${page.id}`} className="text-lapis hover:underline">
                  {page.title || shortUrl(page.url)}
                </a>
                <span className="text-soft">
                  لایهٔ {fa(page.depth)}، {fa(page.words)} واژه
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
