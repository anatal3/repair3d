"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { Search, Globe2, Trash2, Zap, ExternalLink, Loader2, ChevronLeft, ChevronRight, Plus, ListChecks } from "lucide-react";

interface SiteRow {
  id: number; url: string; domain: string; name: string | null; category: string | null; source: string;
  status: string; slow: boolean; lastCheckedAt: string | null; httpStatus: number | null; loadTimeMs: number | null;
  manualWorking: boolean;
}
interface ListResp { total: number; page: number; pageSize: number; pages: number; sites: SiteRow[]; categories: string[] }

const STATUS_CHIPS = [
  { key: "all", label: "همه" },
  { key: "working", label: "کار می‌کند" },
  { key: "unknown", label: "نامشخص" },
  { key: "unreachable", label: "نرسیدنی" },
  { key: "filtered", label: "فیلترشده" },
  { key: "unverified", label: "بررسی‌نشده" },
] as const;

export default function SitesPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [category, setCategory] = useState("all");
  const [source, setSource] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const params = new URLSearchParams({ q, status, category, source, page: String(page), pageSize: "30" });
      const res = await fetch(`/api/sites?${params}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "خطا");
      setData(json);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا");
    } finally {
      setLoading(false);
    }
  }, [q, status, category, source, page]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => { setPage(1); }, [q, status, category, source]);

  const checkNow = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/sites/${id}/check`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) alert(json?.error ?? "بررسی انجام نشد");
      await load();
    } finally {
      setBusyId(null);
    }
  };
  const remove = async (s: SiteRow) => {
    if (!confirm(`«${s.domain}» برای همیشه حذف شود؟ این سایت هرگز برنمی‌گردد.`)) return;
    const res = await fetch(`/api/sites/${s.id}`, { method: "DELETE" });
    if (!res.ok) { const j = await res.json(); alert(j?.error ?? "حذف انجام نشد"); }
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black"><Globe2 className="text-amber-400" /> پایگاه سایت‌های اینترانت</h1>
          <p className="mt-1 text-[.8rem] text-[#a8a698]">همه بررسی‌نشده شروع می‌کنند. هیچ‌کدام بدون راستی‌آزمایی «کار می‌کند» اعلام نمی‌شود.</p>
        </div>
        <Link href="/sites/new" className="btn btn-primary"><Plus size={15} /> افزودن سایت</Link>
      </div>

      {/* Filters */}
      <div className="card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7d7a6e]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جستجوی دامنه، نام یا توضیح…" className="input pr-9" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="input w-40">
            <option value="all">همهٔ دسته‌ها</option>
            {(data?.categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value)} className="input w-44">
            <option value="all">همهٔ منابع</option>
            <option value="seed:curated">seed:curated (دستچین)</option>
            <option value="seed:mirava">seed:mirava (آینه‌ها)</option>
            <option value="seed:tci-adsl">seed:tci-adsl (بیش از ۹۸۰۰)</option>
            <option value="seed:v2fly">seed:v2fly (v2ray-rules)</option>
            <option value="seed:user">seed:user (شما)</option>
            <option value="user">user (افزوده‌شده)</option>
            <option value="crawl">crawl (کشف‌شده)</option>
            <option value="bertina">bertina</option>
          </select>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <ListChecks size={15} className="text-[#7d7a6e]" />
          {STATUS_CHIPS.map((c) => (
            <button key={c.key} onClick={() => setStatus(c.key)} className={`chip cursor-pointer transition-all ${status === c.key ? "border-amber-500/60 bg-amber-500/15 text-amber-300" : "hover:border-amber-500/40"}`}>
              {c.label}
            </button>
          ))}
          <span className="ms-auto text-[.75rem] text-[#8b887a]">{data ? `${data.total.toLocaleString("fa-IR")} سایت` : "…"}</span>
        </div>
      </div>

      {err && <div className="rounded-lg border border-red-500/40 bg-red-950/60 px-4 py-2 text-[.8rem] text-red-300">{err}</div>}

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <th className="th">سایت</th><th className="th">وضعیت</th><th className="th">منبع</th><th className="th">آخرین بررسی</th><th className="th">HTTP / زمان</th><th className="th">اقدام</th>
            </tr></thead>
            <tbody>
              {loading && !data && <tr><td className="td" colSpan={6}><span className="inline-flex items-center gap-2 text-[#8b887a]"><Loader2 className="animate-spin" size={15} /> در حال بارگذاری…</span></td></tr>}
              {data?.sites.map((s) => (
                <tr key={s.id} className="transition-colors hover:bg-white/[.02]">
                  <td className="td max-w-[300px]">
                    <Link href={`/sites/${s.id}`} className="block truncate font-bold text-[#eae7da] hover:text-amber-300">{s.name ?? s.domain}</Link>
                    <span className="mono block truncate text-[.66rem] text-[#7d7a6e]">{s.domain}</span>
                    {s.category && <span className="mt-0.5 inline-block text-[.62rem] text-[#8b887a]">#{s.category}</span>}
                  </td>
                  <td className="td"><StatusBadge status={s.manualWorking ? "working" : s.status} manual={s.manualWorking} slow={s.slow} /></td>
                  <td className="td whitespace-nowrap text-[.7rem] text-[#a8a698]">{s.source}</td>
                  <td className="td whitespace-nowrap text-[.72rem] text-[#a8a698]">{s.lastCheckedAt ? new Date(s.lastCheckedAt).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" }) : "هرگز"}</td>
                  <td className="td whitespace-nowrap text-[.72rem]"><span className="mono">{s.httpStatus ?? "—"}</span>{s.loadTimeMs != null && <span className="mono text-[#8b887a]"> · {s.loadTimeMs}ms</span>}</td>
                  <td className="td">
                    <div className="flex items-center gap-1.5">
                      <a href={s.url} target="_blank" rel="noreferrer noopener" className="btn btn-xs" title="باز کردن"><ExternalLink size={12} /></a>
                      <button onClick={() => checkNow(s.id)} disabled={busyId === s.id} className="btn btn-xs" title="بررسی اکنون">{busyId === s.id ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}</button>
                      <button onClick={() => remove(s)} className="btn btn-xs btn-danger" title="حذف برای همیشه"><Trash2 size={12} /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {data && data.sites.length === 0 && <tr><td className="td" colSpan={6}><p className="py-6 text-center text-[.85rem] text-[#8b887a]">نتیجه‌ای نیست.</p></td></tr>}
            </tbody>
          </table>
        </div>
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t hairline px-4 py-2.5 text-[.8rem] text-[#a8a698]">
            <span>صفحه {data.page.toLocaleString("fa-IR")} از {data.pages.toLocaleString("fa-IR")}</span>
            <div className="flex items-center gap-1">
              <button className="btn btn-xs" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronRight size={14} /></button>
              <button className="btn btn-xs" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}><ChevronLeft size={14} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
