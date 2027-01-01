// Tape graduations: present only on true-size (>= A4) summary pages. usage: node t7_tape.mjs <bundle>
import { load, make, parsePdf, run } from "./lib.mjs";
const T = await load(process.argv[2] ?? "final");
for (const paper of ["A4", "A3", { w: 210, h: 297 }, { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 300, h: 200 }, { w: 182, h: 257 }]) {
  const pdf = parsePdf((await make(T, { paper })).bytes); const out = [];
  pdf.pages.forEach((pg, i) => { if (pg.form) return; const r = run(pdf, pg); const tape = r.prims.find((p) => p.op === "f" && p.col === "1 0.796 0.18"); if (!tape) return out.push(`p${i + 1}: no tape`);
    const xs = tape.segs.flatMap((s) => [s.a.x, s.b.x]), ys = tape.segs.flatMap((s) => [s.a.y, s.b.y]); const y0 = Math.min(...ys), w = Math.max(...xs) - Math.min(...xs);
    const ticks = r.prims.filter((p) => p.op === "S" && p.segs.length === 1 && Math.abs(p.segs[0].a.x - p.segs[0].b.x) < 1e-9 && Math.abs(Math.min(p.segs[0].a.y, p.segs[0].b.y) - y0) < 1e-6).length;
    out.push(`p${i + 1}: tape ${w.toFixed(2)} mm, ticks ${ticks}`); });
  console.log("TAPE", JSON.stringify(paper), "|", out.join(" ; "));
}
