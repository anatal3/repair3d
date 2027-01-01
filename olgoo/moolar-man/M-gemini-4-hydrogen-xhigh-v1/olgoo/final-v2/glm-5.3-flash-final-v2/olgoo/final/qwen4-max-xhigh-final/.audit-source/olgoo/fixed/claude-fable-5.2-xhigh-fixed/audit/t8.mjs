// راستی‌آزمایی نهایی روی پروژهٔ اصلاح‌شده (lib-final) در برابر old-v1 و new-v2
import { makeInput, measurePdf, PLAIN_LAYERS } from "./common.mjs";
import { readPdf, interpret } from "./pdfread.mjs";
const OLD = await import("./lib-old-v1.mjs"); const V2 = await import("./lib-new-v2.mjs"); const FIN = await import(process.env.FIN ?? "./lib-final.mjs");
const LONG = "الگوی پیراهن مجلسی آستین‌بلند با یقهٔ ایستاده و پنس سرشانه برای آزمون نام بسیار بلند در سربرگ".slice(0, 80);
const CASES = {
  default: {}, seam: { S: { seam: { on: true } } }, "seam+cb+fit": { S: { seam: { on: true }, cbSeam: true, fitArm: true } }, dress: { S: { cut: "dress" }, M: { dress: 110 } },
  waistcut: { S: { cut: "waist", seam: { on: true } } }, plain: { layers: PLAIN_LAYERS },
  small: { M: { bust: 84, waist: 66, hip: 90, neck: 35, back: 33, chest: 31, bps: 18, ah: 40, sbp: 25, sh: 12, arm: 27, wrist: 15, wh: 20, bl: 39, shirt: 60, sl: 56, dress: 95 } },
  big: { M: { bust: 150, waist: 140, hip: 190, dress: 160, shirt: 100, ah: 62, arm: 50, back: 48, chest: 46 }, S: { cut: "dress", seam: { on: true } } },
  backonly: { pieces: ["back"] }, hb: { M: { hb: 96 } }, longname: { title: LONG, client: LONG },
};
const pages = (b) => readPdf(b).pages.map((p) => p.content + "\n%%FORM\n" + (p.form ? p.form.dict.replace(/\/Length \d+/, "") + p.form.content : ""));
// ۱) A4/A3 در برابر old-v1
let same = 0; const diffs = [];
for (const [name, c] of Object.entries(CASES)) for (const paper of ["A4", "A3"]) {
  const a = await OLD.pdf.makePdf({ ...makeInput(OLD, c), paper }); const b = await FIN.pdf.makePdf({ ...makeInput(FIN, c), paper });
  if (Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0) { same++; continue; }
  const pa = pages(a), pb = pages(b); let lines = 0, okOnly = pa.length === pb.length; const where = [];
  pa.forEach((x, i) => { if (x === pb[i]) return; const la = x.split("\n"), lb = (pb[i] ?? "").split("\n"); if (la.length !== lb.length) { okOnly = false; return; } la.forEach((l, j) => { if (l !== lb[j]) { lines++; where.push(`برگ ${i + 1}: «${l}» → «${lb[j]}»`); if (!/^q [\d.]+ 0 -?0 [\d.]+ [\d.]+ 34\.5 cm$/.test(l)) okOnly = false; } }); });
  diffs.push(`${name}/${paper}: ${lines} خط متفاوت؛ فقط ماتریس اندازهٔ خط نام: ${okOnly}\n     ${where.slice(0, 3).join("\n     ")}`);
}
console.log(`۱) A4/A3 نهایی در برابر old-v1: ${same} فایل بایت‌به‌بایت یکسان، ${diffs.length} متفاوت`); diffs.forEach((d) => console.log("   " + d));
// ۲) جاروب اندازهٔ کاغذ
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const PAPERS = ["A4", "A3", { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 210, h: 297 }, { w: 297, h: 210 }, { w: 182, h: 257 }, { w: 215.9, h: 279.4 }, { w: 300, h: 200 }, { w: 210.5, h: 297.3 }, { w: 250, h: 280 }, { w: 420, h: 594 }, { w: 914, h: 1200 }, { w: 5000, h: 5000 }, { w: 148, h: 5000 }, { w: 5000, h: 148 }, { w: 333.3, h: 211.7 }];
const NR = +(process.env.NR ?? 30);
for (let i = 0; i < NR; i++) { const a = 148 + rnd() * (i % 3 ? 300 : 1200), b = 210 + rnd() * (i % 3 ? 400 : 1500); PAPERS.push(rnd() < 0.5 ? { w: +a.toFixed(2), h: +b.toFixed(2) } : { w: +b.toFixed(2), h: +a.toFixed(2) }); }
const W = { files: 0, pages: 0, tilePages: 0, sizeErr: 0, multiSize: 0, scaleErr: 0, sq: 0, sqOut: 0, rulerErr: 0, rulers: 0, asm: 0, lost: 0, inkLost: 0, bboxOut: 0, inkErr: 0, refPts: 0, inkPts: 0, notes: 0, extra: 0, tapeFalse: 0, tapeTrue: 0, tapePlain: 0, minX: Infinity, bad: [] };
for (const [name, c] of Object.entries(CASES)) for (const paper of PAPERS) {
  const custom = typeof paper !== "string"; if (custom && PAPERS.indexOf(paper) >= 17 && !["default", "seam+cb+fit", "big", "longname"].includes(name)) continue;
  const inp = makeInput(FIN, c); const bytes = await FIN.pdf.makePdf({ ...inp, paper }); const r = measurePdf(FIN, bytes, inp, paper, { ink: true });
  const sqe = r.square ? Math.max(Math.abs(r.square[0] - 100), Math.abs(r.square[1] - 100)) : 999;
  W.files++; W.pages += r.pages; W.tilePages += r.tilePages; W.sizeErr = Math.max(W.sizeErr, r.sizeErr); if (custom && r.sizes.length !== 1) W.multiSize++; W.scaleErr = Math.max(W.scaleErr, r.scaleErr); W.sq = Math.max(W.sq, sqe); if (!r.squareInside) W.sqOut++;
  W.rulerErr += r.rulerErr; W.rulers += r.rulers; W.asm = Math.max(W.asm, r.assembleErr); W.lost += r.lost; W.inkLost += r.inkLost ?? 0; W.bboxOut += r.bboxOut ?? 0; W.inkErr = Math.max(W.inkErr, r.inkErr); W.refPts += r.refPts; W.inkPts += r.inkPts ?? 0; W.notes += r.notes.length; W.extra += r.extraBoxes; W.minX = Math.min(W.minX, r.minX);
  for (const t of r.tapes) { if (t.ticks === 0) W.tapePlain++; else if (Math.abs(t.width - 180) < 1e-6) W.tapeTrue++; else W.tapeFalse++; }
  const pn = custom ? `${paper.w}x${paper.h}` : paper;
  if (r.sizeErr > 0.001 || (custom && r.sizes.length !== 1) || r.scaleErr > 1e-6 || sqe > 0.001 || !r.squareInside || r.rulerErr || r.assembleErr > 0.1 || r.lost || r.inkLost || r.bboxOut || r.inkErr > 0.05 || r.notes.length || r.extraBoxes || r.minX < 0 || r.tapes.some((t) => t.ticks && Math.abs(t.width - 180) > 1e-6)) W.bad.push(`${name} ${pn}: ${JSON.stringify({ ...r, square: undefined, sizes: r.sizes, notes: r.notes.slice(0, 2) }).slice(0, 400)}`);
}
console.log("۲) جاروب نهایی:", JSON.stringify({ ...W, bad: W.bad.length }, null, 0)); W.bad.slice(0, 8).forEach((b) => console.log("   BAD", b));
// ۳) نهایی در برابر new-v2 روی کاغذ دلخواه: برگ‌های الگو باید یکی باشند
let tileSame = 0, tileDiff = 0, sumDiffPages = 0, otherDiff = 0;
for (const [name, c] of Object.entries(CASES)) for (const paper of [{ w: 148, h: 210 }, { w: 210, h: 148 }, { w: 300, h: 200 }, { w: 250, h: 280 }, { w: 420, h: 594 }]) {
  const a = pages(await V2.pdf.makePdf({ ...makeInput(V2, c), paper })); const b = pages(await FIN.pdf.makePdf({ ...makeInput(FIN, c), paper })); const sum = FIN.pdf.summaryPages(paper);
  if (a.length !== b.length) { otherDiff++; continue; }
  a.forEach((x, i) => { if (i >= sum) { if (x === b[i]) tileSame++; else tileDiff++; } else if (x !== b[i]) { sumDiffPages++; const la = x.split("\n"), lb = new Set(b[i].split("\n")); const gone = la.filter((l) => !lb.has(l)); if (!gone.every((l) => /^[\d.]+ 12 m [\d.]+ [\d.]+ l S$/.test(l) || /^q [\d.]+ 0 -?0 [\d.]+ [\d.]+ (34\.5|24) cm$/.test(l))) otherDiff++; } });
}
console.log(`۳) دلخواه، نهایی در برابر new-v2: برگ الگو یکسان ${tileSame}، متفاوت ${tileDiff}؛ برگ خلاصهٔ تغییرکرده ${sumDiffPages}؛ تغییر بیرون از (درجه‌های نوار / اندازهٔ خط نام): ${otherDiff}`);
