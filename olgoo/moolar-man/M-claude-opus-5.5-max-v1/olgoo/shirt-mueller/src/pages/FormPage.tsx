import { type FormEvent, useMemo, useRef, useState } from "react";
import { FIT_FA, type Fit, SIZES, TABLE_FA, type TableId, defaultInput } from "../core/fields";
import { fa } from "../core/format";
import { useApp } from "../store/app";
import type { PatternDoc } from "../store/model";
import { Thumb } from "../ui/Thumb";
import { TopBar } from "../ui/TopBar";

/** الگوی تازه یا ویرایش مشخصات؛ اندازه‌ها و پارامترها در میز کار ویرایش می‌شوند. */
export function FormPage({ doc }: { doc?: PatternDoc }) {
  const { create, update, remove, say } = useApp();
  const [title, setTitle] = useState(doc?.title ?? "");
  const [client, setClient] = useState(doc?.client ?? "");
  const [note, setNote] = useState(doc?.note ?? "");
  const [table, setTable] = useState<TableId>(doc?.inp.table ?? "B");
  const [size, setSize] = useState<number>(doc?.inp.size ?? 50);
  const [fit, setFit] = useState<Fit>(doc?.inp.fit ?? "regular");
  const [err, setErr] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => (doc && doc.inp.table === table && doc.inp.size === size && doc.inp.fit === fit ? doc.inp : defaultInput(table, size, fit)), [doc, table, size, fit]);

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!title.trim()) {
      setErr("برای الگو یک نام بنویس.");
      titleRef.current?.focus();
      return;
    }
    const patch = { title: title.trim(), client: client.trim(), note: note.trim(), inp: preview };
    if (doc) {
      update(doc.id, patch);
      say("ذخیره شد.");
      window.location.hash = `#/draft/${doc.id}`;
    } else {
      const d = create(patch);
      window.location.hash = `#/draft/${d.id}`;
    }
  };
  const radio = "flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-field px-3 text-center font-semibold has-checked:border-ink has-checked:bg-ink has-checked:text-white";

  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-[26px] font-extrabold">{doc ? "ویرایش مشخصات الگو" : "پیراهن مردانهٔ تازه (روش مولر)"}</h1>
        <form onSubmit={submit} className="mt-6 grid gap-8 md:grid-cols-[1fr_320px]" noValidate>
          <div className="space-y-4">
            <div>
              <label htmlFor="f-title" className="mb-1 block font-medium">نام الگو</label>
              <input id="f-title" ref={titleRef} className="input" maxLength={80} value={title} aria-invalid={!!err} onChange={(ev) => { setTitle(ev.target.value); setErr(null); }} />
              {err && <p role="alert" className="mt-1 text-sm text-bad">{err}</p>}
            </div>
            <div>
              <label htmlFor="f-client" className="mb-1 block font-medium">مشتری</label>
              <input id="f-client" className="input" maxLength={80} value={client} onChange={(ev) => setClient(ev.target.value)} />
            </div>
            <fieldset>
              <legend className="mb-1 font-medium">جدول سایز</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["A", "B"] as TableId[]).map((t) => (
                  <label key={t} className={radio}><input type="radio" className="sr-only" checked={table === t} onChange={() => setTable(t)} />جدول {t}</label>
                ))}
              </div>
              <p className="mt-1 text-[13px] text-muted">{TABLE_FA[table]}. دو جدول هرگز با هم ترکیب نمی‌شوند.</p>
            </fieldset>
            <div>
              <label htmlFor="f-size" className="mb-1 block font-medium">سایز</label>
              <select id="f-size" className="input" value={size} onChange={(ev) => setSize(Number(ev.target.value))}>
                {SIZES.map((s) => <option key={s} value={s}>{fa(s, 0)}</option>)}
              </select>
            </div>
            <fieldset>
              <legend className="mb-1 font-medium">فرم</legend>
              <div className="grid grid-cols-3 gap-2">
                {(["slim", "regular", "loose"] as Fit[]).map((f) => (
                  <label key={f} className={radio}><input type="radio" className="sr-only" checked={fit === f} onChange={() => setFit(f)} />{FIT_FA[f]}</label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="f-note" className="mb-1 block font-medium">یادداشت</label>
              <textarea id="f-note" className="input min-h-24" maxLength={1000} value={note} onChange={(ev) => setNote(ev.target.value)} />
            </div>
            <p className="text-[14px] text-muted">{doc ? "تغییر جدول، سایز یا فرم اندازه‌های بدن را از جدول تازه می‌خواند." : "اندازه‌های بدن از جدول پر می‌شوند و در میز کار قابل ویرایش‌اند."}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-main">{doc ? "ذخیره" : "ساختن الگو"}</button>
              <a href={doc ? `#/draft/${doc.id}` : "#/"} className="btn btn-quiet">انصراف</a>
              {doc && <button type="button" className="btn btn-quiet text-bad" onClick={() => { remove(doc.id); window.location.hash = "#/"; }}>حذف</button>}
            </div>
          </div>
          <div className="rounded-lg border border-rule bg-paper p-3"><Thumb inp={preview} className="h-96 w-full" /></div>
        </form>
      </main>
    </>
  );
}
