/**
 * سازندهٔ PDF برداری ۱:۱ بدون دخالت موتور چاپ مرورگر.
 * هر قطعه یک بار به صورت Form XObject نوشته و در هر برگ فقط جابه‌جا و بریده می‌شود؛
 * پس مقیاس همهٔ برگ‌ها ناگزیر یکی است: 1mm = 72/25.4 pt.
 */
import { type Box, type Seg, at } from "../core/bezier";
import { type AuditRow, MUSLIN } from "../core/audit";
import type { Draft } from "../core/draft";
import { E_FIELDS, M_FIELDS } from "../core/fields";
import { fa, faRaw } from "../core/format";
import { type Item, type Layer, type Piece, type Scene, PIECE_FA, STROKE_MM, TEXT_MM, colorOf, grainHeads, INK } from "../core/scene";
import { parseD, shape, textWidth, wrap } from "./outline";
import { textBox, textColor } from "./svg";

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
export type Paper = "A4" | "A3" | "custom";
export const PAPER: Record<Exclude<Paper, "custom">, [number, number]> = { A4: [210, 297], A3: [297, 420] };
export const OVERLAP = 15;
const MARGIN = 10;
const STRIP = 9; // نوار شناسنامهٔ پایین هر برگ

/** ابعاد برگهٔ سفارشی بر حسب میلی‌متر (عرض × ارتفاع) */
export interface SheetSize {
  w: number;
  h: number;
}
/** کوچک‌ترین برگه‌ای که مربع کالیبراسیون ۱۰۰×۱۰۰ و سربرگ در آن جا می‌شود */
export const PAPER_MIN = { w: 120, h: 150 };
/** بزرگ‌ترین برگهٔ مجاز؛ بسیار پایین‌تر از سقف PDF (۱۴۴۰۰pt ≈ ۵۰۸۰mm) */
export const PAPER_MAX = { w: 1200, h: 2400 };

/** پیام خطای ابعاد سفارشی، یا null اگر معتبر است */
export function sheetError(w: number, h: number): string | null {
  if (!Number.isFinite(w) || !Number.isFinite(h)) return "فقط عدد بنویس.";
  if (w < PAPER_MIN.w || w > PAPER_MAX.w || h < PAPER_MIN.h || h > PAPER_MAX.h)
    return `عرض باید بین ${fa(PAPER_MIN.w, 0)} و ${fa(PAPER_MAX.w, 0)} و ارتفاع بین ${fa(PAPER_MIN.h, 0)} و ${fa(PAPER_MAX.h, 0)} میلی‌متر باشد.`;
  return null;
}

/** ابعاد نهایی برگه (mm)؛ برای A4/A3 همان ثابت‌ها، برای custom همان ابعاد واردشده */
export function resolvePaper(paper: Paper, sheet?: SheetSize | null): [number, number] {
  if (paper !== "custom") return PAPER[paper];
  const w = sheet?.w ?? NaN;
  const h = sheet?.h ?? NaN;
  const err = sheetError(w, h);
  if (err) throw new Error(err);
  return [w, h];
}

/** شمارش ردیف‌هایی که روی صفحه‌های خلاصه می‌روند؛ برای پیش‌نمایش و شمارهٔ برگ‌ها */
export interface SummaryCounts {
  mRows: number;
  eRows: number;
  auditRows: number;
  warnCount: number;
  warnLines: number;
}
export function summaryCounts(draft: Draft, audit: AuditRow[], pw: number): SummaryCounts {
  const SM = pw >= 180 ? 15 : 10;
  const CW = pw - 2 * SM;
  const warns = audit.filter((r) => r.note);
  return {
    mRows: M_FIELDS.filter((f) => draft.M[f.key] !== null).length,
    eRows: E_FIELDS.length + 3,
    auditRows: audit.length,
    warnCount: warns.length,
    warnLines: warns.reduce((n, r) => n + wrap(`${r.label}: ${r.note}`, 3.4, CW).length, 0),
  };
}
const INSTR = [
  "در پنجرهٔ چاپ، مقیاس را «اندازهٔ واقعی» یا ۱۰۰٪ بگذار. گزینهٔ «جا دادن در صفحه» خاموش باشد.",
  "اول فقط همین برگ را چاپ کن. هر دو ضلع مربع باید ۱۰۰ میلی‌متر باشد و خطای بیش از ۱ میلی‌متر پذیرفته نیست.",
  "بعد برگ‌ها را از روی نقشهٔ برگ ۲ کنار هم بچین. ضربدرهای برگ‌های همسایه باید روی هم بیفتند.",
  "این الگو جای دوخت ندارد. هنگام برش پارچه اضافه کن.",
];
/**
 * تعداد صفحه‌های خلاصه برای یک برگهٔ مشخص. برای برگه‌های بزرگ (≥ ۲۱۰×۲۷۵) همان ۳ صفحهٔ همیشگی است؛
 * برای برگه‌های کوچک‌تر، چیدمان تطبیقی صفحه‌ها را می‌شکند و همین تابع دقیقاً همان را شبیه‌سازی می‌کند.
 */
export function summaryPageCount(pw: number, ph: number, c: SummaryCounts): number {
  if (pw >= 210 && ph >= 275) return SUMMARY_PAGES;
  const SM = pw >= 180 ? 15 : 10;
  const CW = pw - 2 * SM;
  let pages = 1;
  let y = 46;
  const room = () => ph - 10 - y;
  const flowRow = (h: number) => {
    if (h > room()) {
      pages++;
      y = 46;
    }
    y += h;
  };
  const flowBlock = (h: number) => {
    if (h > room()) {
      pages++;
      y = 46;
    }
    y += h;
  };
  const mH = 4 + c.mRows * 5.7 + 2;
  const eH = 4 + c.eRows * 5.7 + 2;
  if (CW >= 150 && Math.max(mH, eH) <= ph - 56) flowBlock(Math.max(mH, eH) + 6);
  else {
    flowRow(4);
    for (let i = 0; i < c.mRows; i++) flowRow(5.7);
    flowRow(2);
    flowRow(4);
    for (let i = 0; i < c.eRows; i++) flowRow(5.7);
    flowRow(2);
  }
  flowBlock(104); // مربع کالیبراسیون
  for (const t of INSTR) {
    for (let i = 0; i < wrap(t, 3.4, CW - 5).length; i++) flowRow(5.6);
    flowRow(2);
  }
  const auditH = 4 + c.auditRows * 5.6;
  const mapH = Math.min(84, Math.max(40, ph - 56 - auditH - 12));
  flowBlock(10 + mapH);
  flowRow(4);
  for (let i = 0; i < c.auditRows; i++) flowRow(5.6);
  for (const m of MUSLIN) flowBlock(6 + wrap(m.how, 3.4, CW - 9).length * 5.4 + 5);
  if (c.warnCount > 0) {
    flowRow(6.5);
    for (let i = 0; i < c.warnLines; i++) flowRow(5.4);
    for (let i = 0; i < c.warnCount; i++) flowRow(1.5);
  }
  return pages;
}

export interface Tile {
  col: number;
  row: number;
  page: number; // شمارهٔ برگ در فایل؛ ۰ یعنی خالی و حذف‌شده
}
export interface Plan {
  piece: Piece;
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
  /** تعداد صفحه‌های خلاصهٔ پیش از برگ‌های الگو */
  summary: number;
}
export const SUMMARY_PAGES = 3;

const printable = (scene: Scene, piece: Piece, layers: Set<Layer>) => scene.items.filter((it) => it.piece === piece && layers.has(it.layer));

export function planTiles(scene: Scene, pieces: Piece[], layers: Set<Layer>, paper: Paper, sheet?: SheetSize | null, counts?: SummaryCounts): Plan[] {
  const [pw, ph] = resolvePaper(paper, sheet);
  const summary = summaryPageCount(pw, ph, counts ?? { mRows: 18, eRows: 15, auditRows: 15, warnCount: 8, warnLines: 24 });
  let page = summary;
  return pieces.map((piece) => {
    const items = printable(scene, piece, layers);
    const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const pts: { x: number; y: number }[] = [];
    const boxes: Box[] = [];
    for (const it of items) {
      if (it.t === "text") {
        const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        boxes.push(textBox(it, b)); // برچسبِ تنها هم کاشی را نگه می‌دارد
        box.x0 = Math.min(box.x0, b.x0); box.x1 = Math.max(box.x1, b.x1);
        box.y0 = Math.min(box.y0, b.y0); box.y1 = Math.max(box.y1, b.y1);
      } else if (it.t === "path") {
        for (const s of it.segs) {
          const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
          const k = Math.max(8, Math.ceil(len / 3));
          for (let i = 0; i <= k; i++) pts.push(at(s, i / k));
        }
      } else pts.push(it.p);
    }
    for (const p of pts) {
      box.x0 = Math.min(box.x0, p.x - 1); box.x1 = Math.max(box.x1, p.x + 1);
      box.y0 = Math.min(box.y0, p.y - 1); box.y1 = Math.max(box.y1, p.y + 1);
    }
    const W = box.x1 - box.x0;
    const H = box.y1 - box.y0;
    const layout = (pw: number, ph: number) => {
      const w = pw - 2 * MARGIN;
      const h = ph - 2 * MARGIN - STRIP;
      return {
        pw, ph, w, h,
        cols: Math.max(1, Math.ceil((W - OVERLAP) / (w - OVERLAP))),
        rows: Math.max(1, Math.ceil((H - OVERLAP) / (h - OVERLAP))),
      };
    };
    const [a, b] = [pw, ph];
    const v = layout(a, b);
    const l = layout(b, a);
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
    return { piece, box, ...best, ox, oy, tiles, summary };
  });
}
export const pageCount = (plans: Plan[]) => (plans[0]?.summary ?? SUMMARY_PAGES) + plans.reduce((c, p) => c + p.tiles.filter((t) => t.page).length, 0);

// ————————————————— رسم قطعه —————————————————
function drawItems(c: Canvas, items: Item[]) {
  c.raw("1 J 1 j");
  for (const it of items) {
    if (it.t === "text") c.text(it.p.x, it.p.y, it.text, TEXT_MM[it.size], it.align, textColor(it), it.rot);
    else if (it.t === "dot") {
      c.stroke(colorOf(it), 1.5);
      c.line(it.p.x, it.p.y, it.p.x, it.p.y); // خط به طول صفر با سر گرد = نقطه
    } else {
      const st = STROKE_MM[it.stroke];
      c.stroke(colorOf(it), st.w, st.dash);
      c.segs(it.segs);
      if (it.stroke === "grain") for (const h of grainHeads(it, 4)) c.raw(`${n(h[0].x)} ${n(h[0].y)} m ${n(h[1].x)} ${n(h[1].y)} l ${n(h[2].x)} ${n(h[2].y)} l S`);
    }
  }
}

function crossMark(c: Canvas, x: number, y: number) {
  c.stroke(INK, 0.2);
  c.line(x - 4, y, x + 4, y);
  c.line(x, y - 4, x, y + 4);
  const k = 2 * 0.5523;
  c.raw(`${n(x + 2)} ${n(y)} m ${n(x + 2)} ${n(y + k)} ${n(x + k)} ${n(y + 2)} ${n(x)} ${n(y + 2)} c ${n(x - k)} ${n(y + 2)} ${n(x - 2)} ${n(y + k)} ${n(x - 2)} ${n(y)} c ${n(x - 2)} ${n(y - k)} ${n(x - k)} ${n(y - 2)} ${n(x)} ${n(y - 2)} c ${n(x + k)} ${n(y - 2)} ${n(x + 2)} ${n(y - k)} ${n(x + 2)} ${n(y)} c S`);
}

export interface PdfInput {
  draft: Draft;
  scene: Scene;
  audit: AuditRow[];
  title: string;
  client: string;
  date: string;
  paper: Paper;
  /** فقط وقتی paper === "custom" */
  sheet?: SheetSize;
  pieces: Piece[];
  layers: Set<Layer>;
}

const GREY = "#5B6877";
const RULE = "#C9D1D8";
const TAPE = "#FFCB2E";

export async function makePdf(o: PdfInput): Promise<Uint8Array> {
  const [pw, ph] = resolvePaper(o.paper, o.sheet);
  const counts = summaryCounts(o.draft, o.audit, pw);
  const plans = planTiles(o.scene, o.pieces, o.layers, o.paper, o.sheet, counts);
  const total = pageCount(plans);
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

  const legacy = pw >= 210 && ph >= 275; // چیدمان همیشگی صفحه‌های خلاصه فقط وقتی جا می‌شود
  const X = (pw - 210) / 2; // صفحه‌های خلاصه در عرض A4 چیده می‌شوند
  const R = X + 195;
  const L = X + 15;
  const { M, E, S } = o.draft;

  /** صفحه‌های خلاصه برای برگه‌های کوچک‌تر از ۲۱۰×۲۷۵؛ مربع کالیبراسیون همیشه دقیقاً ۱۰۰×۱۰۰ می‌ماند */
  const adaptiveSummary = async () => {
    const SM = pw >= 180 ? 15 : 10;
    const CW = pw - 2 * SM;
    const L2 = SM;
    const R2 = SM + CW;
    let pg = 1;
    let title = "خلاصهٔ الگو";
    let c = new Canvas();
    const headA = () => {
      c.fill(TAPE);
      c.rect(L2, 12, CW, 6, "f");
      c.stroke(INK, 0.2);
      for (let i = 0; i <= CW; i++) c.line(L2 + i, 12, L2 + i, 12 + (i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6));
      c.text(R2, 28, title, 6.2, "r", INK, 0, true);
      const who = [o.title, o.client].filter(Boolean).join("، ");
      c.text(R2, 34.5, who, 3.6, "r", GREY);
      c.text(L2, 28, o.date, 3.6, "l", GREY);
      c.text(L2, 34.5, `برگ ${fa(pg, 0)} از ${fa(total, 0)}`, 3.6, "l", GREY);
    };
    headA();
    let y = 46;
    const room = () => ph - 10 - y;
    const breakPage = async (t?: string) => {
      await addPage(pw, ph, c.toString());
      pg++;
      if (t) title = t;
      c = new Canvas();
      headA();
      y = 46;
    };
    const ensure = async (h: number, t?: string) => {
      if (h > room()) await breakPage(t);
    };
    const flowRow = async (h: number, t?: string) => {
      await ensure(h, t);
      y += h;
    };

    const mRows: [string, string][] = M_FIELDS.filter((f) => M[f.key] !== null).map((f) => [f.label, faRaw(M[f.key] as number)]);
    const eRows: [string, string][] = E_FIELDS.map((f) => [f.label, faRaw(E[f.key])]);
    const cutFa = { shirt: "قد شومیز", dress: "قد لباس", hip: "خط باسن", waist: "خط کمر" }[S.cut];
    eRows.push(["گودی مؤثر حلقه", fa(o.draft.fit.ed, 2)], ["لبهٔ برش", `${cutFa} (${fa(o.draft.cutY, 1)})`]);
    if (S.seam.on) eRows.push(["درزها / منحنی‌ها / زاپاس", `${faRaw(S.seam.main)} / ${faRaw(S.seam.curve)} / ${faRaw(S.seam.hem)}`]);
    else eRows.push(["جای دوخت", "ندارد"]);

    const drawTable = (x: number, w: number, yy: number, t: string, rows: [string, string][]) => {
      c.text(x + w, yy, t, 4.2, "r", INK, 0, true);
      let q = yy + 4;
      for (const [k, v] of rows) {
        c.stroke(RULE, 0.15);
        c.line(x, q, x + w, q);
        c.text(x + w, q + 4.1, k, 3.3, "r");
        c.text(x, q + 4.1, v, 3.4, "l", INK, 0, true);
        q += 5.7;
      }
      c.line(x, q, x + w, q);
      return q + 2;
    };
    const tableH = (rows: [string, string][]) => 4 + rows.length * 5.7 + 2;

    // جدول اندازه‌ها و آزادی‌ها
    if (CW >= 150 && Math.max(tableH(mRows), tableH(eRows)) <= ph - 56) {
      await ensure(Math.max(tableH(mRows), tableH(eRows)) + 6);
      const w = (CW - 8) / 2;
      const end = Math.max(drawTable(L2, w, y, "اندازه‌های بدن (سانتی‌متر)", mRows), drawTable(L2 + w + 8, w, y, "آزادی‌ها و جزئیات (سانتی‌متر)", eRows));
      y = end + 6;
    } else {
      const flowTable = async (t: string, rows: [string, string][]) => {
        await flowRow(4);
        c.text(L2 + CW, y, t, 4.2, "r", INK, 0, true);
        for (const [k, v] of rows) {
          await flowRow(5.7);
          c.stroke(RULE, 0.15);
          c.line(L2, y - 5.7, L2 + CW, y - 5.7);
          c.text(L2 + CW, y - 5.7 + 4.1, k, 3.3, "r");
          c.text(L2, y - 5.7 + 4.1, v, 3.4, "l", INK, 0, true);
        }
        await flowRow(2);
        c.line(L2, y - 2, L2 + CW, y - 2);
      };
      await flowTable("اندازه‌های بدن (سانتی‌متر)", mRows);
      await flowTable("آزادی‌ها و جزئیات (سانتی‌متر)", eRows);
    }

    // مربع کالیبراسیون؛ هرگز کوچک نمی‌شود
    await ensure(104);
    c.stroke(INK, 0.35);
    c.rect(L2, y, 100, 100);
    c.stroke(INK, 0.2);
    for (let i = 10; i < 100; i += 10) {
      const t = i === 50 ? 5 : 3;
      c.line(L2 + i, y, L2 + i, y + t);
      c.line(L2 + i, y + 100, L2 + i, y + 100 - t);
      c.line(L2, y + i, L2 + t, y + i);
      c.line(L2 + 100, y + i, L2 + 100 - t, y + i);
    }
    c.text(L2 + 50, y + 48, "۱۰۰ × ۱۰۰ میلی‌متر", 5, "c", INK, 0, true);
    c.text(L2 + 50, y + 55, "اول این مربع را اندازه بگیر", 3.6, "c", GREY);
    y += 104;

    const instr = [
      "در پنجرهٔ چاپ، مقیاس را «اندازهٔ واقعی» یا ۱۰۰٪ بگذار. گزینهٔ «جا دادن در صفحه» خاموش باشد.",
      "اول فقط همین برگ را چاپ کن. هر دو ضلع مربع باید ۱۰۰ میلی‌متر باشد و خطای بیش از ۱ میلی‌متر پذیرفته نیست.",
      "بعد برگ‌ها را از روی نقشهٔ برگ ۲ کنار هم بچین. ضربدرهای برگ‌های همسایه باید روی هم بیفتند.",
      S.seam.on ? "خط پررنگ لبهٔ برش و خط‌چین خط دوخت است." : "این الگو جای دوخت ندارد. هنگام برش پارچه اضافه کن.",
    ];
    for (let i = 0; i < instr.length; i++) {
      const lines = wrap(instr[i], 3.4, CW - 5);
      for (let j = 0; j < lines.length; j++) {
        await ensure(5.6);
        c.text(R2, y + 4, lines[j], 3.4, "r");
        if (j === 0) c.text(R2, y + 4, fa(i + 1, 0), 3.4, "r", INK, 0, true);
        y += 5.6;
      }
      await flowRow(2);
    }

    // نقشهٔ چیدن و کنترل نهایی
    title = "نقشهٔ چیدن برگ‌ها و کنترل نهایی";
    const auditH = 4 + counts.auditRows * 5.6;
    const mapH = Math.min(84, Math.max(40, ph - 56 - auditH - 12));
    await ensure(10 + mapH, title);
    c.text(R2, y + 4, "نقشهٔ چیدن برگ‌ها", 4.2, "r", INK, 0, true);
    y += 10;
    const dims = plans.map((p) => ({
      p,
      W: p.cols * (p.w - OVERLAP) + OVERLAP,
      H: p.rows * (p.h - OVERLAP) + OVERLAP,
    }));
    const slot = CW / dims.length;
    const scale = Math.min(...dims.map((d) => Math.min((slot - 8) / d.W, (mapH - 6) / d.H)));
    dims.forEach((d, i) => {
      const wpx = d.W * scale;
      const x0 = L2 + slot * i + (slot - wpx) / 2;
      c.text(L2 + slot * (i + 0.5), y + 4, PIECE_FA[d.p.piece], 4.2, "c", INK, 0, true);
      const mx = (x: number) => x0 + (x - d.p.ox) * scale;
      const my = (v: number) => y + 6 + (v - d.p.oy) * scale;
      const mapped = printable(o.scene, d.p.piece, o.layers).filter((it) => it.t === "path" && ["main", "stitch", "cut", "dart"].includes(it.stroke));
      for (const it of mapped) {
        if (it.t !== "path") continue;
        c.stroke(colorOf(it), it.stroke === "dart" ? 0.12 : 0.28);
        c.segs(it.segs.map((s) => {
          const q = (v: { x: number; y: number }) => ({ x: mx(v.x), y: my(v.y) });
          return s.k === "L" ? { k: "L", a: q(s.a), b: q(s.b) } : { k: "C", a: q(s.a), c1: q(s.c1), c2: q(s.c2), b: q(s.b) };
        }));
      }
      const sx = (d.p.w - OVERLAP) * scale;
      const sy = (d.p.h - OVERLAP) * scale;
      const ov = (OVERLAP * scale) / 2;
      for (const t of d.p.tiles) {
        const tx = x0 + t.col * sx + (t.col ? ov : 0);
        const ty = y + t.row * sy + (t.row ? ov : 0);
        const tw = x0 + (t.col + 1) * sx + (t.col < d.p.cols - 1 ? ov : 2 * ov) - tx;
        const th = y + (t.row + 1) * sy + (t.row < d.p.rows - 1 ? ov : 2 * ov) - ty;
        c.stroke(GREY, 0.2);
        c.rect(tx, ty, tw, th);
        if (t.page && tw >= 12) c.text(tx + tw - 1.2, ty + 4.6, fa(t.page, 0), 4, "r", INK, 0, true);
        else if (!t.page) c.text(tx + tw / 2, ty + th / 2, "خالی", 2.8, "c", GREY);
      }
    });
    y += mapH;
    await flowRow(4);
    c.text(R2, y, "کنترل نهایی", 4.2, "r", INK, 0, true);
    for (const r of o.audit) {
      await flowRow(5.6);
      const yy = y - 5.6;
      c.stroke(RULE, 0.15);
      c.line(L2, yy, R2, yy);
      const col = r.level === "ok" ? "#0C7458" : r.level === "warn" ? "#8A5A00" : "#B3261E";
      c.text(R2, yy + 4, r.label, 3.2, "r");
      c.text(L2, yy + 4, r.value, 3.2, "l", col, 0, true);
      const vw = textWidth(r.value, 3.2);
      const tw = textWidth(r.target, 3.2);
      const lw = textWidth(r.label, 3.2);
      if (L2 + vw + 3 + tw <= R2 - lw - 3) c.text(L2 + vw + 3, yy + 4, r.target, 3.2, "l", GREY);
    }

    // پروو روی متقال
    title = "پروو روی متقال";
    for (const m of MUSLIN) {
      const lines = wrap(m.how, 3.4, CW - 9);
      const h = 6 + lines.length * 5.4 + 5;
      await ensure(h, title);
      c.stroke(INK, 0.35);
      c.rect(R2 - 5, y - 4, 5, 5);
      c.text(R2 - 9, y, m.title, 4, "r", INK, 0, true);
      y += 6;
      for (const ln of lines) {
        c.text(R2 - 9, y, ln, 3.4, "r", GREY);
        y += 5.4;
      }
      y += 5;
    }
    const warns = o.audit.filter((r) => r.note);
    if (warns.length) {
      await flowRow(6.5, title);
      c.text(R2, y, "هشدارهای همین الگو", 4.2, "r", INK, 0, true);
      for (const r of warns) {
        const lines = wrap(`${r.label}: ${r.note}`, 3.4, CW);
        for (const ln of lines) {
          await flowRow(5.4, title);
          c.text(R2, y - 5.4, ln, 3.4, "r");
        }
        await flowRow(1.5, title);
      }
    }
    await addPage(pw, ph, c.toString());
  };

  const head = (c: Canvas, title: string, page: number) => {
    c.fill(TAPE);
    c.rect(L, 12, 180, 6, "f");
    c.stroke(INK, 0.2);
    for (let i = 0; i <= 180; i++) c.line(L + i, 12, L + i, 12 + (i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6));
    c.text(R, 28, title, 6.2, "r", INK, 0, true);
    const who = [o.title, o.client].filter(Boolean).join("، ");
    c.text(R, 34.5, who, 3.6, "r", GREY);
    c.text(L, 28, o.date, 3.6, "l", GREY);
    c.text(L, 34.5, `برگ ${fa(page, 0)} از ${fa(total, 0)}`, 3.6, "l", GREY);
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

  if (legacy) {
  // ——— برگ ۱: اندازه‌ها، آزادی‌ها، مربع کالیبراسیون ———
  {
    const c = new Canvas();
    head(c, "خلاصهٔ الگو", 1);
    const m: [string, string][] = M_FIELDS.filter((f) => M[f.key] !== null).map((f) => [f.label, faRaw(M[f.key] as number)]);
    const e: [string, string][] = E_FIELDS.map((f) => [f.label, faRaw(E[f.key])]);
    const cutFa = { shirt: "قد شومیز", dress: "قد لباس", hip: "خط باسن", waist: "خط کمر" }[S.cut];
    e.push(["گودی مؤثر حلقه", fa(o.draft.fit.ed, 2)], ["لبهٔ برش", `${cutFa} (${fa(o.draft.cutY, 1)})`]);
    if (S.seam.on) e.push(["درزها / منحنی‌ها / زاپاس", `${faRaw(S.seam.main)} / ${faRaw(S.seam.curve)} / ${faRaw(S.seam.hem)}`]);
    else e.push(["جای دوخت", "ندارد"]);
    table(c, X + 109, 86, 44, "اندازه‌های بدن (سانتی‌متر)", m);
    table(c, L, 86, 44, "آزادی‌ها و جزئیات (سانتی‌متر)", e);
    const qy = 164;
    c.stroke(INK, 0.35);
    c.rect(L, qy, 100, 100);
    c.stroke(INK, 0.2);
    for (let i = 10; i < 100; i += 10) {
      const t = i === 50 ? 5 : 3;
      c.line(L + i, qy, L + i, qy + t);
      c.line(L + i, qy + 100, L + i, qy + 100 - t);
      c.line(L, qy + i, L + t, qy + i);
      c.line(L + 100, qy + i, L + 100 - t, qy + i);
    }
    c.text(L + 50, qy + 48, "۱۰۰ × ۱۰۰ میلی‌متر", 5, "c", INK, 0, true);
    c.text(L + 50, qy + 55, "اول این مربع را اندازه بگیر", 3.6, "c", GREY);
    c.text(R, qy + 4, "پیش از چاپ همهٔ برگ‌ها", 4.2, "r", INK, 0, true);
    let y = qy + 11;
    [
      "در پنجرهٔ چاپ، مقیاس را «اندازهٔ واقعی» یا ۱۰۰٪ بگذار. گزینهٔ «جا دادن در صفحه» خاموش باشد.",
      "اول فقط همین برگ را چاپ کن. هر دو ضلع مربع باید ۱۰۰ میلی‌متر باشد و خطای بیش از ۱ میلی‌متر پذیرفته نیست.",
      "بعد برگ‌ها را از روی نقشهٔ برگ ۲ کنار هم بچین. ضربدرهای برگ‌های همسایه باید روی هم بیفتند.",
      S.seam.on ? "خط پررنگ لبهٔ برش و خط‌چین خط دوخت است." : "این الگو جای دوخت ندارد. هنگام برش پارچه اضافه کن.",
    ].forEach((t, i) => {
      const lines = wrap(t, 3.4, 66);
      c.text(R, y, fa(i + 1, 0), 3.4, "r", INK, 0, true);
      lines.forEach((ln) => {
        c.text(R - 5, y, ln, 3.4, "r");
        y += 5.6;
      });
      y += 2;
    });
    await addPage(pw, ph, c.toString());
  }

  // ——— برگ ۲: نقشهٔ چیدن و کنترل نهایی ———
  {
    const c = new Canvas();
    head(c, "نقشهٔ چیدن برگ‌ها و کنترل نهایی", 2);
    const slot = 180 / plans.length;
    const scale = Math.min(...plans.map((p) => {
      const W = p.cols * (p.w - OVERLAP) + OVERLAP;
      const H = p.rows * (p.h - OVERLAP) + OVERLAP;
      return Math.min((slot - 8) / W, 84 / H);
    }));
    plans.forEach((p, i) => {
      const W = (p.cols * (p.w - OVERLAP) + OVERLAP) * scale;
      const cx = R - slot * (i + 0.5);
      const x0 = cx - W / 2;
      const y0 = 51;
      c.text(cx, 46, PIECE_FA[p.piece], 4.2, "c", INK, 0, true);
      const mx = (x: number) => x0 + (x - p.ox) * scale;
      const my = (y: number) => y0 + (y - p.oy) * scale;
      const mapped = printable(o.scene, p.piece, o.layers)
        .filter((it) => it.t === "path" && ["main", "stitch", "cut", "dart"].includes(it.stroke));
      for (const it of mapped) {
        if (it.t !== "path") continue;
        c.stroke(colorOf(it), it.stroke === "dart" ? 0.12 : 0.28);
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
        if (t.page) c.text(tx + tw - 1.2, ty + 4.6, fa(t.page, 0), 4, "r", INK, 0, true);
        else c.text(tx + tw / 2, ty + th / 2, "خالی", 2.8, "c", GREY);
      }
    });
    let y = 150;
    c.text(R, y, "کنترل نهایی", 4.2, "r", INK, 0, true);
    c.text(X + 98, y, "روی الگو", 3.1, "r", GREY);
    c.text(X + 62, y, "هدف", 3.1, "r", GREY);
    y += 3;
    for (const r of o.audit) {
      c.stroke(RULE, 0.15);
      c.line(L, y, R, y);
      const col = r.level === "ok" ? "#0C7458" : r.level === "warn" ? "#8A5A00" : "#B3261E";
      c.text(R, y + 4, r.label, 3.2, "r");
      c.text(X + 98, y + 4, r.value, 3.2, "r", INK, 0, true);
      c.text(X + 62, y + 4, r.target, 3.2, "r");
      c.text(L, y + 4, r.level === "ok" ? "درست" : r.level === "warn" ? "بررسی کن" : "خطا", 3.2, "l", col, 0, true);
      y += 5.6;
    }
    c.line(L, y, R, y);
    await addPage(pw, ph, c.toString());
  }

  // ——— برگ ۳: پروو روی متقال ———
  {
    const c = new Canvas();
    head(c, "پروو روی متقال", 3);
    let y = 46;
    for (const m of MUSLIN) {
      c.stroke(INK, 0.35);
      c.rect(R - 5, y - 4, 5, 5);
      c.text(R - 9, y, m.title, 4, "r", INK, 0, true);
      y += 6;
      for (const ln of wrap(m.how, 3.4, 168)) {
        c.text(R - 9, y, ln, 3.4, "r", GREY);
        y += 5.4;
      }
      y += 5;
    }
    const warns = o.audit.filter((r) => r.note);
    if (warns.length && y < 235) {
      y += 2;
      c.text(R, y, "هشدارهای همین الگو", 4.2, "r", INK, 0, true);
      y += 6.5;
      for (const r of warns) {
        for (const ln of wrap(`${r.label}: ${r.note}`, 3.4, 178)) {
          if (y > ph - 12) break;
          c.text(R, y, ln, 3.4, "r");
          y += 5.4;
        }
        y += 1.5;
      }
    }
    await addPage(pw, ph, c.toString());
  }

  } else {
    await adaptiveSummary();
  }

  // ——— کاشی‌ها ———
  for (const p of plans) {
    const form = pdf.reserve();
    const c = new Canvas();
    drawItems(c, printable(o.scene, p.piece, o.layers));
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
      g.text(p.pw - MARGIN, by, `برگ ${fa(t.page, 0)}`, 4.4, "r", INK, 0, true);
      const off = textWidth(`برگ ${fa(t.page, 0)}`, 4.4) + 5;
      g.text(p.pw - MARGIN - off, by, `${PIECE_FA[p.piece]}، ردیف ${fa(t.row + 1, 0)} از ${fa(p.rows, 0)}، ستون ${fa(t.col + 1, 0)} از ${fa(p.cols, 0)} از چپ`, 3.2, "r", GREY);
      g.stroke(INK, 0.25);
      g.line(MARGIN, by, MARGIN + 50, by);
      for (let i = 0; i <= 50; i += 10) g.line(MARGIN + i, by, MARGIN + i, by - (i % 50 === 0 ? 3 : 1.8));
      g.text(MARGIN + 25, by - 2.6, "۵۰ میلی‌متر", 2.6, "c", INK);
      await addPage(p.pw, p.ph, g.toString(), form);
    }
  }

  pdf.set(root, `<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (fa) /ViewerPreferences << /PrintScaling /None /Direction /R2L >> >>`);
  pdf.set(pagesId, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] >>`);
  pdf.set(info, `<< /Title ${utf16(o.title)} /Creator ${utf16("الگوکش متریک")} >>`);
  return pdf.build(root, info);
}
