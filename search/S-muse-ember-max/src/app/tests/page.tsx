"use client";

import { useState } from "react";
import { api, faNum, Card, Btn, Empty } from "@/components/ui";

interface TestResult {
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
}

export default function TestsPage() {
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [summary, setSummary] = useState<{ passed: number; total: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState("");

  const run = async () => {
    setRunning(true);
    setErr("");
    try {
      const r = await api("/api/tests", { method: "POST" });
      setResults(r.results);
      setSummary({ passed: r.passed, total: r.total });
    } catch (e) {
      setErr(String(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">آزمون‌های پذیرش</h1>

      <Card title="اجرای آزمون‌ها">
        <p className="text-sm text-zinc-400 leading-relaxed mb-3">
          آزمون‌ها روی <b>صفحات ساختگی محلی (mock)</b> اجرا می‌شوند: صفحهٔ سالم، صفحهٔ بسیار کند،
          صفحهٔ با دارایی‌های خراب، صفحهٔ کپچا، صفحهٔ فیلترینگ با HTTP 200، و صفحه‌ای که عبارت
          «pytorch» چهار لینک عمیق‌تر دارد. هیچ اتصال خروجی برقرار نمی‌شود و{" "}
          <b>دادهٔ آزمون هرگز وارد پایگاه دادهٔ واقعی نمی‌شود</b> (موتور بررسی با fetcher ساختگی و
          خزش با ذخیره‌ساز درون‌حافظه‌ای کار می‌کند).
        </p>
        <Btn variant="primary" onClick={run} disabled={running}>
          {running ? "در حال اجرا…" : "اجرای همهٔ آزمون‌ها"}
        </Btn>
        {err && <div className="text-red-400 text-sm mt-2">خطا: {err}</div>}
        {summary && (
          <div
            className={`mt-3 rounded-xl px-4 py-2 text-sm border ${
              summary.passed === summary.total
                ? "bg-emerald-950/50 border-emerald-800 text-emerald-300"
                : "bg-red-950/50 border-red-800 text-red-300"
            }`}
          >
            نتیجه: {faNum(summary.passed)} از {faNum(summary.total)} آزمون قبول شد.
          </div>
        )}
      </Card>

      {results && (
        <Card title="جزئیات">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">آزمون</th>
                  <th className="text-right py-2 px-2">انتظار</th>
                  <th className="text-right py-2 px-2">واقعیت</th>
                  <th className="text-right py-2 px-2">نتیجه</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                    <td className="py-2 px-2">{r.name}</td>
                    <td className="py-2 px-2 text-zinc-400 text-xs" dir="ltr">
                      {r.expected}
                    </td>
                    <td className="py-2 px-2 text-zinc-400 text-xs" dir="ltr">
                      {r.actual}
                    </td>
                    <td className="py-2 px-2">
                      {r.pass ? (
                        <span className="text-emerald-400 font-bold">قبول ✓</span>
                      ) : (
                        <span className="text-red-400 font-bold">مردود ✕</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {!results && !err && (
        <Empty text="هنوز اجرا نشده است. دکمهٔ بالا را بزنید." />
      )}
    </div>
  );
}
