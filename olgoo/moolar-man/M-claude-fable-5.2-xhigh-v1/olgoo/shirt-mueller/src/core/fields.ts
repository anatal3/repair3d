/**
 * فیلدهای ورودی پیراهن مردانه به روش مولر (M. Müller & Sohn).
 * هر مقدار یکی از سه برچسب را دارد:
 *   doc = «سند» (سند پیوست کاربر)   src = «منبع» (پیداشده، با نشانی)   asm = «فرض» (انتخاب مهندسی، با دلیل، قابل ویرایش)
 * هیچ فرضی به نام مولر ثبت نمی‌شود.
 */
export type Tag = "doc" | "src" | "asm";
export const TAG_FA: Record<Tag, string> = { doc: "سند", src: "منبع", asm: "فرض" };

export const REF = {
  meas: "https://www.muellerundsohn.com/allgemein/massnehmen-und-massberechnung-bei-herren/",
  weit: "https://www.muellerundsohn.com/allgemein/grundschnitt-weites-hemd/",
  shirts: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/",
  cond: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/",
  safari: "https://www.muellerundsohn.com/allgemein/schnittkonstruktion-safari-hemd/",
  forumEase: "https://www.hobbyschneiderin24.net/forums/topic/194226-hemdkonstruktion-nach-m%C3%BCller-sohn/",
  forumFit: "https://www.hobbyschneiderin24.net/forums/topic/174524-fashionmakery-schnittkonstruktion/",
  forumCap: "https://www.hobbyschneiderin24.net/forums/topic/190007-schnittanpassung-hemd-%E2%80%93-m%C3%BCller-sohn/",
} as const;

// ————————————————— اندازه‌های بدن —————————————————
export type MKey = "height" | "chest" | "waist" | "hip" | "neck" | "sleeve" | "wrist" | "arm" | "bwl" | "sd";
export type Measures = Record<Exclude<MKey, "bwl" | "sd">, number> & { bwl: number | null; sd: number | null };

export interface Field<K> {
  key: K;
  label: string;
  hint: string;
  min: number;
  max: number;
  optional?: boolean;
  tag?: Tag;
  ref?: string;
  why?: string;
}

export const MEASURE_GROUPS: { title: string; fields: Field<MKey>[] }[] = [
  {
    title: "اندازه‌های اصلی بدن",
    fields: [
      { key: "height", label: "قد کل (Bh)", hint: "بدون کفش", min: 140, max: 215 },
      { key: "chest", label: "دور سینه (Cg)", hint: "افقی، از زیر بغل", min: 70, max: 160 },
      { key: "waist", label: "دور کمر (Wg)", hint: "باریک‌ترین جای تنه", min: 55, max: 170 },
      { key: "hip", label: "دور باسن (Hg)", hint: "برجسته‌ترین جای باسن", min: 70, max: 170 },
      { key: "neck", label: "دور گردن (neck_girth)", hint: "دور خودِ گردن؛ با دور خط یقه یکی نیست", min: 30, max: 56 },
      { key: "sleeve", label: "قد آستین (Slg)", hint: "سر شانه تا مچ", min: 45, max: 80 },
      { key: "wrist", label: "دور مچ (Wrg)", hint: "روی استخوان مچ", min: 13, max: 26 },
      { key: "arm", label: "دور بازو (Bg)", hint: "فقط برای کنترل گشادی آستین", min: 22, max: 55 },
    ],
  },
  {
    title: "اندازه‌گیری مستقیم (اختیاری، جایگزین فرمول)",
    fields: [
      { key: "bwl", label: "قد کمر پشت (Bwl)", hint: "مهرهٔ گردن تا کمر؛ خالی = ¼ قد", min: 35, max: 56, optional: true },
      { key: "sd", label: "عمق حلقه (Sd)", hint: "مهرهٔ گردن تا لبهٔ نوار زیر بغل؛ خالی = Cg/10 + 12", min: 17, max: 32, optional: true },
    ],
  },
];
export const M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);

// ————————————————— دو جدول سایز (مخلوط نمی‌شوند) —————————————————
export type SizeTable = "A" | "B";
export const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64] as const;
/** [BhA, BhB, Cg, WgA, WgB, HgA, HgB, Neg(B), Ng(B), SlgA, SlgB, Bg(B), Wrg(B)] — همه از سند */
const ROWS: Record<number, number[]> = {
  44: [168, 176, 88, 78, 78, 90, 90, 37, 40.5, 61, 62.5, 30, 16.5],
  46: [171, 177, 92, 82, 82, 94, 94, 38, 41.5, 62, 63, 31, 16.8],
  48: [174, 178, 96, 86, 86, 98, 98, 39, 42.5, 63, 63.5, 32, 17.1],
  50: [177, 179, 100, 90, 90, 102, 102, 40, 43.5, 64, 64, 33, 17.4],
  52: [180, 180, 104, 94, 95, 106, 105, 41, 44.5, 65, 64.5, 34, 17.7],
  54: [182, 181, 108, 98, 100, 110, 108, 42, 45.5, 66, 65, 35, 18],
  56: [184, 182, 112, 104, 105, 116, 111, 43, 46.5, 67, 65.5, 36, 18.3],
  58: [186, 183, 116, 110, 110, 120, 114, 44, 47.5, 68, 66, 37, 18.6],
  60: [188, 184, 120, 116, 115, 124, 117, 45, 48.5, 69, 66.5, 38, 18.9],
  62: [190, 184, 124, 122, 120, 128, 120, 46, 49.5, 70, 66.5, 39, 19.2],
  64: [192, 184, 128, 126, 125, 132, 123, 47, 50.5, 71, 66.5, 40, 19.5],
};
export interface SizeRow {
  m: Measures;
  /** دور خط یقه (neckline_girth) فقط در جدول B هست */
  necklineGirth: number | null;
  /** ستون‌هایی که در جدول انتخابی نیست و از ستون هم‌سایز جدول دیگر پر شده */
  borrowed: string[];
  log: string;
}
export function sizeRow(table: SizeTable, size: number): SizeRow {
  const r = ROWS[size] ?? ROWS[50];
  const a = table === "A";
  const m: Measures = {
    height: a ? r[0] : r[1], chest: r[2], waist: a ? r[3] : r[4], hip: a ? r[5] : r[6],
    neck: r[7], sleeve: a ? r[9] : r[10], arm: r[11], wrist: r[12], bwl: null, sd: null,
  };
  const borrowed = a ? ["دور گردن", "دور مچ", "دور بازو"] : [];
  return {
    m,
    necklineGirth: a ? null : r[8],
    borrowed,
    log: a
      ? `جدول A (Fundamentals Menswear)، سایز ${size}. جدول A ستون گردن، مچ و بازو ندارد؛ فقط همین سه ستونِ غایب از ردیف هم‌سایز جدول B آمده و قابل ویرایش است. ستون‌های Sd/Bw/Sw/Cw جدول A آزادی دارند و استفاده نمی‌شوند.`
      : `جدول B (Standard Sizes for Menswear Müller)، سایز ${size}. دور خط یقهٔ جدول (Ng) = ${r[8]} جدا از دور گردن (Neg) نگه داشته می‌شود.`,
  };
}

// ————————————————— فرم، آزادی‌ها و فرض‌ها —————————————————
export type Fit = "slim" | "regular" | "loose";
export const FITS: { id: Fit; label: string; note: string; range: [number, number] }[] = [
  { id: "slim", label: "جذب", note: "آزادی نصفهٔ سینه ۴ تا ۶", range: [4, 6] },
  { id: "regular", label: "معمولی", note: "آزادی نصفهٔ سینه ۶٫۵ تا ۸٫۵", range: [6.5, 8.5] },
  { id: "loose", label: "آزاد", note: "آزادی نصفهٔ سینه از حدود ۹", range: [9, 11] },
];

export type PKey =
  | "e" | "shB" | "shS" | "sdEase" | "ahDed" | "bwlEase" | "hipDepth" | "len" | "hemRise"
  | "nwAdd" | "neckRise" | "collarEase" | "shSlope" | "shExt" | "frontDrop" | "shift" | "yoke"
  | "waistIn" | "minWaist" | "minHip" | "bellyK"
  | "capK" | "capEase" | "slvEase" | "cuffW" | "cuffEase" | "cuffExt" | "pleatN" | "pleatW" | "slit" | "plkW" | "plkU"
  | "ov" | "btnTop" | "btnGap"
  | "standRoll" | "standCB" | "standCF" | "standRaise" | "collarCB" | "collarRound" | "collarPoint" | "collarSlant"
  | "pocketW" | "pocketH" | "pocketCF" | "pocketUp" | "pocketTip"
  | "armEase" | "abwDed" | "notchF" | "notchB" | "btnStop" | "holeLen" | "pleatOff" | "pleatGap" | "towerTop" | "towerPeak";
export type Params = Record<PKey, number>;

const D = "سند پیوست";
export const PARAM_GROUPS: { title: string; fields: (Field<PKey> & { def: number })[] }[] = [
  {
    title: "آزادی سینه و تقسیم آن",
    fields: [
      { key: "e", label: "آزادی نصفهٔ سینه", hint: "(Bw+Sw+Cw) − Cg/2", min: 2, max: 14, def: 7.5, tag: "doc", ref: D + " §۳؛ " + REF.meas },
      { key: "shB", label: "سهم عرض پشت از آزادی (٪)", hint: "جذب ۲۳٫۶، معمولی ۲۶٫۷، آزاد ۲۸٫۶", min: 0, max: 60, def: 26.7, tag: "src", ref: REF.forumEase, why: "نقل کاربر فروم از نقشه‌های مولر؛ غیررسمی" },
      { key: "shS", label: "سهم عرض حلقه از آزادی (٪)", hint: "جذب ۶۳٫۶، معمولی ۶۰، آزاد ۵۲٫۴؛ باقی‌مانده به عرض سینه می‌رسد", min: 0, max: 90, def: 60, tag: "src", ref: REF.forumEase, why: "نقل کاربر فروم؛ غیررسمی" },
    ],
  },
  {
    title: "قدها",
    fields: [
      { key: "sdEase", label: "افزودهٔ عمق حلقه", hint: "Sd نهایی = Sd + این مقدار", min: 0, max: 8, def: 3, tag: "src", ref: REF.forumEase, why: "«Rh + 3» برای پیراهن کلاسیک در فروم؛ مقدار جذب ۲ و آزاد ۴ فرض است" },
      { key: "ahDed", label: "کسر عمق حلقهٔ جلو", hint: "عمق نهایی حلقه = Sd نهایی − (۰ تا ۱)", min: 0, max: 2, def: 0.5, tag: "doc", ref: D + " §۳؛ " + REF.meas },
      { key: "bwlEase", label: "افزودهٔ قد کمر پشت", hint: "خط کمر = Bwl + این مقدار", min: 0, max: 4, def: 2, tag: "src", ref: REF.forumEase, why: "«Rl = ¼ Kh + 2» در فروم؛ غیررسمی" },
      { key: "hipDepth", label: "کمر تا خط باسن", hint: "فاصلهٔ عمودی خط باسن زیر خط کمر", min: 14, max: 26, def: 20, tag: "asm", why: "در منابعِ در دسترس عدد پیراهن پیدا نشد؛ ۲۰ سانت مقدار رایج خط باسن مردانه است" },
      { key: "len", label: "قد پیراهن از مهرهٔ گردن", hint: "۰ = خودکار: ۰٫۴۴ × قد", min: 0, max: 110, def: 0, tag: "asm", why: "قد پیراهن در سند و منابع رایگان مولر نبود؛ ۰٫۴۴ قد باسن را می‌پوشاند و داخل شلوار می‌ماند" },
      { key: "hemRise", label: "بالا رفتن دامن در پهلو", hint: "۰ = دامن صاف", min: 0, max: 12, def: 5, tag: "asm", why: "دامن گرد پیراهن؛ عدد رسمی پیدا نشد" },
    ],
  },
  {
    title: "یقه، سرشانه و یوک",
    fields: [
      { key: "nwAdd", label: "افزودهٔ عرض گردن", hint: "عرض یقه = ⅙ دور گردن + این مقدار", min: 0, max: 2, def: 0.5, tag: "src", ref: REF.weit },
      { key: "neckRise", label: "بالا آمدن یقهٔ پشت", hint: "از خط مبنا در نقطهٔ گردن", min: 1, max: 3, def: 2, tag: "src", ref: REF.weit },
      { key: "collarEase", label: "آزادی خط یقه", hint: "خط یقهٔ تنه = دور گردن + این مقدار؛ گودی یقهٔ جلو از همین حل می‌شود", min: 0, max: 5, def: 1.5, tag: "asm", why: "گودی یقهٔ جلو در سند نیست؛ چون سایز تجاری پیراهن دور یقه است، گودی طوری حل می‌شود که طول خط یقه دقیق شود" },
      { key: "shSlope", label: "شیب سرشانهٔ پشت", hint: "افت روی خط عرض پشت", min: 0.5, max: 5, def: 2, tag: "src", ref: REF.weit },
      { key: "shExt", label: "بیرون‌زدگی سرشانه از خط عرض پشت", hint: "جذب ۱، معمولی ۱٫۵، آزاد ۲", min: 0, max: 6, def: 1.5, tag: "asm", why: "فقط مقدار ۲ برای پیراهن گشاد منبع دارد (" + REF.weit + ")؛ بقیه فرض" },
      { key: "frontDrop", label: "افت سرشانهٔ جلو", hint: "روی خط کارور جلو، از خط بالای جلو", min: 2, max: 8, def: 4.5, tag: "asm", why: "قد بالاتنه و شیب سرشانهٔ جلو در منابع در دسترس نبود" },
      { key: "shift", label: "جابه‌جایی درز سرشانه به جلو", hint: "نوار جلو به یوک می‌چسبد", min: 0, max: 4, def: 2, tag: "doc", ref: D + " §۴٫۱؛ " + REF.weit },
      { key: "yoke", label: "پهنای یوک در وسط پشت", hint: "از مهرهٔ گردن", min: 5, max: 16, def: 10, tag: "doc", ref: D + " §۴٫۴" },
    ],
  },
  {
    title: "کمر، باسن و شکم",
    fields: [
      { key: "waistIn", label: "تورفتگی هر درز پهلو در کمر", hint: "جذب ۲، معمولی ۱، آزاد ۰٫۷", min: 0, max: 4, def: 1, tag: "asm", why: "فقط ۰٫۷ برای پیراهن گشاد منبع دارد (" + REF.weit + ")" },
      { key: "minWaist", label: "کمترین آزادی نصفهٔ کمر", hint: "اگر کمر تنگ شود پهلو بیرون می‌رود (اندام توپر و شکم‌دار)", min: 1, max: 10, def: 3, tag: "asm", why: "بلوک رسمی اندام شکم‌دار پولی است؛ این قید جای آن را می‌گیرد" },
      { key: "minHip", label: "کمترین آزادی نصفهٔ باسن", hint: "سند ۸ می‌خواهد ولی با فرم جذب نمی‌خواند؛ گزارش را ببین", min: 1, max: 12, def: 3, tag: "asm", why: "حل تناقض سند: قید ۸ سانتی برای پیراهن تأیید نشد" },
      { key: "abwDed", label: "کسر عرض شکم", hint: "Abw = ¼ Wg − این مقدار (۰٫۵ تا ۱)", min: 0.5, max: 1, def: 0.75, tag: "doc", ref: D + " §۳" },
      { key: "bellyK", label: "ضریب بلندی جلو برای شکم", hint: "افت وسط جلو = ضریب × (کمر − سینه)، فقط اندام شکم‌دار", min: 0, max: 0.6, def: 0.25, tag: "asm", why: "جایگزین سادهٔ بلوک شکم‌دار" },
    ],
  },
  {
    title: "آستین و مچ",
    fields: [
      { key: "capK", label: "کسر تاج آستین", hint: "قد تاج = Ac/3 − این مقدار (۳ تا ۶)", min: 2, max: 9, def: 6, tag: "doc", ref: D + " §۴٫۲ (۶ برای تخت جذب)؛ بازهٔ ۳–۶: " + REF.forumCap },
      { key: "capEase", label: "خورد کاپ آستین", hint: "کاپ = حلقه + این مقدار", min: 0, max: 3, def: 0.5, tag: "src", ref: REF.forumCap, why: "«مولر ۰٫۳ تا ۱ توصیه می‌کند»؛ نقل فروم" },
      { key: "armEase", label: "کمترین آزادی بازو", hint: "اگر پهنای آستین از دور بازو + این مقدار کمتر شود، قد تاج خودکار کم می‌شود", min: 2, max: 14, def: 4, tag: "asm", ref: "قاعدهٔ کم کردن قد تاج: " + REF.forumFit, why: "مقدار ۴ فرض است" },
      { key: "slvEase", label: "افزودهٔ قد آستین", hint: "قد الگوی آستین = Slg + این − پهنای مچ", min: -3, max: 6, def: 1.5, tag: "asm", why: "جا برای خم شدن آرنج و افتادن روی مچ" },
      { key: "cuffW", label: "پهنای مچ", hint: "", min: 3, max: 12, def: 6, tag: "src", ref: REF.shirts },
      { key: "cuffEase", label: "آزادی مچ", hint: "دور بستهٔ مچ = دور مچ + این مقدار", min: 2, max: 12, def: 6, tag: "asm", why: "عدد رسمی پیدا نشد" },
      { key: "cuffExt", label: "هم‌پوشانی دکمهٔ مچ", hint: "مجموع دو سر مچ بیرون از مرکز دکمه و جادکمه", min: 1.5, max: 5, def: 2.5, tag: "asm", why: "عدد رسمی پیدا نشد" },
      { key: "pleatN", label: "تعداد پیلی دم آستین", hint: "", min: 0, max: 3, def: 2, tag: "doc", ref: D + " §۴٫۲؛ " + REF.shirts },
      { key: "pleatW", label: "گودی هر پیلی", hint: "", min: 0, max: 4, def: 2.5, tag: "doc", ref: D + " §۴٫۲؛ " + REF.shirts },
      { key: "slit", label: "قد چاک آستین", hint: "", min: 6, max: 18, def: 12, tag: "src", ref: REF.shirts },
      { key: "plkW", label: "پهنای تمام‌شدهٔ پلاکت رو", hint: "چاک برجی؛ همین مقدار به دهانه اضافه می‌شود", min: 1.5, max: 4, def: 2.5, tag: "asm", why: "سند خودش می‌گوید عدد ۲٫۵ ناقص است و نباید قفل شود" },
      { key: "plkU", label: "پهنای تمام‌شدهٔ مغزی زیر", hint: "", min: 0.6, max: 2.5, def: 1.2, tag: "asm", why: "عدد رسمی پیدا نشد" },
    ],
  },
  {
    title: "سجاف و دکمه",
    fields: [
      { key: "ov", label: "هم‌پوشانی از وسط جلو", hint: "۱٫۵؛ سجاف رودوز ۱٫۲. پهنای سجاف دو برابر این است", min: 1, max: 2.5, def: 1.5, tag: "doc", ref: D + " §۴٫۳؛ " + REF.cond },
      { key: "btnTop", label: "دکمهٔ اول زیر خط یقه", hint: "", min: 3, max: 10, def: 6, tag: "doc", ref: D + " §۴٫۳؛ " + REF.cond },
      { key: "btnGap", label: "فاصلهٔ دکمه‌ها", hint: "", min: 6, max: 13, def: 9.5, tag: "doc", ref: D + " §۴٫۳؛ " + REF.cond },
    ],
  },
  {
    title: "پایه و برگردان یقه",
    fields: [
      { key: "standRoll", label: "بالا رفتن پایه در وسط پشت", hint: "", min: 0, max: 2, def: 0.7, tag: "doc", ref: D + " §۴٫۴" },
      { key: "standCB", label: "بلندی پایه در وسط پشت", hint: "", min: 2, max: 5, def: 3.2, tag: "src", ref: REF.shirts },
      { key: "standCF", label: "بلندی پایه در وسط جلو", hint: "سند برای یقهٔ ایستاده ۲ تا ۲٫۵ می‌دهد", min: 1.8, max: 4, def: 2.7, tag: "src", ref: REF.shirts },
      { key: "standRaise", label: "بالا رفتن سر جلوی پایه", hint: "", min: 0.5, max: 3, def: 1.4, tag: "doc", ref: D + " §۴٫۴ (منبع پیراهن: ۱٫۳)" },
      { key: "collarCB", label: "پهنای برگردان در وسط پشت", hint: "", min: 3, max: 7, def: 4.2, tag: "doc", ref: D + " §۴٫۴" },
      { key: "collarRound", label: "گردی لبهٔ دوخت برگردان", hint: "", min: 0, max: 3, def: 1.2, tag: "src", ref: REF.shirts },
      { key: "collarPoint", label: "بلندی نوک یقه", hint: "", min: 4, max: 10, def: 6, tag: "src", ref: REF.safari },
      { key: "collarSlant", label: "بیرون‌زدگی نوک یقه", hint: "", min: 0, max: 5, def: 1.5, tag: "src", ref: REF.shirts },
    ],
  },
  {
    title: "جیب سینه",
    fields: [
      { key: "pocketW", label: "پهنای جیب", hint: "", min: 8, max: 16, def: 11.5, tag: "src", ref: REF.safari },
      { key: "pocketH", label: "قد کنار جیب", hint: "", min: 8, max: 18, def: 11, tag: "src", ref: REF.safari },
      { key: "pocketCF", label: "فاصلهٔ جیب از وسط جلو", hint: "", min: 3, max: 12, def: 6, tag: "src", ref: REF.safari },
      { key: "pocketUp", label: "دهانهٔ جیب بالای خط سینه", hint: "", min: -4, max: 8, def: 1, tag: "src", ref: REF.safari },
      { key: "pocketTip", label: "نوک پایین جیب", hint: "", min: 0, max: 4, def: 1.5, tag: "asm", why: "شکل ته جیب انتخاب طراحی است" },
    ],
  },
  {
    title: "چرت‌ها و جزئیات دوخت",
    fields: [
      { key: "notchF", label: "چرت حلقهٔ جلو از زیر بغل", hint: "روی حلقه و روی کاپ، هر دو از زیر بغل", min: 4, max: 14, def: 8, tag: "asm", why: "جای چرت در سند نیست" },
      { key: "notchB", label: "چرت دوتایی پشت از زیر بغل", hint: "", min: 4, max: 14, def: 9, tag: "asm", why: "جای چرت در سند نیست" },
      { key: "btnStop", label: "آخرین دکمه تا لبهٔ دامن", hint: "دکمه‌ای پایین‌تر از این فاصله گذاشته نمی‌شود", min: 3, max: 25, def: 8, tag: "asm", why: "سند فقط دکمهٔ اول و گام را می‌دهد" },
      { key: "holeLen", label: "طول جادکمه", hint: "قطر دکمه + ۰٫۲", min: 0.8, max: 2.5, def: 1.3, tag: "asm", why: "برای دکمهٔ ۱۱ میلی‌متری" },
      { key: "pleatOff", label: "پیلی اول از چاک", hint: "", min: 0.5, max: 6, def: 2, tag: "asm", why: "جای پیلی در منابع در دسترس نبود" },
      { key: "pleatGap", label: "فاصلهٔ دو پیلی", hint: "", min: 0.5, max: 5, def: 1.5, tag: "asm", why: "جای پیلی در منابع در دسترس نبود" },
      { key: "towerTop", label: "بلندی سر پلاکت بالای چاک", hint: "", min: 2, max: 6, def: 3.5, tag: "asm", why: "فرمول چاک برجی تأیید نشده است" },
      { key: "towerPeak", label: "بلندی نوک پلاکت", hint: "", min: 0, max: 3, def: 1.2, tag: "asm", why: "شکل نوک انتخاب طراحی است" },
    ],
  },
];
export const P_FIELDS = PARAM_GROUPS.flatMap((g) => g.fields);
export const DEFAULT_P = Object.fromEntries(P_FIELDS.map((f) => [f.key, f.def])) as Params;

/** مقدارهایی که با فرم عوض می‌شوند */
export const FIT_P: Record<Fit, Partial<Params>> = {
  slim: { e: 5.5, shB: 23.6, shS: 63.6, sdEase: 2, shExt: 1, waistIn: 2 },
  regular: { e: 7.5, shB: 26.7, shS: 60, sdEase: 3, shExt: 1.5, waistIn: 1 },
  loose: { e: 9, shB: 28.6, shS: 52.4, sdEase: 4, shExt: 2, waistIn: 0.7 },
};

export interface Seam {
  on: boolean;
  main: number;
  curve: number;
  hem: number;
}
export interface Settings {
  table: SizeTable;
  size: number | null;
  fit: Fit;
  /** هموارسازی پرش فرمول‌ها در Cg = 112 (فرض؛ پیش‌فرض خاموش = دقیقاً سند) */
  blend112: boolean;
  pocket: boolean;
  seam: Seam;
}
export const DEFAULT_M: Measures = sizeRow("A", 50).m;
export const DEFAULT_S: Settings = {
  table: "A", size: 50, fit: "regular", blend112: false, pocket: true,
  seam: { on: false, main: 1, curve: 1, hem: 1.5 },
};

// ————————————————— فرمول‌های کمکی (خام، بدون آزادی) —————————————————
export interface Aux {
  Bwl: number; Sd: number; Bw: number; Sw: number; Cw: number; Nw: number; Abw: number;
  /** کدام شاخهٔ فرمول عرض پشت/سینه به کار رفت */
  branch: "le112" | "gt112" | "blend";
}
export function auxFormulas(m: { height: number; chest: number; waist: number; neck: number }, blend = false, abwDed = 0.75): Aux {
  const Cg = m.chest;
  const Sw = Cg / 10 + 2;
  const lo = { Bw: 0.2 * Cg - 1, Cw: 0.2 * Cg - 1 };
  const hiBw = Cg / 10 + 10.5;
  const hi = { Bw: hiBw, Cw: Cg / 2 - hiBw - Sw };
  let Bw: number;
  let Cw: number;
  let branch: Aux["branch"];
  if (blend && Cg > 108 && Cg < 116) {
    const t = (Cg - 108) / 8;
    Bw = lo.Bw + (hi.Bw - lo.Bw) * t;
    Cw = Cg / 2 - Bw - Sw;
    branch = "blend";
  } else if (Cg <= 112) {
    ({ Bw, Cw } = lo);
    branch = "le112";
  } else {
    ({ Bw, Cw } = hi);
    branch = "gt112";
  }
  return { Bwl: m.height / 4, Sd: Cg / 10 + 12, Bw, Sw, Cw, Nw: m.neck / 6, Abw: m.waist / 4 - abwDed, branch };
}

export type Figure = "normal" | "stocky" | "belly" | "between" | "slender";
export function figureOf(chest: number, waist: number): { id: Figure; label: string } {
  const d = chest - waist;
  if (d < 0) return { id: "belly", label: "شکم‌دار (کمر بزرگ‌تر از سینه)" };
  if (d <= 6) return { id: "stocky", label: "توپر (کمر ۰ تا ۶ کمتر از سینه)" };
  if (d < 8) return { id: "between", label: "میان توپر و نرمال (۶ تا ۸)" };
  if (d <= 10) return { id: "normal", label: "نرمال (کمر ۸ تا ۱۰ کمتر از سینه)" };
  return { id: "slender", label: "کمرباریک (بیش از ۱۰)" };
}

/** جدول فرمول‌ها برای پنل «منابع» و گزارش */
export const FORMULAS: { name: string; formula: string; tag: Tag; ref: string }[] = [
  { name: "قد کمر پشت Bwl", formula: "¼ × Bh", tag: "doc", ref: D + " §۳؛ " + REF.meas },
  { name: "عمق حلقه Sd", formula: "Cg/10 + 12", tag: "doc", ref: D + " §۳؛ " + REF.meas },
  { name: "عرض پشت Bw", formula: "Cg ≤ 112: 2Cg/10 − 1 ؛ Cg > 112: Cg/10 + 10.5", tag: "doc", ref: D + " §۳؛ " + REF.meas },
  { name: "عرض حلقه Sw", formula: "Cg/10 + 2", tag: "doc", ref: D + " §۳" },
  { name: "عرض سینه Cw", formula: "Cg ≤ 112: 2Cg/10 − 1 ؛ Cg > 112: Cg/2 − Bw − Sw", tag: "doc", ref: D + " §۳" },
  { name: "عرض گردن Nw", formula: "⅙ × دور گردن (neck_girth)", tag: "doc", ref: D + " §۳" },
  { name: "عرض شکم Abw", formula: "¼ Wg − 0.75 ؛ اگر کمتر از Cw بود = Cw", tag: "doc", ref: D + " §۳ و §۵" },
  { name: "کنترل آزادی", formula: "(Bw + Sw + Cw) − Cg/2 = آزادی نصفه", tag: "doc", ref: D + " §۳؛ " + REF.meas },
  { name: "درز پهلو", formula: "از وسط پشت: ¼ Cg + ¼ آزادی کل", tag: "doc", ref: D + " §۴٫۱" },
  { name: "نقطهٔ حلقهٔ پشت", formula: "روی خط عرض پشت ¼ Sd بالا، ۱٫۵ بیرون", tag: "doc", ref: D + " §۴٫۱" },
  { name: "نقطهٔ حلقهٔ جلو", formula: "روی خط کارور ¼ Sw بالای خط سینه", tag: "doc", ref: D + " §۴٫۱" },
  { name: "عمق نهایی حلقه (بالای جلو)", formula: "Sd نهایی − (۰ تا ۱)", tag: "doc", ref: D + " §۳؛ " + REF.meas },
  { name: "تاج آستین", formula: "Ac/3 − k ؛ k = ۶ (تخت جذب)، بازهٔ ۳ تا ۶", tag: "doc", ref: D + " §۴٫۲؛ بازه: " + REF.forumCap },
  { name: "عرض مورب آستین (کنترل)", formula: "½ Ac − (۰٫۲ تا ۰٫۴)", tag: "src", ref: REF.forumCap },
  { name: "سجاف چپ پوشنده (جادکمه)", formula: "هم‌پوشانی ۱٫۵ + ۳ بار آینهٔ ۳ سانتی", tag: "doc", ref: D + " §۴٫۳؛ " + REF.cond },
  { name: "سجاف راست پوشنده (دکمه)", formula: "هم‌پوشانی ۱٫۵ + ۲ × ۳", tag: "doc", ref: D + " §۴٫۳؛ " + REF.cond },
  { name: "پایهٔ یقه", formula: "خط مبنا ½ خط یقه؛ وسط پشت ۰٫۷؛ جلو +۱٫۵ و ۱٫۴ بالا؛ عبور از نقطهٔ ¼", tag: "doc", ref: D + " §۴٫۴؛ " + REF.cond },
  { name: "برگردان یقه", formula: "پایه ۳٫۲، گردی ۱٫۲، پهنا ۴٫۲، نوک ۱٫۵ بیرون", tag: "src", ref: REF.shirts },
  { name: "مچ و چاک", formula: "مچ ۶ سانت، ۲ پیلی ۲٫۵، چاک ۱۲", tag: "src", ref: REF.shirts },
  { name: "جیب سینه", formula: "۶ از وسط جلو، دهانه ۱ بالای خط سینه، ۱۱٫۵ × ۱۱", tag: "src", ref: REF.safari },
  { name: "قد پیراهن", formula: "۰٫۴۴ × قد", tag: "asm", ref: "در منابع رایگان مولر پیدا نشد" },
  { name: "گودی یقهٔ جلو", formula: "حل عددی تا خط یقه = دور گردن + آزادی یقه", tag: "asm", ref: "گودی در سند نیست" },
  { name: "سرشانهٔ جلو", formula: "هم‌طول سرشانهٔ پشت، افت ۴٫۵ روی خط کارور", tag: "asm", ref: "صفحهٔ ۴۹ کتاب در دسترس نبود" },
];

export const fieldProps = <K>({ label, hint, min, max, optional }: Field<K>) => ({ label, hint, min, max, optional });
