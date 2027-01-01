/**
 * لایهٔ fields: ورودی‌ها، دو جدول سایز (A و B، هرگز مخلوط نمی‌شوند)، فرم‌ها و دفتر پارامترها.
 * هر پارامتر برچسب دارد: سند (از سند پیوست) | منبع (با نشانی) | فرض (انتخاب مهندسی، با دلیل و قابل ویرایش).
 * واحد همهٔ اندازه‌ها سانتی‌متر است.
 */

export type Tag = "doc" | "src" | "asm";
export const TAG_FA: Record<Tag, string> = { doc: "سند", src: "منبع", asm: "فرض" };

export type Fit = "slim" | "regular" | "loose";
export const FIT_FA: Record<Fit, string> = { slim: "جذب (Slim)", regular: "معمولی (Regular)", loose: "آزاد (Loose)" };
export type TableId = "A" | "B";
export const TABLE_FA: Record<TableId, string> = {
  A: "جدول A — Fundamentals Menswear (قد ۱۶۸ تا ۱۹۲)",
  B: "جدول B — Standard Sizes for Menswear (قد ۱۷۶ تا ۱۸۴)",
};

/** نشانی منابع پیداشده */
export const SRC = {
  forumEase: "https://www.hobbyschneiderin24.net/forums/topic/194226-hemdkonstruktion-nach-m%C3%BCller-sohn/",
  forumSleeve: "https://www.hobbyschneiderin24.net/forums/topic/190007-schnittanpassung-hemd-%E2%80%93-m%C3%BCller-sohn/",
  msShirts: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-for-shirts/",
  msConductor: "https://www.muellerundsohn.com/en/allgemein/pattern-construction-dress-shirts-for-musicians-conductors/",
  msSafari: "https://www.muellerundsohn.com/allgemein/schnittkonstruktion-safari-hemd/",
  europaSkirt: "https://beckassets.blob.core.windows.net/product/readingsample/12419680/9783808562369_excerpt_004.pdf",
} as const;

export const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64] as const;

/** یک ردیف جدول. ستون‌هایی که جدول ندارد null است. neck = دور گردن (neck_girth)، neckline = دور خط یقه (neckline_girth) */
export interface SizeRow {
  size: number; bh: number; cg: number; wg: number; hg: number; slg: number;
  neck: number | null; neckline: number | null; bg: number | null; wrg: number | null;
}

const CG = [88, 92, 96, 100, 104, 108, 112, 116, 120, 124, 128];
const row = (i: number, bh: number, wg: number, hg: number, slg: number, b: boolean): SizeRow => ({
  size: SIZES[i], bh, cg: CG[i], wg, hg, slg,
  neck: b ? 37 + i : null, neckline: b ? 40.5 + i : null, bg: b ? 30 + i : null,
  wrg: b ? Math.round((16.5 + 0.3 * i) * 10) / 10 : null,
});
/** سند، بخش ۲.۱ — جدول A فاقد دور گردن، مچ و بازوست؛ ستون‌های Sd/Bw/Sw/Cw آن آزادی دارند و عمداً وارد نشده‌اند. */
export const TABLE_A: SizeRow[] = [
  [168, 78, 90, 61], [171, 82, 94, 62], [174, 86, 98, 63], [177, 90, 102, 64], [180, 94, 106, 65], [182, 98, 110, 66],
  [184, 104, 116, 67], [186, 110, 120, 68], [188, 116, 124, 69], [190, 122, 128, 70], [192, 126, 132, 71],
].map((r, i) => row(i, r[0], r[1], r[2], r[3], false));
/** سند، بخش ۲.۱ — جدول B */
export const TABLE_B: SizeRow[] = [
  [176, 78, 90, 62.5], [177, 82, 94, 63], [178, 86, 98, 63.5], [179, 90, 102, 64], [180, 95, 105, 64.5], [181, 100, 108, 65],
  [182, 105, 111, 65.5], [183, 110, 114, 66], [184, 115, 117, 66.5], [184, 120, 120, 66.5], [184, 125, 123, 66.5],
].map((r, i) => row(i, r[0], r[1], r[2], r[3], true));
export const tableRow = (t: TableId, size: number): SizeRow => {
  const tb = t === "A" ? TABLE_A : TABLE_B;
  return tb.find((r) => r.size === size) ?? tb[3];
};

export type BodyKey = "bh" | "cg" | "wg" | "hg" | "neck" | "slg" | "wrg" | "bg" | "bwlM" | "sdM" | "bwM";
export type Body = Record<Exclude<BodyKey, "bwlM" | "sdM" | "bwM">, number> & { bwlM: number | null; sdM: number | null; bwM: number | null };

export interface BodyField { key: BodyKey; label: string; hint: string; min: number; max: number; optional?: boolean }
export const BODY_FIELDS: BodyField[] = [
  { key: "bh", label: "قد کل (Bh)", hint: "از فرق سر تا زمین", min: 140, max: 215 },
  { key: "cg", label: "دور سینه (Cg)", hint: "افقی، زیر بغل روی برجستگی سینه", min: 70, max: 170 },
  { key: "wg", label: "دور کمر (Wg)", hint: "افقی در خط کمر", min: 55, max: 180 },
  { key: "hg", label: "دور باسن (Hg)", hint: "برجسته‌ترین جای باسن", min: 70, max: 180 },
  { key: "neck", label: "دور گردن (neck_girth)", hint: "پای گردن، بدون آزادی — غیر از دور خط یقه", min: 30, max: 60 },
  { key: "slg", label: "قد آستین (Slg)", hint: "از سرشانه روی آرنج خمیده تا مچ", min: 45, max: 80 },
  { key: "wrg", label: "دور مچ (Wrg)", hint: "روی استخوان مچ", min: 12, max: 28 },
  { key: "bg", label: "دور بازو (Bg)", hint: "پهن‌ترین جای بازو", min: 20, max: 55 },
  { key: "bwlM", label: "قد کمر پشت اندازه‌گیری‌شده (Bwl)", hint: "اختیاری؛ اگر پر شود جای فرمول ¼Bh می‌نشیند", min: 35, max: 60, optional: true },
  { key: "sdM", label: "عمق حلقهٔ اندازه‌گیری‌شده (Sd)", hint: "اختیاری؛ مهرهٔ پشت گردن تا لبهٔ بالای نوار زیر بغل", min: 16, max: 32, optional: true },
  { key: "bwM", label: "عرض پشت اندازه‌گیری‌شده (Bw)", hint: "اختیاری؛ نصف فاصلهٔ دو چین بغل روی کتف — فقط مقایسه", min: 14, max: 32, optional: true },
];

/** ستون‌هایی که جدول A ندارد: فرض تناسبی، فقط برای شروع؛ باید اندازه گرفته شود */
export const A_FALLBACK = {
  neck: (cg: number) => Math.round((cg * 0.25 + 15) * 2) / 2,
  wrg: (cg: number) => Math.round((cg * 0.075 + 9.9) * 10) / 10,
  bg: (cg: number) => Math.round(cg / 4 + 8),
};

export function bodyFromTable(t: TableId, size: number): Body {
  const r = tableRow(t, size);
  return {
    bh: r.bh, cg: r.cg, wg: r.wg, hg: r.hg, slg: r.slg,
    neck: r.neck ?? A_FALLBACK.neck(r.cg), wrg: r.wrg ?? A_FALLBACK.wrg(r.cg), bg: r.bg ?? A_FALLBACK.bg(r.cg),
    bwlM: null, sdM: null, bwM: null,
  };
}

// ——— دفتر پارامترها ———
export type PKey =
  | "E" | "fb" | "fs" | "ff" | "sdEase" | "sdRaise" | "waistEase" | "hipHalf" | "hipMinHalf" | "dartShare" | "maxSide" | "backPleat"
  | "nRise" | "fnwAdd" | "neckEase" | "frontDrop" | "slopeB" | "slopeF" | "shOut" | "shift" | "yoke"
  | "shirtLen" | "hipDepth" | "sideRise" | "frontShort"
  | "overlap" | "band" | "btnTop" | "btnGap" | "btnHem"
  | "capK" | "capEase" | "capBack" | "slvExtra" | "cuffEase" | "cuffH" | "cuffOver" | "pleatN" | "pleatW" | "slit" | "plkW" | "plkPeak" | "underW"
  | "st0" | "stH" | "stRaise" | "stFront" | "colRise" | "colW" | "colPoint" | "colOut"
  | "pkW" | "pkH" | "pkDrop";

export interface Ctx { fit: Fit; conductor: boolean; top: boolean; body: Body }
export interface ParamDef {
  key: PKey; group: string; label: string; unit: string; min: number; max: number;
  tag: Tag | ((c: Ctx) => Tag);
  def: (c: Ctx) => number;
  /** نشانی منبع یا دلیل فرض */
  note: string | ((c: Ctx) => string);
}
const by = <T,>(s: T, r: T, l: T) => (c: Ctx): T => (c.fit === "slim" ? s : c.fit === "regular" ? r : l);
const r05 = (v: number) => Math.round(v * 2) / 2;

export const PARAMS: ParamDef[] = [
  // آزادی و تنه
  { key: "E", group: "آزادی", label: "آزادی نصف دور سینه", unit: "cm", min: 2, max: 14, tag: "doc", def: by(5.5, 7.5, 9), note: "سند بخش ۳: جذب ۴–۶، معمولی ۶٫۵–۸٫۵، آزاد حدود ۹. مقدار جذب و معمولی با جدول مولر در منبع forumEase هم یکی است." },
  { key: "fb", group: "آزادی", label: "سهم آزادی در عرض پشت", unit: "%", min: 0, max: 100, tag: "src", def: by(23.6, 26.7, 28.6), note: `منبع (انجمن، به نقل از مجموعهٔ مولر): ${SRC.forumEase}` },
  { key: "fs", group: "آزادی", label: "سهم آزادی در عرض حلقه", unit: "%", min: 0, max: 100, tag: "src", def: by(63.6, 60.0, 52.4), note: `منبع: ${SRC.forumEase}` },
  { key: "ff", group: "آزادی", label: "سهم آزادی در عرض سینه", unit: "%", min: 0, max: 100, tag: "src", def: by(12.8, 13.3, 19.0), note: `منبع: ${SRC.forumEase} (برای آزاد، نسبت «weites Hemd» با کل ۱۰٫۵ به کار رفته و روی آزادی ۹ سند اعمال شده است)` },
  { key: "sdEase", group: "آزادی", label: "افزونهٔ عمق حلقه", unit: "cm", min: 0, max: 8, tag: (c) => (c.fit === "regular" && !c.conductor ? "src" : "asm"), def: (c) => by(2, 3, 3.5)(c) + (c.conductor ? 1.5 : 0), note: (c) => (c.fit === "regular" && !c.conductor ? `منبع: «Rückenhöhe = 1/10 Bu + 12 + 3 cm» ${SRC.forumEase}` : "فرض: جذب ۲، آزاد ۳٫۵ (نیم سانت کمتر/بیشتر از پیراهن کلاسیک منبع)؛ رهبر ارکستر ۱٫۵+ چون سند «افزایش افزونهٔ عمق حلقه» را بی‌عدد آورده است.") },
  { key: "sdRaise", group: "آزادی", label: "بالا آمدن کف حلقه از خط سینه", unit: "cm", min: 0, max: 1, tag: "doc", def: () => 0.5, note: "سند: عمق نهایی حلقه = Sd نهایی − (۰ تا ۱). وسط بازه انتخاب شد." },
  { key: "waistEase", group: "آزادی", label: "آزادی کل دور کمر", unit: "cm", min: 4, max: 40, tag: "asm", def: by(12, 18, 28), note: "فرض: سند عددی برای کمر پیراهن ندارد. جذب ۱۲ (فرم دنبال بدن)، معمولی ۱۸، آزاد ۲۸ (تقریباً بدون کمرگیری در اندام نرمال). در اندام شکم‌دار دست‌کم برابر آزادی سینه گرفته می‌شود." },
  { key: "hipHalf", group: "آزادی", label: "آزادی نصف دور باسن", unit: "cm", min: 2, max: 14, tag: (c) => (c.fit === "regular" ? "doc" : "asm"), def: by(4, 8, 9), note: "سند: حداقل ۸ روی نصف باسن (قاعدهٔ عمومی مردانه). برای جذب فرض ۴ (۸ روی کل): با ۸ روی نصف، پیراهن جذب در باسن از سینه گشادتر می‌شد. نقد werdedesigner دربارهٔ بلوک زنانهٔ چسبان است (منبع europaSkirt: ۲–۴ روی کل) و به پیراهن مردانه نمی‌خورد." },
  { key: "hipMinHalf", group: "آزادی", label: "حداقل مجاز آزادی نصف باسن (کنترل)", unit: "cm", min: 0, max: 12, tag: (c) => (c.fit === "slim" ? "asm" : "doc"), def: by(4, 8, 8), note: "سند: ۸ برای معمولی و آزاد؛ فرض ۴ برای جذب (حداقل لازم برای نشستن، حدود ۴ تا ۶ سانت افزایش دور باسن)." },
  { key: "dartShare", group: "آزادی", label: "سهم پنس کمر پشت از کمرگیری", unit: "%", min: 0, max: 80, tag: "asm", def: () => 40, note: "فرض: الگوی تجاری Regular Fit سند پنس کمر پشت دارد ولی سهم آن را نمی‌گوید." },
  { key: "maxSide", group: "آزادی", label: "بیشترین کمرگیری هر درز پهلو", unit: "cm", min: 0.5, max: 5, tag: "asm", def: () => 2.5, note: "فرض: بیش از این، درز پهلو شکسته و ناهموار می‌شود؛ مازاد به پنس می‌رود یا هشدار می‌دهد." },
  { key: "backPleat", group: "آزادی", label: "پیلی وسط پشت (روی نیم‌الگو)", unit: "cm", min: 0, max: 4, tag: "asm", def: () => 2, note: "فرض: سند فقط ۴ سانت زیرلایه را از ژاکت بلوزن آورده و خودش آن را برای پیراهن تقریبی می‌داند؛ ۲ روی نیم‌الگو = ۴ روی کل." },
  // یقه و شانه
  { key: "nRise", group: "گردن و شانه", label: "بالا رفتن نقطهٔ گردن پشت", unit: "cm", min: 0.5, max: 4, tag: "asm", def: () => 2, note: "فرض: سند ندارد؛ مقدار رایج پیش‌نویس‌های مردانه ۱٫۵ تا ۲٫۵." },
  { key: "fnwAdd", group: "گردن و شانه", label: "افزودهٔ پهنای گردن جلو به Nw", unit: "cm", min: -1, max: 3, tag: "asm", def: () => 1, note: "فرض: سند فقط Nw = ⅙ دور گردن را دارد (پشت)." },
  { key: "neckEase", group: "گردن و شانه", label: "آزادی خط یقه روی دور گردن", unit: "cm", min: 0, max: 5, tag: "asm", def: () => 1.5, note: "فرض: پایهٔ یقه باید با ۱ تا ۲ انگشت جا بسته شود. گودی یقهٔ جلو طوری حل می‌شود که خط یقه = دور گردن + این مقدار." },
  { key: "frontDrop", group: "گردن و شانه", label: "پایین‌تر بودن نقطهٔ گردن جلو", unit: "cm", min: -2, max: 3, tag: "asm", def: () => 0.5, note: "فرض: تعادل جلو و پشت در اندام نرمال." },
  { key: "slopeB", group: "گردن و شانه", label: "شیب سرشانهٔ پشت", unit: "°", min: 8, max: 30, tag: "asm", def: () => 18, note: "فرض: سند شیب سرشانه ندارد." },
  { key: "slopeF", group: "گردن و شانه", label: "شیب سرشانهٔ جلو", unit: "°", min: 10, max: 34, tag: "asm", def: () => 24, note: "فرض: جمع شیب جلو و پشت ≈ ۴۲° در پیراهن مردانه." },
  { key: "shOut", group: "گردن و شانه", label: "بیرون‌زدگی سرشانه از خط عرض پشت", unit: "cm", min: 0, max: 4, tag: "asm", def: () => 1.5, note: "فرض در تفسیر: عدد ۱٫۵ در سند کنار ستون عرض پشت آمده ولی جای دقیقش روشن نیست." },
  { key: "shift", group: "گردن و شانه", label: "جابه‌جایی درز شانه به جلو", unit: "cm", min: 0, max: 4, tag: "doc", def: () => 2, note: `سند بخش ۴.۱ (و منبع ${SRC.forumSleeve})` },
  { key: "yoke", group: "گردن و شانه", label: "عمق یوک در وسط پشت (از نقطهٔ گردن پشت)", unit: "cm", min: 5, max: 14, tag: "src", def: () => 8, note: `منبع: «۷ تا ۹ از مهرهٔ گردن، به گفتهٔ مولر» ${SRC.forumSleeve}. عدد ۱۰ سند نقطهٔ مرجع ندارد؛ ۸ + ۲ (جابه‌جایی شانه) = ۱۰ با آن سازگار است.` },
  // قدها
  { key: "shirtLen", group: "قدها", label: "قد پیراهن در وسط پشت", unit: "cm", min: 55, max: 110, tag: "asm", def: (c) => r05(c.body.bh * 0.45) + (c.conductor ? 4 : 0), note: "فرض: ۰٫۴۵ × قد (حدود ۸۰ برای قد ۱۷۷، پیراهن توی شلوار)؛ رهبر ارکستر ۴+ چون سند «بلندتر» را بی‌عدد آورده است." },
  { key: "hipDepth", group: "قدها", label: "فاصلهٔ خط کمر تا خط باسن", unit: "cm", min: 14, max: 28, tag: "asm", def: (c) => Math.round((c.body.bh / 8 - 1.5) * 10) / 10, note: "فرض: ⅛ قد − ۱٫۵ (حدود ۲۰٫۶ در قد ۱۷۷)." },
  { key: "sideRise", group: "قدها", label: "بالا رفتن لبه در درز پهلو (دنبالهٔ گرد)", unit: "cm", min: 0, max: 15, tag: "asm", def: (c) => (c.conductor ? 6 : 8), note: "فرض: لبهٔ گرد پیراهن؛ رهبر ارکستر کمتر چون سند چاک پهلو را «کمی کوتاه‌تر» می‌خواهد." },
  { key: "frontShort", group: "قدها", label: "کوتاه‌تر بودن جلو در CF نسبت به وسط پشت", unit: "cm", min: 0, max: 8, tag: "asm", def: () => 2, note: "فرض: دامن پشت پیراهن معمولاً بلندتر است." },
  // سجاف و دکمه
  { key: "overlap", group: "سجاف و دکمه", label: "هم‌پوشانی از CF", unit: "cm", min: 0.8, max: 3, tag: "doc", def: (c) => (c.top ? 1.2 : 1.5), note: "سند بخش ۴.۳: ۱٫۵؛ نسخهٔ رودوز ۱٫۲." },
  { key: "band", group: "سجاف و دکمه", label: "عرض سجاف (لایهٔ دیده‌شده)", unit: "cm", min: 1.6, max: 6, tag: (c) => (c.top ? "asm" : "doc"), def: (c) => (c.top ? 2.4 : 3), note: (c) => (c.top ? "فرض: سند برای رودوز فقط «کمتر» گفته؛ ۲ × هم‌پوشانی." : "سند بخش ۴.۳: ۳٫۰") },
  { key: "btnTop", group: "سجاف و دکمه", label: "دکمهٔ اول زیر خط یقه روی CF", unit: "cm", min: 3, max: 10, tag: "doc", def: () => 6, note: "سند بخش ۴.۳" },
  { key: "btnGap", group: "سجاف و دکمه", label: "فاصلهٔ دکمه‌ها", unit: "cm", min: 6, max: 14, tag: "doc", def: () => 9.5, note: "سند بخش ۴.۳" },
  { key: "btnHem", group: "سجاف و دکمه", label: "کمترین فاصلهٔ دکمهٔ آخر تا لبهٔ جلو", unit: "cm", min: 6, max: 30, tag: "asm", def: () => 12, note: "فرض: دکمهٔ آخر داخل شلوار بماند و روی دنباله نیفتد." },
  // آستین
  { key: "capK", group: "آستین", label: "k در ارتفاع کاپ = Ac/3 − k", unit: "cm", min: 2, max: 10, tag: (c) => (c.fit === "slim" && !c.conductor ? "doc" : c.fit === "regular" && !c.conductor ? "src" : "asm"), def: (c) => by(6, 6, 7.5)(c) + (c.conductor ? 1.5 : 0), note: (c) => (c.fit === "slim" && !c.conductor ? "سند: Ac/3 − 6 برای آستین تخت جذب." : c.fit === "regular" && !c.conductor ? `منبع: بازهٔ کتاب «1/3 Au − 3 تا 6» ${SRC.forumSleeve}؛ سر تخت بازه برای پیراهن معمولی نگه داشته شد.` : "فرض: در فرم آزاد Ac بزرگ‌تر است و Ac/3 − 6 کاپ را بلندتر می‌کرد، خلاف «کاپ کوتاه‌تر» سند؛ k بزرگ‌تر شد. رهبر ارکستر ۱٫۵+ («کاپ به‌طور محسوس کوتاه‌تر»).") },
  { key: "capEase", group: "آستین", label: "خورد کل کاپ", unit: "cm", min: 0, max: 3, tag: "src", def: by(0.8, 0.6, 0.4), note: `منبع: «Müller empfiehlt 0,3 – 1 cm» ${SRC.forumSleeve}` },
  { key: "capBack", group: "آستین", label: "سهم پشت از خورد کاپ", unit: "%", min: 0, max: 100, tag: "asm", def: () => 60, note: "فرض: خورد بیشتر در پشت برای حرکت رو به جلوی بازو." },
  { key: "slvExtra", group: "آستین", label: "افزودهٔ قد آستین پیراهن به Slg", unit: "cm", min: -3, max: 6, tag: "asm", def: () => 1.5, note: "فرض: مچ پیراهن ۱ تا ۱٫۵ سانت از آستین کت بیرون بزند." },
  { key: "cuffEase", group: "آستین", label: "آزادی مچ روی دور مچ", unit: "cm", min: 2, max: 14, tag: "asm", def: () => 7, note: "فرض: جای ساعت و دست." },
  { key: "cuffH", group: "آستین", label: "پهنای مچ", unit: "cm", min: 4, max: 10, tag: "src", def: () => 6, note: `منبع: «Plot the cuff 6 cm wide» ${SRC.msShirts}` },
  { key: "cuffOver", group: "آستین", label: "اضافهٔ هم‌پوشانی/زیرلایهٔ مچ", unit: "cm", min: 1, max: 5, tag: "asm", def: () => 2.5, note: "فرض: منبع مولر overlap و underlap را فقط در شکل دارد؛ برابر پهنای پلاکت گرفته شد." },
  { key: "pleatN", group: "آستین", label: "تعداد پیلی مچ", unit: "", min: 0, max: 3, tag: "doc", def: () => 2, note: `سند بخش ۴.۲ (و منبع ${SRC.msShirts})` },
  { key: "pleatW", group: "آستین", label: "گودی هر پیلی", unit: "cm", min: 0.5, max: 4, tag: "doc", def: () => 2.5, note: "سند بخش ۴.۲" },
  { key: "slit", group: "آستین", label: "طول چاک آستین", unit: "cm", min: 8, max: 18, tag: "src", def: () => 12, note: `منبع: «Mark the slit 12 cm long» ${SRC.msShirts}` },
  { key: "plkW", group: "آستین", label: "پهنای تمام‌شدهٔ پلاکت برجی", unit: "cm", min: 1.5, max: 4, tag: "asm", def: () => 2.5, note: "فرض: سند پلاکت برجی را فقط نام برده است." },
  { key: "plkPeak", group: "آستین", label: "ارتفاع نوک پلاکت بالای چاک", unit: "cm", min: 1, max: 6, tag: "asm", def: () => 3, note: "فرض" },
  { key: "underW", group: "آستین", label: "پهنای تمام‌شدهٔ زیرپلاکت", unit: "cm", min: 0.6, max: 2.5, tag: "asm", def: () => 1.2, note: "فرض" },
  // یقه
  { key: "st0", group: "یقه", label: "بالا رفتن CB پایه از خط مبنا", unit: "cm", min: 0, max: 2, tag: "doc", def: () => 0.7, note: `سند بخش ۴.۴ (و منبع ${SRC.msShirts})` },
  { key: "stH", group: "یقه", label: "ارتفاع پایهٔ یقه در CB", unit: "cm", min: 2, max: 5, tag: "src", def: () => 3.2, note: `منبع: ${SRC.msShirts}` },
  { key: "stRaise", group: "یقه", label: "بالا رفتن پایه در جلو", unit: "cm", min: 0, max: 3, tag: "src", def: () => 1.3, note: `منبع: ${SRC.msShirts} (یقهٔ تاکسیدو در سند: ۱٫۴)` },
  { key: "stFront", group: "یقه", label: "پهنای پایه در جلو", unit: "cm", min: 1.5, max: 4, tag: "src", def: () => 2.7, note: `منبع: ${SRC.msShirts} (سند برای یقهٔ تاکسیدو ۲ تا ۲٫۵)` },
  { key: "colRise", group: "یقه", label: "گردی یقه (فاصلهٔ برگردان از پایه در CB)", unit: "cm", min: 0, max: 3, tag: "src", def: () => 1.2, note: `منبع: ${SRC.msShirts}` },
  { key: "colW", group: "یقه", label: "عرض برگردان در CB", unit: "cm", min: 3, max: 7, tag: "doc", def: () => 4.2, note: "سند: ۴٫۵ برای یقهٔ تاکسیدو و ۴٫۲ برای یقهٔ باز؛ منبع مولر هم ۴٫۲." },
  { key: "colPoint", group: "یقه", label: "طول لبهٔ جلوی برگردان", unit: "cm", min: 4, max: 10, tag: "asm", def: () => 7, note: "فرض: منبع شکل نوک را فقط در تصویر دارد." },
  { key: "colOut", group: "یقه", label: "بیرون‌زدگی نوک یقه از CF", unit: "cm", min: 0, max: 4, tag: "src", def: () => 1.5, note: `منبع: «square out 1.5 cm» ${SRC.msShirts}` },
  // جیب
  { key: "pkW", group: "جیب", label: "عرض جیب", unit: "cm", min: 8, max: 16, tag: "asm", def: () => 12, note: "فرض: منبع مولر جیب وصله‌ای را فقط در شکل دارد." },
  { key: "pkH", group: "جیب", label: "ارتفاع جیب", unit: "cm", min: 8, max: 18, tag: "asm", def: () => 13.5, note: "فرض" },
  { key: "pkDrop", group: "جیب", label: "لبهٔ بالای جیب بالاتر از خط سینه", unit: "cm", min: -4, max: 10, tag: "asm", def: () => 4, note: "فرض" },
];
export const PARAM_BY: Record<PKey, ParamDef> = Object.fromEntries(PARAMS.map((p) => [p.key, p])) as Record<PKey, ParamDef>;
export const PARAM_GROUPS = [...new Set(PARAMS.map((p) => p.group))];

export interface Seam { on: boolean; main: number; curve: number; hem: number }
export type PlacketMode = "folded" | "separate";
export type BwMode = "doc" | "smooth";

export interface ShirtInput {
  table: TableId;
  size: number;
  fit: Fit;
  conductor: boolean;
  body: Body;
  /** کلیدهایی که کاربر از مقدار جدول تغییر داده است */
  edited: BodyKey[];
  over: Partial<Record<PKey, number>>;
  placket: PlacketMode;
  topstitched: boolean;
  pleat: boolean;
  darts: boolean;
  pocket: boolean;
  bwMode: BwMode;
  seam: Seam;
}

export const DEFAULT_SEAM: Seam = { on: false, main: 1, curve: 1, hem: 1 };
export function defaultInput(table: TableId = "B", size = 50, fit: Fit = "regular"): ShirtInput {
  return {
    table, size, fit, conductor: false, body: bodyFromTable(table, size), edited: [], over: {},
    placket: "folded", topstitched: false, pleat: true, darts: fit === "slim", pocket: true, bwMode: "doc", seam: { ...DEFAULT_SEAM },
  };
}

export const ctxOf = (i: ShirtInput): Ctx => ({ fit: i.fit, conductor: i.conductor, top: i.topstitched, body: i.body });
export const tagOf = (d: ParamDef, c: Ctx): Tag => (typeof d.tag === "function" ? d.tag(c) : d.tag);
export const noteOf = (d: ParamDef, c: Ctx): string => (typeof d.note === "function" ? d.note(c) : d.note);
export type Params = Record<PKey, number>;
export function resolveParams(i: ShirtInput): Params {
  const c = ctxOf(i);
  const out = {} as Params;
  for (const d of PARAMS) {
    const o = i.over[d.key];
    out[d.key] = typeof o === "number" && Number.isFinite(o) ? Math.min(d.max, Math.max(d.min, o)) : d.def(c);
  }
  return out;
}

/** تیپ اندام از Cg − Wg (سند بخش ۲) */
export type Figure = "normal" | "stocky" | "belly" | "between";
export const FIGURE_FA: Record<Figure, string> = { normal: "نرمال", stocky: "چهارشانه/توپر", belly: "شکم‌دار", between: "میان نرمال و توپر" };
export function figureOf(cg: number, wg: number): Figure {
  const d = cg - wg;
  if (wg > cg) return "belly";
  if (d >= 8) return "normal";
  if (d <= 6) return "stocky";
  return "between";
}
