/** Shirt-only input model. All drafting units are centimetres, never pixels. */
export type Evidence = "document" | "source" | "assumption";
export type Fit = "slim" | "regular" | "loose";
export type SizeTable = "A" | "B";
export const EVIDENCE_LABEL: Record<Evidence, string> = { document: "سند", source: "منبع", assumption: "فرض" };
export const SOURCES = {
  shirts: { title: "M. Müller & Sohn · Pattern Construction for Shirts", url: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/", note: "مچ ۶، دو پیلی ۲٫۵، چاک ۱۲، پایه ۳٫۲ و برگردان ۴٫۲؛ این مقادیر از مدل رگلان آزادند، نه مختصات بلوک کلاسیک." },
  conductors: { title: "M. Müller & Sohn · Dress Shirts for Musicians and Conductors", url: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/", note: "سجاف ۳، هم‌پوشانی ۱٫۵، دکمهٔ اول ۶ و فاصلهٔ ۹٫۵؛ کنترل طول یقه در CB." },
  charts: { title: "M. Müller & Sohn · Measurement Charts for Men’s Wear", url: "https://www.muellerundsohn.com/en/shop/measurement-charts-for-mens-wear/", note: "تأیید تفاوت دور گردن و دور خط یقه؛ اعداد کامل جداول A و B فقط از سند کاربر رونویسی شده‌اند." },
  sleeves: { title: "Werdedesigner · Basiswissen", url: "https://www.werdedesigner.com/basiswissen/", note: "آستین نامتقارن و لزوم چرت جلو و پشت. بحث آزادی بلوک زنانه، دلیل رد یا اثبات آزادی باسن پیراهن نیست." },
  ease: { title: "Werdedesigner · Zugaben", url: "https://www.werdedesigner.com/zugaben/", note: "آزادی تابع مدل، ماده و پرو است؛ مقدار عمومی برای باسن پیراهن تعیین نشده است." },
};
export interface Provenance { kind: Evidence; reason: string; url?: string }
export interface Field<K extends string = string> { key: K; label: string; short?: string; min: number; max: number; step?: number; evidence: Evidence; reason: string; source?: keyof typeof SOURCES; unit?: string }
export interface Measures {
  height: number; chest: number; waist: number; hip: number; neck_girth: number; neckline_girth: number;
  sleeve_length: number; shirt_length: number; back_waist_length: number; front_waist_length: number;
  shoulder_length: number; shoulder_drop: number; bicep_girth: number; wrist_girth: number;
  waist_to_hip: number; measured_scye_depth: number; measured_back_width: number; front_neck_depth: number; back_neck_depth: number;
}
export interface Parameters {
  chest_half_ease: number; waist_ease: number; hip_ease: number; bicep_ease: number; cuff_ease: number;
  cap_ease: number; cap_subtract: number; scye_ease: number; scye_raise: number; shoulder_shift: number;
  yoke_depth: number; cuff_height: number; cuff_overlap: number; pleat_intake: number; pleat_count: number;
  slit_length: number; slit_offset: number; tower_width: number; underplacket_width: number;
  placket_width: number; overlap: number; first_button: number; button_spacing: number; buttonhole_length: number;
  collar_roll: number; stand_height: number; stand_front_height: number; collar_width: number; collar_tip: number;
  hem_drop: number; pocket_width: number; pocket_height: number; belly_share: number; seam_main: number; seam_hem: number;
  back_ease_share: number; scye_ease_share: number; armhole_back_shape: number; armhole_front_shape: number;
  cap_front_shape: number; cap_back_shape: number; cap_front_ease_share: number; front_notch_distance: number; back_notch_distance: number;
  collar_fall_roll: number; stand_front_rise: number; neck_curve_factor: number;
  neck_min_ease: number; abdomen_deduction: number; pocket_cf_distance: number; pocket_top_drop: number;
}
export type MeasureKey = keyof Measures;
export type ParamKey = keyof Parameters;
export interface Project {
  version: 1; id: string; name: string; table: SizeTable; size: number; fit: Fit; m: Measures; p: Parameters;
  provenance: Record<string, Provenance>; seamEnabled: boolean; pocketEnabled: boolean; updatedAt: string;
}
const doc = "از سند پیوست کاربر؛ متن کامل صفحهٔ ۴۹ به‌طور مستقل در دسترس نیست.";
const assumption = "انتخاب مهندسی برای شروع پرو؛ قابل ویرایش است و قاعدهٔ رسمی مولر محسوب نمی‌شود.";
export const MEASURE_FIELDS: Field<MeasureKey>[] = [
  { key: "height", label: "قد کل", min: 145, max: 210, evidence: "document", reason: doc },
  { key: "chest", label: "دور سینه", min: 76, max: 160, evidence: "document", reason: "اندازهٔ بدن، بدون آزادی؛ متر افقی زیر بغل." },
  { key: "waist", label: "دور کمر", min: 60, max: 175, evidence: "document", reason: "اندازهٔ بدن در کمر طبیعی؛ شکم را داخل نکشید." },
  { key: "hip", label: "دور باسن", min: 76, max: 180, evidence: "document", reason: "برجسته‌ترین قسمت نشیمن، بدون آزادی." },
  { key: "neck_girth", label: "دور گردن", short: "neck_girth", min: 30, max: 58, evidence: "document", reason: "دور گردن بدن؛ با دور خط یقه متفاوت است. جدول A این ستون را ندارد." },
  { key: "sleeve_length", label: "قد آستین", min: 45, max: 85, evidence: "document", reason: "از سرشانه تا مچ؛ ارتفاع مچ از الگوی آستین کم می‌شود." },
  { key: "shirt_length", label: "قد پیراهن", min: 60, max: 105, evidence: "assumption", reason: "پیش‌فرض مستقل: ۰٫۴۳ قد کل، گرد شده؛ از مهرهٔ گردن تا پایین وسط پشت. روی بدن اندازه بگیرید." },
  { key: "back_waist_length", label: "قد بالاتنهٔ پشت", min: 34, max: 57, evidence: "document", reason: "پیش‌فرض قد کل ÷ ۴؛ اندازهٔ واقعی بدن اولویت دارد." },
  { key: "front_waist_length", label: "قد بالاتنهٔ جلو", min: 34, max: 62, evidence: "assumption", reason: "ابتدا برابر قد پشت. اختلاف با قد پشت به افزونهٔ طول CF زیر حلقه تبدیل می‌شود، نه جابه‌جایی شانه؛ بازسازی مهندسی و نیازمند پرو است." },
  { key: "shoulder_length", label: "طول سرشانه", min: 10, max: 23, evidence: "assumption", reason: "پیش‌فرض: سینه ÷ ۱۰ + ۴٫۵. اندازهٔ گردن تا استخوان سرشانه را جایگزین کنید." },
  { key: "shoulder_drop", label: "افت سرشانه", min: 1, max: 7, evidence: "assumption", reason: "افت عمودی ۳٫۵؛ طول مورب هر دو شانه دقیقاً از اندازهٔ سرشانه ساخته می‌شود." },
  { key: "bicep_girth", label: "دور بازو", min: 22, max: 60, evidence: "assumption", reason: "در A: برآورد مستقل ۰٫۲ سینه + ۱۳. در B: دادهٔ سند. اندازهٔ بدن توصیه می‌شود." },
  { key: "wrist_girth", label: "دور مچ", min: 13, max: 28, evidence: "assumption", reason: "جدول A فاقد این اندازه است؛ مقدار آغازین مستقل ۱۷٫۵ + ۰٫۱(سایز−۵۰)." },
  { key: "neckline_girth", label: "دور خط یقهٔ مرجع", short: "neckline_girth", min: 32, max: 65, evidence: "assumption", reason: "A: گردن + ۳٫۵ به‌عنوان مرجع مستقل. B: ستون Ng سند. فقط برای مقایسه؛ یقه از هندسهٔ واقعی تنه ساخته می‌شود." },
  { key: "waist_to_hip", label: "کمر تا باسن", min: 14, max: 26, evidence: "assumption", reason: "شروع از ۲۰؛ فاصلهٔ عمودی کمر طبیعی تا خط باسن را روی بدن بسنجید." },
  { key: "measured_scye_depth", label: "عمق حلقهٔ اندازه‌گیری‌شده", min: 0, max: 35, evidence: "document", reason: "صفر یعنی فرمول سینه ÷ ۱۰ + ۱۲؛ در غیر این صورت اندازهٔ بدن با نوار مقوایی استفاده می‌شود." },
  { key: "measured_back_width", label: "کارور کامل پشت", min: 0, max: 60, evidence: "document", reason: "صفر یعنی فرمول خام. مقدار غیرصفر، عرض کامل کتف بین دو حلقه است؛ در محاسبه نصف می‌شود." },
  { key: "front_neck_depth", label: "گودی یقهٔ جلو", min: 5, max: 14, evidence: "assumption", reason: "پیش‌فرض گردن ÷ ۶ + ۲٫۷۵. شکل ربع‌بیضی بازسازی مهندسی است؛ مختصات صفحهٔ ۴۹ نیست." },
  { key: "back_neck_depth", label: "گودی یقهٔ پشت", min: 1, max: 5, evidence: "assumption", reason: "گودی ۲ از خط پایه؛ پس از جابه‌جایی موازی شانه، منحنی پشت دوباره ساخته می‌شود." },
];
export const PARAM_FIELDS: Field<ParamKey>[] = [
  { key: "chest_half_ease", label: "آزادی نصف سینه", min: 4, max: 9, evidence: "document", reason: "جذب ۴–۶، معمولی ۶٫۵–۸٫۵ و آزاد حدود ۹؛ روی کل دور دو برابر است." },
  { key: "waist_ease", label: "آزادی کل کمر", min: 4, max: 30, evidence: "assumption", reason: "شروع جذب ۱۰، معمولی ۱۴، آزاد ۱۸؛ صرفاً هدف تمام‌شدهٔ قابل ویرایش." },
  { key: "hip_ease", label: "آزادی کل باسن", min: 4, max: 32, evidence: "assumption", reason: "ابهام سند حل‌نشده در منبع اولیه؛ ۱۶ روی کل دور قانون اجباری نیست. شروع ۱۰ / ۱۴ / ۱۸ و آزمون متقال." },
  { key: "bicep_ease", label: "حداقل آزادی بازو", min: 2, max: 12, evidence: "assumption", reason: "حداقل هدف عرض بازو؛ اگر با حلقه و تاج سازگار نباشد، صدور خروجی مسدود می‌شود." },
  { key: "cuff_ease", label: "آزادی کل مچ", min: 3, max: 9, evidence: "assumption", reason: "۵ برای راحتی مچ؛ هم‌پوشانی مچ جدا افزوده می‌شود." },
  { key: "cap_ease", label: "خورد کل تاج آستین", min: 0, max: 2, evidence: "assumption", reason: "شروع ۰٫۵ برای پارچهٔ پیراهنی؛ به جلو ۴۰٪ و پشت ۶۰٪، فقط بالای چرت‌ها تخصیص می‌یابد." },
  { key: "cap_subtract", label: "کسر ارتفاع تاج از Ac/3", min: 3, max: 9, evidence: "assumption", reason: "فقط مقدار ۶ برای تاج تخت جذب از سند است؛ معمولی ۵ و آزاد ۷ فرض مهندسی‌اند، نه فرمول تأییدشدهٔ مولر." },
  { key: "scye_ease", label: "افزونهٔ عمق حلقه", min: 0, max: 4, evidence: "assumption", reason: "جذب ۰، معمولی ۱، آزاد ۲؛ پارامتر طراحی و نیازمند پرو." },
  { key: "scye_raise", label: "بالاآمدن خط حلقه", min: 0, max: 1, evidence: "document", reason: "عمق نهایی حلقهٔ پیراهن: Sd منهای ۰ تا ۱؛ پیش‌فرض ۰٫۵." },
  { key: "shoulder_shift", label: "انتقال شانه به جلو", min: 0, max: 3, evidence: "document", reason: "انتقال موازی ۲ از سند؛ در این بازسازی جهت عمودی استفاده می‌شود، نه افست عمود بر شانه." },
  { key: "yoke_depth", label: "عمق یوک", min: 7, max: 15, evidence: "document", reason: "نمونهٔ ۱۰ از سند؛ محل برش یوک افقی است و دو لبه از یک مسیر مشترک ساخته می‌شوند." },
  { key: "cuff_height", label: "پهنای مچ تمام‌شده", min: 4, max: 9, evidence: "source", reason: "۶ در نمونهٔ رسمی پیراهن رگلان آزاد؛ برای این مدل اقتباس شده است.", source: "shirts" },
  { key: "cuff_overlap", label: "هم‌پوشانی مچ", min: 1.5, max: 4, evidence: "assumption", reason: "۲٫۵؛ از دهانهٔ دوخت جدا است. محل دکمه و جادکمه مشخص می‌شود." },
  { key: "pleat_intake", label: "گودی هر پیلی آستین", min: 1, max: 3.5, evidence: "source", reason: "دو پیلی با گودی ۲٫۵ در مقالهٔ رسمی؛ قابل تغییر برای پرو.", source: "shirts" },
  { key: "pleat_count", label: "تعداد پیلی آستین", min: 1, max: 3, step: 1, unit: "عدد", evidence: "source", reason: "دو پیلی در نمونهٔ رسمی.", source: "shirts" },
  { key: "slit_length", label: "قد چاک آستین", min: 8, max: 17, evidence: "source", reason: "چاک ۱۲ در نمونهٔ رسمی پیراهن آزاد.", source: "shirts" },
  { key: "slit_offset", label: "چاک تا لبهٔ پشت آستین", min: 4, max: 10, evidence: "assumption", reason: "۷ از لبهٔ مچِ پشت؛ جملهٔ ناقص ۲٫۵ سند به قانون عمومی تبدیل نشده است." },
  { key: "tower_width", label: "پهنای پلاکت برجی", min: 1.8, max: 3.5, evidence: "assumption", reason: "۲٫۵ تمام‌شده؛ پوستهٔ بازشده دو پهنا + ۲، با نوک ۲٫۵ و خط اتصال به طول چاک." },
  { key: "underplacket_width", label: "پهنای نوار زیرچاک", min: 2, max: 4.5, evidence: "assumption", reason: "نوار بازشدهٔ ۳، با خط تای وسط؛ هندسهٔ اجرایی باید در متقال آزموده شود." },
  { key: "placket_width", label: "پهنای سجاف تمام‌شده", min: 2.5, max: 4, evidence: "document", reason: "۳؛ روکش چپ سه پهنا، روکش راست دو پهنا. روکش‌ها به لبهٔ موجود وصل می‌شوند و به دور لباس افزوده نمی‌شوند." },
  { key: "overlap", label: "هم‌پوشانی روی CF", min: 1, max: 2, evidence: "document", reason: "۱٫۵ در هر جلو؛ اندازه‌گیری دورها همواره تا CF و بدون شمارش هم‌پوشانی است." },
  { key: "first_button", label: "دکمهٔ اول زیر یقه", min: 4, max: 8, evidence: "document", reason: "۶ زیر نقطهٔ یقه روی CF؛ منطبق با مقالهٔ رسمی تاکسیدو.", source: "conductors" },
  { key: "button_spacing", label: "فاصلهٔ دکمه‌ها", min: 7, max: 11, evidence: "document", reason: "۹٫۵ در مدل تاکسیدو؛ فاصلهٔ ۹٫۲ مدل پیلی‌دار دیگری است و مخلوط نشده است.", source: "conductors" },
  { key: "buttonhole_length", label: "طول جادکمه", min: 1, max: 2, evidence: "assumption", reason: "۱٫۳؛ با قطر دکمه و ضخامت پارچه تطبیق دهید." },
  { key: "collar_roll", label: "گردش پایه در CB", min: 0.4, max: 1.2, evidence: "document", reason: "۰٫۷ در پشت و ۱٫۴ در جلو؛ طول نهایی فقط با جابه‌جایی CB تصحیح می‌شود." },
  { key: "stand_height", label: "پهنای پایهٔ یقه در پشت", min: 2.5, max: 4, evidence: "source", reason: "۳٫۲ در نمونهٔ رسمی یقهٔ دو تکه.", source: "shirts" },
  { key: "stand_front_height", label: "پهنای پایه در جلو", min: 2.2, max: 3.4, evidence: "source", reason: "۲٫۷ در نمونهٔ رسمی یقهٔ دو تکه؛ یقهٔ تاکسیدو مدل متفاوتی است.", source: "shirts" },
  { key: "collar_width", label: "پهنای برگردان یقه", min: 3.2, max: 6, evidence: "source", reason: "۴٫۲ از مقالهٔ رسمی؛ شکل نوک و کنترل‌های بزیهٔ این برنامه فرض مهندسی است.", source: "shirts" },
  { key: "collar_tip", label: "بیرون‌آمدگی نوک یقه", min: 0.5, max: 3, evidence: "assumption", reason: "۱٫۵؛ فرم برگردان آزمایشی است و جای مختصات منتشرنشدهٔ مولر را نمی‌گیرد." },
  { key: "hem_drop", label: "افت هلال پایین", min: 0, max: 4, evidence: "assumption", reason: "۲ در وسط پشت؛ قد پیراهن شامل این افت است." },
  { key: "pocket_width", label: "پهنای جیب", min: 9, max: 17, evidence: "assumption", reason: "شروع ۱۳؛ جیب وصله‌ای پنج‌ضلعی مستقل با محل نصب روی جلوی چپ." },
  { key: "pocket_height", label: "قد جیب", min: 10, max: 19, evidence: "assumption", reason: "شروع ۱۴؛ نوک جیب ۲ بالاتر از اضلاع است. سجاف بالای جیب در لایهٔ جای دوخت اعمال می‌شود." },
  { key: "belly_share", label: "سهم برجستگی شکم در جلو", min: 0, max: 0.6, step: 0.05, unit: "نسبت", evidence: "assumption", reason: "جابجایی ثابت عرض از پشت به جلو = max(کمر−سینه،۰) × سهم ÷ ۴. این بلوک رسمی اندام شکم‌دار نیست." },
  { key: "seam_main", label: "جای دوخت عمومی", min: 0.5, max: 2, evidence: "assumption", reason: "۱؛ فقط پس از ساخت الگوی خالص، با افست مستقل اضافه می‌شود. روی خط دولا صفر است." },
  { key: "seam_hem", label: "جای دوخت پایین و سر جیب", min: 1.5, max: 4, evidence: "assumption", reason: "۲٫۵؛ پوش هندسی مستقل، در راستای عمودی پایین تنه و بالای جیب." },
];
export const FITS: { id: Fit; label: string; english: string; range: [number, number]; half: number }[] = [
  { id: "slim", label: "جذب", english: "Slim fit", range: [4, 6], half: 5 },
  { id: "regular", label: "معمولی", english: "Regular fit", range: [6.5, 8.5], half: 7.5 },
  { id: "loose", label: "آزاد", english: "Loose fit", range: [9, 9], half: 9 },
];
export const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64];
const HEIGHT_A = [168, 171, 174, 177, 180, 182, 184, 186, 188, 190, 192];
const HEIGHT_B = [176, 177, 178, 179, 180, 181, 182, 183, 184, 184, 184];
const WAIST_A = [78, 82, 86, 90, 94, 98, 104, 110, 116, 122, 126];
const WAIST_B = [78, 82, 86, 90, 95, 100, 105, 110, 115, 120, 125];
const HIP_A = [90, 94, 98, 102, 106, 110, 116, 120, 124, 128, 132];
const HIP_B = [90, 94, 98, 102, 105, 108, 111, 114, 117, 120, 123];
const SLEEVE_A = [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71];
const SLEEVE_B = [62.5, 63, 63.5, 64, 64.5, 65, 65.5, 66, 66.5, 66.5, 66.5];
export function rawWidths(chest: number) {
  const back = chest <= 112 ? chest * 0.2 - 1 : chest * 0.1 + 10.5;
  const scye = chest * 0.1 + 2;
  const front = chest <= 112 ? chest * 0.2 - 1 : chest / 2 - back - scye;
  return { back, scye, front };
}
export function standardMeasures(table: SizeTable, size: number): Measures {
  const i = SIZES.indexOf(size);
  if (i < 0) throw new Error("سایز پشتیبانی نمی‌شود");
  const height = (table === "A" ? HEIGHT_A : HEIGHT_B)[i];
  const chest = size * 2;
  const neck = table === "B" ? 37 + i : chest / 4 + 15;
  return {
    height, chest, waist: (table === "A" ? WAIST_A : WAIST_B)[i], hip: (table === "A" ? HIP_A : HIP_B)[i],
    neck_girth: neck, neckline_girth: neck + 3.5, sleeve_length: (table === "A" ? SLEEVE_A : SLEEVE_B)[i],
    shirt_length: Math.round(height * 0.43), back_waist_length: height / 4, front_waist_length: height / 4,
    shoulder_length: chest / 10 + 4.5, shoulder_drop: 3.5, bicep_girth: table === "B" ? 30 + i : chest * 0.2 + 13,
    wrist_girth: table === "B" ? 16.5 + 0.3 * i : 17.5 + 0.1 * (size - 50), waist_to_hip: 20,
    measured_scye_depth: 0, measured_back_width: 0, front_neck_depth: neck / 6 + 2.75, back_neck_depth: 2,
  };
}
export function fitParameters(fit: Fit): Parameters {
  const i = fit === "slim" ? 0 : fit === "regular" ? 1 : 2;
  return {
    chest_half_ease: [5, 7.5, 9][i], waist_ease: [10, 14, 18][i], hip_ease: [10, 14, 18][i], bicep_ease: [3, 4, 5][i],
    cuff_ease: 5, cap_ease: 0.5, cap_subtract: [6, 5, 7][i], scye_ease: [0, 1, 2][i], scye_raise: 0.5,
    shoulder_shift: 2, yoke_depth: 10, cuff_height: 6, cuff_overlap: 2.5, pleat_intake: 2.5, pleat_count: 2,
    slit_length: 12, slit_offset: 7, tower_width: 2.5, underplacket_width: 3, placket_width: 3, overlap: 1.5,
    first_button: 6, button_spacing: 9.5, buttonhole_length: 1.3, collar_roll: 0.7, stand_height: 3.2,
    stand_front_height: 2.7, collar_width: 4.2, collar_tip: 1.5, hem_drop: 2, pocket_width: 13, pocket_height: 14,
    belly_share: 0.35, seam_main: 1, seam_hem: 2.5,
    back_ease_share: 0.25, scye_ease_share: 0.6, armhole_back_shape: 1, armhole_front_shape: 1.5,
    cap_front_shape: 0.55, cap_back_shape: 0.65, cap_front_ease_share: 0.4, front_notch_distance: 6, back_notch_distance: 6.5,
    collar_fall_roll: 1.2, stand_front_rise: 1.4, neck_curve_factor: 0.55228475,
    neck_min_ease: 1, abdomen_deduction: 0.75, pocket_cf_distance: 8.5, pocket_top_drop: 2.5,
  };
}
PARAM_FIELDS.push(
  { key: "neck_min_ease", label: "حداقل آزادی دور گردن", min: 0.5, max: 3, evidence: "assumption", reason: "حداقل ۱ روی کل خط یقه برای جلوگیری از یقهٔ تنگ؛ با تغییر گودی یقه کنترل کنید، نه با افزایش پنهان طول پایه." },
  { key: "abdomen_deduction", label: "کسر عرض شکم از ربع کمر", min: 0.5, max: 1, evidence: "document", reason: "Abw = Wg/4 − ۰٫۵ تا ۱؛ اگر از Cw کمتر شد همان Cw در راهنما استفاده می‌شود." },
  { key: "pocket_cf_distance", label: "جیب تا خط وسط جلو", min: 5, max: 13, evidence: "assumption", reason: "۸٫۵ از CF تا لبهٔ داخلی جیب؛ محل نهایی باید روی متقال تعیین شود." },
  { key: "pocket_top_drop", label: "بالای جیب زیر خط سینه", min: 0, max: 7, evidence: "assumption", reason: "۲٫۵ پایین‌تر از خط سینه؛ سراسر جیب باید در مرز واقعی جلوی چپ بگنجد." },
  { key: "back_ease_share", label: "سهم آزادی پشت", min: 0.15, max: 0.4, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "شروع ۰٫۲۵ از آزادی نصف سینه؛ سهم جلو باقی‌ماندهٔ پشت و حلقه است." },
  { key: "scye_ease_share", label: "سهم آزادی عرض حلقه", min: 0.35, max: 0.7, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "شروع ۰٫۶؛ مجموع سهم پشت و حلقه باید کمتر از ۱ باشد." },
  { key: "armhole_back_shape", label: "فرورفتگی حلقهٔ پشت", min: 0.5, max: 2.5, evidence: "assumption", reason: "۱ از خط کارور به داخل؛ بزیهٔ دو قسمتی با مماس افقی در زیر بغل، بازسازی مهندسی است." },
  { key: "armhole_front_shape", label: "فرورفتگی حلقهٔ جلو", min: 0.5, max: 3, evidence: "assumption", reason: "۱٫۵ از خط راهنمای جلو؛ برای پرو قابل ویرایش است." },
  { key: "cap_front_shape", label: "ضریب کنترل تاج جلو", min: 0.35, max: 0.85, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "ارتفاع کنترل زیر بغلِ جلو نسبت به ارتفاع تاج؛ عرض مجدداً از طول دوخت حل می‌شود." },
  { key: "cap_back_shape", label: "ضریب کنترل تاج پشت", min: 0.35, max: 0.85, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "ارتفاع کنترل سمت پشت نسبت به ارتفاع تاج؛ تفاوت جلو و پشت آگاهانه است." },
  { key: "cap_front_ease_share", label: "سهم خورد تاج جلو", min: 0.2, max: 0.5, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "شروع ۴۰٪ خورد برای جلو و باقی برای پشت؛ زیر چرت‌ها خورد صفر می‌ماند." },
  { key: "front_notch_distance", label: "فاصلهٔ چرت جلو از زیر بغل", min: 3, max: 8, evidence: "assumption", reason: "طول کمانی ۶ روی هر دو خط دوخت، نه فاصلهٔ مستقیم." },
  { key: "back_notch_distance", label: "فاصلهٔ دوچرت پشت از زیر بغل", min: 3, max: 8, evidence: "assumption", reason: "طول کمانی ۶٫۵ روی حلقه و تاج؛ چرت دوم علامت تشخیص پشت است." },
  { key: "collar_fall_roll", label: "گردش برگردان یقه", min: 0.7, max: 2, evidence: "source", reason: "۱٫۲ از نمونهٔ یقهٔ رسمی؛ شکل منحنی این پیاده‌سازی فرض است.", source: "shirts" },
  { key: "stand_front_rise", label: "بالاآمدگی جلوی پایه", min: 0.7, max: 2, evidence: "document", reason: "۱٫۴ از سند و نمونهٔ تاکسیدو؛ در یقهٔ دو تکهٔ این برنامه اقتباس شده است." },
  { key: "neck_curve_factor", label: "ضریب انحنای ربع‌بیضی یقه", min: 0.4, max: 0.7, step: 0.01, unit: "نسبت", evidence: "assumption", reason: "تقریب بزیهٔ ربع‌بیضی با ۰٫۵۵۲۲۸۴۷۵؛ هندسهٔ بازسازی، نه مختصات منتشرنشدهٔ کتاب." },
);
export function baseProvenance(table: SizeTable, fit: Fit): Record<string, Provenance> {
  const out: Record<string, Provenance> = {};
  for (const field of [...MEASURE_FIELDS, ...PARAM_FIELDS]) {
    const group = MEASURE_FIELDS.some(f => f.key === field.key) ? "m" : "p";
    let kind = field.evidence;
    if (group === "m" && ["neck_girth", "neckline_girth", "bicep_girth", "wrist_girth"].includes(field.key)) kind = table === "A" ? "assumption" : "document";
    if (field.key === "cap_subtract") kind = fit === "slim" ? "document" : "assumption";
    out[`${group}.${field.key}`] = { kind, reason: field.reason, ...(field.source ? { url: SOURCES[field.source].url } : {}) };
  }
  return out;
}
export function createProject(table: SizeTable = "A", size = 50, fit: Fit = "regular"): Project {
  return { version: 1, id: "new-local-project", name: "پیراهن کلاسیک مردانه", table, size, fit, m: standardMeasures(table, size), p: fitParameters(fit), provenance: baseProvenance(table, fit), seamEnabled: false, pocketEnabled: true, updatedAt: "" };
}
export function changeSize(project: Project, table: SizeTable, size: number): Project {
  const provenance = { ...project.provenance };
  const defaults = baseProvenance(table, project.fit);
  for (const f of MEASURE_FIELDS) provenance[`m.${f.key}`] = defaults[`m.${f.key}`];
  return { ...project, table, size, m: standardMeasures(table, size), provenance };
}
export function changeFit(project: Project, fit: Fit): Project {
  const p = fitParameters(fit), provenance = { ...project.provenance }, defaults = baseProvenance(project.table, fit);
  const changed: ParamKey[] = ["chest_half_ease", "waist_ease", "hip_ease", "bicep_ease", "cap_subtract", "scye_ease"];
  for (const key of changed) { p[key] = fitParameters(fit)[key]; provenance[`p.${key}`] = defaults[`p.${key}`]; }
  return { ...project, fit, p: { ...project.p, ...Object.fromEntries(changed.map(k => [k, p[k]])) }, provenance };
}
export function figureType(m: Measures): { id: string; label: string; note: string } {
  const drop = m.chest - m.waist;
  if (drop < 0) return { id: "belly", label: "شکم‌دار", note: "بلوک مهندسی آزمایشی؛ بلوک رسمی شکم‌دار مولر بازسازی نشده است." };
  if (drop <= 6) return { id: "stocky", label: "توپر", note: "اختلاف سینه و کمر ۰ تا ۶ سانتی‌متر است." };
  if (drop >= 8 && drop <= 10) return { id: "normal", label: "نرمال", note: "اختلاف سینه و کمر ۸ تا ۱۰ سانتی‌متر است." };
  return { id: "individual", label: "اندام شخصی", note: "بین بازه‌های سند یا بیرون از آن‌ها؛ بدون طبقه‌بندی اجباری." };
}
export function validateProject(raw: unknown): Project {
  if (!raw || typeof raw !== "object") throw new Error("فایل پروژه معتبر نیست");
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !["A", "B"].includes(String(r.table)) || !SIZES.includes(Number(r.size)) || !FITS.some(f => f.id === r.fit)) throw new Error("نسخه، جدول، سایز یا فرم پشتیبانی نمی‌شود");
  const project = createProject(r.table as SizeTable, Number(r.size), r.fit as Fit);
  for (const [group, fields] of [["m", MEASURE_FIELDS], ["p", PARAM_FIELDS]] as const) {
    const values = r[group] as Record<string, unknown> | undefined;
    for (const field of fields) {
      const v = values?.[field.key];
      if (typeof v !== "number" || !Number.isFinite(v) || v < field.min || v > field.max || (field.step === 1 && !Number.isInteger(v))) throw new Error(`مقدار «${field.label}» نامعتبر است`);
      (project[group] as unknown as Record<string, number>)[field.key] = v;
    }
  }
  if (project.m.shoulder_drop >= project.m.shoulder_length) throw new Error("افت شانه باید از طول سرشانه کمتر باشد");
  project.name = typeof r.name === "string" ? r.name.trim().slice(0, 80) || "پیراهن مردانه" : project.name;
  project.id = typeof r.id === "string" && r.id.length <= 80 ? r.id : project.id;
  project.seamEnabled = r.seamEnabled === true; project.pocketEnabled = r.pocketEnabled !== false;
  project.updatedAt = typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 40) : "";
  if (r.provenance && typeof r.provenance === "object") {
    for (const key of Object.keys(project.provenance)) {
      const value = (r.provenance as Record<string, Provenance>)[key];
      if (value && ["document", "source", "assumption"].includes(value.kind) && typeof value.reason === "string") project.provenance[key] = { kind: value.kind, reason: value.reason.slice(0, 900), ...(typeof value.url === "string" && /^https:\/\//.test(value.url) ? { url: value.url.slice(0, 600) } : {}) };
    }
  }
  return project;
}
export const fa = (n: number, digits = 1) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: digits }).format(n);
export const FORMULA_ROWS: { title: string; formula: string; evidence: Evidence; note: string; url?: string }[] = [
  { title: "قد کمر پشت", formula: "Bwl = Bh / 4", evidence: "document", note: "اندازهٔ واقعی بدن بر فرمول اولویت دارد." },
  { title: "عمق حلقهٔ خام", formula: "Sd = Cg / 10 + 12", evidence: "document", note: "ستون Sd جدول A استفاده نمی‌شود." },
  { title: "عرض پشت تا ۱۱۲", formula: "Bw = 0.2 × Cg − 1", evidence: "document", note: "بر روی ۱۱۲ مقدار ۲۱٫۴." },
  { title: "عرض پشت بالای ۱۱۲", formula: "Bw = 0.1 × Cg + 10.5", evidence: "document", note: "پرش ۰٫۳ حفظ و در آزمون گزارش می‌شود؛ هموارسازی پنهان نداریم." },
  { title: "عرض حلقهٔ خام", formula: "Sw = 0.1 × Cg + 2", evidence: "document", note: "بدون آزادی." },
  { title: "عرض سینه", formula: "Cg ≤ 112: 0.2Cg − 1; otherwise Cg/2 − Bw − Sw", evidence: "document", note: "جمع عرض‌ها دقیقاً نصف دور بدن باقی می‌ماند." },
  { title: "پخش آزادی", formula: "Bw += 0.25e; Sw += 0.60e; Cw = Cg/2 + e − Bw − Sw", evidence: "assumption", note: "توزیع مهندسی قابل بازنگری؛ نسبت‌ها مختص این پیاده‌سازی‌اند." },
  { title: "عرض گردن", formula: "Nw = neck_girth / 6", evidence: "document", note: "نه neckline_girth." },
  { title: "تاج تخت جذب", formula: "Cap height = measured Ac / 3 − 6", evidence: "document", note: "Ac از منحنی‌های دوخته‌شونده اندازه گرفته می‌شود." },
  { title: "تاج معمولی / آزاد", formula: "measured Ac / 3 − editable subtraction (5 / 7)", evidence: "assumption", note: "منبع رسمی عددی کامل یافت نشد؛ کاربرد فرمول جذب ادعا نمی‌شود." },
  { title: "مچ و پیلی", formula: "Opening − pleats = cuff attach = wrist + cuff ease", evidence: "source", note: "۶ و دو پیلی ۲٫۵ از نمونهٔ رسمی؛ طول مچ مهندسی است.", url: SOURCES.shirts.url },
  { title: "انطباق پایه و یقه", formula: "measured stand seam = measured body neckline / 2", evidence: "source", note: "حل عددی با جابه‌جایی فقط CB؛ برگردان نیز از لبهٔ بالای پایه ساخته می‌شود.", url: SOURCES.conductors.url },
];
