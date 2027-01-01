import { buildDraft } from "./lib/core/draft.js";
import { buildScene } from "./lib/core/scene.js";
import { auditDraft } from "./lib/core/audit.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S } from "./lib/core/fields.js";
import { planTiles } from "./lib/export/pdf.js";
import { writeFileSync } from "node:fs";
const d = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S);
const scene = buildScene(d);
const layers = new Set(["outline","guide","points","darts","grain","waist","dress","shirt","formula","seam"]);
const plans = planTiles(scene, ["back","front","sleeve"], layers, "A4");
const MARGIN = 10, OVERLAP = 15;
const out = {};
for (const p of plans) {
  const sx = p.w - OVERLAP, sy = p.h - OVERLAP;
  const dots = scene.items.filter((it) => it.t === "dot" && it.piece === p.piece && layers.has(it.layer));
  for (const t of p.tiles) {
    if (!t.page) continue;
    const tx = p.ox + t.col * sx, ty = p.oy + t.row * sy;
    const list = dots.map((it) => ({ x: MARGIN - tx + it.p.x, y: MARGIN - ty + it.p.y })).filter((q) => q.x >= 0 && q.x <= p.pw && q.y >= 0 && q.y <= p.ph);
    if (list.length) out[t.page] = list;
  }
}
writeFileSync("audit/dotmap.json", JSON.stringify(out));
console.log("برگ‌های دارای نقطه:", Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(" "));
