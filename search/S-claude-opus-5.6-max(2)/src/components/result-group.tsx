"use client";

import { useState } from "react";
import { KIND_LABEL, fa, readable, seconds } from "@/lib/format";
import type { PageHit, SiteGroup } from "@/lib/types";
import { useShared } from "./shell";
import { Ago, Button, StatusTag, button, tagText } from "./ui";

export function ResultGroup({ group, reload }: { group: SiteGroup; reload: () => Promise<void> }) {
  const [all, setAll] = useState(false);
  const shown = all ? group.pages : group.pages.slice(0, 3);
  const root = group.url || `https://${group.host}/`;
  return (
    <li className="border-b border-line py-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="latin text-lg font-semibold">{group.host}</h2>
        <StatusTag status={group.status} flags={group.flags} />
        <span className="text-sm text-soft">
          {group.loadMs !== null && `${seconds(group.loadMs)}، `}آخرین بررسی <Ago at={group.checkedAt} />
        </span>
      </div>
      {group.title && <p className="text-soft">{group.title}</p>}
      {group.status === "unknown" && <p className="text-sm text-saffron-ink">{group.reason}</p>}
      {group.pages.length === 0 && (
        <div className="mt-2">
          <p className="text-sm text-soft">نام یا برچسب خود سایت با این واژه جور است.</p>
          <Actions host={group.host} url={root} tags={group.tags} siteOnly reload={reload} />
        </div>
      )}
      <ol className="mt-3 space-y-5">
        {shown.map((page) => <Result key={page.id} page={page} host={group.host} reload={reload} />)}
      </ol>
      {group.total > shown.length && (
        <Button look="quiet" className="mt-3" onClick={() => setAll(true)}>{fa(group.total - shown.length)} صفحهٔ دیگر از این سایت</Button>
      )}
    </li>
  );
}

function Result({ page, host, reload }: { page: PageHit; host: string; reload: () => Promise<void> }) {
  return (
    <li className="border-s-4 border-glass/40 ps-4 has-[[data-kind=url]]:border-saffron has-[[data-kind=section]]:border-saffron has-[[data-kind=title]]:border-saffron">
      <a href={page.open} target="_blank" rel="noreferrer noopener" className="text-lg font-semibold underline-offset-4 hover:underline">
        <bdi>{page.title || "صفحهٔ بی‌عنوان"}</bdi>
      </a>
      <p className="latin text-sm break-all text-glass">{readable(page.open)}</p>
      <p data-kind={page.kind} className="text-sm text-soft">
        {KIND_LABEL[page.kind] ?? ""}{page.depth > 0 && `، ${fa(page.depth)} پیوند پایین‌تر از صفحهٔ آغاز`}، خوانده‌شده <Ago at={page.fetchedAt} />
      </p>
      {page.snippet && <p className="mt-1 text-right break-words whitespace-pre-line" dir="auto"><Marked text={page.snippet} /></p>}
      {page.trail.length > 1 && (
        <details className="mt-1 text-sm">
          <summary className="w-fit text-soft underline underline-offset-4">مسیر رسیدن به این صفحه</summary>
          <ol className="mt-1 list-decimal ps-6">
            {page.trail.map((step) => <li key={step} className="latin break-all">{readable(step)}</li>)}
          </ol>
        </details>
      )}
      <Actions host={host} url={page.open} pageUrl={page.url} tags={page.tags} reload={reload} />
    </li>
  );
}

function Marked({ text }: { text: string }) {
  return text.split("\u0001").map((part, i) => {
    if (i === 0) return part;
    const [hit, rest] = part.split("\u0002");
    return <span key={i}><mark>{hit}</mark>{rest}</span>;
  });
}

interface ActionProps {
  host: string;
  url: string;
  pageUrl?: string;
  tags: string[];
  siteOnly?: boolean;
  reload: () => Promise<void>;
}

/** Open, Delete, Wrong tag. The last two are permanent, so they ask once. */
function Actions({ host, url, pageUrl, tags, siteOnly, reload }: ActionProps) {
  const { locked, act } = useShared();
  const [mode, setMode] = useState<"" | "delete" | "tag">("");
  const [tag, setTag] = useState("");
  const send = async (body: Record<string, string>) => {
    if (await act("/api/results", "POST", body)) await reload();
    setMode("");
    setTag("");
  };
  return (
    <div className="mt-2">
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 text-sm" aria-label="برچسب‌ها">
          {tags.map((t) => (
            <li key={t}>
              {mode === "tag"
                ? <button type="button" aria-pressed={tag === t} onClick={() => setTag(t)} className={`my-0.5 min-h-8 border px-2 ${tag === t ? "border-madder bg-madder-soft text-madder" : "border-soft/50"}`}><bdi>{tagText(t)}</bdi></button>
                : <bdi className="text-soft">{tagText(t)}</bdi>}
            </li>
          ))}
        </ul>
      )}
      {mode === "" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <a href={url} target="_blank" rel="noreferrer noopener" className={button("solid")}>باز کردن</a>
          <Button disabled={locked} onClick={() => setMode("delete")}>حذف</Button>
          <Button disabled={locked || !tags.length} onClick={() => setMode("tag")}>برچسب نادرست</Button>
        </div>
      )}
      {mode === "delete" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span>برای همیشه حذف شود؟</span>
          {!siteOnly && <Button look="danger" onClick={() => send({ action: "delete", scope: "url", target: pageUrl! })}>فقط این صفحه</Button>}
          <Button look="danger" onClick={() => send({ action: "delete", scope: "domain", target: host })}>همهٔ سایت <bdi>{host}</bdi></Button>
          <Button look="quiet" onClick={() => setMode("")}>انصراف</Button>
        </div>
      )}
      {mode === "tag" && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span>{tag ? <>برچسب <bdi className="font-semibold">{tagText(tag)}</bdi> برداشته شود از:</> : "کدام برچسب نادرست است؟"}</span>
          {tag && !siteOnly && <Button look="danger" onClick={() => send({ action: "wrong-tag", scope: "url", target: pageUrl!, tag })}>همین صفحه</Button>}
          {tag && <Button look="danger" onClick={() => send({ action: "wrong-tag", scope: "domain", target: host, tag })}>همهٔ سایت</Button>}
          <Button look="quiet" onClick={() => { setMode(""); setTag(""); }}>انصراف</Button>
        </div>
      )}
    </div>
  );
}
