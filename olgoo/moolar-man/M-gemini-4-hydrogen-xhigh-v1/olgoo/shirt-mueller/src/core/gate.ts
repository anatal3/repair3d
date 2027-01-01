/**
 * گِیت خروجی: تصمیم متمرکز دربارهٔ مجاز بودن صدور PDF و SVG.
 * هر ردیف خطای قرمز در کنترل نهایی، خروجی را می‌بندد و هشدارهای اندازه‌گیری نمایش داده می‌شوند.
 */
import type { AuditRow } from "./audit";
import { M_FIELDS, type Measures } from "./fields";

export type BodyWarn = { key: string; msg: string };

export interface Gates {
  blocked: boolean;
  blockers: string[];
  warns: string[];
  body: BodyWarn[];
  banner: string | null;
}

const LABELS = new Map(M_FIELDS.map((f) => [f.key, f.label] as const));
export const fieldLabel = (key: string): string => LABELS.get(key as never) ?? key;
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
      ? `برخی اندازه‌ها با فرمول‌های مولر اختلاف دارند یا ناسازگارند: ${body.map((w) => fieldLabel(w.key)).join("، ")}.`
      : warns.length
        ? `کنترل نهایی ${warns.length} هشدار دارد: ${warns.map((r) => r.label).join("، ")}.`
        : null;
  return {
    blocked: blockers.length > 0,
    blockers: blockers.map((r) => r.label),
    warns: warns.map((r) => r.label),
    body,
    banner,
  };
}
