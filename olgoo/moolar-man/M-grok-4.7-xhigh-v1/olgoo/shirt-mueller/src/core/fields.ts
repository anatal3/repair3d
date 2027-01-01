/**
 * ورودی‌های پیراهن مردانه مولر و زون.
 * neckGirth دور گردن بدن است و necklineGirth دور خط یقهٔ الگو — این دو قاطی نمی‌شوند.
 * هر فیلد origin دارد: doc سند پیوست، source منبع بیرونی، assumption فرض مهندسی.
 */
export type Origin = "doc" | "source" | "assumption";

export type MKey =
  | "bh" | "cg" | "wg" | "hg" | "neckGirth" | "slg" | "bwl" | "sh" | "wrg" | "bg"
  | "shirt" | "hipDrop" | "sdMeasured";

export type EKey =
  | "halfChest" | "waistEase" | "hipEase" | "bicepsEase" | "wristEase" | "capEase" | "ahDelta"
  | "shoulderShift" | "yokeDepth" | "collarWidth" | "cuffWidth" | "pleat" | "placketWidth" | "buttonGap";

export type Measures = Record<Exclude<MKey, "sdMeasured">, number> & { sdMeasured: number | null };
export type Eases = Record<EKey, number>;

export type SizeChart = "A" | "B";
export type FitId = "slim" | "regular" | "loose" | "custom";
export type PlacketStyle = "separate" | "grown";
export type HemStyle = "curved" | "straight";
export type CutLen = "shirt" | "hip" | "waist";

export interface Seam {
  on: boolean;
  main: number;
  curve: number;
  hem: number;
}
export interface Settings {
  chart: SizeChart;
  /** ۰ یعنی اندازهٔ آزاد، نه ردیف جدول */
  size: number;
  fit: FitId;
  /** کپی آگاهانهٔ ستون‌های فقط-B وقتی جدول A انتخاب شده */
  auxFromB: boolean;
  placket: PlacketStyle;
  hem: HemStyle;
  /** آزادی حرکت بیشتر: عمق حلقه و تاج کوتاه‌تر — برای پیراهن پرتحرک */
  movement: boolean;
  cbHip: number;
  backNeck: number;
  frontNeckExtra: number;
  backDrop: number;
  frontDrop: number;
  standCb: number;
  standCf: number;
  cuffOverlap: number;
  slit: number;
  hemRaise: number;
  pocketW: number;
  pocketH: number;
  abdDeduct: number;
  buttonFirst: number;
  placketOverlap: number;
  seam: Seam;
  cut: CutLen;
}

export interface Field<K> {
  key: K;
  label: string;
  hint: string;
  min: number;
  max: number;
  optional?: boolean;
  origin: Origin;
}

export const MEASURE_GROUPS: { title: string; fields: Field<MKey>[] }[] = [
  {
    title: "دورها",
    fields: [
      { key: "cg", label: "دور سینه", hint: "سند: مبنای محاسبه. با دور گردن یکی نیست.", min: 76, max: 150, origin: "doc" },
      { key: "wg", label: "دور کمر", hint: "سند: برای تیپ اندام و پهنای شکم.", min: 60, max: 160, origin: "doc" },
      { key: "hg", label: "دور باسن", hint: "سند: کنترل آزادی باسن روی هدف انتخابی، نه حداقل ۱۶ سانت.", min: 70, max: 170, origin: "doc" },
      { key: "neckGirth", label: "دور گردن", hint: "سند: neck_girth. در جدول B ستون Neg است، نه Ng.", min: 32, max: 54, origin: "doc" },
      { key: "bg", label: "دور بازو", hint: "سند: جدول B. در جدول A فرضی است مگر کپی آگاهانه.", min: 22, max: 55, origin: "doc" },
      { key: "wrg", label: "دور مچ", hint: "سند: جدول B، ستون Wrg. جای دور خط یقه را نمی‌گیرد.", min: 13, max: 28, origin: "doc" },
    ],
  },
  {
    title: "قدها و پهناها",
    fields: [
      { key: "bh", label: "قد", hint: "سند: Bh جدول انتخاب‌شده. A و B را قاطی نکن.", min: 155, max: 205, origin: "doc" },
      { key: "bwl", label: "قد بالاتنه پشت", hint: "سند: پیش‌فرض Bh÷۴. اگر دقیق اندازه گرفته‌ای همین را بگذار.", min: 36, max: 58, origin: "doc" },
      { key: "slg", label: "قد آستین", hint: "سند: از سرشانه تا مچ. الگوی آستین به اندازهٔ عرض مچ کوتاه می‌شود.", min: 48, max: 82, origin: "doc" },
      { key: "shirt", label: "قد پیراهن", hint: "فرض: قد بالاتنه + ۳۶ برای داخل‌شلوار. سند عددی نداده.", min: 62, max: 110, origin: "assumption" },
      { key: "sh", label: "طول سرشانه", hint: "فرض: Cg÷۱۰+۴. سند فقط جابه‌جایی ۲ سانت را داده.", min: 10, max: 20, origin: "assumption" },
      { key: "hipDrop", label: "فاصلهٔ کمر تا باسن", hint: "فرض: ۲۰ سانت. در سند پیراهن عددی نیست.", min: 16, max: 26, origin: "assumption" },
      { key: "sdMeasured", label: "عمق حلقهٔ اندازه‌گیری‌شده", hint: "سند: از مهرهٔ گردن تا نوار زیر بغل. خالی = فرمول Cg÷۱۰+۱۲.", min: 16, max: 32, optional: true, origin: "doc" },
    ],
  },
];

export const EASE_GROUPS: { title: string; fields: Field<EKey>[] }[] = [
  {
    title: "آزادی دورها",
    fields: [
      { key: "halfChest", label: "آزادی نصف سینه", hint: "سند: جذب ۴–۶، معمولی ۶٫۵–۸٫۵، آزاد حدود ۹.", min: 3, max: 14, origin: "doc" },
      { key: "waistEase", label: "آزادی کل کمر", hint: "فرض: نزدیک آزادی سینه، کمی کمتر در جذب. روی کل دور است.", min: 0, max: 30, origin: "assumption" },
      { key: "hipEase", label: "آزادی کل باسن", hint: "فرض: جذب ۸، معمولی ۱۲، آزاد ۱۶. حداقل ۸ روی نصف دور اعمال نمی‌شود.", min: 2, max: 28, origin: "assumption" },
      { key: "bicepsEase", label: "آزادی دور بازو", hint: "فرض: تا آستین روی بازو نایستد. روی کل دور است.", min: 2, max: 20, origin: "assumption" },
      { key: "wristEase", label: "آزادی دور مچ", hint: "فرض: برای بستن مچ روی دست، بدون پیلی.", min: 0, max: 8, origin: "assumption" },
    ],
  },
  {
    title: "حلقه، یقه، سجاف",
    fields: [
      { key: "ahDelta", label: "اصلاح عمق حلقه", hint: "سند: عمق نهایی = Sd منهای ۰ تا ۱. پیش‌فرض −۰٫۵.", min: -1, max: 0, origin: "doc" },
      { key: "capEase", label: "خورد تاج آستین", hint: "منبع: بازهٔ ۰٫۳ تا ۱ سانت در نقل کتاب مولر. پیش‌فرض ۰٫۸.", min: 0.2, max: 2.5, origin: "source" },
      { key: "shoulderShift", label: "جابه‌جایی شانه", hint: "سند: ۲ سانت به سمت جلو.", min: 0, max: 3, origin: "doc" },
      { key: "yokeDepth", label: "عمق یوک", hint: "سند: نمونهٔ ۱۰ سانت در اسناد مردانه.", min: 6, max: 14, origin: "doc" },
      { key: "collarWidth", label: "پهنای برگردان", hint: "سند: ۴٫۵؛ در نمونهٔ یقهٔ باز ۴٫۲ هم آمده.", min: 3.2, max: 6, origin: "doc" },
      { key: "cuffWidth", label: "پهنای مچ", hint: "منبع: مقالهٔ ۲۰۱۵ مولر، مچ ۶ سانت.", min: 4, max: 9, origin: "source" },
      { key: "pleat", label: "گودی هر پیلی آستین", hint: "سند: دو پیلی، هر کدام ۲٫۵ سانت.", min: 1, max: 4, origin: "doc" },
      { key: "placketWidth", label: "پهنای سجاف", hint: "سند: ۳ سانت. هم‌پوشانی جداگانه ۱٫۵ است.", min: 2, max: 4, origin: "doc" },
      { key: "buttonGap", label: "فاصلهٔ دکمه‌ها", hint: "سند: ۹٫۵ سانت. دکمهٔ اول ۶ سانت زیر یقه.", min: 7, max: 12, origin: "doc" },
    ],
  },
];

export const M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);
export const E_FIELDS = EASE_GROUPS.flatMap((g) => g.fields);

export const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64] as const;
export type SizeNo = (typeof SIZES)[number];

export interface SizeRow {
  size: SizeNo;
  bhA: number; bhB: number; cg: number;
  wgA: number; wgB: number; hgA: number; hgB: number;
  neg: number; ng: number; slgA: number; slgB: number; bg: number; wrg: number;
}

/** سند: دو جدول سایز. Ng دور خط یقهٔ جدول است و وارد فرمول گردن نمی‌شود. */
export const SIZE_TABLE: SizeRow[] = [
  { size: 44, bhA: 168, bhB: 176, cg: 88, wgA: 78, wgB: 78, hgA: 90, hgB: 90, neg: 37, ng: 40.5, slgA: 61, slgB: 62.5, bg: 30, wrg: 16.5 },
  { size: 46, bhA: 171, bhB: 177, cg: 92, wgA: 82, wgB: 82, hgA: 94, hgB: 94, neg: 38, ng: 41.5, slgA: 62, slgB: 63, bg: 31, wrg: 16.8 },
  { size: 48, bhA: 174, bhB: 178, cg: 96, wgA: 86, wgB: 86, hgA: 98, hgB: 98, neg: 39, ng: 42.5, slgA: 63, slgB: 63.5, bg: 32, wrg: 17.1 },
  { size: 50, bhA: 177, bhB: 179, cg: 100, wgA: 90, wgB: 90, hgA: 102, hgB: 102, neg: 40, ng: 43.5, slgA: 64, slgB: 64, bg: 33, wrg: 17.4 },
  { size: 52, bhA: 180, bhB: 180, cg: 104, wgA: 94, wgB: 95, hgA: 106, hgB: 105, neg: 41, ng: 44.5, slgA: 65, slgB: 64.5, bg: 34, wrg: 17.7 },
  { size: 54, bhA: 182, bhB: 181, cg: 108, wgA: 98, wgB: 100, hgA: 110, hgB: 108, neg: 42, ng: 45.5, slgA: 66, slgB: 65, bg: 35, wrg: 18 },
  { size: 56, bhA: 184, bhB: 182, cg: 112, wgA: 104, wgB: 105, hgA: 116, hgB: 111, neg: 43, ng: 46.5, slgA: 67, slgB: 65.5, bg: 36, wrg: 18.3 },
  { size: 58, bhA: 186, bhB: 183, cg: 116, wgA: 110, wgB: 110, hgA: 120, hgB: 114, neg: 44, ng: 47.5, slgA: 68, slgB: 66, bg: 37, wrg: 18.6 },
  { size: 60, bhA: 188, bhB: 184, cg: 120, wgA: 116, wgB: 115, hgA: 124, hgB: 117, neg: 45, ng: 48.5, slgA: 69, slgB: 66.5, bg: 38, wrg: 18.9 },
  { size: 62, bhA: 190, bhB: 184, cg: 124, wgA: 122, wgB: 120, hgA: 128, hgB: 120, neg: 46, ng: 49.5, slgA: 70, slgB: 66.5, bg: 39, wrg: 19.2 },
  { size: 64, bhA: 192, bhB: 184, cg: 128, wgA: 126, wgB: 125, hgA: 132, hgB: 123, neg: 47, ng: 50.5, slgA: 71, slgB: 66.5, bg: 40, wrg: 19.5 },
];

export const sizeRow = (size: number): SizeRow => SIZE_TABLE.find((r) => r.size === size) ?? SIZE_TABLE[3];

/** فرض: وقتی جدول A ستون ندارد و کاربر کپی آگاهانه نزده */
export const assumeNeck = (size: number): number => Math.round((34 + (size - 44) * 0.55) * 10) / 10;
export const assumeWrist = (size: number): number => Math.round((15 + (size - 44) * 0.15) * 10) / 10;
export const assumeBiceps = (size: number): number => Math.round((28 + (size - 44) * 0.4) * 10) / 10;
export const shoulderFormula = (cg: number): number => Math.round((cg / 10 + 4) * 10) / 10;

export function measuresFromSize(chart: SizeChart, size: number, auxFromB: boolean): Measures {
  const r = sizeRow(size);
  const bh = chart === "A" ? r.bhA : r.bhB;
  const bwl = Math.round((bh / 4) * 100) / 100;
  const useB = chart === "B" || auxFromB;
  return {
    bh,
    cg: r.cg,
    wg: chart === "A" ? r.wgA : r.wgB,
    hg: chart === "A" ? r.hgA : r.hgB,
    neckGirth: useB ? r.neg : assumeNeck(size),
    slg: chart === "A" ? r.slgA : r.slgB,
    bwl,
    sh: shoulderFormula(r.cg),
    wrg: useB ? r.wrg : assumeWrist(size),
    bg: useB ? r.bg : assumeBiceps(size),
    shirt: Math.round((bwl + 36) * 10) / 10,
    hipDrop: 20,
    sdMeasured: null,
  };
}

export const DEFAULT_S: Settings = {
  chart: "B",
  size: 50,
  fit: "regular",
  auxFromB: false,
  placket: "separate",
  hem: "curved",
  movement: false,
  cbHip: 0,
  backNeck: 2,
  frontNeckExtra: 2,
  backDrop: 2.3,
  frontDrop: 4.2,
  standCb: 3.2,
  standCf: 2.5,
  cuffOverlap: 2.5,
  slit: 12,
  hemRaise: 4,
  pocketW: 12.5,
  pocketH: 14,
  abdDeduct: 0.75,
  buttonFirst: 6,
  placketOverlap: 1.5,
  seam: { on: false, main: 1, curve: 0.7, hem: 1.2 },
  cut: "shirt",
};

export const DEFAULT_M: Measures = measuresFromSize("B", 50, false);

export const FIT_EASE: Record<Exclude<FitId, "custom">, Partial<Eases>> = {
  slim: { halfChest: 5, waistEase: 10, hipEase: 8, bicepsEase: 6, wristEase: 2, capEase: 0.8, ahDelta: -0.7 },
  regular: { halfChest: 7.5, waistEase: 14, hipEase: 12, bicepsEase: 8, wristEase: 2.5, capEase: 0.8, ahDelta: -0.5 },
  loose: { halfChest: 9, waistEase: 18, hipEase: 16, bicepsEase: 12, wristEase: 3.5, capEase: 1, ahDelta: -0.2 },
};

export const DEFAULT_E: Eases = {
  halfChest: 7.5,
  waistEase: 14,
  hipEase: 12,
  bicepsEase: 8,
  wristEase: 2.5,
  capEase: 0.8,
  ahDelta: -0.5,
  shoulderShift: 2,
  yokeDepth: 10,
  collarWidth: 4.5,
  cuffWidth: 6,
  pleat: 2.5,
  placketWidth: 3,
  buttonGap: 9.5,
};

export function easesFor(fit: Exclude<FitId, "custom">): Eases {
  return { ...DEFAULT_E, ...FIT_EASE[fit] };
}

export const PRESETS: { id: Exclude<FitId, "custom">; label: string; note: string; e: Partial<Eases> }[] = [
  { id: "slim", label: "جذب", note: "نصف سینه ۵؛ باسن کل ۸", e: FIT_EASE.slim },
  { id: "regular", label: "معمولی", note: "نصف سینه ۷٫۵؛ باسن کل ۱۲", e: FIT_EASE.regular },
  { id: "loose", label: "آزاد", note: "نصف سینه ۹؛ باسن کل ۱۶", e: FIT_EASE.loose },
];

export type Figure = "belly" | "stocky" | "between" | "normal" | "slimWaist";
export function figureOf(cg: number, wg: number): Figure {
  const d = cg - wg;
  if (d < 0) return "belly";
  if (d <= 6) return "stocky";
  if (d < 8) return "between";
  if (d <= 10) return "normal";
  return "slimWaist";
}
export const FIGURE_FA: Record<Figure, string> = {
  belly: "شکم‌دار",
  stocky: "توپر / چهارشانه",
  between: "بین توپر و نرمال",
  normal: "نرمال",
  slimWaist: "کمر باریک‌تر از نرمال",
};

/** سند: پرش Bw و Cw در آستانهٔ ۱۱۲. جمع عرض‌ها پیوسته می‌ماند. */
export function rawSections(cg: number): { bw: number; sw: number; cw: number; sum: number; branch: "le112" | "gt112" } {
  const le = cg <= 112;
  const bw = le ? 0.2 * cg - 1 : 0.1 * cg + 10.5;
  const sw = 0.1 * cg + 2;
  const cw = le ? 0.2 * cg - 1 : cg / 2 - bw - sw;
  return { bw, sw, cw, sum: bw + sw + cw, branch: le ? "le112" : "gt112" };
}

export function easedSections(cg: number, halfEase: number): { bw: number; sw: number; cw: number; half: number } {
  const r = rawSections(cg);
  const half = cg / 2 + halfEase;
  const k = r.sum === 0 ? 1 : half / r.sum;
  const bw = r.bw * k;
  const sw = r.sw * k;
  return { bw, sw, cw: half - bw - sw, half };
}

export const fieldProps = <K>({ label, hint, min, max, optional }: Field<K>) => ({ label, hint, min, max, optional });

export const ORIGIN_FA: Record<Origin, string> = { doc: "سند", source: "منبع", assumption: "فرض" };
