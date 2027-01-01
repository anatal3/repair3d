import { type Scene, type SceneItem, type Layer, PRINT_LAYERS, STYLES, svgPath } from "../core/scene";
import type { Draft } from "../core/draft";
import type { AuditReport } from "../core/audit";
import { guardExport } from "./guard";
import { shape } from "./outline";
export const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function itemSvg(item: SceneItem): string {
  const style = STYLES[item.layer];
  if (item.kind === "path") return `<path data-layer="${item.layer}" d="${svgPath(item.segs, item.closed)}" fill="none" stroke="${style.color}" stroke-width="${style.width}"${style.dash ? ` stroke-dasharray="${style.dash}"` : ""}/>`;
  const s = shape(item.text), scale = item.size / 1000, start = item.align === "l" ? 0 : item.align === "r" ? -s.w : -s.w / 2;
  return `<g aria-label="${xml(item.text)}" fill="${style.color}" transform="translate(${item.p.x} ${item.p.y}) scale(${scale})">${s.glyphs.map(g => `<path transform="translate(${g.x + start} 0)" d="${g.d}"/>`).join("")}</g>`;
}
export function exportSvg(draft: Draft, scene: Scene, audit: AuditReport, selected: string[], layers: Layer[] = PRINT_LAYERS): string {
  guardExport(draft, scene, audit);
  if (!layers.includes("net") || !layers.includes("marks") || (draft.project.seamEnabled && !layers.includes("seam"))) throw new Error("لایه‌های اجباری خط دوخت، نشانه‌ها و خط برش را نمی‌توان از خروجی حذف کرد");
  if (!selected.length || selected.some(id => !scene.local[id])) throw new Error("حداقل یک قطعهٔ معتبر انتخاب کنید");
  const set = new Set(layers), { box: b } = scene, x = b.x0 - 3, y = b.y0 - 3, w = b.x1 - x + 3, h = b.y1 - y + 21;
  const items = scene.placed.filter(p => selected.includes(p.piece.id)).flatMap(p => p.items).filter(it => set.has(it.layer));
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${w * 10}mm" height="${h * 10}mm" viewBox="${x} ${y} ${w} ${h}" lang="fa"><title>${xml(draft.project.name)} · 1:1</title><metadata>${xml(JSON.stringify({ project: draft.project, selected, scale: "1cm=10mm", limitations: audit.rows.filter(r => r.level === "warn").map(r => r.note) }))}</metadata><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white"/>${items.map(itemSvg).join("")}<rect id="calibration-100mm" x="${x + 4}" y="${b.y1 + 5}" width="10" height="10" fill="none" stroke="#294c4d" stroke-width="0.035"/><text x="${x + 4}" y="${b.y1 + 17}" font-family="sans-serif" font-size="0.45">100 × 100 mm · Print 100% · Toile required</text></svg>`;
}
