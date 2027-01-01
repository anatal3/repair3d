// Print acceptance: page size, 1:1 scale, calibration square, ruler, assembly, lost ink, A4/A3 parity with old-v1.
// usage: node t1_print.mjs <bundle under test: v2orig|final>
import { load, make, measure, sha, parsePdf } from "./lib.mjs";
const name = process.argv[2] ?? "v2orig";
const v1 = await load("v1");
const T = await load(name);
const CASES = {
  default: {},
  seam: { S: { seam: { on: true } } },
  fit_cb: { S: { fitArm: true, cbSeam: true } },
  big_dress: { M: { hip: 190, dress: 160, bust: 150, waist: 130 }, S: { cut: "dress", seam: { on: true } } },
  small: { M: { bust: 80, waist: 62, hip: 86, neck: 34, back: 33, chest: 31, bps: 17, ah: 39, sbp: 25, sh: 12, arm: 25, wrist: 15, wh: 20, bl: 38, shirt: 58, sl: 55, dress: 90 } },
  hb_waistcut: { M: { hb: 96 }, S: { cut: "waist" } },
  plain: { plain: true, S: { seam: { on: true } } },
  one_piece: { pieces: ["sleeve"] },
  two_piece_long_name: { pieces: ["back", "front"], title: "الگوی بسیار بلند ".repeat(4), client: "خانم مشتری ".repeat(6) },
};
const CUSTOM = [[148, 210], [210, 148], [182, 257], [210, 297], [297, 210], [215.9, 279.4], [300, 200], [210.297, 297], [250, 353], [297, 420], [420, 297], [330.2, 482.6], [594, 841], [914.4, 1219.2], [148, 5000], [5000, 148], [5000, 5000], [163.37, 291.11]];
const agg = { files: 0, pages: 0, tilePages: 0, sizeErr: 0, scaleErr: 0, sqErr: 0, sqBad: 0, rulerErr: 0, asmErr: 0, asmPairs: 0, hidden: 0, weak: 0, missing: 0, ink: 0, shapeErr: 0, shapeCount: 0, extra: 0, turned: 0 };
const fold = (r, tag) => {
  agg.files++; agg.pages += r.pages; agg.tilePages += r.tilePages;
  agg.sizeErr = Math.max(agg.sizeErr, r.sizeErr); agg.scaleErr = Math.max(agg.scaleErr, r.scaleErr);
  if (r.square?.w) { agg.sqErr = Math.max(agg.sqErr, Math.abs(r.square.w - 100), Math.abs(r.square.h - 100)); if (!r.square.inside) agg.sqBad++; } else agg.sqBad++;
  agg.rulerErr = Math.max(agg.rulerErr, r.rulerErr); agg.asmErr = Math.max(agg.asmErr, r.asmErr); agg.asmPairs += r.asmPairs;
  agg.hidden += r.hiddenMarks; agg.weak += r.weakJoins; agg.missing += r.missing; agg.ink += r.inkPts;
  agg.shapeErr = Math.max(agg.shapeErr, r.shapeErr); agg.shapeCount += r.shapeCountDiff; agg.extra += r.extra.length;
  if (r.missing || r.weakJoins || r.shapeCountDiff || r.sizeErr > 1e-3 || r.asmErr > 0.1 || r.shapeErr > 0.1 || !r.square?.inside || r.rulerErr > 1e-3) console.log("  !!", tag, JSON.stringify({ ...r, rulers: undefined }));
};
// ——— custom sizes: every page must be exactly w x h ———
for (const [cn, c] of Object.entries(CASES)) for (const [w, h] of CUSTOM) {
  const o = await make(T, { ...c, paper: { w, h } });
  // reference geometry comes from OLD v1 core with the same inputs
  const ref = await make(v1, { ...c, noPdf: true });
  fold(measure(T, o.bytes, { mod: v1, scene: ref.scene, layers: ref.layers, pieces: ref.pieces }, [w, h]), `${cn} ${w}x${h}`);
}
console.log(`[${name}] CUSTOM`, JSON.stringify(agg));
// ——— A4/A3: parity with old-v1 + the same measurements ———
let same = 0, diff = 0; const diffs = [];
const agg2 = { ...agg }; for (const k in agg) agg[k] = 0;
for (const [cn, c] of Object.entries(CASES)) for (const paper of ["A4", "A3"]) {
  const a = await make(v1, { ...c, paper });
  const b = await make(T, { ...c, paper });
  if (sha(a.bytes) === sha(b.bytes)) same++; else { diff++; diffs.push(`${cn}/${paper}`); }
  const dims = paper === "A4" ? [210, 297] : [297, 420]; dims.allowTurn = true;
  fold(measure(T, b.bytes, { mod: v1, scene: a.scene, layers: a.layers, pieces: a.pieces }, dims), `${cn} ${paper}`);
}
console.log(`[${name}] A4/A3`, JSON.stringify(agg));
console.log(`[${name}] A4/A3 byte-identical to old-v1: ${same}/${same + diff}`, diffs.join(" "));
