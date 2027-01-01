import { auditDraft, canExport } from "../core/audit";
import type { Draft } from "../core/types";
export function assertExportable(
  d: Draft,
  ids: string[],
  acknowledged: boolean,
) {
  if (!acknowledged)
    throw new Error(
      "پیش از خروجی، محدودیت فرض‌ها و لزوم دوخت متقال را تأیید کنید.",
    );
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !d.pieces.some((p) => p.id === id))
  )
    throw new Error("انتخاب قطعات خروجی معتبر نیست.");
  const rows = auditDraft(d);
  if (!canExport(rows))
    throw new Error(
      "خروجی متوقف شد: " +
        rows
          .filter((r) => r.status === "fail")
          .map((r) => r.label)
          .join("، "),
    );
  return rows;
}
