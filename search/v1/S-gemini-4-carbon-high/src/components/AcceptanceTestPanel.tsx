"use client";

import { useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  Lock,
  Network,
  Play,
  XCircle,
} from "lucide-react";
import { AcceptanceSuiteReport, toFaNum } from "@/lib/types";

export function AcceptanceTestPanel() {
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<AcceptanceSuiteReport | null>(null);
  const [error, setError] = useState("");

  async function runSuite() {
    setRunning(true);
    setError("");
    try {
      const resp = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run-acceptance-tests" }),
      });
      const data = (await resp.json()) as AcceptanceSuiteReport & {
        error_fa?: string;
      };
      if (data.assertions) {
        setReport(data);
      } else {
        setError(data.error_fa || "خطا در اجرای آزمون‌های پذیرش محلی.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای شبکه محلی");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-emerald-400" />
              <h2 className="text-lg font-bold text-slate-100">
                آزمون‌های پذیرش اجباری (ایزوله‌شده روی سرور محلی 127.0.0.1)
              </h2>
            </div>
            <p className="text-xs leading-6 text-slate-300">
              این آزمون یک وب‌سرور محلی موقت روی <span className="ltr-mono">127.0.0.1</span> و یک پایگاه‌دادهٔ
              کاملاً مجزا در <span className="ltr-mono">/tmp</span> ایجاد می‌کند، تمامی سناریوها (صفحهٔ سالم، بسیار
              کند، دارای منابع شکسته، CAPTCHA، فیلترینگ HTTP 200، کشف دقیق{" "}
              <span className="ltr-mono">pytorch</span> در عمق ۴ پیوند و بازنویسی‌های دائمی) را با ابزارهای واقعی
              می‌آزماید و با هش <span className="ltr-mono">SHA-256</span> ثابت می‌کند هیچ دادهٔ آزمایشی وارد
              پایگاه‌دادهٔ اصلی نشده است.
            </p>
          </div>

          <button
            type="button"
            onClick={runSuite}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/50 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                در حال اجرای آزمون‌های پذیرش (حدود ۲۵ ثانیه)...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                اجرای زندهٔ آزمون‌های پذیرش
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {report && (
        <>
          {/* Summary Banner */}
          <div
            className={`rounded-2xl border p-5 ${
              report.all_passed
                ? "border-emerald-500/40 bg-emerald-950/30"
                : "border-rose-500/40 bg-rose-950/30"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {report.all_passed ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                ) : (
                  <XCircle className="h-7 w-7 text-rose-400" />
                )}
                <div>
                  <h3 className="text-base font-bold text-white">
                    {report.all_passed
                      ? "تمامی آزمون‌های پذیرش با موفقیت کامل پاس شدند!"
                      : "برخی از آزمون‌ها با خطا مواجه شدند"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    موفق: {toFaNum(report.passed_count)} از {toFaNum(report.total_count)} مورد — زمان کل اجرا:{" "}
                    {toFaNum(report.duration_ms)} میلی‌ثانیه
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-300">
                  <Lock className="h-3.5 w-3.5" />
                  <span>عدم دستکاری پایگاه‌دادهٔ اصلی (SHA-256 یکسان):</span>
                </div>
                <div className="ltr-mono mt-1 text-[11px] text-slate-400">
                  {report.real_db_sha256_after.slice(0, 32)}...
                </div>
              </div>
            </div>
          </div>

          {/* Assertions List */}
          <div className="grid gap-3">
            {report.assertions.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {item.passed ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-slate-100">
                        {item.title_fa}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {item.details}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.passed
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {item.passed ? "قبول (PASS)" : "رد (FAIL)"}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-3 border-t border-slate-800/70 pt-2 text-xs">
                  <span className="text-slate-400">
                    مقدار واقعی:{" "}
                    <code className="ltr-mono rounded bg-slate-950 px-1.5 py-0.5 text-sky-300">
                      {item.actual}
                    </code>
                  </span>
                  <span className="text-slate-400">
                    مقدار مورد انتظار:{" "}
                    <code className="ltr-mono rounded bg-slate-950 px-1.5 py-0.5 text-emerald-300">
                      {item.expected}
                    </code>
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Outgoing Connections Logged During Test */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
            <div className="mb-3 flex items-center gap-2">
              <Network className="h-5 w-5 text-sky-400" />
              <h3 className="text-sm font-bold text-slate-100">
                گزارش شفاف تمام اتصالات ثبت‌شده در طول آزمون ({toFaNum(report.outgoing_connections.length)} مورد — صرفاً 127.0.0.1)
              </h3>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60">
              <table className="w-full text-right text-xs">
                <thead className="sticky top-0 bg-slate-950 text-slate-400">
                  <tr className="border-b border-slate-800">
                    <th className="p-2.5">ابزار</th>
                    <th className="p-2.5">مقصد</th>
                    <th className="p-2.5">هدف</th>
                    <th className="p-2.5">وضعیت</th>
                    <th className="p-2.5">تأخیر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {report.outgoing_connections.map((c, idx) => (
                    <tr key={idx}>
                      <td className="ltr-mono p-2.5 text-amber-300">{c.tool}</td>
                      <td className="ltr-mono p-2.5 text-sky-300">{c.destination}</td>
                      <td className="p-2.5 text-slate-300">{c.purpose}</td>
                      <td className="ltr-mono p-2.5 text-emerald-300">{c.status}</td>
                      <td className="p-2.5 text-slate-400">{toFaNum(c.latency_ms)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
