import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { renderMarkdown } from "@/lib/md";

export const dynamic = "force-dynamic";

function readAnalysis(name: string): string {
  try {
    return readFileSync(path.join(process.cwd(), "analysis", name), "utf8");
  } catch {
    return `# ${name} در دسترس نیست\n\nفایل تحلیل در این استقرار یافت نشد.`;
  }
}

export default async function HomePage() {
  let dbOk = false;
  try {
    await db.execute(sql`select 1`);
    dbOk = true;
  } catch {
    dbOk = false;
  }
  const report = readAnalysis("REPORT.md");
  const plan = readAnalysis("ASSEMBLY_PLAN.md");
  let components: { id: string; source_folder: string; component: string; score: number; evidence: string; extraction: string }[] = [];
  try {
    const parsed = JSON.parse(readAnalysis("components.json")) as { components: typeof components };
    components = parsed.components;
  } catch { /* keep empty */ }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-10">
      <header className="rounded-3xl bg-slate-900 p-8 text-white">
        <p className="text-sm text-sky-300">فقط تحلیل — بدون ادغام یا اصلاح</p>
        <h1 className="mt-2 text-3xl font-black leading-10">تحلیل ۱۵ پیاده‌سازی جستجوی اینترانت</h1>
        <p className="mt-3 leading-8 text-slate-200">
          مخزن <span dir="ltr" className="text-sky-300">repair3d / search/</span> — ۱۵ زیرپوشه، یک تست اشتراکی، امتیازدهی جزءبه‌جزء با شواهد VERIFIED / READ / CLAIMED.
          پایگاه داده: {dbOk ? "متصل" : "ناموجود"}. جزئیات کامل در <span dir="ltr">analysis/REPORT.md</span> و <span dir="ltr">analysis/ASSEMBLY_PLAN.md</span>.
        </p>
        <p className="mt-3 leading-8 text-slate-300">
          نتیجهٔ کلیدی: پایگاه پیشنهادی <span dir="ltr" className="text-amber-300">S-claude-fable-5.2-max</span> — تنها موتور با ۴۶/۴۶ تست پذیرشِ اجراشده در sandbox. آپارات/باله در هیچ‌کدام پیاده نشده است.
        </p>
      </header>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-black">اجزای قابل استفاده (خلاصهٔ components.json)</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 text-right">
                <th className="px-3 py-2">منبع</th><th className="px-3 py-2">جزء</th><th className="px-3 py-2">امتیاز</th><th className="px-3 py-2">شاهد</th><th className="px-3 py-2">استخراج</th>
              </tr>
            </thead>
            <tbody>
              {components.map((c) => (
                <tr key={c.id} className="border-b border-slate-100">
                  <td className="px-3 py-2" dir="ltr">{c.source_folder}</td>
                  <td className="px-3 py-2">{c.component}</td>
                  <td className="px-3 py-2 font-bold">{c.score}/5</td>
                  <td className="px-3 py-2">{c.evidence}</td>
                  <td className="px-3 py-2">{c.extraction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-black">گزارش تحلیل (REPORT.md)</h2>
        <div className="mt-4 space-y-3">{renderMarkdown(report)}</div>
      </section>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-black">طرح مونتاژ (ASSEMBLY_PLAN.md)</h2>
        <div className="mt-4 space-y-3">{renderMarkdown(plan)}</div>
      </section>

      <footer className="mt-8 text-center text-sm text-slate-500">
        کیت تست اشتراکی و نتایج خام در <span dir="ltr">analysis/testkit/</span> — سرور mock فقط loopback، harness بدون شبکه.
      </footer>
    </main>
  );
}
