"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertOctagon,
  BookOpenCheck,
  CheckCircle,
  Compass,
  Database,
  ExternalLink,
  FlaskConical,
  Hash,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import {
  CrawlJobState,
  EngineStatusResponse,
  getStatusMeta,
  SearchPayload,
  toFaNum,
} from "@/lib/types";
import { AcceptanceTestPanel } from "./AcceptanceTestPanel";
import { NetworkAndAuditPanel } from "./NetworkAndAuditPanel";
import { ReuseAndBundleView } from "./ReuseAndBundleView";
import { SitesManagerPanel } from "./SitesManagerPanel";

type ActiveTab = "search" | "sites" | "acceptance" | "network" | "reuse";

interface Props {
  initialStatus: EngineStatusResponse;
}

export function IntranetSearchApp({ initialStatus }: Props) {
  const [statusData, setStatusData] =
    useState<EngineStatusResponse>(initialStatus);
  const [activeTab, setActiveTab] = useState<ActiveTab>("search");
  const [refreshingNet, setRefreshingNet] = useState(false);

  // Pure search input state (strictly NO suggestions, NO did-you-mean)
  const [query, setQuery] = useState("");
  const [activeTagFilter, setActiveTagFilter] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchPayload | null>(null);

  // Configurable deep crawl state + Pause/Resume
  const [maxDepth, setMaxDepth] = useState(4);
  const [maxPages, setMaxPages] = useState(30);
  const [stopOnFirstExact, setStopOnFirstExact] = useState(false);
  const [crawlJob, setCrawlJob] = useState<CrawlJobState | null>(null);
  const [crawlStepping, setCrawlStepping] = useState(false);
  const crawlLoopRef = useRef<boolean>(false);

  // Global toast / feedback banner
  const [bannerNotice, setBannerNotice] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // Wrong-tag inline modal prompt for a card when user clicks "تگ اشتباه" button
  const [wrongTagModal, setWrongTagModal] = useState<{
    url: string;
    tags: string[];
  } | null>(null);

  const showNotice = useCallback((text: string, isError = false) => {
    setBannerNotice({ text, isError });
  }, []);

  const refreshStatus = useCallback(async () => {
    setRefreshingNet(true);
    try {
      const resp = await fetch("/api/engine?action=status", {
        cache: "no-store",
      });
      const data = (await resp.json()) as EngineStatusResponse;
      if (data.ok) {
        setStatusData(data);
      }
    } finally {
      setRefreshingNet(false);
    }
  }, []);

  const executeInstantSearch = useCallback(
    async (termOverride?: string, tagOverride?: string) => {
      const q = termOverride !== undefined ? termOverride : query;
      const tf = tagOverride !== undefined ? tagOverride : activeTagFilter;
      setSearching(true);
      try {
        const qs = new URLSearchParams({
          action: "search",
          q,
          tag: tf,
        });
        const resp = await fetch(`/api/engine?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = (await resp.json()) as {
          ok: boolean;
          search?: SearchPayload;
          network?: EngineStatusResponse["network"];
        };
        if (data.ok && data.search) {
          setSearchResult(data.search);
          if (data.network) {
            setStatusData((prev) => ({ ...prev, network: data.network! }));
          }
        }
      } finally {
        setSearching(false);
      }
    },
    [query, activeTagFilter],
  );

  // Step loop while `crawlJob.status === "running"`
  useEffect(() => {
    if (!crawlJob || crawlJob.status !== "running" || crawlLoopRef.current) {
      return;
    }
    let cancelled = false;
    crawlLoopRef.current = true;

    async function stepLoop(jobId: string) {
      setCrawlStepping(true);
      try {
        const resp = await fetch("/api/engine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "crawl-step",
            job_id: jobId,
            step_budget: 3,
          }),
        });
        const data = (await resp.json()) as {
          ok: boolean;
          job?: CrawlJobState;
          error_fa?: string;
        };
        if (!cancelled) {
          if (data.ok && data.job) {
            setCrawlJob(data.job);
            setSearchResult(data.job.search_snapshot);
            await refreshStatus();
          } else if (data.error_fa) {
            showNotice(data.error_fa, true);
            setCrawlJob((prev) =>
              prev ? { ...prev, status: "paused" } : null,
            );
          }
        }
      } finally {
        crawlLoopRef.current = false;
        setCrawlStepping(false);
      }
    }

    const timer = setTimeout(() => {
      void stepLoop(crawlJob.id);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [crawlJob, refreshStatus, showNotice]);

  async function handleStartDeepCrawl() {
    if (!query.trim()) {
      showNotice("لطفاً ابتدا واژهٔ مورد جستجو را وارد کنید.", true);
      return;
    }
    setSearching(true);
    try {
      // First run instant FTS5 lookup
      await executeInstantSearch(query, activeTagFilter);

      // Then start deep crawl (guarded by Shutdown Guard!)
      const resp = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "crawl-start",
          query: query.trim(),
          max_depth: maxDepth,
          max_pages: maxPages,
          stop_on_first_exact: stopOnFirstExact,
          step_budget: 3,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        job?: CrawlJobState;
        error_fa?: string;
        network?: EngineStatusResponse["network"];
      };
      if (data.network) {
        setStatusData((prev) => ({ ...prev, network: data.network! }));
      }
      if (data.ok && data.job) {
        setCrawlJob(data.job);
        setSearchResult(data.job.search_snapshot);
        await refreshStatus();
      } else {
        showNotice(
          data.error_fa ||
            "شروع خزش توسط قفل قطعی بین‌الملل متوقف شد؛ هیچ داده‌ای ثبت نگردید.",
          true,
        );
      }
    } finally {
      setSearching(false);
    }
  }

  async function handleCrawlPauseResume(targetStatus: "paused" | "running") {
    if (!crawlJob) return;
    const resp = await fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "crawl-control",
        job_id: crawlJob.id,
        status: targetStatus,
      }),
    });
    const data = (await resp.json()) as {
      ok: boolean;
      job?: CrawlJobState;
      error_fa?: string;
    };
    if (data.ok && data.job) {
      setCrawlJob(data.job);
    } else if (data.error_fa) {
      showNotice(data.error_fa, true);
    }
  }

  async function handleApplyOverride(
    overrideType: "delete" | "wrong_tag" | "mark_working",
    targetUrl: string,
    scopeType: "url" | "domain" = "domain",
    tagValue = "",
  ) {
    const resp = await fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "override",
        override_type: overrideType,
        url: targetUrl,
        scope_type: scopeType,
        tag_value: tagValue,
      }),
    });
    const data = (await resp.json()) as { ok: boolean; error_fa?: string };
    if (data.ok) {
      showNotice(
        overrideType === "delete"
          ? "سایت برای همیشه حذف شد و دیگر در هیچ نتیجه‌ای بازنخواهد گشت."
          : overrideType === "wrong_tag"
            ? `تگ #${tagValue} برای همیشه از این آدرس/دامنه حذف شد.`
            : "سایت با اولویت دستی به‌عنوان «فعال» علامت‌گذاری شد.",
        false,
      );
      setWrongTagModal(null);
      await executeInstantSearch();
      await refreshStatus();
    } else {
      showNotice(data.error_fa || "ثبت بازنویسی مسدود است.", true);
    }
  }

  async function handleVerifySiteInline(url: string) {
    showNotice(`در حال بررسی آدرس ${url}...`, false);
    const resp = await fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify-now", url }),
    });
    const data = (await resp.json()) as {
      ok: boolean;
      result?: { status: string; reason: string };
      error_fa?: string;
    };
    if (data.ok && data.result) {
      showNotice(
        `وضعیت ${url}: ${data.result.status} — ${data.result.reason}`,
        false,
      );
      await executeInstantSearch();
      await refreshStatus();
    } else {
      showNotice(data.error_fa || "بررسی زنده مسدود است.", true);
    }
  }

  const net = statusData.network;
  const stats = statusData.stats;

  return (
    <div className="min-h-screen pb-16">
      {/* 1. SHUTDOWN-ONLY NETWORK GUARD TOP BANNER */}
      {net.international_connected ? (
        <div className="border-b border-rose-500/50 bg-gradient-to-l from-rose-950/95 via-rose-950/85 to-slate-950 px-4 py-3.5 shadow-lg">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-rose-100">
                  هشدار وضعیت شبکه: اتصال اینترنت بین‌الملل شناسایی شد — هیچ داده‌ای در پایگاه‌دادهٔ اصلی ثبت نمی‌شود!
                </div>
                <p className="text-xs leading-6 text-rose-200/90">
                  این سامانه هیچ حالت عادی یا آزمایشی ندارد و منحصراً برای زمان قطعی بین‌الملل (اینترانت ملی روی Ubuntu) طراحی شده است.{" "}
                  {net.reachable_sentinels.length > 0 && (
                    <span>
                      پاسخ دریافتی از نقطهٔ مرجع غیروابسته به گوگل:{" "}
                      <code className="ltr-mono rounded bg-rose-900/60 px-1.5 py-0.5 text-[11px] text-rose-100">
                        {net.reachable_sentinels.join(", ")}
                      </code>
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("acceptance")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                اجرای آزمون پذیرش ایزوله (127.0.0.1)
              </button>
              <button
                type="button"
                onClick={refreshStatus}
                disabled={refreshingNet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-900/50 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-800/60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingNet ? "animate-spin" : ""}`}
                />
                بررسی مجدد قطعی
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="border-b border-emerald-500/40 bg-emerald-950/60 px-4 py-2.5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-200">
              <WifiOff className="h-4 w-4 text-emerald-400" />
              <strong>حالت عملیاتی قطعی بین‌الملل تایید شد:</strong>
              <span>
                پرتال محلی آمادهٔ راستی‌آزمایی، خزش عمیق، برچسب‌زنی و ذخیره در SQLite FTS5 است.
              </span>
            </div>
            <button
              type="button"
              onClick={refreshStatus}
              disabled={refreshingNet}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-900/40 px-2.5 py-1 text-emerald-200 hover:bg-emerald-900/70"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshingNet ? "animate-spin" : ""}`}
              />
              بازسنجی وضعیت شبکه
            </button>
          </div>
        </div>
      )}

      {/* 2. HEADER & TELEMETRY COUNTERS */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
                  <Compass className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-white">
                    موتور جستجوی اینترانت ویژهٔ قطعی بین‌الملل
                  </h1>
                  <p className="text-xs text-slate-400">
                    محلی روی Ubuntu (HP ZBook 15 G3) • بدون گوگل، بدون DNS یا فونت خارجی • مبتنی بر{" "}
                    <span className="ltr-mono text-slate-300">
                      SQLite FTS5 + pyahocorasick + httpx + dnsx + katana + Chromium
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                {
                  label: "کل سایت‌های مخزن",
                  value: toFaNum(stats.total_sites),
                  color: "text-sky-300",
                },
                {
                  label: "فعال / نامشخص",
                  value: `${toFaNum(stats.sites_by_status.working || 0)} / ${toFaNum(
                    stats.sites_by_status.unknown || 0,
                  )}`,
                  color: "text-emerald-300",
                },
                {
                  label: "بررسی‌نشده",
                  value: toFaNum(stats.sites_by_status.unverified || 0),
                  color: "text-amber-300",
                },
                {
                  label: "صفحات نمایه‌شده",
                  value: toFaNum(stats.total_pages),
                  color: "text-purple-300",
                },
                {
                  label: "تگ‌های استخراجی",
                  value: toFaNum(stats.total_tags),
                  color: "text-teal-300",
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-center"
                >
                  <div className={`text-sm font-bold ${kpi.color}`}>
                    {kpi.value}
                  </div>
                  <div className="text-[11px] text-slate-400">{kpi.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="mt-5 flex flex-wrap gap-2">
            {[
              { id: "search", label: "جستجوی عمیق و برچسب‌زنی", icon: Search },
              {
                id: "sites",
                label: `پایگاه‌دادهٔ سایت‌ها (${toFaNum(stats.total_sites)})`,
                icon: Database,
              },
              {
                id: "acceptance",
                label: "آزمون‌های پذیرش محلی",
                icon: FlaskConical,
              },
              {
                id: "network",
                label: "DNS داخلی، بازنویسی‌ها و اتصالات",
                icon: Activity,
              },
              {
                id: "reuse",
                label: "ابزارهای بازاستفاده‌شده و بستهٔ آفلاین",
                icon: BookOpenCheck,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as ActiveTab)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/50"
                      : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-7xl px-4 pt-6">
        {bannerNotice && (
          <div
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              bannerNotice.isError
                ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerNotice.isError ? (
                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
              ) : (
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span>{bannerNotice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TAB 1: SEARCH & DEEP CRAWL */}
        {activeTab === "search" && (
          <div className="space-y-6">
            {/* Pure Term Search Box (No suggestions, No did-you-mean) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void executeInstantSearch();
                }}
                className="space-y-4"
              >
                <div className="flex flex-col gap-3 md:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="واژهٔ مورد نظر را دقیقاً تایپ کنید (مثلاً: pytorch یا اوبونتو یا چابکان)..."
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3.5 pr-12 pl-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={searching}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {searching ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                      جستجوی فوری در نمایه (FTS5)
                    </button>

                    <button
                      type="button"
                      disabled={searching || crawlStepping}
                      onClick={handleStartDeepCrawl}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-5 py-3.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-60"
                    >
                      <Layers className="h-4 w-4" />
                      جستجوی عمیق + برتینا و خزش پیوندها
                    </button>
                  </div>
                </div>

                {/* Crawl Depth & Page Limit Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4 text-xs text-slate-300">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2">
                      <span className="text-slate-400">حداکثر عمق پیوند:</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={maxDepth}
                        onChange={(e) =>
                          setMaxDepth(
                            Math.max(1, Math.min(10, Number(e.target.value) || 4)),
                          )
                        }
                        className="ltr-mono w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-slate-100"
                      />
                    </label>

                    <label className="flex items-center gap-2">
                      <span className="text-slate-400">سقف صفحات پویش:</span>
                      <input
                        type="number"
                        min={5}
                        max={250}
                        value={maxPages}
                        onChange={(e) =>
                          setMaxPages(
                            Math.max(5, Math.min(250, Number(e.target.value) || 30)),
                          )
                        }
                        className="ltr-mono w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-slate-100"
                      />
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={stopOnFirstExact}
                        onChange={(e) => setStopOnFirstExact(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950"
                      />
                      <span>توقف خودکار پس از یافتن اولین صفحهٔ دقیق</span>
                    </label>
                  </div>

                  {activeTagFilter && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-emerald-200">
                      <Hash className="h-3.5 w-3.5" />
                      <span>فیلتر تگ فعال: #{activeTagFilter}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTagFilter("");
                          void executeInstantSearch(query, "");
                        }}
                        className="hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </form>

              {/* Top Dictionary Tags Filter Strip */}
              {stats.top_tags && stats.top_tags.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-800/70 pt-3">
                  <span className="ml-1 text-[11px] text-slate-400">
                    فیلتر با تگ‌های استخراجی:
                  </span>
                  {stats.top_tags.slice(0, 14).map((item) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => {
                        const nextTag =
                          activeTagFilter === item.tag ? "" : item.tag;
                        setActiveTagFilter(nextTag);
                        void executeInstantSearch(query, nextTag);
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                        activeTagFilter === item.tag
                          ? "bg-emerald-600 font-bold text-white"
                          : "border border-slate-800 bg-slate-950 text-slate-300 hover:border-emerald-500/40"
                      }`}
                    >
                      #{item.tag} ({toFaNum(item.count)})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active Deep Crawl Controller (Pause / Resume / Live Progress) */}
            {crawlJob && (
              <div className="rounded-2xl border border-sky-500/35 bg-sky-950/20 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {crawlJob.status === "running" && (
                        <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                      )}
                      <h3 className="text-sm font-bold text-white">
                        وضعیت خزش عمیق برای عبارت «{crawlJob.query}»:{" "}
                        <span className="text-sky-300">
                          {crawlJob.status === "running"
                            ? "در حال پیمایش پیوندها..."
                            : crawlJob.status === "paused"
                              ? "متوقف‌شدهٔ موقت (Paused)"
                              : "پایان‌یافته"}
                        </span>
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                      <span>
                        صفحات پویش‌شده: {toFaNum(crawlJob.pages_scanned)} از{" "}
                        {toFaNum(crawlJob.max_pages)}
                      </span>
                      <span>حداکثر عمق: {toFaNum(crawlJob.max_depth)}</span>
                      <span>
                        تطابق‌های یافت‌شده: {toFaNum(crawlJob.matches_found)}
                      </span>
                      <span>
                        صف انتظار پیوندها: {toFaNum(crawlJob.pending_queue)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {crawlJob.status === "running" ? (
                      <button
                        type="button"
                        onClick={() => handleCrawlPauseResume("paused")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Pause className="h-4 w-4" />
                        توقف موقت (Pause)
                      </button>
                    ) : crawlJob.status === "paused" ? (
                      <button
                        type="button"
                        onClick={() => handleCrawlPauseResume("running")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <Play className="h-4 w-4" />
                        ادامهٔ خزش (Resume)
                      </button>
                    ) : null}
                  </div>
                </div>

                {crawlJob.warnings && crawlJob.warnings.length > 0 && (
                  <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    {crawlJob.warnings.join(" | ")}
                  </div>
                )}
              </div>
            )}

            {/* Honest Coverage Statement & Search Results */}
            {searchResult && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 text-xs leading-6 text-slate-200">
                  <strong>گزارش دقیق پوشش نمایه:</strong>{" "}
                  {searchResult.honest_coverage_fa}
                </div>

                {/* Exact Crawled Page / Section Matches */}
                {searchResult.results.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-emerald-300">
                      صفحات و زیربخش‌های دقیق یافت‌شده در نمایهٔ تمام‌متن (
                      {toFaNum(searchResult.results.length)})
                    </h2>
                    {searchResult.results.map((item) => {
                      const stMeta = getStatusMeta(item.site_status);
                      return (
                        <article
                          key={item.page_id}
                          className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 transition hover:border-emerald-500/40"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-bold text-white">
                                  {item.title}
                                </h3>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${stMeta.badgeClass}`}
                                >
                                  {stMeta.label}
                                </span>
                                {item.is_slow && (
                                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                                    #کند ({toFaNum(item.load_time_ms)}ms)
                                  </span>
                                )}
                                {item.has_broken_assets && (
                                  <span className="rounded-full border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-[11px] text-orange-300">
                                    #ناقص (دارای منابع جانبی شکسته)
                                  </span>
                                )}
                              </div>

                              {/* Exact Page / Folder / Section URL */}
                              <div className="ltr-mono inline-block rounded-lg border border-sky-500/30 bg-slate-950 px-3 py-1 text-xs text-sky-300">
                                {item.exact_url}
                              </div>

                              {item.matched_section && (
                                <div className="text-xs font-semibold text-emerald-300">
                                  بخش / پوشهٔ منطبق: {item.matched_section}
                                </div>
                              )}
                            </div>

                            {/* Mandatory Action Buttons: Open, Wrong Tag, Delete (+ Mark Working if unknown) */}
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={item.exact_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                باز کردن صفحهٔ دقیق
                              </a>

                              <button
                                type="button"
                                onClick={() =>
                                  setWrongTagModal({
                                    url: item.url,
                                    tags: item.tags,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                              >
                                <Tag className="h-3.5 w-3.5" />
                                تگ اشتباه
                              </button>

                              {item.site_status === "unknown" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleApplyOverride(
                                      "mark_working",
                                      item.url,
                                      "domain",
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                                >
                                  <CheckCircle className="h-3.5 w-3.5" />
                                  علامت‌گذاری فعال
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyOverride(
                                    "delete",
                                    item.url,
                                    "domain",
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                حذف همیشگی
                              </button>
                            </div>
                          </div>

                          {item.snippet && (
                            <p className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs leading-7 text-slate-300">
                              {item.snippet}
                            </p>
                          )}

                          {/* Tags with quick per-tag × suppression */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                              {item.tags.map((tg) => (
                                <span
                                  key={tg}
                                  className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-emerald-300"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveTagFilter(tg);
                                      void executeInstantSearch(query, tg);
                                    }}
                                    className="hover:underline"
                                  >
                                    #{tg}
                                  </button>
                                  <button
                                    type="button"
                                    title="حذف دائمی این تگ اشتباه"
                                    onClick={() =>
                                      handleApplyOverride(
                                        "wrong_tag",
                                        item.url,
                                        "url",
                                        tg,
                                      )
                                    }
                                    className="text-slate-500 hover:text-rose-400"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>

                            <div className="text-[11px] text-slate-500">
                              واژگان صفحه: {toFaNum(item.word_count)} • زمان پاسخ:{" "}
                              {toFaNum(item.load_time_ms)}ms
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Matching Sites in Seed / Verified DB */}
                {searchResult.site_matches.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-bold text-sky-300">
                      دامنه‌ها و میرورهای مرتبط در مخزن اولیه (
                      {toFaNum(searchResult.site_matches.length)})
                    </h2>
                    <div className="grid gap-3 md:grid-cols-2">
                      {searchResult.site_matches.map((sm) => {
                        const meta = getStatusMeta(sm.status);
                        return (
                          <div
                            key={sm.site_id}
                            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-white">
                                    {sm.title}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                <div className="ltr-mono mt-1 text-xs text-sky-300">
                                  {sm.url}
                                </div>
                              </div>
                            </div>

                            {sm.description && (
                              <p className="mt-2 text-xs leading-6 text-slate-300">
                                {sm.description}
                              </p>
                            )}

                            {sm.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {sm.tags.map((tg) => (
                                  <span
                                    key={tg}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-emerald-300"
                                  >
                                    #{tg}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleApplyOverride(
                                          "wrong_tag",
                                          sm.url,
                                          "domain",
                                          tg,
                                        )
                                      }
                                      className="text-slate-500 hover:text-rose-400"
                                    >
                                      <X className="h-2.5 w-2.5" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800/70 pt-2.5">
                              <a
                                href={sm.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-700"
                              >
                                <ExternalLink className="h-3 w-3" />
                                باز کردن
                              </a>
                              <button
                                type="button"
                                onClick={() => handleVerifySiteInline(sm.url)}
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200 hover:bg-sky-500/20"
                              >
                                <RefreshCw className="h-3 w-3" />
                                بررسی همین الان
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setWrongTagModal({
                                    url: sm.url,
                                    tags: sm.tags,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20"
                              >
                                <Tag className="h-3 w-3" />
                                تگ اشتباه
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyOverride(
                                    "delete",
                                    sm.url,
                                    "domain",
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3 w-3" />
                                حذف
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Empty initial guide when user hasn't typed a search yet */}
            {!searchResult && (
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="text-sm font-bold text-emerald-300">
                    ۱. پایگاه‌دادهٔ اولیهٔ پیش از قطعی
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-slate-300">
                    {toFaNum(stats.total_sites)} دامنه و میرور داخلی از{" "}
                    <span className="ltr-mono">bootmortis</span>،{" "}
                    <span className="ltr-mono">Mirava</span>،{" "}
                    <span className="ltr-mono">Iran-v2ray-rules</span>،{" "}
                    <span className="ltr-mono">iran.chabokan.net</span> و{" "}
                    <span className="ltr-mono">radio.9craft.ir</span> با وضعیت
                    اولیهٔ «بررسی‌نشده» آماده است.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="text-sm font-bold text-sky-300">
                    ۲. اصل «هرگز سایت بازشدنی را مرده اعلام نکن»
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-slate-300">
                    سایت‌های کند (<span className="ltr-mono">#کند</span>) یا دارای
                    فایل جانبی شکسته (<span className="ltr-mono">#ناقص</span>)
                    همچنان «فعال» ثبت می‌شوند؛ صفحات CAPTCHA/ضدربات «نامشخص» و صفحات
                    فیلترینگ <span className="ltr-mono">10.10.34.0/24</span> (حتی با
                    HTTP 200) «فیلترشده» تشخیص داده می‌شوند.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="text-sm font-bold text-amber-300">
                    ۳. جستجوی عمیق و نمایه‌سازی فرصت‌طلبانه
                  </h3>
                  <p className="mt-2 text-xs leading-6 text-slate-300">
                    در حین خزش برای یک واژه، تمامی صفحات عبوری با نرمال‌ساز فارسی و
                    اتوماتون <span className="ltr-mono">pyahocorasick</span> برچسب‌زنی
                    و در <span className="ltr-mono">SQLite FTS5</span> ذخیره می‌شوند
                    تا جستجوهای بعدی در کسری از ثانیه پاسخ دهند.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SITES MANAGER */}
        {activeTab === "sites" && (
          <SitesManagerPanel
            sitesByStatus={stats.sites_by_status}
            onRefreshParent={refreshStatus}
            onGlobalBannerMsg={showNotice}
          />
        )}

        {/* TAB 3: ACCEPTANCE TESTS */}
        {activeTab === "acceptance" && <AcceptanceTestPanel />}

        {/* TAB 4: NETWORK, DNS, OVERRIDES & AUDIT */}
        {activeTab === "network" && (
          <NetworkAndAuditPanel
            resolvers={statusData.resolvers}
            overrides={statusData.overrides}
            connections={statusData.connections}
            limitations={statusData.honest_limitations_fa}
            internationalConnected={net.international_connected}
            onRefreshStatus={refreshStatus}
          />
        )}

        {/* TAB 5: REUSE MATRIX & OFFLINE BUNDLE */}
        {activeTab === "reuse" && (
          <ReuseAndBundleView tools={statusData.tools} />
        )}
      </main>

      {/* Wrong-Tag Selection Modal */}
      {wrongTagModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                ثبت بازنویسی دائمی «تگ اشتباه»
              </h3>
              <button
                type="button"
                onClick={() => setWrongTagModal(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-xs leading-6 text-slate-300">
              تگ مورد نظر برای حذف دائمی از آدرس{" "}
              <span className="ltr-mono text-sky-300">{wrongTagModal.url}</span> را
              انتخاب کنید:
            </p>
            {wrongTagModal.tags.length === 0 ? (
              <p className="text-xs text-slate-400">
                تگی روی این مورد ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2">
                {wrongTagModal.tags.map((tg) => (
                  <div
                    key={tg}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-emerald-300">#{tg}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyOverride(
                            "wrong_tag",
                            wrongTagModal.url,
                            "url",
                            tg,
                          )
                        }
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20"
                      >
                        حذف برای این صفحه
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleApplyOverride(
                            "wrong_tag",
                            wrongTagModal.url,
                            "domain",
                            tg,
                          )
                        }
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                      >
                        حذف برای کل دامنه
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
