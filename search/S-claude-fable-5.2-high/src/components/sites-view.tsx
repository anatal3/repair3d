"use client";

import Form from "next/form";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { STATUSES } from "@/db/schema";
import { clock, fa, seconds, STATUS_LABEL } from "@/lib/format";
import type { Check, SiteList, SiteRow, SourceRow } from "@/lib/types";
import { useShared } from "./shell";
import { Ago, Button, StatusTag, button, field, tagText } from "./ui";

const FROM: Record<string, string> = {
  user: "خودتان", bertina: "برتینا", link: "پیوند صفحه‌ها", mirava: "فهرست Mirava", "awesome-iran": "فهرست awesome-iran",
  bootmortis: "فهرست bootmortis", chocolate4u: "فهرست chocolate4u",
  chabokan: "صفحهٔ چابکان", "9craft": "ناین‌کرفت", search: "جستجوگر افزودهٔ شما",
};
const VIA: Record<string, string> = { engine: "بررسی کامل", quick: "بررسی سریع", crawl: "هنگام خزش" };

interface Props {
  status: string;
  query: string;
  initial: SiteList;
  sources: SourceRow[];
}

export function SitesView({ status, query, initial, sources }: Props) {
  const { overview } = useShared();
  const [list, setList] = useState(initial);
  const [page, setPage] = useState(0);

  const load = useCallback(async (to: number) => {
    try {
      const reply = await fetch(`/api/sites?${new URLSearchParams({ status, q: query, page: String(to) })}`, { cache: "no-store" });
      if (reply.ok) setList(await reply.json());
    } catch {
      // keep the current rows
    }
  }, [status, query]);

  const working = list.checking.length > 0;
  useEffect(() => {
    const every = setInterval(() => load(page), working ? 2000 : 8000);
    return () => clearInterval(every);
  }, [load, page, working]);

  const go = (to: number) => {
    setPage(to);
    void load(to);
  };
  const total = STATUSES.reduce((sum, s) => sum + overview.counts[s], 0);
  const last = Math.max(0, Math.ceil(list.total / list.size) - 1);
  const filters: [string, string, number | null][] = [
    ["", "همه", total],
    ...STATUSES.map((s): [string, string, number] => [s, STATUS_LABEL[s], overview.counts[s]]),
    ["user", "افزودهٔ شما", null],
  ];

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="min-w-0">
        <h1 className="font-display text-3xl">سایت‌ها</h1>
        <nav className="mt-4 flex flex-wrap gap-x-1 gap-y-1" aria-label="وضعیت">
          {filters.map(([key, label, n]) => (
            <Link key={key} href={`/sites?${new URLSearchParams({ ...(key && { status: key }), ...(query && { q: query }) })}`} aria-current={status === key ? "page" : undefined}
              className={`px-3 py-1.5 ${status === key ? "bg-lapis text-white" : "border border-line bg-pane hover:border-ink"}`}>
              {label}{n !== null && <span className="ms-1.5 text-sm opacity-80">{fa(n)}</span>}
            </Link>
          ))}
        </nav>
        <Form action="/sites" className="mt-3 flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={query} dir="auto" aria-label="نام یا نشانی سایت" placeholder="بخشی از نام یا نشانی" className={field} />
          <button className={button()}>پیدا کن</button>
        </Form>

        {list.rows.length === 0
          ? <p className="mt-8 text-soft">سایتی با این شرط در پایگاه نیست.</p>
          : (
            <ul className="mt-5 border-t border-line">
              {list.rows.map((site) => <Row key={site.id} site={site} checking={list.checking.includes(site.id)} reload={() => load(page)} />)}
            </ul>
          )}
        {last > 0 && (
          <div className="mt-5 flex items-center gap-3">
            <Button disabled={page === 0} onClick={() => go(page - 1)}>قبلی</Button>
            <span>برگهٔ {fa(page + 1)} از {fa(last + 1)}</span>
            <Button disabled={page >= last} onClick={() => go(page + 1)}>بعدی</Button>
          </div>
        )}
      </section>
      <aside className="space-y-8">
        <Add reload={() => load(page)} />
        <Sources initial={sources} />
      </aside>
    </div>
  );
}

function Row({ site, checking, reload }: { site: SiteRow; checking: boolean; reload: () => Promise<void> }) {
  const { locked, act } = useShared();
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [sure, setSure] = useState(false);
  const manual = site.flags.includes("manual");
  const send = async (action: string) => {
    if (await act(`/api/sites/${site.id}`, "PATCH", { action })) await reload();
  };
  const history = async () => {
    if (checks) return setChecks(null);
    const reply = await fetch(`/api/sites/${site.id}`, { cache: "no-store" });
    if (reply.ok) setChecks(await reply.json());
  };
  return (
    <li className="border-b border-line py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <a href={site.url || `https://${site.host}/`} target="_blank" rel="noreferrer noopener" className="latin font-semibold underline-offset-4 hover:underline">{site.host}</a>
        <StatusTag status={site.status} flags={site.flags} />
        {checking && <span className="text-sm text-glass">در حال بررسی…</span>}
        {site.title && <span className="min-w-0 truncate text-soft"><bdi>{site.title}</bdi></span>}
      </div>
      <p className="text-sm text-soft">
        {site.checkedAt
          ? <>{site.reason}{site.loadMs !== null && `، ${seconds(site.loadMs)}`}، <Ago at={site.checkedAt} />{site.nextCheckAt && site.status !== "working" && <>، بررسی بعدی <Ago at={site.nextCheckAt} /></>}</>
          : <>{site.reason || "هنوز بررسی نشده"}، از {FROM[site.source] ?? <bdi>{site.source.replace("dir:", "")}</bdi>}</>}
      </p>
      {site.tags.length > 0 && <p className="text-sm text-soft">{site.tags.map((t) => <bdi key={t} className="me-3">{tagText(t)}</bdi>)}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button disabled={locked || checking} onClick={() => send("check")}>همین حالا بررسی کن</Button>
        {(manual || site.status !== "working") && (
          <Button disabled={locked} onClick={() => send(manual ? "not-manual" : "working")}>{manual ? "لغو تأیید دستی" : "کارکننده است"}</Button>
        )}
        {sure
          ? <>
            <Button look="danger" onClick={async () => { if (await act("/api/results", "POST", { action: "delete", scope: "domain", target: site.host })) await reload(); setSure(false); }}>برای همیشه حذف کن</Button>
            <Button look="quiet" onClick={() => setSure(false)}>انصراف</Button>
          </>
          : <Button disabled={locked} onClick={() => setSure(true)}>حذف</Button>}
        {site.checkedAt && <Button look="quiet" aria-expanded={!!checks} onClick={history}>سابقهٔ بررسی</Button>}
      </div>
      {checks && (
        <ol className="mt-3 space-y-2 border-s-2 border-line ps-4 text-sm">
          {checks.map((c) => (
            <li key={c.id}>
              <StatusTag status={c.status} flags={c.flags} /> {c.reason}{c.loadMs !== null && `، ${seconds(c.loadMs)}`}
              <span className="block text-soft"><time suppressHydrationWarning>{clock(c.checkedAt)}</time>، {VIA[c.via] ?? c.via}</span>
              {c.attempts.length > 0 && (
                <details>
                  <summary className="w-fit text-soft underline underline-offset-4">{fa(c.attempts.length)} تلاش</summary>
                  <ul className="mt-1">
                    {c.attempts.map((a, i) => <li key={i} className="latin break-all text-soft">{a.url} → {a.result} ({a.via}, {a.ms} ms)</li>)}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

function Add({ reload }: { reload: () => Promise<void> }) {
  const { locked, act } = useShared();
  const [text, setText] = useState("");
  const [directory, setDirectory] = useState(false);
  const [report, setReport] = useState<{ added: number; searchers: number; refused: { value: string; why: string }[] } | null>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const reply = await act("/api/sites", "POST", { text, directory });
    if (!reply) return;
    setReport(reply as unknown as typeof report);
    setText("");
    await reload();
  };
  return (
    <form onSubmit={submit} className="border border-line bg-pane p-5">
      <h2 className="font-semibold">افزودن نشانی</h2>
      <label className="mt-3 block" htmlFor="urls">هر نشانی در یک خط</label>
      <textarea id="urls" value={text} onChange={(e) => setText(e.target.value)} rows={4} dir="ltr" required placeholder={"https://mirror.example.ir/pypi\nexample.ir"} className={`${field} mt-1 py-2`} />
      <label className="mt-2 flex items-start gap-2">
        <input type="checkbox" checked={directory} onChange={(e) => setDirectory(e.target.checked)} className="mt-1.5 size-4 accent-[var(--glass)]" />
        این صفحه فهرست سایت‌هاست؛ پیوندهایش را هم اضافه کن
      </label>
      <p className="mt-2 text-sm text-soft">
        صفحهٔ جستجوی یک سایت را با <bdi className="latin">{"{query}"}</bdi> به‌جای واژه بنویسید تا در هر کاوش از آن هم پرسیده شود.
      </p>
      <button disabled={locked} className={`${button("solid")} mt-4 w-full`}>افزودن و بررسی</button>
      {locked && <p className="mt-2 text-sm text-soft">افزودن فقط هنگام قطعی تأییدشده ممکن است.</p>}
      {report && (
        <div className="mt-3 text-sm" role="status">
          {report.added > 0 && <p>{fa(report.added)} نشانی اضافه شد و در صف بررسی است.</p>}
          {report.searchers > 0 && <p>{fa(report.searchers)} صفحهٔ جستجو به سرچشمه‌ها اضافه شد.</p>}
          <ul>{report.refused.map((r) => <li key={r.value} className="text-madder"><bdi>{r.value}</bdi>: {r.why}</li>)}</ul>
        </div>
      )}
    </form>
  );
}

function Sources({ initial }: { initial: SourceRow[] }) {
  const { locked, act, say } = useShared();
  const [rows, setRows] = useState(initial);
  useEffect(() => {
    const every = setInterval(async () => {
      const reply = await fetch("/api/sources", { cache: "no-store" }).catch(() => null);
      if (reply?.ok) setRows(await reply.json());
    }, 5000);
    return () => clearInterval(every);
  }, []);
  return (
    <section>
      <h2 className="font-semibold">سرچشمه‌ها</h2>
      <p className="text-sm text-soft">سایت تازه فقط از این‌ها، از پیوندهای صفحه‌های بازشده و از خودتان می‌آید.</p>
      <ul className="mt-2 border-t border-line">
        {rows.map((s) => (
          <li key={s.id} className="border-b border-line py-3">
            <p className="font-semibold">{s.title}</p>
            <p className="latin truncate text-sm text-soft">{s.url}</p>
            <p className="text-sm">
              {s.lastRunAt ? <>{fa(s.linksFound)} پیوند، {s.lastResult || "در حال خواندن"}، <Ago at={s.lastRunAt} /></> : s.kind === "directory" ? "هنوز خوانده نشده؛ هنگام قطعی خودکار خوانده می‌شود" : "در هر کاوش پرسیده می‌شود"}
            </p>
            {s.kind === "directory" && (
              <Button look="quiet" className="me-3" disabled={locked} onClick={async () => { if (await act("/api/sources", "POST", { id: s.id })) say("در صف خواندن دوباره قرار گرفت."); }}>خواندن دوباره</Button>
            )}
            {s.kind !== "bertina" && (
              <Button look="quiet" disabled={locked} onClick={async () => { if (await act(`/api/sources?id=${s.id}`, "DELETE")) setRows((all) => all.filter((r) => r.id !== s.id)); }}>برداشتن</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
