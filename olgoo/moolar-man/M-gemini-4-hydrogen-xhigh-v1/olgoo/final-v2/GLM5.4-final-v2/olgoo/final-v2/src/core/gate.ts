/**
 * دروازهٔ خروجی: یک جای واحد برای «آیا این الگو PDF و SVG می‌گیرد یا نه، و چرا».
 * پنجرهٔ خروجی و آزمون‌ها هر دو از همین تابع استفاده می‌کنند تا قاعده‌ها در UI پخش نشوند.
 */
import type { AuditRow } from "./audit";
import { PIECE_FA, type Layer, type Piece, type Scene } from "./scene";

export interface BodyCheck {
  key: string;
  msg: string;
}
export interface GateInput {
  audit: AuditRow[];
  body: BodyCheck[];
  pieces: Piece[];
  layers: Set<Layer>;
  scene: Scene;
}
export interface Gate {
  /** خروجی گرفته نمی‌شود */
  blocked: boolean;
  /** مشکلات انتخاب (نه خود الگو) به زبان کاربر */
  problems: string[];
  bad: AuditRow[];
  warn: AuditRow[];
  body: BodyCheck[];
  /** قطعه‌های انتخاب‌شده‌ای که با لایه‌های فعلی هیچ خط قابل چاپی ندارند */
  empty: Piece[];
}

export const printableCount = (scene: Scene, piece: Piece, layers: Set<Layer>): number =>
  scene.items.reduce((n, it) => n + (it.piece === piece && layers.has(it.layer) ? 1 : 0), 0);

/** ردیف قرمز در کنترل نهایی، یا انتخابی که فایل سالم نمی‌دهد، خروجی را قفل می‌کند */
export function exportGate(o: GateInput): Gate {
  const bad = o.audit.filter((r) => r.level === "bad");
  const warn = o.audit.filter((r) => r.level === "warn");
  const empty = o.pieces.filter((p) => printableCount(o.scene, p, o.layers) === 0);
  const problems: string[] = [];
  if (!o.pieces.length) problems.push("هیچ قطعه‌ای برای خروجی انتخاب نشده است.");
  else if (empty.length === o.pieces.length) problems.push("هیچ لایه‌ای برای چاپ انتخاب نشده است. از منوی «لایه‌ها» دست‌کم یکی را روشن کن.");
  else if (empty.length)
    problems.push(
      `برای ${empty.map((p) => PIECE_FA[p]).join(" و ")} هیچ خطی برای چاپ انتخاب نشده است. لایهٔ «خط الگو» یا راهنما را روشن کن، یا این قطعه را از خروجی بردار.`,
    );
  return { blocked: bad.length > 0 || problems.length > 0, problems, bad, warn, body: o.body, empty };
}
