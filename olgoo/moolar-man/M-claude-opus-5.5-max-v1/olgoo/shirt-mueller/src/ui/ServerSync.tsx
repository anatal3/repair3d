import { useState } from "react";
import { faDate } from "../core/format";
import { useApp } from "../store/app";
import { normalizeDoc } from "../store/model";

interface Row { id: number; label: string; docCount: number; createdAt: string }
const OFFLINE = "سرور در دسترس نیست؛ نسخهٔ آفلاین تک‌فایل فقط پشتیبان فایلی دارد.";

/** پشتیبان روی سرور (PostgreSQL) وقتی برنامه از روی سرور Next.js باز شده باشد؛ در نسخهٔ آفلاین بی‌صدا غیرفعال است. */
export function ServerSync() {
  const { docs, importDocs, say } = useApp();
  const [list, setList] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const online = typeof window !== "undefined" && window.location.protocol.startsWith("http");
  const load = async () => {
    setErr(null);
    try {
      const r = await fetch("/api/backups");
      if (!r.ok) throw new Error();
      setList((await r.json()) as Row[]);
    } catch { setErr(OFFLINE); }
  };
  const push = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/backups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ label: `${docs.length} الگو`, docs }) });
      if (!r.ok) throw new Error();
      say("پشتیبان روی سرور ذخیره شد.");
      await load();
    } catch { setErr(OFFLINE); }
    setBusy(false);
  };
  const restore = async (id: number) => {
    setErr(null);
    try {
      const r = await fetch(`/api/backups/${id}`);
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { docs: unknown[] };
      importDocs(j.docs.map(normalizeDoc));
      say("الگوها از سرور بازیابی شدند.");
    } catch { setErr(OFFLINE); }
  };
  if (!online) return null;
  return (
    <section className="mt-6 rounded-lg border border-rule p-4">
      <h2 className="font-bold">پشتیبان روی سرور</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={busy || !docs.length} onClick={push}>ذخیره روی سرور</button>
        <button type="button" className="btn btn-quiet" onClick={load}>فهرست پشتیبان‌های سرور</button>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
      {list && (
        <ul className="mt-3 space-y-1.5">
          {list.length === 0 && <li className="text-muted">هنوز پشتیبانی نیست.</li>}
          {list.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-md border border-rule px-3 py-2">
              <span>{b.label} <span className="text-[13px] text-muted">{faDate(new Date(b.createdAt).getTime())}</span></span>
              <button type="button" className="btn btn-quiet" onClick={() => restore(b.id)}>بازیابی</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
