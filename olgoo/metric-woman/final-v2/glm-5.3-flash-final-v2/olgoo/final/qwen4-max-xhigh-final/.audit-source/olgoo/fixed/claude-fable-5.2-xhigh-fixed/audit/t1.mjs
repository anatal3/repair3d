// آزمون چاپ: (الف) یکسانی بایت‌به‌بایت A4/A3 با old-v1، (ب) اندازهٔ برگ، مقیاس، مربع، خط‌کش، چیدن
import crypto from "node:crypto";
import { makeInput, measurePdf, PLAIN_LAYERS } from "./common.mjs";
const OLD = await import(process.env.OLD ?? "./lib-old-v1.mjs");
const NEW = await import(process.env.NEW ?? "./lib-new-v2.mjs");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex").slice(0, 12);
const CASES = {
  default: {},
  seam: { S: { seam: { on: true } } },
  "seam+cb+fit": { S: { seam: { on: true }, cbSeam: true, fitArm: true } },
  dress: { S: { cut: "dress" }, M: { dress: 110 } },
  waistcut: { S: { cut: "waist", seam: { on: true } } },
  plain: { layers: PLAIN_LAYERS },
  small: { M: { bust: 84, waist: 66, hip: 90, neck: 35, back: 33, chest: 31, bps: 18, ah: 40, sbp: 25, sh: 12, arm: 27, wrist: 15, wh: 20, bl: 39, shirt: 60, sl: 56, dress: 95 } },
  big: { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress", seam: { on: true } } },
  backonly: { pieces: ["back"] },
  hb: { M: { hb: 96 } },
};
let same = 0, diff = 0;
for (const [name, c] of Object.entries(CASES)) for (const paper of ["A4", "A3"]) {
  const a = await OLD.pdf.makePdf({ ...makeInput(OLD, c), paper });
  const b = await NEW.pdf.makePdf({ ...makeInput(NEW, c), paper });
  if (Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0) same++; else { diff++; console.log("DIFF", name, paper, a.length, b.length, sha(a), sha(b)); }
}
console.log(`A4/A3 old-vs-new byte identical: ${same} same, ${diff} different`);
const PAPERS = ["A4", "A3", { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 210, h: 297 }, { w: 297, h: 210 }, { w: 182, h: 257 }, { w: 215.9, h: 279.4 }, { w: 300, h: 200 }, { w: 210.5, h: 297.3 }, { w: 250, h: 280 }, { w: 420, h: 594 }, { w: 914, h: 1200 }, { w: 5000, h: 5000 }, { w: 148, h: 5000 }, { w: 333.3, h: 211.7 }];
const worst = { sizeErr: 0, scaleErr: 0, assembleErr: 0, lost: 0, inkErr: 0, rulerErr: 0, sq: 0, pages: 0, bad: 0 };
for (const [name, c] of Object.entries(CASES)) for (const paper of PAPERS) {
  if (process.env.QUICK && !["default", "seam+cb+fit", "big"].includes(name)) continue;
  const inp = makeInput(NEW, c);
  const bytes = await NEW.pdf.makePdf({ ...inp, paper });
  const r = measurePdf(NEW, bytes, inp, paper, { ink: true });
  const sqe = r.square ? Math.max(Math.abs(r.square[0] - 100), Math.abs(r.square[1] - 100)) : 999;
  worst.sizeErr = Math.max(worst.sizeErr, r.sizeErr); worst.scaleErr = Math.max(worst.scaleErr, r.scaleErr);
  worst.assembleErr = Math.max(worst.assembleErr, r.assembleErr); worst.lost += r.lost; worst.inkErr = Math.max(worst.inkErr, r.inkErr);
  worst.rulerErr += r.rulerErr; worst.sq = Math.max(worst.sq, sqe); worst.pages += r.pages;
  const pn = typeof paper === "string" ? paper : `${paper.w}x${paper.h}`;
  const bad = r.sizeErr > 0.001 || r.scaleErr > 1e-6 || r.assembleErr > 0.1 || r.lost || r.inkErr > 0.05 || r.rulerErr || sqe > 0.001 || r.notes.length || r.extraBoxes || r.bboxBad || !r.squareInside || (typeof paper !== "string" && r.sizes.length !== 1);
  if (bad) worst.bad++;
  if (bad || process.env.V) console.log(bad ? "BAD" : "ok ", name, pn, "pages", r.pages, "sizes", r.sizes.join("|"), "sizeErr", r.sizeErr.toExponential(1), "scaleErr", r.scaleErr.toExponential(1), "asm", r.assembleErr.toExponential(1), "lost", r.lost, JSON.stringify(r.lostKinds), "ink", r.inkErr.toFixed(4), "ruler", r.rulers, r.rulerErr, "sq", sqe.toExponential(1), r.squareInside, r.notes.slice(0, 3).join("; "));
}
console.log("WORST", JSON.stringify(worst));
