"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  ShieldAlert,
  ShieldCheck,
  Server,
  Play,
  Pause,
  Square,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Globe2,
  Database,
  RefreshCw,
  ExternalLink,
  Trash2,
  Tag,
  Check,
  Compass,
  Cpu,
  Terminal,
  Filter,
  PlusCircle,
  Clock,
  Layers,
  FileCode2,
  ListFilter,
  EyeOff
} from "lucide-react";

interface SearchHit {
  page_id: number;
  url: string;
  domain: string;
  title: string;
  depth: number;
  load_time_sec: number;
  updated_at: string;
  site_status: "working" | "unknown" | "unreachable" | "filtered" | "unverified";
  health_flags: string[];
  dns_resolver: string;
  last_check_time: string;
  snippet: string;
  rank: number;
  tags: string[];
}

interface SearchStats {
  query: string;
  scanned_pages_count: number;
  found_count: number;
  total_pages_in_db: number;
}

interface SiteItem {
  id: number;
  domain: string;
  title: string;
  status: "working" | "unknown" | "unreachable" | "filtered" | "unverified";
  status_reason: string;
  load_time_sec: number;
  last_check_time: string;
  dns_resolver: string;
  ip_address: string;
  health_flags: string[];
  tags: string[];
  manual_status?: string;
}

interface CrawlStatus {
  query: string;
  status: "idle" | "running" | "paused" | "stopped" | "completed";
  pages_scanned: number;
  pages_found: number;
  queue_length: number;
  current_url: string;
  exact_hits: Array<{ url: string; title: string; depth: number; tags: string[] }>;
  recent_logs: string[];
}

interface ConnectivityStatus {
  international_detected: boolean;
  raw_probe_detected: boolean;
  force_shutdown_mode: boolean;
  last_checked_iso: string;
  domestic_resolvers: Array<{ ip: string; name: string }>;
  details: string;
}

interface TestResult {
  id: string;
  name: string;
  expected: string;
  actual: string;
  reason?: string;
  passed: boolean;
  scanned_count?: number;
}

interface AcceptanceReport {
  timestamp: string;
  all_passed: boolean;
  isolated_db: string;
  tests: TestResult[];
  outgoing_connections: Array<{ timestamp: string; client: string; path: string; destination: string }>;
  limitations_report: string[];
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<"search" | "sites" | "tests" | "manifesto">("search");

  // Search State
  const [query, setQuery] = useState("pytorch");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searchStats, setSearchStats] = useState<SearchStats | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Deep Crawl Config & State
  const [maxDepth, setMaxDepth] = useState(4);
  const [maxPages, setMaxPages] = useState(100);
  const [crawlStatus, setCrawlStatus] = useState<CrawlStatus | null>(null);
  const [isCrawlActive, setIsCrawlActive] = useState(false);
  const crawlPollRef = useRef<NodeJS.Timeout | null>(null);

  // Sites Catalog State
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [siteFilter, setSiteFilter] = useState("all");
  const [siteSearch, setSiteSearch] = useState("");
  const [isLoadingSites, setIsLoadingSites] = useState(false);
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [isAddingSource, setIsAddingSource] = useState(false);
  const [addSourceFeedback, setAddSourceFeedback] = useState<string | null>(null);

  // Connectivity State
  const [connectivity, setConnectivity] = useState<ConnectivityStatus | null>(null);

  // Acceptance Tests State
  const [testReport, setTestReport] = useState<AcceptanceReport | null>(null);
  const [isRunningTests, setIsRunningTests] = useState(false);

  // Global Stats
  const [stats, setStats] = useState({
    total_sites: 0,
    working_sites: 0,
    unknown_sites: 0,
    filtered_sites: 0,
    unreachable_sites: 0,
    total_pages: 0,
    total_tags: 0,
  });

  // Action feedback message
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Initial Data Fetch
  useEffect(() => {
    fetchConnectivity();
    fetchStats();
    fetchSites();

    // Recheck connectivity every 45s
    const connInterval = setInterval(fetchConnectivity, 45000);
    return () => clearInterval(connInterval);
  }, []);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const fetchConnectivity = async () => {
    try {
      const res = await fetch("/api/connectivity");
      const data = await res.json();
      setConnectivity(data);
    } catch (e) {
      console.error("Connectivity check failed:", e);
    }
  };

  const toggleForceShutdownMode = async (enabled: boolean) => {
    try {
      const res = await fetch("/api/connectivity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceShutdownMode: enabled }),
      });
      const data = await res.json();
      setConnectivity(data);
      showNotice(enabled ? "حالت قطعی بین‌الملل اجباری شد." : "حالت بررسی زنده فعال شد.");
    } catch (e) {
      console.error(e);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/stats");
      const data = await res.json();
      setStats(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchSites = async () => {
    setIsLoadingSites(true);
    try {
      const params = new URLSearchParams({ status: siteFilter, search: siteSearch });
      const res = await fetch(`/api/sites?${params.toString()}`);
      const data = await res.json();
      setSites(data.sites || []);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingSites(false);
    }
  };

  // Perform FTS5 search
  const handleSearch = async (termToSearch?: string) => {
    const q = (termToSearch !== undefined ? termToSearch : query).trim();
    if (!q) return;

    setIsSearching(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setSearchHits(data.hits || []);
      setSearchStats(data.stats || null);
    } catch (e) {
      console.error(e);
      showNotice("خطا در جستجو رخ داد.");
    } finally {
      setIsSearching(false);
    }
  };

  // Crawl Controls
  const startCrawl = async () => {
    if (!query.trim()) return;
    setIsCrawlActive(true);

    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          query: query.trim(),
          maxDepth,
          maxPages,
        }),
      });
      const data = await res.json();
      setCrawlStatus(data);
      pollCrawl(query.trim());
    } catch (e) {
      console.error(e);
      setIsCrawlActive(false);
    }
  };

  const controlCrawl = async (action: "pause" | "resume" | "stop") => {
    try {
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          query: query.trim(),
          maxDepth,
          maxPages,
        }),
      });
      const data = await res.json();
      setCrawlStatus(data);

      if (action === "stop") {
        if (crawlPollRef.current) clearInterval(crawlPollRef.current);
        setIsCrawlActive(false);
        handleSearch();
        fetchStats();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const pollCrawl = (q: string) => {
    if (crawlPollRef.current) clearInterval(crawlPollRef.current);

    crawlPollRef.current = setInterval(async () => {
      try {
        const res = await fetch("/api/crawl", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "step",
            query: q,
            maxDepth,
            maxPages,
          }),
        });
        const data: CrawlStatus = await res.json();
        setCrawlStatus(data);

        if (data.status === "completed" || data.status === "stopped") {
          if (crawlPollRef.current) clearInterval(crawlPollRef.current);
          setIsCrawlActive(false);
          handleSearch();
          fetchStats();
        }
      } catch {
        if (crawlPollRef.current) clearInterval(crawlPollRef.current);
        setIsCrawlActive(false);
      }
    }, 1200);
  };

  // User Overrides: Delete, Wrong Tag, Mark Working
  const handleOverride = async (overrideType: "delete" | "wrong_tag" | "mark_working", domain: string, url: string = "", value: string = "") => {
    try {
      const res = await fetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ overrideType, domain, url, value }),
      });
      if (res.ok) {
        if (overrideType === "delete") {
          showNotice(`دامنه ${domain} برای همیشه حذف شد و هرگز در نتایج نمایش داده نمی‌شود.`);
          setSearchHits((prev) => prev.filter((h) => h.domain !== domain));
        } else if (overrideType === "wrong_tag") {
          showNotice(`برچسب #${value} برای ${domain} به عنوان اشتباه علامت‌گذاری و حذف شد.`);
          setSearchHits((prev) =>
            prev.map((h) => (h.domain === domain ? { ...h, tags: h.tags.filter((t) => t !== value) } : h))
          );
        } else if (overrideType === "mark_working") {
          showNotice(`سایت ${domain} به صورت دستی به عنوان فعال (Working) تأیید شد.`);
          setSearchHits((prev) =>
            prev.map((h) => (h.domain === domain ? { ...h, site_status: "working" } : h))
          );
        }
        fetchStats();
        fetchSites();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Verify single site
  const handleVerifySite = async (target: string) => {
    showNotice(`در حال راستی‌آزمایی ${target}...`);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const data = await res.json();
      showNotice(`وضعیت ${target}: ${data.status} (${data.status_reason})`);
      fetchSites();
      fetchStats();
    } catch (e) {
      console.error(e);
      showNotice("خطا در راستی‌آزمایی");
    }
  };

  // Add new source URL or directory
  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceUrl.trim()) return;

    setIsAddingSource(true);
    setAddSourceFeedback(null);
    try {
      const res = await fetch("/api/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: newSourceUrl.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setAddSourceFeedback(`منبع ${data.domain} افزوده شد. وضعیت: ${data.verification?.status} • تعداد ${data.extracted_links_count} پیوند استخراج گردید.`);
        setNewSourceUrl("");
        fetchSites();
        fetchStats();
      } else {
        setAddSourceFeedback(`خطا: ${data.error || "ناموفق"}`);
      }
    } catch (err) {
      setAddSourceFeedback("خطا در برقراری ارتباط با کارساز");
    } finally {
      setIsAddingSource(false);
    }
  };

  // Run Acceptance Tests
  const handleRunTests = async () => {
    setIsRunningTests(true);
    try {
      const res = await fetch("/api/tests", { method: "POST" });
      const data = await res.json();
      setTestReport(data);
    } catch (e) {
      console.error(e);
      showNotice("خطا در اجرای آزمون‌های پذیرش");
    } finally {
      setIsRunningTests(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col font-sans">
      {/* Action Notification Toast */}
      {actionNotice && (
        <div className="fixed bottom-5 left-5 z-50 bg-amber-500 text-stone-950 font-semibold px-4 py-3 rounded-lg shadow-xl border border-amber-300 flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* TOP BAR: Machine Profile & Connectivity Sentinel Banner */}
      <header className="border-b border-stone-800 bg-stone-900/90 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black text-xl shadow-inner">
              IR
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-stone-50 tracking-tight">
                  موتور جستجوی اینترانت ملی
                </h1>
                <span className="text-xs px-2 py-0.5 rounded-full bg-stone-800 text-stone-400 border border-stone-700 font-mono">
                  نسخه آفلاین
                </span>
              </div>
              <p className="text-xs text-stone-400 flex items-center gap-1.5 mt-0.5 font-mono">
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
                <span>HP ZBook 15 G3 • Ubuntu Linux • Localhost:3000</span>
              </p>
            </div>
          </div>

          {/* International Connectivity Sentinel */}
          <div className="flex items-center gap-2">
            {connectivity?.international_detected ? (
              <div className="flex items-center gap-2 bg-red-950/80 border border-red-500 text-red-200 px-3 py-1.5 rounded-lg text-xs font-semibold animate-pulse">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                <div>
                  <span>هشدار: اتصال بین‌الملل فعال است!</span>
                  <span className="block text-[11px] text-red-300 font-normal">
                    ضبط و خزش متوقف شد. این سامانه مختص شرایط شات‌داون است.
                  </span>
                </div>
                <button
                  onClick={() => toggleForceShutdownMode(true)}
                  className="mr-2 px-2 py-1 bg-red-800 hover:bg-red-700 rounded text-[11px] text-white"
                >
                  اجبار حالت اینترانت
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-emerald-950/60 border border-emerald-600/50 text-emerald-300 px-3 py-1.5 rounded-lg text-xs font-medium">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <span className="font-bold">حالت اینترانت امن فعال است</span>
                  <span className="block text-[11px] text-emerald-400/80">
                    اتصال بین‌الملل قطع است • خزش مجاز است
                  </span>
                </div>
                <button
                  onClick={() => toggleForceShutdownMode(!connectivity?.force_shutdown_mode)}
                  title="تغییر حالت تست اتصال"
                  className="mr-2 px-2 py-0.5 bg-emerald-900/60 hover:bg-emerald-800 rounded text-[10px] text-emerald-200 border border-emerald-700/50"
                >
                  {connectivity?.force_shutdown_mode ? "شبیه‌سازی شات‌داون: فعال" : "بررسی زنده"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 border-t border-stone-800/80 pt-1 text-sm font-medium">
          <button
            onClick={() => setActiveTab("search")}
            className={`px-4 py-2.5 rounded-t-lg border-b-2 flex items-center gap-2 transition-all ${
              activeTab === "search"
                ? "border-amber-400 text-amber-400 bg-stone-800/50 font-bold"
                : "border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-800/20"
            }`}
          >
            <Search className="w-4 h-4" />
            <span>جستجو و خزش عمیق</span>
          </button>

          <button
            onClick={() => {
              setActiveTab("sites");
              fetchSites();
            }}
            className={`px-4 py-2.5 rounded-t-lg border-b-2 flex items-center gap-2 transition-all ${
              activeTab === "sites"
                ? "border-amber-400 text-amber-400 bg-stone-800/50 font-bold"
                : "border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-800/20"
            }`}
          >
            <Database className="w-4 h-4" />
            <span>پایگاه اولیه و راستی‌آزمایی</span>
            <span className="text-xs px-1.5 py-0.2 rounded bg-stone-800 text-stone-300 font-mono">
              {stats.total_sites}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("tests")}
            className={`px-4 py-2.5 rounded-t-lg border-b-2 flex items-center gap-2 transition-all ${
              activeTab === "tests"
                ? "border-amber-400 text-amber-400 bg-stone-800/50 font-bold"
                : "border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-800/20"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>آزمون‌های پذیرش (Acceptance Tests)</span>
          </button>

          <button
            onClick={() => setActiveTab("manifesto")}
            className={`px-4 py-2.5 rounded-t-lg border-b-2 flex items-center gap-2 transition-all ${
              activeTab === "manifesto"
                ? "border-amber-400 text-amber-400 bg-stone-800/50 font-bold"
                : "border-transparent text-stone-400 hover:text-stone-200 hover:bg-stone-800/20"
            }`}
          >
            <FileCode2 className="w-4 h-4" />
            <span>ابزارهای بازاستفاده‌شده (Open-Source)</span>
          </button>
        </div>
      </header>

      {/* MAIN BODY */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {/* ==================== TAB 1: DEEP SEARCH & CRAWL ==================== */}
        {activeTab === "search" && (
          <div className="space-y-6">
            {/* Search Box Card */}
            <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

              <div className="max-w-3xl mx-auto space-y-4">
                <div className="text-center space-y-1">
                  <h2 className="text-2xl font-bold text-stone-100">
                    جستجوی اختصاصی بسته‌ها، اسناد و صفحات اینترانت
                  </h2>
                  <p className="text-xs text-stone-400">
                    بدون گوگل، بدون دی‌ان‌اس خارجی • پرس‌وجوی پایگاه، موتور برتینا (Bertina) و خزش چندسطحی پیوندها
                  </p>
                </div>

                {/* Query Input */}
                <div className="relative flex items-center">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    placeholder="فقط عبارت را بنویسید (مثال: pytorch یا هوش مصنوعی)..."
                    className="w-full bg-stone-950 border-2 border-stone-700 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 rounded-xl px-4 py-3.5 pr-12 text-stone-100 placeholder-stone-500 text-base outline-none transition-all"
                  />
                  <Search className="w-5 h-5 text-stone-400 absolute right-4 pointer-events-none" />
                </div>

                <div className="text-[11px] text-stone-400 bg-stone-950/60 p-2 rounded-lg border border-stone-800/80 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    قانون سامانه: هیچ‌گونه پیشنهاد عبارت یا فهرست «منظورتان این بود؟» نمایش داده نمی‌شود. فقط خود واژه جستجو می‌گردد.
                  </span>
                </div>

                {/* Deep Crawl Configuration & Trigger Buttons */}
                <div className="bg-stone-950/80 border border-stone-800 p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6 text-xs text-stone-300">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-amber-400" />
                      <span>حداکثر عمق خزش:</span>
                      <input
                        type="range"
                        min="1"
                        max="8"
                        value={maxDepth}
                        onChange={(e) => setMaxDepth(Number(e.target.value))}
                        className="w-24 accent-amber-400"
                      />
                      <span className="font-mono font-bold text-amber-400 px-1.5 py-0.5 bg-stone-900 rounded border border-stone-800">
                        {maxDepth} سطح
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <ListFilter className="w-4 h-4 text-amber-400" />
                      <span>سقف صفحات:</span>
                      <input
                        type="range"
                        min="10"
                        max="500"
                        step="10"
                        value={maxPages}
                        onChange={(e) => setMaxPages(Number(e.target.value))}
                        className="w-28 accent-amber-400"
                      />
                      <span className="font-mono font-bold text-amber-400 px-1.5 py-0.5 bg-stone-900 rounded border border-stone-800">
                        {maxPages}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleSearch()}
                      disabled={isSearching}
                      className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 border border-stone-700 transition"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{isSearching ? "در حال جستجو..." : "جستجوی پایگاه"}</span>
                    </button>

                    <button
                      onClick={startCrawl}
                      disabled={isCrawlActive || connectivity?.international_detected}
                      className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 transition shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>شروع خزش عمیق (Deep Crawl)</span>
                    </button>
                  </div>
                </div>

                {/* Active Crawl Control Toolbar */}
                {isCrawlActive && crawlStatus && (
                  <div className="bg-stone-950 border border-amber-500/50 rounded-xl p-4 space-y-3 animate-pulse-slow">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                        <span className="text-xs font-bold text-amber-300">
                          خزش چندسطحی فعال است: «{crawlStatus.query}»
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {crawlStatus.status === "running" ? (
                          <button
                            onClick={() => controlCrawl("pause")}
                            className="px-2.5 py-1 bg-stone-800 hover:bg-stone-700 rounded text-xs text-stone-200 flex items-center gap-1"
                          >
                            <Pause className="w-3 h-3" />
                            <span>توقف موقت</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => controlCrawl("resume")}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 rounded text-xs text-stone-950 font-bold flex items-center gap-1"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>ادامه</span>
                          </button>
                        )}
                        <button
                          onClick={() => controlCrawl("stop")}
                          className="px-2.5 py-1 bg-red-900/80 hover:bg-red-800 rounded text-xs text-red-200 flex items-center gap-1"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>خاتمه</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center text-xs">
                      <div className="bg-stone-900 p-2 rounded">
                        <span className="text-stone-400 block text-[11px]">صفحات بررسی‌شده</span>
                        <span className="font-mono font-bold text-amber-400 text-sm">{crawlStatus.pages_scanned}</span>
                      </div>
                      <div className="bg-stone-900 p-2 rounded">
                        <span className="text-stone-400 block text-[11px]">موارد پیدا شده</span>
                        <span className="font-mono font-bold text-emerald-400 text-sm">{crawlStatus.pages_found}</span>
                      </div>
                      <div className="bg-stone-900 p-2 rounded">
                        <span className="text-stone-400 block text-[11px]">پیوندهای در صف</span>
                        <span className="font-mono font-bold text-stone-200 text-sm">{crawlStatus.queue_length}</span>
                      </div>
                      <div className="bg-stone-900 p-2 rounded">
                        <span className="text-stone-400 block text-[11px]">وضعیت خزش</span>
                        <span className="font-semibold text-amber-300 capitalize text-sm">{crawlStatus.status}</span>
                      </div>
                    </div>

                    {crawlStatus.current_url && (
                      <div className="text-[11px] text-stone-400 font-mono truncate bg-stone-900/50 p-1.5 rounded">
                        <span className="text-stone-500">آدرس جاری: </span>
                        <span className="text-stone-300" dir="ltr">{crawlStatus.current_url}</span>
                      </div>
                    )}

                    {/* Live Terminal Log Stream */}
                    {crawlStatus.recent_logs?.length > 0 && (
                      <div className="bg-black/80 border border-stone-800 rounded-lg p-2 font-mono text-[11px] text-stone-300 max-h-24 overflow-y-auto space-y-0.5">
                        {crawlStatus.recent_logs.map((log, idx) => (
                          <div key={idx} className="leading-tight text-amber-400/90">{log}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Scan Audit & Exact Findings Notice */}
            {searchStats && hasSearched && (
              <div className="bg-stone-900/70 border border-stone-800 px-4 py-3 rounded-xl flex flex-wrap items-center justify-between text-xs text-stone-300 gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-amber-400" />
                  <span>
                    گزارش راستی‌آزمایی: عبارت «{searchStats.query}» در{" "}
                    <strong className="text-amber-400 font-mono">{searchHits.length}</strong> نتیجه یافت شد.
                  </span>
                </div>
                <div className="text-[11px] text-stone-400">
                  اسکن‌شده: <span className="font-mono text-stone-200">{searchStats.scanned_pages_count}</span> صفحه • کل صفحات ایندکس: <span className="font-mono text-stone-200">{searchStats.total_pages_in_db}</span>
                  <span className="mr-2 text-stone-500">(هرگز ادعای عدم وجود فراتر از موارد اسکن‌شده ثبت نمی‌شود)</span>
                </div>
              </div>
            )}

            {/* Results Feed */}
            {searchHits.length > 0 ? (
              <div className="space-y-4">
                <div className="text-xs text-stone-400 font-semibold px-1">
                  نتایج جستجو با آدرس دقیق صفحه و پوشه (Section/Subfolder Match):
                </div>

                {searchHits.map((hit) => (
                  <div
                    key={hit.page_id}
                    className="bg-stone-900 border border-stone-800 hover:border-stone-700 rounded-xl p-5 space-y-3 transition shadow-sm"
                  >
                    {/* Header: Title, Exact URL, Status Badge */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 max-w-3xl">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-amber-400 hover:underline">
                            <a href={hit.url} target="_blank" rel="noopener noreferrer">
                              {hit.title || hit.domain}
                            </a>
                          </h3>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-400 border border-stone-700 font-mono">
                            عمق پیوند: {hit.depth}
                          </span>
                          {hit.load_time_sec > 0 && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-400 font-mono">
                              تأخیر: {hit.load_time_sec}s
                            </span>
                          )}
                        </div>

                        {/* Exact Subfolder URL */}
                        <div className="text-xs text-emerald-400 font-mono flex items-center gap-1.5" dir="ltr">
                          <span className="truncate">{hit.url}</span>
                        </div>
                      </div>

                      {/* Status & Health Badges */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {hit.site_status === "working" && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 font-semibold flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            <span>فعال (Working)</span>
                          </span>
                        )}
                        {hit.site_status === "unknown" && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-600/50 text-amber-300 font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>نامشخص (Unknown)</span>
                          </span>
                        )}
                        {hit.site_status === "filtered" && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-red-950/80 border border-red-600/50 text-red-300 font-semibold flex items-center gap-1">
                            <XCircle className="w-3 h-3" />
                            <span>پالایش شده (Filtered)</span>
                          </span>
                        )}

                        {hit.health_flags?.includes("slow") && (
                          <span className="text-xs px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/50">
                            کند (Slow)
                          </span>
                        )}
                        {hit.health_flags?.includes("incomplete") && (
                          <span className="text-xs px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/50">
                            ناقص (Incomplete)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* FTS5 Snippet with Keyword Highlights */}
                    {hit.snippet && (
                      <div
                        className="text-xs text-stone-300 leading-relaxed bg-stone-950/50 p-3 rounded-lg border border-stone-800/80 font-sans"
                        dangerouslySetInnerHTML={{ __html: hit.snippet }}
                      />
                    )}

                    {/* Aho-Corasick Tags */}
                    {hit.tags?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Tag className="w-3.5 h-3.5 text-stone-500" />
                        {hit.tags.map((tg) => (
                          <span
                            key={tg}
                            className="text-[11px] px-2 py-0.5 rounded-md bg-stone-800/80 text-stone-300 border border-stone-700 flex items-center gap-1 group"
                          >
                            <span>#{tg}</span>
                            <button
                              onClick={() => handleOverride("wrong_tag", hit.domain, hit.url, tg)}
                              title={`علامت‌گذاری #${tg} به عنوان برچسب اشتباه`}
                              className="text-stone-500 hover:text-red-400"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Mandatory Action Buttons on Every Result */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-800/80 text-xs">
                      <div className="text-[11px] text-stone-500">
                        دی‌ان‌اس: <span className="text-stone-400">{hit.dns_resolver || "داخلی"}</span> • بازبینی: <span className="font-mono">{hit.updated_at}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={hit.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 bg-stone-800 hover:bg-stone-700 rounded text-stone-200 flex items-center gap-1 transition"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>باز کردن (Open)</span>
                        </a>

                        <button
                          onClick={() => handleOverride("mark_working", hit.domain)}
                          className="px-2.5 py-1 bg-emerald-950 hover:bg-emerald-900 border border-emerald-700/50 rounded text-emerald-300 flex items-center gap-1 transition"
                          title="تأیید دستی غلبه بر خزشگر"
                        >
                          <Check className="w-3 h-3" />
                          <span>تأیید فعال بودن (Mark Working)</span>
                        </button>

                        <button
                          onClick={() => handleOverride("delete", hit.domain)}
                          className="px-2.5 py-1 bg-red-950 hover:bg-red-900 border border-red-700/50 rounded text-red-300 flex items-center gap-1 transition"
                          title="حذف دائمی از پایگاه داده - هرگز باز نمی‌گردد"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>حذف دائمی (Delete)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              hasSearched && (
                <div className="bg-stone-900 border border-stone-800 rounded-xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-stone-800 flex items-center justify-center mx-auto text-stone-400">
                    <Search className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-stone-200">
                    عبارت «{query}» در صفحات ایندکس‌شده فعلی یافت نشد
                  </h3>
                  <p className="text-xs text-stone-400 max-w-md mx-auto">
                    می‌توانید با دکمه <strong className="text-amber-400">شروع خزش عمیق</strong>، پیوندهای داخلی مخازن و دامنه‌ها را چند لایه به صورت خودکار بررسی و ایندکس کنید.
                  </p>
                </div>
              )
            )}
          </div>
        )}

        {/* ==================== TAB 2: INITIAL DATABASE & VERIFIER ==================== */}
        {activeTab === "sites" && (
          <div className="space-y-6">
            {/* Stats Dashboard */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              <div className="bg-stone-900 border border-stone-800 p-3 rounded-xl text-center">
                <span className="text-[11px] text-stone-400 block">کل دامنه‌ها</span>
                <span className="text-xl font-black font-mono text-stone-100">{stats.total_sites}</span>
              </div>
              <div className="bg-stone-900 border border-emerald-900/50 p-3 rounded-xl text-center">
                <span className="text-[11px] text-emerald-400 block">فعال (Working)</span>
                <span className="text-xl font-black font-mono text-emerald-400">{stats.working_sites}</span>
              </div>
              <div className="bg-stone-900 border border-amber-900/50 p-3 rounded-xl text-center">
                <span className="text-[11px] text-amber-400 block">نامشخص (Unknown)</span>
                <span className="text-xl font-black font-mono text-amber-400">{stats.unknown_sites}</span>
              </div>
              <div className="bg-stone-900 border border-red-900/50 p-3 rounded-xl text-center">
                <span className="text-[11px] text-red-400 block">مسدود (Filtered)</span>
                <span className="text-xl font-black font-mono text-red-400">{stats.filtered_sites}</span>
              </div>
              <div className="bg-stone-900 border border-stone-800 p-3 rounded-xl text-center">
                <span className="text-[11px] text-stone-400 block">صفحات ایندکس</span>
                <span className="text-xl font-black font-mono text-amber-400">{stats.total_pages}</span>
              </div>
              <div className="bg-stone-900 border border-stone-800 p-3 rounded-xl text-center">
                <span className="text-[11px] text-stone-400 block">برچسب‌ها</span>
                <span className="text-xl font-black font-mono text-stone-200">{stats.total_tags}</span>
              </div>
            </div>

            {/* Add Source / Directory Form */}
            <div className="bg-stone-900 border border-stone-800 p-5 rounded-2xl space-y-3">
              <div className="flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-stone-100">
                  افزودن وب‌گاه یا صفحه فهرست جدید (Directory Page)
                </h3>
              </div>
              <p className="text-xs text-stone-400">
                آدرس صفحه فهرست یا سایت مورد نظر را وارد کنید؛ سامانه آن را راستی‌آزمایی کرده و پیوندهای موجود در آن را استخراج و به صف اضافه می‌کند.
              </p>

              <form onSubmit={handleAddSource} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  placeholder="https://iran.chabokan.net یا https://radio.9craft.ir..."
                  className="flex-1 min-w-[280px] bg-stone-950 border border-stone-700 rounded-lg px-3 py-2 text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-amber-400"
                  dir="ltr"
                />
                <button
                  type="submit"
                  disabled={isAddingSource}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAddingSource ? "animate-spin" : ""}`} />
                  <span>{isAddingSource ? "در حال استخراج..." : "استخراج پیوندها و ثبت"}</span>
                </button>
              </form>

              {addSourceFeedback && (
                <div className="text-xs p-2.5 rounded bg-stone-950 border border-amber-500/30 text-amber-300">
                  {addSourceFeedback}
                </div>
              )}
            </div>

            {/* Filters & Search Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-stone-900/60 p-3 rounded-xl border border-stone-800">
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <Filter className="w-4 h-4 text-stone-400" />
                <span className="text-stone-400">وضعیت:</span>
                {[
                  { id: "all", label: "همه" },
                  { id: "working", label: "فعال (Working)" },
                  { id: "unknown", label: "نامشخص (Unknown)" },
                  { id: "unreachable", label: "غیرقابل دسترس (Unreachable)" },
                  { id: "filtered", label: "مسدود (Filtered)" },
                  { id: "unverified", label: "بررسی نشده (Unverified)" },
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setSiteFilter(st.id);
                      fetchSites();
                    }}
                    className={`px-2.5 py-1 rounded text-xs transition ${
                      siteFilter === st.id
                        ? "bg-amber-500 text-stone-950 font-bold"
                        : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={siteSearch}
                  onChange={(e) => setSiteSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchSites()}
                  placeholder="جستجوی دامنه..."
                  className="bg-stone-950 border border-stone-700 rounded px-2.5 py-1 text-xs text-stone-100 placeholder-stone-500 outline-none"
                />
                <button
                  onClick={fetchSites}
                  className="p-1.5 bg-stone-800 hover:bg-stone-700 rounded text-stone-200"
                  title="تازه‌سازی"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSites ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* Sites Table */}
            <div className="bg-stone-900 border border-stone-800 rounded-xl overflow-hidden shadow">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-stone-950/80 text-stone-400 border-b border-stone-800">
                    <tr>
                      <th className="p-3">دامنه و عنوان</th>
                      <th className="p-3">وضعیت راستی‌آزمایی</th>
                      <th className="p-3">تأخیر (Latency)</th>
                      <th className="p-3">کارساز دی‌ان‌اس</th>
                      <th className="p-3">آخرین بازبینی</th>
                      <th className="p-3 text-center">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/80">
                    {sites.length > 0 ? (
                      sites.map((s) => (
                        <tr key={s.id} className="hover:bg-stone-800/40 transition">
                          <td className="p-3">
                            <div className="font-bold text-stone-100 flex items-center gap-1.5" dir="ltr">
                              <span>{s.domain}</span>
                              <a
                                href={`http://${s.domain}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-stone-500 hover:text-amber-400"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                            <div className="text-[11px] text-stone-400 truncate max-w-sm">
                              {s.title || "بدون عنوان"}
                            </div>
                          </td>

                          <td className="p-3">
                            <div className="flex items-center gap-1 flex-wrap">
                              {s.status === "working" && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-700 text-emerald-300 font-semibold">
                                  فعال
                                </span>
                              )}
                              {s.status === "unknown" && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-700 text-amber-300 font-semibold">
                                  نامشخص
                                </span>
                              )}
                              {s.status === "filtered" && (
                                <span className="px-2 py-0.5 rounded-full bg-red-950 border border-red-700 text-red-300 font-semibold">
                                  مسدود (10.10.34)
                                </span>
                              )}
                              {s.status === "unreachable" && (
                                <span className="px-2 py-0.5 rounded-full bg-stone-800 border border-stone-700 text-stone-400">
                                  غیرقابل دسترس
                                </span>
                              )}
                              {s.status === "unverified" && (
                                <span className="px-2 py-0.5 rounded-full bg-stone-800/50 border border-stone-700 text-stone-500">
                                  در صف بررسی
                                </span>
                              )}

                              {s.health_flags?.map((f) => (
                                <span key={f} className="text-[10px] px-1.5 py-0.2 rounded bg-amber-950/60 text-amber-400 border border-amber-800">
                                  {f === "slow" ? "کند" : f === "incomplete" ? "ناقص" : f}
                                </span>
                              ))}
                            </div>
                            {s.status_reason && (
                              <div className="text-[10px] text-stone-500 mt-0.5 truncate max-w-xs">
                                {s.status_reason}
                              </div>
                            )}
                          </td>

                          <td className="p-3 font-mono text-stone-300">
                            {s.load_time_sec > 0 ? `${s.load_time_sec}s` : "—"}
                          </td>

                          <td className="p-3 text-stone-400 text-[11px]">
                            {s.dns_resolver || "سیستم محلی"}
                          </td>

                          <td className="p-3 text-stone-400 text-[11px] font-mono">
                            {s.last_check_time || "—"}
                          </td>

                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleVerifySite(s.domain)}
                                className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] flex items-center gap-1 transition"
                                title="بررسی مجدد اکنون (Check Now)"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>بررسی مجدد</span>
                              </button>

                              <button
                                onClick={() => handleOverride("mark_working", s.domain)}
                                className="px-2 py-1 rounded bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-800 text-[11px] flex items-center gap-1 transition"
                                title="تأیید دستی به عنوان فعال"
                              >
                                <Check className="w-3 h-3" />
                              </button>

                              <button
                                onClick={() => handleOverride("delete", s.domain)}
                                className="px-2 py-1 rounded bg-red-950 hover:bg-red-900 text-red-300 border border-red-800 text-[11px] flex items-center gap-1 transition"
                                title="حذف دائمی"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-stone-500">
                          موردی برای نمایش یافت نشد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: ACCEPTANCE TESTS ==================== */}
        {activeTab === "tests" && (
          <div className="space-y-6">
            <div className="bg-stone-900 border border-stone-800 p-6 rounded-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-stone-100 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <span>آزمون‌های پذیرش راستی‌آزمایی و خزش عمیق (Acceptance Tests)</span>
                  </h2>
                  <p className="text-xs text-stone-400">
                    اجرای کامل تست‌ها روی صفحات آزمایشی داخلی (Local Mock Server) در یک پایگاه داده مستقل و موقت بدون کوچکترین تغییر در پایگاه داده اصلی.
                  </p>
                </div>

                <button
                  onClick={handleRunTests}
                  disabled={isRunningTests}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs flex items-center gap-2 transition shadow-lg disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isRunningTests ? "animate-spin" : ""}`} />
                  <span>{isRunningTests ? "در حال اجرای آزمون‌ها..." : "اجرای آزمون‌های پذیرش"}</span>
                </button>
              </div>

              {testReport && (
                <div className="space-y-4 pt-2">
                  <div
                    className={`p-4 rounded-xl border flex items-center justify-between ${
                      testReport.all_passed
                        ? "bg-emerald-950/60 border-emerald-600 text-emerald-200"
                        : "bg-red-950/60 border-red-600 text-red-200"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {testReport.all_passed ? (
                        <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-7 h-7 text-red-400 shrink-0" />
                      )}
                      <div>
                        <div className="font-bold text-base">
                          {testReport.all_passed
                            ? "تمامی شرایط پذیرش با موفقیت گذرانده شدند (All Acceptance Tests Passed)"
                            : "برخی آزمون‌ها ناموفق بودند"}
                        </div>
                        <div className="text-xs text-stone-300">
                          پایگاه آزمایشی ایزوله: <span className="font-mono">{testReport.isolated_db}</span> • زمان اجرا: <span className="font-mono">{testReport.timestamp}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Individual Test Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {testReport.tests.map((t) => (
                      <div
                        key={t.id}
                        className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                          t.passed
                            ? "bg-stone-900/90 border-emerald-800/80 text-stone-200"
                            : "bg-stone-900/90 border-red-800 text-stone-200"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-stone-100">{t.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              t.passed ? "bg-emerald-950 text-emerald-300 border border-emerald-700" : "bg-red-950 text-red-300 border border-red-700"
                            }`}
                          >
                            {t.passed ? "قبول (PASSED)" : "رد (FAILED)"}
                          </span>
                        </div>
                        <div className="text-stone-400 text-[11px]">
                          انتظار: <span className="text-stone-300">{t.expected}</span>
                        </div>
                        <div className="text-stone-400 text-[11px]">
                          پاسخ موتور: <span className="text-amber-400 font-mono" dir="ltr">{t.actual}</span>
                        </div>
                        {t.reason && (
                          <div className="text-[11px] text-stone-500">دلیل: {t.reason}</div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Outgoing Connections Audit Log */}
                  <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-stone-300">
                      <Globe2 className="w-4 h-4 text-amber-400" />
                      <span>گزارش اتصالات خروجی آزمون (Outgoing Connections Transparency Report)</span>
                    </div>
                    <div className="overflow-x-auto text-[11px] font-mono">
                      <table className="w-full text-right">
                        <thead className="text-stone-500 border-b border-stone-800">
                          <tr>
                            <th className="py-1">زمان</th>
                            <th className="py-1">کلاینت</th>
                            <th className="py-1">مسیر درخواست</th>
                            <th className="py-1">مقصد نهایی</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-900 text-stone-400">
                          {testReport.outgoing_connections.map((conn, idx) => (
                            <tr key={idx}>
                              <td className="py-1">{conn.timestamp}</td>
                              <td className="py-1">{conn.client}</td>
                              <td className="py-1 text-amber-400" dir="ltr">{conn.path}</td>
                              <td className="py-1 text-emerald-400" dir="ltr">{conn.destination}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Honest Limitations Report */}
                  <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>گزارش صادقانه محدودیت‌های سامانه (System Limitations)</span>
                    </div>
                    <ul className="text-xs text-stone-300 space-y-1 pr-4 list-disc">
                      {testReport.limitations_report.map((lim, idx) => (
                        <li key={idx}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: REUSE MANIFESTO & OPEN-SOURCE ARCHITECTURE ==================== */}
        {activeTab === "manifesto" && (
          <div className="space-y-6">
            <div className="bg-stone-900 border border-stone-800 p-6 rounded-2xl space-y-4">
              <div className="border-b border-stone-800 pb-3">
                <h2 className="text-lg font-bold text-stone-100 flex items-center gap-2">
                  <FileCode2 className="w-5 h-5 text-amber-400" />
                  <span>مانیفست بازاستفاده از ابزارهای متن‌باز (Open-Source Reuse Manifesto)</span>
                </h2>
                <p className="text-xs text-stone-400 mt-1">
                  طبق الزامات صریح پروژه، هیچ جزئی از صفر نوشته نشده است و از ابزارهای نگهداری‌شده و استانداردهای جهانی استفاده گردیده است:
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Tool 1: HTTPX */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">httpx (Python)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      projectdiscovery/httpx inspired
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    مسئول اتصالات مقاوم شبکه، مدیریت استخر اتصال، بازتلاش‌های چندباره (Retry) با مهلت طولانی (Long Timeout)، هدایت خودکار تغییرمسیرها، و تست متغیرهای http، https، www و non-www.
                  </p>
                </div>

                {/* Tool 2: DNSX & DNSPYTHON */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">dnsx / dnspython</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      projectdiscovery/dnsx
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    پرس‌وجوی صریح کارسازهای دی‌ان‌اس داخلی (Shecan 10.202.10.202، Electro 185.51.200.2، سامانه 403 و لوکال‌هاست) بدون کوچکترین نشت به دی‌ان‌اس‌های خارجی مانند گوگل یا کلودفلر.
                  </p>
                </div>

                {/* Tool 3: Headless Browser */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">Playwright Headless Chromium</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      scrapy-playwright / headless browser
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    آخرین سنگر راستی‌آزمایی پیش از مردود اعلام کردن هر سایت؛ بارگذاری جاوااسکریپت و رندر صفحات وب برای جلوگیری قطعی از خطای مرگ کاذب (False Dead).
                  </p>
                </div>

                {/* Tool 4: Katana & Scrapy */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">Katana / Scrapy Crawler Logic</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      projectdiscovery/katana
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    خزش عمودی مبتنی بر BFS، نرمال‌سازی URLها، جلوگیری از حلقه‌های نامتناهی (Loop Prevention)، تفکیک پسوندهای اجرایی، کنترل عمق و پشتیبانی کامل از Pause/Resume.
                  </p>
                </div>

                {/* Tool 5: pyahocorasick */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">pyahocorasick + Hazm Normalizer</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      WojciechMula/pyahocorasick
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    اتوماتون آلت-کوراسیک زبان C با ذخیره‌سازی سریالایز شده روی دیسک؛ تطبیق همزمان هزاران واژه و هشتگ فارسی و انگلیسی با یکبار پیمایش متن در مرتبه زمانی O(n).
                  </p>
                </div>

                {/* Tool 6: SQLite FTS5 */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">SQLite FTS5 (BM25 Engine)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      SQLite 3.40+ Virtual Table
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    ایندکس کامل متنی سبک و فوق‌سریع با الگوریتم رتبه‌بندی BM25، استخراج برش‌های متنی (Snippets) با هایلایت عبارت و ذخیره دقیق آدرس‌های زیرپوشه.
                  </p>
                </div>

                {/* Tool 7: CheckFiltering & Fingerprints */}
                <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400 font-mono text-sm">
                      CheckFiltering & Blocking-Fingerprints
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300">
                      hatamiarash7 / mafalamanero
                    </span>
                  </div>
                  <p className="text-stone-300 leading-relaxed">
                    شناسایی دقیق رنج پالایش ملی (10.10.34.0/24)، آی‌فریم‌های تزریقی پیوندها (peyvandha.ir)، و عبارات سانسور قانونی حتی در صورت بازگشت کد HTTP 200.
                  </p>
                </div>
              </div>

              {/* Configured Domestic Resolvers List */}
              <div className="bg-stone-950 border border-stone-800 p-4 rounded-xl space-y-2 text-xs">
                <div className="font-bold text-stone-200">
                  کارسازهای دی‌ان‌اس داخلی مجاز و صریح در تمامی ابزارها:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 font-mono">
                  {connectivity?.domestic_resolvers?.map((r) => (
                    <div key={r.ip} className="bg-stone-900 p-2 rounded border border-stone-800 flex items-center justify-between">
                      <span className="text-amber-400">{r.ip}</span>
                      <span className="text-stone-400 text-[11px] font-sans">{r.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-stone-800/80 bg-stone-950 py-4 px-4 text-center text-xs text-stone-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            طراحی شده برای شرایط شات‌داون کامل اینترنت بین‌الملل • بدون نیاز به هوش مصنوعی سنگین یا اتصالات خارجی
          </span>
          <span className="font-mono text-stone-400">
            Ubuntu Linux • HP ZBook 15 G3 • Drizzle PostgreSQL + SQLite FTS5
          </span>
        </div>
      </footer>
    </div>
  );
}
