/** Recompute immediately before exporting; stale UI reports and altered scene items are rejected. */
import type { Draft } from "../core/draft";
import { type Scene, buildScene } from "../core/scene";
import { type AuditReport, auditDraft, assertExportable } from "../core/audit";
import { allCutLines } from "../core/seam";
export function guardExport(draft: Draft, scene: Scene, supplied: AuditReport): AuditReport {
  assertExportable(supplied);
  const cuts = allCutLines(draft.pieces, draft.project), current = auditDraft(draft, cuts);
  assertExportable(current);
  const expected = buildScene(draft, cuts);
  if (JSON.stringify(expected.local) !== JSON.stringify(scene.local) || JSON.stringify(expected.placed) !== JSON.stringify(scene.placed)) throw new Error("صحنهٔ خروجی با هندسهٔ ممیزی‌شده یکسان نیست؛ دوباره الگو را بسازید.");
  return current;
}
