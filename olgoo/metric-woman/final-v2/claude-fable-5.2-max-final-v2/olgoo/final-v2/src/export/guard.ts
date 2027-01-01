/**
 * تنها درگاه خروجی برای رابط کاربری: اول دروازهٔ کنترل نهایی، بعد ساختن فایل.
 * ExportBlocked یعنی ردیف قرمز هست؛ NothingToPrint یعنی با این قطعه‌ها و لایه‌ها چیزی برای چاپ نیست.
 */
import type { AuditRow } from "../core/audit";
import { type BodyNote, assertExportable } from "../core/gate";
import type { Layer, Piece, Scene } from "../core/scene";
import { type PdfInput, makePdf } from "./pdf";
import { type TextMode, sceneToSvg } from "./svg";

export async function exportPdf(o: PdfInput & { body?: BodyNote[] }): Promise<Uint8Array> {
  assertExportable(o.audit);
  return makePdf(o);
}
export function exportSvg(scene: Scene, audit: AuditRow[], o: { layers: Set<Layer>; pieces: Piece[]; text: TextMode; title: string }): string {
  assertExportable(audit);
  return sceneToSvg(scene, { ...o, audit });
}
/** آیا با این قطعه‌ها و لایه‌ها دست‌کم یک خط یا نقطه برای چاپ هست؟ (متنِ تنها الگو نیست) */
export const hasPrintable = (scene: Scene, pieces: Piece[], layers: Set<Layer>): boolean =>
  scene.items.some((it) => it.t !== "text" && pieces.includes(it.piece) && layers.has(it.layer));
