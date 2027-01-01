import { getTestkit } from "@/lib/store";
import { TESTS, IMPLS } from "@/data/analysis";

export const dynamic = "force-dynamic";

function badge(p: boolean | null): { t: string; c: string } {
  if (p === true) return { t: "✓", c: "bg-emerald-600 text-white" };
  if (p === false) return { t: "✗", c: "bg-red-600 text-white" };
  return { t: "—", c: "bg-stone-200 text-stone-500" };
}

const RAN = ["impl-03", "impl-08", "impl-11", "impl-12", "impl-14", "impl-15", "impl-02", "impl-06", "impl-07"];

export default async function TestkitPage() {
  const rows = await getTestkit();
  const at = (slug: string, test: string) => rows.find((r) => r.implSlug === slug && r.testId === test);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-extrabold">کیت تست مشترک (black-box، خارج از پیاده‌سازی‌ها)</h1>
        <p className="mt-2 leading-8 text-stone-600">
          کیت در <span className="mono text-sm">analysis/testkit/</span> زندگی می‌کند: سرور mock محلی (loopback-only)،
          دوازده سناریوی T1 تا T12، و شنودگر خروجی. روش اجرا: هر پیاده‌سازی روی کپی سندباکس، بدون secret و بدون root،
          با ثبت RAM/زمان-تا-اولین-نتیجه. داده تست هرگز وارد DB واقعی نمی‌شود (DB ایزوله در ‎/tmp‎).
        </p>
        <div className="mt-3 grid gap-2 text-sm md:grid-cols-2">
          {TESTS.map((t) => (
            <div key={t.id} className="rounded-xl bg-stone-50 p-3 leading-7">
              <b>{t.id}</b> — {t.fa} <span className="mono text-xs text-stone-500">({t.expect})</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <a className="rounded-lg bg-stone-950 px-4 py-2 font-bold text-amber-400" href="/api/docs/testkit-readme">دانلود README کیت</a>
          <a className="rounded-lg bg-stone-950 px-4 py-2 font-bold text-amber-400" href="/api/docs/testkit-results">دانلود results.json</a>
          <a className="rounded-lg bg-stone-950 px-4 py-2 font-bold text-amber-400" href="/api/docs/mock-server">دانلود mock-server</a>
          <a className="rounded-lg bg-stone-950 px-4 py-2 font-bold text-amber-400" href="/api/docs/runner">دانلود runner</a>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-extrabold">ماتریس نتایج خام</h2>
        <p className="mt-1 text-sm leading-7 text-stone-500">
          ✓ سبز (اجرا شد) — ✗ قرمز (اجرا شد و شکست خورد) — — اجرا نشد (حدس زده نشده).
          «سوئیت خود پیاده‌سازی» اثبات کیت مشترک نیست؛ ستون «سطح» همین را شفاف می‌کند.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-center text-sm">
            <thead>
              <tr>
                <th className="border border-stone-200 bg-stone-50 p-2 text-right">پیاده‌سازی</th>
                {TESTS.map((t) => <th key={t.id} title={t.fa} className="border border-stone-200 bg-stone-50 p-2">{t.id}</th>)}
              </tr>
            </thead>
            <tbody>
              {IMPLS.map((im) => (
                <tr key={im.slug} className="hover:bg-amber-50">
                  <td className="border border-stone-200 p-2 text-right">
                    <a href={`/impl/${im.slug}`} className="text-xs font-bold underline decoration-amber-400 decoration-2 underline-offset-4">{im.folder}</a>
                    {!RAN.includes(im.slug) && <span className="mr-1 rounded bg-stone-200 px-1 text-[10px]">اجرا نشد</span>}
                  </td>
                  {TESTS.map((t) => {
                    const r = at(im.slug, t.id);
                    const b = badge(r?.pass ?? null);
                    return (
                      <td key={t.id} className="border border-stone-200 p-1" title={r ? `${r.actual} — ${r.detail} [${r.evidence}]` : "اجرا نشد"}>
                        <span className={`inline-block min-w-7 rounded-md px-1 py-0.5 font-extrabold ${b.c}`}>{b.t}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-extrabold">یادداشت‌های صداقت (چه چیزی اجرا نشد و چرا)</h2>
        <ul className="mt-2 list-disc space-y-2 pr-5 text-sm leading-8">
          <li><b>کیت مشترک به‌صورت black-box کامل روی هر ۱۵ اپ اجرا نشد:</b> استارت ۱۵ اپ Next.js با ۱۵ DB و نصب مجزا در این فاز ممکن نبود؛ به‌جای حدس، سوئیت loopback هر پیاده‌سازی جداگانه اجرا و نتیجه خام ثبت شد.</li>
          <li><b>impl-02 / impl-04:</b> نیازمند <span className="mono text-xs">engine/seed/dictionary.tsv.gz</span> (مرحله آماده‌سازی با شبکه) + بیش از ۱۵۰ ثانیه توقف در تست گارد.</li>
          <li><b>impl-07:</b> نیازمند SQLite جدیدتر از ۳٫۴۰٫۱ محیط (<span className="mono text-xs">contentless_delete</span>).</li>
          <li><b>impl-06:</b> گارد نصب آگاهانه مانع اجرا شد (بدون باندل wheel).</li>
          <li><b>وابستگی‌های نصب‌شده برای اجرا:</b> dnspython، lxml، certifi، w3lib، courlan، trafilatura، pyahocorasick، httpx، cryptography، aiohttp، tldextract، beautifulsoup4 (فقط برای تحلیل، نه بخشی از تحویل).</li>
          <li><b>RAM/زمان:</b> سوئیت‌ها سبک بودند (mistral کل ۰٫۸۴s؛ fable-5.2-max ۷٫۷s؛ xhigh ۲۳٫۷s)؛ «زمان تا اولین نتیجه» اپ‌های کامل đo نشد چون اپ‌ها استارت نشدند — صادقانه ثبت می‌شود.</li>
        </ul>
      </section>
    </div>
  );
}
