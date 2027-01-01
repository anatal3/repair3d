"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { EngineError, postJson, useEngine } from "@/lib/client";
import { ago, num } from "@/lib/format";
import type { Job, SearchAnswer } from "@/lib/types";
import { JobPanel, jobSummary } from "./job-panel";
import { ResultItem } from "./result-item";
import { useStatus } from "./status-provider";

function SearchForm({ term }: { term: string }) {
  const router = useRouter();
  const [value, setValue] = useState(term);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = value.trim();
    if (next) router.push(`/?q=${encodeURIComponent(next)}`);
  };
  return (
    <section className="on-wall bg-wall px-5 pt-6 pb-9">
      <form onSubmit={submit} role="search" className="mx-auto flex max-w-3xl gap-2 rounded-2xl bg-surface p-2">
        <label className="flex min-w-0 flex-1 items-center gap-3 ps-3">
          <Search className="size-5 shrink-0 text-muted" aria-hidden />
          <span className="sr-only">عبارت جست‌وجو</span>
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="مثلاً pytorch"
            dir={value ? "auto" : "rtl"}
            autoFocus={!term}
            autoComplete="off"
            spellCheck={false}
            className="h-12 w-full min-w-0 bg-transparent text-right text-lg text-ink outline-none placeholder:text-muted"
          />
        </label>
        <button className="btn btn-main min-h-12 rounded-xl px-6 text-base" disabled={!value.trim()}>
          جست‌وجو
        </button>
      </form>
    </section>
  );
}

function History() {
  const { data } = useEngine<{ jobs: Job[] }>("/jobs");
  const { status } = useStatus();
  const counts = status?.counts;
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;
  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      {counts && (
        <p className="text-muted">
          {num(total)} سایت در پایگاه هست.{" "}
          {counts.working === 0 && status.pages === 0
            ? "هنوز هیچ‌کدام بررسی نشده است."
            : `تا الان ${num(counts.working)} تا سالم بوده و متن ${num(status.pages)} صفحه خوانده شده است.`}
        </p>
      )}
      {data && data.jobs.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold">جست‌وجوهای قبلی</h2>
          <ul className="mt-2 divide-y divide-line">
            {data.jobs.map((job) => (
              <li key={job.id}>
                <Link
                  href={`/?q=${encodeURIComponent(job.term)}`}
                  className="flex flex-wrap items-baseline gap-x-4 py-3 hover:text-accent"
                >
                  <span className="font-medium" dir="auto">
                    {job.term}
                  </span>
                  <span className="text-sm text-muted">
                    {jobSummary(job)} · {ago(job.updated_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function Outcome({ answer, active }: { answer: SearchAnswer; active: boolean }) {
  const { pages, sites } = answer.coverage;
  const scanned = `${num(pages)} صفحه از ${num(sites)} سایت`;
  if (answer.results.length > 0) {
    const pageHits = answer.results.filter((r) => r.kind === "page").length;
    return (
      <p className="text-sm text-muted">
        در {num(answer.sites_found)} سایت پیدا شد
        {pageHits > 0 && <>، در {num(pageHits)} صفحه</>}. تا الان {scanned} خوانده شده است.
      </p>
    );
  }
  if (pages === 0) {
    return (
      <div className="panel p-6">
        <p className="font-bold">{active ? "جست‌وجو تازه شروع شده است." : "هنوز هیچ صفحه‌ای خوانده نشده است."}</p>
        <p className="mt-1 text-muted">
          {active
            ? "نتیجه‌ها همین‌جا یکی‌یکی اضافه می‌شوند."
            : "پس هنوز نمی‌شود گفت این عبارت در سایتی هست یا نیست."}
        </p>
      </div>
    );
  }
  return (
    <div className="panel p-6">
      <p className="font-bold">
        «{answer.term}» در {scanned} که تا الان خوانده شده پیدا نشد.
      </p>
      <p className="mt-1 text-muted">
        {active ? "جست‌وجو هنوز ادامه دارد." : "سایت‌ها و صفحه‌های دیگر هنوز خوانده نشده‌اند و شاید آن‌جا باشد."}
      </p>
    </div>
  );
}

export function SearchView({ term }: { term: string }) {
  const { status, recording } = useStatus();
  const [active, setActive] = useState(true);
  const [failure, setFailure] = useState("");
  const asked = useRef(false);
  const { data, error, loading, refresh } = useEngine<SearchAnswer>(
    term ? `/search?q=${encodeURIComponent(term)}` : null,
    active ? 2500 : 0,
  );
  const job = data?.job ?? null;
  const running = job?.state === "running" || job?.state === "queued";
  const waitingForGuard = status?.guard.state === "checking" || !status;

  useEffect(() => {
    // A new term starts its deep search by itself, exactly once.
    if (!term || !data || job || !recording || asked.current) return;
    asked.current = true;
    postJson("/jobs", { term })
      .then(refresh)
      .catch((cause) => setFailure(cause instanceof EngineError ? cause.message : "جست‌وجو شروع نشد."));
  }, [term, data, job, recording, refresh]);

  useEffect(() => {
    // Poll while something can still change; stop when the search is settled.
    if (!data) return;
    const next = running || (!job && (recording || waitingForGuard));
    const timer = setTimeout(() => setActive(next), 0);
    return () => clearTimeout(timer);
  }, [data, running, job, recording, waitingForGuard]);

  if (!term) {
    return (
      <>
        <SearchForm term="" />
        <History />
      </>
    );
  }
  return (
    <>
      <SearchForm term={term} />
      <main className="mx-auto grid max-w-6xl gap-x-10 gap-y-6 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <aside className="lg:order-2">
          <JobPanel
            job={job}
            recording={recording}
            onChange={() => {
              setActive(true);
              void refresh();
            }}
          />
          {failure && (
            <p className="mt-3 text-sm text-bad" role="alert">
              {failure}
            </p>
          )}
          {data && data.unverified_matches > 0 && (
            <p className="mt-4 text-sm text-muted">
              نام یا توضیح {num(data.unverified_matches)} سایت دیگر هم با این عبارت می‌خواند، اما هنوز بررسی نشده‌اند.{" "}
              <Link
                className="font-medium text-accent underline underline-offset-4"
                href={`/sites?status=unverified&q=${encodeURIComponent(term)}`}
              >
                دیدن این سایت‌ها
              </Link>
            </p>
          )}
        </aside>
        <div className="min-w-0">
          {loading && <p className="text-muted">در حال جست‌وجو…</p>}
          {error && !data && (
            <p className="text-bad" role="alert">
              {error.message}
            </p>
          )}
          {data && (
            <>
              <div aria-live="polite">
                <Outcome answer={data} active={Boolean(running)} />
              </div>
              <ol className="mt-2 divide-y divide-line">
                {data.results.map((result) => (
                  <ResultItem
                    key={`${result.kind}-${result.page_id ?? result.site_id}`}
                    result={result}
                    recording={recording}
                    onChange={refresh}
                  />
                ))}
              </ol>
            </>
          )}
        </div>
      </main>
    </>
  );
}
