/**
 * گِیت خروجی: تصمیم این‌که آیا PDF و SVG می‌شود گرفت، یک‌جا و قابل آزمون.
 * ردیف سرخِ کنترل نهایی خروجی را می‌بندد و هشدار اندازه‌های بدن (checkBody) در پنجرهٔ خروجی دیده می‌شود.
 */
import type { AuditRow } from "./audit";
import { M_FIELDS, type Measures } from "./fields";

export type BodyWarn = { key: string; msg: string };

export interface Gates {
  /** خروجی گرفته نمی‌شود */
  blocked: boolean;
  /** برچسب ردیف‌های سرخ */
  blockers: string[];
  /** برچسب هشدارهای کنترل نهایی */
  warns: string[];
  /** ناسازگاری اندازه‌های بدن */
  body: BodyWarn[];
  /** جملهٔ بالای پنجره؛ null یعنی چیزی برای گفتن نیست */
  banner: string | null;
}

const LABELS = new Map(M_FIELDS.map((f) => [f.key, f.label] as const));

/** برچسب فارسی فیلد اندازه؛ از همان جدول پنجرهٔ ورودی می‌آید تا نام‌ها یکی باشند */
export const fieldLabel = (key: string): string => LABELS.get(key as never) ?? key;

/** اندازهٔ فعلی آن فیلد، برای نشان دادن عدد کنار برچسب */
export const fieldValue = (key: string, M: Measures): string => {
  const v = (M as unknown as Record<string, number | null>)[key];
  return v === undefined || v === null ? "" : String(v);
};

export function exportGates(audit: AuditRow[], body: BodyWarn[]): Gates {
  const blockers = audit.filter((r) => r.level === "bad");
  const warns = audit.filter((r) => r.level === "warn");
  const banner = blockers.length
    ? `این الگو خطا دارد و نباید بریده شود: ${blockers.map((r) => r.label).join("، ")}.`
    : body.length
      ? `این اندازه‌ها با هم نمی‌خوانند؛ لطفاً دوباره اندازه بگیر: ${body.map((w) => fieldLabel(w.key)).join("، ")}.`
      : warns.length
        ? `کنترل نهایی ${warns.length} هشدار دارد: ${warns.map((r) => r.label).join("، ")}.`
        : null;
  return { blocked: blockers.length > 0, blockers: blockers.map((r) => r.label), warns: warns.map((r) => r.label), body, banner };
}
