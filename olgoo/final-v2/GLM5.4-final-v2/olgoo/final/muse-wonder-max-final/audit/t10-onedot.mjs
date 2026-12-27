import { buildDraft } from "./lib/core/draft.js";
import { buildScene } from "./lib/core/scene.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S } from "./lib/core/fields.js";
import { planTiles } from "./lib/export/pdf.js";
const d = buildDraft(DEFAULT_M, DEFAULT_E, DEFAULT_S);
const scene = buildScene(d);
const layers = new Set(["outline","guide","points","darts","grain","waist","dress","shirt","formula","seam"]);
const plans = planTiles(scene, ["back","front","sleeve"], layers, "A4");
const MARGIN = 10, OVERLAP = 15;
for (const p of plans) {
  const sx = p.w - OVERLAP, sy = p.h - OVERLAP;
  console.log(`قطعه ${p.piece}: کادر mm x[${p.box.x0.toFixed(1)},${p.box.x1.toFixed(1)}] y[${p.box.y0.toFixed(1)},${p.box.y1.toFixed(1)}] ox=${p.ox.toFixed(1)} oy=${p.oy.toFixed(1)} شبکه ${p.cols}×${p.rows} برگ ${p.pw}×${p.ph} ناحیه ${p.w}×${p.h}`);
  const dots = scene.items.filter((it) => it.t === "dot" && it.piece === p.piece);
  for (const t of p.tiles) {
    if (!t.page) continue;
    const tx = p.ox + t.col * sx, ty = p.oy + t.row * sy;
    for (const it of dots) {
      const qx = MARGIN - tx + it.p.x, qy = MARGIN - ty + it.p.y;
      // داخل مستطیل برش برگ؟ (MARGIN..MARGIN+w , MARGIN..MARGIN+h)
      const inClip = qx >= MARGIN && qx <= MARGIN + p.w && qy >= MARGIN && qy <= MARGIN + p.h;
      if (qx >= 0 && qx <= p.pw && qy >= 0 && qy <= p.ph && !inClip) console.log(`  !! برگ ${t.page} (${p.piece}): نقطه در (${qx.toFixed(1)}, ${qy.toFixed(1)}) روی برگ هست ولی بیرون ناحیهٔ برش`);
    }
  }
}
