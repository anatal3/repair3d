/**
 * لایهٔ ورودی: جدول‌های سایز (A و B جدا)، فرم‌ها، آزادی‌ها و برچسب منشأ هر مقدار.
 * واحد همه‌جا سانتی‌متر. هیچ مقدار زنانه (پنس سینه، نوک سینه، قد شومیز) در این مدل نیست.
 */
export type Tag = "doc" | "src" | "assume";
export interface Prov {
  tag: Tag;
  note: string;
  url?: string;
}
export const TAG_FA: Record<Tag, string> = { doc: "سند", src: "منبع", assume: "فرض" };

export const URL_MUSICIANS = "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/";
export const URL_MUSICIANS2 = "https://www.muellerundsohn.com/en/allgemein/dress-shirts-for-musicans-conductors/";
export const URL_MEASURE = "https://www.muellerundsohn.com/allgemein/massnehmen-und-massberechnung-bei-herren/";
export const URL_WERDE = "https://www.werdedesigner.com/basiswissen/";

export type TableId = "A" | "B";
export type Fit = "slim" | "regular" | "loose";
export type Figure = "normal" | "stocky" | "belly";

/** ردیف جدول. null یعنی ستون در آن جدول وجود ندارد. */
export interface SizeRow {
  size: number;
  Bh: number;
  Cg: number;
  Wg: number;
  Hg: number;
  Slg: number;
  neck: number | null; // neck_girth (Neg)
  neckline: number | null; // neckline_girth (Ng در جدول B)
  Bg: number | null;
  Wrg: number | null;
}
const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64];
const A_BH = [168, 171, 174, 177, 180, 182, 184, 186, 188, 190, 192];
const B_BH = [176, 177, 178, 179, 180, 181, 182, 183, 184, 184, 184];
const CG = [88, 92, 96, 100, 104, 108, 112, 116, 120, 124, 128];
const A_WG = [78, 82, 86, 90, 94, 98, 104, 110, 116, 122, 126];
const B_WG = [78, 82, 86, 90, 95, 100, 105, 110, 115, 120, 125];
const A_HG = [90, 94, 98, 102, 106, 110, 116, 120, 124, 128, 132];
const B_HG = [90, 94, 98, 102, 105, 108, 111, 114, 117, 120, 123];
const A_SL = [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71];
const B_SL = [62.5, 63, 63.5, 64, 64.5, 65, 65.5, 66, 66.5, 66.5, 66.5];
const NEG = [37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47];
const NG = [40.5, 41.5, 42.5, 43.5, 44.5, 45.5, 46.5, 47.5, 48.5, 49.5, 50.5];
const BG = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40];
const WRG = [16.5, 16.8, 17.1, 17.4, 17.7, 18, 18.3, 18.6, 18.9, 19.2, 19.5];

export const TABLES: Record<TableId, { title: string; rows: SizeRow[] }> = {
  A: {
    title: "نسخهٔ A — Fundamentals Menswear (بدون دور گردن، مچ و بازو)",
    rows: SIZES.map((size, i) => ({ size, Bh: A_BH[i], Cg: CG[i], Wg: A_WG[i], Hg: A_HG[i], Slg: A_SL[i], neck: null, neckline: null, Bg: null, Wrg: null })),
  },
  B: {
    title: "نسخهٔ B — Standard Sizes for Menswear (با Neg، Ng، Bg، Wrg)",
    rows: SIZES.map((size, i) => ({ size, Bh: B_BH[i], Cg: CG[i], Wg: B_WG[i], Hg: B_HG[i], Slg: B_SL[i], neck: NEG[i], neckline: NG[i], Bg: BG[i], Wrg: WRG[i] })),
  },
};

/** اندازه‌های بدن (ورودی). اختیاری‌ها null = از فرمول */
export interface Measures {
  Bh: number;
  Cg: number;
  Wg: number;
  Hg: number;
  neck: number; // neck_girth
  Slg: number;
  Wrg: number;
  Bg: number;
  BwlMeasured: number | null;
  SdMeasured: number | null;
  BwMeasured: number | null;
}

export type BackStyle = "plain" | "darts" | "pleat";
export type CollarStyle = "business" | "spread";
export type PlacketStyle = "cuton" | "separate" | "topstitched";

/** همهٔ فرض‌های قابل ویرایش */
export interface Settings {
  table: TableId;
  size: number;
  fit: Fit;
  conductor: boolean;
  halfEase: number; // آزادی نصف سینه
  waistEase: number; // آزادی کل کمر
  hipEase: number; // آزادی کل باسن
  sdReduce: number; // Sd نهایی = Sd − این مقدار (سند: ۰ تا ۱)
  easeBack: number; // سهم پشت از آزادی نصفه (کسر)
  easeArm: number; // سهم حلقه (کسر)؛ باقی به سینه
  neckWiden: number; // افزودهٔ پهنای گردن به Nw
  backNeckRise: number;
  shoulderDrop: number; // افت سرشانهٔ پشت از تراز گردن پشت
  shoulderOut: number; // سرشانهٔ پشت بیرون از خط پهنای پشت
  frontShoulderIn: number; // سرشانهٔ جلو: فاصله از خط راهنمای جلو به سمت پهلو
  shoulderShift: number; // سند: ۲
  frontBalance: number; // بالا بردن گردن جلو
  hipDepth: number; // فاصلهٔ کمر تا باسن
  length: number; // قد پیراهن از گردن پشت (CB)
  sideRise: number; // بالا رفتن لبهٔ پایین در پهلو
  frontShorter: number; // کوتاه‌تر بودن جلو در CF
  yokeDepth: number;
  backStyle: BackStyle;
  pleat: number;
  capAdjust: number; // اصلاح ارتفاع کاپ نسبت به Ac/3 − 6
  capEase: number; // خورد کل کاپ
  sleeveBlouse: number;
  cuffH: number;
  cuffEase: number;
  cuffOverlap: number;
  pleatIntake: number;
  pleatCount: number;
  slitLen: number;
  standCB: number;
  standCF: number;
  collarRoll: number;
  collarW: number;
  collarPoint: number;
  collarStyle: CollarStyle;
  overlap: number;
  placketW: number;
  placketStyle: PlacketStyle;
  topButton: number;
  buttonGap: number;
  pocket: boolean;
  pocketW: number;
  pocketH: number;
  collarEase: number; // neckline − neck (جدول B: ۳٫۵)
  seamOn: boolean;
  seam: number;
  seamHem: number;
  seamCollar: number;
}

export const FIT_FA: Record<Fit, string> = { slim: "جذب (Slim)", regular: "معمولی (Regular)", loose: "آزاد (Loose)" };
/** بازهٔ سند برای آزادی نصف سینه */
export const FIT_RANGE: Record<Fit, [number, number]> = { slim: [4, 6], regular: [6.5, 8.5], loose: [8.5, 9.5] };

/** پیش‌فرض‌های هر فرم (آزادی سینه از سند، بقیه فرض) */
export const FIT_DEFAULTS: Record<Fit, Partial<Settings>> = {
  slim: { halfEase: 5, waistEase: 10, hipEase: 8, backStyle: "darts", capAdjust: 0, capEase: 1.0, sdReduce: 1.0 },
  regular: { halfEase: 7.5, waistEase: 16, hipEase: 12, backStyle: "darts", capAdjust: -1, capEase: 0.6, sdReduce: 0.5 },
  loose: { halfEase: 9, waistEase: 24, hipEase: 16, backStyle: "pleat", capAdjust: -2, capEase: 0.3, sdReduce: 0 },
};

export const BASE_SETTINGS: Settings = {
  table: "B", size: 50, fit: "regular", conductor: false,
  halfEase: 7.5, waistEase: 16, hipEase: 12, sdReduce: 0.5, easeBack: 0.35, easeArm: 0.4,
  neckWiden: 1.0, backNeckRise: 2.0, shoulderDrop: 2.5, shoulderOut: 1.0, frontShoulderIn: 1.5, shoulderShift: 2.0,
  frontBalance: 0, hipDepth: 20, length: 80, sideRise: 8, frontShorter: 2, yokeDepth: 10, backStyle: "darts", pleat: 4,
  capAdjust: -1, capEase: 0.6, sleeveBlouse: 2, cuffH: 6.5, cuffEase: 7, cuffOverlap: 2.5, pleatIntake: 2.5, pleatCount: 2,
  slitLen: 14, standCB: 3.0, standCF: 2.5, collarRoll: 0.7, collarW: 4.5, collarPoint: 7.5, collarStyle: "business",
  overlap: 1.5, placketW: 3.0, placketStyle: "cuton", topButton: 6, buttonGap: 9.5, pocket: true, pocketW: 12, pocketH: 13.5,
  collarEase: 3.5, seamOn: true, seam: 1.0, seamHem: 1.0, seamCollar: 0.7,
};

/** قد پیراهن و عمق باسن از قد کل (فرض‌های تناسبی) */
export const lengthFromBh = (Bh: number) => Math.round((0.45 * Bh + 2) * 2) / 2;
export const hipDepthFromBh = (Bh: number) => Math.round((Bh / 10 + 2.5) * 2) / 2;

export function settingsFor(table: TableId, size: number, fit: Fit, base: Settings = BASE_SETTINGS): Settings {
  const row = TABLES[table].rows.find((r) => r.size === size) ?? TABLES[table].rows[3];
  return { ...base, ...FIT_DEFAULTS[fit], table, size: row.size, fit, length: lengthFromBh(row.Bh), hipDepth: hipDepthFromBh(row.Bh) };
}

/** اندازه‌های بدن از جدول انتخابی. ستون‌های غایب جدول A با رابطهٔ فرضی پر و برچسب می‌خورند. */
export function measuresFor(table: TableId, size: number): { m: Measures; filled: (keyof Measures)[] } {
  const r = TABLES[table].rows.find((q) => q.size === size) ?? TABLES[table].rows[3];
  const filled: (keyof Measures)[] = [];
  const neck = r.neck ?? (filled.push("neck"), Math.round((r.Cg / 4 + 15) * 10) / 10);
  const Wrg = r.Wrg ?? (filled.push("Wrg"), Math.round((r.Cg * 0.075 + 9.9) * 10) / 10);
  const Bg = r.Bg ?? (filled.push("Bg"), Math.round((r.Cg / 4 + 8) * 10) / 10);
  return {
    m: { Bh: r.Bh, Cg: r.Cg, Wg: r.Wg, Hg: r.Hg, neck, Slg: r.Slg, Wrg, Bg, BwlMeasured: null, SdMeasured: null, BwMeasured: null },
    filled,
  };
}

export function classifyFigure(Cg: number, Wg: number): Figure {
  const d = Cg - Wg;
  if (d < 0) return "belly";
  if (d <= 6) return "stocky";
  return "normal";
}
export const FIGURE_FA: Record<Figure, string> = { normal: "نرمال (Cg−Wg ≥ ۸)", stocky: "چهارشانه/توپر (Cg−Wg ۰ تا ۶)", belly: "شکم‌دار (Wg > Cg)" };

export interface FieldDef<K extends string> {
  key: K;
  label: string;
  min: number;
  max: number;
  step?: number;
  prov: Prov;
}

export const MEASURE_FIELDS: FieldDef<"Bh" | "Cg" | "Wg" | "Hg" | "neck" | "Slg" | "Wrg" | "Bg">[] = [
  { key: "Bh", label: "قد کل (Bh)", min: 150, max: 210, prov: { tag: "doc", note: "جدول انتخابی" } },
  { key: "Cg", label: "دور سینه (Cg)", min: 76, max: 150, prov: { tag: "doc", note: "جدول انتخابی" } },
  { key: "Wg", label: "دور کمر (Wg)", min: 60, max: 160, prov: { tag: "doc", note: "جدول انتخابی" } },
  { key: "Hg", label: "دور باسن (Hg)", min: 76, max: 160, prov: { tag: "doc", note: "جدول انتخابی" } },
  { key: "neck", label: "دور گردن (neck_girth)", min: 32, max: 56, prov: { tag: "doc", note: "جدول B ستون Neg؛ در جدول A فرض Cg/4+15" } },
  { key: "Slg", label: "قد آستین (Slg)", min: 50, max: 80, prov: { tag: "doc", note: "جدول انتخابی" } },
  { key: "Wrg", label: "دور مچ (Wrg)", min: 13, max: 26, prov: { tag: "doc", note: "جدول B؛ در جدول A فرض 0.075·Cg+9.9" } },
  { key: "Bg", label: "دور بازو (Bg)", min: 22, max: 50, prov: { tag: "doc", note: "جدول B؛ در جدول A فرض Cg/4+8" } },
];

type NumKeys = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];

/** فرض‌ها و مقادیر قابل ویرایش در رابط، هرکدام با برچسب منشأ */
export const SETTING_FIELDS: { title: string; fields: FieldDef<NumKeys>[] }[] = [
  {
    title: "آزادی‌ها",
    fields: [
      { key: "halfEase", label: "آزادی نصف سینه", min: 3, max: 12, step: 0.1, prov: { tag: "doc", note: "جذب ۴–۶، معمولی ۶٫۵–۸٫۵، آزاد ≈۹" } },
      { key: "waistEase", label: "آزادی کل کمر", min: 4, max: 40, prov: { tag: "assume", note: "سند عددی برای کمر پیراهن ندارد؛ کمتر از آزادی سینه تا خط کمر شکل بگیرد" } },
      { key: "hipEase", label: "آزادی کل باسن", min: 8, max: 40, prov: { tag: "assume", note: "کف ۸ سانت روی کل دور (حل تناقض؛ گزارش را ببینید)" } },
      { key: "easeBack", label: "سهم پشت از آزادی", min: 0.1, max: 0.6, step: 0.05, prov: { tag: "assume", note: "پیراهن بیشتر آزادی را در پشت و حلقه لازم دارد" } },
      { key: "easeArm", label: "سهم حلقه از آزادی", min: 0.1, max: 0.6, step: 0.05, prov: { tag: "assume", note: "باقی‌مانده به عرض سینه می‌رود" } },
      { key: "collarEase", label: "دور خط یقه − دور گردن", min: 1.5, max: 6, step: 0.1, prov: { tag: "doc", note: "جدول B: Ng − Neg = ۳٫۵ در همهٔ سایزها" } },
    ],
  },
  {
    title: "تنه",
    fields: [
      { key: "sdReduce", label: "کاهش عمق حلقه", min: 0, max: 1, step: 0.1, prov: { tag: "src", note: "Hemd: Abzug 0–1 cm", url: URL_MEASURE } },
      { key: "length", label: "قد پیراهن از گردن پشت", min: 60, max: 100, step: 0.5, prov: { tag: "assume", note: "0.45·Bh + 2؛ سند قد پیراهن ندارد" } },
      { key: "hipDepth", label: "کمر تا باسن", min: 14, max: 28, step: 0.5, prov: { tag: "assume", note: "Bh/10 + 2.5 (≈۱۸–۲۲ سانت)" } },
      { key: "backNeckRise", label: "بالارفتن گردن پشت", min: 1, max: 3, step: 0.1, prov: { tag: "assume", note: "ارتفاع معمول هلال گردن پشت پیراهن" } },
      { key: "neckWiden", label: "افزودهٔ پهنای گردن به Nw", min: 0, max: 2, step: 0.1, prov: { tag: "assume", note: "با Nw = گردن/۶ خالص، خط یقه به Ng نمی‌رسد" } },
      { key: "shoulderDrop", label: "افت سرشانهٔ پشت", min: 1, max: 5, step: 0.1, prov: { tag: "assume", note: "سند شیب سرشانه ندارد" } },
      { key: "shoulderOut", label: "سرشانهٔ پشت بیرون از Bw", min: 0, max: 3, step: 0.1, prov: { tag: "assume", note: "نقطهٔ سرشانه کمی بیرون از خط پهنای پشت" } },
      { key: "frontShoulderIn", label: "سرشانهٔ جلو پشتِ خط سینه", min: 0, max: 3, step: 0.1, prov: { tag: "assume", note: "نقطهٔ سرشانهٔ جلو از خط راهنمای جلو به سمت پهلو" } },
      { key: "shoulderShift", label: "جابه‌جایی شانه", min: 0, max: 4, step: 0.1, prov: { tag: "doc", note: "۲ سانت به جلو" } },
      { key: "frontBalance", label: "بالانس جلو", min: -2, max: 5, step: 0.1, prov: { tag: "assume", note: "بالا بردن گردن جلو؛ طول شکم جدا در لبهٔ پایین جلو" } },
      { key: "yokeDepth", label: "عمق یوک در CB", min: 6, max: 14, step: 0.5, prov: { tag: "doc", note: "عرض یوک ۱۰ سانت (تفسیر: عمق در CB)" } },
      { key: "pleat", label: "پیلی پشت زیر یوک", min: 0, max: 8, step: 0.5, prov: { tag: "doc", note: "۴ سانت از الگوی بلوزن؛ فقط شروع آزمایش" } },
      { key: "sideRise", label: "بالا رفتن لبه در پهلو", min: 0, max: 14, step: 0.5, prov: { tag: "assume", note: "دامن گرد پیراهن" } },
      { key: "frontShorter", label: "کوتاهی جلو", min: 0, max: 6, step: 0.5, prov: { tag: "assume", note: "جلو کمی کوتاه‌تر از پشت" } },
    ],
  },
  {
    title: "آستین و مچ",
    fields: [
      { key: "capAdjust", label: "اصلاح ارتفاع کاپ", min: -5, max: 2, step: 0.1, prov: { tag: "assume", note: "جذب ۰ (سند Ac/3−6)، معمولی −۱، آزاد −۲" } },
      { key: "capEase", label: "خورد کاپ", min: 0, max: 2.5, step: 0.1, prov: { tag: "assume", note: "پیراهن کاپ تخت و خورد کم دارد" } },
      { key: "sleeveBlouse", label: "پف آستین بالای مچ", min: 0, max: 5, step: 0.5, prov: { tag: "assume", note: "طول اضافه برای حرکت بازو" } },
      { key: "cuffH", label: "پهنای مچ", min: 4, max: 9, step: 0.5, prov: { tag: "assume", note: "مچ یک‌دکمه‌ای معمول" } },
      { key: "cuffEase", label: "آزادی مچ", min: 3, max: 12, step: 0.5, prov: { tag: "assume", note: "دست باید از مچ بسته رد نشود ولی ساعت جا شود" } },
      { key: "cuffOverlap", label: "هم‌پوشانی مچ", min: 1.5, max: 4, step: 0.5, prov: { tag: "assume", note: "برابر پهنای پلاکت برجی" } },
      { key: "pleatIntake", label: "گودی هر پیلی مچ", min: 0, max: 4, step: 0.5, prov: { tag: "doc", note: "۲ پیلی × ۲٫۵" } },
      { key: "pleatCount", label: "تعداد پیلی مچ", min: 0, max: 3, step: 1, prov: { tag: "doc", note: "۲ پیلی" } },
      { key: "slitLen", label: "طول چاک آستین", min: 8, max: 20, step: 0.5, prov: { tag: "assume", note: "سند طول چاک برجی ندارد" } },
    ],
  },
  {
    title: "یقه، سجاف، جیب",
    fields: [
      { key: "standCB", label: "پهنای پایه یقه در CB", min: 2, max: 4.5, step: 0.1, prov: { tag: "assume", note: "سند فقط عرض CF را دارد" } },
      { key: "standCF", label: "پهنای پایه یقه در CF", min: 2, max: 3, step: 0.1, prov: { tag: "src", note: "۲ تا ۲٫۵", url: URL_MUSICIANS } },
      { key: "collarRoll", label: "گردش یقه در CB", min: 0, max: 2, step: 0.1, prov: { tag: "src", note: "۰٫۷", url: URL_MUSICIANS } },
      { key: "collarW", label: "عرض برگردان در CB", min: 3, max: 6, step: 0.1, prov: { tag: "src", note: "۴٫۵ (یقهٔ باز ۴٫۲)", url: URL_MUSICIANS } },
      { key: "collarPoint", label: "طول نوک یقه", min: 5, max: 10, step: 0.5, prov: { tag: "assume", note: "سند شکل نوک ندارد" } },
      { key: "overlap", label: "هم‌پوشانی جلو", min: 1, max: 2, step: 0.1, prov: { tag: "src", note: "۱٫۵ (رودوز ۱٫۲)", url: URL_MUSICIANS } },
      { key: "placketW", label: "عرض سجاف", min: 2, max: 4, step: 0.1, prov: { tag: "src", note: "۳٫۰", url: URL_MUSICIANS } },
      { key: "topButton", label: "دکمهٔ اول زیر خط یقه", min: 4, max: 8, step: 0.1, prov: { tag: "src", note: "۶", url: URL_MUSICIANS } },
      { key: "buttonGap", label: "فاصلهٔ دکمه‌ها", min: 7, max: 12, step: 0.1, prov: { tag: "src", note: "۹٫۵ (در صفحهٔ دیگر مولر ۹٫۲)", url: URL_MUSICIANS } },
      { key: "pocketW", label: "پهنای جیب", min: 9, max: 16, step: 0.5, prov: { tag: "assume", note: "جیب وصله‌ای سینه" } },
      { key: "pocketH", label: "بلندی جیب", min: 10, max: 18, step: 0.5, prov: { tag: "assume", note: "جیب وصله‌ای سینه" } },
    ],
  },
  {
    title: "جای دوخت (لایهٔ مستقل)",
    fields: [
      { key: "seam", label: "جای دوخت درزها", min: 0.5, max: 2, step: 0.1, prov: { tag: "assume", note: "پیراهن: ۱ سانت" } },
      { key: "seamHem", label: "جای دوخت لبهٔ پایین", min: 0.5, max: 3, step: 0.1, prov: { tag: "assume", note: "لبهٔ دوبل باریک" } },
      { key: "seamCollar", label: "جای دوخت یقه و مچ", min: 0.5, max: 1.5, step: 0.1, prov: { tag: "assume", note: "قطعه‌های کوچک" } },
    ],
  },
];
