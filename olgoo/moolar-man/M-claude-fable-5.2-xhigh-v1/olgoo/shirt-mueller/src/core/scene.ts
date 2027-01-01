/**
 * صحنهٔ مشترک: یک فهرست از خط و متن که صفحهٔ نمایش، SVG و PDF هر سه از روی آن رسم می‌شوند.
 * واحد: میلی‌متر. فهرست قطعه‌ها داده‌محور است و از draft.pieces می‌آید.
 */
import { type Box, type P, type Seg, add, emptyBox, flatten, grow, line, mapPath, pathBox, pt, sub, unit } from "./bezier";
import { type Draft, type PieceDef, outline } from "./draft";
import { FITS } from "./fields";
import { fa } from "./format";
import { seamActive, seamPath } from "./seam";

export type Layer = "outline" | "seam" | "guide" | "marks" | "grain" | "label";
export type Stroke = "main" | "stitch" | "cut" | "guide" | "fold" | "pleat" | "slit" | "place" | "cf" | "grain" | "notch" | "block";

interface Base {
  piece: string;
  sheet: string;
  layer: Layer;
  step: string;
  color: string;
}
export interface PathItem extends Base {
  t: "path";
  segs: Seg[];
  stroke: Stroke;
}
export interface DotItem extends Base {
  t: "dot";
  p: P;
  /** شعاع به میلی‌متر */
  r: number;
  fill: boolean;
}
export interface TextItem extends Base {
  t: "text";
  p: P;
  text: string;
  size: "xl" | "m" | "s";
  align: "l" | "c" | "r";
  rot: number;
}
export type Item = PathItem | DotItem | TextItem;

export interface SheetInfo {
  id: string;
  name: string;
  pieces: string[];
  /** برگهٔ ترسیم آموزشی برش نمی‌خورد */
  cut: boolean;
}
export interface Scene {
  items: Item[];
  boxes: Record<string, Box>;
  sheets: SheetInfo[];
  /** خط برش هر قطعه (mm) وقتی جای دوخت روشن است */
  cutPaths: Record<string, Seg[]>;
  seamTight: string[];
}

export const LAYERS: { id: Layer; label: string }[] = [
  { id: "seam", label: "جای دوخت" },
  { id: "guide", label: "خط‌های راهنما" },
  { id: "marks", label: "چرت، تا، دکمه" },
  { id: "grain", label: "راه پارچه" },
  { id: "label", label: "برچسب‌ها" },
];
export const TEXT_MM = { xl: 8, m: 3.8, s: 2.8 } as const;
export const STROKE_MM: Record<Stroke, { w: number; dash?: number[] }> = {
  main: { w: 0.5 },
  stitch: { w: 0.3, dash: [3, 1.5] },
  cut: { w: 0.5 },
  guide: { w: 0.18, dash: [1, 1.2] },
  fold: { w: 0.25, dash: [5, 1.2, 0.8, 1.2] },
  pleat: { w: 0.28 },
  slit: { w: 0.4 },
  place: { w: 0.22, dash: [2, 1] },
  cf: { w: 0.25, dash: [7, 1.5, 1, 1.5] },
  grain: { w: 0.3 },
  notch: { w: 0.4 },
  block: { w: 0.4 },
};
export const GUIDE_COLOR = "#6E7C8C";
export const INK = "#17202E";
export const SHEET_FA: Record<string, string> = {
  block: "نقشهٔ ترسیم", back: "پشت", yoke: "یوک", frontR: "جلوی راست", frontL: "جلوی چپ", sleeve: "آستین",
  small: "یقه، مچ، چاک، جیب", strips: "لایی سجاف‌ها",
};
const SMALL_ORDER = ["towerO", "towerU", "pocket", "cuff", "stand", "collar"];
const SHEET_ORDER = ["block", "back", "yoke", "frontR", "frontL", "sleeve", "small", "strips"];

const mm = (p: P): P => pt(p.x * 10, p.y * 10);

export function buildScene(d: Draft): Scene {
  const items: Item[] = [];
  const boxes: Record<string, Box> = {};
  const cutPaths: Record<string, Seg[]> = {};
  const seamTight: string[] = [];
  const seamOn = seamActive(d.S.seam);
  const fit = FITS.find((f) => f.id === d.S.fit)?.label ?? "";

  // ——— هر قطعه در مختصات خودش، سپس چیدمان ———
  interface Local {
    id: string;
    sheet: string;
    items: Item[];
    box: Box;
  }
  const locals: Local[] = [];

  const pieceLocal = (p: PieceDef): Local => {
    const out: Item[] = [];
    const b: Base = { piece: p.id, sheet: p.sheet, layer: "outline", step: p.step, color: p.color };
    const net = mapPath(outline(p), mm);
    out.push({ ...b, t: "path", segs: net, stroke: seamOn ? "stitch" : "main" });
    let w = 0;
    if (seamOn) {
      const r = seamPath(p.edges, d.S.seam);
      if (r.tight) seamTight.push(p.name);
      const cut = mapPath(r.path, mm);
      cutPaths[p.id] = cut;
      out.push({ ...b, t: "path", layer: "seam", step: "s16", segs: cut, stroke: "cut" });
      w = Math.max(d.S.seam.main, d.S.seam.curve);
    }
    for (const l of p.lines) {
      const segs = mapPath(l.segs, mm);
      const guide = l.style === "guide";
      out.push({ ...b, t: "path", layer: guide ? "guide" : "marks", segs, stroke: l.style, color: guide ? GUIDE_COLOR : p.color });
      if (l.label) {
        const s0 = segs[0];
        const v = unit(sub(s0.b, s0.a));
        const vertical = Math.abs(v.y) > Math.abs(v.x);
        const q = vertical ? pt(s0.a.x - 1.5, s0.a.y + Math.min(18, Math.abs(s0.b.y - s0.a.y) * 0.5) * Math.sign(s0.b.y - s0.a.y || 1)) : pt((s0.a.x + s0.b.x) / 2, s0.a.y - 1.5);
        out.push({ ...b, t: "text", layer: guide ? "guide" : "marks", p: q, text: l.label, size: "s", align: vertical ? "l" : "c", rot: vertical ? -90 : 0, color: guide ? GUIDE_COLOR : p.color });
      }
    }
    // لبه‌ای که روی تای پارچه می‌افتد، روی خود لبه نوشته می‌شود
    for (const e of p.edges) {
      if (e.kind !== "fold" || !e.segs.length) continue;
      const s0 = e.segs[0];
      const a = mm(s0.a);
      const c = mm(s0.b);
      const v = unit(sub(c, a));
      const inside = pt(-v.y, v.x);
      const mid = add(pt((a.x + c.x) / 2, (a.y + c.y) / 2), inside, 4.5);
      const vertical = Math.abs(v.y) > Math.abs(v.x);
      if (Math.hypot(c.x - a.x, c.y - a.y) > 45) out.push({ ...b, t: "text", layer: "marks", p: mid, text: "تای پارچه (دولا)", size: "s", align: "c", rot: vertical ? -90 : 0, color: p.color });
    }
    for (const n of p.notches) {
      const t = pt(-n.n.y, n.n.x);
      const offs = n.double ? [-0.25, 0.25] : [0];
      for (const o of offs) {
        const c = add(n.p, t, o);
        out.push({ ...b, t: "path", layer: "marks", segs: [line(mm(add(c, n.n, -0.35)), mm(add(c, n.n, Math.max(0.45, w))))], stroke: "notch", color: INK });
      }
    }
    for (const q of p.buttons) {
      out.push({ ...b, t: "dot", layer: "marks", p: mm(q), r: 5.5, fill: false, color: INK });
      out.push({ ...b, t: "path", layer: "marks", segs: [line(mm(pt(q.x - 0.3, q.y)), mm(pt(q.x + 0.3, q.y))), line(mm(pt(q.x, q.y - 0.3)), mm(pt(q.x, q.y + 0.3)))], stroke: "notch", color: INK });
    }
    for (const h of p.holes) {
      const a = add(h.p, h.dir, -h.len / 2);
      const e = add(h.p, h.dir, h.len / 2);
      const t = pt(-h.dir.y, h.dir.x);
      out.push({
        ...b, t: "path", layer: "marks", stroke: "notch", color: INK,
        segs: [line(mm(a), mm(e)), line(mm(add(a, t, -0.15)), mm(add(a, t, 0.15))), line(mm(add(e, t, -0.15)), mm(add(e, t, 0.15)))],
      });
    }
    // راه پارچه با سرپیکان دو طرف
    {
      const [g0, g1] = [mm(p.grain[0]), mm(p.grain[1])];
      const v = unit(sub(g1, g0));
      const t = pt(-v.y, v.x);
      const head = (tip: P, s: number): Seg[] => [line(add(add(tip, v, -4 * s), t, 1.6), tip), line(tip, add(add(tip, v, -4 * s), t, -1.6))];
      out.push({ ...b, t: "path", layer: "grain", segs: [line(g0, g1)], stroke: "grain", color: INK });
      out.push({ ...b, t: "path", layer: "grain", segs: [...head(g1, 1), ...head(g0, -1)], stroke: "grain", color: INK });
    }
    // کادر
    const box = emptyBox();
    for (const it of out) if (it.t === "path") pathBox(it.segs, box);
    // برچسب: نام، تعداد برش، لایی، یادداشت‌ها
    const bw = box.x1 - box.x0;
    const bh = box.y1 - box.y0;
    const at = mm(p.labelAt);
    const tb: Base = { ...b, layer: "label", color: INK };
    if (Math.min(bw, bh) < 90) {
      const tall = bh > bw * 1.5;
      const txt = `${p.name}، ${p.cut}`;
      if (tall) out.push({ ...tb, t: "text", p: pt(box.x1 + 5, (box.y0 + box.y1) / 2), text: txt, size: "s", align: "c", rot: -90 });
      else out.push({ ...tb, t: "text", p: pt((box.x0 + box.x1) / 2, box.y1 + 5.5), text: txt, size: "s", align: "c", rot: 0 });
      if (p.interfacing) {
        if (tall) out.push({ ...tb, t: "text", p: pt(box.x1 + 9.5, (box.y0 + box.y1) / 2), text: p.interfacing, size: "s", align: "c", rot: -90 });
        else out.push({ ...tb, t: "text", p: pt((box.x0 + box.x1) / 2, box.y1 + 10), text: p.interfacing, size: "s", align: "c", rot: 0 });
      }
    } else {
      let y = at.y;
      out.push({ ...tb, t: "text", p: pt(at.x, y), text: p.name, size: "xl", align: "c", rot: 0, color: p.color });
      y += 8;
      const rows = [p.cut, ...(p.interfacing ? [p.interfacing] : []), ...p.notes, `سایز ${d.S.size ? fa(d.S.size, 0) : "سفارشی"}، فرم ${fit}، ${seamOn ? "با جای دوخت" : "بدون جای دوخت"}`];
      for (const r of rows) {
        out.push({ ...tb, t: "text", p: pt(at.x, y), text: r, size: "s", align: "c", rot: 0 });
        y += 4.6;
      }
    }
    const full = emptyBox();
    for (const it of out) {
      if (it.t === "path") pathBox(it.segs, full);
      else if (it.t === "dot") grow(full, it.p);
      else {
        // کادر تقریبی متن؛ کادر دقیق را خروجی‌ها با اندازه‌گیری حروف می‌گیرند
        const h = TEXT_MM[it.size];
        const wd = it.text.length * h * 0.55;
        if (it.rot) {
          grow(full, pt(it.p.x - h, it.p.y - wd / 2));
          grow(full, pt(it.p.x + h * 0.4, it.p.y + wd / 2));
        } else {
          const x0 = it.align === "c" ? it.p.x - wd / 2 : it.align === "r" ? it.p.x - wd : it.p.x;
          grow(full, pt(x0, it.p.y - h));
          grow(full, pt(x0 + wd, it.p.y + h * 0.4));
        }
      }
    }
    return { id: p.id, sheet: p.sheet, items: out, box: full };
  };

  // برگهٔ ترسیم (آموزش)
  {
    const out: Item[] = [];
    const b: Base = { piece: "block", sheet: "block", layer: "outline", step: "s2", color: INK };
    for (const l of d.block.lines) {
      out.push({ ...b, t: "path", step: l.step, layer: l.kind === "guide" ? "guide" : "outline", segs: mapPath(l.segs, mm), stroke: l.kind === "guide" ? "guide" : "block", color: l.kind === "guide" ? GUIDE_COLOR : INK });
    }
    for (const q of d.block.points) {
      out.push({ ...b, t: "dot", step: q.step, layer: "marks", p: mm(q.p), r: 0.9, fill: true });
      out.push({ ...b, t: "text", step: q.step, layer: "label", p: add(mm(q.p), pt(3, -3)), text: q.name, size: "s", align: "l", rot: 0 });
    }
    const c = d.calc;
    const lab = (y: number, text: string, step: string) => out.push({ ...b, t: "text", step, layer: "label", p: pt(-6, y * 10 - 1.5), text, size: "s", align: "r", rot: 0, color: GUIDE_COLOR });
    lab(c.sd, `خط سینه ${fa(c.sd)}`, "s2");
    lab(c.waistY, `خط کمر ${fa(c.waistY)}`, "s2");
    lab(c.hipY, `خط باسن ${fa(c.hipY)}`, "s2");
    lab(c.len, `قد پیراهن ${fa(c.len)}`, "s2");
    out.push({ ...b, t: "text", step: "s2", layer: "label", p: pt(c.W * 5, c.len * 10 + 16), text: "نقشهٔ ترسیم پایه (برای آموزش؛ برش نمی‌خورد)", size: "m", align: "c", rot: 0 });
    const box = emptyBox();
    for (const it of out) {
      if (it.t === "path") pathBox(it.segs, box);
      else grow(box, it.p);
    }
    box.x0 -= 45;
    box.y1 += 6;
    locals.push({ id: "block", sheet: "block", items: out, box });
  }
  for (const p of d.pieces) locals.push(pieceLocal(p));

  // ——— چیدمان: قطعه‌های هر برگ کنار هم، برگ‌ها در ردیف ———
  const GAP = 25;
  const SHEET_GAP = 90;
  const sheets: SheetInfo[] = [];
  let sx = 0;
  let sy = 0;
  let rowH = 0;
  const all = emptyBox();
  for (const sid of SHEET_ORDER) {
    const ls = locals.filter((l) => l.sheet === sid);
    if (!ls.length) continue;
    // قطعه‌های کوچک: بلندها کنار هم، باریک‌ها زیر هم؛ پهنای برگه به اندازهٔ دو ستون A4 تا کاغذ هدر نرود
    if (sid === "small") ls.sort((a, b) => SMALL_ORDER.indexOf(a.id) - SMALL_ORDER.indexOf(b.id));
    const wrap = sid === "small" ? 360 : Infinity;
    const placed: { l: Local; dx: number; dy: number }[] = [];
    let x = 0;
    let y = 0;
    let h = 0;
    let wMax = 0;
    for (const l of ls) {
      const w = l.box.x1 - l.box.x0;
      if (x > 0 && x + w > wrap) {
        x = 0;
        y += h + GAP;
        h = 0;
      }
      placed.push({ l, dx: x - l.box.x0, dy: y - l.box.y0 });
      x += w + GAP;
      wMax = Math.max(wMax, x - GAP);
      h = Math.max(h, l.box.y1 - l.box.y0);
    }
    const sheetH = y + h;
    if (sx > 0 && sx + wMax > 2600) {
      sx = 0;
      sy += rowH + SHEET_GAP;
      rowH = 0;
    }
    const sb = emptyBox();
    for (const { l, dx, dy } of placed) {
      const o = pt(sx + dx, sy + dy);
      const mv = (p: P) => pt(p.x + o.x, p.y + o.y);
      for (const it of l.items) {
        if (it.t === "path") items.push({ ...it, segs: mapPath(it.segs, mv) });
        else items.push({ ...it, p: mv(it.p) });
      }
      if (cutPaths[l.id]) cutPaths[l.id] = mapPath(cutPaths[l.id], mv);
      const pb: Box = { x0: l.box.x0 + o.x, y0: l.box.y0 + o.y, x1: l.box.x1 + o.x, y1: l.box.y1 + o.y };
      boxes[l.id] = pb;
      grow(sb, pt(pb.x0, pb.y0));
      grow(sb, pt(pb.x1, pb.y1));
    }
    boxes[`sheet:${sid}`] = sb;
    grow(all, pt(sb.x0, sb.y0));
    grow(all, pt(sb.x1, sb.y1));
    sheets.push({ id: sid, name: SHEET_FA[sid] ?? sid, pieces: ls.map((l) => l.id), cut: sid !== "block" });
    sx += wMax + SHEET_GAP;
    rowH = Math.max(rowH, sheetH);
  }
  boxes.all = all;
  return { items, boxes, sheets, cutPaths, seamTight };
}

export function toD(segs: Seg[]): string {
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  let d = "";
  let lx = NaN;
  let ly = NaN;
  for (const s of segs) {
    if (!(Math.abs(s.a.x - lx) < 1e-6 && Math.abs(s.a.y - ly) < 1e-6)) d += `M${n(s.a.x)} ${n(s.a.y)}`;
    d += s.k === "L" ? `L${n(s.b.x)} ${n(s.b.y)}` : `C${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)}`;
    lx = s.b.x;
    ly = s.b.y;
  }
  return d;
}
/** نقطه‌های نمونه برای کنترل پوشش چاپ */
export const samplePts = (segs: Seg[]): P[] => flatten(segs, 3);
