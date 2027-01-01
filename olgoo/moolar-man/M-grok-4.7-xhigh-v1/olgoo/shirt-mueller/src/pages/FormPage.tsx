import { type FormEvent, useMemo, useRef, useState } from "react";
import { checkBody } from "../core/audit";
import { buildDraft } from "../core/draft";
import { DEFAULT_E, DEFAULT_M, DEFAULT_S, MEASURE_GROUPS, fieldProps, type MKey, type Measures, PRESETS } from "../core/fields";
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
  const [preset, setPreset] = useState("regular");
  const [bad, setBad] = useState<Set<MKey>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const e = useMemo(() => doc?.e ?? { ...DEFAULT_E, ...PRESETS.find((p) => p.id === preset)?.e }, [doc, preset]);
  const s = doc?.s ?? { ...DEFAULT_S, fit: preset === "slim" || preset === "loose" ? preset : "regular" };
  const warns = useMemo(() => checkBody(buildDraft(m, e, s)), [m, e, s]);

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
    const patch = { title: title.trim(), client: client.trim(), note: note.trim(), m };
    if (doc) {
      update(doc.id, patch);
      say("ذخیره شد.");
      window.location.hash = `#/draft/${doc.id}`;
    } else {
      const d = create({ ...patch, e, s });
      window.location.hash = `#/draft/${d.id}`;
    }
  };

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-[26px] font-extrabold">{doc ? "ویرایش الگو" : "الگوی تازه"}</h1>
        <form onSubmit={submit} noValidate className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            <section className="grid gap-4 rounded-lg bg-paper p-5 sm:grid-cols-2">
              <div>
                <label htmlFor="f-title" className="mb-1 block font-medium">نام الگو</label>
                <input
                  id="f-title" ref={titleRef} className="input" maxLength={80} value={title} aria-invalid={!!err} aria-describedby={err ? "f-title-e" : undefined}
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
              {!doc && (
                <fieldset className="sm:col-span-2">
                  <legend className="mb-1 font-medium">فرم پیراهن</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PRESETS.map((p) => (
                      <label key={p.id} className="cursor-pointer rounded-md border border-field px-3 py-2 transition-colors hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                        <input type="radio" name="preset" className="sr-only" checked={preset === p.id} onChange={() => setPreset(p.id)} />
                        <span className="block font-semibold">{p.label}</span>
                        <span className="block text-[13px] leading-5 opacity-80">{p.note}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </section>

            <section className="rounded-lg bg-paper p-5">
              <h2 className="text-lg font-bold">اندازه‌ها <span className="text-[15px] font-normal text-muted">(سانتی‌متر)</span></h2>
              <div className="mt-2 grid gap-x-10 md:grid-cols-2">
                {MEASURE_GROUPS.map((g) => (
                  <div key={g.title} className={g.title === "دورها" ? "md:row-span-2" : ""}>
                    <h3 className="mt-3 border-b border-rule pb-1 font-semibold text-ink-2">{g.title}</h3>
                    {g.fields.map((f) => (
                      <NumberField
                        key={f.key} {...fieldProps(f)} value={m[f.key]} warn={warns.find((w) => w.key === f.key)?.msg}
                        onChange={(v) => setM((x) => ({ ...x, [f.key]: v }))}
                        onValidity={(ok) => setBad((b) => {
                          if (ok !== b.has(f.key)) return b;
                          const n = new Set(b);
                          if (ok) n.delete(f.key);
                          else n.add(f.key);
                          return n;
                        })}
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
              <Thumb m={m} e={e} s={s} className="h-56 w-full p-4" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-main flex-1">{doc ? "ذخیره" : "ساختن الگو"}</button>
              <a href={doc ? `#/draft/${doc.id}` : "#/"} className="btn btn-line">انصراف</a>
            </div>
            {doc && (
              <button
                type="button" className="btn btn-quiet w-full text-bad hover:text-bad"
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
