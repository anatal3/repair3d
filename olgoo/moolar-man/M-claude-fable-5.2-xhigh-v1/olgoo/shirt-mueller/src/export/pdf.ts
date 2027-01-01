/**
 * سازندهٔ PDF برداری ۱:۱ بدون دخالت موتور چاپ مرورگر.
 * هر برگه (یک یا چند قطعهٔ هم‌برگ) یک بار به صورت Form XObject نوشته و در هر برگ فقط جابه‌جا و بریده می‌شود؛
 * پس مقیاس همهٔ برگ‌ها ناگزیر یکی است: 1mm = 72/25.4 pt.
 */
import { type Box, type Seg, at } from "../core/bezier";
import { type AuditRow, MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import { FITS, M_FIELDS } from "../core/fields";
import { fa, faRaw } from "../core/format";
import { type Item, type Layer, type Scene, INK, STROKE_MM, TEXT_MM } from "../core/scene";
import { parseD, shape, textWidth, wrap } from "./outline";
import { textBox } from "./svg";

const K = 72 / 25.4;
const n = (v: number) => String(Math.round(v * 1000) / 1000);

// ————————————————— نویسندهٔ محتوای صفحه —————————————————
class Canvas {
  out: string[] = [];
  raw(s: string) {
    this.out.push(s);
  }
  private rgb(hex: string, op: "RG" | "rg") {
    const v = [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255));
    this.out.push(`${v.join(" ")} ${op}`);
  }
  stroke(hex: string, w: number, dash?: readonly number[]) {
    this.rgb(hex, "RG");
    this.out.push(`${n(w)} w [${dash ? dash.join(" ") : ""}] 0 d`);
  }
  fill(hex: string) {
    this.rgb(hex, "rg");
  }
  line(x0: number, y0: number, x1: number, y1: number) {
    this.out.push(`${n(x0)} ${n(y0)} m ${n(x1)} ${n(y1)} l S`);
  }
  rect(x: number, y: number, w: number, h: number, op: "S" | "f" | "W n" = "S") {
    this.out.push(`${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${op}`);
  }
  segs(segs: Seg[]) {
    let lx = NaN;
    let ly = NaN;
    for (const s of segs) {
      if (!(Math.abs(s.a.x - lx) < 1e-6 && Math.abs(s.a.y - ly) < 1e-6)) this.out.push(`${n(s.a.x)} ${n(s.a.y)} m`);
      this.out.push(
        s.k === "L"
          ? `${n(s.b.x)} ${n(s.b.y)} l`
          : `${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)} c`,
      );
      lx = s.b.x;
      ly = s.b.y;
    }
    this.out.push("S");
  }
  text(x: number, y: number, txt: string, size: number, align: "l" | "c" | "r" = "r", color = INK, rot = 0, bold = false) {
    const s = shape(txt);
    const k = size / 1000;
    const x0 = Math.round(align === "l" ? 0 : align === "r" ? -s.w : -s.w / 2);
    const r = (rot * Math.PI) / 180;
    const c = k * Math.cos(r);
    const q = k * Math.sin(r);
    const e = (v: number) => String(Math.round(v * 1e6) / 1e6);
    this.out.push(`q ${e(c)} ${e(q)} ${e(-q)} ${e(c)} ${n(x)} ${n(y)} cm`);
    this.fill(color);
    if (bold) this.stroke(color, 35);
    const i = Math.round;
    for (const g of s.glyphs) {
      const ox = g.x + x0;
      let cx = 0;
      let cy = 0;
      for (const m of parseD(g.d)) {
        const a = m.a;
        if (m.c === "M" || m.c === "L") {
          this.out.push(`${a[0] + ox} ${a[1]} ${m.c === "M" ? "m" : "l"}`);
          [cx, cy] = a;
        } else if (m.c === "Q") {
          const [qx, qy, ex, ey] = a;
          this.out.push(
            `${i(cx + (2 / 3) * (qx - cx)) + ox} ${i(cy + (2 / 3) * (qy - cy))} ${i(ex + (2 / 3) * (qx - ex)) + ox} ${i(ey + (2 / 3) * (qy - ey))} ${ex + ox} ${ey} c`,
          );
          cx = ex;
          cy = ey;
        } else if (m.c === "C") {
          this.out.push(`${a[0] + ox} ${a[1]} ${a[2] + ox} ${a[3]} ${a[4] + ox} ${a[5]} c`);
          cx = a[4];
          cy = a[5];
        } else this.out.push("h");
      }
      this.out.push(bold ? "B" : "f");
    }
    this.out.push("Q");
  }
  toString() {
    return this.out.join("\n");
  }
}

// ————————————————— ساختار فایل —————————————————
const enc = new TextEncoder();
async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

class PdfFile {
  private objs: (Uint8Array[] | null)[] = [];
  reserve(): number {
    this.objs.push(null);
    return this.objs.length;
  }
  set(id: number, body: string) {
    this.objs[id - 1] = [enc.encode(body)];
  }
  async stream(id: number, dict: string, content: string) {
    const rawBytes = enc.encode(content);
    const z = await deflate(rawBytes);
    const data = z ?? rawBytes;
    this.objs[id - 1] = [
      enc.encode(`<< ${dict} /Length ${data.length}${z ? " /Filter /FlateDecode" : ""} >>\nstream\n`), data, enc.encode("\nendstream"),
    ];
  }
  build(root: number, info: number): Uint8Array {
    const parts: Uint8Array[] = [enc.encode("%PDF-1.5\n%\u00e2\u00e3\n")];
    let pos = parts[0].length;
    const offs: number[] = [];
    const push = (b: Uint8Array) => {
      parts.push(b);
      pos += b.length;
    };
    this.objs.forEach((o, i) => {
      offs.push(pos);
      push(enc.encode(`${i + 1} 0 obj\n`));
      (o ?? [enc.encode("null")]).forEach(push);
      push(enc.encode("\nendobj\n"));
    });
    const xref = pos;
    push(enc.encode(
      `xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}` +
        `trailer\n<< /Size ${this.objs.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
    ));
    const out = new Uint8Array(pos);
    let p = 0;
    for (const b of parts) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
}
const utf16 = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

// ————————————————— نقشهٔ کاشی‌ها —————————————————
/** A4 و A3، یا اندازهٔ دلخواه به میلی‌متر (w عرض، h ارتفاع) */
export type Paper = "A4" | "A3" | { w: number; h: number };
export const PAPER: Record<"A4" | "A3", [number, number]> = { A4: [210, 297], A3: [297, 420] };
/** محدودهٔ کاغذ دلخواه (mm): دست‌کم به اندازهٔ A5؛ سقف کمی زیر حد مجاز PDF */
export const CUSTOM_LIMIT = { short: 148, long: 210, max: 5000 };
export const validSize = (w: number, h: number) =>
  Number.isFinite(w) && Number.isFinite(h) && Math.min(w, h) >= CUSTOM_LIMIT.short && Math.max(w, h) >= CUSTOM_LIMIT.long && Math.max(w, h) <= CUSTOM_LIMIT.max;
export function paperSize(paper: Paper): [number, number] {
  if (typeof paper === "string") return PAPER[paper];
  if (!validSize(paper.w, paper.h)) throw new RangeError("اندازهٔ کاغذ نامعتبر است");
  return [paper.w, paper.h];
}
export const OVERLAP = 15;
export const MARGIN = 10;
export const STRIP = 9; // نوار شناسنامهٔ پایین هر برگ

export interface Tile {
  col: number;
  row: number;
  page: number; // شمارهٔ برگ در فایل؛ ۰ یعنی خالی و حذف‌شده
}
export interface Plan {
  sheet: string;
  name: string;
  box: Box;
  pw: number;
  ph: number;
  w: number;
  h: number;
  cols: number;
  rows: number;
  ox: number;
  oy: number;
  tiles: Tile[];
}
const SUMMARY_PAGES = 4;
/** آیا جدول‌ها و مربع ۱۰۰×۱۰۰ (در اندازهٔ واقعی) با هم روی برگ اول جا می‌شوند؟ */
const oneFirstPage = (pw: number, ph: number) => pw >= 210 && ph >= 275;
/** روی کاغذ کوچک، مربع کالیبراسیون یک برگ جدا می‌گیرد */
export const summaryPages = (paper: Paper) => SUMMARY_PAGES + (oneFirstPage(...paperSize(paper)) ? 0 : 1);

export const printable = (scene: Scene, sheet: string, layers: Set<Layer>): Item[] =>
  scene.items.filter((it) => it.sheet === sheet && (it.layer === "outline" || layers.has(it.layer)));

/** نقطه‌ها و کادرهای متنی که باید حتماً روی یکی از برگ‌ها بیفتند */
export function coverage(items: Item[]): { pts: { x: number; y: number }[]; boxes: Box[] } {
  const pts: { x: number; y: number }[] = [];
  const boxes: Box[] = [];
  for (const it of items) {
    if (it.t === "text") boxes.push(textBox(it, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }));
    else if (it.t === "path") {
      for (const s of it.segs) {
        const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
        const k = Math.max(8, Math.ceil(len / 3));
        for (let i = 0; i <= k; i++) pts.push(at(s, i / k));
      }
    } else boxes.push({ x0: it.p.x - it.r, y0: it.p.y - it.r, x1: it.p.x + it.r, y1: it.p.y + it.r });
  }
  return { pts, boxes };
}

export function planTiles(scene: Scene, sheets: string[], layers: Set<Layer>, paper: Paper): Plan[] {
  let page = summaryPages(paper);
  const [a, b] = paperSize(paper);
  return sheets.map((sheet) => {
    const name = scene.sheets.find((s) => s.id === sheet)?.name ?? sheet;
    const { pts, boxes } = coverage(printable(scene, sheet, layers));
    const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const t of boxes) {
      box.x0 = Math.min(box.x0, t.x0); box.x1 = Math.max(box.x1, t.x1);
      box.y0 = Math.min(box.y0, t.y0); box.y1 = Math.max(box.y1, t.y1);
    }
    for (const p of pts) {
      box.x0 = Math.min(box.x0, p.x - 1); box.x1 = Math.max(box.x1, p.x + 1);
      box.y0 = Math.min(box.y0, p.y - 1); box.y1 = Math.max(box.y1, p.y + 1);
    }
    if (!Number.isFinite(box.x0)) {
      return { sheet, name, box: { x0: 0, y0: 0, x1: 0, y1: 0 }, pw: a, ph: b, w: a - 2 * MARGIN, h: b - 2 * MARGIN - STRIP, cols: 0, rows: 0, ox: 0, oy: 0, tiles: [] };
    }
    const W = box.x1 - box.x0;
    const H = box.y1 - box.y0;
    const layout = (pw: number, ph: number) => {
      const w = pw - 2 * MARGIN;
      const h = ph - 2 * MARGIN - STRIP;
      return { pw, ph, w, h, cols: Math.max(1, Math.ceil((W - OVERLAP) / (w - OVERLAP))), rows: Math.max(1, Math.ceil((H - OVERLAP) / (h - OVERLAP))) };
    };
    const v = layout(a, b);
    // کاغذ دلخواه دقیقاً با عرض و ارتفاع واردشده ساخته می‌شود و خودکار نمی‌چرخد
    const l = typeof paper === "string" ? layout(b, a) : v;
    const best = l.cols * l.rows < v.cols * v.rows ? l : v;
    const sx = best.w - OVERLAP;
    const sy = best.h - OVERLAP;
    const ox = box.x0 - (best.cols * sx + OVERLAP - W) / 2;
    const oy = box.y0 - (best.rows * sy + OVERLAP - H) / 2;
    const tiles: Tile[] = [];
    for (let row = 0; row < best.rows; row++) {
      for (let col = 0; col < best.cols; col++) {
        // هر برگ مسئول محتوای تا وسط هم‌پوشانی است؛ باقی روی برگ همسایه هست.
        const x0 = ox + col * sx + (col ? OVERLAP / 2 : 0);
        const x1 = ox + (col + 1) * sx + (col < best.cols - 1 ? OVERLAP / 2 : OVERLAP);
        const y0 = oy + row * sy + (row ? OVERLAP / 2 : 0);
        const y1 = oy + (row + 1) * sy + (row < best.rows - 1 ? OVERLAP / 2 : OVERLAP);
        const used = pts.some((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) || boxes.some((t) => t.x1 >= x0 && t.x0 <= x1 && t.y1 >= y0 && t.y0 <= y1);
        tiles.push({ col, row, page: used ? ++page : 0 });
      }
    }
    return { sheet, name, box, ...best, ox, oy, tiles };
  });
}
export const pageCount = (plans: Plan[], paper: Paper) => summaryPages(paper) + plans.reduce((c, p) => c + p.tiles.filter((t) => t.page).length, 0);

// ————————————————— رسم قطعه —————————————————
function circle(c: Canvas, x: number, y: number, r: number, op: "f" | "S") {
  const k = r * 0.55228475;
  c.raw(
    `${n(x + r)} ${n(y)} m ${n(x + r)} ${n(y + k)} ${n(x + k)} ${n(y + r)} ${n(x)} ${n(y + r)} c ` +
      `${n(x - k)} ${n(y + r)} ${n(x - r)} ${n(y + k)} ${n(x - r)} ${n(y)} c ` +
      `${n(x - r)} ${n(y - k)} ${n(x - k)} ${n(y - r)} ${n(x)} ${n(y - r)} c ` +
      `${n(x + k)} ${n(y - r)} ${n(x + r)} ${n(y - k)} ${n(x + r)} ${n(y)} c h ${op}`,
  );
}
function drawItems(c: Canvas, items: Item[]) {
  c.raw("1 J 1 j");
  for (const it of items) {
    if (it.t === "text") c.text(it.p.x, it.p.y, it.text, TEXT_MM[it.size], it.align, it.color, it.rot, it.size === "xl");
    else if (it.t === "dot") {
      if (it.fill) c.fill(it.color);
      else c.stroke(it.color, 0.3);
      circle(c, it.p.x, it.p.y, it.r, it.fill ? "f" : "S");
    } else {
      const st = STROKE_MM[it.stroke];
      c.stroke(it.color, st.w, st.dash);
      c.segs(it.segs);
    }
  }
}
function crossMark(c: Canvas, x: number, y: number) {
  c.stroke(INK, 0.2);
  c.line(x - 4, y, x + 4, y);
  c.line(x, y - 4, x, y + 4);
  circle(c, x, y, 2, "S");
}

export interface PdfInput {
  draft: Draft;
  scene: Scene;
  audit: AuditRow[];
  title: string;
  client: string;
  date: string;
  paper: Paper;
  sheets: string[];
  layers: Set<Layer>;
}

const GREY = "#5B6877";
const RULE = "#C9D1D8";
const TAPE = "#FFCB2E";

export async function makePdf(o: PdfInput): Promise<Uint8Array> {
  const plans = planTiles(o.scene, o.sheets, o.layers, o.paper);
  const total = pageCount(plans, o.paper);
  const pdf = new PdfFile();
  const root = pdf.reserve();
  const pagesId = pdf.reserve();
  const info = pdf.reserve();
  const kids: number[] = [];

  const addPage = async (pw: number, ph: number, content: string, xobj?: number) => {
    const page = pdf.reserve();
    const body = pdf.reserve();
    await pdf.stream(body, "", `q\n${K.toFixed(8)} 0 0 ${(-K).toFixed(8)} 0 ${(ph * K).toFixed(5)} cm\n${content}\nQ`);
    pdf.set(page, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${(pw * K).toFixed(4)} ${(ph * K).toFixed(4)}] /Resources << /ProcSet [/PDF]${xobj ? ` /XObject << /P ${xobj} 0 R >>` : ""} >> /Contents ${body} 0 R >>`);
    kids.push(page);
  };

  const [pw, ph] = paperSize(o.paper);
  const summary = summaryPages(o.paper);
  const splitFirst = !oneFirstPage(pw, ph);
  let X = 0;
  let R = 195;
  let L = 15;
  const origin = (x: number) => {
    X = x;
    R = X + 195;
    L = X + 15;
  };
  // برگ کوچک‌تر از A4: صفحهٔ متنی روی A4 مجازی چیده و یکنواخت کوچک می‌شود (برگ الگو و مربع هرگز)
  const roomy = pw >= 210 && ph >= 297;
  const flowX = roomy ? (pw - 210) / 2 : 0;
  const addFlow = async (content: string, bottom: number) => {
    if (roomy) return addPage(pw, ph, content);
    const s = Math.min(1, pw / 210, ph / (bottom + 8));
    await addPage(pw, ph, `q ${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${n((pw - 210 * s) / 2)} 0 cm\n${content}\nQ`);
  };
  const { M, P, S, calc } = o.draft;
  let pageNo = 0;

  const head = (c: Canvas, title: string) => {
    pageNo++;
    if (roomy) {
      c.fill(TAPE);
      c.rect(L, 12, 180, 6, "f");
      c.stroke(INK, 0.2);
      for (let i = 0; i <= 180; i++) c.line(L + i, 12, L + i, 12 + (i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6));
    }
    c.text(R, 28, title, 6.2, "r", INK, 0, true);
    const who = [o.title, o.client].filter(Boolean).join("، ");
    const count = `برگ ${fa(pageNo, 0)} از ${fa(total, 0)}`;
    const whoW = textWidth(who, 1);
    const whoAvail = Math.max(20, 175 - textWidth(count, 3.6));
    if (whoW > 0) c.text(R, 34.5, who, Math.min(3.6, whoAvail / whoW), "r", GREY);
    const dateW = textWidth(o.date, 1);
    const dateAvail = Math.max(20, 175 - textWidth(title, 6.2));
    if (dateW > 0) c.text(L, 28, o.date, Math.min(3.6, dateAvail / dateW), "l", GREY);
    c.text(L, 34.5, count, 3.6, "l", GREY);
  };
  const table = (c: Canvas, x: number, w: number, y: number, title: string, rows: [string, string][]) => {
    c.text(x + w, y, title, 4.2, "r", INK, 0, true);
    let yy = y + 3;
    for (const [k, v] of rows) {
      c.stroke(RULE, 0.15);
      c.line(x, yy, x + w, yy);
      c.text(x + w, yy + 4.1, k, 3.3, "r");
      c.text(x, yy + 4.1, v, 3.4, "l", INK, 0, true);
      yy += 5.7;
    }
    c.line(x, yy, x + w, yy);
    return yy;
  };

  // ——— برگ ۱: اندازه‌ها، خلاصه، مربع کالیبراسیون ———
  const drawTables = (c: Canvas) => {
    head(c, "خلاصهٔ الگوی پیراهن مردانه (مولر)");
    const m: [string, string][] = M_FIELDS.filter((f) => M[f.key] !== null).map((f) => [f.label, faRaw(M[f.key] as number)]);
    const fit = FITS.find((f) => f.id === S.fit)?.label ?? "";
    const e: [string, string][] = [
      ["جدول سایز", S.size ? `${S.table === "A" ? "A (Fundamentals)" : "B (Standard Sizes)"}، سایز ${fa(S.size, 0)}` : "اندازهٔ سفارشی"],
      ["فرم", fit],
      ["آزادی نصفهٔ سینه", fa(P.e)],
      ["دور سینهٔ تمام‌شده", fa(calc.target.chest)],
      ["دور کمر تمام‌شده", fa(calc.target.waist)],
      ["دور باسن تمام‌شده", fa(calc.target.hip)],
      ["قد پیراهن از مهرهٔ گردن", fa(calc.len)],
      ["قد آستین تا مچ / پهنای مچ", `${fa(calc.sleeveLen)} / ${fa(P.cuffW)}`],
      ["خط یقهٔ تنه", fa(calc.neckTarget)],
      ["قد تاج آستین", fa(calc.capH, 2)],
      ["دکمهٔ جلو", `${fa(calc.nButtons, 0)} عدد، هر ${fa(P.btnGap)}`],
      S.seam.on ? ["درزها / منحنی‌ها / دامن", `${faRaw(S.seam.main)} / ${faRaw(S.seam.curve)} / ${faRaw(S.seam.hem)}`] : ["جای دوخت", "ندارد"],
    ];
    const y1 = table(c, X + 109, 86, 44, "اندازه‌های بدن (سانتی‌متر)", m);
    const y2 = table(c, L, 86, 44, "الگو (سانتی‌متر)", e);
    let y = Math.max(y1, y2) + 8;
    for (const ln of wrap("هر عدد این الگو برچسب «سند»، «منبع» یا «فرض» دارد؛ جدول کامل در پنل منابع برنامه و گزارش همراه است. پیش از برش پارچهٔ اصلی، یک نمونهٔ متقال بدوز و پروو کن.", 3.3, 178)) {
      c.text(R, y, ln, 3.3, "r", GREY);
      y += 5.2;
    }
    return y;
  };
  /** مربع ۱۰۰×۱۰۰ با گوشهٔ (qx, qy) و راهنمای چاپ با لبهٔ راست right */
  const drawCalibration = (c: Canvas, qx: number, qy: number, right: number, ty: number, width: number) => {
    c.stroke(INK, 0.35);
    c.rect(qx, qy, 100, 100);
    c.stroke(INK, 0.2);
    for (let i = 10; i < 100; i += 10) {
      const t = i === 50 ? 5 : 3;
      c.line(qx + i, qy, qx + i, qy + t);
      c.line(qx + i, qy + 100, qx + i, qy + 100 - t);
      c.line(qx, qy + i, qx + t, qy + i);
      c.line(qx + 100, qy + i, qx + 100 - t, qy + i);
    }
    c.text(qx + 50, qy + 48, "۱۰۰ × ۱۰۰ میلی‌متر", 5, "c", INK, 0, true);
    c.text(qx + 50, qy + 55, "اول این مربع را اندازه بگیر", 3.6, "c", GREY);
    c.text(right, ty, "پیش از چاپ همهٔ برگ‌ها", 4.2, "r", INK, 0, true);
    let y = ty + 7;
    [
      "در پنجرهٔ چاپ، مقیاس را «اندازهٔ واقعی» یا ۱۰۰٪ بگذار. گزینهٔ «جا دادن در صفحه» خاموش باشد.",
      "اول فقط همین برگ را چاپ کن. هر دو ضلع مربع باید ۱۰۰ میلی‌متر باشد و خطای بیش از ۱ میلی‌متر پذیرفته نیست.",
      "بعد برگ‌ها را از روی نقشهٔ چیدن کنار هم بچین. ضربدرهای برگ‌های همسایه باید روی هم بیفتند.",
      S.seam.on ? "خط پررنگ لبهٔ برش و خط‌چین خط دوخت است." : "این الگو جای دوخت ندارد. هنگام برش پارچه اضافه کن.",
    ].forEach((t, i) => {
      const lines = wrap(t, 3.4, width);
      c.text(right, y, fa(i + 1, 0), 3.4, "r", INK, 0, true);
      lines.forEach((ln) => {
        c.text(right - 5, y, ln, 3.4, "r");
        y += 5.6;
      });
      y += 2;
    });
  };
  if (!splitFirst) {
    const c = new Canvas();
    origin((pw - 210) / 2);
    drawTables(c);
    drawCalibration(c, L, 164, R, 168, 66);
    await addPage(pw, ph, c.toString());
  } else {
    const c = new Canvas();
    pageNo++;
    c.text(pw - 10, 17, "کالیبراسیون چاپ", 5, "r", INK, 0, true);
    c.text(10, 17, `برگ ${fa(1, 0)} از ${fa(total, 0)}`, 3.6, "l", GREY);
    if (ph >= 210) {
      const right = Math.min(pw - 10, (pw + 140) / 2);
      drawCalibration(c, (pw - 100) / 2, 30, right, 140, right - Math.max(10, (pw - 140) / 2) - 5);
    } else drawCalibration(c, 10, 30, pw - 10, 36, pw - 130);
    await addPage(pw, ph, c.toString());
    const t = new Canvas();
    origin(flowX);
    const bottom = drawTables(t);
    await addFlow(t.toString(), bottom);
  }

  // ——— نقشهٔ چیدن برگ‌ها ———
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "نقشهٔ چیدن برگ‌ها");
    const active = plans.filter((p) => p.cols > 0 && p.rows > 0 && p.tiles.some((t) => t.page > 0));
    if (active.length === 0) c.text(X + 105, 92, "هیچ برگهٔ قابل چاپی انتخاب نشده است.", 4, "c", GREY);
    const perRow = Math.min(4, Math.max(1, active.length));
    const nRows = Math.ceil(active.length / perRow);
    const slotW = 180 / perRow;
    const slotH = Math.min(118, 236 / Math.max(1, nRows));
    active.forEach((p, i) => {
      const TW = p.cols * (p.w - OVERLAP) + OVERLAP;
      const TH = p.rows * (p.h - OVERLAP) + OVERLAP;
      const scale = Math.min((slotW - 8) / TW, (slotH - 16) / TH);
      const cx = R - slotW * ((i % perRow) + 0.5);
      const x0 = cx - (TW * scale) / 2;
      const y0 = 50 + Math.floor(i / perRow) * slotH;
      c.text(cx, y0 - 3, p.name, 3.6, "c", INK, 0, true);
      const mx = (x: number) => x0 + (x - p.ox) * scale;
      const my = (y: number) => y0 + (y - p.oy) * scale;
      for (const it of printable(o.scene, p.sheet, o.layers)) {
        if (it.t !== "path" || !["main", "stitch", "cut", "block"].includes(it.stroke)) continue;
        c.stroke(it.color, 0.25);
        c.segs(it.segs.map((s) => {
          const q = (v: { x: number; y: number }) => ({ x: mx(v.x), y: my(v.y) });
          return s.k === "L" ? { k: "L", a: q(s.a), b: q(s.b) } : { k: "C", a: q(s.a), c1: q(s.c1), c2: q(s.c2), b: q(s.b) };
        }));
      }
      const sx = (p.w - OVERLAP) * scale;
      const sy = (p.h - OVERLAP) * scale;
      const ov = (OVERLAP * scale) / 2;
      for (const t of p.tiles) {
        const tx = x0 + t.col * sx + (t.col ? ov : 0);
        const ty = y0 + t.row * sy + (t.row ? ov : 0);
        const tw = x0 + (t.col + 1) * sx + (t.col < p.cols - 1 ? ov : 2 * ov) - tx;
        const th = y0 + (t.row + 1) * sy + (t.row < p.rows - 1 ? ov : 2 * ov) - ty;
        c.stroke(GREY, 0.2);
        c.rect(tx, ty, tw, th);
        const label = t.page ? fa(t.page, 0) : "خالی";
        const lw = Math.max(1e-6, textWidth(label, 1));
        const fs = Math.min(t.page ? 4 : 2.6, Math.max(0.4, tw - 1.5) / lw, Math.max(0.4, th - 1.5) / 0.9);
        c.text(tx + tw / 2, ty + th / 2 + fs * 0.33, label, fs, "c", t.page ? INK : GREY, 0, !!t.page);
      }
    });
    await addFlow(c.toString(), 50 + nRows * slotH);
  }

  // ——— کنترل نهایی ———
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "کنترل نهایی (اندازه‌گیری از روی خود الگو)");
    let y = 46;
    c.text(X + 98, y, "روی الگو", 3.1, "r", GREY);
    c.text(X + 64, y, "هدف", 3.1, "r", GREY);
    y += 3;
    const short = (s: string, size: number, max: number) => {
      let t = s;
      while (t.length > 4 && textWidth(t, size) > max) t = t.slice(0, -2);
      return t === s ? s : `${t}…`;
    };
    for (const r of o.audit) {
      c.stroke(RULE, 0.15);
      c.line(L, y, R, y);
      const col = r.level === "ok" ? "#0C7458" : r.level === "warn" ? "#8A5A00" : r.level === "bad" ? "#B3261E" : GREY;
      c.text(R, y + 4, short(r.label, 3.1, 78), 3.1, "r");
      c.text(X + 98, y + 4, short(r.value, 3.1, 32), 3.1, "r", INK, 0, true);
      c.text(X + 64, y + 4, short(r.target, 3, 36), 3, "r");
      c.text(L, y + 4, r.level === "ok" ? "درست" : r.level === "warn" ? "بررسی کن" : r.level === "bad" ? "خطا" : "یادداشت", 3.1, "l", col, 0, true);
      y += 5.4;
    }
    c.line(L, y, R, y);
    y += 7;
    for (const r of o.audit.filter((x) => x.note && (x.level === "warn" || x.level === "bad"))) {
      for (const ln of wrap(`${r.label}: ${r.note}`, 3.1, 178)) {
        if (y > 286) break;
        c.text(R, y, ln, 3.1, "r", GREY);
        y += 4.8;
      }
    }
    await addFlow(c.toString(), y);
  }

  // ——— فهرست برش و پروو ———
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "فهرست برش قطعه‌ها و پروو روی متقال");
    let y = 46;
    for (const p of o.draft.pieces) {
      c.stroke(RULE, 0.15);
      c.line(L, y - 4.2, R, y - 4.2);
      c.text(R, y, p.name, 3.5, "r", p.color, 0, true);
      c.text(X + 128, y, p.cut, 3.2, "r");
      if (p.interfacing) c.text(X + 70, y, p.interfacing, 3, "r", GREY);
      y += 4.8;
      const notes = p.notes.join("؛ ");
      if (notes) {
        for (const ln of wrap(notes, 2.9, 176)) {
          c.text(R - 2, y, ln, 2.9, "r", GREY);
          y += 4.4;
        }
      }
      y += 2.6;
    }
    y += 3;
    c.text(R, y, "پیش از برش پارچهٔ اصلی: نمونهٔ متقال", 4, "r", INK, 0, true);
    y += 6;
    for (const m of MUSLIN) {
      const lines = wrap(`${m.title}: ${m.how}`, 2.9, 172);
      if (y + lines.length * 4.3 > 291) break;
      c.stroke(INK, 0.25);
      c.rect(R - 2.6, y - 2.5, 2.6, 2.6);
      for (const ln of lines) {
        c.text(R - 5, y, ln, 2.9, "r");
        y += 4.3;
      }
      y += 0.9;
    }
    await addFlow(c.toString(), y);
  }

  // ——— کاشی‌ها ———
  for (const p of plans) {
    if (!p.tiles.some((t) => t.page > 0)) continue;
    const form = pdf.reserve();
    const c = new Canvas();
    drawItems(c, printable(o.scene, p.sheet, o.layers));
    const b = p.box;
    await pdf.stream(form, `/Type /XObject /Subtype /Form /BBox [${n(b.x0 - 5)} ${n(b.y0 - 5)} ${n(b.x1 + 5)} ${n(b.y1 + 5)}] /Resources << /ProcSet [/PDF] >>`, c.toString());
    const sx = p.w - OVERLAP;
    const sy = p.h - OVERLAP;
    for (const t of p.tiles) {
      if (!t.page) continue;
      const g = new Canvas();
      const tx = p.ox + t.col * sx;
      const ty = p.oy + t.row * sy;
      g.raw("q");
      g.rect(MARGIN, MARGIN, p.w, p.h, "W n");
      g.raw(`1 0 0 1 ${n(MARGIN - tx)} ${n(MARGIN - ty)} cm`);
      g.raw("q /P Do Q");
      // خط وسط هم‌پوشانی + ضربدرها؛ در مختصات خود الگو تا روی برگ همسایه دقیقاً همان‌جا بیفتند
      const vx: number[] = [];
      const hy: number[] = [];
      if (t.col > 0) vx.push(tx + OVERLAP / 2);
      if (t.col < p.cols - 1) vx.push(tx + sx + OVERLAP / 2);
      if (t.row > 0) hy.push(ty + OVERLAP / 2);
      if (t.row < p.rows - 1) hy.push(ty + sy + OVERLAP / 2);
      g.stroke(GREY, 0.12, [1, 1.5]);
      vx.forEach((x) => g.line(x, ty, x, ty + p.h));
      hy.forEach((y) => g.line(tx, y, tx + p.w, y));
      g.raw("[] 0 d");
      vx.forEach((x) => [0.3, 0.7].forEach((k) => crossMark(g, x, ty + p.h * k)));
      hy.forEach((y) => [0.3, 0.7].forEach((k) => crossMark(g, tx + p.w * k, y)));
      vx.forEach((x) => hy.forEach((y) => crossMark(g, x, y)));
      g.raw("Q");
      g.stroke(RULE, 0.2);
      g.rect(MARGIN, MARGIN, p.w, p.h);
      // نوار شناسنامه
      const by = p.ph - MARGIN - 2;
      const pageLbl = `برگ ${fa(t.page, 0)} از ${fa(total, 0)}`;
      g.text(p.pw - MARGIN, by, pageLbl, 4.2, "r", INK, 0, true);
      const off = textWidth(pageLbl, 4.2) + 5;
      const where = `${p.name}، ردیف ${fa(t.row + 1, 0)} از ${fa(p.rows, 0)}، ستون ${fa(t.col + 1, 0)} از ${fa(p.cols, 0)} از چپ؛ ${o.title}`;
      const whereW = textWidth(where, 1);
      const whereAvail = Math.max(10, p.pw - 2 * MARGIN - 54 - off);
      const size = whereW > 0 ? Math.min(3.2, whereAvail / whereW) : 3.2;
      g.text(p.pw - MARGIN - off, by, where, size, "r", GREY);
      g.stroke(INK, 0.25);
      g.line(MARGIN, by, MARGIN + 50, by);
      for (let i = 0; i <= 50; i += 10) g.line(MARGIN + i, by, MARGIN + i, by - (i % 50 === 0 ? 3 : 1.8));
      g.text(MARGIN + 25, by - 2.6, "۵۰ میلی‌متر", 2.6, "c", INK);
      await addPage(p.pw, p.ph, g.toString(), form);
    }
  }

  pdf.set(root, `<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (fa) /ViewerPreferences << /PrintScaling /None /Direction /R2L >> >>`);
  pdf.set(pagesId, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`);
  pdf.set(info, `<< /Title ${utf16(o.title)} /Creator ${utf16("الگوکش پیراهن مردانه (مولر)")} >>`);
  return pdf.build(root, info);
}
