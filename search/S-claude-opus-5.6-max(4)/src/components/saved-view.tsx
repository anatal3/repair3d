"use client";

import { usePolled } from "@/lib/client";
import { ago, fa, shortUrl } from "@/lib/format";
import type { SavedPage } from "@/lib/types";
import { Notice, Skeleton, StatusMark } from "./ui";

export function SavedView({ id }: { id: number }) {
  const { data, error } = usePolled<SavedPage>(`/pages/${id}`, {}, 120_000);
  if (error && !data) return <Notice tone="bad">{error.message}</Notice>;
  if (!data) return <Skeleton />;
  return (
    <article className="max-w-[75ch]">
      <h1 dir="auto" className="text-2xl font-bold leading-relaxed">
        {data.title || shortUrl(data.url)}
      </h1>
      <p>
        <a href={data.url} target="_blank" rel="noreferrer noopener" className="url text-lapis hover:underline">
          {shortUrl(data.url)}
        </a>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-soft">
        <StatusMark status={data.status} />
        <span>خوانده شده: {ago(data.fetched_at)}</span>
        <span>آخرین تغییر: {ago(data.changed_at)}</span>
        <span>{fa(data.words)} واژه</span>
      </p>
      <p className="mt-6 text-sm text-soft">این متنی است که از صفحه ذخیره شده؛ تصویر و ظاهر صفحه را ندارد.</p>
      <p dir="auto" className="mt-3 whitespace-pre-wrap">
        {data.text.slice(0, 60_000)}
      </p>
      {data.links.length ? (
        <section className="mt-10">
          <h2 className="font-bold">پیوندهای این صفحه</h2>
          <ul className="mt-2 text-sm">
            {data.links.map((link) => (
              <li key={link.url} className="py-0.5">
                <a href={link.url} target="_blank" rel="noreferrer noopener" className="text-lapis hover:underline">
                  <bdi>{link.anchor || shortUrl(link.url)}</bdi>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
