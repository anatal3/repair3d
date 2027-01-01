"use client";

import { useEffect, useState } from "react";
import SearchTab from "./SearchTab";
import SitesTab from "./SitesTab";
import SourcesTab from "./SourcesTab";
import StatusTab from "./StatusTab";
import { api, fa, STATUS } from "./shared";

type Summary = { connected: boolean; networkUp: boolean; counts: { status: string; n: number }[]; totals: { pages: number; links: number; overrides: number } };
const TABS = [["search", "جستجو"], ["sites", "پایگاه سایت‌ها"], ["sources", "منابع"], ["status", "اتصال‌ها و تنظیمات"]] as const;

export default function App() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("search");
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    const load = () => api<Summary>("/api/status").then(setSummary).catch(() => {});
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, []);

  const connected = summary?.connected ?? false;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-4">
        <h1 className="text-2xl font-extrabold text-teal-800">جستجوی اینترانت</h1>
        <p className="text-sm text-stone-600">فقط برای زمان قطع اینترنت بین‌الملل — سایت‌هایی که واقعاً باز می‌شوند را پیدا، بررسی و برچسب‌گذاری می‌کند.</p>
      </header>

      {connected && (
        <div role="alert" className="mb-4 rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-900">
          <p className="text-lg font-bold">⚠ اتصال بین‌الملل شناسایی شد</p>
          <p className="text-sm">تا وقتی اینترنت بین‌الملل وصل است، هیچ بررسی، کاوش یا تغییری ثبت نمی‌شود. فقط می‌توانید داده‌های قبلی را ببینید.</p>
        </div>
      )}

      {summary && !summary.networkUp && (
        <div role="alert" className="mb-4 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-900">
          <p className="text-lg font-bold">شبکه‌ی خود این دستگاه قطع است</p>
          <p className="text-sm">هیچ DNS داخلی پاسخ نمی‌دهد. کاوش و بررسی متوقف است و هیچ سایتی «بی‌پاسخ» ثبت نمی‌شود؛ با برگشت شبکه خودکار ادامه می‌یابد. اگر اینترنت داخلی وصل است، DNSها را در تنظیمات عوض کنید.</p>
        </div>
      )}

      {summary && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          {Object.entries(STATUS).map(([key, s]) => (
            <span key={key} className={`rounded-full px-3 py-1 ${s.style}`}>
              {s.label}: {fa(summary.counts.find((c) => c.status === key)?.n ?? 0)}
            </span>
          ))}
          <span className="rounded-full bg-stone-100 px-3 py-1">صفحه‌ی نمایه‌شده: {fa(summary.totals.pages)}</span>
        </div>
      )}

      <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-stone-200">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            aria-current={tab === key}
            className={`cursor-pointer whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${tab === key ? "border-teal-700 text-teal-800" : "border-transparent text-stone-500 hover:text-stone-800"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <main>
        <div hidden={tab !== "search"}><SearchTab connected={connected} /></div>
        {tab === "sites" && <SitesTab />}
        {tab === "sources" && <SourcesTab />}
        {tab === "status" && <StatusTab />}
      </main>
    </div>
  );
}
