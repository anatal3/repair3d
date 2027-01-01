import Link from "next/link";
import { db } from "@/db";
import { sites, checkHistory, pages } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { stats } from "@/lib/search";
import { getMarkWorkingSet } from "@/lib/effective";
import { StatusBadge } from "@/components/StatusBadge";
import BatchCheck from "@/components/BatchCheck";
import { Globe2, FileText, History, Zap, ShieldAlert, Rocket, ArrowLeft, Database, WifiOff, BookOpenCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const s = await stats();
  const recent = await db
    .select({
      id: checkHistory.id,
      checkedAt: checkHistory.checkedAt,
      outcome: checkHistory.outcome,
      httpStatus: checkHistory.httpStatus,
      loadTimeMs: checkHistory.loadTimeMs,
      reason: checkHistory.reason,
      siteId: sites.id,
      siteUrl: sites.url,
      siteName: sites.name,
    })
    .from(checkHistory)
    .innerJoin(sites, eq(sites.id, checkHistory.siteId))
    .where(eq(sites.deleted, false))
    .orderBy(desc(checkHistory.checkedAt))
    .limit(8);
  const unreachable = await db.select({ count: sql<number>`count(*)::int` }).from(sites).where(sql`deleted = false AND status = 'unreachable'`);
  const unverified = await db.select({ count: sql<number>`count(*)::int` }).from(sites).where(sql`deleted = false AND status = 'unverified'`);
  const manual = await getMarkWorkingSet([]);

  const cards = [
    { label: "سایت‌های نمایه‌شده", value: s.sites.toLocaleString("fa-IR"), icon: Globe2, tone: "text-amber-300", href: "/sites" },
    { label: "صفحات اسکن‌شده و ذخیره‌شده", value: s.pages.toLocaleString("fa-IR"), icon: FileText, tone: "text-teal-300", href: "/sites" },
    { label: "کار می‌کنند", value: (s.statusMap["working"] ?? 0).toLocaleString("fa-IR"), icon: Zap, tone: "text-emerald-300", href: "/sites?status=working" },
    { label: "نامشخص (کپچا/ورود/403)", value: (s.statusMap["unknown"] ?? 0).toLocaleString("fa-IR"), icon: ShieldAlert, tone: "text-amber-300", href: "/sites?status=unknown" },
    { label: "نرسیدنی — نیازمند بررسی مجدد", value: (s.statusMap["unreachable"] ?? 0).toLocaleString("fa-IR"), icon: WifiOff, tone: "text-red-400", href: "/sites?status=unreachable" },
    { label: "فیلترشده (هرگز کار نمی‌کند)", value: (s.statusMap["filtered"] ?? 0).toLocaleString("fa-IR"), icon: ShieldAlert, tone: "text-purple-300", href: "/sites?status=filtered" },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="card sweep relative overflow-hidden px-6 py-7 md:px-9 md:py-9">
        <div className="pointer-events-none absolute -left-10 -top-10 h-52 w-52 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-teal-400/10 blur-3xl" />
        <p className="text-[.72rem] font-semibold uppercase tracking-widest text-amber-400/90">Iran National Intranet · Shutdown-Only</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-black leading-[1.35] text-[#f5f1e4] md:text-4xl">
          وقتی اینترنت جهانی قطع است،<br />
          <span className="text-amber-400">اینجاست که کارها پیدا می‌شوند.</span>
        </h1>
        <p className="mt-3 max-w-2xl text-[.9rem] leading-7 text-[#c9c6b8]">
          کویر سایت‌هایی را که واقعاً در شبکهٔ ملی کار می‌کنند پیدا، راستی‌آزمایی، برچسب‌گذاری و نمایه می‌کند —
          فقط از منابع داخلی: پایگاه اولیهٔ این پروژه، لینک‌های صفحات تأییدشده، منابعی که شما اضافه می‌کنید و
          <span className="mono text-[.8em]"> search.bertina.ir</span>. هیچ داده‌ای به هیچ سرویس خارجی ارسال نمی‌شود.
        </p>
        <form action="/search" className="mt-5 flex max-w-2xl flex-wrap items-center gap-2">
          <input name="q" placeholder="یک عبارت بنویسید… مثلاً pytorch" className="input h-12 flex-1 text-lg" aria-label="عبارت جستجو" />
          <button type="submit" className="btn btn-primary h-12 px-5 text-base">جستجو <ArrowLeft size={17} /></button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[.75rem] text-[#a8a698]">
          <span className="inline-flex items-center gap-1.5"><Database size={13} /> {s.sites.toLocaleString("fa-IR")} دامنه از منابع معتبر داخلی</span>
          <span className="inline-flex items-center gap-1.5"><BookOpenCheck size={13} /> {s.checks.toLocaleString("fa-IR")} بررسی ثبت‌شده</span>
          {s.manualWorking > 0 && <span className="inline-flex items-center gap-1.5 text-amber-300"><Zap size={13} /> {s.manualWorking.toLocaleString("fa-IR")} ثبت دستی «کار می‌کند»</span>}
        </div>
      </section>

      {/* Stat cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card group p-4 transition-all hover:border-amber-500/40">
            <c.icon size={17} className={`${c.tone} mb-2 transition-transform group-hover:-translate-y-0.5`} />
            <div className="text-2xl font-black tabular-nums text-[#f5f1e4]">{c.value}</div>
            <div className="mt-1 text-[.68rem] leading-5 text-[#a8a698]">{c.label}</div>
          </Link>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Recent checks */}
        <section className="card lg:col-span-3">
          <div className="flex items-center justify-between border-b hairline px-5 py-3.5">
            <h2 className="inline-flex items-center gap-2 text-[.95rem] font-bold"><History size={16} className="text-amber-400" /> آخرین بررسی‌ها</h2>
            <BatchCheck status="unreachable" />
          </div>
          <div className="overflow-x-auto">
            {recent.length === 0 ? (
              <p className="px-5 py-8 text-center text-[.85rem] text-[#8b887a]">هنوز بررسی‌ای ثبت نشده است. از صفحه‌ی «سایت‌ها» دکمهٔ «بررسی اکنون» را بزنید.</p>
            ) : (
              <table className="w-full">
                <thead><tr><th className="th">سایت</th><th className="th">نتیجه</th><th className="th">HTTP</th><th className="th">زمان</th><th className="th">ثبت</th></tr></thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id}>
                      <td className="td max-w-[220px]"><Link href={`/sites/${r.siteId}`} className="block truncate font-semibold text-[#e9e5d8] hover:text-amber-300">{r.siteName ?? new URL(r.siteUrl).hostname}</Link><span className="mono block truncate text-[.62rem] text-[#7d7a6e]">{r.siteUrl}</span></td>
                      <td className="td"><StatusBadge status={r.outcome} /></td>
                      <td className="td mono text-[.75rem]">{r.httpStatus ?? "—"}</td>
                      <td className="td mono text-[.75rem]">{r.loadTimeMs != null ? `${r.loadTimeMs}ms` : "—"}</td>
                      <td className="td whitespace-nowrap text-[.7rem] text-[#8b887a]">{new Date(r.checkedAt).toLocaleString("fa-IR", { hour: "2-digit", minute: "2-digit", month: "numeric", day: "numeric" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Side column: top tags + pending work */}
        <aside className="space-y-5 lg:col-span-2">
          <section className="card">
            <div className="border-b hairline px-5 py-3.5"><h2 className="text-[.95rem] font-bold">نیازمند اقدام</h2></div>
            <div className="space-y-3 px-5 py-4 text-[.83rem]">
              <div className="flex items-center justify-between gap-3"><span className="text-[#c9c6b8]">بررسی‌نشده (اولیه)</span><span className="mono font-bold text-slate-300">{(unverified[0]?.count ?? 0).toLocaleString("fa-IR")}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="text-[#c9c6b8]">نرسیدنی (منتظر تلاش مجدد)</span><span className="mono font-bold text-red-300">{(unreachable[0]?.count ?? 0).toLocaleString("fa-IR")}</span></div>
              <div className="flex items-center justify-between gap-3"><span className="text-[#c9c6b8]">خزش‌های فعال</span><span className="mono font-bold text-teal-300">{s.activeJobs.toLocaleString("fa-IR")}</span></div>
              <div className="border-t hairline pt-3"><BatchCheck status="unverified" /></div>
            </div>
          </section>
          <section className="card">
            <div className="border-b hairline px-5 py-3.5"><h2 className="text-[.95rem] font-bold">پرکاربردترین برچسب‌ها</h2></div>
            <div className="flex flex-wrap gap-1.5 px-5 py-4">
              {s.topTags.length === 0 && <span className="text-[.8rem] text-[#8b887a]">هنوز برچسبی ثبت نشده — با اسکن صفحات پر می‌شود.</span>}
              {s.topTags.map((t) => (
                <span key={t.word} className="chip">#{t.word} <b className="mono text-amber-300">{t.n}</b></span>
              ))}
            </div>
          </section>
          <section className="card border-amber-500/30">
            <div className="px-5 py-4 text-[.78rem] leading-7 text-[#c9c6b8]">
              <p className="flex items-center gap-2 font-bold text-amber-300"><Rocket size={14} /> قانون طلایی</p>
              <p className="mt-1">هیچ سایتی به‌صرفِ کندی، ناقص‌بودن، یا پاسخ‌ندادنِ موقت «مرده» اعلام نمی‌شود. صفحهٔ فیلترینگ حتی با HTTP 200 هرگز «کار می‌کند» شمرده نمی‌شود.</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
