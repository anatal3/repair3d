"use client";

import { useEffect, useState } from "react";
import { Settings, Save, Loader2, RotateCcw, ShieldAlert, Server, Gauge, ListTree, Filter, Radio } from "lucide-react";

interface S {
  dnsResolvers: string[]; requestTimeoutMs: number; dnsTimeoutMs: number; slowThresholdMs: number;
  maxDepth: number; maxPages: number; hostDelayMs: number; bertinaEnabled: boolean; bertinaUrl: string;
  probeTargets: string[]; filterRanges: string[]; filterFingerprints: string[]; userAgent: string;
}

const lines = (arr: string[]) => arr.join("\n");
const fromLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export default function SettingsPage() {
  const [s, setS] = useState<S | null>(null);
  const [raw, setRaw] = useState<{ dnsResolvers: string; probeTargets: string; filterRanges: string; filterFingerprints: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/settings", { cache: "no-store" });
    const json = await res.json();
    setS(json);
    setRaw({
      dnsResolvers: lines(json.dnsResolvers ?? []),
      probeTargets: lines(json.probeTargets ?? []),
      filterRanges: lines(json.filterRanges ?? []),
      filterFingerprints: lines(json.filterFingerprints ?? []),
    });
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!s || !raw) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...s,
          dnsResolvers: fromLines(raw.dnsResolvers),
          probeTargets: fromLines(raw.probeTargets),
          filterRanges: fromLines(raw.filterRanges),
          filterFingerprints: fromLines(raw.filterFingerprints),
        }),
      });
      const json = await res.json();
      if (!res.ok) setMsg(json?.error ?? `خطا ${res.status}`);
      else setMsg("تنظیمات ذخیره شد.");
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!s || !raw) return <p className="flex items-center gap-2 py-16 justify-center text-[#8b887a]"><Loader2 className="animate-spin" /> …</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black"><Settings className="text-amber-400" /> تنظیمات موتور</h1>
          <p className="mt-1 text-[.8rem] text-[#a8a698]">همهٔ ابزارها صریحاً با resolverهای داخلی کار می‌کنند؛ هیچ DNS خارجی استفاده نمی‌شود.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="btn btn-xs"><RotateCcw size={13} /> بازنشانی نمایش</button>
          <button onClick={save} disabled={busy} className="btn btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} ذخیرهٔ تغییرات</button>
        </div>
      </div>
      {msg && <div className="rounded-lg border border-amber-500/40 bg-amber-950/50 px-4 py-2 text-[.82rem] text-amber-200">{msg}</div>}

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold text-[#f0e9d8]"><Server size={16} className="text-teal-300" /> resolverهای DNS و timeout</h2>
        <p className="mt-1 text-[.72rem] text-[#8b887a]">فقط resolverهای داخلی/شبکهٔ ملی. مقدار <span className="mono">system</span> یعنی resolver سیستمی. هر خط یک آدرس.</p>
        <textarea value={raw.dnsResolvers} onChange={(e) => setRaw({ ...raw, dnsResolvers: e.target.value })} rows={6} className="input mono mt-3 w-full text-left text-[.8rem]" dir="ltr" />
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-[.73rem] text-[#c9c6b8]">timeout درخواست (ms)<input type="number" value={s.requestTimeoutMs} onChange={(e) => setS({ ...s, requestTimeoutMs: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
          <label className="text-[.73rem] text-[#c9c6b8]">timeout DNS (ms)<input type="number" value={s.dnsTimeoutMs} onChange={(e) => setS({ ...s, dnsTimeoutMs: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
          <label className="text-[.73rem] text-[#c9c6b8]">آستانهٔ کندی (ms)<input type="number" value={s.slowThresholdMs} onChange={(e) => setS({ ...s, slowThresholdMs: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
          <label className="text-[.73rem] text-[#c9c6b8]">تأخیر هر هاست (ms)<input type="number" value={s.hostDelayMs} onChange={(e) => setS({ ...s, hostDelayMs: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold text-[#f0e9d8]"><ListTree size={16} className="text-amber-400" /> خزش عمیق</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-[.73rem] text-[#c9c6b8]">عمق بیشینه<input type="number" min={0} max={8} value={s.maxDepth} onChange={(e) => setS({ ...s, maxDepth: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
          <label className="text-[.73rem] text-[#c9c6b8]">سقف صفحات<input type="number" min={1} max={500} value={s.maxPages} onChange={(e) => setS({ ...s, maxPages: Number(e.target.value) })} className="input mono mt-1" dir="ltr" /></label>
        </div>
        <p className="mt-2 text-[.68rem] text-[#8b887a]">مکث/ادامه از صفحهٔ «خزش‌ها» یا حین جستجو ممکن است. حلقه‌ها با یکتاسازی URL در frontier بسته می‌شوند.</p>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold text-[#f0e9d8]"><Radio size={16} className="text-amber-400" /> برتینا (منبع زندهٔ داخلی)</h2>
        <label className="mt-3 flex items-center gap-2 text-[.83rem] text-[#c9c6b8]"><input type="checkbox" checked={s.bertinaEnabled} onChange={(e) => setS({ ...s, bertinaEnabled: e.target.checked })} className="h-4 w-4 accent-amber-500" /> فعال — نتایج <span className="mono text-[.85em]">search.bertina.ir</span> به‌عنوان مبدأ خزش استفاده شود</label>
        <input value={s.bertinaUrl} onChange={(e) => setS({ ...s, bertinaUrl: e.target.value })} className="input mono mt-2 w-full text-[.75rem]" dir="ltr" />
        <p className="mt-1.5 inline-flex items-start gap-1.5 text-[.7rem] text-[#8b887a]"><ShieldAlert size={12} className="mt-0.5 shrink-0" /> اگر اتصال بین‌المللی شناسایی شود، برتینا هم صدا زده نمی‌شود و هیچ چیز ثبت نمی‌شود.</p>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold text-[#f0e9d8]"><Filter size={16} className="text-purple-300" /> تشخیص صفحهٔ فیلترینگ (HTTP 200 هرگز کافی نیست)</h2>
        <label className="mt-3 block text-[.73rem] text-[#c9c6b8]">بازه‌های IP فیلترینگ (هر خط یک CIDR)<textarea value={raw.filterRanges} onChange={(e) => setRaw({ ...raw, filterRanges: e.target.value })} rows={2} className="input mono mt-1 w-full text-left" dir="ltr" /></label>
        <label className="mt-3 block text-[.73rem] text-[#c9c6b8]">اثرانگشت‌های محتوایی صفحهٔ فیلترینگ (هر خط یک عبارت)<textarea value={raw.filterFingerprints} onChange={(e) => setRaw({ ...raw, filterFingerprints: e.target.value })} rows={8} className="input mono mt-1 w-full text-[.75rem]" dir="ltr" /></label>
        <p className="mt-1.5 text-[.68rem] text-[#8b887a]">مطابق fingerprintهای پروژه‌های CheckFiltering و blocking-fingerprints — قابل توسعه بدون تغییر کد.</p>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-bold text-[#f0e9d8]"><Gauge size={16} className="text-sky-300" /> پراب تشخیص اینترنت بین‌المللی</h2>
        <p className="mt-1 text-[.72rem] text-[#8b887a]">فقط برای تشخیص «آیا اینترنت جهانی برقرار است» — هرگز برای جستجو یا ثبت داده. هر خط یک URL با آی‌پی صریح.</p>
        <textarea value={raw.probeTargets} onChange={(e) => setRaw({ ...raw, probeTargets: e.target.value })} rows={2} className="input mono mt-2 w-full text-left" dir="ltr" />
        <label className="mt-3 block text-[.73rem] text-[#c9c6b8]">User-Agent ربات<input value={s.userAgent} onChange={(e) => setS({ ...s, userAgent: e.target.value })} className="input mono mt-1 w-full text-[.73rem]" dir="ltr" /></label>
      </section>
    </div>
  );
}
