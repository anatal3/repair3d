/**
 * موتور ترسیم پیراهن مردانه به روش مولر و زون (خط دوخت خالص، بدون جای دوخت).
 * مختصات: سانتی‌متر، y رو به پایین. قاب تنه: CB در x=0، CF در x=W، نقطهٔ گردن پشت در y=0.
 * همهٔ مقادیر در D.rows با برچسب سند / منبع / فرض ثبت می‌شوند.
 */
import { type P, type Seg, add, arcLen, at, cubic, dist, line, meet, mul, pathLen, pt, reverse, split, sub, tangent, unit } from "./bezier";
import {
  type Figure, type Measures, type Prov, type Settings, URL_MEASURE, URL_MUSICIANS, URL_MUSICIANS2, classifyFigure,
} from "./fields";

export type PieceId =
  | "back" | "yoke" | "frontR" | "frontL" | "placket" | "sleeve" | "towerBig" | "towerSmall" | "cuff" | "stand" | "collar" | "pocket";
export type EdgeKind = "seam" | "hem" | "fold" | "small";
export interface Edge {
  segs: Seg[];
  kind: EdgeKind;
  name: string;
}
export type MarkKind = "grain" | "foldline" | "guide" | "dart" | "notch" | "button" | "hole" | "pleat" | "stitch" | "place";
export interface Mark {
  kind: MarkKind;
  segs: Seg[];
  step: string;
  label?: string;
}
export interface PieceDraft {
  id: PieceId;
  name: string;
  cut: string;
  fold: boolean;
  fuse: boolean;
  edges: Edge[];
  marks: Mark[];
  step: string;
}
export interface Row {
  key: string;
  label: string;
  formula: string;
  value: number;
  prov: Prov;
  step: string;
}
export interface Draft {
  M: Measures;
  S: Settings;
  figure: Figure;
  rows: Row[];
  pieces: PieceDraft[];
  /** مقادیر هدف برای ممیزی (از فرمول؛ اندازه‌گیری از هندسه جدا انجام می‌شود) */
  target: {
    halfEase: number;
    chest: number;
    waist: number;
    hip: number;
    neckline: number;
    capEase: number;
    cuffCirc: number;
    pleatTotal: number;
    dart: number;
    pleatBack: number;
    Cg: number;
    Hg: number;
    Bg: number;
  };
  levels: { chestY: number; waistY: number; hipY: number; hemY: number; yokeY: number };
  frame: { Bw: number; Sw: number; Cw: number; W: number; sideX: number };
  warnings: string[];
}

const DOC = (note: string): Prov => ({ tag: "doc", note });
const SRC = (note: string, url: string): Prov => ({ tag: "src", note, url });
const ASM = (note: string): Prov => ({ tag: "assume", note });

const vcurve = (a: P, b: P): Seg => cubic(a, pt(a.x, a.y + (b.y - a.y) / 2), pt(b.x, b.y - (b.y - a.y) / 2), b);
const perpL = (u: P): P => pt(u.y, -u.x);
const perpR = (u: P): P => pt(-u.y, u.x);

/** تقاطع خط با بزیه (نزدیک‌ترین t) با نمونه‌برداری و تنصیف */
function segLineT(s: Seg, p: P, u: P): number | null {
  const f = (t: number) => {
    const q = at(s, t);
    return u.x * (q.y - p.y) - u.y * (q.x - p.x);
  };
  const N = 64;
  let prev = f(0);
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const cur = f(t);
    if (prev === 0) return (i - 1) / N;
    if (prev * cur < 0) {
      let lo = (i - 1) / N;
      let hi = t;
      for (let k = 0; k < 50; k++) {
        const m = (lo + hi) / 2;
        if (f(lo) * f(m) <= 0) hi = m;
        else lo = m;
      }
      return (lo + hi) / 2;
    }
    prev = cur;
  }
  return null;
}
function segYT(s: Seg, y: number): number | null {
  return segLineT(s, pt(0, y), pt(1, 0));
}

interface BodyCore {
  backNeck: Seg;
  HPSb: P;
  SPb: P;
  yokeArm: Seg; // SPb' → Pb
  backArmLow: Seg; // Pb → side
  frontNeck: Seg; // HPSf' → FNP
  HPSf: P;
  SPf: P;
  frontArmUp: Seg; // SPf' → Pf
  frontArmLow: Seg; // Pf → side
  FNP: P;
  Pb: P;
  Pf: P;
  shoulderB: number;
  shoulderF: number;
  neckHalf: number;
}

export function buildDraft(M: Measures, S: Settings): Draft {
  const rows: Row[] = [];
  const warnings: string[] = [];
  const R = (key: string, label: string, formula: string, value: number, prov: Prov, step: string) => {
    rows.push({ key, label, formula, value, prov, step });
    return value;
  };
  const figure = classifyFigure(M.Cg, M.Wg);
  const cond = S.conductor;

  // ————— ۱. فرمول‌های کمکی (سند) —————
  const BwlF = R("Bwl", "قد کمر پشت (فرمول)", "Bh/4", M.Bh / 4, DOC("Bwl = ¼ Bh"), "s1");
  const Bwl = M.BwlMeasured ?? BwlF;
  if (M.BwlMeasured) R("BwlM", "قد کمر پشت (اندازه‌گیری‌شده)", "ورودی کاربر", Bwl, DOC("Bwl باید روی بدن اندازه و با فرمول مقایسه شود"), "s1");
  const SdF = R("Sd", "عمق حلقه (فرمول)", "Cg/10 + 12", M.Cg / 10 + 12, DOC("Sd = ⅒ Cg + 12"), "s1");
  const Sd0 = M.SdMeasured ?? SdF;
  const condSd = cond ? 1.5 : 0;
  const Sd = R("SdFinal", "عمق نهایی حلقه", `Sd − ${S.sdReduce}${cond ? " + 1.5 (رهبر ارکستر)" : ""}`, Sd0 - S.sdReduce + condSd,
    cond ? ASM("Sd نهایی از سند (۰ تا ۱ کم)؛ افزودهٔ ۱٫۵ برای رهبر ارکستر فرض است — منبع فقط «افزایش» را می‌گوید") : SRC("Hemd: Abzug 0–1 cm", URL_MEASURE), "s1");
  const big = M.Cg > 112;
  const BwRaw = R("Bw", "عرض پشت خام", big ? "Cg/10 + 10.5" : "2Cg/10 − 1", big ? M.Cg / 10 + 10.5 : 0.2 * M.Cg - 1, DOC("آستانهٔ Cg = ۱۱۲"), "s1");
  const SwRaw = R("Sw", "عرض حلقه خام", "Cg/10 + 2", M.Cg / 10 + 2, DOC("Sw = ⅒ Cg + 2"), "s1");
  const CwRaw = R("Cw", "عرض سینه خام", big ? "Cg/2 − Bw − Sw" : "2Cg/10 − 1", big ? M.Cg / 2 - BwRaw - SwRaw : 0.2 * M.Cg - 1, DOC("آستانهٔ Cg = ۱۱۲"), "s1");
  if (M.BwMeasured) R("BwM", "عرض پشت اندازه‌گیری‌شده", "ورودی کاربر (فقط مقایسه)", M.BwMeasured, DOC("Bw روی بدن برای مقایسه"), "s1");
  const Nw = R("Nw", "عرض گردن پشت", "neck_girth/6", M.neck / 6, DOC("Nw = ⅙ دور گردن"), "s1");
  const NwD = R("NwD", "پهنای گردن پیراهن", `Nw + ${S.neckWiden}`, Nw + S.neckWiden, ASM("با Nw خالص، دور خط یقه به Ng = neck + ۳٫۵ نمی‌رسد"), "s1");
  const necklineT = R("Ng", "دور خط یقهٔ هدف (neckline_girth)", `neck_girth + ${S.collarEase}`, M.neck + S.collarEase, DOC("جدول B: Ng − Neg = ۳٫۵"), "s6");

  // ————— ۲. آزادی —————
  const Eh = S.halfEase;
  R("Eh", "آزادی نصف سینه", "انتخاب فرم", Eh, DOC("جذب ۴–۶، معمولی ۶٫۵–۸٫۵، آزاد ≈۹"), "s2");
  const eB = Eh * S.easeBack;
  const eS = Eh * S.easeArm;
  const eC = Eh - eB - eS;
  const Bw = R("BwF", "عرض پشت با آزادی", `Bw + ${S.easeBack}·Eh`, BwRaw + eB, ASM("تقسیم آزادی"), "s2");
  const Sw = R("SwF", "عرض حلقه با آزادی", `Sw + ${S.easeArm}·Eh`, SwRaw + eS, ASM("تقسیم آزادی"), "s2");
  const Cw = R("CwF", "عرض سینه با آزادی", "Cw + باقی آزادی", CwRaw + eC, ASM("تقسیم آزادی"), "s2");
  const W = Bw + Sw + Cw;
  let sideX = R("side", "جای درز پهلو از CB", "Cg/4 + Eh/2", M.Cg / 4 + Eh / 2, DOC("¼Cg + ¼ آزادی کل"), "s2");
  if (!(sideX > Bw + 1 && sideX < Bw + Sw - 1)) {
    warnings.push("درز پهلو بیرون از عرض حلقه افتاد؛ وسط حلقه گذاشته شد.");
    sideX = Bw + Sw / 2;
  }

  // ————— ۳. ترازها —————
  const chestY = Sd;
  const waistY = Bwl;
  const hipY = R("hipY", "تراز باسن از گردن پشت", "Bwl + عمق باسن", Bwl + S.hipDepth, ASM("سند عمق باسن ندارد"), "s1");
  const condLen = cond ? 4 : 0;
  const hemY = R("hemY", "قد پیراهن (CB)", `قد${cond ? " + 4" : ""}`, S.length + condLen, cond ? ASM("قد اضافه برای رهبر ارکستر (منبع: «طول اضافه»، عدد فرض)") : ASM("0.45·Bh + 2"), "s1");
  const belly = Math.max(0, M.Wg - M.Cg);
  const frontBal = R("fbal", "بالانس جلو (سرشانه)", String(S.frontBalance), S.frontBalance, ASM("صفر برای اندام نرمال؛ طول اضافهٔ شکم در لبهٔ پایین جلو داده می‌شود"), "s3");
  if (belly > 0) R("bellyLen", "طول اضافهٔ جلو روی شکم", "(Wg − Cg)/4 در لبهٔ پایین CF", belly / 4, ASM("دوبار شمردن در سرشانه و لبه، حلقهٔ جلو را بزرگ‌تر از پشت می‌کرد"), "s4");
  const yokeY = S.yokeDepth;

  // ————— ۴. پشت، جلو، جابه‌جایی شانه، حل عمق گردن جلو —————
  const rise = S.backNeckRise;
  const HPSb0 = pt(NwD, -rise);
  const SPb0 = pt(Bw + S.shoulderOut, S.shoulderDrop);
  const Pb = pt(Bw, chestY - Sd / 4);
  const Pf = pt(W - Cw, chestY - Sw / 4);
  const sideP = pt(sideX, chestY);
  const neckSeg = (a: P, b: P): Seg => cubic(a, pt(a.x + (b.x - a.x) * 0.55, a.y), pt(b.x - (b.x - a.x) * 0.05, b.y + (a.y - b.y) * 0.45), b);
  const backNeck0 = neckSeg(pt(0, 0), HPSb0);
  const Ls = dist(HPSb0, SPb0);
  const ub = unit(sub(SPb0, HPSb0));
  const sh = S.shoulderShift;
  const upN = perpL(ub); // به بالا
  const tn = tangent(backNeck0, 1);
  const HPSb = meet(HPSb0, tn, add(HPSb0, upN, sh), ub) ?? add(HPSb0, upN, sh);
  const backNeck = neckSeg(pt(0, 0), HPSb);
  const armDir0 = unit(perpR(ub)); // عمود بر شانه رو به پایین
  const SPb = meet(SPb0, armDir0, add(HPSb0, upN, sh), ub) ?? add(SPb0, upN, sh);
  const armSegUp = (a: P, dirDown: P, b: P): Seg => cubic(a, add(a, dirDown, (b.y - a.y) * 0.35), pt(b.x, b.y - (b.y - a.y) * 0.4), b);
  const yokeArm = armSegUp(SPb, unit(perpR(unit(sub(SPb, HPSb)))), Pb);
  const backArmLow = cubic(Pb, pt(Pb.x, Pb.y + (chestY - Pb.y) * 0.55), pt(sideX - (sideX - Bw) * 0.5, chestY), sideP);
  const shoulderB = dist(HPSb, SPb);

  const frontFor = (depth: number): BodyCore => {
    const HPSf0 = pt(W - NwD, -rise - frontBal);
    const FNP = pt(W, HPSf0.y + depth);
    const fn0 = cubic(HPSf0, pt(HPSf0.x, HPSf0.y + depth * 0.55), pt(W - NwD * 0.55, FNP.y), FNP);
    let SPf0x = Pf.x - S.frontShoulderIn;
    let dx = HPSf0.x - SPf0x;
    if (dx >= Ls * 0.97) {
      dx = Ls * Math.cos((22 * Math.PI) / 180);
      SPf0x = HPSf0.x - dx;
    }
    const SPf0 = pt(SPf0x, HPSf0.y + Math.sqrt(Ls * Ls - dx * dx));
    const uf = unit(sub(SPf0, HPSf0));
    const downN = perpL(uf).y > 0 ? perpL(uf) : perpR(uf);
    const base = add(HPSf0, downN, sh);
    const t = segLineT(fn0, base, uf);
    let frontNeck = fn0;
    let HPSf = HPSf0;
    if (t !== null && sh > 0) {
      frontNeck = split(fn0, t)[1];
      HPSf = frontNeck.a;
    }
    const SPf = add(HPSf, uf, shoulderB);
    const frontArmUp = armSegUp(SPf, unit(perpL(uf).y > 0 ? perpL(uf) : perpR(uf)), Pf);
    const frontArmLow = cubic(Pf, pt(Pf.x, Pf.y + (chestY - Pf.y) * 0.55), pt(sideX + (Pf.x - sideX) * 0.5, chestY), sideP);
    const neckHalf = arcLen(backNeck) + arcLen(frontNeck);
    return {
      backNeck, HPSb, SPb, yokeArm, backArmLow, frontNeck, HPSf, SPf, frontArmUp, frontArmLow, FNP, Pb, Pf, shoulderB, shoulderF: dist(HPSf, SPf), neckHalf,
    };
  };
  let lo = 3;
  let hi = 16;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (frontFor(m).neckHalf * 2 < necklineT) lo = m;
    else hi = m;
  }
  const depth = (lo + hi) / 2;
  if (depth < 5 || depth > 12) warnings.push(`گودی یقهٔ جلو ${depth.toFixed(1)} سانت شد؛ پهنای گردن را بازبینی کنید.`);
  R("fnd", "گودی یقهٔ جلو (حل‌شده)", "چنان که دور خط یقه = Ng", depth, ASM("سند گودی جلو ندارد؛ از Ng حل می‌شود"), "s3");
  const B = frontFor(depth);

  // ————— ۵. کمر، باسن، شکم —————
  const waistT = M.Wg + S.waistEase;
  const hipT = M.Hg + S.hipEase;
  const D = W - waistT / 2;
  let dart = 0;
  let cfAdd = 0;
  let sideInB = 0;
  let sideInF = 0;
  if (D >= 0) {
    dart = S.backStyle === "darts" ? Math.min(D * 0.3, 3) : 0;
    sideInB = (D - dart) / 2;
    sideInF = (D - dart) / 2;
  } else {
    const A = -D;
    if (figure === "belly") {
      cfAdd = A / 2;
      sideInB = -A / 4;
      sideInF = -A / 4;
    } else {
      sideInB = -A / 2;
      sideInF = -A / 2;
    }
  }
  R("Abw", "عرض شکم Abw", "Wg/4 − 0.75", M.Wg / 4 - 0.75, DOC("اگر Abw < Cw نادیده گرفته می‌شود"), "s4");
  if (M.Wg / 4 - 0.75 < CwRaw) R("AbwIgn", "Abw نادیده گرفته شد", "Abw < Cw ⇒ Abw = Cw", CwRaw, DOC("قید عدم فرورفتگی شکم"), "s4");
  R("cfAdd", "افزودهٔ CF در کمر", "¼ (Wg − Cg − ...) روی CF", cfAdd, DOC("¼ اختلاف روی CF و ⅛ روی پهلو"), "s4");
  R("dart", "پنس کمر پشت", "۳۰٪ کم‌کردن کمر، حداکثر ۳", dart, ASM("الگوی تجاری Regular مولر پنس کمر پشت دارد؛ سهم فرض"), "s4");
  const pleatBack = S.backStyle === "pleat" ? S.pleat : 0;
  const pA = pleatBack / 2;
  const Hdiff = hipT / 2 - (W + cfAdd);
  const hipB = Hdiff / 2;
  const hipF = Hdiff / 2;
  R("hipT", "دور تمام‌شدهٔ باسن", `Hg + ${S.hipEase}`, hipT, ASM("کف ۸ سانت روی کل"), "s4");

  const xsW = sideX - sideInB;
  const xfW = sideX + sideInF;
  const xsH = sideX + hipB;
  const xfH = sideX - hipF;
  const sideHemY = hemY - S.sideRise - (cond ? 0 : 0);
  const frontHemY = hemY - S.frontShorter + belly / 4;
  const sideBack: Seg[] = [vcurve(sideP, pt(xsW, waistY)), vcurve(pt(xsW, waistY), pt(xsH, hipY)), line(pt(xsH, hipY), pt(xsH, sideHemY))];
  const sideFront: Seg[] = [vcurve(sideP, pt(xfW, waistY)), vcurve(pt(xfW, waistY), pt(xfH, hipY)), line(pt(xfH, hipY), pt(xfH, sideHemY))];

  const pieces: PieceDraft[] = [];

  // ————— یوک —————
  const tY = segYT(yokeArm, yokeY);
  const yokeArmTop = tY !== null ? split(yokeArm, tY) : null;
  const yokeArmPiece = yokeArmTop ? yokeArmTop[0] : yokeArm;
  const backArmFromYoke: Seg[] = yokeArmTop ? [yokeArmTop[1], backArmLow] : [backArmLow];
  const yX = yokeArmPiece.b;
  pieces.push({
    id: "yoke", name: "یوک", cut: "۲ عدد روی تا (رویه + آستر)", fold: true, fuse: false, step: "s5",
    edges: [
      { segs: [line(pt(0, yokeY), pt(0, 0))], kind: "fold", name: "CB تا" },
      { segs: [backNeck], kind: "seam", name: "یقه پشت" },
      { segs: [line(HPSb, SPb)], kind: "seam", name: "شانه یوک" },
      { segs: [yokeArmPiece], kind: "seam", name: "حلقه یوک" },
      { segs: [line(yX, pt(0, yokeY))], kind: "seam", name: "درز یوک" },
    ],
    marks: [
      { kind: "grain", segs: [line(pt(2.5, yokeY - 1.5), pt(2.5, 1.5))], step: "s5" },
    ],
  });

  // ————— پشت —————
  const bx = -pA;
  const backHem = cubic(pt(xsH, sideHemY), pt(xsH, sideHemY + S.sideRise * 0.75), pt(xsH * 0.45, hemY), pt(bx, hemY));
  const backMarks: Mark[] = [
    { kind: "grain", segs: [line(pt(bx + 4, yokeY + 4), pt(bx + 4, hemY - 6))], step: "s5" },
    { kind: "guide", segs: [line(pt(bx, chestY), pt(sideX, chestY))], step: "s1", label: "خط سینه" },
    { kind: "guide", segs: [line(pt(bx, waistY), pt(xsW, waistY))], step: "s1", label: "خط کمر" },
    { kind: "guide", segs: [line(pt(bx, hipY), pt(xsH, hipY))], step: "s1", label: "خط باسن" },
    { kind: "notch", segs: [line(pt(xsW, waistY), pt(xsW - 0.5, waistY))], step: "s4" },
  ];
  if (dart > 0) {
    const dx0 = Bw * 0.55;
    const top = pt(dx0, chestY + 2);
    const bot = pt(dx0, hipY - 4);
    backMarks.push({ kind: "dart", segs: [line(top, pt(dx0 - dart / 2, waistY)), line(pt(dx0 - dart / 2, waistY), bot), line(top, pt(dx0 + dart / 2, waistY)), line(pt(dx0 + dart / 2, waistY), bot)], step: "s4", label: "پنس" });
  }
  if (pleatBack > 0) backMarks.push({ kind: "pleat", segs: [line(pt(bx + pleatBack / 2, yokeY), pt(bx + pleatBack / 2, yokeY + 3))], step: "s5", label: "پیلی" });
  // چرت حلقهٔ پشت (دوتایی) در Pb
  const Pbn = unit(pt(-1, 0));
  backMarks.push({ kind: "notch", segs: [line(add(Pb, pt(0, -0.35)), add(add(Pb, pt(0, -0.35)), Pbn, -0.5)), line(add(Pb, pt(0, 0.35)), add(add(Pb, pt(0, 0.35)), Pbn, -0.5))], step: "s7" });
  pieces.push({
    id: "back", name: "پشت", cut: "۱ عدد روی تا", fold: true, fuse: false, step: "s5",
    edges: [
      { segs: [line(pt(bx, yokeY), yX)], kind: "seam", name: "درز یوک" },
      { segs: backArmFromYoke, kind: "seam", name: "حلقه پشت" },
      { segs: sideBack, kind: "seam", name: "پهلو پشت" },
      { segs: [backHem], kind: "hem", name: "لبهٔ پایین" },
      { segs: [line(pt(bx, hemY), pt(bx, yokeY))], kind: "fold", name: "CB تا" },
    ],
    marks: backMarks,
  });

  // ————— جلوها —————
  const topSt = S.placketStyle === "topstitched";
  const ov = topSt ? 1.2 : S.overlap;
  const pw = topSt ? 2.4 : S.placketW;
  R("ov", "هم‌پوشانی جلو", topSt ? "رودوز" : "استاندارد", ov, SRC(topSt ? "سجاف رودوز: ۱٫۲" : "۱٫۵ موازی CF", URL_MUSICIANS), "s8");
  const cfAt = (y: number) => (y <= chestY ? W : y >= waistY ? W + cfAdd : W + cfAdd * ((y - chestY) / (waistY - chestY)));
  const frontHemCF = pt(W + cfAdd, frontHemY);
  const frontHem = cubic(pt(xfH, sideHemY), pt(xfH, sideHemY + S.sideRise * 0.75), pt(xfH + (frontHemCF.x - xfH) * 0.55, frontHemY), frontHemCF);
  const buildFront = (ext: number, foldAt: number[], side: "R" | "L"): PieceDraft => {
    const e = (y: number) => cfAt(y) + ext;
    let neck = B.frontNeck;
    let hem = reverse(frontHem);
    let hemStart = frontHemCF;
    if (ext < 0) {
      const tn2 = segLineT(neck, pt(W + ext, 0), pt(0, 1));
      if (tn2 !== null) neck = split(neck, tn2)[0];
      const th = segLineT(hem, pt(e(frontHemY), 0), pt(0, 1));
      if (th !== null) hem = split(hem, th)[1];
      hemStart = hem.a;
    }
    const top = ext < 0 ? neck.b : pt(e(B.FNP.y), B.FNP.y);
    const edgeSegs: Seg[] = [line(top, pt(e(chestY), chestY))];
    if (cfAdd > 0) edgeSegs.push(line(pt(e(chestY), chestY), pt(e(waistY), waistY)));
    edgeSegs.push(line(edgeSegs[edgeSegs.length - 1].b, ext < 0 ? hemStart : pt(e(frontHemY), frontHemY)));
    const edges: Edge[] = [{ segs: [neck], kind: "seam", name: "یقه جلو" }];
    if (ext > 0.01) edges.push({ segs: [line(B.FNP, top)], kind: "seam", name: "سر سجاف" });
    edges.push({ segs: edgeSegs, kind: ext > 0 ? "fold" : "seam", name: "لبهٔ جلو" });
    if (ext > 0.01) edges.push({ segs: [line(pt(e(frontHemY), frontHemY), frontHemCF)], kind: "hem", name: "پایین سجاف" });
    edges.push(
      { segs: [hem], kind: "hem", name: "لبهٔ پایین" },
      { segs: [...sideFront].reverse().map(reverse), kind: "seam", name: "پهلو جلو" },
      { segs: [reverse(B.frontArmLow), reverse(B.frontArmUp)], kind: "seam", name: "حلقه جلو" },
      { segs: [line(B.SPf, B.HPSf)], kind: "seam", name: "شانه جلو" },
    );
    const marks: Mark[] = [
      { kind: "grain", segs: [line(pt(W - 6, chestY + 4), pt(W - 6, frontHemY - 8))], step: "s5" },
      { kind: "guide", segs: [line(pt(sideX, chestY), pt(W, chestY))], step: "s1", label: "خط سینه" },
      { kind: "guide", segs: [line(pt(xfW, waistY), pt(cfAt(waistY), waistY))], step: "s1", label: "خط کمر" },
      { kind: "guide", segs: [line(pt(xfH, hipY), pt(cfAt(hipY), hipY))], step: "s1", label: "خط باسن" },
      { kind: "guide", segs: [line(pt(W, B.FNP.y), pt(W, chestY)), line(pt(W, chestY), pt(cfAt(waistY), waistY)), line(pt(cfAt(waistY), waistY), pt(cfAt(frontHemY), frontHemY))], step: "s8", label: "CF" },
      { kind: "notch", segs: [line(pt(xfW, waistY), pt(xfW + 0.5, waistY))], step: "s4" },
      { kind: "notch", segs: [line(B.Pf, add(B.Pf, pt(0.5, 0)))], step: "s7" },
    ];
    for (const f of foldAt) {
      marks.push({ kind: "foldline", segs: [line(pt(cfAt(B.FNP.y) + f, B.FNP.y), pt(cfAt(chestY) + f, chestY)), line(pt(cfAt(chestY) + f, chestY), pt(cfAt(frontHemY) + f, frontHemY))], step: "s8" });
    }
    if (side === "L" && S.placketStyle !== "separate") {
      marks.push({ kind: "stitch", segs: [line(pt(W - ov, B.FNP.y), pt(cfAt(frontHemY) - ov, frontHemY))], step: "s8", label: "خط دوخت سجاف" });
    }
    // دکمه‌ها / جادکمه‌ها روی CF
    let y = B.FNP.y + S.topButton;
    let n = 0;
    while (y < frontHemY - 12 && n < 12) {
      const x = cfAt(y);
      if (side === "R") marks.push({ kind: "button", segs: [line(pt(x - 0.5, y), pt(x + 0.5, y)), line(pt(x, y - 0.5), pt(x, y + 0.5))], step: "s8" });
      else marks.push({ kind: "hole", segs: [line(pt(x, y - 0.35), pt(x, y + 0.35 + 1.0))], step: "s8" });
      y += S.buttonGap;
      n++;
    }
    if (side === "L" && S.pocket) {
      const cx = W - Cw / 2 - eC / 2;
      const top = chestY - 3;
      marks.push({ kind: "place", segs: [line(pt(cx - S.pocketW / 2, top), pt(cx + S.pocketW / 2, top)), line(pt(cx - S.pocketW / 2, top), pt(cx - S.pocketW / 2, top + 1)), line(pt(cx + S.pocketW / 2, top), pt(cx + S.pocketW / 2, top + 1))], step: "s10", label: "جای جیب" });
    }
    return {
      id: side === "R" ? "frontR" : "frontL",
      name: side === "R" ? "جلوی راست (دکمه)" : "جلوی چپ (جادکمه)",
      cut: side === "R" ? "۱ عدد — سمت راستِ پوشنده، رو به بالا" : "۱ عدد — سمت چپِ پوشنده (قرینه)",
      fold: false, fuse: side === "L" && S.placketStyle !== "separate", edges, marks, step: "s8",
    };
  };
  // راست: هم‌پوشانی + ۲ × عرض سجاف؛ چپ: هم‌پوشانی + ۳ × عرض سجاف (یا جدا)
  const frontR = buildFront(ov + 2 * pw, [ov, ov + pw], "R");
  const frontL = S.placketStyle === "separate" ? buildFront(-ov, [], "L") : buildFront(ov + 3 * pw, [ov, ov + pw, ov + 2 * pw], "L");
  pieces.push(frontR, mirrorPiece(frontL));
  R("extR", "لبهٔ جلوی راست از CF", "هم‌پوشانی + ۲×سجاف", ov + 2 * pw, SRC("Add only two times 3 cm to the overlap of 1.5 cm", URL_MUSICIANS), "s8");
  R("extL", "لبهٔ جلوی چپ از CF", S.placketStyle === "separate" ? "سجاف جدا: CF − هم‌پوشانی" : "هم‌پوشانی + ۳×سجاف", S.placketStyle === "separate" ? -ov : ov + 3 * pw, SRC("mirror the buttonstand three times to the outside", URL_MUSICIANS2), "s8");
  R("btn1", "دکمهٔ اول زیر خط یقه", "", S.topButton, SRC("۶ سانت", URL_MUSICIANS), "s8");
  R("btnGap", "فاصلهٔ دکمه‌ها", "", S.buttonGap, SRC("۹٫۵ (در مقالهٔ دوم ۹٫۲ — ناهمخوان)", URL_MUSICIANS), "s8");
  if (S.placketStyle === "separate") {
    const L = dist(pt(W, B.FNP.y), pt(cfAt(frontHemY), frontHemY)) + (cfAdd > 0 ? 0 : 0);
    const Lc = pathLen(frontL.edges.find((e) => e.name === "لبهٔ جلو")!.segs);
    const w2 = 2 * pw;
    pieces.push({
      id: "placket", name: "سجاف جادکمه (جدا)", cut: "۱ عدد + لایی", fold: false, fuse: true, step: "s8",
      edges: [
        { segs: [line(pt(0, 0), pt(w2, 0))], kind: "small", name: "سر" },
        { segs: [line(pt(w2, 0), pt(w2, Lc))], kind: "small", name: "لبه" },
        { segs: [line(pt(w2, Lc), pt(0, Lc))], kind: "small", name: "پایین" },
        { segs: [line(pt(0, Lc), pt(0, 0))], kind: "seam", name: "درز به جلو" },
      ],
      marks: [
        { kind: "foldline", segs: [line(pt(pw, 0), pt(pw, Lc))], step: "s8" },
        { kind: "grain", segs: [line(pt(pw / 2, 3), pt(pw / 2, Math.max(6, L - 3)))], step: "s8" },
      ],
    });
  }

  // ————— آستین —————
  const backAh = pathLen([B.yokeArm, B.backArmLow]);
  const frontAh = pathLen([B.frontArmUp, B.frontArmLow]);
  const Ac = backAh + frontAh;
  R("Ac", "دور حلقه (اندازه از الگو)", "یوک+پشت + جلو", Ac, DOC("Ac روی الگوی متصل اندازه می‌شود"), "s7");
  const capDoc = Ac / 3 - 6;
  R("capDoc", "ارتفاع کاپ جذب تخت", "Ac/3 − 6", capDoc, DOC("Fundamentals Menswear: آستین تخت جذب"), "s7");
  const capH = R("capH", "ارتفاع کاپ نهایی", `Ac/3 − 6 ${S.capAdjust >= 0 ? "+" : "−"} ${Math.abs(S.capAdjust)}${cond ? " − 2 (رهبر)" : ""}`, Math.max(4, capDoc + S.capAdjust - (cond ? 2 : 0)),
    S.fit === "slim" && S.capAdjust === 0 && !cond ? DOC("Ac/3 − 6") : ASM("فرم معمولی/آزاد کاپ کوتاه‌تر (منبع رهبر: «کاپ به‌طور محسوس کوتاه‌تر»)"), "s7");
  const capE = S.capEase;
  const capSeg = (w: number, sign: 1 | -1, hollow: number): Seg => cubic(pt(0, 0), pt(sign * w * 0.5, 0), pt(sign * w * hollow, capH), pt(sign * w, capH));
  const solveW = (target: number, sign: 1 | -1, hollow: number) => {
    let a = 1;
    let b = 60;
    for (let i = 0; i < 60; i++) {
      const m = (a + b) / 2;
      if (arcLen(capSeg(m, sign, hollow)) < target) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };
  const wf = solveW(frontAh + capE / 2, 1, 0.6);
  const wb = solveW(backAh + capE / 2, -1, 0.5);
  const capF = capSeg(wf, 1, 0.6);
  const capB = capSeg(wb, -1, 0.5);
  R("bicep", "پهنای آستین (زیر بغل)", "wf + wb", wf + wb, ASM("نتیجهٔ حل طول کاپ"), "s7");
  if (wf + wb < M.Bg + 3) warnings.push(`پهنای آستین ${(wf + wb).toFixed(1)} از دور بازو + ۳ کمتر است؛ کاپ را کوتاه‌تر کنید.`);
  const cuffCirc = R("cuffCirc", "دور تمام‌شدهٔ مچ", `Wrg + ${S.cuffEase}`, M.Wrg + S.cuffEase, ASM("آزادی مچ"), "s9");
  const pleatTotal = S.pleatCount * S.pleatIntake;
  const hemW = R("hemW", "دهانهٔ آستین", "دور مچ + پیلی‌ها", cuffCirc + pleatTotal, DOC("۲ پیلی × ۲٫۵"), "s9");
  const SL = R("SL", "قد آستین روی الگو", `Slg + ${S.sleeveBlouse} − پهنای مچ`, M.Slg + S.sleeveBlouse - S.cuffH, ASM("Slg تا مچ؛ مچ جدا و کمی پف"), "s7");
  const x0 = (wf - wb) / 4;
  const hb = pt(x0 - hemW / 2, 0);
  const hf = pt(x0 + hemW / 2, 0);
  const Lb = Math.hypot(hb.x + wb, SL - capH);
  const Lf = Math.hypot(hf.x - wf, SL - capH);
  const Lseam = (Lb + Lf) / 2;
  hb.y = capH + Math.sqrt(Math.max(1, Lseam * Lseam - (hb.x + wb) ** 2));
  hf.y = capH + Math.sqrt(Math.max(1, Lseam * Lseam - (hf.x - wf) ** 2));
  const hemLine = line(hf, hb);
  const slitAt = 0.25;
  const slitP = add(hb, sub(hf, hb), slitAt);
  const sleeveMarks: Mark[] = [
    { kind: "grain", segs: [line(pt(0, 3), pt(0, Math.min(hb.y, hf.y) - 4))], step: "s7" },
    { kind: "guide", segs: [line(pt(-wb, capH), pt(wf, capH))], step: "s7", label: "خط زیر بغل" },
    { kind: "stitch", segs: [line(slitP, add(slitP, pt(0, -S.slitLen)))], step: "s9", label: "چاک" },
  ];
  const hu = unit(sub(hf, hb));
  for (let k = 0; k < S.pleatCount; k++) {
    const a = add(slitP, hu, 2.5 + k * (S.pleatIntake + 2));
    const b2 = add(a, hu, S.pleatIntake);
    sleeveMarks.push({ kind: "pleat", segs: [line(a, add(a, pt(0, -2.5))), line(b2, add(b2, pt(0, -2.5)))], step: "s9", label: "پیلی" });
  }
  // چرت‌ها: جلو تکی در طول معادل Pf، پشت دوتایی در Pb
  const lenF = arcLen(B.frontArmLow) * (1 + capE / 2 / frontAh);
  const lenB = arcLen(B.backArmLow) * (1 + capE / 2 / backAh);
  const onCap = (seg: Seg, fromEnd: number) => {
    const r = reverse(seg);
    let a = 0;
    let b = 1;
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (arcLen(r, 0, m) < fromEnd) a = m;
      else b = m;
    }
    return { p: at(r, a), t: tangent(r, a) };
  };
  const nf = onCap(capF, lenF);
  sleeveMarks.push({ kind: "notch", segs: [line(nf.p, add(nf.p, perpR(nf.t), 0.5))], step: "s7" });
  const nb = onCap(capB, lenB);
  for (const o of [-0.35, 0.35]) {
    const p0 = add(nb.p, nb.t, o);
    sleeveMarks.push({ kind: "notch", segs: [line(p0, add(p0, perpL(nb.t), 0.5))], step: "s7" });
  }
  sleeveMarks.push({ kind: "notch", segs: [line(pt(0, 0), pt(0, 0.5))], step: "s7" });
  pieces.push({
    id: "sleeve", name: "آستین", cut: "۲ عدد جفت قرینه", fold: false, fuse: false, step: "s7",
    edges: [
      { segs: [capF], kind: "seam", name: "کاپ جلو" },
      { segs: [line(pt(wf, capH), hf)], kind: "seam", name: "درز زیر آستین جلو" },
      { segs: [hemLine], kind: "seam", name: "دهانهٔ آستین" },
      { segs: [line(hb, pt(-wb, capH))], kind: "seam", name: "درز زیر آستین پشت" },
      { segs: [reverse(capB)], kind: "seam", name: "کاپ پشت" },
    ],
    marks: sleeveMarks,
  });

  // ————— پلاکت برجی و زیرپلاکت —————
  const tw = S.cuffOverlap;
  const tl = S.slitLen + 3.5;
  pieces.push({
    id: "towerBig", name: "پلاکت برجی (رو)", cut: "۲ عدد جفت قرینه", fold: false, fuse: false, step: "s9",
    edges: [
      { segs: [line(pt(0, tl + 1.5), pt(0, 1.5)), line(pt(0, 1.5), pt(tw, 0)), line(pt(tw, 0), pt(2 * tw, 1.5)), line(pt(2 * tw, 1.5), pt(2 * tw, tl + 1.5))], kind: "small", name: "برج" },
      { segs: [line(pt(2 * tw, tl + 1.5), pt(0, tl + 1.5))], kind: "seam", name: "دهانه" },
    ],
    marks: [
      { kind: "foldline", segs: [line(pt(tw, 1.5), pt(tw, tl + 1.5))], step: "s9" },
      { kind: "stitch", segs: [line(pt(0, tl + 1.5 - S.slitLen), pt(2 * tw, tl + 1.5 - S.slitLen))], step: "s9", label: "سر چاک" },
      { kind: "grain", segs: [line(pt(tw / 2, 3), pt(tw / 2, tl - 1))], step: "s9" },
    ],
  });
  const uw = 1.2;
  pieces.push({
    id: "towerSmall", name: "زیرپلاکت چاک", cut: "۲ عدد", fold: false, fuse: false, step: "s9",
    edges: [
      { segs: [line(pt(0, S.slitLen), pt(0, 0)), line(pt(0, 0), pt(2 * uw, 0)), line(pt(2 * uw, 0), pt(2 * uw, S.slitLen))], kind: "small", name: "زیرپلاکت" },
      { segs: [line(pt(2 * uw, S.slitLen), pt(0, S.slitLen))], kind: "seam", name: "دهانه" },
    ],
    marks: [{ kind: "foldline", segs: [line(pt(uw, 0), pt(uw, S.slitLen))], step: "s9" }],
  });

  // ————— مچ —————
  const Lcuff = cuffCirc + S.cuffOverlap;
  const ch = S.cuffH;
  pieces.push({
    id: "cuff", name: "مچ", cut: "۴ عدد (۲ با لایی)", fold: false, fuse: true, step: "s9",
    edges: [
      { segs: [line(pt(0, 0), pt(Lcuff, 0))], kind: "seam", name: "درز مچ به آستین" },
      { segs: [line(pt(Lcuff, 0), pt(Lcuff, ch)), line(pt(Lcuff, ch), pt(0, ch)), line(pt(0, ch), pt(0, 0))], kind: "small", name: "لبهٔ مچ" },
    ],
    marks: [
      { kind: "hole", segs: [line(pt(S.cuffOverlap / 2 - 0.2, ch / 2), pt(S.cuffOverlap / 2 + 1.4, ch / 2))], step: "s9" },
      { kind: "button", segs: [line(pt(Lcuff - S.cuffOverlap / 2 - 0.5, ch / 2), pt(Lcuff - S.cuffOverlap / 2 + 0.5, ch / 2)), line(pt(Lcuff - S.cuffOverlap / 2, ch / 2 - 0.5), pt(Lcuff - S.cuffOverlap / 2, ch / 2 + 0.5))], step: "s9" },
      { kind: "notch", segs: [line(pt(S.cuffOverlap, 0), pt(S.cuffOverlap, 0.5))], step: "s9" },
      { kind: "grain", segs: [line(pt(3, ch / 2), pt(Lcuff - 3, ch / 2))], step: "s9" },
    ],
  });

  // ————— پایهٔ یقه (محلی: y بالا، سپس قرینه به y پایین) —————
  const Lh = B.neckHalf;
  const flip = (p: P) => pt(p.x, -p.y);
  const rise14 = 1.4;
  const standFor = (delta: number) => {
    const q = Lh / 4;
    const cfP = pt(Lh, rise14);
    const s1 = line(pt(-delta, 0), pt(q, 0));
    const s2 = cubic(pt(q, 0), pt(q + (Lh - q) * 0.5, 0), pt(Lh - (Lh - q) * 0.2, rise14 * 0.75), cfP);
    return { s1, s2, len: arcLen(s1) + arcLen(s2) };
  };
  let delta = 0;
  for (let i = 0; i < 8; i++) delta += Lh - standFor(delta).len;
  const st = standFor(delta);
  const cfP = st.s2.b;
  const tcf = tangent(st.s2, 1);
  const ncf = perpL(tcf).y > 0 ? perpL(tcf) : perpR(tcf);
  const cfTop = add(cfP, ncf, S.standCF);
  const E = add(cfP, tcf, S.overlap);
  const ET = add(cfTop, tcf, S.overlap * 0.55);
  const cbTop = pt(-delta, S.standCB);
  const topEdge = cubic(cbTop, pt(Lh * 0.45, S.standCB), add(cfTop, tcf, -Lh * 0.25), cfTop);
  const standTopLen = arcLen(topEdge);
  R("stand", "طول نصف پایه یقه", "= نصف خط یقهٔ تنه", Lh, SRC("½ طول خط یقه روی خط مبنا؛ اصلاح فقط در CB", URL_MUSICIANS), "s6");
  pieces.push({
    id: "stand", name: "پایهٔ یقه", cut: "۲ عدد روی تا (۱ با لایی)", fold: true, fuse: true, step: "s6",
    edges: [
      { segs: [line(pt(-delta, 0), pt(-delta, S.standCB))].map((s) => mapFlip(s, flip)), kind: "fold", name: "CB تا" },
      { segs: [mapFlip(topEdge, flip)], kind: "small", name: "لبهٔ بالای پایه" },
      { segs: [line(cfTop, ET), cubic(ET, add(ET, tcf, S.overlap * 0.4), add(E, ncf, S.standCF * 0.55), E)].map((s) => mapFlip(s, flip)), kind: "small", name: "سر پایه" },
      { segs: [line(E, cfP), reverse(st.s2), reverse(st.s1)].map((s) => mapFlip(s, flip)), kind: "seam", name: "درز پایه به تنه" },
    ],
    marks: [
      { kind: "guide", segs: [mapFlip(line(cfP, cfTop), flip)], step: "s6", label: "CF" },
      { kind: "hole", segs: [mapFlip(line(add(add(cfP, ncf, S.standCF / 2), tcf, 0.3), add(add(cfP, ncf, S.standCF / 2), tcf, -1.3)), flip)], step: "s6" },
      { kind: "notch", segs: [mapFlip(line(at(st.s2, 0), add(at(st.s2, 0), pt(0, 0.5))), flip)], step: "s6" },
      { kind: "grain", segs: [mapFlip(line(pt(-delta + 1.5, S.standCB / 2), pt(Lh * 0.6, S.standCB / 2)), flip)], step: "s6" },
    ],
  });

  // ————— برگردان یقه —————
  const cw = S.collarStyle === "spread" ? Math.min(S.collarW, 4.2) : S.collarW;
  const roll = S.collarRoll;
  const collarFor = (dc: number) => {
    const q = standTopLen * 0.4;
    const s1 = line(pt(-dc, 0), pt(q, 0));
    const s2 = cubic(pt(q, 0), pt(q + (standTopLen - q) * 0.5, 0), pt(standTopLen - (standTopLen - q) * 0.15, roll * 0.7), pt(standTopLen, roll));
    return { s1, s2, len: arcLen(s1) + arcLen(s2) };
  };
  let dc = 0;
  for (let i = 0; i < 8; i++) dc += standTopLen - collarFor(dc).len;
  const co = collarFor(dc);
  const ang = ((S.collarStyle === "spread" ? 2 : 22) * Math.PI) / 180;
  const cEnd = co.s2.b;
  const tipP = add(cEnd, pt(Math.sin(ang), Math.cos(ang)), S.collarPoint);
  const cbOuter = pt(-dc, cw + roll);
  const outer = cubic(cbOuter, pt(standTopLen * 0.5, cw + roll), add(tipP, pt(-3, 0.4)), tipP);
  R("collarW", "عرض برگردان CB", S.collarStyle === "spread" ? "یقهٔ باز" : "یقهٔ تجاری", cw, SRC("۰٫۷ گردش + ۴٫۵ عرض (باز ۴٫۲)", URL_MUSICIANS), "s6");
  pieces.push({
    id: "collar", name: "برگردان یقه", cut: "۲ عدد روی تا (۱ با لایی)", fold: true, fuse: true, step: "s6",
    edges: [
      { segs: [mapFlip(line(cbOuter, pt(-dc, 0)), flip)], kind: "fold", name: "CB تا" },
      { segs: [co.s1, co.s2].map((s) => mapFlip(s, flip)), kind: "seam", name: "درز برگردان به پایه" },
      { segs: [mapFlip(line(cEnd, tipP), flip)], kind: "small", name: "لبهٔ جلوی یقه" },
      { segs: [mapFlip(reverse(outer), flip)], kind: "small", name: "لبهٔ بیرونی" },
    ],
    marks: [
      { kind: "grain", segs: [mapFlip(line(pt(-dc + 1.5, (cw + roll) / 2), pt(standTopLen * 0.5, (cw + roll) / 2)), flip)], step: "s6" },
      { kind: "notch", segs: [mapFlip(line(cEnd, add(cEnd, pt(0, 0.5))), flip)], step: "s6" },
    ],
  });

  // ————— جیب —————
  if (S.pocket) {
    const pW = S.pocketW;
    const pH = S.pocketH;
    const f = 3;
    pieces.push({
      id: "pocket", name: "جیب سینه", cut: "۱ عدد (جلوی چپ)", fold: false, fuse: false, step: "s10",
      edges: [
        { segs: [line(pt(0, -f), pt(pW, -f))], kind: "hem", name: "لبهٔ بالای جیب" },
        { segs: [line(pt(pW, -f), pt(pW, pH - 1.5)), line(pt(pW, pH - 1.5), pt(pW / 2, pH)), line(pt(pW / 2, pH), pt(0, pH - 1.5)), line(pt(0, pH - 1.5), pt(0, -f))], kind: "seam", name: "دور جیب" },
      ],
      marks: [
        { kind: "foldline", segs: [line(pt(0, 0), pt(pW, 0))], step: "s10" },
        { kind: "grain", segs: [line(pt(pW / 2, 1.5), pt(pW / 2, pH - 3))], step: "s10" },
      ],
    });
  }

  return {
    M, S, figure, rows, pieces, warnings,
    target: {
      halfEase: Eh, chest: M.Cg + 2 * Eh, waist: Math.max(waistT, 0), hip: hipT, neckline: necklineT, capEase: capE, cuffCirc, pleatTotal,
      dart, pleatBack, Cg: M.Cg, Hg: M.Hg, Bg: M.Bg,
    },
    levels: { chestY, waistY, hipY, hemY, yokeY },
    frame: { Bw, Sw, Cw, W, sideX },
  };
}

function mapFlip(s: Seg, f: (p: P) => P): Seg {
  return s.k === "L" ? line(f(s.a), f(s.b)) : cubic(f(s.a), f(s.c1), f(s.c2), f(s.b));
}

/** قرینهٔ افقی یک قطعه (جلوی چپ) با حفظ جهت گردش لبه‌ها */
export function mirrorPiece(p: PieceDraft): PieceDraft {
  const f = (q: P) => pt(-q.x, q.y);
  const m = (s: Seg) => mapFlip(s, f);
  return {
    ...p,
    edges: [...p.edges].reverse().map((e) => ({ ...e, segs: [...e.segs].reverse().map((s) => reverse(m(s))) })),
    marks: p.marks.map((k) => ({ ...k, segs: k.segs.map(m) })),
  };
}

export const mulP = mul;
