import {
  type Box,
  type P,
  type Seg,
  emptyBox,
  grow,
  mapSeg,
  pt,
} from "./bezier";
import type { Draft, PatternPiece } from "./types";
export interface Placement {
  piece: PatternPiece;
  x: number;
  y: number;
  box: Box;
}
export interface Scene {
  placements: Placement[];
  box: Box;
  width: number;
  height: number;
}
export function buildScene(d: Draft, ids?: string[]): Scene {
  const pieces = d.pieces.filter((p) => !ids || ids.includes(p.id));
  const large = pieces.filter((p) => p.box.y1 - p.box.y0 > 35);
  const small = pieces.filter((p) => p.box.y1 - p.box.y0 <= 35);
  const placements: Placement[] = [];
  let x = 0,
    y = 0,
    rowH = 0;
  for (const piece of [...large, ...small]) {
    const w = piece.box.x1 - piece.box.x0,
      h = piece.box.y1 - piece.box.y0;
    if (
      (large.includes(piece) && x + w > 190) ||
      (!large.includes(piece) && y === 0 && large.length)
    ) {
      y += rowH + 9;
      x = 0;
      rowH = 0;
    }
    if (x + w > 190) {
      y += rowH + 9;
      x = 0;
      rowH = 0;
    }
    placements.push({
      piece,
      x: x - piece.box.x0,
      y: y - piece.box.y0,
      box: { x0: x, y0: y, x1: x + w, y1: y + h },
    });
    x += w + 7;
    rowH = Math.max(rowH, h);
  }
  const box = emptyBox();
  placements.forEach((p) => {
    grow(box, pt(p.box.x0, p.box.y0));
    grow(box, pt(p.box.x1, p.box.y1 + 5));
  });
  if (!placements.length)
    Object.assign(box, { x0: 0, y0: 0, x1: 100, y1: 100 });
  return { placements, box, width: box.x1 - box.x0, height: box.y1 - box.y0 };
}
export const transformPoint = (place: Placement, p: P): P =>
  pt(p.x + place.x, p.y + place.y);
export const transformPath = (place: Placement, path: Seg[]) =>
  path.map((s) => mapSeg(s, (p) => transformPoint(place, p)));
export function pathD(path: Seg[], close = false): string {
  let x = NaN,
    y = NaN;
  const num = (v: number) => Number(v.toFixed(5));
  const out: string[] = [];
  path.forEach((s) => {
    if (
      Math.abs(s.a.x - x) > 1e-5 ||
      Math.abs(s.a.y - y) > 1e-5 ||
      !Number.isFinite(x)
    )
      out.push(`M${num(s.a.x)},${num(s.a.y)}`);
    if (s.k === "L") out.push(`L${num(s.b.x)},${num(s.b.y)}`);
    else
      out.push(
        `C${num(s.c1.x)},${num(s.c1.y)} ${num(s.c2.x)},${num(s.c2.y)} ${num(s.b.x)},${num(s.b.y)}`,
      );
    x = s.b.x;
    y = s.b.y;
  });
  return out.join(" ") + (close ? " Z" : "");
}
