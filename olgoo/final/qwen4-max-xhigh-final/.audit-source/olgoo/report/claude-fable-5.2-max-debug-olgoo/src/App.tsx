import { useMemo, useState, type ReactNode } from "react";
import {
  AREA,
  SEVERITY,
  criteria,
  findings,
  fuzzTable,
  meta,
  method,
  nextSteps,
  seamsTable,
  unverified,
  verdict,
  warningsTable,
  weakPoints,
  type Area,
  type Finding,
  type Severity,
} from "./report";
import { cn } from "./utils/cn";

const FA = "۰۱۲۳۴۵۶۷۸۹";
const fa = (n: number) => String(n).replace(/\d/g, (d) => FA[+d]);

/** متن با نام کد: هر چه میان دو ` باشد چپ‌به‌راست و با قلم کد می‌آید */
function Rich({ text }: { text: string }) {
  const parts = text.split("`");
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}</>;
}

const SEV_STYLE: Record<Severity, { chip: string; bar: string; dot: string }> = {
  ruin: { chip: "bg-bad-bg text-bad ring-bad/25", bar: "bg-bad", dot: "bg-bad" },
  mislead: { chip: "bg-warn-bg text-warn ring-warn/25", bar: "bg-tape", dot: "bg-tape-deep" },
  cosmetic: { chip: "bg-note-bg text-note ring-note/20", bar: "bg-note/50", dot: "bg-note" },
};

const NAV = [
  { id: "verdict", label: "حکم" },
  { id: "criteria", label: "شش معیار" },
  { id: "findings", label: "یافته‌ها" },
  { id: "right", label: "آنچه درست بود" },
  { id: "unverified", label: "بررسی‌نشده‌ها" },
  { id: "next", label: "گام بعد" },
];

function Check({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function SectionTitle({ id, kicker, title, children }: { id: string; kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-7">
      <p className="text-sm font-semibold text-tape-deep">{kicker}</p>
      <h2 id={id} className="mt-1 text-[1.7rem] font-extrabold leading-snug sm:text-3xl">{title}</h2>
      {children && <p className="mt-3 max-w-3xl text-ink-2">{children}</p>}
    </div>
  );
}

function DataTable({ head, rows, foot, label, minWidth = 560 }: { head: string[]; rows: string[][]; foot?: string; label: string; minWidth?: number }) {
  return (
    <figure>
      {/* گوشی: هر ردیف یک کارت، تا لازم نباشد جدول به پهلو کشیده شود */}
      <ul className="space-y-3 sm:hidden" aria-label={label}>
        {rows.map((r, i) => (
          <li key={i} className="rounded-lg border border-rule bg-sheet p-4">
            <p className="font-bold">{r[0]}</p>
            <dl className="mt-2 text-[15px] leading-7">
              {r.slice(1).map((c, j) => (
                <div key={j} className="flex items-baseline justify-between gap-4 border-t border-rule/60 py-1.5">
                  <dt className="max-w-[55%] shrink-0 text-muted">{head[j + 1]}</dt>
                  <dd className="text-end font-medium text-ink-2">{c}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-lg border border-rule bg-sheet sm:block" role="region" aria-label={label} tabIndex={0}>
        <table className="num w-full border-collapse text-[15px] leading-7" style={{ minWidth }}>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col" className="border-b border-rule bg-ink/[0.05] px-3.5 py-2.5 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-rule/70 last:border-0">
                {r.map((c, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="px-3.5 py-2.5 text-start font-semibold">
                      {c}
                    </th>
                  ) : (
                    <td key={j} className="px-3.5 py-2.5 text-ink-2">
                      {c}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {foot && <figcaption className="mt-2 text-sm text-muted">{foot}</figcaption>}
    </figure>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9.5rem_1fr] sm:gap-5">
      <dt className="text-sm font-semibold text-muted sm:pt-1">{term}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function FindingCard({ f }: { f: Finding }) {
  const s = SEV_STYLE[f.severity];
  return (
    <article id={`f-${f.id}`} className="relative overflow-hidden rounded-xl border border-rule bg-sheet shadow-[0_1px_0_rgb(23_32_46/0.04)]">
      <span className={cn("absolute inset-y-0 start-0 w-1.5", s.bar)} aria-hidden="true" />
      <header className="flex flex-wrap items-start gap-4 border-b border-rule/80 py-5 pe-5 ps-7">
        <span className="grid h-12 min-w-12 place-items-center rounded-lg bg-ink px-2 text-lg font-bold text-white" aria-label={`یافتهٔ ${f.id}`}>
          {f.id}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-bold leading-9">{f.title}</h3>
          <div className="mt-2.5 flex flex-wrap gap-2 text-sm">
            <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold ring-1", s.chip)}>
              <span className={cn("h-2 w-2 rounded-full", s.dot)} aria-hidden="true" />
              {SEVERITY[f.severity].label}
            </span>
            <span className="inline-flex items-center rounded-full bg-ink/[0.06] px-3 py-1 font-medium text-ink-2">{AREA[f.area]}</span>
          </div>
        </div>
      </header>
      <div className="space-y-5 py-5 pe-5 ps-7">
        <p className="text-[1.03rem]">
          <Rich text={f.summary} />
        </p>
        <dl className="space-y-5 border-t border-dashed border-rule pt-5">
          <Row term="شواهد اندازه‌گیری">
            <ul className="num space-y-2">
              {f.evidence.map((e, i) => (
                <li key={i} className="relative ps-5 before:absolute before:start-0 before:top-[0.85em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-ink/50">
                  <Rich text={e} />
                </li>
              ))}
            </ul>
            {f.id === "ر۲" && (
              <div className="mt-4">
                <DataTable {...warningsTable} label="سه هشدار پیش‌فرض پیش و پس از دو گزینهٔ برنامه" />
              </div>
            )}
          </Row>
          <Row term="راه بازتولید">
            <Rich text={f.repro} />
          </Row>
          <Row term="فایل و خط">
            <ul className="space-y-1.5 text-[0.97rem]">
              {f.where.map((w, i) => (
                <li key={i}>
                  <Rich text={w} />
                </li>
              ))}
            </ul>
          </Row>
          <Row term="اطمینان من">
            <Rich text={f.confidence} />
          </Row>
          <Row term="از کجا آمده">
            <Rich text={f.origin} />
          </Row>
          {f.risk && (
            <Row term="چرا مهم است">
              <Rich text={f.risk} />
            </Row>
          )}
          <Row term="پیشنهاد (اجرا نشده)">
            <Rich text={f.proposal} />
          </Row>
        </dl>
      </div>
    </article>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 cursor-pointer rounded-full border px-4 text-[15px] font-semibold transition-colors",
        active ? "border-ink bg-ink text-white" : "border-rule bg-sheet text-ink-2 hover:border-ink hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

export default function App() {
  const [area, setArea] = useState<"all" | Area>("all");
  const [sev, setSev] = useState<"all" | Severity>("all");

  const counts = useMemo(() => {
    const c: Record<Severity, number> = { ruin: 0, mislead: 0, cosmetic: 0 };
    findings.forEach((f) => c[f.severity]++);
    return c;
  }, []);
  const shown = useMemo(() => findings.filter((f) => (area === "all" || f.area === area) && (sev === "all" || f.severity === sev)), [area, sev]);

  return (
    <div className="min-h-screen">
      <a href="#verdict" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        پرش به حکم
      </a>

      {/* ——— سربرگ: گزارش با حکم شروع می‌شود ——— */}
      <header id="verdict" className="grid-paper border-b border-rule bg-sheet">
        <div className="tape h-5 w-full" aria-hidden="true" />
        <div className="mx-auto max-w-5xl px-5 pb-12 pt-9 sm:px-8">
          <p className="text-[15px] font-semibold leading-7 text-tape-deep">
            {meta.title} · {meta.subject}
          </p>
          <h1 className="mt-4 font-black leading-tight">
            <span className="block text-xl font-bold text-muted sm:text-2xl">حکم</span>
            <span className="mt-1 block text-[2.8rem] sm:text-7xl">{verdict.label}</span>
          </h1>
          <ol className="mt-5 flex flex-wrap gap-2 text-[15px]" aria-label="جای این حکم میان سه حالت ممکن">
            {["ایمن برای برش", "ایمن پس از اصلاح", "ایمن نیست"].map((v) => (
              <li
                key={v}
                aria-current={v === verdict.label ? "true" : undefined}
                className={cn("rounded-full border px-4 py-1 font-semibold", v === verdict.label ? "border-ink bg-tape text-ink" : "border-rule bg-sheet text-muted line-through decoration-muted/40")}
              >
                {v}
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-3xl text-lg leading-9">{verdict.why}</p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {verdict.parts.map((p) => (
              <div key={p.area} className={cn("rounded-xl border p-5", p.tone === "ok" ? "border-ok/30 bg-ok-bg" : "border-warn/30 bg-warn-bg")}>
                <p className="text-sm font-semibold text-ink-2">{p.area}</p>
                <p className={cn("mt-1 text-xl font-extrabold", p.tone === "ok" ? "text-ok" : "text-warn")}>{p.status}</p>
                <p className="mt-3 text-[0.98rem] leading-8 text-ink-2">{p.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px]">
            <span className="font-semibold">{fa(findings.length)} یافته:</span>
            {(Object.keys(SEVERITY) as Severity[]).map((k) => (
              <a key={k} href="#findings" onClick={() => setSev(k)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-1 font-medium text-ink-2 underline decoration-rule decoration-2 underline-offset-[6px] hover:text-ink hover:decoration-ink">
                <span className={cn("h-2.5 w-2.5 rounded-full", SEV_STYLE[k].dot)} aria-hidden="true" />
                {fa(counts[k])} {SEVERITY[k].label}
              </a>
            ))}
          </div>

          <dl className="mt-8 grid max-w-3xl gap-x-6 gap-y-2 border-t border-dashed border-rule pt-6 text-[15px] text-ink-2 sm:grid-cols-[6.5rem_1fr]">
            <dt className="font-semibold text-muted">منبع</dt>
            <dd>
              <Rich text={meta.source} />
            </dd>
            <dt className="font-semibold text-muted">مقایسه</dt>
            <dd>
              <Rich text={meta.compared} />
            </dd>
            <dt className="font-semibold text-muted">یادآوری</dt>
            <dd>{meta.note}</dd>
          </dl>
          <p className="mt-6 inline-flex items-center gap-2.5 rounded-full border border-ok/30 bg-ok-bg px-4 py-1.5 text-[15px] font-semibold text-ok">
            <Check className="h-4 w-4 shrink-0" />
            هیچ فایلی از پروژه تغییر نکرد؛ این فقط گزارش است.
          </p>
        </div>
      </header>

      {/* ——— ناوبری ——— */}
      <nav className="no-print sticky top-0 z-30 border-b border-rule bg-paper/90 backdrop-blur" aria-label="بخش‌های گزارش">
        <ul className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 py-2 sm:px-6">
          {NAV.map((n) => (
            <li key={n.id} className="shrink-0">
              <a href={`#${n.id}`} className="flex min-h-11 items-center rounded-full px-4 text-[15px] font-semibold text-ink-2 transition-colors hover:bg-ink hover:text-white">
                {n.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <main className="mx-auto max-w-5xl space-y-20 px-5 py-12 sm:px-8">
        {/* ——— شش معیار ——— */}
        <section id="criteria" aria-labelledby="criteria-h">
          <SectionTitle id="criteria-h" kicker="بخش چاپ" title="شش معیار پذیرش، با عدد اندازه‌گیری‌شده">
            هر شش معیار برقرار بود؛ معیار ۳ یک استثنا دارد که به نمایشگر PDF بستگی دارد و با رنگ زرد نشان داده شده. عددها را از خودِ فایل PDF بیرون کشیده‌ام، نه از روی خواندن کد.
          </SectionTitle>
          <ol className="grid gap-4 md:grid-cols-2">
            {criteria.map((c) => (
              <li key={c.n} className="flex flex-col rounded-xl border border-rule bg-sheet p-5">
                <div className="flex items-start gap-3.5">
                  <span
                    className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", c.caveat ? "bg-tape text-ink" : "bg-ok text-white")}
                    role="img"
                    aria-label={c.caveat ? "برقرار است، با یک استثنا" : "برقرار است"}
                  >
                    <Check className="h-5 w-5" />
                  </span>
                  <h3 className="text-[1.08rem] font-bold leading-8">
                    <span className="text-muted">{c.n}. </span>
                    <Rich text={c.title} />
                  </h3>
                </div>
                <p className="num mt-4 rounded-lg bg-ok-bg px-3.5 py-2 text-[1.02rem] font-bold text-ok">{c.measured}</p>
                {c.limit && <p className="num mt-1.5 text-sm text-muted">{c.limit}</p>}
                {c.caveat && (
                  <p className="mt-3 rounded-lg border border-warn/30 bg-warn-bg px-3.5 py-2.5 text-[0.95rem] leading-7 text-warn">
                    <Rich text={c.caveat} />
                  </p>
                )}
                <p className="mt-3 text-[0.96rem] leading-8 text-ink-2">
                  <Rich text={c.detail} />
                </p>
              </li>
            ))}
          </ol>

          <div className="mt-10 rounded-xl border border-rule bg-sheet p-5 sm:p-6">
            <h3 className="text-lg font-bold">نقطه‌ضعف‌هایی که گفته بودی و کاری که برای هر کدام کردم</h3>
            <ul className="mt-4 divide-y divide-rule/70">
              {weakPoints.map((w, i) => (
                <li key={i} className="grid gap-1.5 py-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
                  <p className="font-semibold text-ink-2">
                    <Rich text={w.was} />
                  </p>
                  <p className="text-[0.98rem]">
                    <Rich text={w.did} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ——— یافته‌ها ——— */}
        <section id="findings" aria-labelledby="findings-h">
          <SectionTitle id="findings-h" kicker="چاپ و رسم الگو" title="یافته‌ها">
            هر یافته فایل و خط، راه بازتولید، عدد اندازه‌گیری‌شده، شدت و میزان اطمینان من را دارد. نشانهٔ «چ» یعنی چاپ و «ر» یعنی رسم الگو.
          </SectionTitle>

          <div className="no-print mb-6 space-y-3 rounded-xl border border-rule bg-sheet p-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="فیلتر بر پایهٔ شدت">
              <span className="me-1 w-14 text-sm font-semibold text-muted">شدت</span>
              <FilterButton active={sev === "all"} onClick={() => setSev("all")}>
                همه ({fa(findings.length)})
              </FilterButton>
              {(Object.keys(SEVERITY) as Severity[]).map((k) => (
                <FilterButton key={k} active={sev === k} onClick={() => setSev(k)}>
                  {SEVERITY[k].label} ({fa(counts[k])})
                </FilterButton>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="فیلتر بر پایهٔ بخش">
              <span className="me-1 w-14 text-sm font-semibold text-muted">بخش</span>
              <FilterButton active={area === "all"} onClick={() => setArea("all")}>
                هر دو
              </FilterButton>
              {(Object.keys(AREA) as Area[]).map((k) => (
                <FilterButton key={k} active={area === k} onClick={() => setArea(k)}>
                  {AREA[k]}
                </FilterButton>
              ))}
            </div>
            <dl className="grid gap-x-6 gap-y-1 border-t border-dashed border-rule pt-3 text-sm text-ink-2 sm:grid-cols-3">
              {(Object.keys(SEVERITY) as Severity[]).map((k) => (
                <div key={k}>
                  <dt className="inline font-semibold">{SEVERITY[k].label}: </dt>
                  <dd className="inline">{SEVERITY[k].hint}</dd>
                </div>
              ))}
            </dl>
          </div>

          <p className="mb-4 text-sm text-muted" role="status" aria-live="polite">
            {fa(shown.length)} یافته از {fa(findings.length)} نمایش داده می‌شود.
          </p>
          <div className="space-y-6">
            {shown.map((f) => (
              <FindingCard key={f.id} f={f} />
            ))}
            {shown.length === 0 && (
              <div className="rounded-xl border border-dashed border-rule bg-sheet p-8 text-center">
                <p className="font-semibold">با این دو فیلتر یافته‌ای نیست.</p>
                <button
                  type="button"
                  className="mt-3 min-h-11 cursor-pointer rounded-full border border-ink px-5 font-semibold hover:bg-ink hover:text-white"
                  onClick={() => {
                    setSev("all");
                    setArea("all");
                  }}
                >
                  نمایش همهٔ یافته‌ها
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ——— آنچه درست بود ——— */}
        <section id="right" aria-labelledby="right-h">
          <SectionTitle id="right-h" kicker="رسم الگو" title="آنچه درست بود">
            «ایرادی پیدا نشد» هم نتیجه است. این‌ها را سنجیدم و درست بودند.
          </SectionTitle>

          <h3 className="mb-3 text-lg font-bold">درزهایی که به هم دوخته می‌شوند (الگوی پیش‌فرض، سانتی‌متر)</h3>
          <DataTable {...seamsTable} label="طول درزهای جفت" minWidth={680} />
          <p className="mt-3 text-[0.96rem] text-ink-2">
            طول‌ها را خودم از روی منحنی‌ها اندازه گرفتم. سرشانه، پهلو و زیر آستین دقیقاً برابرند و کاپ آستین درست به اندازهٔ «خورد» از حلقه بلندتر است.
          </p>

          <h3 className="mb-3 mt-10 text-lg font-bold">اندازه‌های کمینه، بیشینه و نامعمول</h3>
          <DataTable {...fuzzTable} label="آزمون اندازه‌های کمینه، بیشینه و نامعمول" minWidth={820} />
          <p className="mt-3 text-[0.96rem] text-ink-2">
            در هیچ‌کدام برنامه از کار نیفتاد، عدد خراب نساخت و خط الگو باز نماند. خودقطعی خط الگو فقط با اندازه‌هایی دیده شد که با هم نمی‌خوانند؛ جزئیات در یافتهٔ ر۵ است.
          </p>

          <h3 className="mb-3 mt-10 text-lg font-bold">چطور اندازه گرفتم</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {method.map((m, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-rule bg-sheet p-4 text-[0.98rem]">
                <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tape font-bold">{fa(i + 1)}</span>
                <span>
                  <Rich text={m} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* ——— بررسی‌نشده‌ها ——— */}
        <section id="unverified" aria-labelledby="unverified-h">
          <SectionTitle id="unverified-h" kicker="حدّ این گزارش" title="آنچه نتوانستم بررسی کنم">
            این‌ها را نسنجیده‌ام. دربارهٔ هیچ‌کدام نمی‌گویم «درست است».
          </SectionTitle>
          <ul className="space-y-3">
            {unverified.map((u, i) => (
              <li key={i} className="flex gap-4 rounded-xl border border-dashed border-ink/30 bg-sheet p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink/40 text-lg font-bold text-ink/60" aria-hidden="true">
                  ؟
                </span>
                <span className="text-[0.99rem]">
                  <Rich text={u} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-5 rounded-xl bg-warn-bg px-5 py-4 text-[0.99rem] font-medium text-warn">
            پیش از برش پارچه، مثل همیشه: اول فقط برگ یک را چاپ کن و هر دو ضلع مربع را با خط‌کش بسنج. این گزارش جای آن کار را نمی‌گیرد.
          </p>
        </section>

        {/* ——— گام بعد ——— */}
        <section id="next" aria-labelledby="next-h">
          <SectionTitle id="next-h" kicker="منتظر تأیید تو" title="گام بعد">
            طبق قرار، در این مرحله به هیچ فایلی دست نزدم. اگر تأیید کنی، این‌ها را به همین ترتیب اصلاح می‌کنم.
          </SectionTitle>
          <ol className="space-y-3">
            {nextSteps.map((s, i) => (
              <li key={i} className="flex flex-wrap items-start gap-x-4 gap-y-2 rounded-xl border border-rule bg-sheet p-4">
                <span className="num grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink font-bold text-white">{fa(i + 1)}</span>
                <span className="mt-1 shrink-0 rounded-md bg-ink/[0.07] px-2.5 py-0.5 text-sm font-bold">{s.id}</span>
                <span className="min-w-0 flex-1 basis-64 text-[0.99rem]">{s.text}</span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => window.print()} className="no-print mt-8 min-h-11 cursor-pointer rounded-full border-2 border-ink bg-sheet px-6 font-bold transition-colors hover:bg-ink hover:text-white">
            چاپ این گزارش
          </button>
        </section>
      </main>

      <footer className="border-t border-rule bg-sheet">
        <div className="mx-auto max-w-5xl px-5 py-8 text-sm leading-7 text-muted sm:px-8">
          <p>
            این گزارش از اجرای هر دو نسخهٔ کد و اندازه‌گیری خروجی به دست آمده است. نوار زرد بالای همین صفحه فقط تزئینی است و مقیاس ندارد.
          </p>
        </div>
        <div className="tape h-3 w-full" aria-hidden="true" />
      </footer>
    </div>
  );
}
