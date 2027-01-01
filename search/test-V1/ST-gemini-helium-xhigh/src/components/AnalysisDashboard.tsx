"use client";

import { useMemo, useState } from "react";

type ImplRow = {
  id: string;
  folder: string;
  stack: string;
  runsOffline: boolean;
  testSummary: string;
  rssMb: number | null;
  evidence: string;
  scores: Record<string, number>;
  avg: number;
  note: string;
};

type ComponentEntry = {
  component: string;
  component_name: string;
  role: string;
  source_id: string;
  source_folder: string;
  paths: string[];
  score: number;
  dependencies: string[];
  license: string;
  extraction_difficulty: string;
  evidence: string;
  notes: string;
};

type Props = {
  summary: {
    repo: string;
    commit: string;
    folder: string;
    totalSizeMB: number;
    totalFiles: number;
    recommendedBase: string;
    runnerUpBase: string;
    componentLabels: { key: string; label: string; weight: string }[];
    implementations: ImplRow[];
    duplicates: { a: string; b: string; jaccard: number; pathOverlap: number; diffFiles: number; summary: string }[];
  };
  components: ComponentEntry[];
  reportMd: string;
  assemblyMd: string;
  nativeTests: {
    imp03: { id: string; tests: Record<string, { pass?: boolean }>; peak_rss_kb?: number; cli_blocks_loopback?: boolean } | null;
    imp14: { id: string; tests: Record<string, { pass?: boolean }>; peak_rss_kb?: number; gate_safety?: { unconfigured_fails_closed?: boolean; international_canary_blocks?: boolean } } | null;
  };
};

function scoreBadge(val: number) {
  if (val >= 5) return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (val === 4) return "bg-sky-500/20 text-sky-300 border-sky-500/40";
  if (val === 3) return "bg-amber-500/20 text-amber-300 border-amber-500/40";
  if (val === 2) return "bg-orange-500/20 text-orange-300 border-orange-500/40";
  if (val === 1) return "bg-rose-500/25 text-rose-300 border-rose-500/50";
  return "bg-slate-800 text-slate-500 border-slate-700";
}

function evidenceBadge(ev: string) {
  if (ev.includes("VERIFIED")) return "bg-emerald-950 text-emerald-300 border-emerald-700/60";
  if (ev.includes("READ")) return "bg-sky-950 text-sky-300 border-sky-700/60";
  return "bg-amber-950 text-amber-300 border-amber-700/60";
}

export default function AnalysisDashboard({ summary, components, reportMd, assemblyMd, nativeTests }: Props) {
  const [tab, setTab] = useState<"matrix" | "components" | "tests" | "report" | "assembly">("matrix");
  const [showNames, setShowNames] = useState(true);
  const [sortBy, setSortBy] = useState<"avg" | "A" | "L" | "id">("avg");

  const sortedImpls = useMemo(() => {
    const arr = [...summary.implementations];
    arr.sort((x, y) => {
      if (sortBy === "id") return x.id.localeCompare(y.id);
      if (sortBy === "avg") return y.avg - x.avg;
      return (y.scores[sortBy] ?? 0) - (x.scores[sortBy] ?? 0) || y.avg - x.avg;
    });
    return arr;
  }, [summary.implementations, sortBy]);

  const offlineCount = summary.implementations.filter((i) => i.runsOffline).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-emerald-400 mb-1">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
              فاز تحلیل و گزارش (فقط خواندنی — هیچ پیاده‌سازی ادغام یا تغییر داده نشده است)
            </div>
            <h1 className="text-xl font-bold text-white">
              گزارش مقایسه ۱۵ پیاده‌سازی موتور جست‌وجوی زمان قطعی
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 dir-ltr text-right">
              مخزن: <code className="text-slate-300">{summary.folder}</code> — کامیت{" "}
              <code className="text-slate-300">{summary.commit.slice(0, 10)}</code> —{" "}
              {summary.totalFiles.toLocaleString("fa-IR")} فایل ({summary.totalSizeMB} MB)
            </p>
          </div>
          <nav className="flex flex-wrap gap-2 text-sm">
            {[
              ["matrix", "ماتریس امتیازها"],
              ["components", "اجزای قابل استفاده"],
              ["tests", "نتایج کیت آزمون"],
              ["report", "REPORT.md"],
              ["assembly", "ASSEMBLY_PLAN.md"],
            ].map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setTab(k as typeof tab)}
                className={`px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                  tab === k
                    ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200 font-semibold"
                    : "bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-500"
                }`}
              >
                {lbl}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {/* Top KPI cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4">
            <div className="text-xs text-emerald-300">پایه پیشنهادی (Base)</div>
            <div className="text-2xl font-bold text-white mt-1">{summary.recommendedBase}</div>
            <div className="text-xs text-slate-300 mt-1">۱۱/۱۲ آزمون زنده با stdlib، بدون pickle</div>
          </div>
          <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-4">
            <div className="text-xs text-sky-300">گزینه دوم (Runner-up Base)</div>
            <div className="text-2xl font-bold text-white mt-1">{summary.runnerUpBase}</div>
            <div className="text-xs text-slate-300 mt-1">میانگین ۴.۲ — پروکسی تک‌درگاهی و UI ماژولار</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-xs text-slate-400">اجرای بومی آفلاین بدون wheel</div>
            <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
              {offlineCount} از {summary.implementations.length}
            </div>
            <div className="text-xs text-slate-400 mt-1">فقط IMP-03 و IMP-14 روی Python stdlib</div>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4">
            <div className="text-xs text-rose-300">یافته‌های بحرانی</div>
            <div className="text-2xl font-bold text-rose-200 mt-1">۰ پشتیبانی آپارات/بله</div>
            <div className="text-xs text-slate-300 mt-1">XSS واقعی در IMP-11؛ بدون فایل .so / Chromium در گیت</div>
          </div>
        </section>

        {tab === "matrix" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">مرتب‌سازی:</span>
                {[
                  ["avg", "میانگین کل"],
                  ["A", "A: موتور تایید"],
                  ["L", "L: امنیت"],
                  ["id", "شناسه"],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setSortBy(k as typeof sortBy)}
                    className={`px-2.5 py-1 rounded border cursor-pointer ${
                      sortBy === k
                        ? "bg-slate-700 border-slate-500 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNames}
                  onChange={(e) => setShowNames(e.target.checked)}
                  className="accent-emerald-500"
                />
                نمایش نام پوشه (در امتیازدهی نادیده گرفته شده)
              </label>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-800/80 text-slate-300 border-b border-slate-700">
                  <tr>
                    <th className="p-2.5 sticky right-0 bg-slate-800 z-10">شناسه</th>
                    {showNames && <th className="p-2.5">پوشه</th>}
                    <th className="p-2.5">اجرای آفلاین</th>
                    {summary.componentLabels.map((c) => (
                      <th key={c.key} className="p-2 text-center" title={`${c.label} (${c.weight})`}>
                        {c.key}
                      </th>
                    ))}
                    <th className="p-2.5 text-center">میانگین</th>
                    <th className="p-2.5">نتیجه تست / یادداشت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {sortedImpls.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-800/40 ${
                        row.id === summary.recommendedBase ? "bg-emerald-950/15" : ""
                      }`}
                    >
                      <td className="p-2.5 font-bold whitespace-nowrap sticky right-0 bg-slate-900/95">
                        {row.id}
                        {row.id === summary.recommendedBase && (
                          <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            پایه
                          </span>
                        )}
                      </td>
                      {showNames && (
                        <td className="p-2.5 font-mono text-[11px] text-slate-300 whitespace-nowrap" dir="ltr">
                          {row.folder}
                        </td>
                      )}
                      <td className="p-2.5 whitespace-nowrap">
                        {row.runsOffline ? (
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            بله (stdlib)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-400 border border-slate-700">
                            خیر
                          </span>
                        )}
                      </td>
                      {summary.componentLabels.map((c) => {
                        const v = row.scores[c.key] ?? 0;
                        return (
                          <td key={c.key} className="p-1.5 text-center">
                            <span className={`inline-flex h-6 w-6 items-center justify-center rounded border tabular-nums font-semibold ${scoreBadge(v)}`}>
                              {v}
                            </span>
                          </td>
                        );
                      })}
                      <td className="p-2.5 text-center font-bold text-white tabular-nums">{row.avg.toFixed(1)}</td>
                      <td className="p-2.5 text-slate-300 min-w-[260px]">
                        <div className="font-medium text-slate-200">{row.testSummary}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{row.note}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h2 className="text-sm font-bold text-white mb-3">جفت‌های نزدیک به یکسان و دودمان کدها</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {summary.duplicates.map((d) => (
                  <div key={`${d.a}-${d.b}`} className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-3">
                    <div className="font-bold text-sky-300">
                      {d.a} ↔ {d.b}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      Jaccard: {d.jaccard.toFixed(3)} | همپوشانی نام: {(d.pathOverlap * 100).toFixed(1)}% | تفاوت: {d.diffFiles} فایل
                    </div>
                    <p className="text-slate-300 mt-1.5 leading-relaxed">{d.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === "components" && (
          <section className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {components.map((comp, idx) => (
                <div key={`${comp.component}-${comp.source_id}-${idx}`} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-xs font-bold px-2 py-0.5 rounded bg-slate-800 text-emerald-300 ml-2">
                        {comp.component}
                      </span>
                      <span className="font-semibold text-sm text-white">{comp.component_name}</span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded border whitespace-nowrap ${evidenceBadge(comp.evidence)}`}>
                      {comp.evidence}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                    <span>منبع: <strong className="text-slate-200">{comp.source_id}</strong></span>
                    <span>امتیاز: <strong className="text-emerald-300">{comp.score}/5</strong></span>
                    <span>استخراج: <strong className="text-amber-300">{comp.extraction_difficulty}</strong></span>
                  </div>
                  {comp.paths.length > 0 && (
                    <div className="bg-slate-950 rounded-lg border border-slate-800 p-2 font-mono text-[11px] text-slate-300 space-y-0.5" dir="ltr">
                      {comp.paths.slice(0, 4).map((p) => (
                        <div key={p}>{p}</div>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-300 leading-relaxed">{comp.notes}</p>
                  <div className="text-[11px] text-slate-400">
                    مجوز: {comp.license} | وابستگی‌ها: {comp.dependencies.join("، ") || "ندارد"}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "tests" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              { label: "IMP-03 (S-claude-fable-5.2-max) — Python API زنده", data: nativeTests.imp03 },
              { label: "IMP-14 (S-mistral-5-flash-max) — CLI زنده", data: nativeTests.imp14 },
            ].map(({ label, data }) => (
              <div key={label} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">{label}</h2>
                  {data?.peak_rss_kb && (
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 tabular-nums">
                      RAM: {(data.peak_rss_kb / 1024).toFixed(1)} MB
                    </span>
                  )}
                </div>
                <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg overflow-hidden">
                  {data &&
                    Object.entries(data.tests).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between px-3 py-2 text-xs bg-slate-950/50">
                        <span className="font-mono text-slate-300" dir="ltr">
                          {k}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            v.pass
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                          }`}
                        >
                          {v.pass ? "PASS" : "FAIL / WARN"}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === "report" && (
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="text-xs text-slate-400 mb-3">محتوای خام فایل <code>analysis/REPORT.md</code></div>
            <pre className="whitespace-pre-wrap text-xs leading-7 text-slate-200 font-sans overflow-x-auto">
              {reportMd}
            </pre>
          </section>
        )}

        {tab === "assembly" && (
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="text-xs text-slate-400 mb-3">محتوای خام فایل <code>analysis/ASSEMBLY_PLAN.md</code></div>
            <pre className="whitespace-pre-wrap text-xs leading-7 text-slate-200 font-sans overflow-x-auto">
              {assemblyMd}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
}
