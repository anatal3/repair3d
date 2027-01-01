"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import {
  ExternalLink, Zap, Trash2, CheckCircle2, XCircle, Loader2, ArrowRight, Tag,
  History, FileText, ShieldCheck, Ban, RotateCcw, Globe2,
} from "lucide-react";

interface Detail {
  site: {
    id: number; url: string; domain: string; name: string | null; description: string | null;
    category: string | null; source: string; status: string; slow: boolean; incomplete: boolean;
    httpStatus: number | null; loadTimeMs: number | null; reason: string | null;
    lastCheckedAt: string | null; createdAt: string; manualWorking: boolean; effectiveStatus: string;
  };
  tags: { word: string; norm: string; source: string }[];
  history: { id: number; checkedAt: string; outcome: string; httpStatus: number | null; loadTimeMs: number | null; reason: string | null; method: string | null; resolver: string | null; error: string | null }[];
  pageCount: number;
  pages: { id: number; url: string; title: string | null; wordCount: number; fetchedAt: string }[];
}

export default function SiteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/sites/${id}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) { setErr(json?.error ?? "خطا"); return; }
    setData(json);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); await load(); } finally { setBusy(null); }
  };
  const checkNow = () => act("check", async () => {
    const res = await fetch(`/api/sites/${id}/check`, { method: "POST" });
    const j = await res.json();
    if (!res.ok) alert(j?.error ?? "بررسی انجام نشد");
  });
  const toggleMarkWorking = () => act("mark", async () => {
    const res = await fetch(`/api/sites/${id}/override`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: data?.site.manualWorking ? "unmark_working" : "mark_working" }) });
    const j = await res.json();
    if (!res.ok) alert(j?.error ?? "خطا");
  });
  const remove = () => act("delete", async () => {
    if (!confirm("این سایت برای همیشه حذف شود؟ هرگز برنمی‌گردد.")) return;
    const res = await fetch(`/api/sites/${id}`, { method: "DELETE" });
    if (!res.ok) { const j = await res.json(); alert(j?.error ?? "حذف انجام نشد"); return; }
    router.push("/sites");
  });
  const wrongTag = (tagNorm: string, scope: "url" | "domain") => act(`tag:${scope}:${tagNorm}`, async () => {
    const res = await fetch(`/api/sites/${id}/override`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "wrong_tag", tagNorm, scope }) });
    const j = await res.json();
    if (!res.ok) alert(j?.error ?? "خطا");
  });

  if (err) return <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-6 text-red-300">{err}</div>;
  if (!data) return <div className="flex items-center gap-2 py-16 justify-center text-[#8b887a]"><Loader2 className="animate-spin" /> در حال بارگذاری…</div>;
  const { site } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 text-[.8rem] text-[#a8a698]">
        <Link href="/sites" className="inline-flex items-center gap-1 hover:text-amber-300"><ArrowRight size={14} /> بازگشت به فهرست</Link>
        <span>·</span><span className="mono">{site.source}</span><span>·</span><span>ثبت: {new Date(site.createdAt).toLocaleDateString("fa-IR")}</span>
      </div>

      {/* Header card */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-black text-[#f5f1e4]"><Globe2 className="text-amber-400" size={22} /> {site.name ?? site.domain}</h1>
            <a href={site.url} target="_blank" rel="noreferrer noopener" className="mono mt-1 block truncate text-[.8rem] text-amber-200/80 hover:underline" dir="ltr">{site.url}</a>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={site.effectiveStatus} manual={site.manualWorking} slow={site.slow} />
              {site.incomplete && <span className="chip border-amber-600/40 text-amber-300">ناقص (incomplete)</span>}
              {site.category && <span className="chip">#{site.category}</span>}
            </div>
            {site.reason && <p className="mt-3 max-w-2xl text-[.82rem] leading-6 text-[#c9c6b8]">آخرین نتیجه: {site.reason}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={site.url} target="_blank" rel="noreferrer noopener" className="btn btn-primary"><ExternalLink size={15} /> باز کردن</a>
            <button onClick={checkNow} disabled={busy === "check"} className="btn">{busy === "check" ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />} بررسی اکنون</button>
            <button onClick={toggleMarkWorking} disabled={busy === "mark"} className={`btn ${site.manualWorking ? "border-amber-500/50 text-amber-300" : ""}`} title="این ثبت دستی، نتیجهٔ موتور را بی‌اثر می‌کند">
              {site.manualWorking ? <XCircle size={15} /> : <CheckCircle2 size={15} />}
              {site.manualWorking ? "لغو «کار می‌کند» دستی" : "ثبت دستی «کار می‌کند»"}
            </button>
            <button onClick={remove} disabled={busy === "delete"} className="btn btn-danger"><Trash2 size={15} /> حذف برای همیشه</button>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t hairline pt-4 text-[.78rem] sm:grid-cols-4">
          <div><dt className="text-[#8b887a]">کد HTTP</dt><dd className="mono mt-0.5 text-base">{site.httpStatus ?? "—"}</dd></div>
          <div><dt className="text-[#8b887a]">زمان بارگذاری</dt><dd className="mono mt-0.5 text-base">{site.loadTimeMs != null ? `${site.loadTimeMs} ms` : "—"}</dd></div>
          <div><dt className="text-[#8b887a]">آخرین بررسی</dt><dd className="mt-0.5">{site.lastCheckedAt ? new Date(site.lastCheckedAt).toLocaleString("fa-IR") : "هرگز"}</dd></div>
          <div><dt className="text-[#8b887a]">صفحات ذخیره‌شده</dt><dd className="mono mt-0.5 text-base">{data.pageCount.toLocaleString("fa-IR")}</dd></div>
        </dl>
      </div>

      {/* Tags */}
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b hairline px-5 py-3.5">
          <h2 className="inline-flex items-center gap-2 font-bold"><Tag size={15} className="text-amber-400" /> برچسب‌ها <span className="text-[.75rem] font-normal text-[#8b887a]">(خودکار با Aho-Corasick روی متن عادی‌شده)</span></h2>
          <span className="text-[.68rem] text-[#8b887a]">«برچسب اشتباه» دائمی است و برای این آدرس/دامنه هرگز بازنمی‌گردد</span>
        </div>
        <div className="flex flex-wrap gap-2 px-5 py-4">
          {data.tags.length === 0 && <p className="text-[.83rem] text-[#8b887a]">هنوز برچسبی ثبت نشده است. سایت را بخزید تا پر شود.</p>}
          {data.tags.map((t) => (
            <span key={t.norm} className="chip group border-amber-600/30 bg-amber-500/5 hover:border-amber-500/60">
              #{t.word}
              <button onClick={() => wrongTag(t.norm, "url")} disabled={busy === `tag:url:${t.norm}`} className="ms-1 rounded-full p-0.5 text-[#a8a698] hover:bg-red-500/20 hover:text-red-300" title="برچسب اشتباه — فقط این آدرس">
                {busy === `tag:url:${t.norm}` ? <Loader2 size={11} className="animate-spin" /> : <Ban size={11} />}
              </button>
              <button onClick={() => wrongTag(t.norm, "domain")} disabled={busy === `tag:domain:${t.norm}`} className="rounded-full p-0.5 text-[#a8a698] hover:bg-red-500/20 hover:text-red-300" title="برچسب اشتباه — کل دامنه">
                <span className="mono text-[.6rem]">دامنه</span>
              </button>
            </span>
          ))}
        </div>
      </section>

      {/* Pages */}
      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-3.5"><h2 className="inline-flex items-center gap-2 font-bold"><FileText size={15} className="text-teal-300" /> صفحات ذخیره‌شده</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">آدرس</th><th className="th">عنوان</th><th className="th">کلمه</th><th className="th">دریافت</th></tr></thead>
            <tbody>
              {data.pages.map((p) => (
                <tr key={p.id}>
                  <td className="td max-w-[340px]"><a href={p.url} target="_blank" rel="noreferrer noopener" className="mono block truncate text-[.72rem] text-amber-200/80 hover:underline" dir="ltr">{p.url}</a></td>
                  <td className="td max-w-[260px] truncate text-[.8rem]">{p.title ?? "—"}</td>
                  <td className="td mono text-[.75rem]">{p.wordCount.toLocaleString("fa-IR")}</td>
                  <td className="td whitespace-nowrap text-[.7rem] text-[#8b887a]">{new Date(p.fetchedAt).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" })}</td>
                </tr>
              ))}
              {data.pages.length === 0 && <tr><td className="td" colSpan={4}><p className="py-4 text-center text-[.82rem] text-[#8b887a]">صفحه‌ای ذخیره نشده است.</p></td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* History */}
      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-3.5"><h2 className="inline-flex items-center gap-2 font-bold"><History size={15} className="text-amber-400" /> تاریخچهٔ بررسی <span className="text-[.72rem] font-normal text-[#8b887a]">(آخرین ۲۵)</span></h2></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">زمان</th><th className="th">نتیجه</th><th className="th">متد/رِزولور</th><th className="th">HTTP</th><th className="th">ms</th><th className="th">جزئیات</th></tr></thead>
            <tbody>
              {data.history.map((h) => (
                <tr key={h.id}>
                  <td className="td whitespace-nowrap text-[.72rem]">{new Date(h.checkedAt).toLocaleString("fa-IR")}</td>
                  <td className="td"><StatusBadge status={h.outcome} /></td>
                  <td className="td mono max-w-[180px] truncate text-[.65rem] text-[#a8a698]" title={h.resolver ?? ""}>{h.method ?? "—"}</td>
                  <td className="td mono text-[.75rem]">{h.httpStatus ?? "—"}</td>
                  <td className="td mono text-[.75rem]">{h.loadTimeMs ?? "—"}</td>
                  <td className="td max-w-[280px] text-[.68rem] text-[#a8a698]"><span className="line-clamp-2">{h.reason ?? h.error ?? "—"}</span></td>
                </tr>
              ))}
              {data.history.length === 0 && <tr><td className="td" colSpan={6}><p className="py-4 text-center text-[.82rem] text-[#8b887a]">هنوز بررسی‌ای ثبت نشده است. «بررسی اکنون» را بزنید.</p></td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <p className="flex items-center gap-2 text-[.72rem] text-[#7d7a6e]"><ShieldCheck size={13} /> ثبت دستی «کار می‌کند» همیشه بر نتیجهٔ موتور غلبه می‌کند. حذف، دائمی و غیرقابل بازگشت است. دامنهٔ حذف‌شده هرگز دوباره افزوده نمی‌شود. <RotateCcw size={12} className="inline" /></p>
    </div>
  );
}
