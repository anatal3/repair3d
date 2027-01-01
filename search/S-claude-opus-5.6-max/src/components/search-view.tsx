"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { JobPanel, JobLine } from "./job-panel";
import { Failure, useShell } from "./shell";
import { CheckButton, DeleteButton, PathLine, StatusMark, TagList, WorkingButton } from "./site-parts";
import { ago, api, fa, seconds, useEngine, type Job, type Page, type SearchResult, type SiteResult, type Status } from "@/lib/client";

export function SearchView({ term }: { term: string }) {
  return (
    <>
      <SearchBox key={term} term={term} />
      {term ? <Results key={`r-${term}`} term={term} /> : <Overview />}
    </>
  );
}

function SearchBox({ term }: { term: string }) {
  const router = useRouter();
  const { send, canRecord, status } = useShell();
  const [text, setText] = useState(term);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = text.trim();
    if (!next) return;
    // Storage answers at once. A new term also starts reading sites, when that is allowed.
    // Before the first status arrives we ask anyway: the engine itself refuses if it must.
    if (canRecord || !status) {
      const known = await api<SearchResult>(`/search?q=${encodeURIComponent(next)}`).catch(() => null);
      if (known && !known.found.pages && !known.job) await send("/jobs", { term: next });
    }
    router.push(`/?q=${encodeURIComponent(next)}`);
  };

  return (
    <form role="search" onSubmit={submit} className="flex items-stretch">
      <label htmlFor="q" className="sr-only">
        واژه‌ی جست‌وجو
      </label>
      <input
        id="q"
        dir={text ? "auto" : "rtl"}
        value={text}
        onChange={(event) => setText(event.target.value)}
        autoFocus={!term}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={200}
        enterKeyHint="search"
        placeholder="یک واژه، مثلاً pytorch"
        className="min-h-14 w-full min-w-0 rounded-r-md border-2 border-l-0 border-ink bg-sheet px-4 text-lg placeholder:text-slate"
      />
      <button type="submit" className="min-h-14 shrink-0 rounded-l-md bg-firuze px-6 text-lg font-bold text-white transition-colors hover:bg-firuze-deep active:bg-ink">
        جست‌وجو
      </button>
    </form>
  );
}

// ------------------------------------------------------------- with a term
function Results({ term }: { term: string }) {
  const { status } = useShell();
  const reading = status?.job?.term === term && status.job.state === "running";
  const { data, error, refresh } = useEngine<SearchResult>(`/search?q=${encodeURIComponent(term)}`, reading ? 2500 : 15000);

  if (error && !data) return <div className="mt-8"><Failure error={error} /></div>;
  if (!data) return <p className="mt-8 text-ink-2">در حال خواندن پایگاه…</p>;

  return (
    <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <aside className={`lg:order-last ${data.results.length ? "order-last" : ""}`}>
        <JobPanel term={term} job={data.job} found={data.found.sites} onChange={refresh} />
      </aside>
      <section aria-label="نتیجه‌ها" className="min-w-0">
        <Verdict data={data} />
        {data.results.map((site) => (
          <SiteBlock key={site.id} site={site} term={term} onChange={refresh} />
        ))}
        <SeenLinks links={data.seenLinks} term={term} />
        {data.unverifiedSites > 0 && (
          <p className="mt-8 border-t border-line pt-4 text-ink-2">
            نام یا برچسب {fa(data.unverifiedSites)} سایت دیگر هم به این واژه می‌خورد، ولی هنوز معلوم نیست باز می‌شوند یا نه.{" "}
            <a className="text-firuze-deep underline underline-offset-4" href={`/sites?q=${encodeURIComponent(term)}`}>
              دیدن در فهرست سایت‌ها
            </a>
          </p>
        )}
      </section>
    </div>
  );
}

/** The one sentence that must never overclaim. */
function Verdict({ data }: { data: SearchResult }) {
  const { pages, sites } = data.scanned;
  if (!pages) {
    return (
      <div className="pb-4">
        <h1 className="font-display text-3xl leading-[1.6]">هنوز صفحه‌ای خوانده نشده است</h1>
        <p className="text-ink-2">
          پس نمی‌شود گفت «{data.term}» جایی هست یا نیست. هر صفحه‌ای که خوانده شود همین‌جا دیده می‌شود.
        </p>
      </div>
    );
  }
  const { sites: hitSites, pages: hitPages, files } = data.found;
  if (!hitPages && !data.results.length) {
    return (
      <div className="pb-4">
        <h1 className="font-display text-3xl leading-[1.6]">در {fa(pages)} صفحه‌ی خوانده‌شده پیدا نشد</h1>
        <p className="max-w-[65ch] text-ink-2">
          این فقط درباره‌ی همین صفحه‌ها از {fa(sites)} سایت است؛ شاید «{data.term}» در صفحه‌هایی باشد که هنوز خوانده نشده‌اند.
          {data.hidden > 0 && ` ${fa(data.hidden)} صفحه هم آن را دارند، ولی سایتشان الان باز نمی‌شود.`}
        </p>
      </div>
    );
  }
  return (
    <div className="pb-4">
      <h1 className="font-display text-3xl leading-[1.6]">
        {hitPages
          ? `در ${fa(hitSites)} سایت و ${fa(hitPages)} صفحه پیدا شد`
          : files
            ? `${fa(files)} پرونده با این نام دیده شد`
            : "نام یا برچسب این سایت‌ها می‌خورد"}
      </h1>
      <p className="text-ink-2">
        از میان {fa(pages)} صفحه‌ی خوانده‌شده در {fa(sites)} سایت
        {hitPages > 0 && files > 0 && `؛ ${fa(files)} پرونده هم با این نام دیده شده`}
        {data.scattered && "؛ عبارت کامل نبود، این صفحه‌ها همه‌ی واژه‌هایش را جدا از هم دارند"}
        {data.hidden > 0 && `؛ ${fa(data.hidden)} صفحه‌ی دیگر در سایت‌هایی است که الان باز نمی‌شوند`}.
      </p>
    </div>
  );
}

function SiteBlock({ site, term, onChange }: { site: SiteResult; term: string; onChange: () => void }) {
  return (
    <article className="border-t border-line py-6">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-lg font-bold">{site.title || <span className="ltr">{site.host}</span>}</h2>
        <StatusMark site={site} />
      </header>
      {site.status === "unknown" && <p className="text-sm text-ink-2">{site.reason}</p>}
      {site.pages.length === 0 && (
        <div className="mt-2">
          <PathLine url={site.url} term={term} />
          {site.descr && <p className="mt-1 max-w-[70ch] text-ink-2">{site.descr}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a href={site.url} target="_blank" rel="noopener noreferrer" className="btn btn-main">
              باز کردن
            </a>
            <CheckButton site={site} />
            <WorkingButton site={site} onChange={onChange} />
            <DeleteButton url={site.url} host={site.host} onDeleted={onChange} />
          </div>
        </div>
      )}
      {site.pages.map((page) => (
        <PageRow key={page.id} page={page} site={site} term={term} onChange={onChange} />
      ))}
      {site.morePages > 0 && (
        <p className="mt-3 text-sm text-ink-2">{fa(site.morePages)} صفحه‌ی دیگر همین سایت هم این واژه را دارد.</p>
      )}
      <div className="mt-4">
        <TagList tags={site.tags} url={site.url} pageUrl={site.pages[0]?.url} onRemoved={onChange} />
      </div>
    </article>
  );
}

function PageRow({ page, site, term, onChange }: { page: Page; site: SiteResult; term: string; onChange: () => void }) {
  const target = page.section?.url ?? page.url;
  const facts = [
    page.kind === "file" ? "پرونده است؛ دانلود نشده و سالم‌بودنش آزمایش نشده" : "",
    page.depth ? `${fa(page.depth)} پیوند پایین‌تر از نقطه‌ی شروع` : "",
    seconds(page.loadMs),
    page.fetchedAt ? `خوانده‌شده ${ago(page.fetchedAt)}` : "",
  ].filter(Boolean);
  return (
    <div className="mt-4">
      <h3 className="font-bold leading-7">
        <a href={target} target="_blank" rel="noopener noreferrer" className="text-firuze-deep hover:underline">
          {page.title || page.url}
        </a>
      </h3>
      <PathLine url={target} term={term} />
      {page.section && (
        <p className="text-sm">
          بخش «{page.section.title}»{!page.section.url && <span className="text-ink-2">، که پیوند مستقیم ندارد</span>}
        </p>
      )}
      {page.snippet.length > 0 && (
        <p dir="auto" className="mt-1 max-w-[70ch]">
          {page.snippet.map((run, index) => (run.hit ? <mark key={index}>{run.t}</mark> : <span key={index}>{run.t}</span>))}
        </p>
      )}
      <p className="text-sm text-ink-2">{facts.join("، ")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <a href={target} target="_blank" rel="noopener noreferrer" className="btn btn-main">
          باز کردن
        </a>
        <CheckButton site={site} />
        <WorkingButton site={site} onChange={onChange} />
        <DeleteButton url={site.url} host={site.host} pageUrl={page.url} onDeleted={onChange} />
      </div>
    </div>
  );
}

function SeenLinks({ links, term }: { links: SearchResult["seenLinks"]; term: string }) {
  if (!links.length) return null;
  return (
    <details className="mt-2 border-t border-line pt-4">
      <summary className="font-bold">{fa(links.length)} پیوند با این واژه دیده شده که هنوز باز نشده‌اند</summary>
      <ul className="mt-3 grid gap-3">
        {links.map((link) => (
          <li key={link.url}>
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-firuze-deep hover:underline">
              {link.anchor || "بدون نام"}
            </a>
            <PathLine url={link.url} term={term} />
          </li>
        ))}
      </ul>
    </details>
  );
}

// ---------------------------------------------------------- without a term
function Overview() {
  const { status } = useShell();
  const { data } = useEngine<{ jobs: Job[] }>("/jobs", 5000);
  const tags = useEngine<{ tags: { name: string; n: number }[] }>("/tags").data?.tags;
  return (
    <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="grid min-w-0 content-start gap-10">
        {status && <Coverage status={status} />}
        <section>
          <h2 className="mb-2 text-lg font-bold">جست‌وجوهای پیشین</h2>
          {data?.jobs.length ? (
            <ul>{data.jobs.map((job) => <JobLine key={job.id} job={job} />)}</ul>
          ) : (
            <p className="max-w-[60ch] text-ink-2">
              هنوز چیزی جست‌وجو نشده است. هر واژه‌ای که بنویسید، اول در صفحه‌های خوانده‌شده گشته می‌شود و اگر نبود، سایت‌ها یکی‌یکی باز
              می‌شوند تا پیدا شود.
            </p>
          )}
        </section>
      </div>
      {tags && tags.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-bold">سایت‌ها با این برچسب‌ها</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {tags.slice(0, 36).map((tag) => (
              <li key={tag.name}>
                <a href={`/sites?tag=${encodeURIComponent(tag.name)}`} className="text-firuze-deep hover:underline">
                  #{tag.name}
                </a>{" "}
                <span className="text-sm text-ink-2">{fa(tag.n)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const PARTS = [
  ["working", "باز می‌شود", "bg-firuze"],
  ["unknown", "نامشخص", "bg-slate"],
  ["filtered", "فیلترشده", "bg-anar"],
  ["unreachable", "بی‌پاسخ", "bg-anar/35"],
] as const;

/** How much of the list has actually been looked at. An honest bar is mostly empty at first. */
function Coverage({ status }: { status: Status }) {
  const checked = status.sites - status.counts.unverified;
  return (
    <section>
      <p className="font-display text-3xl leading-[1.7] text-balance">
        از {fa(status.sites)} سایتی که می‌شناسیم، {checked ? `${fa(checked)} تا بررسی شده` : "هنوز هیچ‌کدام بررسی نشده"}
      </p>
      <div aria-hidden className="mt-3 flex h-4 overflow-hidden rounded-sm bg-line">
        {PARTS.map(([key, , colour]) =>
          status.counts[key] ? (
            <span key={key} className={colour} style={{ width: `${(100 * status.counts[key]) / status.sites}%`, minWidth: 4 }} />
          ) : null,
        )}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {PARTS.map(([key, label, colour]) => (
          <div key={key} className="flex items-center gap-2">
            <span aria-hidden className={`size-2.5 ${colour}`} />
            <dt>{label}</dt>
            <dd className="font-bold">{fa(status.counts[key])}</dd>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <dt>صفحه‌ی خوانده‌شده</dt>
          <dd className="font-bold">{fa(status.pages)}</dd>
        </div>
      </dl>
    </section>
  );
}
