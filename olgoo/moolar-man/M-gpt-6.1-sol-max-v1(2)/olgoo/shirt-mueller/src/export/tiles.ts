import type { Draft, PatternPiece } from "../core/types";
import { pathBox, type Box } from "../core/bezier";
export interface PrintOptions {
  paper: "A4" | "A3" | "custom";
  width: number;
  height: number;
  landscape: boolean;
  overlap: number;
  margin: number;
  acknowledged: boolean;
  ids: string[];
}
export interface Tile {
  piece: string;
  row: number;
  col: number;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PiecePlan {
  piece: PatternPiece;
  box: Box;
  cols: number;
  rows: number;
  tiles: Tile[];
}
export interface PrintPlan {
  width: number;
  height: number;
  contentWidth: number;
  contentHeight: number;
  header: number;
  footer: number;
  pages: number;
  pieces: PiecePlan[];
  options: PrintOptions;
}
export const defaultPrintOptions = (d: Draft): PrintOptions => ({
  paper: "A4",
  width: 210,
  height: 297,
  landscape: false,
  overlap: 10,
  margin: 8,
  acknowledged: false,
  ids: d.pieces.map((p) => p.id),
});
export function paperSize(o: PrintOptions): [number, number] {
  const sizes = { A4: [210, 297], A3: [297, 420] };
  let [w, h] = o.paper === "custom" ? [o.width, o.height] : sizes[o.paper];
  if (o.landscape) [w, h] = [h, w];
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    Math.min(w, h) < 148 ||
    Math.max(w, h) < 210 ||
    Math.max(w, h) > 5000
  )
    throw new Error("کاغذ باید حداقل ۱۴۸ × ۲۱۰ و حداکثر ۵۰۰۰ میلی‌متر باشد.");
  return [w, h];
}
export function planTiles(d: Draft, o: PrintOptions): PrintPlan {
  const [width, height] = paperSize(o),
    header = 13,
    footer = 10;
  if (
    !Number.isFinite(o.margin) ||
    o.margin < 5 ||
    o.margin > 20 ||
    !Number.isFinite(o.overlap) ||
    o.overlap < 5 ||
    o.overlap > 25
  )
    throw new Error("حاشیه ۵ تا ۲۰ و هم‌پوشانی ۵ تا ۲۵ میلی‌متر مجاز است.");
  const contentWidth = width - 2 * o.margin,
    contentHeight = height - 2 * o.margin - header - footer;
  if (contentWidth < 100 || contentHeight < 100)
    throw new Error(
      "این ترکیب کاغذ و حاشیه، مربع کالیبراسیون ۱۰۰ میلی‌متری را جا نمی‌دهد. حاشیه را کمتر یا کاغذ را بزرگ‌تر کنید.",
    );
  if (contentWidth <= o.overlap + 20 || contentHeight <= o.overlap + 20)
    throw new Error("ناحیه قابل چاپ خیلی کوچک است.");
  let page = 2;
  const pieces = d.pieces
    .filter((p) => o.ids.includes(p.id))
    .map((piece) => {
      const b = pathBox([
        ...piece.cutPath,
        ...piece.net,
        ...piece.marks.flatMap((m) => m.segs),
      ]);
      const box = {
        x0: b.x0 * 10 - 4,
        y0: b.y0 * 10 - 4,
        x1: b.x1 * 10 + 4,
        y1: b.y1 * 10 + 4,
      };
      const cols = Math.max(
        1,
        Math.ceil((box.x1 - box.x0 - o.overlap) / (contentWidth - o.overlap)),
      );
      const rows = Math.max(
        1,
        Math.ceil((box.y1 - box.y0 - o.overlap) / (contentHeight - o.overlap)),
      );
      const tiles: Tile[] = [];
      for (let row = 0; row < rows; row++)
        for (let col = 0; col < cols; col++)
          tiles.push({
            piece: piece.id,
            row,
            col,
            page: ++page,
            x: box.x0 + col * (contentWidth - o.overlap),
            y: box.y0 + row * (contentHeight - o.overlap),
            width: contentWidth,
            height: contentHeight,
          });
      return { piece, box, cols, rows, tiles };
    });
  if (page > 2000) throw new Error("تعداد برگ از حد امن ۲۰۰۰ بیشتر است.");
  return {
    width,
    height,
    contentWidth,
    contentHeight,
    header,
    footer,
    pages: page,
    pieces,
    options: o,
  };
}
