import { type ReactNode, useMemo, useState } from "react";
import { DIFF, REPORT_MD, ZIP_B64, ZIP_BYTES, ZIP_NAME } from "./generated/artifacts";
import {
  FIXED_FA, REVIEWERS, STATUS_FA, type Fixed, type Row, type Status,
  changes, checks, method, notVerified, question, reviewerNotes, rows, verdict,
} from "./report";

const FA = "۰۱۲۳۴۵۶۷۸۹";
const fa = (n: number | string) => String(n).replace(/[0-9]/g, (d) => FA[+d]);

/** متن داخل ` ` نام کد است و چپ‌به‌راست نشان داده می‌شود */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) =>
        i % 2 ? (
          <code key={i} dir="ltr" className="mx-0.5 inline-block rounded-sm bg-table px-1.5 align-baseline font-mono text-[0.86em] leading-6 text-ink">{part}</code>
        ) : (
          part
        ),
      )}
    </>
  );
}

function save(name: string, data: BlobPart, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const STATUS_STYLE: Record<Status, string> = {
  confirmed: "bg-[#e1f1eb] text-ok",
  false: "bg-bad-bg text-bad",
  unverifiable: "bg-table text-ink-2",
  depends: "bg-warn-bg text-warn",
};
const FIXED_STYLE: Record<Fixed, string> = {
  yes: "bg-ok text-white",
  no: "border border-field text-ink-2",
  wait: "bg-tape text-ink",
};

function Chip({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[12.5px] leading-6 font-bold whitespace-nowrap ${className}`}>{children}</span>;
}

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 border-t border-rule py-10 sm:py-14">
      <h2 id={`${id}-h`} className="text-2xl leading-10 font-extrabold sm:text-[28px]">{title}</h2>
      {lead && <p className="mt-2 max-w-3xl text-ink-2">{lead}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

const NAV: [string, string][] = [
  ["verdict", "رأی"],
  ["question", "سؤال"],
  ["checks", "آزمون‌ها"],
  ["table", "جدول یافته‌ها"],
  ["changes", "تغییرها و فایل‌ها"],
  ["unverified", "بررسی‌نشده‌ها"],
];

function By({ r }: { r: Row }) {
  return (
    <span className="flex flex-wrap gap-1">
      {r.by.map((b) => (
        <span key={b} className={`rounded-sm px-1.5 text-[12.5px] leading-6 whitespace-nowrap ${b === "me" ? "bg-ink text-white" : "bg-wash text-ink-2 ring-1 ring-rule"}`}>{REVIEWERS[b]}</span>
      ))}
    </span>
  );
}

function StatusCell({ r }: { r: Row }) {
  return (
    <>
      <Chip className={STATUS_STYLE[r.status]}>{STATUS_FA[r.status]}</Chip>
      {r.statusNote && <span className="mt-1 block text-[13px] leading-6 text-ink-2">{r.statusNote}</span>}
    </>
  );
}
function FixedCell({ r }: { r: Row }) {
  return (
    <>
      <Chip className={FIXED_STYLE[r.fixed]}>{FIXED_FA[r.fixed]}</Chip>
      <span className="mt-1 block text-[13px] leading-6 text-ink-2"><Rich text={r.fixNote} /></span>
    </>
  );
}

function Findings() {
  const [status, setStatus] = useState<Status | "all">("all");
  const [onlyFixed, setOnlyFixed] = useState(false);
  const shown = useMemo(() => rows.filter((r) => (status === "all" || r.status === status) && (!onlyFixed || r.fixed === "yes")), [status, onlyFixed]);
  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const pill = "min-h-11 rounded-full border px-4 text-[14px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
  const on = "border-ink bg-ink text-white";
  const off = "border-field bg-paper text-ink hover:border-ink";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="صافی وضعیت">
        <button type="button" className={`${pill} ${status === "all" ? on : off}`} aria-pressed={status === "all"} onClick={() => setStatus("all")}>همه ({fa(rows.length)})</button>
        {(Object.keys(STATUS_FA) as Status[]).map((s) => (
          <button key={s} type="button" className={`${pill} ${status === s ? on : off}`} aria-pressed={status === s} onClick={() => setStatus(s)}>
            {STATUS_FA[s]} ({fa(count(s))})
          </button>
        ))}
        <label className="ms-1 flex min-h-11 cursor-pointer items-center gap-2 text-[14px] font-semibold">
          <input type="checkbox" className="check" checked={onlyFixed} onChange={(e) => setOnlyFixed(e.target.checked)} />
          فقط اصلاح‌شده‌ها ({fa(rows.filter((r) => r.fixed === "yes").length)})
        </label>
      </div>
      <p className="mt-3 text-[13.5px] text-muted" role="status">{fa(shown.length)} ردیف از {fa(rows.length)} ردیف</p>

      {/* میز: جدول واقعی */}
      <div className="mt-3 hidden overflow-hidden rounded-lg border border-rule bg-paper lg:block">
        <table className="w-full table-fixed border-collapse text-start text-[14px] leading-7">
          <thead className="bg-ink text-[13.5px] text-white">
            <tr>
              <th scope="col" className="w-11 px-3 py-3 text-start font-bold">#</th>
              <th scope="col" className="w-[21%] px-3 py-3 text-start font-bold">یافته</th>
              <th scope="col" className="w-[11%] px-3 py-3 text-start font-bold">گزارش‌دهنده</th>
              <th scope="col" className="w-[14%] px-3 py-3 text-start font-bold">وضعیت</th>
              <th scope="col" className="px-3 py-3 text-start font-bold">شاهد (اندازه‌گیری من)</th>
              <th scope="col" className="w-[17%] px-3 py-3 text-start font-bold">اصلاح شد؟</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.n} className="border-t border-rule align-top even:bg-wash/60">
                <td className="px-3 py-4 font-bold text-muted">{fa(r.n)}</td>
                <th scope="row" className="px-3 py-4 text-start font-bold">
                  {r.finding}
                  <span className="mt-1 block text-[12.5px] font-medium text-muted">{r.area}</span>
                </th>
                <td className="px-3 py-4"><By r={r} /></td>
                <td className="px-3 py-4"><StatusCell r={r} /></td>
                <td className="px-3 py-4 text-ink-2"><Rich text={r.evidence} /></td>
                <td className="px-3 py-4"><FixedCell r={r} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* گوشی و تبلت: همان ردیف‌ها به شکل کارت */}
      <ul className="mt-3 grid gap-3 lg:hidden">
        {shown.map((r) => (
          <li key={r.n} className="rounded-lg border border-rule bg-paper p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white">{fa(r.n)}</span>
              <div className="min-w-0">
                <h3 className="font-bold leading-7">{r.finding}</h3>
                <p className="text-[12.5px] text-muted">{r.area}</p>
              </div>
            </div>
            <dl className="mt-3 grid gap-3 text-[14px] leading-7">
              <div><dt className="text-[12.5px] font-bold text-muted">گزارش‌دهنده</dt><dd className="mt-1"><By r={r} /></dd></div>
              <div><dt className="text-[12.5px] font-bold text-muted">وضعیت</dt><dd className="mt-1"><StatusCell r={r} /></dd></div>
              <div><dt className="text-[12.5px] font-bold text-muted">شاهد (اندازه‌گیری من)</dt><dd className="mt-1 text-ink-2"><Rich text={r.evidence} /></dd></div>
              <div><dt className="text-[12.5px] font-bold text-muted">اصلاح شد؟</dt><dd className="mt-1"><FixedCell r={r} /></dd></div>
            </dl>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="mt-3 rounded-lg border border-rule bg-paper p-6 text-center text-ink-2">با این صافی ردیفی نیست.</p>}
    </>
  );
}

function Diff() {
  const lines = useMemo(() => DIFF.replace(/\n$/, "").split("\n"), []);
  return (
    <div className="scroll-thin max-h-[560px] overflow-auto rounded-lg border border-rule bg-[#fbfcfc]" dir="ltr" tabIndex={0} role="region" aria-label="متن diff">
      <pre className="min-w-max py-3 font-mono text-[12.5px] leading-6">
        {lines.map((l, i) => {
          const head = l.startsWith("diff ") || l.startsWith("index ") || l.startsWith("--- ") || l.startsWith("+++ ");
          const cls = head ? "text-muted font-bold" : l.startsWith("@@") ? "bg-[#e8eefb] text-back" : l.startsWith("+") ? "bg-[#e1f1eb] text-[#0a4e3c]" : l.startsWith("-") ? "bg-bad-bg text-[#8c1d17]" : "text-ink-2";
          return <span key={i} className={`block px-4 ${cls}`}>{l || " "}</span>;
        })}
      </pre>
    </div>
  );
}

export function ReportView({ onOpenApp }: { onOpenApp: () => void }) {
  const kb = fa(Math.round(ZIP_BYTES / 1024));
  return (
    <div className="min-h-dvh bg-wash text-ink">
      <a href="#verdict" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-50 focus:rounded-md focus:bg-tape focus:px-4 focus:py-2 focus:font-bold">پرش به رأی</a>

      <header className="sticky top-0 z-30 border-b border-ink bg-ink text-white">
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2 sm:px-6">
          <span aria-hidden="true" className="hidden h-7 w-7 flex-none items-center justify-center rounded-sm bg-tape text-[15px] font-black text-ink sm:flex">ا</span>
          <p className="min-w-0 flex-1 truncate text-[15px] font-bold"><span className="hidden sm:inline">الگوکش متریک، </span>گزارش نهایی</p>
          <button type="button" onClick={onOpenApp} className="min-h-11 flex-none rounded-md bg-tape px-4 text-[14px] font-bold text-ink transition-colors hover:bg-tape-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            باز کردن برنامهٔ اصلاح‌شده
          </button>
        </div>
        <nav aria-label="بخش‌های گزارش" className="scroll-thin overflow-x-auto border-t border-white/15">
          <ul className="mx-auto flex max-w-[1240px] gap-1 px-3 sm:px-5">
            {NAV.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="flex min-h-11 items-center px-3 text-[14px] whitespace-nowrap text-white/85 transition-colors hover:text-tape focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-tape">{label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-[1240px] px-4 sm:px-6">
        {/* ——— رأی ——— */}
        <section id="verdict" aria-labelledby="verdict-h" className="scroll-mt-28 py-10 sm:py-14">
          <p className="text-[14px] font-bold text-muted">رأی نهایی دربارهٔ برش پارچه</p>
          <div className="mt-3 grid gap-6 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-10">
            <div className="rise inline-flex w-fit -rotate-2 flex-col rounded-lg border-4 border-warn px-6 py-3 text-warn">
              <span className="text-[44px] leading-[1.25] font-black sm:text-[64px]">{verdict.short}</span>
              <span className="text-[13px] font-bold tracking-wide">تا جواب یک سؤال</span>
            </div>
            <h1 id="verdict-h" className="max-w-3xl text-[26px] leading-[1.6] font-extrabold sm:text-[34px] sm:leading-[1.55]">{verdict.title}</h1>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <article className="rounded-lg border border-rule bg-paper p-5 sm:p-6">
              <Chip className="bg-[#e1f1eb] text-ok">چاپ و چسباندن برگ‌ها: امن</Chip>
              <p className="mt-3 text-ink-2">{verdict.print}</p>
            </article>
            <article className="rounded-lg border border-rule bg-paper p-5 sm:p-6">
              <Chip className="bg-warn-bg text-warn">خودِ الگو: یک نقطهٔ باز</Chip>
              <p className="mt-3 text-ink-2">{verdict.draft}</p>
            </article>
          </div>

          <ul className="mt-4 grid gap-px overflow-hidden rounded-lg border border-rule bg-rule">
            {verdict.rules.map((r, i) => (
              <li key={i} className="flex gap-3 bg-paper px-5 py-3.5">
                <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-table text-[13px] font-bold">{fa(i + 1)}</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* ——— سؤال ——— */}
        <section id="question" aria-labelledby="question-h" className="scroll-mt-28 rounded-lg border-2 border-ink bg-tape/25 p-5 sm:p-8">
          <p className="text-[14px] font-bold text-ink-2">{question.title}</p>
          <h2 id="question-h" className="mt-1 text-[24px] leading-10 font-extrabold sm:text-[30px]">{question.body}</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {question.options.map((o) => (
              <div key={o.k} className="rounded-md border border-ink/25 bg-paper p-5">
                <h3 className="font-extrabold">{o.k}</h3>
                <p className="mt-2 text-ink-2"><Rich text={o.v} /></p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-semibold">{question.note}</p>
        </section>

        {/* ——— آزمون‌ها ——— */}
        <Section id="checks" title="آزمون‌های نهایی روی کد اصلاح‌شده" lead="همان پنج شرطی که خواسته بودی. هر عدد بعد از اصلاح‌ها دوباره اندازه‌گیری شد.">
          <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {checks.map((c, i) => (
              <li key={c.title} className="flex flex-col rounded-lg border border-rule bg-paper p-5">
                <div className="flex items-center gap-2 text-[13.5px] font-bold text-muted">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ok text-[12px] text-white" aria-hidden="true">✓</span>
                  {fa(i + 1)}. {c.title}
                </div>
                <p className="mt-2 text-[19px] leading-8 font-extrabold">{c.result}</p>
                <p className="mt-2 text-[14px] leading-7 text-ink-2"><Rich text={c.detail} /></p>
              </li>
            ))}
          </ol>
        </Section>

        {/* ——— جدول ——— */}
        <Section id="table" title="جدول یافته‌ها" lead="یافته‌های پنج بازبینی یکی شده‌اند و تکراری‌ها حذف شده‌اند. چهار ردیف آخر را هیچ بازبینی ننوشته بود. هر ردیف با اجرای کد دوباره سنجیده شده است.">
          <Findings />
          <h3 className="mt-10 text-xl font-extrabold">دربارهٔ پنج بازبینی</h3>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {reviewerNotes.map((n) => (
              <li key={n.who} className="rounded-lg border border-rule bg-paper p-4">
                <p className="font-bold">{REVIEWERS[n.who]}</p>
                <p className="mt-1 text-[14px] leading-7 text-ink-2"><Rich text={n.note} /></p>
              </li>
            ))}
          </ul>
        </Section>

        {/* ——— تغییرها ——— */}
        <Section id="changes" title="تغییرها و فایل‌ها" lead={changes.summary}>
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <div className="grid gap-3">
              {changes.files.map((f) => (
                <article key={f.file} className="rounded-lg border border-rule bg-paper p-5">
                  <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <code dir="ltr" className="font-mono text-[15px] font-bold">{f.file}</code>
                    <span className="text-[14px] text-ink-2">خط‌های <span dir="ltr" className="font-mono font-bold text-ink">{f.lines.split(", ").map((t, i) => (<span key={t}>{i > 0 && ", "}<span className="whitespace-nowrap">{t}</span></span>))}</span></span>
                  </h3>
                  <ul className="mt-3 grid gap-1.5 text-[14px] leading-7 text-ink-2">
                    {f.what.map((w) => (
                      <li key={w} className="flex gap-2"><span aria-hidden="true" className="mt-3 h-1.5 w-1.5 flex-none rounded-full bg-tape-2" /><span><Rich text={w} /></span></li>
                    ))}
                  </ul>
                </article>
              ))}
              <p className="text-[14px] leading-7 text-ink-2"><Rich text={changes.untouched} /></p>
            </div>

            <aside className="h-fit rounded-lg border border-ink bg-paper p-5">
              <h3 className="font-extrabold">فایل‌های تحویلی</h3>
              <p className="mt-1 text-[13.5px] leading-6 text-muted">پروژهٔ نهایی همان پوشهٔ new-v2 است که در جا اصلاح شده.</p>
              <div className="mt-4 grid gap-2">
                <button type="button" className="btn btn-main w-full" onClick={() => save(ZIP_NAME, fromB64(ZIP_B64) as BlobPart, "application/zip")}>
                  پروژهٔ نهایی، zip ({kb} کیلوبایت)
                </button>
                <button type="button" className="btn btn-line w-full" onClick={() => save("fixes-v2-to-final.diff", DIFF, "text/plain;charset=utf-8")}>فایل diff</button>
                <button type="button" className="btn btn-line w-full" onClick={() => save("REPORT-fa.md", REPORT_MD, "text/markdown;charset=utf-8")}>همین گزارش، Markdown</button>
                <button type="button" className="btn btn-line w-full" onClick={onOpenApp}>باز کردن برنامهٔ اصلاح‌شده</button>
              </div>
              <p className="mt-4 text-[13.5px] leading-6 text-ink-2">
                داخل zip: پوشهٔ پروژه، <code dir="ltr" className="font-mono">audit-scripts</code> با خروجی خام هر آزمون، فایل diff و همین گزارش. همین فایل‌ها در مخزن هم هستند:
                <code dir="ltr" className="mt-1 block rounded-sm bg-table px-2 py-1 font-mono text-[12px] break-all">repair3d/olgoo/final-deliverable/</code>
              </p>
            </aside>
          </div>

          <h3 className="mt-8 mb-3 text-xl font-extrabold">متن کامل diff</h3>
          <Diff />
        </Section>

        {/* ——— بررسی‌نشده‌ها ——— */}
        <Section id="unverified" title="چیزهایی که نتوانستم بررسی کنم" lead="هیچ‌کدام از این‌ها آزموده نشده است. اگر در گزارش چیزی دربارهٔ آن‌ها آمده، فقط همان اندازه‌ای است که کنارش نوشته‌ام.">
          <ul className="grid gap-px overflow-hidden rounded-lg border border-rule bg-rule md:grid-cols-2">
            {notVerified.map((n, i) => (
              <li key={i} className="flex gap-3 bg-paper px-5 py-4 text-[14.5px] leading-7">
                <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border border-field text-[12px] font-bold text-muted">؟</span>
                <span><Rich text={n} /></span>
              </li>
            ))}
          </ul>

          <h3 className="mt-10 text-xl font-extrabold">روش کار</h3>
          <ul className="mt-4 grid gap-2 text-[14.5px] leading-7 text-ink-2">
            {method.map((m, i) => (
              <li key={i} className="flex gap-2"><span aria-hidden="true" className="mt-3 h-1.5 w-1.5 flex-none rounded-full bg-ink" /><span><Rich text={m} /></span></li>
            ))}
          </ul>
        </Section>
      </main>

      <footer className="border-t border-rule bg-paper">
        <p className="mx-auto max-w-[1240px] px-4 py-6 text-[13.5px] leading-6 text-muted sm:px-6">
          مخزن <span dir="ltr" className="font-mono">anatal3/repair3d</span>، پوشهٔ <span dir="ltr" className="font-mono">olgoo</span>، commit <span dir="ltr" className="font-mono">0a88ca8</span>. اصلاح‌ها روی پوشهٔ <span dir="ltr" className="font-mono">metric-pattern-maker-custom-print-new-v2</span> انجام شده است.
        </p>
      </footer>
    </div>
  );
}
