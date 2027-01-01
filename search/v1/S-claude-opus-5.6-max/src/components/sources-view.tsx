"use client";

import { useState, type FormEvent } from "react";
import { Failure, PageTitle, useShell } from "./shell";
import { SOURCE_FA, ago, fa, moment, useEngine } from "@/lib/client";

type Source = {
  id: number;
  url: string;
  kind: "url" | "directory";
  state: "waiting" | "done" | "failed";
  found: number;
  note: string | null;
  added_at: number;
  extracted_at: number | null;
};
type Data = { sources: Source[]; lists: { source: string; n: number; working: number }[] };

export function SourcesView() {
  const { send, canRecord, status } = useShell();
  const { data, error, refresh } = useEngine<Data>("/sources", 4000);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"url" | "directory">("url");

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const answer = await send<{ added: number; problems: string[] }>("/sources", { url: text, kind });
    if (answer) {
      setText(answer.problems.map((p) => p.split(": ")[0]).join("\n"));
      refresh();
    }
  };

  return (
    <>
      <PageTitle note="سایت‌ها فقط از چهار راه وارد می‌شوند: فهرست‌های اولیه، پیوندهای سایت‌های بررسی‌شده، نشانی‌هایی که خودتان می‌دهید، و برتینا.">
        منابع
      </PageTitle>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <form onSubmit={add} className="grid gap-4">
            <div>
              <label htmlFor="urls" className="font-bold">
                نشانی‌ها
              </label>
              <p className="text-sm text-ink-2">هر نشانی در یک خط</p>
              <textarea id="urls" dir="ltr" rows={4} required value={text} onChange={(event) => setText(event.target.value)} className="field mt-1 font-mono" placeholder={"https://example.ir/links"} />
            </div>
            <fieldset className="grid gap-1">
              <legend className="font-bold">چه کنیم؟</legend>
              <Choice name="kind" checked={kind === "url"} onChange={() => setKind("url")}>
                همین سایت بررسی شود
              </Choice>
              <Choice name="kind" checked={kind === "directory"} onChange={() => setKind("directory")}>
                این صفحه یک فهرست است؛ سایت‌هایی که معرفی کرده هم اضافه شوند
              </Choice>
            </fieldset>
            <div>
              <button type="submit" className="btn btn-main" disabled={!canRecord || !text.trim()}>
                افزودن
              </button>
              {!canRecord && (
                <p className="mt-2 text-sm text-ink-2">
                  الان ثبت ممکن نیست. پیش از قطعی، نشانی‌ها را در پرونده‌ی <code className="ltr">my-sources.txt</code> بسته‌ی نصب بنویسید.
                </p>
              )}
            </div>
          </form>

          <h2 className="mb-1 mt-10 text-lg font-bold">افزوده‌های شما</h2>
          {error && !data && <Failure error={error} />}
          {data?.sources.length === 0 && <p className="text-ink-2">هنوز چیزی اضافه نکرده‌اید.</p>}
          <ul>
            {data?.sources.map((source) => (
              <li key={source.id} className="grid gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="ltr block truncate text-firuze-deep hover:underline">
                    {source.url}
                  </a>
                  <p className="text-sm text-ink-2">{describe(source)}</p>
                </div>
                {source.state !== "waiting" && (
                  <button type="button" className="btn" disabled={!canRecord} onClick={async () => (await send(`/sources/${source.id}/reread`, {}), refresh())}>
                    دوباره بخوان
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        <section>
          <h2 className="text-lg font-bold">سایت‌ها از کجا آمده‌اند</h2>
          {status?.seedBuiltAt && <p className="text-sm text-ink-2">فهرست اولیه: {moment(status.seedBuiltAt)}</p>}
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-2">
            {data?.lists.map((list) => (
              <div key={list.source} className="contents">
                <dt>
                  <bdi>{SOURCE_FA[list.source] ?? list.source}</bdi>
                </dt>
                <dd className="text-end">
                  {fa(list.n)}
                  {list.working > 0 && <span className="text-sm text-ink-2">، {fa(list.working)} باز</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-ink-2">بودن در یک فهرست یعنی «شاید کار کند»؛ تا بررسی نشود، باز شمرده نمی‌شود.</p>
        </section>
      </div>
    </>
  );
}

function describe(source: Source): string {
  if (source.state === "waiting") return "در نوبت خواندن";
  const when = source.extracted_at ? ago(source.extracted_at) : "";
  if (source.kind === "directory") {
    return source.state === "done" ? `${fa(source.found)} سایت از آن درآمد، ${source.note}، ${when}` : `چیزی به دست نیامد: ${source.note}، ${when}`;
  }
  return [source.note, when].filter(Boolean).join("، ");
}

function Choice({ children, ...input }: { name: string; checked: boolean; onChange: () => void; children: string }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3">
      <input type="radio" className="size-5" {...input} />
      {children}
    </label>
  );
}
