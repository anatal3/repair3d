"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle,
  ExternalLink,
  FolderTree,
  Loader2,
  PlusCircle,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { getStatusMeta, SiteRecord, toFaNum } from "@/lib/types";

interface Props {
  sitesByStatus: Record<string, number>;
  onRefreshParent: () => Promise<void>;
  onGlobalBannerMsg: (msg: string, isErr?: boolean) => void;
}

const STATUS_TABS = [
  { id: "all", label: "همهٔ سایت‌ها" },
  { id: "working", label: "فعال (Working)" },
  { id: "unknown", label: "نامشخص (Unknown)" },
  { id: "unreachable", label: "غیرقابل‌دسترس (Unreachable)" },
  { id: "unverified", label: "بررسی‌نشده (Unverified)" },
  { id: "filtered", label: "فیلترشده (Filtered)" },
];

export function SitesManagerPanel({
  sitesByStatus,
  onRefreshParent,
  onGlobalBannerMsg,
}: Props) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterText, setFilterText] = useState("");
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // Add URL / Directory form
  const [newUrls, setNewUrls] = useState("");
  const [isDirectory, setIsDirectory] = useState(false);
  const [adding, setAdding] = useState(false);

  // Per-row / batch verification busy state
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const fetchSitesData = useCallback(
    async (statusVal: string, filterVal: string) => {
      const qs = new URLSearchParams({
        action: "list-sites",
        status: statusVal,
        filter: filterVal,
        limit: "80",
      });
      const resp = await fetch(`/api/engine?${qs.toString()}`);
      const data = (await resp.json()) as {
        ok: boolean;
        sites?: SiteRecord[];
      };
      return data.ok && data.sites ? data.sites : [];
    },
    [],
  );

  const loadSites = useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await fetchSitesData(statusFilter, filterText);
      setSites(rows);
    } finally {
      setLoadingList(false);
    }
  }, [fetchSitesData, statusFilter, filterText]);

  useEffect(() => {
    let cancelled = false;
    fetchSitesData(statusFilter, filterText)
      .then((rows) => {
        if (!cancelled) {
          setSites(rows);
          setLoadingList(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingList(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchSitesData, statusFilter, filterText]);

  async function handleAddSources(e: React.FormEvent) {
    e.preventDefault();
    if (!newUrls.trim()) return;
    setAdding(true);
    try {
      const resp = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add-source",
          urls: newUrls,
          is_directory: isDirectory,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        added_count?: number;
        error_fa?: string;
      };
      if (data.ok) {
        setNewUrls("");
        onGlobalBannerMsg(
          `${toFaNum(data.added_count || 0)} منبع جدید به پایگاه‌داده افزوده شد.`,
          false,
        );
        await onRefreshParent();
        await loadSites();
      } else {
        onGlobalBannerMsg(
          data.error_fa || "عملیات توسط قفل قطعی بین‌الملل متوقف شد.",
          true,
        );
      }
    } finally {
      setAdding(false);
    }
  }

  async function handleCheckNow(url: string) {
    setBusyUrl(url);
    try {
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
        onGlobalBannerMsg(
          `نتیجهٔ بررسی ${url}: ${data.result.status} — ${data.result.reason}`,
          false,
        );
        await onRefreshParent();
        await loadSites();
      } else {
        onGlobalBannerMsg(
          data.error_fa || "بررسی زنده هنگام اتصال بین‌الملل مجاز نیست.",
          true,
        );
      }
    } finally {
      setBusyUrl(null);
    }
  }

  async function handleBatchVerify(mode: "unverified" | "unreachable") {
    setBatchBusy(true);
    try {
      const resp = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-batch",
          mode,
          batch_size: 5,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        checked?: number;
        error_fa?: string;
      };
      if (data.ok) {
        onGlobalBannerMsg(
          `${toFaNum(data.checked || 0)} سایت در نوبت دسته‌ای بررسی شد.`,
          false,
        );
        await onRefreshParent();
        await loadSites();
      } else {
        onGlobalBannerMsg(data.error_fa || "عملیات متوقف شد.", true);
      }
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleOverride(
    overrideType: "delete" | "mark_working" | "wrong_tag",
    url: string,
    tagValue = "",
  ) {
    const resp = await fetch("/api/engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "override",
        override_type: overrideType,
        url,
        scope_type: "domain",
        tag_value: tagValue,
      }),
    });
    const data = (await resp.json()) as { ok: boolean; error_fa?: string };
    if (data.ok) {
      onGlobalBannerMsg("بازنویسی دائمی کاربر ثبت شد.", false);
      await onRefreshParent();
      await loadSites();
    } else {
      onGlobalBannerMsg(data.error_fa || "ثبت بازنویسی مسدود است.", true);
    }
  }

  return (
    <div className="space-y-6">
      {/* Add URLs or Directory Pages */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-3 flex items-center gap-2">
          <PlusCircle className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-bold text-slate-100">
            افزودن آدرس مستقیم یا صفحهٔ فهرست مرجع (استخراج خودکار پیوندها)
          </h2>
        </div>

        <form onSubmit={handleAddSources} className="space-y-3">
          <textarea
            rows={3}
            value={newUrls}
            onChange={(e) => setNewUrls(e.target.value)}
            placeholder="هر خط یک آدرس وارد کنید؛ مثال: https://iran.chabokan.net/ یا https://mirror.shatel.ir/"
            autoComplete="off"
            spellCheck={false}
            className="ltr-mono w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={isDirectory}
                onChange={(e) => setIsDirectory(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500"
              />
              <FolderTree className="h-4 w-4 text-amber-400" />
              <span>
                این آدرس «صفحهٔ فهرست / دایرکتوری» است (تمام پیوندهای عمومی داخل آن به طور خودکار استخراج و با وضعیت بررسی‌نشده اضافه شوند)
              </span>
            </label>

            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              افزودن به پایگاه‌داده
            </button>
          </div>
        </form>
      </div>

      {/* Filter Bar & Batch Actions */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((t) => {
              const count =
                t.id === "all"
                  ? Object.entries(sitesByStatus)
                      .filter(([k]) => k !== "deleted")
                      .reduce((acc, [, v]) => acc + v, 0)
                  : sitesByStatus[t.id] || 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === t.id
                      ? "bg-emerald-600 text-white"
                      : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  {t.label} ({toFaNum(count)})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleBatchVerify("unverified")}
              disabled={batchBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
            >
              {batchBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              بررسی ۵ سایت بررسی‌نشده
            </button>
            <button
              type="button"
              onClick={() => handleBatchVerify("unreachable")}
              disabled={batchBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              تلاش مجدد روی غیرقابل‌دسترس‌ها
            </button>
          </div>
        </div>

        <div className="mb-4">
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="فیلتر سریع در فهرست دامنه‌ها و میرورهای اولیه (بدون پیشنهاد خودکار)..."
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {loadingList ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-400">
            <Loader2 className="ml-2 h-4 w-4 animate-spin" />
            در حال خواندن پایگاه‌دادهٔ محلی...
          </div>
        ) : (
          <div className="space-y-3">
            {sites.map((s) => {
              const meta = getStatusMeta(s.status);
              const isBusy = busyUrl === s.url;
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 transition hover:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-100">
                          {s.title || s.canonical_domain}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                          منبع: {s.source_origin}
                        </span>
                      </div>

                      <div className="ltr-mono text-xs text-sky-300">
                        {s.url}
                      </div>

                      {s.description && (
                        <p className="text-xs leading-6 text-slate-300">
                          {s.description}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-400">
                        <span>علت وضعیت: {s.status_reason}</span>
                        {s.last_load_time_ms > 0 && (
                          <span>
                            زمان بارگذاری: {toFaNum(s.last_load_time_ms)} ms
                          </span>
                        )}
                        {s.last_checked_at && (
                          <span className="ltr-mono">
                            آخرین بررسی: {s.last_checked_at}
                          </span>
                        )}
                      </div>

                      {s.tags && s.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1.5">
                          {s.tags.map((tg) => (
                            <span
                              key={tg}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] text-emerald-300"
                            >
                              #{tg}
                              <button
                                type="button"
                                title="تگ اشتباه (حذف دائمی این تگ)"
                                onClick={() =>
                                  handleOverride("wrong_tag", s.url, tg)
                                }
                                className="text-slate-400 hover:text-rose-400"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        باز کردن
                      </a>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCheckNow(s.url)}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        بررسی همین الان
                      </button>

                      {s.status !== "working" && (
                        <button
                          type="button"
                          onClick={() => handleOverride("mark_working", s.url)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          علامت‌گذاری فعال
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOverride("delete", s.url)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        حذف همیشگی
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
