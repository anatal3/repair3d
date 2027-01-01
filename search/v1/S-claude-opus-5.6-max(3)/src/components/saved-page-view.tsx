"use client";

import { ExternalLink } from "lucide-react";
import { useEngine } from "@/lib/client";
import { dateTime, num } from "@/lib/format";
import type { SavedPage } from "@/lib/types";
import { Address } from "./badges";

export function SavedPageView({ id }: { id: number }) {
  const { data, error } = useEngine<SavedPage>(`/pages/${id}`);
  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      {error && (
        <p className="text-bad" role="alert">
          {error.code === "not_found" ? "این صفحه در بایگانی نیست. شاید حذفش کرده باشید." : error.message}
        </p>
      )}
      {!data && !error && <p className="text-muted">در حال خواندن…</p>}
      {data && (
        <>
          <h1 className="text-right text-2xl leading-snug font-black" dir="auto">
            {data.title || data.url}
          </h1>
          <Address url={data.url} className="mt-2 block text-right text-ok" />
          <p className="mt-2 text-sm text-muted">
            این متن {dateTime(data.fetched_at)} ذخیره شده و ممکن است با نسخه‌ی امروز سایت فرق داشته باشد.
          </p>
          <a className="btn mt-4" href={data.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden /> باز کردن سایت
          </a>
          <article className="mt-8 max-w-[70ch] whitespace-pre-line break-words" dir="auto">
            {data.text || "این صفحه متنی نداشت."}
          </article>
          {data.text_len > data.text.length && (
            <p className="mt-4 text-sm text-muted">ادامه‌ی متن طولانی است و این‌جا نشان داده نمی‌شود.</p>
          )}
          {data.links.length > 0 && (
            <section className="mt-10">
              <h2 className="font-bold">پیوندها ({num(data.link_count)})</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {data.links.map((link) => (
                  <li key={link.url}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className="hover:text-accent">
                      {link.anchor && (
                        <span className="block" dir="auto">
                          {link.anchor}
                        </span>
                      )}
                      <Address url={link.url} className="text-muted" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
