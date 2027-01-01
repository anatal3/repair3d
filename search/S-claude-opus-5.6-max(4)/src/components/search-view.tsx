"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { EngineError, post, usePolled } from "@/lib/client";
import { ago, fa, shortUrl, sourceName } from "@/lib/format";
import type { ManualCheck, PageResult, SearchAnswer, SearchState, SearchStats, Site } from "@/lib/types";
import { Progress } from "./progress";
import { Actions, ResultGroup, SiteCard } from "./result";
import { useEngine } from "./shell";
import { Button, Notice, Skeleton, StatusMark, Tags } from "./ui";

export function SearchView({ q, tag }: { q: string; tag: string }) {
  const { status, active, refresh: refreshStatus } = useEngine();
  const router = useRouter();
  const [text, setText] = useState(q);
  const [problem, setProblem] = useState("");
  const running = status?.search?.state === "running";
  const { data, error, refresh } = usePolled<SearchAnswer>(q || tag ? "/search" : null, { q, tag }, running ? 1500 : 5000);
  const started = useRef("");

  const start = async () => {
    setProblem("");
    try {
      await post("/search", { term: q });
      await Promise.all([refresh(), refreshStatus()]);
    } catch (failure) {
      setProblem(failure instanceof EngineError ? failure.message : "جست‌وجو شروع نشد");
    }
  };

  // A term that was never searched deeply starts by itself; a known one answers from disk.
  const answered = data && data.term === q.trim();
  const fresh = !!answered && !data.live && !data.last;
  useEffect(() => {
    if (q && active && fresh && started.current !== q) {
      started.current = q;
      void start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, active, fresh]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const term = text.trim();
    if (term) router.push(`/?q=${encodeURIComponent(term)}`);
  };

  const groups = useMemo(() => groupBySite(data?.results ?? []), [data]);
  const search = data?.live ?? data?.last ?? null;

  return (
    <>
      <form role="search" onSubmit={submit} className="flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">واژهٔ جست‌وجو</span>
          <input
            type="search"
            name="q"
            dir={text ? "auto" : "rtl"}
            autoFocus={!q && !tag}
            autoComplete="off"
            enterKeyHint="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="واژه را بنویسید، مثلاً pytorch"
            className="min-h-14 w-full rounded-xl border-2 border-ink/70 bg-card px-4 text-lg focus:border-lapis focus:outline-none"
          />
        </label>
        <Button type="submit" look="primary" className="min-h-14 rounded-xl sm:px-8">
          بگرد
        </Button>
      </form>

      {!q && !tag ? <Home /> : null}

      {q || tag ? (
        <div className="mt-6 space-y-6">
          {tag && !q ? (
            <p>
              صفحه‌ها و سایت‌های دارای برچسب <bdi className="font-semibold">#{tag}</bdi>
            </p>
          ) : null}
          {problem ? <Notice tone="bad">{problem}</Notice> : null}
          {error && !data ? <Notice tone="bad">{error.message}</Notice> : null}
          {search && q ? <Progress search={search} onChange={() => void refresh()} /> : null}
          {!data && !error ? <Skeleton /> : null}

          {data ? (
            <>
              {groups.length ? (
                <section aria-label="نتیجه‌ها">
                  <h2 className="mb-3 font-bold">
                    {fa(data.results.length)} صفحه در {fa(groups.length)} سایت
                  </h2>
                  <ul className="space-y-4">
                    {groups.map((rows) => (
                      <ResultGroup key={rows[0].site_id} rows={rows} manual={data.manual[rows[0].site_id]} onDone={() => void refresh()} />
                    ))}
                  </ul>
                </section>
              ) : (
                <NotFound data={data} running={search?.state === "running"} active={active} />
              )}
              {data.unread.length ? (
                <section aria-label="خوانده‌نشده‌ها">
                  <h2 className="mb-1 font-bold">شاید اینجا باشد، ولی خوانده نشد</h2>
                  <p className="mb-3 text-sm text-soft">واژه در نام یا متن پیوند این صفحه‌ها هست. خودتان بازشان کنید تا مطمئن شوید.</p>
                  <ul className="divide-y divide-line rounded-xl border border-line bg-card px-4 sm:px-5">
                    {data.unread.map((row) => (
                      <li key={row.url} className="py-4">
                        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <a href={row.url} target="_blank" rel="noreferrer noopener" className="url font-semibold text-lapis hover:underline">
                            {shortUrl(row.url)}
                          </a>
                          <StatusMark status={row.status} />
                        </p>
                        <p className="text-sm text-soft">{row.reason}</p>
                        <Actions
                          url={row.url}
                          host={row.host}
                          tags={row.tags}
                          siteId={row.site_id}
                          status="working"
                          manual={data.manual[row.site_id]}
                          onDone={() => void refresh()}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {data.sites.length ? (
                <section aria-label="سایت‌های مرتبط">
                  <h2 className="mb-1 font-bold">سایت‌هایی با این نام یا برچسب</h2>
                  <p className="mb-3 text-sm text-soft">خود واژه هنوز در صفحه‌های خوانده‌شدهٔ این سایت‌ها دیده نشده است.</p>
                  <ul className="space-y-4">
                    {data.sites.slice(0, 20).map((site) => (
                      <SiteCard key={site.id} site={site} manual={data.manual[site.id]} onDone={() => void refresh()} />
                    ))}
                  </ul>
                </section>
              ) : null}
              <Candidates sites={data.candidates} active={active} manual={data.manual} onDone={() => void refresh()} />
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function groupBySite(rows: PageResult[]): PageResult[][] {
  const groups = new Map<number, PageResult[]>();
  for (const row of rows) groups.set(row.site_id, [...(groups.get(row.site_id) ?? []), row]);
  return [...groups.values()];
}

function NotFound({ data, running, active }: { data: SearchAnswer; running?: boolean; active: boolean }) {
  if (!data.scanned) {
    return (
      <Notice>
        هنوز هیچ صفحه‌ای خوانده نشده است، پس دربارهٔ این واژه چیزی نمی‌دانیم.
        {active ? "" : " خواندن صفحه‌ها فقط هنگام قطعی اینترنت بین‌الملل انجام می‌شود."}
      </Notice>
    );
  }
  return (
    <Notice>
      در {fa(data.scanned)} صفحه‌ای که تا حالا از {fa(data.scanned_sites)} سایت خوانده شده پیدا نشد.
      {running ? " جست‌وجو ادامه دارد." : " شاید در صفحه‌هایی باشد که هنوز خوانده نشده‌اند."}
    </Notice>
  );
}

function Candidates({
  sites,
  active,
  manual,
  onDone,
}: {
  sites: Site[];
  active: boolean;
  manual: Record<string, ManualCheck>;
  onDone: () => void;
}) {
  if (!sites.length) return null;
  return (
    <details className="rounded-xl border border-line bg-card p-4 sm:p-5" open={!active}>
      <summary className="font-bold">
        {fa(sites.length)} سایت با این نام یا برچسب که هنوز بررسی نشده
      </summary>
      <p className="mt-1 text-sm text-soft">
        از پایگاه اولیه آمده‌اند و معلوم نیست در قطعی باز شوند. {active ? "در همین جست‌وجو بررسی می‌شوند." : "در زمان قطعی خودکار بررسی می‌شوند."}
      </p>
      <ul className="mt-3 divide-y divide-line">
        {sites.map((site) => (
          <li key={site.id} className="py-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <a href={site.url} target="_blank" rel="noreferrer noopener" className="url font-semibold text-lapis hover:underline">
                {site.host}
              </a>
              <span className="text-sm text-soft">
                منبع: <bdi>{site.sources.split(",").map(sourceName).join("، ")}</bdi>
              </span>
            </div>
            {site.note ? <p dir="auto" className="line-clamp-2 text-right text-sm">{site.note}</p> : null}
            <Tags tags={site.tags} />
            <Actions url={site.url} host={site.host} tags={site.tags} siteId={site.id} status={site.status} manual={manual[site.id]} whole onDone={onDone} />
          </li>
        ))}
      </ul>
    </details>
  );
}

type Past = { id: number; term: string; state: SearchState; stats: SearchStats; updated_at: number };

function Home() {
  const { status } = useEngine();
  const { data: past } = usePolled<Past[]>("/searches", {}, 15_000);
  if (!status) return <div className="mt-8"><Skeleton rows={2} /></div>;
  const { counts } = status;
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return (
    <div className="mt-8 grid gap-10 md:grid-cols-[3fr_2fr]">
      <section>
        <h1 className="text-xl font-bold leading-relaxed">چه سایت‌هایی واقعاً باز می‌شوند؟</h1>
        <p className="mt-1 max-w-[62ch] text-soft">
          واژه را که بنویسید، اول در صفحه‌های خوانده‌شده می‌گردد، بعد از برتینا می‌پرسد و سپس پیوندهای هر سایت را
          دنبال می‌کند تا به خود صفحه برسد.
        </p>
        <dl className="mt-6 divide-y divide-line border-y border-line">
          {(
            [
              ["کار می‌کند", counts.working, "working"],
              ["نامشخص", counts.unknown, "unknown"],
              ["پاسخ نمی‌دهد", counts.unreachable, "unreachable"],
              ["فیلتر", counts.filtered, "filtered"],
              ["بررسی‌نشده", counts.unverified, "unverified"],
            ] as const
          ).map(([label, value, key]) => (
            <div key={key} className="flex items-baseline justify-between py-2.5">
              <dt>
                <Link href={`/sites?status=${key}`} className="hover:text-lapis hover:underline">
                  {label}
                </Link>
              </dt>
              <dd className="font-semibold tabular-nums">{fa(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-soft">
          {fa(total)} سایت در پایگاه، {fa(status.pages)} صفحهٔ خوانده‌شده
          {status.activity ? `. ${status.activity}` : ""}
        </p>
      </section>
      <section>
        <h2 className="font-bold">جست‌وجوهای قبلی</h2>
        {past?.length ? (
          <ul className="mt-2 divide-y divide-line">
            {past.map((item) => (
              <li key={item.id} className="py-2.5">
                <Link href={`/?q=${encodeURIComponent(item.term)}`} className="font-medium text-lapis hover:underline">
                  <bdi>{item.term}</bdi>
                </Link>
                <p className="text-sm text-soft">
                  {item.stats.found_hosts?.length
                    ? `در ${fa(item.stats.found_hosts.length)} سایت پیدا شد`
                    : `در ${fa(item.stats.pages ?? 0)} صفحه پیدا نشد`}
                  ، {ago(item.updated_at)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-soft">هنوز جست‌وجویی انجام نشده است.</p>
        )}
      </section>
    </div>
  );
}
