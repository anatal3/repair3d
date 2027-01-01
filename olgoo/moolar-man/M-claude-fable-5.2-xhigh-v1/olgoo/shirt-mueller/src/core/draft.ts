/**
 * موتور الگوی پیراهن مردانه به روش مولر (M. Müller & Sohn).
 * همه‌چیز خط دوخت خالص است؛ جای دوخت فقط در seam.ts اضافه می‌شود.
 * قاب ترسیم: مبدأ = مهرهٔ گردن (W)، x از وسط پشت به سمت وسط جلو، y رو به پایین، واحد cm.
 * این موتور فقط بلوک مردانه است؛ هیچ فرمول زنانه‌ای (روش آلدریچ) در آن نیست.
 */
import {
  type P, type Seg, add, arcLen, at, atLength, cubic, dist, lerp, line, mapPath, mirrorX, pathLen, poly, pt, quad,
  revPath, rotate, signedArea, split, splitPathAtLine, sub, tAtX, tangent, unit,
} from "./bezier";
import { type Aux, type Figure, type Measures, type Params, type Settings, auxFormulas, figureOf } from "./fields";

export type EdgeKind = "seam" | "curve" | "hem" | "fold" | "raw";
export interface Edge {
  id: string;
  kind: EdgeKind;
  segs: Seg[];
}
export type LineStyle = "fold" | "guide" | "pleat" | "slit" | "place" | "cf";
export interface MarkLine {
  segs: Seg[];
  style: LineStyle;
  label?: string;
}
export interface Notch {
  p: P;
  /** بردار یکّهٔ رو به بیرون قطعه */
  n: P;
  double?: boolean;
}
export interface Hole {
  p: P;
  dir: P;
  len: number;
}
export type PieceId =
  | "back" | "yoke" | "frontR" | "frontL" | "plkL" | "plkR" | "sleeve" | "towerO" | "towerU" | "cuff" | "stand" | "collar" | "pocket";
export interface PieceDef {
  id: PieceId;
  name: string;
  /** قطعه‌های هم‌برگ با هم کاشی می‌شوند */
  sheet: string;
  color: string;
  step: string;
  edges: Edge[];
  lines: MarkLine[];
  notches: Notch[];
  buttons: P[];
  holes: Hole[];
  grain: [P, P];
  /** متن تعداد برش */
  cut: string;
  cutN: number;
  interfacing: string;
  notes: string[];
  labelAt: P;
}
export interface BlockLine {
  segs: Seg[];
  step: string;
  kind: "guide" | "main";
}
export interface BlockPoint {
  p: P;
  name: string;
  step: string;
}
export interface Calc {
  bw: number; sw: number; cw: number; W: number; xs: number;
  sdRaw: number; sd: number; waistY: number; hipY: number; len: number; rise: number; bellyDrop: number;
  nw: number; neckDepth: number; neckTarget: number; neckClamped: boolean;
  Ls: number; shExt: number; shExtAuto: boolean; yokeY: number;
  wi: number; hi: number;
  target: { chest: number; waist: number; hip: number };
  AHf: number; AHb: number; Ac: number; capH: number; capAuto: boolean; wf: number; wb: number; sleeveLen: number;
  hemW: number; cuffLen: number; cuffClosed: number; pleats: number; stripLen: number;
  standShift: number; cfLen: number; nButtons: number;
}
export interface Draft {
  M: Measures;
  P: Params;
  S: Settings;
  aux: Aux;
  fig: { id: Figure; label: string };
  calc: Calc;
  pieces: PieceDef[];
  block: { lines: BlockLine[]; points: BlockPoint[] };
  warnings: string[];
}

const COLOR = { back: "#1D5AA6", front: "#BC2F4A", sleeve: "#0C7458", collar: "#6B3FA0", detail: "#8A5A00" };
const vS = (a: P, b: P, k = 0.4): Seg => cubic(a, pt(a.x, a.y + k * (b.y - a.y)), pt(b.x, b.y - k * (b.y - a.y)), b);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const outN = (t: P): P => pt(t.y, -t.x);

/** دور قطعه را ساعت‌گرد (روی صفحه) می‌کند تا «بیرون» همیشه سمت چپ حرکت باشد */
export function orient(edges: Edge[]): Edge[] {
  const all = edges.flatMap((e) => e.segs);
  if (signedArea(all) >= 0) return edges;
  return edges.map((e) => ({ ...e, segs: revPath(e.segs) })).reverse();
}
export const edgeOf = (p: PieceDef, id: string): Seg[] => p.edges.find((e) => e.id === id)?.segs ?? [];
export const outline = (p: PieceDef): Seg[] => p.edges.flatMap((e) => e.segs);

function solve(f: (x: number) => number, target: number, lo: number, hi: number): { x: number; clamped: boolean } {
  if (f(lo) >= target) return { x: lo, clamped: true };
  if (f(hi) <= target) return { x: hi, clamped: true };
  for (let i = 0; i < 70; i++) {
    const m = (lo + hi) / 2;
    if (f(m) < target) lo = m;
    else hi = m;
  }
  return { x: (lo + hi) / 2, clamped: false };
}

export function buildDraft(M: Measures, P: Params, S: Settings): Draft {
  const warnings: string[] = [];
  const aux = auxFormulas(M, S.blend112, P.abwDed);
  const fig = figureOf(M.chest, M.waist);

  // ——— اندازه‌های نهایی: آزادی پیش از ترسیم روی سه بخش پخش می‌شود ———
  const norm = 100 / Math.max(100, P.shB + P.shS);
  const shB = P.shB * norm;
  const shS = P.shS * norm;
  const bw = aux.Bw + (P.e * shB) / 100;
  const sw = aux.Sw + (P.e * shS) / 100;
  const cw = aux.Cw + (P.e * (100 - shB - shS)) / 100;
  const W = bw + sw + cw;
  const xs = W / 2; // درز پهلو: ¼ Cg + ¼ آزادی کل
  const sdRaw = M.sd ?? aux.Sd;
  const sd = sdRaw + P.sdEase;
  const waistY = (M.bwl ?? aux.Bwl) + P.bwlEase;
  const hipY = waistY + P.hipDepth;
  let len = P.len > 0 ? P.len : Math.round(0.44 * M.height * 2) / 2;
  if (len < hipY + 1) {
    len = hipY + 1;
    warnings.push("قد پیراهن از خط باسن کوتاه‌تر بود و تا زیر خط باسن بلند شد.");
  }
  const rise = clamp(P.hemRise, 0, len - hipY - 0.5);
  const bellyDrop = M.waist > M.chest ? clamp(P.bellyK * (M.waist - M.chest), 0, 4) : 0;

  // ——— پشت: یقه و سرشانه ———
  const nw = aux.Nw + P.nwAdd;
  const O = pt(0, 0);
  const HS = pt(nw, -P.neckRise);
  const ub = unit(sub(pt(bw, P.shSlope), HS));
  const yft = P.ahDed; // خط بالای جلو: عمق نهایی حلقه بالای خط سینه
  const FN = pt(W - nw, yft);
  const uf = unit(pt(-(cw - nw), P.frontDrop));
  // سرشانهٔ جلو هم‌طول پشت است و باید دست‌کم ۰٫۸ سانت از خط کارور بیرون بزند تا حلقه به آن مماس شود
  const extMin = ((cw + 0.8 - nw) / -uf.x) * ub.x - (bw - nw);
  const shExt = Math.max(P.shExt, extMin);
  const shExtAuto = extMin > P.shExt + 1e-9;
  const Ls = (bw + shExt - nw) / ub.x;
  const Sb = add(HS, ub, Ls);
  const Sf = add(FN, uf, Ls);
  const nb = pt(ub.y, -ub.x);
  const backNeck = cubic(O, pt(nw * 0.6, 0), add(HS, nb, -P.neckRise * 0.85), HS);

  // ——— حلقهٔ پشت ———
  const G = pt(Math.min(bw + 1.5, xs - 1), sd - sd / 4);
  const Tb = pt(bw, Sb.y + 0.6 * (G.y - Sb.y));
  const U = pt(xs, sd);
  const dn = pt(-ub.y, ub.x);
  const l1 = dist(Sb, Tb);
  const h1 = ub.y > 1e-6 ? Math.min(0.35 * l1, (0.9 * shExt) / ub.y) : 0.35 * l1;
  const tg = unit(sub(U, Tb));
  const l2 = dist(Tb, G);
  const l3 = dist(G, U);
  const backArm: Seg[] = [
    cubic(Sb, add(Sb, dn, h1), pt(Tb.x, Tb.y - 0.35 * l1), Tb),
    cubic(Tb, pt(Tb.x, Tb.y + 0.4 * l2), add(G, tg, -0.3 * l2), G),
    cubic(G, add(G, tg, 0.35 * l3), pt(U.x - 0.45 * (U.x - G.x), U.y), U),
  ];

  // ——— حلقه و یقهٔ جلو ———
  const F = pt(W - cw, sd - sw / 4);
  const pf = pt(uf.y, -uf.x);
  const lf = dist(Sf, F);
  const hf1 = Math.min(0.35 * lf, (0.9 * (F.x - Sf.x)) / Math.max(pf.x, 1e-6));
  const frontArm: Seg[] = [
    cubic(Sf, add(Sf, pf, hf1), pt(F.x, F.y - 0.35 * lf), F),
    cubic(F, pt(F.x, F.y + 0.55 * (U.y - F.y)), pt(U.x + 0.45 * (F.x - U.x), U.y), U),
  ];
  const neckTarget = M.neck + P.collarEase;
  const mkNeck = (d: number) => cubic(FN, add(FN, pf, 0.5 * d), pt(W - 0.55 * nw, yft + d), pt(W, yft + d));
  const nd = solve((d) => arcLen(mkNeck(d)), neckTarget / 2 - arcLen(backNeck), 2, 18);
  if (nd.clamped) warnings.push("گودی یقهٔ جلو به حد رسید؛ خط یقه با دور گردن + آزادی برابر نشد.");
  const frontNeck = mkNeck(nd.x);
  const CFn = pt(W, yft + nd.x);

  // ——— پهلو و دامن ———
  const wi = Math.min(P.waistIn, (W - M.waist / 2 - P.minWaist) / 2);
  const hipHalf = Math.max(W, M.hip / 2 + P.minHip, W - 2 * wi);
  const hi = (hipHalf - W) / 2;
  const Wb = pt(xs - wi, waistY);
  const Hb = pt(xs + hi, hipY);
  const Eb = pt(xs + hi, len - rise);
  const sideB: Seg[] = [vS(U, Wb), vS(Wb, Hb), line(Hb, Eb)];
  const hemB = cubic(Eb, pt(Eb.x * 0.55, Eb.y), pt(Eb.x * 0.35, len), pt(0, len));
  const mir = (p: P) => pt(W - p.x, p.y);
  const sideF = mapPath(sideB, mir); // U → Ef
  const Ef = mir(Eb);
  const CFh = pt(W, len + bellyDrop);
  const hemF = cubic(CFh, pt(W - Eb.x * 0.35, CFh.y), pt(Ef.x + Eb.x * 0.45, Ef.y), Ef);

  // ——— یوک و جابه‌جایی درز سرشانه ———
  const yokeY = clamp(P.yoke, Sb.y + 1.5, G.y - 0.5);
  const cutB = splitPathAtLine(backArm, pt(0, yokeY), pt(1, 0));
  const armUp = cutB ? cutB[0] : [];
  const armLow = cutB ? cutB[1] : backArm;
  const A = armLow[0].a;
  let neckStrip: Seg[] = [];
  let neckRest: Seg[] = [frontNeck];
  let armStrip: Seg[] = [];
  let armRest: Seg[] = frontArm;
  if (P.shift > 0.05) {
    const p0 = add(FN, pf, P.shift);
    const a = splitPathAtLine([frontNeck], p0, uf);
    const b = splitPathAtLine(frontArm, p0, uf);
    if (a && b) {
      [neckStrip, neckRest] = a;
      [armStrip, armRest] = b;
    } else warnings.push("جابه‌جایی سرشانه انجام نشد؛ خط موازی به یقه یا حلقه نرسید.");
  }
  const Nx = neckRest[0].a;
  const Ax = armRest[0].a;
  const ang = Math.atan2(ub.y, ub.x) - Math.atan2(uf.y, uf.x);
  const R = (p: P): P => rotate(pt(p.x - FN.x + HS.x, p.y - FN.y + HS.y), HS, ang);

  const pieces: PieceDef[] = [];
  const base = { lines: [] as MarkLine[], notches: [] as Notch[], buttons: [] as P[], holes: [] as Hole[], interfacing: "" };

  // ——— قطعهٔ پشت ———
  {
    const nLow = pathLen(armLow);
    const notches: Notch[] = [{ p: Wb, n: pt(1, 0) }];
    if (nLow > P.notchB + 1) {
      const q = atLength(armLow, nLow - P.notchB);
      notches.push({ p: q.p, n: outN(q.t), double: true });
    }
    pieces.push({
      ...base, id: "back", name: "پشت", sheet: "back", color: COLOR.back, step: "s9",
      edges: orient([
        { id: "yoke", kind: "seam", segs: [line(pt(0, yokeY), A)] },
        { id: "armhole", kind: "curve", segs: armLow },
        { id: "side", kind: "seam", segs: sideB },
        { id: "hem", kind: "hem", segs: [hemB] },
        { id: "cb", kind: "fold", segs: [line(pt(0, len), pt(0, yokeY))] },
      ]),
      lines: [
        { segs: [line(pt(0, sd), U)], style: "guide", label: "خط سینه" },
        { segs: [line(pt(0, waistY), Wb)], style: "guide", label: "خط کمر" },
        { segs: [line(pt(0, hipY), Hb)], style: "guide", label: "خط باسن" },
      ],
      notches,
      grain: [pt(xs * 0.45, sd + 4), pt(xs * 0.45, len - 8)],
      cut: "۱ عدد روی دولای پارچه", cutN: 1,
      notes: ["وسط پشت روی تای پارچه", "راه پارچه موازی وسط پشت"],
      labelAt: pt(xs * 0.5, sd + 12),
    });
  }
  // ——— یوک ———
  {
    const rs = mapPath(armStrip, R);
    pieces.push({
      ...base, id: "yoke", name: "یوک (سرشانه)", sheet: "yoke", color: COLOR.back, step: "s9",
      edges: orient([
        { id: "cb", kind: "fold", segs: [line(pt(0, yokeY), O)] },
        { id: "neck", kind: "curve", segs: [backNeck, ...mapPath(neckStrip, R)] },
        { id: "shoulder", kind: "seam", segs: [line(R(Nx), R(Ax))] },
        { id: "armhole", kind: "curve", segs: [...revPath(rs), ...armUp] },
        { id: "yoke", kind: "seam", segs: [line(A, pt(0, yokeY))] },
      ]),
      lines: P.shift > 0.05 ? [{ segs: [line(HS, Sb)], style: "guide", label: "خط سرشانهٔ اصلی" }] : [],
      notches: [{ p: Sb, n: outN(dn) }],
      grain: [pt(nw + 2, yokeY - 2), pt(Math.max(nw + 6, bw - 3), yokeY - 2)],
      cut: "۲ عدد روی دولا (رو و آستر)", cutN: 2,
      notes: ["وسط پشت روی تای پارچه", "راه پارچه افقی، موازی درز یوک", "چرت حلقه = سر کاپ آستین"],
      labelAt: pt(bw * 0.5, yokeY * 0.45),
    });
  }

  // ——— جلوها و سجاف‌ها ———
  const ov = P.ov;
  const cutN = splitPathAtLine(neckRest, pt(W - ov, 0), pt(0, 1));
  const B: Seg[] = [...(cutN ? cutN[1] : neckRest), line(CFn, pt(W + ov, CFn.y))];
  const M1 = mirrorX(B, W + ov);
  const M2 = mirrorX(M1, W + 3 * ov);
  const M3 = mirrorX(M2, W + 5 * ov);
  const btnY: number[] = [];
  for (let y = CFn.y + P.btnTop; y <= CFh.y - P.btnStop; y += P.btnGap) btnY.push(y);
  const cfLen = CFh.y - CFn.y;
  const mkFront = (k: 2 | 3): { edges: Edge[]; lines: MarkLine[]; notches: Notch[] } => {
    const tops = k === 2 ? [...M1, ...M2] : [...M1, ...M2, ...M3];
    const xo = W + ov + k * 2 * ov;
    const yTop = tops[tops.length - 1].b.y;
    const armR = revPath(armRest); // U → Ax
    const q = atLength(armR, Math.min(P.notchF, pathLen(armR) * 0.5));
    const lines: MarkLine[] = [
      { segs: [line(CFn, CFh)], style: "cf", label: "وسط جلو" },
      { segs: [line(pt(W - ov, at(B[0], 0).y), pt(W - ov, CFh.y))], style: "guide", label: "خط دوخت سجاف" },
      { segs: [line(pt(W + ov, CFn.y), pt(W + ov, CFh.y))], style: "fold", label: "تای ۱ (لبهٔ جلو)" },
      { segs: [line(pt(W + 3 * ov, M1[M1.length - 1].b.y), pt(W + 3 * ov, CFh.y))], style: "fold", label: "تای ۲" },
      { segs: [line(pt(Ef.x, sd), pt(W, sd))], style: "guide", label: "خط سینه" },
      { segs: [line(pt(W - Wb.x, waistY), pt(W, waistY))], style: "guide", label: "خط کمر" },
    ];
    if (k === 3) lines.push({ segs: [line(pt(W + 5 * ov, CFn.y), pt(W + 5 * ov, CFh.y))], style: "fold", label: "تای ۳" });
    return {
      edges: [
        { id: "shoulder", kind: "seam", segs: [line(Ax, Nx)] },
        { id: "neck", kind: "curve", segs: neckRest },
        { id: "plkTop", kind: "curve", segs: [line(CFn, pt(W + ov, CFn.y)), ...tops] },
        { id: "facing", kind: "raw", segs: [line(pt(xo, yTop), pt(xo, CFh.y))] },
        { id: "hem", kind: "hem", segs: [line(pt(xo, CFh.y), CFh), hemF] },
        { id: "side", kind: "seam", segs: revPath(sideF) },
        { id: "armhole", kind: "curve", segs: armR },
      ],
      lines,
      notches: [{ p: mir(Wb), n: pt(-1, 0) }, { p: q.p, n: outN(q.t) }],
    };
  };
  const fr = mkFront(2);
  pieces.push({
    ...base, id: "frontR", name: "جلوی راست (سمت دکمه)", sheet: "frontR", color: COLOR.front, step: "s10",
    edges: orient(fr.edges), lines: fr.lines, notches: fr.notches,
    buttons: btnY.map((y) => pt(W, y)),
    grain: [pt(W - cw * 0.5, sd + 4), pt(W - cw * 0.5, len - 8)],
    cut: "۱ عدد", cutN: 1, interfacing: "لایی سجاف: قطعهٔ «لایی سجاف دکمه»",
    notes: ["سمت راستِ پوشنده، از روی پارچه", "سجاف: هم‌پوشانی + ۲ × پهنای سجاف، دو بار تا", "راه پارچه موازی وسط جلو"],
    labelAt: pt(W - cw * 0.55, sd + 12),
  });
  {
    // سمت چپِ پوشنده: قرینه، با سه بار آینهٔ سجاف و جادکمه
    const fl = mkFront(3);
    const mx = (p: P) => pt(-p.x, p.y);
    const pk: MarkLine[] = [];
    if (S.pocket) {
      const x1 = W - P.pocketCF;
      const x0 = x1 - P.pocketW;
      const y0 = sd - P.pocketUp;
      pk.push({
        segs: poly([pt(x0, y0), pt(x1, y0), pt(x1, y0 + P.pocketH), pt((x0 + x1) / 2, y0 + P.pocketH + P.pocketTip), pt(x0, y0 + P.pocketH)], true),
        style: "place", label: "جای جیب",
      });
    }
    pieces.push({
      ...base, id: "frontL", name: "جلوی چپ (سمت جادکمه)", sheet: "frontL", color: COLOR.front, step: "s10",
      edges: orient(fl.edges.map((e) => ({ ...e, segs: mapPath(e.segs, mx) }))),
      lines: [...fl.lines, ...pk].map((l) => ({ ...l, segs: mapPath(l.segs, mx) })),
      notches: fl.notches.map((n) => ({ ...n, p: mx(n.p), n: mx(n.n) })),
      holes: btnY.map((y) => ({ p: pt(-W, y), dir: pt(0, 1), len: P.holeLen })),
      grain: [pt(-(W - cw * 0.5), sd + 4), pt(-(W - cw * 0.5), len - 8)],
      cut: "۱ عدد", cutN: 1, interfacing: "لایی سجاف: قطعهٔ «لایی سجاف جادکمه»",
      notes: ["سمت چپِ پوشنده، از روی پارچه", "سجاف: هم‌پوشانی + ۳ بار آینهٔ پهنای سجاف؛ به بیرون تا، دوخت، اتو به رو", "جادکمه‌ها عمودی روی وسط جلو"],
      labelAt: pt(-(W - cw * 0.55), sd + 12),
    });
  }
  const strip = (id: "plkL" | "plkR", name: string): PieceDef => ({
    ...base, id, name, sheet: "strips", color: COLOR.detail, step: "s10",
    edges: orient([{ id: "all", kind: "raw", segs: poly([pt(0, 0), pt(2 * ov, 0), pt(2 * ov, cfLen), pt(0, cfLen)], true) }]),
    grain: [pt(ov, 3), pt(ov, Math.max(6, cfLen - 3))],
    cut: "۱ عدد فقط از لایی", cutN: 1, interfacing: "فقط لایی",
    notes: ["بدون جای دوخت؛ روی سجاف اتو می‌شود"],
    labelAt: pt(ov, cfLen / 2),
  });
  pieces.push(strip("plkL", "لایی سجاف جادکمه (چپ)"), strip("plkR", "لایی سجاف دکمه (راست)"));

  // ——— آستین ———
  const AHf = pathLen(frontArm);
  const AHb = pathLen(backArm);
  const Ac = AHf + AHb;
  const capH0 = clamp(Ac / 3 - P.capK, 3, Ac * 0.36);
  const mkF = (w: number, h: number) => cubic(O, pt(0.42 * w, 0), pt(0.58 * w, h), pt(w, h));
  const mkB = (w: number, h: number) => cubic(pt(-w, h), pt(-0.65 * w, h), pt(-0.5 * w, 0), O);
  const widths = (h: number) => ({
    f: solve((w) => arcLen(mkF(w, h)), AHf + P.capEase / 2, 1, 70),
    b: solve((w) => arcLen(mkB(w, h)), AHb + P.capEase / 2, 1, 70),
  });
  // اگر پهنای آستین به «دور بازو + آزادی» نرسد، قد تاج کم می‌شود (تاج کوتاه‌تر = آستین پهن‌تر)
  let capH = capH0;
  let ws = widths(capH);
  const needW = M.arm + P.armEase;
  if (ws.f.x + ws.b.x < needW && capH > 3) {
    let lo = 3;
    let hi = capH;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      const t = widths(mid);
      if (t.f.x + t.b.x >= needW) lo = mid;
      else hi = mid;
    }
    capH = lo;
    ws = widths(capH);
  }
  const capAuto = capH < capH0 - 1e-6;
  if (ws.f.x + ws.b.x < needW - 0.01) warnings.push("آستین حتی با کوتاه‌ترین تاج به دور بازو + آزادی نمی‌رسد؛ افزودهٔ عمق حلقه را بیشتر کن.");
  const capF = (w: number) => mkF(w, capH);
  const capB = (w: number) => mkB(w, capH);
  const wfS = ws.f;
  const wbS = ws.b;
  if (wfS.clamped || wbS.clamped) warnings.push("کاپ آستین با این قد تاج به طول حلقه نرسید.");
  const wf = wfS.x;
  const wb = wbS.x;
  const sleeveLen = Math.max(capH + 15, M.sleeve + P.slvEase - P.cuffW);
  const cuffClosed = M.wrist + P.cuffEase;
  const cuffLen = cuffClosed + P.cuffExt;
  const nPl = Math.round(P.pleatN);
  const pleats = nPl * P.pleatW;
  const hemW = cuffLen + pleats - P.plkW;
  if (hemW > wf + wb - 1) warnings.push("دهانهٔ آستین از پهنای بازو بیشتر شد؛ پیلی یا آزادی مچ را کم کن.");
  const hf = hemW / 2 - (wb - wf) / 2;
  const hb = hemW - hf;
  const UF = pt(wf, capH);
  const UB = pt(-wb, capH);
  const HF = pt(hf, sleeveLen);
  const HB = pt(-hb, sleeveLen);
  {
    const cf = capF(wf);
    const cb = capB(wb);
    const xsl = -hb / 2;
    const lines: MarkLine[] = [
      { segs: [line(UB, UF)], style: "guide", label: "خط بازو" },
      { segs: [line(pt(xsl, sleeveLen), pt(xsl, sleeveLen - P.slit))], style: "slit", label: "چاک" },
    ];
    let x = xsl + P.pleatOff;
    for (let i = 0; i < nPl && P.pleatW > 0; i++) {
      lines.push({ segs: [line(pt(x, sleeveLen), pt(x, sleeveLen - 4)), line(pt(x + P.pleatW, sleeveLen), pt(x + P.pleatW, sleeveLen - 4))], style: "pleat", label: "پیلی" });
      x += P.pleatW + P.pleatGap;
    }
    const dShift = pathLen(armStrip);
    const nf = atLength([cf], Math.max(0, arcLen(cf) - P.notchF));
    const nbk = atLength([cb], Math.min(P.notchB, arcLen(cb) * 0.5));
    const ns = atLength([cf], dShift);
    pieces.push({
      ...base, id: "sleeve", name: "آستین", sheet: "sleeve", color: COLOR.sleeve, step: "s11",
      edges: orient([
        { id: "cap", kind: "curve", segs: [cb, cf] },
        { id: "seamF", kind: "seam", segs: [line(UF, HF)] },
        { id: "hem", kind: "seam", segs: [line(HF, HB)] },
        { id: "seamB", kind: "seam", segs: [line(HB, UB)] },
      ]),
      lines,
      notches: [
        { p: O, n: pt(0, -1) },
        ...(dShift > 0.05 ? [{ p: ns.p, n: outN(ns.t) }] : []),
        { p: nf.p, n: outN(nf.t) },
        { p: nbk.p, n: outN(nbk.t), double: true },
      ],
      grain: [pt(0, capH + 2), pt(0, sleeveLen - 4)],
      cut: "۲ عدد، قرینه", cutN: 2,
      notes: ["آستین راست از رو؛ جلو سمت راست نقشه", "چرت تکی = جلو، چرت دوتایی = پشت", "چاک و پیلی در نیمهٔ پشت"],
      labelAt: pt(0, capH + 14),
    });
  }
  // ——— پلاکت و مغزی چاک، مچ ———
  {
    const w = P.plkW;
    const tt = P.towerTop;
    const L = P.slit + tt;
    pieces.push({
      ...base, id: "towerO", name: "پلاکت روی چاک (برجی)", sheet: "small", color: COLOR.sleeve, step: "s12",
      edges: orient([{ id: "all", kind: "seam", segs: poly([pt(0, P.towerPeak), pt(w / 2, 0), pt(w, P.towerPeak), pt(w, tt), pt(2 * w, tt), pt(2 * w, L), pt(0, L)], true) }]),
      lines: [{ segs: [line(pt(w, tt), pt(w, L))], style: "fold", label: "تا" }],
      grain: [pt(w / 2, P.towerPeak + 1), pt(w / 2, L - 1.5)],
      cut: "۲ عدد، قرینه", cutN: 2, interfacing: "لایی نازک ۲ عدد",
      notes: ["نیمهٔ نوک‌دار رو می‌ماند"],
      labelAt: pt(w, L * 0.55),
    });
    const u = P.plkU;
    const Lu = P.slit + 1;
    pieces.push({
      ...base, id: "towerU", name: "مغزی زیر چاک", sheet: "small", color: COLOR.sleeve, step: "s12",
      edges: orient([{ id: "all", kind: "seam", segs: poly([pt(0, 0), pt(2 * u, 0), pt(2 * u, Lu), pt(0, Lu)], true) }]),
      lines: [{ segs: [line(pt(u, 0), pt(u, Lu))], style: "fold", label: "تا" }],
      grain: [pt(u / 2, 1.5), pt(u / 2, Lu - 1.5)],
      cut: "۲ عدد", cutN: 2,
      notes: [],
      labelAt: pt(u, Lu * 0.5),
    });
    const cw2 = P.cuffW;
    pieces.push({
      ...base, id: "cuff", name: "مچ", sheet: "small", color: COLOR.sleeve, step: "s12",
      edges: orient([
        { id: "sleeveEdge", kind: "seam", segs: [line(pt(0, 0), pt(cuffLen, 0))] },
        { id: "outer", kind: "seam", segs: poly([pt(cuffLen, 0), pt(cuffLen, cw2), pt(0, cw2), pt(0, 0)]) },
      ]),
      buttons: [pt(P.cuffExt / 2, cw2 / 2)],
      holes: [{ p: pt(cuffLen - P.cuffExt / 2, cw2 / 2), dir: pt(1, 0), len: P.holeLen }],
      grain: [pt(3, cw2 * 0.75), pt(cuffLen - 3, cw2 * 0.75)],
      cut: "۴ عدد (هر مچ رو و آستر)", cutN: 4, interfacing: "لایی ۲ عدد",
      notes: ["لبهٔ بالا به دم آستین دوخته می‌شود"],
      labelAt: pt(cuffLen / 2, cw2 * 0.4),
    });
  }

  // ——— پایهٔ یقه: خط مبنا = نصف خط یقهٔ تنه؛ تنظیم طول فقط در وسط پشت ———
  const neckHalfBody = arcLen(backNeck) + arcLen(frontNeck);
  const up = (p: P) => pt(p.x, -p.y);
  let standShift = 0;
  let topLen = 0;
  {
    const L = neckHalfBody;
    const xq = 0.75 * L; // نقطهٔ یک‌چهارم خط مبنا از سمت وسط جلو (تفسیر؛ گزارش را ببین)
    const E = pt(L + ov, P.standRaise);
    const segB = quad(pt(xq, 0), pt(xq + 0.55 * (E.x - xq), 0), E);
    const tCF = tAtX(segB, L);
    let x0 = 0;
    let segA = cubic(O, O, O, O);
    for (let i = 0; i < 20; i++) {
      const d = xq - x0;
      segA = cubic(pt(x0, P.standRoll), pt(x0 + 0.4 * d, P.standRoll), pt(xq - 0.4 * d, 0), pt(xq, 0));
      const diff = arcLen(segA) + arcLen(segB, 0, tCF) - L;
      if (Math.abs(diff) < 1e-5) break;
      x0 += diff;
    }
    standShift = x0;
    const [bIn, bTab] = split(segB, tCF);
    const Cp = at(segB, tCF);
    const tc = tangent(segB, tCF);
    const nC = pt(-tc.y, tc.x);
    const T = add(Cp, nC, P.standCF);
    const tE = tangent(segB, 1);
    const nE = pt(-tE.y, tE.x);
    const CBt = pt(x0, P.standRoll + P.standCB);
    const d = T.x - x0;
    const top = cubic(CBt, pt(x0 + 0.4 * d, CBt.y), add(T, tc, -0.3 * d), T);
    topLen = arcLen(top);
    const mid = lerp(Cp, T, 0.5);
    pieces.push({
      ...base, id: "stand", name: "پایهٔ یقه", sheet: "small", color: COLOR.collar, step: "s13",
      edges: orient([
        { id: "neck", kind: "curve", segs: mapPath([segA, bIn], up) },
        { id: "neckTab", kind: "curve", segs: mapPath([bTab], up) },
        { id: "end", kind: "curve", segs: mapPath([cubic(E, add(E, nE, 0.5 * P.standCF), add(T, tc, 0.9 * ov), T)], up) },
        { id: "top", kind: "curve", segs: mapPath(revPath([top]), up) },
        { id: "cb", kind: "fold", segs: mapPath([line(CBt, pt(x0, P.standRoll))], up) },
      ]),
      lines: [{ segs: mapPath([line(Cp, T)], up), style: "cf", label: "وسط جلو" }],
      holes: [{ p: up(mid), dir: up(tc), len: P.holeLen }],
      grain: [up(pt(x0 + 2, P.standRoll + P.standCB * 0.5)), up(pt(x0 + Math.min(12, L * 0.5), P.standRoll + P.standCB * 0.5))],
      cut: "۲ عدد روی دولا (رو و آستر)", cutN: 2, interfacing: "لایی ۱ عدد روی دولا",
      notes: ["وسط پشت روی تای پارچه", "جادکمه سمت چپ پوشنده، دکمه سمت راست"],
      labelAt: up(pt(x0 + L * 0.4, P.standRoll + P.standCB * 0.45)),
    });
  }
  // ——— برگردان یقه ———
  {
    const r = P.collarRound;
    const mk = (Lc: number) => cubic(pt(0, r), pt(0.45 * Lc, r), pt(0.8 * Lc, 0.35 * r), pt(Lc, 0));
    const Lc = solve((v) => arcLen(mk(v)), topLen, 2, 60).x;
    const seam = mk(Lc);
    const CBo = pt(0, r + P.collarCB);
    const Pp = pt(Lc + P.collarSlant, P.collarPoint);
    pieces.push({
      ...base, id: "collar", name: "برگردان یقه", sheet: "small", color: COLOR.collar, step: "s14",
      edges: orient([
        { id: "cb", kind: "fold", segs: mapPath([line(pt(0, r), CBo)], up) },
        { id: "outer", kind: "seam", segs: mapPath([cubic(CBo, pt(0.5 * Lc, CBo.y), pt(Pp.x - 0.3 * Lc, Pp.y + (CBo.y - Pp.y) * 0.15), Pp)], up) },
        { id: "front", kind: "seam", segs: mapPath([line(Pp, pt(Lc, 0))], up) },
        { id: "standSeam", kind: "curve", segs: mapPath(revPath([seam]), up) },
      ]),
      grain: [up(pt(2, r + P.collarCB * 0.5)), up(pt(Math.min(12, Lc * 0.5), r + P.collarCB * 0.5))],
      cut: "۲ عدد روی دولا (رو و زیر)", cutN: 2, interfacing: "لایی ۱ عدد روی دولا",
      notes: ["وسط پشت روی تای پارچه", "لبهٔ خمیده به لبهٔ بالای پایه دوخته می‌شود"],
      labelAt: up(pt(Lc * 0.4, r + P.collarCB * 0.5)),
    });
  }
  // ——— جیب ———
  if (S.pocket) {
    const w = P.pocketW;
    const h = P.pocketH;
    pieces.push({
      ...base, id: "pocket", name: "جیب سینه", sheet: "small", color: COLOR.detail, step: "s15",
      edges: orient([
        { id: "top", kind: "hem", segs: [line(pt(0, 0), pt(w, 0))] },
        { id: "side", kind: "seam", segs: poly([pt(w, 0), pt(w, h), pt(w / 2, h + P.pocketTip), pt(0, h), pt(0, 0)]) },
      ]),
      grain: [pt(w / 2, 2), pt(w / 2, h - 2)],
      cut: "۱ عدد", cutN: 1,
      notes: ["روی جلوی چپ پوشنده", "لبهٔ بالا: زاپاس دهانه"],
      labelAt: pt(w / 2, h * 0.45),
    });
  }

  // ——— نقشهٔ ترسیم برای آموزش ———
  const bl: BlockLine[] = [];
  const g = (step: string, ...segs: Seg[]) => bl.push({ segs, step, kind: "guide" });
  const m = (step: string, ...segs: Seg[]) => bl.push({ segs, step, kind: "main" });
  g("s2", line(pt(0, -P.neckRise - 1), pt(0, len)), line(O, pt(W, 0)), line(pt(0, sd), pt(W, sd)), line(pt(0, waistY), pt(W, waistY)), line(pt(0, hipY), pt(W, hipY)), line(pt(0, len), pt(W, len)));
  g("s3", line(pt(bw, 0), pt(bw, sd)), line(pt(xs, sd), pt(xs, len)), line(pt(W - cw, yft), pt(W - cw, hipY)), line(pt(W, yft), pt(W, len + bellyDrop)), line(pt(bw, G.y), G));
  m("s4", backNeck, line(HS, Sb));
  m("s5", ...backArm);
  g("s6", line(pt(W - cw, yft), pt(W, yft)));
  m("s6", frontNeck, line(FN, Sf), ...frontArm, line(CFn, CFh));
  m("s7", ...sideB, hemB, ...sideF, hemF, line(pt(0, yokeY), pt(0, len)));
  if (P.shift > 0.05) g("s8", line(Nx, Ax), line(R(Nx), R(Ax)), ...mapPath(neckStrip, R), ...mapPath(armStrip, R));
  g("s8", line(pt(0, yokeY), A));
  const points: BlockPoint[] = [
    { p: O, name: "W", step: "s2" }, { p: pt(bw, sd), name: "Bw", step: "s3" }, { p: U, name: "U", step: "s3" },
    { p: pt(W - cw, sd), name: "Cw", step: "s3" }, { p: HS, name: "HS", step: "s4" }, { p: Sb, name: "Sb", step: "s4" },
    { p: Tb, name: "Tb", step: "s5" }, { p: G, name: "G", step: "s5" }, { p: FN, name: "FN", step: "s6" },
    { p: Sf, name: "Sf", step: "s6" }, { p: F, name: "F", step: "s6" }, { p: CFn, name: "CF", step: "s6" },
    { p: Wb, name: "Wb", step: "s7" }, { p: Hb, name: "Hb", step: "s7" },
  ];

  return {
    M, P, S, aux, fig,
    calc: {
      bw, sw, cw, W, xs, sdRaw, sd, waistY, hipY, len, rise, bellyDrop, nw, neckDepth: nd.x, neckTarget, neckClamped: nd.clamped,
      Ls, shExt, shExtAuto, yokeY, wi, hi,
      target: { chest: 2 * W, waist: 2 * (W - 2 * wi), hip: 2 * (W + 2 * hi) },
      AHf, AHb, Ac, capH, capAuto, wf, wb, sleeveLen, hemW, cuffLen, cuffClosed, pleats, stripLen: pathLen(armStrip),
      standShift, cfLen, nButtons: btnY.length,
    },
    pieces, block: { lines: bl, points }, warnings,
  };
}
