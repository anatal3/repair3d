"use client";

import { useEffect, useState } from "react";
import { api, faNum, faDate, Stat, Card, StatusBadge, Empty } from "@/components/ui";
import Link from "next/link";

interface Stats {
  byStatus: Record<string, number>;
  totalSites: number;
  pages: number;
  connections: number;
  tags: number;
  recentChecks: {
    id: number;
    status: string;
    reason: string | null;
    loadMs: number | null;
    checkedAt: string;
    url: string;
  }[];
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState("");

  const load = async () => {
    try {
      setStats(await api("/api/stats"));
    } catch (e) {
      setErr(String(e));
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  if (err) return <Empty text={`خطا در بارگذاری: ${err}`} />;
  if (!stats) return <Empty text="در حال بارگذاری…" />;

  const b = stats.byStatus;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">داشبورد</h1>
        <div className="flex gap-2">
          <Link
            href="/search"
            className="px-3 py-1.5 rounded-lg text-sm bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold"
          >
            جستجوی عمیق
          </Link>
          <Link
            href="/verify"
            className="px-3 py-1.5 rounded-lg text-sm bg-zinc-800 hover:bg-zinc-700 border border-zinc-700"
          >
            بررسی سایت‌ها
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="کل سایت‌های پایگاه داده" value={stats.totalSites} />
        <Stat label="فعال (Working)" value={b.working ?? 0} accent="text-emerald-400" />
        <Stat label="تأییدنشده" value={b.unverified ?? 0} accent="text-zinc-300" />
        <Stat label="صفحات ایندکس‌شده" value={stats.pages} accent="text-sky-400" />
        <Stat label="ناشناخته (Unknown)" value={b.unknown ?? 0} accent="text-amber-400" />
        <Stat label="دسترس‌ناپذیر (Unreachable)" value={b.unreachable ?? 0} accent="text-red-400" />
        <Stat label="فیلترشده (Filtered)" value={b.filtered ?? 0} accent="text-purple-400" />
        <Stat label="برچسب‌های ثبت‌شده" value={stats.tags} accent="text-teal-400" />
      </div>

      <Card title="آخرین بررسی‌ها">
        {stats.recentChecks.length === 0 ? (
          <Empty text="هنوز بررسی‌ای انجام نشده است. از صفحه «بررسی وضعیت» شروع کنید." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                  <th className="text-right py-2 px-2">سایت</th>
                  <th className="text-right py-2 px-2">وضعیت</th>
                  <th className="text-right py-2 px-2">دلیل</th>
                  <th className="text-right py-2 px-2">زمان بارگذاری</th>
                  <th className="text-right py-2 px-2">زمان بررسی</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentChecks.map((c) => (
                  <tr key={c.id} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                    <td className="py-2 px-2" dir="ltr">
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-400 hover:underline text-xs"
                      >
                        {c.url}
                      </a>
                    </td>
                    <td className="py-2 px-2">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-2 px-2 text-zinc-400 text-xs" dir="ltr">
                      {c.reason ?? "—"}
                    </td>
                    <td className="py-2 px-2 text-zinc-400">
                      {c.loadMs !== null ? `${faNum(c.loadMs)} م‌ث` : "—"}
                    </td>
                    <td className="py-2 px-2 text-zinc-500 text-xs">{faDate(c.checkedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="منابع کشف (فقط همین‌ها)">
        <ul className="text-sm text-zinc-400 space-y-1 list-disc pr-5">
          <li>پایگاه داده اولیه (فهرست‌های عمومی گیت‌هاب + چابکان + 9craft)</li>
          <li>لینک‌های پیدا شده در صفحات تأییدشده</li>
          <li>منابعی که خودتان اضافه می‌کنید (افزودن URL / فهرست / صفحهٔ دایرکتوری)</li>
          <li dir="ltr" className="text-left">https://search.bertina.ir/search?q={"{"}query{"}"}</li>
        </ul>
        <p className="text-xs text-zinc-500 mt-2">
          هیچ منبع دیگری وجود ندارد. هیچ DNS خارجی، CDN، فونت یا API خارجی استفاده نمی‌شود.
        </p>
      </Card>
    </div>
  );
}
