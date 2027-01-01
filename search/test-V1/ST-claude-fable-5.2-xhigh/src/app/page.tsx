import Link from "next/link";
import { Markdown } from "@/components/Markdown";
import {
  listResults, readJson, readText, type ComponentEntry, type Scores, type SummaryRow, type Verdict,
} from "@/lib/analysis";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "summary", label: "خلاصه" },
  { id: "report", label: "گزارش (REPORT.md)" },
  { id: "plan", label: "نقشهٔ مونتاژ" },
  { id: "components", label: "اجزای قابل‌استفاده" },
  { id: "kit", label: "کیت آزمون و نتایج خام" },
] as const;

const TESTS: [string, string][] = [
  ["T01_healthy", "سالم"], ["T02_slow", "کند"], ["T03_broken_assets", "منابع خراب"], ["T04a_captcha", "CAPTCHA"],
  ["T04b_http403", "403"], ["T04c_http503", "503"], ["T05a_filter_iframe_http200", "فیلتر iframe"],
  ["T05b_filter_dns_10_10_34", "فیلتر DNS"], ["T06_unreachable_recheck", "بی‌پاسخ"], ["T07_deep_pytorch_4_links", "pytorch عمق ۴"],
  ["T08_second_search_local", "جستجوی دوم"], ["T09_pause_resume", "توقف/ادامه"], ["T10_overrides_survive_recheck", "بازنویسی‌ها"],
  ["T11_persian_variants", "فارسی"], ["T12_outgoing_connections", "اتصال خروجی"],
];

const VERDICT_STYLE: Record<Verdict, string> = {
  PASS: "bg-emerald-100 text-emerald-800",
  FAIL: "bg-rose-100 text-rose-800",
  PARTIAL: "bg-amber-100 text-amber-800",
  ERROR: "bg-orange-100 text-orange-800",
  NOT_RUN: "bg-slate-100 text-slate-400",
};
const VERDICT_MARK: Record<Verdict, string> = { PASS: "✓", FAIL: "✗", PARTIAL: "◐", ERROR: "!", NOT_RUN: "–" };

const scoreStyle = (n: number | null) =>
  n === null ? "bg-slate-100 text-slate-400"
    : n >= 5 ? "bg-emerald-600 text-white"
      : n >= 4 ? "bg-emerald-200 text-emerald-900"
        : n >= 3 ? "bg-amber-100 text-amber-900"
          : n >= 2 ? "bg-orange-200 text-orange-900"
            : "bg-rose-200 text-rose-900";

function Missing({ name }: { name: string }) {
  return <p className="rounded-lg bg-amber-50 p-4 text-amber-900">فایل <code dir="ltr">{name}</code> هنوز در پوشهٔ analysis/ ساخته نشده است.</p>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const tab = TABS.some((t) => t.id === rawTab) ? rawTab! : "summary";
  const [summary, scores] = await Promise.all([
    readJson<Record<string, SummaryRow>>("testkit/results/summary.json"),
    readJson<Scores>("scores.json"),
  ]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <header className="rounded-2xl bg-gradient-to-l from-teal-800 to-slate-900 p-6 text-white shadow">
        <p className="text-sm text-teal-200">فاز تحلیل — بدون ادغام، اصلاح یا بازنویسی</p>
        <h1 className="mt-1 text-2xl font-bold leading-10">تحلیل ۱۵ پیاده‌سازی «موتور جستجوی اینترانت ویژهٔ زمان قطعی»</h1>
        <p className="mt-2 max-w-4xl text-sm leading-7 text-slate-200">
          مخزن <span dir="ltr">anatal3/repair3d</span>، پوشهٔ <span dir="ltr">search/</span>. همهٔ داوری‌ها بر پایهٔ کدی است که خوانده و اجرا شده؛
          هر ادعا با برچسب VERIFIED / READ / CLAIMED مشخص شده است. این صفحه فقط فایل‌های پوشهٔ <span dir="ltr">analysis/</span> را نمایش می‌دهد.
        </p>
      </header>

      <nav className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "summary" ? "/" : `/?tab=${t.id}`}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${tab === t.id ? "bg-teal-700 text-white shadow" : "bg-white text-slate-700 hover:bg-teal-50"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <section className="mt-4 rounded-2xl bg-white p-5 shadow-sm">
        {tab === "summary" && <Summary summary={summary} scores={scores} />}
        {tab === "report" && <Doc name="REPORT.md" />}
        {tab === "plan" && <Doc name="ASSEMBLY_PLAN.md" />}
        {tab === "components" && <Components />}
        {tab === "kit" && <Kit />}
      </section>

      <footer className="mt-4 text-center text-xs text-slate-500">
        فایل‌های خام: <a className="underline" href="/api/analysis/REPORT.md">REPORT.md</a> ·{" "}
        <a className="underline" href="/api/analysis/ASSEMBLY_PLAN.md">ASSEMBLY_PLAN.md</a> ·{" "}
        <a className="underline" href="/api/analysis/components.json">components.json</a> ·{" "}
        <a className="underline" href="/api/analysis/summary.json">summary.json</a>
      </footer>
    </main>
  );
}

async function Doc({ name }: { name: string }) {
  const text = await readText(name);
  return text ? <Markdown source={text} /> : <Missing name={name} />;
}

function Summary({ summary, scores }: { summary: Record<string, SummaryRow> | null; scores: Scores | null }) {
  const rows = summary ? Object.entries(summary) : [];
  const ran = rows.filter(([, r]) => r.ran && r.starts).length;
  const perfect = rows.filter(([, r]) => r.pass === TESTS.length).map(([n]) => n);
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4">
          <div className="text-3xl font-bold text-teal-800">{rows.length || "–"}</div>
          <div className="text-sm text-slate-600">پیاده‌سازی فهرست و بررسی شد</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <div className="text-3xl font-bold text-teal-800">{ran}</div>
          <div className="text-sm text-slate-600">در کیت آزمون مشترک بالا آمد و آزموده شد</div>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <div className="text-lg font-bold text-teal-800" dir="ltr">{perfect.join(" · ") || "–"}</div>
          <div className="text-sm text-slate-600">همهٔ {TESTS.length} آزمون را گذراندند</div>
        </div>
      </div>

      <div>
        <h2 className="mb-1 text-lg font-bold">۱) نتایج کیت آزمون مشترک (اجراشده — VERIFIED)</h2>
        <p className="mb-3 text-sm leading-7 text-slate-600">
          سایت‌های ساختگی محلی در یک فضای نام شبکهٔ ایزوله (شبیه‌ساز «ایران هنگام قطعی»). ✓ قبول · ✗ رد · ◐ نیمه · – اجرا نشد.
        </p>
        {rows.length === 0 ? <Missing name="testkit/results/summary.json" /> : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-2 py-2 text-start">پیاده‌سازی</th>
                  {TESTS.map(([id, label]) => <th key={id} className="px-1 py-2 font-medium" title={id}>{label}</th>)}
                  <th className="px-2 py-2">قبول</th>
                  <th className="px-2 py-2">RAM (MB)</th>
                  <th className="px-2 py-2">اولین نتیجه (s)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, r]) => (
                  <tr key={name} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px]" dir="ltr">{name}</td>
                    {TESTS.map(([id]) => {
                      const v: Verdict = r.ran && r.starts ? (r.verdicts?.[id] ?? "NOT_RUN") : "NOT_RUN";
                      return (
                        <td key={id} className="px-0.5 py-1 text-center">
                          <span className={`inline-block w-7 rounded py-0.5 font-bold ${VERDICT_STYLE[v]}`}>{VERDICT_MARK[v]}</span>
                        </td>
                      );
                    })}
                    <td className="px-2 text-center font-bold">{r.ran && r.starts ? `${r.pass}/${TESTS.length}` : "–"}</td>
                    <td className="px-2 text-center" dir="ltr">{r.rss_mb ? String(r.rss_mb) : "–"}</td>
                    <td className="px-2 text-center" dir="ltr">{r.first_result_s ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-1 text-lg font-bold">۲) امتیاز اجزا (۰ تا ۵)</h2>
        <p className="mb-3 text-sm leading-7 text-slate-600">سطح شاهد هر ستون در گزارش آمده است؛ خانهٔ خالی یعنی «قابل داوری نبود».</p>
        {!scores ? <Missing name="scores.json" /> : (
          <>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-2 py-2 text-start">پیاده‌سازی</th>
                    {Object.entries(scores.components).map(([k, v]) => <th key={k} className="px-1 py-2" title={v}>{k}</th>)}
                    <th className="px-2 py-2 text-start">اجرا می‌شود؟</th>
                    <th className="px-2 py-2">کیت</th>
                  </tr>
                </thead>
                <tbody>
                  {scores.implementations.map((im) => (
                    <tr key={im.folder} className="border-t border-slate-100">
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px]" dir="ltr" title={im.stack}>{im.short}</td>
                      {Object.keys(scores.components).map((k) => (
                        <td key={k} className="px-0.5 py-1 text-center">
                          <span className={`inline-block w-7 rounded py-0.5 font-bold ${scoreStyle(im.scores[k] ?? null)}`}>{im.scores[k] ?? "–"}</span>
                        </td>
                      ))}
                      <td className="px-2 py-1 text-[11px] leading-5 text-slate-700">{im.runs}</td>
                      <td className="whitespace-nowrap px-2 text-center font-bold" dir="ltr">{im.kit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(scores.components).map(([k, v]) => (
                <li key={k}><b className="text-slate-800">{k}</b> — {v} <span className="text-slate-400">({scores.evidence[k]})</span></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

async function Components() {
  const list = await readJson<ComponentEntry[]>("components.json");
  if (!list) return <Missing name="components.json" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-slate-50 text-slate-700">
          <tr>
            {["جزء", "عنوان", "منبع", "مسیرها", "امتیاز", "نقش", "وابستگی‌ها", "استخراج", "شاهد"].map((h) => (
              <th key={h} className="border-b border-slate-200 px-2 py-2 text-start font-semibold">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 align-top">
              <td className="px-2 py-2 font-bold text-teal-800">{c.component}</td>
              <td className="px-2 py-2">{c.title}<div className="mt-1 text-xs leading-5 text-slate-500">{c.notes}</div></td>
              <td className="px-2 py-2 font-mono text-xs" dir="ltr">{c.source_folder}</td>
              <td className="px-2 py-2 font-mono text-[11px] leading-5" dir="ltr">{c.paths.map((p) => <div key={p}>{p}</div>)}</td>
              <td className="px-2 py-2 text-center"><span className={`inline-block w-7 rounded py-0.5 font-bold ${scoreStyle(c.score)}`}>{c.score}</span></td>
              <td className="px-2 py-2 text-xs">{c.role}</td>
              <td className="px-2 py-2 text-xs" dir="ltr">{c.dependencies.join(", ")}</td>
              <td className="px-2 py-2 text-xs">{c.extraction}</td>
              <td className="px-2 py-2 text-xs font-semibold">{c.evidence}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Kit() {
  const [readme, files] = await Promise.all([readText("testkit/README.md"), listResults()]);
  return (
    <div className="space-y-6">
      {readme ? <Markdown source={readme} /> : <Missing name="testkit/README.md" />}
      <div>
        <h2 className="mb-2 text-lg font-bold">نتایج خام</h2>
        <ul className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3" dir="ltr">
          {files.map((f) => (
            <li key={f}>
              <a className="font-mono text-xs text-teal-700 underline" href={`/api/analysis/${encodeURIComponent(f)}`}>{f}</a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
