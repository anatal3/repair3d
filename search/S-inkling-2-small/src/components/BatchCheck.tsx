"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Zap, Loader2 } from "lucide-react";

export default function BatchCheck({ status }: { status: "unreachable" | "unverified" | "unknown" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/checks/batch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ limit: 5, status }) });
      const data = await res.json();
      if (!res.ok) { setMsg(data?.error ?? `خطا ${res.status}`); }
      else setMsg(`${data.checked} سایت بررسی شد` + (data.results?.length ? ` — نتیجه: ${(data.results as { outcome?: string }[]).map(r => r.outcome).join("، ")}` : ""));
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "خطای شبکه");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <button onClick={run} disabled={busy} className="btn btn-xs">
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
        بررسی ۵تایی
      </button>
      {msg && <span className="text-[.72rem] text-amber-200/90">{msg}</span>}
    </span>
  );
}
