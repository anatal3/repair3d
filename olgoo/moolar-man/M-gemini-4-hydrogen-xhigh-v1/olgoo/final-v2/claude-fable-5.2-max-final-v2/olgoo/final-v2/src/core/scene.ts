/**
 * صحنهٔ مشترک: یک فهرست از خط و متن که صفحهٔ نمایش، SVG و PDF هر سه از روی آن رسم می‌شوند.
 * واحد: میلی‌متر. متن‌ها مختصات مطلق دارند، پس با قرینه شدن جلو هرگز برعکس نمی‌شوند.
 */
import {
  type Box, type P, type Seg, add, emptyBox, grow, line, mapSeg, pathBox, pt, xAtY,
} from "./bezier";
import { type Draft, type WaistDart, cbGap, xOnLeg } from "./draft";
import { fa, faRaw } from "./format";
import { seamActive, seamPath } from "./seam";

export type Piece = "back" | "front" | "sleeve";
export type Layer =
  | "outline" | "guide" | "points" | "darts" | "grain" | "waist" | "dress" | "shirt" | "formula" | "seam";
export type Stroke = "main" | "stitch" | "dart" | "guide" | "level" | "cut" | "grain" | "notch";

export interface PathItem {
  t: "path";
  id: string;
  piece: Piece;
  layer: Layer;
  step: string;
  segs: Seg[];
  stroke: Stroke;
}
export interface DotItem {
  t: "dot";
  id: string;
  piece: Piece;
  layer: Layer;
  step: string;
  p: P;
}
export interface TextItem {
  t: "text";
  id: string;
  piece: Piece;
  layer: Layer;
  step: string;
  /** جای چاپی متن */
  p: P;
  /** نقطه‌ای از الگو که متن به آن تعلق دارد؛ روی صفحه فاصله از همین‌جا به پیکسل حساب می‌شود */
  a: P;
  text: string;
  short?: string;
  size: "xl" | "m" | "s";
  align: "l" | "c" | "r";
  rot: number;
  prio: number;
}
export type Item = PathItem | DotItem | TextItem;

export interface Scene {
  items: Item[];
  boxes: Record<Piece | "all", Box>;
  /** x خط وسط هر قطعه روی صفحه (mm)؛ صفر خط‌کش */
  origin: Record<Piece, number>;
  seamTight: boolean;
  /** نام فارسی منحنی‌هایی که برای جای دوخت تنگ‌اند، مثل «حلقهٔ جلو» یا «پهلوی پشت» */
  seamTightAt: string[];
  /** خط برشِ دست‌کم یک قطعه خودش را قطع می‌کند یا زائده دارد */
  seamBroken: boolean;
}

export const PIECE_FA: Record<Piece, string> = { back: "پشت", front: "جلو", sleeve: "آستین" };
export const LAYERS: { id: Layer; label: string }[] = [
  { id: "guide", label: "راهنما" },
  { id: "points", label: "نقاط" },
  { id: "darts", label: "پنس‌ها" },
  { id: "grain", label: "راه‌پارچه" },
  { id: "waist", label: "کمر" },
  { id: "dress", label: "قد لباس" },
  { id: "shirt", label: "قد شومیز" },
  { id: "formula", label: "فرمول‌ها" },
  { id: "seam", label: "جای دوخت" },
];

/** اندازهٔ قلم و خط در چاپ (mm) */
export const TEXT_MM = { xl: 9, m: 3.6, s: 2.9 } as const;
export const STROKE_MM: Record<Stroke, { w: number; dash?: [number, number] }> = {
  main: { w: 0.5 },
  stitch: { w: 0.3, dash: [3, 2] },
  dart: { w: 0.35 },
  guide: { w: 0.18, dash: [2, 1.6] },
  level: { w: 0.25, dash: [6, 2] },
  cut: { w: 0.5 },
  grain: { w: 0.35 },
  notch: { w: 0.45 },
};
export const PIECE_COLOR: Record<Piece, string> = { back: "#1D5AA6", front: "#BC2F4A", sleeve: "#0C7458" };
export const GUIDE_COLOR = "#6E7C8C";
export const INK = "#17202E";
export const colorOf = (it: { piece: Piece; stroke?: Stroke }): string =>
  it.stroke === "guide" || it.stroke === "level" ? GUIDE_COLOR : it.stroke === "cut" ? INK : PIECE_COLOR[it.piece];

const GAP = 11;

export function buildScene(d: Draft): Scene {
  const { b, s, M, E } = d;
  const seamOn = seamActive(d.S.seam);
  const items: Item[] = [];
  let uid = 0;

  const backW = Math.max(b.Qh, b.back.Sb.x, b.Qb);
  const FX = backW + GAP + Math.max(b.Qh, b.front.S.x, b.Qb);
  const sleeveX = FX + GAP;
  const place: Record<Piece, (p: P) => P> = {
    back: (p) => pt(p.x * 10, p.y * 10),
    front: (p) => pt((FX - p.x) * 10, p.y * 10),
    sleeve: (p) => pt((sleeveX + p.x) * 10, p.y * 10),
  };

  const path = (piece: Piece, layer: Layer, step: string, segs: Seg[], stroke: Stroke) => {
    if (segs.length) items.push({ t: "path", id: `i${uid++}`, piece, layer, step, segs: segs.map((q) => mapSeg(q, place[piece])), stroke });
  };
  const ln = (piece: Piece, layer: Layer, step: string, a: P, c: P, stroke: Stroke) => path(piece, layer, step, [line(a, c)], stroke);
  const text = (
    piece: Piece, layer: Layer, step: string, p: P, txt: string,
    o: Partial<Pick<TextItem, "short" | "size" | "align" | "rot" | "prio">> & { dx?: number; dy?: number } = {},
  ) => {
    const q = place[piece](p);
    items.push({
      t: "text", id: `i${uid++}`, piece, layer, step, p: pt(q.x + (o.dx ?? 0), q.y + (o.dy ?? 0)), a: q, text: txt, short: o.short,
      size: o.size ?? "s", align: o.align ?? "c", rot: o.rot ?? 0, prio: o.prio ?? 5,
    });
  };
  const dot = (piece: Piece, step: string, p: P, n: number, dx = 2.5, dy = -2.5) => {
    items.push({ t: "dot", id: `i${uid++}`, piece, layer: "points", step, p: place[piece](p) });
    text(piece, "points", step, p, fa(n, 0), { dx, dy, prio: 4, align: dx < 0 ? "r" : dx > 0 ? "l" : "c" });
  };

  const outline: Stroke = seamOn ? "stitch" : "main";
  const hemX = d.side[d.side.length - 1].b.x;
  const xSide = (y: number) => xAtY(d.sideFull, y) ?? b.Qh;
  /** x خط وسط هر قطعه در تراز y؛ پشت با درز وسط پشت از صفر فاصله می‌گیرد */
  const x0 = (piece: Piece, y: number) => (piece === "back" ? cbGap(b, y) : 0);
  const cbOn = b.cb > 0.01;
  const DRESS = `قد لباس ${faRaw(M.dress)}`;
  const SHIRT = `قد شومیز ${faRaw(M.shirt)}`;

  const waistDart = (piece: Piece, step: string, w: WaistDart) => {
    if (w.w <= 0.01) return;
    const bot = Math.min(w.bot, Math.max(b.bl, d.cutY));
    const open = bot < w.bot ? (w.w * (w.bot - bot)) / (w.bot - b.bl) : 0;
    path(piece, "darts", step, [
      line(pt(w.x, w.top), pt(w.x - w.w / 2, b.bl)),
      line(pt(w.x - w.w / 2, b.bl), pt(w.x - open / 2, bot)),
    ], "dart");
    path(piece, "darts", step, [
      line(pt(w.x, w.top), pt(w.x + w.w / 2, b.bl)),
      line(pt(w.x + w.w / 2, b.bl), pt(w.x + open / 2, bot)),
    ], "dart");
    ln(piece, "guide", step, pt(w.x, w.top), pt(w.x, bot), "guide");
    text(piece, "formula", step, pt(w.x, b.bl), `پنس کمر ${fa(w.w)}`, { short: fa(w.w), dy: -2.5, prio: 4 });
  };

  const lengths = (piece: "back" | "front", step: string) => {
    const lab = piece === "back" ? { align: "r" as const, dx: -3 } : { align: "l" as const, dx: 3 };
    const lv = (layer: Layer, y: number, t: string, stroke: Stroke, prio: number) => {
      ln(piece, layer, step, pt(x0(piece, y), y), pt(xSide(y), y), stroke);
      text(piece, layer, step, pt(0, y), t, { ...lab, dy: 1.2, size: "m", prio });
    };
    lv("shirt", M.shirt, SHIRT, "level", 2);
    lv("dress", M.dress, DRESS, "level", 2);
    ln(piece, "outline", step, pt(hemX, d.cutY), pt(x0(piece, d.cutY), d.cutY), outline);
    if (d.bottom > d.cutY + 0.01) {
      const rest: P[] = [];
      for (let i = 0; i <= 12; i++) {
        const y = d.cutY + ((d.bottom - d.cutY) * i) / 12;
        rest.push(pt(xSide(y), y));
      }
      path(piece, "guide", step, rest.slice(1).map((q, i) => line(rest[i], q)), "guide");
      ln(piece, "guide", step, pt(x0(piece, d.cutY), d.cutY), pt(0, d.bottom), "guide");
    }
  };

  const frame = (piece: "back" | "front", step: string, yTop: number) => {
    const lab = piece === "back" ? { align: "r" as const, dx: -3 } : { align: "l" as const, dx: 3 };
    // با درز وسط پشت، خط راست فقط راهنما است و خط الگوی وسط پشت در مرحلهٔ پهلو کشیده می‌شود
    if (piece === "back" && cbOn) ln(piece, "guide", step, pt(0, yTop), pt(0, d.cutY), "guide");
    else ln(piece, "outline", step, pt(0, yTop), pt(0, d.cutY), outline);
    ln(piece, "guide", step, pt(0, 0), pt(0, yTop), "guide");
    ln(piece, "guide", step, pt(0, 0), pt(b.Qb, 0), "guide");
    ln(piece, "guide", step, pt(b.Qb, 0), pt(b.Qb, b.bl), "guide");
    ln(piece, "guide", step, pt(0, b.D), pt(b.Qb, b.D), "guide");
    text(piece, "guide", step, pt(0, b.D), `خط حلقه ${fa(b.D)}`, { ...lab, dy: 1.2, size: "m", prio: 3 });
    ln(piece, "waist", step, pt(x0(piece, b.bl), b.bl), pt(b.Wp.x, b.bl), "level");
    text(piece, "waist", step, pt(0, b.bl), `خط کمر ${fa(b.bl)}`, { ...lab, dy: 1.2, size: "m", prio: 2 });
    ln(piece, "guide", step, pt(x0(piece, b.hipY), b.hipY), pt(b.Qh, b.hipY), "guide");
    text(piece, "guide", step, pt(0, b.hipY), `خط باسن ${fa(b.hipY)}`, { ...lab, dy: 1.2, size: "m", prio: 4 });
    text(piece, "formula", step, pt(b.Qb * 0.5, b.D), `(سینه + آزادی) ÷ ۴ = ${fa(b.Qb, 2)}`, { short: fa(b.Qb, 2), dy: -2 });
    text(piece, "formula", step, pt(b.Qh * 0.5, b.hipY), `(باسن + آزادی) ÷ ۴ = ${fa(b.Qh, 2)}`, { short: fa(b.Qh, 2), dy: -2 });
  };

  const notch = (piece: Piece, step: string, q: { p: P; n: P }) => {
    const w = seamOn ? d.S.seam.curve : 0;
    if (w > 0.2) ln(piece, "seam", "x1", add(q.p, q.n, w), add(q.p, q.n, Math.max(0, w - 0.5)), "notch");
    else ln(piece, "outline", step, add(q.p, q.n, 0.35), add(q.p, q.n, -0.35), "notch");
  };

  const sideLabels = (piece: "back" | "front", step: string) => {
    text(piece, "formula", step, pt((b.U.x + b.Wp.x) / 2 - 0.8, (b.D + b.bl) / 2), `پهلو تو: ${fa(b.side)}`, { short: fa(b.side), align: piece === "back" ? "r" : "l" });
  };

  // ————— پشت —————
  const B = b.back;
  frame("back", "b1", b.nd);
  dot("back", "b1", pt(0, b.D), 3, 2.5, 4);
  dot("back", "b1", pt(0, b.bl), 4, 2.5, 4);
  path("back", "outline", "b2", [B.neck], outline);
  dot("back", "b2", pt(0, b.nd), 1, 2.5, 4.5);
  dot("back", "b2", B.N, 2, 2, -2);
  text("back", "formula", "b2", pt(b.nw / 2, 0), `گردن ÷ ۵ − ۰٫۲ = ${fa(b.nw)}`, { short: fa(b.nw), dy: -2 });
  if (E.sd > 0) {
    ln("back", "outline", "b3", B.N, B.k1, outline);
    ln("back", "outline", "b3", B.k2, B.Sb, outline);
    ln("back", "darts", "b3", B.k1, B.apex, "dart");
    ln("back", "darts", "b3", B.k2, B.apex, "dart");
    path("back", "darts", "b3", [line(B.k1, B.peak), line(B.peak, B.k2)], "dart");
    text("back", "formula", "b3", B.apex, `پنس سرشانه ${fa(E.sd)}`, { short: fa(E.sd), dy: 4.5 });
  } else ln("back", "outline", "b3", B.N, B.Sb, outline);
  dot("back", "b3", B.Sb, 5, 2.5, -2);
  text("back", "formula", "b3", pt(B.Sb.x, B.Sb.y), `افت: حلقه ÷ ۵ − ۰٫۷ = ${fa(b.dyb)}`, { short: fa(b.dyb), dx: 5, dy: 4, align: "l" });
  ln("back", "guide", "b4", pt(0, B.C.y), B.C, "guide");
  dot("back", "b4", B.C, 6, -2.5, -2);
  text("back", "formula", "b4", pt(B.C.x / 2, B.C.y), `پهنای پشت ÷ ۲ + ۰٫۵ = ${fa(B.C.x)}`, { short: fa(B.C.x), dy: -2 });
  path("back", "outline", "b5", B.arm, outline);
  dot("back", "b5", b.U, 7, 2.5, 1);
  text("back", "formula", "b5", pt(B.C.x + 1.4, (B.C.y + b.D) / 2), `حلقهٔ پشت ${fa(B.armLen)}`, { short: fa(B.armLen), align: "l", dx: 8, dy: -6 });
  d.notches.back.forEach((q) => notch("back", "b5", q));
  path("back", "outline", "b6", d.side, outline);
  if (cbOn) {
    path("back", "outline", "b6", d.cbCut, outline);
    text("back", "formula", "b6", pt(b.cb, b.bl), `وسط پشت تو ${fa(b.cb, 2)}`, { short: fa(b.cb, 2), dx: 3, dy: 5.5, align: "l", prio: 3 });
  }
  dot("back", "b6", b.Wp, 8, 2.5, 1);
  if (d.cutY >= b.hipY) dot("back", "b6", b.Hp, 9, 2.5, 1);
  sideLabels("back", "b6");
  waistDart("back", "b7", B.dart);
  lengths("back", "b8");
  const gB = (B.dart.x + b.Wp.x) / 2 - 1.5;
  const gBot = Math.min(d.cutY - 5, b.bl + b.hipY - b.bl - 6);
  ln("back", "grain", "b8", pt(gB, b.D + 4), pt(gB, Math.min(d.cutY - 1, Math.max(b.D + 14, b.bl - 4))), "grain");

  // ————— جلو —————
  const F = b.front;
  frame("front", "f1", b.fnd);
  dot("front", "f1", F.BP, 10, 2.5, 5);
  ln("front", "guide", "f1", pt(0, F.BP.y), F.BP, "guide");
  text("front", "formula", "f1", pt(F.BP.x / 2, F.BP.y), `فاصله سینه ÷ ۲ = ${fa(F.BP.x)}`, { short: fa(F.BP.x), dy: -2 });
  path("front", "outline", "f2", [F.neck], outline);
  dot("front", "f2", pt(0, b.fnd), 11, -2.5, 4.5);
  dot("front", "f2", F.H, 12, -2, -2);
  text("front", "formula", "f2", pt(0, b.fnd / 2), `گودی: گردن ÷ ۵ − ۰٫۵ = ${fa(b.fnd)}`, { short: fa(b.fnd), dx: 3, align: "l" });
  if (b.bw > 0) {
    ln("front", "guide", "f3", F.K, F.S0, "guide");
    ln("front", "outline", "f3", F.H, F.K, outline);
    ln("front", "darts", "f3", F.K, F.BP, "dart");
    ln("front", "darts", "f3", F.K2, F.BP, "dart");
    ln("front", "outline", "f3", F.K2, F.S, outline);
    path("front", "darts", "f3", [line(F.K, F.peak), line(F.peak, F.K2)], "dart");
    const y = b.D * 0.42;
    text("front", "formula", "f3", pt((xOnLeg(F.K, F.BP, y) + xOnLeg(F.K2, F.BP, y)) / 2, y), `پنس سینه ${fa(b.bw, 2)}`, { short: fa(b.bw), prio: 3 });
    dot("front", "f3", F.K, 13, 2, 4);
    dot("front", "f3", F.K2, 14, -2, 4);
  } else ln("front", "outline", "f3", F.H, F.S, outline);
  dot("front", "f3", F.S, 15, -2.5, -2);
  ln("front", "guide", "f4", pt(0, F.C.y), F.C, "guide");
  dot("front", "f4", F.C, 16, 2.5, -2);
  text("front", "formula", "f4", pt(F.C.x * 0.28, F.C.y), `کارور ÷ ۲ + جبران پنس = ${fa(F.C.x)}`, { short: fa(F.C.x), dy: -2 });
  path("front", "outline", "f5", F.arm, outline);
  dot("front", "f5", b.U, 17, -2.5, 1);
  text("front", "formula", "f5", pt(F.C.x + 1, (F.C.y + b.D) / 2), `حلقهٔ جلو ${fa(F.armLen)}`, { short: fa(F.armLen), align: "r", dx: -10, dy: -6 });
  d.notches.front.forEach((q) => notch("front", "f5", q));
  path("front", "outline", "f6", d.side, outline);
  dot("front", "f6", b.Wp, 18, -2.5, 1);
  if (d.cutY >= b.hipY) dot("front", "f6", b.Hp, 19, -2.5, 1);
  sideLabels("front", "f6");
  waistDart("front", "f7", F.dart);
  lengths("front", "f8");
  const gF = (F.dart.x + b.Wp.x) / 2 - 1;
  ln("front", "grain", "f8", pt(gF, b.D + 5), pt(gF, Math.min(d.cutY - 1, Math.max(b.D + 15, b.bl - 4))), "grain");

  // ————— آستین —————
  ln("sleeve", "guide", "s1", pt(0, s.h), pt(s.W, s.h), "guide");
  ln("sleeve", "guide", "s1", pt(0, 0), pt(s.W, 0), "guide");
  ln("sleeve", "guide", "s1", pt(0, 0), pt(0, s.h), "guide");
  ln("sleeve", "guide", "s1", pt(s.W, 0), pt(s.W, s.h), "guide");
  ln("sleeve", "guide", "s1", s.top, pt(s.top.x, s.h), "guide");
  text("sleeve", "formula", "s1", pt(s.W * 0.3, s.h), `بازو + آزادی = ${fa(s.W)}`, { short: fa(s.W), dy: 5 });
  text("sleeve", "formula", "s1", pt(s.top.x, s.h * 0.6), `ارتفاع کاپ ${fa(s.h)}`, { short: fa(s.h), dx: 2.5, align: "l", prio: 3 });
  dot("sleeve", "s1", s.Ub, 20, -2.5, 1);
  dot("sleeve", "s1", s.Uf, 21, 2.5, 1);
  dot("sleeve", "s1", s.top, 22, 0, -3.5);
  ln("sleeve", "guide", "s2", s.Ub, s.top, "guide");
  path("sleeve", "outline", "s2", s.capB, outline);
  text("sleeve", "formula", "s2", pt(s.top.x * 0.36, s.h * 0.35), `کاپ پشت ${fa(s.capLenB)}`, { short: fa(s.capLenB), dx: -8, dy: -4, align: "r" });
  ln("sleeve", "guide", "s3", s.top, s.Uf, "guide");
  path("sleeve", "outline", "s3", s.capF, outline);
  text("sleeve", "formula", "s3", pt(s.top.x + (s.W - s.top.x) * 0.66, s.h * 0.35), `کاپ جلو ${fa(s.capLenF)}`, { short: fa(s.capLenF), dx: 8, dy: -4, align: "l" });
  d.notches.sleeve.forEach((q) => notch("sleeve", "s4", q));
  text("sleeve", "outline", "s4", pt(s.W * 0.13, s.h), "سمت پشت", { size: "m", dy: 11, prio: 3 });
  text("sleeve", "outline", "s4", pt(s.W * 0.87, s.h), "سمت جلو", { size: "m", dy: 11, prio: 3 });
  const xl = (y: number) => ((s.W - s.wrist) / 2) * ((y - s.h) / (s.len - s.h));
  // آستین کوتاه به آرنج نمی‌رسد؛ خط آرنج فقط وقتی کشیده می‌شود که زیر خط کاپ و درون آستین بیفتد
  if (s.len - s.h >= 8) {
    ln("sleeve", "guide", "s5", pt(xl(s.elbowY), s.elbowY), pt(s.W - xl(s.elbowY), s.elbowY), "guide");
    text("sleeve", "guide", "s5", pt(s.W * 0.36, s.elbowY), "خط آرنج", { size: "m", dy: -2, prio: 4 });
  }
  ln("sleeve", "outline", "s5", s.Uf, s.Wf, outline);
  ln("sleeve", "outline", "s5", s.Wf, s.Wb, outline);
  ln("sleeve", "outline", "s5", s.Wb, s.Ub, outline);
  text("sleeve", "formula", "s5", pt(s.W * 0.5, s.len), `مچ + آزادی = ${fa(s.wrist)}`, { short: fa(s.wrist), dy: -2.5 });
  dot("sleeve", "s5", s.Wb, 23, -2.5, 1);
  dot("sleeve", "s5", s.Wf, 24, 2.5, 1);
  // آستین کوتاه: خط راه‌پارچه از درون کاپ شروع می‌شود تا وارونه یا بیرون از قطعه نیفتد
  const gTop = s.len - s.h >= 14 ? s.h + 4 : Math.max(s.h * 0.45, s.len - 12);
  ln("sleeve", "grain", "s5", pt(s.W / 2, gTop), pt(s.W / 2, Math.max(gTop + 2, s.len - (s.len - s.h >= 14 ? 6 : 1.5))), "grain");

  // ————— نام قطعه‌ها —————
  const note = seamOn ? "با جای دوخت" : "بدون جای دوخت";
  const ty = Math.min((b.bl + gBot) / 2, d.cutY - 6);
  const title = (piece: Piece, step: string, p: P, sub: string) => {
    text(piece, "outline", step, p, PIECE_FA[piece], { size: "xl", prio: 0 });
    text(piece, "outline", step, p, sub, { size: "m", dy: 9, prio: 1 });
    text(piece, "outline", step, p, note, { size: "m", dy: 15, prio: 3 });
  };
  const tx = (x: number) => x + (b.Wp.x - x) * 0.6;
  title("back", "b1", pt(tx(B.dart.x), ty > b.bl + 4 ? ty : b.D + 8), cbOn ? "۲ عدد، قرینه، درز وسط پشت" : "۱ عدد روی دولا");
  title("front", "f1", pt(tx(F.dart.x), ty > b.bl + 4 ? ty : b.D + 8), "۱ عدد روی دولا");
  title("sleeve", "s1", pt(s.W * 0.7, s.h + (s.len - s.h) * 0.22), "۲ عدد، قرینه");
  text("back", "outline", "b1", pt(0, b.D * 0.62), cbOn ? "وسط پشت، درز" : "وسط پشت، دولا", { size: "m", dx: 4, rot: -90, prio: 3 });
  text("front", "outline", "f1", pt(0, b.D * 0.72), "وسط جلو، دولا", { size: "m", dx: -4, rot: 90, prio: 3 });

  // ————— جای دوخت —————
  let seamTight = false;
  const seamTightAt: string[] = [];
  const KIND_FA: Record<string, string> = { neck: "یقهٔ", armhole: "حلقهٔ", side: "پهلوی" };
  let seamBroken = false;
  if (seamOn) {
    (["back", "front", "sleeve"] as Piece[]).forEach((p) => {
      const r = seamPath(d.edges[p], d.S.seam);
      if (r.tight) seamTight = true;
      for (const k of r.tightKinds) seamTightAt.push(p === "sleeve" ? (k === "armhole" ? "کاپ آستین" : "درز آستین") : `${KIND_FA[k] ?? "لبهٔ"} ${PIECE_FA[p]}`);
      if (r.broken) seamBroken = true;
      path(p, "seam", "x1", r.path, "cut");
    });
  }

  const box = (piece: Piece | null): Box => {
    const bx = emptyBox();
    for (const it of items) {
      if (piece && it.piece !== piece) continue;
      if (it.t === "path") pathBox(it.segs, bx);
      else grow(bx, it.t === "text" ? it.a : it.p);
    }
    return bx;
  };
  return { items, boxes: { back: box("back"), front: box("front"), sleeve: box("sleeve"), all: box(null) }, origin: { back: 0, front: FX * 10, sleeve: sleeveX * 10 }, seamTight, seamTightAt, seamBroken };
}

/** پیکان راه‌پارچه در دو سر خط */
export function grainHeads(it: PathItem, size: number): [P, P, P][] {
  const a = it.segs[0].a;
  const b = it.segs[0].b;
  return [
    [pt(a.x - size * 0.5, a.y + size), a, pt(a.x + size * 0.5, a.y + size)],
    [pt(b.x - size * 0.5, b.y - size), b, pt(b.x + size * 0.5, b.y - size)],
  ];
}

const n4 = (v: number) => String(Math.round(v * 1e4) / 1e4);
export function toD(segs: Seg[]): string {
  let d = "";
  let last: P | null = null;
  for (const s of segs) {
    if (!last || Math.hypot(last.x - s.a.x, last.y - s.a.y) > 1e-6) d += `M${n4(s.a.x)} ${n4(s.a.y)}`;
    d += s.k === "L"
      ? `L${n4(s.b.x)} ${n4(s.b.y)}`
      : `C${n4(s.c1.x)} ${n4(s.c1.y)} ${n4(s.c2.x)} ${n4(s.c2.y)} ${n4(s.b.x)} ${n4(s.b.y)}`;
    last = s.b;
  }
  return d;
}
