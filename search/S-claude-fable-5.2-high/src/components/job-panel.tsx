"use client";

import { useState } from "react";
import { fa, readable } from "@/lib/format";
import type { JobView } from "@/lib/types";
import { DepthLadder } from "./depth-ladder";
import { useShared } from "./shell";
import { Ago, Button, field } from "./ui";

const PHASE: Record<string, string> = {
  db: "جستجو در پایگاه و پیوندهای شناخته‌شده",
  crawl: "باز کردن صفحه‌ها و پیوندهایشان",
};
const SKIPPED: Record<string, string> = {
  depth_limit: "پیوند به‌خاطر سقف عمق",
  site_limit: "پیوند به‌خاطر سقف صفحات سایت",
  same_shape: "پیوند هم‌شکل و تکراری",
  trap: "پیوند بی‌پایان",
  listing: "پیوند از فهرست‌های بسیار بزرگ (نامشان نمایه شد)",
  robots: "صفحه به‌خواست سایت (robots.txt)",
  failed: "صفحه که پاسخ نداد",
};

interface Props {
  job: JobView | null;
  start: (limits?: Record<string, number>) => Promise<void>;
  reload: () => Promise<void>;
}

export function JobPanel({ job, start, reload }: Props) {
  const { locked, act } = useShared();
  const [limits, setLimits] = useState<JobView["limits"]>(job?.limits ?? { max_depth: 8, max_pages: 2000, stop_after_hits: 5 });
  const active = job?.state === "running" || job?.state === "queued";
  const steer = async (action: string) => {
    const next = { ...limits };
    if (job?.state === "done") {    // "explore more" must have room for more
      if (next.stop_after_hits <= job.hits) next.stop_after_hits = job.hits + 5;
      if (next.max_pages <= job.pages) next.max_pages = job.pages + 2000;
    }
    if (await act(`/api/jobs/${job!.id}`, "PATCH", { action, limits: next })) await reload();
  };

  let status = "هنوز کاوشی انجام نشده است";
  if (job) {
    if (active && locked) status = "معلق تا تأیید دوبارهٔ قطعی";
    else if (job.want === "pause" && active) status = "در حال توقف…";
    else if (job.state === "queued") status = "در صف";
    else if (job.state === "running") status = PHASE[job.phase] ?? "در حال آغاز";
    else if (job.state === "paused") status = "متوقف؛ از همان‌جا ادامه می‌یابد";
    else if (job.state === "stopped") status = "پایان داده شد";
    else if (job.state === "failed") status = "ناتمام ماند";
    else status = job.message || "پایان یافت";
  }

  const facts: [string, number][] = !job ? [] : [
    ["صفحهٔ بازشده", job.pages],
    ["نتیجه", job.hits],
    job.live ? ["در صف", job.live.queue] : ["بیشترین عمق", job.maxDepth],
  ];

  return (
    <aside className="h-fit border border-line bg-pane p-5 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-label="کاوش عمیق">
      <h2 className="font-semibold">کاوش عمیق</h2>
      <p className="text-soft" aria-live="polite">{status}{job?.finishedAt && !active ? <>، <Ago at={job.finishedAt} /></> : null}</p>
      {!job && locked && <p className="mt-1 text-sm text-soft">کاوش فقط هنگام قطعی تأییدشده آغاز می‌شود.</p>}
      {active && !locked && job?.message && <p className="text-sm text-soft">{job.message}</p>}
      {job?.state === "failed" && job.message && <p className="mt-1 text-madder">{job.message}</p>}

      {job && (
        <>
          <dl className="my-4 grid grid-cols-3 gap-px bg-line text-center">
            {facts.map(([name, n]) => (
              <div key={name} className="flex flex-col-reverse bg-pane py-1">
                <dt className="text-sm text-soft">{name}</dt>
                <dd className="text-lg font-semibold">{fa(n)}</dd>
              </div>
            ))}
          </dl>
          <div className={active ? "" : "hidden lg:block"}><DepthLadder job={job} /></div>
          {active && job.live && (
            <div className="mt-4 text-sm">
              {job.live.waiting > 0 && <p className="text-soft">{fa(job.live.waiting)} صفحه منتظر تأیید دوبارهٔ قطعی است و هنوز ثبت نشده.</p>}
              {job.live.open.map((url) => <p key={url} className="latin truncate text-soft">{readable(url)}</p>)}
            </div>
          )}
          {!active && job.below > 0 && (
            <p className="mt-3 text-sm text-soft">{fa(job.below)} پیوند پایین‌تر از سقف عمق باز نشد. سقف را بالا ببرید و «کاوش بیشتر» را بزنید.</p>
          )}
          {job.live && Object.entries(job.live.skipped).some(([k]) => SKIPPED[k]) && (
            <ul className="mt-3 text-sm text-soft">
              {Object.entries(job.live.skipped).map(([k, n]) => SKIPPED[k] && <li key={k}>{fa(n)} {SKIPPED[k]} باز نشد</li>)}
            </ul>
          )}
        </>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {active && <Button disabled={locked || job.want === "pause"} onClick={() => steer("pause")}>توقف موقت</Button>}
        {active && <Button disabled={locked} onClick={() => steer("stop")}>پایان</Button>}
        {(job?.state === "paused" || job?.state === "failed") && <Button look="solid" disabled={locked} onClick={() => steer("resume")}>ادامه</Button>}
        {job?.state === "done" && <Button look="solid" disabled={locked} onClick={() => steer("resume")}>کاوش بیشتر</Button>}
        {(!job || job.state === "stopped") && <Button look="solid" disabled={locked} onClick={() => start({ ...limits })}>آغاز کاوش</Button>}
      </div>

      {!active && (
        <details className="mt-4">
          <summary className="w-fit text-soft underline underline-offset-4">محدودیت‌های این کاوش</summary>
          <div className="mt-3 space-y-3">
            {([["max_depth", "بیشترین عمق پیوند", 40], ["max_pages", "بیشترین تعداد صفحه", 200000], ["stop_after_hits", "توقف پس از چند نتیجه", 1000]] as const).map(([key, label, max]) => (
              <label key={key} className="grid grid-cols-[1fr_6.5rem] items-center gap-3">
                {label}
                <input type="number" min={1} max={max} value={limits[key]} onChange={(e) => setLimits({ ...limits, [key]: Number(e.target.value) })} className={field} />
              </label>
            ))}
          </div>
        </details>
      )}
    </aside>
  );
}
