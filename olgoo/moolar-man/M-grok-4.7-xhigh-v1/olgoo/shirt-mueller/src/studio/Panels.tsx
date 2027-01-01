import { useEffect, useRef } from "react";
import { type AuditRow, MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import { figureLabel } from "../core/draft";
import {
  DEFAULT_E, EASE_GROUPS, type EKey, type Eases, MEASURE_GROUPS, type Measures, PRESETS,
  SIZES, type Settings, easesFor, fieldProps, measuresFromSize, sizeRow,
} from "../core/fields";
import { fa } from "../core/format";
import { PIECE_FA } from "../core/scene";
import type { Step } from "../core/steps";
import { Icon } from "../ui/Icon";
import { NumberField } from "../ui/NumberField";

const Head = ({ children }: { children: string }) => <h3 className="mt-5 border-b border-rule pb-1 font-bold first:mt-0">{children}</h3>;

export function MeasurePanel({ m, warns, onChange, s, onSettings }: {
  m: Measures; warns: { key: string; msg: string }[]; onChange: (m: Measures) => void; s?: Settings; onSettings?: (s: Settings) => void;
}) {
  const apply = (chart: Settings["chart"], size: number, auxFromB: boolean) => {
    if (!s || !onSettings) return;
    onSettings({ ...s, chart, size, auxFromB });
    onChange(measuresFromSize(chart, size, auxFromB));
  };
  const row = s ? sizeRow(s.size || 50) : null;
  return (
    <div>
      {s && onSettings && (
        <section>
          <Head>جدول سایز</Head>
          <p className="mt-2 text-[13px] leading-5 text-muted">جدول A و B قاطی نمی‌شوند. Ng دور خط یقه است و وارد فرمول گردن نمی‌شود.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["B", "A"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={s.chart === c} onClick={() => apply(c, s.size || 50, s.auxFromB)}
                className="rounded-md border border-field px-3 py-2 text-start font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">
                جدول {c}
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1">
            {SIZES.map((n) => (
              <button key={n} type="button" aria-pressed={s.size === n} onClick={() => apply(s.chart, n, s.auxFromB)}
                className="num min-h-10 rounded-md border border-field aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{n}</button>
            ))}
          </div>
          {s.chart === "A" && (
            <label className="mt-3 flex items-start gap-2 text-[13px] leading-5">
              <input type="checkbox" className="check mt-1" checked={s.auxFromB} onChange={(e) => apply("A", s.size || 50, e.target.checked)} />
              <span>کپی آگاهانهٔ دور گردن، مچ و بازو از جدول B. بدون این، آن سه تا فرضی‌اند.</span>
            </label>
          )}
          {row && <p className="num mt-2 text-[13px] text-muted">Ng جدول B برای این سایز {fa(row.ng, 1)} است و استفاده نمی‌شود.</p>}
        </section>
      )}
      {MEASURE_GROUPS.map((g) => (
        <section key={g.title}>
          <Head>{g.title}</Head>
          {g.fields.map((f) => (
            <NumberField key={f.key} {...fieldProps(f)} value={m[f.key]} warn={warns.find((w) => w.key === f.key)?.msg} onChange={(v) => onChange({ ...m, [f.key]: v })} />
          ))}
        </section>
      ))}
    </div>
  );
}

export function EasePanel({ d, e, s, onEase, onSettings, onReset }: { d: Draft; e: Eases; s: Settings; onEase: (e: Eases) => void; onSettings: (s: Settings) => void; onReset: () => void }) {
  return (
    <div>
      <Head>فرم پیراهن</Head>
      <p className="mt-2 text-[13px] leading-5 text-muted">تیپ اندام: {figureLabel(d.figure)}. آزادی باسن حداقل ۸ سانت روی نصف دور نیست.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" aria-pressed={s.fit === p.id} onClick={() => { onSettings({ ...s, fit: p.id }); onEase(easesFor(p.id)); }}
            className="rounded-md border border-field px-2 py-2 text-start aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">
            <span className="block font-semibold">{p.label}</span>
            <span className="block text-[12px] leading-5 opacity-80">{p.note}</span>
          </button>
        ))}
      </div>
      {EASE_GROUPS.map((g) => (
        <section key={g.title}>
          <Head>{g.title}</Head>
          {g.fields.map((f) => (
            <NumberField key={f.key} {...fieldProps(f)} value={e[f.key]} onChange={(v) => v !== null && onEase({ ...e, [f.key]: v })} />
          ))}
        </section>
      ))}
      <section>
        <Head>ساخت</Head>
        <label className="mt-2 flex items-start justify-between gap-3 py-2">
          <span><span className="block font-medium">آزادی حرکت بیشتر</span><span className="block text-[13px] text-muted">فرض: عمق حلقه +۲ و تاج کوتاه‌تر. سند عدد نداده.</span></span>
          <input type="checkbox" role="switch" className="switch mt-1" checked={s.movement} onChange={(ev) => onSettings({ ...s, movement: ev.target.checked })} />
        </label>
        <NumberField label="جمع وسط پشت در باسن" hint="سند: تا ۴ سانت، اختیاری. پیش‌فرض صفر." value={s.cbHip} min={0} max={4} onChange={(v) => v !== null && onSettings({ ...s, cbHip: v })} />
        <NumberField label="گودی یقه پشت" hint="فرض: ۲ سانت." value={s.backNeck} min={0.8} max={4} onChange={(v) => v !== null && onSettings({ ...s, backNeck: v })} />
        <NumberField label="اضافهٔ گودی یقه جلو" hint="منبع ناقص: عرض یقه + این مقدار." value={s.frontNeckExtra} min={0} max={4} onChange={(v) => v !== null && onSettings({ ...s, frontNeckExtra: v })} />
      </section>
      <button type="button" className="btn btn-line mt-5 w-full" onClick={onReset}>برگرداندن آزادی‌ها به معمولی</button>
      <p className="mt-3 text-[12px] text-muted">پیش‌فرض ذخیره‌شده: نصف سینه {fa(DEFAULT_E.halfChest, 1)}</p>
    </div>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange, cols = 3 }: { label: string; value: T; options: { v: T; t: string; sub?: string }[]; onChange: (v: T) => void; cols?: 2 | 3 }) {
  return (
    <fieldset className="mt-4">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className={`grid gap-2 ${cols === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((o) => (
          <label key={o.v} className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md border border-field px-2 py-1.5 text-center font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white">
            <input type="radio" className="sr-only" name={label} checked={value === o.v} onChange={() => onChange(o.v)} />
            {o.t}
            {o.sub && <span className="num text-[13px] leading-5 font-normal opacity-80">{o.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CutPanel({ d, s, onSettings }: { d: Draft; s: Settings; onSettings: (s: Settings) => void }) {
  const set = (p: Partial<Settings["seam"]>) => onSettings({ ...s, seam: { ...s.seam, ...p } });
  const sizes = [0, 0.7, 1, 1.5].map((v) => ({ v, t: v === 0 ? "ندارد" : `${fa(v, v % 1 ? 1 : 0)}` }));
  return (
    <div>
      <Head>لبه</Head>
      <Choice label="تا کجا" cols={3} value={s.cut} onChange={(cut) => onSettings({ ...s, cut })}
        options={[{ v: "shirt", t: "قد پیراهن", sub: fa(d.M.shirt) }, { v: "hip", t: "باسن", sub: fa(d.geom.hipY) }, { v: "waist", t: "کمر", sub: fa(d.geom.waistY) }]} />
      <Choice label="لبهٔ پایین" cols={2} value={s.hem} onChange={(hem) => onSettings({ ...s, hem })}
        options={[{ v: "curved", t: "هلال", sub: "منبع +۴ پهلو" }, { v: "straight", t: "صاف" }]} />
      <Choice label="سجاف" cols={2} value={s.placket} onChange={(placket) => onSettings({ ...s, placket })}
        options={[{ v: "separate", t: "جدا" }, { v: "grown", t: "یکسره", sub: "سند" }]} />
      <Head>جای دوخت</Head>
      <label className="mt-2 flex items-start justify-between gap-3 py-2">
        <span>
          <span className="block font-medium">اضافه کردن جای دوخت</span>
          <span className="block text-[13px] leading-5 text-muted">خاموش: خط دوخت خالص. روشن: خط برش در لایهٔ جدا.</span>
        </span>
        <input type="checkbox" role="switch" className="switch mt-1" checked={s.seam.on} onChange={(e) => set({ on: e.target.checked })} />
      </label>
      {s.seam.on && (
        <>
          <Choice label="درز راست" value={s.seam.main} options={sizes} onChange={(main) => set({ main })} />
          <Choice label="یقه و حلقه" value={s.seam.curve} options={sizes} onChange={(curve) => set({ curve })} />
          <NumberField label="زاپاس لبه" hint="فقط لبهٔ پایین و مچ" value={s.seam.hem} min={0} max={6} onChange={(v) => v !== null && set({ hem: v })} />
        </>
      )}
    </div>
  );
}

const rtl = (f: string) => /[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]/.test(f);
export function StepsPanel({ steps, index, onPick }: { steps: Step[]; index: number | null; onPick: (i: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (index === null) return;
    const li = list.current?.children[index] as HTMLElement | undefined;
    const box = li?.closest<HTMLElement>("[data-scroll]");
    if (!li || !box) return;
    const top = li.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12;
    box.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [index]);
  return (
    <ol ref={list} className="space-y-2">
      {steps.map((s, i) => {
        const on = i === index;
        return (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(i)} aria-current={on ? "step" : undefined}
              className={`w-full rounded-md border px-3.5 py-3 text-start transition-colors ${on ? "border-ink bg-tape/25" : "border-rule bg-paper hover:border-ink-2"}`}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-bold"><span className="num me-1.5 text-muted">{fa(i + 1, 0)}</span>{s.title}</span>
                <span className="text-[13px] font-semibold">{PIECE_FA[s.piece]}</span>
              </span>
              <span className="mt-1 block text-[14px] leading-6 text-ink-2">{s.body}</span>
              <span className="mt-2 block">
                {s.rows.map((r) => (
                  <span key={r.k} className="flex items-baseline justify-between gap-3 border-t border-ink/10 py-1 text-[14px] leading-6">
                    <span className="min-w-0">{r.k}{r.f && <span dir={rtl(r.f) ? "rtl" : "ltr"} className="num block text-[13px] leading-5 text-muted">{r.f}</span>}</span>
                    <span className="num shrink-0 font-bold">{r.v}</span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const MARK = {
  ok: { icon: "check", cls: "text-ok", t: "درست" },
  warn: { icon: "warn", cls: "text-warn", t: "بررسی کن" },
  bad: { icon: "x", cls: "text-bad", t: "خطا" },
} as const;

export function AuditPanel({ rows, body }: { rows: AuditRow[]; body: { key: string; msg: string }[]; onAction?: (a: string) => void }) {
  const issues = rows.filter((r) => r.level !== "ok");
  const groups = [...new Set(rows.map((r) => r.group))];
  return (
    <div>
      {issues.length + body.length === 0 ? (
        <p className="flex items-center gap-2 rounded-md bg-wash px-4 py-3 font-semibold text-ok"><Icon name="check" />کنترل‌های عددی این الگو برقرارند. باز هم متقال لازم است.</p>
      ) : (
        <div className="rounded-md bg-warn-bg px-4 py-3">
          <p className="font-bold">{fa(issues.length + body.length, 0)} مورد پیش از برش</p>
          <ul className="mt-1.5 space-y-1.5 text-[14px] leading-6">
            {body.map((w) => <li key={w.msg}>{w.msg}</li>)}
            {issues.map((r) => r.note && <li key={r.id}><span className="font-semibold">{r.label}:</span> {r.note}</li>)}
          </ul>
        </div>
      )}
      {groups.map((g) => (
        <section key={g} className="mt-5">
          <Head>{g}</Head>
          <table className="w-full">
            <tbody>
              {rows.filter((r) => r.group === g).map((r) => (
                <tr key={r.id} className="border-b border-rule last:border-0">
                  <th scope="row" className="py-2 pe-2 text-start leading-6 font-medium">
                    {r.label}
                    <span className="num block text-[13px] leading-5 font-normal text-muted">هدف: {r.target}</span>
                  </th>
                  <td className="num py-2 ps-2 text-end font-bold whitespace-nowrap">{r.value}</td>
                  <td className={`w-8 py-2 ps-2 ${MARK[r.level].cls}`}><Icon name={MARK[r.level].icon} size={18} /><span className="sr-only">{MARK[r.level].t}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

export function MuslinPanel({ done, onChange }: { done: Record<string, boolean>; onChange: (d: Record<string, boolean>) => void }) {
  const n = MUSLIN.filter((m) => done[m.id]).length;
  return (
    <div>
      <p className="text-ink-2">پیش از برش پارچهٔ اصلی باید نمونهٔ متقال دوخته شود. عددهای برنامه جای پرو را نمی‌گیرند.</p>
      <p className="num mt-2 font-bold">{fa(n, 0)} از {fa(MUSLIN.length, 0)} انجام شده</p>
      <ul className="mt-2">
        {MUSLIN.map((m) => (
          <li key={m.id} className="border-b border-rule last:border-0">
            <label className="flex cursor-pointer gap-3 py-3">
              <input type="checkbox" className="check mt-0.5" checked={!!done[m.id]} onChange={(e) => onChange({ ...done, [m.id]: e.target.checked })} />
              <span>
                <span className="block leading-6 font-semibold">{m.title}</span>
                <span className="block text-[14px] leading-6 text-ink-2">{m.how}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
