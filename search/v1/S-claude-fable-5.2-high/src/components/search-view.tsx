"use client";

import Form from "next/form";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { STATUSES } from "@/db/schema";
import { fa, STATUS_LABEL } from "@/lib/format";
import type { SearchResult } from "@/lib/types";
import { JobPanel } from "./job-panel";
import { ResultGroup } from "./result-group";
import { useShared } from "./shell";
import { button } from "./ui";

export function SearchView({ term, initial }: { term: string; initial: SearchResult | null }) {
  const { overview, locked, act } = useShared();
  const [result, setResult] = useState(initial);
  const asked = useRef(false);
  const job = result?.job ?? null;
  const busy = job?.state === "running" || job?.state === "queued";

  const load = useCallback(async () => {
    try {
      const reply = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { cache: "no-store" });
      if (reply.ok) setResult(await reply.json());
    } catch {
      // keep showing what we have
    }
  }, [term]);

  const start = useCallback(async (limits?: Record<string, number>) => {
    if (await act("/api/jobs", "POST", { term, limits })) await load();
  }, [act, load, term]);

  // A term nobody has searched before goes straight to the deep search.
  useEffect(() => {
    if (!term || !result || job || locked || asked.current) return;
    asked.current = true;
    void start();
  }, [term, result, job, locked, start]);

  useEffect(() => {
    if (!term || !busy || locked) return;
    const every = setInterval(load, 1500);
    return () => clearInterval(every);
  }, [term, busy, locked, load]);

  return (
    <>
      <Form action="/" role="search" className={`mx-auto flex max-w-3xl gap-2 ${term ? "" : "mt-[8vh]"}`}>
        <label className="sr-only" htmlFor="q">واژهٔ جستجو</label>
        <input id="q" name="q" type="search" defaultValue={term} autoFocus={!term} required maxLength={200} dir="auto" autoComplete="off" spellCheck={false}
          placeholder="مثلاً pytorch" className="min-h-14 min-w-0 flex-1 border-2 border-lapis bg-pane px-4 text-xl placeholder-shown:[direction:rtl] placeholder:text-soft/70 dark:border-soft" />
        <button className={`${button("solid")} min-h-14 px-7 text-lg`}>جستجو</button>
      </Form>

      {!term && (
        <section className="mx-auto mt-10 max-w-3xl">
          <h2 className="mb-3 text-soft">
            {overview.pages ? `${fa(overview.pages)} صفحه نمایه شده است. وضعیت سایت‌های پایگاه:` : "هنوز صفحه‌ای نمایه نشده است. وضعیت سایت‌های پایگاه:"}
          </h2>
          <ul className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-5">
            {STATUSES.map((status) => (
              <li key={status} className="last:col-span-2 sm:last:col-span-1">
                <Link href={`/sites?status=${status}`} className="block h-full bg-pane px-4 py-3 hover:bg-paper">
                  <span className="block text-2xl font-semibold">{fa(overview.counts[status])}</span>
                  <span className="text-soft">{STATUS_LABEL[status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {term && result && (
        <div className="mt-8 grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <Answer result={result} busy={busy && !locked} />
          <section className="order-last min-w-0 lg:order-none lg:col-start-1">
            {result.groups.length > 0 && (
              <ul className="border-t border-line">
                {result.groups.map((group) => <ResultGroup key={group.id} group={group} reload={load} />)}
              </ul>
            )}
            <Leftovers result={result} />
          </section>
          <JobPanel key={job?.id ?? 0} job={job} start={start} reload={load} />
        </div>
      )}
      {term && !result && <p className="mt-10 text-center">این عبارت حرف یا عددی برای جستجو ندارد.</p>}
    </>
  );
}

/** One honest sentence: where it was found, or how much was looked at. */
function Answer({ result, busy }: { result: SearchResult; busy: boolean }) {
  const found = result.groups.filter((g) => g.pages.some((p) => p.kind !== "link")).length;
  const scope = `در ${fa(result.scanned)} صفحهٔ پویش‌شده از ${fa(result.scannedSites)} سایت`;
  return (
    <div>
      <h1 className="font-display text-3xl leading-snug">
        <bdi>{result.term}</bdi>{" "}
        {found ? `در ${fa(result.total)} صفحه از ${fa(found)} سایت پیدا شد` : result.scanned ? "در صفحه‌های پویش‌شده پیدا نشد" : "هنوز جایی جستجو نشده است"}
      </h1>
      <p className="mt-1 text-soft">
        {result.scanned
          ? found
            ? `${scope} گشتیم.`
            : `${scope} نبود. دربارهٔ صفحه‌هایی که باز نشده‌اند چیزی نمی‌دانیم.`
          : "هیچ صفحه‌ای نمایه نشده است، پس نمی‌توان گفت کجا هست یا نیست."}
        {busy && " کاوش ادامه دارد و نتیجه‌ها همین‌جا اضافه می‌شوند."}
        {result.named > 0 && ` در ${fa(result.named)} صفحه هم فقط نام یک پیوند است.`}
        {result.truncated > 0 && ` ${fa(result.truncated)} صفحه آن‌قدر بزرگ بود که فقط بخشی از آن خوانده شد.`}
        {result.hidden > 0 && ` ${fa(result.hidden)} صفحهٔ دیگر در سایت‌هایی است که اکنون باز نمی‌شوند.`}
      </p>
    </div>
  );
}

function Leftovers({ result }: { result: SearchResult }) {
  return (
    <>
      {result.pending.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold">نامش در این پیوندها آمده، ولی خود صفحه هنوز باز نشده</h2>
          <ul className="mt-2 space-y-1">
            {result.pending.map((link) => (
              <li key={link.url} className="min-w-0">
                <a href={link.url} target="_blank" rel="noreferrer noopener" className="latin block truncate underline underline-offset-4">{link.url}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.unverified > 0 && (
        <p className="mt-8">
          نام یا برچسب {fa(result.unverified)} سایت بررسی‌نشده هم با این واژه جور است.{" "}
          <Link className="underline underline-offset-4" href={`/sites?status=unverified&q=${encodeURIComponent(result.term)}`}>دیدن آن‌ها</Link>
        </p>
      )}
    </>
  );
}
