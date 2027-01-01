"use client";

import { useCallback, useEffect, useState } from "react";
import { api, fa } from "./shared";

type Source = { id: number; url: string; kind: string; linkCount: number; lastExtracted: string | null };

export default function SourcesTab() {
  const [list, setList] = useState<Source[]>([]);
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState("site");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setList((await api<{ sources: Source[] }>("/api/sources")).sources);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/sources", { url, kind });
      setUrl("");
      setMessage("اضافه شد؛ بررسی و استخراج پیوندها در پس‌زمینه انجام می‌شود.");
      load();
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <section className="space-y-4">
      <form onSubmit={submit} className="card flex flex-wrap gap-2">
        <input className="field flex-1" dir="ltr" placeholder="https://example.ir/" aria-label="نشانی منبع" value={url} onChange={(e) => setUrl(e.target.value)} />
        <select className="field" aria-label="نوع منبع" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="site">سایت</option>
          <option value="directory">صفحه‌ی فهرست (استخراج پیوندها)</option>
        </select>
        <button className="btn btn-primary">افزودن</button>
      </form>
      {message && <p role="status" className="text-sm text-stone-700">{message}</p>}
      <ul className="card divide-y divide-stone-100">
        {list.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <bdi dir="ltr" className="min-w-0 flex-1 truncate text-left">{s.url}</bdi>
            <span className="text-stone-500">{s.kind === "directory" ? "فهرست" : "سایت"}</span>
            {s.kind === "directory" && <span className="text-stone-500">{s.lastExtracted ? `${fa(s.linkCount)} پیوند` : "هنوز استخراج نشده"}</span>}
          </li>
        ))}
        {!list.length && <li className="py-2 text-sm text-stone-500">منبعی ثبت نشده است.</li>}
      </ul>
    </section>
  );
}
