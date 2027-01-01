import { BookOpenCheck, ShieldCheck, AlertTriangle, Package, Wrench, Database, Ban, FileCode2 } from "lucide-react";

export const metadata = { title: "گزارش بازاستفاده و محدودیت‌ها — کویر" };

const REUSED: { name: string; url: string; license: string; role: string; how: string }[] = [
  { name: "bootmortis/iran-hosted-domains", url: "https://github.com/bootmortis/iran-hosted-domains", license: "MIT", role: "داده (پایگاه اولیه)", how: "فایل src/data/adsl_tci.txt (≈۹۹۰۰ دامنهٔ داخلی TCI) مستقیم در seed.json وارد شد؛ به‌همراه فهرست‌های tld-ir. پروانه در پوشهٔ مجوزها همراه باندل است." },
  { name: "MiravaOrg/Mirava (mirrors_list.yaml)", url: "https://github.com/MiravaOrg/Mirava", license: "MIT", role: "داده (آینه‌های مخازن داخلی)", how: "۷۸ آینهٔ داخلی (Ubuntu/Debian/PyPI/npm/Maven/Docker…) با نام و توضیح parse و وارد پایگاه شد — برای کوئری‌هایی مثل pytorch حیاتی است." },
  { name: "chocolate4u/Iran-v2ray-rules", url: "https://github.com/chocolate4u/Iran-v2ray-rules", license: "MIT", role: "داده (فهرست دامنهٔ داخلی)", how: "منبع بالادست آن v2fly/domain-list-community است؛ فایل‌های category-{bank,bourse,education,gov,media,insurance,forums}-ir مستقیماً وارد seed شدند." },
  { name: "v2fly/domain-list-community", url: "https://github.com/v2fly/domain-list-community", license: "MIT", role: "داده", how: "همان دادهٔ بالادست v2ray-rules؛ استفاده مستقیم برای دقت و حذف واسطه." },
  { name: "projectdiscovery/httpx (concept)", url: "https://github.com/projectdiscovery/httpx", license: "MIT", role: "الگوریتم", how: "ماتریس تلاش https/http × host/www × چند resolver + long timeout + تشخیص عنوان/status؛ پیاده‌سازی با undici و lookup صریح (بدون اجرای باینری). dns.Resolver.setServers معادل صریحِ --resolver در httpx است." },
  { name: "projectdiscovery/dnsx (concept)", url: "https://github.com/projectdiscovery/dnsx", license: "MIT", role: "الگوریتم", how: "resolve4 صریح با هر resolver داخلی به‌صورت جدا؛ در صورت شکست همه → unreachable." },
  { name: "projectdiscovery/katana (concept)", url: "https://github.com/projectdiscovery/katana", license: "MIT", role: "الگوریتم", how: "کرال BFS با depth/pages limit، robots.txt (Disallow + Crawl-delay)، per-host rate-limit، حذف URL تکراری/حلقه. دانلود فایل اجرا نمی‌شود؛ فقط text/html ≤۵۱۲KB." },
  { name: "hatamiarash7/CheckFiltering (concept)", url: "https://github.com/hatamiarash7/CheckFiltering", license: "MIT", role: "الگوریتم", how: "تشخیص صفحهٔ فیلترینگ با HTTP 200: اثرانگشت محتوایی قابل‌تنظیم + تطبیق بازهٔ ۱۰.۱۰.۳۴.۰/۲۴ + iframe تزریق‌شده. هیچ‌کدام «کار می‌کند» شمرده نمی‌شود." },
  { name: "mafalamanero/blocking-fingerprints (concept)", url: "https://github.com/mafalamanero/blocking-fingerprints", license: "Apache-2.0", role: "داده/روش", how: "فهرست fingerprintها در تنظیمات کاشته و توسعه‌پذیر شد (بدون کراول خارجی)." },
  { name: "WojciechMula/pyahocorasick", url: "https://github.com/WojciechMula/pyahocorasick", license: "BSD-2-Clause", role: "جایگزین پیاده‌سازی‌شده", how: "پیاده‌سازی مستقل Aho-Corasick در TypeScript با همان معناشناسی؛ اتوماتا روی دیسک (.cache/tagger-automaton.v1.json) pickle می‌شود تا لود فوری باشد — دقیقاً همان نقش pickle در pyahocorasick. در باندل نهایی پایتون، pyahocorasick کتابخانهٔ واقعی خواهد بود." },
  { name: "adbar/trafilatura (concept)", url: "https://github.com/adbar/trafilatura", license: "Apache-2.0", role: "الگوریتم", how: "استخراج متن اصلی از HTML (حذف script/style/noscript/comment، decode نهادها، نرمال‌سازی فاصلهٔ سفید) — نسخهٔ سبک اختصاصی. خروجی برای FTS و تگ‌گذاری استفاده می‌شود." },
  { name: "PostgreSQL FTS + GIN (to_tsvector/plainto_tsquery)", url: "https://www.postgresql.org/docs/current/textsearch.html", license: "PostgreSQL License", role: "زیرساخت جستجو", how: "جایگزین SQLite FTS5: ایندکس GIN روی to_tsvector('simple', norm_text) + GIN ساخته‌شده؛ معناشناسی MATCH مشابه FTS5. نگاشت مستقیم به FTS5 در اجرا ممکن است (اسکیمای معادل در README باندل آمده)." },
  { name: "hazm (documented rules)", url: "https://github.com/roshan-research/hazm", license: "MIT", role: "الگوریتم", how: "قواعد نرمال‌سازی فارسی (ی/ي، ک/ك، ZWNJ=نیم‌فاصله→فاصله، حذف اعراب و تطویل، یکسان‌سازی ارقام فارسی/عربی با لاتین) مستقیماً روی هر دو سوی دیکشنری و متن اعمال می‌شود." },
  { name: "yacy/yacy_search_server (reference)", url: "https://github.com/yacy/yacy_search_server", license: "LGPL-2.1", role: "مرجع معماری — استفاده نشد", how: "ایدهٔ ایندکس محلی مشترک بین «جستجو» و «مرورگر» گرفتار نشد: جاوا/سرور مجزا، وزن سنگین برای نوت‌بوک آفلاین. کویر یک‌ instance محلی است." },
  { name: "ArchiveBox (reference)", url: "https://github.com/ArchiveBox/ArchiveBox", license: "MIT", role: "مرجع — استفاده نشد", how: "بایگانی کامل صفحات لازم نیست؛ فقط متن + لینک + هش محتوایی نگه داشته می‌شود." },
  { name: "uptime-kuma / changedetection.io", url: "https://github.com/louislam/uptime-kuma", license: "MIT", role: "مرجع — اقتباس", how: "زمان‌بندی بازبینی: «بررسی اکنون» به‌ازای هر سایت + صف بازبینی نرسیدنی‌ها در داشبورد (همان ایده، بدون وابستگی)." },
  { name: "pourmand1376/PersianCrawler (reference)", url: "https://github.com/pourmand1376/PersianCrawler", license: "—", role: "مرجع", how: "ایده‌های بخش‌بندی سایت‌های فارسی (سرفصل/زیربخش) برای آینده؛ در v1 صفحات خام ایندکس می‌شوند." },
];

const NOT_USED: { name: string; why: string }[] = [
  { name: "scrapy / scrapy-playwright / crawl4ai", why: "استک پایتون و مرورگر سنگین؛ در این محیط Next.js/Node هدف بود. معناشناسی آن‌ها (حد عمق/صفحه/robots/rate-limit) مستقل پیاده شد. در باندل آفلاین، katana/httpx ابزارهای واقعی‌اند." },
  { name: "superagents-lab/jev-search", why: "وابسته به سرویس‌های بیرونی — دقیقاً همان چیزی که در قطعی نباید استفاده شود. فقط ایدهٔ «تشخیص تصمیم‌گر» کنار گذاشته شد؛ هیچ کدی برنداشتیم." },
  { name: "yacy_search_server", why: "سرور جاوای مجزا با UI مستقل؛ برای یک ZBook آفلاین و محیط فارسی RTL، وزن و پیچیدگی بی‌مورد." },
  { name: "yt-dlp / AparatChi / smart-dl", why: "دانلود ویدیو از آپارات خارج از دامنهٔ «یافتن و راستی‌آزمایی» است؛ عمداً اجرا نمی‌شود." },
  { name: "ArchiveBox / Mementos", why: "بایگانی کامل صفحات ذخیره‌سازی سنگین و بی‌ربط به نیاز Shutdown دارد." },
  { name: "Google / هر API خارجی / فونت CDN / update check", why: "ممنوعیت قطعی. فونت‌ها فقط سیستم‌عامل (Vazirmatn/Noto/Tahoma در صورت نصب) — بدون فونت خارجی، بدون CDN." },
  { name: "hazm", why: "وابستگی پایتون در مسیر اجرا؛ فقط قواعد مستند نرمال‌سازی بازپیاده‌سازی شد (نه کل کتابخانه)." },
];

const LIMITS: string[] = [
  "مرورگر headless در این باندلِ نمایشی وجود ندارد؛ مرحلهٔ آخر راستی‌آزمایی (مثل katana با Playwright) به‌صورت صریح «headless-unavailable-in-this-build» در تاریخچه ثبت می‌شود — نه اینکه مخفی شود.",
  "PDF/اسفند/آفیس و فایل‌های باینری باز نمی‌شوند (هرگز فایل اجرا نمی‌شود)؛ فقط text/html با سقف ۵۱۲KB.",
  "رمزگذاری صفحات فقط UTF-8 فرض می‌شود؛ صفحات با charset دیگر ممکن است نامفهوم دیده شوند (نامشخص → unknown شمرده می‌شود، نه working).",
  "Postgres FTS جایگزین SQLite FTS5 است (این پلتفرم Postgres می‌دهد). نگاشت: جدول pages + GIN روی to_tsvector('simple', norm_text). هیچ قابلیت FTS حذف نشده است.",
  "fingerprintهای فیلترینگ فهرست باز و قابل‌تنظیم‌اند؛ صفحهٔ فیلترینگ جدیدِ ناشناخته ممکن است از دست نرود ولی working هم شمرده نمی‌شود — در بدترین حالت «unknown» است که رفتاری امن است.",
  "دیکشنری v1 حدود ۷۰۰ کلید فارسی/انگلیسی دارد؛ پیش از باندل نهایی باید با کورپوس NER/اخبار فارسی (مجموعه‌های masoudmarandi و alibakhtiar در Hugging Face) غنی‌سازی شود — فرایند آفلاین، بدون مدل در اجرا.",
  "DNS resolverهای داخلی خارج از شبکهٔ ملی پاسخ نمی‌دهند (طبق طراح)؛ در محیط توسعه همهٔ resolverهای داخلی fail می‌شوند و system جایگزین اجراست — ثبت و لاگ این موضوع همیشه صادقانه می‌ماند.",
  "اگر اینترنت بین‌المللی شناسایی شود، همهٔ نوشتن‌ها (POST/PUT/DELETE) با ۴۲۳ رد می‌شوند و هیچ‌چیزی ثبت نمی‌شود — دقیقاً طبق قانون.",
  "اتوماسیون کرال در این نمونهٔ Next.js در همان process اجرا می‌شود؛ اگر سرور ری‌استارت شود، job نیمه‌تمام در «مکث» می‌ماند و با «ادامه» از frontier ادامه می‌یابد.",
];

const TESTS: { name: string; result: string }[] = [
  { name: "صفحةٔ سالم ۲۰۰ → working", result: "scripts/acceptance.ts" },
  { name: "صفحةٔ بسیار کند (۲ ثانیه) → working + loadTimeMs ثبت", result: "scripts/acceptance.ts" },
  { name: "صفحةٔ خراب‌دارایی (CSS/JS/IMG 404) → working", result: "scripts/acceptance.ts" },
  { name: "صفحةٔ کپچا (g-recaptcha) → unknown", result: "scripts/acceptance.ts" },
  { name: "صفحةٔ ورود (password field) → unknown", result: "scripts/acceptance.ts" },
  { name: "HTTP 403 → unknown", result: "scripts/acceptance.ts" },
  { name: "صفحهٔ فیلترینگ با HTTP 200 (اثرانگشت) → filtered", result: "scripts/acceptance.ts" },
  { name: "بازهٔ IP فیلترینگ ۱۰.۱۰.۳۴.۰/۲۴ → filtered (unit)", result: "scripts/acceptance.ts" },
  { name: "زنجیرهٔ ۴ لینک عمیق → صفحهٔ pγtorch با URL دقیق", result: "scripts/acceptance.ts" },
  { name: "پاک‌سازی دیتابیس تست قبل از هر اجرا + هرگز تست در DB واقعی", result: "app_db_test" },
  { name: "«Wrong tag» دائمی · «حذف» دائمی · «ثبت دستی کار می‌کند» بر موتور می‌چربد", result: "scripts/acceptance.ts" },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-black"><BookOpenCheck className="text-amber-400" /> گزارش بازاستفاده و محدودیت‌ها</h1>
        <p className="mt-1 max-w-3xl text-[.85rem] leading-7 text-[#c9c6b8]">
          این صفحه عمداً شفاف است: چه چیزی را از کجا برداشتیم، چرا، و چه چیزی را عمداً نکردیم.
          همهٔ داده‌های آغازین عمومی و داخلی هستند؛ هیچ کلید، توکن یا سرویسی از خارج لازم نیست.
        </p>
      </header>

      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-4"><h2 className="flex items-center gap-2 font-bold"><Package size={17} className="text-teal-300" /> آنچه بازاستفاده شد (کد/داده/الگوریتم)</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">منبع</th><th className="th">نقش</th><th className="th">مجوز</th><th className="th">چطور استفاده شد</th></tr></thead>
            <tbody>
              {REUSED.map((r) => (
                <tr key={r.name}>
                  <td className="td min-w-[200px]"><a href={r.url} target="_blank" rel="noreferrer noopener" className="font-bold text-amber-200 hover:underline" dir="ltr">{r.name}</a></td>
                  <td className="td whitespace-nowrap text-[.75rem] text-teal-200">{r.role}</td>
                  <td className="td whitespace-nowrap text-[.72rem] text-[#a8a698]">{r.license}</td>
                  <td className="td max-w-[430px] text-[.75rem] leading-6 text-[#c9c6b8]">{r.how}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-4"><h2 className="flex items-center gap-2 font-bold"><Ban size={17} className="text-red-300" /> آنچه عمداً استفاده نشد و چرا</h2></div>
        <ul className="divide-y divide-[#2a3448]">
          {NOT_USED.map((n) => (
            <li key={n.name} className="px-5 py-3"><span className="font-bold text-[#e9e5d8]" dir="ltr">{n.name}</span><span className="mx-2 text-[#7d7a6e]">←</span><span className="text-[.82rem] leading-6 text-[#c9c6b8]">{n.why}</span></li>
          ))}
        </ul>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-4"><h2 className="flex items-center gap-2 font-bold"><Wrench size={17} className="text-amber-300" /> قوانین سخت و رعایت آن‌ها</h2></div>
        <ul className="grid gap-2 px-5 py-4 text-[.82rem] leading-6 text-[#c9c6b8] sm:grid-cols-2">
          {[
            "Google، DNS خارجی، CDN، API خارجی، فونت خارجی، update check: هیچ‌کدام در کد نیستند.",
            "منابع کشف: پایگاه اولیه + لینک‌های صفحات تأییدشده + منابع شما + search.bertina.ir — هیچ‌جای دیگری نصب/صدا زده نمی‌شود.",
            "عبور از لاگین/کپچا/آنتی‌بات: ممنوع و پیاده نشده؛ چنین صفحاتی «unknown» ثبت می‌شوند.",
            "حدس نام/مسیر: ممنوع؛ فقط لینک‌های واقعی صفحات کرال می‌شوند.",
            "اجرای فایل دانلودی: ممنوع؛ پاسخ‌های غیر HTML اصلاً دانلود نمی‌شوند.",
            "rate-limit و robots.txt: رعایت می‌شود؛ تأخیر پیش‌فرض ۱٫۲ ثانیه بین درخواست‌ها به یک هاست.",
            "محتوای عمومی فقط: هیچ داده‌ای پشت هیچ احراز هویتی خوانده نمی‌شود.",
            "حذف دائمی است؛ برچسب اشتباه دائمی است؛ ثبت دستی «کار می‌کند» بر موتور مقدم است؛ سایت حذف‌شده هرگز بازنمی‌گردد.",
            "صفحهٔ فیلترینگ حتی با HTTP 200 «کار می‌کند» شمرده نمی‌شود — working و unknown در نتایج دیده می‌شوند، filtered جداست.",
            "اگر اینترنت بین‌المللی شناسایی شود: بنر قرمز + همهٔ نوشتن‌ها ۴۲۳ — هیچ‌چیز ثبت نمی‌شود.",
          ].map((t, i) => (
            <li key={i} className="flex items-start gap-2"><ShieldCheck size={14} className="mt-1 shrink-0 text-emerald-400" />{t}</li>
          ))}
        </ul>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-4"><h2 className="flex items-center gap-2 font-bold"><AlertTriangle size={17} className="text-amber-300" /> محدودیت‌های صادقانه</h2></div>
        <ul className="divide-y divide-[#2a3448]">
          {LIMITS.map((l, i) => (
            <li key={i} className="flex items-start gap-2 px-5 py-3 text-[.82rem] leading-6 text-[#c9c6b8]"><span className="mono mt-0.5 text-amber-500">{String(i + 1).padStart(2, "0")}</span>{l}</li>
          ))}
        </ul>
      </section>

      <section className="card overflow-hidden">
        <div className="border-b hairline px-5 py-4"><h2 className="flex items-center gap-2 font-bold"><FileCode2 size={17} className="text-teal-300" /> آزمون‌های پذیرش (mock محلی — هرگز DB واقعی)</h2></div>
        <ul className="divide-y divide-[#2a3448] text-[.8rem]">
          {TESTS.map((t, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5"><span className="text-[#c9c6b8]">{t.name}</span><span className="chip whitespace-nowrap">{t.result}</span></li>
          ))}
        </ul>
        <p className="border-t hairline px-5 py-3 text-[.75rem] leading-6 text-[#a8a698]">
          اجرا: <span className="mono" dir="ltr">DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db_test npx tsx scripts/acceptance.ts</span> — خروجی PASS/FAIL و کد خروج ≠۰ در صورت شکست.
        </p>
      </section>

      <section className="card border-amber-500/30 px-5 py-4">
        <h2 className="flex items-center gap-2 font-bold text-amber-300"><Database size={16} /> نقشهٔ راه باندل آفلاین Ubuntu (ZBook 15 G3)</h2>
        <p className="mt-2 text-[.8rem] leading-7 text-[#c9c6b8]">
          باندل tarball شامل: apt mirror داخلی (jamko/iut)، Python 3.12 + دبیان پکیج‌های httpx/dnspython، باینری katana، katana + Playwright chromium آفلاین،
          pyahocorasick، hazm، SQLite باندل‌شده، این اپ Next.js (standalone) با سرویس systemd روی 127.0.0.1:3100، dhe دیکشنری غنی‌شدهٔ فارسی (NER/اخبار)،
          و فایل‌های seed از iran-hosted-domains/Mirava/v2ray-rules. نصب: <span className="mono">sudo ./install-kavir.sh</span> — بدون هیچ تماس خارجی در اجرا.
        </p>
      </section>
    </div>
  );
}
