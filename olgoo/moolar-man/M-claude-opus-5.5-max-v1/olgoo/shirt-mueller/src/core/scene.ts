/**
 * لایهٔ scene: یک فهرست از خط و متن که صفحهٔ نمایش، SVG و PDF هر سه از روی آن رسم می‌شوند.
 * واحد: میلی‌متر. فهرست قطعه‌ها داده‌محور است (PIECES). جای دوخت فقط این‌جا و فقط از روی لبه‌های خالص ساخته می‌شود.
 */
import { type Box, type P, type Seg, at, emptyBox, grow, line, mapSeg, pt } from "./bezier";
import { type Draft, type MarkKind, type PieceGeom, type PieceId, PIECE_IDS, outline } from "./draft";
import { fa } from "./format";
import { seamActive, seamPath } from "./seam";

export type Piece = PieceId;
export type Layer = "outline" | "guide" | "points" | "darts" | "grain" | "marks" | "formula" | "seam";
export type Stroke = "main" | "stitch" | "dart" | "guide" | "level" | "cut" | "grain" | "notch";

export interface PathItem { t: "path"; id: string; piece: Piece; layer: Layer; step: string; segs: Seg[]; stroke: Stroke }
export interface DotItem { t: "dot"; id: string; piece: Piece; layer: Layer; step: string; p: P }
export interface TextItem {
  t: "text"; id: string; piece: Piece; layer: Layer; step: string;
  p: P; a: P; text: string; short?: string; size: "xl" | "m" | "s"; align: "l" | "c" | "r"; rot: number; prio: number;
}
export type Item = PathItem | DotItem | TextItem;
export interface Scene { items: Item[]; boxes: Record<Piece | "all", Box>; origin: Record<Piece, number>; seamTight: boolean }

/** تعریف داده‌محور قطعه‌ها: نام، رنگ، تعداد برش، تا، لایی و یادداشت برش */
export interface PieceDef { id: PieceId; fa: string; color: string; fabric: number; inter: string; fold: boolean; pair: boolean; note: string }
export const PIECES: PieceDef[] = [
  { id: "back", fa: "پشت", color: "#1D5AA6", fabric: 1, inter: "ندارد", fold: true, pair: false, note: "وسط پشت روی تای پارچه" },
  { id: "yoke", fa: "یوک", color: "#3A6FC4", fabric: 2, inter: "ندارد", fold: true, pair: false, note: "رویه و آستر یوک، هر دو روی تا" },
  { id: "frontR", fa: "جلوی راست (دکمه)", color: "#BC2F4A", fabric: 1, inter: "نوار سجاف", fold: false, pair: false, note: "سمت راست پوشنده؛ پارچه رو به بالا" },
  { id: "frontL", fa: "جلوی چپ (جادکمه)", color: "#93206B", fabric: 1, inter: "نوار سجاف", fold: false, pair: false, note: "سمت چپ پوشنده؛ پارچه رو به بالا" },
  { id: "bandL", fa: "سجاف جادکمه (جدا)", color: "#B4531B", fabric: 1, inter: "۱ عدد نیم‌پهنا", fold: false, pair: false, note: "روی خط تا دولا می‌شود" },
  { id: "bandR", fa: "سجاف دکمه (جدا)", color: "#B4531B", fabric: 1, inter: "۱ عدد", fold: false, pair: false, note: "به داخل برمی‌گردد" },
  { id: "sleeve", fa: "آستین", color: "#0C7458", fabric: 2, inter: "ندارد", fold: false, pair: true, note: "یک جفت قرینه" },
  { id: "placket", fa: "پلاکت برجی", color: "#5B7F1A", fabric: 2, inter: "اختیاری", fold: false, pair: true, note: "یک جفت قرینه" },
  { id: "under", fa: "زیرپلاکت چاک", color: "#6F8E2A", fabric: 2, inter: "ندارد", fold: false, pair: true, note: "یک جفت" },
  { id: "cuff", fa: "مچ", color: "#7A4BC2", fabric: 4, inter: "۲ عدد", fold: false, pair: false, note: "رویه و آستر برای دو مچ" },
  { id: "stand", fa: "پایهٔ یقه", color: "#8A5A00", fabric: 2, inter: "۱ عدد", fold: true, pair: false, note: "وسط پشت روی تا" },
  { id: "collar", fa: "برگردان یقه", color: "#A8321E", fabric: 2, inter: "۱ عدد", fold: true, pair: false, note: "وسط پشت روی تا" },
  { id: "pocket", fa: "جیب", color: "#2E6F8E", fabric: 1, inter: "ندارد", fold: false, pair: false, note: "روی جلوی چپ" },
];
export const PIECE_DEF = Object.fromEntries(PIECES.map((p) => [p.id, p])) as Record<PieceId, PieceDef>;
export const PIECE_FA = Object.fromEntries(PIECES.map((p) => [p.id, p.fa])) as Record<PieceId, string>;
export const PIECE_COLOR = Object.fromEntries(PIECES.map((p) => [p.id, p.color])) as Record<PieceId, string>;
export const cutText = (d: PieceDef): string =>
  `برش: ${fa(d.fabric, 0)} عدد${d.fold ? " روی تا" : ""}${d.pair ? " (جفت)" : ""} — لایی: ${d.inter}`;
export const activePieces = (d: Draft): PieceId[] => PIECE_IDS.filter((id) => d.pieces[id].active);

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "guide", label: "راهنما" },
  { id: "points", label: "نقاط" },
  { id: "darts", label: "پیلی، پنس، چاک" },
  { id: "grain", label: "راه‌پارچه" },
  { id: "marks", label: "چرت، دکمه، تا، لایی" },
  { id: "formula", label: "فرمول‌ها" },
  { id: "seam", label: "جای دوخت" },
];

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
export const GUIDE_COLOR = "#6E7C8C";
export const INK = "#17202E";
export const colorOf = (it: { piece: Piece; stroke?: Stroke }): string =>
  it.stroke === "guide" || it.stroke === "level" ? GUIDE_COLOR : it.stroke === "cut" ? INK : PIECE_COLOR[it.piece];

const MARK_STYLE: Record<MarkKind, { layer: Layer; stroke: Stroke }> = {
  notch: { layer: "marks", stroke: "notch" }, notch2: { layer: "marks", stroke: "notch" },
  button: { layer: "marks", stroke: "notch" }, hole: { layer: "marks", stroke: "notch" },
  fold: { layer: "marks", stroke: "level" }, stitch: { layer: "marks", stroke: "stitch" },
  cf: { layer: "marks", stroke: "guide" }, inter: { layer: "marks", stroke: "guide" }, place: { layer: "marks", stroke: "stitch" },
  guide: { layer: "guide", stroke: "guide" }, level: { layer: "guide", stroke: "level" },
  pleat: { layer: "darts", stroke: "dart" }, dart: { layer: "darts", stroke: "dart" }, slit: { layer: "darts", stroke: "dart" },
};

export const STEP_OF_EDGE: Record<string, string> = {
  cbB: "b1", yokeSeamB: "b2", armB: "b2", sideB: "b3", hemB: "b4",
  neckY: "y1", shY: "y1", armY: "y1", yokeSeamY: "y1", cbY: "y1",
  armF: "f1", shF: "f1", neckF: "f2", sideF: "f3", hemF: "f3", edgeF: "f4",
  cap: "s2", ulF: "s4", hemS: "s4", ulB: "s4", plk: "s5", und: "s5",
};
const stepOf = (piece: PieceId, edgeId: string): string =>
  STEP_OF_EDGE[edgeId] ?? ({ bandL: "f6", bandR: "f6", cuff: "c1", stand: "k2", collar: "k2", pocket: "k1" } as Partial<Record<PieceId, string>>)[piece] ?? "x1";

const ROWS: PieceId[][] = [["back", "yoke", "frontR", "frontL", "bandL", "bandR"], ["sleeve", "cuff", "placket", "under", "stand", "collar", "pocket"]];
const GAP = 6; // cm

/** تبدیل قاب ترسیم (cm) به قاب صحنه (mm) */
const tf = (g: PieceGeom, dx: number, dy: number) => (p: P): P => pt(((g.mirror ? -p.x : p.x) + dx) * 10, (p.y + dy) * 10);
function boxOf(segs: Seg[], mirror: boolean): Box {
  const b = emptyBox();
  for (const s of segs) for (let i = 0; i <= 16; i++) { const q = at(s, i / 16); grow(b, pt(mirror ? -q.x : q.x, q.y)); }
  return b;
}

export function buildScene(d: Draft): Scene {
  const items: Item[] = [];
  const seamOn = seamActive(d.inp.seam);
  let seamTight = false;
  const boxes = {} as Record<Piece | "all", Box>;
  const origin = {} as Record<Piece, number>;
  const all = emptyBox();
  let y0 = 0;
  for (const row of ROWS) {
    let x0 = 0;
    let rowH = 0;
    for (const id of row) {
      const g = d.pieces[id];
      if (!g.active) { boxes[id] = { x0: 0, y0: 0, x1: 0, y1: 0 }; origin[id] = 0; continue; }
      const net = outline(g);
      const sp = seamOn ? seamPath(g.edges, d.inp.seam) : null;
      if (sp?.tight) seamTight = true;
      const bb = boxOf(sp ? [...net, ...sp.path] : net, g.mirror);
      const margin = 1.2; // جای چرت و برچسب
      const dx = x0 - bb.x0 + margin;
      const dy = y0 - bb.y0 + margin;
      const T = tf(g, dx, dy);
      const mapS = (s: Seg) => mapSeg(s, T);
      const def = PIECE_DEF[id];
      g.edges.forEach((e, i) => items.push({ t: "path", id: `${id}-e${i}`, piece: id, layer: "outline", step: stepOf(id, e.id), segs: e.segs.map(mapS), stroke: "main" }));
      g.marks.forEach((m, i) => {
        const st = MARK_STYLE[m.kind];
        items.push({ t: "path", id: `${id}-m${i}`, piece: id, layer: st.layer, step: m.step, segs: m.segs.map(mapS), stroke: st.stroke });
        if (m.label) {
          const s0 = m.segs[0];
          const mid = T(at(s0, 0.5));
          items.push({ t: "text", id: `${id}-ml${i}`, piece: id, layer: st.layer, step: m.step, p: pt(mid.x + 2, mid.y - 2), a: mid, text: m.label, size: "s", align: "l", rot: 0, prio: 4 });
        }
      });
      const ga = T(g.grain[0]);
      const gb = T(g.grain[1]);
      items.push({ t: "path", id: `${id}-grain`, piece: id, layer: "grain", step: stepOf(id, ""), segs: [line(ga, gb)], stroke: "grain" });
      if (sp) items.push({ t: "path", id: `${id}-seam`, piece: id, layer: "seam", step: "x1", segs: sp.path.map(mapS), stroke: "cut" });
      // برچسب قطعه: نام، برش، تا، لایی
      const c = pt((ga.x + gb.x) / 2, (ga.y + gb.y) / 2);
      const small = bb.x1 - bb.x0 < 16 || bb.y1 - bb.y0 < 9;
      const lines = [def.fa, cutText(def), def.note, `${d.inp.table === "A" ? "جدول A" : "جدول B"} · سایز ${fa(d.inp.size, 0)}`];
      lines.forEach((tx, k) => items.push({
        t: "text", id: `${id}-lbl${k}`, piece: id, layer: "outline", step: stepOf(id, ""),
        p: pt(c.x + (small ? 0 : 3), c.y - 6 + k * (k === 0 ? 0 : 4.4) + (k > 0 ? 3 : 0)), a: c, text: tx, size: k === 0 ? "m" : "s", align: small ? "c" : "l", rot: 0, prio: k === 0 ? 9 : 5,
      }));
      const bw = (bb.x1 - bb.x0) + 2 * margin;
      const bh = (bb.y1 - bb.y0) + 2 * margin;
      const pb = { x0: x0 * 10, y0: y0 * 10, x1: (x0 + bw) * 10, y1: (y0 + bh) * 10 };
      boxes[id] = pb;
      origin[id] = pb.x0;
      grow(all, pt(pb.x0, pb.y0));
      grow(all, pt(pb.x1, pb.y1));
      x0 += bw + GAP;
      rowH = Math.max(rowH, bh);
    }
    y0 += rowH + GAP;
  }
  // نقاط و فرمول‌های کلیدی روی پشت/جلو/آستین
  addPoints(d, items);
  boxes.all = all;
  return { items, boxes, origin, seamTight };
}

function addPoints(d: Draft, items: Item[]) {
  const v = d.v;
  const put = (piece: PieceId, q: P, label: string, formula: string, step: string) => {
    const g = d.pieces[piece];
    const path = items.find((it) => it.t === "path" && it.piece === piece && it.layer === "outline") as PathItem | undefined;
    if (!path) return;
    // همان تبدیل قطعه: از روی اولین لبه پیدا می‌شود
    const e0 = g.edges[0].segs[0].a;
    const s0 = path.segs[0].a;
    const k = g.mirror ? -1 : 1;
    const p = pt(s0.x + (q.x - e0.x) * 10 * k, s0.y + (q.y - e0.y) * 10);
    items.push({ t: "dot", id: `${piece}-pt-${label}`, piece, layer: "points", step, p });
    items.push({ t: "text", id: `${piece}-f-${label}`, piece, layer: "formula", step, p: pt(p.x + 2, p.y + 4), a: p, text: `${label}: ${formula}`, short: label, size: "s", align: "l", rot: 0, prio: 3 });
  };
  put("back", pt(v.Bw, v.ySd - v.Sd / 4), "Bw", `${fa(v.bwRaw, 2)} + ${fa(v.E * v.fb, 2)} = ${fa(v.Bw, 2)}`, "b2");
  put("back", pt(v.xSide, v.ySd), "پهلو", `¼Cg + ¼×آزادی = ${fa(v.xSide, 2)}`, "b3");
  put("frontR", pt(v.Bw + v.Sw, v.ySd - v.Sw / 4), "Sw", `${fa(v.swRaw, 2)} + ${fa(v.E * v.fs, 2)} = ${fa(v.Sw, 2)}`, "f1");
  put("frontR", pt(v.W, v.ySd), "Cw", `${fa(v.cwRaw, 2)} + ${fa(v.E * v.ff, 2)} = ${fa(v.Cw, 2)}`, "f1");
  put("sleeve", pt(0, v.CH), "کاپ", `Ac/3 − k = ${fa(v.Ac, 1)}/3 − ${fa(d.P.capK, 1)} = ${fa(v.CH, 2)}`, "s1");
}

/** پیکان راه‌پارچه در دو سر خط */
export function grainHeads(it: PathItem, size: number): [P, P, P][] {
  const a = it.segs[0].a;
  const b = it.segs[0].b;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const h = (p: P, s: number): [P, P, P] => [pt(p.x + s * size * ux - size * 0.5 * uy, p.y + s * size * uy + size * 0.5 * ux), p, pt(p.x + s * size * ux + size * 0.5 * uy, p.y + s * size * uy - size * 0.5 * ux)];
  return [h(a, 1), h(b, -1)];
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
