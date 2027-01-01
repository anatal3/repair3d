"use client";

import { useState } from "react";
import { useShell } from "./shell";
import { STATUS_FA, type Site, type SiteStatus, type Tag } from "@/lib/client";

const MARK: Record<SiteStatus, string> = {
  working: "bg-firuze",
  unknown: "border-2 border-slate",
  filtered: "bg-anar",
  unreachable: "border-2 border-dashed border-anar",
  unverified: "bg-line",
};

/** Status is a shape, a colour and a word, so none of them has to carry it alone. */
export function StatusMark({ site }: { site: Pick<Site, "status" | "slow" | "incomplete" | "forced"> }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 text-sm font-medium">
      <span aria-hidden className={`size-2.5 ${MARK[site.status]}`} />
      {STATUS_FA[site.status]}
      {site.status === "working" && site.slow && <Flag>کند</Flag>}
      {site.status === "working" && site.incomplete && <Flag>ناقص</Flag>}
      {site.forced && <Flag>به گفته‌ی شما</Flag>}
    </span>
  );
}

function Flag({ children }: { children: string }) {
  return <span className="rounded-sm border border-line px-1.5 text-xs leading-5 text-ink-2">{children}</span>;
}

/** An address as steps from the site down to the page, with the term lit up where it appears. */
export function PathLine({ url, term }: { url: string; term?: string }) {
  let steps: string[];
  try {
    const parts = new URL(url);
    steps = [parts.host, ...decode(parts.pathname).split("/").filter(Boolean), ...(parts.search ? [decode(parts.search)] : [])];
    if (parts.hash) steps.push(decode(parts.hash));
  } catch {
    steps = [url];
  }
  return (
    <span dir="ltr" className="block text-right font-mono [overflow-wrap:anywhere] text-[0.92rem] leading-6 text-ink-2">
      {steps.map((step, index) => (
        <span key={index}>
          {index > 0 && (
            <span aria-hidden className="px-1 text-slate">
              ›<wbr />
            </span>
          )}
          <Lit text={step} term={term} />
        </span>
      ))}
    </span>
  );
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function Lit({ text, term }: { text: string; term?: string }) {
  const at = term ? text.toLowerCase().indexOf(term.trim().toLowerCase()) : -1;
  if (!term || at < 0) return <>{text}</>;
  const end = at + term.trim().length;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export function TagList({
  tags,
  url,
  onRemoved,
  pageUrl,
}: {
  tags: Tag[];
  url: string;
  pageUrl?: string;
  onRemoved: () => void;
}) {
  const { send, canRecord } = useShell();
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<string>();
  if (!tags.length) return null;

  const remove = async (scope: "url" | "domain") => {
    const target = scope === "url" ? pageUrl : url;
    if (await send("/wrong-tag", { scope, url: target, tag: chosen }, `برچسب ${label(chosen!)} دیگر برنمی‌گردد`)) {
      setChosen(undefined);
      setEditing(false);
      onRemoved();
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {tags.map((tag) =>
        editing ? (
          <button
            key={tag.name}
            type="button"
            aria-pressed={chosen === tag.name}
            onClick={() => setChosen(tag.name)}
            className={`min-h-8 rounded-sm border px-2 ${chosen === tag.name ? "border-anar bg-anar-pale" : "border-line bg-sheet hover:border-ink-2"}`}
          >
            {label(tag.name)}
          </button>
        ) : (
          <a key={tag.name} href={`/sites?tag=${encodeURIComponent(tag.name)}`} title={tag.category.replaceAll("_", " ")} className="text-firuze-deep hover:underline">
            {label(tag.name)}
          </a>
        ),
      )}
      {editing ? (
        <span className="flex flex-wrap items-center gap-2">
          {chosen ? (
            <>
              {pageUrl && (
                <button type="button" className="btn btn-stop" onClick={() => remove("url")}>
                  برای این صفحه اشتباه است
                </button>
              )}
              <button type="button" className="btn btn-stop" onClick={() => remove("domain")}>
                برای کل سایت اشتباه است
              </button>
            </>
          ) : (
            <span className="text-ink-2">کدام برچسب اشتباه است؟</span>
          )}
          <button type="button" className="btn" onClick={() => (setEditing(false), setChosen(undefined))}>
            بستن
          </button>
        </span>
      ) : (
        <button
          type="button"
          disabled={!canRecord}
          onClick={() => setEditing(true)}
          className="min-h-8 text-ink-2 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink disabled:no-underline"
        >
          برچسب اشتباه
        </button>
      )}
    </div>
  );
}

const label = (name: string) => `#${name}`;

/** Delete asks once, in place, because it can never be undone. */
export function DeleteButton({ url, host, pageUrl, onDeleted }: { url: string; host: string; pageUrl?: string; onDeleted: () => void }) {
  const { send, canRecord } = useShell();
  const [asking, setAsking] = useState(false);

  const remove = async (scope: "url" | "domain") => {
    const what = scope === "url" ? "صفحه" : "سایت";
    if (await send("/delete", { scope, url: scope === "url" ? pageUrl : url }, `${what} حذف شد و دیگر برنمی‌گردد`)) onDeleted();
  };

  if (!asking) {
    return (
      <button type="button" className="btn btn-stop" disabled={!canRecord} onClick={() => setAsking(true)}>
        حذف
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-ink-2">برای همیشه حذف شود؟</span>
      {pageUrl && (
        <button type="button" className="btn btn-stop" onClick={() => remove("url")}>
          فقط این صفحه
        </button>
      )}
      <button type="button" className="btn btn-stop" onClick={() => remove("domain")}>
        کل <span className="ltr mx-1">{host}</span>
      </button>
      <button type="button" className="btn" onClick={() => setAsking(false)}>
        نه
      </button>
    </span>
  );
}

export function CheckButton({ site, onChange }: { site: Site; onChange?: () => void }) {
  const { send, status, canRecord } = useShell();
  const busy = status?.checking.includes(site.host) ?? false;
  return (
    <button
      type="button"
      className="btn"
      disabled={busy || !canRecord}
      onClick={async () => {
        await send(`/sites/${site.id}/check`, {}, "بررسی آغاز شد؛ برای سایت‌های کند چند دقیقه طول می‌کشد");
        onChange?.();
      }}
    >
      {busy ? "در حال بررسی" : "الان بررسی کن"}
    </button>
  );
}

export function WorkingButton({ site, onChange }: { site: Site; onChange: () => void }) {
  const { send, canRecord } = useShell();
  if (site.status === "working" && !site.forced) return null;
  return (
    <button
      type="button"
      className="btn"
      disabled={!canRecord}
      onClick={async () => {
        const path = site.forced ? "unmark-working" : "mark-working";
        const done = site.forced ? "از این پس نظر برنامه نشان داده می‌شود" : "از این پس این سایت «باز می‌شود» شمرده می‌شود";
        if (await send(`/sites/${site.id}/${path}`, {}, done)) onChange();
      }}
    >
      {site.forced ? "برگرداندن به نظر برنامه" : "برای من باز می‌شود"}
    </button>
  );
}
