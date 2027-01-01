// نقشهٔ چیدن با برگ‌های زیاد: آیا شماره‌ها از خانه بیرون می‌زنند یا روی هم می‌افتند؟ (بازسازی فرمول pdf.ts:442-476 و سنجش با textWidth)
import { makeInput } from "./common.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const OV = L.pdf.OVERLAP;
for (const [name, c, paper] of [["big", { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress" } }, { w: 148, h: 210 }], ["big", { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress" } }, { w: 210, h: 148 }], ["big", { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress" } }, "A4"], ["default", {}, { w: 148, h: 210 }], ["default", {}, "A4"]]) {
  const inp = makeInput(L, c); const plans = L.pdf.planTiles(inp.scene, inp.pieces, inp.layers, paper);
  const slot = 180 / plans.length;
  const scale = Math.min(...plans.map((p) => Math.min((slot - 8) / (p.cols * (p.w - OV) + OV), 84 / (p.rows * (p.h - OV) + OV))));
  let n = 0, out = 0, maxOut = 0, overlap = 0, minCell = [Infinity, Infinity], maxTw = 0;
  for (const p of plans) { const sx = (p.w - OV) * scale, sy = (p.h - OV) * scale, ov = OV * scale / 2; const cells = [];
    for (const t of p.tiles) { const tx = t.col * sx + (t.col ? ov : 0); const tw = (t.col + 1) * sx + (t.col < p.cols - 1 ? ov : 2 * ov) - tx; const ty = t.row * sy + (t.row ? ov : 0); const th = (t.row + 1) * sy + (t.row < p.rows - 1 ? ov : 2 * ov) - ty; minCell = [Math.min(minCell[0], tw), Math.min(minCell[1], th)];
      if (!t.page) continue; n++; const w = L.outline.textWidth(L.format.fa(t.page, 0), 4); maxTw = Math.max(maxTw, w); const left = tx + tw - 1.2 - w; if (left < tx) { out++; maxOut = Math.max(maxOut, tx - left); } cells.push({ t, left, right: tx + tw - 1.2, ty }); }
    for (const a of cells) for (const b of cells) if (a.t.row === b.t.row && b.t.col === a.t.col - 1 && a.left < b.right) overlap++; }
  console.log(name, JSON.stringify(paper), "pages", L.pdf.pageCount(plans, paper), "numbers", n, "stickOut", out, "maxOut(mm)", maxOut.toFixed(2), "overlapNeighbour", overlap, "minCell", minCell.map((v) => v.toFixed(1)).join("x"), "maxNumWidth", maxTw.toFixed(2), "numHeight≈2.8");
}
