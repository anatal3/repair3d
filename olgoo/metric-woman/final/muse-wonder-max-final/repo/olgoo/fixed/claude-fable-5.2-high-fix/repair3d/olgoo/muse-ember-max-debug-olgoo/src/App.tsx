const sev = {
  ruin: { label: "لباس را خراب می‌کند", cls: "bg-red-100 text-red-800 border-red-300" },
  mis: { label: "گمراه‌کننده", cls: "bg-amber-100 text-amber-900 border-amber-300" },
  cos: { label: "ظاهری", cls: "bg-slate-100 text-slate-700 border-slate-300" },
  ok: { label: "باگ پیدا نشد", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
} as const;
type Sev = keyof typeof sev;

function Badge({ s }: { s: Sev }) {
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${sev[s].cls}`}>{sev[s].label}</span>;
}
function Conf({ v }: { v: string }) {
  return <span className="text-xs text-slate-500">اطمینان: {v}</span>;
}

const findings: {
  id: string; title: string; file: string; sev: Sev; conf: string; repro: string; evidence: string; plain: string;
}[] = [
  {
    id: "F1", title: "حلقهٔ آستین الگو با اندازهٔ پیش‌فرض ۴ سانتی‌متر کوچک‌تر از بدن است",
    file: "src/core/fields.ts:104-110 (DEFAULT_M / DEFAULT_E) • src/core/draft.ts:131,140-141 • src/core/audit.ts:81",
    sev: "ruin", conf: "بالا",
    repro: "برنامه را با اندازه‌های پیش‌فرض باز کن (bust=105, ah=49, ed=2.5, fitArm خاموش). کنترل نهایی را ببین.",
    evidence: "اندازه‌گیری با اجرای کد: AH=45.02 cm در برابر بدن 49 cm، اختلاف ‎-3.98 cm. هشدار ah در audit با سطح warn ثبت شده. با روشن کردن fitArm مقدار ed=4.97 و AH=49.00 می‌شود و هشدار رفع می‌شود. یعنی فرمول هندسه درست است، ولی اندازه‌های پیش‌فرض با هم سازگار نیستند و fitArm به‌صورت پیش‌فرض خاموش است.",
    plain: "اگر با همین اندازه‌های پیش‌فرض ببری، حلقه تنگ می‌شود و دست بالا نمی‌آید. قبل از برش باید «تطبیق حلقه» را روشن کنی یا دور حلقه را دوباره اندازه بگیری.",
  },
  {
    id: "F2", title: "ارتفاع کاپ آستین در پیش‌فرض کوتاه است (۲۰٪ به‌جای ۲۲ تا ۳۴٪)",
    file: "src/core/audit.ts:97 • src/core/draft.ts:380 (buildSleeve)",
    sev: "mis", conf: "بالا",
    repro: "همان اندازه‌های پیش‌فرض. سطر ratio در کنترل نهایی را ببین.",
    evidence: "اندازه‌گیری: h=8.93 cm، AH=45.02، نسبت 19.8٪. با fitArm نسبت 25.4٪ و h=12.45 می‌شود و هشدار رفع می‌شود. با ea=0 نسبت 27.9٪ می‌شود. پس علت اصلی همان حلقهٔ کوچک F1 است، نه خطای جدا در فرمول کاپ. کاپِ کوتاهِ ۱ سانتی‌متری زیر بغل چین می‌اندازد ولی به‌تنهایی لباس را کامل خراب نمی‌کند.",
    plain: "کاپ کوتاه زیر بغل چین می‌افتد. با درست شدن حلقه (F1) این هم درست می‌شود.",
  },
  {
    id: "F3", title: "شیب پهلو در پیش‌فرض ۱۹٫۳ درجه است (هدف تا ۱۸ درجه)",
    file: "src/core/audit.ts:138 • src/core/draft.ts:98-120 (TARGET_SLOPE / flareCapFor)",
    sev: "mis", conf: "بالا",
    repro: "همان پیش‌فرض: hip=123, waist=85, wh=27, cbSeam خاموش.",
    evidence: "اندازه‌گیری: flare=6.70 cm، flareCap=6.03 cm، maxSlope=19.3°. اختلاف فقط 0.67 cm بیرون‌رفتگی و 1.3° شیب است. با روشن کردن cbSeam مقدار flare=6.03 و شیب دقیقاً 17.5° می‌شود و هشدار رفع می‌شود. باسن پیش‌فرض (123) نسبت به سینه (105) خیلی بزرگ است؛ بدن گلابی‌شکل است و همین باعث شیب زیاد شده است.",
    plain: "پهلو کمی تندتر از معمول است؛ در پارچهٔ خشک ممکن است پهلو بکشد. با درز وسط پشت درست می‌شود. به‌تنهایی فاجعه نیست.",
  },
  {
    id: "F4", title: "نام طولانی الگو/مشتری از صفحهٔ خلاصه و برگ کالیبراسیون بیرون می‌زند",
    file: "src/export/pdf.ts:344-351 (head / who) • src/export/pdf.ts:424-428 (برگ کالیبراسیون در حالت split)",
    sev: "cos", conf: "بالا",
    repro: "نام الگو ۸۰ حرف + نام مشتری ۸۰ حرف وارد کن (حداکثر مجاز در FormPage.tsx:59,69)، کاغذ دلخواه 148×210 بگیر و PDF بساز.",
    evidence: "اندازه‌گیری با textWidth: متن who با اندازهٔ 3.6 mm پهنای 204.1 mm دارد، در حالی که عرض چیدمان خلاصه 180 mm است. لبهٔ چپ متن ‎-9.1 mm از لبهٔ صفحه بیرون می‌رود (روی A4) و روی برگ کالیبراسیون 148 mm مقدار ‎-54.8 mm بیرون می‌رود. یعنی ابتدای نام بریده می‌شود و ممکن است روی تاریخ/شمارهٔ برگ بیفتد. الگو و مقیاس خراب نمی‌شود؛ فقط نام خوانا نیست. این باگ در کد اصلی هم بود و کد جدید آن را برای کاغذ کوچک بدتر کرده است.",
    plain: "اگر نام خیلی طولانی بنویسی، اول نام در چاپ بریده می‌شود. الگو درست است، ولی ممکن است اشتباه بفهمی مال کیست.",
  },
  {
    id: "F5", title: "نقشهٔ چیدن برگ‌ها وقتی برگ‌ها خیلی زیاد می‌شوند خوانا نیست",
    file: "src/export/pdf.ts:442-477 (slot / scale / c.text(tx+tw-1.2, … fa(t.page), 4))",
    sev: "mis", conf: "بالا",
    repro: "کاغذ 148×210 با اندازه‌های بزرگ (مثلاً dress=160) بگیر تا هر قطعه ۵×۱۰ برگ شود (بیش از ۱۰۰ برگ در کل). برگ نقشه را چاپ کن.",
    evidence: "محاسبه از روی فرمول کد: scale=0.0501، پهنای هر برگ روی نقشه 5.7 mm و ارتفاع 8.3 mm می‌شود، در حالی که متن شمارهٔ برگ با اندازهٔ 4 mm پهنای حدود 6.0 mm دارد و از کادر برگ بیرون می‌زند و روی همسایه می‌افتد. در حالت پیش‌فرض روی A5 پهنای برگ روی نقشه 11.2 mm است و مشکلی نیست. نوار پایین هر برگ الگو (ردیف/ستون) سالم است و می‌تواند جای نقشه را بگیرد، ولی نقشهٔ چاپی گمراه‌کننده می‌شود.",
    plain: "وقتی برگ‌ها خیلی زیادند، شماره‌ها روی نقشه روی هم می‌افتند و ممکن است برگ‌ها را اشتباه بچینی. از نوشتهٔ پایین هر برگ (ردیف/ستون) هم استفاده کن.",
  },
  {
    id: "F6", title: "اگر هیچ لایه‌ای انتخاب نشود، PDF خراب با Infinity ساخته می‌شود",
    file: "src/export/pdf.ts:205 (box با Infinity) • src/export/pdf.ts:539 (BBox)",
    sev: "cos", conf: "بالا برای کد، پایین برای کاربر",
    repro: "از طریق رابط کاربری نمی‌شود به این حالت رسید، چون لایهٔ outline همیشه روشن است (StudioPage.tsx:81 و منوی لایه‌ها outline را ندارد). فقط با فراخوانی مستقیم makePdf با layers خالی می‌شود.",
    evidence: "اجرای مستقیم: فایل PDF شامل بایت‌های «Infinity» در BBox شد: BBox: Infinity Infinity -Infinity -Infinity. این از نظر PDF نامعتبر است و Acrobat ممکن است فایل را رد کند. در حالت عادی رابط کاربری این اتفاق نمی‌افتد، پس لباس را خراب نمی‌کند، ولی کد باید در برابر باکس خالی محافظت شود.",
    plain: "در استفادهٔ عادی به این مشکل نمی‌خوری. فقط یک محافظتِ جاافتاده در کد است.",
  },
  {
    id: "F7", title: "حل‌کنندهٔ کاپ آستین گاهی می‌گوید «درست شد» ولی خورد آستین غلط است",
    file: "src/core/draft.ts:385-399 (axFor / ok در buildSleeve)",
    sev: "ruin", conf: "بالا",
    repro: "اندازه‌های تصادفی در محدودهٔ مجاز فیلدها وارد کن (مثلاً بازوی کوچک با حلقهٔ خیلی بزرگ). ۵۰۰ ترکیب تصادفی آزمایش شد.",
    evidence: "در ۸ مورد از ۵۰۰ مورد (1.6٪) مقدار s.ok=true بود ولی خورد واقعی با هدف فرق داشت؛ بزرگ‌ترین اختلاف 11.5 cm بود (خورد ‎-10.27 به‌جای 1.23). علت: axFor وقتی کاپ پشت به طول هدف نمی‌رسد، به‌جای شکست، مقدار حداکثر را برمی‌گرداند (draft.ts:388-389). خوشبختانه audit در audit.ts:94 خورد را دوباره از روی هندسه چک می‌کند و سطح bad می‌دهد، پس کاربر هشدار می‌گیرد. ولی پرچم ok خودش غلط است و پیام توضیحی هم برای این حالت ندارد.",
    plain: "در اندازه‌های عجیب، آستین به حلقه نمی‌خورد. برنامه هشدار قرمز می‌دهد که نبر، ولی اگر هشدار را نادیده بگیری لباس خراب می‌شود. برای بدن واقعی و هماهنگ این اتفاق نیفتاد (در پیش‌فرض خورد دقیقاً 2.00 بود).",
  },
  {
    id: "F8", title: "وقتی افت سرشانه از طول سرشانه بزرگ‌تر شود، سرشانهٔ جلو و پشت به هم نمی‌خورند",
    file: "src/core/draft.ts:211 (ub) • src/core/draft.ts:227 (uf) — Math.sqrt(Math.max(0, …))",
    sev: "ruin", conf: "بالا برای حالت عجیب، پایین برای بدن واقعی",
    repro: "سینهٔ خیلی بزرگ + گودی حلقهٔ خیلی زیاد + سرشانهٔ کوتاه وارد کن تا dyf > sh شود (مثلاً bust=170, ed=14, sh=8).",
    evidence: "در ۲۰۰۰ ترکیب تصادفی، وقتی dyf/sh > 1 شد اختلاف سرشانهٔ دوخته تا 0.98 cm رسید (مثلاً shF=9.81 در برابر shB=8.84). علت: وقتی dyf/sh>1 ریشهٔ منفی صفر می‌شود و بردار uf دیگر واحد نیست، پس طول سرشانهٔ جلو dyf می‌شود نه sh. برای بدن واقعی (dyf≈5, sh≈14) اختلاف دقیقاً 0.0000 بود. audit در audit.ts:105 این اختلاف را با تلرانس 0.05 cm چک می‌کند و bad می‌دهد.",
    plain: "این فقط با اندازه‌های غیرممکنِ بدنی پیش می‌آید (حلقه عمیق‌تر از قد بالاتنه). برنامه هشدار می‌دهد. با اندازهٔ واقعی مشکلی نیست.",
  },
  {
    id: "F9", title: "متن برگ‌های خلاصه روی کاغذ کوتاه خیلی ریز می‌شود",
    file: "src/export/pdf.ts:336-341 (flowH / addFlow) • src/export/pdf.ts:523 (muslin)",
    sev: "cos", conf: "متوسط",
    repro: "کاغذ دلخواه 210×148 بگیر و برگ متقال (برگ آخر خلاصه) را چاپ کن.",
    evidence: "addFlow کل صفحهٔ متنی را یکنواخت کوچک می‌کند: s = min(1, pw/210, ph/(bottom+8)). برای ph=148 و bottom≈260 مقدار s≈0.55 و اندازهٔ متن 3.4 mm به 1.9 mm می‌رسد. برگ الگو و مربع کالیبراسیون هرگز کوچک نمی‌شوند (اندازه‌گیری شد)، پس مقیاس الگو سالم است؛ فقط راهنمای متنی ریز و سخت‌خوان می‌شود.",
    plain: "راهنمای متنی روی کاغذ کوتاه ریز چاپ می‌شود، ولی خود الگو و مربع ۱۰×۱۰ درست‌اند.",
  },
  {
    id: "F10", title: "دکمهٔ گرفتن PDF حتی وقتی الگو خطای قرمز (bad) دارد فعال است",
    file: "src/studio/ExportDialog.tsx:43-65 (blockers) • src/studio/ExportDialog.tsx:131 (disabled)",
    sev: "mis", conf: "بالا",
    repro: "اندازه‌ای وارد کن که audit سطح bad بدهد (مثلاً خورد آستین جور نشد). پیام «این الگو خطا دارد و نباید بریده شود» نمایش داده می‌شود ولی دکمهٔ PDF فعال می‌ماند.",
    evidence: "دکمه فقط با busy / pieces / paper غیرفعال می‌شود، نه با blockers. یعنی کاربر می‌تواند PDF الگوی خراب را بگیرد و اگر هشدار را نخواند ببرد. این تصمیم طراحی است، ولی برای خیاطی که عجله دارد گمراه‌کننده است. بهتر بود دکمه تا رفع خطا غیرفعال شود یا تأیید صریح بخواهد.",
    plain: "برنامه می‌گوید «نبر» ولی باز هم PDF می‌دهد. اگر هشدار قرمز دیدی، نبر تا درستش کنی.",
  },
];

const okItems = [
  { t: "اندازهٔ هر برگ دقیقاً همان عرض×ارتفاع واردشده است", e: "MediaBox همهٔ برگ‌ها با خطای 0.0000 mm اندازه‌گیری شد (مثلاً 148×210 دقیقاً 148.0000×210.0000). برای A4/A3 برگ‌های الگو می‌توانند افقی (297×210) باشند؛ این رفتار کد اصلی است و عمدی است. برای کاغذ دلخواه همهٔ برگ‌ها دقیقاً همان اندازه‌اند." },
  { t: "مقیاس دقیقاً ۱ میلی‌متر = 72/25.4 نقطه است", e: "K=72/25.4 در pdf.ts:15 و تبدیل در addPage. مربع کالیبراسیون در همهٔ اندازه‌های آزمایش‌شده rect با اندازهٔ 100×100 در مختصات میلی‌متر بود و هیچ‌وقت با addFlow کوچک نشد. خط‌کش پایین هر برگ الگو خط 10→60 یعنی دقیقاً 50 mm بود." },
  { t: "چسباندن برگ‌ها هیچ خط، نقطه، پیکان یا برچسبی را گم نمی‌کند", e: "تست برداری مستقل: 54,626 نقطهٔ جوهر (نمونه‌برداری هر 0.5 mm از همهٔ مسیرها، خطوط خاکستری راهنما، متن‌ها با شکل واقعی حروف، نقطه‌ها و پیکان‌های راه‌پارچه) روی ۹ اندازهٔ کاغذ، با جای دوخت و بدون آن، با اندازه‌های بزرگ/کوچک. نتیجه: گمشده = 0. جابه‌جایی برگ‌ها در PDF (ترجمهٔ 1 0 0 1 … cm) دقیقاً با planTiles مطابقت داشت (خطای <0.001 mm). برگ‌های خالیِ حذف‌شده (مثلاً آستین r1c1 روی A5) واقعاً خالی بودند." },
  { t: "خروجی A4 و A3 بایت‌به‌بایت مثل کد اصلی است", e: "هش SHA-256 برای ۸ حالت (پیش‌فرض، جای دوخت+fitArm+cbSeam، نام طولانی، hb، فقط پشت، بدون قطعه، بدون لایه، قد لباس) بین کد قدیم و جدید یکسان بود. مثلاً A4 پیش‌فرض: 187ceba0… در هر دو. فقط دو فایل pdf.ts و ExportDialog.tsx عوض شده‌اند (diff -rq)." },
  { t: "ورودی نامعتبر کاغذ هرگز PDF نمی‌سازد", e: "validSize در pdf.ts:164-165 و paperSize در 166-169: کمتر از 148، ضلع بلند کمتر از 210، بیشتر از 5000، NaN و Infinity همه رد می‌شوند و RangeError می‌دهند. در ExportDialog.tsx:22-27 و 131 هم paper=null دکمه را غیرفعال می‌کند. آزمایش مستقیم makePdf با ۷ ورودی نامعتبر همه throw دادند و هیچ بایتی ساخته نشد." },
  { t: "درزهای دوخت در اندازه‌های واقعی به هم می‌خورند", e: "پیش‌فرض: سرشانهٔ دوختهٔ پشت و جلو هر دو 14.000 (اختلاف 0.0000)، پهلو هر دو 50.660 (اختلاف 0)، خورد آستین 2.00 دقیقاً برابر هدف. در ۲۰۰ ترکیب تصادفی پهلو همیشه دقیق بود؛ سرشانه و کاپ فقط در ترکیب‌های غیرممکنِ بدنی به هم نمی‌خوردند و audit آن‌ها را bad کرد (F7/F8)." },
  { t: "NaN و خودبریدگی در اندازه‌های مجاز پیدا نشد", e: "۳۰۰ ترکیب تصادفی در محدودهٔ فیلدها: هیچ NaN در صحنه/هندسه نبود (فقط fit.bracket وقتی fitArm خاموش است NaN داخلی است و در PDF/صحنه استفاده نمی‌شود — draft.ts:458). هیچ نقطه‌ای از خط الگو از خط وسط (x<0) رد نشد. پهلوی منفی فقط وقتی پیش آمد که کمر از سینه پهن‌تر وارد شد و checkBody هشدار داد." },
  { t: "نوار پایین برگ (برگ X، ردیف/ستون، خط‌کش ۵۰ mm) روی کاغذ باریک سالم است", e: "اندازه‌گیری strip برای pw=148 و شمارهٔ برگ تا 1000: اندازهٔ متن 3.2 mm ماند، لبهٔ چپ متن حدود 70 mm بود و روی خط‌کش (تا 60 mm) نمی‌افتاد. خط‌کش همیشه 50 mm بود." },
];

export default function App() {
  return (
    <div dir="rtl" lang="fa" className="min-h-screen bg-[#f7f5f0] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-5 py-8">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow">
              <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20 L4 8 Q4 4 8 4 L16 4 Q20 4 20 8 L20 20"/><path d="M4 12 H20"/><path d="M12 4 V20"/></svg>
            </div>
            <div>
              <h1 className="text-2xl font-black leading-9 sm:text-3xl">گزارش بررسی مستقل الگوکش متریک</h1>
              <p className="mt-1 text-sm leading-6 text-slate-600">چاپ کاغذ دلخواه (pdf.ts و ExportDialog.tsx) و ریاضیات الگو (src/core) — کد را اجرا کردم و خروجی را اندازه گرفتم، فقط نخواندم.</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">منبع بررسی: github.com/anatal3/repair3d/tree/main/olgoo — نسخهٔ قدیم (old-v1) و نسخهٔ جدید (new-v2) و print-changes.diff. در این مرحله <b>هیچ فایلی از پروژهٔ الگوکش تغییر نکرده است</b>؛ این صفحه فقط گزارش است و منتظر تأیید توست.</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-5 py-8">
        {/* Verdict */}
        <section className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-6 shadow-sm">
          <p className="text-xs font-bold tracking-wide text-amber-700">حکم نهایی</p>
          <h2 className="mt-1 text-2xl font-black leading-9">بعد از اصلاحات، قابل برش است — با تنظیمات پیش‌فرضِ الان نبرید</h2>
          <p className="mt-3 leading-8 text-slate-800">
            چاپ کاغذ دلخواه از نظر مقیاس، اندازهٔ برگ و چسباندن برگ‌ها <b>درست کار می‌کند</b> و باگ مقیاس/جابه‌جایی پیدا نکردم.
            ولی اندازه‌های پیش‌فرضِ برنامه حلقه را ۴ سانتی‌متر کوچک‌تر از بدن می‌سازد و کاپ و پهلو هم هشدار دارند؛ اگر همین‌طور ببری، لباس تنگ و چین‌دار می‌شود.
            با روشن کردن «تطبیق حلقه» و «درز وسط پشت» هر سه هشدار رفع می‌شود (اندازه‌گیری شد). چند ایراد کوچک دیگر (نام طولانی، نقشهٔ برگ‌های زیاد، و چند حالت عجیب) هم هست که قبل از برش باید درست شوند.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white px-3 py-1 font-bold border border-amber-300">چاپ: سالم</span>
            <span className="rounded-full bg-white px-3 py-1 font-bold border border-amber-300">الگوی پیش‌فرض: نبرید</span>
            <span className="rounded-full bg-white px-3 py-1 font-bold border border-amber-300">بعد از اصلاح F1 تا F5: قابل برش</span>
          </div>
        </section>

        {/* Plain summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-black">به زبان ساده، برای خیاط</h3>
          <ul className="mt-3 list-disc space-y-2 pr-5 leading-8 text-slate-700">
            <li>مربع ۱۰×۱۰ و خط‌کش ۵۰ میلی‌متری روی هر برگ دقیق‌اند. اگر مربع را اندازه بگیری و ۱۰۰ میلی‌متر باشد، چاپ روی ۱۰۰٪ بوده است.</li>
            <li>برگ‌ها را از روی ضربدرها کنار هم بگذار؛ هیچ خطی گم نمی‌شود. حتی خط‌های خاکستری راهنما هم گم نمی‌شوند (تست قبلی فقط خط‌های تیره را چک کرده بود).</li>
            <li>کاغذ دلخواه دقیقاً همان اندازه‌ای می‌شود که وارد می‌کنی؛ اگر اندازه غلط وارد کنی، PDF ساخته نمی‌شود.</li>
            <li>خروجی A4 و A3 دقیقاً مثل قبل است؛ چیزی خراب نشده است.</li>
            <li>مشکل اصلی چاپ نیست، خودِ اندازه‌های پیش‌فرض است: حلقه کوچک، کاپ کوتاه، پهلو تند. این سه را با دو دکمه‌ای که خودِ برنامه پیشنهاد می‌دهد درست کن، بعد ببر.</li>
            <li>اگر نام مشتری خیلی طولانی است، اول نام در چاپ بریده می‌شود؛ الگو درست است ولی نام را اشتباه نخوان.</li>
            <li>اگر هشدار قرمز «نباید بریده شود» دیدی، نبر. برنامه متأسفانه باز هم PDF می‌دهد، پس خودت حواست باشد.</li>
          </ul>
        </section>

        {/* Methods */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-black">چطور بررسی کردم (اندازه‌گیری، نه فقط خواندن)</h3>
          <div className="mt-3 grid gap-3 text-sm leading-7 text-slate-700 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4"><b>اجرای کد در Node:</b> هر دو نسخهٔ قدیم و جدید را نصب و اجرا کردم، PDF ساختم و MediaBox، مربع کالیبراسیون و خط‌کش را از داخل فایل PDF (بعد از باز کردن Flate) خواندم.</div>
            <div className="rounded-xl bg-slate-50 p-4"><b>مرجع مستقل:</b> برای چسباندن برگ‌ها از صحنهٔ خام (scene) و SVG (sceneToSvg در svg.ts) استفاده کردم، نه از خودِ کد PDF. همهٔ رنگ‌ها را چک کردم، نه فقط پیکسل‌های تیرهٔ زیر ۱۱۰.</div>
            <div className="rounded-xl bg-slate-50 p-4"><b>تست برداری چسباندن:</b> ۵۴٬۶۲۶ نقطهٔ جوهر با نمونه‌برداری هر ۰٫۵ mm از همهٔ مسیرها، متن‌ها، نقطه‌ها و پیکان‌ها؛ هر نقطه باید روی دست‌کم یک برگِ نگه‌داشته‌شده بیفتد.</div>
            <div className="rounded-xl bg-slate-50 p-4"><b>رندر با PyMuPDF:</b> برگ‌های همسایه را رندر کردم و ناحیهٔ هم‌پوشانی ۱۵ mm را پیکسل‌به‌پیکسل مقایسه کردم؛ اختلاف رندر خیلی کمتر از جابه‌جایی ۱ mm بود و فقط روی خط‌های عمودی (حاشیه/خط وسط) به‌خاطر آنتی‌الیاسینگ بود.</div>
            <div className="rounded-xl bg-slate-50 p-4"><b>بایت‌به‌بایت A4/A3:</b> هش SHA-256 خروجی قدیم و جدید برای ۸ حالت مختلف یکسان بود.</div>
            <div className="rounded-xl bg-slate-50 p-4"><b>فاز ریاضیات الگو:</b> ۳۰۰ ترکیب تصادفی در محدودهٔ مجاز فیلدها + حالت‌های حدی و عجیب؛ NaN، خودبریدگی، طول درزها و خورد آستین را چک کردم.</div>
          </div>
        </section>

        {/* Acceptance */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-black">نتیجهٔ ۶ معیار پذیرش</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm leading-7">
              <thead><tr className="border-b text-right text-slate-500"><th className="py-2 pl-3">معیار</th><th className="py-2 pl-3">نتیجه</th><th className="py-2">شواهد اندازه‌گیری‌شده</th></tr></thead>
              <tbody className="divide-y">
                <tr><td className="py-3 pl-3 font-bold">۱. اندازهٔ هر برگ دقیقاً عرض×ارتفاع</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">خطای MediaBox برابر 0.0000 mm در همهٔ اندازه‌ها (148×210 تا 5000×148). برای A4/A3 برگ الگو می‌تواند افقی باشد — رفتار اصلی و عمدی.</td></tr>
                <tr><td className="py-3 pl-3 font-bold">۲. مقیاس ۱ mm = 72/25.4 pt، مربع ۱۰۰×۱۰۰، خط‌کش ۵۰ mm</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">مربع در همهٔ اندازه‌ها 100×100 در مختصات mm و بدون کوچک‌شدن؛ خط‌کش 10→60 یعنی 50 mm در همهٔ برگ‌های الگو.</td></tr>
                <tr><td className="py-3 pl-3 font-bold">۳. چسباندن برگ‌ها بدون گم/دوبل/جابه‌جایی &gt;0.1 mm</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">گمشده 0 از 54,626 نقطه (همهٔ رنگ‌ها). ترجمهٔ برگ‌ها در PDF با planTiles خطای &lt;0.001 mm. دوبلِ بیش از ۲ برگ فقط در گوشهٔ ۱۵×۱۵ mm است که عمدی است (هم‌پوشانی).</td></tr>
                <tr><td className="py-3 pl-3 font-bold">۴. A4/A3 بایت‌به‌بایت مثل کد اصلی</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">هش یکسان در ۸ حالت؛ فقط pdf.ts و ExportDialog.tsx عوض شده‌اند.</td></tr>
                <tr><td className="py-3 pl-3 font-bold">۵. هیچ چیز غیرمرتبطی عوض نشده</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">diff -rq بین old-v1 و new-v2 فقط همان دو فایل را نشان می‌دهد.</td></tr>
                <tr><td className="py-3 pl-3 font-bold">۶. ورودی نامعتبر کاغذ هرگز PDF نمی‌سازد</td><td className="py-3 pl-3"><Badge s="ok" /></td><td className="py-3">۷ ورودی نامعتبر (کمتر از 148، بلندتر از 5000، NaN، Infinity، منفی) همه RangeError دادند؛ در رابط هم دکمه غیرفعال می‌شود.</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Findings */}
        <section>
          <h3 className="text-xl font-black">یافته‌ها — هر کدام: کجا، چطور تکرار می‌شود، چه اندازه گرفتم، شدت و اطمینان</h3>
          <p className="mt-2 text-sm leading-7 text-slate-600">شدت‌ها: «لباس را خراب می‌کند» یعنی اگر نادیده بگیری پارچه خراب می‌شود؛ «گمراه‌کننده» یعنی ممکن است اشتباه ببری/بچینی؛ «ظاهری» یعنی الگو درست است ولی خوانایی/ظاهر مشکل دارد.</p>
          <div className="mt-4 space-y-4">
            {findings.map((f) => (
              <article key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-slate-900 px-2 py-1 text-xs font-black text-white" dir="ltr">{f.id}</span>
                  <h4 className="flex-1 text-base font-black leading-7">{f.title}</h4>
                  <Badge s={f.sev} />
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-500" dir="ltr" style={{ textAlign: "left" }}>{f.file}</p>
                <div className="mt-3 grid gap-3 text-sm leading-7 text-slate-700 md:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-4"><b>چطور تکرار می‌شود:</b> {f.repro}</div>
                  <div className="rounded-xl bg-slate-50 p-4"><b>شواهد اندازه‌گیری‌شده:</b> {f.evidence}</div>
                </div>
                <p className="mt-3 leading-8 text-slate-800"><b>به زبان ساده:</b> {f.plain}</p>
                <div className="mt-2"><Conf v={f.conf} /></div>
              </article>
            ))}
          </div>
        </section>

        {/* No bug */}
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <h3 className="text-lg font-black text-emerald-900">چیزهایی که باگ نبود — «باگ پیدا نشد» هم نتیجهٔ معتبر است</h3>
          <ul className="mt-3 space-y-3">
            {okItems.map((o, i) => (
              <li key={i} className="rounded-xl bg-white p-4 text-sm leading-7 text-slate-800">
                <b>{o.t}</b><br /><span className="text-slate-600">{o.e}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Could not verify */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-black">چه چیزهایی را نتوانستم بررسی کنم — صریح می‌گویم</h3>
          <ul className="mt-3 list-disc space-y-2 pr-5 leading-8 text-slate-700">
            <li><b>چاپگر واقعی:</b> در این محیط چاپگر ندارم. اینکه درایور چاپگر کاغذ سفارشی را درست بفهمد یا حاشیهٔ غیرقابل چاپش بیشتر از ۱۰ mm باشد، فقط با چاپ واقعی و اندازه گرفتن مربع ۱۰×۱۰ معلوم می‌شود.</li>
            <li><b>Acrobat، Safari، Firefox و مرورگر بدون CompressionStream:</b> در این محیط مرورگر/Acrobat ندارم. کد برای نبود CompressionStream به حالت بدون فشرده‌سازی برمی‌گردد (pdf.ts:101-109) که از نظر PDF معتبر است، ولی در Safari/Firefox قدیمی تست نشد. PDF را با PyMuPDF باز کردم و سالم بود، ولی این جای Acrobat را نمی‌گیرد.</li>
            <li><b>دوخت واقعی روی پارچه/متقال:</b> اینکه شیب ۱۹٫۳° یا کاپ ۲۰٪ در عمل چقدر چین می‌اندازد، فقط با پروو روی متقال معلوم می‌شود. من فقط سازگاری داخلی فرمول‌ها و اندازه‌ها را چک کردم، نه استاندارد بیرونی آلدریچ را با کتاب مرجع.</li>
            <li><b>متن فارسی در PDF:</b> متن‌ها به‌صورت مسیر برداری (outline) رسم می‌شوند و به فونت وابسته نیستند؛ شکل حروف را با svg.ts مقایسه کردم، ولی رندر نهایی حروف فارسی را با چشم انسان در Acrobat ندیدم.</li>
          </ul>
        </section>

        {/* Fixes proposed, not applied */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-lg font-black">پیشنهاد اصلاح — هنوز اعمال نشده، منتظر تأیید توست</h3>
          <ol className="mt-3 list-decimal space-y-2 pr-5 leading-8 text-slate-700">
            <li>پیش‌فرض‌ها را سازگار کن: یا fitArm و cbSeam را پیش‌فرض روشن کن، یا ah/hip پیش‌فرض را طوری عوض کن که هشدار ندهد (F1–F3).</li>
            <li>متن who را کوتاه/دولایه کن یا با wrap به دو خط بشکن تا از صفحه بیرون نزند (F4).</li>
            <li>وقتی پهنای برگ روی نقشه کمتر از ~۸ mm شد، شمارهٔ برگ را کوچک‌تر کن یا حذف کن و فقط ردیف/ستون بگذار (F5).</li>
            <li>در planTiles/makePdf اگر باکس خالی بود، BBox معتبر بگذار یا PDF نساز (F6).</li>
            <li>در buildSleeve وقتی axFor به هدف نمی‌رسد، ok را false کن (F7) و در ub/uf وقتی dyf&gt;sh است، به‌جای صفر کردن ریشه، هشدار/خطا بده (F8).</li>
            <li>وقتی audit سطح bad دارد، دکمهٔ PDF را غیرفعال کن یا تأیید صریح بخواه (F10).</li>
          </ol>
          <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">طبق دستور تو در این مرحله هیچ فایلی از پروژهٔ الگوکش ویرایش نشد. بعد از تأیید تو، اصلاحات را فقط در همان دو فایل چاپ (و در صورت تأیید، در draft/audit برای F7/F8) اعمال می‌کنم و دوباره اندازه می‌گیرم.</p>
        </section>

        <footer className="pb-10 text-center text-xs leading-6 text-slate-500">
          گزارش مستقل — کد اجرا و اندازه‌گیری شد، نه فقط خوانده شد. نام فایل‌ها و توابع به انگلیسی آمده تا در کد پیدایشان کنی.
        </footer>
      </main>
    </div>
  );
}
