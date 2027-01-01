"use client";

import { useState, type FormEvent } from "react";
import { EngineError, post, usePolled } from "@/lib/client";
import { ago, fa, shortUrl, sourceName } from "@/lib/format";
import type { SourcesAnswer } from "@/lib/types";
import { useEngine } from "./shell";
import { Button, Notice, PageTitle, Skeleton } from "./ui";

export function SourcesView() {
  const { canWrite } = useEngine();
  const { data, error, refresh } = usePolled<SourcesAnswer>("/sources", {}, 5000);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"site" | "directory">("site");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "bad"; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { added, refused } = await post<{ added: number; refused: string[] }>("/sources", { text, kind });
      setMessage({
        tone: refused.length ? "warn" : "ok",
        text:
          `${fa(added)} نشانی اضافه شد و زودتر از بقیه بررسی می‌شود.` +
          (refused.length ? ` پذیرفته نشد (نامعتبر، سرویس خارجی یا حذف‌شده): ${refused.slice(0, 5).join("، ")}` : ""),
      });
      if (added) setText("");
      await refresh();
    } catch (failure) {
      setMessage({ tone: "bad", text: failure instanceof EngineError ? failure.message : "اضافه نشد" });
    }
    setBusy(false);
  };

  return (
    <>
      <PageTitle title="منبع‌ها">
        نشانی‌های تازه فقط از چهار جا می‌آیند: پایگاه اولیه، پیوندهای صفحه‌هایی که باز شده‌اند، برتینا و آنچه شما اینجا
        اضافه می‌کنید.
      </PageTitle>

      <form onSubmit={submit} className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <fieldset>
          <legend className="font-bold">چه چیزی اضافه می‌کنید؟</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["site", "سایت یا صفحه", "خود نشانی بررسی و خوانده می‌شود."],
                ["directory", "صفحهٔ فهرست", "همهٔ پیوندهای بیرونی صفحه بیرون کشیده و هر روز به‌روز می‌شود."],
              ] as const
            ).map(([value, label, hint]) => (
              <label key={value} className={`flex gap-3 rounded-lg border p-3 ${kind === value ? "border-lapis bg-lapis-tint" : "border-line"}`}>
                <input type="radio" name="kind" checked={kind === value} onChange={() => setKind(value)} className="mt-2 accent-lapis" />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-sm text-soft">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-4 block">
          <span className="font-medium">نشانی‌ها، هر خط یکی</span>
          <textarea
            dir="ltr"
            rows={4}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={"https://mirror.example.ir/\nexample.ir"}
            className="url mt-1 w-full rounded-lg border border-line bg-card p-3"
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Button type="submit" look="primary" disabled={busy || !text.trim() || !canWrite}>
            {busy ? "در حال افزودن…" : "افزودن"}
          </Button>
          {!canWrite ? <p className="text-sm text-soft">تا وقتی اینترنت بین‌الملل وصل است، چیزی ثبت نمی‌شود.</p> : null}
        </div>
        {message ? <div className="mt-3"><Notice tone={message.tone}>{message.text}</Notice></div> : null}
      </form>

      {error && !data ? <div className="mt-6"><Notice tone="bad">{error.message}</Notice></div> : null}
      {!data && !error ? <div className="mt-6"><Skeleton /></div> : null}
      {data ? (
        <div className="mt-10 grid gap-10 md:grid-cols-[3fr_2fr]">
          <section>
            <h2 className="font-bold">صفحه‌های فهرست و افزوده‌های شما</h2>
            {data.rows.length ? (
              <ul className="mt-2 divide-y divide-line">
                {data.rows.map((row) => (
                  <li key={row.id} className="py-3">
                    <a href={row.url} target="_blank" rel="noreferrer noopener" className="url font-medium text-lapis hover:underline">
                      {shortUrl(row.url)}
                    </a>
                    <p className="text-sm text-soft">
                      {row.kind === "directory" ? "صفحهٔ فهرست" : "سایت"}، {sourceName(row.origin)}
                      {row.kind === "directory"
                        ? row.last_run
                          ? `. ${row.result} (${ago(row.last_run)})`
                          : ". هنوز خوانده نشده؛ در زمان قطعی خودکار خوانده می‌شود"
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-soft">چیزی اضافه نکرده‌اید.</p>
            )}
          </section>
          <section>
            <h2 className="font-bold">سایت‌ها از کجا آمده‌اند؟</h2>
            <table className="mt-2 w-full text-sm">
              <thead className="text-soft">
                <tr className="border-b border-line">
                  <th scope="col" className="py-2 text-start font-medium">منبع</th>
                  <th scope="col" className="py-2 text-end font-medium">سایت</th>
                  <th scope="col" className="py-2 text-end font-medium">باز می‌شود</th>
                </tr>
              </thead>
              <tbody>
                {data.lists.map((list) => (
                  <tr key={list.name} className="border-b border-line">
                    <td className="py-2"><bdi>{sourceName(list.name)}</bdi></td>
                    <td className="py-2 text-end tabular-nums">{fa(list.n)}</td>
                    <td className="py-2 text-end tabular-nums">{fa(list.working)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      ) : null}
    </>
  );
}
