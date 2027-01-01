"use client";

import { useCallback, useEffect, useState } from "react";
import { JobsView, ReportView, SettingsView } from "./other-views";
import { SearchView } from "./search-view";
import { api, Button, messageOf, Notice, type State } from "./shared";
import { SitesView } from "./sites-view";

const TABS = [["search", "جستجو"], ["sites", "سایت‌ها"], ["jobs", "خزش‌ها"], ["report", "گزارش"], ["settings", "تنظیمات"]] as const;
type Tab = (typeof TABS)[number][0];

export function App() {
  const [tab, setTab] = useState<Tab>("search");
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [probing, setProbing] = useState(false);

  const refresh = useCallback(() => {
    api<State>("state").then((s) => { setState(s); setError(""); }).catch((e) => setError(messageOf(e)));
  }, []);
  useEffect(() => {
    refresh();
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 3000);
    return () => clearInterval(timer);
  }, [refresh]);

  const probe = async () => {
    setProbing(true);
    try { await api("gate", {}); } catch (e) { setError(messageOf(e)); }
    setProbing(false);
    refresh();
  };

  const gate = state?.gate;
  return (
    <div className="mx-auto max-w-4xl px-4 pb-16">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 py-6">
        <h1 className="text-[26px] font-black text-brand">جُستار</h1>
        <nav aria-label="بخش‌ها" className="flex flex-wrap gap-1">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 ${tab === id ? "bg-brand font-bold text-white" : "text-muted hover:bg-brand-soft"}`}>{label}</button>
          ))}
        </nav>
      </header>
      <div className="mb-6 space-y-3">
        {error && <Notice tone="bad">{error}</Notice>}
        {!state && !error && <Notice tone="warn">موتور محلی در حال آماده شدن است…</Notice>}
        {gate && (
          <Notice tone={gate.canWrite ? "good" : gate.state === "international" ? "bad" : "warn"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span><b>{gate.canWrite ? "آماده" : gate.state === "checking" ? "صبر کنید" : "ثبت خاموش است"}:</b> {gate.message}</span>
              <Button onClick={probe} disabled={probing}>{probing ? "در حال بررسی…" : "بررسی دوباره"}</Button>
            </div>
          </Notice>
        )}
      </div>
      <main>
        {/* Search stays mounted so its results survive a visit to another tab. */}
        <div hidden={tab !== "search"}><SearchView state={state} refresh={refresh} /></div>
        {tab === "sites" && <SitesView state={state} refresh={refresh} />}
        {tab === "jobs" && <JobsView state={state} refresh={refresh} />}
        {tab === "report" && <ReportView />}
        {tab === "settings" && state && <SettingsView state={state} refresh={refresh} />}
      </main>
    </div>
  );
}
