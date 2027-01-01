/**
 * صحنهٔ مشترک: تمام ۱۲ قطعهٔ پیراهن مردانه با واحد میلی‌متر.
 * صفحهٔ نمایش، SVG و PDF هر سه دقیقاً از روی همین صحنه رسم می‌شوند.
 */
import {
  type Box, type P, type Seg, add, emptyBox, grow, line, mapSeg, pathBox, pt,
} from "./bezier";
import { type Draft, PIECE_DEFS, type PieceId, type WaistDart } from "./draft";
import { COLLAR_SPECS } from "./fields";
import { fa } from "./format";
import { seamActive, seamPath } from "./seam";

export type Piece = PieceId;
export type Layer =
  | "outline"
  | "guide"
  | "points"
  | "darts"
  | "grain"
  | "buttons"
  | "formula"
  | "seam";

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
  p: P;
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
  origin: Record<Piece, number>;
  originY: Record<Piece, number>;
  activePieces: Piece[];
  seamTight: boolean;
}

export const PIECE_FA: Record<Piece, string> = Object.fromEntries(PIECE_DEFS.map((d) => [d.id, d.label])) as Record<Piece, string>;
export const PIECE_COLOR: Record<Piece, string> = Object.fromEntries(PIECE_DEFS.map((d) => [d.id, d.color])) as Record<Piece, string>;

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "guide", label: "خطوط راهنما" },
  { id: "points", label: "نقاط" },
  { id: "darts", label: "ساسون و پیلی" },
  { id: "grain", label: "راه‌پارچه" },
  { id: "buttons", label: "دکمه و سجاف" },
  { id: "formula", label: "اندازه و فرمول" },
  { id: "seam", label: "جای دوخت" },
];

export const TEXT_MM = { xl: 7.5, m: 3.4, s: 2.7 } as const;
export const STROKE_MM: Record<Stroke, { w: number; dash?: [number, number] }> = {
  main: { w: 0.45 },
  stitch: { w: 0.28, dash: [3, 2] },
  dart: { w: 0.32 },
  guide: { w: 0.16, dash: [2, 1.5] },
  level: { w: 0.22, dash: [5, 2] },
  cut: { w: 0.48 },
  grain: { w: 0.32 },
  notch: { w: 0.4 },
};
export const GUIDE_COLOR = "#6E7C8C";
export const INK = "#17202E";
export const colorOf = (it: { piece: Piece; stroke?: Stroke }): string =>
  it.stroke === "guide" || it.stroke === "level" ? GUIDE_COLOR : it.stroke === "cut" ? INK : PIECE_COLOR[it.piece];

const GAP = 12; // cm فاصله بین قطعه‌ها

function pieceLocalBox(d: Draft, id: Piece): Box {
  const g = d.pieces[id];
  const bx = emptyBox();
  for (const loop of g.loops) {
    for (const e of loop) pathBox(e.segs, bx);
  }
  return Number.isFinite(bx.x0) ? bx : { x0: 0, y0: 0, x1: 10, y1: 10 };
}

export function buildScene(d: Draft): Scene {
  const { b, s, collar, cuff, sleevePlacket, pocket, E, S } = d;
  const seamOn = seamActive(S.seam);
  const activePieces = PIECE_DEFS.filter((def) => def.enabled(d)).map((def) => def.id);
  const items: Item[] = [];
  let uid = 0;

  // محاسبهٔ کادر محلی هر قطعه و چیدمان غیرمتداخل دو ردیفه
  const lbox = Object.fromEntries(PIECE_DEFS.map((def) => [def.id, pieceLocalBox(d, def.id)])) as Record<Piece, Box>;
  const padSA = seamOn ? Math.max(S.seam.main, S.seam.hem, S.seam.curve) + 1.5 : 1.5;

  // ردیف ۱: یوک + پشت | جلوی راست (قرینه) | جلوی چپ | آستین
  const xBack = -lbox.back.x0 + padSA;
  const yYokeOff = -lbox.yoke.y0 + padSA;
  const yBackOff = (S.hasBackYoke ? yYokeOff + lbox.yoke.y1 + 6 : padSA) - lbox.back.y0;

  const backMaxX = Math.max(xBack + lbox.back.x1, S.hasBackYoke ? xBack + lbox.yoke.x1 : 0);
  // جلوی راست قرینه می‌شود: p.x -> FX_r - p.x (بازه [FX_r - x1, FX_r - x0])
  const fRightW = lbox.frontRight.x1 - lbox.frontRight.x0;
  const FX_r = backMaxX + GAP + padSA + lbox.frontRight.x1;
  const yFrontOff = Math.max(padSA - lbox.frontRight.y0, S.hasBackYoke ? yYokeOff - lbox.yoke.y0 : 0);

  const xFrontL = FX_r - lbox.frontRight.x0 + GAP + padSA - lbox.frontLeft.x0;
  const xSleeve = xFrontL + lbox.frontLeft.x1 + GAP + padSA - lbox.sleeve.x0;
  const ySleeveOff = padSA - lbox.sleeve.y0;

  const row1Bottom = Math.max(
    yBackOff + lbox.back.y1,
    yFrontOff + lbox.frontRight.y1,
    ySleeveOff + lbox.sleeve.y1,
  );
  const row2Y = row1Bottom + GAP + padSA;

  // ردیف ۲: پایه یقه، برگردان یقه، مچ، پلاکت آستین، جیب، سجاف راست، سجاف چپ
  const xCollarStand = padSA - lbox.collarStand.x0;
  const yCollarStand = row2Y - lbox.collarStand.y0;
  const xCollarLeaf = xCollarStand;
  const yCollarLeaf = yCollarStand + lbox.collarStand.y1 + 8 - lbox.collarLeaf.y0;

  const collarRight = Math.max(xCollarStand + lbox.collarStand.x1, xCollarLeaf + lbox.collarLeaf.x1);
  const xCuff = collarRight + GAP + padSA - lbox.cuff.x0;
  const yCuff = row2Y - lbox.cuff.y0;

  const xSlPlacket = xCuff;
  const ySlPlacket = yCuff + lbox.cuff.y1 + 8 - lbox.sleevePlacket.y0;

  const xPocket = Math.max(xCuff + lbox.cuff.x1, xSlPlacket + lbox.sleevePlacket.x1) + GAP + padSA - lbox.pocket.x0;
  const yPocket = row2Y - lbox.pocket.y0;

  const xPlacketR = (S.hasPocket ? xPocket + lbox.pocket.x1 : Math.max(xCuff + lbox.cuff.x1, xSlPlacket + lbox.sleevePlacket.x1)) + GAP + padSA;
  const yPlacketR = row2Y;
  const xPlacketL = xPlacketR + lbox.placketRight.x1 + GAP + padSA;
  const yPlacketL = row2Y;

  const place: Record<Piece, (p: P) => P> = {
    yoke: (p) => pt((xBack + p.x) * 10, (yYokeOff + p.y) * 10),
    back: (p) => pt((xBack + p.x) * 10, (yBackOff + p.y) * 10),
    frontRight: (p) => pt((FX_r - p.x) * 10, (yFrontOff + p.y) * 10),
    frontLeft: (p) => pt((xFrontL + p.x) * 10, (yFrontOff + p.y) * 10),
    sleeve: (p) => pt((xSleeve + p.x) * 10, (ySleeveOff + p.y) * 10),
    collarStand: (p) => pt((xCollarStand + p.x) * 10, (yCollarStand + p.y) * 10),
    collarLeaf: (p) => pt((xCollarLeaf + p.x) * 10, (yCollarLeaf + p.y) * 10),
    cuff: (p) => pt((xCuff + p.x) * 10, (yCuff + p.y) * 10),
    sleevePlacket: (p) => pt((xSlPlacket + p.x) * 10, (ySlPlacket + p.y) * 10),
    pocket: (p) => pt((xPocket + p.x) * 10, (yPocket + p.y) * 10),
    placketRight: (p) => pt((xPlacketR + p.x) * 10, (yPlacketR + p.y) * 10),
    placketLeft: (p) => pt((xPlacketL + p.x) * 10, (yPlacketL + p.y) * 10),
  };

  const origin: Record<Piece, number> = {
    yoke: xBack * 10,
    back: xBack * 10,
    frontRight: FX_r * 10,
    frontLeft: xFrontL * 10,
    sleeve: xSleeve * 10,
    collarStand: xCollarStand * 10,
    collarLeaf: xCollarLeaf * 10,
    cuff: xCuff * 10,
    sleevePlacket: xSlPlacket * 10,
    pocket: xPocket * 10,
    placketRight: xPlacketR * 10,
    placketLeft: xPlacketL * 10,
  };
  const originY: Record<Piece, number> = {
    yoke: yYokeOff * 10,
    back: yBackOff * 10,
    frontRight: yFrontOff * 10,
    frontLeft: yFrontOff * 10,
    sleeve: ySleeveOff * 10,
    collarStand: yCollarStand * 10,
    collarLeaf: yCollarLeaf * 10,
    cuff: yCuff * 10,
    sleevePlacket: ySlPlacket * 10,
    pocket: yPocket * 10,
    placketRight: yPlacketR * 10,
    placketLeft: yPlacketL * 10,
  };
  void fRightW;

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
  const dot = (piece: Piece, step: string, p: P, label: string, dx = 2.5, dy = -2.5) => {
    items.push({ t: "dot", id: `i${uid++}`, piece, layer: "points", step, p: place[piece](p) });
    if (label) text(piece, "points", step, p, label, { dx, dy, prio: 4, align: dx < 0 ? "r" : dx > 0 ? "l" : "c" });
  };
  const buttonMark = (piece: Piece, step: string, p: P, kind: "button" | "hole") => {
    if (kind === "button") {
      items.push({ t: "dot", id: `i${uid++}`, piece, layer: "buttons", step, p: place[piece](p) });
      ln(piece, "buttons", step, pt(p.x - 0.35, p.y), pt(p.x + 0.35, p.y), "dart");
      ln(piece, "buttons", step, pt(p.x, p.y - 0.35), pt(p.x, p.y + 0.35), "dart");
    } else {
      ln(piece, "buttons", step, pt(p.x, p.y - 0.65), pt(p.x, p.y + 0.65), "dart");
      ln(piece, "buttons", step, pt(p.x - 0.25, p.y - 0.65), pt(p.x + 0.25, p.y - 0.65), "dart");
      ln(piece, "buttons", step, pt(p.x - 0.25, p.y + 0.65), pt(p.x + 0.25, p.y + 0.65), "dart");
    }
  };
  const notch = (piece: Piece, step: string, q: { p: P; n: P }) => {
    const w = seamOn ? S.seam.curve : 0;
    if (w > 0.2) ln(piece, "seam", "x1", add(q.p, q.n, w), add(q.p, q.n, Math.max(0, w - 0.45)), "notch");
    else ln(piece, "outline", step, add(q.p, q.n, 0.35), add(q.p, q.n, -0.35), "notch");
  };

  const outline: Stroke = seamOn ? "stitch" : "main";

  // ————— ۱ و ۲) یوک و پشت —————
  if (S.hasBackYoke) {
    for (const edge of d.pieces.yoke.loops[0]) path("yoke", "outline", "b2", edge.segs, outline);
    ln("yoke", "guide", "b1", pt(0, 0), pt(b.bw, 0), "guide");
    ln("yoke", "guide", "b2", b.N_raw, b.Sb_raw, "guide");
    dot("yoke", "b2", pt(0, 0), "W", -2.5, -2);
    dot("yoke", "b2", b.N_sh, "N", 2, -2.5);
    dot("yoke", "b2", b.Sb_sh, "Sb", 2.5, -2);
    text("yoke", "formula", "b2", pt(b.nw / 2, 0), `Nw = ${fa(b.nw)}`, { dy: 3.5 });
    ln("yoke", "grain", "b2", pt(2.5, Math.max(1.5, b.yokeY * 0.25)), pt(2.5, Math.max(2.8, b.yokeY * 0.8)), "grain");
    d.pieces.yoke.notches.forEach((q) => notch("yoke", "b2", q));
  }

  for (const edge of d.pieces.back.loops[0]) path("back", "outline", "b4", edge.segs, outline);
  if (b.cbPleatHalf > 0.05 && S.hasBackYoke) {
    ln("back", "darts", "b4", pt(0, b.yokeY), pt(0, b.yHem), "guide");
    text("back", "formula", "b4", pt(-b.cbPleatHalf / 2, b.yokeY + 4), `پیلی ${fa(E.backPleat)}`, { size: "s", rot: -90, prio: 3 });
  }
  ln("back", "guide", "b1", pt(0, b.yChest), pt(b.U_back.x, b.yChest), "level");
  ln("back", "guide", "b1", pt(0, b.yWaist), pt(b.sideBack[0].b.x, b.yWaist), "level");
  ln("back", "guide", "b1", pt(0, b.yHip), pt(b.sideBack[b.sideBack.length - 1].b.x, b.yHip), "level");
  ln("back", "guide", "b3", pt(b.bw, b.yChest * 0.25), pt(b.bw, b.yChest), "guide");
  text("back", "guide", "b1", pt(0, b.yChest), `خط سینه ${fa(b.sd)}`, { align: "r", dx: -3, dy: 1, size: "m", prio: 2 });
  text("back", "guide", "b1", pt(0, b.yWaist), `کمر ${fa(b.bwl)}`, { align: "r", dx: -3, dy: 1, size: "m", prio: 2 });
  text("back", "guide", "b1", pt(0, b.yHip), `باسن ${fa(b.yHip)}`, { align: "r", dx: -3, dy: 1, size: "m", prio: 3 });
  text("back", "formula", "b3", pt(b.bw / 2, b.yChest), `Bw=${fa(b.bw)}`, { dy: -2 });
  if (b.backDart.w > 0.01) {
    const wd: WaistDart = b.backDart;
    ln("back", "darts", "b4", pt(wd.x, wd.top), pt(wd.x - wd.w / 2, b.yWaist), "dart");
    ln("back", "darts", "b4", pt(wd.x - wd.w / 2, b.yWaist), pt(wd.x, wd.bot), "dart");
    ln("back", "darts", "b4", pt(wd.x, wd.top), pt(wd.x + wd.w / 2, b.yWaist), "dart");
    ln("back", "darts", "b4", pt(wd.x + wd.w / 2, b.yWaist), pt(wd.x, wd.bot), "dart");
    ln("back", "guide", "b4", pt(wd.x, wd.top), pt(wd.x, wd.bot), "guide");
    text("back", "formula", "b4", pt(wd.x, b.yWaist), `ساسون ${fa(wd.w)}`, { dy: -2.5 });
  }
  dot("back", "b3", b.U_back, "U", 2.5, 1);
  ln("back", "grain", "b4", pt(Math.max(3, b.bw * 0.3), b.yChest + 4), pt(Math.max(3, b.bw * 0.3), Math.min(b.yHem - 5, b.yWaist + 12)), "grain");
  d.pieces.back.notches.forEach((q) => notch("back", "b3", q));

  // ————— ۳ و ۴) جلوی راست (سمت دکمه) و جلوی چپ (سمت جادکمه) —————
  const drawFrontDetails = (piece: "frontRight" | "frontLeft") => {
    for (const edge of d.pieces[piece].loops[0]) path(piece, "outline", "f2", edge.segs, outline);
    ln(piece, "guide", "f1", pt(b.cfX, b.frontNeckSeg.a.y), pt(b.cfX, b.yHem + b.bellyHemDrop), "level"); // خط CF واقعی
    ln(piece, "guide", "f1", pt(b.cfX, b.yChest), pt(b.U_front.x, b.yChest), "level");
    ln(piece, "guide", "f1", pt(b.cfX, b.yWaist), pt(b.sideFront[0].b.x, b.yWaist), "level");
    ln(piece, "guide", "f1", pt(b.cfX, b.yHip), pt(b.sideFront[b.sideFront.length - 1].b.x, b.yHip), "level");
    ln(piece, "guide", "f2", pt(b.cw, b.yTopF), pt(b.cw, b.yHip), "guide"); // خط کارور جلو
    ln(piece, "guide", "f2", b.H_raw, b.S_sh, "guide");
    dot(piece, "f2", b.H_sh, "H", -2, -2);
    dot(piece, "f2", b.S_sh, "S", 2, -2);
    dot(piece, "f2", b.U_front, "Uf", 2.5, 1);
    text(piece, "formula", "f2", pt(b.cw / 2, b.yChest), `Cw=${fa(b.cw)}`, { dy: -2 });
    ln(piece, "buttons", "f3", pt(b.cfX + b.placketOverlap, b.frontNeckSeg.a.y), pt(b.cfX + b.placketOverlap, b.yHem + b.bellyHemDrop), "guide");
    for (const by of b.buttonsY) {
      buttonMark(piece, "f3", pt(b.cfX, by), piece === "frontRight" ? "button" : "hole");
    }
    if (piece === "frontLeft" && S.hasPocket) {
      const pk = b.pocketBox;
      path(
        piece, "buttons", "f3",
        [
          line(pt(pk.x, pk.y), pt(pk.x + pk.w, pk.y)),
          line(pt(pk.x + pk.w, pk.y), pt(pk.x + pk.w, pk.y + pk.hSide)),
          line(pt(pk.x + pk.w, pk.y + pk.hSide), pt(pk.x + pk.w / 2, pk.y + pk.hTip)),
          line(pt(pk.x + pk.w / 2, pk.y + pk.hTip), pt(pk.x, pk.y + pk.hSide)),
          line(pt(pk.x, pk.y + pk.hSide), pt(pk.x, pk.y)),
        ],
        "guide",
      );
      text(piece, "buttons", "f3", pt(pk.x + pk.w / 2, pk.y + pk.hSide / 2), "جای جیب سینه", { size: "s" });
    }
    ln(piece, "grain", "f3", pt(b.cw * 0.65, b.yChest + 5), pt(b.cw * 0.65, Math.min(b.yHem - 5, b.yWaist + 12)), "grain");
    d.pieces[piece].notches.forEach((q) => notch(piece, "f2", q));
  };
  drawFrontDetails("frontRight");
  drawFrontDetails("frontLeft");

  // ————— ۵ و ۶) سجاف‌های راست و چپ —————
  const drawPlacket = (piece: "placketRight" | "placketLeft", layersCount: number) => {
    for (const edge of d.pieces[piece].loops[0]) path(piece, "outline", "f3", edge.segs, outline);
    const pw = b.placketW;
    const len = b.yHem + b.bellyHemDrop - b.frontNeckSeg.a.y;
    for (let k = 1; k < layersCount; k++) {
      ln(piece, "guide", "f3", pt(k * pw, 0), pt(k * pw, len), "guide");
    }
    const symX = pw / 2;
    for (const by of b.buttonsY) {
      const ly = by - b.frontNeckSeg.a.y;
      if (ly > 1 && ly < len - 1) buttonMark(piece, "f3", pt(symX, ly), piece === "placketRight" ? "button" : "hole");
    }
    ln(piece, "grain", "f3", pt(pw * 0.5, 4), pt(pw * 0.5, len - 4), "grain");
    d.pieces[piece].notches.forEach((q) => notch(piece, "f3", q));
  };
  drawPlacket("placketRight", 2);
  drawPlacket("placketLeft", 3);

  // ————— ۷) آستین —————
  for (const edge of d.pieces.sleeve.loops[0]) path("sleeve", "outline", "s1", edge.segs, outline);
  ln("sleeve", "guide", "s1", s.Ub, s.Uf, "guide");
  ln("sleeve", "guide", "s1", s.top, pt(s.top.x, s.Ch), "guide");
  ln("sleeve", "guide", "s1", s.Ub, s.top, "guide");
  ln("sleeve", "guide", "s1", s.top, s.Uf, "guide");
  ln("sleeve", "guide", "s1", pt(0, s.elbowY), pt(s.W, s.elbowY), "guide");
  // چاک آستین روی نیمهٔ پشت + ۲ پیلی سرآستین
  ln("sleeve", "buttons", "s2", pt(s.slitX, s.sLen), pt(s.slitX, s.slitTopY), "dart");
  text("sleeve", "formula", "s2", pt(s.slitX, s.slitTopY + 5), `چاک ${fa(E.slitLen)}`, { rot: -90, dx: -3 });
  for (const px of s.pleatsX) {
    ln("sleeve", "darts", "s2", pt(px, s.sLen), pt(px + s.pleatIntake, s.sLen), "dart");
    ln("sleeve", "darts", "s2", pt(px, s.sLen), pt(px, s.sLen - 3), "guide");
    ln("sleeve", "darts", "s2", pt(px + s.pleatIntake, s.sLen), pt(px + s.pleatIntake, s.sLen - 3), "guide");
  }
  dot("sleeve", "s1", s.top, "A", 0, -3);
  dot("sleeve", "s1", s.Ub, "Ub", -3, 1);
  dot("sleeve", "s1", s.Uf, "Uf", 3, 1);
  text("sleeve", "formula", "s1", pt(s.top.x, s.Ch * 0.55), `تاج ${fa(s.Ch)}`, { dx: 3, align: "l" });
  text("sleeve", "formula", "s1", pt(s.W * 0.5, s.sLen), `دهانه ${fa(s.SlHw)} (مچ ${fa(s.cuffLen)} + پیلی ${fa(E.sleevePleatTotal)})`, { dy: -3 });
  ln("sleeve", "grain", "s2", pt(s.W / 2, s.Ch + 4), pt(s.W / 2, s.sLen - 6), "grain");
  d.pieces.sleeve.notches.forEach((q) => notch("sleeve", "s1", q));

  // ————— ۸) پلاکت برجی آستین —————
  for (const loop of d.pieces.sleevePlacket.loops) {
    for (const edge of loop) path("sleevePlacket", "outline", "s2", edge.segs, outline);
  }
  ln("sleevePlacket", "guide", "s2", pt(sleevePlacket.towerW / 2, 0), pt(sleevePlacket.towerW / 2, sleevePlacket.towerLen), "guide");
  buttonMark("sleevePlacket", "s2", pt(sleevePlacket.towerW * 0.25, sleevePlacket.towerLen * 0.55), "hole");
  const ux0 = sleevePlacket.towerW + sleevePlacket.gapX;
  ln("sleevePlacket", "guide", "s2", pt(ux0 + sleevePlacket.underW / 2, sleevePlacket.towerPeak), pt(ux0 + sleevePlacket.underW / 2, sleevePlacket.towerPeak + sleevePlacket.underLen), "guide");
  ln("sleevePlacket", "grain", "s2", pt(sleevePlacket.towerW * 0.25, 4), pt(sleevePlacket.towerW * 0.25, sleevePlacket.towerLen - 2), "grain");

  // ————— ۹) مچ —————
  for (const edge of d.pieces.cuff.loops[0]) path("cuff", "outline", "s3", edge.segs, outline);
  ln("cuff", "guide", "s3", pt(cuff.overlap, 0), pt(cuff.overlap, cuff.width), "guide");
  ln("cuff", "guide", "s3", pt(cuff.len - cuff.overlap, 0), pt(cuff.len - cuff.overlap, cuff.width), "guide");
  buttonMark("cuff", "s3", cuff.buttonPos, "button");
  buttonMark("cuff", "s3", cuff.holePos, "hole");
  ln("cuff", "grain", "s3", pt(4, cuff.width * 0.5), pt(cuff.len - 4, cuff.width * 0.5), "grain");

  // ————— ۱۰ و ۱۱) پایهٔ یقه و برگردان یقه —————
  for (const edge of d.pieces.collarStand.loops[0]) path("collarStand", "outline", "c1", edge.segs, outline);
  buttonMark("collarStand", "c1", collar.buttonPos, "hole");
  ln("collarStand", "guide", "c1", pt(collar.halfNeck, collar.standLowerSew[0].b.y - 3), pt(collar.halfNeck, collar.standLowerSew[0].b.y + 0.3), "guide");
  text("collarStand", "formula", "c1", pt(collar.halfNeck * 0.5, collar.standLowerSew[0].b.y), `نیمه پایه ${fa(collar.standLowerLen, 2)}`, { dy: -2 });
  ln("collarStand", "grain", "c1", pt(3, collar.standLowerSew[0].a.y - collar.standH * 0.5), pt(collar.halfNeck - 2, collar.standLowerSew[0].a.y - collar.standH * 0.5), "grain");
  d.pieces.collarStand.notches.forEach((q) => notch("collarStand", "c1", q));

  for (const edge of d.pieces.collarLeaf.loops[0]) path("collarLeaf", "outline", "c2", edge.segs, outline);
  text("collarLeaf", "formula", "c2", pt(collar.halfNeck * 0.5, collar.leafH), `برگردان (${COLLAR_SPECS[S.collarStyle].label})، درز ${fa(collar.leafLowerLen, 2)}`, { dy: -2 });
  ln("collarLeaf", "grain", "c2", pt(3, collar.leafH * 0.5), pt(collar.halfNeck - 2, collar.leafH * 0.5), "grain");

  // ————— ۱۲) جیب سینه —————
  if (S.hasPocket) {
    for (const edge of d.pieces.pocket.loops[0]) path("pocket", "outline", "p1", edge.segs, outline);
    ln("pocket", "guide", "p1", pt(0, pocket.topHem), pt(pocket.w, pocket.topHem), "guide");
    ln("pocket", "grain", "p1", pt(pocket.w / 2, pocket.topHem + 1.5), pt(pocket.w / 2, pocket.hTip - 2), "grain");
  }

  // ————— شناسنامهٔ هر قطعه —————
  const seamLbl = seamOn ? "با جای دوخت" : "خط خالص دوخت";
  for (const def of PIECE_DEFS) {
    if (!def.enabled(d)) continue;
    const lb = lbox[def.id];
    const cx = (lb.x0 + lb.x1) / 2;
    const cy = (lb.y0 + lb.y1) / 2;
    const compact = lb.x1 - lb.x0 < 14 || lb.y1 - lb.y0 < 10;
    text(def.id, "outline", "b1", pt(cx, cy), def.short, { size: compact ? "m" : "xl", prio: 0 });
    text(def.id, "outline", "b1", pt(cx, cy), def.cutNote(d), { size: "s", dy: compact ? 5.5 : 8, prio: 1 });
    if (!compact) text(def.id, "outline", "b1", pt(cx, cy), seamLbl, { size: "s", dy: 13, prio: 3 });
  }

  // ————— لایهٔ مستقل جای دوخت —————
  let seamTight = false;
  if (seamOn) {
    for (const id of activePieces) {
      for (const loop of d.pieces[id].loops) {
        if (!loop.length) continue;
        const r = seamPath(loop, S.seam);
        if (r.tight) seamTight = true;
        path(id, "seam", "x1", r.path, "cut");
      }
    }
  }

  const box = (piece: Piece | null): Box => {
    const bx = emptyBox();
    for (const it of items) {
      if (piece && it.piece !== piece) continue;
      if (it.t === "path") pathBox(it.segs, bx);
      else grow(bx, it.t === "text" ? it.a : it.p);
    }
    return Number.isFinite(bx.x0) ? bx : { x0: 0, y0: 0, x1: 0, y1: 0 };
  };
  const boxes = Object.fromEntries([
    ...PIECE_DEFS.map((def) => [def.id, box(def.id)]),
    ["all", box(null)],
  ]) as Record<Piece | "all", Box>;

  return { items, boxes, origin, originY, activePieces, seamTight };
}

export function grainHeads(it: PathItem, size: number): [P, P, P][] {
  const a = it.segs[0].a;
  const b = it.segs[0].b;
  const dir = Math.hypot(b.x - a.x, b.y - a.y);
  if (dir < 1e-6) return [];
  const ux = (b.x - a.x) / dir;
  const uy = (b.y - a.y) / dir;
  const nx = -uy;
  const ny = ux;
  return [
    [pt(a.x + ux * size + nx * size * 0.45, a.y + uy * size + ny * size * 0.45), a, pt(a.x + ux * size - nx * size * 0.45, a.y + uy * size - ny * size * 0.45)],
    [pt(b.x - ux * size + nx * size * 0.45, b.y - uy * size + ny * size * 0.45), b, pt(b.x - ux * size - nx * size * 0.45, b.y - uy * size - ny * size * 0.45)],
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
