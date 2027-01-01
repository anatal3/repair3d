"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CHOICE_LABELS, TOPIC_LABELS } from "@/lib/labels";

export function DecisionForm() {
  const router = useRouter();
  const [topic, setTopic] = useState("base");
  const [decision, setDecision] = useState("approve");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, decision, note }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setMessage({ ok: false, text: data?.error ?? "ثبت نشد." });
      } else {
        setNote("");
        setMessage({ ok: true, text: "ثبت شد." });
        router.refresh();
      }
    } catch {
      setMessage({ ok: false, text: "ارتباط با سرور برقرار نشد." });
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm text-slate-700">
        موضوع
        <select value={topic} onChange={(event) => setTopic(event.target.value)} className={field}>
          {Object.entries(TOPIC_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm text-slate-700">
        تصمیم
        <select value={decision} onChange={(event) => setDecision(event.target.value)} className={field}>
          {Object.entries(CHOICE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm text-slate-700 sm:col-span-2">
        توضیح (اختیاری)
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={2000} className={field} placeholder="مثلاً: پایه را می‌پذیرم، ولی Node بماند." />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "در حال ثبت…" : "ثبت تصمیم"}
        </button>
        {message && (
          <span role="status" className={message.ok ? "text-sm text-emerald-700" : "text-sm text-rose-700"}>
            {message.text}
          </span>
        )}
      </div>
    </form>
  );
}
