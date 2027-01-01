"use client";

import { CheckCircle2, Cpu, HardDriveDownload, PackageCheck, ShieldCheck } from "lucide-react";
import { ToolsStatus, toFaNum } from "@/lib/types";

interface Props {
  tools: ToolsStatus;
}

const REUSE_ROWS = [
  {
    feature: "جستجوی تمام‌متن محلی",
    repo: "SQLite FTS5 (sqlite3 توکار پایتون ۳.۱۱)",
    license: "Public Domain",
    mode: "استفادهٔ مستقیم هسته",
    note: "نمایهٔ مجازی pages_fts با توکنایزر unicode61 و بسط دوگانهٔ نیم‌فاصله برای پاسخ آنی کمتر از ۱۰ میلی‌ثانیه.",
  },
  {
    feature: "برچسب‌زنی سریع واژگان دوزبانه",
    repo: "WojciechMula/pyahocorasick + roshan-research/hazm",
    license: "BSD-3-Clause / MIT",
    mode: "باینری C چرخ آفلاین + نرمال‌ساز فارسی",
    note: "اتوماتون ذخیره‌شده روی دیسک (data/tagger_automaton.pkl) با نرمال‌سازی ی/ي، ک/ك و نیم‌فاصله و غنی‌سازی از دسته‌بندی‌های خبری/NER فارسی.",
  },
  {
    feature: "پرس‌وجوی DNS داخلی و تشخیص فیلترینگ",
    repo: "projectdiscovery/dnsx + dnspython + hatamiarash7/CheckFiltering + IR-Dns-Scanner",
    license: "MIT / ISC",
    mode: "باینری آفلاین dnsx (-duc) + کتابخانه",
    note: "تنظیم صریح DNSهای داخلی/سیستمی، حذف خودکار DNSهای خارجی (مانند 8.8.8.8) و تشخیص رنج فیلترینگ 10.10.34.0/24.",
  },
  {
    feature: "بررسی زنده بودن و کاوش HTTP/HTTPS",
    repo: "projectdiscovery/httpx + OONI blocking-fingerprints",
    license: "MIT",
    mode: "باینری آفلاین httpx (-duc -auth=false)",
    note: "آزمون ماتریس http/https و با/بدون www با مهلت طولانی و تشخیص iframe فیلترینگ حتی با کد HTTP 200.",
  },
  {
    feature: "خزش عمیق و کشف پیوندها",
    repo: "projectdiscovery/katana + صف توقف/ادامه SQLite",
    license: "MIT",
    mode: "باینری آفلاین katana (-duc)",
    note: "استخراج پیوندها تا عمق دلخواه بدون حدس مسیر، همراه با جلوگیری از حلقهٔ بی‌پایان و قابلیت توقف/ادامه.",
  },
  {
    feature: "مرورگر بدون رابط گرافیکی و پایش منابع شکسته",
    repo: "microsoft/playwright-python + System /usr/bin/chromium",
    license: "Apache-2.0 / BSD",
    mode: "اجرای آفلاین بدون تله‌متری",
    note: "رندر صفحات جاوااسکریپتی (مانند برتینا) و ثبت منابع شکسته CSS/JS/تصویر برای تگ #ناقص بدون رد کردن سایت فعال.",
  },
  {
    feature: "استخراج متن تمیز و بخش‌بندی صفحات",
    repo: "adbar/trafilatura + BeautifulSoup4/lxml + ایده‌های PersianCrawler",
    license: "Apache-2.0 / MIT",
    mode: "کتابخانهٔ آفلاین چرخ پایتون",
    note: "استخراج بدنهٔ اصلی مقاله، سرفصل‌ها (#anchor) و پوشه‌های مخازن نرم‌افزاری (مانند زیرپوشهٔ pytorch).",
  },
  {
    feature: "پایگاه‌دادهٔ اولیهٔ پیش از قطعی و فونت محلی",
    repo: "bootmortis/iran-hosted-domains, MiravaOrg/Mirava, chocolate4u/Iran-v2ray-rules, awesome-iran, chabokan, radio.9craft.ir",
    license: "MIT / GPL-3.0 (دادهٔ عمومی)",
    mode: "بستهٔ آفلاین offline_bundle/seeds و Vazirmatn WOFF2",
    note: "شروع تمام رکوردها با وضعیت بررسی‌نشده (unverified) و بارگذاری فونت وزیرمتن به‌صورت کاملاً محلی.",
  },
  {
    feature: "ارزیابی و عدم وابستگی به سرویس ابری/سنگین",
    repo: "yacy/yacy_search_server و superagents-lab/jev-search",
    license: "GPL-2.0 / MIT",
    mode: "بررسی شد — عدم وابستگی در زمان اجرا",
    note: "YaCy نیازمند JVM سنگین و فاقد تشخیص فیلترینگ ایران و قفل قطعی است؛ Jev وابسته به APIهای خارجی (Search1API/Cloudflare/OpenAI) است و صرفاً الگوی گزارش وضعیت چندمسیره از آن الهام گرفته شد.",
  },
];

export function ReuseAndBundleView({ tools }: Props) {
  return (
    <div className="space-y-6">
      {/* Hardware & Runtime Readiness */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-100">
              وضعیت باینری‌ها و کتابخانه‌های بستهٔ آفلاین (ویژهٔ HP ZBook 15 G3 — Ubuntu)
            </h2>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            بدون نیاز به اینترنت، گوگل، CDN یا بررسی بروزرسانی (-duc)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "SQLite FTS5", ok: Boolean(tools.sqlite_fts5), sub: `نسخه ${tools.sqlite_fts5}` },
            {
              label: "اتوماتون pyahocorasick",
              ok: tools.automaton_patterns > 0,
              sub: `${toFaNum(tools.automaton_patterns)} الگو / ${toFaNum(tools.automaton_tags)} تگ`,
            },
            { label: "ProjectDiscovery httpx", ok: tools.httpx_binary, sub: "offline_bundle/bin/httpx" },
            { label: "ProjectDiscovery dnsx", ok: tools.dnsx_binary, sub: "offline_bundle/bin/dnsx" },
            { label: "ProjectDiscovery katana", ok: tools.katana_binary, sub: "offline_bundle/bin/katana" },
            { label: "مرورگر بدون رابط Chromium", ok: tools.headless_chromium, sub: "/usr/bin/chromium" },
            { label: "Trafilatura + BS4/lxml", ok: Boolean(tools.trafilatura), sub: `نسخه ${tools.trafilatura}` },
            { label: "فونت محلی وزیرمتن", ok: true, sub: "/fonts/vazirmatn/*.woff2" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-200">{item.label}</span>
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    item.ok ? "text-emerald-400" : "text-rose-400"
                  }`}
                />
              </div>
              <div className="ltr-mono mt-1.5 text-xs text-slate-400">{item.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Reuse Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <PackageCheck className="h-5 w-5 text-sky-400" />
          <h3 className="text-base font-bold text-slate-100">
            جدول شفاف بازاستفاده از پروژه‌های متن‌باز و رعایت مجوزها (قبل از کدنویسی)
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 pl-4 font-semibold">بخش / قابلیت</th>
                <th className="py-3 px-4 font-semibold">ابزار / مخزن بازاستفاده‌شده</th>
                <th className="py-3 px-4 font-semibold">مجوز</th>
                <th className="py-3 px-4 font-semibold">نحوهٔ ادغام</th>
                <th className="py-3 pr-4 font-semibold">توضیح فنی و چرایی کد مکمل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {REUSE_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-800/30">
                  <td className="py-3.5 pl-4 font-medium text-slate-200">{row.feature}</td>
                  <td className="ltr-mono py-3.5 px-4 text-xs text-sky-300">{row.repo}</td>
                  <td className="ltr-mono py-3.5 px-4 text-xs text-emerald-300">{row.license}</td>
                  <td className="py-3.5 px-4 text-xs text-amber-200">{row.mode}</td>
                  <td className="py-3.5 pr-4 text-xs leading-6 text-slate-300">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offline Install Guide for HP ZBook 15 G3 */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center gap-2">
            <HardDriveDownload className="h-5 w-5 text-amber-400" />
            <h3 className="text-base font-bold text-slate-100">
              راه‌اندازی آفلاین از روی فلش/دیسک در Ubuntu (HP ZBook 15 G3)
            </h3>
          </div>
          <p className="mb-3 text-xs leading-6 text-slate-300">
            تمامی چرخ‌های پایتون (<span className="ltr-mono">offline_bundle/wheels/*.whl</span>)، باینری‌های
            لینوکس ۶۴ بیتی (<span className="ltr-mono">httpx, dnsx, katana</span>)، فونت وزیرمتن و فهرست‌های اولیه
            در بستهٔ آفلاین ذخیره شده‌اند:
          </p>
          <pre className="ltr-mono overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs leading-6 text-emerald-300">
{`chmod +x ./offline_bundle/install_offline_ubuntu.sh
./offline_bundle/install_offline_ubuntu.sh
NEXT_TELEMETRY_DISABLED=1 npm run start -- -H 127.0.0.1 -p 3000`}
          </pre>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h3 className="text-base font-bold text-slate-100">
              کدهای اختصاصی نوشته‌شده (صرفاً جاهایی که ابزار آماده‌ای نبود)
            </h3>
          </div>
          <ul className="space-y-2 text-xs leading-6 text-slate-300">
            <li>
              • <strong>قفل قطعی بین‌الملل (Shutdown Guard):</strong> جلوگیری مطلق از ثبت داده هنگام برقراری اینترنت بین‌الملل بدون تماس با گوگل یا DNS خارجی.
            </li>
            <li>
              • <strong>آبشار «هرگز سایت بازشدنی را مرده اعلام نکن»:</strong> ترکیب چند DNS داخلی، چهار حالت آدرس‌دهی و مرورگر بدون رابط گرافیکی با برچسب‌زنی خودکار <span className="ltr-mono">#کند</span> و <span className="ltr-mono">#ناقص</span>.
            </li>
            <li>
              • <strong>بازنویسی دائمی کاربر (Permanent Overrides):</strong> اولویت دائمی حذف سایت، حذف تگ اشتباه و تایید دستی «فعال بودن» بر خروجی موتور.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
