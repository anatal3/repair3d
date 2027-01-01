import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_P, DEFAULT_S, FITS, FIT_P, SIZES, type Fit, type SizeTable, sizeRow } from "./core/fields";
import { fa, faDate } from "./core/format";
import { fileName, saveFile } from "./export/file";
import { type PatternDoc, backupJson, loadDocs, normalizeDoc, parseBackup, saveDocs } from "./store/model";
import { type ServerBackup, serverList, serverLoad, serverSave } from "./store/server";
import { persistent, uid } from "./store/storage";
import { Studio } from "./studio/Studio";
import { Confirm } from "./ui/Dialog";
import { Icon } from "./ui/Icon";

const useHash = () => {
  const [h, set] = useState(() => window.location.hash.replace(/^#/, "") || "/");
  useEffect(() => {
    const f = () => set(window.location.hash.replace(/^#/, "") || "/");
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
};

export default function App() {
  const [docs, setDocs] = useState<PatternDoc[]>(loadDocs);
  const [toast, setToast] = useState("");
  const live = useRef(docs);
  live.current = docs;
  const hash = useHash();

  const commit = useCallback((next: PatternDoc[]) => {
    live.current = next;
    setDocs(next);
    if (!saveDocs(next)) setToast("ذخیره نشد؛ حافظهٔ مرورگر پر است. فایل پشتیبان بگیر.");
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  const update = useCallback((id: string, patch: Partial<PatternDoc>) => {
    commit(live.current.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)));
  }, [commit]);

  const m = /^\/p\/(.+)$/.exec(hash);
  const doc = m ? docs.find((d) => d.id === m[1]) : undefined;
  if (doc) return <><Studio key={doc.id} doc={doc} onUpdate={update} onBack={() => (window.location.hash = "#/")} />{toast && <Toast text={toast} />}</>;
  return <><List docs={docs} commit={commit} say={setToast} />{toast && <Toast text={toast} />}</>;
}

const Toast = ({ text }: { text: string }) => (
  <div role="status" className="rise fixed inset-x-0 bottom-4 z-50 mx-auto w-fit max-w-[92vw] rounded-md bg-ink px-4 py-2.5 text-white shadow-lg">{text}</div>
);

function List({ docs, commit, say }: { docs: PatternDoc[]; commit: (d: PatternDoc[]) => void; say: (t: string) => void }) {
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [table, setTable] = useState<SizeTable>("A");
  const [size, setSize] = useState(50);
  const [fit, setFit] = useState<Fit>("regular");
  const [del, setDel] = useState<PatternDoc | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // پشتیبان سرور فقط وقتی برنامه کنار سرور خودش باز شده باشد دیده می‌شود
  const [server, setServer] = useState<ServerBackup[] | null>(null);
  useEffect(() => {
    void serverList().then(setServer);
  }, []);
  const pushServer = async () => {
    const ok = await serverSave(`${fa(docs.length, 0)} الگو، ${faDate(Date.now())}`, docs);
    say(ok ? "پشتیبان روی سرور ذخیره شد." : "ذخیره روی سرور انجام نشد.");
    if (ok) setServer(await serverList());
  };
  const pullServer = async (id: number) => {
    const list = await serverLoad(id);
    if (!list) return say("پشتیبان سرور خوانده نشد.");
    const ids = new Set(docs.map((d) => d.id));
    const fresh = list.map(normalizeDoc).map((d) => (ids.has(d.id) ? { ...d, id: uid(), title: `${d.title} (بازیابی)` } : d));
    commit([...fresh, ...docs]);
    say(`${fa(fresh.length, 0)} الگو از سرور برگشت.`);
  };

  const create = () => {
    const now = Date.now();
    const d = normalizeDoc({
      id: uid(), title: title.trim() || `پیراهن سایز ${fa(size, 0)}`, client: client.trim(),
      m: sizeRow(table, size).m, p: { ...DEFAULT_P, ...FIT_P[fit] }, s: { ...DEFAULT_S, table, size, fit }, createdAt: now, updatedAt: now,
    });
    commit([d, ...docs]);
    window.location.hash = `#/p/${d.id}`;
  };
  const restore = async (f: File) => {
    try {
      const list = parseBackup(await f.text());
      const ids = new Set(docs.map((d) => d.id));
      const fresh = list.map((d) => (ids.has(d.id) ? { ...d, id: uid(), title: `${d.title} (بازیابی)` } : d));
      commit([...fresh, ...docs]);
      say(`${fa(fresh.length, 0)} الگو از فایل پشتیبان برگشت.`);
    } catch (e) {
      say(e instanceof Error ? e.message : "فایل پشتیبان خوانده نشد.");
    }
  };

  return (
    <div className="min-h-dvh">
      <div className="tape h-2.5" />
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold">الگوکش پیراهن مردانه</h1>
        <p className="mt-1 text-ink-2">روش مولر (M. Müller &amp; Sohn)؛ پشت، یوک، دو جلو با سجاف، آستین، پلاکت، مچ، پایه و برگردان یقه و جیب. چاپ یک به یک، کاملاً آفلاین.</p>
        {!persistent && <p className="mt-3 rounded-md bg-warn-bg p-3 text-warn">مرورگر اجازهٔ ذخیره نمی‌دهد؛ الگوها با بستن صفحه پاک می‌شوند. فایل پشتیبان بگیر.</p>}

        <section className="mt-6 rounded-lg border border-rule bg-paper p-4 sm:p-5">
          <h2 className="text-lg font-bold">الگوی تازه</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block font-medium">نام الگو</span><input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={`پیراهن سایز ${fa(size, 0)}`} /></label>
            <label className="block"><span className="mb-1 block font-medium">نام مشتری (اختیاری)</span><input className="input" value={client} maxLength={80} onChange={(e) => setClient(e.target.value)} /></label>
            <label className="block"><span className="mb-1 block font-medium">جدول سایز</span>
              <select className="input" value={table} onChange={(e) => setTable(e.target.value as SizeTable)}>
                <option value="A">A: Fundamentals Menswear (قد ۱۶۸ تا ۱۹۲)</option>
                <option value="B">B: Standard Sizes (قد ۱۷۶ تا ۱۸۴، با دور یقه و مچ)</option>
              </select>
            </label>
            <label className="block"><span className="mb-1 block font-medium">سایز</span>
              <select className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>{SIZES.map((z) => <option key={z} value={z}>{fa(z, 0)} (سینه {fa(sizeRow(table, z).m.chest, 0)}، گردن {fa(sizeRow(table, z).m.neck, 0)})</option>)}</select>
            </label>
            <label className="block sm:col-span-2"><span className="mb-1 block font-medium">فرم</span>
              <select className="input" value={fit} onChange={(e) => setFit(e.target.value as Fit)}>{FITS.map((f) => <option key={f.id} value={f.id}>{f.label}: {f.note}</option>)}</select>
            </label>
          </div>
          <p className="mt-2 text-[13px] text-muted">دو جدول سایز مخلوط نمی‌شوند. بعد از ساخت، همهٔ اندازه‌ها را می‌توانی با اندازهٔ خودِ شخص عوض کنی.</p>
          <button type="button" className="btn btn-main mt-4" onClick={create}><Icon name="plus" />ساختن الگو</button>
        </section>

        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">الگوهای ذخیره‌شده ({fa(docs.length, 0)})</h2>
            <div className="flex gap-2">
              <button type="button" className="btn btn-line" disabled={!docs.length} onClick={() => saveFile(backupJson(docs), fileName(`پشتیبان-پیراهن-${new Date().toISOString().slice(0, 10)}`, "json"), "application/json")}><Icon name="download" />پشتیبان</button>
              <button type="button" className="btn btn-line" onClick={() => file.current?.click()}>بازیابی</button>
              <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ""; }} />
            </div>
          </div>
          {docs.length === 0 && <p className="mt-3 rounded-md border border-dashed border-field p-6 text-center text-muted">هنوز الگویی نساخته‌ای.</p>}
          <ul className="mt-3 space-y-2">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-lg border border-rule bg-paper p-3">
                <a href={`#/p/${d.id}`} className="min-w-0 flex-1">
                  <b className="block truncate">{d.title}</b>
                  <span className="block truncate text-[13px] text-muted">{d.client ? `${d.client}، ` : ""}{d.s.size ? `سایز ${fa(d.s.size, 0)} جدول ${d.s.table}` : "اندازهٔ سفارشی"}، فرم {FITS.find((f) => f.id === d.s.fit)?.label}، {faDate(d.updatedAt)}</span>
                </a>
                <button type="button" className="icon-btn" aria-label="کپی" title="کپی" onClick={() => commit([{ ...d, id: uid(), title: `${d.title} (کپی)`, createdAt: Date.now(), updatedAt: Date.now() }, ...docs])}><Icon name="copy" /></button>
                <button type="button" className="icon-btn" aria-label="پاک کردن" title="پاک کردن" onClick={() => setDel(d)}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        </section>
        {server !== null && (
          <section className="mt-6 rounded-lg border border-rule bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">پشتیبان روی سرور <span className="text-[13px] font-normal text-muted">(اختیاری؛ نسخهٔ آفلاین به آن نیاز ندارد)</span></h2>
              <button type="button" className="btn btn-line" disabled={!docs.length} onClick={() => void pushServer()}>ذخیره روی سرور</button>
            </div>
            {server.length === 0 && <p className="mt-2 text-[14px] text-muted">هنوز پشتیبانی روی سرور نیست.</p>}
            <ul className="mt-2 space-y-1">
              {server.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 border-t border-rule pt-1 text-[14px]">
                  <span className="min-w-0 truncate">{b.label}</span>
                  <button type="button" className="btn btn-quiet min-h-9 px-2" onClick={() => void pullServer(b.id)}>بازیابی</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="mt-8 rounded-md bg-warn-bg p-3 text-[14px] leading-6 text-warn">این برنامه الگوی کاغذی می‌دهد، نه تضمین تن‌خور. پیش از برش پارچهٔ اصلی همیشه یک نمونهٔ متقال بدوز و پروو کن.</p>
      </div>
      {del && (
        <Confirm
          title="پاک کردن الگو" body={<>«{del.title}» برای همیشه پاک می‌شود.</>} action="پاک کن" onClose={() => setDel(null)}
          onConfirm={() => {
            commit(docs.filter((x) => x.id !== del.id));
            setDel(null);
          }}
        />
      )}
    </div>
  );
}
