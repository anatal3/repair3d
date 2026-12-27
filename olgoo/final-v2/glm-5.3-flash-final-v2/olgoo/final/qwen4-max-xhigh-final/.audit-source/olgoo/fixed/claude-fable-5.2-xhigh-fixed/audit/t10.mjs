// (الف) همهٔ محتوای برگ‌های خلاصه داخل برگ است؟  (ب) مسیر بدون CompressionStream
import { makeInput, measurePdf } from "./common.mjs";
import { readPdf, interpret } from "./pdfread.mjs";
const LONG = "الگوی پیراهن مجلسی آستین‌بلند با یقهٔ ایستاده و پنس سرشانه برای آزمون نام بسیار بلند در سربرگ".slice(0, 80);
const PAPERS = ["A4", "A3", { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 148, h: 220 }, { w: 160, h: 215 }, { w: 182, h: 257 }, { w: 215.9, h: 279.4 }, { w: 300, h: 200 }, { w: 209, h: 296 }, { w: 250, h: 280 }, { w: 210, h: 274 }, { w: 400, h: 150 }, { w: 1000, h: 148 }, { w: 148, h: 1000 }, { w: 420, h: 594 }];
for (const [tag, path] of [["new-v2", "./lib-new-v2.mjs"], ["final", "./lib-final.mjs"]]) {
  const L = await import(path); let worst = { left: Infinity, right: Infinity, top: Infinity, bottom: Infinity }; const out = [];
  for (const c of [{}, { title: LONG, client: LONG }, { S: { seam: { on: true }, cbSeam: true }, M: { hb: 96 } }]) for (const paper of PAPERS) {
    const inp = makeInput(L, c); const pdf = readPdf(await L.pdf.makePdf({ ...inp, paper })); const sum = L.pdf.summaryPages(paper);
    for (let i = 0; i < sum; i++) { const p = pdf.pages[i]; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const s of interpret(p)) for (const q of s.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const m = { left: x0, right: p.wMm - x1, top: y0, bottom: p.hMm - y1 }; for (const k in m) worst[k] = Math.min(worst[k], m[k]);
      if (Math.min(m.left, m.right, m.top, m.bottom) < 0) out.push(`${c.title ? "نام‌بلند" : "عادی"} ${typeof paper === "string" ? paper : paper.w + "x" + paper.h} برگ ${i + 1}: ${Object.entries(m).filter(([, v]) => v < 0).map(([k, v]) => k + " " + v.toFixed(1)).join(", ")}`); }
  }
  console.log(`[${tag}] کمترین فاصلهٔ محتوای برگ‌های خلاصه از لبه (mm):`, JSON.stringify(Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, +v.toFixed(2)]))), "| برگِ بیرون‌زده:", out.length); out.slice(0, 6).forEach((o) => console.log("    ", o));
}
const L = await import("./lib-final.mjs"); const inp = makeInput(L, { S: { seam: { on: true } } }); const paper = { w: 148, h: 210 };
const a = await L.pdf.makePdf({ ...inp, paper }); const CS = globalThis.CompressionStream; delete globalThis.CompressionStream; const b = await L.pdf.makePdf({ ...inp, paper }); globalThis.CompressionStream = CS;
const pa = readPdf(a).pages, pb = readPdf(b).pages; const r = measurePdf(L, b, inp, paper, { ink: true });
console.log(`بدون CompressionStream: ${b.length} بایت در برابر ${a.length}؛ محتوای برگ‌ها یکسان: ${pa.length === pb.length && pa.every((p, i) => p.content === pb[i].content && (p.form?.content ?? "") === (pb[i].form?.content ?? ""))}؛ sizeErr ${r.sizeErr.toExponential(1)} lost ${r.lost} inkLost ${r.inkLost ?? 0} asm ${r.assembleErr.toExponential(1)}`);
