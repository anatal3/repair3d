"use client";

import { ExternalLink, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EngineError, postJson } from "@/lib/client";
import { ago, num, seconds } from "@/lib/format";
import type { Result } from "@/lib/types";
import { Address, Flags, StatusBadge } from "./badges";

/** The engine marks matches with two control characters. */
function Snippet({ text }: { text: string }) {
  return text.split("\u0002").map((part, index) => {
    if (index === 0) return part;
    const [hit, ...rest] = part.split("\u0003");
    return (
      <span key={index}>
        <mark>{hit}</mark>
        {rest.join("")}
      </span>
    );
  });
}

export function ResultItem({
  result,
  recording,
  onChange,
}: {
  result: Result;
  recording: boolean;
  onChange: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState<"" | "delete" | "tags">("");
  const [scope, setScope] = useState<"url" | "domain">("domain");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const address = result.anchor ? `${result.url}#${result.anchor}` : result.url;
  const locked = recording ? undefined : "تا بین‌الملل وصل است چیزی ثبت نمی‌شود";

  const send = async (path: string, body: unknown) => {
    setBusy(true);
    setFailure("");
    try {
      await postJson(path, body);
      await onChange();
    } catch (cause) {
      setFailure(cause instanceof EngineError ? cause.message : "انجام نشد.");
    } finally {
      setBusy(false);
    }
  };
  const toggle = (name: "delete" | "tags") => setOpen((now) => (now === name ? "" : name));

  return (
    <li className="py-6">
      <h3 className="text-right text-lg leading-snug font-bold" dir="auto">
        <a href={address} target="_blank" rel="noopener noreferrer" className="hover:text-accent hover:underline">
          {result.title}
        </a>
      </h3>
      <Address url={address} className="mt-1 block text-right text-ok" />
      {result.trail.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          <span className="sr-only">مسیر: </span>
          {result.trail.map((step, index) => (
            <span key={step.url}>
              {index > 0 && " ← "}
              <bdi>{step.title}</bdi>
            </span>
          ))}
        </p>
      )}
      {result.snippet && (
        <p className="mt-2 max-w-[70ch] text-right" dir="auto">
          <Snippet text={result.snippet} />
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span title={result.reason}>
          <StatusBadge status={result.status} />
        </span>
        <Flags flags={result.flags} />
        {result.status === "unknown" && <span>{result.reason}</span>}
        {result.load_ms !== null && <span>{seconds(result.load_ms)}</span>}
        {result.checked_at !== null && <span>{ago(result.checked_at)}</span>}
        {result.depth > 0 && <span>{num(result.depth)} پیوند از صفحه‌ی اول</span>}
        {result.match === "all" && <span>واژه‌ها جدا از هم آمده‌اند</span>}
      </div>
      {result.tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-accent" aria-label="برچسب‌ها">
          {result.tags.map((tag) => (
            <li key={tag}>
              <bdi>#{tag}</bdi>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a className="btn" href={address} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="size-4" aria-hidden /> باز کردن
        </a>
        <button className="btn btn-bad" onClick={() => toggle("delete")} disabled={!recording} title={locked} aria-expanded={open === "delete"}>
          <Trash2 className="size-4" aria-hidden /> حذف
        </button>
        <button
          className="btn"
          onClick={() => toggle("tags")}
          disabled={!recording || result.tags.length === 0}
          title={locked ?? (result.tags.length ? undefined : "این نتیجه برچسبی ندارد")}
          aria-expanded={open === "tags"}
        >
          <Tag className="size-4" aria-hidden /> برچسب اشتباه
        </button>
        {result.page_id !== null && (
          <Link href={`/pages/${result.page_id}`} className="px-2 py-2 text-sm text-accent underline underline-offset-4">
            متن ذخیره‌شده
          </Link>
        )}
      </div>

      {open === "delete" && (
        <div className="panel mt-3 p-4 text-sm">
          <p>چه چیزی برای همیشه حذف شود؟ آنچه حذف کنید دیگر در جست‌وجوها برنمی‌گردد.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-bad" disabled={busy} onClick={() => send("/delete", { scope: "domain", target: result.host })}>
              کل سایت <bdi dir="ltr">{result.host}</bdi>
            </button>
            {result.kind === "page" && (
              <button className="btn btn-bad" disabled={busy} onClick={() => send("/delete", { scope: "url", target: result.url })}>
                فقط همین صفحه
              </button>
            )}
            <button className="btn" onClick={() => setOpen("")}>
              انصراف
            </button>
          </div>
        </div>
      )}

      {open === "tags" && (
        <div className="panel mt-3 p-4 text-sm">
          <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
            <legend className="mb-2">برچسب اشتباه را بزنید تا برای همیشه برداشته شود.</legend>
            {([["domain", "از کل این سایت"], ["url", "فقط از همین صفحه"]] as const).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="radio" name={`scope-${result.site_id}-${result.page_id}`} checked={scope === value} onChange={() => setScope(value)} className="accent-accent" />
                {label}
              </label>
            ))}
          </fieldset>
          <div className="mt-3 flex flex-wrap gap-2">
            {result.tags.map((tag) => (
              <button
                key={tag}
                className="btn btn-bad"
                disabled={busy}
                onClick={() =>
                  send("/wrong-tag", {
                    scope: result.kind === "site" ? "domain" : scope,
                    target: scope === "domain" || result.kind === "site" ? result.host : result.url,
                    tag,
                  })
                }
              >
                <bdi>#{tag}</bdi>
              </button>
            ))}
          </div>
        </div>
      )}
      {failure && (
        <p className="mt-2 text-sm text-bad" role="alert">
          {failure}
        </p>
      )}
    </li>
  );
}
