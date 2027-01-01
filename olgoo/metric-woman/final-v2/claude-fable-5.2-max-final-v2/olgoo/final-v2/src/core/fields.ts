export type MKey =
  | "neck" | "back" | "chest" | "bps" | "ah" | "sbp" | "bust" | "waist" | "hip" | "sh"
  | "arm" | "wrist" | "wh" | "bl" | "shirt" | "sl" | "dress" | "hb";
export type EKey = "eb" | "ew" | "eh" | "ed" | "ea" | "dw" | "ec" | "cap" | "nd" | "fd" | "sd" | "bd";

export type Measures = Record<Exclude<MKey, "hb">, number> & { hb: number | null };
export type Eases = Record<EKey, number>;

export interface Seam {
  on: boolean;
  main: number;
  curve: number;
  hem: number;
}
export type CutLen = "shirt" | "dress" | "hip" | "waist";
export interface Settings {
  fitArm: boolean;
  /** درز وسط پشت: بخشی از گشادی باسن از پهلو به وسط پشت منتقل می‌شود */
  cbSeam: boolean;
  /** بیشترین تورفتگی وسط پشت در خط کمر (سانتی‌متر) */
  cbMax: number;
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
}

export const MEASURE_GROUPS: { title: string; fields: Field<MKey>[] }[] = [
  {
    title: "دورها",
    fields: [
      { key: "bust", label: "دور سینه", hint: "برجسته‌ترین جای سینه", min: 60, max: 180 },
      { key: "waist", label: "دور کمر", hint: "باریک‌ترین جای تنه", min: 45, max: 180 },
      { key: "hip", label: "دور باسن", hint: "برجسته‌ترین جای باسن", min: 60, max: 200 },
      { key: "neck", label: "دور گردن", hint: "پای گردن", min: 28, max: 60 },
      { key: "ah", label: "دور حلقه آستین", hint: "دور کامل حلقه؛ با «تطبیق حلقه» گودی از آن حساب می‌شود", min: 28, max: 80 },
      { key: "arm", label: "دور بازو", hint: "پهن‌ترین جای بازو", min: 18, max: 65 },
      { key: "wrist", label: "دور مچ", hint: "روی استخوان مچ", min: 11, max: 32 },
      { key: "hb", label: "دور بالاسینه", hint: "زیر بغل، بالای سینه؛ اگر پر شود مبنای گودی حلقه و پنس سینه است", min: 58, max: 170, optional: true },
    ],
  },
  {
    title: "پهناها",
    fields: [
      { key: "back", label: "پهنای پشت", hint: "حلقه تا حلقه، میانهٔ ارتفاع حلقه", min: 24, max: 60 },
      { key: "chest", label: "کارور جلو", hint: "حلقه تا حلقه در جلو، بالای سینه", min: 22, max: 58 },
      { key: "bps", label: "فاصله سینه", hint: "نوک تا نوک سینه", min: 12, max: 36 },
      { key: "sh", label: "سرشانه", hint: "از کنار گردن تا سر بازو، روی درز", min: 8, max: 20 },
    ],
  },
  {
    title: "قدها",
    fields: [
      { key: "bl", label: "قد بالاتنه", hint: "از کنار گردن روی سرشانه، عمودی تا خط کمر", min: 30, max: 60 },
      { key: "sbp", label: "سرشانه تا نوک سینه", hint: "از کنار گردن روی سرشانه، مستقیم تا نوک سینه", min: 18, max: 48 },
      { key: "wh", label: "کمر تا باسن", hint: "فاصلهٔ عمودی خط کمر تا خط باسن", min: 12, max: 36 },
      { key: "dress", label: "قد لباس", hint: "از کنار گردن روی سرشانه، عمودی تا لبه", min: 40, max: 160 },
      { key: "shirt", label: "قد شومیز", hint: "از کنار گردن روی سرشانه، عمودی تا لبه", min: 40, max: 160 },
      { key: "sl", label: "قد آستین", hint: "از سرشانه (نوک کاپ) تا لبهٔ آستین", min: 20, max: 80 },
    ],
  },
];

export const EASE_GROUPS: { title: string; fields: Field<EKey>[] }[] = [
  {
    title: "آزادی دورها",
    fields: [
      { key: "eb", label: "آزادی سینه", hint: "به کل دور سینه اضافه می‌شود", min: 0, max: 40 },
      { key: "ew", label: "آزادی کمر", hint: "به کل دور کمر اضافه می‌شود", min: 0, max: 60 },
      { key: "eh", label: "آزادی باسن", hint: "به کل دور باسن اضافه می‌شود", min: 0, max: 50 },
      { key: "ea", label: "آزادی بازو", hint: "به دور بازو اضافه می‌شود", min: 0, max: 25 },
      { key: "ec", label: "آزادی مچ", hint: "به دور مچ اضافه می‌شود", min: 0, max: 25 },
    ],
  },
  {
    title: "حلقه و آستین",
    fields: [
      { key: "ed", label: "گودی اضافهٔ حلقه", hint: "به «سینه ÷ ۵» اضافه می‌شود (با بالاسینه: «بالاسینه + ۵» ÷ ۵)", min: -3, max: 14 },
      { key: "cap", label: "خورد آستین", hint: "بلندتر بودن کاپ از حلقه؛ ۶۰٪ پشت و ۴۰٪ جلو", min: 0, max: 6 },
    ],
  },
  {
    title: "پنس و یقه",
    fields: [
      { key: "dw", label: "اختلاف پنس کمر", hint: "پنس پشت منهای پنس جلو", min: -4, max: 6 },
      { key: "sd", label: "پنس سرشانهٔ پشت", hint: "دهانهٔ پنس روی سرشانهٔ پشت", min: 0, max: 3 },
      { key: "bd", label: "اصلاح پنس سینه", hint: "کم یا زیاد کردن دهانهٔ جدول", min: -4, max: 8 },
      { key: "nd", label: "گودی یقهٔ پشت", hint: "از خط پای گردن", min: 0.5, max: 6 },
      { key: "fd", label: "گودی اضافهٔ یقهٔ جلو", hint: "به «گردن ÷ ۵ − ۰٫۵» اضافه می‌شود", min: -2, max: 12 },
    ],
  },
];

export const M_FIELDS = MEASURE_GROUPS.flatMap((g) => g.fields);
export const E_FIELDS = EASE_GROUPS.flatMap((g) => g.fields);

export const DEFAULT_M: Measures = {
  neck: 41, back: 39, chest: 36, bps: 23, ah: 49, sbp: 32, bust: 105, waist: 85, hip: 123, sh: 14,
  arm: 37, wrist: 19, wh: 27, bl: 44, shirt: 73, sl: 60, dress: 70, hb: null,
};
export const DEFAULT_E: Eases = {
  eb: 10, ew: 6, eh: 8, ed: 2.5, ea: 5, dw: 1, ec: 5, cap: 2, nd: 2, fd: 0, sd: 1.5, bd: 0,
};
export const DEFAULT_S: Settings = {
  fitArm: false,
  cbSeam: false,
  cbMax: 2,
  seam: { on: false, main: 1.5, curve: 1, hem: 3 },
  cut: "shirt",
};

export const PRESETS: { id: string; label: string; note: string; e: Partial<Eases> }[] = [
  { id: "block", label: "مادر", note: "پایهٔ همهٔ مدل‌ها", e: { ...DEFAULT_E } },
  { id: "fitted", label: "جذب", note: "مجلسی و پیراهن تن‌خور", e: { eb: 6, ew: 4, eh: 6, ed: 2, ea: 4, ec: 4, cap: 2.5 } },
  { id: "shirt", label: "شومیز", note: "راحت و روزمره", e: { eb: 12, ew: 12, eh: 8, ed: 2.5, ea: 6, ec: 6, cap: 1.5 } },
  { id: "coat", label: "مانتو", note: "روی لباس دیگر", e: { eb: 16, ew: 16, eh: 12, ed: 3, ea: 8, ec: 8, cap: 2.5 } },
];

/** ویژگی‌های نمایشی یک فیلد، بدون key که در React معنای دیگری دارد */
export const fieldProps = <K>({ label, hint, min, max, optional }: Field<K>) => ({ label, hint, min, max, optional });
