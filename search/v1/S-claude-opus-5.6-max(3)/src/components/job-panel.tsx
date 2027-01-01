"use client";

import { useState } from "react";
import { EngineError, postJson } from "@/lib/client";
import { num } from "@/lib/format";
import type { Job } from "@/lib/types";

const endings: Record<string, string> = {
  "page-limit": "به سقف صفحه‌ها رسید",
  enough: "به تعداد کافی پیدا شد",
  exhausted: "همه‌ی پیوندهای در دسترس باز شد",
  error: "به‌خاطر خطای داخلی مکث شد",
  preempt: "مکث شد تا جست‌وجوی تازه‌تر اجرا شود",
};

export function jobSummary(job: Job): string {
  const pages = num(job.counters.pages ?? 0);
  if (job.state === "queued") return "در صف";
  if (job.state === "running") return `در حال اجرا، ${pages} صفحه خوانده شد`;
  if (job.state === "paused") return `مکث شده در ${pages} صفحه`;
  return `${num(job.found)} نتیجه در ${pages} صفحه`;
}

function headline(job: Job, recording: boolean): string {
  if (job.stopping) return job.stopping === "stop" ? "در حال پایان…" : "در حال مکث…";
  if (job.state === "queued") return "در صف";
  if (job.state === "paused") return endings[job.note] ?? "مکث شده";
  if (job.state === "stopped") return "پایان داده شد";
  if (job.state === "done") return endings[job.note] ?? "تمام شد";
  if (!recording) return "منتظر قطع بین‌الملل";
  if (job.phase === "bertina") return "پرسیدن از برتینا و باز کردن پیوندها";
  return job.phase === "crawl" ? "باز کردن پیوندها" : "جست‌وجو در صفحه‌های قبلی";
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

export function JobPanel({ job, recording, onChange }: { job: Job | null; recording: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  // On phones the numbers stay folded so that results are visible at once.
  const [unfolded, setUnfolded] = useState(false);
  const folded = unfolded ? "" : "hidden lg:block";

  const send = async (action: "pause" | "resume" | "stop") => {
    if (!job) return;
    setBusy(true);
    setFailure("");
    try {
      await postJson(`/jobs/${job.id}/${action}`);
      onChange();
    } catch (cause) {
      setFailure(cause instanceof EngineError ? cause.message : "انجام نشد.");
    } finally {
      setBusy(false);
    }
  };

  if (!job) {
    return (
      <section className="panel p-5 text-sm">
        <h2 className="text-base font-bold">جست‌وجوی عمیق</h2>
        <p className="mt-1 text-muted">
          {recording
            ? "در حال شروع…"
            : "وقتی بین‌الملل قطع شود، روزنه خودش سایت‌ها را باز می‌کند و پیوندها را دنبال می‌کند. الان فقط صفحه‌های ذخیره‌شده جست‌وجو می‌شوند."}
        </p>
      </section>
    );
  }

  const c = job.counters;
  const pages = c.pages ?? 0;
  const target = (c.pages_before ?? 0) + job.options.max_pages_per_search;
  const live = job.state === "running" || job.state === "queued";
  const skipped = [
    [c.robots, "صفحه را خود سایت در robots.txt بسته بود"],
    [c.unreadable, "صفحه کپچا، ورود یا خطا داشت"],
    [c.failed, "صفحه بعد از سه تلاش باز نشد"],
    [c.too_deep, "پیوند از سقف عمق گذشت"],
  ].filter(([count]) => count) as [number, string][];

  return (
    <section className="panel p-5 text-sm lg:sticky lg:top-5" aria-label="جست‌وجوی عمیق">
      <h2 className="text-base font-bold" aria-live="polite">
        {headline(job, recording)}
      </h2>
      <p className="mt-3 text-3xl leading-tight font-black">
        {num(pages)}
        <span className="ms-2 text-sm font-normal text-muted">صفحه از سقف {num(target)}</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mute-soft">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${Math.min(100, (pages / target) * 100)}%` }}
        />
      </div>
      <dl className={`mt-3 divide-y divide-line ${folded}`}>
        <Line label="پیدا شد" value={`${num(job.found)} صفحه`} />
        <Line label="سایت‌های خوانده‌شده" value={num(job.sites)} />
        <Line label="سایت‌های امتحان‌شده از پایگاه" value={num(c.checked ?? 0)} />
        <Line label="پیوند در صف" value={num(job.queue)} />
        <Line label="عمیق‌ترین پیوند" value={`${num(c.deepest ?? 0)} از ${num(job.options.max_depth)}`} />
        <Line label="نتیجه از برتینا" value={num(c.bertina ?? 0)} />
      </dl>
      {live && job.hosts_now.length > 0 && (
        <p className={`mt-3 text-muted ${folded}`}>
          الان:{" "}
          <bdi dir="ltr" className="font-mono text-xs break-all">
            {job.hosts_now.slice(0, 4).join("  ")}
          </bdi>
          {job.hosts_now.length > 4 && ` و ${num(job.hosts_now.length - 4)} سایت دیگر`}
        </p>
      )}
      {skipped.length > 0 && (
        <ul className={`mt-3 space-y-1 text-muted ${folded}`}>
          {skipped.map(([count, text]) => (
            <li key={text}>
              {num(count)} {text}.
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex gap-2">
        {live ? (
          <>
            <button className="btn flex-1" onClick={() => send("pause")} disabled={busy || !recording}>
              مکث
            </button>
            <button className="btn flex-1" onClick={() => send("stop")} disabled={busy || !recording}>
              پایان
            </button>
          </>
        ) : (
          <button className="btn btn-main flex-1" onClick={() => send("resume")} disabled={busy || !recording}>
            {job.state === "paused" ? "ادامه" : "باز کردن صفحه‌های بیشتر"}
          </button>
        )}
        <button className="btn lg:hidden" onClick={() => setUnfolded(!unfolded)} aria-expanded={unfolded}>
          جزئیات
        </button>
      </div>
      {failure && (
        <p className="mt-2 text-bad" role="alert">
          {failure}
        </p>
      )}
    </section>
  );
}
