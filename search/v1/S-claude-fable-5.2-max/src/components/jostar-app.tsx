"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronLeft, CircleHelp, Clock3, Database, ExternalLink,
  FileSearch, FileText, Flag, Globe2, History, Info, Laptop, Link2, ListChecks, LoaderCircle, LockKeyhole, Menu, Pause, Play, Plus,
  RefreshCw, Save, Search, Settings as SettingsIcon, Shield, ShieldCheck, Trash2, WifiOff, X, XCircle, Zap,
} from "lucide-react";
import type { Dashboard, Gate, HistoryRow, Job, JobStatus, Report, SearchAnswer, SearchResult, Settings, Site, SiteStatus, Tally } from "@/lib/types";
import { cn, formatRelativeTime, normalizePersian, persianNumber, statusLabels } from "@/lib/utils";

type View = "search" | "sites" | "jobs" | "report" | "settings";
type Reply<T> = T & { ok?: boolean; error?: string; gate?: Gate };

async function api<T>(path: string, body?: unknown): Promise<Reply<T>> {
  try {
    const response = await fetch(`/api/engine/${path}`, body === undefined ? { cache: "no-store" } : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return (await response.json()) as Reply<T>;
  } catch {
    return { ok: false, error: "سرویس محلی پاسخ نداد" } as Reply<T>;
  }
}

const nav: Array<{ id: View; label: string; icon: typeof Search }> = [
  { id: "search", label: "جستجوی عمیق", icon: FileSearch },
  { id: "sites", label: "پایگاه سایت‌ها", icon: Database },
  { id: "jobs", label: "خزش‌ها", icon: ListChecks },
  { id: "report", label: "گزارش و آزمون‌ها", icon: ShieldCheck },
  { id: "settings", label: "تنظیمات", icon: SettingsIcon },
];
const statusStyle: Record<SiteStatus, string> = {
  working: "bg-[#e6f4e9] text-[#237243] border-[#cce8d3]",
  unknown: "bg-[#fff5df] text-[#94660f] border-[#f3e3bc]",
  unreachable: "bg-[#f1f3f2] text-[#5f6c66] border-[#dfe5e0]",
  filtered: "bg-[#fff0ed] text-[#ad4c39] border-[#f2d7d0]",
  unverified: "bg-[#f1f3f2] text-[#62716a] border-[#e1e7e2]",
};
const statusIcon: Record<SiteStatus, ReactNode> = {
  working: <CheckCircle2 size={12} />, unknown: <CircleHelp size={12} />, unreachable: <WifiOff size={12} />, filtered: <Shield size={12} />, unverified: <Clock3 size={12} />,
};
const flagLabel: Record<string, string> = { slow: "کند", incomplete: "ناقص" };
const jobLabel: Record<string, string> = {
  queued: "در صف", running: "در حال خزش", pausing: "در حال توقف", paused: "متوقف‌شده", done: "پایان‌یافته", blocked: "قفل‌شده", failed: "ناموفق", stalled: "بی‌پاسخ",
};
const sourceLabel = (source: string) => source === "user" ? "افزودهٔ شما" : source === "discovered" ? "لینک صفحهٔ تأییدشده" : source;
const active = (status?: string) => status === "queued" || status === "running" || status === "pausing";

function Badge({ status }: { status: SiteStatus }) {
  return <span className={cn("inline-flex w-fit items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold whitespace-nowrap", statusStyle[status] || statusStyle.unverified)}>{statusIcon[status]}{statusLabels[status] || status}</span>;
}

function Flags({ flags }: { flags: string[] }) {
  return <>{flags.map((flag) => <span key={flag} className="rounded-full border border-[#ead9b0] bg-[#fffaf0] px-2 py-1 text-[10px] font-bold text-[#8f6b1d]">{flagLabel[flag] || flag}</span>)}</>;
}

function Mark({ text, query }: { text: string; query: string }) {
  const needle = normalizePersian(query);
  const index = needle ? text.indexOf(needle) : -1;
  if (index < 0) return <>{text}</>;
  return <>{text.slice(0, index)}<mark className="rounded bg-[#dff0bf] px-0.5 text-inherit">{text.slice(index, index + needle.length)}</mark>{text.slice(index + needle.length)}</>;
}

function Stat({ label, value, hint, icon, tone, onClick }: { label: string; value: number | string; hint: string; icon: ReactNode; tone: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card-shadow rounded-[16px] border border-[#e3e9e2] bg-white p-4 text-right transition hover:-translate-y-0.5 hover:border-[#c7d8c5]">
      <div className="flex items-start justify-between gap-2">
        <div><div className="text-[11px] font-bold text-[#718078]">{label}</div><div className="mt-2 text-[25px] font-black leading-none text-[#20372b]">{typeof value === "number" ? persianNumber(value.toLocaleString("en-US")) : value}</div></div>
        <span className={cn("grid h-9 w-9 place-items-center rounded-[11px]", tone)}>{icon}</span>
      </div>
      <div className="mt-3 text-[10px] text-[#8a958e]">{hint}</div>
    </button>
  );
}

function Panel({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card-shadow overflow-hidden rounded-[16px] border border-[#e1e8df] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#edf0eb] px-5 py-3.5">
        <div><h2 className="text-[13px] font-black text-[#2b4032]">{title}</h2>{hint && <p className="mt-1 text-[10px] leading-5 text-[#8f9b93]">{hint}</p>}</div>{action}
      </div>
      {children}
    </section>
  );
}

const tally = (value?: Tally) => value ? `${persianNumber(value.passed)} از ${persianNumber(value.total)}` : "—";

export function JostarApp({ initial }: { initial: Dashboard }) {
  const [dash, setDash] = useState<Dashboard>(initial);
  const [sites, setSites] = useState<Site[]>(initial.sites);
  const [siteTotal, setSiteTotal] = useState(initial.total);
  const [gate, setGate] = useState<Gate | null>(initial.gate);
  const [gateBusy, setGateBusy] = useState(false);
  const [view, setView] = useState<View>("search");
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(initial.ok === false ? initial.error || "موتور محلی در دسترس نیست" : "");
  const [notice, setNotice] = useState("");
  const [siteQuery, setSiteQuery] = useState("");
  const [siteStatus, setSiteStatus] = useState("all");
  const [pending, setPending] = useState<Array<{ url: string; since: number }>>([]);
  const [history, setHistory] = useState<Record<string, HistoryRow[]>>({});
  const [openHistory, setOpenHistory] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [tagPanel, setTagPanel] = useState<string | null>(null);
  const [autoRecheck, setAutoRecheck] = useState(false);
  const [host, setHost] = useState("");
  const filter = useRef({ q: "", status: "all" });

  const say = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 5000);
  }, []);

  const fail = useCallback((output: { error?: string; gate?: Gate }) => {
    if (output.gate && typeof output.gate === "object" && "state" in output.gate) setGate(output.gate);
    setError(output.error || "درخواست انجام نشد");
  }, []);

  const loadSites = useCallback(async (offset = 0) => {
    const { q, status } = filter.current;
    const out = await api<Dashboard>(`dashboard?q=${encodeURIComponent(q)}&status=${status}&limit=60&offset=${offset}`);
    if (out.ok === false) return;
    setDash(out);
    setSiteTotal(out.total);
    setSites((previous) => offset ? [...previous, ...out.sites] : out.sites);
    return out;
  }, []);

  const checkGate = useCallback(async () => {
    setGateBusy(true);
    const out = await api<{ gate: Gate }>("gate", {});
    if (out.gate && "state" in out.gate) setGate(out.gate);
    else if (out.ok === false) setError(out.error || "بررسی اتصال انجام نشد");
    setGateBusy(false);
  }, []);

  // The app checks connectivity by itself on load: there is no mode to choose.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHost(window.location.host);
      void checkGate();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checkGate]);

  useEffect(() => {
    filter.current = { q: siteQuery.trim(), status: siteStatus };
    const timer = window.setTimeout(() => void loadSites(0), 350);
    return () => window.clearTimeout(timer);
  }, [siteQuery, siteStatus, loadSites]);

  const jobId = job?.job.id;
  const jobActive = active(job?.job.status);
  useEffect(() => {
    if (!jobId || !jobActive) return;
    const timer = window.setInterval(async () => {
      const out = await api<JobStatus>(`job?id=${jobId}`);
      if (out.ok !== false && out.job) {
        setJob(out);
        if (!active(out.job.status)) void loadSites(0);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [jobId, jobActive, loadSites]);

  const watching = pending.length > 0 || sites.some((site) => site.checking);
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(async () => {
      const out = await loadSites(0);
      if (!out) return;
      setPending((items) => items.filter((item) => Date.now() - item.since < 4000 || out.sites.some((site) => site.url === item.url && site.checking)));
    }, 3000);
    return () => window.clearInterval(timer);
  }, [watching, loadSites]);

  const canWrite = Boolean(gate?.canWrite);
  useEffect(() => {
    if (!autoRecheck || !canWrite) return;
    const run = () => void api("recheck", { limit: 20 });
    run();
    const timer = window.setInterval(run, 10 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [autoRecheck, canWrite]);

  const loadReport = useCallback(async () => {
    setReportBusy(true);
    const out = await api<Report>("report");
    if (out.ok === false) setError(out.error || "گزارش در دسترس نیست");
    else setReport(out);
    setReportBusy(false);
  }, []);
  const go = (target: View) => {
    setView(target);
    setMenu(false);
    setError("");
    if (target === "report" && !report) void loadReport();
  };

  const startCrawl = async (term: string) => {
    const out = await api<{ jobId?: number }>("crawl", { query: term });
    if (out.ok === false && !out.jobId) { fail(out); return; }
    if (out.ok === false) setError(out.error || "");
    const status = await api<JobStatus>(`job?id=${out.jobId}`);
    if (status.ok !== false && status.job) setJob(status);
  };

  const runSearch = async (event?: FormEvent, deeper = false) => {
    event?.preventDefault();
    const term = query.trim();
    if (!term || searching) return;
    setSearching(true);
    setError("");
    setTagPanel(null);
    if (!deeper) setJob(null);
    setAsked(term);
    const out = await api<SearchAnswer>(`search?q=${encodeURIComponent(term)}`);
    if (out.ok === false) fail(out);
    else {
      setAnswer(out);
      // Index first; then, if nothing is known yet (or more is wanted), Bertina and the source links.
      if ((out.results.length === 0 || deeper) && canWrite) await startCrawl(term);
    }
    setSearching(false);
  };

  const refreshAnswer = async () => {
    if (jobId) { const out = await api<JobStatus>(`job?id=${jobId}`); if (out.ok !== false && out.job) setJob(out); }
    else if (asked) { const out = await api<SearchAnswer>(`search?q=${encodeURIComponent(asked)}`); if (out.ok !== false) setAnswer(out); }
    await loadSites(0);
  };

  const override = async (url: string, action: "delete" | "wrong-tag" | "manual-working", tag?: string, scope: "url" | "domain" = "domain") => {
    if (action === "delete" && !window.confirm("کل این سایت (دامنه) برای همیشه حذف شود؟ سایت حذف‌شده دیگر هرگز خزیده یا نمایش داده نمی‌شود.")) return;
    const out = await api("override", { url, action, tag, scope });
    if (out.ok === false) { fail(out); return; }
    setTagPanel(null);
    say(action === "delete" ? "سایت برای همیشه حذف شد" : action === "manual-working" ? "تأیید دستی ثبت شد و بر موتور مقدم است" : `برچسب «${tag}» برای همیشه کنار گذاشته شد`);
    await refreshAnswer();
  };

  const checkSite = async (url: string) => {
    setError("");
    const out = await api("check", { url });
    if (out.ok === false) { fail(out); return; }
    setPending((items) => [...items.filter((item) => item.url !== url), { url, since: Date.now() }]);
    say("بررسی در پس‌زمینه آغاز شد؛ با همهٔ تلاش‌های مجدد ممکن است چند دقیقه طول بکشد");
  };

  const addSite = async (event: FormEvent) => {
    event.preventDefault();
    if (!newUrl.trim()) return;
    const out = await api<{ url?: string }>("add", { url: newUrl.trim() });
    if (out.ok === false) { fail(out); return; }
    setNewUrl("");
    setShowAdd(false);
    if (out.url) setPending((items) => [...items, { url: out.url as string, since: Date.now() }]);
    say("افزوده شد؛ بررسی و استخراج لینک‌هایش در پس‌زمینه انجام می‌شود");
    setSiteQuery("");
    setSiteStatus("all");
    await loadSites(0);
  };

  const controlJob = async (target: Job, action: "pause" | "resume") => {
    const out = await api<{ job?: Job }>(action, { id: target.id });
    if (out.ok === false) { fail(out); return; }
    const status = await api<JobStatus>(`job?id=${target.id}`);
    if (status.ok !== false && status.job) setJob(status);
    await loadSites(0);
  };

  const toggleHistory = async (site: Site) => {
    if (openHistory === site.url) { setOpenHistory(null); return; }
    setOpenHistory(site.url);
    const out = await api<{ history: HistoryRow[] }>(`site?url=${encodeURIComponent(site.url)}`);
    if (out.ok !== false) setHistory((previous) => ({ ...previous, [site.url]: out.history || [] }));
  };

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    const out = await api<{ settings: Settings }>("settings", settings);
    if (out.ok === false) { fail(out); return; }
    setSettings(out.settings);
    say("تنظیمات ذخیره شد و از عملیات بعدی اعمال می‌شود");
  };

  const results: SearchResult[] = job?.results ?? answer?.results ?? [];
  const stats = dash.stats;
  const checking = (site: Site) => site.checking || pending.some((item) => item.url === site.url);

  const banner = () => {
    if (!gate) return (
      <div className="mb-5 flex items-center gap-3 rounded-[14px] border border-[#e0e6df] bg-white px-4 py-3 text-[12px] text-[#6f7d75]"><LoaderCircle size={16} className="animate-spin" />در حال بررسی اتصال بین‌المللی…</div>
    );
    const tone = gate.state === "shutdown" ? "border-[#cfe5d2] bg-[#edf7ee] text-[#2c6b40]" : gate.state === "international" ? "border-[#efcfc5] bg-[#fff1ed] text-[#9b4c3b]" : "border-[#ecdfba] bg-[#fff9e9] text-[#87651f]";
    const title = gate.state === "shutdown" ? "قطعی بین‌المللی تأیید شد" : gate.state === "international" ? "هشدار: اتصال بین‌المللی برقرار است" : gate.state === "unconfigured" ? "نشانگر اتصال تنظیم نشده" : "وضعیت اتصال مشخص نیست";
    return (
      <div className={cn("mb-5 flex flex-col gap-3 rounded-[14px] border px-4 py-3.5 sm:flex-row sm:items-center", tone)}>
        {gate.state === "shutdown" ? <ShieldCheck size={19} className="shrink-0" /> : <AlertTriangle size={19} className="shrink-0" />}
        <div className="flex-1 text-[12px] leading-6"><strong className="font-black">{title}.</strong> {gate.message}{!gate.canWrite && <span className="block text-[11px] opacity-80">شاخص ذخیره‌شده فقط‌خواندنی در دسترس است؛ بررسی، خزش، افزودن و حذف قفل‌اند.</span>}</div>
        <button type="button" onClick={checkGate} disabled={gateBusy} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[9px] border border-current/20 bg-white/60 px-3 py-2 text-[11px] font-bold hover:bg-white">{gateBusy ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />}بررسی دوباره</button>
      </div>
    );
  };

  const messages = () => (<>
    {error && <div className="mb-4 flex items-start gap-2 rounded-[12px] border border-[#efcfc5] bg-[#fff3ef] px-4 py-3 text-[12px] leading-6 text-[#a14f3e]"><XCircle size={16} className="mt-1 shrink-0" /><span className="flex-1">{error}</span><button type="button" onClick={() => setError("")} aria-label="بستن"><X size={14} /></button></div>}
    {notice && <div className="mb-4 flex items-start gap-2 rounded-[12px] border border-[#cfe5d2] bg-[#eef8ef] px-4 py-3 text-[12px] leading-6 text-[#34704a]"><CheckCircle2 size={16} className="mt-1 shrink-0" />{notice}</div>}
  </>);

  const jobCard = (status: JobStatus) => {
    const current = status.job;
    const percent = Math.min(100, current.pageLimit ? (current.pagesScanned / current.pageLimit) * 100 : 0);
    return (
      <div className="card-shadow mb-5 rounded-[15px] border border-[#dfe7dc] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-[#edf4e5] text-[#66884e]">{active(current.status) ? <LoaderCircle size={18} className="animate-spin" /> : <ListChecks size={18} />}</span>
            <div><div className="text-[12px] font-black">خزش «{current.query}» — {jobLabel[current.status] || current.status}</div><div className="mt-1 text-[10px] text-[#89958c]">عمق تا {persianNumber(current.depthLimit)} • {persianNumber(current.pagesScanned)} از حداکثر {persianNumber(current.pageLimit)} صفحه • {persianNumber(status.queue.pending || 0)} نشانی در صف</div></div>
          </div>
          <div className="flex gap-2">
            {(current.status === "running" || current.status === "queued") && <button type="button" onClick={() => controlJob(current, "pause")} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[11px] font-bold hover:bg-[#f5f7f3]"><Pause size={12} />توقف موقت</button>}
            {(current.status === "paused" || current.status === "stalled" || current.status === "failed" || (current.status === "done" && !current.complete)) && <button type="button" onClick={() => controlJob(current, "resume")} disabled={!canWrite} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[11px] font-bold hover:bg-[#f5f7f3] disabled:opacity-40"><Play size={12} />ادامه</button>}
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#edf1eb]"><div className={cn("h-full rounded-full bg-[#9cc46d]", active(current.status) && "animate-jostar-pulse")} style={{ width: `${Math.max(3, percent)}%` }} /></div>
        {current.message && <p className="mt-3 text-[11px] leading-6 text-[#5f6f65]">{current.message}</p>}
        {Object.keys(status.skipped || {}).length > 0 && <p className="mt-1 text-[10px] leading-5 text-[#98a39b]">کنارگذاشته‌ها: {Object.entries(status.skipped).slice(0, 4).map(([why, count]) => `${why.slice(0, 50)} (${persianNumber(count)})`).join(" • ")}</p>}
      </div>
    );
  };

  const resultCard = (result: SearchResult) => (
    <article key={result.url} className="card-shadow rounded-[15px] border border-[#e1e8df] bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h3 className="text-[14px] font-black text-[#264333]">{result.title}</h3><Badge status={result.status} /><Flags flags={result.flags} /></div>
          <a href={result.exactUrl} target="_blank" rel="noreferrer" className="ltr mt-1.5 block max-w-full truncate text-[11px] text-[#5f8470] hover:underline" dir="ltr">{result.exactUrl}</a>
        </div>
        <span className="shrink-0 rounded-[8px] bg-[#f5f7f3] px-2 py-1 text-[10px] text-[#7d8a81]">عمق {persianNumber(result.depth)}</span>
      </div>
      <p className="mt-3 text-[12px] leading-7 text-[#56665c]" dir="auto"><Mark text={result.snippet} query={asked} /></p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]">
        {result.section && <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#eef4e8] px-2 py-1 text-[#5d7650]"><Link2 size={11} />بخش <span className="ltr" dir="ltr">#{result.section}</span></span>}
        <span className="rounded-[7px] bg-[#f4f6f3] px-2 py-1 text-[#7d8a81]">یافت‌شده در {result.matchIn === "url" ? "نشانی" : result.matchIn === "title" ? "عنوان" : "متن صفحه"}</span>
        {result.tags.map((tag) => <span key={tag} className="rounded-[7px] bg-[#f3f1fa] px-2 py-1 text-[#6f5e88]">#{tag}</span>)}
      </div>
      {tagPanel === result.url && (
        <div className="mt-3 rounded-[11px] border border-[#efe4c2] bg-[#fffaf0] p-3 text-[11px] text-[#7d6526]">
          <div className="mb-2 font-bold">کدام برچسب نادرست است؟ (دائمی)</div>
          {result.tags.length ? result.tags.map((tag) => (
            <div key={tag} className="mb-1.5 flex flex-wrap items-center gap-2"><span className="font-bold">#{tag}</span>
              <button type="button" onClick={() => override(result.url, "wrong-tag", tag, "url")} className="rounded-[7px] border border-[#e6d7a8] bg-white px-2 py-1 hover:bg-[#fff3d6]">فقط برای این صفحه</button>
              <button type="button" onClick={() => override(result.url, "wrong-tag", tag, "domain")} className="rounded-[7px] border border-[#e6d7a8] bg-white px-2 py-1 hover:bg-[#fff3d6]">برای کل دامنه</button>
            </div>)) : <span>این نتیجه برچسبی ندارد.</span>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#edf0eb] pt-3">
        <a href={result.exactUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#edf4e7] px-3 py-2 text-[11px] font-bold text-[#4e713f] hover:bg-[#e2eed7]"><ExternalLink size={13} />باز کردن</a>
        <button type="button" onClick={() => setTagPanel(tagPanel === result.url ? null : result.url)} disabled={!canWrite} className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[11px] font-bold text-[#8a7235] hover:bg-[#fff7e5] disabled:opacity-40"><Flag size={13} />برچسب نادرست</button>
        <button type="button" onClick={() => override(result.url, "delete")} disabled={!canWrite} className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[11px] font-bold text-[#a2604f] hover:bg-[#fff0ed] disabled:opacity-40"><Trash2 size={13} />حذف</button>
      </div>
    </article>
  );

  const searchView = () => (<>
    <section className="mb-6">
      <div className="mb-3 flex items-center gap-2 text-[11px] font-black text-[#6b8b55]"><span className="h-2 w-2 rounded-full bg-[#8dbb62]" />فقط برای زمان قطعی اینترنت بین‌المللی</div>
      <h1 className="text-[28px] font-black leading-[1.4] text-[#1c3428] sm:text-[34px]">آنچه واقعاً باز می‌شود را <span className="text-[#62834d]">پیدا کن.</span></h1>
      <p className="mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780]">فقط عبارتت را بنویس. ابتدا صفحات ذخیره‌شده، سپس Bertina و منابع اولیه، و بعد لینک‌های درون هر صفحه تا عمق تعیین‌شده خوانده می‌شوند؛ نتیجه نشانی دقیق همان صفحه یا بخش است.</p>
    </section>
    {banner()}
    {messages()}
    <form onSubmit={runSearch} className="search-shadow rounded-[18px] border border-[#dfe7dc] bg-white p-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2">
          <Search size={20} className="shrink-0 text-[#7d9175]" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} dir="auto" autoComplete="off" spellCheck={false} className="input-reset min-w-0 flex-1 bg-transparent py-2 text-[14px] text-[#253b2e] placeholder:text-[#a1aca4]" placeholder="عبارت موردنظر…" aria-label="عبارت جستجو" />
          {query && <button type="button" onClick={() => { setQuery(""); setAnswer(null); setJob(null); setAsked(""); }} className="text-[#9aa69d]" aria-label="پاک کردن"><X size={16} /></button>}
        </div>
        <button type="submit" disabled={searching || !query.trim()} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[13px] bg-[#214f38] px-6 text-[13px] font-black text-white hover:bg-[#173e2b] disabled:opacity-45">
          {searching ? <LoaderCircle size={16} className="animate-spin" /> : <Zap size={16} className="text-[#d7efaa]" />}جستجو<ArrowLeft size={15} />
        </button>
      </div>
    </form>
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[10px] text-[#8a968e]">
      <span>بدون پیشنهاد یا «منظورتان این بود»</span>
      <button type="button" onClick={() => setView("settings")} className="font-bold text-[#6c8661]">عمق {persianNumber(settings.depth)} • حداکثر {persianNumber(settings.pageLimit)} صفحه • هر میزبان هر {persianNumber(settings.rateLimit)} ثانیه</button>
    </div>

    {(answer || job) && (
      <section className="mt-6">
        {job && jobCard(job)}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-[16px] font-black text-[#243b2e]">«{asked}»</h2><p className="mt-1 text-[11px] leading-6 text-[#6f7d75]">{job && !active(job.job.status) ? job.job.message : answer?.message}</p></div>
          {results.length > 0 && !jobActive && <button type="button" onClick={() => runSearch(undefined, true)} disabled={!canWrite || searching} className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#dfe7dc] bg-white px-3 py-2 text-[11px] font-bold text-[#587350] disabled:opacity-40"><FileSearch size={13} />خزش بیشتر برای این عبارت</button>}
        </div>
        {(job?.hiddenUnavailable ?? answer?.hiddenUnavailable ?? 0) > 0 && <p className="mb-3 text-[10px] text-[#98a39b]">{persianNumber(job?.hiddenUnavailable ?? answer?.hiddenUnavailable ?? 0)} صفحه از سایت‌هایی که اکنون فیلترشده یا دسترس‌ناپذیرند نمایش داده نشد.</p>}
        {results.length ? <div className="space-y-3">{results.map(resultCard)}</div> : !jobActive && (
          <div className="rounded-[15px] border border-dashed border-[#d7e1d3] bg-white/60 px-5 py-9 text-center">
            <FileSearch size={26} className="mx-auto text-[#a1b098]" />
            <p className="mx-auto mt-3 max-w-xl text-[12px] leading-7 text-[#61705f]">{job ? job.job.message : answer?.message}</p>
            {!canWrite && <p className="mx-auto mt-2 max-w-xl text-[11px] leading-6 text-[#9a7a3a]">خزش تازه فقط پس از تأیید قطعی بین‌المللی انجام می‌شود؛ اکنون تنها شاخص ذخیره‌شده جستجو شد.</p>}
          </div>
        )}
      </section>
    )}

    <section className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="فعال" value={stats.working} hint="محتوای خود سایت خوانده شده" icon={<Globe2 size={18} />} tone="bg-[#e8f4e8] text-[#4d8a55]" onClick={() => { setSiteStatus("working"); setView("sites"); }} />
      <Stat label="نامشخص" value={stats.unknown} hint="پاسخ داده ولی خوانده نشده" icon={<CircleHelp size={18} />} tone="bg-[#fff4df] text-[#b18a3e]" onClick={() => { setSiteStatus("unknown"); setView("sites"); }} />
      <Stat label="صفحهٔ ذخیره‌شده" value={stats.pages} hint={`${persianNumber(stats.links.toLocaleString("en-US"))} لینک ثبت‌شده`} icon={<FileText size={18} />} tone="bg-[#eaf1f6] text-[#5d8298]" onClick={() => setView("jobs")} />
      <Stat label="بررسی‌نشده" value={stats.unverified} hint="فهرست پیش از قطعی" icon={<Clock3 size={18} />} tone="bg-[#f0f2ef] text-[#7d8981]" onClick={() => { setSiteStatus("unverified"); setView("sites"); }} />
    </section>
  </>);

  const sitesView = () => (<>
    <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><h1 className="text-[25px] font-black text-[#1d3328]">پایگاه سایت‌ها</h1><p className="mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780]">{persianNumber(stats.total.toLocaleString("en-US"))} ورودی؛ همه «بررسی‌نشده» شروع می‌کنند و فقط با خوانده‌شدن واقعی محتوا «فعال» می‌شوند. لینک‌های صفحات تأییدشده خودکار افزوده می‌شوند.</p></div>
      <button type="button" onClick={() => setShowAdd((value) => !value)} className="inline-flex items-center justify-center gap-2 rounded-[11px] bg-[#214f38] px-4 py-3 text-[12px] font-black text-white hover:bg-[#173e2b]"><Plus size={15} />افزودن سایت یا صفحهٔ فهرست</button>
    </div>
    {banner()}
    {messages()}
    {showAdd && (
      <form onSubmit={addSite} className="card-shadow mb-5 rounded-[15px] border border-[#dbe6d5] bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input value={newUrl} onChange={(event) => setNewUrl(event.target.value)} dir="ltr" className="input-reset flex-1 rounded-[10px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-3 text-left text-[12px]" placeholder="https://example.ir/links" aria-label="نشانی" />
          <button type="submit" disabled={!newUrl.trim() || !canWrite} className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#214f38] px-5 py-3 text-[12px] font-black text-white disabled:opacity-40"><Plus size={14} />افزودن و بررسی</button>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-5 text-[#8a968d]"><Info size={13} className="mt-0.5 shrink-0" />صفحه بررسی می‌شود و لینک‌هایش به پایگاه افزوده می‌شوند. فقط محتوای عمومی: بدون ورود، بدون CAPTCHA، بدون حدس‌زدن مسیر.</p>
      </form>
    )}
    <div className="mb-4 flex flex-col gap-3 rounded-[14px] border border-[#e2e8e0] bg-white p-3 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><Search size={15} className="text-[#8b998e]" /><input value={siteQuery} onChange={(event) => setSiteQuery(event.target.value)} dir="auto" className="input-reset min-w-0 flex-1 bg-transparent py-2 text-[12px]" placeholder="جستجو در همهٔ دامنه‌ها و عنوان‌ها…" aria-label="فیلتر سایت‌ها" /></div>
      <div className="scroll-thin flex gap-1 overflow-x-auto">
        {([["all", "همه", stats.total], ["working", "فعال", stats.working], ["unknown", "نامشخص", stats.unknown], ["filtered", "فیلترشده", stats.filtered], ["unreachable", "دسترس‌ناپذیر", stats.unreachable], ["unverified", "بررسی‌نشده", stats.unverified]] as Array<[string, string, number]>).map(([id, label, count]) => (
          <button key={id} type="button" onClick={() => setSiteStatus(id)} className={cn("rounded-[8px] px-3 py-2 text-[11px] font-bold whitespace-nowrap", siteStatus === id ? "bg-[#eaf2e2] text-[#4e7042]" : "text-[#87938a] hover:bg-[#f5f7f3]")}>{label} <span className="opacity-60">{persianNumber(count.toLocaleString("en-US"))}</span></button>
        ))}
      </div>
    </div>
    <label className="mb-4 flex items-center gap-2 text-[11px] text-[#6f7d75]"><input type="checkbox" checked={autoRecheck} onChange={(event) => setAutoRecheck(event.target.checked)} disabled={!canWrite} className="accent-[#6f9656]" />بررسی نوبتی خودکار تا وقتی این صفحه باز است (هر ۱۰ دقیقه ۲۰ سایت: ابتدا دسترس‌ناپذیرها، سپس بررسی‌نشده‌ها)</label>
    <div className="space-y-2.5">
      {sites.map((site) => (
        <div key={site.url} className="card-shadow rounded-[14px] border border-[#e2e8e0] bg-white p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><a href={site.url} target="_blank" rel="noreferrer" className="truncate text-[13px] font-black text-[#2f4a38] hover:text-[#5f8a4c]">{site.title || site.domain}</a><Badge status={site.status} /><Flags flags={site.flags} />{site.manualWorking && <span className="rounded-full bg-[#eaf1f6] px-2 py-1 text-[10px] font-bold text-[#4d7890]">تأیید دستی</span>}</div>
              <div className="ltr mt-1 truncate text-[10px] text-[#8c9890]" dir="ltr">{site.url}</div>
              {site.reason && <div className="mt-1.5 text-[11px] leading-5 text-[#6a786f]">{site.reason}</div>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#98a39b]">
                <span>منبع: <span className="ltr" dir="ltr">{sourceLabel(site.source)}</span></span>
                <span>آخرین بررسی: {formatRelativeTime(site.lastCheckedAt)}</span>
                {site.loadTime != null && <span>زمان بار: {persianNumber(site.loadTime.toFixed(2))} ثانیه</span>}
                {site.nextCheckAt && <span>بررسی بعدی: {formatRelativeTime(site.nextCheckAt)}</span>}
                {site.tags.map((tag) => <span key={tag} className="text-[#7a6894]">#{tag}</span>)}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => checkSite(site.url)} disabled={checking(site) || !canWrite} className="inline-flex items-center gap-1 rounded-[8px] border border-[#dfe7dc] px-2.5 py-2 text-[10px] font-bold text-[#557349] hover:bg-[#f0f5eb] disabled:opacity-45">{checking(site) ? <LoaderCircle size={12} className="animate-spin" /> : <RefreshCw size={12} />}{checking(site) ? "در حال بررسی" : "بررسی اکنون"}</button>
              <button type="button" onClick={() => override(site.url, "manual-working")} disabled={site.manualWorking || !canWrite} className="inline-flex items-center gap-1 rounded-[8px] border border-[#dfe7dc] px-2.5 py-2 text-[10px] font-bold text-[#4d7890] hover:bg-[#eef5f7] disabled:opacity-45"><Check size={12} />فعال است</button>
              <button type="button" onClick={() => toggleHistory(site)} className="inline-flex items-center gap-1 rounded-[8px] border border-[#dfe7dc] px-2.5 py-2 text-[10px] font-bold text-[#6f7d75] hover:bg-[#f5f7f3]"><History size={12} />تاریخچه<ChevronDown size={11} className={cn("transition", openHistory === site.url && "rotate-180")} /></button>
              <button type="button" onClick={() => override(site.url, "delete")} disabled={!canWrite} className="rounded-[8px] border border-[#f0dcd6] p-2 text-[#b06a5b] hover:bg-[#fff0ed] disabled:opacity-45" title="حذف دائمی" aria-label="حذف دائمی"><Trash2 size={12} /></button>
            </div>
          </div>
          {openHistory === site.url && (
            <div className="scroll-thin mt-3 overflow-x-auto rounded-[10px] bg-[#f8faf6] p-3">
              {!history[site.url] ? <div className="text-[11px] text-[#8c9890]">در حال خواندن…</div> : history[site.url].length === 0 ? <div className="text-[11px] text-[#8c9890]">هنوز بررسی‌ای ثبت نشده است.</div> : (
                <table className="w-full min-w-[640px] text-right text-[10px]"><thead className="text-[#8c9890]"><tr><th className="pb-2 font-bold">زمان</th><th className="pb-2 font-bold">نشانی آزموده</th><th className="pb-2 font-bold">نتیجه</th><th className="pb-2 font-bold">دلیل</th><th className="pb-2 font-bold">زمان بار</th><th className="pb-2 font-bold">DNS / ابزار</th></tr></thead>
                  <tbody>{history[site.url].map((row, index) => <tr key={index} className="border-t border-[#e9eee6] align-top"><td className="py-1.5 whitespace-nowrap">{formatRelativeTime(row.created_at)}</td><td className="ltr max-w-[190px] truncate py-1.5" dir="ltr">{row.attempted_url}</td><td className="py-1.5 whitespace-nowrap">{statusLabels[row.status as SiteStatus] || row.status}{row.http_status ? ` (${row.http_status})` : ""}</td><td className="max-w-[230px] py-1.5 leading-5">{row.reason}</td><td className="py-1.5 whitespace-nowrap">{row.load_time != null ? `${row.load_time.toFixed(2)}s` : "—"}</td><td className="ltr py-1.5" dir="ltr">{row.resolver || "—"}<br />{row.transport}</td></tr>)}</tbody></table>
              )}
            </div>
          )}
        </div>
      ))}
      {sites.length === 0 && <div className="rounded-[14px] border border-dashed border-[#d7e1d3] px-5 py-12 text-center text-[12px] text-[#7c8a80]">ورودی‌ای با این فیلتر نیست.</div>}
    </div>
    <div className="mt-4 flex items-center justify-between text-[11px] text-[#8c9890]">
      <span>{persianNumber(sites.length)} از {persianNumber(siteTotal.toLocaleString("en-US"))} • {persianNumber(stats.deleted)} حذف دائمی</span>
      {sites.length < siteTotal && <button type="button" onClick={() => loadSites(sites.length)} className="rounded-[9px] border border-[#dfe7dc] bg-white px-4 py-2 font-bold text-[#587350]">نمایش بیشتر</button>}
    </div>
  </>);

  const jobsView = () => (<>
    <h1 className="text-[25px] font-black text-[#1d3328]">خزش‌ها</h1>
    <p className="mb-5 mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780]">هر خزش در پس‌زمینه اجرا می‌شود، صف و صفحات دیده‌شده‌اش روی دیسک می‌ماند و می‌توان آن را متوقف کرد و بعداً ادامه داد. هر نشانی در هر خزش فقط یک بار خوانده می‌شود و robots.txt رعایت می‌شود.</p>
    {banner()}
    {messages()}
    {job && jobCard(job)}
    <Panel title="خزش‌های اخیر" hint="وضعیت از شاخص محلی خوانده می‌شود">
      {dash.jobs.length ? <div className="divide-y divide-[#edf0eb]">{dash.jobs.map((item) => (
        <div key={item.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1"><div className="text-[12px] font-black">«{item.query}» <span className="mr-2 rounded-full bg-[#f0f4ec] px-2 py-0.5 text-[10px] font-bold text-[#6c825e]">{jobLabel[item.status] || item.status}</span></div><div className="mt-1 text-[10px] leading-5 text-[#8c9890]">{persianNumber(item.pagesScanned)} صفحه اسکن • {persianNumber(item.foundCount)} صفحهٔ دارای عبارت • عمق {persianNumber(item.depthLimit)} • {formatRelativeTime(item.updatedAt)}</div>{item.message && <div className="mt-1 text-[11px] leading-5 text-[#5f6f65]">{item.message}</div>}</div>
          <div className="flex gap-2">
            <button type="button" onClick={async () => { const out = await api<JobStatus>(`job?id=${item.id}`); if (out.ok !== false && out.job) { setJob(out); setAsked(item.query); setQuery(item.query); setView("search"); } }} className="rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[10px] font-bold">نتایج</button>
            {(item.status === "running" || item.status === "queued") && <button type="button" onClick={() => controlJob(item, "pause")} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[10px] font-bold"><Pause size={11} />توقف</button>}
            {(item.status === "paused" || item.status === "stalled" || item.status === "failed" || (item.status === "done" && !item.complete)) && <button type="button" onClick={() => controlJob(item, "resume")} disabled={!canWrite} className="inline-flex items-center gap-1 rounded-[8px] border border-[#e2e8df] px-3 py-2 text-[10px] font-bold disabled:opacity-40"><Play size={11} />ادامه</button>}
          </div>
        </div>))}</div> : <div className="px-6 py-14 text-center text-[12px] leading-7 text-[#7c8a80]">هنوز خزشی انجام نشده است. پس از تأیید قطعی، با اولین جستجو اینجا پر می‌شود.</div>}
    </Panel>
  </>);

  const row = (label: string, value: ReactNode, good?: boolean) => (
    <div className="flex items-start justify-between gap-3 border-b border-[#f0f2ee] py-2.5 text-[11px] last:border-0"><span className="text-[#6f7d75]">{label}</span><span className={cn("text-left font-bold", good === undefined ? "text-[#445a4b]" : good ? "text-[#3f7d4c]" : "text-[#a8662f]")}>{value}</span></div>
  );

  const reportView = () => (<>
    <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><h1 className="text-[25px] font-black text-[#1d3328]">گزارش و آزمون‌ها</h1><p className="mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780]">وضعیت واقعی ابزارها، هر اتصال خروجی ثبت‌شده و محدودیت‌هایی که باید بدانید. چیزی که آزموده نشده، آزموده‌نشده نوشته شده است.</p></div>
      <button type="button" onClick={loadReport} disabled={reportBusy} className="inline-flex items-center gap-2 rounded-[10px] border border-[#dfe7dc] bg-white px-4 py-2.5 text-[11px] font-bold text-[#587350]">{reportBusy ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />}به‌روزرسانی</button>
    </div>
    {banner()}
    {messages()}
    {!report ? <div className="flex items-center gap-2 text-[12px] text-[#7c8a80]"><LoaderCircle size={15} className="animate-spin" />در حال خواندن گزارش…</div> : (
      <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="آزمون‌های پذیرش" hint={report.acceptance ? `اجرا: ${formatRelativeTime(report.acceptance.generatedAt)} • فقط روی mockهای loopback` : "گزارش آزمون پیدا نشد"}>
            <div className="px-5 py-2">
              {report.acceptance ? (<>
                {row("شش آزمون الزامی — با httpx / dnsx / katana بسته", tally(report.acceptance.required), report.acceptance.required.passed === report.acceptance.required.total)}
                {row("شش آزمون الزامی — مسیر جایگزین بدون ابزارها", tally(report.acceptance.requiredFallback), report.acceptance.requiredFallback.passed === report.acceptance.requiredFallback.total)}
                {row("آزمون‌های ایمنی افزوده (دروازه، حذف دائمی، توقف/ادامه…)", `${tally(report.acceptance.additional)} + ${tally(report.acceptance.additionalFallback)}`, report.acceptance.ok)}
                {row("اتصال‌های ثبت‌شده در آزمون", persianNumber(report.acceptance.outgoing.total))}
                {row("مقصد غیر loopback در آزمون", persianNumber(report.acceptance.outgoing.nonLoopbackTargets.length), report.acceptance.outgoing.nonLoopbackTargets.length === 0)}
                {row("ردیف آزمایشی در پایگاه واقعی", persianNumber(report.acceptance.realDatabase.mockRows), report.acceptance.realDatabase.mockRows === 0)}
                <details className="py-2 text-[11px] text-[#6f7d75]"><summary className="cursor-pointer font-bold">فهرست آزمون‌ها</summary><ul className="mt-2 space-y-1">{report.acceptance.tests.map((test, index) => <li key={index} className="ltr flex justify-between gap-2" dir="ltr"><span>{test.name} [{test.mode}]</span><span className={test.outcome === "pass" ? "text-[#3f7d4c]" : "text-[#b0503c]"}>{test.outcome}</span></li>)}</ul></details>
              </>) : <p className="py-3 text-[11px] text-[#a8662f]">python3 engine/test_acceptance.py را اجرا کنید.</p>}
            </div>
          </Panel>
          <Panel title="ابزارهای این دستگاه" hint="از خود موتور خوانده شده، نه متن ثابت">
            <div className="px-5 py-2">
              {Object.entries(report.tools).map(([name, present]) => row(`ProjectDiscovery ${name}`, present ? "در بسته، قابل اجرا" : "غایب — مسیر جایگزین", present))}
              {Object.entries(report.python).map(([name, present]) => row(name, present ? "نصب‌شده از wheelhouse" : "غایب", present))}
              {row("نمایهٔ متنی", `SQLite FTS5 (${report.fts})`)}
              {row("برچسب‌گذار", <span className="ltr" dir="ltr">{report.tagger.mode}</span>)}
              {row("اندازهٔ واژه‌نامه", `${persianNumber(report.tagger.terms)} مدخل (هنوز «بسیار بزرگ» نیست)`, false)}
              {row("مرورگر headless", report.browser.bundled ? (report.browser.runnable ? "در بسته و قابل اجرا" : `در بسته ولی روی این دستگاه اجرا نمی‌شود (${persianNumber(report.browser.missingLibraries?.length || 0)} کتابخانهٔ سیستمی نیست)`) : "در بسته نیست", report.browser.runnable)}
            </div>
          </Panel>
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="DNS و دروازهٔ قطعی" hint="resolver در هر ابزار صریح داده می‌شود؛ resolver سیستم‌عامل هرگز پنهانی استفاده نمی‌شود">
            <div className="px-5 py-2">
              {row("resolverهای مورداستفاده", <span className="ltr" dir="ltr">{report.resolvers.use.join(", ") || "—"}</span>, report.resolvers.use.length > 0)}
              {row("resolver خارجیِ کنارگذاشته", <span className="ltr" dir="ltr">{report.resolvers.skipped_foreign.join(", ") || "—"}</span>)}
              {row("نشانگرهای خارجی (دست‌دهی TLS با اعتبارسنجی گواهی؛ بدون DNS و بدون درخواست HTTP)", <span className="ltr" dir="ltr">{report.canaries.join(", ") || "—"}</span>)}
              {row("کنترل‌های داخلی", <span className="ltr" dir="ltr">{report.domesticControls.join(", ")}</span>)}
              {row("اثر انگشت‌های فیلترینگ", <span className="ltr" dir="ltr">{report.fingerprints.join(", ")}</span>)}
              {gate && gate.probes.map((probe) => row(`${probe.kind === "canary" ? "نشانگر خارجی" : probe.kind === "guard" ? "نگهبان واسطه (TEST-NET)" : "کنترل داخلی"} ${probe.target.replace("tcp://", "")}`, <span className="ltr" dir="ltr">{probe.detail} · {probe.ms}ms</span>, probe.kind === "control" ? probe.ok : !probe.ok))}
            </div>
          </Panel>
          <div className="rounded-[16px] border border-[#ecdfba] bg-[#fff9e9] p-5">
            <h2 className="flex items-center gap-2 text-[13px] font-black text-[#87651f]"><AlertTriangle size={16} />محدودیت‌ها</h2>
            <ul className="mt-3 space-y-2 text-[11px] leading-6 text-[#86692c]">
              {[
                "تشخیص قطعی با دست‌دهی TLS به سه نشانگر خارجی (ویکی‌مدیا و Internet Archive) است؛ این تنها اتصال عمدی به خارج است. اگر هر سه هم‌زمان از کار بیفتند یا در حالت عادی از ایران مسدود باشند، قطعی به‌اشتباه تأیید می‌شود.",
                "صفحهٔ فیلترینگ با اثر انگشت‌های شناخته‌شده (iframe به 10.10.34.x، پاسخ DNS در همان بازه، peyvandha.ir) تشخیص داده می‌شود؛ قالب ناشناختهٔ تازه ممکن است «فعال» دیده شود.",
                "مرحلهٔ مرورگر headless نوشته و بسته‌بندی شده ولی در محیط ساخت اجرا نشد و آزمون نشده است.",
                "search.bertina.ir از محیط ساخت در دسترس نبود؛ خواندن نتایج آن با استخراج عمومی لینک است و روی سایت واقعی آزمون نشده.",
                "هیچ سایت واقعی‌ای هنوز بررسی نشده است؛ رفتار ابزارها فقط روی mockهای محلی دیده شده.",
                "فهرست اولیه فهرست مجاز و صف بررسی است؛ هر جستجو همهٔ آن را نمی‌خزد، فقط Bertina، سایت‌های هم‌نام با عبارت، منابع/آینه‌ها و سایت‌های فعال را.",
                "فقط IPv4 (رکورد A) بررسی می‌شود. فایل geosite.dat (Chocolate4U) در بسته هست ولی وارد نشده است.",
              ].map((item, index) => <li key={index} className="flex gap-2"><span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-[#b18a3e]" />{item}</li>)}
            </ul>
          </div>
        </div>
        <Panel title="اتصال‌های خروجی" hint={`${persianNumber(report.outgoingTotal)} مورد ثبت شده؛ ${persianNumber(report.outgoing.length)} مورد آخر`}>
          {report.outgoing.length ? (
            <div className="scroll-thin max-h-[420px] overflow-auto"><table className="w-full min-w-[720px] text-right text-[10px]"><thead className="sticky top-0 bg-[#fafbf9] text-[#8a968d]"><tr><th className="px-4 py-2.5 font-bold">زمان</th><th className="px-4 py-2.5 font-bold">نوع</th><th className="px-4 py-2.5 font-bold">مقصد</th><th className="px-4 py-2.5 font-bold">resolver</th><th className="px-4 py-2.5 font-bold">نتیجه</th><th className="px-4 py-2.5 font-bold">ابزار / جزئیات</th></tr></thead>
              <tbody className="divide-y divide-[#f0f2ee]">{report.outgoing.map((item) => <tr key={item.id}><td className="px-4 py-2 whitespace-nowrap">{formatRelativeTime(item.created_at)}</td><td className="ltr px-4 py-2" dir="ltr">{item.kind}</td><td className="ltr max-w-[260px] truncate px-4 py-2" dir="ltr">{item.target}</td><td className="ltr px-4 py-2" dir="ltr">{item.resolver || "—"}</td><td className="ltr max-w-[170px] truncate px-4 py-2" dir="ltr">{item.outcome}</td><td className="ltr max-w-[200px] truncate px-4 py-2" dir="ltr">{item.detail}</td></tr>)}</tbody></table></div>
          ) : <div className="px-5 py-10 text-center text-[12px] text-[#7c8a80]">هنوز اتصالی ثبت نشده است.</div>}
        </Panel>
        {report.overrides.length > 0 && <Panel title="تصمیم‌های دائمی شما"><div className="px-5 py-2">{report.overrides.map((item, index) => row(`${item.action === "delete" ? "حذف" : item.action === "wrong-tag" ? `برچسب نادرست #${item.tag}` : "تأیید دستی"}`, <span className="ltr" dir="ltr">{item.domain || item.url}</span>))}</div></Panel>}
      </div>
    )}
  </>);

  const field = (key: keyof Settings, label: string, hint: string, step = 1) => (
    <label className="block text-[11px] font-bold text-[#5f6f65]">{label}
      <input type="number" step={step} value={settings[key]} onChange={(event) => setSettings((previous) => ({ ...previous, [key]: Number(event.target.value) }))} className="input-reset mt-2 w-full rounded-[9px] border border-[#dfe7dc] bg-[#fafbf9] px-3 py-2.5 text-[12px] font-normal" />
      <span className="mt-1 block text-[10px] font-normal leading-5 text-[#98a39b]">{hint}</span>
    </label>
  );

  const settingsView = () => (<>
    <h1 className="text-[25px] font-black text-[#1d3328]">تنظیمات</h1>
    <p className="mb-5 mt-2 max-w-2xl text-[12px] leading-6 text-[#7a8780]">فقط روی همین دستگاه ذخیره می‌شود. چیزهایی که قاعدهٔ سخت‌اند کلید ندارند.</p>
    {messages()}
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={saveSettings} className="card-shadow rounded-[16px] border border-[#e1e8df] bg-white p-5">
        <h2 className="text-[13px] font-black">خزش و بررسی</h2>
        <div className="mt-4 grid grid-cols-2 gap-4">
          {field("depth", "حداکثر عمق لینک", "۰ تا ۱۲")}
          {field("pageLimit", "سقف صفحه در هر خزش", "۱ تا ۵۰۰۰")}
          {field("resultLimit", "توقف پس از این تعداد نتیجه", "۱ تا ۵۰۰")}
          {field("rateLimit", "فاصلهٔ درخواست‌ها به هر میزبان (ثانیه)", "حداقل ۰٫۲؛ Crawl-delay سایت اگر بیشتر باشد رعایت می‌شود", 0.1)}
          {field("timeout", "مهلت هر درخواست (ثانیه)", "برای سایت‌های کند زیاد بگذارید")}
          {field("retries", "تلاش مجدد پس از خطای اتصال", "۰ تا ۵")}
        </div>
        <button type="submit" className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-[#214f38] px-5 py-3 text-[12px] font-black text-white"><Save size={14} />ذخیره</button>
      </form>
      <div className="card-shadow rounded-[16px] border border-[#e1e8df] bg-white p-5">
        <h2 className="text-[13px] font-black">قاعده‌های سخت (بدون کلید)</h2>
        <div className="mt-3">
          {[["حالت عادی یا آزمایشی", "وجود ندارد"], ["Google و سرویس‌های آن", "هرگز تماس گرفته نمی‌شود"], ["DNS عمومی خارجی", "حتی اگر resolver سیستم باشد کنار گذاشته می‌شود"], ["CDN، فونت و API خارجی در خود برنامه", "ندارد"], ["بررسی به‌روزرسانی ابزارها", "خاموش (-duc)"], ["حل CAPTCHA، ورود، دورزدن ضدربات", "انجام نمی‌شود"], ["حدس‌زدن نام یا مسیر", "انجام نمی‌شود"], ["اجرای فایل دانلودشده", "فایل‌های دودویی اصلاً دانلود نمی‌شوند"]].map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 border-b border-[#f0f2ee] py-2.5 text-[11px] last:border-0"><span className="text-[#6f7d75]">{label}</span><span className="inline-flex items-center gap-1 text-left font-bold text-[#8a6a4a]"><LockKeyhole size={11} />{value}</span></div>
          ))}
        </div>
        <p className="mt-4 rounded-[10px] bg-[#f4f7f1] p-3 text-[10px] leading-5 text-[#6f7d75]">resolverها، نشانگرهای خارجی و کنترل‌های داخلی با متغیرهای محیطی <span className="ltr" dir="ltr">DOMESTIC_DNS_RESOLVERS</span>، <span className="ltr" dir="ltr">INTERNATIONAL_CANARIES</span> و <span className="ltr" dir="ltr">DOMESTIC_CONTROLS</span> تغییر می‌کنند؛ مقدار فعلی در «گزارش و آزمون‌ها» دیده می‌شود.</p>
      </div>
    </div>
  </>);

  return (
    <div className="min-h-screen lg:flex" dir="rtl">
      {menu && <button type="button" aria-label="بستن منو" onClick={() => setMenu(false)} className="fixed inset-0 z-40 bg-[#0d1d17]/45 lg:hidden" />}
      <aside className={cn("sidebar-glow fixed inset-y-0 right-0 z-50 flex w-[250px] shrink-0 flex-col px-5 py-6 transition-transform duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", menu ? "translate-x-0" : "translate-x-full")}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-[13px] bg-[#d7efaa] text-[#173b2a]"><Search size={20} strokeWidth={2.6} /></div>
            <div><div className="text-[23px] font-black leading-none text-white">جُستار</div><div className="mt-1.5 text-[10px] text-[#a7c0b1]">جستجوی داخلیِ زمان قطعی</div></div>
          </div>
          <button type="button" onClick={() => setMenu(false)} className="text-[#a7c0b1] lg:hidden" aria-label="بستن"><X size={19} /></button>
        </div>
        <nav className="mt-8 space-y-1.5">
          {nav.map((item) => { const Icon = item.icon; const on = view === item.id; return (
            <button key={item.id} type="button" onClick={() => go(item.id)} className={cn("flex w-full items-center gap-3 rounded-[11px] px-3.5 py-3 text-right text-[12px] font-bold transition", on ? "bg-white/[.12] text-[#e2f2c8]" : "text-[#a7c0b1] hover:bg-white/[.06] hover:text-white")}><Icon size={17} className={on ? "text-[#d7efaa]" : "text-[#789b88]"} />{item.label}{item.id === "jobs" && dash.jobs.some((j) => active(j.status)) && <span className="mr-auto h-2 w-2 rounded-full bg-[#d7efaa] animate-jostar-pulse" />}</button>
          ); })}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="rounded-[13px] border border-white/10 bg-white/[.055] p-3.5">
            <div className={cn("flex items-center gap-2 text-[11px] font-black", canWrite ? "text-[#d7efaa]" : "text-[#f0d79a]")}>{canWrite ? <ShieldCheck size={15} /> : <LockKeyhole size={15} />}{!gate ? "در حال بررسی اتصال" : canWrite ? "قطعی تأیید شد" : gate.state === "international" ? "اینترنت بین‌المللی وصل است" : "اتصال نامشخص"}</div>
            <p className="mt-2 text-[10px] leading-5 text-[#8eae9b]">{canWrite ? "بررسی و خزش فعال است." : "چیزی ثبت نمی‌شود؛ فقط خواندن شاخص."}</p>
          </div>
          <div className="flex items-center gap-3 border-t border-white/10 px-1 pt-3"><span className="grid h-8 w-8 place-items-center rounded-[10px] bg-white/[.08] text-[#a7c0b1]"><Laptop size={15} /></span><div className="min-w-0"><div className="ltr truncate text-[11px] font-bold text-[#c2d4c7]" dir="ltr">{host || "…"}</div><div className="mt-0.5 text-[9px] text-[#76988a]">داده فقط روی همین دستگاه</div></div></div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[66px] items-center justify-between gap-3 border-b border-[#e2e8e0] bg-[#f4f6f2]/95 px-5 backdrop-blur-md lg:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setMenu(true)} className="grid h-9 w-9 place-items-center rounded-[9px] border border-[#dfe7dc] bg-white text-[#60745f] lg:hidden" aria-label="منو"><Menu size={18} /></button>
            <div className="flex items-center gap-2 text-[12px] font-black text-[#2b4132]"><ChevronLeft size={13} className="text-[#9aa59d]" />{nav.find((item) => item.id === view)?.label}</div>
          </div>
          <button type="button" onClick={checkGate} disabled={gateBusy} className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-bold", canWrite ? "border-[#cfe5d2] bg-[#edf7ee] text-[#3c7a4d]" : "border-[#ead9ad] bg-[#fff9e9] text-[#8f6c22]")}>
            {gateBusy ? <LoaderCircle size={13} className="animate-spin" /> : <Activity size={13} />}{!gate ? "بررسی اتصال…" : canWrite ? "حالت قطعی: فعال" : "قفل: چیزی ثبت نمی‌شود"}
          </button>
        </header>
        <main className="mx-auto max-w-[1280px] px-5 py-7 lg:px-9 lg:py-8">
          {view === "search" && searchView()}
          {view === "sites" && sitesView()}
          {view === "jobs" && jobsView()}
          {view === "report" && reportView()}
          {view === "settings" && settingsView()}
          <footer className="mt-10 border-t border-[#e1e7df] pt-5 text-center text-[10px] text-[#9aa59d]">جُستار • فقط محتوای عمومی • بدون سرویس خارجی</footer>
        </main>
      </div>
    </div>
  );
}
