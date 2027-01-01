"use client";

import { Card } from "@/components/ui";

interface ReuseRow {
  feature: string;
  tool: string;
  how: string;
  license: string;
}

/**
 * "Show what you will reuse before coding" — the reuse map.
 * Written before the implementation; every row below is what the code does.
 */
const REUSE: ReuseRow[] = [
  {
    feature: "بررسی زنده‌بودن سایت (HTTP probing)",
    tool: "projectdiscovery/httpx",
    how: "همان راهبرد: چند تلاش، دنبال‌کردن redirect، ثبت وضعیت و زمان. با Node http/https + lookup سفارشی پیاده شد؛ باینری httpx را می‌توان در tools/ گذاشت و فراخوانی کرد.",
    license: "MIT",
  },
  {
    feature: "حل DNS با DNS داخلی صریح",
    tool: "projectdiscovery/dnsx",
    how: "dns.Resolver با setServers روی DNSهای داخلی (TIC، IPM، برتینا، رادار، بگزَر، شکن، مخابرات) — معادل dnsx -resolver. هیچ DNS خارجی هرگز استفاده نمی‌شود.",
    license: "MIT",
  },
  {
    feature: "تشخیص فیلترینگ",
    tool: "hatamiarash7/CheckFiltering + blocking-fingerprints",
    how: "IPهای مسدود 10.10.34.34–36 در پاسخ DNS/اتصال + اثر صفحهٔ مسدود (iframe تزریقی به 10.10.34.36 و متن فارسی مسدود) — حتی با HTTP 200.",
    license: "MIT",
  },
  {
    feature: "خزش عمیق و استخراج لینک",
    tool: "projectdiscovery/katana",
    how: "BFS با عمق و سقف صفحهٔ قابل تنظیم، اجتناب از حلقه، توقف/ادامه. استخراج لینک از href؛ ایده‌های katana (عمق، JS) در خزش داخلی پیاده شد.",
    license: "MIT",
  },
  {
    feature: "استخراج متن اصلی صفحه",
    tool: "adbar/trafilatura",
    how: "استخراج سبک به سبک trafilatura: حذف script/style/nav، ترجیح main/article، نرمال‌سازی فاصله‌ها. نسخهٔ کامل trafilatura در باندل آفلاین قابل جایگزینی است.",
    license: "MIT",
  },
  {
    feature: "برچسب‌گذاری چندالگویی",
    tool: "WojciechMula/pyahocorasick",
    how: "خودکار Aho-Corasick با همان الگوریتم در TypeScript؛ واژه‌نامه در جدول dictionary ذخیره (معادل persist روی دیسک) و خودکار در حافظه ساخته می‌شود.",
    license: "BSD-3",
  },
  {
    feature: "نرمال‌سازی فارسی",
    tool: "roshan-research/hazm",
    how: "قواعد نرمالایزر Hazm: ي→ی، ك→ک، حذف اعراب، نیم‌فاصله به مرز واژه — یکسان روی واژه‌نامه، متن صفحه و عبارت جستجو.",
    license: "GPL-3.0",
  },
  {
    feature: "جستجوی تمام‌متن",
    tool: "SQLite FTS5 (طرح)",
    how: "معادل PostgreSQL: ستون tsvector + ایندکس GIN و trigram روی متن نرمال‌شده؛ جدول‌های pages/links/check_history/tags/user_overrides دقیقاً مطابق طرح FTS5.",
    license: "—",
  },
  {
    feature: "زمان‌بندی بررسی مجدد",
    tool: "louislam/uptime-kuma",
    how: "بررسی دوره‌ای سایت‌های دسترس‌ناپذیر/ناشناخته با فاصلهٔ قابل تنظیم (پیش‌فرض ۶ ساعت) — همان ایدهٔ مانیتورینگ uptime-kuma.",
    license: "MIT",
  },
  {
    feature: "تشخیص تغییر محتوا",
    tool: "dgtlmoon/changedetection.io",
    how: "هش SHA-256 محتوای هر صفحه در pages.content_hash ذخیره می‌شود تا خزش بعدی تغییر را ببیند.",
    license: "Apache-2.0",
  },
  {
    feature: "پایگاه دادهٔ اولیه",
    tool: "bootmortis/iran-hosted-domains · MiravaOrg/Mirava · chocolate4u/Iran-v2ray-rules · iran.chabokan.net · radio.9craft.ir",
    how: "فهرست اولیه از همین منابع ساخته شد (همه «تأییدنشده»)؛ درون‌ریزی فهرست چسبانده‌شده و استخراج خودکار لینک از صفحهٔ دایرکتوری هم پشتیبانی می‌شود.",
    license: "متنوع (عمومی)",
  },
  {
    feature: "منبع جستجوی زنده",
    tool: "search.bertina.ir",
    how: "تنها منبع خارجیِ مجاز: https://search.bertina.ir/search?q={query} — نتایجش به‌عنوان بذر خزش استفاده می‌شود و اتصالش در گزارش ثبت می‌گردد.",
    license: "—",
  },
  {
    feature: "موتور جستجوی کامل (ارزیابی شد)",
    tool: "yacy/yacy_search_server",
    how: "ارزیابی شد؛ به‌خاطر نیاز به JVM و حافظهٔ بالا روی HP ZBook و کنترل کامل روی گیت قطعی، خزش/ایندکس داخلی سبک‌تر انتخاب شد. YaCy برای ایده‌های peer-to-peer مرجع است.",
    license: "GPL-2.0",
  },
  {
    feature: "مدل تصمیم‌گیری (فقط ایده)",
    tool: "superagents-lab/jev-search",
    how: "به‌صراحت وابسته نیست — به سرویس خارجی نیاز دارد. فقط برای ایده‌های رتبه‌بندی استفاده شد؛ برنامه بدون هیچ سرویس خارجی کار می‌کند.",
    license: "—",
  },
];

export default function ArchitecturePage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">معماری و ابزارهای قابل استفادهٔ مجدد</h1>

      <Card title="نقشهٔ استفادهٔ مجدد (قبل از کدنویسی نوشته شد)">
        <p className="text-sm text-zinc-400 leading-relaxed mb-3">
          این برنامه از صفر طراحی نشده است. برای هر قابلیت، ابتدا مخازن و ابزارهای نگهداشته‌شدهٔ
          متن‌باز خوانده شد و همان‌ها به‌صورت کتابخانه، ابزار یا کد سازگارشده استفاده شدند. فقط
          جایی که هیچ‌کدام جا نمی‌شد، کد جدید نوشته شد — و دلیلش در جدول آمده است.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-zinc-500 text-xs border-b border-zinc-800">
                <th className="text-right py-2 px-2">قابلیت</th>
                <th className="text-right py-2 px-2">ابزار/مخزن</th>
                <th className="text-right py-2 px-2">نحوهٔ استفاده</th>
                <th className="text-right py-2 px-2">مجوز</th>
              </tr>
            </thead>
            <tbody>
              {REUSE.map((r, i) => (
                <tr key={i} className="border-b border-zinc-900 align-top hover:bg-zinc-900/50">
                  <td className="py-2 px-2 font-bold whitespace-nowrap">{r.feature}</td>
                  <td className="py-2 px-2 text-sky-400 text-xs" dir="ltr">
                    {r.tool}
                  </td>
                  <td className="py-2 px-2 text-zinc-400 text-xs leading-relaxed">{r.how}</td>
                  <td className="py-2 px-2 text-zinc-500 text-xs" dir="ltr">
                    {r.license}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="طرح ذخیره‌سازی و برچسب‌گذاری">
        <ul className="text-sm text-zinc-400 space-y-2 list-disc pr-5 leading-relaxed">
          <li>
            خودکار Aho-Corasick روی واژه‌نامهٔ فارسی/انگلیسی ساخته می‌شود؛ واژه‌نامه در جدول{" "}
            <code dir="ltr">dictionary</code> ذخیره است (معادل persist روی دیسک) و خودکار در حافظه
            cache می‌شود تا بارگذاری فوری باشد.
          </li>
          <li>
            جدول‌ها: <code dir="ltr">sites</code>، <code dir="ltr">pages</code> (متن + FTS)،{" "}
            <code dir="ltr">links</code>، <code dir="ltr">check_history</code>،{" "}
            <code dir="ltr">tags</code>، <code dir="ltr">overrides</code> (بازبینی‌های دائمی کاربر)،{" "}
            <code dir="ltr">crawl_jobs</code>، <code dir="ltr">verify_jobs</code>،{" "}
            <code dir="ltr">connections</code>، <code dir="ltr">settings</code>.
          </li>
          <li>
            بازبینی‌ها دائمی‌اند: «برچسب اشتباه» آن برچسب را برای URL/دامنه سرکوب می‌کند؛ «حذف»
            برای همیشه می‌ماند؛ «فعال دستی» بر موتور اولویت دارد.
          </li>
          <li>
            واژه‌نامه را می‌توان پیش از باندل‌کردن از مجموعه‌داده‌های NER/خبری فارسی در Hugging
            Face غنی کرد — در زمان اجرا هیچ مدل سنگینی لازم نیست.
          </li>
        </ul>
      </Card>

      <Card title="باندل آفلاین (نصب روی Ubuntu)">
        <ol className="text-sm text-zinc-400 space-y-2 list-decimal pr-5 leading-relaxed">
          <li>پیش از قطعی: <code dir="ltr">npm ci --offline</code> با کش npm آماده، سپس <code dir="ltr">npm run build</code> و اسکریپت بذر (<code dir="ltr">src/db/seed.ts</code>) برای ساخت پایگاه دادهٔ اولیه.</li>
          <li>خروجی <code dir="ltr">.next/</code> + دامپ PostgreSQL را روی HP ZBook کپی کنید؛ هیچ به‌روزرسانی/بررسی خارجی در زمان اجرا انجام نمی‌شود.</li>
          <li>برنامه فقط روی localhost اجرا می‌شود (<code dir="ltr">npm run start</code>)؛ فونت‌ها سیستمی‌اند و هیچ CDNای در بیلد نیست.</li>
          <li>ابزارهای باینری (httpx، dnsx، katana) را می‌توان کنار برنامه گذاشت؛ موتور داخلی بدون آن‌ها هم کار می‌کند.</li>
        </ol>
      </Card>

      <Card title="قوانین سخت">
        <ul className="text-sm text-zinc-400 space-y-2 list-disc pr-5 leading-relaxed">
          <li>بدون گوگل، بدون DNS خارجی، بدون CDN، API، فونت یا بررسی به‌روزرسانی خارجی.</li>
          <li>منابع کشف فقط: پایگاه دادهٔ اولیه، لینک‌های صفحات تأییدشده، منابع افزوده‌شدهٔ شما، و برتینا.</li>
          <li>حالت عادی/آزمایشی وجود ندارد؛ اگر اتصال بین‌المللی شناسایی شود، هشدار نمایش داده می‌شود و (در حالت سخت‌گیرانه) هیچ‌چیز ثبت نمی‌شود.</li>
          <li>فقط محتوای عمومی؛ بدون دور زدن ورود، کپچا یا ضدربات؛ بدون حدس نام/مسیر؛ فایل دانلودشده هرگز اجرا نمی‌شود؛ نرخ محدود رعایت می‌شود.</li>
        </ul>
      </Card>
    </div>
  );
}
