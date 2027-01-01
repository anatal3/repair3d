/** Data-driven scene shared by the screen, SVG and tiled vector PDF. Units: cm. */
import { type P, type Seg, type Box, pt, line, pathBox, emptyBox, grow, mapSeg } from "./bezier";
import type { Draft, PatternPiece } from "./draft";
import type { CutLine } from "./seam";
import { fa } from "./fields";
import { shape } from "../export/outline";
export type Layer = "net" | "seam" | "guides" | "grain" | "notches" | "labels" | "marks" | "interfacing";
export interface ScenePath { kind: "path"; id: string; piece: string; layer: Layer; segs: Seg[]; closed?: boolean }
export interface SceneText { kind: "text"; id: string; piece: string; layer: Layer; p: P; text: string; size: number; align?: "c" | "l" | "r" }
export type SceneItem = ScenePath | SceneText;
export interface PlacedPiece { piece: PatternPiece; items: SceneItem[]; box: Box; origin: P; rotate: boolean }
export interface Scene { local: Record<string, SceneItem[]>; placed: PlacedPiece[]; box: Box }
export const LAYERS: { id: Layer; label: string }[] = [
  { id: "net", label: "خط دوخت" }, { id: "seam", label: "جای دوخت" }, { id: "guides", label: "خطوط راهنما" }, { id: "grain", label: "راه‌پارچه" },
  { id: "notches", label: "چرت‌ها" }, { id: "labels", label: "نام و مشخصات" }, { id: "marks", label: "تا، پیلی و دکمه" }, { id: "interfacing", label: "لایی" },
];
export const ALL_LAYERS: Layer[] = LAYERS.map(l => l.id);
export const PRINT_LAYERS: Layer[] = ["net", "seam", "grain", "notches", "labels", "marks", "interfacing"];
export const STYLES: Record<Layer, { color: string; width: number; dash?: string }> = {
  net: { color: "#294c4d", width: 0.045 }, seam: { color: "#d98b64", width: 0.035, dash: "0.5 0.35" },
  guides: { color: "#b49a7e", width: 0.025, dash: "0.6 0.4" }, grain: { color: "#617e79", width: 0.035 },
  notches: { color: "#294c4d", width: 0.05 }, labels: { color: "#294c4d", width: 0.03 }, marks: { color: "#b97954", width: 0.035, dash: "0.35 0.2" }, interfacing: { color: "#a7b7ad", width: 0.025, dash: "0.25 0.3" },
};
export function textBox(it: SceneText): Box {
  const w = shape(it.text).w * it.size / 1000;
  const x = it.p.x - (it.align === "l" ? 0 : it.align === "r" ? w : w / 2);
  return { x0: x, y0: it.p.y - it.size * 1.1, x1: x + w, y1: it.p.y + it.size * 0.4 };
}
export function itemsBox(items: SceneItem[], layers?: Set<Layer>): Box {
  const box = emptyBox();
  for (const item of items) {
    if (layers && !layers.has(item.layer)) continue;
    const b = item.kind === "path" ? pathBox(item.segs) : textBox(item);
    grow(box, pt(b.x0, b.y0)); grow(box, pt(b.x1, b.y1));
  }
  if (!Number.isFinite(box.x0)) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  return box;
}
function itemsFor(piece: PatternPiece, cut?: CutLine): SceneItem[] {
  const out: SceneItem[] = [];
  const path = (id: string, layer: Layer, segs: Seg[], closed = false) => out.push({ kind: "path", id: `${piece.id}-${id}`, piece: piece.id, layer, segs, closed });
  const text = (id: string, p: P, value: string, size = 0.38, layer: Layer = "labels") => out.push({ kind: "text", id: `${piece.id}-${id}`, piece: piece.id, layer, p, text: value, size, align: "c" });
  path("net", "net", piece.outline, true);
  cut?.paths.forEach((p, i) => path(`cut-${i}`, "seam", p, true));
  for (const g of piece.guides) path(`guide-${g.id}`, "guides", g.segs);
  for (const m of piece.marks) path(`mark-${m.id}`, "marks", m.segs);
  for (const n of piece.notches) {
    const u = n.tangent, normal = pt(-u.y, u.x);
    for (let i = 0; i < n.count; i++) {
      const shift = (i - (n.count - 1) / 2) * 0.35;
      const c = pt(n.p.x + u.x * shift, n.p.y + u.y * shift);
      path(`notch-${n.id}-${i}`, "notches", [line(pt(c.x - normal.x * 0.3, c.y - normal.y * 0.3), pt(c.x + normal.x * 0.3, c.y + normal.y * 0.3))]);
    }
  }
  const { a, b } = piece.grain, len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len > 0.1) {
    const u = pt((b.x - a.x) / len, (b.y - a.y) / len), v = pt(-u.y, u.x);
    path("grain", "grain", [line(a, b), line(a, pt(a.x + u.x * 0.8 + v.x * 0.35, a.y + u.y * 0.8 + v.y * 0.35)), line(a, pt(a.x + u.x * 0.8 - v.x * 0.35, a.y + u.y * 0.8 - v.y * 0.35)), line(b, pt(b.x - u.x * 0.8 + v.x * 0.35, b.y - u.y * 0.8 + v.y * 0.35)), line(b, pt(b.x - u.x * 0.8 - v.x * 0.35, b.y - u.y * 0.8 - v.y * 0.35))]);
  }
  const bbox = pathBox(piece.outline), width = bbox.x1 - bbox.x0;
  const nameSize = Math.max(0.22, Math.min(0.54, width / Math.max(1, shape(piece.name).w / 1000) * 0.8));
  text("name", piece.labelAt, piece.name, nameSize);
  text("code", pt(piece.labelAt.x, piece.labelAt.y + 1.35), `${piece.code}  ·  برش ${fa(piece.cut, 0)}${piece.fold ? " روی دولا" : piece.mirrored ? " قرینه" : ""}`, Math.min(0.34, nameSize * 0.7));
  if (piece.markNote) text("mark-note", pt(piece.labelAt.x, piece.labelAt.y + 3.5), piece.markNote, 0.27);
  if (piece.foldX !== undefined) {
    path("fold", "marks", [line(pt(piece.foldX, bbox.y0 + 0.4), pt(piece.foldX, bbox.y1 - 0.4))]);
    text("fold-label", pt(piece.foldX + 1.7, bbox.y1 - 1), "دولای بسته", 0.26);
  }
  if (piece.interfacing > 0) {
    path("interfacing", "interfacing", piece.interfaceArea ?? piece.outline, true);
    text("interfacing-label", pt(piece.labelAt.x, piece.labelAt.y + 2.35), `لایی ${fa(piece.interfacing, 0)} عدد`, Math.min(0.27, nameSize * 0.65));
  }
  return out;
}
export function buildScene(draft: Draft, cuts: Record<string, CutLine> = {}): Scene {
  const local = Object.fromEntries(draft.pieces.map(p => [p.id, itemsFor(p, cuts[p.id])]));
  const placed: PlacedPiece[] = [];
  let x = 4, y = 4, rowH = 0;
  const place = (piece: PatternPiece, rotate = false) => {
    const source = local[piece.id], b = itemsBox(source);
    const w = rotate ? b.y1 - b.y0 : b.x1 - b.x0, h = rotate ? b.x1 - b.x0 : b.y1 - b.y0;
    const origin = pt(x, y);
    const transform = (p: P): P => rotate ? pt(origin.x + (p.y - b.y0), origin.y + (b.x1 - p.x)) : pt(origin.x + p.x - b.x0, origin.y + p.y - b.y0);
    const items = source.map((it): SceneItem => it.kind === "path" ? { ...it, segs: it.segs.map(s => mapSeg(s, transform)) } : { ...it, p: transform(it.p) });
    placed.push({ piece, items, box: { x0: x, y0: y, x1: x + w, y1: y + h }, origin, rotate });
    x += w + 7; rowH = Math.max(rowH, h);
  };
  for (const id of ["front_left", "back", "front_right", "sleeve"]) { const p = draft.pieces.find(p => p.id === id); if (p) place(p); }
  const maxWidth = x; x = 4; y += rowH + 8; rowH = 0;
  for (const p of draft.pieces.filter(p => p.id.startsWith("placket_"))) place(p, true);
  x = 4; y += rowH + 8; rowH = 0;
  for (const id of ["yoke", "cuff", "collar", "collar_stand", "tower_placket", "underplacket", "pocket"]) {
    const p = draft.pieces.find(p => p.id === id); if (!p) continue;
    const b = itemsBox(local[id]);
    if (x + b.x1 - b.x0 > maxWidth && x > 4) { x = 4; y += rowH + 7; rowH = 0; }
    place(p);
  }
  const box = emptyBox();
  placed.forEach(p => { grow(box, pt(p.box.x0, p.box.y0)); grow(box, pt(p.box.x1, p.box.y1)); });
  return { local, placed, box };
}
export function svgPath(segs: Seg[], closed = false): string {
  let d = "", previous: P | undefined;
  const n = (n: number) => Number(n.toFixed(5));
  for (const s of segs) {
    if (!previous || Math.hypot(s.a.x - previous.x, s.a.y - previous.y) > 1e-7) d += `M${n(s.a.x)} ${n(s.a.y)} `;
    d += s.k === "L" ? `L${n(s.b.x)} ${n(s.b.y)} ` : `C${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)} `;
    previous = s.b;
  }
  return d + (closed ? "Z" : "");
}
