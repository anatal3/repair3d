"use client";

import { useShell } from "./shell";
import { ago, fa, type Job } from "@/lib/client";

function stateOf(job: Job, canRecord: boolean): string {
  if (job.state === "running") return canRecord ? "در حال خواندن سایت‌ها" : "منتظر تأیید قطعی";
  if (job.state === "paused") return "ایستاده";
  if (job.state === "stopped") return "پایان داده شد";
  if (job.state === "failed") return "با خطا متوقف شد";
  if (job.note === "found") return "به اندازه‌ی کافی پیدا شد";
  if (job.note === "limit") return "به سقف تعداد صفحه رسید";
  return "هر چه می‌شناختیم خوانده شد";
}

function bertina(state: string | null): string {
  if (!state) return "پرسیده نشده";
  if (state.startsWith("ok:")) return `${fa(Number(state.slice(3)))} نتیجه داد`;
  if (state === "empty") return "نتیجه‌ای نداد";
  if (state === "unreachable") return "پاسخ نداد";
  return `خطا داد (${state.slice(6)})`;
}

/** The live crawl for one term, with every control it needs. */
export function JobPanel({ term, job, found, onChange }: { term: string; job: Job | null; found: number; onChange: () => void }) {
  const { send, canRecord } = useShell();
  const act = async (path: string, body: unknown = {}) => {
    await send(path, body);
    onChange();
  };

  if (!job) {
    return (
      <section className="rounded-md bg-sheet p-5">
        <h2 className="text-lg font-bold">خواندن سایت‌ها</h2>
        <p className="mt-1 text-ink-2">
          {found
            ? "این پاسخ از صفحه‌هایی است که قبلاً خوانده شده‌اند."
            : "برای پیدا کردن این واژه، سایت‌ها و پیوندهای درونشان یکی‌یکی باز می‌شوند."}
        </p>
        <button type="button" className="btn btn-main mt-4 w-full" disabled={!canRecord} onClick={() => act("/jobs", { term })}>
          {found ? "در جاهای بیشتری بگرد" : "شروع خواندن"}
        </button>
        {!canRecord && <p className="mt-2 text-sm text-ink-2">فقط وقتی قطعی تأیید شده باشد شروع می‌شود.</p>}
      </section>
    );
  }

  const live = job.state === "running" && canRecord;
  const share = Math.min(100, (100 * job.scanned) / job.maxPages);
  return (
    <section className="rounded-md bg-sheet p-5" aria-label="خواندن سایت‌ها">
      <h2 className="text-lg font-bold">{stateOf(job, canRecord)}</h2>

      <div className="relative mt-3 h-2 overflow-hidden rounded-sm bg-ground" role="progressbar" aria-valuemin={0} aria-valuemax={job.maxPages} aria-valuenow={job.scanned} aria-label="صفحه‌های خوانده‌شده">
        <span className="absolute inset-y-0 start-0 bg-firuze transition-[width] duration-500" style={{ width: `${share}%` }} />
        {live && <span className="absolute inset-y-0 start-0 w-1/4 bg-firuze-pale opacity-70 [animation:reading_1.6s_linear_infinite]" />}
      </div>
      <p className="mt-1 text-sm text-ink-2">
        {fa(job.scanned)} صفحه از سقف {fa(job.maxPages)}
      </p>

      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 text-[0.95rem]">
        <Row name="سایت‌هایی که این واژه را دارند" value={fa(job.sitesHit)} strong />
        <Row name="صفحه‌های در نوبت" value={fa(job.waiting)} />
        <Row name="صفحه‌های بازنشده" value={fa(job.errors)} />
        {job.robots > 0 && <Row name="به خواست سایت خوانده نشد" value={fa(job.robots)} />}
        <Row name="برتینا" value={bertina(job.bertina)} />
        <Row name="بیشترین عمق" value={`${fa(job.maxDepth)} پیوند`} />
      </dl>

      {live && job.current && (
        <p className="mt-4 border-t border-line pt-3 text-sm">
          <span className="text-ink-2">الان</span>
          <span className="ltr block truncate" title={job.current}>
            {job.current.replace(/^https?:\/\//, "")}
          </span>
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {job.state === "running" && (
          <button type="button" className="btn grow" disabled={!canRecord} onClick={() => act(`/jobs/${job.id}/pause`)}>
            مکث
          </button>
        )}
        {(job.state === "paused" || job.state === "failed") && (
          <button type="button" className="btn btn-main grow" disabled={!canRecord} onClick={() => act(`/jobs/${job.id}/resume`)}>
            ادامه
          </button>
        )}
        {(job.state === "running" || job.state === "paused") && (
          <button type="button" className="btn btn-stop grow" disabled={!canRecord} onClick={() => act(`/jobs/${job.id}/stop`)}>
            پایان
          </button>
        )}
        {job.state === "done" && (
          <button type="button" className="btn btn-main grow" disabled={!canRecord} onClick={() => act(`/jobs/${job.id}/deeper`)}>
            عمیق‌تر بگرد
          </button>
        )}
        {job.state === "stopped" && (
          <button type="button" className="btn btn-main grow" disabled={!canRecord} onClick={() => act("/jobs", { term })}>
            از نو بگرد
          </button>
        )}
      </div>
      {job.state === "failed" && <p className="ltr mt-3 text-sm text-anar">{job.note}</p>}
    </section>
  );
}

function Row({ name, value, strong }: { name: string; value: string; strong?: boolean }) {
  return (
    <>
      <dt className={strong ? "" : "text-ink-2"}>{name}</dt>
      <dd className={`text-end ${strong ? "font-bold" : ""}`}>{value}</dd>
    </>
  );
}

export function JobLine({ job }: { job: Job }) {
  const { canRecord } = useShell();
  return (
    <li className="border-t border-line first:border-t-0">
      <a href={`/?q=${encodeURIComponent(job.term)}`} className="group grid gap-x-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
        <span dir="auto" className="truncate text-lg font-bold text-firuze-deep group-hover:underline">
          {job.term}
        </span>
        <span className="text-sm text-ink-2">
          {stateOf(job, canRecord)}، {ago(job.updatedAt)}
        </span>
        <span className="text-sm">
          {job.sitesHit ? `در ${fa(job.sitesHit)} سایت پیدا شد` : `در ${fa(job.scanned)} صفحه پیدا نشد`}
        </span>
      </a>
    </li>
  );
}
