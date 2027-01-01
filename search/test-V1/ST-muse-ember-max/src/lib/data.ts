export type Impl = {
  id: string;
  folder: string;
  stack: string;
  size: string;
  files: number;
  loc: number;
  total: number;
  run: string;
  runLevel: "VERIFIED" | "READ";
  scores: Record<string, number>;
  strengths: string;
  weaknesses: string;
  reusable: string;
  vendored: string;
};

export const COMPONENTS: { key: string; fa: string; en: string }[] = [
  { key: "A", fa: "موتور راستی‌آزمایی", en: "Verification engine" },
  { key: "B", fa: "فیلترینگ و shutdown", en: "Filtering & shutdown" },
  { key: "C", fa: "کرالر عمیق/صف/resume", en: "Crawler/queue/resume" },
  { key: "D", fa: "آداپتر Bertina", en: "Bertina adapter" },
  { key: "E", fa: "بذر/منبع/استخراج", en: "Seed/sources/extract" },
  { key: "F", fa: "تگ/واژه‌نامه/نرمالایزر", en: "Tagging/dictionary" },
  { key: "G", fa: "اسکیما/FTS5/override", en: "Schema/FTS5/overrides" },
  { key: "H", fa: "جست‌وجو/رتبه‌بندی", en: "Search/ranking" },
  { key: "I", fa: "رابط کاربری", en: "UI" },
  { key: "J", fa: "باندل آفلاین", en: "Offline bundle" },
  { key: "K", fa: "آپارات/بله", en: "Aparat/Bale" },
  { key: "L", fa: "ایمنی", en: "Safety" },
  { key: "M", fa: "تست/کیفیت", en: "Tests/quality" },
];

export const IMPLS: Impl[] = [
  {
    id: "1", folder: "S-claude-fable-5.1-max", stack: "TS خالص + Postgres", size: "3.4M", files: 68, loc: 4393, total: 45,
    run: "READ — نیاز به Postgres + build", runLevel: "READ",
    scores: { A: 4, B: 4, C: 4, D: 3, E: 5, F: 3, G: 4, H: 3, I: 4, J: 3, K: 0, L: 4, M: 3 },
    strengths: "راستی‌آزمایی چندمرحله‌ای کامل با انتخاب بهترین تلاش (checker.ts)؛ بذر کامل و واقعی (bootmortis ۱۲۷K + chocolate4u ۵۷K)؛ اسکیمای ۱۳ جدوله؛ UI فارسی/RTL.",
    weaknesses: "واژه‌نامهٔ کوچک (۴۹۴ خط)؛ نیم‌فاصله به «چسبیده» تبدیل می‌شود (می‌خواهم ≠ می خواهم — VERIFIED)؛ جست‌وجو ILIKE بدون رتبه‌بندی.",
    reusable: "data/seed/* (standalone)؛ src/lib/verify/* + src/lib/net/* (needs adapter)؛ data/automaton.json + ahocorasick.ts (standalone).",
    vendored: "ندارد (3.4M همه کد/دیتا).",
  },
  {
    id: "2", folder: "S-claude-fable-5.2-high", stack: "Next(SQLite) + Python roozaneh", size: "657K", files: 89, loc: 6553, total: 53,
    run: "READ — باینری httpx/dnsx نیست", runLevel: "READ",
    scores: { A: 4, B: 5, C: 5, D: 4, E: 4, F: 4, G: 5, H: 4, I: 4, J: 5, K: 0, L: 5, M: 4 },
    strengths: "کامل‌ترین باندل آفلاین (SHA256 + versions)؛ gateway که DNS فیلترشده را refuse می‌کند؛ کرالر spider + frontier + pause/resume؛ SQLite FTS5؛ نرمالایزر VERIFIED.",
    weaknesses: "تست به netns + باینری نیاز دارد (اجرا نشد)؛ دوقلوی #6.",
    reusable: "engine/roozaneh/* (needs adapter)؛ bundle/* (standalone)؛ schema.sql (standalone).",
    vendored: "ندارد (657K).",
  },
  {
    id: "3", folder: "S-claude-fable-5.2-max", stack: "Next + Python engine.py", size: "29M", files: 40, loc: 4237, total: 42,
    run: "VERIFIED 38/46 در fallback", runLevel: "VERIFIED",
    scores: { A: 3, B: 4, C: 4, D: 3, E: 3, F: 4, G: 3, H: 3, I: 3, J: 4, K: 0, L: 4, M: 4 },
    strengths: "موتور یک‌فایلی با dnsx/httpx/katana + fallback؛ تگ‌گذاری pyahocorasick ماندگار؛ تست ۴۶تایی با گزارش صادقانه.",
    weaknesses: "در fallback هشت تست می‌افتد (DNS فیلترشده، نجات resolver دوم، حذف‌شده، automaton) — VERIFIED؛ اسکیمای Next فقط app_settings (دوگانگی).",
    reusable: "engine/engine.py (tightly coupled)؛ engine/config.py normalize (standalone)؛ offline_bundle/ (standalone).",
    vendored: "var/ با ۲۷M + offline_bundle/ با ۱.۸M (مرورگر + بذر). اپ به آن‌ها نیاز دارد.",
  },
  {
    id: "4", folder: "S-claude-opus-5.6", stack: "TS خالص + Postgres", size: "699K", files: 55, loc: 3752, total: 48,
    run: "READ", runLevel: "READ",
    scores: { A: 4, B: 4, C: 4, D: 4, E: 3, F: 5, G: 4, H: 5, I: 4, J: 3, K: 0, L: 4, M: 4 },
    strengths: "بهترین واژه‌نامهٔ واقعی (۷٬۵۵۸ خط — VERIFIED)؛ جست‌وجو با ts_rank + بخش صفحه؛ کرالر best-first؛ نرمالایزر VERIFIED.",
    weaknesses: "بذر فقط ۲۵ خط (chabokan)؛ FTS5 ندارد (Postgres tsvector)؛ باندل نیاز به apt دارد.",
    reusable: "data/dictionary.tsv + build_dictionary.py (standalone — بهترین واژه‌نامه)؛ search.ts (needs adapter)؛ normalize.ts (standalone).",
    vendored: "vendor/python/pyahocorasick-2.3.1 (MIT).",
  },
  {
    id: "5", folder: "S-claude-opus-5.6-max", stack: "Next + Python peyda (Scrapy)", size: "589K", files: 70, loc: 7238, total: 58,
    run: "READ (توابع خالص VERIFIED)", runLevel: "READ",
    scores: { A: 5, B: 5, C: 5, D: 5, E: 4, F: 4, G: 5, H: 4, I: 5, J: 4, K: 0, L: 5, M: 5 },
    strengths: "راستی‌آزمایی ۵مرحله‌ای + صف صبورانه + تأیید شبکه؛ طبقه‌بندی ضد-مثبت‌کاذب؛ Bertina با fallback رندر + تست اختصاصی؛ egress امن؛ مستندات صادقانه؛ UI connections.",
    weaknesses: "Scrapy سنگین (۵۰+ پکیج)؛ تست کامل به باینری نیاز دارد؛ بذر snapshot کوچک (۳۱ خط).",
    reusable: "classify.py (standalone — بهترین fingerprint)؛ verify.py (needs adapter)؛ spider.py Bertina (needs adapter)؛ text.py norm (standalone)؛ egress.py (standalone).",
    vendored: "ندارد (589K).",
  },
  {
    id: "6", folder: "S-claude-opus-5.6-max(2)", stack: "Next(SQLite) + Python roozaneh", size: "613K", files: 85, loc: 6229, total: 53,
    run: "READ (دوقلوی #2)", runLevel: "READ",
    scores: { A: 4, B: 5, C: 5, D: 4, E: 4, F: 4, G: 5, H: 4, I: 4, J: 5, K: 0, L: 5, M: 4 },
    strengths: "مثل #2 با تفاوت‌های کوچک (۵ فایل + بدون proxy.ts).",
    weaknesses: "دوقلوی #2 — در مونتاژ فقط یکی انتخاب می‌شود (ترجیح با #2).",
    reusable: "مثل #2؛ schema.sql (standalone).",
    vendored: "ندارد (613K).",
  },
  {
    id: "7", folder: "S-claude-opus-5.6-max(3)", stack: "Next + Python rozaneh", size: "~700K", files: 80, loc: 7661, total: 55,
    run: "READ", runLevel: "READ",
    scores: { A: 5, B: 5, C: 5, D: 4, E: 4, F: 4, G: 5, H: 4, I: 5, J: 4, K: 0, L: 5, M: 4 },
    strengths: "بهترین کرالر (صف SQLite + امتیاز لینک + pause/resume)؛ راستی‌آزمایی quick/long/browser با knock؛ egress با is_global؛ بهترین RTL (dir=auto/bdi)؛ نرمالایزر VERIFIED.",
    weaknesses: "تست کامل به باینری نیاز دارد؛ باندل با curl در زمان ساخت.",
    reusable: "crawl.py (needs adapter — بهترین صف)؛ fa.py (standalone)؛ classify.py (standalone)؛ egress.py (standalone).",
    vendored: "ندارد.",
  },
  {
    id: "8", folder: "S-claude-opus-5.6-max(4)", stack: "Next + Python rozaneh (گونهٔ دیگر)", size: "578K", files: 75, loc: 7606, total: 48,
    run: "READ", runLevel: "READ",
    scores: { A: 4, B: 5, C: 4, D: 4, E: 4, F: 4, G: 4, H: 4, I: 4, J: 4, K: 0, L: 4, M: 3 },
    strengths: "مثل #7 با hazm_tables و fold() VERIFIED؛ netstate برای shutdown.",
    weaknesses: "تست‌ها کمتر (demo.py)؛ نام rozaneh با #7 یکی ولی API متفاوت — نباید قاطی شوند.",
    reusable: "text.py fold (standalone)؛ hazm_tables.py (standalone).",
    vendored: "ندارد (578K).",
  },
  {
    id: "9", folder: "S-claude-opus-5.6-xhigh", stack: "Next + Python تخت", size: "14M", files: 40, loc: 3473, total: 44,
    run: "READ (dns/lxml نیست)", runLevel: "READ",
    scores: { A: 4, B: 4, C: 4, D: 3, E: 3, F: 4, G: 4, H: 3, I: 3, J: 4, K: 0, L: 4, M: 4 },
    strengths: "ساختار تخت ساده؛ نرمالایزر VERIFIED؛ باندل با wheels + مرورگر؛ سه فایل تست.",
    weaknesses: "واژه‌نامهٔ ۳۱۲ خطی؛ تست به dns + lxml نیاز دارد (VERIFIED import fail)؛ UI ساده‌تر.",
    reusable: "config.py normalize (standalone)؛ gate.py (standalone)؛ classify.py (needs adapter).",
    vendored: "offline_bundle/ با ۱۴M (مرورگر + wheels).",
  },
  {
    id: "10", folder: "S-claude-sonnet-5.6-high", stack: "TS خالص + Postgres", size: "695K", files: 55, loc: 3752, total: 48,
    run: "READ (دوقلوی #4)", runLevel: "READ",
    scores: { A: 4, B: 4, C: 4, D: 4, E: 3, F: 5, G: 4, H: 5, I: 4, J: 3, K: 0, L: 4, M: 4 },
    strengths: "مثل #4 (واژه‌نامهٔ ۷٬۵۵۸ خطی، ts_rank).",
    weaknesses: "دوقلوی #4 — در مونتاژ فقط یکی.",
    reusable: "مثل #4.",
    vendored: "مثل #4.",
  },
  {
    id: "11", folder: "S-gemini-3.8-flash-high", stack: "Next + Python", size: "265K", files: 33, loc: 4067, total: 28,
    run: "VERIFIED: detector FP + import fail", runLevel: "VERIFIED",
    scores: { A: 3, B: 2, C: 3, D: 2, E: 2, F: 3, G: 3, H: 3, I: 3, J: 0, K: 0, L: 2, M: 2 },
    strengths: "ساختار ساده؛ نرمالایزر عربی VERIFIED.",
    weaknesses: "مقالهٔ «دربارهٔ فیلترینگ» را فیلتر می‌کند (مثبت‌کاذب — VERIFIED)؛ نیم‌فاصله غلط؛ httpx vendored نیست (import fail)؛ بدون باندل (J=0)؛ dangerouslySetInnerHTML با snippet (XSS)؛ fallback به gethostbyname.",
    reusable: "هیچ‌کدام توصیه نمی‌شود.",
    vendored: "ندارد — همین هم مشکل است (وابستگی‌ها گمشده‌اند).",
  },
  {
    id: "12", folder: "S-gemini-4-carbon-high", stack: "Next + Python", size: "33M", files: 35, loc: 5000, total: 45,
    run: "VERIFIED: bundle broken (lxml .so)", runLevel: "VERIFIED",
    scores: { A: 4, B: 4, C: 4, D: 3, E: 4, F: 4, G: 4, H: 4, I: 4, J: 3, K: 0, L: 4, M: 3 },
    strengths: "بذرهای کامل (bootmortis ۱۲۷K + mirava + awesome-iran)؛ راستی‌آزمایی با override اول + blocklist باینری؛ نرمالایزر VERIFIED؛ FTS5.",
    weaknesses: "باندل خراب: lxml فاقد .so (روی Python 3.11 اجرا نمی‌شود — VERIFIED)؛ chocolate4u فقط ۷۴ خط (بریده‌شده).",
    reusable: "offline_bundle/seeds/* (standalone — ولی chocolate4u از #1)؛ normalizer.py (standalone)؛ BINARY_EXTENSIONS (standalone).",
    vendored: "offline_bundle/pylibs/ (Playwright، trafilatura، lxml بدون .so…). در وضعیت فعلی کار نمی‌کند.",
  },
  {
    id: "13", folder: "S-inkling-2-small", stack: "TS خالص + Postgres", size: "~600K", files: 55, loc: 3802, total: 43,
    run: "READ", runLevel: "READ",
    scores: { A: 3, B: 3, C: 4, D: 3, E: 4, F: 4, G: 4, H: 4, I: 5, J: 1, K: 0, L: 4, M: 4 },
    strengths: "بذر واقعی ۷۱K دامنه (VERIFIED)؛ واژه‌نامهٔ ~۸۰۰ کلید + Aho + نرمالایزر VERIFIED؛ جست‌وجوی صادقانه با شمارش اسکن؛ UI عالی (about/REUSE/batch).",
    weaknesses: "راستی‌آزمایی ساده‌تر؛ بدون باندل آفلاین (J=1)؛ FTS5 ندارد.",
    reusable: "seed.json (standalone)؛ persian.ts (standalone)؛ ahocorasick.ts (standalone)؛ dictionary.ts (standalone).",
    vendored: "ندارد.",
  },
  {
    id: "14", folder: "S-mistral-5-flash-max", stack: "Next + Python (کپی #3)", size: "~2M", files: 40, loc: 3141, total: 42,
    run: "VERIFIED 6/6", runLevel: "VERIFIED",
    scores: { A: 4, B: 4, C: 4, D: 3, E: 3, F: 3, G: 3, H: 3, I: 3, J: 4, K: 0, L: 4, M: 4 },
    strengths: "تست stdlib-only با ۶/۶ پاس در ۰.۹ ثانیه (VERIFIED)؛ باندل با --no-index + SHA256SUMS.",
    weaknesses: "«slow» فقط ۰.۱۸ ثانیه (نه خیلی کند — VERIFIED)؛ واژه‌نامهٔ ۳۱۲ خطی؛ UI تک‌صفحه‌ای.",
    reusable: "test_acceptance.py (standalone — الگوی تست سبک)؛ install.sh (standalone).",
    vendored: "var/python/ + offline_bundle/ (wheels + بذر). مثل #3.",
  },
  {
    id: "15", folder: "S-muse-ember-max", stack: "TS خالص + Postgres", size: "~800K", files: 50, loc: 5586, total: 42,
    run: "READ", runLevel: "READ",
    scores: { A: 4, B: 4, C: 4, D: 3, E: 3, F: 3, G: 4, H: 4, I: 4, J: 1, K: 0, L: 4, M: 4 },
    strengths: "راستی‌آزمایی با BLOCKING_IPS؛ گارد؛ کرالر + jobs؛ نرمالایزر VERIFIED؛ صفحه‌های architecture/tests.",
    weaknesses: "واژه‌نامهٔ ۲۰۲ خطی؛ بذر کوچک؛ بدون باندل آفلاین (J=1).",
    reusable: "normalize.ts (standalone)؛ verifier.ts BLOCKING_IPS (needs adapter)؛ aho.ts (standalone).",
    vendored: "ندارد.",
  },
];

export const BEST_PER_COMPONENT: { key: string; best: string; runner: string; why: string }[] = [
  { key: "A", best: "#5 peyda/verify.py", runner: "#7 rozaneh/verify.py", why: "پنج‌مرحله‌ای + صف صبورانه + تأیید شبکه قبل از unreachable." },
  { key: "B", best: "#5 classify.py", runner: "#7 classify.py", why: "ضد-مثبت‌کاذب: نقل آدرس در مقالهٔ بلند فیلتر نیست. #11 همین باگ را دارد (VERIFIED)." },
  { key: "C", best: "#7 crawl.py", runner: "#5 spider.py", why: "صف SQLite + امتیاز لینک + pause/resume واقعی." },
  { key: "D", best: "#5 spider.py", runner: "#7 crawl.py", why: "درخواست + fallback رندر + تست اختصاصی test_7." },
  { key: "E", best: "#1 data/seed/", runner: "#13 seed.json", why: "هر سه منبع کامل (۱۲۷K+۵۷K+۷۸۱). #12 هم کامل است ولی chocolate4u بریده شده." },
  { key: "F", best: "#4/#10 dictionary.tsv", runner: "#7 fa.py", why: "۷٬۵۵۸ خط واقعی در برابر ۳۰۰-۵۰۰ خط بقیه." },
  { key: "G", best: "#2/#6 schema.sql", runner: "#5 db.py", why: "SQLite FTS5 مطابق اسپک + override دائمی." },
  { key: "H", best: "#4/#10 search.ts", runner: "#5 search.py", why: "ts_rank + بخش صفحه + snippet." },
  { key: "I", best: "#7 (bidi)", runner: "#13 (about/batch)", why: "dir=auto/bdi در همه‌جا؛ صفحهٔ REUSE + batch check." },
  { key: "J", best: "#2 bundle/", runner: "#5 build-bundle", why: "hashهای SHA256 + versions پین‌شده." },
  { key: "K", best: "هیچ‌کدام (همه ۰)", runner: "#5 docs", why: "عدم پشتیبانی درست است؛ #5 بهترین مستندسازی را دارد." },
  { key: "L", best: "#7 egress.py", runner: "#5 egress.py", why: "is_global + allow_private فقط تست + مرورگر sandbox." },
  { key: "M", best: "#5 test_acceptance.py", runner: "#2 acceptance.py", why: "lab + fake_iran + پوشش کامل ۷ سناریو." },
];

export const NORMALIZE_RESULTS = [
  { impl: "fable-5.2-high", fn: "normalize", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "opus-max(3)", fn: "normalize", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "opus-max(4)", fn: "fold", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "opus-max", fn: "norm", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "xhigh", fn: "normalize", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "fable-5.2-max", fn: "normalize_persian", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "gemini-3.8", fn: "normalize_persian_text", arabic: "YES", half: "NO", level: "VERIFIED" },
  { impl: "gemini-4", fn: "normalize_persian_english", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "fable-5.1", fn: "normalizePersian", arabic: "YES", half: "NO (joined)", level: "VERIFIED" },
  { impl: "opus-5.6/sonnet", fn: "normalize", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "inkling", fn: "normalizePersian", arabic: "YES", half: "YES", level: "VERIFIED" },
  { impl: "muse", fn: "normalizePersian", arabic: "YES", half: "YES", level: "VERIFIED" },
];
