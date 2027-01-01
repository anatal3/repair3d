import type { AuditRow } from "../core/audit";
import { MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import {
  FITS, FIT_P, FORMULAS, MEASURE_GROUPS, PARAM_GROUPS, SIZES, TAG_FA, type Fit, type Measures, type Params, type Settings, type SizeTable, type Tag,
  fieldProps, sizeRow,
} from "../core/fields";
import { fa } from "../core/format";
import type { Step } from "../core/steps";
import { NumberField } from "../ui/NumberField";

const TAG_CLS: Record<Tag, string> = { doc: "bg-[#e3edf9] text-back", src: "bg-[#dcf2ea] text-ok", asm: "bg-warn-bg text-warn" };
export function TagChip({ tag }: { tag: Tag }) {
  return <span className={`inline-block shrink-0 rounded-sm px-1.5 text-[12px] leading-5 font-bold ${TAG_CLS[tag]}`}>{TAG_FA[tag]}</span>;
}
function Ref({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p)
          ? <a key={i} href={p} target="_blank" rel="noreferrer" dir="ltr" className="break-all text-back underline">{decodeURI(p).replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a>
          : <span key={i}>{p}</span>,
      )}
    </>
  );
}
const H = ({ children }: { children: string }) => <h3 className="mt-5 mb-1 border-b border-rule pb-1 text-[15px] font-bold first:mt-0">{children}</h3>;
const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) => (
  <div role="group" aria-label={label} className="flex overflow-hidden rounded-md border border-field">
    {options.map((o) => (
      <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className="min-h-10 flex-1 px-2 text-[14px] font-medium text-ink-2 hover:bg-wash aria-pressed:bg-ink aria-pressed:text-white">
        {o.label}
      </button>
    ))}
  </div>
);

export function MeasurePanel({ d, m, s, onM, onPreset, onFit }: {
  d: Draft; m: Measures; s: Settings; onM: (m: Measures) => void;
  onPreset: (table: SizeTable, size: number) => void; onFit: (f: Fit) => void;
}) {
  const row = s.size ? sizeRow(s.table, s.size) : null;
  return (
    <div>
      <H>جدول سایز (یکی را انتخاب کن؛ مخلوط نمی‌شوند)</H>
      <Seg label="جدول سایز" value={s.table} onChange={(t) => onPreset(t, s.size ?? 50)} options={[{ id: "A", label: "A: Fundamentals" }, { id: "B", label: "B: Standard Sizes" }]} />
      <label className="mt-2 flex items-center justify-between gap-3">
        <span className="font-medium">سایز</span>
        <select className="input w-40" value={s.size ?? ""} onChange={(e) => e.target.value && onPreset(s.table, Number(e.target.value))}>
          {!s.size && <option value="">سفارشی</option>}
          {SIZES.map((z) => <option key={z} value={z}>{fa(z, 0)}</option>)}
        </select>
      </label>
      <p className="mt-2 text-[13px] leading-5 text-muted"><TagChip tag="doc" /> {row ? row.log : "اندازه‌ها دستی عوض شده‌اند؛ سایز جدول دیگر ثبت نمی‌شود."}</p>

      <H>فرم</H>
      <Seg label="فرم" value={s.fit} onChange={onFit} options={FITS.map((f) => ({ id: f.id, label: f.label }))} />
      <p className="mt-1 text-[13px] text-muted">{FITS.find((f) => f.id === s.fit)?.note}. تیپ اندام: {d.fig.label}.</p>

      {MEASURE_GROUPS.map((g) => (
        <div key={g.title}>
          <H>{g.title}</H>
          {g.fields.map((f) => (
            <NumberField key={f.key} {...fieldProps(f)} value={m[f.key]} onChange={(v) => onM({ ...m, [f.key]: v } as Measures)} />
          ))}
        </div>
      ))}
      <H>فرمول‌های کمکی خام (بدون آزادی)</H>
      <table className="w-full text-[14px]">
        <tbody>
          {([["Bwl = ¼ قد", d.aux.Bwl], ["Sd = Cg/10 + 12", d.aux.Sd], ["Bw", d.aux.Bw], ["Sw = Cg/10 + 2", d.aux.Sw], ["Cw", d.aux.Cw], ["Nw = ⅙ گردن", d.aux.Nw], ["Abw = ¼ Wg − 0.75", d.aux.Abw]] as [string, number][]).map(([k, v]) => (
            <tr key={k} className="border-b border-rule"><td className="py-1" dir="auto">{k}</td><td className="num py-1 text-end font-semibold">{fa(v, 2)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ParamPanel({ p, s, onP, onS, onReset }: { p: Params; s: Settings; onP: (p: Params) => void; onS: (s: Settings) => void; onReset: () => void }) {
  const fitDef = FIT_P[s.fit];
  return (
    <div>
      <p className="mb-3 text-[13px] leading-6 text-muted">هر مقدار برچسب دارد: <TagChip tag="doc" /> از سند پیوست، <TagChip tag="src" /> پیداشده با نشانی، <TagChip tag="asm" /> انتخاب مهندسی این برنامه. همه قابل ویرایش‌اند.</p>
      <H>جای دوخت (لایهٔ جدا)</H>
      <label className="flex min-h-11 items-center justify-between gap-3">
        <span className="font-medium">جای دوخت روی الگو</span>
        <input type="checkbox" className="switch" checked={s.seam.on} onChange={(e) => onS({ ...s, seam: { ...s.seam, on: e.target.checked } })} />
      </label>
      {s.seam.on && (
        <>
          <NumberField label="درزهای صاف" hint="پهلو، سرشانه، یوک، زیر آستین" min={0} max={3} value={s.seam.main} onChange={(v) => v !== null && onS({ ...s, seam: { ...s.seam, main: v } })} />
          <NumberField label="منحنی‌ها" hint="یقه، حلقه، کاپ، پایه و برگردان" min={0} max={3} value={s.seam.curve} onChange={(v) => v !== null && onS({ ...s, seam: { ...s.seam, curve: v } })} />
          <NumberField label="دامن و دهانهٔ جیب" hint="" min={0} max={6} value={s.seam.hem} onChange={(v) => v !== null && onS({ ...s, seam: { ...s.seam, hem: v } })} />
          <p className="text-[13px] text-muted"><TagChip tag="asm" /> پهنای جای دوخت در سند نیست و انتخاب کاربر است. تا و لبهٔ سجاف صفر می‌ماند.</p>
        </>
      )}
      <label className="mt-2 flex min-h-11 items-center justify-between gap-3">
        <span className="font-medium">جیب سینه</span>
        <input type="checkbox" className="switch" checked={s.pocket} onChange={(e) => onS({ ...s, pocket: e.target.checked })} />
      </label>
      <label className="flex min-h-11 items-center justify-between gap-3">
        <span><span className="font-medium">هموارسازی مرز Cg = ۱۱۲</span> <TagChip tag="asm" /><span className="block text-[13px] text-muted">خاموش = دقیقاً فرمول سند با پرش ۰٫۳ سانتی</span></span>
        <input type="checkbox" className="switch" checked={s.blend112} onChange={(e) => onS({ ...s, blend112: e.target.checked })} />
      </label>

      {PARAM_GROUPS.map((g) => (
        <div key={g.title}>
          <H>{g.title}</H>
          {g.fields.map((f) => {
            const def = fitDef[f.key] ?? f.def;
            return (
              <div key={f.key} className="border-b border-rule/60 last:border-0">
                <NumberField {...fieldProps(f)} value={p[f.key]} onChange={(v) => v !== null && onP({ ...p, [f.key]: v })} warn={p[f.key] !== def ? `پیش‌فرض این فرم ${fa(def, def % 1 ? 1 : 0)} است.` : undefined} />
                <p className="-mt-1 mb-2 text-[12px] leading-5 text-muted">
                  <TagChip tag={f.tag ?? "asm"} /> {f.ref && <Ref text={f.ref} />}{f.ref && f.why ? " — " : ""}{f.why && <Ref text={f.why} />}
                </p>
              </div>
            );
          })}
        </div>
      ))}
      <button type="button" className="btn btn-line mt-4 w-full" onClick={onReset}>برگرداندن همه به پیش‌فرض این فرم</button>
    </div>
  );
}

export function StepsPanel({ steps, index, onPick }: { steps: Step[]; index: number | null; onPick: (i: number) => void }) {
  return (
    <ol className="space-y-2">
      {steps.map((st, i) => (
        <li key={st.id}>
          <button type="button" onClick={() => onPick(i)} aria-current={index === i} className="w-full rounded-md border border-rule p-3 text-start hover:border-ink aria-[current=true]:border-ink aria-[current=true]:bg-wash">
            <span className="flex items-center gap-2 font-bold"><span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-tape text-[13px]">{fa(i + 1, 0)}</span>{st.title}</span>
            {(index === i || index === null) && (
              <ul className="mt-2 space-y-1 text-[14px] leading-6 text-ink-2">
                {st.lines.map((l, k) => <li key={k}>{l}</li>)}
              </ul>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

const LV: Record<AuditRow["level"], { t: string; c: string }> = {
  ok: { t: "درست", c: "text-ok" }, warn: { t: "بررسی کن", c: "text-warn" }, bad: { t: "خطا", c: "text-bad" }, info: { t: "یادداشت", c: "text-muted" },
};
export function AuditPanel({ rows }: { rows: AuditRow[] }) {
  return (
    <div>
      <p className="mb-3 text-[13px] leading-6 text-muted">این عددها از روی خودِ خط‌های رسم‌شده اندازه‌گیری شده‌اند، نه از فرمول‌ها.</p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className={`rounded-md border p-2.5 ${r.level === "bad" ? "border-bad bg-bad-bg" : r.level === "warn" ? "border-tape-2 bg-warn-bg" : "border-rule"}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{r.label}</span>
              <span className={`shrink-0 text-[13px] font-bold ${LV[r.level].c}`}>{LV[r.level].t}</span>
            </div>
            {(r.value || r.target) && <div className="num text-[14px] text-ink-2">روی الگو: <b>{r.value || "—"}</b>{r.target && <>، هدف: {r.target}</>}</div>}
            {r.note && <p className="mt-1 text-[13px] leading-5 text-ink-2">{r.note}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PiecesPanel({ d, onFocus }: { d: Draft; onFocus: (sheet: string) => void }) {
  return (
    <div>
      <p className="mb-3 text-[13px] leading-6 text-muted">فهرست قطعه‌ها داده‌محور است: برچسب، تعداد برش، راه پارچه، چرت، لایی و جای دکمه از همین فهرست به صفحه، SVG و PDF می‌رود.</p>
      <ul className="space-y-2">
        {d.pieces.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onFocus(p.sheet)} className="w-full rounded-md border border-rule p-2.5 text-start hover:border-ink">
              <span className="flex items-center gap-2 font-bold"><span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />{p.name}</span>
              <span className="block text-[14px] text-ink-2">برش: {p.cut}{p.interfacing ? `؛ ${p.interfacing}` : ""}</span>
              <span className="block text-[13px] text-muted">
                {[...p.notes, p.notches.length ? `${fa(p.notches.length, 0)} چرت` : "", p.buttons.length ? `${fa(p.buttons.length, 0)} دکمه` : "", p.holes.length ? `${fa(p.holes.length, 0)} جادکمه` : ""].filter(Boolean).join("؛ ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SourcesPanel({ d }: { d: Draft }) {
  const row = d.S.size ? sizeRow(d.S.table, d.S.size) : null;
  return (
    <div>
      <H>لاگ جدول سایز</H>
      <p className="text-[14px] leading-6">{row ? row.log : "اندازهٔ سفارشی؛ جدول سایز به کار نرفته است."}</p>
      {row?.necklineGirth && <p className="mt-1 text-[14px] leading-6">neck_girth = {fa(d.M.neck)}، neckline_girth جدول B = {fa(row.necklineGirth)}. خط یقهٔ این الگو = دور گردن + آزادی یقه = {fa(d.calc.neckTarget)} (فرض)؛ ستون Ng جدول فقط برای مقایسه نمایش داده می‌شود.</p>}
      <H>فرمول‌ها و برچسب‌ها</H>
      <ul className="space-y-2">
        {FORMULAS.map((f) => (
          <li key={f.name} className="rounded-md border border-rule p-2.5 text-[14px] leading-6">
            <div className="flex items-start justify-between gap-2"><b>{f.name}</b><TagChip tag={f.tag} /></div>
            <div dir="auto">{f.formula}</div>
            <div className="text-[12px] text-muted"><Ref text={f.ref} /></div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] leading-6 text-muted">مقدار تک‌تک آزادی‌ها و فرض‌ها با برچسب و نشانی در زبانهٔ «آزادی و فرض» است. منابع فروم غیررسمی‌اند و به نام مولر قفل نشده‌اند.</p>
    </div>
  );
}

export function MuslinPanel({ done, onChange }: { done: Record<string, boolean>; onChange: (d: Record<string, boolean>) => void }) {
  return (
    <div>
      <p className="mb-3 rounded-md bg-warn-bg p-3 text-[14px] leading-6 text-warn"><b>پیش از برش پارچهٔ اصلی، نمونهٔ متقال بدوز.</b> بخشی از این الگو (قد بالاتنهٔ جلو، شیب سرشانه، شکل حلقه) فرض است و فقط با پروو تأیید می‌شود.</p>
      <ul className="space-y-2">
        {MUSLIN.map((m) => (
          <li key={m.id}>
            <label className="flex cursor-pointer gap-3 rounded-md border border-rule p-3 hover:border-ink">
              <input type="checkbox" className="check mt-1" checked={!!done[m.id]} onChange={(e) => onChange({ ...done, [m.id]: e.target.checked })} />
              <span><b className="block">{m.title}</b><span className="text-[14px] leading-6 text-ink-2">{m.how}</span></span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
