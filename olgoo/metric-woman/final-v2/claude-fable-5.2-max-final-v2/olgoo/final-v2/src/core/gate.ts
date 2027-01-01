/**
 * دروازهٔ خروجی: یک ردیف قرمز در کنترل نهایی یعنی الگو نباید بریده شود، پس نه PDF ساخته می‌شود نه SVG.
 * این قاعده هم در پنجرهٔ خروجی (دکمه‌ها) و هم درون خودِ سازنده‌های فایل اجرا می‌شود تا هیچ مسیری از آن رد نشود.
 */
import type { AuditRow } from "./audit";

export interface BodyNote {
  key: string;
  msg: string;
}
export interface Gate {
  blocked: boolean;
  /** ردیف‌های قرمز: خروجی را می‌بندند */
  blockers: AuditRow[];
  /** ردیف‌های زرد: خروجی باز است ولی باید دیده شوند */
  warns: AuditRow[];
  /** ناسازگاری اندازه‌های بدن (checkBody) */
  body: BodyNote[];
}
export function exportGate(audit: AuditRow[], body: BodyNote[] = []): Gate {
  const blockers = audit.filter((r) => r.level === "bad");
  return { blocked: blockers.length > 0, blockers, warns: audit.filter((r) => r.level === "warn"), body };
}

export class ExportBlocked extends Error {
  rows: AuditRow[];
  constructor(rows: AuditRow[]) {
    super(`این الگو خطا دارد و خروجی گرفته نمی‌شود: ${rows.map((r) => r.label).join("، ")}.`);
    this.name = "ExportBlocked";
    this.rows = rows;
  }
}
export function assertExportable(audit: AuditRow[]): void {
  const bad = audit.filter((r) => r.level === "bad");
  if (bad.length) throw new ExportBlocked(bad);
}

export const NOTHING_TO_PRINT = "هیچ خط قابل چاپی انتخاب نشده است. دست‌کم یک قطعه و یک لایهٔ دارای خط را انتخاب کن.";
export class NothingToPrint extends RangeError {
  constructor() {
    super(NOTHING_TO_PRINT);
    this.name = "NothingToPrint";
  }
}
