"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PlusCircle, Loader2, ArrowRight, Link2 } from "lucide-react";

export default function NewSitePage() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/sites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, name }),
      });
      const json = await res.json();
      if (!res.ok) { setMsg({ kind: "err", text: json?.error ?? "خطا" }); return; }
      setMsg({ kind: "ok", text: json.existed ? "این سایت از قبل در پایگاه بود." : "سایت افزوده شد — با وضعیت «بررسی‌نشده»." });
      const id = json.site?.id;
      setTimeout(() => router.push(id ? `/sites/${id}` : "/sites"), 600);
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "خطای شبکه" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/sites" className="inline-flex items-center gap-1 text-[.8rem] text-[#a8a698] hover:text-amber-300"><ArrowRight size={13} /> بازگشت</Link>
      <div className="card p-6">
        <h1 className="flex items-center gap-2 text-xl font-black"><PlusCircle className="text-amber-400" /> افزودن سایت به پایگاه</h1>
        <p className="mt-1.5 text-[.8rem] leading-6 text-[#a8a698]">
          آدرس را همان‌طور که می‌شناسید وارد کنید — http و https هر دو آزموده می‌شوند.
          سایت با وضعیت «بررسی‌نشده» ثبت می‌شود و هرگز بدون راستی‌آزمایی «کار می‌کند» اعلام نمی‌شود.
          می‌توانید یک صفحهٔ فهرست‌کننده هم اضافه کنید؛ لینک‌های آن در خزش بعدی خودکار استخراج می‌شوند.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[.78rem] font-semibold text-[#c9c6b8]">آدرس (URL)</span>
            <div className="relative">
              <Link2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7d7a6e]" />
              <input autoFocus dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} className="input mono pr-9" placeholder="https://example.ir/" required />
            </div>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[.78rem] font-semibold text-[#c9c6b8]">نام نمایشی (اختیاری)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="مثلاً: انجمن پایتون ایران" />
          </label>
          {msg && <div className={`rounded-lg border px-4 py-2 text-[.8rem] ${msg.kind === "ok" ? "border-emerald-500/40 bg-emerald-950/60 text-emerald-300" : "border-red-500/40 bg-red-950/60 text-red-300"}`}>{msg.text}</div>}
          <button type="submit" disabled={busy} className="btn btn-primary h-11 px-6">{busy ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={16} />} افزودن</button>
        </form>
      </div>
    </div>
  );
}
