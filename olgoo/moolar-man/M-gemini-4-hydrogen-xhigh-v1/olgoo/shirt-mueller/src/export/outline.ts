/**
 * متن فارسی به مسیر برداری: شکل‌دهی حروف، چیدمان دوسویهٔ ساده و اندازه‌گیری دقیق.
 * برای PDF و SVG استفاده می‌شود تا خروجی به هیچ فونت نصب‌شده‌ای وابسته نباشد.
 */
import { GLYPHS } from "./glyphs";

const DUAL = new Set("ئبتثجحخسشصضطظعغفقکكگلمنهیيپچ");
const RIGHT = new Set("آأؤإاةدذرزوژۀى");
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "«": "»", "»": "«", "<": ">", ">": "<" };
const ZWNJ = "\u200C";

export interface Glyph {
  d: string;
  x: number;
}
export interface Shaped {
  w: number;
  glyphs: Glyph[];
}

const TOKEN =
  /\u200E?[−+-]?[0-9۰-۹٠-٩]+(?:[.,٫٬:/][0-9۰-۹٠-٩]+)*[°%٪]?|[A-Za-z][A-Za-z0-9 .\-:/_&@+]*[A-Za-z0-9]|[A-Za-z]|\u200E|[^A-Za-z0-9۰-۹٠-٩\u200E]+/g;

const clean = (s: string) =>
  s.replace(/ه\u0654/g, "ۀ").replace(/[\u064B-\u065F\u0670\u200F\u2066-\u2069]/g, "").replace(/\s/g, " ")
    .replace(/[٠-٩]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d.charCodeAt(0) - 0x0660]);

const COLON_GLYPH: [number, string] = [
  283,
  "M70 -498Q70 -525 89 -544Q107 -563 139 -563Q171 -563 190 -544Q208 -525 208 -498Q208 -471 190 -453Q171 -434 139 -434Q107 -434 89 -453Q70 -471 70 -498ZM70 -148Q70 -175 89 -194Q107 -213 139 -213Q171 -213 190 -194Q208 -175 208 -148Q208 -121 190 -103Q171 -84 139 -84Q107 -84 89 -103Q70 -121 70 -148Z",
];
const put = (key: string): [number, string] => (key === ":" ? COLON_GLYPH : GLYPHS[key] ?? GLYPHS["·"]);

function shapeRtl(run: string): [number, string][] {
  const out: [number, string][] = [];
  const c = [...run];
  const joinsNext = (i: number): boolean => {
    const a = c[i];
    const b = c[i + 1];
    return a !== undefined && b !== undefined && (DUAL.has(a) || a === "ـ") && (DUAL.has(b) || RIGHT.has(b) || b === "ـ");
  };
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === ZWNJ || ch === "\u200D") continue;
    const prev = i > 0 && joinsNext(i - 1);
    if (ch === "ل" && "اآأإ".includes(c[i + 1] ?? "؟")) {
      out.push(put(ch + c[i + 1] + (prev ? "f" : "")));
      i++;
      continue;
    }
    if (DUAL.has(ch)) {
      const next = joinsNext(i);
      out.push(put(ch + (prev && next ? "m" : next ? "i" : prev ? "f" : "")));
    } else if (RIGHT.has(ch)) out.push(put(ch + (prev ? "f" : "")));
    else out.push(put(MIRROR[ch] ?? ch));
  }
  return out;
}

const cache = new Map<string, Shaped>();
/** واحد خروجی: em/1000 */
export function shape(text: string): Shaped {
  const hit = cache.get(text);
  if (hit) return hit;
  const tokens = clean(text).match(TOKEN) ?? [];
  const placed: { g: [number, string]; right: number }[] = [];
  let right = 0; // از راست به چپ جلو می‌رویم
  for (const t of tokens) {
    if (/^[\u200E−+-]*[A-Za-z0-9۰-۹]/.test(t)) {
      const gs = [...t].filter((q) => q !== "\u200E").map(put);
      const w = gs.reduce((n, g) => n + g[0], 0);
      let x = right + w;
      for (const g of gs) {
        placed.push({ g, right: x - g[0] });
        x -= g[0];
      }
      right += w;
    } else {
      for (const g of shapeRtl(t.replace(/\u200E/g, ""))) {
        placed.push({ g, right });
        right += g[0];
      }
    }
  }
  const w = right;
  const res = { w, glyphs: placed.filter((p) => p.g[1]).map((p) => ({ d: p.g[1], x: w - p.right - p.g[0] })) };
  if (cache.size > 4000) cache.clear();
  cache.set(text, res);
  return res;
}

export const textWidth = (text: string, size: number): number => (shape(text).w * size) / 1000;

export function wrap(text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, size) > max) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export type Cmd = { c: "M" | "L" | "Q" | "C" | "Z"; a: number[] };
const parsed = new Map<string, Cmd[]>();
export function parseD(d: string): Cmd[] {
  const hit = parsed.get(d);
  if (hit) return hit;
  const out: Cmd[] = [];
  for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) out.push({ c: m[1] as Cmd["c"], a: m[2].trim() ? m[2].trim().split(/\s+/).map(Number) : [] });
  parsed.set(d, out);
  return out;
}
