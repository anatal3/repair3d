import { notFound } from "next/navigation";
import { getImpls, getScores, getTestkit, getParts } from "@/lib/store";
import { COMPONENTS, IMPLS, TESTS, TOTALS } from "@/data/analysis";

export const dynamic = "force-dynamic";

function evBadge(ev: string): string {
  if (ev === "VERIFIED") return "bg-emerald-600 text-white";
  if (ev === "READ") return "bg-sky-600 text-white";
  return "bg-stone-400 text-white";
}

function passBadge(p: boolean | null): { t: string; c: string } {
  if (p === true) return { t: "سبز", c: "bg-emerald-600 text-white" };
  if (p === false) return { t: "قرمز", c: "bg-red-600 text-white" };
  return { t: "اجرا نشد", c: "bg-stone-300 text-stone-700" };
}

export default async function ImplPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = IMPLS.find((i) => i.slug === slug);
  if (!meta) notFound();
  const { rows } = await getImpls();
  const row = rows.find((r) => r.slug === slug);
  const scores = (await getScores()).filter((s) => s.implSlug === slug);
  const tres = await getTestkit(slug);
  const parts = await getParts(slug);

  return (
    <div className="space-y-6">
      <a href="/" className="text-sm font-bold text-amber-700">→ بازگشت به جدول خلاصه</a>
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <p className="mono text-xs text-stone-500">search/{meta.folder}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{meta.folder}</h1>
        <p className="mt-2 leading-8 text-stone-600">{meta.notesFa}</p>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-stone-50 p-3"><b>استک:</b> {meta.stack}</div>
          <div className="rounded-xl bg-stone-50 p-3"><b>حجم کد:</b> {meta.files} فایل، {meta.loc.toLocaleString("fa-IR")} خط</div>
          <div className="rounded-xl bg-stone-50 p-3"><b>vendored:</b> {meta.vendored}</div>
          <div className="rounded-xl bg-stone-50 p-3"><b>جمع امتیاز:</b> {TOTALS[slug] ?? 0} از ۶۵</div>
        </div>
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-7">
          <b>نتیجه اجرا:</b> {row?.suiteResult ?? meta.suiteResult}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold">امتیاز مؤلفه‌ها (۰ تا ۵)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-stone-50">
                <th className="border border-stone-200 p-2">مؤلفه</th>
                <th className="border border-stone-200 p-2">نمره</th>
                <th className="border border-stone-200 p-2">شواهد</th>
                <th className="border border-stone-200 p-2">دلیل + ارجاع</th>
              </tr>
            </thead>
            <tbody>
              {COMPONENTS.map((c) => {
                const s = scores.find((x) => x.component === c.id);
                return (
                  <tr key={c.id} className="hover:bg-amber-50">
                    <td className="border border-stone-200 p-2"><b>{c.id}</b> — {c.fa}</td>
                    <td className="border border-stone-200 p-2 text-center text-lg font-extrabold">{s?.score ?? "–"}</td>
                    <td className="border border-stone-200 p-2 text-center"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${evBadge(s?.evidence ?? "READ")}`}>{s?.evidence ?? ""}</span></td>
                    <td className="border border-stone-200 p-2 leading-7">{s?.note}<br /><span className="mono text-xs text-stone-500">{s?.refs}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="font-extrabold text-emerald-700">نقاط قوت</h2>
          <ul className="mt-2 list-disc space-y-1 pr-5 text-sm leading-7">
            {meta.strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="font-extrabold text-red-700">نقاط ضعف / موارد جعلی</h2>
          <ul className="mt-2 list-disc space-y-1 pr-5 text-sm leading-7">
            {meta.weaknesses.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold">نتایج کیت تست (نگاشت صادقانه)</h2>
        <p className="mt-1 text-xs leading-6 text-stone-500">VERIFIED یعنی سوئیت خود پیاده‌سازی توسط ما اجرا شد؛ «اجرا نشد» یعنی حدس زده نشده است.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-stone-50">
                <th className="border border-stone-200 p-2">تست</th>
                <th className="border border-stone-200 p-2">نتیجه</th>
                <th className="border border-stone-200 p-2">شواهد</th>
                <th className="border border-stone-200 p-2">جزئیات</th>
              </tr>
            </thead>
            <tbody>
              {tres.length === 0 && <tr><td colSpan={4} className="border border-stone-200 p-3 text-center text-stone-500">رکوردی ثبت نشده (اجرا نشد، حدس هم زده نشد).</td></tr>}
              {tres.map((r) => {
                const t = TESTS.find((x) => x.id === r.testId);
                const b = passBadge(r.pass);
                return (
                  <tr key={r.id} className="hover:bg-amber-50">
                    <td className="border border-stone-200 p-2"><b>{r.testId}</b> — {t?.fa ?? ""}</td>
                    <td className="border border-stone-200 p-2 text-center"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${b.c}`}>{b.t}</span><div className="mono mt-1 text-xs">{r.actual}</div></td>
                    <td className="border border-stone-200 p-2 text-center"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${evBadge(r.evidence)}`}>{r.evidence}</span></td>
                    <td className="border border-stone-200 p-2 leading-7">{r.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-extrabold">قطعات قابل‌استفاده مجدد از این پیاده‌سازی</h2>
        <div className="mt-3 space-y-3">
          {parts.length === 0 && <p className="text-sm text-stone-500">قطعه‌ای از این پیاده‌سازی برای مونتاژ انتخاب نشده است.</p>}
          {parts.map((p) => (
            <div key={p.id} className="rounded-xl border border-stone-200 p-4 text-sm leading-7">
              <div className="flex flex-wrap items-center gap-2">
                <b>مؤلفه {p.component}</b>
                <span className="rounded-full bg-stone-950 px-2 py-0.5 text-xs font-bold text-amber-400">نمره {p.score}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${evBadge(p.evidence)}`}>{p.evidence}</span>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">استخراج: {p.extraction}</span>
              </div>
              <p className="mono mt-2 text-xs">{p.paths}</p>
              <p className="mt-1"><b>وابستگی‌ها:</b> {p.deps || "—"} | <b>لایسنس:</b> {p.license}</p>
              <p className="mt-1 text-stone-600">{p.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
