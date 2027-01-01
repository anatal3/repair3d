"use client";

import { useState } from "react";
import {
  AlertTriangle,
  GlobeLock,
  History,
  Info,
  Save,
  Server,
  ShieldAlert,
} from "lucide-react";
import {
  OverrideRecord,
  ProbeLog,
  ResolverState,
  toFaNum,
} from "@/lib/types";

interface Props {
  resolvers: ResolverState;
  overrides: OverrideRecord[];
  connections: ProbeLog[];
  limitations: string[];
  internationalConnected: boolean;
  onRefreshStatus: () => Promise<void>;
}

export function NetworkAndAuditPanel({
  resolvers,
  overrides,
  connections,
  limitations,
  internationalConnected,
  onRefreshStatus,
}: Props) {
  const [customInput, setCustomInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null,
  );

  async function handleSaveResolvers(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const resp = await fetch("/api/engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save-resolvers",
          resolvers: customInput,
        }),
      });
      const data = (await resp.json()) as {
        ok: boolean;
        error_fa?: string;
      };
      if (data.ok) {
        setFeedback({
          ok: true,
          msg: "فهرست سرورهای DNS داخلی با موفقیت در تنظیمات ثبت شد.",
        });
        await onRefreshStatus();
      } else {
        setFeedback({
          ok: false,
          msg: data.error_fa || "خطا در ذخیرهٔ تنظیمات DNS",
        });
      }
    } catch {
      setFeedback({ ok: false, msg: "خطای ارتباط با موتور محلی" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Explicit Domestic DNS Section */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-3 flex items-center gap-2">
          <Server className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-bold text-slate-100">
            مدیریت صریح سرورهای DNS داخلی و سیستمی (ممنوعیت مطلق DNS خارجی)
          </h2>
        </div>

        <p className="mb-4 text-xs leading-6 text-slate-300">
          در تمامی ابزارها (<span className="ltr-mono">dnsx -r</span>،{" "}
          <span className="ltr-mono">httpx -r</span>،{" "}
          <span className="ltr-mono">katana -r</span> و{" "}
          <span className="ltr-mono">dnspython</span>) صرفاً از سرورهای زیر به صورت
          صریح استفاده می‌شود. هرگونه DNS خارجی (مانند گوگل یا کلودفلر) حتی اگر در{" "}
          <span className="ltr-mono">/etc/resolv.conf</span> سیستم باشد به صورت خودکار
          حذف می‌گردد.
        </p>

        {resolvers.system_rejected_foreign.length > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <strong>حذف خودکار DNS خارجی از فایل سیستم:</strong> آدرس‌های غیرمجاز{" "}
              <span className="ltr-mono font-bold">
                {resolvers.system_rejected_foreign.join(", ")}
              </span>{" "}
              در <span className="ltr-mono">/etc/resolv.conf</span> شناسایی و مسدود شدند و
              هرگز توسط هیچ ابزاری استفاده نمی‌شوند.
            </div>
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {resolvers.resolvers.map((ip) => (
            <span
              key={ip}
              className="ltr-mono rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-3 py-1.5 text-xs font-medium text-emerald-200"
            >
              {ip}:53
            </span>
          ))}
        </div>

        <form onSubmit={handleSaveResolvers} className="space-y-3 border-t border-slate-800 pt-4">
          <label className="block text-xs font-semibold text-slate-300">
            افزودن DNS سفارشی داخلی یا سازمانی (هر خط یا کاما یک IP — ذخیره صرفاً در حالت قطعی بین‌الملل):
          </label>
          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="مثال: 217.218.127.127, 192.168.1.1"
              autoComplete="off"
              spellCheck={false}
              className="ltr-mono min-w-[260px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4 text-emerald-400" />
              ثبت سرورهای DNS اولویت‌دار
            </button>
          </div>
          {feedback && (
            <div
              className={`rounded-xl p-2.5 text-xs ${
                feedback.ok
                  ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {feedback.msg}
            </div>
          )}
        </form>
      </div>

      {/* Outgoing Connections Honest Audit */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GlobeLock className="h-5 w-5 text-sky-400" />
            <h3 className="text-base font-bold text-slate-100">
              ممیزی شفاف تمام اتصالات خروجی ({toFaNum(connections.length)} مورد اخیر)
            </h3>
          </div>
          {internationalConnected && (
            <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-[11px] text-rose-300">
              نمایش در حافظه (بدون نوشتن روی دیسک به دلیل اتصال بین‌الملل)
            </span>
          )}
        </div>

        <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70">
          <table className="w-full text-right text-xs">
            <thead className="sticky top-0 bg-slate-950 text-slate-400">
              <tr className="border-b border-slate-800">
                <th className="p-2.5">زمان (UTC)</th>
                <th className="p-2.5">ابزار</th>
                <th className="p-2.5">مقصد</th>
                <th className="p-2.5">DNS استفاده‌شده</th>
                <th className="p-2.5">هدف و توضیحات</th>
                <th className="p-2.5">وضعیت</th>
                <th className="p-2.5">تأخیر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {connections.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    هنوز اتصال خروجی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                connections.map((c, idx) => (
                  <tr key={idx} className="hover:bg-slate-900/50">
                    <td className="ltr-mono p-2.5 text-[11px] text-slate-400">
                      {c.timestamp}
                    </td>
                    <td className="ltr-mono p-2.5 text-amber-300">{c.tool}</td>
                    <td className="ltr-mono p-2.5 text-sky-300">{c.destination}</td>
                    <td className="ltr-mono p-2.5 text-slate-300">
                      {c.resolver_used || "—"}
                    </td>
                    <td className="p-2.5 text-slate-300">
                      {c.purpose}
                      {c.notes ? ` (${c.notes})` : ""}
                    </td>
                    <td className="ltr-mono p-2.5 text-emerald-300">{c.status}</td>
                    <td className="p-2.5 text-slate-400">
                      {toFaNum(c.latency_ms)} ms
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Permanent Overrides + Honest Limitations */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold text-slate-100">
              بازنویسی‌های دائمی کاربر ({toFaNum(overrides.length)})
            </h3>
          </div>
          {overrides.length === 0 ? (
            <p className="text-xs leading-6 text-slate-400">
              هنوز بازنویسی دستی ثبت نشده است. دکمه‌های «حذف همیشگی»، «تگ اشتباه» و
              «علامت‌گذاری به‌عنوان فعال» در کارت نتایج جستجو و جدول سایت‌ها به صورت
              دائمی در جدول <span className="ltr-mono">user_overrides</span> ذخیره
              می‌شوند.
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {overrides.map((ov) => (
                <div
                  key={ov.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-amber-300">
                      {ov.override_type === "delete"
                        ? "حذف همیشگی"
                        : ov.override_type === "wrong_tag"
                          ? `حذف تگ اشتباه (#${ov.tag_value})`
                          : "علامت‌گذاری دائمی به‌عنوان فعال"}
                    </span>
                    <div className="ltr-mono mt-0.5 text-[11px] text-slate-400">
                      [{ov.scope_type}] {ov.scope_value}
                    </div>
                  </div>
                  <span className="ltr-mono text-[11px] text-slate-500">
                    {ov.created_at}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Info className="h-5 w-5 text-rose-400" />
            <h3 className="text-base font-bold text-slate-100">
              گزارش صادقانهٔ محدودیت‌ها و مرزهای اخلاقی
            </h3>
          </div>
          <ul className="space-y-2.5 text-xs leading-6 text-slate-300">
            {limitations.map((lim, i) => (
              <li key={i} className="flex items-start gap-2">
                <AlertTriangle className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{lim}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
