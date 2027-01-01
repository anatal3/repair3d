"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowLeft, ArrowUpLeft, BookOpen, Check, CheckCircle2,
  ChevronLeft, CircleAlert, CircleHelp, Clock3, Database, ExternalLink, FileSearch,
  FileText, Flag, Globe2, HardDrive, Info, Laptop, Link2, ListChecks, LoaderCircle,
  LockKeyhole, Menu, Network, Pause, Play, Plus, RefreshCw, Save, Search, Server,
  Settings, Shield, ShieldCheck, Tag, Trash2, WifiOff, X, Zap,
} from "lucide-react";
import type { ConnectivityState, CrawlJob, DashboardData, SearchResult, Site, SiteStatus } from "@/lib/types";
import { sourceLabels } from "@/lib/offline-bundle";
import { cn, formatRelativeTime, persianNumber, statusLabels } from "@/lib/utils";

type View = "search" | "sites" | "jobs" | "report" | "settings";
type SearchPayload = {
  query?: string;
  results?: SearchResult[];
  message?: string;
  cached?: boolean;
  pagesScanned?: number;
  complete?: boolean;
};
type ApiResult = SearchPayload & {
  ok?: boolean;
  error?: string;
  connectivity?: ConnectivityState;
  [key: string]: unknown;
};
type ReportPayload = {
  engine?: {
    tools?: Record<string, boolean>;
    python?: Record<string, boolean>;
    tagger?: string;
    limitations?: string[];
    outgoing?: Array<ConnectionRow>;
    error?: string;
  };
  connections?: Array<ConnectionRow>;
};
type ConnectionRow = {
  id?: number;
  kind?: string;
  target?: string;
  resolver?: string;
  outcome?: string;
  detail?: string;
  created_at?: string;
  createdAt?: string;
};

const navigation: Array<{ id: View; label: string; icon: typeof Search; hint?: string }> = [
  { id: "search", label: "جستجوی عمیق", icon: FileSearch },
  { id: "sites", label: "پایگاه سایت‌ها", icon: Database },
  { id: "jobs", label: "وظایف خزش", icon: ListChecks },
  { id: "report", label: "گزارش اتصال", icon: ShieldCheck },
];

const viewTitles: Record<View, { title: string; subtitle: string }> = {
  search: { title: "جستجوی عمیق", subtitle: "جستجو در شاخص محلی و منابع مجاز" },
  sites: { title: "پایگاه سایت‌ها", subtitle: "وضعیت واقعی، نه حدس موتور" },
  jobs: { title: "وظایف خزش", subtitle: "کنترل عمق، حجم و توقف ایمن" },
  report: { title: "گزارش اتصال", subtitle: "هر اتصال خروجی، قابل بررسی" },
  settings: { title: "تنظیمات محلی", subtitle: "فقط تنظیمات همین دستگاه" },
};

const statusStyles: Record<SiteStatus, string> = {
  working: "bg-[#e6f4e9] text-[#237243] border-[#cce8d3]",
  unknown: "bg-[#fff5df] text-[#9a6a16] border-[#f3e3bc]",
  unreachable: "bg-[#f1f3f2] text-[#6c7872] border-[#e0e6e1]",
  filtered: "bg-[#fff0ed] text-[#b5523e] border-[#f2d7d0]",
  unverified: "bg-[#f1f3f2] text-[#68766f] border-[#e1e7e2]",
};

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 place-items-center rounded-[14px] bg-[#d7efaa] text-[#173b2a] shadow-[0_0_0_5px_rgba(215,239,170,.06)]">
        <svg width="25" height="25" viewBox="0 0 25 25" fill="none" aria-hidden="true">
          <path d="M12.5 2.8 15 9l6.2 2.5L15 14l-2.5 6.2L10 14l-6.2-2.5L10 9l2.5-6.2Z" fill="currentColor" />
          <circle cx="19.5" cy="5.5" r="2.2" fill="#173b2a" stroke="#d7efaa" strokeWidth="1.4" />
        </svg>
      </div>
      <div>
        <div className="text-[25px] font-black leading-none tracking-tight text-white">جُستار</div>
        <div className="mt-1.5 text-[10px] text-[#a7c0b1]">جستجوی داخلیِ قطعی</div>
      </div>
    </div>
  );
}

function StatusBadge({ status, small = false }: { status: SiteStatus; small?: boolean }) {
  const icons: Record<SiteStatus, ReactNode> = {
    working: <CheckCircle2 size={small ? 12 : 14} />,
    unknown: <CircleHelp size={small ? 12 : 14} />,
    unreachable: <WifiOff size={small ? 12 : 14} />,
    filtered: <Shield size={small ? 12 : 14} />,
    unverified: <Clock3 size={small ? 12 : 14} />,
  };
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full border font-bold whitespace-nowrap", small ? "px-2 py-1 text-[10px]" : "px-2.5 py-1.5 text-[11px]", statusStyles[status])}>
      {icons[status]}{statusLabels[status]}
    </span>
  );
}

function StatCard({ label, value, detail, icon, tone, onClick }: { label: string; value: number | string; detail: string; icon: ReactNode; tone: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card-shadow group rounded-[17px] border border-[#e3e9e2] bg-white p-4 text-right transition hover:-translate-y-0.5 hover:border-[#c7d8c5] hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[12px] font-bold text-[#718078]">{label}</div>
          <div className="mt-2 text-[28px] font-black leading-none tracking-tight text-[#20372b]">{typeof value === "number" ? persianNumber(value) : value}</div>
        </div>
        <span className={cn("grid h-10 w-10 place-items-center rounded-[12px]", tone)}>{icon}</span>
      </div>
      <div className="mt-3 flex items-center gap-1 text-[10px] text-[#8a958e]">{detail}<ChevronLeft size={12} className="transition group-hover:-translate-x-0.5" /></div>
    </button>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return <>{parts.map((part, index) => part.toLowerCase() === query.toLowerCase() ? <mark key={index} className="rounded bg-[#e5f2c8] px-0.5 text-inherit">{part}</mark> : <span key={index}>{part}</span>)}</>;
  } catch {
    return <>{text}</>;
  }
}

function SectionHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        {eyebrow && <div className="mb-2 text-[11px] font-black tracking-wide text-[#6b8b55]">{eyebrow}</div>}
        <h1 className="text-[25px] font-black tracking-tight text-[#1d3328] sm:text-[29px]">{title}</h1>
        <p className="mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780] sm:text-[13px]">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function JostarApp({ initialData }: { initialData: DashboardData }) {
  const [data, setData] = useState<DashboardData>(initialData);
  const [view, setView] = useState<View>("search");
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState(4);
  const [pageLimit, setPageLimit] = useState(100);
  const [rateLimit, setRateLimit] = useState(1);
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchPayload | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyUrl, setBusyUrl] = useState("");
  const [checkingConnectivity, setCheckingConnectivity] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [siteFilter, setSiteFilter] = useState("all");
  const [siteQuery, setSiteQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.ok) setData(await response.json() as DashboardData);
    } catch {
      // Keep the last honest snapshot if the local API is temporarily unavailable.
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const notify = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 4200);
  }, []);

  const parseResponse = useCallback(async (response: Response): Promise<ApiResult | null> => {
    const payload = await response.json().catch(() => ({})) as ApiResult;
    if (!response.ok) {
      setError(payload.error || "درخواست انجام نشد");
      if (payload.connectivity) setData((previous) => ({ ...previous, connectivity: payload.connectivity as ConnectivityState }));
      return null;
    }
    setError("");
    return payload;
  }, []);

  const mutate = useCallback(async (url: string, body: Record<string, unknown>, success: string) => {
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await parseResponse(response);
      if (!payload) return null;
      notify(success);
      await refresh();
      return payload;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ارتباط با سرویس محلی قطع شد");
      return null;
    }
  }, [notify, parseResponse, refresh]);

  const checkConnectivity = async () => {
    setCheckingConnectivity(true);
    setError("");
    try {
      const response = await fetch("/api/connectivity", { method: "POST" });
      const state = await response.json() as ConnectivityState;
      setData((previous) => ({ ...previous, connectivity: state }));
      if (state.state === "international") setError(state.message);
      else notify(state.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بررسی اتصال انجام نشد");
    } finally {
      setCheckingConnectivity(false);
    }
  };

  const runSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!query.trim() || searching) return;
    setSearching(true);
    setError("");
    setSearchResult(null);
    try {
      const response = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: query.trim(), depth, pageLimit }) });
      const payload = await parseResponse(response);
      if (payload) {
        setSearchResult(payload);
        await refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "جستجو انجام نشد");
    } finally {
      setSearching(false);
    }
  };

  const checkSite = async (url: string) => {
    setBusyUrl(url);
    await mutate("/api/sites/check", { url }, "بررسی سایت به پایان رسید");
    setBusyUrl("");
  };

  const overrideSite = async (url: string, action: "delete" | "wrong-tag" | "manual-working", tag?: string) => {
    if (action === "delete" && !window.confirm("این سایت برای همیشه از نتایج حذف شود؟ این override قابل بازگشت خودکار نیست.")) return;
    let selectedTag = tag;
    if (action === "wrong-tag" && !selectedTag) {
      selectedTag = window.prompt("کدام برچسب برای این نشانی نادرست است؟") || undefined;
      if (!selectedTag) return;
    }
    setBusyUrl(url);
    await mutate("/api/sites/override", { url, action, tag: selectedTag }, action === "delete" ? "سایت حذف شد و دیگر بازنمی‌گردد" : action === "manual-working" ? "override دستی ثبت شد" : "برچسب نادرست سرکوب شد");
    setBusyUrl("");
  };

  const addSite = async (event: FormEvent) => {
    event.preventDefault();
    if (!newUrl.trim()) return;
    setBusyUrl("new");
    const result = await mutate("/api/sites", { url: newUrl.trim() }, "سایت افزوده و استخراج صفحه آغاز شد");
    if (result) { setNewUrl(""); setShowAdd(false); }
    setBusyUrl("");
  };

  const saveSettings = async (event?: FormEvent) => {
    event?.preventDefault();
    await mutate("/api/settings", { depth, pageLimit, rateLimit }, "تنظیمات محلی ذخیره شد");
  };

  const controlJob = async (job: CrawlJob, action: "pause" | "resume") => {
    await mutate("/api/jobs", { id: job.id, action }, action === "pause" ? "خزش موقتاً متوقف شد" : "خزش ادامه یافت");
  };

  const loadReport = useCallback(async () => {
    setReportLoading(true);
    try {
      const response = await fetch("/api/report", { cache: "no-store" });
      if (response.ok) setReport(await response.json() as ReportPayload);
    } catch {
      setError("گزارش محلی در دسترس نیست");
    } finally {
      setReportLoading(false);
    }
  }, []);

  useEffect(() => { if (view === "report") void loadReport(); }, [view, loadReport]);

  const filteredSites = useMemo(() => data.sites.filter((site) => {
    const matchesFilter = siteFilter === "all" || site.status === siteFilter;
    const needle = siteQuery.trim().toLowerCase();
    const matchesQuery = !needle || `${site.domain} ${site.title || ""} ${site.url}`.toLowerCase().includes(needle);
    return matchesFilter && matchesQuery;
  }), [data.sites, siteFilter, siteQuery]);

  const connectivity = data.connectivity;
  const isLocked = !connectivity.canWrite;
  const currentTitle = viewTitles[view];
  const connectionRows = [...(report?.engine?.outgoing || []), ...(report?.connections || [])];

  const renderConnectivityBanner = () => {
    if (connectivity.state === "shutdown") return (
      <div className="mb-6 flex items-start gap-3 rounded-[15px] border border-[#cfe5d2] bg-[#edf7ee] px-4 py-3 text-[#2c6b40]">
        <ShieldCheck size={19} className="mt-0.5 shrink-0" /><div className="flex-1 text-[12px] leading-6"><strong className="font-black">حالت قطعی تأیید شد.</strong> {connectivity.message}</div>
      </div>
    );
    const international = connectivity.state === "international";
    return (
      <div className={cn("mb-6 flex flex-col gap-3 rounded-[15px] border px-4 py-3.5 sm:flex-row sm:items-center", international ? "border-[#efcfc5] bg-[#fff1ed] text-[#9b4c3b]" : "border-[#ecdfba] bg-[#fff9e9] text-[#87651f]")}>
        <AlertTriangle size={20} className="shrink-0" />
        <div className="flex-1 text-[12px] leading-6"><strong className="font-black">{international ? "اتصال بین‌المللی تشخیص داده شد" : "حالت ایمن؛ نوشتن قفل است"}</strong><span className="mx-1.5 opacity-40">|</span>{connectivity.message}</div>
        <button type="button" onClick={checkConnectivity} disabled={checkingConnectivity} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[9px] border border-current/20 bg-white/60 px-3 py-2 text-[11px] font-bold transition hover:bg-white">
          {checkingConnectivity ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}بررسی اتصال
        </button>
      </div>
    );
  };

  const renderSearch = () => (
    <>
      <section className="mb-7 flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <div className="mb-3 flex items-center gap-2 text-[11px] font-black text-[#6b8b55]"><span className="h-2 w-2 rounded-full bg-[#8dbb62] animate-jostar-pulse" />موتور جستجوی شخصی، روی همین دستگاه</div>
          <h1 className="max-w-xl text-[30px] font-black leading-[1.35] tracking-tight text-[#1c3428] sm:text-[36px]">در شبکهٔ داخلی،<br /><span className="text-[#62834d]">دقیق‌تر پیدا کن.</span></h1>
          <p className="mt-3 max-w-xl text-[12px] leading-6 text-[#7a8780] sm:text-[13px]">از صفحات ذخیره‌شده شروع می‌کنیم و فقط تا جایی پیش می‌رویم که خودت اجازه داده‌ای؛ با نشانی دقیق صفحه، نه فقط صفحهٔ اصلی.</p>
        </div>
        <div className="hidden items-center gap-2 pb-1 md:flex">
          <span className="rounded-[10px] border border-[#dfe7dc] bg-white px-3 py-2 text-[10px] font-bold text-[#73816f]">FTS5</span>
          <span className="rounded-[10px] border border-[#dfe7dc] bg-white px-3 py-2 text-[10px] font-bold text-[#73816f]">Aho–Corasick</span>
          <span className="rounded-[10px] border border-[#dfe7dc] bg-white px-3 py-2 text-[10px] font-bold text-[#73816f]">RTL</span>
        </div>
      </section>

      {renderConnectivityBanner()}

      <form onSubmit={runSearch} className="search-shadow rounded-[19px] border border-[#dfe7dc] bg-white p-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2">
            <Search size={21} className="shrink-0 text-[#7d9175]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} dir="auto" className="input-reset min-w-0 flex-1 bg-transparent py-2 text-[14px] text-[#253b2e] placeholder:text-[#a1aca4]" placeholder="عبارت موردنظر را بنویسید…" aria-label="عبارت جستجو" />
            {query && <button type="button" onClick={() => { setQuery(""); setSearchResult(null); }} className="text-[#9aa69d] hover:text-[#4c6252]" aria-label="پاک کردن جستجو"><X size={17} /></button>}
          </div>
          <button type="submit" disabled={searching || !query.trim()} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[13px] bg-[#214f38] px-6 text-[13px] font-black text-white transition hover:bg-[#173e2b] disabled:opacity-45">
            {searching ? <LoaderCircle size={17} className="animate-spin" /> : <Zap size={17} className="text-[#d7efaa]" />}{searching ? "در حال جستجو…" : "جستجوی عمیق"}{!searching && <ArrowLeft size={16} />}
          </button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[10px] text-[#8a968e]">
        <span className="inline-flex items-center gap-1.5"><LockKeyhole size={12} />فقط عبارت شما؛ بدون پیشنهاد خودکار</span>
        <button type="button" onClick={() => setView("settings")} className="inline-flex items-center gap-1 font-bold text-[#6c8661] hover:text-[#355b3e]">عمق {persianNumber(depth)} <ChevronLeft size={12} /></button>
        <button type="button" onClick={() => setView("settings")} className="inline-flex items-center gap-1 font-bold text-[#6c8661] hover:text-[#355b3e]">حداکثر {persianNumber(pageLimit)} صفحه <ChevronLeft size={12} /></button>
      </div>

      {error && <div className="mt-5 flex items-start gap-2 rounded-[13px] border border-[#efcfc5] bg-[#fff3ef] px-4 py-3 text-[12px] leading-6 text-[#a14f3e]"><CircleAlert size={17} className="mt-1 shrink-0" />{error}</div>}
      {notice && <div className="mt-5 flex items-start gap-2 rounded-[13px] border border-[#cfe5d2] bg-[#eef8ef] px-4 py-3 text-[12px] leading-6 text-[#34704a]"><CheckCircle2 size={17} className="mt-1 shrink-0" />{notice}</div>}

      {searching && (
        <div className="card-shadow mt-6 rounded-[17px] border border-[#e0e8de] bg-white p-5 animate-jostar-slide">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-[12px] bg-[#edf4e5] text-[#66884e]"><LoaderCircle size={20} className="animate-spin" /></span><div><div className="text-[13px] font-black">در حال خواندن منابع مجاز</div><div className="mt-1 text-[11px] text-[#89958c]">شاخص محلی ← Bertina و لینک‌های اولیه ← لینک‌های صفحات تأییدشده</div></div></div><span className="text-[11px] font-bold text-[#7b8c73]">{persianNumber(pageLimit)} صفحه حداکثر</span></div>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#edf1eb]"><div className="h-full w-2/3 animate-jostar-pulse rounded-full bg-[#9cc46d]" /></div>
        </div>
      )}

      {searchResult && !searching && (
        <section className="mt-7 animate-jostar-slide">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-[17px] font-black text-[#243b2e]">نتیجه برای «{searchResult.query || query}»</h2><p className="mt-1 text-[11px] leading-5 text-[#829087]">{searchResult.message || `${persianNumber(searchResult.results?.length || 0)} صفحه یافت شد`}</p></div>
            <div className="flex items-center gap-2">{searchResult.cached && <span className="inline-flex items-center gap-1 rounded-full bg-[#edf4e5] px-2.5 py-1 text-[10px] font-bold text-[#5e814b]"><Zap size={12} />پاسخ فوری از شاخص</span>}<span className="rounded-full bg-white px-2.5 py-1 text-[10px] text-[#7d8a81] border border-[#e2e8e0]">{persianNumber(searchResult.pagesScanned || 0)} صفحه اسکن‌شده</span></div>
          </div>
          {searchResult.results?.length ? <div className="space-y-3">{searchResult.results.map((result, index) => (
            <article key={`${result.exactUrl}-${index}`} className="card-shadow rounded-[17px] border border-[#e1e8df] bg-white p-5 transition hover:border-[#c8d9c2]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#eef3e9] text-[15px] font-black text-[#5c7c4d]">{result.domain?.charAt(0)?.toUpperCase() || "S"}</span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-[14px] font-black text-[#264333]">{result.title}</h3><StatusBadge status={result.status || "working"} small /></div><a href={result.exactUrl} target="_blank" rel="noreferrer" className="ltr mt-1.5 block max-w-full truncate text-[11px] text-[#6c8b78] hover:underline" dir="ltr">{result.exactUrl}</a></div></div>
                <span className="hidden rounded-[8px] bg-[#f5f7f3] px-2 py-1 text-[10px] text-[#8a968d] sm:block">عمق {persianNumber(result.depth)}</span>
              </div>
              <p className="mt-4 text-[12px] leading-7 text-[#5e6e64]"><Highlight text={result.snippet} query={searchResult.query || query} /></p>
              <div className="mt-4 flex flex-wrap items-center gap-2">{result.section && <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#f0f4ec] px-2 py-1 text-[10px] text-[#6b805d]"><Link2 size={11} />بخش: <span className="ltr" dir="ltr">{result.section}</span></span>}{result.tags?.map((tag) => <span key={tag} className="rounded-[7px] bg-[#f3f1fa] px-2 py-1 text-[10px] text-[#77668e]">#{tag}</span>)}</div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#edf0eb] pt-3">
                <a href={result.exactUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#edf4e7] px-3 py-2 text-[11px] font-bold text-[#4e713f] hover:bg-[#e2eed7]"><ExternalLink size={13} />باز کردن</a>
                <button type="button" onClick={() => overrideSite(result.exactUrl, "wrong-tag", result.tags?.[0])} className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[11px] font-bold text-[#8a7a55] hover:bg-[#fff7e5]"><Flag size={13} />برچسب نادرست</button>
                <button type="button" onClick={() => overrideSite(result.exactUrl, "delete")} className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[11px] font-bold text-[#a26c60] hover:bg-[#fff0ed]"><Trash2 size={13} />حذف</button>
              </div>
            </article>
          ))}</div> : <div className="rounded-[17px] border border-dashed border-[#d7e1d3] bg-white/60 px-5 py-10 text-center"><FileSearch size={28} className="mx-auto text-[#a1b098]" /><h3 className="mt-3 text-[14px] font-black text-[#53664f]">در صفحات اسکن‌شده پیدا نشد</h3><p className="mx-auto mt-2 max-w-lg text-[11px] leading-6 text-[#8a968d]">این نتیجه فقط دربارهٔ {persianNumber(searchResult.pagesScanned || 0)} صفحهٔ واقعاً اسکن‌شده است؛ نبود اصطلاح در کل سایت ادعا نمی‌شود.</p></div>}
        </section>
      )}

      {!searchResult && !searching && (
        <div className="mt-7 grid gap-4 lg:grid-cols-[1.25fr_.75fr]">
          <div className="soft-grid relative overflow-hidden rounded-[19px] border border-[#e0e7dc] bg-[#edf2e8] p-6 sm:p-7">
            <div className="relative z-10 max-w-md"><span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4e2c8] bg-white/60 px-2.5 py-1 text-[10px] font-bold text-[#6b8357]"><BookOpen size={12} />شاخص محلی آماده است</span><h2 className="mt-4 text-[19px] font-black leading-8 text-[#2b4532]">هر صفحه، یک حافظهٔ قابل جستجو</h2><p className="mt-2 text-[12px] leading-6 text-[#718068]">متن، واژه‌ها و لینک‌های هر صفحهٔ خوانده‌شده ذخیره می‌شوند. جستجوی بعدی همان اصطلاح، بدون خزش دوباره پاسخ می‌دهد.</p><div className="mt-5 flex flex-wrap gap-2">{["نشانی دقیق صفحه", "بخش_matching", "برچسب فارسی"].map((item) => <span key={item} className="rounded-[8px] bg-white/70 px-2.5 py-1.5 text-[10px] font-bold text-[#6c7e60]">{item}</span>)}</div></div>
            <div className="absolute -left-5 -bottom-8 h-44 w-44 rounded-full border-[28px] border-white/35" /><div className="absolute left-16 bottom-10 hidden h-20 w-20 rotate-12 items-center justify-center rounded-[20px] bg-white/60 text-[#88a36f] sm:flex"><FileText size={35} /></div>
          </div>
          <button type="button" onClick={() => setView("report")} className="card-shadow group rounded-[19px] border border-[#dbe7d2] bg-[#f8fbf3] p-6 text-right transition hover:border-[#b9d19f]">
            <div className="flex items-center justify-between"><span className="grid h-11 w-11 place-items-center rounded-[13px] bg-[#e4f0d7] text-[#5d8547]"><CheckCircle2 size={23} /></span><ArrowUpLeft size={18} className="text-[#8aa174] transition group-hover:-translate-y-0.5 group-hover:-translate-x-0.5" /></div>
            <div className="mt-5 text-[12px] font-bold text-[#7b8c6d]">آزمون‌های پذیرش loopback</div><div className="mt-1 text-[30px] font-black text-[#365c35]">{persianNumber(data.acceptance.passed)} <span className="text-[17px] text-[#8ba077]">از {persianNumber(data.acceptance.total)}</span></div><p className="mt-2 text-[11px] leading-5 text-[#81906f]">سالم، کند، دارایی شکسته، CAPTCHA، فیلترینگ و عمق چهار لینک</p><div className="mt-4 text-[10px] font-bold text-[#6d8b57]">مشاهده گزارش و اتصالات ←</div>
          </button>
        </div>
      )}

      <section className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="سایت‌های فعال" value={data.stats.working} detail="فقط محتوای خوانده‌شده" icon={<Globe2 size={19} />} tone="bg-[#e8f4e8] text-[#4d8a55]" onClick={() => { setView("sites"); setSiteFilter("working"); }} />
        <StatCard label="وضعیت نامشخص" value={data.stats.unknown} detail="نیازمند بررسی دوباره" icon={<CircleHelp size={19} />} tone="bg-[#fff4df] text-[#b18a3e]" onClick={() => { setView("sites"); setSiteFilter("unknown"); }} />
        <StatCard label="صفحات شاخص‌شده" value={data.stats.pages} detail="متن و لینک‌های محلی" icon={<FileText size={19} />} tone="bg-[#eaf1f6] text-[#5d8298]" onClick={() => setView("jobs")} />
        <StatCard label="بررسی‌نشده" value={data.stats.unverified} detail="ورودی‌های فهرست اولیه" icon={<Clock3 size={19} />} tone="bg-[#f0f2ef] text-[#7d8981]" onClick={() => { setView("sites"); setSiteFilter("unverified"); }} />
      </section>

      <section className="mt-7 grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
        <div className="card-shadow overflow-hidden rounded-[18px] border border-[#e2e8e0] bg-white">
          <div className="flex items-center justify-between border-b border-[#edf0eb] px-5 py-4"><div><h2 className="text-[14px] font-black text-[#2b4032]">آخرین ورودی‌های پایگاه</h2><p className="mt-1 text-[10px] text-[#929d95]">فهرست پیش از قطعی؛ همه ابتدا بررسی‌نشده هستند</p></div><button type="button" onClick={() => setView("sites")} className="text-[11px] font-bold text-[#6b8758] hover:text-[#355b3e]">مشاهده همه ←</button></div>
          <div className="divide-y divide-[#f0f2ee]">{data.sites.slice(0, 5).map((site) => <div key={site.url} className="flex items-center gap-3 px-5 py-3.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#f0f4ec] text-[12px] font-black text-[#6b8560]">{site.domain.charAt(0).toUpperCase()}</span><div className="min-w-0 flex-1"><div className="truncate text-[12px] font-bold text-[#3b5142]">{site.title || site.domain}</div><div className="ltr mt-1 truncate text-[10px] text-[#96a098]" dir="ltr">{site.domain}</div></div><StatusBadge status={site.status} small /><button type="button" onClick={() => checkSite(site.url)} disabled={busyUrl === site.url} className="hidden items-center gap-1 rounded-[8px] border border-[#e3e9e0] px-2.5 py-1.5 text-[10px] font-bold text-[#6d7f6c] hover:bg-[#f4f7f1] sm:inline-flex">{busyUrl === site.url ? <LoaderCircle size={12} className="animate-spin" /> : <RefreshCw size={12} />}بررسی اکنون</button></div>)}</div>
        </div>
        <div className="card-shadow rounded-[18px] border border-[#e2e8e0] bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="text-[14px] font-black text-[#2b4032]">وضعیت موتور محلی</h2><span className="flex items-center gap-1.5 text-[10px] font-bold text-[#6b8b55]"><span className="h-1.5 w-1.5 rounded-full bg-[#8dbb62]" />آفلاین</span></div>
          <div className="mt-4 space-y-3">{[["httpx / dnsx", "پروب با resolver صریح"], ["katana", "خزش محدود و scoped"], ["SQLite FTS5", "جستجوی فوری متن"], ["pyahocorasick", "automaton روی دیسک"]].map(([name, detail]) => <div key={name} className="flex items-center gap-3 rounded-[11px] bg-[#f7f9f5] px-3 py-2.5"><span className="grid h-7 w-7 place-items-center rounded-[8px] bg-white text-[#78916a] shadow-sm"><Server size={14} /></span><div><div className="ltr text-[11px] font-bold text-[#4c6250]" dir="ltr">{name}</div><div className="mt-0.5 text-[10px] text-[#96a098]">{detail}</div></div><Check size={14} className="mr-auto text-[#8aad70]" /></div>)}</div>
          <div className="mt-4 flex items-start gap-2 border-t border-[#edf0eb] pt-3 text-[10px] leading-5 text-[#929d95]"><Info size={13} className="mt-0.5 shrink-0" />مرورگر headless فقط در صورت وجود در bundle استفاده می‌شود؛ جزئیات در گزارش صادقانه ثبت است.</div>
        </div>
      </section>
    </>
  );

  const renderSites = () => (
    <>
      <SectionHeading eyebrow="فهرست قابل اعتماد، نه فهرست حدسی" title="پایگاه سایت‌ها" description="ورودی‌های اولیه همه بررسی‌نشده می‌مانند تا موتور یا شما واقعاً محتوا را ببینید. حذف و overrideها دائمی هستند." action={<button type="button" onClick={() => setShowAdd((value) => !value)} className="inline-flex items-center justify-center gap-2 rounded-[11px] bg-[#214f38] px-4 py-3 text-[12px] font-black text-white hover:bg-[#173e2b]"><Plus size={16} />افزودن سایت یا فهرست</button>} />
      {renderConnectivityBanner()}
      {error && <div className="mb-5 rounded-[13px] border border-[#efcfc5] bg-[#fff3ef] px-4 py-3 text-[12px] text-[#a14f3e]">{error}</div>}
      {notice && <div className="mb-5 rounded-[13px] border border-[#cfe5d2] bg-[#eef8ef] px-4 py-3 text-[12px] text-[#34704a]">{notice}</div>}
      {showAdd && <form onSubmit={addSite} className="card-shadow mb-5 rounded-[16px] border border-[#dbe6d5] bg-white p-5 animate-jostar-slide"><div className="flex flex-col gap-3 sm:flex-row"><div className="flex-1"><label className="mb-2 block text-[11px] font-black text-[#5c7056]">نشانی عمومی سایت یا صفحهٔ فهرست</label><input value={newUrl} onChange={(event) => setNewUrl(event.target.value)} dir="ltr" className="input-reset w-full rounded-[10px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-3 text-left text-[12px]" placeholder="https://example.ir/directory" /></div><button type="submit" disabled={busyUrl === "new" || !newUrl.trim()} className="mt-0 inline-flex items-center justify-center gap-2 self-end rounded-[10px] bg-[#214f38] px-5 py-3 text-[12px] font-black text-white disabled:opacity-45 sm:mb-0.5">{busyUrl === "new" ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}افزودن و استخراج</button></div><p className="mt-3 flex items-center gap-1.5 text-[10px] leading-5 text-[#8a968d]"><Info size={13} />فقط محتوای عمومی؛ بدون ورود، CAPTCHA، حدس مسیر یا اجرای فایل دانلودی. لینک‌های صفحهٔ تأییدشده به پایگاه اضافه می‌شوند.</p></form>}
      <div className="mb-4 flex flex-col gap-3 rounded-[14px] border border-[#e2e8e0] bg-white p-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><Search size={16} className="text-[#8b998e]" /><input value={siteQuery} onChange={(event) => setSiteQuery(event.target.value)} className="input-reset min-w-0 flex-1 bg-transparent py-2 text-[12px]" placeholder="فیلتر دامنه یا عنوان…" /></div>
        <div className="scroll-thin flex gap-1 overflow-x-auto">{[["all", "همه"], ["working", "فعال"], ["unknown", "نامشخص"], ["unverified", "بررسی‌نشده"], ["filtered", "فیلترشده"]].map(([id, label]) => <button key={id} type="button" onClick={() => setSiteFilter(id)} className={cn("rounded-[8px] px-3 py-2 text-[11px] font-bold whitespace-nowrap", siteFilter === id ? "bg-[#eaf2e2] text-[#4e7042]" : "text-[#87938a] hover:bg-[#f5f7f3]")}>{label}</button>)}</div>
      </div>
      <div className="card-shadow overflow-hidden rounded-[17px] border border-[#e2e8e0] bg-white">
        <div className="scroll-thin overflow-x-auto"><div className="min-w-[900px]">
          <div className="grid grid-cols-[1.5fr_.65fr_.8fr_.7fr_1.25fr] gap-4 border-b border-[#e8ede6] bg-[#fafbf9] px-5 py-3 text-[10px] font-black text-[#8a968d]"><span>سایت</span><span>وضعیت</span><span>منبع</span><span>آخرین بررسی</span><span>عملیات</span></div>
          {filteredSites.length ? filteredSites.map((site) => <div key={site.url} className="grid grid-cols-[1.5fr_.65fr_.8fr_.7fr_1.25fr] items-center gap-4 border-b border-[#f0f2ee] px-5 py-4 last:border-0 hover:bg-[#fcfdfb]">
            <div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#eff4eb] text-[12px] font-black text-[#6b8560]">{site.domain.charAt(0).toUpperCase()}</span><div className="min-w-0"><a href={site.url} target="_blank" rel="noreferrer" className="block truncate text-[12px] font-black text-[#364f3e] hover:text-[#6a8b55]">{site.title || site.domain}</a><div className="ltr mt-1 truncate text-[10px] text-[#96a098]" dir="ltr">{site.url}</div><div className="mt-1.5 flex gap-1">{site.tags.slice(0, 2).map((tag) => <span key={tag} className="text-[9px] text-[#8a769c]">#{tag}</span>)}</div></div></div>
            <div><StatusBadge status={site.status} small />{site.loadTime != null && <div className="mt-1.5 text-[9px] text-[#9aa49c]">{persianNumber(site.loadTime)} ms</div>}</div>
            <div className="truncate text-[10px] text-[#7f8d83]" title={sourceLabels[site.source] || site.source}>{sourceLabels[site.source] || site.source}</div>
            <div className="text-[10px] leading-5 text-[#8a968d]">{formatRelativeTime(site.lastCheckedAt)}</div>
            <div className="flex flex-wrap items-center gap-1"><button type="button" onClick={() => checkSite(site.url)} disabled={busyUrl === site.url} className="inline-flex items-center gap-1 rounded-[7px] border border-[#e1e8de] px-2 py-1.5 text-[10px] font-bold text-[#607b55] hover:bg-[#f0f5eb]">{busyUrl === site.url ? <LoaderCircle size={11} className="animate-spin" /> : <RefreshCw size={11} />}بررسی</button><button type="button" onClick={() => overrideSite(site.url, "manual-working")} className="rounded-[7px] px-2 py-1.5 text-[10px] font-bold text-[#6d8790] hover:bg-[#eef5f7]" title="override دستی فعال">دستی فعال</button><button type="button" onClick={() => overrideSite(site.url, "wrong-tag", site.tags[0])} className="rounded-[7px] p-1.5 text-[#a18b5d] hover:bg-[#fff7e5]" title="برچسب نادرست"><Flag size={13} /></button><button type="button" onClick={() => overrideSite(site.url, "delete")} className="rounded-[7px] p-1.5 text-[#b47b6e] hover:bg-[#fff0ed]" title="حذف دائمی"><Trash2 size={13} /></button></div>
          </div>) : <div className="px-5 py-14 text-center"><Database size={28} className="mx-auto text-[#b0bdb0]" /><p className="mt-3 text-[13px] font-bold text-[#71806f]">ورودی‌ای با این فیلتر پیدا نشد</p></div>}
        </div></div>
        <div className="border-t border-[#edf0eb] px-5 py-3 text-[10px] text-[#929d95]">{persianNumber(filteredSites.length)} ورودی نمایش داده می‌شود • حذف‌شده‌ها هرگز بازنمی‌گردند</div>
      </div>
    </>
  );

  const renderJobs = () => (
    <>
      <SectionHeading eyebrow="کنترل با شماست" title="وظایف خزش" description="عمق و سقف صفحه را تنظیم کنید. خزش حلقه‌های تکراری را با canonical URL و visited set متوقف می‌کند و همهٔ صفحات دیده‌شده را شاخص می‌کند." />
      {renderConnectivityBanner()}
      {error && <div className="mb-5 rounded-[13px] border border-[#efcfc5] bg-[#fff3ef] px-4 py-3 text-[12px] text-[#a14f3e]">{error}</div>}
      {notice && <div className="mb-5 rounded-[13px] border border-[#cfe5d2] bg-[#eef8ef] px-4 py-3 text-[12px] text-[#34704a]">{notice}</div>}
      <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={saveSettings} className="card-shadow h-fit rounded-[17px] border border-[#e1e8df] bg-white p-5"><h2 className="flex items-center gap-2 text-[14px] font-black"><Settings size={17} className="text-[#78916a]" />محدودیت‌های خزش</h2><div className="mt-5 space-y-4"><label className="block text-[11px] font-bold text-[#6f7f73]">حداکثر عمق لینک<div className="mt-2 flex items-center gap-3"><input type="range" min="0" max="12" value={depth} onChange={(event) => setDepth(Number(event.target.value))} className="flex-1 accent-[#6f9656]" /><span className="w-8 text-left text-[13px] font-black text-[#4d6848]">{persianNumber(depth)}</span></div></label><label className="block text-[11px] font-bold text-[#6f7f73]">حداکثر صفحه<input type="number" min="1" max="2000" value={pageLimit} onChange={(event) => setPageLimit(Number(event.target.value))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px]" /></label><label className="block text-[11px] font-bold text-[#6f7f73]">تأخیر بین درخواست هر میزبان (ثانیه)<input type="number" min="0.1" step="0.1" value={rateLimit} onChange={(event) => setRateLimit(Number(event.target.value))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px]" /></label></div><button type="submit" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#214f38] px-4 py-3 text-[12px] font-black text-white hover:bg-[#173e2b]"><Save size={15} />ذخیره تنظیمات</button><p className="mt-3 text-[10px] leading-5 text-[#96a098]">rate limit حداقل است و retryها را پنهان نمی‌کند. برای تغییر resolver از متغیر محیطی سرور استفاده کنید.</p></form>
        <div className="card-shadow overflow-hidden rounded-[17px] border border-[#e1e8df] bg-white"><div className="border-b border-[#edf0eb] px-5 py-4"><h2 className="text-[14px] font-black">صف خزش</h2><p className="mt-1 text-[10px] text-[#929d95]">وضعیت‌های ذخیره‌شده در پایگاه محلی</p></div>{data.jobs.length ? <div className="divide-y divide-[#edf0eb]">{data.jobs.map((job) => <div key={job.id} className="p-5"><div className="flex items-start justify-between gap-3"><div><div className="text-[13px] font-black">«{job.query}»</div><div className="mt-1 text-[10px] text-[#929d95]">عمق {persianNumber(job.depthLimit)} • سقف {persianNumber(job.pageLimit)} صفحه</div></div><span className="rounded-full bg-[#f0f4ec] px-2.5 py-1 text-[10px] font-bold text-[#6c825e]">{job.status}</span></div><div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#edf1eb]"><div className="h-full rounded-full bg-[#9cc46d]" style={{ width: `${Math.min(100, job.pageLimit ? job.pagesScanned / job.pageLimit * 100 : 0)}%` }} /></div><div className="mt-2 flex items-center justify-between text-[10px] text-[#8a968d]"><span>{persianNumber(job.pagesScanned)} صفحه اسکن‌شده</span><span>{persianNumber(job.foundCount)} نتیجه</span></div><div className="mt-3 flex gap-2">{job.status === "running" ? <button type="button" onClick={() => controlJob(job, "pause")} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[10px] font-bold"><Pause size={12} />توقف موقت</button> : <button type="button" onClick={() => controlJob(job, "resume")} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[10px] font-bold"><Play size={12} />ادامه</button>}</div></div>)}</div> : <div className="px-6 py-16 text-center"><span className="mx-auto grid h-14 w-14 place-items-center rounded-[17px] bg-[#f0f4ec] text-[#8ba17b]"><ListChecks size={26} /></span><h3 className="mt-4 text-[14px] font-black text-[#5b6f57]">هنوز خزش واقعی ثبت نشده</h3><p className="mx-auto mt-2 max-w-sm text-[11px] leading-6 text-[#929d95]">با جستجوی یک عبارت و تأیید حالت قطعی، وظیفهٔ جدید اینجا ظاهر می‌شود. آزمون‌های loopback در پایگاه واقعی نوشته نمی‌شوند.</p><button type="button" onClick={() => setView("search")} className="mt-5 text-[11px] font-black text-[#668450]">رفتن به جستجو ←</button></div>}</div>
      </div>
    </>
  );

  const renderReport = () => (
    <>
      <SectionHeading eyebrow="شفافیت، بخشی از ایمنی است" title="گزارش اتصال و محدودیت‌ها" description="اتصال‌های ثبت‌شده، ابزارهای واقعاً حاضر و مرزهای تشخیص را ببینید. هیچ اتصال موفقی به‌عنوان «سایت فعال» جعل نمی‌شود." action={<button type="button" onClick={loadReport} disabled={reportLoading} className="inline-flex items-center gap-2 rounded-[10px] border border-[#dfe7dc] bg-white px-4 py-2.5 text-[11px] font-bold text-[#687e60]">{reportLoading ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />}به‌روزرسانی گزارش</button>} />
      {renderConnectivityBanner()}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label="آزمون پذیرش" value={`${persianNumber(data.acceptance.passed)}/${persianNumber(data.acceptance.total)}`} detail="فقط mockهای loopback" icon={<CheckCircle2 size={19} />} tone="bg-[#e8f4e8] text-[#4d8a55]" /><StatCard label="اتصال‌های گزارش" value={connectionRows.length} detail="HTTP، DNS و مرورگر" icon={<Network size={19} />} tone="bg-[#eaf1f6] text-[#5d8298]" /><StatCard label="ابزارهای PD" value={report?.engine?.tools ? Object.values(report.engine.tools).filter(Boolean).length : 0} detail="httpx، dnsx، katana" icon={<HardDrive size={19} />} tone="bg-[#f0f2ef] text-[#7d8981]" /><StatCard label="پایگاه آزمون واقعی" value="۰" detail="دادهٔ mock جدا است" icon={<Database size={19} />} tone="bg-[#fff4df] text-[#b18a3e]" /></div>
      <div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
        <div className="card-shadow overflow-hidden rounded-[17px] border border-[#e1e8df] bg-white"><div className="border-b border-[#edf0eb] px-5 py-4"><h2 className="text-[14px] font-black">اتصال‌های خروجی</h2><p className="mt-1 text-[10px] text-[#929d95]">گزارش امنیت اتصال حتی زمانی که نوشتن قفل است نگهداری می‌شود</p></div>{connectionRows.length ? <div className="scroll-thin max-h-[430px] overflow-auto"><table className="w-full min-w-[650px] text-right text-[11px]"><thead className="bg-[#fafbf9] text-[10px] text-[#8a968d]"><tr><th className="px-4 py-3 font-bold">نوع</th><th className="px-4 py-3 font-bold">هدف</th><th className="px-4 py-3 font-bold">resolver</th><th className="px-4 py-3 font-bold">نتیجه</th></tr></thead><tbody className="divide-y divide-[#f0f2ee]">{connectionRows.map((row, index) => <tr key={`${row.id}-${index}`}><td className="px-4 py-3 text-[#6c7d70]">{row.kind}</td><td className="ltr max-w-[280px] truncate px-4 py-3 text-[#4f6c5b]" dir="ltr">{row.target}</td><td className="ltr px-4 py-3 text-[#7e8d82]" dir="ltr">{row.resolver || "—"}</td><td className="max-w-[220px] truncate px-4 py-3 text-[#8a968d]" title={row.outcome}>{row.outcome}</td></tr>)}</tbody></table></div> : <div className="px-5 py-14 text-center"><Network size={28} className="mx-auto text-[#b0bdb0]" /><p className="mt-3 text-[13px] font-bold text-[#71806f]">هنوز اتصال خروجی ثبت نشده</p><p className="mt-2 text-[11px] leading-6 text-[#929d95]">برای جلوگیری از اتصال ناخواسته، تا فشردن «بررسی اتصال» یا اجرای یک عملیات مجاز، پروبی انجام نمی‌شود.</p></div>}</div>
        <div className="space-y-5"><div className="card-shadow rounded-[17px] border border-[#e1e8df] bg-white p-5"><h2 className="text-[14px] font-black">ابزارها و حالت اجرا</h2><div className="mt-4 space-y-2.5">{Object.entries(report?.engine?.tools || { httpx: true, dnsx: true, katana: true }).map(([name, available]) => <div key={name} className="flex items-center justify-between rounded-[9px] bg-[#f7f9f5] px-3 py-2.5 text-[11px]"><span className="ltr font-bold" dir="ltr">{name}</span><span className={available ? "text-[#5d8b4e]" : "text-[#b07b3d]"}>{available ? "در bundle" : "گزارش‌شده: غایب"}</span></div>)}<div className="rounded-[9px] bg-[#f7f9f5] px-3 py-2.5 text-[10px] leading-5 text-[#7f8d82]">tagger: <span className="ltr" dir="ltr">{report?.engine?.tagger || "pyahocorasick-persisted"}</span></div></div></div><div className="rounded-[17px] border border-[#ecdfba] bg-[#fff9e9] p-5"><h2 className="flex items-center gap-2 text-[13px] font-black text-[#87651f]"><AlertTriangle size={17} />محدودیت‌های صادقانه</h2><ul className="mt-3 space-y-2.5 text-[11px] leading-6 text-[#8a6d32]">{(report?.engine?.limitations || ["تشخیص فیلترینگ قطعی نیست و نیاز به بررسی صفحه واقعی دارد.", "canary نمی‌تواند همهٔ مسیرهای بین‌المللی را اثبات کند؛ حالت نامشخص نوشتن را قفل می‌کند.", "لینک تازهٔ غیر .ir بدون allowlist صریح دنبال نمی‌شود."]).map((item, index) => <li key={index} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#b18a3e]" />{item}</li>)}</ul></div></div>
      </div>
      <div className="mt-5 rounded-[14px] border border-[#e1e8df] bg-white px-5 py-4 text-[11px] leading-6 text-[#7f8d82]"><strong className="text-[#5c7056]">اتصالات زمان توسعه:</strong> خواندن مستندات GitHub، دانلود wheelها و binaryهای پین‌شده و نصب npm در محیط ساخت انجام شده است؛ این‌ها رفتار زمان اجرای app نیستند. فهرست کامل در <span className="ltr" dir="ltr">docs/REUSE_AND_LIMITATIONS.md</span> و خروجی واقعی آزمون در <span className="ltr" dir="ltr">docs/acceptance-report.json</span> است.</div>
    </>
  );

  const renderSettings = () => (
    <>
      <SectionHeading eyebrow="هیچ سرویس خارجی" title="تنظیمات محلی" description="تنظیمات فقط روی همین ZBook ذخیره می‌شوند. گزینه‌های خطرناک عمداً غیرفعال و غیرقابل تغییر در UI هستند." />
      {renderConnectivityBanner()}
      {error && <div className="mb-5 rounded-[13px] border border-[#efcfc5] bg-[#fff3ef] px-4 py-3 text-[12px] text-[#a14f3e]">{error}</div>}
      {notice && <div className="mb-5 rounded-[13px] border border-[#cfe5d2] bg-[#eef8ef] px-4 py-3 text-[12px] text-[#34704a]">{notice}</div>}
      <div className="grid gap-5 lg:grid-cols-2"><form onSubmit={saveSettings} className="card-shadow rounded-[17px] border border-[#e1e8df] bg-white p-6"><h2 className="text-[15px] font-black">جستجو و خزش</h2><div className="mt-5 grid grid-cols-2 gap-4"><label className="text-[11px] font-bold text-[#6f7f73]">عمق پیش‌فرض<input type="number" min="0" max="12" value={depth} onChange={(event) => setDepth(Number(event.target.value))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px]" /></label><label className="text-[11px] font-bold text-[#6f7f73]">سقف صفحه<input type="number" min="1" max="2000" value={pageLimit} onChange={(event) => setPageLimit(Number(event.target.value))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px]" /></label></div><label className="mt-4 block text-[11px] font-bold text-[#6f7f73]">تأخیر هر میزبان (ثانیه)<input type="number" min="0.1" step="0.1" value={rateLimit} onChange={(event) => setRateLimit(Number(event.target.value))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px]" /></label><button type="submit" className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-[#214f38] px-5 py-3 text-[12px] font-black text-white"><Save size={15} />ذخیره روی دستگاه</button></form><div className="card-shadow rounded-[17px] border border-[#e1e8df] bg-white p-6"><h2 className="text-[15px] font-black">قفل‌های سخت</h2><div className="mt-5 space-y-3">{[["به‌روزرسانی خودکار ابزار", "خاموش"], ["فونت، CDN و API خارجی", "مسدود"], ["DNS عمومی خارجی", "مسدود"], ["حالت normal یا trial", "وجود ندارد"], ["حل CAPTCHA و عبور از login", "ممنوع"]].map(([label, value]) => <div key={label} className="flex items-center justify-between border-b border-[#f0f2ee] pb-3 text-[11px] last:border-0"><span className="text-[#6f7f73]">{label}</span><span className="inline-flex items-center gap-1 font-bold text-[#a06f55]"><LockKeyhole size={12} />{value}</span></div>)}</div><div className="mt-5 rounded-[11px] bg-[#f4f7f1] p-3 text-[10px] leading-5 text-[#7f8d82]">resolverها در هر tool به‌صورت صریح تنظیم می‌شوند. برای فهرست domestic از <span className="ltr" dir="ltr">DOMESTIC_DNS_RESOLVERS</span> در محیط سرور استفاده کنید؛ fallback به DNS عمومی مجاز نیست.</div></div></div>
    </>
  );

  return (
    <div className="min-h-screen lg:flex" dir="rtl">
      {mobileNav && <button type="button" aria-label="بستن منو" onClick={() => setMobileNav(false)} className="fixed inset-0 z-40 bg-[#0d1d17]/45 lg:hidden" />}
      <aside className={cn("sidebar-glow fixed inset-y-0 right-0 z-50 flex w-[260px] shrink-0 flex-col px-5 py-6 transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", mobileNav ? "translate-x-0" : "translate-x-full")}>
        <div className="flex items-center justify-between"><Logo /><button type="button" onClick={() => setMobileNav(false)} className="text-[#a7c0b1] lg:hidden"><X size={20} /></button></div>
        <div className="mt-7 flex items-center gap-2 rounded-[10px] border border-white/10 bg-white/[.055] px-3 py-2.5 text-[10px] text-[#b5c9bb]"><span className="h-2 w-2 rounded-full bg-[#b9df7d] shadow-[0_0_0_3px_rgba(185,223,125,.12)]" /><span className="ltr font-bold" dir="ltr">127.0.0.1:3000</span><span className="mr-auto text-[#78988a]">localhost</span></div>
        <div className="mt-8 text-[10px] font-bold tracking-wide text-[#6f9381]">فضای کار</div>
        <nav className="mt-3 space-y-1.5">{navigation.map((item) => { const Icon = item.icon; const active = view === item.id; return <button key={item.id} type="button" onClick={() => { setView(item.id); setMobileNav(false); setError(""); }} className={cn("group flex w-full items-center gap-3 rounded-[11px] px-3.5 py-3 text-right text-[12px] font-bold transition", active ? "bg-white/[.12] text-[#e2f2c8] shadow-[inset_3px_0_0_#c4e68e]" : "text-[#a7c0b1] hover:bg-white/[.06] hover:text-white")}><Icon size={18} className={active ? "text-[#d7efaa]" : "text-[#789b88]"} />{item.label}{active && <span className="mr-auto h-1.5 w-1.5 rounded-full bg-[#d7efaa]" />}</button>; })}</nav>
        <div className="mt-5 border-t border-white/10 pt-5"><button type="button" onClick={() => { setView("settings"); setMobileNav(false); }} className={cn("flex w-full items-center gap-3 rounded-[11px] px-3.5 py-3 text-right text-[12px] font-bold", view === "settings" ? "bg-white/[.12] text-[#e2f2c8]" : "text-[#a7c0b1] hover:bg-white/[.06]")}><Settings size={18} />تنظیمات محلی</button></div>
        <div className="mt-auto space-y-4">
          <div className="rounded-[14px] border border-white/10 bg-white/[.055] p-4"><div className="flex items-center gap-2 text-[11px] font-black text-[#d7efaa]"><ShieldCheck size={16} />فقط در حالت قطعی</div><p className="mt-2 text-[10px] leading-5 text-[#8eae9b]">هیچ حالت normal یا trial وجود ندارد. اتصال بین‌المللی یعنی توقف نوشتن.</p><div className="mt-3 flex items-center gap-1.5 text-[9px] text-[#76988a]"><LockKeyhole size={11} />بدون update check خودکار</div></div>
          <div className="flex items-center gap-3 border-t border-white/10 px-1 pt-4"><span className="grid h-9 w-9 place-items-center rounded-[11px] bg-white/[.08] text-[#a7c0b1]"><Laptop size={17} /></span><div><div className="text-[11px] font-bold text-[#c2d4c7]">HP ZBook 15 G3</div><div className="mt-1 text-[9px] text-[#76988a]">Ubuntu • ذخیره‌سازی محلی</div></div><span className="mr-auto h-2 w-2 rounded-full bg-[#7fa36d]" /></div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between gap-3 border-b border-[#e2e8e0] bg-[#f4f6f2]/95 px-5 backdrop-blur-md lg:px-9">
          <div className="flex min-w-0 items-center gap-3"><button type="button" onClick={() => setMobileNav(true)} className="grid h-9 w-9 place-items-center rounded-[9px] border border-[#dfe7dc] bg-white text-[#60745f] lg:hidden"><Menu size={19} /></button><div className="min-w-0"><div className="flex items-center gap-2 text-[10px] text-[#96a098]"><span>فضای کار</span><ChevronLeft size={11} /><span className="truncate text-[#6d7f70]">{currentTitle.title}</span></div><div className="mt-1 truncate text-[14px] font-black text-[#2b4132]">{currentTitle.title}</div></div></div>
          <div className="flex shrink-0 items-center gap-2"><div className={cn("hidden items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-bold sm:inline-flex", isLocked ? "border-[#ead9ad] bg-[#fff9e9] text-[#9a762d]" : "border-[#cfe5d2] bg-[#edf7ee] text-[#3c7a4d]")}><span className={cn("h-1.5 w-1.5 rounded-full", isLocked ? "bg-[#d3a84e]" : "bg-[#65a66c]")} />{isLocked ? "نوشتن قفل است" : "حالت قطعی فعال"}</div><button type="button" onClick={checkConnectivity} disabled={checkingConnectivity} className="inline-flex items-center gap-2 rounded-[10px] border border-[#dfe7dc] bg-white px-3 py-2.5 text-[11px] font-bold text-[#647b60] shadow-sm transition hover:border-[#bdD0b5] hover:text-[#355b3e]">{checkingConnectivity ? <LoaderCircle size={15} className="animate-spin" /> : <Activity size={15} />}<span className="hidden sm:inline">بررسی اتصال</span></button><button type="button" onClick={() => setView("report")} className="hidden h-9 w-9 place-items-center rounded-[10px] text-[#8a998d] hover:bg-white sm:grid" aria-label="راهنما"><CircleHelp size={18} /></button></div>
        </header>
        <main className="mx-auto max-w-[1500px] px-5 py-7 lg:px-9 lg:py-9">
          {view === "search" && renderSearch()}
          {view === "sites" && renderSites()}
          {view === "jobs" && renderJobs()}
          {view === "report" && renderReport()}
          {view === "settings" && renderSettings()}
          <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-[#e1e7df] pt-5 text-[10px] text-[#9aa59d] sm:flex-row"><span>جُستار • ساخته‌شده برای لحظه‌های قطعی، نه برای حدس زدن</span><span className="inline-flex items-center gap-1.5"><LockKeyhole size={11} />فقط localhost • داده روی همین دستگاه</span></footer>
        </main>
      </div>
    </div>
  );
}
