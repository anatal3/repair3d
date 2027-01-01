import { getImpls, getScores } from "@/lib/store";
import { COMPONENTS, BESTS, IMPLS, TOTALS } from "@/data/analysis";

export const dynamic = "force-dynamic";

function scoreColor(s: number): string {
  if (s >= 5) return "bg-emerald-600 text-white";
  if (s === 4) return "bg-emerald-100 text-emerald-900";
  if (s === 3) return "bg-amber-100 text-amber-900";
  if (s === 2) return "bg-orange-100 text-orange-900";
  if (s === 1) return "bg-red-100 text-red-900";
  return "bg-stone-200 text-stone-500";
}

function runBadge(run: string): { t: string; c: string } {
  if (run === "pass") return { t: "سبز (اجرا شد)", c: "bg-emerald-600 text-white" };
  if (run === "partial") return { t: "نسبی", c: "bg-amber-500 text-white" };
  if (run === "fail") return { t: "ناموفق", c: "bg-red-600 text-white" };
  return { t: "اجرا نشد", c: "bg-stone-400 text-white" };
}

export default async function HomePage() {
  const { rows: impls, fromDb } = await getImpls();
  const scores = await getScores();
  const cell = (slug: string, comp: string) => scores.find((s) => s.implSlug === slug && s.component === comp);

  const ranked = [...IMPLS].sort((a, b) => (TOTALS[b.slug] ?? 0) - (TOTALS[a.slug] ?? 0));
  const verifiedCount = scores.filter((s) => s.evidence === "VERIFIED").length;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-widest text-amber-700">فاز تحلیل — توقف بعد از گزارش، بدون مونتاژ</p>
        <h1 className="mt-2 text-2xl font-extrabold leading-9 md:text-3xl md:leading-[3rem]">
          تحلیل ۱۵ پیاده‌سازی موتور جست‌وجوی اینترانت (پوشه <span className="mono text-lg">search/</span>)
        </h1>
        <p className="mt-3 leading-8 text-stone-600">
          هر زیرپوشه یک تلاش مستقل است. نام مدل در نام پوشه نادیده گرفته شد. کد نامعتبر فرض شد: اسکریپت‌های نصب
          خوانده شدند، اجراها روی کپی داخل سندباکس انجام شد، و هر ادعا با سطح شواهد <b>VERIFIED / READ / CLAIMED</b>
          و مسیر فایل + شماره خط مستند است. سوئیت‌های خود پیاده‌سازی‌ها به‌عنوان اثبات کیت مشترک حساب نشده‌اند.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-stone-950 p-4 text-stone-100">
            <div className="text-3xl font-extrabold text-amber-400">{impls.length}</div>
            <div className="mt-1 text-sm">پیاده‌سازی تحلیل‌شده</div>
          </div>
          <div className="rounded-xl bg-stone-950 p-4 text-stone-100">
            <div className="text-3xl font-extrabold text-amber-400">{verifiedCount}</div>
            <div className="mt-1 text-sm">امتیاز با شواهد VERIFIED (اجراشده)</div>
          </div>
          <div className="rounded-xl bg-stone-950 p-4 text-stone-100">
            <div className="text-3xl font-extrabold text-amber-400">۷</div>
            <div className="mt-1 text-sm">سوئیت واقعاً اجراشده در سندباکس</div>
          </div>
          <div className="rounded-xl bg-stone-950 p-4 text-stone-100">
            <div className="text-3xl font-extrabold text-amber-400">۰</div>
            <div className="mt-1 text-sm">پشتیبانی واقعی آپارات/بله در هر ۱۵ مورد</div>
          </div>
        </div>
        <p className="mt-3 text-xs text-stone-500">
          منبع داده این صفحه: {fromDb ? "پایگاه PostgreSQL (Drizzle) — seed خودکار از src/data/analysis.ts" : "حافظه ایستا (DB در دسترس نبود)"} |
          نامزد پیشنهادی پایه مونتاژ: <b>S-muse-ember-max</b> (تک‌استک TS، ۱۵/۱۵ سبز) — جزئیات در طرح مونتاژ.
        </p>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-extrabold">جدول خلاصه: پیاده‌سازی × مؤلفه (۰ تا ۵)</h2>
        <p className="mt-1 text-sm leading-7 text-stone-500">
          روی نام هر پیاده‌سازی کلیک کنید. ترتیب ستون‌ها: A راستی‌آزمایی، B فیلترینگ/قطعی، C خزنده، D برتینا، E لینک/seed،
          F برچسب/فارسی، G اسکیما/FTS، H جست‌وجو، I رابط، J باندل، K آپارات/بله، L امنیت، M تست.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-center text-sm">
            <thead>
              <tr>
                <th className="border border-stone-200 bg-stone-50 p-2 text-right">پیاده‌سازی</th>
                {COMPONENTS.map((c) => (
                  <th key={c.id} title={`${c.fa} — ${c.en}`} className="border border-stone-200 bg-stone-50 p-2 font-extrabold">{c.id}</th>
                ))}
                <th className="border border-stone-200 bg-stone-50 p-2">جمع</th>
                <th className="border border-stone-200 bg-stone-50 p-2">اجرا</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((im) => {
                const row = impls.find((r) => r.slug === im.slug);
                const b = runBadge(row?.runStatus ?? "not-run");
                return (
                  <tr key={im.slug} className="hover:bg-amber-50">
                    <td className="border border-stone-200 p-2 text-right">
                      <a href={`/impl/${im.slug}`} className="font-bold text-stone-900 underline decoration-amber-400 decoration-2 underline-offset-4">
                        {im.folder}
                      </a>
                      <div className="mt-0.5 text-xs text-stone-500">{im.stack}</div>
                    </td>
                    {COMPONENTS.map((c) => {
                      const s = cell(im.slug, c.id);
                      return (
                        <td key={c.id} className="border border-stone-200 p-1">
                          <span className={`inline-block min-w-7 rounded-md px-1.5 py-0.5 font-extrabold ${scoreColor(s?.score ?? 0)}`} title={`${s?.note ?? ""} [${s?.evidence ?? ""}] ${s?.refs ?? ""}`}>
                            {s?.score ?? "–"}
                          </span>
                        </td>
                      );
                    })}
                    <td className="border border-stone-200 p-2 font-extrabold">{TOTALS[im.slug] ?? 0}</td>
                    <td className="border border-stone-200 p-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${b.c}`}>{b.t}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs leading-6 text-stone-500">
          توجه: جمع نمره، تصمیم‌گیرنده «پایه مونتاژ» نیست؛ طبق دستور، ریسک یکپارچه‌سازی بر برد تکی هر مؤلفه ترجیح داده شد
          (پایه پیشنهادی تک‌استک و اجراشده است، نه بالاترین جمع).
        </p>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-extrabold">بهترین منبع هر مؤلفه + نفر دوم</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-stone-50">
                <th className="border border-stone-200 p-2">مؤلفه</th>
                <th className="border border-stone-200 p-2">بهترین</th>
                <th className="border border-stone-200 p-2">چرا</th>
                <th className="border border-stone-200 p-2">نفر دوم</th>
                <th className="border border-stone-200 p-2">چرا</th>
              </tr>
            </thead>
            <tbody>
              {BESTS.map((b) => (
                <tr key={b.comp} className="hover:bg-amber-50">
                  <td className="border border-stone-200 p-2 font-extrabold">{b.comp}</td>
                  <td className="mono border border-stone-200 p-2 text-xs">{b.best}</td>
                  <td className="border border-stone-200 p-2 leading-7">{b.bestWhy}</td>
                  <td className="mono border border-stone-200 p-2 text-xs">{b.runner}</td>
                  <td className="border border-stone-200 p-2 leading-7">{b.runnerWhy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <a href="/testkit" className="rounded-2xl bg-stone-950 p-5 text-stone-100 shadow-sm hover:bg-stone-900">
          <h3 className="font-extrabold text-amber-400">کیت تست مشترک</h3>
          <p className="mt-1 text-sm leading-7 text-stone-300">۱۲ تست black-box با mock محلی + جدول نتایج خام + یادداشت‌های صداقت.</p>
        </a>
        <a href="/docs/REPORT" className="rounded-2xl bg-stone-950 p-5 text-stone-100 shadow-sm hover:bg-stone-900">
          <h3 className="font-extrabold text-amber-400">REPORT.md (فارسی)</h3>
          <p className="mt-1 text-sm leading-7 text-stone-300">بخش جداگانه هر پیاده‌سازی: قوت، ضعف، قطعات قابل‌استفاده با مسیر فایل.</p>
        </a>
        <a href="/docs/ASSEMBLY_PLAN" className="rounded-2xl bg-stone-950 p-5 text-stone-100 shadow-sm hover:bg-stone-900">
          <h3 className="font-extrabold text-amber-400">طرح مونتاژ</h3>
          <p className="mt-1 text-sm leading-7 text-stone-300">پایه واحد، فایل‌به‌فایل، تعارض‌ها، ترتیب مونتاژ با تست پس از هر گام.</p>
        </a>
      </section>
    </div>
  );
}
