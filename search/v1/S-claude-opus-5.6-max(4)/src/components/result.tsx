"use client";

import Link from "next/link";
import { useState } from "react";
import { EngineError, post } from "@/lib/client";
import { ago, shortUrl } from "@/lib/format";
import type { ManualCheck, PageResult, Site, SiteStatus } from "@/lib/types";
import { useEngine } from "./shell";
import { Button, LoadTime, StatusMark, Tags } from "./ui";

type Panel = "" | "delete" | "tags";

/** The buttons every result has: open, wrong tag, delete. */
export function Actions({
  url,
  host,
  tags,
  pageId,
  siteId,
  status,
  manual,
  whole,
  onDone,
}: {
  url: string;
  host: string;
  tags: string[];
  pageId?: number;
  siteId: number;
  status: SiteStatus;
  manual?: ManualCheck;
  whole?: boolean;
  onDone: () => void;
}) {
  const { canWrite, active } = useEngine();
  const [panel, setPanel] = useState<Panel>("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const locked = canWrite ? undefined : "اینترنت بین‌الملل وصل است؛ چیزی ثبت نمی‌شود";

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setProblem("");
    try {
      await work();
      setPanel("");
      onDone();
    } catch (error) {
      setProblem(error instanceof EngineError ? error.message : "انجام نشد");
    }
    setBusy(false);
  };
  const decide = (kind: string, scope: "url" | "domain", tag = "") =>
    act(() => post("/overrides", { kind, scope, target: scope === "url" ? url : host, tag }));

  const canMark = status === "unknown" || status === "unreachable" || status === "filtered";
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-9 items-center rounded-lg bg-lapis px-4 text-sm font-medium text-white hover:bg-lapis-deep"
        >
          باز کردن
        </a>
        {pageId ? (
          <Link href={`/saved/${pageId}`} className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-lapis hover:bg-lapis-tint">
            متن ذخیره‌شده
          </Link>
        ) : null}
        {status !== "working" || whole ? (
          <Button small disabled={!active || manual?.running} onClick={() => act(() => post(`/sites/${siteId}/check`))}>
            {manual?.running ? "در حال بررسی…" : "همین حالا بررسی کن"}
          </Button>
        ) : null}
        {canMark ? (
          <Button small disabled={!canWrite || busy} title={locked} onClick={() => decide("working", "domain")}>
            برای من باز می‌شود
          </Button>
        ) : null}
        {tags.length ? (
          <Button small look="quiet" disabled={!canWrite} title={locked} aria-expanded={panel === "tags"} onClick={() => setPanel(panel === "tags" ? "" : "tags")}>
            برچسب اشتباه
          </Button>
        ) : null}
        <Button small look="quiet" disabled={!canWrite} title={locked} aria-expanded={panel === "delete"} onClick={() => setPanel(panel === "delete" ? "" : "delete")} className="text-bad hover:bg-bad-tint">
          حذف
        </Button>
      </div>

      {panel === "delete" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-bad-tint p-3 text-sm">
          <span>چه چیزی برای همیشه حذف شود؟</span>
          {!whole ? (
            <Button small look="danger" disabled={busy} onClick={() => decide("delete", "url")}>
              فقط این صفحه
            </Button>
          ) : null}
          <Button small look="danger" disabled={busy} onClick={() => decide("delete", "domain")}>
            کل سایت <span className="url mx-1">{host}</span>
          </Button>
          <Button small look="quiet" onClick={() => setPanel("")}>
            انصراف
          </Button>
        </div>
      ) : null}

      {panel === "tags" ? (
        <div className="mt-3 rounded-lg bg-mute-tint p-3 text-sm">
          <p>کدام برچسب اشتباه است؟ دیگر به این نشانی زده نمی‌شود.</p>
          <ul className="mt-2 space-y-1">
            {tags.map((tag) => (
              <li key={tag} className="flex flex-wrap items-center gap-2">
                <span className="min-w-32">
                  <bdi>#{tag}</bdi>
                </span>
                {!whole ? (
                  <Button small disabled={busy} onClick={() => decide("wrong_tag", "url", tag)}>
                    برای این صفحه
                  </Button>
                ) : null}
                <Button small disabled={busy} onClick={() => decide("wrong_tag", "domain", tag)}>
                  برای کل سایت
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {manual?.running ? <p className="mt-2 text-sm text-soft">{manual.step}…</p> : null}
      {manual && !manual.running && manual.result ? <p className="mt-2 text-sm text-soft">نتیجهٔ بررسی: {manual.result}</p> : null}
      {problem ? <p role="alert" className="mt-2 text-sm text-bad">{problem}</p> : null}
    </div>
  );
}

function SiteLine({ row }: { row: Pick<PageResult, "host" | "status" | "slow" | "incomplete" | "manual" | "load_ms" | "last_check" | "reason"> }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-soft">
        <span className="url text-base font-semibold text-ink">{row.host}</span>
        <StatusMark {...row} />
        <LoadTime ms={row.load_ms} />
        <span>آخرین بررسی: {ago(row.last_check)}</span>
      </div>
      {row.status !== "working" || row.incomplete || row.slow ? <p className="text-sm text-soft">{row.reason}</p> : null}
    </div>
  );
}

/** All pages found on one site, best match first. */
export function ResultGroup({ rows, manual, onDone }: { rows: PageResult[]; manual?: ManualCheck; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const shown = open ? rows : rows.slice(0, 3);
  return (
    <li className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <SiteLine row={rows[0]} />
      <ul className="divide-y divide-line">
        {shown.map((row) => (
          <li key={row.id} className="py-4 last:pb-0">
            <h3 className="text-lg font-semibold leading-relaxed">
              <a href={row.url} target="_blank" rel="noreferrer noopener" className="text-lapis hover:underline">
                {row.title || shortUrl(row.url)}
              </a>
            </h3>
            <p className="text-sm text-soft">
              <span className="url">{shortUrl(row.url)}</span>
            </p>
            {row.snippet.hit || row.snippet.before ? (
              <p dir="auto" className="mt-2 max-w-[75ch] text-right text-[0.95rem]">
                {row.snippet.before}
                {row.snippet.hit ? <mark>{row.snippet.hit}</mark> : null}
                {row.snippet.after}
              </p>
            ) : null}
            {row.links.length ? (
              <div className="mt-2 text-sm">
                <p className="text-soft">در همین صفحه:</p>
                <ul>
                  {row.links.map((link) => (
                    <li key={link.url} className="flex flex-wrap gap-x-2">
                      <a href={link.url} target="_blank" rel="noreferrer noopener" className="text-lapis hover:underline">
                        <bdi>{link.anchor || shortUrl(link.url)}</bdi>
                      </a>
                      {link.file ? <span className="text-soft">فایل، دانلود نشده</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-2">
              <Tags tags={row.tags} />
            </div>
            <Actions
              url={row.url}
              host={row.host}
              tags={row.tags}
              pageId={row.id}
              siteId={row.site_id}
              status={row.status}
              manual={manual}
              onDone={onDone}
            />
          </li>
        ))}
      </ul>
      {rows.length > 3 ? (
        <Button small look="quiet" className="mt-3" onClick={() => setOpen(!open)}>
          {open ? "کمتر" : `${(rows.length - 3).toLocaleString("fa-IR")} صفحهٔ دیگر از این سایت`}
        </Button>
      ) : null}
    </li>
  );
}

export function SiteCard({ site, manual, onDone }: { site: Site; manual?: ManualCheck; onDone: () => void }) {
  return (
    <li className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <SiteLine row={site} />
      {site.title ? <p className="mt-1 font-medium">{site.title}</p> : null}
      <div className="mt-2">
        <Tags tags={site.tags} />
      </div>
      <Actions url={site.url} host={site.host} tags={site.tags} siteId={site.id} status={site.status} manual={manual} whole onDone={onDone} />
    </li>
  );
}
