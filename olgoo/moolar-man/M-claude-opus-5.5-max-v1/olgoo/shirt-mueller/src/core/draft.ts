/**
 * لایهٔ draft: موتور ترسیم پیراهن مردانه به روش مولر (خط دوخت خالص؛ هیچ جای دوختی این‌جا نیست).
 * قاب مشترک تنه: x به راست، y به پایین، مبدأ = نقطهٔ گردن وسط پشت، CB روی x=0 و CF روی x=W.
 * همهٔ لبه‌ها ساعتگرد (روی صفحه) چیده می‌شوند تا لایهٔ seam بیرون را درست پیدا کند.
 */
import { type P, type Seg, add, arcLen, at, cubic, dist, line, mapSeg, mul, pathLen, pt, reverse, split, sub, tangent, unit } from "./bezier";
import { type Figure, type Params, type ShirtInput, figureOf, resolveParams } from "./fields";

export type PieceId =
  | "back" | "yoke" | "frontR" | "frontL" | "bandL" | "bandR" | "sleeve" | "placket" | "under" | "cuff" | "stand" | "collar" | "pocket";
export type EdgeKind = "neck" | "shoulder" | "armhole" | "side" | "hem" | "fold" | "seam" | "edge";
export interface Edge { kind: EdgeKind; segs: Seg[]; id: string }
export type MarkKind = "notch" | "notch2" | "button" | "hole" | "fold" | "stitch" | "cf" | "guide" | "pleat" | "dart" | "level" | "place" | "inter" | "slit";
export interface Mark { kind: MarkKind; segs: Seg[]; step: string; id?: string; label?: string }
export interface PieceGeom { id: PieceId; active: boolean; edges: Edge[]; marks: Mark[]; grain: [P, P]; mirror: boolean }

export interface DraftVals {
  bwRaw: number; swRaw: number; cwRaw: number; bwBranch: "≤112" | ">112" | "blend"; Bw: number; Sw: number; Cw: number; W: number; E: number;
  fb: number; fs: number; ff: number;
  Sd: number; sdSrc: "formula" | "measured"; ySd: number; yAh: number; Bwl: number; bwlSrc: "formula" | "measured"; yW: number; yHip: number; yHem: number; yHemF: number; yHemSide: number;
  xSide: number; Nw: number; Lsh: number; yCFn: number; frontDepth: number; neckTarget: number; neckHalf: number; backNeck: number; frontNeck: number;
  AcB: number; AcF: number; Ac: number; CH: number; capTargetB: number; capTargetF: number; Wb: number; Wf: number; Lsl: number; Whem: number; cuffCirc: number; cuffLen: number;
  Wc: number; Ww: number; Wh: number; sup: number; sideIn: number; dart: number; flare: number; waistUnmet: number;
  slopeF: number; slopeAdjusted: boolean; fnwExtra: number;
  abw: number; figure: Figure; belly: boolean; buttons: number[]; standShift: number; collarShift: number; yY: number;
}
export interface Draft {
  inp: ShirtInput;
  P: Params;
  v: DraftVals;
  pieces: Record<PieceId, PieceGeom>;
  errors: string[];
}

export const PIECE_IDS: PieceId[] = ["back", "yoke", "frontR", "frontL", "bandL", "bandR", "sleeve", "placket", "under", "cuff", "stand", "collar", "pocket"];

// ——— ابزار هندسی ———
const cub = (a: P, ta: P, b: P, tb: P, k1: number, k2: number): Seg => {
  const d = dist(a, b);
  return cubic(a, add(a, ta, k1 * d), sub(b, mul(tb, k2 * d)), b);
};
const rot = (v: P, deg: number): P => {
  const r = (deg * Math.PI) / 180;
  return pt(v.x * Math.cos(r) - v.y * Math.sin(r), v.x * Math.sin(r) + v.y * Math.cos(r));
};
/** t روی بازه [0,1] که f در آن صفر می‌شود (نمونه‌برداری + دوبخشی) */
export function tWhere(s: Seg, f: (p: P) => number): number | null {
  const N = 64;
  let prev = f(at(s, 0));
  if (Math.abs(prev) < 1e-9) return 0;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const v = f(at(s, t));
    if (Math.abs(v) < 1e-9) return t;
    if ((prev < 0) !== (v < 0)) {
      let lo = (i - 1) / N;
      let hi = t;
      let flo = prev;
      for (let k = 0; k < 50; k++) {
        const m = (lo + hi) / 2;
        const fm = f(at(s, m));
        if ((flo < 0) === (fm < 0)) { lo = m; flo = fm; } else hi = m;
      }
      return (lo + hi) / 2;
    }
    prev = v;
  }
  return null;
}
const reflX = (s: Seg, x0: number): Seg => mapSeg(s, (p) => pt(2 * x0 - p.x, p.y));
/** قرینهٔ یک زنجیره دربارهٔ خط عمودی x0 با حفظ جهت پیمایش */
const mirrorChain = (segs: Seg[], x0: number): Seg[] => segs.map((s) => reverse(reflX(s, x0))).reverse();
const bisect = (f: (x: number) => number, lo: number, hi: number): number => {
  let flo = f(lo);
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    const fm = f(m);
    if ((flo < 0) === (fm < 0)) { lo = m; flo = fm; } else hi = m;
  }
  return (lo + hi) / 2;
};
const poly = (pts: P[], close = true): Seg[] => {
  const out: Seg[] = [];
  for (let i = 0; i < pts.length - (close ? 0 : 1); i++) out.push(line(pts[i], pts[(i + 1) % pts.length]));
  return out;
};
const E_ = (kind: EdgeKind, segs: Seg[], id: string): Edge => ({ kind, segs, id });
const M_ = (kind: MarkKind, segs: Seg[], step: string, label?: string, id?: string): Mark => ({ kind, segs, step, label, id });
/** چرت: خط کوتاه عمود بر لبه در فاصلهٔ d از ابتدای زنجیره، رو به بیرون قطعه (ساعتگرد ⇒ بیرون = (t.y, −t.x)) */
export function notchAt(segs: Seg[], d: number, len = 0.6): Seg {
  let acc = 0;
  for (const s of segs) {
    const L = arcLen(s);
    if (acc + L >= d || s === segs[segs.length - 1]) {
      const target = Math.min(Math.max(d - acc, 0), L);
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        if (arcLen(s, 0, m) < target) lo = m; else hi = m;
      }
      const t = (lo + hi) / 2;
      const p = at(s, t);
      const tg = tangent(s, t);
      return line(p, add(p, pt(tg.y, -tg.x), len));
    }
    acc += L;
  }
  const s = segs[segs.length - 1];
  return line(s.b, s.b);
}
const cross = (p: P, r = 0.45): Seg[] => [line(pt(p.x - r, p.y - r), pt(p.x + r, p.y + r)), line(pt(p.x - r, p.y + r), pt(p.x + r, p.y - r))];

export function buildDraft(inp: ShirtInput): Draft {
  const P = resolveParams(inp);
  const B = inp.body;
  const errors: string[] = [];
  const { cg, wg, hg, bh, neck } = B;

  // ——— فرمول‌های کمکی پیراهن (سند بخش ۳) ———
  const bwLo = 0.2 * cg - 1;
  const bwHi = 0.1 * cg + 10.5;
  const swRaw = 0.1 * cg + 2;
  let bwRaw: number;
  let bwBranch: DraftVals["bwBranch"];
  if (inp.bwMode === "smooth" && cg > 108 && cg < 116) {
    const t = (cg - 108) / 8;
    bwRaw = bwLo + (bwHi - bwLo) * t;
    bwBranch = "blend";
  } else if (cg <= 112) { bwRaw = bwLo; bwBranch = "≤112"; } else { bwRaw = bwHi; bwBranch = ">112"; }
  const cwRaw = bwBranch === "≤112" ? 0.2 * cg - 1 : cg / 2 - bwRaw - swRaw;
  const E = P.E;
  const fsum = P.fb + P.fs + P.ff || 1;
  const fb = P.fb / fsum, fs = P.fs / fsum, ff = P.ff / fsum;
  const Bw = bwRaw + E * fb;
  const Sw = swRaw + E * fs;
  const Cw = cwRaw + E * ff;
  const W = Bw + Sw + Cw;

  const Sd = B.sdM ?? cg / 10 + 12;
  const ySd = Sd + P.sdEase;
  const yAh = ySd - P.sdRaise;
  const Bwl = B.bwlM ?? bh / 4;
  const yW = Bwl;
  const yHip = Bwl + P.hipDepth;
  const yHem = P.shirtLen;
  const yHemF = yHem - P.frontShort;
  const yHemSide = yHem - P.sideRise;
  const xSide = cg / 4 + E / 2; // سند: ¼Cg + ¼ آزادی کل
  const yY = P.yoke;

  // ——— گردن و شانه ———
  const Nw = neck / 6; // سند
  const NPb = pt(Nw, -P.nRise);
  const SPbX = Bw + P.shOut;
  const tb = Math.tan((P.slopeB * Math.PI) / 180);
  const SPb = pt(SPbX, NPb.y + (SPbX - NPb.x) * tb);
  const Lsh = dist(NPb, SPb);
  const uB = unit(sub(SPb, NPb));
  const nB = pt(uB.y, -uB.x); // عمود رو به بالا
  const slopeF = P.slopeF;
  const uF = pt(-Math.cos((slopeF * Math.PI) / 180), Math.sin((slopeF * Math.PI) / 180));
  // فرض: سرشانهٔ جلو (پس از جابه‌جایی) دست‌کم ۱ سانت بیرون از خط عرض سینه بماند؛ وگرنه حلقه گره می‌خورد.
  // طول و شیب شانه ثابت می‌مانند و در صورت نیاز پهنای گردن جلو بیشتر می‌شود (سایزهای بزرگ شاخهٔ Cg > 112).
  const limitX = Bw + Sw - 1 - P.shift * uF.y;
  let npfX = W - (Nw + P.fnwAdd);
  const fnwExtra = Math.max(0, npfX - Lsh * Math.cos((slopeF * Math.PI) / 180) - limitX);
  npfX -= fnwExtra;
  const slopeAdjusted = fnwExtra > 0;
  const NPf = pt(npfX, -P.nRise + P.frontDrop);
  const SPf = add(NPf, uF, Lsh);
  const nF = pt(uF.y, -uF.x); // عمود رو به پایین (به سمت CF)
  // جابه‌جایی شانه (سند): شانهٔ پشت ۲ بالا، شانهٔ جلو ۲ پایین؛ طول‌ها دقیقاً برابر می‌مانند.
  const NPb2 = add(NPb, nB, P.shift);
  const SPb2 = add(SPb, nB, P.shift);
  const NPf2 = add(NPf, nF, P.shift);
  const SPf2 = add(SPf, nF, P.shift);
  if (SPb.x <= Bw + 0.2) errors.push("سرشانهٔ پشت داخل خط عرض پشت افتاده است.");

  const backNeck = cub(pt(0, 0), pt(1, 0), NPb2, nB, 0.5, 0.3);
  const backNeckLen = arcLen(backNeck);
  const neckTarget = neck + P.neckEase;
  const frontNeckAt = (y: number) => cub(NPf2, nF, pt(W, y), pt(1, 0), 0.45, 0.45);
  const yCFn = bisect((y) => backNeckLen + arcLen(frontNeckAt(y)) - neckTarget / 2, NPf2.y + 1, NPf2.y + 20);
  const frontNeck = frontNeckAt(yCFn);
  const frontNeckLen = arcLen(frontNeck);

  // ——— حلقه ———
  const BP = pt(Bw, ySd - Sd / 4); // سند: ¼Sd بالای خط سینه روی ستون عرض پشت
  const FP = pt(Bw + Sw, ySd - Sw / 4); // سند: ¼Sw بالای خط سینه روی خط راهنمای جلو
  const SideTop = pt(xSide, yAh);
  if (!(xSide > Bw + 1 && xSide < Bw + Sw - 1)) errors.push("درز پهلو بیرون از عرض حلقه افتاده است.");
  const dB = dist(SPb2, BP);
  const dirB = pt(-nB.x, -nB.y);
  const kB = dirB.x < 0 ? Math.min(0.35, (0.9 * (SPb2.x - BP.x)) / (dB * -dirB.x)) : 0.35;
  const bA1 = cub(SPb2, dirB, BP, pt(0, 1), Math.max(0.05, kB), 0.45);
  const bA2 = cub(BP, pt(0, 1), SideTop, pt(1, 0), 0.5, 0.5);
  const dF = dist(SPf2, FP);
  const kF = nF.x > 0 ? Math.min(0.35, (0.9 * (FP.x - SPf2.x)) / (dF * nF.x)) : 0.35;
  const fA1 = cub(SPf2, nF, FP, pt(0, 1), Math.max(0.05, kF), 0.45);
  const fA2 = cub(FP, pt(0, 1), SideTop, pt(-1, 0), 0.5, 0.5);
  if (BP.y <= SPb2.y + 3 || FP.y <= SPf2.y + 3) errors.push("عمق حلقه از ارتفاع سرشانه کمتر است.");

  // شکستن حلقهٔ پشت در خط یوک
  let yokeArm: Seg[] = [];
  let backArm: Seg[] = [];
  let xA = Bw;
  const tY1 = tWhere(bA1, (p) => p.y - yY);
  if (tY1 !== null) {
    const [u, l] = split(bA1, tY1);
    yokeArm = [u];
    backArm = [l, bA2];
    xA = u.b.x;
  } else {
    errors.push("خط یوک پایین‌تر از نقطهٔ عرض پشت است؛ عمق یوک را کم کن.");
    const t2 = tWhere(bA2, (p) => p.y - yY) ?? 0.5;
    const [u, l] = split(bA2, t2);
    yokeArm = [bA1, u];
    backArm = [l];
    xA = u.b.x;
  }
  const AcB = pathLen(yokeArm) + pathLen(backArm);
  const AcF = arcLen(fA1) + arcLen(fA2);
  const Ac = AcB + AcF;

  // ——— پهلو: سینه، کمر، باسن ———
  const figure = figureOf(cg, wg);
  const belly = wg > cg;
  const Wc = W;
  const wE = belly ? Math.max(P.waistEase, 2 * E) : P.waistEase;
  // فرض: در اندام غیرشکم‌دار کمر تمام‌شده هرگز از سینهٔ تمام‌شده گشادتر نمی‌شود (بشکه‌ای نشود).
  const Ww = belly ? (wg + wE) / 2 : Math.min((wg + wE) / 2, Wc);
  const Wh = hg / 2 + P.hipHalf;
  const sup = Wc - Ww;
  let dart = 0;
  let sideIn = 0;
  let waistUnmet = 0;
  if (sup > 0) {
    dart = inp.darts ? (sup * P.dartShare) / 100 : 0;
    sideIn = (sup - dart) / 2;
    if (sideIn > P.maxSide) {
      const extra = (sideIn - P.maxSide) * 2;
      sideIn = P.maxSide;
      if (inp.darts) dart += extra; else waistUnmet = extra;
    }
  } else sideIn = sup / 2; // منفی: بیرون دادن (اندام شکم‌دار)
  const flare = (Wh - Wc) / 2;
  const sideHemY = yHemSide;
  if (sideHemY < yHip + 1) errors.push("لبهٔ پهلو بالاتر از خط باسن است؛ قد پیراهن را بیشتر یا بالا رفتن پهلو را کمتر کن.");
  const ChestPt = pt(xSide, ySd);
  const WaistPt = pt(xSide - sideIn, yW);
  const HipPt = pt(xSide + flare, yHip);
  const SideHem = pt(xSide + flare, sideHemY);
  const backSide: Seg[] = [
    line(SideTop, ChestPt),
    cubic(ChestPt, pt(ChestPt.x, ChestPt.y + (yW - ySd) * 0.5), pt(WaistPt.x, yW - (yW - ySd) * 0.5), WaistPt),
    cubic(WaistPt, pt(WaistPt.x, yW + (yHip - yW) * 0.5), pt(HipPt.x, yHip - (yHip - yW) * 0.5), HipPt),
    line(HipPt, SideHem),
  ];
  const frontSideDown = backSide.map((s) => reflX(s, xSide)); // قرینه ⇒ طول برابر
  const frontSideUp = frontSideDown.map(reverse).reverse();

  // ——— پشت ———
  const p = inp.pleat ? P.backPleat : 0;
  const backHem = cub(SideHem, pt(-1, 0), pt(0, yHem), pt(-1, 0), 0.4, 0.45);
  const backEdges: Edge[] = [
    E_("seam", [line(pt(-p, yY), pt(xA, yY))], "yokeSeamB"),
    E_("armhole", backArm, "armB"),
    E_("side", backSide, "sideB"),
    E_("hem", p > 0 ? [backHem, line(pt(0, yHem), pt(-p, yHem))] : [backHem], "hemB"),
    E_("fold", [line(pt(-p, yHem), pt(-p, yY))], "cbB"),
  ];
  const backMarks: Mark[] = [
    M_("level", [line(pt(-p, ySd), pt(xSide, ySd))], "b1", "خط سینه"),
    M_("level", [line(pt(-p, yW), pt(WaistPt.x, yW))], "b1", "خط کمر"),
    M_("level", [line(pt(-p, yHip), pt(HipPt.x, yHip))], "b1", "خط باسن"),
    M_("guide", [line(pt(Bw, yY), pt(Bw, ySd))], "b2", "عرض پشت"),
    M_("notch", [notchAt(backSide, dist(SideTop, ChestPt) + arcLen(backSide[1]))], "b3", undefined, "waistNotchB"),
    M_("notch", [line(pt(xA / 2, yY), pt(xA / 2, yY - 0.6))], "b2", undefined, "yokeNotchB"),
  ];
  if (p > 0) backMarks.push(M_("pleat", [line(pt(0, yY), pt(0, yY + 8))], "b2", "پیلی"));
  if (dart > 0.05) {
    const dx = Bw * 0.5;
    const top = ySd + 2;
    const bot = yHip - 3;
    backMarks.push(M_("dart", poly([pt(dx, top), pt(dx - dart / 2, yW), pt(dx, bot), pt(dx + dart / 2, yW)]), "b3", "پنس"));
  }
  const back: PieceGeom = { id: "back", active: true, edges: backEdges, marks: backMarks, grain: [pt(xSide * 0.45, yY + 6), pt(xSide * 0.45, yHem - 12)], mirror: false };

  // ——— یوک ———
  const yokeEdges: Edge[] = [
    E_("neck", [backNeck], "neckY"),
    E_("shoulder", [line(NPb2, SPb2)], "shY"),
    E_("armhole", yokeArm, "armY"),
    E_("seam", [line(pt(xA, yY), pt(0, yY))], "yokeSeamY"),
    E_("fold", [line(pt(0, yY), pt(0, 0))], "cbY"),
  ];
  const yoke: PieceGeom = {
    id: "yoke", active: true, edges: yokeEdges,
    marks: [M_("notch", [line(pt(xA / 2, yY), pt(xA / 2, yY + 0.6))], "y1", undefined, "yokeNotchY"), M_("guide", [line(NPb, SPb)], "y1", "شانهٔ اصلی")],
    grain: [pt(xA * 0.35, 1.5), pt(xA * 0.35, yY - 1.5)], mirror: false,
  };

  // ——— جلوها و سجاف (سند بخش ۴.۳) ———
  const ov = P.overlap;
  const band = P.band;
  const xS = W - (band - ov); // خط دوخت سجاف
  const x1 = W + ov; // لبهٔ تمام‌شده
  const tS = tWhere(frontNeck, (q) => q.x - xS);
  const [neckA, neckB] = tS !== null && tS > 0.01 && tS < 0.99 ? split(frontNeck, tS) : [frontNeck, line(frontNeck.b, frontNeck.b)];
  const bandTop: Seg[] = [neckB, line(pt(W, yCFn), pt(x1, yCFn))];
  const buttons: number[] = [];
  for (let y = yCFn + P.btnTop; y <= yHemF - P.btnHem + 1e-6; y += P.btnGap) buttons.push(y);
  const hemStart = W - 3;
  const frontHemCurve = cub(pt(hemStart, yHemF), pt(-1, 0), pt(2 * xSide - SideHem.x, sideHemY), pt(-1, 0), 0.45, 0.4);
  const frontArmUp = [reverse(fA2), reverse(fA1)];

  const makeFront = (id: "frontR" | "frontL"): PieceGeom => {
    const left = id === "frontL";
    const folds: number[] = [];
    let top: Seg[];
    let xCut: number;
    if (inp.placket === "folded") {
      const n = left ? 3 : 2; // چپ: سه بار آینه؛ راست: ۲ × ۳ سانت
      top = [...bandTop];
      let chain = bandTop;
      let fx = x1;
      for (let k = 0; k < n; k++) {
        folds.push(fx);
        chain = mirrorChain(chain, fx);
        top.push(...chain);
        fx += band;
      }
      xCut = x1 + n * band;
    } else if (left) {
      top = [];
      xCut = xS;
    } else {
      top = [bandTop[1]];
      xCut = x1;
    }
    const neckChain = left && inp.placket === "separate" ? [neckA] : [neckA, ...top];
    const topEnd = neckChain[neckChain.length - 1].b;
    const edges: Edge[] = [
      E_("neck", neckChain, "neckF"),
      E_(inp.placket === "folded" ? "edge" : "seam", [line(topEnd, pt(xCut, yHemF))], "edgeF"),
      E_("hem", [line(pt(xCut, yHemF), pt(hemStart, yHemF)), frontHemCurve], "hemF"),
      E_("side", frontSideUp, "sideF"),
      E_("armhole", frontArmUp, "armF"),
      E_("shoulder", [line(SPf2, NPf2)], "shF"),
    ];
    const marks: Mark[] = [
      M_("cf", [line(pt(W, yCFn), pt(W, yHemF))], "f2", "CF", "cf"),
      M_("level", [line(pt(xSide, ySd), pt(W, ySd))], "f1", "خط سینه"),
      M_("level", [line(pt(2 * xSide - WaistPt.x, yW), pt(W, yW))], "f1", "خط کمر"),
      M_("guide", [line(pt(Bw + Sw, yAh - 8), pt(Bw + Sw, ySd))], "f1", "عرض سینه"),
      M_("notch", [notchAt(frontSideUp, arcLen(frontSideUp[0]) + arcLen(frontSideUp[1]))], "f3", undefined, "waistNotchF"),
      M_("guide", [line(NPf, SPf)], "f1", "شانهٔ اصلی"),
    ];
    for (const fx of folds) marks.push(M_("fold", [line(pt(fx, yCFn - 1.2), pt(fx, yHemF))], "f4", "تا"));
    if (inp.placket === "folded" && left) marks.push(M_("stitch", [line(pt(xS, yCFn - 0.8), pt(xS, yHemF))], "f4", "دوخت سجاف"));
    if (inp.placket === "folded") {
      const ix0 = left ? xS : x1;
      const ix1 = left ? x1 : x1 + band;
      marks.push(M_("inter", poly([pt(ix0 + 0.1, yCFn + 0.4), pt(ix1 - 0.1, yCFn + 0.4), pt(ix1 - 0.1, yHemF - 0.4), pt(ix0 + 0.1, yHemF - 0.4)]), "f4", "لایی"));
    }
    for (const y of buttons) {
      if (left) marks.push(M_("hole", [line(pt(W, y - 0.7), pt(W, y + 0.7))], "f5", undefined));
      else marks.push(M_("button", cross(pt(W, y)), "f5"));
    }
    if (left && inp.pocket) {
      const cx = W - Cw / 2;
      const y0 = ySd - P.pkDrop;
      const h = P.pkH;
      const w = P.pkW;
      marks.push(M_("place", poly([pt(cx - w / 2, y0), pt(cx + w / 2, y0), pt(cx + w / 2, y0 + h - 1.5), pt(cx + w / 2 - 1.5, y0 + h), pt(cx - w / 2 + 1.5, y0 + h), pt(cx - w / 2, y0 + h - 1.5)]), "k1", "جای جیب"));
    }
    return { id, active: true, edges, marks, grain: [pt((xSide + W) / 2 - 2, yAh + 4), pt((xSide + W) / 2 - 2, yHemF - 10)], mirror: left };
  };
  const frontR = makeFront("frontR");
  const frontL = makeFront("frontL");

  // سجاف‌های جدا (فقط در حالت «جدا»)
  const edgeLenL = yHemF - (neckA.b.y);
  const edgeLenR = yHemF - yCFn;
  const bandL: PieceGeom = {
    id: "bandL", active: inp.placket === "separate",
    edges: [E_("seam", [line(pt(0, 0), pt(2 * band, 0))], "bandLTop"), E_("seam", [line(pt(2 * band, 0), pt(2 * band, edgeLenL))], "bandLR"), E_("hem", [line(pt(2 * band, edgeLenL), pt(0, edgeLenL))], "bandLB"), E_("seam", [line(pt(0, edgeLenL), pt(0, 0))], "bandLL")],
    marks: [M_("fold", [line(pt(band, 0), pt(band, edgeLenL))], "f6", "تا"), M_("cf", [line(pt(band / 2, 0), pt(band / 2, edgeLenL))], "f6", "CF", "cf"), ...buttons.map((y) => M_("hole", [line(pt(band / 2, y - yCFn + (yCFn - neckA.b.y) - 0.7), pt(band / 2, y - yCFn + (yCFn - neckA.b.y) + 0.7))], "f6"))],
    grain: [pt(band * 1.5, 3), pt(band * 1.5, edgeLenL - 3)], mirror: false,
  };
  const bandR: PieceGeom = {
    id: "bandR", active: inp.placket === "separate",
    edges: [E_("seam", [line(pt(0, 0), pt(band, 0))], "bandRTop"), E_("seam", [line(pt(band, 0), pt(band, edgeLenR))], "bandRR"), E_("hem", [line(pt(band, edgeLenR), pt(0, edgeLenR))], "bandRB"), E_("seam", [line(pt(0, edgeLenR), pt(0, 0))], "bandRL")],
    marks: [], grain: [pt(band / 2, 3), pt(band / 2, edgeLenR - 3)], mirror: false,
  };

  // ——— آستین (قاب آستین: T=(0,0)، خط بازو y=CH، پشت چپ، جلو راست) ———
  const CH = Ac / 3 - P.capK;
  const capTargetB = AcB + (P.capEase * P.capBack) / 100;
  const capTargetF = AcF + (P.capEase * (100 - P.capBack)) / 100;
  const capB = (w: number) => cubic(pt(-w, CH), pt(-w + 0.38 * w, CH), pt(-0.45 * w, 0), pt(0, 0));
  const capF = (w: number) => cubic(pt(0, 0), pt(0.4 * w, 0), pt(w - 0.46 * w, CH), pt(w, CH));
  const Wb = bisect((w) => arcLen(capB(w)) - capTargetB, 1, 80);
  const Wf = bisect((w) => arcLen(capF(w)) - capTargetF, 1, 80);
  const Lsl = B.slg + P.slvExtra - P.cuffH;
  const cuffCirc = B.wrg + P.cuffEase;
  const Whem = cuffCirc + P.pleatN * P.pleatW;
  const hb = (Whem + Wb - Wf) / 2;
  const hf = (Whem - Wb + Wf) / 2;
  if (CH < 4 || Lsl < CH + 10) errors.push("ارتفاع کاپ یا قد آستین نامعقول است.");
  const Ub = pt(-Wb, CH);
  const Uf = pt(Wf, CH);
  const Hb = pt(-hb, Lsl);
  const Hf = pt(hf, Lsl);
  const cB = capB(Wb);
  const cF = capF(Wf);
  const slitX = -hb / 2;
  const sleeveMarks: Mark[] = [
    M_("level", [line(Ub, Uf)], "s1", "خط بازو"),
    M_("guide", [line(pt(0, 0), pt(0, Lsl))], "s1", "محور"),
    M_("notch", [line(pt(0, 0), pt(0, -0.6))], "s2", undefined, "capTop"),
    M_("slit", [line(pt(slitX, Lsl), pt(slitX, Lsl - P.slit))], "s4", "چاک"),
  ];
  // چرت جلو و دو چرت پشت: هم‌فاصله از زیر بغل با حلقه (خورد بالای چرت‌ها)
  const nFd = Math.min(9, AcF * 0.4);
  const nBd = Math.min(10.5, AcB * 0.4);
  sleeveMarks.push(M_("notch", [notchAt([reverse(cF)], nFd)], "s3", undefined, "capNotchF"));
  sleeveMarks.push(M_("notch2", [notchAt([cB], nBd - 0.35), notchAt([cB], nBd + 0.35)], "s3", undefined, "capNotchB"));
  let px = slitX + 2.5;
  for (let k = 0; k < P.pleatN; k++) {
    sleeveMarks.push(M_("pleat", [line(pt(px, Lsl), pt(px, Lsl - 3)), line(pt(px + P.pleatW, Lsl), pt(px + P.pleatW, Lsl - 3))], "s4", k === 0 ? "پیلی" : undefined, `pleat${k}`));
    px += P.pleatW + 1.5;
  }
  if (px > hf - 0.5) errors.push("پیلی‌های مچ در دهانهٔ آستین جا نمی‌شوند.");
  const sleeve: PieceGeom = {
    id: "sleeve", active: true,
    edges: [E_("armhole", [cB, cF], "cap"), E_("seam", [line(Uf, Hf)], "ulF"), E_("hem", [line(Hf, Hb)], "hemS"), E_("seam", [line(Hb, Ub)], "ulB")],
    marks: sleeveMarks, grain: [pt(0, CH + 3), pt(0, Lsl - 6)], mirror: false,
  };
  // front armhole notches on bodice (same distances from the side seam)
  frontR.marks.push(M_("notch", [notchAt([fA2].map(reverse).concat([reverse(fA1)]), nFd)], "f3", undefined, "armNotchF"));
  frontL.marks.push(M_("notch", [notchAt([fA2].map(reverse).concat([reverse(fA1)]), nFd)], "f3", undefined, "armNotchF"));
  const backArmFromSide = backArm.map(reverse).reverse();
  back.marks.push(M_("notch2", [notchAt(backArmFromSide, nBd - 0.35), notchAt(backArmFromSide, nBd + 0.35)], "b3", undefined, "armNotchB"));

  // پلاکت برجی و زیرپلاکت
  const w = P.plkW;
  const Lp = P.slit + 1.5;
  const placket: PieceGeom = {
    id: "placket", active: true,
    edges: [E_("seam", poly([pt(0, -Lp), pt(w, -Lp), pt(1.5 * w, -Lp - P.plkPeak), pt(2 * w, -Lp), pt(2 * w, 0), pt(0, 0)]), "plk")],
    marks: [M_("fold", [line(pt(w, -Lp), pt(w, 0))], "s5", "تا"), M_("slit", [line(pt(w * 0.5, 0), pt(w * 0.5, -P.slit))], "s5", "چاک"), M_("hole", [line(pt(1.5 * w - 0.6, -Lp * 0.55), pt(1.5 * w + 0.6, -Lp * 0.55))], "s5")],
    grain: [pt(1.5 * w, -2), pt(1.5 * w, -Lp + 2)], mirror: false,
  };
  const uw = P.underW;
  const under: PieceGeom = {
    id: "under", active: true,
    edges: [E_("seam", poly([pt(0, -P.slit), pt(2 * uw, -P.slit), pt(2 * uw, 0), pt(0, 0)]), "und")],
    marks: [M_("fold", [line(pt(uw, -P.slit), pt(uw, 0))], "s5", "تا")],
    grain: [pt(uw * 0.5, -1.5), pt(uw * 0.5, -P.slit + 1.5)], mirror: false,
  };

  // مچ
  const cuffLen = cuffCirc + P.cuffOver;
  const ch = P.cuffH;
  const cuff: PieceGeom = {
    id: "cuff", active: true,
    edges: [E_("edge", [line(pt(0, 0), pt(cuffLen, 0))], "cuffTop"), E_("seam", [line(pt(cuffLen, 0), pt(cuffLen, ch))], "cuffR"), E_("seam", [line(pt(cuffLen, ch), pt(0, ch))], "cuffAttach"), E_("seam", [line(pt(0, ch), pt(0, 0))], "cuffL")],
    marks: [
      M_("hole", [line(pt(0.6, ch / 2), pt(2.0, ch / 2))], "c1"),
      M_("button", cross(pt(cuffLen - 1.3, ch / 2)), "c1"),
      M_("notch", [line(pt(P.cuffOver, ch), pt(P.cuffOver, ch + 0.6))], "c1", undefined, "cuffOverNotch"),
    ],
    grain: [pt(cuffLen * 0.25, ch * 0.3), pt(cuffLen * 0.75, ch * 0.3)], mirror: false,
  };

  // ——— پایهٔ یقه و برگردان (سند ۴.۴ + منبع مولر) ———
  const L = backNeckLen + frontNeckLen; // نصف خط یقهٔ تنه، اندازه‌گیری از هندسه
  const Qx = 0.75 * L; // نقطهٔ ¼ از سمت CF
  const Ept = pt(L + ov, -P.stRaise);
  const seamAt = (x0: number): Seg[] => {
    const A = pt(x0, -P.st0);
    const Q = pt(Qx, 0);
    const tQ = unit(sub(Ept, A));
    const tE = unit(sub(Ept, Q));
    return [cub(A, pt(1, 0), Q, tQ, 0.4, 0.4), cub(Q, tQ, Ept, tE, 0.35, 0.35)];
  };
  const cfOnSeam = (segs: Seg[]): { len: number; p: P; t: P } => {
    let acc = 0;
    for (const s of segs) {
      const t = tWhere(s, (q) => q.x - L);
      if (t !== null) return { len: acc + arcLen(s, 0, t), p: at(s, t), t: tangent(s, t) };
      acc += arcLen(s);
    }
    return { len: acc, p: segs[segs.length - 1].b, t: pt(1, 0) };
  };
  let x0 = 0;
  for (let i = 0; i < 30; i++) {
    const c = cfOnSeam(seamAt(x0));
    const diff = c.len - L;
    if (Math.abs(diff) < 1e-4) break;
    x0 += diff; // سند: اصلاح فقط در سمت CB
  }
  const stSeam = seamAt(x0);
  const cfS = cfOnSeam(stSeam);
  const tEnd = tangent(stSeam[1], 1);
  const upE = pt(tEnd.y, -tEnd.x);
  const Etop = add(Ept, upE, P.stFront);
  const Atop = pt(x0, -(P.st0 + P.stH));
  const stTop = cub(Atop, pt(1, 0), Etop, tEnd, 0.45, 0.3);
  const upC = pt(cfS.t.y, -cfS.t.x);
  const tCt = tWhere(stTop, (q) => (q.x - cfS.p.x) * upC.y - (q.y - cfS.p.y) * upC.x);
  const Ct = tCt !== null ? at(stTop, tCt) : stTop.b;
  const stTopToCF = tCt !== null ? arcLen(stTop, 0, tCt) : arcLen(stTop);
  const stand: PieceGeom = {
    id: "stand", active: true,
    edges: [E_("seam", [stTop], "stTop"), E_("edge", [line(Etop, Ept)], "stFront"), E_("neck", stSeam.map(reverse).reverse(), "stNeck"), E_("fold", [line(pt(x0, -P.st0), Atop)], "stCB")],
    marks: [
      M_("cf", [line(cfS.p, Ct)], "k2", "CF", "cf"),
      M_("notch", [notchAt(stSeam, backNeckLen, -0.6)], "k2", undefined, "stShoulder"),
      M_("hole", [line(add(cfS.p, upC, P.stH * 0.5 - 0.1), add(add(cfS.p, upC, P.stH * 0.5 - 0.1), cfS.t, 1.5))], "k2"),
    ],
    grain: [pt(x0 + L * 0.2, -P.st0 - P.stH * 0.5), pt(x0 + L * 0.7, -P.st0 - P.stH * 0.5)], mirror: false,
  };
  // برگردان
  const tTopAtCt = tCt !== null ? tangent(stTop, tCt) : pt(1, 0);
  const upCt = pt(tTopAtCt.y, -tTopAtCt.x);
  const colNeckAt = (xc: number) => cub(pt(xc, -(P.st0 + P.stH + P.colRise)), pt(1, 0), Ct, tTopAtCt, 0.45, 0.35);
  let xc = x0;
  for (let i = 0; i < 30; i++) {
    const diff = arcLen(colNeckAt(xc)) - stTopToCF;
    if (Math.abs(diff) < 1e-4) break;
    xc += diff;
  }
  const colNeck = colNeckAt(xc);
  const C1 = pt(xc, -(P.st0 + P.stH + P.colRise + P.colW));
  const Pp = add(add(Ct, upCt, P.colPoint), tTopAtCt, P.colOut);
  const colOuter = cub(C1, pt(1, 0), Pp, unit(sub(Pp, C1)), 0.5, 0.25);
  const collar: PieceGeom = {
    id: "collar", active: true,
    edges: [E_("edge", [colOuter], "colOut"), E_("edge", [line(Pp, Ct)], "colFront"), E_("seam", [reverse(colNeck)], "colNeck"), E_("fold", [line(pt(xc, colNeck.a.y), C1)], "colCB")],
    marks: [],
    grain: [pt(xc + L * 0.2, C1.y + P.colW * 0.45), pt(xc + L * 0.7, C1.y + P.colW * 0.45)], mirror: false,
  };

  // جیب
  const pw = P.pkW;
  const ph = P.pkH;
  const pocket: PieceGeom = {
    id: "pocket", active: inp.pocket,
    edges: [E_("edge", [line(pt(0, -3), pt(pw, -3))], "pkTop"), E_("seam", poly([pt(pw, -3), pt(pw, ph - 1.5), pt(pw - 1.5, ph), pt(1.5, ph), pt(0, ph - 1.5), pt(0, -3)], false), "pkSides")],
    marks: [M_("fold", [line(pt(0, 0), pt(pw, 0))], "k1", "تا")],
    grain: [pt(pw / 2, 1.5), pt(pw / 2, ph - 2.5)], mirror: false,
  };

  const abw = wg / 4 - 0.75; // سند: ¼Wg − (۰٫۵ تا ۱)
  const v: DraftVals = {
    bwRaw, swRaw, cwRaw, bwBranch, Bw, Sw, Cw, W, E, fb, fs, ff,
    Sd, sdSrc: B.sdM === null ? "formula" : "measured", ySd, yAh, Bwl, bwlSrc: B.bwlM === null ? "formula" : "measured", yW, yHip, yHem, yHemF, yHemSide: sideHemY,
    xSide, Nw, Lsh, yCFn, frontDepth: yCFn - NPf2.y, neckTarget, neckHalf: L, backNeck: backNeckLen, frontNeck: frontNeckLen,
    AcB, AcF, Ac, CH, capTargetB, capTargetF, Wb, Wf, Lsl, Whem, cuffCirc, cuffLen,
    Wc, Ww, Wh, sup, sideIn, dart, flare, waistUnmet, slopeF, slopeAdjusted, fnwExtra, abw, figure, belly, buttons, standShift: x0, collarShift: xc - x0, yY,
  };
  const pieces: Record<PieceId, PieceGeom> = { back, yoke, frontR, frontL, bandL, bandR, sleeve, placket, under, cuff, stand, collar, pocket };
  return { inp, P, v, pieces, errors };
}

/** همهٔ نمونه‌های خط بسته (برای اندازه‌گیری مستقل و آزمون تقاطع) */
export function sampleSegs(segs: Seg[], step = 0.25): P[] {
  const out: P[] = [];
  for (const s of segs) {
    const n = s.k === "L" ? 1 : Math.max(8, Math.ceil(arcLen(s) / step));
    for (let i = 0; i < n; i++) out.push(at(s, i / n));
  }
  if (segs.length) out.push(segs[segs.length - 1].b);
  return out;
}
export const outline = (g: PieceGeom): Seg[] => g.edges.flatMap((e) => e.segs);
