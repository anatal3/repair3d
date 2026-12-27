import { useMemo, useState } from "react";
import { FindingCard } from "./components/FindingCard";
import { AlertIcon, CheckIcon, FileIcon, PrinterIcon, RulerIcon, ShieldIcon } from "./components/Icons";
import {
  blockers,
  criteria,
  findings,
  fixes,
  method,
  stats,
  unverified,
  verdict,
  type Severity,
} from "./report";

const filters: { id: "all" | Severity; label: string }[] = [
  { id: "all", label: "همه" },
  { id: "garment", label: "پارگی لباس" },
  { id: "misleading", label: "گمراه‌کننده" },
  { id: "cosmetic", label: "کوچک" },
];

const statTone: Record<string, string> = {
  good: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  bad: "border-red-200 bg-red-50/70 text-red-900",
  neutral: "border-stone-200 bg-white/80 text-stone-800",
};

function SectionHead({ index, title, sub }: { index: string; title: string; sub: string }) {
  return (
    <div className="mb-5">
      <div className="flex items-center gap-3">
        <span className="num flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-xs font-black text-stone-600">
          {index}
        </span>
        <h2 className="text-xl font-black text-stone-900 sm:text-2xl">{title}</h2>
      </div>
      <p className="mt-2 max-w-3xl text-[13.5px] leading-7 text-stone-600">{sub}</p>
      <div className="rule mt-4" />
    </div>
  );
}

export default function App() {
  const [filter, setFilter] = useState<"all" | Severity>("all");

  const shown = useMemo(
    () => (filter === "all" ? findings : findings.filter((f) => f.severity === filter)),
    [filter],
  );

  const count = (s: Severity) => findings.filter((f) => f.severity === s).length;

  return (
    <div className="min-h-screen paper-texture">
      {/* نوار بالا */}
      <header className="no-print border-b border-stone-200/80 bg-paper/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-900 text-stone-50">
            <RulerIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-stone-900">گزارش بازبینی الگوکش متریک</p>
            <p className="truncate text-[11px] text-stone-500">چاپ ۱:۱ · موتور الگو · نسخه‌های old-v1 و new-v2</p>
          </div>
          <nav className="hidden items-center gap-1 text-[12px] font-semibold text-stone-600 md:flex">
            <a className="rounded-md px-2.5 py-1.5 hover:bg-stone-200/60" href="#criteria">معیارها</a>
            <a className="rounded-md px-2.5 py-1.5 hover:bg-stone-200/60" href="#findings">یافته‌ها</a>
            <a className="rounded-md px-2.5 py-1.5 hover:bg-stone-200/60" href="#unverified">نامطمئن</a>
            <a className="rounded-md px-2.5 py-1.5 hover:bg-stone-200/60" href="#fixes">اصلاح</a>
          </nav>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-[12px] font-bold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50"
          >
            <PrinterIcon className="h-4 w-4" />
            چاپ گزارش
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6 sm:pt-10 lg:px-8">
        {/* حکم */}
        <section className="relative overflow-hidden rounded-2xl bg-stone-900 text-stone-50 shadow-xl shadow-stone-900/10">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 85% 15%, #f59e0b 0, transparent 38%), radial-gradient(circle at 10% 90%, #dc2626 0, transparent 42%)",
            }}
            aria-hidden="true"
          />
          <div className="relative p-6 sm:p-9">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-wide text-stone-400">
              <span className="rounded-full border border-stone-700 px-2.5 py-1">AUDIT · ۲۰۲۶</span>
              <span className="rounded-full border border-stone-700 px-2.5 py-1">بررسی مستقل</span>
              <span className="rounded-full border border-stone-700 px-2.5 py-1">بدون تغییر کد</span>
            </div>

            <h1 className="mt-5 text-2xl font-black leading-snug sm:text-4xl sm:leading-tight">
              الگوکش متریک — بازبینی چاپ و موتور الگو
            </h1>
            <p className="mt-3 max-w-3xl text-[13.5px] leading-7 text-stone-300 sm:text-sm">
              خروجی PDF، چیدن برگ‌ها، مقیاس و موتور الگو با اجرای واقعی کد و اندازه‌گیری خروجی بررسی شد؛ نه فقط با خواندن منبع.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-lg font-black text-white shadow-lg shadow-red-900/30">
                <AlertIcon className="h-5 w-5" />
                {verdict.fa}
                <span className="text-sm font-normal text-red-100">({verdict.en})</span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[12px] font-bold text-emerald-200">
                <CheckIcon className="h-4 w-4" />
                بخش چاپ: ۶/۶ معیار قبول شد
              </span>
            </div>

            <p className="mt-5 max-w-3xl border-s-2 border-red-500/70 ps-4 text-[13.5px] leading-8 text-stone-200">
              {verdict.lead}
            </p>
          </div>
        </section>

        {/* آمار */}
        <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className={`rounded-xl border p-4 ${statTone[s.tone]}`}>
              <p className="num text-2xl font-black leading-none sm:text-3xl">{s.value}</p>
              <p className="mt-2 text-[12px] font-semibold opacity-80">{s.label}</p>
            </div>
          ))}
        </section>

        {/* موانع */}
        <section className="mt-4 rounded-xl border border-red-200 bg-red-50/60 p-4 sm:p-5">
          <div className="flex items-center gap-2 text-red-900">
            <AlertIcon className="h-5 w-5" />
            <h2 className="text-sm font-black">دو یافتهٔ بازدارنده — تا اصلاح نشوند الگو را نَبُرید</h2>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {blockers.map((b) => (
              <li key={b.id}>
                <a
                  href={`#finding-${b.id}`}
                  className="block h-full rounded-lg border border-red-200 bg-white/80 p-3 transition hover:border-red-400 hover:bg-white"
                >
                  <span className="block text-[13px] font-extrabold text-red-900">{b.title}</span>
                  <span className="mt-1 block text-[12px] leading-6 text-red-800/80">{b.why}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* معیارها */}
        <section id="criteria" className="mt-12 scroll-mt-6">
          <SectionHead
            index="۰۱"
            title="شش معیار پذیرش"
            sub="این بخش مربوط به چاپ و خروجی است. هر شش معیار در اندازه‌گیری قبول شدند؛ شرح کوتاه شاهد هر کدام زیرش آمده است."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {criteria.map((c, i) => (
              <div
                key={c.id}
                className="print-avoid-break rounded-xl border border-emerald-200/80 bg-white p-4 shadow-[0_1px_0_rgba(28,25,23,0.04)]"
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-extrabold text-stone-900">
                      <span className="num me-1 text-stone-400">{i + 1}.</span>
                      {c.title}
                    </p>
                    <p className="bidi-plain mt-1.5 text-[12.5px] leading-6 text-stone-600">{c.evidence}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* یافته‌ها */}
        <section id="findings" className="mt-12 scroll-mt-6">
          <SectionHead
            index="۰۲"
            title="یافته‌ها"
            sub="هشت مورد؛ هر کدام با فایل و خط، روش بازتولید، شاهد اندازه‌گیری‌شده، شدت و اطمینان. فیلتر کنید یا همه را یک‌جا ببینید."
          />

          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            {filters.map((f) => {
              const n = f.id === "all" ? findings.length : count(f.id);
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-bold transition ${
                    active
                      ? "border-stone-900 bg-stone-900 text-stone-50"
                      : "border-stone-300 bg-white text-stone-600 hover:border-stone-400 hover:bg-stone-50"
                  }`}
                >
                  {f.label}
                  <span className={`num rounded-full px-1.5 text-[11px] ${active ? "bg-stone-700 text-stone-100" : "bg-stone-100 text-stone-500"}`}>
                    {n}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-4">
            {shown.map((f) => (
              <FindingCard key={f.id} finding={f} index={findings.indexOf(f)} />
            ))}
          </div>

          {shown.length === 0 && (
            <p className="rounded-xl border border-dashed border-stone-300 bg-white/60 p-8 text-center text-sm text-stone-500">
              در این دسته یافته‌ای نیست.
            </p>
          )}
        </section>

        {/* نامطمئن */}
        <section id="unverified" className="mt-12 scroll-mt-6">
          <SectionHead
            index="۰۳"
            title="چه چیزهایی را نتوانستم بسنجم"
            sub="این‌ها را صریح می‌گویم تا گزارش بیش از واقعیت ادعا نکند."
          />
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5">
            <ul className="grid gap-2.5">
              {unverified.map((u) => (
                <li key={u} className="flex items-start gap-2.5 text-[13px] leading-7 text-amber-950">
                  <AlertIcon className="mt-1 h-4 w-4 shrink-0 text-amber-700" />
                  <span>{u}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* اصلاح */}
        <section id="fixes" className="mt-12 scroll-mt-6">
          <SectionHead
            index="۰۴"
            title="ترتیب پیشنهادی اصلاح"
            sub="اول مواردی که می‌توانند لباس را خراب کنند؛ بعد موارد گمراه‌کننده و کوچک."
          />
          <ol className="grid gap-2.5">
            {fixes.map((f, i) => (
              <li
                key={f}
                className="print-avoid-break flex items-start gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <span className="num mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-black text-stone-50">
                  {i + 1}
                </span>
                <p className="text-[13.5px] leading-7 text-stone-800">{f}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* روش */}
        <section className="mt-12">
          <div className="rounded-2xl bg-stone-900 p-6 text-stone-200 sm:p-8">
            <div className="flex items-center gap-2 text-stone-50">
              <FileIcon className="h-5 w-5" />
              <h2 className="text-lg font-black">روش کار</h2>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {method.map((m) => (
                <li key={m} className="flex items-start gap-2 text-[12.5px] leading-6 text-stone-300">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
                  <span>{m}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-stone-700 pt-5 text-[11.5px] text-stone-400">
              <ShieldIcon className="h-4 w-4 text-emerald-400" />
              <span>این گزارش فقط مشاهده و اندازه‌گیری است؛ هیچ فایلی در پروژه تغییر نکرده است.</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-[11.5px] text-stone-500 sm:px-6 lg:px-8">
          <span>گزارش بازبینی مستقل الگوکش متریک · چاپ ۱:۱ و موتور الگو</span>
          <span className="num">نسخه‌های مقایسه‌شده: old-v1 ↔ new-v2</span>
        </div>
      </footer>
    </div>
  );
}
