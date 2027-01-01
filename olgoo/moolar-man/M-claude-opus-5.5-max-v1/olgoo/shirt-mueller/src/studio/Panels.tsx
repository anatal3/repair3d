import { useEffect, useRef } from "react";
import { type AuditRow, MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import {
  BODY_FIELDS, type BodyKey, FIGURE_FA, FIT_FA, type Fit, PARAMS, PARAM_GROUPS, type PKey, SIZES, type ShirtInput, TABLE_FA, TAG_FA, type TableId,
  bodyFromTable, ctxOf, figureOf, noteOf, tagOf,
} from "../core/fields";
import { fa } from "../core/format";
import { PIECES, PIECE_COLOR as PIECE_COLOR_REF, PIECE_FA, cutText } from "../core/scene";
import type { Step } from "../core/steps";
import { Icon } from "../ui/Icon";
import { NumberField } from "../ui/NumberField";

const Head = ({ children }: { children: string }) => <h3 className="mt-5 border-b border-rule pb-1 font-bold first:mt-0">{children}</h3>;
const TAG_CLS = { doc: "bg-[#1d5aa6] text-white", src: "bg-[#0c7458] text-white", asm: "bg-tape text-ink" } as const;

function Choice<T extends string | number>({ label, value, options, onChange, cols = 3 }: { label: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; cols?: 2 | 3 | 4 }) {
  return (
    <fieldset className="mt-3">
      <legend className="mb-1 font-medium">{label}</legend>
      <div className={`grid gap-1.5 ${cols === 2 ? "grid-cols-2" : cols === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {options.map((o) => (
          <label key={String(o.v)} className="flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-field px-2 text-center text-[14px] font-semibold has-checked:border-ink has-checked:bg-ink has-checked:text-white">
            <input type="radio" className="sr-only" checked={value === o.v} onChange={() => onChange(o.v)} />
            {o.t}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-md border border-rule px-3 py-2">
      <input type="checkbox" className="mt-1.5 size-4 accent-ink" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-[13px] leading-5 text-muted">{hint}</span>}</span>
    </label>
  );
}
const Linkish = ({ text }: { text: string }) => (
  <>{text.split(/(https?:\/\/\S+)/g).map((p, i) => (/^https?:/.test(p) ? <a key={i} href={p} target="_blank" rel="noreferrer" className="break-all text-[#1d5aa6] underline">{decodeURI(p).replace(/^https?:\/\/(www\.)?/, "").slice(0, 48)}…</a> : <span key={i}>{p}</span>))}</>
);

export function MeasurePanel({ inp, warns, onChange }: { inp: ShirtInput; warns: { key: string; msg: string }[]; onChange: (i: ShirtInput) => void }) {
  const setTable = (table: TableId, size = inp.size) => onChange({ ...inp, table, size, body: bodyFromTable(table, size), edited: [] });
  const src = (k: BodyKey) => (inp.edited.includes(k) ? "ورودی کاربر" : inp.table === "A" && (k === "neck" || k === "wrg" || k === "bg") ? "فرض: جدول A ندارد" : `جدول ${inp.table}`);
  const fig = figureOf(inp.body.cg, inp.body.wg);
  return (
    <div>
      <Head>جدول و سایز</Head>
      <Choice<TableId> label="جدول سایز (مخلوط نمی‌شوند)" value={inp.table} cols={2} options={[{ v: "A", t: "جدول A" }, { v: "B", t: "جدول B" }]} onChange={(t) => setTable(t)} />
      <p className="mt-1 text-[13px] text-muted">{TABLE_FA[inp.table]}</p>
      <label className="mt-3 block font-medium" htmlFor="size-sel">سایز</label>
      <select id="size-sel" className="input mt-1" value={inp.size} onChange={(e) => setTable(inp.table, Number(e.target.value))}>
        {SIZES.map((s) => <option key={s} value={s}>{fa(s, 0)}</option>)}
      </select>
      <Choice<Fit> label="فرم" value={inp.fit} options={(["slim", "regular", "loose"] as Fit[]).map((f) => ({ v: f, t: FIT_FA[f] }))} onChange={(fit) => onChange({ ...inp, fit, darts: fit === "slim", over: {} })} />
      <Toggle label="پیراهن رهبر ارکستر / پرتحرک" hint="سند: افزونهٔ عمق حلقه بیشتر، کاپ کوتاه‌تر، بدنه بلندتر، چاک پهلو کوتاه‌تر" on={inp.conductor} onChange={(conductor) => onChange({ ...inp, conductor, over: {} })} />
      <p className="mt-3 rounded-md bg-wash px-3 py-2 text-[14px]">تیپ اندام: <b>{FIGURE_FA[fig]}</b> (Cg − Wg = {fa(inp.body.cg - inp.body.wg, 1)})</p>
      <Head>اندازه‌های بدن (سانتی‌متر)</Head>
      {BODY_FIELDS.map((f) => (
        <NumberField
          key={f.key} label={f.label} hint={`${f.hint} — ${src(f.key)}`} min={f.min} max={f.max} optional={f.optional}
          value={inp.body[f.key]} warn={warns.find((w) => w.key === f.key)?.msg}
          onChange={(v) => onChange({ ...inp, body: { ...inp.body, [f.key]: v }, edited: inp.edited.includes(f.key) ? inp.edited : [...inp.edited, f.key] })}
        />
      ))}
    </div>
  );
}

export function EasePanel({ inp, onChange, onReset }: { d: Draft; inp: ShirtInput; onChange: (i: ShirtInput) => void; onReset: () => void }) {
  const c = ctxOf(inp);
  return (
    <div>
      <p className="rounded-md bg-wash px-3 py-2 text-[14px] leading-6">
        هر مقدار برچسب دارد: <span className={`rounded px-1.5 ${TAG_CLS.doc}`}>سند</span> از سند پیوست، <span className={`rounded px-1.5 ${TAG_CLS.src}`}>منبع</span> پیداشده با نشانی، <span className={`rounded px-1.5 ${TAG_CLS.asm}`}>فرض</span> انتخاب مهندسی و قابل ویرایش. هیچ فرضی به نام مولر ثبت نشده است.
      </p>
      <button type="button" className="btn btn-quiet mt-2" onClick={onReset}><Icon name="replay" />بازگشت همه به پیش‌فرض</button>
      {PARAM_GROUPS.map((g) => (
        <div key={g}>
          <Head>{g}</Head>
          {PARAMS.filter((p) => p.group === g).map((p) => {
            const tag = tagOf(p, c);
            const edited = typeof inp.over[p.key] === "number";
            const val = edited ? (inp.over[p.key] as number) : p.def(c);
            return (
              <div key={p.key} className="border-b border-ink/10 py-1.5">
                <div className="flex items-center gap-2">
                  <span className={`shrink-0 rounded px-1.5 text-[12px] font-bold ${TAG_CLS[tag]}`}>{edited ? "ویرایش" : TAG_FA[tag]}</span>
                  <div className="min-w-0 flex-1">
                    <NumberField label={`${p.label}${p.unit ? ` (${p.unit})` : ""}`} hint="" min={p.min} max={p.max} value={Math.round(val * 100) / 100} onChange={(v) => onChange({ ...inp, over: { ...inp.over, [p.key]: v ?? undefined } })} />
                  </div>
                  {edited && (
                    <button type="button" className="icon-btn" title="پیش‌فرض" aria-label={`پیش‌فرض ${p.label}`} onClick={() => { const o = { ...inp.over }; delete o[p.key as PKey]; onChange({ ...inp, over: o }); }}><Icon name="replay" /></button>
                  )}
                </div>
                <p className="text-[12.5px] leading-5 text-muted"><Linkish text={noteOf(p, c)} /></p>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function CutPanel({ d, inp, onChange }: { d: Draft; inp: ShirtInput; onChange: (i: ShirtInput) => void }) {
  const set = (p: Partial<ShirtInput["seam"]>) => onChange({ ...inp, seam: { ...inp.seam, ...p } });
  return (
    <div>
      <Head>سجاف جلو</Head>
      <Choice label="ساخت سجاف" value={inp.placket} cols={2} options={[{ v: "folded", t: "یکسره با جلو (سند)" }, { v: "separate", t: "جدا (فرض)" }]} onChange={(placket) => onChange({ ...inp, placket })} />
      <Toggle label="سجاف رودوز" hint="سند: هم‌پوشانی ۱٫۲ به‌جای ۱٫۵" on={inp.topstitched} onChange={(topstitched) => onChange({ ...inp, topstitched })} />
      <p className="mt-2 text-[13px] text-muted">جادکمه روی جلوی چپ پوشنده و دکمه روی جلوی راست (قاعدهٔ پیراهن مردانه).</p>
      <Head>مدل</Head>
      <Toggle label="پیلی وسط پشت زیر یوک" on={inp.pleat} onChange={(pleat) => onChange({ ...inp, pleat })} />
      <Toggle label="پنس کمر پشت" hint="در الگوی تجاری Regular Fit سند هست؛ پیش‌فرض فقط در جذب" on={inp.darts} onChange={(darts) => onChange({ ...inp, darts })} />
      <Toggle label="جیب وصله‌ای روی جلوی چپ" on={inp.pocket} onChange={(pocket) => onChange({ ...inp, pocket })} />
      <Choice label="آستانهٔ Cg = ۱۱۲ در Bw و Cw" value={inp.bwMode} cols={2} options={[{ v: "doc", t: "فرمول سند (پرش ۰٫۳)" }, { v: "smooth", t: "پیوسته ۱۰۸ تا ۱۱۶ (فرض)" }]} onChange={(bwMode) => onChange({ ...inp, bwMode })} />
      <Head>جای دوخت (لایهٔ مستقل)</Head>
      <Toggle label="نمایش و چاپ خط برش" hint="خط خالص دست نمی‌خورد؛ لبه‌های روی تا جای دوخت ندارند" on={inp.seam.on} onChange={(on) => set({ on })} />
      {inp.seam.on && (
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="درزها" hint="" min={0} max={3} value={inp.seam.main} onChange={(v) => set({ main: v ?? 1 })} />
          <NumberField label="منحنی‌ها" hint="" min={0} max={3} value={inp.seam.curve} onChange={(v) => set({ curve: v ?? 1 })} />
          <NumberField label="لبه" hint="" min={0} max={5} value={inp.seam.hem} onChange={(v) => set({ hem: v ?? 1 })} />
        </div>
      )}
      <Head>فهرست قطعه‌ها</Head>
      <ul className="space-y-1.5">
        {PIECES.map((p) => (
          <li key={p.id} className={`rounded-md border px-3 py-2 text-[14px] ${d.pieces[p.id].active ? "border-rule" : "border-dashed border-rule opacity-55"}`}>
            <span className="flex items-center gap-2 font-bold"><span className="size-2.5 rounded-full" style={{ background: p.color }} />{p.fa}{!d.pieces[p.id].active && <span className="text-[12px] font-normal">(در این مدل نیست)</span>}</span>
            <span className="block text-muted">{cutText(p)}؛ {p.note}</span>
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
              type="button" onClick={() => onPick(i)} aria-current={on ? "step" : undefined}
              className={`w-full rounded-md border px-3.5 py-3 text-start transition-colors ${on ? "border-ink bg-tape/25" : "border-rule bg-paper hover:border-ink-2"}`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-bold"><span className="num me-1.5 text-muted">{fa(i + 1, 0)}</span>{s.title}</span>
                <span className="text-[13px] font-semibold" style={{ color: s.id === "x1" ? undefined : PIECE_COLOR_REF[s.piece] }}>{s.id === "x1" ? "همه" : PIECE_FA[s.piece]}</span>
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
  return (
    <div>
      <p className="mb-2 text-[14px] text-muted">همهٔ اعداد از خود هندسهٔ رسم‌شده اندازه‌گیری شده‌اند. «خطا» خروجی را می‌بندد.</p>
      {body.map((b, i) => <p key={i} className="mb-2 rounded-md bg-warn-bg px-3 py-2 text-[14px] text-warn">{b.msg}</p>)}
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const m = MARK[r.level];
          return (
            <li key={r.id} className="rounded-md border border-rule px-3 py-2">
              <span className="flex items-start gap-2">
                <span className={m.cls}><Icon name={m.icon} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.label}</span>
                  <span className="num block text-[13px] leading-5 text-muted">هدف: {r.target}</span>
                  {r.note && <span className="block text-[13px] leading-5">{r.note}</span>}
                </span>
                <span className="num shrink-0 font-bold">{r.value}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MuslinPanel({ done, onChange }: { done: Record<string, boolean>; onChange: (d: Record<string, boolean>) => void }) {
  return (
    <div>
      <p className="mb-3 rounded-md bg-tape/30 px-3 py-2 font-semibold">پیش از برش پارچهٔ اصلی، نمونهٔ متقال بدوز و این موارد را روی بدن بررسی کن.</p>
      <ul className="space-y-2">
        {MUSLIN.map((m) => (
          <li key={m.id}>
            <label className="flex cursor-pointer gap-2.5 rounded-md border border-rule px-3 py-2">
              <input type="checkbox" className="mt-1.5 size-4 accent-ink" checked={!!done[m.id]} onChange={(e) => onChange({ ...done, [m.id]: e.target.checked })} />
              <span><span className="font-bold">{m.title}</span><span className="block text-[14px] leading-6 text-ink-2">{m.how}</span></span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
