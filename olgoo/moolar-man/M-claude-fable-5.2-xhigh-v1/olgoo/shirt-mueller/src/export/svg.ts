/** خروجی SVG برداری ۱:۱ (واحد mm). متن‌ها به مسیر تبدیل می‌شوند تا به فونت نصب‌شده وابسته نباشند. */
import type { Box } from "../core/bezier";
import { type Item, type Layer, type Scene, STROKE_MM, TEXT_MM, toD } from "../core/scene";
import { shape, textWidth } from "./outline";

type TextIt = Extract<Item, { t: "text" }>;

/** کادر دقیق متن روی صفحه (با چرخش ۰ یا ۹۰− درجه) */
export function textBox(it: TextIt, b: Box): Box {
  const h = TEXT_MM[it.size];
  const w = textWidth(it.text, h);
  const x0 = it.align === "l" ? 0 : it.align === "r" ? -w : -w / 2;
  const put = (x: number, y: number) => {
    b.x0 = Math.min(b.x0, x);
    b.x1 = Math.max(b.x1, x);
    b.y0 = Math.min(b.y0, y);
    b.y1 = Math.max(b.y1, y);
  };
  for (const lx of [x0, x0 + w]) {
    for (const ly of [-0.85 * h, 0.3 * h]) {
      if (it.rot) put(it.p.x + ly, it.p.y - lx);
      else put(it.p.x + lx, it.p.y + ly);
    }
  }
  return b;
}

export const visible = (scene: Scene, sheets: string[], layers: Set<Layer>): Item[] =>
  scene.items.filter((it) => sheets.includes(it.sheet) && (it.layer === "outline" || layers.has(it.layer)));

export function sceneToSvg(scene: Scene, o: { layers: Set<Layer>; sheets: string[]; title: string }): string {
  const items = visible(scene, o.sheets, o.layers);
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const s of o.sheets) {
    const b = scene.boxes[`sheet:${s}`];
    if (!b) continue;
    box.x0 = Math.min(box.x0, b.x0);
    box.y0 = Math.min(box.y0, b.y0);
    box.x1 = Math.max(box.x1, b.x1);
    box.y1 = Math.max(box.y1, b.y1);
  }
  for (const it of items) if (it.t === "text") textBox(it, box);
  if (!Number.isFinite(box.x0)) return `<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm"/>`;
  const pad = 12;
  const W = box.x1 - box.x0 + 2 * pad;
  const H = box.y1 - box.y0 + 2 * pad + 14;
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
  const out: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="${n(box.x0 - pad)} ${n(box.y0 - pad)} ${n(W)} ${n(H)}">`,
    `<title>${esc(o.title)}</title>`,
    `<desc>الگوی پیراهن مردانه به روش مولر؛ مقیاس ۱:۱، واحد میلی‌متر</desc>`,
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">`,
  ];
  const text = (it: TextIt) => {
    const h = TEXT_MM[it.size];
    const s = shape(it.text);
    const k = h / 1000;
    const x0 = it.align === "l" ? 0 : it.align === "r" ? -s.w : -s.w / 2;
    out.push(`<g fill="${it.color}" stroke="none" transform="translate(${n(it.p.x)} ${n(it.p.y)})${it.rot ? ` rotate(${it.rot})` : ""} scale(${n(k)})">`);
    for (const g of s.glyphs) out.push(`<path transform="translate(${n(g.x + x0)} 0)" d="${g.d}"/>`);
    out.push(`</g>`);
  };
  for (const it of items) {
    if (it.t === "path") {
      const st = STROKE_MM[it.stroke];
      out.push(`<path d="${toD(it.segs)}" stroke="${it.color}" stroke-width="${st.w}"${st.dash ? ` stroke-dasharray="${st.dash.join(" ")}"` : ""}/>`);
    } else if (it.t === "dot") {
      out.push(`<circle cx="${n(it.p.x)}" cy="${n(it.p.y)}" r="${it.r}" ${it.fill ? `fill="${it.color}" stroke="none"` : `stroke="${it.color}" stroke-width="0.3"`}/>`);
    } else text(it);
  }
  // مربع کالیبراسیون ۵۰ میلی‌متری
  const cx = box.x0;
  const cy = box.y1 + 6;
  out.push(`<path d="M${n(cx)} ${n(cy)}h50M${n(cx)} ${n(cy - 2)}v4M${n(cx + 50)} ${n(cy - 2)}v4" stroke="#17202E" stroke-width="0.3"/>`);
  text({ t: "text", piece: "", sheet: "", layer: "label", step: "", color: "#17202E", p: { x: cx + 54, y: cy + 1 }, text: "۵۰ میلی‌متر؛ مقیاس ۱:۱", size: "s", align: "l", rot: 0 });
  out.push(`</g></svg>`);
  return out.join("\n");
}
