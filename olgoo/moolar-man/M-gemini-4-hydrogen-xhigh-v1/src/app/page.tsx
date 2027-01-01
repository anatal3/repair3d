import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await db.execute(sql`select 1`);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#e6ebed]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#d3dadf] bg-[#17202e] px-4 py-2 text-xs text-white sm:text-sm">
        <div className="flex items-center gap-2">
          <span className="inline-block size-2.5 rounded-full bg-[#ffcb2e]" />
          <span className="font-bold">الگوکش پیراهن مردانه مولر و زون (M. Müller &amp; Sohn)</span>
          <span className="hidden text-slate-300 sm:inline">— خروجی تک‌فایل آفلاین در <code dir="ltr" className="text-[#ffcb2e]">olgoo/shirt-mueller/dist/index.html</code></span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/shirt-mueller/index.html"
            download="shirt-mueller-offline.html"
            className="rounded bg-[#ffcb2e] px-2.5 py-1 font-semibold text-[#17202e] hover:bg-[#f3b900]"
          >
            دانلود نسخهٔ تک‌فایل آفلاین
          </a>
          <a
            href="/shirt-mueller/REPORT.md"
            target="_blank"
            rel="noreferrer"
            className="rounded border border-slate-500 px-2.5 py-1 text-slate-200 hover:border-white hover:text-white"
          >
            گزارش فنی و آزمون‌ها
          </a>
        </div>
      </div>
      <iframe
        src="/shirt-mueller/index.html"
        title="برنامهٔ الگوکشی پیراهن مردانه مولر و زون"
        className="min-h-0 w-full flex-1 border-0 bg-white"
      />
    </div>
  );
}
