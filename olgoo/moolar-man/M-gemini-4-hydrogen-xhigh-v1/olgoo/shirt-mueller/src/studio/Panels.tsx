import { type ReactNode, useEffect, useRef } from "react";
import { type AuditRow, MUSLIN } from "../core/audit";
import { type Draft, PIECE_DEFS } from "../core/draft";
import {
  COLLAR_SPECS,
  type CollarStyle,
  DEFAULT_E,
  EASE_GROUPS,
  type EKey,
  type Eases,
  FIT_PRESETS,
  FORMULA_DOCS,
  type FigureMode,
  MEASURE_GROUPS,
  type Measures,
  type PlacketType,
  SIZE_TABLE_A,
  type Settings,
  type SourceTag,
  type TableVersion,
  fieldProps,
  measuresFromTable,
} from "../core/fields";
import { fa } from "../core/format";
import { PIECE_FA } from "../core/scene";
import type { Step } from "../core/steps";
import { Icon } from "../ui/Icon";
import { NumberField } from "../ui/NumberField";

const Head = ({ children }: { children: ReactNode }) => <h3 className="mt-5 border-b border-rule pb-1 font-bold first:mt-0">{children}</h3>;

const TAG_STYLE: Record<SourceTag, string> = {
  "سند": "bg-ok/12 text-ok",
  "منبع": "bg-back/12 text-back",
  "فرض": "bg-warn-bg text-warn",
};

function TagBadge({ tag }: { tag?: SourceTag }) {
  if (!tag) return null;
  return <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${TAG_STYLE[tag]}`}>{tag}</span>;
}

export function MeasurePanel({
  m,
  s,
  warns,
  onChange,
  onSettings,
}: {
  m: Measures;
  s: Settings;
  warns: { key: string; msg: string }[];
  onChange: (m: Measures) => void;
  onSettings: (s: Settings) => void;
}) {
  const applySize = (ver: TableVersion, size: number) => {
    onSettings({ ...s, sizeChart: ver, tableSize: size });
    onChange(measuresFromTable(ver, size));
  };

  return (
    <div>
      <section className="rounded-md border border-rule bg-wash p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">جدول سایز استاندارد</span>
          <TagBadge tag="سند" />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {(["A", "B"] as TableVersion[]).map((ver) => (
            <button
              key={ver}
              type="button"
              aria-pressed={s.sizeChart === ver}
              onClick={() => applySize(ver, s.tableSize ?? 50)}
              className="rounded border border-field px-2 py-1.5 text-xs font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {ver === "A" ? "نسخهٔ A (Fundamentals)" : "نسخهٔ B (تکمیلی)"}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {SIZE_TABLE_A.map((r) => (
            <button
              key={r.size}
              type="button"
              onClick={() => applySize(s.sizeChart, r.size)}
              className={`num rounded border px-2 py-0.5 text-xs font-semibold ${s.tableSize === r.size ? "border-ink bg-tape text-ink" : "border-field bg-paper text-ink-2"}`}
            >
              {fa(r.size, 0)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] leading-5 text-muted">
          ستون‌های Sd/Bw/Sw/Cw جدول A دارای آزادی پیش‌فرض هستند و جای فرمول خام پیراهن استفاده نمی‌شوند. دور گردن (neck_girth) از دور خط یقه جدا است.
        </p>
      </section>

      {MEASURE_GROUPS.map((g) => (
        <section key={g.title} className="mt-4">
          <Head>{g.title}</Head>
          {g.fields.map((f) => (
            <div key={f.key} className="relative">
              <NumberField
                {...fieldProps(f)}
                value={m[f.key]}
                warn={warns.find((w) => w.key === f.key)?.msg}
                onChange={(v) => {
                  onSettings({ ...s, tableSize: null });
                  onChange({ ...m, [f.key]: v });
                }}
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function EasePanel({
  d,
  e,
  s,
  onEase,
  onSettings,
  onReset,
}: {
  d: Draft;
  e: Eases;
  s: Settings;
  onEase: (e: Eases) => void;
  onSettings: (s: Settings) => void;
  onReset: () => void;
}) {
  const handleEaseChange = (key: EKey, val: number) => {
    if (key === "halfChestEase") {
      const sum = e.eBw + e.eSw + e.eCw || 1;
      const eBw = Math.round((val * (e.eBw / sum)) * 100) / 100;
      const eSw = Math.round((val * (e.eSw / sum)) * 100) / 100;
      const eCw = Math.round((val - eBw - eSw) * 100) / 100;
      onEase({ ...e, halfChestEase: val, eBw, eSw, eCw });
      return;
    }
    if (key === "eBw" || key === "eSw" || key === "eCw") {
      const next = { ...e, [key]: val };
      next.halfChestEase = Math.round((next.eBw + next.eSw + next.eCw) * 100) / 100;
      onEase(next);
      return;
    }
    onEase({ ...e, [key]: val });
  };

  return (
    <div>
      <Head>فرم برش (Fit Profile)</Head>
      <div className="mt-2 grid grid-cols-1 gap-2">
        {FIT_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={s.fit === p.id}
            onClick={() => {
              onSettings({ ...s, fit: p.id });
              onEase({ ...DEFAULT_E, ...p.e });
            }}
            className="rounded-md border border-field px-3 py-2 text-start transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            <span className="block font-semibold">{p.label}</span>
            <span className="block text-[12px] leading-5 opacity-80">{p.note}</span>
          </button>
        ))}
      </div>

      <Head>تیپ اندامی، یقه و سجاف</Head>
      <div className="mt-2 space-y-2.5 text-sm">
        <label className="block">
          <span className="mb-1 flex items-center justify-between font-medium">تیپ اندامی <TagBadge tag="سند" /></span>
          <select
            className="input"
            value={s.figureMode}
            onChange={(ev) => onSettings({ ...s, figureMode: ev.target.value as FigureMode })}
          >
            <option value="auto">خودکار (تشخیص فعلی: {d.b.figureType === "belly" ? "شکم‌دار" : d.b.figureType === "stocky" ? "چهارشانه" : "نرمال"})</option>
            <option value="normal">نرمال (Normal)</option>
            <option value="stocky">چهارشانه / توپر (Stocky)</option>
            <option value="belly">شکم‌دار (Belly — اصلاح CF و پهلو)</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center justify-between font-medium">مدل یقه <TagBadge tag="منبع" /></span>
          <select
            className="input"
            value={s.collarStyle}
            onChange={(ev) => onSettings({ ...s, collarStyle: ev.target.value as CollarStyle })}
          >
            {(Object.keys(COLLAR_SPECS) as CollarStyle[]).map((k) => (
              <option key={k} value={k}>{COLLAR_SPECS[k].label}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center justify-between font-medium">نوع سجاف جلو <TagBadge tag="سند" /></span>
          <select
            className="input"
            value={s.placketType}
            onChange={(ev) => onSettings({ ...s, placketType: ev.target.value as PlacketType })}
          >
            <option value="standard">استاندارد تاخورده (۱٫۵ هم‌پوشانی + ۳٫۰)</option>
            <option value="topstitched">رودوز (۱٫۲ هم‌پوشانی + ۲٫۴)</option>
            <option value="concealed">مخفی (۱٫۵ هم‌پوشانی + ۳٫۸)</option>
          </select>
        </label>

        <label className="flex cursor-pointer items-center justify-between py-1">
          <span>یوک پشت جدا <TagBadge tag="منبع" /></span>
          <input type="checkbox" role="switch" className="switch" checked={s.hasBackYoke} onChange={(ev) => onSettings({ ...s, hasBackYoke: ev.target.checked })} />
        </label>
        <label className="flex cursor-pointer items-center justify-between py-1">
          <span>جیب سینهٔ چپ <TagBadge tag="منبع" /></span>
          <input type="checkbox" role="switch" className="switch" checked={s.hasPocket} onChange={(ev) => onSettings({ ...s, hasPocket: ev.target.checked })} />
        </label>
        <label className="flex cursor-pointer items-center justify-between py-1">
          <span>اصلاح پرتحرک (رهبر ارکستر) <TagBadge tag="سند" /></span>
          <input type="checkbox" role="switch" className="switch" checked={s.conductorMode} onChange={(ev) => onSettings({ ...s, conductorMode: ev.target.checked })} />
        </label>
      </div>

      {EASE_GROUPS.map((g) => (
        <section key={g.title} className="mt-5">
          <Head>{g.title}</Head>
          {g.fields.map((f) => (
            <div key={f.key}>
              <div className="mt-1 flex justify-end"><TagBadge tag={f.tag} /></div>
              <NumberField
                {...fieldProps(f)}
                value={e[f.key]}
                onChange={(v) => v !== null && handleEaseChange(f.key, v)}
              />
            </div>
          ))}
        </section>
      ))}

      <button type="button" className="btn btn-line mt-5 w-full" onClick={onReset}>برگرداندن آزادی‌ها به پیش‌فرض</button>
    </div>
  );
}

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  cols = 3,
}: {
  label: string;
  value: T;
  options: { v: T; t: string; sub?: string }[];
  onChange: (v: T) => void;
  cols?: 2 | 3;
}) {
  return (
    <fieldset className="mt-4">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className={`grid gap-2 ${cols === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {options.map((o) => (
          <label
            key={o.v}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md border border-field px-2 py-1.5 text-center font-semibold transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white"
          >
            <input type="radio" className="sr-only" name={label} checked={value === o.v} onChange={() => onChange(o.v)} />
            {o.t}
            {o.sub && <span className="num text-[12px] leading-4 font-normal opacity-80">{o.sub}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CutPanel({ d, s, onSettings }: { d: Draft; s: Settings; onSettings: (s: Settings) => void }) {
  const set = (p: Partial<Settings["seam"]>) => onSettings({ ...s, seam: { ...s.seam, ...p } });
  const sizes = [0, 0.8, 1.2].map((v) => ({ v, t: v === 0 ? "ندارد" : `${fa(v, 1)} سانت` }));
  return (
    <div>
      <Head>لایهٔ مستقل جای دوخت</Head>
      <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
        <span>
          <span className="block font-medium">افزودن جای دوخت</span>
          <span className="block text-[13px] leading-5 text-muted">
            خاموش: خط خالص دوخت مولر (Net Pattern). روشن: خط برش مستقل بیرون خط دوخت.
          </span>
        </span>
        <input type="checkbox" role="switch" className="switch mt-1" checked={s.seam.on} onChange={(e) => set({ on: e.target.checked })} />
      </label>
      {s.seam.on && (
        <>
          <Choice label="سرشانه، پهلو و زیرآستین" value={s.seam.main} options={[0, 1.0, 1.2, 1.5].slice(0, 3).map((v) => ({ v, t: v === 0 ? "ندارد" : `${fa(v, 1)} سانت` }))} onChange={(main) => set({ main })} />
          <Choice label="یقه، حلقه، مچ و قطعات ریز" value={s.seam.curve} options={sizes} onChange={(curve) => set({ curve })} />
          <div className="mt-3">
            <NumberField label="جای دوخت پایین پیراهن" hint="در لبهٔ هلالی به‌صورت موازی اضافه می‌شود" value={s.seam.hem} min={0} max={5} onChange={(v) => v !== null && set({ hem: v })} />
          </div>
        </>
      )}

      <Head>قیدهای برش و وسط پشت</Head>
      <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
        <span>
          <span className="block font-medium">درز وسط پشت (به جای دولا)</span>
          <span className="block text-[13px] leading-5 text-muted">پشت دو تکه و قرینه بریده می‌شود.</span>
        </span>
        <input type="checkbox" role="switch" className="switch mt-1" checked={s.cbSeam} onChange={(e) => onSettings({ ...s, cbSeam: e.target.checked })} />
      </label>
      <label className="mt-2 flex cursor-pointer items-start justify-between gap-3 py-2">
        <span>
          <span className="block font-medium">آزادی باسن سخت‌گیرانهٔ سند (۸ سانت نصف)</span>
          <span className="block text-[13px] leading-5 text-muted">
            خاموش: حداقل ۴ سانت نصف (= ۸ کل، مطابق رفع تناقض با werdedesigner). روشن: هشدار زیر ۸ سانت نصف.
          </span>
        </span>
        <input type="checkbox" role="switch" className="switch mt-1" checked={s.enforceStrictSpecHipEase} onChange={(e) => onSettings({ ...s, enforceStrictSpecHipEase: e.target.checked })} />
      </label>

      <Head>فهرست برش و لایی ({fa(PIECE_DEFS.filter((x) => x.enabled(d)).length, 0)} قطعه)</Head>
      <ul className="mt-2 space-y-2 text-[13px]">
        {PIECE_DEFS.filter((def) => def.enabled(d)).map((def) => (
          <li key={def.id} className="rounded border border-rule p-2">
            <span className="block font-bold" style={{ color: def.color }}>{def.label}</span>
            <span className="block text-ink-2">برش: {def.cutNote(d)}</span>
            <span className="block text-muted">لایی: {def.interfacing(d)}</span>
          </li>
        ))}
      </ul>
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
              type="button"
              onClick={() => onPick(i)}
              aria-current={on ? "step" : undefined}
              className={`w-full rounded-md border px-3.5 py-3 text-start transition-colors ${on ? "border-ink bg-tape/25" : "border-rule bg-paper hover:border-ink-2"}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-bold"><span className="num me-1.5 text-muted">{fa(i + 1, 0)}</span>{s.title}</span>
                <span className="text-[13px] font-semibold">{s.id === "x1" ? "همه" : PIECE_FA[s.piece]}</span>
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

export function AuditPanel({ rows, body }: { rows: AuditRow[]; body: { key: string; msg: string }[] }) {
  const issues = rows.filter((r) => r.level !== "ok");
  const groups = [...new Set(rows.map((r) => r.group))];
  return (
    <div>
      {issues.length + body.length === 0 ? (
        <p className="flex items-center gap-2 rounded-md bg-wash px-4 py-3 font-semibold text-ok">
          <Icon name="check" />همهٔ اندازه‌های هندسی، درزهای جفت، یقه و آستین تایید شدند.
        </p>
      ) : (
        <div className="rounded-md bg-warn-bg px-4 py-3">
          <p className="font-bold">{fa(issues.length + body.length, 0)} مورد پیش از برش بررسی شود</p>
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
            <thead className="sr-only"><tr><th>مورد</th><th>روی الگو</th><th>وضعیت</th></tr></thead>
            <tbody>
              {rows.filter((r) => r.group === g).map((r) => (
                <tr key={r.id} className="border-b border-rule last:border-0">
                  <th scope="row" className="py-2 pe-2 text-start leading-6 font-medium">
                    {r.label}
                    <span className="num block text-[13px] leading-5 font-normal text-muted">هدف: {r.target}</span>
                    {r.level === "ok" && r.note && <span className="block text-[12px] leading-5 font-normal text-ink-2">{r.note}</span>}
                  </th>
                  <td className="num py-2 ps-2 text-end font-bold whitespace-nowrap">{r.value}</td>
                  <td className={`w-8 py-2 ps-2 ${MARK[r.level].cls}`}>
                    <Icon name={MARK[r.level].icon} size={18} />
                    <span className="sr-only">{MARK[r.level].t}</span>
                  </td>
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
      <div className="rounded-md bg-warn-bg p-3 text-[13px] leading-6 text-warn">
        <strong>یادآوری مهم پیش از برش:</strong> پیش از برش پارچهٔ اصلی، حتماً نمونهٔ متقال (Toile) بدوز و تعادل شانه، یقه، حلقه و آزادی سینه/باسن را روی بدن آزمایش کن.
      </div>
      <p className="num mt-3 font-bold">{fa(n, 0)} از {fa(MUSLIN.length, 0)} بررسی متقال انجام شده</p>
      <ul className="mt-2">
        {MUSLIN.map((m) => (
          <li key={m.id} className="border-b border-rule last:border-0">
            <label className="flex cursor-pointer gap-3 py-2.5">
              <input type="checkbox" className="check mt-0.5" checked={!!done[m.id]} onChange={(e) => onChange({ ...done, [m.id]: e.target.checked })} />
              <span>
                <span className="block leading-6 font-semibold">{m.title}</span>
                <span className="block text-[13px] leading-6 text-ink-2">{m.how}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <Head>جدول برچسب فرمول‌ها (سند / منبع / فرض)</Head>
      <ul className="mt-2 space-y-2 text-[12px]">
        {FORMULA_DOCS.map((f) => (
          <li key={f.id} className="rounded border border-rule p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">{f.name}</span>
              <TagBadge tag={f.tag} />
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-ink-2" dir="ltr">{f.formula}</p>
            <p className="mt-0.5 text-muted">{f.ref}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
