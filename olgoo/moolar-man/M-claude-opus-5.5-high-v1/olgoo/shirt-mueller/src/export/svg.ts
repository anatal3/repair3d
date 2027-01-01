/** خروجی SVG یک‌به‌یک (واحد سانتی‌متر) با متن برداری مستقل از فونت. */
import type { Layer, Scene } from "../core/scene";
import { STROKE_MM, colorOf, toD } from "../core/scene";
import { shape } from "./outline";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function textPath(text: string, x: number, y: number, size: number, rot: number): string {
  const s = shape(text);
  const k = size / 1000;
  const x0 = -s.w / 2;
  const body = s.glyphs.map((g) => `<path transform="translate(${g.x + x0} 0)" d="${g.d}"/>`).join("");
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${body}</g>`;
}

export function sceneToSvg(scene: Scene, o: { layers: Set<Layer>; pieces: string[]; title: string }): string {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const id of o.pieces) {
    const q = scene.boxes[id];
    if (!q) continue;
    b.x0 = Math.min(b.x0, q.x0); b.y0 = Math.min(b.y0, q.y0); b.x1 = Math.max(b.x1, q.x1); b.y1 = Math.max(b.y1, q.y1);
  }
  const pad = 2;
  const x0 = b.x0 - pad, y0 = b.y0 - pad - 12, w = b.x1 - b.x0 + 2 * pad, h = b.y1 - b.y0 + 2 * pad + 12;
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(3)}cm" height="${h.toFixed(3)}cm" viewBox="${x0.toFixed(3)} ${y0.toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}">`);
  out.push(`<title>${esc(o.title)}</title>`);
  // مربع کالیبراسیون ۱۰ سانتی
  out.push(`<g id="calibration"><rect x="${x0 + 1}" y="${y0 + 1}" width="10" height="10" fill="none" stroke="#17202E" stroke-width="0.03"/>${textPath("۱۰×۱۰ سانت", x0 + 6, y0 + 6.2, 0.5, 0)}</g>`);
  for (const id of o.pieces) {
    out.push(`<g id="piece-${id}">`);
    for (const it of scene.items) {
      if (it.piece !== id || !o.layers.has(it.layer)) continue;
      if (it.t === "path") {
        const st = STROKE_MM[it.stroke];
        out.push(`<path d="${toD(it.segs)}" fill="none" stroke="${colorOf(it)}" stroke-width="${st.w / 10}"${st.dash ? ` stroke-dasharray="${st.dash[0] / 10} ${st.dash[1] / 10}"` : ""} stroke-linecap="round" stroke-linejoin="round" data-layer="${it.layer}"/>`);
      } else {
        out.push(`<g fill="${colorOf(it)}" data-layer="label">${textPath(it.text, it.p.x, it.p.y + it.size * 0.35, it.size, it.rot)}</g>`);
      }
    }
    out.push(`</g>`);
  }
  out.push(`</svg>`);
  return out.join("\n");
}
