/**
 * صحنهٔ مشترک نمایش، SVG و PDF. واحد میلی‌متر.
 * قطعه‌ها داده‌محورند و به سه قطعهٔ قدیمی محدود نیستند.
 */
import { type Box, type P, type Seg, emptyBox, grow, line, mapSeg, pathBox, pt } from "./bezier";
import { type Draft, type PatternPiece, type PieceId } from "./draft";
import { seamActive, seamPath } from "./seam";

export type Piece = PieceId;
export type Layer = "outline" | "guide" | "points" | "grain" | "waist" | "shirt" | "formula" | "seam" | "marks";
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

export const PIECE_ORDER: Piece[] = [
  "back", "yoke", "frontRight", "frontLeft", "placketButton", "placketHole",
  "sleeve", "sleevePlacket", "sleeveVent", "cuff", "collarStand", "collar", "pocket",
];
export const PIECE_FA: Record<Piece, string> = {
  back: "پشت",
  yoke: "یوک",
  frontRight: "جلوی راست",
  frontLeft: "جلوی چپ",
  placketButton: "سجاف دکمه",
  placketHole: "سجاف جادکمه",
  sleeve: "آستین",
  sleevePlacket: "پلاکت آستین",
  sleeveVent: "چاک آستین",
  cuff: "مچ",
  collarStand: "پایهٔ یقه",
  collar: "برگردان یقه",
  pocket: "جیب",
};
export const PIECE_EN: Record<Piece, string> = {
  back: "back", yoke: "yoke", frontRight: "front-right", frontLeft: "front-left",
  placketButton: "placket-button", placketHole: "placket-hole", sleeve: "sleeve",
  sleevePlacket: "sleeve-placket", sleeveVent: "sleeve-vent", cuff: "cuff",
  collarStand: "collar-stand", collar: "collar", pocket: "pocket",
};
export const PIECE_COLOR: Record<Piece, string> = {
  back: "#1D5AA6",
  yoke: "#245C8A",
  frontRight: "#BC2F4A",
  frontLeft: "#9C2A42",
  placketButton: "#8A3A4A",
  placketHole: "#A33B55",
  sleeve: "#0C7458",
  sleevePlacket: "#0A6A62",
  sleeveVent: "#147A68",
  cuff: "#1A6B4A",
  collarStand: "#5C4A8A",
  collar: "#6A508C",
  pocket: "#8A5A12",
};

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "guide", label: "راهنما" },
  { id: "points", label: "نقاط" },
  { id: "grain", label: "راه‌پارچه" },
  { id: "waist", label: "کمر و باسن" },
  { id: "shirt", label: "قد پیراهن" },
  { id: "formula", label: "فرمول‌ها" },
  { id: "marks", label: "دکمه و چرت" },
  { id: "seam", label: "جای دوخت" },
];

export const TEXT_MM = { xl: 9, m: 3.6, s: 2.9 } as const;
export const STROKE_MM: Record<Stroke, { w: number; dash?: [number, number] }> = {
  main: { w: 0.45 },
  stitch: { w: 0.28, dash: [3, 2] },
  dart: { w: 0.32 },
  guide: { w: 0.16, dash: [2, 1.6] },
  level: { w: 0.22, dash: [6, 2] },
  cut: { w: 0.5 },
  grain: { w: 0.32 },
  notch: { w: 0.42 },
};
export const GUIDE_COLOR = "#6E7C8C";
export const INK = "#17202E";
export const colorOf = (it: { piece: Piece; stroke?: Stroke }): string =>
  it.stroke === "guide" || it.stroke === "level" ? GUIDE_COLOR : it.stroke === "cut" ? INK : PIECE_COLOR[it.piece];

export interface Scene {
  items: Item[];
  boxes: Record<Piece | "all", Box>;
  origin: Record<Piece, number>;
  seamTight: boolean;
}

const outlineOf = (piece: PatternPiece): Seg[] => piece.edges.flatMap((e) => e.segs);

function localBox(piece: PatternPiece): Box {
  const b = pathBox(outlineOf(piece));
  piece.guides.forEach((s) => pathBox([s], b));
  grow(b, piece.grain[0]);
  grow(b, piece.grain[1]);
  if (!Number.isFinite(b.x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
  return b;
}

export function buildScene(d: Draft): Scene {
  const items: Item[] = [];
  let uid = 0;
  const seamOn = seamActive(d.S.seam);
  const place = new Map<Piece, (p: P) => P>();
  const origin: Partial<Record<Piece, number>> = {};
  let seamTight = false;

  const rows: Piece[][] = [
    ["back", "yoke", "frontRight", "frontLeft"],
    ["sleeve", "cuff", "collarStand", "collar"],
    ["placketButton", "placketHole", "sleevePlacket", "sleeveVent", "pocket"],
  ];
  const byId = new Map(d.pieces.map((p) => [p.id, p]));
  let y0 = 0;
  for (const row of rows) {
    let x0 = 0;
    let rowH = 0;
    for (const id of row) {
      const piece = byId.get(id);
      if (!piece) continue;
      const box = localBox(piece);
      const w = box.x1 - box.x0;
      const h = box.y1 - box.y0;
      const ox = x0 - box.x0;
      const oy = y0 - box.y0;
      origin[id] = ox * 10;
      place.set(id, (p) => pt((piece.flip ? box.x0 + box.x1 - p.x : p.x) * 10 + (piece.flip ? 0 : 0) + ox * 10 - (piece.flip ? box.x0 * 10 : 0), (p.y + oy) * 10));
      // simpler placement: translate then optional mirror around piece center in cm, then mm
      const center = (box.x0 + box.x1) / 2;
      place.set(id, (p) => {
        const x = piece.flip ? center - (p.x - center) : p.x;
        return pt((x + ox) * 10, (p.y + oy) * 10);
      });
      x0 += w + 4;
      rowH = Math.max(rowH, h);
    }
    y0 += rowH + 5;
  }

  const path = (piece: Piece, layer: Layer, step: string, segs: Seg[], stroke: Stroke) => {
    const fn = place.get(piece);
    if (!fn || !segs.length) return;
    items.push({ t: "path", id: `i${uid++}`, piece, layer, step, segs: segs.map((s) => mapSeg(s, fn)), stroke });
  };
  const text = (piece: Piece, layer: Layer, step: string, p: P, txt: string, o: Partial<TextItem> & { dx?: number; dy?: number } = {}) => {
    const fn = place.get(piece);
    if (!fn) return;
    const q = fn(p);
    items.push({
      t: "text", id: `i${uid++}`, piece, layer, step,
      p: pt(q.x + (o.dx ?? 0), q.y + (o.dy ?? 0)), a: q, text: txt, short: o.short,
      size: o.size ?? "s", align: o.align ?? "c", rot: o.rot ?? 0, prio: o.prio ?? 5,
    });
  };

  for (const piece of d.pieces) {
    const step = piece.id;
    for (const e of piece.edges) {
      const stroke: Stroke = e.kind === "fold" ? "stitch" : "main";
      path(piece.id, "outline", step, e.segs, stroke);
    }
    piece.guides.forEach((s) => path(piece.id, "guide", step, [s], "guide"));
    path(piece.id, "grain", step, [line(piece.grain[0], piece.grain[1])], "grain");
    piece.notches.forEach((n) => {
      path(piece.id, "marks", step, [line(n.p, pt(n.p.x + n.n.x * 0.55, n.p.y + n.n.y * 0.55))], "notch");
    });
    piece.marks.forEach((m) => {
      items.push({ t: "dot", id: `i${uid++}`, piece: piece.id, layer: "marks", step, p: place.get(piece.id)!(m.p) });
      text(piece.id, "marks", step, m.p, m.kind === "hole" ? "جادکمه" : "دکمه", { dy: -3.2, size: "s", prio: 3 });
    });
    const box = localBox(piece);
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    text(piece.id, "outline", step, pt(cx, cy), piece.title, { size: "xl", prio: 0 });
    text(piece.id, "outline", step, pt(cx, cy), piece.subtitle, { size: "m", dy: 8, prio: 1 });
    text(piece.id, "outline", step, pt(cx, cy), `${piece.cut}${piece.interfacing ? " · لایی" : ""}`, { size: "s", dy: 14, prio: 2 });
    text(piece.id, "grain", step, piece.grain[0], piece.grainNote, { size: "s", dy: -4, prio: 4 });
    if (seamOn && piece.cutCount > 0) {
      const r = seamPath(piece.edges, d.S.seam);
      if (r.tight) seamTight = true;
      path(piece.id, "seam", step, r.path, "cut");
    }
  }

  const g = d.geom;
  text("back", "waist", "levels", pt(g.sideB * 0.5, g.waistY), `کمر ${g.waistY.toFixed(1)}`, { size: "m", dy: -3, prio: 2 });
  text("back", "waist", "levels", pt(g.sideB * 0.5, g.hipY), `باسن ${g.hipY.toFixed(1)}`, { size: "m", dy: -3, prio: 3 });
  text("back", "shirt", "levels", pt(g.sideB * 0.35, g.hemY), `قد ${d.M.shirt.toFixed(0)}`, { size: "m", dy: -3, prio: 2 });
  text("back", "formula", "sec", pt(g.bw, g.chestY), `Bw ${g.bw.toFixed(1)}`, { size: "s", dy: -3, align: "l", prio: 3 });
  text("frontLeft", "formula", "sec", pt(g.cw, g.chestY), `Cw ${g.cw.toFixed(1)}`, { size: "s", dy: -3, align: "l", prio: 3 });

  const boxOf = (piece: Piece | null): Box => {
    const b = emptyBox();
    for (const it of items) {
      if (piece && it.piece !== piece) continue;
      if (it.t === "path") pathBox(it.segs, b);
      else grow(b, it.t === "text" ? it.a : it.p);
    }
    if (!Number.isFinite(b.x0)) return { x0: 0, y0: 0, x1: 1, y1: 1 };
    return b;
  };
  const boxes = { all: boxOf(null) } as Record<Piece | "all", Box>;
  const originFull = {} as Record<Piece, number>;
  for (const id of PIECE_ORDER) {
    boxes[id] = boxOf(id);
    originFull[id] = origin[id] ?? 0;
  }
  return { items, boxes, origin: originFull, seamTight };
}

export function grainHeads(it: PathItem, size: number): [P, P, P][] {
  const a = it.segs[0].a;
  const b = it.segs[it.segs.length - 1].b;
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
    d += s.k === "L" ? `L${n4(s.b.x)} ${n4(s.b.y)}` : `C${n4(s.c1.x)} ${n4(s.c1.y)} ${n4(s.c2.x)} ${n4(s.c2.y)} ${n4(s.b.x)} ${n4(s.b.y)}`;
    last = s.b;
  }
  return d;
}
