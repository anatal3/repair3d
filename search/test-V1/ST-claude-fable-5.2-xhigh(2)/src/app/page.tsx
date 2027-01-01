import Link from "next/link";
import { DecisionForm } from "@/components/decision-form";
import { CHOICE_LABELS, TOPIC_LABELS } from "@/lib/labels";
import { COMPONENT_FA, COMPONENT_IDS, TEST_IDS, listDecisions, loadComponents, loadSummary } from "@/lib/analysis";

export const dynamic = "force-dynamic";

const CELL: Record<string, { mark: string; cls: string; label: string }> = {
  PASS: { mark: "✔", cls: "bg-emerald-100 text-emerald-800", label: "قبول" },
  PARTIAL: { mark: "◐", cls: "bg-amber-100 text-amber-800", label: "نیمه" },
  FAIL: { mark: "✘", cls: "bg-rose-100 text-rose-800", label: "رد" },
  ERROR: { mark: "E", cls: "bg-rose-100 text-rose-800", label: "خطا" },
  NO_INTERFACE: { mark: "—", cls: "bg-slate-100 text-slate-500", label: "بدون رابط" },
  INCONCLUSIVE: { mark: "?", cls: "bg-slate-100 text-slate-600", label: "نامعلوم" },
};
const NONE = { mark: "·", cls: "bg-slate-50 text-slate-400", label: "اجرا نشد" };

function scoreClass(score: number): string {
  if (score >= 4.5) return "bg-emerald-200 text-emerald-950";
  if (score >= 3.5) return "bg-emerald-100 text-emerald-900";
  if (score >= 2.5) return "bg-amber-100 text-amber-900";
  if (score >= 1.5) return "bg-orange-100 text-orange-900";
  return "bg-rose-100 text-rose-900";
}

const short = (folder: string) => folder.replace(/^S-/, "");

export default async function HomePage() {
  const summary = loadSummary();
  const { scores, components } = loadComponents();
  const decisions = await listDecisions();
  const folders = Object.keys(scores).length ? Object.keys(scores) : Object.keys(summary);
  const violations = folders
    .map((folder) => {
      const run = summary[folder];
      const items = [
        ...(run?.foreign_dns_resolvers_queried ?? []).map((ip) => `پرس‌وجوی DNS به ${ip}`),
        ...(run?.google_cloudflare_cdn_names ?? []).map((name) => `نام ${name}`),
        ...(run?.foreign_dns_provider_ip_contacted ?? []).map((target) => `اتصال به ${target}`),
      ];
      return { folder, items };
    })
    .filter((entry) => entry.items.length > 0);
  const th = "border-b border-slate-200 px-2 py-2 text-center text-xs font-semibold text-slate-600";

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">فقط تحلیل — منتظر تأیید شما</p>
            <h1 className="mt-3 text-2xl font-bold leading-10 text-slate-950 sm:text-3xl">۱۵ پیاده‌سازی، یک کیت آزمون، یک پیشنهاد</h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-700">
              همهٔ زیرپوشه‌های <code dir="ltr">search/</code> در یک شبکهٔ ساختگیِ بسته (بدون خروج حتی یک بسته) با ۱۷ آزمون یکسان اجرا شدند. هیچ پیاده‌سازی‌ای ادغام، اصلاح یا
              بازنویسی نشده است.
            </p>
          </div>
          <div className="flex gap-2 text-sm">
            <Link href="/doc/report" className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-700">گزارش کامل</Link>
            <Link href="/doc/plan" className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50">برنامهٔ سرهم‌کردن</Link>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold text-emerald-800">پایهٔ پیشنهادی</p>
            <p className="mt-1 text-lg font-bold text-emerald-950" dir="ltr">opus-5.6-max(3)</p>
            <p className="mt-2 text-sm leading-6 text-emerald-900">۱۶ از ۱۷؛ بدون نام یا نشانی گوگل/CDN/DNS خارجی؛ مرز تمیز بین رابط و موتور. بدون dnsx و httpx کار نمی‌کند.</p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
            <p className="text-xs font-semibold text-sky-800">نفر دوم</p>
            <p className="mt-1 text-lg font-bold text-sky-950" dir="ltr">opus-5.6-max</p>
            <p className="mt-2 text-sm leading-6 text-sky-900">۱۶ از ۱۷ و برچسب‌گذاریِ آزموده؛ ولی Scrapy/Twisted، SQLite ≥ 3.43 و بدون دادهٔ ساخته‌شده بالا نمی‌آید.</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <p className="text-xs font-semibold text-rose-800">بدترین خطا دیده شد</p>
            <p className="mt-2 text-sm leading-6 text-rose-900">
              دو پیاده‌سازی صفحهٔ بسیار کند را «در دسترس نیست» گزارش کردند: <span dir="ltr">gemini-3.8-flash-high</span> و <span dir="ltr">inkling-2-small</span>.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-lg font-bold text-slate-950">نتایج آزمون مشترک</h2>
        <p className="mt-1 text-sm text-slate-600">VERIFIED — هر خانه را با نگه‌داشتن نشانگر ببینید. جزئیات و استثناها در گزارش کامل، بخش ۳.</p>
        <div className="mt-4 overflow-x-auto" dir="ltr">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} text-left`}>implementation</th>
                {TEST_IDS.map((id) => (
                  <th key={id} className={th}>{id}</th>
                ))}
                <th className={th}>pass</th>
                <th className={th}>first result (s)</th>
                <th className={th}>RSS (MB)</th>
              </tr>
            </thead>
            <tbody>
              {folders.map((folder) => {
                const run = summary[folder];
                return (
                  <tr key={folder} className="border-b border-slate-100">
                    <td className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-slate-900">{short(folder)}</td>
                    {TEST_IDS.map((id) => {
                      const verdict = run?.verdicts?.[id];
                      const cell = (verdict && CELL[verdict]) || NONE;
                      const note = run?.notes?.[id];
                      return (
                        <td key={id} className="px-0.5 py-1 text-center">
                          <span title={`${id}: ${cell.label}${note ? ` — ${note}` : ""}`} className={`inline-flex h-7 w-8 items-center justify-center rounded-md text-sm font-bold ${cell.cls}`}>
                            {cell.mark}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-center font-semibold text-slate-900">{run?.ran ? `${run.pass ?? 0}/17` : "–"}</td>
                    <td className="px-2 py-1 text-center text-slate-700">{run?.time_to_first_result_s ?? "–"}</td>
                    <td className="px-2 py-1 text-center text-slate-700">{run?.rss_mb ?? "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
          {Object.values(CELL).concat(NONE).map((cell) => (
            <span key={cell.label} className="inline-flex items-center gap-1">
              <span className={`inline-flex h-5 w-6 items-center justify-center rounded ${cell.cls}`}>{cell.mark}</span>
              {cell.label}
            </span>
          ))}
        </p>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-lg font-bold text-slate-950">امتیاز مؤلفه‌ها (۰ تا ۵)</h2>
        <p className="mt-1 text-sm text-slate-600">خانه‌های با حاشیهٔ خط‌چین فقط READ هستند (کد خوانده شد، اجرا نشد).</p>
        <div className="mt-4 overflow-x-auto" dir="ltr">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} text-left`}>implementation</th>
                {COMPONENT_IDS.map((id) => (
                  <th key={id} className={th} title={COMPONENT_FA[id]}>
                    <span className="block">{id}</span>
                    <span className="block text-[10px] font-normal text-slate-500" dir="rtl">{COMPONENT_FA[id]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {folders.map((folder) => (
                <tr key={folder} className="border-b border-slate-100">
                  <td className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-slate-900">{short(folder)}</td>
                  {COMPONENT_IDS.map((id) => {
                    const entry = scores[folder]?.[id];
                    if (!entry) return <td key={id} className="px-1 py-1 text-center text-slate-400">·</td>;
                    const read = entry.evidence !== "VERIFIED";
                    return (
                      <td key={id} className="px-0.5 py-1 text-center">
                        <span title={`${COMPONENT_FA[id]} — ${entry.evidence}`} className={`inline-flex h-7 w-10 items-center justify-center rounded-md text-xs font-bold ${scoreClass(entry.score)} ${read ? "border border-dashed border-slate-500" : ""}`}>
                          {entry.score}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-lg font-bold text-slate-950">نقض «بدون Google / DNS خارجی»</h2>
          <p className="mt-1 text-sm text-slate-600">از لاگ بسته‌های شبکه (نه از ادعای برنامه).</p>
          {violations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">داده‌ای برای نمایش نیست.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {violations.map((entry) => (
                <li key={entry.folder} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-semibold text-slate-900" dir="ltr">{short(entry.folder)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {entry.items.map((item) => (
                      <span key={item} className="rounded-full bg-rose-50 px-2.5 py-1 text-xs text-rose-800 ring-1 ring-rose-200">{item}</span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-lg font-bold text-slate-950">تصمیم شما</h2>
          <p className="mt-1 text-sm text-slate-600">فاز بعد تا تأیید شما شروع نمی‌شود. تصمیم‌ها در پایگاه داده می‌مانند.</p>
          <div className="mt-4">
            <DecisionForm />
          </div>
          <ul className="mt-5 space-y-2">
            {decisions.length === 0 && <li className="rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500">هنوز تصمیمی ثبت نشده است.</li>}
            {decisions.map((row) => (
              <li key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{TOPIC_LABELS[row.topic] ?? row.topic}</span>
                  <span className={row.decision === "approve" ? "rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800" : row.decision === "reject" ? "rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-800" : "rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800"}>
                    {CHOICE_LABELS[row.decision] ?? row.decision}
                  </span>
                </div>
                {row.note && <p className="mt-1 whitespace-pre-wrap leading-6 text-slate-700">{row.note}</p>}
                <p className="mt-1 text-xs text-slate-400" dir="ltr">{new Date(row.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-lg font-bold text-slate-950">قطعه‌های قابل استفادهٔ دوباره</h2>
        <p className="mt-1 text-sm text-slate-600"><code dir="ltr">analysis/components.json</code> — {components.length} قطعه</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2" dir="ltr">
          {components.map((part) => (
            <div key={part.id} className="rounded-xl border border-slate-200 p-4 text-left">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">{part.component}</p>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold ${scoreClass(part.score)}`}>{part.score}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{part.source_folder} · {part.evidence_level} · {part.extraction_difficulty}</p>
              <p className="mt-2 break-words font-mono text-[11px] leading-5 text-slate-700">{part.paths.join("  ·  ")}</p>
              <p className="mt-2 text-xs leading-5 text-slate-600">{part.evidence}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
