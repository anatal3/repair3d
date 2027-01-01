/** Final independent cut-line layer. No input to the net drafting engine. */
import ClipperLib from "clipper-lib";
import { type P, type Seg, flattenPath, polygonPath, pathBox, dist, pt } from "./bezier";
import type { PatternPiece } from "./draft";
import type { Project } from "./fields";
export interface CutLine { piece: string; paths: Seg[][]; fragments: number; errors: string[] }
const SCALE = 10000;
const ints = (p: P[]) => p.map(q => ({ X: Math.round(q.x * SCALE), Y: Math.round(q.y * SCALE) }));
const ring = (path: Seg[]) => { const p = flattenPath(path, 0.0075); return p.length > 1 && dist(p[0], p[p.length - 1]) < 1e-8 ? p.slice(0, -1) : p; };
function booleanPaths(subject: ClipperLib.Paths, clip: ClipperLib.Paths, type: ClipperLib.ClipType): ClipperLib.Paths {
  const c = new ClipperLib.Clipper();
  c.AddPaths(subject, ClipperLib.PolyType.ptSubject, true);
  if (clip.length) c.AddPaths(clip, ClipperLib.PolyType.ptClip, true);
  const out: ClipperLib.Paths = [];
  c.Execute(type, out, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return out;
}
export function cutLine(piece: PatternPiece, project: Project): CutLine {
  if (!project.seamEnabled) return { piece: piece.id, paths: [], fragments: 0, errors: [] };
  try {
    const net = ints(ring(piece.outline));
    if (!ClipperLib.Clipper.Orientation(net)) net.reverse();
    const co = new ClipperLib.ClipperOffset(2, 0.0075 * SCALE);
    co.AddPath(net, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
    let result: ClipperLib.Paths = [];
    co.Execute(result, project.p.seam_main * SCALE);
    if (piece.hem && project.p.seam_hem > project.p.seam_main) {
      const hem = flattenPath(piece.hem.path, 0.0075);
      const { direction: d } = piece.hem;
      const band = [...hem, ...[...hem].reverse().map(q => pt(q.x + d.x * project.p.seam_hem, q.y + d.y * project.p.seam_hem))];
      const clip = ints(band); if (!ClipperLib.Clipper.Orientation(clip)) clip.reverse();
      result = booleanPaths([...result, clip], [], ClipperLib.ClipType.ctUnion);
    }
    if (piece.foldX !== undefined) {
      const b = pathBox(piece.outline), x = piece.foldX;
      result = booleanPaths(result, [ints([pt(x, b.y0 - 20), pt(b.x1 + 20, b.y0 - 20), pt(b.x1 + 20, b.y1 + 20), pt(x, b.y1 + 20)])], ClipperLib.ClipType.ctIntersection);
    }
    const clean = result.map(path => ClipperLib.Clipper.CleanPolygon(path, 0.0005 * SCALE)).filter(path => Math.abs(ClipperLib.Clipper.Area(path)) > SCALE * SCALE * 0.01);
    return { piece: piece.id, paths: clean.map(path => polygonPath(path.map(q => { const x = q.X / SCALE; return pt(piece.foldX !== undefined && Math.abs(x - piece.foldX) <= 0.0002 ? piece.foldX : x, q.Y / SCALE); }))), fragments: clean.length, errors: clean.length === 1 ? [] : [`خط برش «${piece.name}» به ${clean.length} ناحیه تقسیم شده است.`] };
  } catch { return { piece: piece.id, paths: [], fragments: 0, errors: [`افست خط برش «${piece.name}» ناموفق بود.`] }; }
}
export function allCutLines(pieces: PatternPiece[], project: Project): Record<string, CutLine> {
  return Object.fromEntries(pieces.map(piece => [piece.id, cutLine(piece, project)]));
}
