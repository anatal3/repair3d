/**
 * سازندهٔ PDF برداری ۱:۱ بدون دخالت موتور چاپ مرورگر (1mm = 72/25.4 pt).
 * پشتیبانی از همهٔ ۱۲ قطعهٔ پیراهن مردانه، نقشهٔ چندردیفهٔ کاشی‌ها و فهرست برش و لایی.
 */
import { type AuditRow, MUSLIN } from "../core/audit";
import { type Box, type Seg, at } from "../core/bezier";
import { type Draft, PIECE_DEFS } from "../core/draft";
import { COLLAR_SPECS, M_FIELDS } from "../core/fields";
import { fa, faRaw } from "../core/format";
import { INK, type Item, type Layer, PIECE_FA, type Piece, STROKE_MM, type Scene, TEXT_MM, colorOf, grainHeads } from "../core/scene";
import { parseD, shape, textWidth, wrap } from "./outline";
import { textBox, textColor } from "./svg";

const K = 72 / 25.4;
const n = (v: number) => String(Math.round(v * 1000) / 1000);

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
      enc.encode(`<< ${dict} /Length ${data.length}${z ? " /Filter /FlateDecode" : ""} >>\nstream\n`),
      data,
      enc.encode("\nendstream"),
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
    push(
      enc.encode(
        `xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}` +
          `trailer\n<< /Size ${this.objs.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
      ),
    );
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

export type Paper = "A4" | "A3" | { w: number; h: number };
export const PAPER: Record<"A4" | "A3", [number, number]> = { A4: [210, 297], A3: [297, 420] };
export const CUSTOM_LIMIT = { short: 148, long: 210, max: 5000 };
export const validSize = (w: number, h: number) =>
  Number.isFinite(w) && Number.isFinite(h) && Math.min(w, h) >= CUSTOM_LIMIT.short && Math.max(w, h) >= CUSTOM_LIMIT.long && Math.max(w, h) <= CUSTOM_LIMIT.max;

function paperSize(paper: Paper): [number, number] {
  if (typeof paper === "string") return PAPER[paper];
  if (!validSize(paper.w, paper.h)) throw new RangeError("اندازهٔ کاغذ نامعتبر است");
  return [paper.w, paper.h];
}

export const OVERLAP = 15;
const MARGIN = 10;
const STRIP = 9;

export interface Tile {
  col: number;
  row: number;
  page: number;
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
}

const SUMMARY_PAGES = 3;
const oneFirstPage = (pw: number, ph: number) => pw >= 210 && ph >= 275;
export const summaryPages = (paper: Paper) => SUMMARY_PAGES + (oneFirstPage(...paperSize(paper)) ? 0 : 1);

const printable = (scene: Scene, piece: Piece, layers: Set<Layer>) => scene.items.filter((it) => it.piece === piece && layers.has(it.layer));

export function planTiles(scene: Scene, pieces: Piece[], layers: Set<Layer>, paper: Paper): Plan[] {
  let page = summaryPages(paper);
  return pieces.map((piece) => {
    const items = printable(scene, piece, layers);
    const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const pts: { x: number; y: number }[] = [];
    const boxes: Box[] = [];
    for (const it of items) {
      if (it.t === "text") {
        const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        boxes.push(textBox(it, b));
        box.x0 = Math.min(box.x0, b.x0);
        box.x1 = Math.max(box.x1, b.x1);
        box.y0 = Math.min(box.y0, b.y0);
        box.y1 = Math.max(box.y1, b.y1);
      } else if (it.t === "path") {
        for (const s of it.segs) {
          const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
          const k = Math.max(8, Math.ceil(len / 3));
          for (let i = 0; i <= k; i++) pts.push(at(s, i / k));
        }
      } else pts.push(it.p);
    }
    for (const p of pts) {
      box.x0 = Math.min(box.x0, p.x - 1);
      box.x1 = Math.max(box.x1, p.x + 1);
      box.y0 = Math.min(box.y0, p.y - 1);
      box.y1 = Math.max(box.y1, p.y + 1);
    }
    const [a, b] = paperSize(paper);
    if (!Number.isFinite(box.x0) || !Number.isFinite(box.y0) || !Number.isFinite(box.x1) || !Number.isFinite(box.y1)) {
      return {
        piece,
        box: { x0: 0, y0: 0, x1: 0, y1: 0 },
        pw: a,
        ph: b,
        w: a - 2 * MARGIN,
        h: b - 2 * MARGIN - STRIP,
        cols: 0,
        rows: 0,
        ox: 0,
        oy: 0,
        tiles: [],
      };
    }
    const W = box.x1 - box.x0;
    const H = box.y1 - box.y0;
    const layout = (pw: number, ph: number) => {
      const w = pw - 2 * MARGIN;
      const h = ph - 2 * MARGIN - STRIP;
      return {
        pw,
        ph,
        w,
        h,
        cols: Math.max(1, Math.ceil((W - OVERLAP) / (w - OVERLAP))),
        rows: Math.max(1, Math.ceil((H - OVERLAP) / (h - OVERLAP))),
      };
    };
    const v = layout(a, b);
    const l = typeof paper === "string" ? layout(b, a) : v;
    const best = l.cols * l.rows < v.cols * v.rows ? l : v;
    const sx = best.w - OVERLAP;
    const sy = best.h - OVERLAP;
    const ox = box.x0 - (best.cols * sx + OVERLAP - W) / 2;
    const oy = box.y0 - (best.rows * sy + OVERLAP - H) / 2;
    const tiles: Tile[] = [];
    for (let row = 0; row < best.rows; row++) {
      for (let col = 0; col < best.cols; col++) {
        const x0 = ox + col * sx + (col ? OVERLAP / 2 : 0);
        const x1 = ox + (col + 1) * sx + (col < best.cols - 1 ? OVERLAP / 2 : OVERLAP);
        const y0 = oy + row * sy + (row ? OVERLAP / 2 : 0);
        const y1 = oy + (row + 1) * sy + (row < best.rows - 1 ? OVERLAP / 2 : OVERLAP);
        const used =
          pts.some((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) ||
          boxes.some((t) => t.x1 >= x0 && t.x0 <= x1 && t.y1 >= y0 && t.y0 <= y1);
        tiles.push({ col, row, page: used ? ++page : 0 });
      }
    }
    return { piece, box, ...best, ox, oy, tiles };
  });
}

export const pageCount = (plans: Plan[], paper: Paper) =>
  summaryPages(paper) + plans.reduce((c, p) => c + p.tiles.filter((t) => t.page).length, 0);

function drawItems(c: Canvas, items: Item[]) {
  c.raw("1 J 1 j");
  for (const it of items) {
    if (it.t === "text") c.text(it.p.x, it.p.y, it.text, TEXT_MM[it.size], it.align, textColor(it), it.rot);
    else if (it.t === "dot") {
      c.fill(colorOf(it));
      disc(c, it.p.x, it.p.y, 0.75);
    } else {
      const st = STROKE_MM[it.stroke];
      c.stroke(colorOf(it), st.w, st.dash);
      c.segs(it.segs);
      if (it.stroke === "grain") for (const h of grainHeads(it, 4)) c.raw(`${n(h[0].x)} ${n(h[0].y)} m ${n(h[1].x)} ${n(h[1].y)} l ${n(h[2].x)} ${n(h[2].y)} l S`);
    }
  }
}

function disc(c: Canvas, x: number, y: number, r: number) {
  const k = r * 0.55228475;
  c.raw(
    `${n(x + r)} ${n(y)} m ${n(x + r)} ${n(y + k)} ${n(x + k)} ${n(y + r)} ${n(x)} ${n(y + r)} c ` +
      `${n(x - k)} ${n(y + r)} ${n(x - r)} ${n(y + k)} ${n(x - r)} ${n(y)} c ` +
      `${n(x - r)} ${n(y - k)} ${n(x - k)} ${n(y - r)} ${n(x)} ${n(y - r)} c ` +
      `${n(x + k)} ${n(y - r)} ${n(x + r)} ${n(y - k)} ${n(x + r)} ${n(y)} c h f`,
  );
}

function crossMark(c: Canvas, x: number, y: number) {
  c.stroke(INK, 0.2);
  c.line(x - 4, y, x + 4, y);
  c.line(x, y - 4, x, y + 4);
  const k = 2 * 0.5523;
  c.raw(
    `${n(x + 2)} ${n(y)} m ${n(x + 2)} ${n(y + k)} ${n(x + k)} ${n(y + 2)} ${n(x)} ${n(y + 2)} c ${n(x - k)} ${n(y + 2)} ${n(x - 2)} ${n(y + k)} ${n(x - 2)} ${n(y)} c ${n(x - 2)} ${n(y - k)} ${n(x - k)} ${n(y - 2)} ${n(x)} ${n(y - 2)} c ${n(x + k)} ${n(y - 2)} ${n(x + 2)} ${n(y - k)} ${n(x + 2)} ${n(y)} c S`,
  );
}

export interface PdfInput {
  draft: Draft;
  scene: Scene;
  audit: AuditRow[];
  title: string;
  client: string;
  date: string;
  paper: Paper;
  pieces: Piece[];
  layers: Set<Layer>;
}

const GREY = "#5B6877";
const RULE = "#C9D1D8";
const TAPE = "#FFCB2E";

export async function makePdf(o: PdfInput): Promise<Uint8Array> {
  if (o.audit.some((r) => r.level === "bad")) {
    throw new Error("الگو خطا دارد و PDF ساخته نمی‌شود.");
  }
  const plans = planTiles(o.scene, o.pieces, o.layers, o.paper);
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
    pdf.set(
      page,
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${(pw * K).toFixed(4)} ${(ph * K).toFixed(4)}] /Resources << /ProcSet [/PDF]${xobj ? ` /XObject << /P ${xobj} 0 R >>` : ""} >> /Contents ${body} 0 R >>`,
    );
    kids.push(page);
  };

  const [pw, ph] = paperSize(o.paper);
  const summary = summaryPages(o.paper);
  const split = !oneFirstPage(pw, ph);
  let X = 0;
  let R = 195;
  let L = 15;
  const origin = (x: number) => {
    X = x;
    R = X + 195;
    L = X + 15;
  };
  const roomy = pw >= 210 && ph >= 297;
  const flowX = roomy ? (pw - 210) / 2 : 0;
  const flowH = roomy ? ph : 297;
  const addFlow = async (content: string, bottom: number) => {
    if (roomy) return addPage(pw, ph, content);
    const s = Math.min(1, pw / 210, ph / (bottom + 8));
    await addPage(pw, ph, `q ${s.toFixed(6)} 0 0 ${s.toFixed(6)} ${n((pw - 210 * s) / 2)} 0 cm\n${content}\nQ`);
  };
  const { M, E, S, b } = o.draft;

  const head = (c: Canvas, title: string, page: number) => {
    if (roomy) {
      c.fill(TAPE);
      c.rect(L, 12, 180, 6, "f");
      c.stroke(INK, 0.2);
      for (let i = 0; i <= 180; i++) c.line(L + i, 12, L + i, 12 + (i % 10 === 0 ? 4 : i % 5 === 0 ? 2.8 : 1.6));
    }
    c.text(R, 28, title, 6.0, "r", INK, 0, true);
    const who = [o.title, o.client].filter(Boolean).join("، ");
    const count = `برگ ${fa(page, 0)} از ${fa(total, 0)}`;
    const whoW = textWidth(who, 1);
    const whoAvail = Math.max(20, 175 - textWidth(count, 3.6));
    if (whoW > 0) c.text(R, 34.5, who, Math.min(3.5, whoAvail / whoW), "r", GREY);
    const dateW = textWidth(o.date, 1);
    const dateAvail = Math.max(20, 175 - textWidth(title, 6.0));
    if (dateW > 0) c.text(L, 28, o.date, Math.min(3.5, dateAvail / dateW), "l", GREY);
    c.text(L, 34.5, count, 3.6, "l", GREY);
  };
  const table = (c: Canvas, x: number, w: number, y: number, title: string, rows: [string, string][], rowH = 5.3) => {
    c.text(x + w, y, title, 4.0, "r", INK, 0, true);
    let yy = y + 2.8;
    for (const [k, v] of rows) {
      c.stroke(RULE, 0.15);
      c.line(x, yy, x + w, yy);
      c.text(x + w, yy + rowH * 0.72, k, 3.1, "r");
      c.text(x, yy + rowH * 0.72, v, 3.2, "l", INK, 0, true);
      yy += rowH;
    }
    c.line(x, yy, x + w, yy);
    return yy;
  };

  // ——— برگ ۱: اندازه‌ها، مشخصات مدل مولر و مربع کالیبراسیون ———
  const drawTables = (c: Canvas, page: number) => {
    head(c, "خلاصهٔ الگو (پیراهن مردانه مولر)", page);
    const m: [string, string][] = M_FIELDS.filter((f) => M[f.key] !== null).map((f) => [f.label, faRaw(M[f.key] as number)]);
    const fitFa = { slim: "جذب", normal: "معمولی", loose: "آزاد" }[S.fit];
    const figFa = { normal: "نرمال", stocky: "چهارشانه", belly: "شکم‌دار" }[b.figureType];
    const e: [string, string][] = [
      ["منبع جدول سایز", `نسخهٔ ${S.sizeChart}${S.tableSize ? ` (سایز ${fa(S.tableSize, 0)})` : " (سفارشی)"}`],
      ["فرم و تیپ اندام", `${fitFa} / ${figFa}`],
      ["یقه", COLLAR_SPECS[S.collarStyle].label],
      ["آزادی نصف سینه", `${fa(E.halfChestEase, 2)} (${faRaw(E.eBw)}+${faRaw(E.eSw)}+${faRaw(E.eCw)})`],
      ["آزادی کمر / باسن", `${faRaw(E.waistEase)} / نصف ${faRaw(E.hipEaseHalf)}`],
      ["عمق حلقه / نهایی", `${fa(b.sd, 2)} / ${fa(b.ad, 2)}`],
      ["قد کمر / قد پیراهن", `${fa(b.bwl, 2)} / ${fa(b.lg, 1)}`],
      ["ارتفاع تاج آستین", `${fa(o.draft.s.Ch, 2)} (Ac/3−${faRaw(E.sleeveCapDeduct)})`],
      ["خورد آستین", fa(E.sleeveCapEase, 2)],
      ["مچ / پیلی سرآستین", `${fa(o.draft.cuff.len, 1)}×${fa(E.cuffWidth, 1)} / ${fa(E.sleevePleatTotal, 1)}`],
      ["یوک پشت / پیلی پشت", S.hasBackYoke ? `${fa(E.yokeDepth, 1)} / ${fa(E.backPleat, 1)}` : "بدون یوک"],
      ["سجاف و دکمه‌ها", `${fa(b.placketOverlap, 1)} / ${fa(b.placketW, 1)} (${fa(b.buttonsY.length, 0)} دکمه)`],
      ["جای دوخت", S.seam.on ? `${faRaw(S.seam.main)} / ${faRaw(S.seam.curve)} / ${faRaw(S.seam.hem)}` : "ندارد (خالص)"],
    ];
    const y1 = table(c, X + 109, 86, 43, "اندازه‌های بدن (سانتی‌متر)", m, 5.4);
    const y2 = table(c, L, 86, 43, "پیکربندی مولر و آزادی‌ها", e, 5.4);
    return Math.max(y1, y2);
  };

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
      "در پنجرهٔ چاپ، مقیاس را «اندازهٔ واقعی» یا ۱۰۰٪ بگذار. «جا دادن در صفحه» خاموش باشد.",
      "اول فقط همین برگ را چاپ کن. هر دو ضلع مربع باید ۱۰۰ میلی‌متر باشد (خطای مجاز ≤ ۱ میلی‌متر).",
      `بعد برگ‌ها را از روی نقشهٔ برگ ${fa(summary - 1, 0)} کنار هم بچین و ضربدرها را روی هم بگذار.`,
      S.seam.on ? "خط پررنگ لبهٔ برش و خط‌چین خط دوخت است." : "این الگو جای دوخت ندارد (خط خالص دوخت مولر).",
    ].forEach((t, i) => {
      const lines = wrap(t, 3.3, width);
      c.text(right, y, fa(i + 1, 0), 3.3, "r", INK, 0, true);
      lines.forEach((ln) => {
        c.text(right - 5, y, ln, 3.3, "r");
        y += 5.4;
      });
      y += 1.8;
    });
  };

  if (!split) {
    const c = new Canvas();
    origin((pw - 210) / 2);
    const bot = drawTables(c, 1);
    drawCalibration(c, L, Math.max(164, bot + 10), R, Math.max(168, bot + 14), 66);
    await addPage(pw, ph, c.toString());
  } else {
    const c = new Canvas();
    c.text(pw - 10, 17, "کالیبراسیون چاپ", 5, "r", INK, 0, true);
    c.text(10, 17, `برگ ${fa(1, 0)} از ${fa(total, 0)}`, 3.6, "l", GREY);
    const who = [o.title, o.client].filter(Boolean).join("، ");
    const whoW = textWidth(who, 1);
    if (whoW > 0) c.text(pw - 10, 24, who, Math.min(3.4, (pw - 20) / whoW), "r", GREY);
    if (ph >= 210) {
      const right = Math.min(pw - 10, (pw + 140) / 2);
      drawCalibration(c, (pw - 100) / 2, 30, right, 140, right - Math.max(10, (pw - 140) / 2) - 5);
    } else {
      drawCalibration(c, 10, 30, pw - 10, 36, pw - 130);
    }
    await addPage(pw, ph, c.toString());
    const t = new Canvas();
    origin(flowX);
    const bottom = drawTables(t, 2);
    await addFlow(t.toString(), bottom);
  }

  // ——— برگ نقشهٔ چیدن و کنترل نهایی (چندردیفه برای تا ۱۲ قطعه) ———
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "نقشهٔ چیدن برگ‌ها و کنترل نهایی", summary - 1);
    const activePlans = plans.filter((p) => p.cols > 0 && p.rows > 0 && p.tiles.some((t) => t.page > 0));
    let mapBottom = 55;
    if (activePlans.length === 0) {
      c.text(X + 105, 86, "هیچ لایهٔ قابل چاپی برای قطعه‌های انتخاب‌شده وجود ندارد.", 4, "c", GREY);
      mapBottom = 98;
    } else {
      const perRow = activePlans.length <= 4 ? activePlans.length : activePlans.length <= 8 ? 4 : 6;
      const rowsCount = Math.ceil(activePlans.length / perRow);
      const mapMaxH = rowsCount === 1 ? 82 : 90;
      const rowH = mapMaxH / rowsCount;
      const slot = 180 / perRow;
      const scale = Math.min(
        ...activePlans.map((p) => {
          const W = p.cols * (p.w - OVERLAP) + OVERLAP;
          const H = p.rows * (p.h - OVERLAP) + OVERLAP;
          return Math.min((slot - 6) / W, (rowH - 9) / H);
        }),
      );

      activePlans.forEach((p, idx) => {
        const rIdx = Math.floor(idx / perRow);
        const cIdx = idx % perRow;
        const W = (p.cols * (p.w - OVERLAP) + OVERLAP) * scale;
        const cx = R - slot * (cIdx + 0.5);
        const x0 = cx - W / 2;
        const y0 = 50 + rIdx * rowH;
        c.text(cx, y0 - 3, PIECE_FA[p.piece], 3.4, "c", INK, 0, true);
        const mx = (x: number) => x0 + (x - p.ox) * scale;
        const my = (y: number) => y0 + (y - p.oy) * scale;
        const mapped = printable(o.scene, p.piece, o.layers).filter((it) => it.t === "path" && ["main", "stitch", "cut", "dart"].includes(it.stroke));
        for (const it of mapped) {
          if (it.t !== "path") continue;
          c.stroke(colorOf(it), it.stroke === "dart" ? 0.1 : 0.25);
          c.segs(
            it.segs.map((s) => {
              const q = (v: { x: number; y: number }) => ({ x: mx(v.x), y: my(v.y) });
              return s.k === "L" ? { k: "L", a: q(s.a), b: q(s.b) } : { k: "C", a: q(s.a), c1: q(s.c1), c2: q(s.c2), b: q(s.b) };
            }),
          );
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
          const padX = Math.min(1.0, tw * 0.14);
          const padY = Math.min(1.0, th * 0.14);
          if (t.page) {
            const label = fa(t.page, 0);
            const lw = Math.max(1e-6, textWidth(label, 1) + 0.08);
            const fs = Math.min(3.8, Math.max(0.4, tw - 2 * padX) / lw, Math.max(0.4, th - 2 * padY) / 0.72);
            if (fs >= 2.8 && th >= 5.5) c.text(tx + tw - padX, ty + padY + fs * 0.7, label, fs, "r", INK, 0, true);
            else c.text(tx + tw / 2, ty + th / 2 + fs * 0.33, label, fs, "c", INK, 0, true);
          } else {
            const ew = Math.max(1e-6, textWidth("خالی", 1));
            const efs = Math.min(2.6, Math.max(0.4, tw - 2 * padX) / ew, Math.max(0.4, th - 2 * padY) / 0.96);
            c.text(tx + tw / 2, ty + th / 2 + efs * 0.214, "خالی", efs, "c", GREY);
          }
        }
      });
      mapBottom = 50 + rowsCount * rowH + 6;
    }

    let y = Math.max(146, mapBottom);
    c.text(R, y, "کنترل نهایی", 4.1, "r", INK, 0, true);
    c.text(X + 98, y, "روی الگو", 3.0, "r", GREY);
    c.text(X + 58, y, "هدف", 3.0, "r", GREY);
    y += 2.8;
    for (const r of o.audit) {
      c.stroke(RULE, 0.15);
      c.line(L, y, R, y);
      const col = r.level === "ok" ? "#0C7458" : r.level === "warn" ? "#8A5A00" : "#B3261E";
      c.text(R, y + 3.8, r.label, 3.0, "r");
      c.text(X + 98, y + 3.8, r.value, 3.0, "r", INK, 0, true);
      c.text(X + 58, y + 3.8, r.target, 3.0, "r");
      c.text(L, y + 3.8, r.level === "ok" ? "درست" : r.level === "warn" ? "بررسی کن" : "خطا", 3.0, "l", col, 0, true);
      y += 5.2;
    }
    c.line(L, y, R, y);
    await addFlow(c.toString(), y);
  }

  // ——— برگ ۳: فهرست برش و لایی + پروو روی متقال ———
  {
    const c = new Canvas();
    origin(flowX);
    head(c, "جدول برش، لایی و پروو روی متقال", summary);
    let y = 44;
    c.text(R, y, "فهرست برش قطعه‌های انتخاب‌شده", 4.0, "r", INK, 0, true);
    y += 2.8;
    for (const def of PIECE_DEFS) {
      if (!o.pieces.includes(def.id) || !def.enabled(o.draft)) continue;
      c.stroke(RULE, 0.15);
      c.line(L, y, R, y);
      c.text(R, y + 3.6, def.label, 3.0, "r", INK, 0, true);
      c.text(X + 125, y + 3.6, def.cutNote(o.draft), 2.9, "r");
      c.text(L, y + 3.6, def.interfacing(o.draft), 2.8, "l", GREY);
      y += 5.0;
    }
    c.line(L, y, R, y);
    y += 7;
    c.text(R, y, "چک‌لیست پروو روی متقال (پیش از برش پارچهٔ اصلی)", 4.0, "r", INK, 0, true);
    y += 6;
    for (const m of MUSLIN) {
      if (y > flowH - 18) break;
      c.stroke(INK, 0.35);
      c.rect(R - 4.5, y - 3.5, 4.5, 4.5);
      c.text(R - 8, y, m.title, 3.6, "r", INK, 0, true);
      y += 5.0;
      for (const ln of wrap(m.how, 3.1, 170)) {
        c.text(R - 8, y, ln, 3.1, "r", GREY);
        y += 4.6;
      }
      y += 2.6;
    }
    await addFlow(c.toString(), y);
  }

  // ——— برگ‌های الگو (Form XObject در مقیاس ۱:۱) ———
  for (const p of plans) {
    if (!p.tiles.some((t) => t.page > 0)) continue;
    const form = pdf.reserve();
    const c = new Canvas();
    drawItems(c, printable(o.scene, p.piece, o.layers));
    const bx = p.box;
    await pdf.stream(form, `/Type /XObject /Subtype /Form /BBox [${n(bx.x0 - 5)} ${n(bx.y0 - 5)} ${n(bx.x1 + 5)} ${n(bx.y1 + 5)}] /Resources << /ProcSet [/PDF] >>`, c.toString());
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

      const by = p.ph - MARGIN - 2;
      const pageLbl = `برگ ${fa(t.page, 0)}`;
      g.text(p.pw - MARGIN, by, pageLbl, 4.4, "r", INK, 0, true);
      const off = textWidth(pageLbl, 4.4) + 5;
      const where = `${PIECE_FA[p.piece]}، ردیف ${fa(t.row + 1, 0)} از ${fa(p.rows, 0)}، ستون ${fa(t.col + 1, 0)} از ${fa(p.cols, 0)} از چپ`;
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
  pdf.set(info, `<< /Title ${utf16(o.title)} /Creator ${utf16("الگوکش پیراهن مردانه مولر")} >>`);
  return pdf.build(root, info);
}
