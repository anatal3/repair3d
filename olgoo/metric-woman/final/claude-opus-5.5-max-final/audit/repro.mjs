// بازتولید ادعاهای چاپ و صحنه روی هر باندل
const L = await import(process.env.LIB);
const { makeInput } = await import("./common.mjs");
const { readPdf, interpret } = await import("./pdfread.mjs");
const LONG = "الگوی پیراهن مجلسی آستین‌بلند با یقهٔ ایستاده و پنس سرشانه برای آزمون نام بسیار بلند در سربرگ".slice(0, 80);
// ۱) نام بلند: کمترین x جوهر متن روی برگ‌های خلاصه (mm از لبهٔ چپ)
for (const paper of ["A4", { w: 148, h: 210 }]) {
  const inp = makeInput(L, { title: LONG, client: LONG }); const bytes = await L.pdf.makePdf({ ...inp, paper });
  const doc = readPdf(bytes); let minX = Infinity;
  doc.pages.slice(0, L.pdf.summaryPages(paper)).forEach((p) => { for (const s of interpret(p, doc)) for (const q of s.pts ?? []) minX = Math.min(minX, q[0]); });
  console.log("longname", JSON.stringify(paper), "min ink x on summary pages (mm):", minX.toFixed(2));
}
// ۲) نقشهٔ چیدن: شمارهٔ برگ پهن‌تر از خانه
{ const inp = makeInput(L, { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress", seam: { on: true } } });
  const paper = { w: 148, h: 210 }; const plans = L.pdf.planTiles(inp.scene, inp.pieces, inp.layers, paper);
  console.log("map pages:", L.pdf.pageCount(plans, paper)); }
// ۳) خط راه‌پارچه پایین‌تر از لبهٔ برش و ۴) برچسب قد گردشده
let seed = 3; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
let over = 0, worst = 0, n = 0;
for (let i = 0; i < 400; i++) { const k = 0.85 + 0.3 * rnd(); const M = { bust: +(105 * k).toFixed(1), waist: +(85 * k).toFixed(1), hip: +(123 * k).toFixed(1), bl: +(38 + 8 * rnd()).toFixed(1) };
  const inp = makeInput(L, { M, S: { cut: "waist" } }); n++;
  for (const it of inp.scene.items) if (it.stroke === "grain" && it.t === "path" && it.piece !== "sleeve") { const y = Math.max(...it.segs.flatMap((s) => [s.a.y, s.b.y])) / 10; if (y > inp.draft.cutY + 1e-9) { over++; worst = Math.max(worst, y - inp.draft.cutY); } } }
console.log(`grain below cut edge (cut=waist): ${over} lines in ${n} bodies, worst ${worst.toFixed(2)} cm`);
const lab = makeInput(L, { M: { shirt: 72.5, dress: 101.5 } }).scene.items.filter((it) => it.t === "text" && /قد (شومیز|لباس)/.test(it.text)).map((it) => it.text);
console.log("length labels for shirt 72.5 / dress 101.5:", [...new Set(lab)].join(" | "));
// ۵) نقشهٔ چیدن: شمارهٔ برگ (قلم ۴، راست‌چین در tx+tw−1.2) از خانهٔ خودش بیرون می‌زند؟ (ریاضی همان pdf.ts)
{ const { textWidth } = L.outline;
  for (const paper of [{ w: 148, h: 210 }, "A4"]) {
  const inp = makeInput(L, { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress", seam: { on: true } } });
  const plans = L.pdf.planTiles(inp.scene, inp.pieces, inp.layers, paper); const slot = 180 / plans.length;
  const scale = Math.min(...plans.map((p) => Math.min((slot - 8) / (p.cols * (p.w - 15) + 15), 84 / (p.rows * (p.h - 15) + 15))));
  let out = 0, tiles = 0;
  for (const p of plans) { const sx = (p.w - 15) * scale, sy = (p.h - 15) * scale, ov = 15 * scale / 2;
    for (const t of p.tiles) { if (!t.page) continue; tiles++; const tw = sx, th = sy;
      const w = textWidth(L.format.fa(t.page, 0), 4); if (w > tw - 1.2 || 4.6 > th) out++; } }
  console.log("map numbers wider/taller than their cell:", JSON.stringify(paper), out, "of", tiles, "scale", scale.toFixed(4)); } }
