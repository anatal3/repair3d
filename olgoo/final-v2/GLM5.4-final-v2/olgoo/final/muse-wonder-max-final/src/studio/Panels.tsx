import { useEffect, useRef } from "react";
import { type AuditRow, MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import { DEFAULT_E, EASE_GROUPS, type EKey, type Eases, MEASURE_GROUPS, type Measures, PRESETS, type Settings, fieldProps } from "../core/fields";
import { fa } from "../core/format";
import { PIECE_FA } from "../core/scene";
import type { Step } from "../core/steps";
import { Icon } from "../ui/Icon";
import { NumberField } from "../ui/NumberField";

const Head = ({ children }: { children: string }) => <h3 className="mt-5 border-b border-rule pb-1 font-bold first:mt-0">{children}</h3>;

export function MeasurePanel({ m, warns, onChange }: { m: Measures; warns: { key: string; msg: string }[]; onChange: (m: Measures) => void }) {
  return (
    <div>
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
  const same = (p: Partial<Eases>) => (Object.keys(DEFAULT_E) as EKey[]).every((k) => e[k] === { ...DEFAULT_E, ...p }[k]);
  return (
    <div>
      <Head>نوع لباس</Head>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id} type="button" aria-pressed={same(p.e)} onClick={() => onEase({ ...DEFAULT_E, ...p.e })}
            className="rounded-md border border-field px-3 py-2 text-start transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            <span className="block font-semibold">{p.label}</span>
            <span className="block text-[13px] leading-5 opacity-80">{p.note}</span>
          </button>
        ))}
      </div>
      {EASE_GROUPS.map((g) => (
        <section key={g.title} className="mt-5">
          <Head>{g.title}</Head>
          {g.title === "حلقه و آستین" && (
            <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
              <span>
                <span className="block font-medium">تطبیق حلقه با بدن</span>
                <span className="block text-[13px] leading-5 text-muted">
                  {d.fit.status === "ok" ? `گودی را ${fa(d.fit.ed, 2)} گرفت تا حلقه ${fa(d.fit.target)} شود.` : `گودی را خودش پیدا می‌کند تا حلقه ${fa(d.M.ah)} شود.`}
                </span>
              </span>
              <input type="checkbox" role="switch" className="switch mt-1" checked={s.fitArm} onChange={(ev) => onSettings({ ...s, fitArm: ev.target.checked })} />
            </label>
          )}
          {g.fields.map((f) => (
            <NumberField
              key={f.key} {...fieldProps(f)} value={e[f.key]} disabled={f.key === "ed" && d.fit.status === "ok"}
              hint={f.key === "ed" && d.fit.status === "ok" ? "تا تطبیق حلقه روشن است استفاده نمی‌شود" : f.hint}
              onChange={(v) => v !== null && onEase({ ...e, [f.key]: v })}
            />
          ))}
        </section>
      ))}
      <section className="mt-5">
        <Head>پهلو و وسط پشت</Head>
        <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
          <span>
            <span className="block font-medium">درز وسط پشت</span>
            <span className="block text-[13px] leading-5 text-muted">
              {!s.cbSeam
                ? `وقتی باسن خیلی از کمر گشادتر است، بخشی از گشادی را از پهلو به وسط پشت می‌برد. شیب پهلو فعلاً ${fa(d.maxSlope, 1)}° است.`
                : d.b.cb > 0.01
                  ? `${fa(d.b.cb, 2)} سانت به وسط پشت رفت؛ شیب پهلو ${fa(d.maxSlope, 1)}°.`
                  : d.b.flare > d.b.flareCap
                    ? "جایی برای انتقال نماند."
                    : `لازم نشد؛ شیب پهلو ${fa(d.maxSlope, 1)}° است و وسط پشت دولا می‌ماند.`}
            </span>
          </span>
          <input type="checkbox" role="switch" className="switch mt-1" checked={s.cbSeam} onChange={(ev) => onSettings({ ...s, cbSeam: ev.target.checked })} />
        </label>
        <NumberField
          label="سقف تورفتگی وسط پشت" hint={s.cbSeam ? "در خط کمر؛ باقی به پنس‌ها می‌رود" : "با روشن شدن درز وسط پشت کار می‌کند"} value={s.cbMax} min={0} max={4}
          disabled={!s.cbSeam} onChange={(v) => v !== null && onSettings({ ...s, cbMax: v })}
        />
        {s.cbSeam && d.b.princessNeeded > 0.01 && <p className="mt-1 text-[13px] leading-5 text-warn">با سقف‌ها هم {fa(d.b.princessNeeded, 2)} سانت گیر کمر جا نشد. برش عصایی یا دو پنس لازم است.</p>}
      </section>
      <button type="button" className="btn btn-line mt-5 w-full" onClick={onReset}>برگرداندن آزادی‌ها به پیش‌فرض</button>
    </div>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange, cols = 3 }: { label: string; value: T; options: { v: T; t: string; sub?: string }[]; onChange: (v: T) => void; cols?: 2 | 3 }) {
  return (
    <fieldset className="mt-4">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className={`grid gap-2 ${cols === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((o) => (
          <label key={o.v} className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md border border-field px-2 py-1.5 text-center font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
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
  const sizes = [0, 1, 1.5].map((v) => ({ v, t: v === 0 ? "ندارد" : `${fa(v, v % 1 ? 1 : 0)} سانت` }));
  return (
    <div>
      <Head>لبهٔ برش</Head>
      <Choice
        label="الگو تا کجا بریده شود؟" cols={2} value={s.cut} onChange={(cut) => onSettings({ ...s, cut })}
        options={[
          { v: "shirt", t: "قد شومیز", sub: fa(d.M.shirt) }, { v: "dress", t: "قد لباس", sub: fa(d.M.dress) },
          { v: "hip", t: "خط باسن", sub: fa(d.b.hipY) }, { v: "waist", t: "خط کمر", sub: fa(d.b.bl) },
        ]}
      />
      <div className="mt-6" />
      <Head>جای دوخت</Head>
      <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
        <span>
          <span className="block font-medium">اضافه کردن جای دوخت</span>
          <span className="block text-[13px] leading-5 text-muted">خاموش: الگوی مادر خام، مثل کتاب متریک. روشن: خط برش پررنگ دور خط دوخت.</span>
        </span>
        <input type="checkbox" role="switch" className="switch mt-1" checked={s.seam.on} onChange={(e) => set({ on: e.target.checked })} />
      </label>
      {s.seam.on && (
        <>
          <Choice label="سرشانه، پهلو و زیر آستین" value={s.seam.main} options={sizes} onChange={(main) => set({ main })} />
          <Choice label="یقه، حلقه و کاپ" value={s.seam.curve} options={sizes} onChange={(curve) => set({ curve })} />
          <div className="mt-3">
            <NumberField label="زاپاس لبهٔ پایین و مچ" hint="قرینهٔ پهلو باز می‌شود تا بعد از تا خوردن بنشیند" value={s.seam.hem} min={0} max={10} onChange={(v) => v !== null && set({ hem: v })} />
          </div>
          <p className="mt-2 text-[13px] leading-6 text-muted">وسط جلو روی دولاست و جای دوخت نمی‌گیرد. وسط پشت فقط وقتی درز دارد (تنظیم «پهلو و وسط پشت» در تب آزادی) جای دوخت می‌گیرد.</p>
          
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
            <button
              type="button" onClick={() => onPick(i)} aria-current={on ? "step" : undefined}
              className={`w-full rounded-md border px-3.5 py-3 text-start transition-colors ${on ? "border-ink bg-tape/25" : "border-rule bg-paper hover:border-ink-2"}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-bold"><span className="num me-1.5 text-muted">{fa(i + 1, 0)}</span>{s.title}</span>
                <span className="text-[13px] font-semibold" style={{ color: s.id === "x1" ? undefined : `var(--color-${s.piece})` }}>{s.id === "x1" ? "همه" : PIECE_FA[s.piece]}</span>
              </span>
              <span className="mt-1 block text-[14px] leading-6 text-ink-2">{s.body}</span>
              <span className="mt-2 block">
                {s.rows.map((r) => (
                  <span key={r.k} className="flex items-baseline justify-between gap-3 border-t border-ink/10 py-1 text-[14px] leading-6">
                    <span className="min-w-0">
                      {r.k}
                      {r.f && <span dir={rtl(r.f) ? "rtl" : "ltr"} className="num block text-[13px] leading-5 text-muted" style={{ textAlign: "right" }}>{r.f}</span>}
                    </span>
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

const ACTION_LABEL = { fitArm: "روشن کردن تطبیق حلقه", enableCb: "روشن کردن درز وسط پشت" } as const;

export function AuditPanel({ rows, body, onAction }: { rows: AuditRow[]; body: { key: string; msg: string }[]; onAction: (a: "fitArm" | "enableCb") => void }) {
  const issues = rows.filter((r) => r.level !== "ok");
  const groups = [...new Set(rows.map((r) => r.group))];
  const actions = [...new Set(issues.flatMap((r) => (r.action ? [r.action] : [])))];
  return (
    <div>
      {issues.length + body.length === 0 ? (
        <p className="flex items-center gap-2 rounded-md bg-wash px-4 py-3 font-semibold text-ok"><Icon name="check" />همهٔ درزها و اندازه‌ها با هم می‌خوانند.</p>
      ) : (
        <div className="rounded-md bg-warn-bg px-4 py-3">
          <p className="font-bold">{fa(issues.length + body.length, 0)} مورد پیش از برش بررسی شود</p>
          <ul className="mt-1.5 space-y-1.5 text-[14px] leading-6">
            {body.map((w) => <li key={w.msg}>{w.msg} اندازه را دوباره بگیر.</li>)}
            {issues.map((r) => r.note && <li key={r.id}><span className="font-semibold">{r.label}:</span> {r.note}</li>)}
          </ul>
          {actions.map((a) => <button key={a} type="button" className="btn btn-main mt-3 w-full" onClick={() => onAction(a)}>{ACTION_LABEL[a]}</button>)}
        </div>
      )}
      {groups.map((g) => (
        <section key={g} className="mt-5">
          <Head>{g}</Head>
          <table className="w-full">
            <thead className="sr-only"><tr><th>مورد</th><th>روی الگو</th><th>وضعیت</th></tr></thead>
            <tbody>
              {rows.filter((r) => r.group === g).map((r) => (
                <tr key={r.id} className="border-b border-rule last:border-0">
                  <th scope="row" className="py-2 pe-2 text-start leading-6 font-medium">
                    {r.label}
                    <span className="num block text-[13px] leading-5 font-normal text-muted">هدف: {r.target}</span>
                    {r.level === "ok" && r.note && <span className="block text-[13px] leading-5 font-normal text-ink-2">{r.note}</span>}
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
      <p className="text-ink-2">این فرمول‌ها تجربی‌اند. پیش از پارچهٔ اصلی روی متقال بدوز و هر کدام را که دیدی علامت بزن.</p>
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
