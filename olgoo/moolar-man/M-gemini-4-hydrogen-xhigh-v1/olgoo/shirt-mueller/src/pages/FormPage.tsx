import { type FormEvent, useMemo, useRef, useState } from "react";
import { checkBody } from "../core/audit";
import { buildDraft } from "../core/draft";
import {
  COLLAR_SPECS,
  type CollarStyle,
  DEFAULT_E,
  DEFAULT_M,
  DEFAULT_S,
  FIT_PRESETS,
  type FitProfile,
  MEASURE_GROUPS,
  type MKey,
  type Measures,
  type PlacketType,
  SIZE_TABLE_A,
  type Settings,
  type TableVersion,
  fieldProps,
  measuresFromTable,
} from "../core/fields";
import { fa } from "../core/format";
import { useApp } from "../store/app";
import type { PatternDoc } from "../store/model";
import { NumberField } from "../ui/NumberField";
import { Thumb } from "../ui/Thumb";
import { TopBar } from "../ui/TopBar";

export function FormPage({ doc }: { doc?: PatternDoc }) {
  const { create, update, remove, say } = useApp();
  const [title, setTitle] = useState(doc?.title ?? "");
  const [client, setClient] = useState(doc?.client ?? "");
  const [note, setNote] = useState(doc?.note ?? "");
  const [m, setM] = useState<Measures>(doc?.m ?? DEFAULT_M);
  const [s, setS] = useState<Settings>(doc?.s ?? DEFAULT_S);
  const [fit, setFit] = useState<FitProfile>(doc?.s.fit ?? "normal");
  const [bad, setBad] = useState<Set<MKey>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const e = useMemo(() => {
    if (doc) return doc.e;
    return { ...DEFAULT_E, ...FIT_PRESETS.find((p) => p.id === fit)?.e };
  }, [doc, fit]);

  const effectiveS: Settings = useMemo(() => ({ ...s, fit }), [s, fit]);
  const warns = useMemo(() => checkBody(buildDraft(m, e, effectiveS)), [m, e, effectiveS]);

  const applyTable = (version: TableVersion, size: number) => {
    setS((prev) => ({ ...prev, sizeChart: version, tableSize: size }));
    setM(measuresFromTable(version, size));
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!title.trim()) {
      setErr("برای الگو یک نام بنویس.");
      titleRef.current?.focus();
      return;
    }
    if (bad.size) {
      document.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      return;
    }
    const patch = { title: title.trim(), client: client.trim(), note: note.trim(), m, s: effectiveS };
    if (doc) {
      update(doc.id, patch);
      say("ذخیره شد.");
      window.location.hash = `#/draft/${doc.id}`;
    } else {
      const d = create({ ...patch, e });
      window.location.hash = `#/draft/${d.id}`;
    }
  };

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-[26px] font-extrabold">{doc ? "ویرایش الگو" : "الگوی تازهٔ پیراهن مردانه مولر"}</h1>
        <form onSubmit={submit} noValidate className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            <section className="grid gap-4 rounded-lg bg-paper p-5 sm:grid-cols-2">
              <div>
                <label htmlFor="f-title" className="mb-1 block font-medium">نام الگو</label>
                <input
                  id="f-title"
                  ref={titleRef}
                  className="input"
                  maxLength={80}
                  value={title}
                  aria-invalid={!!err}
                  aria-describedby={err ? "f-title-e" : undefined}
                  onChange={(ev) => {
                    setTitle(ev.target.value);
                    setErr(null);
                  }}
                />
                {err && <p id="f-title-e" role="alert" className="mt-1 text-sm text-bad">{err}</p>}
              </div>
              <div>
                <label htmlFor="f-client" className="mb-1 block font-medium">نام مشتری <span className="font-normal text-muted">(اختیاری)</span></label>
                <input id="f-client" className="input" maxLength={80} value={client} onChange={(ev) => setClient(ev.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="f-note" className="mb-1 block font-medium">یادداشت <span className="font-normal text-muted">(اختیاری)</span></label>
                <textarea id="f-note" className="input min-h-20 py-2" maxLength={1000} value={note} onChange={(ev) => setNote(ev.target.value)} />
              </div>

              <fieldset className="sm:col-span-2">
                <legend className="mb-1 font-medium">جدول سایزبندی استاندارد مولر (بدون مخلوط کردن A و B)</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {([
                    ["A", "نسخهٔ A (Fundamentals Menswear)", "قد ۱۶۸ تا ۱۹۲؛ ستون‌های Sd/Bw/Sw/Cw جدول در محاسبه نمی‌آیند"],
                    ["B", "نسخهٔ B (جدول تکمیلی مولر)", "قد ۱۷۶ تا ۱۸۴؛ دارای دور گردن، دور بازو و دور مچ"],
                  ] as [TableVersion, string, string][]).map(([ver, lbl, sub]) => (
                    <label
                      key={ver}
                      className="cursor-pointer rounded-md border border-field px-3 py-2 transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white"
                    >
                      <input
                        type="radio"
                        name="chart"
                        className="sr-only"
                        checked={s.sizeChart === ver}
                        onChange={() => applyTable(ver, s.tableSize ?? 50)}
                      />
                      <span className="block font-semibold">{lbl}</span>
                      <span className="block text-[12px] opacity-80">{sub}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SIZE_TABLE_A.map((row) => (
                    <button
                      key={row.size}
                      type="button"
                      onClick={() => applyTable(s.sizeChart, row.size)}
                      className={`num rounded border px-2.5 py-1 text-sm font-semibold ${s.tableSize === row.size ? "border-ink bg-tape text-ink" : "border-field bg-wash text-ink-2 hover:border-ink"}`}
                    >
                      سایز {fa(row.size, 0)}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="sm:col-span-2">
                <legend className="mb-1 font-medium">فرم برش (Fit Profile)</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {FIT_PRESETS.map((p) => (
                    <label
                      key={p.id}
                      className="cursor-pointer rounded-md border border-field px-3 py-2 transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white"
                    >
                      <input type="radio" name="fit" className="sr-only" checked={fit === p.id} onChange={() => setFit(p.id)} />
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block text-[12px] leading-5 opacity-80">{p.note}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label className="mb-1 block font-medium">مدل یقه</label>
                <select
                  className="input"
                  value={s.collarStyle}
                  onChange={(ev) => setS({ ...s, collarStyle: ev.target.value as CollarStyle })}
                >
                  {(Object.keys(COLLAR_SPECS) as CollarStyle[]).map((k) => (
                    <option key={k} value={k}>{COLLAR_SPECS[k].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium">نوع سجاف جلو</label>
                <select
                  className="input"
                  value={s.placketType}
                  onChange={(ev) => setS({ ...s, placketType: ev.target.value as PlacketType })}
                >
                  <option value="standard">سجاف استاندارد تاخورده (۱٫۵ + ۳٫۰)</option>
                  <option value="topstitched">سجاف رودوز (۱٫۲ + ۲٫۴)</option>
                  <option value="concealed">سجاف مخفی (۱٫۵ + ۳٫۸)</option>
                </select>
              </div>
            </section>

            <section className="rounded-lg bg-paper p-5">
              <h2 className="text-lg font-bold">اندازه‌های بدن <span className="text-[15px] font-normal text-muted">(سانتی‌متر)</span></h2>
              <div className="mt-2 grid gap-x-10 md:grid-cols-2">
                {MEASURE_GROUPS.map((g) => (
                  <div key={g.title}>
                    <h3 className="mt-3 border-b border-rule pb-1 font-semibold text-ink-2">{g.title}</h3>
                    {g.fields.map((f) => (
                      <NumberField
                        key={f.key}
                        {...fieldProps(f)}
                        value={m[f.key]}
                        warn={warns.find((w) => w.key === f.key)?.msg}
                        onChange={(v) => {
                          setS((prev) => ({ ...prev, tableSize: null }));
                          setM((x) => ({ ...x, [f.key]: v }));
                        }}
                        onValidity={(ok) =>
                          setBad((b) => {
                            if (ok !== b.has(f.key)) return b;
                            const n = new Set(b);
                            if (ok) n.delete(f.key);
                            else n.add(f.key);
                            return n;
                          })
                        }
                      />
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4">
            <div className="dots overflow-hidden rounded-lg border border-rule">
              <div className="tape h-5" />
              <Thumb m={m} e={e} s={effectiveS} className="h-64 w-full p-4" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-main flex-1">{doc ? "ذخیره" : "ساختن الگو"}</button>
              <a href={doc ? `#/draft/${doc.id}` : "#/"} className="btn btn-line">انصراف</a>
            </div>
            {doc && (
              <button
                type="button"
                className="btn btn-quiet w-full text-bad hover:text-bad"
                onClick={() => {
                  window.location.hash = "#/";
                  remove(doc.id);
                }}
              >
                حذف این الگو
              </button>
            )}
          </aside>
        </form>
      </main>
    </>
  );
}
