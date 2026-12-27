const FA = "۰۱۲۳۴۵۶۷۸۹";
const LRM = "\u200E";

export const faDigits = (s: string | number): string => String(s).replace(/[0-9]/g, (d) => FA[+d]);

/** تنها جایی که عدد گرد می‌شود: نمایش */
export function fa(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "—";
  const r = Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n;
  const s = faDigits(Math.abs(r).toFixed(digits)).replace(".", "٫");
  return r < 0 ? `${LRM}−${s}` : s;
}
/** عدد ورودی بدون صفر اضافه: ۴۱ یا ۲٫۵ */
export function faRaw(n: number): string {
  const s = faDigits(String(Math.abs(n))).replace(".", "٫");
  return n < 0 ? `${LRM}−${s}` : s;
}
export const faSigned = (n: number, digits = 1): string => {
  const s = fa(n, digits);
  return n > 0 && !/^[۰٫]+$/.test(s) ? `${LRM}+${s}` : s;
};

/** ورودی آزاد: رقم فارسی/عربی/لاتین، ممیز . , ٫ / و منهای یونیکد */
export function parseNum(raw: string): number | null {
  const s = raw
    .replace(/[\u200E\u200F\s]/g, "")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[−–]/g, "-")
    .replace(/[,٫،/]/g, ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const dateFmt = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" });
export const faDate = (ts: number): string => {
  try {
    return dateFmt.format(ts).replace(/[\u200E\u200F]/g, "");
  } catch {
    return "";
  }
};
