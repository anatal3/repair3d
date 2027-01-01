#!/usr/bin/env node
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, "out"), docs = path.join(here, "../docs");
const r = JSON.parse(await readFile(path.join(out, "report.json"), "utf8"));
let browser = null; try { browser = JSON.parse(await readFile(path.join(out, "browser-report.json"), "utf8")); } catch {}
const fmt = n => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 4 }).format(n);
const md = `# گزارش اجرایی پیراهن مردانه — نسخهٔ کارگاهی

زمان ثبت آزمون هندسه: ${r.generatedAt}. این گزارش از فایل واقعی \`audit/out/report.json\` ساخته شده است.

## آنچه اجرا و اندازه‌گیری شد

| آزمون | نتیجهٔ ثبت‌شده |
|---|---|
| حالت‌های هندسی | ${fmt(r.geometryCases)} از ${fmt(r.totalGeometryCases)}؛ وضعیت: **${r.status}** |
| گزاره‌های مستقل هندسه | ${fmt(r.geometryAssertions)} |
| نقشهٔ قطعه/کاغذ | ${fmt(r.tilePlans)} |
| PDF واقعی ساخته و بازخوانی‌شده | ${fmt(r.pdfDocuments)} فایل، ${fmt(r.pdfPages)} برگ |
| گزاره‌های بازرسی خود PDF | ${fmt(r.pdfAssertions)} |
| آزمون محافظ خروجی و ورودی ناسازگار | ${fmt(r.guardAssertions)} |
| آزمون مرورگر | ${browser ? `**${browser.status}**؛ ${fmt(browser.checks.length)} سناریو` : "هنوز گزارش اجرا ثبت نشده"} |

پوشش: هر دو جدول، همهٔ سایزهای ۴۴ تا ۶۴، هر سه فرم، جای دوخت خاموش/روشن؛ پنج اندازهٔ اطراف مرز ۱۱۲؛ اندام شکم‌دار با دو تعادل قد جلو؛ ورودی اندازه‌گیری‌شدهٔ پشت/حلقه حالت بدون جیب؛ و مرزهای هم‌پوشانی مچ/جلوی پیراهن. برای همهٔ ۶۶ ترکیب استانداردِ دارای جای دوخت، A4 و A3 و کاغذ ۵۰۰×۷۰۰ به فایل PDF واقعی تبدیل و بازخوانی شدند؛ دو اندازهٔ کوچک ۱۴۸×۲۱۰ و ۲۱۰×۱۴۸ نیز جدا بررسی شدند.

بزرگ‌ترین اختلاف عددیِ انتگرال مستقل برای اتصال پایه/تنه ${r.maxErrorsCm.collarBody.toExponential(3)} cm، تاج/حلقه ${r.maxErrorsCm.cap.toExponential(3)} cm و درز جفت ${r.maxErrorsCm.pairedSeam.toExponential(3)} cm بود. این اعداد صرفاً اختلاف دو محاسبهٔ عددی‌اند؛ **به‌معنای دقت فیزیکی نانومتری یا تأیید تن‌خور نیستند**. تلرانس عملی کنترل سینه/دورها ۰٫۱ و یقه ۰٫۲ سانتی‌متر است.

روش مستقل: انتگرال سیمپسون با ۵۱۲ زیربازه برای هر بزیه، مقاطع هندسی با نمونه‌برداری و تقاطع، آزمون تقاطع خالص با ۸۰ نمونه برای هر بزیه و بررسی مستقیم اضلاع چندضلعی خط برش. در PDF، MediaBox، ماتریس واقعی تبدیل mm به pt، مربع ۱۰۰×۱۰۰، عملگرهای واقعی منحنی، BBox قطعه و حروف فارسی، تمام ارجاع‌های قطعه و پوشش کامل اجتماع مستطیل‌های کاشی بررسی شد. هیچ برگ خالی شبکه حذف نمی‌شود.

${browser ? `سناریوهای مرورگر اجراشده:\n${browser.checks.map(c => `- ${c}`).join("\n")}\n\nخطاهای اجرا: ${browser.runtimeErrors.length}؛ شکست‌ها: ${browser.failures.length}.` : "آزمون مرورگر هنوز نتیجهٔ نهایی ندارد."}

## جدول قواعد و منشأ

| قاعده | رابطه یا مقدار | برچسب و دامنه |
|---|---|---|
| قد کمر پشت | Bh / 4 | سند؛ اندازهٔ بدن مقدم است |
| عمق خام حلقه | Cg / 10 + 12 | سند؛ نه ستون Sd جدول A |
| پشت تا ۱۱۲ | 0.2 Cg − 1 | سند |
| پشت بالای ۱۱۲ | 0.1 Cg + 10.5 | سند؛ پرش آشکار |
| عرض خام حلقه | 0.1 Cg + 2 | سند |
| عرض خام سینه | تا ۱۱۲: 0.2 Cg − 1؛ بالاتر: Cg/2 − Bw − Sw | سند |
| عرض گردن | neck_girth / 6 | سند؛ مستقل از neckline_girth |
| شکم | max(Wg/4 − کسر قابل ویرایش، Cw) | سند برای بازهٔ کسر ۰٫۵–۱؛ راهنمای هندسی، نه بلوک رسمی شکم‌دار |
| آزادی نصف سینه | جذب ۴–۶؛ معمولی ۶٫۵–۸٫۵؛ آزاد ۹ | سند |
| پخش آزادی | شروع ۲۵٪ پشت، ۶۰٪ حلقه، باقی جلو | فرض قابل ویرایش |
| آزادی کل کمر/باسن | شروع ۱۰ / ۱۴ / ۱۸ بر اساس فرم | فرض قابل ویرایش؛ حداقل عمومی مولر ادعا نمی‌شود |
| تاج تخت جذب | Ac واقعی / 3 − 6 | سند، فقط تخت جذب |
| تاج معمولی/آزاد | Ac واقعی / 3 − کسر ۵ / ۷ | فرض قابل ویرایش؛ منبع عددی رسمی کامل در دسترس نبود |
| طول کاپ | حلقهٔ واقعی + خوردِ قابل ویرایش | حل مهندسی؛ جلو/پشت و چرت‌ها جدا سنجیده می‌شوند |
| مچ و چاک | مچ ۶، دو پیلی ۲٫۵، چاک ۱۲ | منبع رسمی [۱]، اقتباس از مدل رگلان آزاد |
| دهانه و مچ | دهانهٔ واقعی − گودی پیلی‌ها = خط اتصال مچ؛ فاصلهٔ مرکز دکمه/جادکمه = دور مچ + آزادی | فرض هندسی؛ هم‌پوشانی مچ جداست و جای بست به آن وابسته است |
| سجاف و دکمه | هم‌پوشانی ۱٫۵، پهنا ۳، دکمهٔ اول ۶، فاصله ۹٫۵ | سند و منبع رسمی [۲]؛ روکش جدا در این اجرا فرض است |
| پایه و برگردان | پایهٔ پشت ۳٫۲، جلو ۲٫۷، برگردان ۴٫۲، گردش برگردان ۱٫۲ | منبع [۱]؛ شکل کامل بزیه و نوک فرض است |
| اتصال یقه | طول منحنی پایه = نصف هلال واقعی تنه؛ تنظیم فقط CB؛ نشان بست روی CF | اصل کنترل از [۲]؛ حل عددی و شکل منحنی مهندسی |
| گودی جلو | شروع گردن/۶ + ۲٫۷۵ | فرض قابل ویرایش؛ کنترل حداقل آزادی گردن فعال است |
| تعادل قد جلو | اختلاف قد جلو/پشت به CF زیر حلقه افزوده می‌شود | فرض؛ شانه و حلقه جابه‌جا نمی‌شوند؛ پرو الزامی |
| جای دوخت | افست مستقل عمومی و پوش مستقل پایین؛ دولا صفر | فرض اجرایی قابل ویرایش؛ هیچ ورودی به هستهٔ خالص ندارد |

مقادیر بیشتر، دلیل و منشأ تک‌تک ورودی‌ها در \`fields.ts\`، پنجرهٔ تنظیمات و متادیتای SVG/PDF/پشتیبان ثبت می‌شوند. ویرایش کاربر برچسب فرض/اندازهٔ شخصی می‌گیرد.

## تناقض‌ها و تصمیم‌ها

1. **باسن:** نقد werdedesigner دربارهٔ بلوک زنانه را نمی‌توان حکم پیراهن گرفت. منبع رسمی باز، حداقل عمومی ۱۶ روی کل دور را تأیید نکرد. دو ادعا به‌عنوان قاعدهٔ قطعی ترکیب نشدند؛ هدف کل دور صریح، قابل ویرایش و با برچسب فرض است. این یک سیاست عملیاتی شفاف است، نه اثبات حداقل رسمی.
2. **مرز ۱۱۲:** در عبور از ۱۱۲ به ۱۱۲٫۰۰۰۰۰۱، پشت ${r.threshold112.backJump.toFixed(7)} و جلو ${r.threshold112.frontJump.toFixed(7)} cm تغییر کرد. جمع خام نصف سینه ماند. هموارسازی پنهان انجام نشده است.
3. **چپ/راست:** از دید پوشنده؛ جادکمه چپ و دکمه راست. جلوی راست در خود هندسه قرینه است، نه فقط در نام.
4. **A/B:** اعداد اولیه جدا هستند. گردن، بازو و مچ در A فرض مستقل‌اند؛ ستون‌های دارای آزادی به‌جای فرمول استفاده نمی‌شوند. دور خط یقهٔ B مرجع مقایسه است؛ پایه از هلال واقعی رسم می‌شود.
5. **تاج:** Ac/3−6 به معمولی و آزاد تعمیم رسمی داده نشد. کسرهای این دو فرم فرض‌اند.
6. **ایرادهایی که آزمون واقعاً گرفت و اصلاح شد:** کوانتش خط دولای پایه در افست؛ کمبود آزادی گردن بزرگ‌ترین سایز؛ نامتقارنی نامناسب تاج در بعضی اندام‌ها؛ انتقال نادرست اختلاف قد جلو به حلقه؛ و چسبیدن ورودی جدید به عدد قبلی در تغییر فوکوس. نتیجهٔ قبلیِ شکست‌خورده، تأیید نهایی محسوب نشده است.

## منابع مشاهده‌شده

[۱] M. Müller & Sohn, Pattern Construction for Shirts — مچ، چاک، پیلی و یقهٔ دو تکه؛ **مدل رگلان آزاد**: https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/

[۲] M. Müller & Sohn, Pattern Construction for Dress Shirts for Musicians and Conductors — **مدل تاکسیدو**، سجاف، دکمه و کنترل CB: https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/

[۳] Measurement Charts for Men’s Wear — توضیح اندازه‌های بدن و تمایز neck/neckline؛ اعداد کامل جدول از سند کاربرند: https://www.muellerundsohn.com/en/shop/measurement-charts-for-mens-wear/

[۴] Werdedesigner, Basiswissen — نامتقارنی آستین و زمینهٔ نقد بلوک زنانه: https://www.werdedesigner.com/basiswissen/

[۵] Werdedesigner, Zugaben — آزادی وابسته به مدل و پرو: https://www.werdedesigner.com/zugaben/

مبنای نرم‌افزار: مخزن clone‌شدهٔ کاربر، gemini-4-neon-xhigh-final-v2، commit \`830888c9d7c91ad053ccf75b72800a78a437c778\`. فایل‌های عمومی هندسه/متن/PDF اقتباس و قواعد زنانه حذف شدند. الگوی آزمون مستقل با نسخهٔ GLM مقایسه و برای پیراهن بازنویسی شد.

## آنچه تأیید نشده است

- نسخهٔ چاپی صفحهٔ ۴۹، آرشیو کامل مجلات تا پایان ۲۰۲۶ و Clothing Technology Digest در این محیط راستی‌آزمایی کامل نشده‌اند.
- بلوک رسمی اندام شکم‌دار، شکل دقیق حلقه/کاپ/نوک یقه، بازتاب کامل هلال سجاف و جزئیات دوخت پلاکت برجی بازسازی‌اند.
- رفتار پارچه، آزادی حرکت، تعادل سه‌بعدی و تن‌خور روی بدن یا مانکن آزموده نشده‌اند.
- چاپ فیزیکی، تلرانس چاپگر و انقباض کاغذ اندازه‌گیری نشده است؛ فقط مقیاس و پوشش **خود فایل PDF** سنجیده شده‌اند.
- چهار هشدار متوسطِ زنجیرهٔ ابزار توسعهٔ Drizzle/esbuild قدیمی در بررسی وابستگی‌ها باقی مانده‌اند؛ هیچ ادعای ممیزی امنیتی کامل وجود ندارد. هشدار بحرانی/شدید ابزارهای نصب‌شده در بررسی ثبت‌شده حذف شده است.

**پیش از برش پارچه، هر دو ضلع مربع چاپ را اندازه بگیرید و حتماً نمونهٔ متقال بدوزید.**
`;
await mkdir(docs, { recursive: true });
await writeFile(path.join(docs, "report.fa.md"), md);
const summary = { generatedAt: r.generatedAt, geometryStatus: r.status, browserStatus: browser?.status ?? "not-run", geometryCases: r.geometryCases, geometryAssertions: r.geometryAssertions, pdfDocuments: r.pdfDocuments, pdfPages: r.pdfPages, guardAssertions: r.guardAssertions, browserChecks: browser?.checks.length ?? 0, runtimeErrors: browser?.runtimeErrors.length ?? 0 };
await writeFile(path.join(here, "../src/release-report.ts"), `/** Generated only from executed audit/out reports. */\nexport const RELEASE_SUMMARY = ${JSON.stringify(summary, null, 2)};\nexport const RELEASE_REPORT = ${JSON.stringify(md)};\n`);
const publicDir = path.resolve(here, "../../../public/reports");
await mkdir(publicDir, { recursive: true });
await writeFile(path.join(publicDir, "shirt-mueller-report.fa.md"), md);
console.log("Wrote docs/report.fa.md, embedded release-report.ts and public report from actual test results.");
