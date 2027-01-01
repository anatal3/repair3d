/**
 * صحنهٔ مشترک (سانتی‌متر): نمایش، SVG و PDF همه از روی همین فهرست رسم می‌شوند.
 * فهرست قطعه‌ها داده‌محور است (PIECES)؛ هیچ‌جا back|front|sleeve سخت‌کد نشده است.
 */
import { type Box, type P, type Seg, emptyBox, grow, line, pathBox, pt } from "./bezier";
import type { Draft, PieceDraft, PieceId } from "./draft";
import { FIT_FA } from "./fields";
import { fa } from "./format";
import { type CutResult, cutLine } from "./seam";

export interface PieceMeta {
  id: PieceId;
  name: string;
  color: string;
  row: number;
}
export const PIECES: PieceMeta[] = [
  { id: "back", name: "پشت", color: "#1D5AA6", row: 0 },
  { id: "yoke", name: "یوک", color: "#6A3FA0", row: 0 },
  { id: "frontR", name: "جلوی راست", color: "#BC2F4A", row: 0 },
  { id: "frontL", name: "جلوی چپ", color: "#C2571A", row: 0 },
  { id: "placket", name: "سجاف جدا", color: "#8A6D00", row: 1 },
  { id: "sleeve", name: "آستین", color: "#0C7458", row: 1 },
  { id: "towerBig", name: "پلاکت برجی", color: "#2F7D8C", row: 1 },
  { id: "towerSmall", name: "زیرپلاکت", color: "#2F7D8C", row: 1 },
  { id: "cuff", name: "مچ", color: "#7A4B2A", row: 1 },
  { id: "stand", name: "پایهٔ یقه", color: "#9C2C7A", row: 1 },
  { id: "collar", name: "برگردان یقه", color: "#5A6B1E", row: 1 },
  { id: "pocket", name: "جیب", color: "#A33B3B", row: 1 },
];
export const pieceMeta = (id: string) => PIECES.find((p) => p.id === id)!;

export type Layer = "outline" | "cut" | "marks" | "guide" | "label";
export type Stroke = "main" | "cut" | "guide" | "fold" | "dart" | "grain" | "notch" | "stitch" | "button" | "place";
export interface PathItem {
  t: "path";
  piece: PieceId;
  layer: Layer;
  step: string;
  segs: Seg[];
  stroke: Stroke;
}
export interface TextItem {
  t: "text";
  piece: PieceId;
  layer: Layer;
  step: string;
  p: P;
  text: string;
  size: number; // cm
  rot: number;
}
export type Item = PathItem | TextItem;
export interface Scene {
  items: Item[];
  boxes: Record<string, Box>;
  all: Box;
  cuts: Record<string, CutResult>;
  offset: Record<string, P>;
  ids: PieceId[];
}
export const LAYERS: { id: Layer; label: string }[] = [
  { id: "outline", label: "خط دوخت" },
  { id: "cut", label: "خط برش" },
  { id: "marks", label: "نشانه‌ها" },
  { id: "guide", label: "راهنما" },
  { id: "label", label: "برچسب" },
];
/** پهنای خط در چاپ (mm) */
export const STROKE_MM: Record<Stroke, { w: number; dash?: [number, number] }> = {
  main: { w: 0.45 },
  cut: { w: 0.6 },
  guide: { w: 0.18, dash: [2, 1.5] },
  fold: { w: 0.3, dash: [6, 1.5] },
  dart: { w: 0.3 },
  grain: { w: 0.35 },
  notch: { w: 0.5 },
  stitch: { w: 0.3, dash: [1.5, 1] },
  button: { w: 0.4 },
  place: { w: 0.35 },
};
export const INK = "#17202E";
export const GUIDE = "#6E7C8C";
export const colorOf = (it: Item): string => {
  if (it.t === "path" && (it.stroke === "cut")) return INK;
  if (it.t === "path" && it.stroke === "guide") return GUIDE;
  return pieceMeta(it.piece).color;
};

const mapS = (s: Seg, o: P): Seg =>
  s.k === "L" ? line(pt(s.a.x + o.x, s.a.y + o.y), pt(s.b.x + o.x, s.b.y + o.y)) : { k: "C", a: pt(s.a.x + o.x, s.a.y + o.y), c1: pt(s.c1.x + o.x, s.c1.y + o.y), c2: pt(s.c2.x + o.x, s.c2.y + o.y), b: pt(s.b.x + o.x, s.b.y + o.y) };

const STROKE_OF: Record<string, Stroke> = {
  grain: "grain", foldline: "fold", guide: "guide", dart: "dart", notch: "notch", button: "button", hole: "button", pleat: "notch", stitch: "stitch", place: "place",
};

export function pieceBox(p: PieceDraft, cut: CutResult): Box {
  const b = emptyBox();
  for (const e of p.edges) pathBox(e.segs, b);
  for (const q of cut.poly) grow(b, q);
  return b;
}

export function buildScene(d: Draft, only?: PieceId[]): Scene {
  const items: Item[] = [];
  const cuts: Record<string, CutResult> = {};
  const offset: Record<string, P> = {};
  const boxes: Record<string, Box> = {};
  const list = PIECES.map((m) => d.pieces.find((p) => p.id === m.id)).filter((p): p is PieceDraft => !!p && (!only || only.includes(p.id)));
  const GAP = 5;
  const MAXW = 170;
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  let row = 0;
  for (const p of list) {
    const cut = cutLine(p, d.S);
    const b0 = pieceBox(p, cut);
    const w = b0.x1 - b0.x0;
    const h = b0.y1 - b0.y0;
    const r = pieceMeta(p.id).row;
    if ((cx > 0 && cx + w > MAXW) || r !== row) {
      cx = 0;
      cy += rowH + GAP;
      rowH = 0;
      row = r;
    }
    const o = pt(cx - b0.x0, cy - b0.y0 + 3);
    offset[p.id] = o;
    cuts[p.id] = { ...cut, poly: cut.poly.map((q) => pt(q.x + o.x, q.y + o.y)), segs: cut.segs.map((s) => mapS(s, o)), net: cut.net.map((q) => pt(q.x + o.x, q.y + o.y)) };
    boxes[p.id] = { x0: b0.x0 + o.x, y0: b0.y0 + o.y - 3, x1: b0.x1 + o.x, y1: b0.y1 + o.y };
    cx += w + GAP;
    rowH = Math.max(rowH, h + 3);

    const M = (segs: Seg[]) => segs.map((s) => mapS(s, o));
    for (const e of p.edges) items.push({ t: "path", piece: p.id, layer: "outline", step: p.step, segs: M(e.segs), stroke: e.kind === "fold" ? "fold" : "main" });
    if (d.S.seamOn) items.push({ t: "path", piece: p.id, layer: "cut", step: "s11", segs: cuts[p.id].segs, stroke: "cut" });
    for (const mk of p.marks) {
      const layer: Layer = mk.kind === "guide" ? "guide" : "marks";
      items.push({ t: "path", piece: p.id, layer, step: mk.step, segs: M(mk.segs), stroke: STROKE_OF[mk.kind] });
      if (mk.kind === "grain") {
        const s = M(mk.segs)[0];
        const dx = s.b.x - s.a.x;
        const dy = s.b.y - s.a.y;
        const l = Math.hypot(dx, dy) || 1;
        const u = pt(dx / l, dy / l);
        const n = pt(-u.y, u.x);
        const head = (q: P, dir: number) => [line(q, pt(q.x - u.x * 1.2 * dir + n.x * 0.5, q.y - u.y * 1.2 * dir + n.y * 0.5)), line(q, pt(q.x - u.x * 1.2 * dir - n.x * 0.5, q.y - u.y * 1.2 * dir - n.y * 0.5))];
        items.push({ t: "path", piece: p.id, layer: "marks", step: mk.step, segs: [...head(s.b, 1), ...head(s.a, -1)], stroke: "grain" });
      }
      if (mk.label && mk.kind !== "grain") {
        const s = M(mk.segs)[0];
        items.push({ t: "text", piece: p.id, layer: "label", step: mk.step, p: pt((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2 - 0.3), text: mk.label, size: 0.45, rot: 0 });
      }
    }
    // برچسب قطعه
    const bb = boxes[p.id];
    const small = w < 18 || h < 10;
    const c = pt((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2 + (small ? 0 : -h * 0.08));
    const rot = small && h > w * 1.5 ? -90 : 0;
    const lines = [
      p.name,
      `سایز ${fa(d.S.size, 0)} · جدول ${d.S.table} · ${FIT_FA[d.S.fit]}`,
      p.cut,
      p.fuse ? "لایی: دارد" : "",
      p.fold ? "لبهٔ خط‌چین بلند = روی تای پارچه" : "",
      d.S.seamOn ? "جای دوخت شامل است (خط بیرونی = برش)" : "بدون جای دوخت",
    ].filter(Boolean);
    const sz = small ? 0.35 : 0.55;
    lines.forEach((tx, i) => {
      const dy = (i - (lines.length - 1) / 2) * sz * 1.5;
      const pp = rot ? pt(c.x + dy, c.y) : pt(c.x, c.y + dy);
      items.push({ t: "text", piece: p.id, layer: "label", step: p.step, p: pp, text: tx, size: i === 0 ? sz * 1.6 : sz, rot });
    });
  }
  const all = emptyBox();
  for (const id of Object.keys(boxes)) {
    grow(all, pt(boxes[id].x0, boxes[id].y0));
    grow(all, pt(boxes[id].x1, boxes[id].y1));
  }
  return { items, boxes, all, cuts, offset, ids: list.map((p) => p.id) };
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
