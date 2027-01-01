"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, ShieldCheck, RefreshCw, Radio } from "lucide-react";

interface Props { international: boolean; checkedAt: string }

export default function ConnectivityBanner({ international, checkedAt }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState(checkedAt);
  useEffect(() => setWhen(checkedAt), [checkedAt]);
  const recheck = async () => {
    setBusy(true);
    try {
      await fetch("/api/status?refresh=1", { cache: "no-store" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };
  return international ? (
    <div className="border-b border-red-500/40 bg-red-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-[.8rem] text-red-200">
        <span className="inline-flex items-center gap-2 font-bold text-red-300">
          <ShieldAlert size={15} /> اینترنت بین‌المللی شناسایی شد
        </span>
        <span className="opacity-90">طبق قانون این ابزار، هیچ داده‌ای ثبت یا بررسی نمی‌شود. در محیط قطعی شبکهٔ ملی اجرا کنید.</span>
        <button onClick={recheck} disabled={busy} className="btn btn-xs btn-ghost border-red-500/40 text-red-300 hover:border-red-400">
          <RefreshCw size={12} className={busy ? "animate-spin" : ""} /> بررسی دوبارهٔ اتصال
        </button>
        <span className="mono text-[.65rem] opacity-60">آخرین پراب: {new Date(when).toLocaleTimeString("fa-IR")}</span>
      </div>
    </div>
  ) : (
    <div className="border-b border-emerald-500/25 bg-emerald-950/60 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-[.78rem] text-emerald-200">
        <span className="inline-flex items-center gap-2 font-bold text-emerald-300"><ShieldCheck size={14} /> حالت اینترانت ملی فعال است</span>
        <span className="opacity-80 inline-flex items-center gap-1.5"><Radio size={12} className="pulse" /> هیچ مسیری به اینترنت جهانی برقرار نیست؛ ثبت و خزش محلی فعال است.</span>
        <button onClick={recheck} disabled={busy} className="btn btn-xs btn-ghost border-emerald-600/40 text-emerald-300"><RefreshCw size={12} className={busy ? "animate-spin" : ""} /> بررسی دوباره</button>
      </div>
    </div>
  );
}
