"use client";

import { useMemo, useState } from "react";
import { BEST_PER_COMPONENT, COMPONENTS, IMPLS, NORMALIZE_RESULTS } from "@/lib/data";

function scoreColor(s: number) {
  if (s >= 5) return "bg-emerald-600 text-white";
  if (s >= 4) return "bg-emerald-100 text-emerald-900";
  if (s >= 3) return "bg-amber-100 text-amber-900";
  if (s >= 1) return "bg-orange-100 text-orange-900";
  return "bg-slate-200 text-slate-500";
}

export default function Home() {
  const [tab, setTab] = useState<"table" | "impls" | "best" | "tests" | "assembly">("table");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const filtered = useMemo(
    () => IMPLS.filter((i) => !q || i.folder.toLowerCase().includes(q.toLowerCase()) || i.stack.includes(q)),
    [q]
  );
  const sel = IMPLS.find((i) => i.id === selected) ?? null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="rounded-3xl bg-white p-8 shadow">
        <p className="text-sm text-slate-500">فاز تحلیل — فقط گزارش، بدون ادغام. منتظر تأیید شما برای مونتاژ.</p>
        <h1 className="mt-2 text-3xl font-black">گزارش تحلیل ۱۵ پیاده‌سازی — موتور جست‌وجوی درون‌شبکهٔ ایران</h1>
        <p className="mt-3 text-slate-600">
          منبع: <span className="mono" dir="ltr">anatal3/repair3d · search/</span> — سطح شواهد:{" "}
          <b>VERIFIED</b> = اجرا کردم · <b>READ</b> = فقط کد را خواندم · <b>CLAIMED</b> = فقط README. نام مدل‌ها در امتیازدهی نادیده گرفته شده است.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm">پایهٔ پیشنهادی: #5 peyda (Scrapy) — مجموع ۵۸</span>
          <span className="rounded-full bg-sky-100 px-3 py-1 text-sm">جایگزین سبک: #7 rozaneh (httpx) — مجموع ۵۵</span>
          <span className="rounded-full bg-rose-100 px-3 py-1 text-sm">ضعیف‌ترین: #11 gemini-3.8 — مجموع ۲۸ (مثبت‌کاذب فیلتر VERIFIED)</span>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              ["table", "جدول امتیازها"],
              ["impls", "جزئیات هر پیاده‌سازی"],
              ["best", "بهترین هر مؤلفه"],
              ["tests", "کیت تست مشترک"],
              ["assembly", "طرح مونتاژ"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-full px-4 py-2 text-sm font-bold ${tab === k ? "bg-slate-900 text-white" : "bg-slate-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {tab === "table" && (
        <section className="mt-6 rounded-3xl bg-white p-6 shadow">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جست‌وجو در پوشه‌ها…"
              className="rounded-xl border px-4 py-2"
            />
            <span className="text-sm text-slate-500">A راستی‌آزمایی · B فیلترینگ · C کرالر · D Bertina · E بذر · F تگ · G اسکیما · H جست‌وجو · I UI · J باندل · K آپارات · L ایمنی · M تست</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-slate-500">
                  <th className="p-2">#</th>
                  <th className="p-2">پیاده‌سازی</th>
                  {COMPONENTS.map((c) => (
                    <th key={c.key} className="p-2 text-center" title={c.en}>{c.key}</th>
                  ))}
                  <th className="p-2 text-center">مجموع</th>
                  <th className="p-2">اجرا</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((i) => (
                  <tr key={i.id} className="border-t hover:bg-slate-50 cursor-pointer" onClick={() => { setSelected(i.id); setTab("impls"); }}>
                    <td className="p-2 font-bold">{i.id}</td>
                    <td className="p-2">
                      <div className="mono text-xs" dir="ltr">{i.folder}</div>
                      <div className="text-xs text-slate-500">{i.stack} · {i.size} · {i.files} فایل · {i.loc} LOC</div>
                    </td>
                    {COMPONENTS.map((c) => (
                      <td key={c.key} className="p-2 text-center">
                        <span className={`inline-block min-w-8 rounded-lg px-2 py-1 font-bold ${scoreColor(i.scores[c.key])}`}>{i.scores[c.key]}</span>
                      </td>
                    ))}
                    <td className="p-2 text-center font-black">{i.total}</td>
                    <td className="p-2 text-xs">{i.run}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">K برای همه ۰ است چون هیچ‌کدام آپارات/بله را به‌عنوان منبع کشف اضافه نکرده‌اند — این تصمیم درست است (خارج از دامنهٔ اسپک).</p>
        </section>
      )}

      {tab === "impls" && (
        <section className="mt-6 grid gap-4 lg:grid-cols-2">
          {filtered.map((i) => (
            <article key={i.id} className={`rounded-3xl bg-white p-6 shadow ${selected === i.id ? "ring-2 ring-slate-900" : ""}`}>
              <button onClick={() => setSelected(selected === i.id ? null : i.id)} className="w-full text-right">
                <div className="flex items-center justify-between">
                  <h2 className="font-black">#{i.id} <span className="mono text-sm font-normal" dir="ltr">{i.folder}</span></h2>
                  <span className="rounded-full bg-slate-900 px-3 py-1 text-sm text-white">مجموع {i.total}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{i.stack} · {i.size} · {i.files} فایل · {i.loc} LOC · {i.run}</p>
              </button>
              <div className="mt-3 flex flex-wrap gap-1">
                {COMPONENTS.map((c) => (
                  <span key={c.key} className={`rounded-lg px-2 py-1 text-xs font-bold ${scoreColor(i.scores[c.key])}`} title={c.fa}>
                    {c.key}:{i.scores[c.key]}
                  </span>
                ))}
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div><b className="text-emerald-700">قوت‌ها:</b> {i.strengths}</div>
                <div><b className="text-rose-700">ضعف‌ها:</b> {i.weaknesses}</div>
                <div><b>قابل‌استفاده:</b> {i.reusable}</div>
                <div className="text-slate-500"><b>Vendored:</b> {i.vendored}</div>
              </div>
            </article>
          ))}
          {sel && <p className="text-sm text-slate-500">انتخاب‌شده: #{sel.id} — روی کارت کلیک کنید تا باز/بسته شود.</p>}
        </section>
      )}

      {tab === "best" && (
        <section className="mt-6 rounded-3xl bg-white p-6 shadow">
          <h2 className="text-xl font-black">بهترین منبع هر مؤلفه + نایب‌قهرمان</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-slate-500"><th className="p-2">مؤلفه</th><th className="p-2">بهترین</th><th className="p-2">نایب‌قهرمان</th><th className="p-2">چرا</th></tr>
              </thead>
              <tbody>
                {BEST_PER_COMPONENT.map((b) => (
                  <tr key={b.key} className="border-t">
                    <td className="p-2 font-bold">{b.key} — {COMPONENTS.find((c) => c.key === b.key)?.fa}</td>
                    <td className="p-2">{b.best}</td>
                    <td className="p-2">{b.runner}</td>
                    <td className="p-2 text-slate-600">{b.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "tests" && (
        <section className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 shadow">
            <h2 className="text-xl font-black">نرمالایزر فارسی — VERIFIED (اجرا کردم)</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-right text-slate-500"><th className="p-2">پیاده‌سازی</th><th className="p-2">تابع</th><th className="p-2">ي/ك عربی</th><th className="p-2">نیم‌فاصله</th><th className="p-2">سطح</th></tr></thead>
                <tbody>
                  {NORMALIZE_RESULTS.map((r) => (
                    <tr key={r.impl} className="border-t">
                      <td className="p-2">{r.impl}</td>
                      <td className="p-2 mono text-xs" dir="ltr">{r.fn}</td>
                      <td className="p-2">{r.arabic}</td>
                      <td className="p-2">{r.half}</td>
                      <td className="p-2">{r.level}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">دو مورد NO: gemini-3.8 (نیم‌فاصله را جدا نگه می‌دارد) و fable-5.1 (به «چسبیده» تبدیل می‌کند).</p>
          </div>
          <div className="rounded-3xl bg-white p-6 shadow">
            <h2 className="text-xl font-black">تست‌های پذیرش خودشان — VERIFIED</h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li><b>mistral:</b> ۶/۶ پاس در ۰.۹ ثانیه (stdlib-only). «slow» فقط ۰.۱۸ ثانیه است.</li>
              <li><b>fable-5.2-max:</b> ۳۸/۴۶ در fallback (httpx غایب). هشت شکست: DNS فیلترشده، نجات resolver دوم، حذف‌شده، automaton.</li>
              <li><b>gemini-3.8:</b> اجرا نشد (httpx نیست) — VERIFIED import fail. دتکتورش مقالهٔ «دربارهٔ فیلترینگ» را فیلتر می‌کند (مثبت‌کاذب).</li>
              <li><b>gemini-4:</b> اجرا نشد (lxml فاقد .so روی Python 3.11) — VERIFIED.</li>
              <li><b>xhigh:</b> اجرا نشد (dns/lxml نیست) — VERIFIED.</li>
              <li><b>بقیهٔ Python:</b> باینری httpx/dnsx/katana نیست — READ برای موتور کامل.</li>
              <li><b>TS:</b> نیاز به build + Postgres — READ. ادعاهای acceptance route آن‌ها CLAIMED است و به‌عنوان مدرک حساب نشده.</li>
            </ul>
            <h3 className="mt-5 font-black">کیت مشترک (خارج از پیاده‌سازی‌ها)</h3>
            <p className="mt-2 text-sm text-slate-600">سرور mock روی 127.0.0.1 با ۷ سناریو + pytorch در عمق ۴ + فارسی. دادهٔ تست هرگز وارد دیتابیس واقعی نمی‌شود. فایل‌ها: <span className="mono" dir="ltr">analysis/testkit/</span> + <span className="mono" dir="ltr">analysis/results/</span></p>
          </div>
        </section>
      )}

      {tab === "assembly" && (
        <section className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl bg-white p-6 shadow">
            <h2 className="text-xl font-black">پایهٔ پیشنهادی: #5 peyda (Scrapy)</h2>
            <ul className="mt-3 list-disc space-y-2 pr-5 text-sm">
              <li>بالاترین مجموع (۵۸) + بهترین A/B/D/L/M — همان‌جایی که «سایت زنده = مرده» بدترین باگ است.</li>
              <li>SQLite FTS5 مطابق اسپک (نه Postgres tsvector).</li>
              <li>مستندات صادقانه (REUSE/CONNECTIONS/LIMITS) + تست واقعی (lab + fake_iran).</li>
              <li>ریسک: Scrapy سنگین است. جایگزین سبک‌تر: <b>#7 rozaneh (httpx-only، مجموع ۵۵)</b> — بهترین کرالر، بدون Scrapy.</li>
            </ul>
            <h3 className="mt-5 font-black">فقط ۴ منبع (نه ۱۵)</h3>
            <ul className="mt-2 list-disc space-y-2 pr-5 text-sm">
              <li>پایهٔ کامل: #5</li>
              <li>بذر کامل: #1 (۱۲۷K+۵۷K+۷۸۱)</li>
              <li>واژه‌نامهٔ بزرگ: #4 (۷٬۵۵۸ خط)</li>
              <li>باندل آفلاین: #2 (SHA256 + versions)</li>
            </ul>
          </div>
          <div className="rounded-3xl bg-white p-6 shadow">
            <h2 className="text-xl font-black">ترتیب مونتاژ (تست بعد از هر گام)</h2>
            <ol className="mt-3 list-decimal space-y-2 pr-5 text-sm">
              <li>کپی پایه #5 → تست import</li>
              <li>بذر #1 → شمارش &gt;۱۰۰K + unverified</li>
              <li>واژه‌نامه #4 → تست نرمالایزر (ي/ك + نیم‌فاصله)</li>
              <li>باندل #2 در VM با اینترنت → نصب بدون اینترنت + SHA256</li>
              <li>کیت مشترک ۷ سناریو + pytorch عمق ۴ + pause/resume + override</li>
              <li>UI واقعی (RTL + دکمه‌ها + بنر shutdown)</li>
              <li>ممیزی egress (صفر اتصال خارجی)</li>
              <li>بسته‌بندی نهایی آفلاین</li>
            </ol>
            <h3 className="mt-5 font-black">گمشدهٔ همه</h3>
            <ul className="mt-2 list-disc space-y-2 pr-5 text-sm">
              <li>واژه‌نامهٔ «خیلی بزرگ» واقعی (حتی #4 فقط ۷٬۵۵۸ خط است)</li>
              <li>آپارات/بله (درست است که نیست — خارج از دامنه)</li>
              <li>اندازه‌گیری RAM/زمان تا اولین نتیجه</li>
              <li>تست Unreachable + re-check در بیشتر پیاده‌سازی‌ها</li>
            </ul>
            <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm">تا تأیید شما هیچ ادغامی انجام نمی‌شود. فایل‌های کامل: <span className="mono" dir="ltr">analysis/REPORT.md</span> · <span className="mono" dir="ltr">analysis/ASSEMBLY_PLAN.md</span> · <span className="mono" dir="ltr">analysis/components.json</span></p>
          </div>
        </section>
      )}

      <footer className="mt-6 rounded-3xl bg-white p-6 text-sm text-slate-500 shadow">
        <p>این داشبورد فقط نمایش گزارش است؛ موتور جست‌وجو مونتاژ نشده است. داده‌ها از <span className="mono" dir="ltr">src/lib/data.ts</span> + دیتابیس (<span className="mono" dir="ltr">/api/analysis</span>) می‌آیند. فایل‌های کامل گزارش در پوشهٔ <span className="mono" dir="ltr">analysis/</span> هستند.</p>
      </footer>
    </main>
  );
}
