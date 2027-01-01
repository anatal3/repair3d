export type SourceTag = "سند" | "منبع" | "فرض";

export interface FormulaDoc {
  id: string;
  name: string;
  formula: string;
  tag: SourceTag;
  ref: string;
  note?: string;
}

export type TableVersion = "A" | "B";
export type FitProfile = "slim" | "normal" | "loose";
export type FigureMode = "auto" | "normal" | "stocky" | "belly";
export type CollarStyle = "classic" | "london" | "kent" | "spread";
export type PlacketType = "standard" | "topstitched" | "concealed";

export interface SizeRowA {
  size: number;
  bh: number;
  cg: number;
  wg: number;
  hg: number;
  slg: number;
  /** دور گردن تجاری (سایز ۵۰ = ۴۰ در Fundamentals Menswear ص ۴۸؛ سایر سایزها = سایز/۲ + ۱۵) */
  neck_girth: number;
}

export interface SizeRowB {
  size: number;
  bh: number;
  cg: number;
  wg: number;
  hg: number;
  /** Neg: دور گردن پایه (سانتی‌متر) */
  neck_girth: number;
  /** Ng: دور خط یقهٔ جدول تکمیلی (سانتی‌متر) — جدا از neck_girth */
  neckline_girth: number;
  slg: number;
  /** Bg: دور بازو */
  bg: number;
  /** Wrg: دور مچ */
  wrg: number;
}

/** نسخهٔ A: Fundamentals Menswear (ص ۹ و ۴۸) — بدون ستون‌های Sd/Bw/Sw/Cw دارای آزادی پیش‌فرض */
export const SIZE_TABLE_A: SizeRowA[] = [
  { size: 44, bh: 168, cg: 88, wg: 78, hg: 90, slg: 61.0, neck_girth: 37.0 },
  { size: 46, bh: 171, cg: 92, wg: 82, hg: 94, slg: 62.0, neck_girth: 38.0 },
  { size: 48, bh: 174, cg: 96, wg: 86, hg: 98, slg: 63.0, neck_girth: 39.0 },
  { size: 50, bh: 177, cg: 100, wg: 90, hg: 102, slg: 64.0, neck_girth: 40.0 },
  { size: 52, bh: 180, cg: 104, wg: 94, hg: 106, slg: 65.0, neck_girth: 41.0 },
  { size: 54, bh: 182, cg: 108, wg: 98, hg: 110, slg: 66.0, neck_girth: 42.0 },
  { size: 56, bh: 184, cg: 112, wg: 104, hg: 116, slg: 67.0, neck_girth: 43.0 },
  { size: 58, bh: 186, cg: 116, wg: 110, hg: 120, slg: 68.0, neck_girth: 44.0 },
  { size: 60, bh: 188, cg: 120, wg: 116, hg: 124, slg: 69.0, neck_girth: 45.0 },
  { size: 62, bh: 190, cg: 124, wg: 122, hg: 128, slg: 70.0, neck_girth: 46.0 },
  { size: 64, bh: 192, cg: 128, wg: 126, hg: 132, slg: 71.0, neck_girth: 47.0 },
];

/** نسخهٔ B: جدول تکمیلی Standard Sizes for Menswear Müller (سند پیوست) */
export const SIZE_TABLE_B: SizeRowB[] = [
  { size: 44, bh: 176, cg: 88, wg: 78, hg: 90, neck_girth: 37.0, neckline_girth: 40.5, slg: 62.5, bg: 30.0, wrg: 16.5 },
  { size: 46, bh: 177, cg: 92, wg: 82, hg: 94, neck_girth: 38.0, neckline_girth: 41.5, slg: 63.0, bg: 31.0, wrg: 16.8 },
  { size: 48, bh: 178, cg: 96, wg: 86, hg: 98, neck_girth: 39.0, neckline_girth: 42.5, slg: 63.5, bg: 32.0, wrg: 17.1 },
  { size: 50, bh: 179, cg: 100, wg: 90, hg: 102, neck_girth: 40.0, neckline_girth: 43.5, slg: 64.0, bg: 33.0, wrg: 17.4 },
  { size: 52, bh: 180, cg: 104, wg: 95, hg: 105, neck_girth: 41.0, neckline_girth: 44.5, slg: 64.5, bg: 34.0, wrg: 17.7 },
  { size: 54, bh: 181, cg: 108, wg: 100, hg: 108, neck_girth: 42.0, neckline_girth: 45.5, slg: 65.0, bg: 35.0, wrg: 18.0 },
  { size: 56, bh: 182, cg: 112, wg: 105, hg: 111, neck_girth: 43.0, neckline_girth: 46.5, slg: 65.5, bg: 36.0, wrg: 18.3 },
  { size: 58, bh: 183, cg: 116, wg: 110, hg: 114, neck_girth: 44.0, neckline_girth: 47.5, slg: 66.0, bg: 37.0, wrg: 18.6 },
  { size: 60, bh: 184, cg: 120, wg: 115, hg: 117, neck_girth: 45.0, neckline_girth: 48.5, slg: 66.5, bg: 38.0, wrg: 18.9 },
  { size: 62, bh: 184, cg: 124, wg: 120, hg: 120, neck_girth: 46.0, neckline_girth: 49.5, slg: 66.5, bg: 39.0, wrg: 19.2 },
  { size: 64, bh: 184, cg: 128, wg: 125, hg: 123, neck_girth: 47.0, neckline_girth: 50.5, slg: 66.5, bg: 40.0, wrg: 19.5 },
];

export type MKey =
  | "bh"
  | "cg"
  | "wg"
  | "hg"
  | "neck_girth"
  | "slg"
  | "bg"
  | "wrg"
  | "lg"
  | "bwl_measured"
  | "sd_measured"
  | "bw_measured";

export type EKey =
  | "halfChestEase"
  | "eBw"
  | "eSw"
  | "eCw"
  | "eSd"
  | "adDeduct"
  | "eBwl"
  | "waistEase"
  | "backDartMax"
  | "hipEaseHalf"
  | "collarEase"
  | "sleeveCapDeduct"
  | "sleeveCapEase"
  | "cuffEase"
  | "cuffWidth"
  | "sleevePleatTotal"
  | "slitLen"
  | "yokeDepth"
  | "backPleat"
  | "hemCurve"
  | "bellyHemDrop"
  | "buttonTop"
  | "buttonStep";

export type Measures = {
  bh: number;
  cg: number;
  wg: number;
  hg: number;
  neck_girth: number;
  slg: number;
  bg: number;
  wrg: number;
  lg: number | null;
  bwl_measured: number | null;
  sd_measured: number | null;
  bw_measured: number | null;
};

export type Eases = Record<EKey, number>;

export interface Seam {
  on: boolean;
  main: number;
  curve: number;
  hem: number;
}

export interface Settings {
  sizeChart: TableVersion;
  tableSize: number | null;
  fit: FitProfile;
  figureMode: FigureMode;
  collarStyle: CollarStyle;
  placketType: PlacketType;
  hasPocket: boolean;
  hasBackYoke: boolean;
  cbSeam: boolean;
  conductorMode: boolean;
  enforceStrictSpecHipEase: boolean;
  seam: Seam;
}

export interface Field<K> {
  key: K;
  label: string;
  hint: string;
  min: number;
  max: number;
  optional?: boolean;
  tag?: SourceTag;
}

export const MEASURE_GROUPS: { title: string; fields: Field<MKey>[] }[] = [
  {
    title: "اندازه‌های اصلی بدن",
    fields: [
      { key: "bh", label: "قد کل (Bh)", hint: "از فرق سر تا کف پا بدون کفش", min: 145, max: 215, tag: "سند" },
      { key: "cg", label: "دور سینه (Cg)", hint: "افقی روی برجسته‌ترین بخش سینه و کتف‌ها", min: 76, max: 165, tag: "سند" },
      { key: "wg", label: "دور کمر (Wg)", hint: "در گودی کمر (یا روی شکم در اندام شکم‌دار)", min: 64, max: 165, tag: "سند" },
      { key: "hg", label: "دور باسن (Hg)", hint: "افقی روی برجسته‌ترین جای باسن", min: 78, max: 170, tag: "سند" },
      { key: "neck_girth", label: "دور گردن (neck_girth)", hint: "پای گردن (جدا از دور خط یقهٔ الگو)", min: 33, max: 54, tag: "سند" },
      { key: "slg", label: "قد آستین (Slg)", hint: "از برجستگی استخوان سرشانه تا مچ با آرنج کمی خم", min: 50, max: 78, tag: "سند" },
      { key: "bg", label: "دور بازو (Bg)", hint: "پهن‌ترین جای بازو (برای کنترل آستین)", min: 24, max: 54, tag: "سند" },
      { key: "wrg", label: "دور مچ (Wrg)", hint: "دور استخوان مچ دست", min: 14, max: 26, tag: "سند" },
    ],
  },
  {
    title: "قد دلخواه و کنترل روی بدن",
    fields: [
      { key: "lg", label: "قد پیراهن (Lg)", hint: "خالی = فرمول مولر: ½ قد − ۱۴٫۵ سانت", min: 60, max: 105, optional: true, tag: "منبع" },
      { key: "bwl_measured", label: "قد بالاتنه پشت اندازه‌شده (Bwl)", hint: "مهره پشت گردن تا کمر؛ برای مقایسه با ¼ Bh", min: 34, max: 58, optional: true, tag: "سند" },
      { key: "sd_measured", label: "عمق حلقه اندازه‌شده (Sd)", hint: "مهره پشت گردن تا لبه بالای نوار زیر بغل", min: 17, max: 35, optional: true, tag: "سند" },
      { key: "bw_measured", label: "عرض پشت اندازه‌شده (Bw)", hint: "بین اتصال دو دست به تنه روی کتف‌ها", min: 30, max: 62, optional: true, tag: "سند" },
    ],
  },
];

export const EASE_GROUPS: { title: string; fields: Field<EKey>[] }[] = [
  {
    title: "آزادی سینه و تقسیم آن (روی نصف الگو)",
    fields: [
      { key: "halfChestEase", label: "جمع آزادی نصف سینه", hint: "جذب ۴–۶ | معمولی ۶٫۵–۸٫۵ | آزاد ۹ سانت", min: 3, max: 14, tag: "سند" },
      { key: "eBw", label: "افزونهٔ عرض پشت (Bw)", hint: "پیشنهاد مولر: ~۲۳٪ از آزادی نصف سینه", min: 0, max: 6, tag: "منبع" },
      { key: "eSw", label: "افزونهٔ عرض حلقه (Sw)", hint: "پیشنهاد مولر: ~۶۴٪ از آزادی نصف سینه", min: 1, max: 10, tag: "منبع" },
      { key: "eCw", label: "افزونهٔ عرض سینه (Cw)", hint: "پیشنهاد مولر: ~۱۳٪ از آزادی نصف سینه", min: 0, max: 5, tag: "منبع" },
      { key: "eSd", label: "افزونهٔ عمق حلقه (Sd)", hint: "جذب ۱٫۵–۲ | معمولی ۲–۲٫۵ | آزاد ۳ سانت", min: 0, max: 6, tag: "منبع" },
      { key: "adDeduct", label: "کسر عمق نهایی حلقه (Ad)", hint: "Sd نهایی منهای ۰ تا ۱ سانت (۰ در شکم‌دار)", min: 0, max: 1, tag: "سند" },
      { key: "eBwl", label: "افزونهٔ قد کمر پشت", hint: "در الگوی پیراهن مولر ص ۴۸: +۱ سانت", min: 0, max: 2.5, tag: "منبع" },
    ],
  },
  {
    title: "کمر، ساسون پشت و باسن",
    fields: [
      { key: "waistEase", label: "آزادی کل دور کمر", hint: "جذب ۱۰ | معمولی ۱۴ | آزاد ۱۸ سانت", min: 4, max: 30, tag: "فرض" },
      { key: "backDartMax", label: "سقف هر ساسون کمر پشت", hint: "جذب ۲٫۵ | معمولی ۱٫۵ | آزاد ۰ سانت", min: 0, max: 3.5, tag: "فرض" },
      { key: "hipEaseHalf", label: "حداقل آزادی نصف باسن", hint: "حداقل ۴ سانت روی نصف (۸ سانت کل)؛ تناقض سند بررسی شد", min: 4, max: 14, tag: "منبع" },
      { key: "hemCurve", label: "هلال بالاآمدگی پهلوی پایین", hint: "بالابردن کنار پهلو (۴ سانت در پیراهن کلاسیک)", min: 0, max: 6, tag: "منبع" },
      { key: "bellyHemDrop", label: "افزونهٔ قد جلو (شکم‌دار)", hint: "جلوگیری از بالارفتن لبهٔ جلو روی شکم (خودکار در شکم‌دار)", min: 0, max: 4, tag: "فرض" },
    ],
  },
  {
    title: "آستین و مچ",
    fields: [
      { key: "sleeveCapDeduct", label: "کسر تاج آستین از Ac/3", hint: "۶ برای تاج تخت جذب؛ ۴–۴٫۶ تاج بلند/معمولی؛ ۵٫۵ آزاد", min: 3.5, max: 7, tag: "سند" },
      { key: "sleeveCapEase", label: "خورد تاج آستین", hint: "مجموع خورد کاپ روی حلقه (پیراهن ۰٫۳ تا ۱٫۵ سانت)", min: 0, max: 3.5, tag: "فرض" },
      { key: "cuffEase", label: "آزادی دور مچ (علاوه بر هم‌پوشانی)", hint: "در سایز ۵۰ با مچ ۱۷٫۴ و آزادی ۳٫۶ = ۲۱ + ۲ هم‌پوشانی", min: 1.5, max: 7, tag: "منبع" },
      { key: "cuffWidth", label: "پهنای مچ تمام‌شده", hint: "استاندارد مولر: ۶ تا ۷ سانت", min: 4.5, max: 9, tag: "منبع" },
      { key: "sleevePleatTotal", label: "جمع پیلی‌های سرآستین", hint: "۲ پیلی ۲ سانتی = ۴ سانت (یا ۲×۲٫۵ = ۵ سانت)", min: 0, max: 7, tag: "منبع" },
      { key: "slitLen", label: "طول چاک آستین", hint: "چاک برجی در نیمهٔ پشت آستین (استاندارد ۱۲ سانت)", min: 8, max: 15, tag: "منبع" },
    ],
  },
  {
    title: "یوک، یقه و سجاف",
    fields: [
      { key: "yokeDepth", label: "پهنای یوک پشت در CB", hint: "پس از جابه‌جایی شانه: ۷+۲ = ۹ تا ۱۰ سانت", min: 6, max: 13, tag: "سند" },
      { key: "backPleat", label: "گودی پیلی پشت زیر یوک", hint: "جذب ۰ | معمولی ۳ | آزاد ۴ سانت (پیلی جعبه وسط پشت)", min: 0, max: 6, tag: "سند" },
      { key: "collarEase", label: "آزادی یقه نسبت به دور گردن", hint: "برای بسته شدن راحت دکمهٔ یقه (۰٫۴ تا ۱٫۲ سانت)", min: 0, max: 2, tag: "فرض" },
      { key: "buttonTop", label: "فاصلهٔ دکمهٔ اول تا هلال یقه", hint: "روی خط وسط جلو (استاندارد مولر ۶ سانت)", min: 4.5, max: 8, tag: "سند" },
      { key: "buttonStep", label: "فاصلهٔ دکمه‌های متوالی", hint: "گام ثابت روی خط وسط جلو (استاندارد مولر ۹٫۵ سانت)", min: 7.5, max: 11.5, tag: "سند" },
    ],
  },
];

export const M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);
export const E_FIELDS = EASE_GROUPS.flatMap((g) => g.fields);

export function measuresFromTable(version: TableVersion, size: number): Measures {
  if (version === "B") {
    const r = SIZE_TABLE_B.find((x) => x.size === size) ?? SIZE_TABLE_B[3];
    return {
      bh: r.bh,
      cg: r.cg,
      wg: r.wg,
      hg: r.hg,
      neck_girth: r.neck_girth,
      slg: r.slg,
      bg: r.bg,
      wrg: r.wrg,
      lg: null,
      bwl_measured: null,
      sd_measured: null,
      bw_measured: null,
    };
  }
  const r = SIZE_TABLE_A.find((x) => x.size === size) ?? SIZE_TABLE_A[3];
  const bRow = SIZE_TABLE_B.find((x) => x.size === size) ?? SIZE_TABLE_B[3];
  return {
    bh: r.bh,
    cg: r.cg,
    wg: r.wg,
    hg: r.hg,
    neck_girth: r.neck_girth,
    slg: r.slg,
    // جدول A ستون دور بازو و مچ ندارد؛ مقدار پایه متناسب برای ورودی اولیه پر می‌شود و قابل ویرایش است
    bg: bRow.bg,
    wrg: bRow.wrg,
    lg: null,
    bwl_measured: null,
    sd_measured: null,
    bw_measured: null,
  };
}

export const DEFAULT_M: Measures = measuresFromTable("A", 50);

export const DEFAULT_E: Eases = {
  halfChestEase: 7.5,
  eBw: 1.7,
  eSw: 4.8,
  eCw: 1.0,
  eSd: 2.5,
  adDeduct: 1.0,
  eBwl: 1.0,
  waistEase: 14.0,
  backDartMax: 1.5,
  hipEaseHalf: 7.5,
  collarEase: 0.5,
  sleeveCapDeduct: 4.6,
  sleeveCapEase: 0.5,
  cuffEase: 3.6,
  cuffWidth: 6.5,
  sleevePleatTotal: 4.0,
  slitLen: 12.0,
  yokeDepth: 9.0,
  backPleat: 3.0,
  hemCurve: 4.0,
  bellyHemDrop: 1.2,
  buttonTop: 6.0,
  buttonStep: 9.5,
};

export const DEFAULT_S: Settings = {
  sizeChart: "A",
  tableSize: 50,
  fit: "normal",
  figureMode: "auto",
  collarStyle: "classic",
  placketType: "standard",
  hasPocket: true,
  hasBackYoke: true,
  cbSeam: false,
  conductorMode: false,
  enforceStrictSpecHipEase: false,
  seam: { on: false, main: 1.2, curve: 0.8, hem: 1.5 },
};

export const FIT_PRESETS: {
  id: FitProfile;
  label: string;
  note: string;
  e: Partial<Eases>;
}[] = [
  {
    id: "slim",
    label: "جذب (Slim Fit)",
    note: "آزادی نصف ۴–۶ سانت (کل ۸–۱۲)؛ تاج تخت جذب Ac/3−6 و ساسون پشت",
    e: {
      halfChestEase: 5.5,
      eBw: 1.25,
      eSw: 3.5,
      eCw: 0.75,
      eSd: 2.0,
      adDeduct: 1.0,
      waistEase: 10.0,
      backDartMax: 2.5,
      hipEaseHalf: 5.5,
      sleeveCapDeduct: 6.0,
      sleeveCapEase: 0.8,
      backPleat: 0,
    },
  },
  {
    id: "normal",
    label: "معمولی (Regular Fit)",
    note: "استاندارد تجاری ۶٫۵–۸٫۵ نصف (۱۳–۱۷ کل)؛ تاج Ac/3−4٫۶",
    e: {
      halfChestEase: 7.5,
      eBw: 1.7,
      eSw: 4.8,
      eCw: 1.0,
      eSd: 2.5,
      adDeduct: 1.0,
      waistEase: 14.0,
      backDartMax: 1.5,
      hipEaseHalf: 7.5,
      sleeveCapDeduct: 4.6,
      sleeveCapEase: 0.5,
      backPleat: 3.0,
    },
  },
  {
    id: "loose",
    label: "آزاد (Loose Fit)",
    note: "راحت حدود ۹ سانت نصف (۱۸ کل)؛ تاج تخت‌تر Ac/3−5٫۵ و پیلی پشت",
    e: {
      halfChestEase: 9.0,
      eBw: 2.05,
      eSw: 5.75,
      eCw: 1.2,
      eSd: 3.0,
      adDeduct: 0.5,
      waistEase: 18.0,
      backDartMax: 0,
      hipEaseHalf: 9.0,
      sleeveCapDeduct: 5.5,
      sleeveCapEase: 0.3,
      backPleat: 4.0,
    },
  },
];

export const COLLAR_SPECS: Record<
  CollarStyle,
  { label: string; standH: number; roll: number; leafH: number; pointLen: number; spreadOut: number; tag: SourceTag; ref: string }
> = {
  classic: {
    label: "کلاسیک (Classic)",
    standH: 3.0,
    roll: 1.2,
    leafH: 4.2,
    pointLen: 6.5,
    spreadOut: 1.0,
    tag: "منبع",
    ref: "Fundamentals Menswear, p. 60",
  },
  london: {
    label: "لندن (London)",
    standH: 3.0,
    roll: 1.2,
    leafH: 4.2,
    pointLen: 7.0,
    spreadOut: 0.5,
    tag: "منبع",
    ref: "Fundamentals Menswear, p. 60",
  },
  kent: {
    label: "کنت (Kent)",
    standH: 3.5,
    roll: 1.2,
    leafH: 4.8,
    pointLen: 7.5,
    spreadOut: 1.0,
    tag: "منبع",
    ref: "Fundamentals Menswear, p. 61",
  },
  spread: {
    label: "باز / کوسه (Spread)",
    standH: 2.7,
    roll: 1.2,
    leafH: 4.2,
    pointLen: 5.5,
    spreadOut: -1.5,
    tag: "منبع",
    ref: "Fundamentals Menswear, p. 61",
  },
};

export const FORMULA_DOCS: FormulaDoc[] = [
  { id: "bwl", name: "قد کمر پشت (Bwl)", formula: "1/4 × Bh (+ 1.0 cm آزادی)", tag: "سند", ref: "Fundamentals Menswear ص ۸ و ۴۸" },
  { id: "sd", name: "عمق حلقه (Sd)", formula: "1/10 × Cg + 12 cm (+ آزادی)", tag: "سند", ref: "Fundamentals Menswear ص ۸" },
  { id: "bw", name: "عرض پشت (Bw)", formula: "Cg ≤ 112: 2/10 Cg − 1 | Cg > 112: 1/10 Cg + 10.5", tag: "سند", ref: "Fundamentals Menswear ص ۸–۹ (جهش ۰٫۳ سانت در مرز ۱۱۲)" },
  { id: "sw", name: "عرض حلقه (Sw)", formula: "1/10 × Cg + 2 cm", tag: "سند", ref: "Fundamentals Menswear ص ۹" },
  { id: "cw", name: "عرض سینه (Cw)", formula: "Cg ≤ 112: 2/10 Cg − 1 | Cg > 112: 0.5 Cg − Bw − Sw", tag: "سند", ref: "Fundamentals Menswear ص ۹" },
  { id: "nw", name: "عرض گردن پشت (Nw)", formula: "1/6 × neck_girth", tag: "سند", ref: "Fundamentals Menswear ص ۴۸" },
  { id: "ad", name: "عمق نهایی حلقه (Ad)", formula: "Sd نهایی − (0 تا 1.0 cm)", tag: "سند", ref: "Fundamentals Menswear ص ۱۰ و ۴۸" },
  { id: "abw", name: "عرض شکم (Abw)", formula: "1/4 × Wg − (0.5 تا 1.0 cm)", tag: "سند", ref: "اگر Abw < Cw باشد نادیده گرفته می‌شود" },
  { id: "lg", name: "قد پیراهن (Lg)", formula: "1/2 × Bh − 14.5 cm (بازه 13 تا 15)", tag: "منبع", ref: "Fundamentals Menswear ص ۴۸ (سایز ۵۰ = ۷۴٫۰ سانت)" },
  { id: "hd", name: "کمر تا باسن (Hd)", formula: "1/10 × Bh + 4.5 cm", tag: "منبع", ref: "Fundamentals Menswear ص ۸۴ (۲۲٫۲ در قد ۱۷۷)" },
  { id: "sh_slope", name: "شیب و امتداد سرشانه", formula: "افت پشت ۲٫۰ (شکم‌دار ۲٫۳)؛ افت جلو ۴٫۰ (۴٫۲)؛ جابه‌جایی ۲٫۰ به جلو", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵ + سند ۴.۱ + Belly Figure" },
  { id: "neck_d", name: "گودی یقه پشت و جلو", formula: "پشت ۱٫۷ سانت؛ جلو Nw + 2.0 سانت (تنظیم دقیق برای تطبیق با neck_girth)", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵" },
  { id: "yoke", name: "یوک پشت", formula: "۷ سانت زیر مهره + ۲ سانت جابه‌جایی شانه = ۹٫۰ سانت (تا ۱۰ سانت)", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵ و سند ۴.۴" },
  { id: "ch", name: "ارتفاع تاج آستین (Ch)", formula: "1/3 × Ac − 6.0 (تاج تخت جذب) تا − 4.0 (جذب بلند)؛ −4.6 معمولی", tag: "سند", ref: "Fundamentals Menswear ص ۵۵ و سند ۴.۲" },
  { id: "slw", name: "عرض اریب آستین (Slw)", formula: "1/2 × Ac ± (0.3− جذب، 1.0+ معمولی، 1.4+ آزاد)", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵" },
  { id: "slhw", name: "دهانه پایین آستین (SlHw)", formula: "طول مچ + جمع پیلی‌ها (۴) + ۰٫۵ هم‌پوشانی چاک", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵" },
  { id: "tower", name: "چاک و پلاکت برجی آستین", formula: "طول چاک ۱۲؛ روکش تمام‌شده ۲٫۵ (دو برابر ۵٫۰×۱۶)؛ زیرلایه ۱٫۵ (۳٫۰×۱۴)", tag: "منبع", ref: "Fundamentals Menswear ص ۵۵" },
  { id: "placket", name: "سجاف و دکمه‌گذاری جلو", formula: "چپ پوشنده (جادکمه): ۱٫۵ + ۳×۳٫۰ | راست (دکمه): ۱٫۵ + ۲×۳٫۰؛ دکمه ۶ و گام ۹٫۵", tag: "سند", ref: "Fundamentals Menswear / Dress Shirts for Conductors" },
  { id: "collar", name: "پایه و برگردان یقه", formula: "خمش ۰٫۷، پایه ۳٫۰–۳٫۵، رول ۱٫۲، برگردان ۴٫۲–۴٫۸، بالابردن جلو ۱٫۳–۱٫۴", tag: "سند", ref: "Fundamentals Menswear ص ۶۰–۶۱ و سند ۴.۴" },
  { id: "pocket", name: "جیب سینه", formula: "فاصله از CF: ۶ سانت؛ ۱ سانت بالای خط سینه؛ عرض ۱۱٫۵ × ارتفاع ۱۱/۱۲٫۵", tag: "منبع", ref: "HAKA Schnittkonstruktionen Hemden (Safari-Hemd)" },
  { id: "belly", name: "اصلاح اندام شکم‌دار (Wg > Cg)", formula: "¼ اختلاف کمر/سینه به CF، ⅛ به درز پهلو جلو و پشت، ساسون شانه ۱٫۵ در پشت", tag: "منبع", ref: "M. Müller & Sohn Rundschau 1/2.2018 (Belly Figure)" },
  { id: "hip_ease", name: "آزادی باسن (حل تناقض)", formula: "حداقل ۴٫۰ سانت روی نصف (= ۸٫۰ سانت کل باسن)؛ در فرم معمولی/آزاد ۶–۹ سانت نصف", tag: "فرض", ref: "رفع تعارض ۸ سانت نصف در سند با نقد 1/4 Hg + 2 در werdedesigner" },
  { id: "cap_ease", name: "تطبیق خورد کاپ آستین", formula: "تنظیم عددی Slw پشت/جلو (۶۰٪ به ۴۰٪) تا طول کاپ دقیقاً برابر حلقه + خورد شود", tag: "فرض", ref: "تضمین هندسی دوخت‌پذیری آستین در همهٔ سایزهای ۴۴ تا ۶۴" },
  { id: "front_drop_belly", name: "تراز لبهٔ جلوی اندام شکم‌دار", formula: "افت جلو = min(2.5, 0.15 × delta) و هلال پهلو ۴ سانت", tag: "فرض", ref: "جلوگیری از کشیدگی لبهٔ جلو روی شکم برجسته" },
];

export const fieldProps = <K>({ label, hint, min, max, optional }: Field<K>) => ({
  label,
  hint,
  min,
  max,
  optional,
});
