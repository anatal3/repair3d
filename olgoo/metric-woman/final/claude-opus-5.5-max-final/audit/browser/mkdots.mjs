// تولید PDF واقعی برنامه و PDF کمینه با همان عملگرهای نقطه
import fs from "fs"; import zlib from "zlib";
const L = await import(process.env.LIB);
const { makeInput } = await import("/home/user/sandbox/audit/common.mjs");
const inp = makeInput(L, {}); inp.layers = new Set(["points"]); // فقط نقطه‌ها
const bytes = await L.pdf.makePdf({ ...inp, paper: "A4" });
fs.writeFileSync(process.env.OUT, bytes);
// نمونهٔ عملگر نقطه از جریان‌های محتوا
const s = Buffer.from(bytes).toString("latin1"); let ex = null, count = 0;
for (const m of s.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) { let t; try { t = zlib.inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"); } catch { t = m[1]; }
  for (const d of t.matchAll(/(-?[\d.]+) (-?[\d.]+) m \1 \2 l S/g)) { count++; if (!ex) ex = t.slice(Math.max(0, d.index - 120), d.index + d[0].length); } }
console.log(process.env.OUT, "zero-length strokes:", count, "\nsample ops:", ex);
