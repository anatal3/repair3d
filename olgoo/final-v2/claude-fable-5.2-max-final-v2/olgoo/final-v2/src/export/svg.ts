import type { AuditRow } from "../core/audit";
import type { Box } from "../core/bezier";
import { NothingToPrint, assertExportable } from "../core/gate";
import {
  type Item, type Layer, type Piece, type Scene, LAYERS, STROKE_MM, TEXT_MM, colorOf, grainHeads, toD, GUIDE_COLOR, INK,
} from "../core/scene";
import { parseD, shape, textWidth } from "./outline";

export type TextMode = "outline" | "live" | "none";
const f = (n: number) => String(Math.round(n * 1000) / 1000);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const textColor = (it: Item): string =>
  it.t === "text" && it.layer === "outline" ? INK : it.t === "text" && (it.layer === "guide" || it.layer === "waist" || it.layer === "dress" || it.layer === "shirt") ? "#4A5868" : it.t === "text" ? colorOf({ piece: it.piece }) : GUIDE_COLOR;

/** کادر چاپی یک متن در مختصات صحنه (mm) */
export function textBox(it: Extract<Item, { t: "text" }>, b: Box): Box {
  const h = TEXT_MM[it.size];
  const w = textWidth(it.text, h);
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -w : -w / 2;
  const pts = [[x0, -h], [x0 + w, h * 0.35]];
  const r = (it.rot * Math.PI) / 180;
  for (const [x, y] of [pts[0], pts[1], [pts[0][0], pts[1][1]], [pts[1][0], pts[0][1]]]) {
    const X = it.p.x + x * Math.cos(r) - y * Math.sin(r);
    const Y = it.p.y + x * Math.sin(r) + y * Math.cos(r);
    b.x0 = Math.min(b.x0, X);
    b.x1 = Math.max(b.x1, X);
    b.y0 = Math.min(b.y0, Y);
    b.y1 = Math.max(b.y1, Y);
  }
  return b;
}

function textSvg(it: Extract<Item, { t: "text" }>, mode: TextMode): string {
  const size = TEXT_MM[it.size];
  const col = textColor(it);
  const rot = it.rot ? ` rotate(${it.rot})` : "";
  if (mode === "live") {
    const anchor = it.align === "l" ? "end" : it.align === "r" ? "start" : "middle"; // در متن راست‌به‌چپ جای start و end برعکس است
    return `<text transform="translate(${f(it.p.x)} ${f(it.p.y)})${rot}" font-family="Vazirmatn, Tahoma, Arial, sans-serif" font-size="${size}" fill="${col}" text-anchor="${anchor}" direction="rtl" unicode-bidi="embed">${esc(it.text)}</text>`;
  }
  const s = shape(it.text);
  const k = size / 1000;
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -s.w : -s.w / 2;
  let d = "";
  for (const g of s.glyphs) {
    for (const c of parseD(g.d)) d += c.c + c.a.map((v, i) => f((i % 2 ? v : v + g.x + x0) * k)).join(" ");
  }
  return `<path transform="translate(${f(it.p.x)} ${f(it.p.y)})${rot}" fill="${col}" stroke="none" d="${d}"><title>${esc(it.text)}</title></path>`;
}

function itemSvg(it: Item, mode: TextMode): string {
  if (it.t === "text") return mode === "none" ? "" : textSvg(it, mode);
  if (it.t === "dot") return `<circle cx="${f(it.p.x)}" cy="${f(it.p.y)}" r="0.8" fill="${colorOf(it)}" stroke="none"/>`;
  const st = STROKE_MM[it.stroke];
  const col = colorOf(it);
  const dash = st.dash ? ` stroke-dasharray="${st.dash.join(" ")}"` : "";
  let out = `<path d="${toD(it.segs)}" fill="none" stroke="${col}" stroke-width="${st.w}"${dash} stroke-linecap="round" stroke-linejoin="round"/>`;
  if (it.stroke === "grain") {
    for (const h of grainHeads(it, 4)) out += `<polyline points="${h.map((p) => `${f(p.x)},${f(p.y)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="${st.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}

export function sceneToSvg(scene: Scene, o: { layers: Set<Layer>; pieces: Piece[]; text: TextMode; title: string; audit?: AuditRow[] }): string {
  if (o.audit) assertExportable(o.audit); // ردیف قرمز = بدون فایل
  const items = scene.items.filter((it) => o.layers.has(it.layer) && o.pieces.includes(it.piece));
  // بدون هیچ خط یا نقطه، کادر بی‌نهایت و فایل خراب می‌شد (width="-Infinitymm")
  if (!items.some((it) => it.t !== "text")) throw new NothingToPrint();
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const it of items) {
    if (it.t === "text") {
      if (o.text !== "none") textBox(it, b);
    } else {
      const src = it.t === "path" ? it.segs.flatMap((s) => (s.k === "L" ? [s.a, s.b] : [s.a, s.c1, s.c2, s.b])) : [it.p];
      for (const p of src) {
        b.x0 = Math.min(b.x0, p.x);
        b.x1 = Math.max(b.x1, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.y1 = Math.max(b.y1, p.y);
      }
    }
  }
  if (![b.x0, b.y0, b.x1, b.y1].every(Number.isFinite)) throw new NothingToPrint();
  const pad = 10;
  const w = b.x1 - b.x0 + pad * 2;
  const h = b.y1 - b.y0 + pad * 2;
  const all: { id: Layer; label: string }[] = [{ id: "outline", label: "خط الگو" }, ...LAYERS];
  const names: Record<Piece, string> = { back: "back", front: "front", sleeve: "sleeve" };
  const groups = all
    .filter((l) => o.layers.has(l.id))
    .map((l) => {
      const inner = o.pieces
        .map((p) => {
          const body = items.filter((it) => it.layer === l.id && it.piece === p).map((it) => itemSvg(it, o.text)).join("\n");
          return body.trim() ? `<g id="${l.id}-${names[p]}">\n${body}\n</g>` : "";
        })
        .filter(Boolean)
        .join("\n");
      return inner ? `<g id="layer-${l.id}" inkscape:groupmode="layer" inkscape:label="${esc(l.label)}">\n${inner}\n</g>` : "";
    })
    .filter(Boolean)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" version="1.1" width="${f(w)}mm" height="${f(h)}mm" viewBox="${f(b.x0 - pad)} ${f(b.y0 - pad)} ${f(w)} ${f(h)}">
<title>${esc(o.title)}</title>
<desc>1 user unit = 1 mm. Import at 96 DPI / millimetres.</desc>
${groups}
</svg>
`;
}
